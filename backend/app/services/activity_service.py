"""Writes the activity log, and the messages in the bell of the dashboards."""
from ..extensions import db
from ..models import ActivityLog, Notification, User


def log(user, action, module, severity="Info"):
    """`user` is None for a visitor of the website."""
    db.session.add(ActivityLog(user_name=user.name if user else "Website", role=user.role.lower() if user else "visitor",
                               module=module, action=action[:300], severity=severity))


def notify_user(user_id, kind, title, message, link):
    if user_id:
        db.session.add(Notification(user_id=user_id, type=kind, title=title, message=message[:300], link=link))


def notify_roles(roles, kind, title, message, link):
    for user in User.query.filter(User.role.in_(roles), User.is_active):
        notify_user(user.id, kind, title, message, link)
