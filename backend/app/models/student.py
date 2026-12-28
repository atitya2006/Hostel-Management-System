from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import iso


class Student(db.Model):
    __tablename__ = "students"

    id = db.Column(db.String(40), primary_key=True)
    user_id = db.Column(db.ForeignKey("users.id", ondelete="SET NULL"), unique=True)  # empty while there is no login
    enrollment_no = db.Column(db.String(30), unique=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    father_name = db.Column(db.String(120), nullable=False, default="")
    mother_name = db.Column(db.String(120), nullable=False, default="")
    course = db.Column(db.String(40), nullable=False)
    branch = db.Column(db.String(80), nullable=False)
    year = db.Column(db.String(20), nullable=False)
    semester = db.Column(db.String(20), nullable=False)
    phone = db.Column(db.String(25), nullable=False)
    email = db.Column(db.String(190), unique=True)
    address = db.Column(db.String(500), nullable=False, default="")
    emergency_contact = db.Column(db.String(25), nullable=False, default="")
    blood_group = db.Column(db.String(5), nullable=False, default="")
    gender = db.Column(db.String(10), nullable=False, default="")
    hostel_type = db.Column(db.String(20), nullable=False, default="")
    id_proof = db.Column(db.String(60), nullable=False, default="")
    photo_file = db.Column(db.String(40), nullable=False, default="", index=True)
    admission_date = db.Column(db.Date, nullable=False, default=date.today)
    status = db.Column(db.Enum("Active", "On Leave", "Inactive", name="student_status"), nullable=False, default="Active")
    verification = db.Column(db.String(30), nullable=False, default="Verified")
    is_removed = db.Column(db.Boolean, nullable=False, default=False)  # hidden, so that old payments stay complete
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    user = db.relationship("User", back_populates="student")
    allocation = db.relationship(
        "RoomAllocation", viewonly=True, uselist=False, lazy="selectin",
        primaryjoin="and_(Student.id == RoomAllocation.student_id, RoomAllocation.active == True)")

    @property
    def room_number(self):
        return self.allocation.room.number if self.allocation else ""

    def to_dict(self):
        return {
            "id": self.id, "enrollmentNo": self.enrollment_no or "", "name": self.name, "fatherName": self.father_name,
            "motherName": self.mother_name, "course": self.course, "branch": self.branch, "year": self.year,
            "semester": self.semester, "phone": self.phone, "email": self.email or "", "address": self.address,
            "emergencyContact": self.emergency_contact, "bloodGroup": self.blood_group, "gender": self.gender,
            "hostelType": self.hostel_type, "idProof": self.id_proof, "admissionDate": iso(self.admission_date),
            "photo": f"/api/files/photo/{self.photo_file}" if self.photo_file else "",
            "status": self.status, "verification": self.verification, "roomNumber": self.room_number,
            "block": self.allocation.room.block if self.allocation else "",
        }

    def short_dict(self):
        """What hostel staff may know about a student."""
        full = self.to_dict()
        return {key: full[key] for key in ("id", "name", "course", "roomNumber", "block", "status")}
