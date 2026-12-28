"""Weekly mess menu, and feedback about the food."""
from flask import Blueprint
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import MessFeedback, MessMenu
from ..models.mess import DAYS
from ..services.activity_service import log
from ..utils.decorators import EVERYONE, OFFICE, allow, login_required, roles_required
from ..utils.helpers import ApiError, body, choice, given_id, ok, pages, text, whole_number

bp = Blueprint("mess", __name__, url_prefix="/api/mess")


def save_menu(user, data, menu=None):
    allow(user, "ADMIN", "WARDEN", "STAFF")
    if menu is None:
        allow(user, *OFFICE)
        menu = MessMenu(day=choice(data, "day", "day", DAYS))
        if MessMenu.query.filter_by(day=menu.day).first():
            raise ApiError(f"There is already a menu for {menu.day}.", 409, "day")
        db.session.add(menu)
    menu.category = text(data, "category", "Category", 40, plain=True)
    menu.breakfast = text(data, "breakfast", "Breakfast", 300)
    menu.lunch = text(data, "lunch", "Lunch", 300)
    menu.dinner = text(data, "dinner", "Dinner", 300)
    log(user, f"Saved the mess menu of {menu.day}", "Mess")
    return menu


def visible_feedback(user):
    return MessFeedback.query.filter_by(user_id=user.id) if user.role == "STUDENT" else MessFeedback.query


def save_feedback(user, data, row=None):
    allow(user, *EVERYONE)
    if row:
        raise ApiError("Feedback cannot be changed.", 403)
    row = MessFeedback(id=given_id(data, "FB", MessFeedback), user_id=user.id, meal=choice(data, "meal", "meal", ("Breakfast", "Lunch", "Dinner")),
                       rating=whole_number(data, "rating", "Rating", 1, 5), comment=text(data, "comment", "Comment", 500, False))
    db.session.add(row)
    return row


def _menu(menu_id):
    menu = db.session.get(MessMenu, menu_id)
    if not menu:
        raise ApiError("Menu not found.", 404)
    return menu


@bp.post("/menu")
@roles_required(*OFFICE)
def create_menu():
    """{"day": "Monday", "category": "Vegetarian", "breakfast": "...", "lunch": "...", "dinner": "..."}"""
    menu = save_menu(current_user, body())
    db.session.commit()
    return ok(menu.to_dict(), "Menu added.", 201)


@bp.get("/menu")
@login_required
def menus():
    return ok([menu.to_dict() for menu in MessMenu.query.order_by(MessMenu.day)])


@bp.put("/menu/<int:menu_id>")
@roles_required("ADMIN", "WARDEN", "STAFF")
def update_menu(menu_id):
    menu = _menu(menu_id)
    save_menu(current_user, {**menu.to_dict(), **body()}, menu)
    db.session.commit()
    return ok(menu.to_dict(), "Menu updated.")


@bp.delete("/menu/<int:menu_id>")
@roles_required(*OFFICE)
def delete_menu(menu_id):
    menu = _menu(menu_id)
    log(current_user, f"Removed the mess menu of {menu.day}", "Mess", "Warning")
    db.session.delete(menu)
    db.session.commit()
    return ok(message="Menu removed.")


@bp.post("/feedback")
@login_required
def create_feedback():
    """{"meal": "Lunch", "rating": 4, "comment": "..."}"""
    row = save_feedback(current_user, body())
    db.session.commit()
    return ok(row.to_dict(), "Thank you for your feedback.", 201)


@bp.get("/feedback")
@login_required
def feedback():
    return pages(visible_feedback(current_user).order_by(MessFeedback.created_at.desc()))
