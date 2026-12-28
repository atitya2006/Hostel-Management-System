"""Sends emails through the SMTP account in .env. Everything also works without it, only without emails."""
import smtplib
import ssl
from email.message import EmailMessage
from html import escape
from threading import Thread

from flask import current_app

from ..config import FRONTEND

ERRORS = (OSError, smtplib.SMTPException)


def is_ready():
    return bool(current_app.config["SMTP_EMAIL"] and current_app.config["SMTP_PASSWORD"])


def send(to, subject, lines, details=(), link="", button="Open link"):
    """`details` is a list of (label, value). Raises one of ERRORS when the email cannot be sent."""
    message = EmailMessage()
    message["From"] = f"SISTec Hostel <{current_app.config['SMTP_EMAIL']}>"
    message["To"], message["Subject"] = to, subject
    message.set_content("\n\n".join([*lines, "\n".join(f"{label}: {value}" for label, value in details), link]).strip())
    message.add_alternative(_html(subject, lines, details, link, button), subtype="html")
    logo = FRONTEND / "assets" / "images" / "sistec-logo-email.png"
    if logo.exists():
        message.get_payload()[1].add_related(logo.read_bytes(), "image", "png", cid="<logo>")
    _deliver(message)


def _deliver(message):
    with _login(current_app.config) as server:
        server.send_message(message)


def _login(settings):
    """Opens the mail server. Raises one of ERRORS when the address or password is wrong."""
    host, port, secure = settings["SMTP_HOST"], settings["SMTP_PORT"], ssl.create_default_context()
    if port == 465:
        server = smtplib.SMTP_SSL(host, port, timeout=15, context=secure)
    else:
        server = smtplib.SMTP(host, port, timeout=15)
    try:
        if port != 465:
            server.starttls(context=secure)
        server.login(settings["SMTP_EMAIL"], settings["SMTP_PASSWORD"])
    except Exception:
        server.close()
        raise
    return server


def check_login(settings):
    """Tries the login without sending an email."""
    _login(settings).quit()


def explain(error):
    if isinstance(error, smtplib.SMTPAuthenticationError):
        return "The mail account did not accept SMTP_EMAIL and SMTP_PASSWORD."
    return "The mail server could not be reached or refused the email."


def in_background(work, *args):
    """The visitor does not have to wait for the mail server."""
    app = current_app._get_current_object()

    def run():
        with app.app_context():
            try:
                work(*args)
            except Exception:
                app.logger.exception("An email could not be sent")

    if app.testing:
        run()
    else:
        Thread(target=run, daemon=True).start()


def send_later(*args, **kwargs):
    if is_ready():
        in_background(lambda: send(*args, **kwargs))


def _html(title, lines, details, link, button):
    rows = "".join(f'<tr><td style="padding:8px 0;color:#5a6785;border-bottom:1px solid #e6ebf5">{escape(str(label))}</td>'
                   f'<td style="padding:8px 0;font-weight:bold;border-bottom:1px solid #e6ebf5">{escape(str(value))}</td></tr>' for label, value in details)
    link_part = (f'<p style="margin:24px 0"><a href="{escape(link)}" style="background:#1d4ed8;color:#fff;padding:12px 24px;border-radius:8px;'
                 f'text-decoration:none;font-weight:bold">{escape(button)}</a></p>'
                 f'<p style="font-size:13px;color:#5a6785;word-break:break-all">Or copy this link: {escape(link)}</p>') if link else ""
    return f"""<body style="margin:0;padding:24px;background:#eef2f9;font-family:Arial,sans-serif;color:#13203d">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;overflow:hidden">
<div style="background:#071b52;border-bottom:4px solid #ffc61a;padding:16px 24px;color:#fff;font-size:18px;font-weight:bold">
<img src="cid:logo" alt="SISTec" height="54" style="background:#fff;border-radius:8px;padding:5px;vertical-align:middle;margin-right:14px">SISTec Hostel</div>
<div style="padding:24px;font-size:16px;line-height:1.5"><h1 style="font-size:22px;margin:0 0 12px">{escape(title)}</h1>
{"".join(f"<p>{escape(line)}</p>" for line in lines)}<table width="100%" cellspacing="0">{rows}</table>{link_part}</div></div></body>"""
