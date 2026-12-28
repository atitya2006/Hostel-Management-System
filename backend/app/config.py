"""Reads the settings from backend/.env."""
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import URL

BACKEND = Path(__file__).resolve().parent.parent
FRONTEND = BACKEND.parent / "frontend"
ENV_FILE = BACKEND / ".env"

# Shown in the header and on receipts of the dashboards
HOSTEL = {
    "institution": "Sagar Institute of Science & Technology (SISTec), Bhopal",
    "hostelName": "SISTec Hostel",
    "academicYear": "2026-27",
    "currency": "₹",
    "monthlyHostelFee": 8500,
}


def load_config():
    load_dotenv(ENV_FILE)
    env = os.environ.get
    production = env("FLASK_ENV") == "production"
    return {
        "SECRET_KEY": env("SECRET_KEY", ""),
        "MAX_CONTENT_LENGTH": 12 * 1024 * 1024,   # whole request
        "MAX_FILE_SIZE": 3 * 1024 * 1024,         # one uploaded file
        "UPLOAD_FOLDER": Path(env("UPLOAD_FOLDER") or BACKEND / "uploads"),

        # Database
        "DB_PASSWORD": env("DB_PASSWORD", ""),
        "SQLALCHEMY_DATABASE_URI": URL.create(
            "mysql+pymysql", username=env("DB_USER") or None, password=env("DB_PASSWORD") or None,
            host=env("DB_HOST") or "127.0.0.1", port=int(env("DB_PORT") or 3306),
            database=env("DB_NAME") or "sistec_hostel_db", query={"charset": "utf8mb4"}),
        # READ COMMITTED: after waiting for a lock we see what the other person has just saved
        "SQLALCHEMY_ENGINE_OPTIONS": {"pool_pre_ping": True, "pool_recycle": 280, "isolation_level": "READ COMMITTED"},

        # Login tokens: the website keeps them in a cookie that JavaScript cannot read,
        # other clients (Postman, mobile app) send them as "Authorization: Bearer <token>"
        "JWT_SECRET_KEY": env("JWT_SECRET_KEY", ""),
        "JWT_TOKEN_LOCATION": ["headers", "cookies"],
        "JWT_ACCESS_TOKEN_EXPIRES": timedelta(hours=12),
        "REMEMBER_ME": timedelta(days=14),
        "JWT_COOKIE_SECURE": env("COOKIE_SECURE", "1" if production else "0") == "1",
        "JWT_COOKIE_SAMESITE": "Lax",
        "JWT_COOKIE_CSRF_PROTECT": False,         # app/__init__.py has its own check for this
        "BCRYPT_HANDLE_LONG_PASSWORDS": True,

        # Email
        "ADMIN_EMAIL": env("ADMIN_EMAIL", "").strip().lower(),
        "SMTP_HOST": env("SMTP_HOST") or "smtp.gmail.com",
        "SMTP_PORT": int(env("SMTP_PORT") or 587),
        "SMTP_EMAIL": env("SMTP_EMAIL", "").strip(),
        "SMTP_PASSWORD": env("SMTP_PASSWORD", "").replace(" ", ""),
        "PUBLIC_URL": (env("PUBLIC_URL") or "http://127.0.0.1:5000").rstrip("/"),
    }
