import pytest
from conftest import PASSWORD, Client

from app.extensions import db
from app.models import User


def test_passwords_are_hashed_and_never_sent(app, admin):
    with app.app_context():
        assert db.session.get(User, "ADM-001").password_hash.startswith("$2b$")
    assert "password" not in str(admin("GET", "/auth/me")).lower()


def test_wrong_login(app):
    http = app.test_client()
    for data, status in (({}, 400), ({"identifier": "ADM-001", "password": "wrong"}, 401), ({"identifier": "nobody", "password": "x"}, 401),
                         ({"identifier": "ADM-001", "password": PASSWORD, "role": "warden"}, 403)):
        assert http.post("/api/login", json=data).status_code == status


def test_login_by_email_and_enrollment_number(app):
    for name in ("STU-2026-001@hostel.test", "0187cs241001"):
        assert app.test_client().post("/api/login", json={"identifier": name, "password": PASSWORD}).status_code == 200


def test_too_many_passwords_are_stopped(app):
    http = app.test_client()
    codes = [http.post("/api/login", json={"identifier": "ADM-001", "password": "wrong"}).status_code for _ in range(9)]
    assert codes[-1] == 429


def test_logout_ends_the_token(admin):
    admin("POST", "/auth/logout")
    admin("GET", "/auth/me", status=401)


def test_change_password_ends_other_logins(app, warden):
    other = Client(app, "WRD-001")
    warden("PUT", "/auth/change-password", {"current": "wrong", "password": "Newpass123"}, 403)
    warden("PUT", "/auth/change-password", {"current": PASSWORD, "password": "short"}, 400)
    token = warden("PUT", "/auth/change-password", {"current": PASSWORD, "password": "Newpass123"})["data"]["access_token"]
    other("GET", "/auth/me", status=401)
    warden.headers = {"Authorization": f"Bearer {token}"}
    warden("GET", "/auth/me")


def test_disabled_account_is_signed_out(admin, warden):
    admin("POST", "/admin/accounts/WRD-001/status", {"status": "disabled"})
    warden("GET", "/auth/me", status=401)
    admin("POST", "/admin/accounts/ADM-001/status", {"status": "disabled"}, 400)


def test_admin_creates_an_account_and_the_link_works_once(app, admin, warden):
    data = {"name": "New Warden", "email": "new@hostel.test", "role": "warden", "designation": "Warden"}
    warden("POST", "/admin/accounts", data, 403)
    answer = admin("POST", "/admin/accounts", data, 201)
    assert answer["id"] == "WRD-002"
    http, token = app.test_client(), answer["link"].split("#")[1]
    assert http.post("/api/reset-password/check", json={"token": token}).json["name"] == "New Warden"
    assert http.post("/api/reset-password", json={"token": token, "password": "Mypass123"}).status_code == 200
    assert http.post("/api/reset-password", json={"token": token, "password": "Mypass123"}).status_code == 410
    assert http.post("/api/login", json={"identifier": "new@hostel.test", "password": "Mypass123"}).status_code == 200


def test_new_staff_account_gets_a_staff_record(admin):
    answer = admin("POST", "/admin/accounts", {"name": "Mohan Cook", "email": "cook@hostel.test", "role": "staff", "designation": "Cook"}, 201)
    assert admin("GET", f"/staff/{answer['id']}")["data"]["designation"] == "Cook"


def test_forgot_password_without_email_goes_to_the_office(app, warden, admin):
    http = app.test_client()
    known, unknown = (http.post("/api/forgot-password", json={"identifier": i}) for i in ("STU-2026-001", "nobody"))
    assert known.json == unknown.json
    http.post("/api/forgot-password", json={"identifier": "ADM-001"})
    assert [r["user_id"] for r in warden("GET", "/admin/requests")["resets"]] == ["STU-2026-001"]
    assert len(admin("GET", "/admin/requests")["resets"]) == 2
    warden("POST", "/admin/users/ADM-001/reset-link", status=404)
    assert "/reset-password.html#" in warden("POST", "/admin/users/STU-2026-001/reset-link")["link"]


def test_forgot_password_by_email(app, mailbox):
    app.test_client().post("/api/forgot-password", json={"identifier": "STU-2026-001"})
    assert mailbox[0]["To"] == "stu-2026-001@hostel.test"
    assert "http://portal.test/reset-password.html#" in mailbox[0].get_body(("plain",)).get_content()


# Every address of the server with the roles that may use it. A = admin, W = warden, F = staff, S = student
RULES = [
    ("GET", "/admin/dashboard", "A"), ("GET", "/admin/audit", "A"), ("POST", "/admin/accounts", "A"), ("POST", "/admin/accounts/x/status", "A"),
    ("GET", "/admin/verifications", "A"), ("POST", "/admin/registrations/1/approve", "A"), ("POST", "/admin/registrations/1/reject", "A"),
    ("POST", "/admin/verifications/registration/1/verify", "A"),
    ("GET", "/admin/requests", "AW"), ("GET", "/warden/dashboard", "AW"), ("POST", "/admin/users/x/reset-link", "AW"),
    ("POST", "/admin/resets/1/dismiss", "AW"),
    ("POST", "/students", "AW"), ("GET", "/students", "AWFS"), ("PUT", "/students/x", "AW"), ("DELETE", "/students/x", "AW"), ("GET", "/students/dashboard", "S"),
    ("POST", "/staff", "AW"), ("GET", "/staff", "AWF"), ("GET", "/staff/x", "AWF"), ("PUT", "/staff/x", "AW"), ("DELETE", "/staff/x", "AW"), ("GET", "/staff/dashboard", "F"),
    ("POST", "/rooms", "AW"), ("GET", "/rooms", "AWFS"), ("GET", "/rooms/available", "AWF"), ("PUT", "/rooms/x", "AW"), ("DELETE", "/rooms/x", "AW"),
    ("POST", "/rooms/allocate", "AW"),
    ("POST", "/attendance", "AW"), ("PUT", "/attendance/1", "AW"), ("GET", "/attendance", "AWFS"), ("GET", "/attendance/student/x", "AW"),
    ("POST", "/mess/menu", "AW"), ("GET", "/mess/menu", "AWFS"), ("PUT", "/mess/menu/1", "AWF"), ("DELETE", "/mess/menu/1", "AW"), ("POST", "/mess/feedback", "AWFS"),
    ("POST", "/fees", "AW"), ("GET", "/fees", "AWFS"), ("PUT", "/fees/x", "AW"), ("GET", "/fees/student/x", "AW"), ("POST", "/payments", "AW"),
    ("PUT", "/payments/x/confirm", "AW"), ("PUT", "/payments/x/status", "AW"), ("GET", "/payments/history", "AWFS"),
    ("POST", "/gatepass", "S"), ("GET", "/gatepass", "AW"), ("GET", "/gatepass/my-requests", "S"), ("PUT", "/gatepass/approve/x", "AW"), ("PUT", "/gatepass/reject/x", "AW"),
    ("POST", "/complaints", "S"), ("GET", "/complaints", "AWF"), ("GET", "/complaints/my-complaints", "S"), ("PUT", "/complaints/x", "AWF"),
    ("POST", "/notices", "AW"), ("GET", "/notices", "AWFS"), ("PUT", "/notices/x", "AW"), ("DELETE", "/notices/x", "AW"),
    ("GET", "/leaves", "AWFS"), ("GET", "/visitors", "AWFS"), ("GET", "/events", "AWFS"), ("GET", "/inventory", "AWFS"),
]


@pytest.mark.parametrize("method, path, allowed", RULES)
def test_who_may_use_each_address(app, method, path, allowed):
    assert app.test_client().open("/api" + path, method=method, json={}).status_code == 401, "works without a login"
    for letter, user_id in (("A", "ADM-001"), ("W", "WRD-001"), ("F", "STF-001"), ("S", "STU-2026-001")):
        client = Client(app, user_id)
        code = client.http.open("/api" + path, method=method, json={}, headers=client.headers).status_code
        assert (code != 403) == (letter in allowed), (letter, code)
        assert code < 500
