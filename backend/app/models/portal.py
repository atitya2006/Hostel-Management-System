"""Tables for the other pages of the frontend: registration, leave, visitors, calendar, inventory and logs."""
from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import ago, iso


class Registration(db.Model):
    """A new student who waits for the admin: from the website, or added by the office."""
    __tablename__ = "registrations"

    id = db.Column(db.Integer, primary_key=True)
    source = db.Column(db.Enum("online", "office", name="registration_source"), nullable=False)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), index=True)
    name = db.Column(db.String(120), nullable=False)
    enrollment_no = db.Column(db.String(30), nullable=False, index=True)
    email = db.Column(db.String(190), nullable=False, index=True)
    phone = db.Column(db.String(25), nullable=False)
    course = db.Column(db.String(40), nullable=False)
    branch = db.Column(db.String(80), nullable=False)
    year = db.Column(db.String(20), nullable=False)
    semester = db.Column(db.String(20), nullable=False)
    gender = db.Column(db.String(10), nullable=False, default="")
    hostel_type = db.Column(db.String(20), nullable=False, default="")
    password_hash = db.Column(db.String(255), nullable=False, default="")
    photo_file = db.Column(db.String(40), nullable=False, default="")
    status = db.Column(db.Enum("pending", "approved", "rejected", name="registration_status"), nullable=False, default="pending", index=True)
    # Has a value only while pending, so the same person cannot wait twice
    waiting_email = db.Column(db.String(190), db.Computed("IF(status = 'pending', email, NULL)", persisted=True), unique=True)
    registered_by = db.Column(db.String(120), nullable=False)
    reviewed_by = db.Column(db.String(120), nullable=False, default="")
    reviewed_at = db.Column(db.DateTime)
    review_note = db.Column(db.String(300), nullable=False, default="")
    # The email to the admin. Only the hash of its link is saved
    token_hash = db.Column(db.String(64), unique=True)
    token_expires = db.Column(db.DateTime)
    email_status = db.Column(db.Enum("waiting", "sending", "sent", "failed", name="email_status"), nullable=False, default="waiting")
    email_error = db.Column(db.String(200), nullable=False, default="")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)


class LeaveRequest(db.Model):
    __tablename__ = "leave_requests"

    id = db.Column(db.String(40), primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    type = db.Column(db.String(40), nullable=False)
    from_date = db.Column(db.Date, nullable=False)
    to_date = db.Column(db.Date, nullable=False)
    reason = db.Column(db.String(500), nullable=False)
    contact = db.Column(db.String(25), nullable=False)
    status = db.Column(db.Enum("Pending", "Approved", "Rejected", name="leave_status"), nullable=False, default="Pending")
    reviewed_by = db.Column(db.String(120), nullable=False, default="")
    applied_on = db.Column(db.Date, nullable=False, default=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    student = db.relationship("Student")

    def to_dict(self):
        return {"id": self.id, "studentId": self.student_id, "type": self.type, "fromDate": iso(self.from_date),
                "toDate": iso(self.to_date), "reason": self.reason, "contact": self.contact, "status": self.status,
                "reviewedBy": self.reviewed_by, "appliedOn": iso(self.applied_on)}


class Visitor(db.Model):
    __tablename__ = "visitors"

    id = db.Column(db.String(40), primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(25), nullable=False)
    relation = db.Column(db.String(40), nullable=False, default="")
    purpose = db.Column(db.String(300), nullable=False)
    id_proof = db.Column(db.String(60), nullable=False, default="")
    check_in = db.Column(db.DateTime, nullable=False, default=datetime.now)
    check_out = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    def to_dict(self):
        return {"id": self.id, "studentId": self.student_id, "name": self.name, "phone": self.phone, "relation": self.relation,
                "purpose": self.purpose, "idProof": self.id_proof, "checkIn": iso(self.check_in), "checkOut": iso(self.check_out),
                "status": "Checked Out" if self.check_out else "Checked In"}


class Event(db.Model):
    __tablename__ = "events"

    id = db.Column(db.String(40), primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    date = db.Column(db.Date, nullable=False, index=True)
    category = db.Column(db.String(40), nullable=False, default="Event")
    audience = db.Column(db.String(120), nullable=False, default="All Residents")
    description = db.Column(db.String(1000), nullable=False, default="")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    def to_dict(self):
        return {"id": self.id, "title": self.title, "date": iso(self.date), "category": self.category,
                "audience": self.audience, "description": self.description}


class InventoryItem(db.Model):
    __tablename__ = "inventory"

    id = db.Column(db.String(40), primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    category = db.Column(db.String(40), nullable=False)
    block = db.Column(db.String(80), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    min_quantity = db.Column(db.Integer, nullable=False, default=0)
    condition = db.Column(db.Enum("Good", "Needs repair", "Damaged", name="item_condition"), nullable=False, default="Good")
    updated_on = db.Column(db.Date, nullable=False, default=date.today, onupdate=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "category": self.category, "block": self.block, "quantity": self.quantity,
                "minQuantity": self.min_quantity, "condition": self.condition, "updatedOn": iso(self.updated_on)}


class Notification(db.Model):
    """One message in the bell of one user."""
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = db.Column(db.String(30), nullable=False)
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.String(300), nullable=False)
    link = db.Column(db.String(200), nullable=False, default="")
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    def to_dict(self):
        return {"id": f"NF-{self.id}", "type": self.type, "title": self.title, "message": self.message, "link": self.link,
                "read": self.is_read, "time": ago(self.created_at)}


class ActivityLog(db.Model):
    """Who did what, for the audit page of the admin."""
    __tablename__ = "activity_logs"

    id = db.Column(db.Integer, primary_key=True)
    user_name = db.Column(db.String(120), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    module = db.Column(db.String(40), nullable=False)
    action = db.Column(db.String(300), nullable=False)
    severity = db.Column(db.Enum("Info", "Success", "Warning", "Danger", name="severity"), nullable=False, default="Info")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now, index=True)

    def to_dict(self):
        return {"id": f"AUD-{self.id}", "time": iso(self.created_at), "user": self.user_name, "role": self.role,
                "module": self.module, "action": self.action, "severity": self.severity}
