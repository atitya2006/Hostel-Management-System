from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import iso

DAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")


class MessMenu(db.Model):
    """The weekly menu: one row for each day."""
    __tablename__ = "mess_menu"

    id = db.Column(db.Integer, primary_key=True)
    day = db.Column(db.Enum(*DAYS, name="week_day"), nullable=False, unique=True)
    category = db.Column(db.String(40), nullable=False, default="Vegetarian")
    breakfast = db.Column(db.String(300), nullable=False)
    lunch = db.Column(db.String(300), nullable=False)
    dinner = db.Column(db.String(300), nullable=False)

    def to_dict(self):
        return {"id": self.id, "day": self.day, "category": self.category, "breakfast": self.breakfast,
                "lunch": self.lunch, "dinner": self.dinner}


class MessFeedback(db.Model):
    __tablename__ = "mess_feedback"
    __table_args__ = (db.CheckConstraint("rating BETWEEN 1 AND 5", name="ck_mess_feedback_rating"),)

    id = db.Column(db.String(40), primary_key=True)
    user_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    meal = db.Column(db.Enum("Breakfast", "Lunch", "Dinner", name="meal"), nullable=False)
    rating = db.Column(db.Integer, nullable=False)
    comment = db.Column(db.String(500), nullable=False, default="")
    date = db.Column(db.Date, nullable=False, default=date.today)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    user = db.relationship("User", lazy="joined")

    def to_dict(self):
        return {"id": self.id, "studentId": self.user_id, "studentName": self.user.name, "meal": self.meal,
                "rating": self.rating, "comment": self.comment, "date": iso(self.date)}
