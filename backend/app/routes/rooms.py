"""Rooms and beds."""
from datetime import date

from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Room, RoomAllocation, Student
from ..services.activity_service import log, notify_user
from ..utils.decorators import OFFICE, allow, login_required, roles_required
from ..utils.helpers import ApiError, body, given_id, money, ok, pages, text, whole_number

bp = Blueprint("rooms", __name__, url_prefix="/api/rooms")


def visible(user):
    """Students see only their own room."""
    if user.role != "STUDENT":
        return Room.query
    own = db.select(RoomAllocation.room_id).where(RoomAllocation.student_id == user.record_id, RoomAllocation.active)
    return Room.query.filter(Room.id.in_(own))


def find(user, room_id):
    room = visible(user).filter_by(id=room_id).first()
    if not room:
        raise ApiError("Room not found.", 404)
    return room


def by_number(number):
    room = Room.query.filter_by(number=str(number or "").strip()).first()
    if not room:
        raise ApiError("This room does not exist.", 404, "roomNumber")
    return room


def people_in(room):
    return RoomAllocation.query.filter_by(room_id=room.id, active=True).count()


def lock(room):
    """Everyone else who wants to change this room waits until we are done."""
    return Room.query.filter_by(id=room.id).with_for_update().populate_existing().first()


def save(user, data, room=None):
    allow(user, *OFFICE)
    values = {
        "number": text(data, "number", "Room number", 20, plain=True).upper(), "block": text(data, "block", "Block", 40, plain=True),
        "floor": text(data, "floor", "Floor", 40, False, plain=True), "type": text(data, "type", "Room type", 40, plain=True),
        "capacity": whole_number(data, "capacity", "Capacity", 1, 50), "monthly_rent": money(data, "monthlyRent", "monthly rent"),
        "amenities": text(data, "amenities", "Amenities", 500, False), "under_maintenance": data.get("status") == "Maintenance",
    }
    if Room.query.filter(Room.number == values["number"], Room.id != (room.id if room else "")).first():
        raise ApiError("A room with this number already exists.", 409, "number")
    is_new = room is None
    if is_new:
        room = Room(id=given_id(data, "RM", Room))
    else:
        room = lock(room)
        if people_in(room) > values["capacity"]:
            raise ApiError("More students live in this room than the new capacity allows.", 409, "capacity")
    for field, value in values.items():
        setattr(room, field, value)
    db.session.add(room)
    log(user, f"{'Added' if is_new else 'Updated'} room {room.number}", "Rooms", "Success" if is_new else "Info")
    return room


def remove(user, room):
    allow(user, *OFFICE)
    if people_in(lock(room)):
        raise ApiError("Students still live in this room. Move them first.", 409)
    log(user, f"Removed room {room.number}", "Rooms", "Warning")
    db.session.delete(room)


def move(user, student_id, room):
    """Gives a student a bed in `room`, or with room=None takes the student out of their room.

    The student and the room stay locked until the commit, so the last bed can never be given away twice.
    """
    allow(user, *OFFICE)
    student = Student.query.filter_by(id=student_id, is_removed=False).with_for_update().populate_existing().first()
    if not student:
        raise ApiError("Student not found.", 404, "studentId")
    now = RoomAllocation.query.filter_by(student_id=student.id, active=True).first()
    if room:
        room = lock(room)
        if now and now.room_id == room.id:
            return now
        if student.status == "Inactive":
            raise ApiError("An inactive student cannot get a room.", 409, "studentId")
        if room.under_maintenance:
            raise ApiError(f"Room {room.number} is under maintenance.", 409, "roomNumber")
        if people_in(room) >= room.capacity:
            raise ApiError(f"Room {room.number} is full.", 409, "roomNumber")
    if now:
        now.active, now.released_on = None, date.today()
        db.session.flush()
    new = None
    if room:
        new = RoomAllocation(student_id=student.id, room_id=room.id)
        db.session.add(new)
        notify_user(student.user_id, "notice", "Room Allotted", f"Your room is now {room.number} ({room.block}).", "pages/profile.html")
        log(user, f"Moved {student.name} to room {room.number}", "Rooms")
    elif now:
        log(user, f"Took {student.name} out of room {now.room.number}", "Rooms")
    db.session.flush()
    db.session.expire(student, ["allocation"])
    return new


@bp.post("")
@roles_required(*OFFICE)
def create():
    room = save(current_user, body())
    db.session.commit()
    return ok(room.to_dict(), "Room added.", 201)


@bp.get("")
@login_required
def index():
    """?q=number and ?block= ?type="""
    query = visible(current_user)
    if request.args.get("q"):
        query = query.filter(Room.number.contains(request.args["q"].strip(), autoescape=True))
    for field in ("block", "type"):
        if request.args.get(field):
            query = query.filter(getattr(Room, field) == request.args[field])
    return pages(query.order_by(Room.number))


@bp.get("/available")
@roles_required("ADMIN", "WARDEN", "STAFF")
def available():
    """Rooms that have at least one free bed."""
    return ok([room.to_dict() for room in Room.query.order_by(Room.number) if room.free_beds])


@bp.get("/<room_id>")
@login_required
def details(room_id):
    return ok(find(current_user, room_id).to_dict())


@bp.put("/<room_id>")
@roles_required(*OFFICE)
def update(room_id):
    room = find(current_user, room_id)
    save(current_user, {**room.to_dict(), **body()}, room)
    db.session.commit()
    return ok(room.to_dict(), "Room updated.")


@bp.delete("/<room_id>")
@roles_required(*OFFICE)
def delete(room_id):
    remove(current_user, find(current_user, room_id))
    db.session.commit()
    return ok(message="Room removed.")


@bp.post("/allocate")
@roles_required(*OFFICE)
def allocate():
    """{"studentId": "STU-2026-001", "roomNumber": "A-101"} - an empty room number takes the student out."""
    data = body()
    if "roomNumber" not in data and "roomId" not in data:
        raise ApiError("Please choose a room.", field="roomNumber")
    room = find(current_user, data["roomId"]) if data.get("roomId") else by_number(data["roomNumber"]) if data.get("roomNumber") else None
    row = move(current_user, data.get("studentId"), room)
    db.session.commit()
    return ok(row.to_dict() if row else None, "Room allocated." if row else "The student has no room now.")
