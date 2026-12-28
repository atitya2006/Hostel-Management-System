from datetime import date, datetime

from ..extensions import db
from ..utils.helpers import iso

METHODS = ("UPI", "Card", "Net Banking", "Bank Transfer", "Cash")


class Fee(db.Model):
    """A bill. What is paid is always counted from the confirmed payments."""
    __tablename__ = "fees"
    __table_args__ = (db.UniqueConstraint("student_id", "month", name="uq_fee_per_month"),
                      db.CheckConstraint("amount > 0", name="ck_fees_amount"))

    id = db.Column(db.String(40), primary_key=True)
    student_id = db.Column(db.ForeignKey("students.id"), nullable=False)
    month = db.Column(db.String(40), nullable=False)  # for example January 2027
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    due_date = db.Column(db.Date, nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    student = db.relationship("Student")
    payments = db.relationship("Payment", back_populates="fee", order_by="Payment.created_at", lazy="selectin")

    @property
    def paid(self):
        return [p for p in self.payments if p.status == "Paid"]

    @property
    def paid_amount(self):
        return sum(p.amount for p in self.paid)

    @property
    def status(self):
        if self.paid_amount >= self.amount:
            return "Paid"
        if self.due_date < date.today():
            return "Overdue"
        return "Partial" if self.paid else "Pending"

    def to_dict(self):
        last = self.paid[-1] if self.paid else None
        return {"id": self.id, "studentId": self.student_id, "month": self.month, "amount": float(self.amount),
                "paidAmount": float(self.paid_amount), "dueDate": iso(self.due_date), "status": self.status,
                "paidDate": iso(last.payment_date) if last else "", "method": last.method if last else "-",
                "txnId": (last.transaction_reference or last.id) if last else "-", "paymentIds": [p.id for p in self.paid]}


class Payment(db.Model):
    """Money for a bill. It is Pending until the office has checked that the money arrived."""
    __tablename__ = "payments"
    __table_args__ = (db.CheckConstraint("amount > 0", name="ck_payments_amount"),)

    id = db.Column(db.String(40), primary_key=True)
    fee_id = db.Column(db.ForeignKey("fees.id"), nullable=False, index=True)
    student_id = db.Column(db.ForeignKey("students.id"), nullable=False, index=True)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    payment_date = db.Column(db.Date, nullable=False, default=date.today)
    method = db.Column(db.Enum(*METHODS, name="payment_method"), nullable=False)
    transaction_reference = db.Column(db.String(80), unique=True)  # one bank transaction counts only once
    status = db.Column(db.Enum("Pending", "Paid", "Failed", "Refunded", name="payment_status"), nullable=False, default="Pending")
    confirmed_by = db.Column(db.ForeignKey("users.id", ondelete="SET NULL"))
    confirmed_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    fee = db.relationship("Fee", back_populates="payments")

    def to_dict(self):
        return {"id": self.id, "feeId": self.fee_id, "studentId": self.student_id, "month": self.fee.month,
                "amount": float(self.amount), "paymentDate": iso(self.payment_date), "method": self.method,
                "transactionReference": self.transaction_reference or "", "status": self.status, "confirmedAt": iso(self.confirmed_at)}
