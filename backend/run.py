"""Starts the backend.

    python run.py           start the website (the first time it also sets everything up)
    python run.py admin     create an admin, or give an admin a new password
    python run.py email     set up the Gmail account that sends the emails
"""
import os
import subprocess
import sys
from pathlib import Path

# The packages are in backend/venv. When another Python was used (for example by the Run button of VS Code), switch to that one.
VENV = Path(__file__).resolve().parent / "venv"
VENV_PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
if __name__ == "__main__" and VENV_PYTHON.exists() and Path(sys.prefix).resolve() != VENV:
    try:
        sys.exit(subprocess.call([str(VENV_PYTHON), "-u", str(Path(__file__).resolve()), *sys.argv[1:]]))
    except KeyboardInterrupt:
        sys.exit()

try:
    from flask_migrate import upgrade
    from sqlalchemy.exc import OperationalError
    from waitress import serve

    from app import create_app
    from app.services import setup_service
except ModuleNotFoundError as error:
    sys.exit(f"The package '{error.name}' is missing. Please run this in the backend folder:\n\n    venv\\Scripts\\python -m pip install -r requirements.txt\n")


def main():
    if "email" in sys.argv[1:]:
        return setup_service.set_up_email()
    if not setup_service.is_configured():
        print("The backend is not set up yet, so let us do that first.")
        setup_service.create_database()
    app = create_app()
    with app.app_context():
        upgrade()  # creates missing tables, and changes nothing when all are there
        if "admin" in sys.argv[1:]:
            return setup_service.create_admin()
        if not setup_service.has_admin():
            setup_service.create_admin()

    host, port = os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", 5000))
    print(f"\nSISTec Hostel is running: http://{host}:{port}   (stop with Ctrl+C)\n")
    serve(app, host=host, port=port, threads=8)


if __name__ == "__main__":
    try:
        main()
    except OperationalError as problem:
        sys.exit(f"MySQL answered: {problem.orig}\nIs MySQL running, and are the DB_ settings in backend/.env correct?")
    except OSError as problem:
        sys.exit(f"The server could not start: {problem}\nPerhaps it is already running in another window.")
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nStopped.")
