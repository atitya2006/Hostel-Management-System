"""Small tools used everywhere: answers, checks of input, ids and uploaded files."""
import base64
import io
import re
import secrets
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from flask import current_app, jsonify, request
from PIL import Image, ImageOps, UnidentifiedImageError


# ------------------------------------------------------------ answers

class ApiError(Exception):
    """Stops the request and shows this message to the user."""

    def __init__(self, message, status=400, field=None):
        super().__init__(message)
        self.message, self.status, self.field = message, status, field


def ok(data=None, message="OK", status=200, **extra):
    """`ok` and the extra fields are what the pages of the frontend read; other clients use success and data."""
    return jsonify({"success": True, "ok": True, "message": message, "data": data, **extra}), status


def fail(message, status=400, field=None):
    return jsonify({"success": False, "ok": False, "message": message, "field": field, "data": None}), status


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Please send the data as JSON.")
    return data


def pages(query, to_dict=lambda row: row.to_dict()):
    """One page of a list: ?page=1&per_page=20"""
    page = query.paginate(page=request.args.get("page", 1, int), per_page=request.args.get("per_page", 20, int),
                          max_per_page=100, error_out=False)
    return ok([to_dict(row) for row in page.items], page=page.page, pages=page.pages, total=page.total)


# ------------------------------------------------------------ checks of input

def text(data, field, label, longest, required=True, shortest=1, plain=False):
    value = data.get(field)
    value = "" if value is None else str(value).strip()
    if not value and not required:
        return ""
    if len(value) < shortest:
        raise ApiError(f"{label} is too short." if value else f"{label} is required.", field=field)
    if len(value) > longest:
        raise ApiError(f"{label} is too long.", field=field)
    if plain and re.search(r"[<>\"]", value):
        raise ApiError(f"{label} contains characters that are not allowed.", field=field)
    return value


def choice(data, field, label, options, default=None):
    value = data.get(field)
    if value in (None, "") and default is not None:
        return default
    if value not in options:
        raise ApiError(f"Please select a valid {label}.", field=field)
    return value


def whole_number(data, field, label, low, high, default=None):
    value = data.get(field)
    if value in (None, "") and default is not None:
        return default
    try:
        number = float(value)
        if not low <= number <= high or number != int(number):
            raise ValueError
    except (TypeError, ValueError):
        raise ApiError(f"{label} must be a whole number from {low} to {high}.", field=field) from None
    return int(number)


def money(data, field, label, low=0):
    try:
        value = Decimal(str(data.get(field))).quantize(Decimal("0.01"))
        if not low <= value <= 10_000_000:
            raise InvalidOperation
    except InvalidOperation:
        raise ApiError(f"Please enter a valid amount for {label}.", field=field) from None
    return value


def day(data, field, label, required=True):
    value = data.get(field)
    if not value and not required:
        return None
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ApiError(f"Please choose a valid {label}.", field=field) from None


def day_time(data, field, label):
    """For example 2026-12-24T16:30"""
    try:
        value = datetime.fromisoformat(data.get(field))
        return (value.astimezone().replace(tzinfo=None) if value.tzinfo else value).replace(second=0, microsecond=0)
    except (TypeError, ValueError):
        raise ApiError(f"Please choose a valid {label}.", field=field) from None


def person_name(data, field="name", label="Full name", required=True):
    value = text(data, field, label, 120, required, 2)
    if re.search(r"[<>\"\d@]", value):
        raise ApiError(f"{label} is not valid.", field=field)
    return value


def email(data, field="email"):
    value = text(data, field, "Email address", 190).lower()
    if not re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+", value):
        raise ApiError("Please enter a valid email address.", field=field)
    return value


def mobile(data, field="phone", required=True):
    """A 10-digit Indian number, saved as +91 98765 43210."""
    digits = re.sub(r"\D", "", text(data, field, "Mobile number", 25, required))
    if not digits and not required:
        return ""
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise ApiError("Please enter a valid 10-digit mobile number.", field=field)
    return f"+91 {digits[:5]} {digits[5:]}"


def enrollment(data, field="enrollmentNo"):
    value = text(data, field, "Enrollment number", 30).upper().replace(" ", "")
    if not re.fullmatch(r"[A-Z0-9/\-]{5,30}", value):
        raise ApiError("Please enter a valid enrollment number.", field=field)
    return value


# ------------------------------------------------------------ ids and times

def new_id(prefix):
    """For example GP-2026-9F3A61C2"""
    return f"{prefix}-{date.today().year}-{secrets.token_hex(4).upper()}"


def given_id(data, prefix, model):
    """The id a page has chosen for a new record, or a new one."""
    value = data.get("id")
    if not value:
        return new_id(prefix)
    if not re.fullmatch(prefix + r"-[A-Za-z0-9\-]{1,30}", str(value)):
        raise ApiError(f"The ID must look like {prefix}-001.", field="id")
    if model.query.filter_by(id=value).first():
        raise ApiError("A record with this ID already exists.", 409, "id")
    return value


def next_number(model, prefix):
    """STU-2026-001, STU-2026-002, ..."""
    ids = [row.id for row in model.query.with_entities(model.id).filter(model.id.startswith(prefix, autoescape=True))]
    numbers = [int(i[len(prefix):]) for i in ids if i[len(prefix):].isdigit()]
    return f"{prefix}{max(numbers, default=0) + 1:03d}"


def iso(value):
    """Date or time as text; empty text when there is none."""
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%dT%H:%M:%S")
    return value.isoformat() if value else ""


def ago(then):
    minutes = int((datetime.now() - then).total_seconds() // 60)
    for size, name in ((1440, "day"), (60, "hour"), (1, "minute")):
        if minutes >= size:
            count = minutes // size
            return f"{count} {name}{'s' if count > 1 else ''} ago"
    return "Just now"


# ------------------------------------------------------------ uploaded photos

PHOTO_NAME = re.compile(r"[a-f0-9]{32}\.jpg")


def save_photo(content, folder, field="photo", largest_side=800):
    """Checks that the file really is an image, and saves a clean copy under a random name."""
    if not content:
        raise ApiError("Please upload a photo.", field=field)
    if len(content) > current_app.config["MAX_FILE_SIZE"]:
        raise ApiError("The photo is too large (maximum 3 MB).", field=field)
    try:
        image = Image.open(io.BytesIO(content), formats=("JPEG", "PNG", "WEBP"))
        if image.width * image.height > 40_000_000:
            raise ValueError
        image = ImageOps.exif_transpose(image).convert("RGB")  # the copy has no hidden data or location
    except (UnidentifiedImageError, ValueError, OSError, SyntaxError, Image.DecompressionBombError):
        raise ApiError("Please upload a valid JPG, PNG or WebP photo.", field=field) from None
    image.thumbnail((largest_side, largest_side))
    path = current_app.config["UPLOAD_FOLDER"] / folder
    path.mkdir(parents=True, exist_ok=True)
    name = secrets.token_hex(16) + ".jpg"
    image.save(path / name, "JPEG", quality=88)
    return name


def photo_from_text(value):
    """The student form sends the photo as data:image/png;base64,..."""
    try:
        return base64.b64decode(str(value).split(";base64,", 1)[1], validate=True)
    except (IndexError, ValueError):
        raise ApiError("Please upload a valid photo.", field="photo") from None


def delete_photo(folder, name):
    if name and PHOTO_NAME.fullmatch(name):
        (current_app.config["UPLOAD_FOLDER"] / folder / name).unlink(missing_ok=True)
