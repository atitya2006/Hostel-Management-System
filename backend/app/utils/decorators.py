"""Who may open a route. The check always happens here on the server, never only in the browser."""
import time
from collections import defaultdict
from functools import wraps

from flask import request
from flask_jwt_extended import current_user, verify_jwt_in_request

from .helpers import ApiError

ADMIN, WARDEN, STUDENT, STAFF = "ADMIN", "WARDEN", "STUDENT", "STAFF"
OFFICE = (ADMIN, WARDEN)
EVERYONE = (ADMIN, WARDEN, STUDENT, STAFF)


def allow(user, *roles):
    if user.role not in roles:
        raise ApiError("You do not have permission to do this.", 403)


def roles_required(*roles):
    """@roles_required("ADMIN") - needs a login with one of these roles."""
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            allow(current_user, *roles)
            return view(*args, **kwargs)
        return wrapper
    return decorator


login_required = roles_required(*EVERYONE)

_attempts = defaultdict(list)


def limit(name, times, seconds):
    """Stops people who try passwords again and again."""
    now, key = time.time(), (name, request.remote_addr)
    _attempts[key] = [t for t in _attempts[key] if t > now - seconds]
    if len(_attempts[key]) >= times:
        raise ApiError("Too many attempts. Please wait a few minutes and try again.", 429)
    _attempts[key].append(now)
