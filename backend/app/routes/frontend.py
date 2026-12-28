"""Connects the finished frontend: sends its pages, and saves what the pages change.

The dashboards expect two things from the server:
1. the signed-in user and the data they may see, written into the page as window.HMS_BOOT
2. POST /api/store/sync, which receives all changes that a page made
"""
import json
from urllib.parse import quote

from flask import Blueprint, abort, current_app, make_response, redirect, request, send_from_directory
from flask_jwt_extended import current_user, verify_jwt_in_request

from ..config import FRONTEND, HOSTEL
from ..extensions import db
from ..models import (ActivityLog, Attendance, Complaint, Event, Fee, GatePass, InventoryItem, LeaveRequest,
                      MessFeedback, MessMenu, Notice, Notification, Registration, Room, Staff, Student, Visitor)
from ..models.mess import DAYS
from ..services import auth_service, registration_service
from ..services.activity_service import log, notify_roles
from ..utils.decorators import OFFICE, limit, login_required
from ..utils.helpers import (PHOTO_NAME, ApiError, ago, body, choice, email, enrollment, mobile, ok, person_name, text)
from . import attendance, complaints, fees, gatepass, mess, notices, office, rooms, staff, student, warden

bp = Blueprint("frontend", __name__)

OPEN_PAGES = ("login", "register", "forgot-password", "reset-password", "verify-registration")
DASHBOARDS = ("admin-dashboard", "warden-dashboard", "student-dashboard", "staff-dashboard")
ICONS = {"Rooms": "bi-door-open", "Attendance": "bi-calendar-check", "Fees": "bi-cash-coin", "Gate Pass": "bi-qr-code-scan", "Leave": "bi-calendar-x",
         "Complaints": "bi-tools", "Notices": "bi-megaphone", "Students": "bi-person", "Registrations": "bi-person-plus", "Mess": "bi-cup-hot",
         "Visitors": "bi-person-vcard", "Inventory": "bi-box-seam", "Calendar": "bi-calendar-event", "Staff": "bi-people"}
TONES = {"Info": "blue", "Success": "green", "Warning": "amber", "Danger": "red"}


# ------------------------------------------------------------ files and pages

@bp.get("/")
@bp.get("/index.html")
def home():
    return redirect("/pages/login.html")  # which sends people who are signed in to their dashboard


@bp.get("/<any(css, js, assets):folder>/<path:name>")
def asset(folder, name):
    return send_from_directory(FRONTEND / folder, name, max_age=0)


@bp.get("/<name>.html")
@bp.get("/pages/<name>.html")
def page(name):
    if not (FRONTEND / "pages" / f"{name}.html").is_file():
        abort(404)
    signed_in = _signed_in()
    if name in OPEN_PAGES:
        if signed_in and name in ("login", "register"):
            return redirect(f"/{current_user.role.lower()}-dashboard.html")
        return send_from_directory(FRONTEND / "pages", f"{name}.html", max_age=0)
    if not signed_in:
        return redirect("/pages/login.html?next=" + quote(request.full_path.rstrip("?")))
    # A dashboard belongs to one role
    if name in DASHBOARDS and name != f"{current_user.role.lower()}-dashboard":
        return redirect(f"/{current_user.role.lower()}-dashboard.html")

    boot = json.dumps({"user": current_user.to_dict(), "db": data_for(current_user)}, ensure_ascii=False)
    boot = boot.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")  # no text can end the script
    html = (FRONTEND / "pages" / f"{name}.html").read_text(encoding="utf-8")
    response = make_response(html.replace("<!-- HMS_BOOT -->", f"<script>window.HMS_BOOT = {boot};</script>", 1))
    response.headers["Cache-Control"] = "no-store"
    return response


def _signed_in():
    try:
        verify_jwt_in_request()
        return True
    except Exception:
        return False


@bp.get("/api/files/photo/<name>")
def student_photo(name):
    if not PHOTO_NAME.fullmatch(name):
        abort(404)
    # Photos of students: only the office and the student
    own = _signed_in() and current_user.student and current_user.student.photo_file == name
    if not own and not (_signed_in() and current_user.role in OFFICE):
        abort(404)
    response = send_from_directory(current_app.config["UPLOAD_FOLDER"] / "photos", name)
    response.headers["Cache-Control"] = "private, no-store"
    return response


# ------------------------------------------------------------ data for the pages

def data_for(user):
    """Everything this user may see. The visible() functions are the same ones the API uses."""
    def newest(query, model):
        return [row.to_dict() for row in query.order_by(model.created_at.desc())]

    menus = {menu.day: menu.to_dict() for menu in MessMenu.query}
    empty = {"category": "Vegetarian", "breakfast": "Not set yet", "lunch": "Not set yet", "dinner": "Not set yet"}
    logs = ActivityLog.query.order_by(ActivityLog.id.desc())
    return {
        # Students come before rooms, so that a page can empty a room and remove it in one step
        "students": [student.show(user, row) for row in student.visible(user).order_by(Student.id)],
        "rooms": [row.to_dict() for row in rooms.visible(user).order_by(Room.number)],
        "attendance": [row.to_dict() for row in attendance.visible(user).order_by(Attendance.date)],
        "messMenu": [menus.get(day) or {"day": day, **empty} for day in DAYS],
        "messFeedback": newest(mess.visible_feedback(user), MessFeedback),
        "fees": newest(fees.visible(user), Fee),
        "gatepasses": newest(gatepass.visible(user), GatePass),
        "leaves": newest(office.Leave.visible(user), LeaveRequest),
        "staff": [staff.show(user, row) for row in staff.visible(user).order_by(Staff.id)],
        "complaints": newest(complaints.visible(user), Complaint),
        "notices": [row.to_dict() for row in Notice.query.order_by(Notice.pinned.desc(), Notice.created_at.desc())],
        "visitors": newest(office.Visitors.visible(user), Visitor),
        "events": [row.to_dict() for row in Event.query.order_by(Event.date)],
        "inventory": newest(office.Inventory.visible(user), InventoryItem),
        "notifications": [{**row.to_dict(), "roles": [user.role.lower()]}
                          for row in Notification.query.filter_by(user_id=user.id).order_by(Notification.id.desc()).limit(25)],
        "activities": [{"id": f"ACT-{row.id}", "icon": ICONS.get(row.module, "bi-info-circle"), "tone": TONES[row.severity], "title": row.action,
                        "time": ago(row.created_at)} for row in logs.filter(ActivityLog.module != "Security").limit(20)] if user.role in OFFICE else [],
        "auditLogs": [row.to_dict() for row in logs.limit(500)] if user.role == "ADMIN" else [],
        "meta": {**HOSTEL, "pendingApprovals": warden.waiting_count(user) if user.role in OFFICE else 0},
    }


# ------------------------------------------------------------ changes from the pages

# name in the page: (how to find a visible row, save, remove)
MODULES = {
    "students": (student.visible, student.save, student.remove),
    "rooms": (rooms.visible, rooms.save, rooms.remove),
    "fees": (fees.visible, fees.save_from_page, None),
    "gatepasses": (gatepass.visible, gatepass.save, None),
    "complaints": (complaints.visible, complaints.save, None),
    "staff": (staff.visible, staff.save, staff.remove),
    "notices": (notices.visible, notices.save, notices.remove),
    "messFeedback": (mess.visible_feedback, mess.save_feedback, None),
    "leaves": (office.Leave.visible, office.Leave.save, None),
    "visitors": (office.Visitors.visible, office.Visitors.save, office.Visitors.remove),
    "events": (office.Events.visible, office.Events.save, office.Events.remove),
    "inventory": (office.Inventory.visible, office.Inventory.save, office.Inventory.remove),
}


@bp.post("/api/store/sync")
@login_required
def sync():
    """Saves all changes of a page together, or none of them."""
    data = body()
    changes, reads = data.get("ops") or [], data.get("reads") or []
    if not isinstance(changes, list) or not isinstance(reads, list) or len(changes) > 2000 or len(reads) > 100:
        raise ApiError("Invalid request.")
    changed_students, marked_days = [], set()
    for change in changes:
        if not isinstance(change, dict):
            raise ApiError("Invalid request.")
        name, item = change.get("collection"), change.get("data")
        if change.get("op") != "delete" and not isinstance(item, dict):
            raise ApiError("Invalid request.")
        if name in ("attendance", "messMenu") and change.get("op") == "upsert":
            _save_by_key(name, item, marked_days)
        elif name in MODULES:
            row = _save_change(name, change)
            if name == "students":
                changed_students.append(row)
        else:
            raise ApiError("You do not have permission to change this.", 403)
    if marked_days:
        log(current_user, f"Saved attendance for {', '.join(sorted(marked_days))}", "Attendance", "Success")
    numbers = [int(r[3:]) for r in reads if isinstance(r, str) and r.startswith("NF-") and r[3:].isdigit()]
    if numbers:
        Notification.query.filter(Notification.user_id == current_user.id, Notification.id.in_(numbers)).update({"is_read": True})
    db.session.commit()
    for row in changed_students:
        student.after_commit(row)
    return ok(message="Saved.")


def _save_change(name, change):
    visible, save, remove = MODULES[name]
    item = change.get("data") or {}
    key = str(change.get("key") if change.get("op") == "delete" else item.get("id") or "")
    row = None if name == "visitors" and change.get("isNew") else visible(current_user).filter_by(id=key).first()
    if name == "visitors" and not row and not change.get("isNew"):
        row = office.Visitors.still_inside(current_user, item)
    if change.get("op") == "delete":
        if not remove:
            raise ApiError("This cannot be deleted.", 403)
        if row:
            remove(current_user, row)
            db.session.flush()
        return row
    if not row and not change.get("isNew"):
        raise ApiError("This record was removed by someone else. The page will refresh.", 409)
    if row and change.get("isNew"):
        raise ApiError("A record with this ID already exists. Please try again.", 409)
    row = save(current_user, item, row)
    db.session.flush()
    return row


def _save_by_key(name, item, marked_days):
    """Attendance has one row per student and day, the menu one per day. Saving again replaces it."""
    if name == "messMenu":
        mess.save_menu(current_user, item, MessMenu.query.filter_by(day=item.get("day")).first())
        return
    old = Attendance.query.filter_by(student_id=item.get("studentId"), date=item.get("date")).first() if item.get("date") else None
    marked_days.add(str(attendance.save(current_user, item, old).date))


# ------------------------------------------------------------ public website

@bp.post("/api/register")
def register():
    """The registration form. The student can login after the admin has approved it."""
    limit("register", 30, 3600)
    form = request.form
    year = choice(form, "year", "year", student.YEARS)
    first = student.YEARS.index(year) * 2 + 1
    gender = choice(form, "gender", "gender", student.HOSTELS)
    values = {
        "name": person_name(form), "enrollment_no": enrollment(form, "enrollment"), "email": email(form), "phone": mobile(form),
        "course": choice(form, "course", "course", student.COURSES), "branch": text(form, "branch", "Branch", 80), "year": year,
        "semester": choice(form, "semester", "semester for your year", (f"Sem {first}", f"Sem {first + 1}")), "gender": gender,
        "hostel_type": choice(form, "hostel", "hostel", student.HOSTELS[gender]),
    }
    password = auth_service.new_password(form)
    if password != form.get("confirm"):
        raise ApiError("The passwords do not match.", field="confirm")
    # A student the office has added already may register to get a login
    if not registration_service.without_login(values["email"], values["enrollment_no"]):
        registration_service.check_free(values["email"], values["enrollment_no"])
    if Registration.query.filter((Registration.email == values["email"]) | (Registration.enrollment_no == values["enrollment_no"]),
                                 Registration.status == "pending", Registration.source == "online").first():
        raise ApiError("You have already registered. Please wait for the admin's approval.", 409, "email")
    # The office's own entry for this student is replaced by this one
    Registration.query.filter_by(source="office", email=values["email"], status="pending").update(
        {"status": "rejected", "review_note": "Replaced by the student's own registration."})
    row = Registration(source="online", registered_by="Student (online form)", password_hash=auth_service.hash_password(password), **values)
    db.session.add(row)
    notify_roles(["ADMIN"], "notice", "New Student Registration", f"{row.name} ({row.course}, {row.year}) is waiting for approval.", "pages/approvals.html")
    log(None, f"New registration of {row.name} ({row.enrollment_no})", "Registrations")
    db.session.commit()
    reference = f"REG-{row.id:05d}"
    registration_service.email_admin_later()
    return ok({"reference": reference}, "Registration sent.", 201, reference=reference)


@bp.get("/api/health")
def health():
    db.session.execute(db.text("SELECT 1"))
    return ok({"database": "connected"}, "The server is running.")
