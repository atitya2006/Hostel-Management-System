"""Gate passes: students ask, an admin or warden decides."""
from datetime import datetime

from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import GatePass
from ..services.activity_service import log, notify_roles, notify_user
from ..utils.decorators import OFFICE, allow, roles_required
from ..utils.helpers import ApiError, body, day_time, given_id, ok, pages, text

bp = Blueprint("gatepass", __name__, url_prefix="/api/gatepass")
PAGE = "pages/gatepass.html"


def visible(user):
    if user.role == "STUDENT":
        return GatePass.query.filter_by(student_id=user.record_id)
    return GatePass.query if user.role in OFFICE else GatePass.query.filter(db.false())


def save(user, data, row=None):
    """A student sends a new request; for an existing one only the decision of the office is saved."""
    if row:
        return decide(user, row.id, data.get("status")) if data.get("status") != row.status else row
    allow(user, "STUDENT")
    departure, back = day_time(data, "departure", "departure time"), day_time(data, "expectedReturn", "return time")
    if back <= departure:
        raise ApiError("The return time must be after the departure time.", field="expectedReturn")
    if back <= datetime.now():
        raise ApiError("The return time is already over.", field="expectedReturn")
    row = GatePass(id=given_id(data, "GP", GatePass), student_id=user.record_id, departure=departure, expected_return=back,
                   destination=text(data, "destination", "Destination", 150), reason=text(data, "reason", "Reason", 500))
    db.session.add(row)
    notify_roles(OFFICE, "gatepass", "New Gate Pass Request", f"{user.name} wants to go to {row.destination}.", PAGE)
    log(user, f"Asked for gate pass {row.id}", "Gate Pass")
    return row


def decide(user, row_id, status):
    allow(user, *OFFICE)
    if status not in ("Approved", "Rejected"):
        raise ApiError("Please choose Approved or Rejected.", field="status")
    row = GatePass.query.filter_by(id=row_id).with_for_update().populate_existing().first()
    if not row:
        raise ApiError("Gate pass not found.", 404)
    if row.status != "Pending":
        raise ApiError(f"This gate pass is already {row.status.lower()}.", 409)
    row.status, row.approved_by, row.reviewed_by = status, user.id, user.name
    notify_user(row.student.user_id, "gatepass", f"Gate Pass {status}", f"Your gate pass {row.id} was {status.lower()} by {user.name}.", PAGE)
    log(user, f"{status} gate pass {row.id}", "Gate Pass", "Success" if status == "Approved" else "Warning")
    return row


@bp.post("")
@roles_required("STUDENT")
def apply():
    """{"destination": "...", "reason": "...", "departure": "2026-12-26T10:00", "expectedReturn": "2026-12-26T18:00"}"""
    row = save(current_user, body())
    db.session.commit()
    return ok(row.to_dict(), "Gate pass requested.", 201)


@bp.get("")
@roles_required(*OFFICE)
def index():
    query = visible(current_user)
    if request.args.get("status"):
        query = query.filter_by(status=request.args["status"])
    return pages(query.order_by(GatePass.created_at.desc()))


@bp.get("/my-requests")
@roles_required("STUDENT")
def my_requests():
    return pages(visible(current_user).order_by(GatePass.created_at.desc()))


@bp.put("/approve/<row_id>")
@roles_required(*OFFICE)
def approve(row_id):
    row = decide(current_user, row_id, "Approved")
    db.session.commit()
    return ok(row.to_dict(), "Gate pass approved.")


@bp.put("/reject/<row_id>")
@roles_required(*OFFICE)
def reject(row_id):
    row = decide(current_user, row_id, "Rejected")
    db.session.commit()
    return ok(row.to_dict(), "Gate pass rejected.")
