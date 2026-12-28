"""The command  python run.py email  with a pretended Gmail server."""
import smtplib

import pytest

from app.services import email_service, setup_service

GOOD = "abcdabcdabcdabcd"


class FakeGmail:
    def __init__(self, *_args, **_settings):
        self.secure = False

    def starttls(self, context):
        self.secure = True

    def login(self, _address, password):
        assert self.secure, "the password must only travel encrypted"
        if password != GOOD:
            raise smtplib.SMTPAuthenticationError(535, b"BadCredentials")

    def close(self):
        pass

    quit = close


def test_email_is_saved_only_after_a_successful_login(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeGmail)
    monkeypatch.setattr(setup_service, "ENV_FILE", tmp_path / ".env")
    for name in ("SMTP_HOST", "SMTP_PORT", "SMTP_EMAIL", "SMTP_PASSWORD", "SECRET_KEY", "JWT_SECRET_KEY"):
        monkeypatch.setenv(name, "x" if "KEY" in name else "")
    addresses = iter(["not an address", "office@gmail.com", "office@gmail.com", "office@gmail.com"])
    passwords = iter(["mypassword1", "zzzz zzzz zzzz zzzz", "abcd abcd abcd abcd"])
    monkeypatch.setattr("builtins.input", lambda _text: next(addresses))
    monkeypatch.setattr(setup_service.getpass, "getpass", lambda _text: next(passwords))
    setup_service.set_up_email()
    saved, shown = (tmp_path / ".env").read_text(encoding="utf-8"), capsys.readouterr().out
    assert "SMTP_EMAIL=office@gmail.com\n" in saved and f"SMTP_PASSWORD={GOOD}\n" in saved
    assert "exactly 16 letters" in shown and "did not accept" in shown and GOOD not in shown


def test_stopping_saves_nothing(monkeypatch, tmp_path):
    monkeypatch.setattr(setup_service, "ENV_FILE", tmp_path / ".env")

    def stop(_text):
        raise KeyboardInterrupt
    monkeypatch.setattr("builtins.input", stop)
    with pytest.raises(KeyboardInterrupt):
        setup_service.set_up_email()
    assert not (tmp_path / ".env").exists()
