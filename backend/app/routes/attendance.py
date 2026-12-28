"""Daily attendance: one mark for each student and day."""
from datetime import date

from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Attendance
from ..services.activity_service import log
from ..utils.decorators import OFFICE, allow, login_required, roles_required
from ..utils.helpers import ApiError, body, choice, day, ok, pages, text
from . import student as students

bp = Blueprint("attendance", __name__, url_prefix="/api/attendance")


def visible(user):
    """Students see their own marks, hostel staff see none."""
    if user.role == "STUDENT":
        return Attendance.query.filter_by(student_id=user.record_id)
    return Attendance.query if user.role in OFFICE else Attendance.query.filter(db.false())


def save(user, data, row=None):
    allow(user, *OFFICE)
    status = choice(data, "status", "status", ("Present", "Absent", "Leave"))
    remarks = text(data, "remarks", "Remarks", 300, False)
    if row is None:
        marked_day = day(data, "date", "date")
        if marked_day > date.today():
            raise ApiError("Attendance cannot be marked for a future date.", field="date")
        student = students.find(user, data.get("studentId"))
        if Attendance.query.filter_by(student_id=student.id, date=marked_day).first():
            raise ApiError("This student is already marked for this date.", 409, "date")
        row = Attendance(student_id=student.id, date=marked_day)
        db.session.add(row)
    row.status, row.remarks, row.marked_by = status, remarks, user.id
    return row


@bp.post("")
@roles_required(*OFFICE)
def mark():
    """{"studentId": "STU-2026-001", "date": "2026-12-24", "status": "Present", "remarks": ""}"""
    row = save(current_user, body())
    log(current_user, f"Marked {row.student_id} {row.status.lower()} for {row.date}", "Attendance")
    db.session.commit()
    return ok(row.to_dict(), "Attendance saved.", 201)


@bp.get("")
@login_required
def index():
    """?date=2026-12-24 for one day, ?month=2026-12 for a month, ?studentId= for one student"""
    query, args = visible(current_user), request.args
    if args.get("date"):
        query = query.filter(Attendance.date == day(args, "date", "date"))
    if args.get("month"):
        first = day({"month": args["month"] + "-01"}, "month", "month")
        following = date(first.year + first.month // 12, first.month % 12 + 1, 1)
        query = query.filter(Attendance.date >= first, Attendance.date < following)
    if args.get("studentId"):
        query = query.filter_by(student_id=args["studentId"])
    return pages(query.order_by(Attendance.date.desc(), Attendance.student_id))


@bp.get("/student/<student_id>")
@login_required
def of_student(student_id):
    """All marks of one student, with the percentage."""
    if current_user.role == "STUDENT" and student_id != current_user.record_id:
        raise ApiError("You can only see your own attendance.", 403)
    allow(current_user, *OFFICE, "STUDENT")
    student = students.find(current_user, student_id)
    rows = visible(current_user).filter_by(student_id=student.id).order_by(Attendance.date.desc()).all()
    count = {status: sum(r.status == status for r in rows) for status in ("Present", "Absent", "Leave")}
    percentage = round(count["Present"] * 100 / len(rows), 1) if rows else None
    return ok({"studentId": student.id, "name": student.name, "present": count["Present"], "absent": count["Absent"],
               "leave": count["Leave"], "percentage": percentage, "records": [r.to_dict() for r in rows]})


@bp.put("/<int:row_id>")
@roles_required(*OFFICE)
def update(row_id):
    row = db.session.get(Attendance, row_id)
    if not row:
        raise ApiError("Attendance not found.", 404)
    save(current_user, {**row.to_dict(), **body()}, row)
    log(current_user, f"Changed attendance of {row.student_id} for {row.date} to {row.status.lower()}", "Attendance")
    db.session.commit()
    return ok(row.to_dict(), "Attendance updated.")
