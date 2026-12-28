"""New students: the online form, the email to the admin, and the admin's decision."""
import secrets
from datetime import date, datetime, timedelta

from flask import current_app

from ..extensions import db
from ..models import Registration, Student, User
from ..utils.helpers import ApiError, next_number
from . import email_service
from .activity_service import log, notify_roles, notify_user
from .auth_service import hash_link

LINK_HOURS = 48
LABELS = {"pending": "Pending Verification", "approved": "Verified", "rejected": "Rejected"}


def check_free(email, enrollment_no, except_student=None):
    """Two people cannot have the same email or enrollment number."""
    own_id = except_student.id if except_student else ""
    own_user = except_student.user_id if except_student else None
    with db.session.no_autoflush:
        others = Student.query.filter(Student.id != own_id)
        if email and (others.filter_by(email=email).first() or User.query.filter(User.email == email, User.id != (own_user or "")).first()):
            raise ApiError("This email is already registered.", 409, "email")
        if enrollment_no and others.filter_by(enrollment_no=enrollment_no).first():
            raise ApiError("This enrollment number is already registered.", 409, "enrollment")


def without_login(email, enrollment_no):
    """A student the office has added, who now registers to get a login."""
    row = Student.query.filter_by(enrollment_no=enrollment_no, user_id=None, is_removed=False).first()
    return row if row and row.email in (email, None) else None  # the hostel list has no emails; the admin checks the request


def add_office_student(user, student):
    """The admin also verifies students that a warden adds."""
    fields = ("name", "enrollment_no", "email", "phone", "course", "branch", "year", "semester", "gender", "hostel_type")
    db.session.add(Registration(source="office", student_id=student.id, registered_by=user.name, **{f: getattr(student, f) for f in fields}))
    notify_roles(["ADMIN"], "notice", "New Student Registration", f"{student.name} ({student.id}) needs verification.", "admin-dashboard.html#verifications")


# ------------------------------------------------------------ the admin's decision

def _pending(registration_id):
    # Locked, so that two people cannot decide at the same time
    row = Registration.query.filter_by(id=registration_id).with_for_update().populate_existing().first()
    if not row or row.status != "pending":
        raise ApiError("This request was already reviewed.", 409)
    return row


def _close(row, status, reviewer, note=""):
    row.status, row.reviewed_by, row.reviewed_at, row.review_note = status, reviewer, datetime.now(), note
    row.token_hash = None


def approve(admin, registration_id):
    """`admin` is None when the link in the email was used."""
    row, reviewer = _pending(registration_id), admin.name if admin else "Admin (email link)"
    student = db.session.get(Student, row.student_id) if row.source == "office" else without_login(row.email, row.enrollment_no)
    if row.source == "online":
        if not student:
            check_free(row.email, row.enrollment_no)
            student = Student(id=next_number(Student, f"STU-{date.today().year}-"))
            db.session.add(student)
        for field in ("name", "enrollment_no", "email", "phone", "course", "branch", "year", "semester", "gender", "hostel_type"):
            setattr(student, field, getattr(row, field))
        student.photo_file = row.photo_file or student.photo_file or ""  # the form no longer asks for a photo, the office can add one
        account = User(id=student.id, name=row.name, email=row.email, phone=row.phone, role="STUDENT", password_hash=row.password_hash,
                       designation=f"{row.course} — {row.semester}", department=row.branch)
        db.session.add(account)
        db.session.flush()
        student.user_id, row.student_id = account.id, student.id
        # The office's own entry for this student is settled as well
        for other in Registration.query.filter_by(source="office", student_id=student.id, status="pending"):
            _close(other, "approved", reviewer)
        notify_user(account.id, "notice", "Welcome to SISTec Hostel", "Your registration is approved.", "pages/profile.html")
    student.verification = LABELS["approved"]
    _close(row, "approved", reviewer)
    log(admin, f"Approved registration of {row.name} ({student.id})", "Registrations", "Success")
    return student, row


def reject(admin, registration_id, note):
    row = _pending(registration_id)
    _close(row, "rejected", admin.name, note)
    if row.source == "office" and row.student_id:
        db.session.get(Student, row.student_id).verification = LABELS["rejected"]
    log(admin, f"Rejected registration of {row.name}: {note}", "Registrations", "Warning")
    return row


def tell_student(row, student=None):
    """Email about the decision. Call it after the commit."""
    if row.source != "online":
        return
    if student:
        email_service.send_later(row.email, "Your hostel registration is approved",
                                 [f"Hello {row.name}, your student ID is {student.id}. You can now login."],
                                 link=f"{current_app.config['PUBLIC_URL']}/login.html?role=student", button="Login")
    else:
        email_service.send_later(row.email, "Your hostel registration was not approved",
                                 [f"Hello {row.name}, the reason is: {row.review_note}", "You may register again with corrected details."])


# ------------------------------------------------------------ the email to the admin

def email_admin_later():
    """Sends the emails that still wait. Call it after the commit."""
    ids = [r.id for r in Registration.query.filter_by(status="pending", email_status="waiting")]
    if ids:
        email_service.in_background(lambda: [email_admin(i) for i in ids])


def email_admin(registration_id):
    """Returns a problem as text, or '' when the email was sent."""
    token = secrets.token_urlsafe(32)
    # Only one caller can change waiting to sending, so the email never goes out twice
    mine = Registration.query.filter_by(id=registration_id, status="pending", email_status="waiting").update({
        "email_status": "sending", "email_error": "", "token_hash": hash_link(token), "token_expires": datetime.now() + timedelta(hours=LINK_HOURS)})
    db.session.commit()
    if not mine:
        return "This email is already being sent."
    row, settings, problem = db.session.get(Registration, registration_id), current_app.config, ""
    if not settings["ADMIN_EMAIL"] or not email_service.is_ready():
        problem = "Email is not set up: ADMIN_EMAIL, SMTP_EMAIL and SMTP_PASSWORD are needed in backend/.env."
    else:
        try:
            email_service.send(
                settings["ADMIN_EMAIL"], "New student registration", ["A new student has registered. Please verify the registration."],
                [("Name", row.name), ("Enrollment number", row.enrollment_no), ("Email", row.email), ("Mobile", row.phone),
                 ("Course", f"{row.course}, {row.branch}"), ("Registered on", f"{row.created_at:%d %b %Y, %I:%M %p}"), ("Registered by", row.registered_by)],
                link=f"{settings['PUBLIC_URL']}/verify-registration.html#{token}", button="Verify registration")
        except email_service.ERRORS as error:
            current_app.logger.error("Email about registration %s failed: %s", registration_id, error)
            problem = email_service.explain(error)
    row.email_status, row.email_error = ("failed", problem) if problem else ("sent", "")
    if problem and row.status == "pending":
        row.token_hash = None
    db.session.commit()
    return problem


def by_link(token):
    row = Registration.query.filter_by(token_hash=hash_link(token), status="pending").first()
    if not row:
        raise ApiError("This link was already used, or a newer email has replaced it.", 410)
    if row.token_expires < datetime.now():
        raise ApiError("This link has expired. Send a new one from the Admin Dashboard.", 410)
    return row
