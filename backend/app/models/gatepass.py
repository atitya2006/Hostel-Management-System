from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import iso


class GatePass(db.Model):
    __tablename__ = "gate_pass"

    id = db.Column(db.String(40), primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    destination = db.Column(db.String(150), nullable=False)
    reason = db.Column(db.String(500), nullable=False)
    departure = db.Column(db.DateTime, nullable=False)
    expected_return = db.Column(db.DateTime, nullable=False)
    status = db.Column(db.Enum("Pending", "Approved", "Rejected", name="gatepass_status"), nullable=False, default="Pending", index=True)
    approved_by = db.Column(db.ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_by = db.Column(db.String(120), nullable=False, default="")  # the name, kept even without the account
    applied_on = db.Column(db.Date, nullable=False, default=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    student = db.relationship("Student")

    def to_dict(self):
        return {"id": self.id, "studentId": self.student_id, "destination": self.destination, "reason": self.reason,
                "departure": self.departure.strftime("%Y-%m-%dT%H:%M"), "expectedReturn": self.expected_return.strftime("%Y-%m-%dT%H:%M"),
                "status": self.status, "reviewedBy": self.reviewed_by, "appliedOn": iso(self.applied_on)}
