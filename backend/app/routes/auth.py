"""Login, logout, passwords and the own profile."""
from datetime import datetime

from flask import Blueprint, request
from flask_jwt_extended import current_user, verify_jwt_in_request

from ..extensions import db
from ..models import PasswordReset, Registration
from ..services import auth_service, email_service
from ..services.activity_service import log, notify_roles
from ..utils.decorators import limit, login_required
from ..utils.helpers import ApiError, body, mobile, ok, person_name

bp = Blueprint("auth", __name__, url_prefix="/api")


def dashboard(user):
    return f"/{user.role.lower()}-dashboard.html"


@bp.post("/login")
@bp.post("/auth/login")
def login():
    """{"identifier": "email or user ID", "password": "...", "role": "admin", "remember": true}"""
    data = body()
    name, password = str(data.get("identifier") or data.get("email") or "").strip(), str(data.get("password") or "")
    if not name or not password:
        raise ApiError("Please enter your email or user ID and password.")
    limit("login", 60, 600)
    limit(f"login {name.lower()[:190]}", 8, 600)
    user = auth_service.find_user(name)
    if not auth_service.check_password(user and user.password_hash, password):
        _explain_registration(name, password)
        raise ApiError("Incorrect email / user ID or password.", 401)
    if not user.is_active:
        raise ApiError("This account is disabled. Please contact the hostel office.", 403)
    if data.get("role") and str(data["role"]).upper() != user.role:
        raise ApiError("This account has a different role. Please select the correct role.", 403)

    remember = data.get("remember") is True
    token = auth_service.make_token(user, remember)
    user.last_login_at = datetime.now()
    log(user, f"{user.name} signed in", "Security")
    db.session.commit()
    if auth_service.from_website():
        response, status = ok({"user": user.to_dict()}, "Login successful.", redirect=dashboard(user), name=user.name)
        auth_service.give_cookie(response, token, remember)
        return response, status
    return ok({"access_token": token, "token_type": "Bearer", "user": user.to_dict()}, "Login successful.")


def _explain_registration(name, password):
    """Someone who has registered and knows the password may see how far the request is."""
    row = Registration.query.filter((Registration.email == name) | (Registration.enrollment_no == name), Registration.source == "online",
                                    Registration.status != "approved").order_by(Registration.id.desc()).first()
    if not row or not auth_service.check_password(row.password_hash, password):
        return
    if row.status == "pending":
        raise ApiError("Your registration is waiting for admin approval. You can login once it is approved.", 403)
    raise ApiError(f"Your registration was not approved. Reason: {row.review_note} You may register again.", 403)


@bp.post("/logout")
@bp.post("/auth/logout")
@login_required
def logout():
    response, status = ok(message="You are signed out.")
    auth_service.logout(response)
    db.session.commit()
    return response, status


@bp.get("/auth/me")
@login_required
def me():
    return ok(current_user.to_dict())


@bp.get("/me")
def website_me():
    """For pages that anyone may open, so having no login is not an error here."""
    try:
        verify_jwt_in_request()
    except Exception:
        return ok(user=None)
    return ok(user={"name": current_user.name, "role": current_user.role.lower(), "dashboard": dashboard(current_user)})


@bp.post("/me/profile")
@bp.put("/auth/profile")
@login_required
def update_profile():
    data, user = body(), current_user
    user.phone = mobile(data, required=False)
    if user.role != "STUDENT":  # a student's name comes from the college records
        user.name = person_name(data)
    record = user.student or user.staff
    if record:
        record.name, record.phone = user.name, user.phone
    db.session.commit()
    return ok(user.to_dict(), "Profile updated.")


@bp.post("/me/password")
@bp.put("/auth/change-password")
@login_required
def change_password():
    """{"current": "old password", "password": "new password"}"""
    data, user = body(), current_user
    limit(f"password {user.id}", 8, 600)
    if not auth_service.check_password(user.password_hash, str(data.get("current") or "")):
        raise ApiError("The current password is not correct.", 403, "current")
    auth_service.set_password(user, auth_service.new_password(data))
    log(user, f"{user.name} changed their password", "Security", "Warning")
    db.session.commit()
    # This device stays signed in with a new token, all others are signed out
    token = auth_service.make_token(user)
    if auth_service.from_website() and "Authorization" not in request.headers:
        response, status = ok(message="Password changed.")
        auth_service.give_cookie(response, token, False)
        return response, status
    return ok({"access_token": token}, "Password changed.")


@bp.post("/forgot-password")
def forgot_password():
    limit("forgot", 10, 3600)
    user = auth_service.find_user(body().get("identifier"))
    if user and user.is_active:
        waiting = PasswordReset.query.filter_by(user_id=user.id, status="requested").first()
        if email_service.is_ready():
            link = auth_service.password_link(user)
            db.session.commit()
            email_service.send_later(user.email, "Set your SISTec Hostel password",
                                     [f"This link works once, for {auth_service.RESET_MINUTES} minutes. If you did not ask for it, ignore this email."],
                                     link=link, button="Set password")
        elif not waiting:  # the office creates the link instead
            db.session.add(PasswordReset(user_id=user.id, status="requested"))
            notify_roles(["ADMIN", "WARDEN"] if user.role == "STUDENT" else ["ADMIN"], "notice", "Password Request",
                         f"{user.name} ({user.id}) needs a password link.", "pages/approvals.html?tab=resets")
            db.session.commit()
    # The same answer in every case, so nobody can find out which accounts exist
    return ok(message="If this account exists, a password link will be sent.")


@bp.post("/reset-password/check")
def check_reset_link():
    limit("reset", 30, 600)
    return ok(name=auth_service.open_link(body().get("token")).user.name)


@bp.post("/reset-password")
def reset_password():
    limit("reset", 30, 600)
    data = body()
    password = auth_service.new_password(data)
    row = auth_service.open_link(data.get("token"), lock=True)
    row.status, row.token_hash = "used", None
    auth_service.set_password(row.user, password)
    db.session.commit()
    return ok(message="Password saved.")
