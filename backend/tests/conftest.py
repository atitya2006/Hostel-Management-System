"""Prepares the tests. They run on their own database (name ends with _test), never on the real one."""
import io
import os
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app  # noqa: E402
from app.config import load_config  # noqa: E402
from app.extensions import db  # noqa: E402
from app.models import Staff, Student, User  # noqa: E402
from app.services import email_service  # noqa: E402
from app.services.auth_service import hash_password  # noqa: E402
from app.utils import decorators  # noqa: E402

PASSWORD = "Testing123"


@pytest.fixture(scope="session")
def app(tmp_path_factory):
    address = load_config()["SQLALCHEMY_DATABASE_URI"]
    test_database = address.set(database=os.environ.get("TEST_DB_NAME", "sistec_hostel_db_test"))
    assert test_database.database.endswith("_test"), "Tests delete all data, so the name must end with _test"
    app = create_app({
        "TESTING": True, "SQLALCHEMY_DATABASE_URI": test_database, "UPLOAD_FOLDER": tmp_path_factory.mktemp("uploads"),
        "BCRYPT_LOG_ROUNDS": 4, "JWT_COOKIE_SECURE": False, "PUBLIC_URL": "http://portal.test",
        "ADMIN_EMAIL": "admin@hostel.test", "SMTP_EMAIL": "", "SMTP_PASSWORD": ""})
    with app.app_context():
        db.drop_all()
        db.create_all()
    yield app
    with app.app_context():
        db.session.remove()
        db.engine.dispose()


@pytest.fixture(autouse=True)
def people(app):
    """Every test starts with only these people."""
    decorators._attempts.clear()
    with app.app_context():
        with db.engine.begin() as connection:
            connection.execute(db.text("SET FOREIGN_KEY_CHECKS = 0"))
            for table in db.metadata.sorted_tables:
                connection.execute(table.delete())
            connection.execute(db.text("SET FOREIGN_KEY_CHECKS = 1"))
        secret = hash_password(PASSWORD)
        for user_id, role, name in (("ADM-001", "ADMIN", "Asha Admin"), ("WRD-001", "WARDEN", "Vikram Warden"), ("STF-001", "STAFF", "Sunil Staff"),
                                    ("STU-2026-001", "STUDENT", "Riya Student"), ("STU-2026-002", "STUDENT", "Karan Student")):
            db.session.add(User(id=user_id, role=role, name=name, email=f"{user_id.lower()}@hostel.test", password_hash=secret))
        db.session.flush()
        for number in ("1", "2"):
            user = db.session.get(User, f"STU-2026-00{number}")
            db.session.add(Student(id=user.id, user_id=user.id, enrollment_no=f"0187CS24100{number}", name=user.name, email=user.email,
                                   phone=f"+91 98765 4321{number}", course="B.Tech", branch="CSE", year="2nd Year", semester="Sem 3"))
        db.session.add(Staff(id="STF-001", user_id="STF-001", name="Sunil Staff", designation="Electrician", department="Maintenance",
                             email="stf-001@hostel.test", phone="+91 98765 00001", salary=18000))
        db.session.commit()
        db.session.remove()


class Client:
    """Sends requests as one user, with the token in the Authorization header."""

    def __init__(self, app, user_id):
        self.http = app.test_client()
        answer = self.http.post("/api/auth/login", json={"identifier": user_id, "password": PASSWORD})
        assert answer.status_code == 200, answer.json
        self.headers = {"Authorization": "Bearer " + answer.json["data"]["access_token"]}

    def __call__(self, method, path, data=None, status=200):
        answer = self.http.open("/api" + path, method=method, json=data, headers=self.headers)
        assert answer.status_code == status, (method, path, answer.status_code, answer.get_data(as_text=True)[:500])
        return answer.json


@pytest.fixture
def admin(app):
    return Client(app, "ADM-001")


@pytest.fixture
def warden(app):
    return Client(app, "WRD-001")


@pytest.fixture
def staff(app):
    return Client(app, "STF-001")


@pytest.fixture
def riya(app):
    return Client(app, "STU-2026-001")


@pytest.fixture
def karan(app):
    return Client(app, "STU-2026-002")


@pytest.fixture
def web(app):
    """A browser: keeps cookies and sends the header of the website."""
    client = app.test_client()
    client.environ_base["HTTP_X_REQUESTED_WITH"] = "HMS"
    return client


@pytest.fixture
def mailbox(app, monkeypatch):
    """Turns email on, but collects the emails here instead of sending them."""
    emails = []
    monkeypatch.setitem(app.config, "SMTP_EMAIL", "office@hostel.test")
    monkeypatch.setitem(app.config, "SMTP_PASSWORD", "not-a-real-one")
    monkeypatch.setattr(email_service, "_deliver", emails.append)
    return emails


@pytest.fixture
def photo():
    data = io.BytesIO()
    Image.new("RGB", (300, 300), "navy").save(data, "PNG")
    return data.getvalue()


def in_days(days):
    return (date.today() + timedelta(days=days)).isoformat()


ROOM = {"number": "A-101", "block": "Block A", "floor": "Ground", "type": "Double Sharing", "capacity": 2, "monthlyRent": 5000}
NEW_STUDENT = {"name": "Neha Verma", "enrollmentNo": "0187IT241050", "email": "neha@hostel.test", "phone": "9876500011", "course": "B.Tech",
               "branch": "IT", "year": "1st Year", "semester": "Sem 1"}
