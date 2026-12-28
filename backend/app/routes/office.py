"""The smaller modules of the frontend: leave, visitors, calendar and inventory.

All four have the same addresses:  GET and POST /api/<name>,  PUT and DELETE /api/<name>/<id>
"""
import re
from datetime import date, datetime

from flask import Blueprint
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Event, InventoryItem, LeaveRequest, Visitor
from ..services.activity_service import log, notify_roles, notify_user
from ..utils.decorators import OFFICE, allow, login_required
from ..utils.helpers import ApiError, body, choice, day, given_id, new_id, ok, pages, person_name, text, whole_number
from . import student as students

bp = Blueprint("office", __name__, url_prefix="/api")


def contact_number(data, field, label):
    value = text(data, field, label, 25)
    if not re.fullmatch(r"\+?[\d\s()\-]{6,25}", value):
        raise ApiError(f"{label} is not valid.", field=field)
    return value


class Leave:
    model = LeaveRequest

    @staticmethod
    def visible(user):
        if user.role == "STUDENT":
            return LeaveRequest.query.filter_by(student_id=user.record_id)
        return LeaveRequest.query if user.role in OFFICE else LeaveRequest.query.filter(db.false())

    @staticmethod
    def save(user, data, row=None):
        if row:  # only the decision can change
            return Leave.decide(user, data, row)
        allow(user, "STUDENT")
        first, last = day(data, "fromDate", "first day"), day(data, "toDate", "last day")
        if first < date.today():
            raise ApiError("Leave cannot start in the past.", field="fromDate")
        if not 0 <= (last - first).days <= 180:
            raise ApiError("The last day must be after the first day, and at most 180 days later.", field="toDate")
        row = LeaveRequest(id=given_id(data, "LV", LeaveRequest), student_id=user.record_id, from_date=first, to_date=last,
                           type=choice(data, "type", "type", ("Home visit", "Medical", "Family function", "Vacation", "Other")),
                           reason=text(data, "reason", "Reason", 500), contact=contact_number(data, "contact", "Contact number"))
        db.session.add(row)
        notify_roles(OFFICE, "gatepass", "New Leave Request", f"{user.name} asks for leave from {first:%d %b} to {last:%d %b}.", "pages/leave.html")
        log(user, f"Asked for leave {row.id}", "Leave")
        return row

    @staticmethod
    def decide(user, data, row):
        allow(user, *OFFICE)
        status = data.get("status")
        if status == row.status:
            return row
        if row.status != "Pending" or status not in ("Approved", "Rejected"):
            raise ApiError(f"This request is already {row.status.lower()}." if row.status != "Pending" else "Please choose Approved or Rejected.", 409)
        row.status, row.reviewed_by = status, user.name
        notify_user(row.student.user_id, "gatepass", f"Leave {status}", f"Your leave {row.id} was {status.lower()} by {user.name}.", "pages/leave.html")
        log(user, f"{status} leave {row.id}", "Leave", "Success" if status == "Approved" else "Warning")
        return row

    @staticmethod
    def remove(user, row):
        raise ApiError("Leave requests stay in the history.", 403)


class Visitors:
    model = Visitor

    @staticmethod
    def visible(user):
        return Visitor.query.filter_by(student_id=user.record_id) if user.role == "STUDENT" else Visitor.query

    @staticmethod
    def still_inside(user, data):
        """Finds a visitor by name, phone and student: the page does not know our ID until it reloads."""
        return Visitors.visible(user).filter_by(name=data.get("name"), phone=data.get("phone"), student_id=data.get("studentId"),
                                                check_out=None).order_by(Visitor.created_at.desc()).first()

    @staticmethod
    def save(user, data, row=None):
        allow(user, "ADMIN", "WARDEN", "STAFF")
        is_new = row is None
        if is_new:
            # The page has only 89 different IDs, so the ID and both times come from the server
            row = Visitor(id=new_id("VIS"), check_in=datetime.now())
        row.student_id = students.find(user, data.get("studentId")).id
        row.name, row.phone = person_name(data, label="Visitor name"), contact_number(data, "phone", "Contact number")
        row.relation = text(data, "relation", "Relation", 40, False, plain=True)
        row.purpose, row.id_proof = text(data, "purpose", "Purpose", 300), text(data, "idProof", "ID proof", 60, False)
        leaves = data.get("status") == "Checked Out" and not row.check_out
        if leaves:
            row.check_out = datetime.now()
        db.session.add(row)
        log(user, f"Visitor {row.name} {'checked in' if is_new else 'checked out' if leaves else 'updated'}", "Visitors")
        return row

    @staticmethod
    def remove(user, row):
        allow(user, *OFFICE)
        log(user, f"Removed visitor {row.name}", "Visitors", "Warning")
        db.session.delete(row)


class Events:
    model = Event

    @staticmethod
    def visible(_user):
        return Event.query

    @staticmethod
    def save(user, data, row=None):
        allow(user, *OFFICE)
        row = row or Event(id=given_id(data, "EVT", Event))
        row.title, row.date = text(data, "title", "Title", 200, shortest=3), day(data, "date", "date")
        row.category = text(data, "category", "Category", 40, False, plain=True) or "Event"
        row.audience = text(data, "audience", "Audience", 120, False) or "All Residents"
        row.description = text(data, "description", "Description", 1000, False)
        db.session.add(row)
        log(user, f"Saved event: {row.title}", "Calendar")
        return row

    @staticmethod
    def remove(user, row):
        allow(user, *OFFICE)
        log(user, f"Removed event: {row.title}", "Calendar", "Warning")
        db.session.delete(row)


class Inventory:
    model = InventoryItem
    CATEGORIES = ("Furniture", "Electrical", "Bedding", "Kitchen", "Cleaning", "Sports", "Safety", "Other")

    @staticmethod
    def visible(user):
        return InventoryItem.query.filter(db.false()) if user.role == "STUDENT" else InventoryItem.query

    @staticmethod
    def save(user, data, row=None):
        allow(user, "ADMIN", "WARDEN", "STAFF")
        if user.role in OFFICE:
            row = row or InventoryItem(id=given_id(data, "INV", InventoryItem))
            row.name, row.block = text(data, "name", "Item name", 120), text(data, "block", "Place", 80)
            row.category = choice(data, "category", "category", Inventory.CATEGORIES)
            row.min_quantity = whole_number(data, "minQuantity", "Minimum", 0, 100_000, 0)
        elif row is None:
            raise ApiError("Only the hostel office can add items.", 403)
        # Hostel staff count the stock; they do not change what the item is
        row.quantity = whole_number(data, "quantity", "Quantity", 0, 100_000)
        row.condition = choice(data, "condition", "condition", ("Good", "Needs repair", "Damaged"), "Good")
        row.updated_on = date.today()
        db.session.add(row)
        log(user, f"Saved {row.name}: {row.quantity} in stock", "Inventory")
        return row

    @staticmethod
    def remove(user, row):
        allow(user, *OFFICE)
        log(user, f"Removed item {row.name}", "Inventory", "Warning")
        db.session.delete(row)


def add_routes(name, module):
    """The same five steps for each module; who may do what is decided in its save() and remove()."""

    def find(row_id):
        row = module.visible(current_user).filter_by(id=row_id).first()
        if not row:
            raise ApiError("Record not found.", 404)
        return row

    @login_required
    def index():
        return pages(module.visible(current_user).order_by(module.model.created_at.desc()))

    @login_required
    def create():
        row = module.save(current_user, body())
        db.session.commit()
        return ok(row.to_dict(), "Saved.", 201)

    @login_required
    def update(row_id):
        row = find(row_id)
        module.save(current_user, {**row.to_dict(), **body()}, row)
        db.session.commit()
        return ok(row.to_dict(), "Saved.")

    @login_required
    def delete(row_id):
        module.remove(current_user, find(row_id))
        db.session.commit()
        return ok(message="Removed.")

    bp.add_url_rule(f"/{name}", f"{name}_index", index, methods=["GET"])
    bp.add_url_rule(f"/{name}", f"{name}_create", create, methods=["POST"])
    bp.add_url_rule(f"/{name}/<row_id>", f"{name}_update", update, methods=["PUT"])
    bp.add_url_rule(f"/{name}/<row_id>", f"{name}_delete", delete, methods=["DELETE"])


for _name, _module in (("leaves", Leave), ("visitors", Visitors), ("events", Events), ("inventory", Inventory)):
    add_routes(_name, _module)
