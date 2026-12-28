from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import iso


class Notice(db.Model):
    __tablename__ = "notices"

    id = db.Column(db.String(40), primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    content = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(40), nullable=False, default="General")
    priority = db.Column(db.Enum("Normal", "Urgent", name="notice_priority"), nullable=False, default="Normal")
    audience = db.Column(db.String(120), nullable=False, default="All Residents")
    pinned = db.Column(db.Boolean, nullable=False, default=False)
    posted_by = db.Column(db.String(120), nullable=False)
    date = db.Column(db.Date, nullable=False, default=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    def to_dict(self):
        return {"id": self.id, "title": self.title, "content": self.content, "category": self.category, "priority": self.priority,
                "audience": self.audience, "pinned": self.pinned, "postedBy": self.posted_by, "date": iso(self.date)}
