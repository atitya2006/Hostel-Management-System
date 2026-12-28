"""Passwords, login tokens and password links."""
import hashlib
import re
import secrets
from datetime import datetime, timedelta

from flask import current_app, request
from flask_jwt_extended import create_access_token, get_jwt, set_access_cookies, unset_jwt_cookies

from ..extensions import bcrypt, db, jwt
from ..models import BlockedToken, PasswordReset, Student, User
from ..utils.helpers import ApiError, fail

RESET_MINUTES = 60
_NO_ACCOUNT_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZbLw3m6QbE5nq0N0g8kq8e1Yb3v7hK"


# ------------------------------------------------------------ passwords

def hash_password(password):
    return bcrypt.generate_password_hash(password).decode()


def check_password(user_hash, password):
    """Takes equally long when the account does not exist, so nobody can find out which ones do."""
    try:
        return bcrypt.check_password_hash(user_hash or _NO_ACCOUNT_HASH, password) and bool(user_hash)
    except ValueError:
        return False


def new_password(data, field="password"):
    """Checks a password that someone has chosen."""
    password = data.get(field)
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ApiError("The password must have at least 8 characters.", field=field)
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise ApiError("The password must have at least one letter and one number.", field=field)
    return password


def set_password(user, password):
    user.password_hash = hash_password(password)
    user.token_version += 1  # all older logins end


# ------------------------------------------------------------ login tokens

def find_user(name):
    """By email, user ID or enrollment number."""
    name = str(name or "").strip()[:190]
    user = User.query.filter((User.email == name) | (User.id == name)).first()
    return user or User.query.join(Student).filter(Student.enrollment_no == name).first()


def make_token(user, remember=False):
    lifetime = current_app.config["REMEMBER_ME"] if remember else current_app.config["JWT_ACCESS_TOKEN_EXPIRES"]
    return create_access_token(user.id, expires_delta=lifetime,
                               additional_claims={"role": user.role, "version": user.token_version, "remember": bool(remember)})


def from_website():
    """The pages send this header. They get the token as a cookie instead of as text."""
    return request.headers.get("X-Requested-With") == "HMS"


def give_cookie(response, token, remember):
    # Without "remember me" the cookie disappears when the browser closes
    max_age = int(current_app.config["REMEMBER_ME"].total_seconds()) if remember else None
    set_access_cookies(response, token, max_age=max_age)


def logout(response):
    token = get_jwt()
    db.session.merge(BlockedToken(jti=token["jti"], expires_at=datetime.fromtimestamp(token["exp"])))
    BlockedToken.query.filter(BlockedToken.expires_at < datetime.now()).delete()
    unset_jwt_cookies(response)


@jwt.token_in_blocklist_loader
def token_has_ended(_header, token):
    user = db.session.get(User, token["sub"])
    if not user or not user.is_active or user.token_version != token.get("version"):
        return True
    return db.session.get(BlockedToken, token["jti"]) is not None


@jwt.user_lookup_loader
def user_of_token(_header, token):
    return db.session.get(User, token["sub"])


@jwt.unauthorized_loader
@jwt.invalid_token_loader
def not_signed_in(_reason):
    return fail("Please sign in to continue.", 401)


@jwt.expired_token_loader
@jwt.revoked_token_loader
def login_ended(_header, _token):
    return fail("Your login has ended. Please sign in again.", 401)


# ------------------------------------------------------------ password links

def hash_link(token):
    return hashlib.sha256(str(token or "").encode()).hexdigest()


def password_link(user):
    """A link that works once. It replaces older links and requests of this person."""
    PasswordReset.query.filter(PasswordReset.user_id == user.id, PasswordReset.status.in_(("requested", "issued"))).update({"status": "dismissed"})
    token = secrets.token_urlsafe(32)
    db.session.add(PasswordReset(user_id=user.id, status="issued", token_hash=hash_link(token),
                                 expires_at=datetime.now() + timedelta(minutes=RESET_MINUTES)))
    # After the # sign, because browsers do not send that part to servers
    return f"{current_app.config['PUBLIC_URL']}/reset-password.html#{token}"


def open_link(token, lock=False):
    query = PasswordReset.query.filter_by(token_hash=hash_link(token), status="issued").filter(PasswordReset.expires_at > datetime.now())
    row = (query.with_for_update() if lock else query).first()
    if not row or not row.user.is_active:
        raise ApiError("This link has expired or was already used. Please ask for a new one.", 410)
    return row
