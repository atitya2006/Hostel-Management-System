"""Checks the MySQL connection and shows how many records each table has. It only reads.

    python db.py

The settings (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME) are read from backend/.env, never write a password here.
"""
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
VENV_PYTHON = BACKEND / "venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
if __name__ == "__main__" and VENV_PYTHON.exists() and Path(sys.prefix).resolve() != BACKEND / "venv":
    sys.exit(subprocess.call([str(VENV_PYTHON), str(Path(__file__).resolve())]))  # the packages are in backend/venv

import pymysql
from dotenv import load_dotenv


def get_connection():
    load_dotenv(BACKEND / ".env")
    return pymysql.connect(
        host=os.getenv("DB_HOST") or "127.0.0.1", port=int(os.getenv("DB_PORT") or 3306),
        user=os.getenv("DB_USER"), password=os.getenv("DB_PASSWORD") or "",
        database=os.getenv("DB_NAME") or "sistec_hostel_db", charset="utf8mb4")


def main():
    try:
        connection = get_connection()
    except pymysql.err.OperationalError as error:
        sys.exit(f"Database connection failed: {error.args[1]}\nPlease check the DB_ settings in backend/.env")
    with connection, connection.cursor() as cursor:
        print("Database connected successfully!\n")
        cursor.execute("SHOW TABLES")
        for (table,) in cursor.fetchall():
            cursor.execute(f"SELECT COUNT(*) FROM `{table}`")
            print(f"{table:20} {cursor.fetchone()[0]}")


if __name__ == "__main__":
    main()
