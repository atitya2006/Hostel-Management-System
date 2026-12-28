from datetime import date

from ..extensions import db
from ..utils.helpers import iso


class Room(db.Model):
    __tablename__ = "rooms"
    __table_args__ = (db.CheckConstraint("capacity > 0", name="ck_rooms_capacity"),)

    id = db.Column(db.String(40), primary_key=True)
    number = db.Column(db.String(20), nullable=False, unique=True)
    block = db.Column(db.String(40), nullable=False, index=True)
    floor = db.Column(db.String(40), nullable=False, default="")
    type = db.Column(db.String(40), nullable=False)
    capacity = db.Column(db.Integer, nullable=False)
    monthly_rent = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    under_maintenance = db.Column(db.Boolean, nullable=False, default=False)
    amenities = db.Column(db.String(500), nullable=False, default="")

    residents = db.relationship(
        "RoomAllocation", viewonly=True, lazy="selectin",
        primaryjoin="and_(Room.id == RoomAllocation.room_id, RoomAllocation.active == True)")

    @property
    def free_beds(self):
        return 0 if self.under_maintenance else max(0, self.capacity - len(self.residents))

    @property
    def status(self):
        if self.under_maintenance:
            return "Maintenance"
        return "Available" if self.free_beds else "Occupied"

    def to_dict(self):
        return {"id": self.id, "number": self.number, "block": self.block, "floor": self.floor, "type": self.type,
                "capacity": self.capacity, "monthlyRent": float(self.monthly_rent), "amenities": self.amenities,
                "status": self.status, "occupiedBeds": len(self.residents), "availableBeds": self.free_beds}


class RoomAllocation(db.Model):
    """One stay of a student in a room."""
    __tablename__ = "room_allocations"
    # `active` is 1 while the student lives there and NULL afterwards.
    # MySQL ignores NULLs here, so a student can have many old stays but only one current room.
    __table_args__ = (db.UniqueConstraint("student_id", "active", name="uq_one_room_per_student"),)

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    room_id = db.Column(db.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    allocated_on = db.Column(db.Date, nullable=False, default=date.today)
    released_on = db.Column(db.Date)
    active = db.Column(db.Boolean, default=True)

    room = db.relationship("Room", lazy="joined")
    student = db.relationship("Student")

    def to_dict(self):
        return {"id": self.id, "studentId": self.student_id, "roomId": self.room_id, "roomNumber": self.room.number,
                "allocatedOn": iso(self.allocated_on), "releasedOn": iso(self.released_on), "active": bool(self.active)}
