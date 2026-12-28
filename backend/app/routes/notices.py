"""Notice board: everyone reads, the office writes."""
from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Notice
from ..services.activity_service import log, notify_roles
from ..utils.decorators import EVERYONE, OFFICE, allow, login_required, roles_required
from ..utils.helpers import ApiError, body, choice, given_id, ok, pages, text

bp = Blueprint("notices", __name__, url_prefix="/api/notices")


def visible(_user):
    return Notice.query


def save(user, data, row=None):
    allow(user, *OFFICE)
    is_new = row is None
    if is_new:
        row = Notice(id=given_id(data, "NTC", Notice), posted_by=user.name)
    row.title, row.content = text(data, "title", "Title", 200, shortest=3), text(data, "content", "Content", 5000)
    row.category = text(data, "category", "Category", 40, False, plain=True) or "General"
    row.audience = text(data, "audience", "Audience", 120, False) or "All Residents"
    row.priority = choice(data, "priority", "priority", ("Normal", "Urgent"), "Normal")
    row.pinned = data.get("pinned") is True
    db.session.add(row)
    if is_new:
        notify_roles(EVERYONE, "notice", "New Hostel Notice", row.title, "pages/notices.html")
    log(user, f"{'Published' if is_new else 'Changed'} notice: {row.title}", "Notices", "Success" if is_new else "Info")
    return row


def remove(user, row):
    allow(user, *OFFICE)
    log(user, f"Removed notice: {row.title}", "Notices", "Warning")
    db.session.delete(row)


def _find(notice_id):
    row = db.session.get(Notice, notice_id)
    if not row:
        raise ApiError("Notice not found.", 404)
    return row


@bp.post("")
@roles_required(*OFFICE)
def create():
    """{"title": "...", "content": "...", "priority": "Urgent"}"""
    row = save(current_user, body())
    db.session.commit()
    return ok(row.to_dict(), "Notice published.", 201)


@bp.get("")
@login_required
def index():
    query = Notice.query
    if request.args.get("category"):
        query = query.filter_by(category=request.args["category"])
    return pages(query.order_by(Notice.pinned.desc(), Notice.created_at.desc()))


@bp.get("/<notice_id>")
@login_required
def details(notice_id):
    return ok(_find(notice_id).to_dict())


@bp.put("/<notice_id>")
@roles_required(*OFFICE)
def update(notice_id):
    row = _find(notice_id)
    save(current_user, {**row.to_dict(), **body()}, row)
    db.session.commit()
    return ok(row.to_dict(), "Notice updated.")


@bp.delete("/<notice_id>")
@roles_required(*OFFICE)
def delete(notice_id):
    remove(current_user, _find(notice_id))
    db.session.commit()
    return ok(message="Notice removed.")
