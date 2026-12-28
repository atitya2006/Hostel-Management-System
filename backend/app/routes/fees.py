"""Bills and payments."""
import re
from datetime import date, datetime

from flask import Blueprint, request
from flask_jwt_extended import current_user

from ..extensions import db
from ..models import Fee, Payment
from ..models.fees import METHODS
from ..services.activity_service import log, notify_user
from ..utils.decorators import OFFICE, allow, login_required, roles_required
from ..utils.helpers import ApiError, body, choice, day, given_id, money, new_id, ok, pages, text
from . import student as students

bp = Blueprint("fees", __name__, url_prefix="/api")
PAGE = "pages/fees.html"


def only_own(user, model):
    """Students see their own rows, hostel staff see none."""
    if user.role == "STUDENT":
        return model.query.filter_by(student_id=user.record_id)
    return model.query if user.role in OFFICE else model.query.filter(db.false())


def visible(user):
    return only_own(user, Fee)


def find(user, fee_id, lock=False):
    query = visible(user).filter_by(id=fee_id)
    fee = (query.with_for_update().populate_existing() if lock else query).first()
    if not fee:
        raise ApiError("Bill not found.", 404, "feeId")
    return fee


def save(user, data, fee=None):
    allow(user, *OFFICE)
    amount = money(data, "amount", "the bill", 1)
    is_new = fee is None
    if is_new:
        student = students.find(user, data.get("studentId"))
        fee = Fee(id=given_id(data, "FEE", Fee), student_id=student.id)
    elif amount < fee.paid_amount:
        raise ApiError("The bill cannot be lower than what is already paid.", 409, "amount")
    fee.amount, fee.due_date = amount, day(data, "dueDate", "due date")
    fee.month = text(data, "month", "Month", 40, plain=True)
    with db.session.no_autoflush:
        if Fee.query.filter(Fee.student_id == fee.student_id, Fee.month == fee.month, Fee.id != fee.id).first():
            raise ApiError(f"This student already has a bill for {fee.month}.", 409, "month")
    db.session.add(fee)
    db.session.flush()
    if is_new:
        notify_user(student.user_id, "fee", "New Hostel Bill", f"₹{amount:,.0f} for {fee.month}, due on {fee.due_date:%d %b %Y}.", PAGE)
    log(user, f"{'Created' if is_new else 'Changed'} bill {fee.id} of ₹{amount:,.0f} for {fee.student_id}", "Fees", "Success" if is_new else "Info")
    return fee


def add_payment(user, data):
    """Writes down a payment as Pending. It does not count until confirm() was called."""
    allow(user, *OFFICE)
    fee = find(user, data.get("feeId"), lock=True)
    amount = money(data, "amount", "the payment", 1)
    if amount > fee.amount - fee.paid_amount:
        raise ApiError(f"Only ₹{fee.amount - fee.paid_amount:,.2f} is still due on this bill.", 409, "amount")
    paid_on = day(data, "paymentDate", "payment date", False) or date.today()
    if paid_on > date.today():
        raise ApiError("The payment date cannot be in the future.", field="paymentDate")
    payment = Payment(id=new_id("PAY"), fee=fee, student_id=fee.student_id, amount=amount, payment_date=paid_on,
                      method=choice(data, "method", "payment method", METHODS), status="Pending", created_at=datetime.now())
    _set_reference(payment, data)
    db.session.add(payment)
    db.session.flush()
    log(user, f"Recorded payment {payment.id} of ₹{amount:,.2f} for {fee.id}", "Fees")
    return payment


def _set_reference(payment, data):
    reference = text(data, "transactionReference", "Transaction ID", 80, False, plain=True)
    if reference:
        with db.session.no_autoflush:
            if Payment.query.filter(Payment.transaction_reference == reference, Payment.id != payment.id).first():
                raise ApiError("This transaction ID was already used for another payment.", 409, "transactionReference")
        payment.transaction_reference = reference


def confirm(user, payment_id, data):
    """An admin or warden has checked the bank account (or counted the cash), so the payment is successful."""
    allow(user, *OFFICE)
    payment = only_own(user, Payment).filter_by(id=payment_id).first()
    if not payment:
        raise ApiError("Payment not found.", 404)
    fee = find(user, payment.fee_id, lock=True)
    db.session.refresh(payment)
    if payment.status != "Pending":
        raise ApiError(f"This payment is already {payment.status.lower()}.", 409)
    _set_reference(payment, data)
    if payment.amount > fee.amount - fee.paid_amount:
        raise ApiError("This payment is more than what is still due.", 409, "amount")
    payment.status, payment.confirmed_by, payment.confirmed_at = "Paid", user.id, datetime.now()
    unproven = payment.method != "Cash" and not payment.transaction_reference  # stands out in the audit log
    log(user, f"Confirmed payment {payment.id} of ₹{payment.amount:,.2f}{' WITHOUT a transaction ID' if unproven else ''}", "Fees",
        "Warning" if unproven else "Success")
    notify_user(fee.student.user_id, "fee", "Payment Received", f"₹{payment.amount:,.0f} for {fee.month} was received.", PAGE)
    return payment


def save_from_page(user, data, fee=None):
    """The fees page sends the whole bill. More paidAmount than before means that the office has received money."""
    if fee is None:
        fee = save(user, data)
        if data.get("status") == "Paid":  # the page uses this for cash
            confirm(user, add_payment(user, {"feeId": fee.id, "amount": fee.amount, "method": "Cash"}).id, {})
        return fee
    fee = find(user, fee.id, lock=True)
    # The amounts are only right if the page knows all payments. It does not reload after its own payments, so those are fine.
    known, paid = set(data.get("paymentIds") or []), {p.id: p for p in fee.paid}
    if known - set(paid) or any(p.confirmed_by != user.id for p in fee.paid if p.id not in known):
        raise ApiError("Someone else has changed this bill. The page will refresh.", 409)
    received = money(data, "paidAmount", "the payment") - fee.paid_amount
    reference = str(data.get("txnId") or "").strip("-")
    if re.fullmatch(r"TXN\d{7}", reference):  # filled in by the page when the field was empty, so it proves nothing
        reference = ""
    if not received:
        if reference and reference not in [value for p in fee.paid for value in (p.id, p.transaction_reference)]:
            raise ApiError("This bill has changed in the meantime. The page will refresh.", 409)
        return save(user, data, fee)
    payment = add_payment(user, {"feeId": fee.id, "amount": received, "method": data.get("method"), "transactionReference": reference})
    confirm(user, payment.id, {})
    return fee


@bp.post("/fees")
@roles_required(*OFFICE)
def create():
    """{"studentId": "STU-2026-001", "month": "January 2027", "amount": 8500, "dueDate": "2027-01-10"}"""
    fee = save(current_user, body())
    db.session.commit()
    return ok(fee.to_dict(), "Bill created.", 201)


@bp.get("/fees")
@login_required
def index():
    """?studentId= ?month= and ?status=Paid, Pending, Partial, Overdue or unpaid"""
    query, wanted = visible(current_user), request.args.get("status")
    if request.args.get("studentId"):
        query = query.filter_by(student_id=request.args["studentId"])
    if request.args.get("month"):
        query = query.filter_by(month=request.args["month"])
    query = query.order_by(Fee.due_date.desc(), Fee.id)
    if not wanted:
        return pages(query)
    rows = [fee for fee in query if fee.status == wanted or (wanted == "unpaid" and fee.status != "Paid")]
    return ok([fee.to_dict() for fee in rows], total=len(rows))


@bp.get("/fees/student/<student_id>")
@login_required
def of_student(student_id):
    if current_user.role == "STUDENT" and student_id != current_user.record_id:
        raise ApiError("You can only see your own bills.", 403)
    allow(current_user, *OFFICE, "STUDENT")
    student = students.find(current_user, student_id)
    rows = visible(current_user).filter_by(student_id=student.id).order_by(Fee.due_date.desc()).all()
    billed, paid = float(sum(f.amount for f in rows)), float(sum(f.paid_amount for f in rows))
    return ok({"studentId": student.id, "billed": billed, "paid": paid, "due": billed - paid, "fees": [f.to_dict() for f in rows]})


@bp.put("/fees/<fee_id>")
@roles_required(*OFFICE)
def update(fee_id):
    fee = find(current_user, fee_id, lock=True)
    save(current_user, {**fee.to_dict(), **body()}, fee)
    db.session.commit()
    return ok(fee.to_dict(), "Bill updated.")


@bp.post("/payments")
@roles_required(*OFFICE)
def create_payment():
    """{"feeId": "FEE-...", "amount": 8500, "method": "UPI", "transactionReference": "..."} - saved as Pending"""
    payment = add_payment(current_user, body())
    db.session.commit()
    return ok(payment.to_dict(), "Payment recorded. Confirm it after you have checked that the money arrived.", 201)


@bp.put("/payments/<payment_id>/confirm")
@roles_required(*OFFICE)
def confirm_payment(payment_id):
    payment = confirm(current_user, payment_id, request.get_json(silent=True) or {})
    db.session.commit()
    return ok(payment.to_dict(), "Payment confirmed.")


@bp.put("/payments/<payment_id>/status")
@roles_required(*OFFICE)
def change_payment(payment_id):
    """{"status": "Failed"} for a pending payment, {"status": "Refunded"} for a paid one"""
    status = choice(body(), "status", "status", ("Failed", "Refunded"))
    payment = Payment.query.filter_by(id=payment_id).with_for_update().populate_existing().first()
    if not payment:
        raise ApiError("Payment not found.", 404)
    if payment.status != ("Pending" if status == "Failed" else "Paid"):
        raise ApiError(f"This payment is {payment.status.lower()}, so it cannot become {status.lower()}.", 409)
    payment.status = status
    log(current_user, f"Payment {payment.id} is now {status.lower()}", "Fees", "Warning")
    db.session.commit()
    return ok(payment.to_dict(), "Payment updated.")


@bp.get("/payments/history")
@login_required
def history():
    """?studentId= ?status="""
    query = only_own(current_user, Payment)
    for name, column in (("studentId", "student_id"), ("status", "status")):
        if request.args.get(name):
            query = query.filter_by(**{column: request.args[name]})
    return pages(query.order_by(Payment.created_at.desc()))
