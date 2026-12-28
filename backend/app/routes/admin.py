"""Only for the admin: accounts, verification of new students and the audit log."""
import secrets

from flask import Blueprint, current_app, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import ActivityLog, Registration, Staff, User
from ..services import auth_service, email_service, registration_service
from ..services.activity_service import log
from ..utils.decorators import limit, roles_required
from ..utils.helpers import ApiError, body, choice, email, iso, mobile, next_number, ok, pages, person_name, text
from .warden import hostel_summary

bp = Blueprint("admin", __name__, url_prefix="/api")


@bp.get("/admin/dashboard")
@roles_required("ADMIN")
def dashboard():
    accounts = dict(db.session.query(User.role, db.func.count()).filter(User.is_active).group_by(User.role).all())
    return ok({**hostel_summary(), "accounts": accounts,
               "waitingRegistrations": Registration.query.filter_by(status="pending").count()})


@bp.get("/admin/audit")
@roles_required("ADMIN")
def audit():
    """?module=Fees"""
    query = ActivityLog.query
    if request.args.get("module"):
        query = query.filter_by(module=request.args["module"])
    return pages(query.order_by(ActivityLog.id.desc()))


# ------------------------------------------------------------ accounts

@bp.post("/admin/accounts")
@roles_required("ADMIN")
def create_account():
    """Creates an admin, warden or staff login. The person chooses the password with the link."""
    data = body()
    role = str(data.get("role") or "").upper()
    if role not in ("ADMIN", "WARDEN", "STAFF"):
        raise ApiError("Please select a valid role.", field="role")
    name, address, phone = person_name(data), email(data), mobile(data, required=False)
    designation = text(data, "designation", "Designation", 120)
    if User.query.filter_by(email=address).first():
        raise ApiError("An account with this email already exists.", 409, "email")
    person = Staff.query.filter_by(email=address).first() if role == "STAFF" else None
    if role == "STAFF" and person is None:
        person = Staff(id=next_number(Staff, "STF-"), name=name, email=address, phone=phone, designation=designation, department="Facilities")
        db.session.add(person)
    user = User(id=person.id if person else next_number(User, "ADM-" if role == "ADMIN" else "WRD-"), name=name, email=address, phone=phone,
                role=role, designation=designation, department=person.department if person else "Hostel Administration",
                password_hash=auth_service.hash_password(secrets.token_hex(24)))  # nobody knows it, so the link is needed
    db.session.add(user)
    db.session.flush()
    if person:
        person.user_id = user.id
    link = auth_service.password_link(user)
    log(current_user, f"Created {role.lower()} account for {name} ({user.id})", "Security", "Warning")
    db.session.commit()
    email_service.send_later(user.email, "Set your SISTec Hostel password", [f"Hello {name}, choose your password with this link. It works once."],
                             link=link, button="Set password")
    return ok({"id": user.id}, "Account created.", 201, id=user.id, link=link, minutes=auth_service.RESET_MINUTES)


@bp.post("/admin/accounts/<user_id>/status")
@roles_required("ADMIN")
def account_status(user_id):
    """{"status": "disabled"} or {"status": "active"}"""
    status = choice(body(), "status", "status", ("active", "disabled"))
    user = db.session.get(User, user_id)
    if not user:
        raise ApiError("Account not found.", 404)
    if user.id == current_user.id:
        raise ApiError("You cannot disable your own account.")
    user.is_active = status == "active"
    user.token_version += 1
    log(current_user, f"Set account {user.id} to {status}", "Security", "Warning")
    db.session.commit()
    return ok(message=f"Account is {status}.")


# ------------------------------------------------------------ registrations

def _approve(registration_id):
    student, row = registration_service.approve(current_user, registration_id)
    db.session.commit()
    registration_service.tell_student(row, student)
    return ok({"studentId": student.id}, "Registration approved.", studentId=student.id)


def _reject(registration_id):
    row = registration_service.reject(current_user, registration_id, text(body(), "note", "The reason", 300, shortest=3))
    db.session.commit()
    registration_service.tell_student(row)
    return ok(message="Registration rejected.")


@bp.post("/admin/registrations/<int:registration_id>/approve")
@roles_required("ADMIN")
def approve(registration_id):
    return _approve(registration_id)


@bp.post("/admin/registrations/<int:registration_id>/reject")
@roles_required("ADMIN")
def reject(registration_id):
    return _reject(registration_id)


@bp.get("/admin/verifications")
@roles_required("ADMIN")
def verifications():
    """The list on the admin dashboard. `kind` is student when the office has added the student."""
    rows = Registration.query.order_by((Registration.status == "pending").desc(), Registration.id.desc()).limit(50)
    return ok(adminEmail=current_app.config["ADMIN_EMAIL"], items=[{
        "kind": "student" if r.source == "office" else "registration", "ref": str(r.id), "name": r.name, "enrollment_no": r.enrollment_no,
        "course": r.course, "branch": r.branch, "status": r.status, "label": registration_service.LABELS[r.status],
        "email_status": r.email_status, "email_error": r.email_error if r.status == "pending" else "", "registered_by": r.registered_by,
        "decided_by": r.reviewed_by, "created_at": iso(r.created_at)} for r in rows])


@bp.post("/admin/verifications/<any(registration, student):_kind>/<int:registration_id>/<any(verify, reject, send):action>")
@roles_required("ADMIN")
def verification_action(_kind, registration_id, action):
    if action == "verify":
        return _approve(registration_id)
    if action == "reject":
        return _reject(registration_id)
    limit(f"send {registration_id}", 3, 300)
    row = db.session.get(Registration, registration_id)
    if not row or row.status != "pending":
        raise ApiError("This request was already reviewed.", 409)
    if row.email_status == "sending":
        raise ApiError("This email is already being sent.", 409)
    row.email_status = "waiting"
    db.session.commit()
    problem = registration_service.email_admin(registration_id)
    if problem:
        raise ApiError(f"The email was not sent. {problem}", 502)
    return ok(message="Email sent.")


# ------------------------------------------------------------ the link in the email to the admin

@bp.post("/verification/check")
def check_link():
    limit("verification", 30, 600)
    row = registration_service.by_link(body().get("token"))
    return ok(name=row.name, enrollment=row.enrollment_no, course=row.course, branch=row.branch,
              registered=f"{row.created_at:%d %b %Y, %I:%M %p}", status=registration_service.LABELS[row.status])


@bp.post("/verification/confirm")
def confirm_link():
    """A separate click, because some mail programs open links by themselves."""
    limit("verification", 30, 600)
    row = registration_service.by_link(body().get("token"))
    student, row = registration_service.approve(None, row.id)
    db.session.commit()
    registration_service.tell_student(row, student)
    return ok(name=row.name)
