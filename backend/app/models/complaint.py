from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import iso


class Complaint(db.Model):
    __tablename__ = "complaints"

    id = db.Column(db.String(40), primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    room = db.Column(db.String(20), nullable=False, default="—")
    category = db.Column(db.String(40), nullable=False)
    priority = db.Column(db.Enum("Low", "Medium", "High", name="complaint_priority"), nullable=False)
    subject = db.Column(db.String(150), nullable=False)
    description = db.Column(db.String(1000), nullable=False)
    status = db.Column(db.Enum("Pending", "In Progress", "Resolved", name="complaint_status"), nullable=False, default="Pending", index=True)
    staff_id = db.Column(db.ForeignKey("staff.id", ondelete="SET NULL"), index=True)
    resolution_note = db.Column(db.String(500), nullable=False, default="")
    date = db.Column(db.Date, nullable=False, default=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    student = db.relationship("Student")
    staff = db.relationship("Staff", lazy="joined")

    def to_dict(self):
        return {"id": self.id, "studentId": self.student_id, "room": self.room, "category": self.category,
                "priority": self.priority, "subject": self.subject, "description": self.description, "status": self.status,
                "assignedTo": self.staff.name if self.staff else "Unassigned", "resolutionNote": self.resolution_note,
                "date": iso(self.date)}
