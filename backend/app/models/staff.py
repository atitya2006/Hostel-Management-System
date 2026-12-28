from datetime import date

from ..extensions import db
from ..utils.helpers import iso


class Staff(db.Model):
    __tablename__ = "staff"

    id = db.Column(db.String(40), primary_key=True)
    user_id = db.Column(db.ForeignKey("users.id", ondelete="SET NULL"), unique=True)
    name = db.Column(db.String(120), nullable=False)
    designation = db.Column(db.String(120), nullable=False)
    department = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(25), nullable=False, default="")
    email = db.Column(db.String(190), nullable=False, unique=True)
    salary = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    shift = db.Column(db.String(60), nullable=False, default="")
    joined = db.Column(db.Date, nullable=False, default=date.today)
    status = db.Column(db.Enum("Active", "Inactive", name="staff_status"), nullable=False, default="Active")
    attendance_status = db.Column(db.String(10), nullable=False, default="")
    attendance_date = db.Column(db.Date)  # the day that attendance_status belongs to

    user = db.relationship("User", back_populates="staff")

    @property
    def attendance_today(self):
        return self.attendance_status if self.attendance_date == date.today() else "Not marked"

    def to_dict(self):
        return {"id": self.id, "name": self.name, "designation": self.designation, "department": self.department,
                "phone": self.phone, "email": self.email, "salary": float(self.salary), "shift": self.shift,
                "joined": iso(self.joined), "status": self.status, "attendanceToday": self.attendance_today}

    def short_dict(self):
        """What colleagues may know."""
        full = self.to_dict()
        return {key: full[key] for key in ("id", "name", "designation", "department", "status", "attendanceToday")}
