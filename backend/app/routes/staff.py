"""Hostel staff."""
from datetime import date

from flask import Blueprint
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Complaint, Staff, User
from ..services.activity_service import log
from ..utils.decorators import OFFICE, allow, roles_required
from ..utils.helpers import ApiError, body, choice, day, email, given_id, mobile, money, next_number, ok, pages, person_name, text

bp = Blueprint("staff", __name__, url_prefix="/api/staff")


def visible(user):
    return Staff.query.filter(db.false()) if user.role == "STUDENT" else Staff.query


def show(user, person):
    """Staff see their own details, and only the work contact of colleagues."""
    return person.to_dict() if user.role in OFFICE or person.user_id == user.id else person.short_dict()


def save(user, data, person=None):
    allow(user, *OFFICE)
    values = {
        "name": person_name(data), "designation": text(data, "designation", "Designation", 120), "department": text(data, "department", "Department", 120, plain=True),
        "phone": mobile(data), "email": email(data), "salary": money({"salary": data.get("salary") or 0}, "salary", "salary"),
        "shift": text(data, "shift", "Shift", 60, False), "joined": day(data, "joined", "joining date", False) or date.today(),
        "status": choice(data, "status", "status", ("Active", "Inactive"), "Active"),
    }
    own_id, own_user = (person.id, person.user_id) if person else ("", None)
    if Staff.query.filter(Staff.email == values["email"], Staff.id != own_id).first() or \
            User.query.filter(User.email == values["email"], User.id != (own_user or "")).first():
        raise ApiError("This email is already used by another person.", 409, "email")
    is_new = person is None
    if is_new:
        person = Staff(id=given_id(data, "STF", Staff) if data.get("id") else next_number(Staff, "STF-"))
    for field, value in values.items():
        setattr(person, field, value)
    today = data.get("attendanceToday")
    if today in ("Present", "Absent", "Leave"):
        person.attendance_status, person.attendance_date = today, date.today()
    if person.user:
        for field in ("name", "email", "phone", "designation", "department"):
            setattr(person.user, field, values[field])
    db.session.add(person)
    log(user, f"{'Added' if is_new else 'Updated'} staff member {person.name}", "Staff", "Success" if is_new else "Info")
    return person


def remove(user, person):
    allow(user, *OFFICE)
    log(user, f"Removed staff member {person.name} ({person.id})", "Staff", "Warning")
    account, person.user = person.user, None
    Complaint.query.filter_by(staff_id=person.id).update({"staff_id": None})
    db.session.flush()
    db.session.delete(person)
    if account:
        db.session.delete(account)


def _find(staff_id):
    person = visible(current_user).filter_by(id=staff_id).first()
    if not person:
        raise ApiError("Staff member not found.", 404)
    return person


@bp.post("")
@roles_required(*OFFICE)
def create():
    person = save(current_user, body())
    db.session.commit()
    return ok(person.to_dict(), "Staff member added.", 201)


@bp.get("")
@roles_required("ADMIN", "WARDEN", "STAFF")
def index():
    return pages(visible(current_user).order_by(Staff.id), lambda p: show(current_user, p))


@bp.get("/dashboard")
@roles_required("STAFF")
def dashboard():
    own = Complaint.query.filter_by(staff_id=current_user.record_id) if current_user.record_id else Complaint.query.filter(db.false())
    return ok({"profile": current_user.staff.to_dict() if current_user.staff else None,
               "assignedComplaints": [c.to_dict() for c in own.filter(Complaint.status != "Resolved")]})


@bp.get("/<staff_id>")
@roles_required("ADMIN", "WARDEN", "STAFF")
def details(staff_id):
    return ok(show(current_user, _find(staff_id)))


@bp.put("/<staff_id>")
@roles_required(*OFFICE)
def update(staff_id):
    person = _find(staff_id)
    save(current_user, {**person.to_dict(), **body()}, person)
    db.session.commit()
    return ok(person.to_dict(), "Staff member updated.")


@bp.delete("/<staff_id>")
@roles_required(*OFFICE)
def delete(staff_id):
    remove(current_user, _find(staff_id))
    db.session.commit()
    return ok(message="Staff member removed.")
