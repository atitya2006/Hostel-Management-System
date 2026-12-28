from datetime import datetime

from ..extensions import db


class User(db.Model):
    """A login. Students and staff also have a record in their own table."""
    __tablename__ = "users"

    id = db.Column(db.String(40), primary_key=True)  # ADM-001, WRD-001, STF-001, STU-2026-001
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(190), nullable=False, unique=True)
    phone = db.Column(db.String(25), nullable=False, default="")
    role = db.Column(db.Enum("ADMIN", "WARDEN", "STUDENT", "STAFF", name="user_role"), nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    designation = db.Column(db.String(120), nullable=False, default="")
    department = db.Column(db.String(120), nullable=False, default="")
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    token_version = db.Column(db.Integer, nullable=False, default=0)  # a new number ends all older logins
    last_login_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    student = db.relationship("Student", back_populates="user", uselist=False)
    staff = db.relationship("Staff", back_populates="user", uselist=False)

    @property
    def record_id(self):
        """The id of this person's student or staff record."""
        record = self.student or self.staff
        return record.id if record else None

    def to_dict(self):
        # The password hash is never part of an answer
        return {"id": self.id, "name": self.name, "email": self.email, "phone": self.phone, "role": self.role.lower(),
                "designation": self.designation, "department": self.department, "linkedId": self.record_id}


class BlockedToken(db.Model):
    """Tokens of people who have logged out."""
    __tablename__ = "blocked_tokens"

    jti = db.Column(db.String(36), primary_key=True)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)


class PasswordReset(db.Model):
    """A request for a new password, or the link for it. Only the hash of the link is saved."""
    __tablename__ = "password_resets"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = db.Column(db.Enum("requested", "issued", "used", "dismissed", name="reset_status"), nullable=False)
    token_hash = db.Column(db.String(64), unique=True)
    expires_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    user = db.relationship("User")
