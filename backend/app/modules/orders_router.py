from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.providers import razorpay_client
from app.core.rate_limit import limit_requests
from app.core.security import generate_otp
from app.core.ws import ws_manager
from app.models.entities import (
    Addon,
    Cart,
    CartItem,
    CouponRedemption,
    DeliveryAssignment,
    DeliveryPartner,
    FinancialLedger,
    FoodVariant,
    MenuItem,
    Order,
    OrderItem,
    Payment,
    Refund,
    Restaurant,
    User,
)
from app.modules.customer_router import compute_coupon_discount
from app.modules.shared import (
    ORDER_TRANSITIONS,
    get_setting_bool,
    get_setting_decimal,
    log_audit,
    notify_user,
    q2,
    record_delivered_ledger,
    record_order_history,
    serialize_order,
    unique_order_number,
)

settings = get_settings()
router = APIRouter(prefix="/orders", tags=["Orders & Tracking"])


class OrderItemInput(BaseModel):
    menu_item_id: str
    quantity: int = Field(..., ge=1, le=50)
    variant_id: Optional[str] = None
    addon_ids: list[str] = Field(default_factory=list)
    customization: Optional[str] = Field(default=None, max_length=240)


class CreateOrderRequest(BaseModel):
    restaurant_id: str
    items: List[OrderItemInput] = Field(..., min_length=1, max_length=50)
    delivery_address: str = Field(..., min_length=5, max_length=300)
    delivery_lat: Optional[float] = None
    delivery_lng: Optional[float] = None
    contact_phone: str = Field(..., min_length=7, max_length=30)
    payment_method: str = "RAZORPAY"  # RAZORPAY | COD
    coupon_code: Optional[str] = None
    tip_amount: float = Field(default=0.0, ge=0, le=500)
    special_instructions: Optional[str] = Field(default=None, max_length=500)
    idempotency_key: Optional[str] = Field(default=None, max_length=80)


class OrderStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = Field(default=None, max_length=240)
    delivery_otp: Optional[str] = Field(default=None, max_length=6)


class CancelOrderRequest(BaseModel):
    reason: str = Field(default="Cancelled by customer", max_length=240)


def _assert_order_access(order: Order, user: User, db: Session) -> Restaurant | None:
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    if user.role in {"SUPER_ADMIN", "SUPPORT"}:
        return rest
    if user.role == "CUSTOMER" and order.customer_id == user.id:
        return rest
    if user.role == "RESTAURANT_OWNER" and rest and rest.owner_id == user.id:
        return rest
    if user.role == "DELIVERY_PARTNER" and order.delivery_partner_id == user.id:
        return rest
    raise HTTPException(status_code=403, detail="Not authorized to access this order")


@router.post("", status_code=201, dependencies=[Depends(limit_requests("orders_create", 15, 60))])
async def create_order(
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Duplicate order protection via idempotency key
    if payload.idempotency_key:
        existing = (
            db.query(Order)
            .options(selectinload(Order.items))
            .filter(
                Order.idempotency_key == payload.idempotency_key,
                Order.customer_id == current_user.id,
            )
            .first()
        )
        if existing:
            r = db.query(Restaurant).filter(Restaurant.id == existing.restaurant_id).first()
            return serialize_order(existing, {r.id: r} if r else {})

    restaurant = db.query(Restaurant).filter(Restaurant.id == payload.restaurant_id).first()
    if not restaurant or not restaurant.is_approved:
        raise HTTPException(status_code=404, detail="Restaurant not found or not yet approved")
    if not restaurant.is_open:
        raise HTTPException(status_code=400, detail="Restaurant is currently closed")

    method = payload.payment_method.upper()
    if method not in {"RAZORPAY", "COD"}:
        # Treat UPI/CARD legacy labels as online Razorpay checkout (NEVER mark PAID without verification!)
        if method in {"UPI", "CARD", "NETBANKING", "WALLET"}:
            method = "RAZORPAY"
        else:
            raise HTTPException(status_code=400, detail="Unsupported payment method")

    # Authoritative backend item pricing including variants & add-ons
    menu_ids = [i.menu_item_id for i in payload.items]
    menu_rows = (
        db.query(MenuItem)
        .options(selectinload(MenuItem.variant_rows), selectinload(MenuItem.addon_rows))
        .filter(MenuItem.id.in_(menu_ids), MenuItem.restaurant_id == restaurant.id)
        .all()
    )
    menu_map = {m.id: m for m in menu_rows}

    subtotal = Decimal("0.00")
    order_items: list[OrderItem] = []

    for item_in in payload.items:
        menu_item = menu_map.get(item_in.menu_item_id)
        if not menu_item:
            raise HTTPException(
                status_code=400, detail="All items must belong to the selected restaurant"
            )
        if not menu_item.is_available:
            raise HTTPException(status_code=400, detail=f"{menu_item.name} is currently unavailable")

        unit_price = q2(menu_item.discount_price or menu_item.price)
        custom_parts: list[str] = []

        if item_in.variant_id:
            variant_map = {v.id: v for v in menu_item.variant_rows}
            variant = variant_map.get(item_in.variant_id)
            if not variant:
                raise HTTPException(status_code=400, detail="Invalid food variant selected")
            unit_price = q2(unit_price + Decimal(str(variant.price_delta)))
            custom_parts.append(variant.label)

        if item_in.addon_ids:
            addon_map = {a.id: a for a in menu_item.addon_rows if a.is_available}
            for aid in item_in.addon_ids:
                addon = addon_map.get(aid)
                if not addon:
                    raise HTTPException(status_code=400, detail="Invalid or unavailable add-on")
                unit_price = q2(unit_price + Decimal(str(addon.price)))
                custom_parts.append(f"+{addon.name}")

        if item_in.customization:
            custom_parts.append(item_in.customization.strip())

        line_total = q2(unit_price * item_in.quantity)
        subtotal += line_total
        order_items.append(
            OrderItem(
                menu_item_id=menu_item.id,
                name=menu_item.name,
                quantity=item_in.quantity,
                unit_price=unit_price,
                total_price=line_total,
                customization=", ".join(custom_parts)[:240] or None,
            )
        )

    delivery_fee = q2(restaurant.delivery_fee)
    packaging_fee = q2(restaurant.packaging_fee)
    platform_fee = get_setting_decimal(db, "platform_fee", settings.PLATFORM_FEE)
    tip_amount = q2(payload.tip_amount)

    discount_amount, coupon = compute_coupon_discount(
        db,
        payload.coupon_code,
        subtotal,
        user_id=current_user.id,
        raise_on_invalid=bool(payload.coupon_code),
    )

    taxable_food = max(Decimal("0.00"), subtotal - discount_amount)
    food_gst = q2(taxable_food * Decimal(str(settings.FOOD_GST_RATE)))
    service_gst = q2((delivery_fee + platform_fee + packaging_fee) * Decimal(str(settings.SERVICE_GST_RATE)))
    tax_amount = q2(food_gst + service_gst)

    total_amount = q2(
        max(
            Decimal("0.00"),
            subtotal + delivery_fee + packaging_fee + platform_fee + tax_amount + tip_amount - discount_amount,
        )
    )

    # COD controls
    if method == "COD":
        if not get_setting_bool(db, "cod_enabled", True):
            raise HTTPException(status_code=400, detail="Cash on Delivery is currently disabled")
        cod_max = get_setting_decimal(db, "cod_max_amount", settings.COD_MAX_AMOUNT)
        if total_amount > cod_max:
            raise HTTPException(
                status_code=400,
                detail=f"Cash on Delivery is available only up to ₹{float(cod_max):.0f}",
            )

    order_num = unique_order_number(db)
    fy = f"{datetime.now(timezone.utc).year % 100}{(datetime.now(timezone.utc).year + 1) % 100}"
    initial_status = "PLACED" if method == "COD" else "PENDING_PAYMENT"

    order = Order(
        order_number=order_num,
        idempotency_key=payload.idempotency_key,
        customer_id=current_user.id,
        restaurant_id=restaurant.id,
        status=initial_status,
        delivery_address=payload.delivery_address.strip(),
        delivery_lat=payload.delivery_lat,
        delivery_lng=payload.delivery_lng,
        contact_phone=payload.contact_phone.strip(),
        payment_method=method,
        payment_status="PENDING",  # NEVER mark online order PAID before verified payment
        coupon_code=coupon.code if coupon else None,
        invoice_number=f"INV-{fy}-{order_num.replace('RVN-', '')}",
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        packaging_fee=packaging_fee,
        platform_fee=platform_fee,
        tip_amount=tip_amount,
        food_gst_amount=food_gst,
        service_gst_amount=service_gst,
        tax_amount=tax_amount,
        discount_amount=discount_amount,
        total_amount=total_amount,
        delivery_otp=generate_otp(4),
        special_instructions=payload.special_instructions,
        estimated_minutes=restaurant.delivery_time_min,
        items=order_items,
    )
    db.add(order)
    db.flush()

    if coupon:
        coupon.usage_count += 1
        db.add(
            CouponRedemption(
                coupon_id=coupon.id,
                user_id=current_user.id,
                order_id=order.id,
                discount_amount=discount_amount,
            )
        )

    record_order_history(
        db,
        order,
        from_status=None,
        to_status=initial_status,
        actor=current_user,
        note="Order created",
    )

    # Clear user's server-side cart on successful checkout
    cart = db.query(Cart).filter(Cart.user_id == current_user.id).first()
    if cart:
        db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
        cart.restaurant_id = None

    if method == "COD":
        db.add(
            Payment(
                order_id=order.id,
                user_id=current_user.id,
                provider="COD",
                amount=total_amount,
                status="CREATED",
                method="COD",
            )
        )
        await notify_user(
            db,
            current_user.id,
            f"Order {order.order_number} placed!",
            f"Sent to {restaurant.name}. Share OTP {order.delivery_otp} upon delivery.",
            send_email=True,
        )
        if restaurant.owner_id:
            await notify_user(
                db,
                restaurant.owner_id,
                f"New Order {order.order_number}!",
                f"COD order worth ₹{float(total_amount):.0f} waiting for confirmation.",
                category="RESTAURANT",
            )

    db.commit()
    db.refresh(order)

    result = serialize_order(order, {restaurant.id: restaurant}, include_history=True)
    if method == "COD":
        await ws_manager.broadcast_restaurant(restaurant.id, {"event": "NEW_ORDER", "order": result})
        await ws_manager.broadcast_admin({"event": "NEW_ORDER", "order": result})
    return result


@router.get("")
def list_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Order).options(selectinload(Order.items)).order_by(Order.created_at.desc())

    if current_user.role == "CUSTOMER":
        query = query.filter(Order.customer_id == current_user.id)
    elif current_user.role == "RESTAURANT_OWNER":
        owned_ids = [
            r[0] for r in db.query(Restaurant.id).filter(Restaurant.owner_id == current_user.id).all()
        ]
        if not owned_ids:
            return []
        query = query.filter(
            Order.restaurant_id.in_(owned_ids), Order.status != "PENDING_PAYMENT"
        )
    elif current_user.role == "DELIVERY_PARTNER":
        query = query.filter(Order.delivery_partner_id == current_user.id)
    # SUPER_ADMIN and SUPPORT can list all orders

    orders = query.offset((page - 1) * page_size).limit(page_size).all()
    rest_ids = {o.restaurant_id for o in orders}
    rest_map = (
        {r.id: r for r in db.query(Restaurant).filter(Restaurant.id.in_(rest_ids)).all()}
        if rest_ids
        else {}
    )
    include_otp = current_user.role in {"CUSTOMER", "SUPER_ADMIN", "SUPPORT"}
    mask_phone = current_user.role in {"DELIVERY_PARTNER", "RESTAURANT_OWNER"}
    return [
        serialize_order(o, rest_map, include_otp=include_otp, mask_phone=mask_phone)
        for o in orders
    ]


@router.get("/{order_id}")
def get_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .options(selectinload(Order.items), selectinload(Order.history))
        .filter(or_(Order.id == order_id, Order.order_number == order_id))
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    rest = _assert_order_access(order, current_user, db)
    include_otp = current_user.role in {"CUSTOMER", "SUPER_ADMIN", "SUPPORT"}
    mask_phone = current_user.role in {"DELIVERY_PARTNER", "RESTAURANT_OWNER"} and order.status == "DELIVERED"
    return serialize_order(
        order,
        {rest.id: rest} if rest else {},
        include_otp=include_otp,
        include_history=True,
        mask_phone=mask_phone,
    )


@router.get("/{order_id}/invoice")
def get_invoice(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .options(selectinload(Order.items))
        .filter(or_(Order.id == order_id, Order.order_number == order_id))
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    rest = _assert_order_access(order, current_user, db)
    food_gst = float(order.food_gst_amount)
    service_gst = float(order.service_gst_amount)
    return {
        "invoice_number": order.invoice_number,
        "order_number": order.order_number,
        "issued_at": order.created_at.isoformat() if order.created_at else None,
        "supplier": {
            "legal_name": settings.COMPANY_LEGAL_NAME,
            "gstin": settings.COMPANY_GSTIN,
            "address": settings.COMPANY_ADDRESS,
        },
        "restaurant": {
            "name": rest.name if rest else "",
            "address": rest.address if rest else "",
            "fssai_license": rest.fssai_license if rest else None,
            "gstin": rest.gstin if rest else None,
        },
        "items": [
            {
                "name": i.name,
                "quantity": i.quantity,
                "unit_price": float(i.unit_price),
                "total_price": float(i.total_price),
                "hsn_sac": "996331",
            }
            for i in order.items
        ],
        "breakdown": {
            "subtotal": float(order.subtotal),
            "discount": float(order.discount_amount),
            "delivery_fee": float(order.delivery_fee),
            "packaging_fee": float(order.packaging_fee),
            "platform_fee": float(order.platform_fee),
            "tip_amount": float(order.tip_amount),
            "cgst_food": round(food_gst / 2, 2),
            "sgst_food": round(food_gst / 2, 2),
            "cgst_service": round(service_gst / 2, 2),
            "sgst_service": round(service_gst / 2, 2),
            "total_tax": float(order.tax_amount),
            "grand_total": float(order.total_amount),
        },
        "compliance_note": "Verify exact GST Section 9(5) / CGST-SGST vs IGST applicability with a Chartered Accountant.",
    }


@router.patch("/{order_id}/status")
async def update_order_status(
    order_id: str,
    payload: OrderStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .options(selectinload(Order.items), selectinload(Order.history))
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    rest = _assert_order_access(order, current_user, db)

    if current_user.role == "CUSTOMER":
        raise HTTPException(status_code=403, detail="Use /cancel endpoint to cancel your order")

    target = payload.status.upper()
    if current_user.role == "RESTAURANT_OWNER" and target not in {
        "CONFIRMED",
        "PREPARING",
        "READY_FOR_PICKUP",
        "REJECTED",
    }:
        raise HTTPException(status_code=403, detail="Restaurant cannot set this order status")

    if current_user.role == "DELIVERY_PARTNER" and target not in {
        "PICKED_UP",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
    }:
        raise HTTPException(status_code=403, detail="Delivery partner cannot set this order status")

    allowed = ORDER_TRANSITIONS.get(order.status, set())
    if target not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status transition from {order.status} to {target}",
        )

    # Server-side OTP verification required for delivery partners completing delivery
    if target == "DELIVERED" and current_user.role == "DELIVERY_PARTNER":
        if not payload.delivery_otp or payload.delivery_otp.strip() != order.delivery_otp:
            raise HTTPException(status_code=400, detail="Invalid 4-digit delivery OTP")
        order.otp_verified_at = datetime.now(timezone.utc)

    prev = order.status
    order.status = target
    if target == "REJECTED":
        order.rejection_reason = payload.note or "Rejected by restaurant"
    if target == "DELIVERED":
        if order.payment_method == "COD":
            order.payment_status = "PAID"
        if rest:
            record_delivered_ledger(db, order, rest)
        if order.delivery_partner_id:
            dp = (
                db.query(DeliveryPartner)
                .filter(DeliveryPartner.user_id == order.delivery_partner_id)
                .first()
            )
            if dp:
                earning = q2(Decimal(str(order.delivery_fee)) + Decimal(str(order.tip_amount)))
                dp.total_earnings = q2(Decimal(str(dp.total_earnings)) + earning)
                if order.payment_method == "COD":
                    dp.cod_cash_in_hand = q2(Decimal(str(dp.cod_cash_in_hand)) + Decimal(str(order.total_amount)))
            assign = (
                db.query(DeliveryAssignment)
                .filter(
                    DeliveryAssignment.order_id == order.id,
                    DeliveryAssignment.partner_user_id == order.delivery_partner_id,
                    DeliveryAssignment.status == "ACCEPTED",
                )
                .first()
            )
            if assign:
                assign.status = "COMPLETED"
                assign.delivered_at = datetime.now(timezone.utc)

    order.updated_at = datetime.now(timezone.utc)
    record_order_history(db, order, prev, target, actor=current_user, note=payload.note)
    log_audit(
        db,
        current_user,
        "ORDER_STATUS_UPDATED",
        "order",
        order.id,
        {"from": prev, "to": target, "note": payload.note},
    )

    # Automatic refund initiation if paid online order is rejected
    if target == "REJECTED" and order.payment_status == "PAID":
        pay = (
            db.query(Payment)
            .filter(Payment.order_id == order.id, Payment.status == "CAPTURED")
            .first()
        )
        if pay:
            ref_status = "PENDING"
            prov_ref_id = None
            if pay.provider_payment_id and razorpay_client.is_configured:
                try:
                    resp = await razorpay_client.create_refund(
                        pay.provider_payment_id,
                        int(q2(pay.amount) * 100),
                        notes={"order_number": order.order_number, "reason": "Restaurant rejected"},
                    )
                    prov_ref_id = resp.get("id")
                    ref_status = "PROCESSED"
                except Exception:
                    ref_status = "PENDING"
            db.add(
                Refund(
                    payment_id=pay.id,
                    order_id=order.id,
                    provider_refund_id=prov_ref_id,
                    amount=pay.amount,
                    reason=order.rejection_reason or "Rejected by restaurant",
                    status=ref_status,
                    initiated_by=current_user.id,
                )
            )
            db.add(
                FinancialLedger(
                    order_id=order.id,
                    restaurant_id=order.restaurant_id,
                    entry_type="REFUND",
                    debit=pay.amount,
                    description=f"Auto-refund initiated ({ref_status}) for {order.order_number}",
                )
            )

    await notify_user(
        db,
        order.customer_id,
        f"Order {order.order_number}: {target.replace('_', ' ').title()}",
        payload.note or f"Your order status changed to {target.replace('_', ' ')}.",
    )
    db.commit()
    db.refresh(order)

    result = serialize_order(
        order, {rest.id: rest} if rest else {}, include_otp=False, include_history=True
    )
    await ws_manager.broadcast_order(order.id, {"event": "STATUS_UPDATED", "order": result})
    await ws_manager.broadcast_restaurant(order.restaurant_id, {"event": "STATUS_UPDATED", "order": result})
    await ws_manager.broadcast_admin({"event": "STATUS_UPDATED", "order": result})
    return result


@router.post("/{order_id}/cancel")
async def cancel_order(
    order_id: str,
    payload: CancelOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if current_user.role == "CUSTOMER" and order.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    if order.status not in {"PENDING_PAYMENT", "PLACED", "CONFIRMED"}:
        raise HTTPException(
            status_code=400,
            detail="Order cannot be cancelled after preparation has started. Please contact Support.",
        )

    prev = order.status
    order.status = "CANCELLED"
    order.rejection_reason = payload.reason
    record_order_history(db, order, prev, "CANCELLED", actor=current_user, note=payload.reason)
    log_audit(db, current_user, "ORDER_CANCELLED", "order", order.id, {"reason": payload.reason})
    await notify_user(
        db,
        order.customer_id,
        f"Order {order.order_number} cancelled",
        "If payment was completed, a refund will be initiated per our refund policy.",
    )
    db.commit()
    await ws_manager.broadcast_order(
        order.id, {"event": "STATUS_UPDATED", "order": {"id": order.id, "status": "CANCELLED"}}
    )
    await ws_manager.broadcast_restaurant(
        order.restaurant_id, {"event": "STATUS_UPDATED", "order": {"id": order.id, "status": "CANCELLED"}}
    )
    await ws_manager.broadcast_admin(
        {"event": "STATUS_UPDATED", "order": {"id": order.id, "status": "CANCELLED"}}
    )
    return {"id": order.id, "status": "CANCELLED"}

