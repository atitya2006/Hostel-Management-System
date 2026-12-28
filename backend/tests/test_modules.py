import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

from conftest import NEW_STUDENT, ROOM, in_days

from app.extensions import db
from app.models import Student, User
from app.routes import rooms


def make_room(client, **changes):
    return client("POST", "/rooms", {**ROOM, **changes}, 201)["data"]


# ------------------------------------------------------------ students

def test_student_add_search_update_remove(app, warden, photo):
    picture = "data:image/png;base64," + base64.b64encode(photo).decode()
    student = warden("POST", "/students", {**NEW_STUDENT, "photo": picture, "verification": "Verified"}, 201)["data"]
    assert student["id"] == "STU-2026-003" or student["id"].startswith("STU-")
    assert student["verification"] == "Pending Verification", "only the admin can verify"
    assert student["photo"].startswith("/api/files/photo/")
    assert [s["name"] for s in warden("GET", "/students?q=neha")["data"]] == ["Neha Verma"]
    assert warden("GET", "/students?q=%25")["total"] == 0, "% must not match everything"
    assert warden("GET", "/students?course=MBA")["total"] == 0
    changed = warden("PUT", f"/students/{student['id']}", {"branch": "ECE"})["data"]
    assert (changed["branch"], changed["name"], changed["photo"]) == ("ECE", "Neha Verma", student["photo"])
    warden("DELETE", f"/students/{student['id']}")
    warden("GET", f"/students/{student['id']}", status=404)
    warden("POST", "/students", NEW_STUDENT, 201)  # email and enrollment number are free again


def test_student_input_is_checked(warden):
    for field, value in (("email", "wrong"), ("phone", "123"), ("name", "<script>"), ("enrollmentNo", "a b!"), ("course", "Cooking"), ("semester", "Sem 9")):
        assert warden("POST", "/students", {**NEW_STUDENT, field: value}, 400)["field"] == field
    assert warden("POST", "/students", {**NEW_STUDENT, "email": "stu-2026-001@hostel.test"}, 409)["field"] == "email"
    warden("POST", "/students", {**NEW_STUDENT, "photo": "data:image/png;base64," + base64.b64encode(b"<?php ?>").decode()}, 400)
    assert warden("GET", "/students")["total"] == 2, "nothing half-saved"


def test_students_see_only_themselves_and_staff_see_little(riya, staff):
    assert [s["id"] for s in riya("GET", "/students")["data"]] == ["STU-2026-001"]
    riya("GET", "/students/STU-2026-002", status=404)
    assert set(staff("GET", "/students/STU-2026-001")["data"]) == {"id", "name", "course", "roomNumber", "block", "status"}
    assert staff("GET", "/students?q=0187CS241001")["total"] == 0


def test_removed_student_cannot_login_but_payments_stay(app, warden, riya):
    fee = warden("POST", "/fees", {"studentId": "STU-2026-001", "month": "January 2027", "amount": 100, "dueDate": in_days(5)}, 201)["data"]
    warden("DELETE", "/students/STU-2026-001")
    riya("GET", "/auth/me", status=401)
    assert warden("GET", "/fees")["data"][0]["id"] == fee["id"]
    with app.app_context():
        assert db.session.get(User, "STU-2026-001") is None
        assert db.session.get(Student, "STU-2026-001").is_removed


# ------------------------------------------------------------ rooms

def test_rooms_and_no_over_allocation(warden, riya, karan):
    single, double = make_room(warden, number="A-1", capacity=1), make_room(warden, number="A-2")
    warden("POST", "/rooms", {**ROOM, "number": "a-1"}, 409)
    warden("POST", "/rooms", {**ROOM, "number": "A-3", "capacity": 0}, 400)
    warden("POST", "/rooms/allocate", {"studentId": "STU-2026-001", "roomNumber": "A-1"})
    warden("POST", "/rooms/allocate", {"studentId": "STU-2026-002", "roomNumber": "A-1"}, 409)
    assert [r["number"] for r in warden("GET", "/rooms/available")["data"]] == ["A-2"]
    assert [r["number"] for r in riya("GET", "/rooms")["data"]] == ["A-1"]
    assert karan("GET", "/rooms")["data"] == []
    warden("DELETE", f"/rooms/{single['id']}", status=409)
    warden("POST", "/rooms/allocate", {"studentId": "STU-2026-001", "roomNumber": "A-2"})  # moving frees the old bed
    warden("POST", "/rooms/allocate", {"studentId": "STU-2026-002", "roomId": double["id"]})
    warden("PUT", f"/rooms/{double['id']}", {"capacity": 1}, 409)
    warden("PUT", f"/rooms/{single['id']}", {"status": "Maintenance"})
    warden("POST", "/rooms/allocate", {"studentId": "STU-2026-001", "roomNumber": "A-1"}, 409)
    warden("POST", "/rooms/allocate", {"studentId": "STU-2026-001", "roomNumber": ""})
    assert riya("GET", "/students/dashboard")["data"]["room"] is None
    warden("DELETE", f"/rooms/{single['id']}")


def test_two_wardens_cannot_give_away_the_last_bed_twice(app, warden):
    make_room(warden, number="B-1", capacity=1)

    def give(student_id):
        with app.app_context():
            try:
                rooms.move(db.session.get(User, "WRD-001"), student_id, rooms.by_number("B-1"))
                db.session.commit()
                return True
            except Exception as error:
                db.session.rollback()
                assert "full" in str(error)
                return False

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(give, ("STU-2026-001", "STU-2026-002"))) == [False, True]


# ------------------------------------------------------------ attendance

def test_attendance(warden, riya, karan):
    mark = {"studentId": "STU-2026-001", "date": in_days(0), "status": "Present"}
    row = warden("POST", "/attendance", mark, 201)["data"]
    warden("POST", "/attendance", mark, 409)
    warden("POST", "/attendance", {**mark, "date": in_days(1)}, 400)
    warden("POST", "/attendance", {**mark, "date": in_days(-1), "status": "Absent"}, 201)
    assert riya("GET", "/attendance/student/STU-2026-001")["data"]["percentage"] == 50.0
    karan("GET", "/attendance/student/STU-2026-001", status=403)
    assert karan("GET", "/attendance?studentId=STU-2026-001")["data"] == []
    assert warden("PUT", f"/attendance/{row['id']}", {"status": "Leave"})["data"]["status"] == "Leave"
    assert warden("GET", f"/attendance?date={in_days(0)}")["total"] == 1
    assert warden("GET", f"/attendance?month={in_days(0)[:7]}")["total"] >= 1


# ------------------------------------------------------------ mess

def test_mess(warden, staff, riya, karan):
    menu = {"day": "Monday", "category": "Vegetarian", "breakfast": "Poha", "lunch": "Dal", "dinner": "Paneer"}
    row = warden("POST", "/mess/menu", menu, 201)["data"]
    warden("POST", "/mess/menu", menu, 409)
    assert staff("PUT", f"/mess/menu/{row['id']}", {"lunch": "Rajma"})["data"]["dinner"] == "Paneer"
    assert riya("GET", "/mess/menu")["data"][0]["lunch"] == "Rajma"
    riya("POST", "/mess/feedback", {"meal": "Lunch", "rating": 6}, 400)
    riya("POST", "/mess/feedback", {"meal": "Lunch", "rating": 4, "comment": "Good"}, 201)
    assert (warden("GET", "/mess/feedback")["total"], karan("GET", "/mess/feedback")["total"]) == (1, 0)
    warden("DELETE", f"/mess/menu/{row['id']}")


# ------------------------------------------------------------ fees

def test_payment_counts_only_after_confirmation(warden, riya, karan):
    bill = {"studentId": "STU-2026-001", "month": "January 2027", "amount": 8500, "dueDate": in_days(10)}
    fee = warden("POST", "/fees", bill, 201)["data"]
    warden("POST", "/fees", bill, 409)
    pay = {"feeId": fee["id"], "amount": 5000, "method": "UPI"}
    warden("POST", "/payments", {**pay, "amount": 9000}, 409)
    payment = warden("POST", "/payments", {**pay, "status": "Paid"}, 201)["data"]
    assert payment["status"] == "Pending", "a payment can never be sent as paid"
    assert riya("GET", "/fees/student/STU-2026-001")["data"]["paid"] == 0
    warden("PUT", f"/payments/{payment['id']}/confirm", {"transactionReference": "UPI-1"})
    warden("PUT", f"/payments/{payment['id']}/confirm", {"transactionReference": "UPI-1"}, 409)
    warden("POST", "/payments", {**pay, "amount": 100, "transactionReference": "UPI-1"}, 409)
    assert riya("GET", "/fees")["data"][0]["status"] == "Partial"
    warden("PUT", f"/fees/{fee['id']}", {"amount": 4000}, 409)
    cash = warden("POST", "/payments", {**pay, "amount": 3500, "method": "Cash"}, 201)["data"]
    warden("PUT", f"/payments/{cash['id']}/confirm")
    assert riya("GET", "/fees?status=Paid")["total"] == 1
    assert riya("GET", "/payments/history")["total"] == 2
    karan("GET", "/fees/student/STU-2026-001", status=403)
    assert karan("GET", "/payments/history?studentId=STU-2026-001")["data"] == []
    warden("PUT", f"/payments/{cash['id']}/status", {"status": "Refunded"})
    assert riya("GET", "/fees")["data"][0]["paidAmount"] == 5000


def test_overdue(warden):
    warden("POST", "/fees", {"studentId": "STU-2026-001", "month": "May 2026", "amount": 10, "dueDate": in_days(-1)}, 201)
    assert warden("GET", "/fees?status=Overdue")["total"] == 1


# ------------------------------------------------------------ gate pass and complaints

def test_gatepass(warden, riya, karan):
    start = datetime.now() + timedelta(days=1)
    ask = {"destination": "Home", "reason": "Festival", "departure": start.isoformat(), "expectedReturn": (start + timedelta(hours=5)).isoformat(),
           "status": "Approved", "studentId": "STU-2026-002"}
    row = riya("POST", "/gatepass", ask, 201)["data"]
    assert (row["status"], row["studentId"]) == ("Pending", "STU-2026-001")
    riya("POST", "/gatepass", {**ask, "expectedReturn": ask["departure"]}, 400)
    assert karan("GET", "/gatepass/my-requests")["data"] == []
    assert warden("PUT", f"/gatepass/approve/{row['id']}")["data"]["reviewedBy"] == "Vikram Warden"
    warden("PUT", f"/gatepass/reject/{row['id']}", status=409)
    second = riya("POST", "/gatepass", ask, 201)["data"]
    assert warden("PUT", f"/gatepass/reject/{second['id']}")["data"]["status"] == "Rejected"


def test_complaint(admin, staff, riya, karan):
    data = {"category": "Electrical", "priority": "High", "subject": "Fan", "description": "It does not turn"}
    riya("POST", "/complaints", {**data, "category": "Other thing"}, 400)
    row = riya("POST", "/complaints", data, 201)["data"]
    assert staff("GET", "/complaints")["data"] == [] and karan("GET", "/complaints/my-complaints")["data"] == []
    staff("PUT", f"/complaints/{row['id']}", {"status": "Resolved"}, 404)  # not assigned to them
    assert admin("PUT", f"/complaints/{row['id']}", {"staffId": "STF-001"})["data"]["assignedTo"] == "Sunil Staff"
    staff("PUT", f"/complaints/{row['id']}", {"staffId": ""}, 403)
    staff("PUT", f"/complaints/{row['id']}", {"status": "Resolved", "resolutionNote": "New capacitor"})
    assert riya("GET", "/complaints/my-complaints")["data"][0]["resolutionNote"] == "New capacitor"
    assert staff("GET", "/staff/dashboard")["data"]["assignedComplaints"] == []


# ------------------------------------------------------------ staff, notices and the smaller modules

def test_staff(admin, staff):
    data = {"name": "Ramesh Guard", "designation": "Guard", "department": "Security", "phone": "9876500022", "email": "guard@hostel.test", "salary": 15000}
    row = admin("POST", "/staff", data, 201)["data"]
    assert "salary" not in staff("GET", f"/staff/{row['id']}")["data"] and "salary" in staff("GET", "/staff/STF-001")["data"]
    assert admin("PUT", f"/staff/{row['id']}", {"attendanceToday": "Present"})["data"]["attendanceToday"] == "Present"
    admin("DELETE", f"/staff/{row['id']}")
    admin("DELETE", "/staff/STF-001")
    staff("GET", "/auth/me", status=401)


def test_notices(warden, riya):
    row = warden("POST", "/notices", {"title": "Water supply", "content": "Off from 2 to 4", "priority": "Urgent"}, 201)["data"]
    assert riya("GET", "/notices")["data"][0]["title"] == "Water supply"
    warden("PUT", f"/notices/{row['id']}", {"pinned": True})
    warden("DELETE", f"/notices/{row['id']}")
    riya("GET", f"/notices/{row['id']}", status=404)


def test_leave_visitors_events_inventory(warden, staff, riya, karan):
    leave = riya("POST", "/leaves", {"type": "Medical", "fromDate": in_days(1), "toDate": in_days(3), "reason": "Fever", "contact": "9876500033"}, 201)["data"]
    riya("PUT", f"/leaves/{leave['id']}", {"status": "Approved"}, 403)
    assert warden("PUT", f"/leaves/{leave['id']}", {"status": "Approved"})["data"]["reviewedBy"] == "Vikram Warden"
    warden("PUT", f"/leaves/{leave['id']}", {"status": "Rejected"}, 409)

    guest = {"studentId": "STU-2026-001", "name": "Suresh Kumar", "phone": "9876500044", "relation": "Father", "purpose": "Visit"}
    riya("POST", "/visitors", guest, 403)
    visitor = staff("POST", "/visitors", guest, 201)["data"]
    assert staff("PUT", f"/visitors/{visitor['id']}", {"status": "Checked Out"})["data"]["checkOut"]
    assert (riya("GET", "/visitors")["total"], karan("GET", "/visitors")["total"]) == (1, 0)

    event = warden("POST", "/events", {"title": "Cultural night", "date": in_days(9)}, 201)["data"]
    riya("DELETE", f"/events/{event['id']}", status=403)
    warden("DELETE", f"/events/{event['id']}")

    item = warden("POST", "/inventory", {"name": "Chair", "category": "Furniture", "block": "Block A", "quantity": 40, "minQuantity": 5}, 201)["data"]
    changed = staff("PUT", f"/inventory/{item['id']}", {"quantity": 38, "name": "Stolen"})["data"]
    assert (changed["quantity"], changed["name"]) == (38, "Chair")
    staff("POST", "/inventory", {"name": "X", "quantity": 1}, 403)
    assert riya("GET", "/inventory")["data"] == []


def test_dashboards_and_audit(admin, warden, staff, riya):
    assert admin("GET", "/admin/dashboard")["data"]["accounts"]["STUDENT"] == 2
    assert warden("GET", "/warden/dashboard")["data"]["students"] == 2
    assert staff("GET", "/staff/dashboard")["data"]["profile"]["name"] == "Sunil Staff"
    assert riya("GET", "/students/dashboard")["data"]["profile"]["id"] == "STU-2026-001"
    assert admin("GET", "/admin/audit?module=Security")["total"] >= 4


def test_errors_are_json(app, admin):
    assert app.test_client().get("/api/nothing").json["message"] == "Not found."
    assert admin("DELETE", "/auth/me", status=405)["success"] is False
    answer = admin.http.post("/api/rooms", data="{broken", content_type="application/json", headers=admin.headers)
    assert (answer.status_code, answer.json["ok"]) == (400, False)
    admin("GET", "/students?q=' OR 1=1 -- ")


def test_students_from_the_hostel_list(app, web, admin, warden):
    """They have no email or phone, some have no enrollment number."""
    from app.extensions import db
    from app.models import Student
    base = {"course": "B.Tech", "branch": "Computer Science", "year": "3rd Year", "semester": "Sem 5", "phone": ""}
    with app.app_context():
        db.session.add_all([Student(id="STU-L-1", name="Ravi Kumar", enrollment_no="0187CS241900", **base), Student(id="STU-L-2", name="Amit Kumar", **base)])
        db.session.commit()
    for student in ("STU-L-1", "STU-L-2"):
        assert warden("PUT", f"/students/{student}", {"address": "Bhopal"})["data"]["address"] == "Bhopal"
    warden("PUT", "/students/STU-L-2", {"enrollmentNo": "0187CS241900"}, 409)
    warden("PUT", "/students/STU-L-2", {"enrollmentNo": "0187CS241901"})
    warden("PUT", "/students/STU-L-2", {"enrollmentNo": ""}, 400)
    # Registering online gives the listed student a login instead of a second entry
    form = {"name": "Ravi Kumar", "enrollment": "0187CS241900", "email": "ravi@portal.test", "phone": "9876500011", "course": "B.Tech", "branch": "CSE",
            "year": "3rd Year", "semester": "Sem 5", "gender": "Male", "hostel": "Boys Hostel", "password": "Testing123", "confirm": "Testing123"}
    assert web.post("/api/register", data=form).status_code == 201
    request_id = admin("GET", "/admin/requests")["registrations"][0]["id"]
    admin("POST", f"/admin/registrations/{request_id}/approve")
    assert warden("GET", "/students/STU-L-1")["data"]["email"] == "ravi@portal.test"
