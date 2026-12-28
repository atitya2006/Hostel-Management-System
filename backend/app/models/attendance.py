from ..extensions import db
from ..utils.helpers import iso


class Attendance(db.Model):
    __tablename__ = "attendance"
    __table_args__ = (db.UniqueConstraint("student_id", "date", name="uq_attendance_per_day"),)

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    date = db.Column(db.Date, nullable=False, index=True)
    status = db.Column(db.Enum("Present", "Absent", "Leave", name="attendance_status"), nullable=False)
    remarks = db.Column(db.String(300), nullable=False, default="")
    marked_by = db.Column(db.ForeignKey("users.id", ondelete="SET NULL"))

    def to_dict(self):
        return {"id": self.id, "studentId": self.student_id, "date": iso(self.date), "status": self.status, "remarks": self.remarks}
