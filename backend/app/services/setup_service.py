"""First start: creates the database, the .env file and the first admin."""
import getpass
import os
import re
import secrets

import pymysql

from ..config import BACKEND, ENV_FILE

DATABASE, DB_USER = "sistec_hostel_db", "sistec_hostel_user"
LOCAL = ("127.0.0.1", "localhost")


def is_configured():
    from ..config import load_config
    return bool(load_config()["DB_PASSWORD"])


def create_database():
    """Uses the MySQL root login once. The website gets its own user, who can only open this database."""
    # Another MySQL server: set DB_HOST and DB_PORT before the first start
    host, port, root = os.environ.get("DB_HOST") or "127.0.0.1", int(os.environ.get("DB_PORT") or 3306), "root"
    print("\nSTEP 1 of 2: your MySQL root password. It is used only now and is not saved.")
    print("Click here, type the password and press Enter. Nothing appears while you type; that is normal.")
    for left in (2, 1, 0):
        try:
            connection = pymysql.connect(host=host, port=port, user=root, password=getpass.getpass("MySQL root password: "), connect_timeout=5)
            break
        except pymysql.err.OperationalError as error:
            if error.args[0] != 1045:
                raise SystemExit(f"Could not connect to MySQL: {error.args[1]}")
            print(f"This password is wrong. Tries left: {left}")
    else:
        raise SystemExit("Setup stopped. Please check your MySQL password.")

    password = secrets.token_urlsafe(24) + "-aA1"  # also fits the strict password rules of MySQL
    with connection, connection.cursor() as cursor:
        for name in (DATABASE, DATABASE + "_test"):  # the second one is only for the tests
            cursor.execute(f"CREATE DATABASE IF NOT EXISTS `{name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci")
        for place in LOCAL if host in LOCAL else ("%",):
            cursor.execute("CREATE USER IF NOT EXISTS %s@%s IDENTIFIED BY %s", (DB_USER, place, password))
            cursor.execute("ALTER USER %s@%s IDENTIFIED BY %s", (DB_USER, place, password))
            for name in (DATABASE, DATABASE + "_test"):
                pattern = name.replace("_", "\\_")  # an underscore alone would match any letter
                cursor.execute(f"GRANT ALL PRIVILEGES ON `{pattern}`.* TO %s@%s", (DB_USER, place))
    save_env({"DB_HOST": host, "DB_PORT": str(port), "DB_USER": DB_USER, "DB_PASSWORD": password, "DB_NAME": DATABASE})
    print("Database created, settings saved in backend/.env")


def save_env(values):
    """Writes values into .env and keeps everything else in it."""
    source = ENV_FILE if ENV_FILE.exists() else BACKEND / ".env.example"
    content = source.read_text(encoding="utf-8")
    for name in ("SECRET_KEY", "JWT_SECRET_KEY"):
        if not re.search(rf"^{name}=\S+", content, re.M):
            values[name] = secrets.token_hex(32)
    for name, value in values.items():
        line = f"{name}={value}"
        content, found = re.subn(rf"^{name}=.*$", lambda _: line, content, flags=re.M)
        if not found:
            content += f"\n{line}\n"
        os.environ[name] = value
    ENV_FILE.write_text(content, encoding="utf-8")


def create_admin():
    """Asks for the admin's own email and password. An existing admin with this email gets the new password."""
    from ..extensions import db
    from ..models import Student, User
    from ..utils.helpers import ApiError, email, next_number, person_name
    from .activity_service import log
    from .auth_service import hash_password, new_password, set_password

    print("\nSTEP 2 of 2: the admin account. Choose the email and password you want to login with.")
    while True:
        try:
            address = email({"email": input("Admin email: ")})
            user = User.query.filter_by(email=address).first()
            if (user and user.role != "ADMIN") or (not user and Student.query.filter_by(email=address).first()):
                raise ApiError("This email already belongs to another account.")
            name = user.name if user else person_name({"name": input("Admin name: ")})
            password = new_password({"password": getpass.getpass("New password (8 or more characters, letters and numbers): ")})
            if getpass.getpass("Same password again: ") != password:
                raise ApiError("The two passwords are different.")
            break
        except ApiError as error:
            print(f"  {error.message} Please try again.\n")
    if user:
        set_password(user, password)
        user.is_active = True
    else:
        user = User(id=next_number(User, "ADM-"), name=name, email=address, role="ADMIN", designation="Hostel Administrator",
                    department="Hostel Administration", password_hash=hash_password(password))
        db.session.add(user)
    log(user, "Admin login set up on the server", "Security", "Warning")
    db.session.commit()
    save_env({} if os.environ.get("ADMIN_EMAIL") else {"ADMIN_EMAIL": address})
    print(f"Saved. Login with {address} and the role Admin.")


def set_up_email():
    """Asks for the sending Gmail address and its App Password, and saves them only if Gmail accepts them."""
    from ..config import load_config
    from ..utils.helpers import ApiError, email
    from . import email_service

    print("\nEmail: use a Gmail address and its 16-letter App Password (not your normal Gmail password).")
    print("Create one at https://myaccount.google.com/apppasswords  -  Ctrl+C stops without saving.\n")
    while True:
        try:
            address = email({"email": input("Gmail address: ")})
        except ApiError as error:
            print(f"  {error.message}\n")
            continue
        print("Nothing appears while you type or paste the password. That is normal.")
        password = "".join(getpass.getpass("App Password: ").split())
        if len(password) != 16 or not password.isalpha():
            print("  An App Password has exactly 16 letters. Please try again.\n")
            continue
        print("Checking the login ...")
        try:
            email_service.check_login({**load_config(), "SMTP_HOST": "smtp.gmail.com", "SMTP_PORT": 587,
                                       "SMTP_EMAIL": address, "SMTP_PASSWORD": password})
            break
        except email_service.ERRORS as error:
            print(f"  {email_service.explain(error)} Nothing was saved.\n")
    save_env({"SMTP_HOST": "smtp.gmail.com", "SMTP_PORT": "587", "SMTP_EMAIL": address, "SMTP_PASSWORD": password})
    print("Gmail login works, saved in backend/.env. Now start the server again:  python run.py")


def has_admin():
    from ..models import User
    return User.query.filter_by(role="ADMIN", is_active=True).first() is not None
