"""What the pages of the frontend need: HMS_BOOT, the sync address, registration and the website."""
import base64
import json
import re

import pytest
from conftest import NEW_STUDENT, PASSWORD, ROOM, in_days

from app.config import FRONTEND
from app.models import Payment, Registration

FORM = {"name": "Neha Verma", "enrollment": "0187IT241050", "email": "neha@hostel.test", "phone": "9876500011", "course": "B.Tech", "branch": "IT",
        "year": "1st Year", "semester": "Sem 1", "gender": "Female", "hostel": "Girls Hostel", "password": PASSWORD, "confirm": PASSWORD}
PAGES = sorted(p.stem for p in (FRONTEND / "pages").glob("*.html") if "<!-- HMS_BOOT -->" in p.read_text(encoding="utf-8"))
ROLES = {"ADM-001": "admin", "WRD-001": "warden", "STF-001": "staff", "STU-2026-001": "student"}


def login(web, user_id):
    answer = web.post("/api/login", json={"identifier": user_id, "password": PASSWORD, "role": ROLES[user_id]})
    assert answer.status_code == 200 and "access_token" not in str(answer.json)
    return answer


def boot(web, role):
    html = web.get(f"/{role}-dashboard.html").get_data(as_text=True)
    return json.loads(re.search(r"window\.HMS_BOOT = (.*?);</script>", html)[1])


def sync(web, *ops, status=200, reads=()):
    answer = web.post("/api/store/sync", json={"ops": list(ops), "logs": [], "reads": list(reads)})
    assert answer.status_code == status, answer.json
    return answer.json


def put(collection, data, new=False):
    return {"op": "upsert", "collection": collection, "data": data, "isNew": new, "front": new}


def register(web, **changes):
    return web.post("/api/register", data={**FORM, **changes})


def test_public_pages(web):
    for path in ("/", "/index.html"):
        assert web.get(path).headers["Location"] == "/pages/login.html"
    for path in ("/login.html", "/pages/login.html", "/pages/register.html", "/css/auth.css"):
        assert web.get(path).status_code == 200, path
    for path in ("/backend/.env", "/css/../../backend/.env", "/css/..%2f..%2fbackend/.env", "/nothing.html"):
        assert web.get(path).status_code == 404, path
    assert web.get("/api/me").json["user"] is None


@pytest.mark.parametrize("user_id", ROLES)
def test_every_page_for_every_role(web, user_id):
    assert len(PAGES) == 22
    for name in PAGES:
        assert "/pages/login.html?next=" in web.get(f"/pages/{name}.html").headers["Location"]
    cookie = login(web, user_id).headers["Set-Cookie"]
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie
    for name in PAGES:
        answer = web.get(f"/pages/{name}.html")
        if name.endswith("-dashboard") and not name.startswith(ROLES[user_id]):
            assert answer.status_code == 302
        else:
            assert answer.status_code == 200 and "window.HMS_BOOT" in answer.get_data(as_text=True), name
            assert answer.headers["Cache-Control"] == "no-store"


def test_text_cannot_break_out_of_the_page(web, warden):
    warden("POST", "/notices", {"title": "</script><script>alert(1)</script>", "content": "x"}, 201)
    login(web, "STU-2026-001")
    assert "<script>alert(1)" not in web.get("/student-dashboard.html").get_data(as_text=True)
    assert boot(web, "student")["db"]["notices"][0]["title"].startswith("</script>")


def test_other_websites_cannot_use_the_cookie(app, web):
    login(web, "ADM-001")
    del web.environ_base["HTTP_X_REQUESTED_WITH"]
    assert web.post("/api/rooms", json=ROOM).status_code == 403


def test_each_role_gets_only_its_data(web, app, warden):
    warden("POST", "/fees", {"studentId": "STU-2026-002", "month": "May", "amount": 10, "dueDate": in_days(1)}, 201)
    login(web, "STU-2026-001")
    data = boot(web, "student")["db"]
    assert [s["id"] for s in data["students"]] == ["STU-2026-001"]
    assert data["fees"] == data["staff"] == data["inventory"] == data["auditLogs"] == data["activities"] == []
    web.post("/api/logout")
    login(web, "STF-001")
    data = boot(web, "staff")["db"]
    assert "phone" not in data["students"][0] and data["fees"] == data["auditLogs"] == data["attendance"] == []
    web.post("/api/logout")
    login(web, "ADM-001")
    assert boot(web, "admin")["db"]["auditLogs"]


def test_sync_as_warden(web, app):
    login(web, "WRD-001")
    sync(web, put("rooms", {**ROOM, "id": "RM-1", "status": "Available"}, True))
    person = boot(web, "warden")["db"]["students"][0]
    sync(web, put("students", {**person, "roomNumber": "A-101"}),
         put("attendance", {"studentId": person["id"], "date": in_days(0), "status": "Present", "remarks": ""}, True),
         put("messMenu", {"day": "Monday", "category": "Vegetarian", "breakfast": "Poha", "lunch": "Dal", "dinner": "Roti"}))
    sync(web, put("attendance", {"studentId": person["id"], "date": in_days(0), "status": "Absent", "remarks": ""}))
    data = boot(web, "warden")["db"]
    assert data["students"][0]["roomNumber"] == "A-101" and data["attendance"][0]["status"] == "Absent" and len(data["messMenu"]) == 7
    # Deleting a room: the page first takes its students out
    sync(web, {"op": "delete", "collection": "rooms", "key": "RM-1"}, status=409)
    sync(web, put("students", {**person, "roomNumber": ""}), {"op": "delete", "collection": "rooms", "key": "RM-1"})
    assert boot(web, "warden")["db"]["rooms"] == []


def test_sync_saves_all_or_nothing(web):
    login(web, "WRD-001")
    sync(web, put("notices", {"id": "NTC-1", "title": "Good one", "content": "x"}, True), put("rooms", {**ROOM, "id": "RM-1", "capacity": 0}, True), status=400)
    assert boot(web, "warden")["db"]["notices"] == []
    sync(web, put("meta", {"monthlyHostelFee": 1}), status=403)
    sync(web, "nonsense", status=400)


def test_sync_payment(web, app, admin):
    login(web, "WRD-001")
    bill = {"id": "FEE-1", "studentId": "STU-2026-001", "month": "May", "amount": 1000, "paidAmount": 0, "dueDate": in_days(5), "status": "Pending"}
    sync(web, put("fees", bill, True))
    sync(web, put("fees", {**bill, "status": "Paid"}))
    fee = boot(web, "warden")["db"]["fees"][0]
    assert fee["status"] == "Pending", "the status alone changes nothing"

    # Three instalments from the same page, which does not reload in between
    sync(web, put("fees", {**bill, "paidAmount": 300, "method": "UPI", "txnId": "UPI-77"}))
    sync(web, put("fees", {**bill, "paidAmount": 500, "method": "UPI", "txnId": "TXN1234567"}))  # the field was left empty
    sync(web, put("fees", {**bill, "paidAmount": 500, "method": "UPI", "txnId": "UPI-78"}), status=409)  # an old second window

    # The admin's page has not seen these payments, so its amount would be wrong
    web.post("/api/logout")
    login(web, "ADM-001")
    sync(web, put("fees", {**fee, "paidAmount": 700, "method": "UPI", "txnId": "UPI-79"}), status=409)
    fresh = boot(web, "admin")["db"]["fees"][0]
    sync(web, put("fees", {**fresh, "paidAmount": 1000, "method": "Bank Transfer", "txnId": "NEFT-1"}))
    sync(web, put("fees", {**bill, "id": "FEE-2", "month": "June", "amount": 500, "status": "Paid"}, True))  # paid in cash
    with app.app_context():
        rows = Payment.query.order_by(Payment.created_at)
        assert sorted((float(p.amount), p.method, p.transaction_reference, p.status, p.confirmed_by) for p in rows) == [
            (200, "UPI", None, "Paid", "WRD-001"), (300, "UPI", "UPI-77", "Paid", "WRD-001"),
            (500, "Bank Transfer", "NEFT-1", "Paid", "ADM-001"), (500, "Cash", None, "Paid", "ADM-001")]
    assert any("WITHOUT a transaction ID" in row["action"] for row in admin("GET", "/admin/audit?module=Fees")["data"])


def test_sync_as_student(web, warden):
    login(web, "STU-2026-001")
    trip = {"id": "GP-1", "studentId": "STU-2026-002", "destination": "Home", "reason": "Trip", "departure": in_days(1) + "T10:00",
            "expectedReturn": in_days(2) + "T10:00", "status": "Approved", "reviewedBy": "Me"}
    sync(web, put("gatepasses", trip, True))
    row = boot(web, "student")["db"]["gatepasses"][0]
    assert (row["studentId"], row["status"], row["reviewedBy"]) == ("STU-2026-001", "Pending", "")
    sync(web, put("gatepasses", {**row, "status": "Approved"}), status=403)
    sync(web, put("complaints", {"id": "CMP-1", "category": "Furniture", "priority": "Low", "subject": "Chair", "description": "Broken"}, True))
    sync(web, put("messFeedback", {"id": "FB-1", "studentId": "STU-2026-001", "meal": "Lunch", "rating": 5, "comment": ""}, True))
    sync(web, put("notices", {"id": "NTC-9", "title": "Fake", "content": "x"}, True), status=403)
    sync(web, put("fees", {"id": "FEE-9", "studentId": "STU-2026-001", "month": "May", "amount": 1, "dueDate": in_days(1)}, True), status=403)
    sync(web, {"op": "delete", "collection": "students", "key": "STU-2026-001"}, status=403)
    warden("PUT", "/gatepass/approve/GP-1")
    note = boot(web, "student")["db"]["notifications"][0]
    assert note["title"] == "Gate Pass Approved" and not note["read"]
    sync(web, reads=[note["id"]])
    assert boot(web, "student")["db"]["notifications"][0]["read"]


def test_sync_as_staff(web, warden, riya):
    row = riya("POST", "/complaints", {"category": "Electrical", "priority": "High", "subject": "Fan", "description": "Broken"}, 201)["data"]
    warden("PUT", f"/complaints/{row['id']}", {"staffId": "STF-001"})
    login(web, "STF-001")
    mine = boot(web, "staff")["db"]["complaints"][0]
    sync(web, put("complaints", {**mine, "status": "Resolved", "resolutionNote": "Done"}))
    sync(web, put("students", {"id": "STU-2026-001", "name": "X"}), status=403)
    sync(web, put("rooms", {**ROOM, "id": "RM-1"}, True), status=403)


def test_visitors_with_the_same_id_from_the_page(web):
    login(web, "STF-001")
    guest = {"id": "VIS-2026-45", "studentId": "STU-2026-001", "phone": "9876500044", "relation": "Father", "purpose": "Visit",
             "status": "Checked In", "checkIn": "2020-01-01T00:00"}
    sync(web, put("visitors", {**guest, "name": "First Guest"}, True))
    sync(web, put("visitors", {**guest, "name": "Second Guest"}, True))
    sync(web, put("visitors", {**guest, "name": "Second Guest", "status": "Checked Out"}))  # the page has not reloaded
    rows = {row["name"]: row for row in boot(web, "staff")["db"]["visitors"]}
    assert (rows["First Guest"]["status"], rows["Second Guest"]["status"]) == ("Checked In", "Checked Out")
    assert not rows["First Guest"]["checkIn"].startswith("2020")


def test_id_of_a_removed_student_is_not_reused(web):
    login(web, "WRD-001")
    sync(web, {"op": "delete", "collection": "students", "key": "STU-2026-002"})
    sync(web, put("students", {**NEW_STUDENT, "id": "STU-2026-002"}, True))
    names = {row["id"]: row["name"] for row in boot(web, "warden")["db"]["students"]}
    assert "STU-2026-002" not in names and "Neha Verma" in names.values()


# ------------------------------------------------------------ registration

def test_registration_needs_the_admin(web, admin, warden, mailbox):
    answer = register(web)
    assert answer.status_code == 201 and answer.json["reference"].startswith("REG-")
    assert mailbox[0]["To"] == "admin@hostel.test" and PASSWORD not in mailbox[0].as_string()
    assert register(web).status_code == 409
    waiting = web.post("/api/login", json={"identifier": FORM["email"], "password": PASSWORD, "role": "student"})
    assert waiting.status_code == 403 and "approval" in waiting.json["message"]
    row = admin("GET", "/admin/requests")["registrations"][0]
    assert "password" not in str(row)
    warden("POST", f"/admin/registrations/{row['id']}/approve", status=403)
    student_id = admin("POST", f"/admin/registrations/{row['id']}/approve")["studentId"]
    admin("POST", f"/admin/registrations/{row['id']}/approve", status=409)
    assert mailbox[1]["To"] == FORM["email"]
    assert web.post("/api/login", json={"identifier": student_id, "password": PASSWORD, "role": "student"}).status_code == 200
    assert boot(web, "student")["db"]["students"][0]["verification"] == "Verified"


def test_rejection_with_reason(web, admin):
    register(web)
    row = admin("GET", "/admin/verifications")["items"][0]
    path = f"/admin/verifications/{row['kind']}/{row['ref']}/reject"
    admin("POST", path, {"note": ""}, 400)
    admin("POST", path, {"note": "Wrong enrollment number"})
    answer = web.post("/api/login", json={"identifier": FORM["email"], "password": PASSWORD})
    assert "Wrong enrollment number" in answer.json["message"]
    assert register(web).status_code == 201


def test_email_link_of_the_admin(web, app, admin, mailbox):
    register(web)
    old = re.search(r"verify-registration\.html#(\S+)", mailbox[0].get_body(("plain",)).get_content())[1]
    row = admin("GET", "/admin/verifications")["items"][0]
    admin("POST", f"/admin/verifications/registration/{row['ref']}/send")
    new = re.search(r"verify-registration\.html#(\S+)", mailbox[1].get_body(("plain",)).get_content())[1]
    assert web.post("/api/verification/check", json={"token": old}).status_code == 410
    checked = web.post("/api/verification/check", json={"token": new}).json
    assert checked["name"] == "Neha Verma" and "email" not in checked and "phone" not in checked
    assert web.post("/api/verification/confirm", json={"token": new}).status_code == 200
    assert web.post("/api/verification/confirm", json={"token": new}).status_code == 410


def test_without_email_the_registration_still_works(web, admin):
    register(web)
    row = admin("GET", "/admin/verifications")["items"][0]
    assert row["email_status"] == "failed" and "backend/.env" in row["email_error"]
    admin("POST", f"/admin/verifications/registration/{row['ref']}/verify")


def test_office_student_can_register_for_a_login(web, admin, warden, photo):
    picture = "data:image/png;base64," + base64.b64encode(photo).decode()
    student = warden("POST", "/students", {**NEW_STUDENT, "photo": picture}, 201)["data"]
    assert admin("GET", "/admin/verifications")["items"][0]["kind"] == "student"
    assert register(web).status_code == 201
    row = admin("GET", "/admin/requests")["registrations"][0]
    assert admin("POST", f"/admin/registrations/{row['id']}/approve")["studentId"] == student["id"]
    assert warden("GET", f"/students/{student['id']}")["data"]["photo"] == student["photo"], "the photo of the office stays"
    login_answer = web.post("/api/login", json={"identifier": student["id"], "password": PASSWORD})
    assert login_answer.status_code == 200


@pytest.mark.parametrize("field, value", [("email", "x"), ("semester", "Sem 5"), ("hostel", "Boys Hostel"), ("password", "abc"), ("confirm", "Other1234"),
                                          ("enrollment", "0187CS241001"), ("name", "A1")])
def test_registration_input_is_checked(app, web, field, value):
    answer = register(web, **{field: value})
    assert answer.status_code in (400, 409) and answer.json["field"] == field
    with app.app_context():
        assert Registration.query.count() == 0


def test_student_photos_are_private(web, app, warden, photo):
    picture = "data:image/png;base64," + base64.b64encode(photo).decode()
    path = warden("PUT", "/students/STU-2026-001", {"photo": picture})["data"]["photo"]
    assert app.test_client().get(path).status_code == 404
    login(web, "STU-2026-001")
    assert web.get(path).status_code == 200
    web.post("/api/logout")
    login(web, "STF-001")
    assert web.get(path).status_code == 404


def test_profile_and_password_on_the_website(web):
    login(web, "STU-2026-001")
    assert web.post("/api/me/profile", json={"name": "Other Name", "phone": "9876511111"}).status_code == 200
    user = boot(web, "student")["user"]
    assert (user["name"], user["phone"]) == ("Riya Student", "+91 98765 11111")
    assert web.post("/api/me/password", json={"current": PASSWORD, "password": "Newpass123"}).status_code == 200
    assert web.get("/api/me").json["user"]["role"] == "student", "this device stays signed in"
