"""Students: list, search, profile, add, update and remove."""
from datetime import date

from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Attendance, Complaint, Fee, GatePass, Registration, Room, RoomAllocation, Student
from ..services.activity_service import log
from ..services.registration_service import LABELS, add_office_student, check_free, email_admin_later
from ..utils.decorators import OFFICE, allow, login_required, roles_required
from ..utils.helpers import (ApiError, body, choice, day, delete_photo, email, enrollment, given_id, mobile, next_number, ok, pages,
                             person_name, photo_from_text, save_photo, text)
from . import rooms

bp = Blueprint("students", __name__, url_prefix="/api/students")

COURSES = ("B.Tech", "M.Tech", "MBA", "MCA", "BBA", "B.Pharm", "M.Pharm", "Diploma", "Other")
YEARS = ("1st Year", "2nd Year", "3rd Year", "4th Year")
SEMESTERS = tuple(f"Sem {n}" for n in range(1, 9))
BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")
HOSTELS = {"Male": ("Boys Hostel",), "Female": ("Girls Hostel",), "Other": ("Boys Hostel", "Girls Hostel")}


def visible(user):
    """Students see only themselves."""
    query = Student.query.filter_by(is_removed=False)
    return query.filter_by(user_id=user.id) if user.role == "STUDENT" else query


def show(user, student):
    return student.short_dict() if user.role == "STAFF" else student.to_dict()


def find(user, student_id):
    student = visible(user).filter_by(id=student_id).first()
    if not student:
        raise ApiError("Student not found.", 404)
    return student


def save(user, data, student=None):
    """Adds a student, or changes the given one. Only the office may do this."""
    allow(user, *OFFICE)

    def still_empty(field, key):
        """Students from the hostel list may lack these; they can be edited and moved before the details are known."""
        return student and not getattr(student, field) and not data.get(key)

    values = {
        "name": person_name(data), "enrollment_no": None if still_empty("enrollment_no", "enrollmentNo") else enrollment(data),
        "email": None if still_empty("email", "email") else email(data), "phone": "" if still_empty("phone", "phone") else mobile(data),
        "father_name": person_name(data, "fatherName", "Father's name", False), "mother_name": person_name(data, "motherName", "Mother's name", False),
        "course": choice(data, "course", "course", COURSES), "branch": text(data, "branch", "Branch", 80),
        "year": choice(data, "year", "year", YEARS), "semester": choice(data, "semester", "semester", SEMESTERS),
        "address": text(data, "address", "Address", 500, False), "emergency_contact": text(data, "emergencyContact", "Emergency contact", 25, False),
        "blood_group": choice(data, "bloodGroup", "blood group", BLOOD_GROUPS, ""), "gender": choice(data, "gender", "gender", HOSTELS, ""),
        "hostel_type": choice(data, "hostelType", "hostel", HOSTELS["Other"], ""), "id_proof": text(data, "idProof", "ID proof", 60, False),
        "admission_date": day(data, "admissionDate", "admission date", False) or date.today(),
        "status": choice(data, "status", "status", ("Active", "On Leave", "Inactive"), "Active"),
    }
    check_free(values["email"], values["enrollment_no"], student)
    is_new = student is None
    if is_new:
        if Registration.query.filter_by(email=values["email"], status="pending").first():
            raise ApiError("This student has already registered online. Please review that request.", 409, "email")
        # The page suggests an ID without knowing the removed students, so theirs is replaced by the next free one
        taken = Student.query.filter_by(id=str(data.get("id") or ""), is_removed=True).first()
        student_id = given_id(data, "STU", Student) if data.get("id") and not taken else next_number(Student, f"STU-{date.today().year}-")
        student = Student(id=student_id, verification=LABELS["pending"])
    for field, value in values.items():
        setattr(student, field, value)
    old_photo = _change_photo(student, data.get("photo"))
    db.session.add(student)
    db.session.flush()

    if student.user:  # the login shows the same details
        student.user.name, student.user.email, student.user.phone = student.name, student.email, student.phone
    if is_new:
        add_office_student(user, student)
    wanted = "" if student.status == "Inactive" else data.get("roomNumber")
    if wanted is not None and wanted != student.room_number:
        rooms.move(user, student.id, rooms.by_number(wanted) if wanted else None)
    log(user, f"{'Added' if is_new else 'Updated'} student {student.name} ({student.id})", "Students", "Success" if is_new else "Info")
    student.photo_to_delete = old_photo
    return student


def _change_photo(student, photo):
    """`photo` is a new picture as text, the address of the present one, or empty. Returns the file that is no longer needed."""
    old = student.photo_file or ""
    if photo is None or photo == (f"/api/files/photo/{old}" if old else ""):
        return ""
    student.photo_file = save_photo(photo_from_text(photo), "photos", largest_side=600) if photo else ""
    return old


def remove(user, student):
    """Hides the student, frees the bed and ends the login. Old bills and payments stay."""
    allow(user, *OFFICE)
    rooms.move(user, student.id, None)
    log(user, f"Removed student {student.name} ({student.id}, {student.enrollment_no})", "Students", "Warning")
    account = student.user
    student.user, student.is_removed, student.status = None, True, "Inactive"
    student.email = student.enrollment_no = None  # both can be used again
    student.photo_to_delete, student.photo_file = student.photo_file, ""
    Registration.query.filter_by(student_id=student.id, status="pending").update(
        {"status": "rejected", "review_note": "The student was removed.", "reviewed_by": user.name})
    db.session.flush()
    if account:
        db.session.delete(account)


def after_commit(student):
    """Files and emails cannot be undone, so they wait until the database has saved everything."""
    delete_photo("photos", getattr(student, "photo_to_delete", ""))
    email_admin_later()


@bp.post("")
@roles_required(*OFFICE)
def create():
    student = save(current_user, body())
    db.session.commit()
    after_commit(student)
    return ok(student.to_dict(), "Student added.", 201)


@bp.get("")
@login_required
def index():
    """?q=name, id, enrollment, email or phone, and ?course= ?year= ?status= ?room="""
    query, args = visible(current_user), request.args
    if args.get("q"):
        words = args["q"].strip()
        columns = [Student.id, Student.name] if current_user.role == "STAFF" else \
            [Student.id, Student.name, Student.enrollment_no, Student.email, Student.phone, Student.branch]
        query = query.filter(db.or_(*(c.contains(words, autoescape=True) for c in columns)))
    for field in ("course", "year", "semester", "status"):
        if args.get(field):
            query = query.filter(getattr(Student, field) == args[field])
    if args.get("room"):
        living = db.select(RoomAllocation.student_id).join(Room).where(Room.number == args["room"], RoomAllocation.active)
        query = query.filter(Student.id.in_(living))
    return pages(query.order_by(Student.id), lambda s: show(current_user, s))


@bp.get("/dashboard")
@roles_required("STUDENT")
def dashboard():
    """The own profile, and the numbers of a student's dashboard."""
    me = current_user.student
    if not me:
        raise ApiError("This login has no student record.", 404)
    marks = Attendance.query.filter_by(student_id=me.id)
    total, present = marks.count(), marks.filter_by(status="Present").count()
    bills = Fee.query.filter_by(student_id=me.id).all()
    return ok({"profile": me.to_dict(), "room": me.allocation.room.to_dict() if me.allocation else None,
               "attendancePercentage": round(present * 100 / total, 1) if total else None,
               "feesDue": float(sum(f.amount - f.paid_amount for f in bills)),
               "openGatePasses": GatePass.query.filter_by(student_id=me.id, status="Pending").count(),
               "openComplaints": Complaint.query.filter(Complaint.student_id == me.id, Complaint.status != "Resolved").count()})


@bp.get("/<student_id>")
@login_required
def profile(student_id):
    return ok(show(current_user, find(current_user, student_id)))


@bp.put("/<student_id>")
@roles_required(*OFFICE)
def update(student_id):
    student = find(current_user, student_id)
    save(current_user, {**student.to_dict(), **body()}, student)  # fields that were not sent stay as they are
    db.session.commit()
    after_commit(student)
    return ok(student.to_dict(), "Student updated.")


@bp.delete("/<student_id>")
@roles_required(*OFFICE)
def delete(student_id):
    student = find(current_user, student_id)
    remove(current_user, student)
    db.session.commit()
    after_commit(student)
    return ok(message="Student removed.")
