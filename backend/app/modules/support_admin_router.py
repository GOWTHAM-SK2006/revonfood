from datetime import datetime, timedelta, timezone
from decimal import Decimal
import os
from pathlib import Path
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.rate_limit import cache
from app.core.security import generate_code
from app.models.entities import (
    AuditLog,
    Banner,
    Coupon,
    DeliveryPartner,
    FinancialLedger,
    Order,
    Payout,
    PlatformSetting,
    Restaurant,
    Settlement,
    SupportTicket,
    TicketMessage,
    User,
)
from app.modules.shared import log_audit, q2, serialize_restaurant

settings = get_settings()
router = APIRouter(tags=["Support, Admin, Finance & Uploads"])


# ---------------------------------------------------------------------------
# Support Tickets & Threaded Messages
# ---------------------------------------------------------------------------
class TicketCreate(BaseModel):
    order_id: Optional[str] = None
    subject: str = Field(..., min_length=3, max_length=160)
    category: str = "ORDER_ISSUE"
    priority: str = "MEDIUM"
    description: str = Field(default="", max_length=1000)


class TicketUpdate(BaseModel):
    status: str
    priority: Optional[str] = None
    internal_notes: Optional[str] = None


class TicketMessageCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=1000)
    is_internal: bool = False


@router.get("/support/tickets")
def list_tickets(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = (
        db.query(SupportTicket)
        .options(selectinload(SupportTicket.messages))
        .order_by(SupportTicket.created_at.desc())
    )
    if current_user.role not in {"SUPPORT", "SUPER_ADMIN"}:
        query = query.filter(SupportTicket.user_id == current_user.id)
    is_staff = current_user.role in {"SUPPORT", "SUPER_ADMIN"}
    return [
        {
            "id": t.id,
            "ticket_number": t.ticket_number,
            "order_id": t.order_id,
            "subject": t.subject,
            "category": t.category,
            "priority": t.priority,
            "status": t.status,
            "description": t.description,
            "internal_notes": t.internal_notes if is_staff else "",
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "messages": [
                {
                    "id": m.id,
                    "sender_role": m.sender_role,
                    "body": m.body,
                    "is_internal": m.is_internal,
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
                for m in sorted(t.messages, key=lambda x: x.created_at or datetime.min.replace(tzinfo=timezone.utc))
                if is_staff or not m.is_internal
            ],
        }
        for t in query.all()
    ]


@router.post("/support/tickets", status_code=201)
def create_ticket(
    payload: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.order_id and current_user.role not in {"SUPPORT", "SUPER_ADMIN"}:
        ord_obj = db.query(Order).filter(Order.id == payload.order_id).first()
        if not ord_obj:
            raise HTTPException(status_code=404, detail="Order not found")
        if current_user.role == "CUSTOMER" and ord_obj.customer_id != current_user.id:
            raise HTTPException(status_code=403, detail="Not authorized to link this order")
        if current_user.role == "DELIVERY_PARTNER" and ord_obj.delivery_partner_id != current_user.id:
            raise HTTPException(status_code=403, detail="Not authorized to link this order")
    ticket = SupportTicket(
        ticket_number=generate_code("TKT", 6),
        user_id=current_user.id,
        **payload.model_dump(),
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return {"id": ticket.id, "ticket_number": ticket.ticket_number, "status": ticket.status}


@router.patch("/support/tickets/{ticket_id}")
def update_ticket(
    ticket_id: str,
    payload: TicketUpdate,
    current_user: User = Depends(require_roles(["SUPPORT", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Ticket not found")
    t.status = payload.status.upper()
    if payload.priority:
        t.priority = payload.priority.upper()
    if payload.internal_notes is not None:
        t.internal_notes = payload.internal_notes
    log_audit(db, current_user, "TICKET_UPDATED", "ticket", t.id, {"status": t.status})
    db.commit()
    return {"id": t.id, "status": t.status, "internal_notes": t.internal_notes}


@router.post("/support/tickets/{ticket_id}/messages", status_code=201)
def add_ticket_message(
    ticket_id: str,
    payload: TicketMessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Ticket not found")
    is_staff = current_user.role in {"SUPPORT", "SUPER_ADMIN"}
    if not is_staff and t.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    msg = TicketMessage(
        ticket_id=t.id,
        sender_id=current_user.id,
        sender_role=current_user.role,
        body=payload.body.strip(),
        is_internal=payload.is_internal if is_staff else False,
    )
    db.add(msg)
    db.commit()
    return {"id": msg.id, "status": "sent"}


# ---------------------------------------------------------------------------
# Super Admin Dashboard (STRICTLY restricted to SUPER_ADMIN / SUPPORT read)
# ---------------------------------------------------------------------------
@router.get("/dashboard/summary")
def dashboard_summary(
    current_user: User = Depends(require_roles(["SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    orders = db.query(Order).all()
    gross_revenue = sum(
        float(o.total_amount) for o in orders if o.status not in {"CANCELLED", "REJECTED", "PENDING_PAYMENT"}
    )
    ledger = db.query(FinancialLedger).all()
    real_commission = sum(float(l.credit) for l in ledger if l.entry_type == "PLATFORM_COMMISSION")
    active_orders = sum(
        1 for o in orders if o.status not in {"DELIVERED", "CANCELLED", "REJECTED", "PENDING_PAYMENT"}
    )
    return {
        "total_users": db.query(User).count(),
        "total_customers": db.query(User).filter(User.role == "CUSTOMER").count(),
        "total_restaurants": db.query(Restaurant).count(),
        "pending_restaurants": db.query(Restaurant).filter(Restaurant.approval_status == "PENDING").count(),
        "total_delivery_partners": db.query(User).filter(User.role == "DELIVERY_PARTNER").count(),
        "pending_riders": db.query(DeliveryPartner).filter(DeliveryPartner.kyc_status == "PENDING").count(),
        "total_orders": len(orders),
        "active_orders": active_orders,
        "completed_orders": sum(1 for o in orders if o.status == "DELIVERED"),
        "cancelled_orders": sum(1 for o in orders if o.status in {"CANCELLED", "REJECTED"}),
        "gross_order_value": round(gross_revenue, 2),
        "platform_revenue": round(real_commission, 2),
        "average_order_value": round(gross_revenue / len(orders), 2) if orders else 0.0,
        "open_tickets": db.query(SupportTicket).filter(SupportTicket.status == "OPEN").count(),
    }


@router.get("/admin/restaurants")
def admin_list_restaurants(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    return [serialize_restaurant(r) for r in db.query(Restaurant).order_by(Restaurant.created_at.desc()).all()]


class RestaurantApprovalUpdate(BaseModel):
    approval_status: str  # APPROVED, REJECTED, SUSPENDED
    commission_rate: Optional[float] = Field(default=None, ge=0, le=50)
    reason: Optional[str] = Field(default=None, max_length=240)


@router.patch("/admin/restaurants/{restaurant_id}")
def admin_update_restaurant(
    restaurant_id: str,
    payload: RestaurantApprovalUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    r = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    status_val = payload.approval_status.upper()
    if status_val not in {"APPROVED", "REJECTED", "SUSPENDED", "PENDING"}:
        raise HTTPException(status_code=400, detail="Invalid approval status")
    r.approval_status = status_val
    r.is_approved = status_val == "APPROVED"
    if payload.commission_rate is not None:
        r.commission_rate = q2(payload.commission_rate)
    log_audit(db, current_user, "RESTAURANT_APPROVAL_UPDATED", "restaurant", r.id, payload.model_dump())
    db.commit()
    cache.delete_prefix("home:")
    return serialize_restaurant(r)


@router.get("/admin/riders")
def admin_list_riders(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rows = db.query(DeliveryPartner).all()
    uids = {p.user_id for p in rows}
    umap = {u.id: u for u in db.query(User).filter(User.id.in_(uids)).all()} if uids else {}
    return [
        {
            "id": p.id,
            "user_id": p.user_id,
            "full_name": umap[p.user_id].full_name if p.user_id in umap else "",
            "email": umap[p.user_id].email if p.user_id in umap else "",
            "vehicle_type": p.vehicle_type,
            "vehicle_number": p.vehicle_number,
            "kyc_status": p.kyc_status,
            "is_online": p.is_online,
            "total_earnings": float(p.total_earnings),
        }
        for p in rows
    ]


class RiderApprovalUpdate(BaseModel):
    kyc_status: str  # APPROVED, REJECTED, SUSPENDED
    reason: Optional[str] = Field(default=None, max_length=240)


@router.patch("/admin/riders/{partner_id}")
def admin_update_rider(
    partner_id: str,
    payload: RiderApprovalUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    p = db.query(DeliveryPartner).filter(DeliveryPartner.id == partner_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Delivery partner not found")
    p.kyc_status = payload.kyc_status.upper()
    if p.kyc_status != "APPROVED":
        p.is_online = False
    log_audit(
        db,
        current_user,
        "RIDER_KYC_UPDATED",
        "delivery_partner",
        p.id,
        {"kyc_status": p.kyc_status, "reason": payload.reason or ""},
    )
    db.commit()
    return {"id": p.id, "kyc_status": p.kyc_status}


class CouponCreate(BaseModel):
    code: str = Field(..., min_length=3, max_length=40)
    title: str = Field(..., min_length=3, max_length=120)
    description: str = ""
    discount_type: str = "PERCENT"
    discount_value: float = Field(..., gt=0)
    min_order_amount: float = Field(default=199.0, ge=0)
    max_discount: Optional[float] = Field(default=None, ge=0)
    per_user_limit: int = Field(default=3, ge=1)
    usage_limit: int = Field(default=1000, ge=1)
    is_active: bool = True


@router.post("/admin/coupons", status_code=201)
def admin_create_coupon(
    payload: CouponCreate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    code = payload.code.upper().strip()
    if db.query(Coupon.id).filter(Coupon.code == code).first():
        raise HTTPException(status_code=400, detail="Coupon code already exists")
    c = Coupon(
        code=code,
        title=payload.title,
        description=payload.description,
        discount_type=payload.discount_type.upper(),
        discount_value=q2(payload.discount_value),
        min_order_amount=q2(payload.min_order_amount),
        max_discount=q2(payload.max_discount) if payload.max_discount is not None else None,
        per_user_limit=payload.per_user_limit,
        usage_limit=payload.usage_limit,
        is_active=payload.is_active,
        valid_from=datetime.now(timezone.utc),
        valid_until=datetime.now(timezone.utc) + timedelta(days=90),
    )
    db.add(c)
    log_audit(db, current_user, "COUPON_CREATED", "coupon", code)
    db.commit()
    return {"id": c.id, "code": c.code}


class BannerCreate(BaseModel):
    eyebrow: str
    title: str
    subtitle: str
    cta_text: str = "Order Now"
    cta_link: str = "/discover"
    image_url: str
    position: str = "HERO"
    sort_order: int = 1


@router.post("/admin/banners", status_code=201)
def admin_create_banner(
    payload: BannerCreate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    b = Banner(**payload.model_dump())
    db.add(b)
    db.commit()
    cache.delete_prefix("home:")
    return {"id": b.id, "title": b.title}


@router.get("/admin/ledger")
def admin_ledger(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rows = db.query(FinancialLedger).order_by(FinancialLedger.created_at.desc()).limit(200).all()
    return [
        {
            "id": l.id,
            "order_id": l.order_id,
            "entry_type": l.entry_type,
            "debit": float(l.debit),
            "credit": float(l.credit),
            "description": l.description,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in rows
    ]


@router.post("/admin/settlements/generate")
def generate_settlements(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    start = now - timedelta(days=7)
    created = 0
    for rest in db.query(Restaurant).all():
        ledger = (
            db.query(FinancialLedger)
            .filter(FinancialLedger.restaurant_id == rest.id)
            .all()
        )
        net = sum(Decimal(str(l.credit)) for l in ledger if l.entry_type == "RESTAURANT_PAYABLE")
        comm = sum(Decimal(str(l.credit)) for l in ledger if l.entry_type == "PLATFORM_COMMISSION")
        gross = sum(Decimal(str(l.debit)) for l in ledger if l.entry_type == "ORDER_GROSS")
        tax = sum(Decimal(str(l.credit)) for l in ledger if l.entry_type in {"TCS_DEDUCTION", "TDS_194O"})
        if net > 0:
            db.add(
                Settlement(
                    restaurant_id=rest.id,
                    period_start=start,
                    period_end=now,
                    gross_sales=q2(gross),
                    commission_amount=q2(comm),
                    tax_withheld=q2(tax),
                    net_payable=q2(net),
                    status="PENDING",
                    reference_id=generate_code("STL", 8),
                )
            )
            created += 1
    log_audit(db, current_user, "SETTLEMENTS_GENERATED", "settlement", None, {"count": created})
    db.commit()
    return {"settlements_created": created}


@router.get("/admin/audit-logs")
def admin_audit_logs(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return [
        {
            "id": a.id,
            "actor_role": a.actor_role,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "details": a.details,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]


@router.get("/admin/settings")
def admin_get_settings(
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    return [
        {"key": s.key, "value": s.value, "description": s.description}
        for s in db.query(PlatformSetting).all()
    ]


class SettingUpdate(BaseModel):
    value: str


@router.put("/admin/settings/{key}")
def admin_update_setting(
    key: str,
    payload: SettingUpdate,
    current_user: User = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    s = db.query(PlatformSetting).filter(PlatformSetting.key == key).first()
    if s:
        s.value = payload.value
    else:
        db.add(PlatformSetting(key=key, value=payload.value))
    log_audit(db, current_user, "SETTING_UPDATED", "platform_setting", key, {"value": payload.value})
    db.commit()
    cache.delete_prefix("home:")
    return {"key": key, "value": payload.value}


# ---------------------------------------------------------------------------
# Secure File Upload Validation (MIME magic bytes + extension + size)
# ---------------------------------------------------------------------------
_ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}


@router.post("/uploads", status_code=201)
async def upload_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in _ALLOWED_EXT:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP, and PDF files are allowed")
    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.MAX_UPLOAD_MB} MB limit")

    # Validate magic bytes to prevent disguised executable uploads
    if ext == ".png" and not content.startswith(b"\x89PNG"):
        raise HTTPException(status_code=400, detail="Invalid PNG file")
    if ext in {".jpg", ".jpeg"} and not content.startswith(b"\xff\xd8\xff"):
        raise HTTPException(status_code=400, detail="Invalid JPEG file")
    if ext == ".pdf" and not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Invalid PDF file")
    if ext == ".webp" and not (content[:4] == b"RIFF" and content[8:12] == b"WEBP"):
        raise HTTPException(status_code=400, detail="Invalid WEBP file")

    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{secrets.token_hex(16)}{ext}"
    (upload_dir / safe_name).write_bytes(content)
    return {
        "filename": safe_name,
        "size": len(content),
        "storage": "local_disk",
        "note": "Configure S3_BUCKET or CLOUDINARY_URL for durable cloud object storage in production.",
    }

