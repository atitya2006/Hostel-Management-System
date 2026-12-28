"""Creates the Flask application of the SISTec Hostel Management System."""
from flask import Flask, request
from sqlalchemy.exc import IntegrityError, OperationalError
from werkzeug.exceptions import HTTPException

from .config import BACKEND, load_config
from .extensions import bcrypt, db, jwt, migrate
from .utils.helpers import ApiError, fail


def create_app(changes=None):
    """`changes` replaces single settings; the tests use it."""
    app = Flask(__name__, static_folder=None)
    app.config.update(load_config())
    app.config.update(changes or {})
    if not app.config["SECRET_KEY"] or not app.config["JWT_SECRET_KEY"]:
        raise RuntimeError("SECRET_KEY and JWT_SECRET_KEY are missing in backend/.env. Run  python run.py setup")

    db.init_app(app)
    migrate.init_app(app, db, directory=str(BACKEND / "migrations"))
    jwt.init_app(app)
    bcrypt.init_app(app)

    from . import models  # noqa: F401  (Flask-Migrate must know the tables)
    from .routes import register_routes
    from .services import auth_service  # noqa: F401  (connects the login tokens to the users table)
    register_routes(app)
    register_errors(app)

    @app.before_request
    def block_other_websites():
        # A page of another website cannot send this header, so it cannot misuse someone's login cookie
        if request.method in ("POST", "PUT", "PATCH", "DELETE") and "Authorization" not in request.headers \
                and app.config["JWT_ACCESS_COOKIE_NAME"] in request.cookies \
                and request.headers.get("X-Requested-With") != "HMS":
            return fail("Request blocked.", 403)

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    return app


def register_errors(app):
    """Every error is answered as JSON, and nothing half-finished stays in the database."""

    @app.errorhandler(ApiError)
    def our_error(error):
        db.session.rollback()
        return fail(error.message, error.status, error.field)

    @app.errorhandler(IntegrityError)
    def duplicate(error):
        db.session.rollback()
        app.logger.warning("Refused by the database: %s", error.orig)
        return fail("This record already exists or is still in use.", 409)

    @app.errorhandler(OperationalError)
    def database_problem(error):
        db.session.rollback()
        app.logger.error("Database problem: %s", error.orig)
        if error.orig.args[0] in (1205, 1213):
            return fail("Someone else was saving at the same time. Please try again.", 409)
        return fail("The database is not reachable. Please try again later.", 503)

    @app.errorhandler(HTTPException)
    def http_error(error):
        if not request.path.startswith("/api/"):
            return error
        texts = {404: "Not found.", 405: "This method is not allowed here.", 413: "The upload is too large."}
        return fail(texts.get(error.code, error.description), error.code)

    @app.errorhandler(Exception)
    def unexpected(error):
        db.session.rollback()
        app.logger.exception("Unexpected error")
        return fail("Something went wrong on the server. Please try again.", 500)
