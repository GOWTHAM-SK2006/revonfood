from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.providers import send_email_resend, send_fcm_push
from app.core.security import generate_code
from app.core.ws import ws_manager
from app.models.entities import (
    AuditLog,
    DeviceToken,
    FinancialLedger,
    MenuItem,
    Notification,
    Order,
    OrderStatusHistory,
    PlatformSetting,
    Restaurant,
    User,
)

settings = get_settings()

# Strict order state machine: allowed next statuses for each state
ORDER_TRANSITIONS: dict[str, set[str]] = {
    "PENDING_PAYMENT": {"PLACED", "CANCELLED"},
    "PLACED": {"CONFIRMED", "REJECTED", "CANCELLED"},
    "CONFIRMED": {"PREPARING", "READY_FOR_PICKUP", "DELIVERY_PARTNER_ASSIGNED", "CANCELLED"},
    "PREPARING": {"READY_FOR_PICKUP", "DELIVERY_PARTNER_ASSIGNED", "CANCELLED"},
    "READY_FOR_PICKUP": {"DELIVERY_PARTNER_ASSIGNED", "PICKED_UP", "CANCELLED"},
    "DELIVERY_PARTNER_ASSIGNED": {"PICKED_UP", "READY_FOR_PICKUP", "CANCELLED"},
    "PICKED_UP": {"OUT_FOR_DELIVERY"},
    "OUT_FOR_DELIVERY": {"DELIVERED"},
    "DELIVERED": set(),
    "REJECTED": set(),
    "CANCELLED": set(),
}


def q2(value: Decimal | float | int) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def get_setting_decimal(db: Session, key: str, default: float) -> Decimal:
    row = db.query(PlatformSetting).filter(PlatformSetting.key == key).first()
    if row:
        try:
            return q2(Decimal(row.value))
        except Exception:
            pass
    return q2(default)


def get_setting_bool(db: Session, key: str, default: bool) -> bool:
    row = db.query(PlatformSetting).filter(PlatformSetting.key == key).first()
    if row:
        return row.value.strip().lower() in {"true", "1", "yes"}
    return default


def unique_order_number(db: Session) -> str:
    for _ in range(10):
        candidate = generate_code("RVN", 8)
        if not db.query(Order.id).filter(Order.order_number == candidate).first():
            return candidate
    return generate_code("RVN", 12)


def log_audit(
    db: Session,
    actor: Optional[User],
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    details: Optional[dict] = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            actor_role=actor.role if actor else "SYSTEM",
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
    )


def record_order_history(
    db: Session,
    order: Order,
    from_status: Optional[str],
    to_status: str,
    actor: Optional[User] = None,
    note: Optional[str] = None,
) -> None:
    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.id if actor else None,
            actor_role=actor.role if actor else "SYSTEM",
            note=note,
        )
    )


async def notify_user(
    db: Session,
    user_id: str,
    title: str,
    message: str,
    category: str = "ORDER",
    send_email: bool = False,
) -> None:
    notif = Notification(user_id=user_id, title=title, message=message, category=category)
    db.add(notif)
    db.flush()
    await ws_manager.broadcast_user(
        user_id,
        {
            "event": "NOTIFICATION",
            "notification": {
                "id": notif.id,
                "title": title,
                "message": message,
                "category": category,
                "is_read": False,
            },
        },
    )
    tokens = [t.token for t in db.query(DeviceToken).filter(DeviceToken.user_id == user_id).all()]
    if tokens:
        await send_fcm_push(tokens, title, message, {"category": category})
    if send_email:
        user = db.query(User).filter(User.id == user_id).first()
        if user and user.email:
            await send_email_resend(user.email, title, f"<h3>{title}</h3><p>{message}</p>")


def record_delivered_ledger(db: Session, order: Order, restaurant: Restaurant) -> None:
    """
    Write idempotent double-entry ledger records once an order is delivered.
    NOTE: Exact GST 9(5), TCS (Sec 52), and TDS (Sec 194-O) treatment must be verified
    with a qualified Indian Chartered Accountant before live production filing.
    """
    existing = (
        db.query(FinancialLedger.id)
        .filter(FinancialLedger.order_id == order.id, FinancialLedger.entry_type == "ORDER_GROSS")
        .first()
    )
    if existing:
        return

    subtotal = q2(order.subtotal)
    total = q2(order.total_amount)
    commission_rate = Decimal(str(restaurant.commission_rate)) / Decimal("100")
    commission = q2(subtotal * commission_rate)
    food_gst = q2(order.food_gst_amount)
    service_gst = q2(order.service_gst_amount)
    tcs = q2(subtotal * Decimal(str(settings.TCS_RATE)))
    tds = q2(subtotal * Decimal(str(settings.TDS_RATE)))
    delivery_payout = q2(Decimal(str(order.delivery_fee)) + Decimal(str(order.tip_amount)))
    restaurant_payable = q2(max(Decimal("0.00"), subtotal - commission - tcs - tds))

    entries = [
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="ORDER_GROSS",
            debit=total,
            credit=Decimal("0.00"),
            description=f"Customer gross value for {order.order_number}",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="PLATFORM_COMMISSION",
            debit=Decimal("0.00"),
            credit=commission,
            description=f"Platform commission ({restaurant.commission_rate}%)",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="FOOD_GST_9_5",
            debit=Decimal("0.00"),
            credit=food_gst,
            description="Food GST (Section 9(5) ECO placeholder)",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="SERVICE_GST",
            debit=Decimal("0.00"),
            credit=service_gst,
            description="Service GST on platform/delivery fees",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="TCS_DEDUCTION",
            debit=Decimal("0.00"),
            credit=tcs,
            description="TCS placeholder (Section 52 CGST)",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="TDS_194O",
            debit=Decimal("0.00"),
            credit=tds,
            description="TDS placeholder (Section 194-O IT Act)",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            partner_user_id=order.delivery_partner_id,
            entry_type="DELIVERY_PAYOUT",
            debit=Decimal("0.00"),
            credit=delivery_payout,
            description="Delivery partner payout + tip",
        ),
        FinancialLedger(
            order_id=order.id,
            restaurant_id=restaurant.id,
            entry_type="RESTAURANT_PAYABLE",
            debit=Decimal("0.00"),
            credit=restaurant_payable,
            description="Net settlement payable to restaurant",
        ),
    ]
    db.add_all(entries)


def serialize_restaurant(r: Restaurant, distance_km: Optional[float] = None) -> dict:
    data = {
        "id": r.id,
        "owner_id": r.owner_id,
        "name": r.name,
        "slug": r.slug,
        "description": r.description,
        "cuisines": r.cuisines,
        "area": r.area,
        "city": r.city,
        "state": r.state,
        "pincode": r.pincode,
        "address": r.address,
        "lat": float(r.lat) if r.lat is not None else None,
        "lng": float(r.lng) if r.lng is not None else None,
        "opening_hours": r.opening_hours,
        "cover_image": r.cover_image,
        "logo_url": r.logo_url,
        "rating": float(r.rating),
        "review_count": r.review_count,
        "delivery_time_min": r.delivery_time_min,
        "delivery_time_max": r.delivery_time_max,
        "delivery_fee": float(r.delivery_fee),
        "packaging_fee": float(r.packaging_fee),
        "cost_for_two": float(r.cost_for_two),
        "offer_text": r.offer_text,
        "is_veg_only": r.is_veg_only,
        "is_featured": r.is_featured,
        "is_approved": r.is_approved,
        "approval_status": r.approval_status,
        "is_open": r.is_open,
        "commission_rate": float(r.commission_rate),
        "fssai_license": r.fssai_license,
        "fssai_valid_until": r.fssai_valid_until.isoformat() if r.fssai_valid_until else None,
        "gstin": r.gstin,
    }
    if distance_km is not None:
        data["distance_km"] = round(distance_km, 2)
    return data


def serialize_menu_item(m: MenuItem, restaurant_name: str = "", include_options: bool = False) -> dict:
    data = {
        "id": m.id,
        "restaurant_id": m.restaurant_id,
        "restaurant_name": restaurant_name,
        "name": m.name,
        "description": m.description,
        "category_section": m.category_section,
        "food_category_slug": m.food_category_slug,
        "price": float(m.price),
        "discount_price": float(m.discount_price) if m.discount_price is not None else None,
        "image_url": m.image_url,
        "is_veg": m.is_veg,
        "is_available": m.is_available,
        "is_popular": m.is_popular,
        "allergen_info": m.allergen_info,
        "rating": float(m.rating),
    }
    if include_options:
        data["variants"] = [
            {
                "id": v.id,
                "label": v.label,
                "price_delta": float(v.price_delta),
                "is_default": v.is_default,
            }
            for v in (m.variant_rows or [])
        ]
        data["addons"] = [
            {
                "id": a.id,
                "name": a.name,
                "price": float(a.price),
                "is_veg": a.is_veg,
                "is_available": a.is_available,
            }
            for a in (m.addon_rows or [])
            if a.is_available
        ]
    return data


def serialize_order(
    o: Order,
    restaurant_map: dict[str, Restaurant],
    include_otp: bool = True,
    include_history: bool = False,
    mask_phone: bool = False,
) -> dict:
    r = restaurant_map.get(o.restaurant_id)
    phone = o.contact_phone
    if mask_phone and phone and len(phone) >= 4:
        phone = f"XXXXXX{phone[-4:]}"
    data = {
        "id": o.id,
        "order_number": o.order_number,
        "customer_id": o.customer_id,
        "restaurant_id": o.restaurant_id,
        "restaurant_name": r.name if r else "Restaurant",
        "restaurant_image": r.cover_image if r else "",
        "restaurant_lat": float(r.lat) if (r and r.lat is not None) else None,
        "restaurant_lng": float(r.lng) if (r and r.lng is not None) else None,
        "delivery_partner_id": o.delivery_partner_id,
        "status": o.status,
        "delivery_address": o.delivery_address,
        "delivery_lat": float(o.delivery_lat) if o.delivery_lat is not None else None,
        "delivery_lng": float(o.delivery_lng) if o.delivery_lng is not None else None,
        "contact_phone": phone,
        "payment_method": o.payment_method,
        "payment_status": o.payment_status,
        "coupon_code": o.coupon_code,
        "invoice_number": o.invoice_number,
        "subtotal": float(o.subtotal),
        "delivery_fee": float(o.delivery_fee),
        "packaging_fee": float(o.packaging_fee),
        "platform_fee": float(o.platform_fee),
        "tip_amount": float(o.tip_amount),
        "food_gst_amount": float(o.food_gst_amount),
        "service_gst_amount": float(o.service_gst_amount),
        "tax_amount": float(o.tax_amount),
        "discount_amount": float(o.discount_amount),
        "total_amount": float(o.total_amount),
        "delivery_otp": o.delivery_otp if include_otp else None,
        "otp_verified_at": o.otp_verified_at.isoformat() if o.otp_verified_at else None,
        "special_instructions": o.special_instructions,
        "rejection_reason": o.rejection_reason,
        "estimated_minutes": o.estimated_minutes,
        "created_at": o.created_at.isoformat() if o.created_at else None,
        "updated_at": o.updated_at.isoformat() if o.updated_at else None,
        "items": [
            {
                "id": i.id,
                "menu_item_id": i.menu_item_id,
                "name": i.name,
                "quantity": i.quantity,
                "unit_price": float(i.unit_price),
                "total_price": float(i.total_price),
                "customization": i.customization,
            }
            for i in o.items
        ],
    }
    if include_history:
        data["history"] = [
            {
                "from_status": h.from_status,
                "to_status": h.to_status,
                "actor_role": h.actor_role,
                "note": h.note,
                "created_at": h.created_at.isoformat() if h.created_at else None,
            }
            for h in sorted(o.history, key=lambda x: x.created_at or datetime.min.replace(tzinfo=timezone.utc))
        ]
    return data

