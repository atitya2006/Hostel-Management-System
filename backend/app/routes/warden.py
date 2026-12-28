"""Work of the hostel office (warden and admin): overview, reports and password help."""
from datetime import date

from flask import Blueprint
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import (Attendance, Complaint, Fee, GatePass, LeaveRequest, PasswordReset, Registration, Room,
                      Student, User)
from ..services import auth_service, email_service
from ..services.activity_service import log
from ..utils.decorators import OFFICE, roles_required
from ..utils.helpers import ApiError, iso, ok

bp = Blueprint("warden", __name__, url_prefix="/api")


def count_by(column):
    return dict(db.session.query(column, db.func.count()).group_by(column).all())


def hostel_summary():
    rooms, bills = Room.query.all(), Fee.query.all()
    today = dict(db.session.query(Attendance.status, db.func.count()).filter(Attendance.date == date.today()).group_by(Attendance.status).all())
    return {
        "students": Student.query.filter_by(is_removed=False).count(),
        "rooms": {"total": len(rooms), "beds": sum(r.capacity for r in rooms), "freeBeds": sum(r.free_beds for r in rooms)},
        "attendanceToday": {status: today.get(status, 0) for status in ("Present", "Absent", "Leave")},
        "fees": {"billed": float(sum(f.amount for f in bills)), "collected": float(sum(f.paid_amount for f in bills)),
                 "unpaidBills": sum(f.status != "Paid" for f in bills)},
        "complaints": count_by(Complaint.status), "gatePasses": count_by(GatePass.status), "leaves": count_by(LeaveRequest.status),
    }


@bp.get("/warden/dashboard")
@roles_required(*OFFICE)
def dashboard():
    return ok(hostel_summary())


def _resets(user):
    """Wardens help students, the admin helps everyone."""
    query = PasswordReset.query.join(User).filter(PasswordReset.status == "requested")
    return query if user.role == "ADMIN" else query.filter(User.role == "STUDENT")


def waiting_count(user):
    """The number next to "Approvals" in the menu."""
    new = Registration.query.filter_by(status="pending", source="online").count() if user.role == "ADMIN" else 0
    return new + _resets(user).count()


@bp.get("/admin/requests")
@roles_required(*OFFICE)
def requests_page():
    """Everything the Approvals page shows."""
    registrations = Registration.query.filter_by(source="online").order_by((Registration.status == "pending").desc(), Registration.id.desc()).limit(300)
    fields = ("id", "name", "enrollment_no", "email", "phone", "course", "branch", "year", "semester", "gender", "hostel_type", "photo_file",
              "status", "review_note", "reviewed_by", "student_id")
    accounts = User.query.order_by(User.role, User.id) if current_user.role == "ADMIN" else []
    return ok(
        registrations=[{**{f: getattr(r, f) for f in fields}, "id_file": "", "created_at": iso(r.created_at), "reviewed_at": iso(r.reviewed_at)}
                       for r in registrations],
        resets=[{"id": r.id, "user_id": r.user_id, "name": r.user.name, "email": r.user.email, "phone": r.user.phone, "role": r.user.role.lower(),
                 "created_at": iso(r.created_at)} for r in _resets(current_user).order_by(PasswordReset.id.desc())],
        accounts=[{"id": u.id, "name": u.name, "email": u.email, "role": u.role.lower(), "status": "active" if u.is_active else "disabled",
                   "last_login_at": iso(u.last_login_at)} for u in accounts])


@bp.post("/admin/users/<user_id>/reset-link")
@roles_required(*OFFICE)
def reset_link(user_id):
    user = db.session.get(User, user_id)
    if not user or not user.is_active or (current_user.role != "ADMIN" and user.role != "STUDENT"):
        raise ApiError("Account not found.", 404)
    link = auth_service.password_link(user)
    log(current_user, f"Created a password link for {user.name} ({user.id})", "Security", "Warning")
    db.session.commit()
    email_service.send_later(user.email, "Set your SISTec Hostel password", [f"Hello {user.name}, choose your password with this link. It works once."],
                             link=link, button="Set password")
    return ok(link=link, minutes=auth_service.RESET_MINUTES)


@bp.post("/admin/resets/<int:reset_id>/dismiss")
@roles_required(*OFFICE)
def dismiss_reset(reset_id):
    row = _resets(current_user).filter(PasswordReset.id == reset_id).first()
    if row:
        row.status = "dismissed"
        db.session.commit()
    return ok()
