import json
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.providers import razorpay_client
from app.core.ws import ws_manager
from app.models.entities import (
    FinancialLedger,
    Order,
    Payment,
    PaymentTransaction,
    Refund,
    Restaurant,
    User,
    WebhookEvent,
)
from app.modules.shared import log_audit, notify_user, q2, record_order_history

settings = get_settings()
router = APIRouter(prefix="/payments", tags=["Payments & Refunds"])


class CreatePaymentOrderRequest(BaseModel):
    order_id: str


class VerifyPaymentRequest(BaseModel):
    order_id: str
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class RefundRequest(BaseModel):
    amount: Optional[float] = Field(default=None, gt=0)
    reason: str = Field(..., min_length=3, max_length=240)


@router.post("/create-order")
async def create_razorpay_order(
    payload: CreatePaymentOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .filter(Order.id == payload.order_id, Order.customer_id == current_user.id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.payment_status == "PAID":
        raise HTTPException(status_code=400, detail="Order is already paid")
    if not razorpay_client.is_configured:
        raise HTTPException(
            status_code=503,
            detail=(
                "Razorpay credentials are not configured on the server yet. "
                "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (use test keys rzp_test_...) "
                "or select Cash on Delivery."
            ),
        )

    existing = (
        db.query(Payment)
        .filter(Payment.order_id == order.id, Payment.provider == "RAZORPAY", Payment.status == "CREATED")
        .first()
    )
    if existing and existing.provider_order_id:
        return {
            "key_id": settings.RAZORPAY_KEY_ID,
            "razorpay_order_id": existing.provider_order_id,
            "amount_paise": int(q2(existing.amount) * 100),
            "currency": "INR",
            "order_number": order.order_number,
        }

    amount_paise = int(q2(order.total_amount) * 100)
    rzp_order = await razorpay_client.create_order(
        amount_paise=amount_paise,
        receipt=order.order_number,
        notes={"order_id": order.id, "customer_id": current_user.id},
    )
    payment = Payment(
        order_id=order.id,
        user_id=current_user.id,
        provider="RAZORPAY",
        provider_order_id=rzp_order["id"],
        idempotency_key=f"pay:{order.id}:{rzp_order['id']}",
        amount=order.total_amount,
        currency="INR",
        status="CREATED",
    )
    db.add(payment)
    db.flush()
    db.add(
        PaymentTransaction(
            payment_id=payment.id,
            event_type="ORDER_CREATED",
            amount=order.total_amount,
            status="CREATED",
            raw_payload=rzp_order,
        )
    )
    db.commit()
    return {
        "key_id": settings.RAZORPAY_KEY_ID,
        "razorpay_order_id": rzp_order["id"],
        "amount_paise": amount_paise,
        "currency": "INR",
        "order_number": order.order_number,
    }


@router.post("/verify")
async def verify_razorpay_payment(
    payload: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .filter(Order.id == payload.order_id, Order.customer_id == current_user.id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    payment = (
        db.query(Payment)
        .filter(
            Payment.order_id == order.id,
            Payment.provider_order_id == payload.razorpay_order_id,
        )
        .first()
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Payment order record not found")

    if payment.status == "CAPTURED":
        return {"status": "already_verified", "order_id": order.id, "payment_status": "PAID"}

    valid = razorpay_client.verify_payment_signature(
        payload.razorpay_order_id, payload.razorpay_payment_id, payload.razorpay_signature
    )
    if not valid:
        payment.status = "FAILED"
        payment.failure_reason = "Invalid HMAC signature"
        order.payment_status = "FAILED"
        db.add(
            PaymentTransaction(
                payment_id=payment.id,
                event_type="SIGNATURE_VERIFICATION_FAILED",
                amount=payment.amount,
                status="FAILED",
                raw_payload=payload.model_dump(),
            )
        )
        db.commit()
        raise HTTPException(status_code=400, detail="Payment signature verification failed")

    payment.provider_payment_id = payload.razorpay_payment_id
    payment.status = "CAPTURED"
    prev = order.status
    order.payment_status = "PAID"
    if order.status == "PENDING_PAYMENT":
        order.status = "PLACED"
        record_order_history(db, order, prev, "PLACED", actor=current_user, note="Payment verified")

    db.add(
        PaymentTransaction(
            payment_id=payment.id,
            event_type="SIGNATURE_VERIFIED",
            amount=payment.amount,
            status="CAPTURED",
            raw_payload={"razorpay_payment_id": payload.razorpay_payment_id},
        )
    )
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    await notify_user(
        db,
        current_user.id,
        f"Payment received for {order.order_number}",
        f"₹{float(order.total_amount):.2f} verified via Razorpay.",
        category="PAYMENT",
        send_email=True,
    )
    if rest and rest.owner_id:
        await notify_user(
            db,
            rest.owner_id,
            f"New Paid Order {order.order_number}",
            f"Prepaid order worth ₹{float(order.total_amount):.0f} ready for confirmation.",
            category="RESTAURANT",
        )
    db.commit()
    await ws_manager.broadcast_order(
        order.id, {"event": "PAYMENT_VERIFIED", "order_id": order.id, "status": order.status}
    )
    await ws_manager.broadcast_restaurant(
        order.restaurant_id, {"event": "NEW_ORDER", "order_id": order.id}
    )
    return {"status": "verified", "order_id": order.id, "payment_status": "PAID"}


@router.post("/webhooks/razorpay")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    if not razorpay_client.webhook_configured:
        raise HTTPException(status_code=503, detail="RAZORPAY_WEBHOOK_SECRET not configured")
    raw_body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    if not razorpay_client.verify_webhook_signature(raw_body, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    body = json.loads(raw_body.decode("utf-8"))
    event_id = request.headers.get("X-Razorpay-Event-Id") or body.get("id") or ""
    event_type = body.get("event", "")
    if not event_id:
        raise HTTPException(status_code=400, detail="Missing event ID")

    # Strict idempotency: ignore already-processed webhook events
    if db.query(WebhookEvent.id).filter(WebhookEvent.event_id == event_id).first():
        return {"status": "duplicate_ignored"}

    db.add(
        WebhookEvent(
            provider="RAZORPAY",
            event_id=event_id,
            event_type=event_type,
            payload=body,
        )
    )

    entity = body.get("payload", {}).get("payment", {}).get("entity", {})
    rzp_order_id = entity.get("order_id")
    rzp_payment_id = entity.get("id")

    if event_type == "payment.captured" and rzp_order_id:
        payment = db.query(Payment).filter(Payment.provider_order_id == rzp_order_id).first()
        if payment and payment.status != "CAPTURED":
            payment.status = "CAPTURED"
            payment.provider_payment_id = rzp_payment_id
            payment.method = entity.get("method")
            order = db.query(Order).filter(Order.id == payment.order_id).first()
            if order:
                prev = order.status
                order.payment_status = "PAID"
                if order.status == "PENDING_PAYMENT":
                    order.status = "PLACED"
                    record_order_history(db, order, prev, "PLACED", note="Razorpay webhook captured")
    elif event_type == "payment.failed" and rzp_order_id:
        payment = db.query(Payment).filter(Payment.provider_order_id == rzp_order_id).first()
        if payment and payment.status != "CAPTURED":
            payment.status = "FAILED"
            payment.failure_reason = entity.get("error_description", "Payment failed")
            order = db.query(Order).filter(Order.id == payment.order_id).first()
            if order:
                order.payment_status = "FAILED"

    db.commit()
    return {"status": "processed"}


@router.get("/history")
def payment_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(Payment).order_by(Payment.created_at.desc()).limit(100)
    if current_user.role not in {"SUPER_ADMIN", "SUPPORT"}:
        query = query.filter(Payment.user_id == current_user.id)
    rows = query.all()
    order_ids = {p.order_id for p in rows}
    order_nums = (
        {o.id: o.order_number for o in db.query(Order).filter(Order.id.in_(order_ids)).all()}
        if order_ids
        else {}
    )
    return [
        {
            "id": p.id,
            "order_id": p.order_id,
            "order_number": order_nums.get(p.order_id, ""),
            "provider": p.provider,
            "provider_payment_id": p.provider_payment_id,
            "amount": float(p.amount),
            "currency": p.currency,
            "status": p.status,
            "method": p.method,
            "failure_reason": p.failure_reason,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in rows
    ]


@router.post("/{order_id}/refund")
async def initiate_refund(
    order_id: str,
    payload: RefundRequest,
    current_user: User = Depends(require_roles(["SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    payment = (
        db.query(Payment)
        .filter(Payment.order_id == order.id, Payment.status == "CAPTURED")
        .first()
    )
    if not payment:
        raise HTTPException(status_code=400, detail="No captured online payment found for this order")

    refund_amount = q2(payload.amount) if payload.amount is not None else q2(payment.amount)
    if refund_amount > q2(payment.amount):
        raise HTTPException(status_code=400, detail="Refund exceeds captured payment amount")

    prov_ref_id = None
    ref_status = "PENDING"
    if payment.provider_payment_id and razorpay_client.is_configured:
        resp = await razorpay_client.create_refund(
            payment.provider_payment_id,
            int(refund_amount * 100),
            notes={"order_number": order.order_number, "reason": payload.reason},
        )
        prov_ref_id = resp.get("id")
        ref_status = "PROCESSED"

    refund = Refund(
        payment_id=payment.id,
        order_id=order.id,
        provider_refund_id=prov_ref_id,
        amount=refund_amount,
        reason=payload.reason,
        status=ref_status,
        initiated_by=current_user.id,
    )
    db.add(refund)
    order.payment_status = "REFUNDED" if refund_amount == q2(payment.amount) else "PARTIALLY_REFUNDED"
    if refund_amount == q2(payment.amount):
        payment.status = "REFUNDED"

    db.add(
        FinancialLedger(
            order_id=order.id,
            restaurant_id=order.restaurant_id,
            entry_type="REFUND",
            debit=refund_amount,
            description=f"Refund ({ref_status}): {payload.reason}",
        )
    )
    log_audit(
        db,
        current_user,
        "REFUND_INITIATED",
        "order",
        order.id,
        {"amount": float(refund_amount), "status": ref_status, "reason": payload.reason},
    )
    await notify_user(
        db,
        order.customer_id,
        f"Refund initiated for {order.order_number}",
        f"₹{float(refund_amount):.2f} refund status: {ref_status}.",
        category="PAYMENT",
        send_email=True,
    )
    db.commit()
    return {"id": refund.id, "amount": float(refund_amount), "status": ref_status, "provider_refund_id": prov_ref_id}

