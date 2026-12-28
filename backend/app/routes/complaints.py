"""Complaints: students send them, the office assigns them, hostel staff work on theirs."""
from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Complaint, Staff
from ..services.activity_service import log, notify_roles, notify_user
from ..utils.decorators import OFFICE, allow, roles_required
from ..utils.helpers import ApiError, body, choice, given_id, ok, pages, text

bp = Blueprint("complaints", __name__, url_prefix="/api/complaints")
PAGE = "pages/complaints.html"
CATEGORIES = ("Electrical", "Plumbing", "Internet / Wi-Fi", "Cleanliness", "Mess / Food", "Furniture", "Other")


def visible(user):
    if user.role == "STUDENT":
        return Complaint.query.filter_by(student_id=user.record_id)
    if user.role == "STAFF":  # only the work that was assigned to them
        return Complaint.query.filter_by(staff_id=user.record_id) if user.record_id else Complaint.query.filter(db.false())
    return Complaint.query


def save(user, data, row=None):
    if row:
        return work_on(user, data, row)
    allow(user, "STUDENT")
    row = Complaint(id=given_id(data, "CMP", Complaint), student_id=user.record_id, room=user.student.room_number or "—",
                    category=choice(data, "category", "category", CATEGORIES), priority=choice(data, "priority", "priority", ("Low", "Medium", "High"), "Medium"),
                    subject=text(data, "subject", "Subject", 150), description=text(data, "description", "Description", 1000))
    db.session.add(row)
    notify_roles(OFFICE, "complaint", "New Complaint", f"{row.room}: {row.subject}", PAGE)
    log(user, f"Sent complaint {row.id}", "Complaints")
    return row


def work_on(user, data, row):
    """The office may assign the complaint. The assigned staff member may change the status and the note."""
    allow(user, "ADMIN", "WARDEN", "STAFF")
    old_status, old_staff = row.status, row.staff
    person = _staff(data, row)
    if person is not old_staff:
        if user.role == "STAFF":
            raise ApiError("Only the hostel office can assign a complaint.", 403)
        row.staff = person
        if person:
            notify_user(person.user_id, "complaint", "Complaint Assigned", f"{row.room}: {row.subject}", PAGE)
    row.status = choice(data, "status", "status", ("Pending", "In Progress", "Resolved"))
    row.resolution_note = text(data, "resolutionNote", "Resolution note", 500, False)
    if row.status != old_status:
        notify_user(row.student.user_id, "complaint", f"Complaint {row.status}", f"Your complaint {row.id} is now {row.status.lower()}.", PAGE)
    log(user, f"Updated complaint {row.id}: {row.status}", "Complaints", "Success" if row.status == "Resolved" else "Info")
    return row


def _staff(data, row):
    """`staffId` from other clients, or the name in `assignedTo` from the page."""
    if "staffId" in data:
        if not data["staffId"]:
            return None
        person = db.session.get(Staff, str(data["staffId"]))
        if not person:
            raise ApiError("This staff member does not exist.", 404, "staffId")
        return person
    name = data.get("assignedTo")
    if name in (None, row.staff.name if row.staff else "Unassigned"):
        return row.staff
    if name in ("", "Unassigned"):
        return None
    people = Staff.query.filter_by(name=name).limit(2).all()
    if len(people) != 1:
        raise ApiError("Two staff members have this name." if people else "This staff member does not exist.", 409, "assignedTo")
    return people[0]


@bp.post("")
@roles_required("STUDENT")
def create():
    """{"category": "Electrical", "priority": "High", "subject": "...", "description": "..."}"""
    row = save(current_user, body())
    db.session.commit()
    return ok(row.to_dict(), "Complaint sent.", 201)


@bp.get("")
@roles_required("ADMIN", "WARDEN", "STAFF")
def index():
    """?status= ?category="""
    query = visible(current_user)
    for field in ("status", "category"):
        if request.args.get(field):
            query = query.filter_by(**{field: request.args[field]})
    return pages(query.order_by(Complaint.created_at.desc()))


@bp.get("/my-complaints")
@roles_required("STUDENT")
def my_complaints():
    return pages(visible(current_user).order_by(Complaint.created_at.desc()))


@bp.put("/<row_id>")
@roles_required("ADMIN", "WARDEN", "STAFF")
def update(row_id):
    """{"status": "In Progress", "staffId": "STF-001", "resolutionNote": "..."}"""
    row = visible(current_user).filter_by(id=row_id).with_for_update(of=Complaint).populate_existing().first()
    if not row:
        raise ApiError("Complaint not found.", 404)
    work_on(current_user, {**row.to_dict(), **body()}, row)
    db.session.commit()
    return ok(row.to_dict(), "Complaint updated.")
