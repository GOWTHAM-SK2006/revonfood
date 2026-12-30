import csv
import io
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.rate_limit import cache
from app.core.security import generate_code
from app.core.ws import ws_manager
from app.models.entities import (
    Banner,
    Category,
    Coupon,
    DeliveryAssignment,
    DeliveryPartner,
    DeliveryReview,
    FinancialLedger,
    MenuCategory,
    MenuItem,
    Order,
    OrderItem,
    Payment,
    Payout,
    PlatformSetting,
    Refund,
    Restaurant,
    RestaurantDocument,
    RestaurantHour,
    RestaurantReview,
    Settlement,
    SupportTicket,
    User,
)
from app.modules.shared import ensure_utc, log_audit, q2, serialize_menu_item, serialize_order, serialize_restaurant

router = APIRouter(tags=["Portals (Admin, Restaurant, Delivery)"])


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _today_start() -> datetime:
    now = _utc_now()
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def _day_buckets(days: int = 14) -> list[str]:
    now = _utc_now()
    return [(now - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days - 1, -1, -1)]


def _check_rest_owner(db: Session, rest_id: str, user: User) -> Restaurant:
    rest = db.query(Restaurant).filter(Restaurant.id == rest_id).first()
    if not rest:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    if user.role != "SUPER_ADMIN" and rest.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Not authorized to manage this restaurant")
    return rest


# ===========================================================================
# SUPER ADMIN PORTAL ENDPOINTS
# ===========================================================================
@router.get("/admin/analytics")
def admin_analytics(
    current_user: User = Depends(require_roles(["SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    now = _utc_now()
    today = _today_start()
    buckets = _day_buckets(14)

    orders = db.query(Order).all()
    users = db.query(User).all()
    restaurants = db.query(Restaurant).all()
    partners = db.query(DeliveryPartner).all()
    ledger = db.query(FinancialLedger).all()
    refunds = db.query(Refund).all()
    tickets = db.query(SupportTicket).all()

    valid_orders = [o for o in orders if o.status not in {"CANCELLED", "REJECTED", "PENDING_PAYMENT"}]
    today_orders = [o for o in valid_orders if (ensure_utc(o.created_at) or today) >= today]

    rev_by_day = {d: 0.0 for d in buckets}
    ord_by_day = {d: 0 for d in buckets}
    for o in valid_orders:
        dt = ensure_utc(o.created_at)
        if dt:
            key = dt.strftime("%Y-%m-%d")
            if key in rev_by_day:
                rev_by_day[key] = round(rev_by_day[key] + float(o.total_amount), 2)
                ord_by_day[key] += 1

    cust_by_day = {d: 0 for d in buckets}
    for u in users:
        if u.role != "CUSTOMER":
            continue
        dt = ensure_utc(u.created_at)
        if dt:
            key = dt.strftime("%Y-%m-%d")
            if key in cust_by_day:
                cust_by_day[key] += 1

    rest_map = {r.id: r for r in restaurants}
    rest_sales: dict[str, dict] = {}
    for o in valid_orders:
        r = rest_map.get(o.restaurant_id)
        if not r:
            continue
        row = rest_sales.setdefault(
            r.id,
            {"id": r.id, "name": r.name, "orders": 0, "revenue": 0.0, "rating": float(r.rating)},
        )
        row["orders"] += 1
        row["revenue"] = round(row["revenue"] + float(o.subtotal), 2)

    top_restaurants = sorted(rest_sales.values(), key=lambda x: x["revenue"], reverse=True)[:6]

    recent_orders = sorted(
        orders, key=lambda o: ensure_utc(o.created_at) or datetime.min.replace(tzinfo=timezone.utc), reverse=True
    )[:8]
    recent_users = sorted(
        users, key=lambda u: ensure_utc(u.created_at) or datetime.min.replace(tzinfo=timezone.utc), reverse=True
    )[:8]

    commission_total = sum(float(l.credit) for l in ledger if l.entry_type == "PLATFORM_COMMISSION")
    gst_total = sum(float(o.tax_amount) for o in valid_orders)
    delivery_charges = sum(float(o.delivery_fee) for o in valid_orders)
    platform_fees = sum(float(o.platform_fee) for o in valid_orders)
    gross = sum(float(o.total_amount) for o in valid_orders)

    return {
        "kpis": {
            "total_revenue": round(gross, 2),
            "today_revenue": round(sum(float(o.total_amount) for o in today_orders), 2),
            "total_orders": len(orders),
            "today_orders": len(today_orders),
            "active_orders": sum(1 for o in orders if o.status not in {"DELIVERED", "CANCELLED", "REJECTED", "PENDING_PAYMENT"}),
            "completed_orders": sum(1 for o in orders if o.status == "DELIVERED"),
            "cancelled_orders": sum(1 for o in orders if o.status in {"CANCELLED", "REJECTED"}),
            "total_customers": sum(1 for u in users if u.role == "CUSTOMER"),
            "total_users": len(users),
            "total_restaurants": len(restaurants),
            "active_restaurants": sum(1 for r in restaurants if r.is_approved and r.is_open),
            "pending_restaurants": sum(1 for r in restaurants if r.approval_status == "PENDING"),
            "total_delivery_partners": len(partners),
            "online_delivery_partners": sum(1 for p in partners if p.is_online),
            "pending_riders": sum(1 for p in partners if p.kyc_status == "PENDING"),
            "pending_refunds": sum(1 for rf in refunds if rf.status == "PENDING"),
            "open_tickets": sum(1 for t in tickets if t.status in {"OPEN", "ASSIGNED", "IN_PROGRESS"}),
            "platform_commission": round(commission_total, 2),
            "delivery_charges": round(delivery_charges, 2),
            "platform_fees": round(platform_fees, 2),
            "gst_collected": round(gst_total, 2),
        },
        "series": [
            {
                "date": d,
                "label": d[5:],
                "revenue": rev_by_day[d],
                "orders": ord_by_day[d],
                "new_customers": cust_by_day[d],
            }
            for d in buckets
        ],
        "top_restaurants": top_restaurants,
        "recent_orders": [
            {
                "id": o.id,
                "order_number": o.order_number,
                "restaurant_name": rest_map[o.restaurant_id].name if o.restaurant_id in rest_map else "Restaurant",
                "status": o.status,
                "payment_status": o.payment_status,
                "total_amount": float(o.total_amount),
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in recent_orders
        ],
        "recent_registrations": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "role": u.role,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in recent_users
        ],
        "generated_at": now.isoformat(),
    }


@router.get("/admin/users")
def admin_list_users(
    role: Optional[str] = None,
    q: Optional[str] = None,
    is_active: Optional[bool] = None,
    current_user: User = Depends(require_roles(["SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    query = db.query(User).order_by(User.created_at.desc())
    if role:
        query = query.filter(User.role == role.upper())
    if is_active is not None:
        query = query.filter(User.is_active == is_active)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(or_(User.full_name.ilike(like), User.email.ilike(like), User.phone.ilike(like)))
    rows = query.limit(200).all()
    uids = [u.id for u in rows]
    order_counts: dict[str, int] = {}
    ticket_counts: dict[str, int] = {}
    if uids:
        for o in db.query(Order.customer_id).filter(Order.customer_id.in_(uids)).all():
            order_counts[o[0]] = order_counts.get(o[0], 0) + 1
        for t in db.query(SupportTicket.user_id).filter(SupportTicket.user_id.in_(uids)).all():
            ticket_counts[t[0]] = ticket_counts.get(t[0], 0) + 1
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "role": u.role,
            "is_active": u.is_active,
            "is_email_verified": u.is_email_verified,
            "is_phone_verified": u.is_phone_verified,
            "orders_count": order_counts.get(u.id, 0),
            "tickets_count": ticket_counts.get(u.id, 0),
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in rows
    ]


class AdminUserUpdate(BaseModel):
    is_active: bool
    reason: Optional[str] = Field(default=None, max_length=240)


@router.patch("/admin/users/{user_id}")
def admin_update_user(
    user_id: str,
    payload: AdminUserUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    if user_id == current_user.id and not payload.is_active:
        raise HTTPException(status_code=400, detail="You cannot suspend your own admin account")
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    u.is_active = payload.is_active
    log_audit(
        db,
        current_user,
        "USER_REACTIVATED" if payload.is_active else "USER_SUSPENDED",
        "user",
        u.id,
        {"reason": payload.reason or ""},
    )
    db.commit()
    return {"id": u.id, "is_active": u.is_active}


@router.get("/admin/restaurants/{restaurant_id}/details")
def admin_restaurant_details(
    restaurant_id: str,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    r = (
        db.query(Restaurant)
        .options(selectinload(Restaurant.documents), selectinload(Restaurant.hours))
        .filter(Restaurant.id == restaurant_id)
        .first()
    )
    if not r:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    orders = db.query(Order).filter(Order.restaurant_id == r.id).order_by(Order.created_at.desc()).limit(20).all()
    settlements = db.query(Settlement).filter(Settlement.restaurant_id == r.id).order_by(Settlement.created_at.desc()).all()
    data = serialize_restaurant(r)
    data["pan_number"] = r.pan_number
    data["bank_account_holder"] = r.bank_account_holder
    data["bank_account_masked"] = r.bank_account_masked
    data["bank_ifsc"] = r.bank_ifsc
    data["documents"] = [
        {
            "id": d.id,
            "doc_type": d.doc_type,
            "doc_number": d.doc_number,
            "file_url": d.file_url,
            "status": d.status,
            "reviewer_notes": d.reviewer_notes,
            "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
        }
        for d in r.documents
    ]
    data["recent_orders"] = [
        {
            "id": o.id,
            "order_number": o.order_number,
            "status": o.status,
            "total_amount": float(o.total_amount),
            "created_at": o.created_at.isoformat() if o.created_at else None,
        }
        for o in orders
    ]
    data["settlements"] = [
        {
            "id": s.id,
            "reference_id": s.reference_id,
            "net_payable": float(s.net_payable),
            "status": s.status,
            "created_at": s.created_at.isoformat() if s.created_at else None,
        }
        for s in settlements
    ]
    return data


class DocReviewUpdate(BaseModel):
    status: str  # VERIFIED | REJECTED
    reviewer_notes: Optional[str] = Field(default=None, max_length=240)


@router.patch("/admin/restaurants/{restaurant_id}/documents/{doc_id}")
def admin_review_document(
    restaurant_id: str,
    doc_id: str,
    payload: DocReviewUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(RestaurantDocument)
        .filter(RestaurantDocument.id == doc_id, RestaurantDocument.restaurant_id == restaurant_id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    st = payload.status.upper()
    if st not in {"VERIFIED", "REJECTED", "PENDING"}:
        raise HTTPException(status_code=400, detail="Invalid document status")
    doc.status = st
    doc.reviewer_notes = payload.reviewer_notes
    log_audit(db, current_user, "DOCUMENT_REVIEWED", "restaurant_document", doc.id, {"status": st})
    db.commit()
    return {"id": doc.id, "status": doc.status}


@router.get("/admin/orders")
def admin_list_orders(
    status: Optional[str] = None,
    q: Optional[str] = None,
    restaurant_id: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    current_user: User = Depends(require_roles(["SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    query = db.query(Order).options(selectinload(Order.items)).order_by(Order.created_at.desc())
    if status:
        query = query.filter(Order.status == status.upper())
    if restaurant_id:
        query = query.filter(Order.restaurant_id == restaurant_id)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(or_(Order.order_number.ilike(like), Order.delivery_address.ilike(like)))
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    rest_ids = {o.restaurant_id for o in rows}
    user_ids = {o.customer_id for o in rows} | {o.delivery_partner_id for o in rows if o.delivery_partner_id}
    rest_map = {r.id: r for r in db.query(Restaurant).filter(Restaurant.id.in_(rest_ids)).all()} if rest_ids else {}
    user_map = {u.id: u.full_name for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}
    out = []
    for o in rows:
        d = serialize_order(o, rest_map, include_otp=True, mask_phone=False)
        d["customer_name"] = user_map.get(o.customer_id, "Customer")
        d["rider_name"] = user_map.get(o.delivery_partner_id, None) if o.delivery_partner_id else None
        out.append(d)
    return out


@router.get("/admin/payments")
def admin_list_payments(
    current_user: User = Depends(require_roles(["SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    payments = db.query(Payment).order_by(Payment.created_at.desc()).limit(200).all()
    refunds = db.query(Refund).order_by(Refund.created_at.desc()).limit(200).all()
    order_ids = {p.order_id for p in payments} | {rf.order_id for rf in refunds}
    omap = {o.id: o.order_number for o in db.query(Order).filter(Order.id.in_(order_ids)).all()} if order_ids else {}
    return {
        "payments": [
            {
                "id": p.id,
                "order_id": p.order_id,
                "order_number": omap.get(p.order_id, ""),
                "provider": p.provider,
                "provider_payment_id": p.provider_payment_id,
                "method": p.method,
                "amount": float(p.amount),
                "status": p.status,
                "failure_reason": p.failure_reason,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in payments
        ],
        "refunds": [
            {
                "id": rf.id,
                "order_id": rf.order_id,
                "order_number": omap.get(rf.order_id, ""),
                "amount": float(rf.amount),
                "reason": rf.reason,
                "status": rf.status,
                "provider_refund_id": rf.provider_refund_id,
                "created_at": rf.created_at.isoformat() if rf.created_at else None,
            }
            for rf in refunds
        ],
    }


@router.get("/admin/settlements")
def admin_list_settlements(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rows = db.query(Settlement).order_by(Settlement.created_at.desc()).limit(200).all()
    rids = {s.restaurant_id for s in rows}
    rmap = {r.id: r.name for r in db.query(Restaurant).filter(Restaurant.id.in_(rids)).all()} if rids else {}
    return [
        {
            "id": s.id,
            "restaurant_id": s.restaurant_id,
            "restaurant_name": rmap.get(s.restaurant_id, ""),
            "gross_sales": float(s.gross_sales),
            "commission_amount": float(s.commission_amount),
            "tax_withheld": float(s.tax_withheld),
            "net_payable": float(s.net_payable),
            "status": s.status,
            "reference_id": s.reference_id,
            "created_at": s.created_at.isoformat() if s.created_at else None,
        }
        for s in rows
    ]


class PayoutStatusUpdate(BaseModel):
    status: str  # PROCESSING | PAID | FAILED
    reference_id: Optional[str] = Field(default=None, max_length=100)


@router.patch("/admin/settlements/{settlement_id}")
def admin_update_settlement(
    settlement_id: str,
    payload: PayoutStatusUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    s = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Settlement not found")
    s.status = payload.status.upper()
    if payload.reference_id:
        s.reference_id = payload.reference_id
    log_audit(db, current_user, "SETTLEMENT_UPDATED", "settlement", s.id, payload.model_dump())
    db.commit()
    return {"id": s.id, "status": s.status, "reference_id": s.reference_id}


@router.get("/admin/payouts")
def admin_list_payouts(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rows = db.query(Payout).order_by(Payout.created_at.desc()).limit(200).all()
    uids = {p.partner_user_id for p in rows}
    umap = {u.id: u.full_name for u in db.query(User).filter(User.id.in_(uids)).all()} if uids else {}
    return [
        {
            "id": p.id,
            "partner_user_id": p.partner_user_id,
            "partner_name": umap.get(p.partner_user_id, ""),
            "amount": float(p.amount),
            "status": p.status,
            "reference_id": p.reference_id,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in rows
    ]


@router.post("/admin/payouts/generate")
def admin_generate_payouts(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    created = 0
    for dp in db.query(DeliveryPartner).all():
        ledger_sum = sum(
            Decimal(str(l.credit))
            for l in db.query(FinancialLedger)
            .filter(
                FinancialLedger.partner_user_id == dp.user_id,
                FinancialLedger.entry_type == "DELIVERY_PAYOUT",
            )
            .all()
        )
        paid_already = sum(
            Decimal(str(p.amount))
            for p in db.query(Payout).filter(Payout.partner_user_id == dp.user_id).all()
        )
        due = q2(ledger_sum - paid_already)
        if due > 0:
            db.add(
                Payout(
                    partner_user_id=dp.user_id,
                    amount=due,
                    status="PENDING",
                    reference_id=generate_code("PAY", 8),
                )
            )
            created += 1
    log_audit(db, current_user, "PAYOUTS_GENERATED", "payout", None, {"count": created})
    db.commit()
    return {"payouts_created": created}


@router.patch("/admin/payouts/{payout_id}")
def admin_update_payout(
    payout_id: str,
    payload: PayoutStatusUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    p = db.query(Payout).filter(Payout.id == payout_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Payout not found")
    p.status = payload.status.upper()
    if payload.reference_id:
        p.reference_id = payload.reference_id
    log_audit(db, current_user, "PAYOUT_UPDATED", "payout", p.id, payload.model_dump())
    db.commit()
    return {"id": p.id, "status": p.status}


@router.get("/admin/ledger/export")
def export_ledger_csv(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["ID", "Order ID", "Restaurant ID", "Entry Type", "Debit", "Credit", "Description", "Created At"])
    for l in db.query(FinancialLedger).order_by(FinancialLedger.created_at.desc()).all():
        writer.writerow(
            [
                l.id,
                l.order_id or "",
                l.restaurant_id or "",
                l.entry_type,
                f"{float(l.debit):.2f}",
                f"{float(l.credit):.2f}",
                l.description,
                l.created_at.isoformat() if l.created_at else "",
            ]
        )
    buf.seek(0)
    log_audit(db, current_user, "LEDGER_EXPORTED_CSV", "financial_ledger", None)
    db.commit()
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="revon-financial-ledger.csv"'},
    )


@router.get("/admin/coupons")
def admin_list_coupons(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    return [
        {
            "id": c.id,
            "code": c.code,
            "title": c.title,
            "description": c.description,
            "discount_type": c.discount_type,
            "discount_value": float(c.discount_value),
            "min_order_amount": float(c.min_order_amount),
            "max_discount": float(c.max_discount) if c.max_discount is not None else None,
            "usage_count": c.usage_count,
            "usage_limit": c.usage_limit,
            "per_user_limit": c.per_user_limit,
            "is_active": c.is_active,
            "valid_until": c.valid_until.isoformat() if c.valid_until else None,
        }
        for c in db.query(Coupon).order_by(Coupon.code).all()
    ]


class CouponToggle(BaseModel):
    is_active: bool


@router.patch("/admin/coupons/{coupon_id}")
def admin_toggle_coupon(
    coupon_id: str,
    payload: CouponToggle,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    c = db.query(Coupon).filter(Coupon.id == coupon_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Coupon not found")
    c.is_active = payload.is_active
    log_audit(db, current_user, "COUPON_UPDATED", "coupon", c.code, {"is_active": c.is_active})
    db.commit()
    return {"id": c.id, "is_active": c.is_active}


@router.delete("/admin/coupons/{coupon_id}")
def admin_delete_coupon(
    coupon_id: str,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    c = db.query(Coupon).filter(Coupon.id == coupon_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Coupon not found")
    db.delete(c)
    log_audit(db, current_user, "COUPON_DELETED", "coupon", coupon_id)
    db.commit()
    return {"status": "deleted"}


@router.get("/admin/banners")
def admin_list_banners(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    return [
        {
            "id": b.id,
            "eyebrow": b.eyebrow,
            "title": b.title,
            "subtitle": b.subtitle,
            "cta_text": b.cta_text,
            "cta_link": b.cta_link,
            "image_url": b.image_url,
            "position": b.position,
            "sort_order": b.sort_order,
            "is_active": b.is_active,
        }
        for b in db.query(Banner).order_by(Banner.position, Banner.sort_order).all()
    ]


class BannerToggle(BaseModel):
    is_active: bool


@router.patch("/admin/banners/{banner_id}")
def admin_toggle_banner(
    banner_id: str,
    payload: BannerToggle,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    b = db.query(Banner).filter(Banner.id == banner_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Banner not found")
    b.is_active = payload.is_active
    db.commit()
    cache.delete_prefix("home:")
    return {"id": b.id, "is_active": b.is_active}


@router.delete("/admin/banners/{banner_id}")
def admin_delete_banner(
    banner_id: str,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    b = db.query(Banner).filter(Banner.id == banner_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Banner not found")
    db.delete(b)
    db.commit()
    cache.delete_prefix("home:")
    return {"status": "deleted"}


@router.get("/admin/categories")
def admin_list_categories(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    return [
        {"id": c.id, "name": c.name, "slug": c.slug, "icon_name": c.icon_name, "sort_order": c.sort_order}
        for c in db.query(Category).order_by(Category.sort_order).all()
    ]


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    slug: str = Field(..., min_length=2, max_length=60)
    icon_name: str = "utensils"
    sort_order: int = 10


@router.post("/admin/categories", status_code=201)
def admin_create_category(
    payload: CategoryCreate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    slug = payload.slug.lower().strip()
    if db.query(Category.id).filter(Category.slug == slug).first():
        raise HTTPException(status_code=400, detail="Category slug already exists")
    c = Category(name=payload.name.strip(), slug=slug, icon_name=payload.icon_name, sort_order=payload.sort_order)
    db.add(c)
    db.commit()
    cache.delete_prefix("home:")
    return {"id": c.id, "slug": c.slug}


@router.delete("/admin/categories/{category_id}")
def admin_delete_category(
    category_id: str,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    c = db.query(Category).filter(Category.id == category_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Category not found")
    db.delete(c)
    db.commit()
    cache.delete_prefix("home:")
    return {"status": "deleted"}


# ===========================================================================
# RESTAURANT OWNER PORTAL EXTENSIONS
# ===========================================================================
@router.get("/restaurant-portal/{restaurant_id}/analytics")
def restaurant_analytics(
    restaurant_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rest = _check_rest_owner(db, restaurant_id, current_user)
    today = _today_start()
    buckets = _day_buckets(14)

    orders = db.query(Order).options(selectinload(Order.items)).filter(Order.restaurant_id == rest.id).all()
    valid = [o for o in orders if o.status not in {"CANCELLED", "REJECTED", "PENDING_PAYMENT"}]
    today_valid = [o for o in valid if (ensure_utc(o.created_at) or today) >= today]

    rev_by_day = {d: 0.0 for d in buckets}
    ord_by_day = {d: 0 for d in buckets}
    dish_counts: dict[str, dict] = {}
    for o in valid:
        dt = ensure_utc(o.created_at)
        if dt:
            k = dt.strftime("%Y-%m-%d")
            if k in rev_by_day:
                rev_by_day[k] = round(rev_by_day[k] + float(o.subtotal), 2)
                ord_by_day[k] += 1
        for oi in o.items:
            row = dish_counts.setdefault(oi.name, {"name": oi.name, "qty": 0, "revenue": 0.0})
            row["qty"] += oi.quantity
            row["revenue"] = round(row["revenue"] + float(oi.total_price), 2)

    reviews = db.query(RestaurantReview).filter(RestaurantReview.restaurant_id == rest.id).order_by(RestaurantReview.created_at.desc()).limit(30).all()
    uids = {rv.user_id for rv in reviews}
    umap = {u.id: u.full_name for u in db.query(User).filter(User.id.in_(uids)).all()} if uids else {}

    total_rev = sum(float(o.subtotal) for o in valid)
    return {
        "kpis": {
            "today_orders": len(today_valid),
            "total_orders": len(orders),
            "today_revenue": round(sum(float(o.subtotal) for o in today_valid), 2),
            "total_revenue": round(total_rev, 2),
            "pending_orders": sum(1 for o in orders if o.status == "PLACED"),
            "preparing_orders": sum(1 for o in orders if o.status in {"CONFIRMED", "PREPARING"}),
            "ready_orders": sum(1 for o in orders if o.status in {"READY_FOR_PICKUP", "DELIVERY_PARTNER_ASSIGNED"}),
            "completed_orders": sum(1 for o in orders if o.status == "DELIVERED"),
            "cancelled_orders": sum(1 for o in orders if o.status in {"CANCELLED", "REJECTED"}),
            "average_order_value": round(total_rev / len(valid), 2) if valid else 0.0,
            "rating": float(rest.rating),
            "review_count": rest.review_count,
        },
        "series": [{"date": d, "label": d[5:], "revenue": rev_by_day[d], "orders": ord_by_day[d]} for d in buckets],
        "popular_dishes": sorted(dish_counts.values(), key=lambda x: x["qty"], reverse=True)[:8],
        "reviews": [
            {
                "id": rv.id,
                "user_name": umap.get(rv.user_id, "Customer"),
                "rating": rv.rating,
                "comment": rv.comment,
                "created_at": rv.created_at.isoformat() if rv.created_at else None,
            }
            for rv in reviews
        ],
    }


class HourEntry(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6)
    open_time: str = "10:00"
    close_time: str = "23:00"
    is_closed: bool = False


@router.put("/restaurant-portal/{restaurant_id}/hours")
def update_restaurant_hours(
    restaurant_id: str,
    hours: list[HourEntry],
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rest = _check_rest_owner(db, restaurant_id, current_user)
    db.query(RestaurantHour).filter(RestaurantHour.restaurant_id == rest.id).delete()
    for h in hours:
        db.add(
            RestaurantHour(
                restaurant_id=rest.id,
                day_of_week=h.day_of_week,
                open_time=h.open_time,
                close_time=h.close_time,
                is_closed=h.is_closed,
            )
        )
    db.commit()
    return {"status": "updated"}


@router.get("/restaurant-portal/{restaurant_id}/categories")
def list_menu_categories(
    restaurant_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    _check_rest_owner(db, restaurant_id, current_user)
    rows = db.query(MenuCategory).filter(MenuCategory.restaurant_id == restaurant_id).order_by(MenuCategory.sort_order).all()
    return [{"id": c.id, "name": c.name, "sort_order": c.sort_order} for c in rows]


class MenuCategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    sort_order: int = 0


@router.post("/restaurant-portal/{restaurant_id}/categories", status_code=201)
def create_menu_category(
    restaurant_id: str,
    payload: MenuCategoryCreate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    _check_rest_owner(db, restaurant_id, current_user)
    c = MenuCategory(restaurant_id=restaurant_id, name=payload.name.strip(), sort_order=payload.sort_order)
    db.add(c)
    db.commit()
    db.refresh(c)
    return {"id": c.id, "name": c.name, "sort_order": c.sort_order}


@router.delete("/restaurant-portal/categories/{cat_id}")
def delete_menu_category(
    cat_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    c = db.query(MenuCategory).filter(MenuCategory.id == cat_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Category not found")
    _check_rest_owner(db, c.restaurant_id, current_user)
    db.delete(c)
    db.commit()
    return {"status": "deleted"}


# ===========================================================================
# DELIVERY PARTNER PORTAL EXTENSIONS
# ===========================================================================
@router.get("/delivery/dashboard")
def delivery_dashboard(
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    now = _utc_now()
    today = _today_start()
    week_ago = now - timedelta(days=7)
    month_ago = now - timedelta(days=30)

    dp = db.query(DeliveryPartner).filter(DeliveryPartner.user_id == current_user.id).first()
    if not dp:
        dp = DeliveryPartner(user_id=current_user.id, kyc_status="PENDING", is_online=False)
        db.add(dp)
        db.commit()
        db.refresh(dp)

    assignments = (
        db.query(DeliveryAssignment)
        .filter(DeliveryAssignment.partner_user_id == current_user.id)
        .order_by(DeliveryAssignment.offered_at.desc())
        .all()
    )
    orders = (
        db.query(Order)
        .options(selectinload(Order.items))
        .filter(Order.delivery_partner_id == current_user.id)
        .order_by(Order.created_at.desc())
        .all()
    )
    rest_ids = {o.restaurant_id for o in orders}
    rest_map = {r.id: r for r in db.query(Restaurant).filter(Restaurant.id.in_(rest_ids)).all()} if rest_ids else {}

    active_order = next(
        (o for o in orders if o.status in {"DELIVERY_PARTNER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"}),
        None,
    )
    delivered_orders = [o for o in orders if o.status == "DELIVERED"]
    delivered_ids = {o.id for o in delivered_orders}

    # Real payout earnings from assignments & ledger
    payout_rows = db.query(FinancialLedger).filter(
        FinancialLedger.partner_user_id == current_user.id,
        FinancialLedger.entry_type == "DELIVERY_PAYOUT",
    ).all()

    def sum_since(dt_cut: datetime) -> float:
        return round(
            sum(float(l.credit) for l in payout_rows if (ensure_utc(l.created_at) or dt_cut) >= dt_cut),
            2,
        )

    reviews = db.query(DeliveryReview).filter(DeliveryReview.partner_user_id == current_user.id).all()
    avg_rating = round(sum(r.rating for r in reviews) / len(reviews), 2) if reviews else float(dp.rating)

    payouts = db.query(Payout).filter(Payout.partner_user_id == current_user.id).order_by(Payout.created_at.desc()).all()
    pending_payout = round(sum(float(p.amount) for p in payouts if p.status == "PENDING"), 2)
    paid_payout = round(sum(float(p.amount) for p in payouts if p.status == "PAID"), 2)

    active_payload = None
    if active_order:
        r = rest_map.get(active_order.restaurant_id)
        active_payload = serialize_order(active_order, rest_map, include_otp=False, mask_phone=True)
        active_payload["restaurant_address"] = r.address if r else ""
        active_payload["restaurant_area"] = r.area if r else ""

    return {
        "partner": {
            "id": dp.id,
            "vehicle_type": dp.vehicle_type,
            "vehicle_number": dp.vehicle_number,
            "driving_license_masked": dp.driving_license_masked,
            "id_proof_type": dp.id_proof_type,
            "id_proof_masked": dp.id_proof_masked,
            "bank_upi_id": dp.bank_upi_id,
            "kyc_status": dp.kyc_status,
            "is_online": dp.is_online,
            "cod_cash_in_hand": float(dp.cod_cash_in_hand),
            "total_earnings": float(dp.total_earnings),
            "rating": avg_rating,
        },
        "kpis": {
            "today_earnings": sum_since(today),
            "weekly_earnings": sum_since(week_ago),
            "monthly_earnings": sum_since(month_ago),
            "total_earnings": round(sum(float(l.credit) for l in payout_rows), 2),
            "today_deliveries": sum(1 for o in delivered_orders if (ensure_utc(o.updated_at) or today) >= today),
            "total_deliveries": len(delivered_orders),
            "pending_offers": sum(1 for a in assignments if a.status == "OFFERED" and (ensure_utc(a.expires_at) or now) >= now),
            "tips_earned": round(sum(float(o.tip_amount) for o in delivered_orders), 2),
            "pending_payout": pending_payout,
            "paid_payout": paid_payout,
            "avg_rating": avg_rating,
        },
        "active_order": active_payload,
        "history": [
            {
                "id": a.id,
                "order_id": a.order_id,
                "status": a.status,
                "distance_km": float(a.distance_km) if a.distance_km is not None else None,
                "payout_amount": float(a.payout_amount),
                "offered_at": a.offered_at.isoformat() if a.offered_at else None,
                "completed": a.order_id in delivered_ids,
            }
            for a in assignments[:40]
        ],
        "payouts": [
            {
                "id": py.id,
                "amount": float(py.amount),
                "status": py.status,
                "reference_id": py.reference_id,
                "created_at": py.created_at.isoformat() if py.created_at else None,
            }
            for py in payouts
        ],
    }

