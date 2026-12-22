from datetime import datetime, timezone
from decimal import Decimal
import random
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from app.core.ws import ws_manager
from app.models.entities import (
    Address,
    Banner,
    Category,
    Coupon,
    Favourite,
    MenuItem,
    Notification,
    Order,
    OrderItem,
    Restaurant,
    SupportTicket,
    User,
)

settings = get_settings()
api_router = APIRouter()


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class RegisterRequest(BaseModel):
    full_name: str
    email: EmailStr
    phone: Optional[str] = None
    password: str
    role: str = "CUSTOMER"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class AddressCreate(BaseModel):
    label: str = "Home"
    line1: str
    area: str
    city: str = "Chennai"
    pincode: str = "600045"
    is_default: bool = False


class OrderItemInput(BaseModel):
    menu_item_id: str
    quantity: int
    customization: Optional[str] = None


class CreateOrderRequest(BaseModel):
    restaurant_id: str
    items: List[OrderItemInput]
    delivery_address: str
    contact_phone: str = "+91 98765 43210"
    payment_method: str = "UPI"
    coupon_code: Optional[str] = None
    special_instructions: Optional[str] = None


class OrderStatusUpdate(BaseModel):
    status: str


class ValidateCouponRequest(BaseModel):
    code: str
    subtotal: float


class MenuItemCreate(BaseModel):
    restaurant_id: str
    name: str
    description: str = ""
    category_section: str = "Recommended"
    food_category_slug: str = "biryani"
    price: float
    image_url: str
    is_veg: bool = True


class TicketCreate(BaseModel):
    order_id: Optional[str] = None
    subject: str
    category: str = "ORDER_ISSUE"
    priority: str = "MEDIUM"
    description: str = ""


class TicketUpdate(BaseModel):
    status: str
    internal_notes: Optional[str] = None


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------
@api_router.post("/auth/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    allowed_self_roles = {"CUSTOMER", "RESTAURANT_OWNER", "DELIVERY_PARTNER"}
    role = payload.role if payload.role in allowed_self_roles else "CUSTOMER"
    user = User(
        full_name=payload.full_name,
        email=payload.email.lower(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "access_token": create_access_token(user.id, user.role),
        "refresh_token": create_refresh_token(user.id, user.role),
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "role": user.role,
        },
    }


@api_router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {
        "access_token": create_access_token(user.id, user.role),
        "refresh_token": create_refresh_token(user.id, user.role),
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "role": user.role,
        },
    }


@api_router.get("/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "phone": current_user.phone,
        "role": current_user.role,
    }


# ---------------------------------------------------------------------------
# Public Catalog: Home, Banners, Categories, Restaurants, Search
# ---------------------------------------------------------------------------
def _serialize_restaurant(r: Restaurant) -> dict:
    return {
        "id": r.id,
        "name": r.name,
        "slug": r.slug,
        "description": r.description,
        "cuisines": r.cuisines,
        "area": r.area,
        "city": r.city,
        "address": r.address,
        "opening_hours": r.opening_hours,
        "cover_image": r.cover_image,
        "rating": float(r.rating),
        "review_count": r.review_count,
        "delivery_time_min": r.delivery_time_min,
        "delivery_time_max": r.delivery_time_max,
        "delivery_fee": float(r.delivery_fee),
        "cost_for_two": float(r.cost_for_two),
        "offer_text": r.offer_text,
        "is_veg_only": r.is_veg_only,
        "is_featured": r.is_featured,
        "is_approved": r.is_approved,
        "is_open": r.is_open,
    }


def _serialize_menu_item(m: MenuItem, restaurant_name: str = "") -> dict:
    return {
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
        "rating": float(m.rating),
    }


@api_router.get("/home")
def get_home(db: Session = Depends(get_db)):
    hero_banners = (
        db.query(Banner)
        .filter(Banner.is_active == True, Banner.position == "HERO")
        .order_by(Banner.sort_order)
        .all()
    )
    promo_banner = (
        db.query(Banner)
        .filter(Banner.is_active == True, Banner.position == "PROMO")
        .order_by(Banner.sort_order)
        .first()
    )
    categories = db.query(Category).order_by(Category.sort_order).all()
    restaurants = (
        db.query(Restaurant)
        .filter(Restaurant.is_approved == True)
        .order_by(Restaurant.rating.desc())
        .all()
    )
    popular_items = (
        db.query(MenuItem)
        .filter(MenuItem.is_popular == True, MenuItem.is_available == True)
        .limit(8)
        .all()
    )
    rest_map = {r.id: r.name for r in restaurants}
    return {
        "hero_banners": [
            {
                "id": b.id,
                "eyebrow": b.eyebrow,
                "title": b.title,
                "subtitle": b.subtitle,
                "cta_text": b.cta_text,
                "cta_link": b.cta_link,
                "image_url": b.image_url,
            }
            for b in hero_banners
        ],
        "promo_banner": (
            {
                "id": promo_banner.id,
                "eyebrow": promo_banner.eyebrow,
                "title": promo_banner.title,
                "subtitle": promo_banner.subtitle,
                "cta_text": promo_banner.cta_text,
                "cta_link": promo_banner.cta_link,
                "image_url": promo_banner.image_url,
            }
            if promo_banner
            else None
        ),
        "categories": [
            {"id": c.id, "name": c.name, "slug": c.slug, "icon_name": c.icon_name}
            for c in categories
        ],
        "top_restaurants": [_serialize_restaurant(r) for r in restaurants[:6]],
        "popular_items": [_serialize_menu_item(m, rest_map.get(m.restaurant_id, "")) for m in popular_items],
    }


@api_router.get("/restaurants")
def list_restaurants(
    q: Optional[str] = None,
    category: Optional[str] = None,
    veg_only: bool = False,
    sort_by: str = "recommended",
    db: Session = Depends(get_db),
):
    query = db.query(Restaurant).filter(Restaurant.is_approved == True)
    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(
                Restaurant.name.ilike(like),
                Restaurant.cuisines.ilike(like),
                Restaurant.area.ilike(like),
            )
        )
    if veg_only:
        query = query.filter(Restaurant.is_veg_only == True)
    if category and category != "all":
        matching_ids = [
            row[0]
            for row in db.query(MenuItem.restaurant_id)
            .filter(MenuItem.food_category_slug == category)
            .distinct()
            .all()
        ]
        cat_like = f"%{category.replace('-', ' ')}%"
        query = query.filter(
            or_(Restaurant.id.in_(matching_ids), Restaurant.cuisines.ilike(cat_like))
        )

    if sort_by == "rating":
        query = query.order_by(Restaurant.rating.desc())
    elif sort_by == "fastest":
        query = query.order_by(Restaurant.delivery_time_min.asc())
    elif sort_by == "cost_low":
        query = query.order_by(Restaurant.cost_for_two.asc())
    elif sort_by == "cost_high":
        query = query.order_by(Restaurant.cost_for_two.desc())
    else:
        query = query.order_by(Restaurant.is_featured.desc(), Restaurant.rating.desc())

    return [_serialize_restaurant(r) for r in query.all()]


@api_router.get("/restaurants/{slug_or_id}")
def get_restaurant(slug_or_id: str, db: Session = Depends(get_db)):
    r = (
        db.query(Restaurant)
        .filter(or_(Restaurant.id == slug_or_id, Restaurant.slug == slug_or_id))
        .first()
    )
    if not r:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    items = db.query(MenuItem).filter(MenuItem.restaurant_id == r.id).all()
    data = _serialize_restaurant(r)
    data["menu_items"] = [_serialize_menu_item(m, r.name) for m in items]
    return data


@api_router.get("/search")
def search_all(q: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    like = f"%{q}%"
    restaurants = (
        db.query(Restaurant)
        .filter(
            Restaurant.is_approved == True,
            or_(
                Restaurant.name.ilike(like),
                Restaurant.cuisines.ilike(like),
                Restaurant.area.ilike(like),
            ),
        )
        .all()
    )
    dishes = (
        db.query(MenuItem)
        .filter(
            MenuItem.is_available == True,
            or_(
                MenuItem.name.ilike(like),
                MenuItem.description.ilike(like),
                MenuItem.food_category_slug.ilike(like),
            ),
        )
        .all()
    )
    rest_map = {r.id: r.name for r in db.query(Restaurant).all()}
    return {
        "restaurants": [_serialize_restaurant(r) for r in restaurants],
        "dishes": [_serialize_menu_item(d, rest_map.get(d.restaurant_id, "")) for d in dishes],
    }


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
@api_router.get("/coupons")
def list_coupons(db: Session = Depends(get_db)):
    coupons = db.query(Coupon).filter(Coupon.is_active == True).all()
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
        }
        for c in coupons
    ]


def _calculate_discount(db: Session, code: Optional[str], subtotal: Decimal) -> Decimal:
    if not code:
        return Decimal("0.00")
    coupon = db.query(Coupon).filter(Coupon.code == code.upper(), Coupon.is_active == True).first()
    if not coupon or subtotal < Decimal(str(coupon.min_order_amount)):
        return Decimal("0.00")
    if coupon.discount_type == "FLAT":
        discount = Decimal(str(coupon.discount_value))
    else:
        discount = (subtotal * Decimal(str(coupon.discount_value))) / Decimal("100")
        if coupon.max_discount is not None:
            discount = min(discount, Decimal(str(coupon.max_discount)))
    return min(discount, subtotal).quantize(Decimal("0.01"))


@api_router.post("/coupons/validate")
def validate_coupon(payload: ValidateCouponRequest, db: Session = Depends(get_db)):
    coupon = db.query(Coupon).filter(Coupon.code == payload.code.upper(), Coupon.is_active == True).first()
    if not coupon:
        raise HTTPException(status_code=404, detail="Invalid or expired coupon code")
    subtotal = Decimal(str(payload.subtotal))
    if subtotal < Decimal(str(coupon.min_order_amount)):
        raise HTTPException(
            status_code=400,
            detail=f"Minimum order amount ₹{float(coupon.min_order_amount):.0f} required",
        )
    discount = _calculate_discount(db, coupon.code, subtotal)
    return {"code": coupon.code, "discount_amount": float(discount), "title": coupon.title}


# ---------------------------------------------------------------------------
# Orders & Checkout (All calculations validated strictly on backend)
# ---------------------------------------------------------------------------
def _serialize_order(o: Order, db: Session) -> dict:
    r = db.query(Restaurant).filter(Restaurant.id == o.restaurant_id).first()
    return {
        "id": o.id,
        "order_number": o.order_number,
        "restaurant_id": o.restaurant_id,
        "restaurant_name": r.name if r else "Restaurant",
        "restaurant_image": r.cover_image if r else "",
        "status": o.status,
        "delivery_address": o.delivery_address,
        "contact_phone": o.contact_phone,
        "payment_method": o.payment_method,
        "payment_status": o.payment_status,
        "coupon_code": o.coupon_code,
        "subtotal": float(o.subtotal),
        "delivery_fee": float(o.delivery_fee),
        "platform_fee": float(o.platform_fee),
        "tax_amount": float(o.tax_amount),
        "discount_amount": float(o.discount_amount),
        "total_amount": float(o.total_amount),
        "delivery_otp": o.delivery_otp,
        "estimated_minutes": o.estimated_minutes,
        "created_at": o.created_at.isoformat() if o.created_at else None,
        "items": [
            {
                "id": i.id,
                "name": i.name,
                "quantity": i.quantity,
                "unit_price": float(i.unit_price),
                "total_price": float(i.total_price),
                "customization": i.customization,
            }
            for i in o.items
        ],
    }


@api_router.post("/orders", status_code=201)
async def create_order(
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    restaurant = db.query(Restaurant).filter(Restaurant.id == payload.restaurant_id).first()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurant not found")

    subtotal = Decimal("0.00")
    order_items: list[OrderItem] = []
    for item_in in payload.items:
        menu_item = (
            db.query(MenuItem)
            .filter(
                MenuItem.id == item_in.menu_item_id,
                MenuItem.restaurant_id == restaurant.id,
            )
            .first()
        )
        if not menu_item:
            raise HTTPException(status_code=400, detail="One or more items do not belong to this restaurant")
        unit_price = Decimal(str(menu_item.discount_price or menu_item.price))
        line_total = (unit_price * item_in.quantity).quantize(Decimal("0.01"))
        subtotal += line_total
        order_items.append(
            OrderItem(
                menu_item_id=menu_item.id,
                name=menu_item.name,
                quantity=item_in.quantity,
                unit_price=unit_price,
                total_price=line_total,
                customization=item_in.customization,
            )
        )

    delivery_fee = Decimal(str(restaurant.delivery_fee))
    platform_fee = Decimal(str(settings.PLATFORM_FEE))
    tax_amount = (subtotal * Decimal(str(settings.TAX_RATE))).quantize(Decimal("0.01"))
    discount_amount = _calculate_discount(db, payload.coupon_code, subtotal)
    total_amount = max(
        Decimal("0.00"), subtotal + delivery_fee + platform_fee + tax_amount - discount_amount
    ).quantize(Decimal("0.01"))

    order_num = f"RVN-{random.randint(100000, 999999)}"
    order = Order(
        order_number=order_num,
        customer_id=current_user.id,
        restaurant_id=restaurant.id,
        status="PLACED",
        delivery_address=payload.delivery_address,
        contact_phone=payload.contact_phone,
        payment_method=payload.payment_method,
        payment_status="PENDING" if payload.payment_method == "COD" else "PAID",
        coupon_code=payload.coupon_code.upper() if payload.coupon_code else None,
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        platform_fee=platform_fee,
        tax_amount=tax_amount,
        discount_amount=discount_amount,
        total_amount=total_amount,
        delivery_otp=str(random.randint(1000, 9999)),
        special_instructions=payload.special_instructions,
        estimated_minutes=restaurant.delivery_time_min,
        items=order_items,
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    result = _serialize_order(order, db)
    await ws_manager.broadcast_order(order.id, {"event": "ORDER_CREATED", "order": result})
    return result


@api_router.get("/orders")
def list_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Order).order_by(Order.created_at.desc())
    if current_user.role == "CUSTOMER":
        query = query.filter(Order.customer_id == current_user.id)
    return [_serialize_order(o, db) for o in query.all()]


@api_router.get("/orders/{order_id}")
def get_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(or_(Order.id == order_id, Order.order_number == order_id)).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return _serialize_order(order, db)


@api_router.patch("/orders/{order_id}/status")
async def update_order_status(
    order_id: str,
    payload: OrderStatusUpdate,
    current_user: User = Depends(
        require_roles(["RESTAURANT_OWNER", "DELIVERY_PARTNER", "SUPER_ADMIN", "SUPPORT"])
    ),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    order.status = payload.status
    if payload.status == "DELIVERY_PARTNER_ASSIGNED" and current_user.role == "DELIVERY_PARTNER":
        order.delivery_partner_id = current_user.id
    order.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(order)
    result = _serialize_order(order, db)
    await ws_manager.broadcast_order(order.id, {"event": "STATUS_UPDATED", "order": result})
    return result


# ---------------------------------------------------------------------------
# Addresses, Notifications & Support Tickets
# ---------------------------------------------------------------------------
@api_router.get("/addresses")
def list_addresses(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [
        {
            "id": a.id,
            "label": a.label,
            "line1": a.line1,
            "area": a.area,
            "city": a.city,
            "pincode": a.pincode,
            "is_default": a.is_default,
        }
        for a in db.query(Address).filter(Address.user_id == current_user.id).all()
    ]


@api_router.post("/addresses", status_code=201)
def create_address(
    payload: AddressCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = Address(user_id=current_user.id, **payload.model_dump())
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return {
        "id": addr.id,
        "label": addr.label,
        "line1": addr.line1,
        "area": addr.area,
        "city": addr.city,
        "pincode": addr.pincode,
        "is_default": addr.is_default,
    }


@api_router.get("/notifications")
def list_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    return [
        {"id": n.id, "title": n.title, "message": n.message, "is_read": n.is_read}
        for n in items
    ]


@api_router.get("/support/tickets")
def list_tickets(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(SupportTicket).order_by(SupportTicket.created_at.desc())
    if current_user.role == "CUSTOMER":
        query = query.filter(SupportTicket.user_id == current_user.id)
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
            "internal_notes": t.internal_notes,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in query.all()
    ]


@api_router.post("/support/tickets", status_code=201)
def create_ticket(
    payload: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = SupportTicket(
        ticket_number=f"TKT-{random.randint(1000, 9999)}",
        user_id=current_user.id,
        **payload.model_dump(),
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return {"id": ticket.id, "ticket_number": ticket.ticket_number, "status": ticket.status}


@api_router.patch("/support/tickets/{ticket_id}")
def update_ticket(
    ticket_id: str,
    payload: TicketUpdate,
    current_user: User = Depends(require_roles(["SUPPORT", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    t = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Ticket not found")
    t.status = payload.status
    if payload.internal_notes is not None:
        t.internal_notes = payload.internal_notes
    db.commit()
    return {"id": t.id, "status": t.status, "internal_notes": t.internal_notes}


# ---------------------------------------------------------------------------
# Restaurant Owner Menu Management & Analytics Dashboards
# ---------------------------------------------------------------------------
@api_router.post("/menu", status_code=201)
def add_menu_item(
    payload: MenuItemCreate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    item = MenuItem(
        restaurant_id=payload.restaurant_id,
        name=payload.name,
        description=payload.description,
        category_section=payload.category_section,
        food_category_slug=payload.food_category_slug,
        price=Decimal(str(payload.price)),
        image_url=payload.image_url,
        is_veg=payload.is_veg,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_menu_item(item)


@api_router.get("/dashboard/summary")
def dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orders = db.query(Order).all()
    gross_revenue = sum(float(o.total_amount) for o in orders if o.status != "CANCELLED")
    active_orders = sum(1 for o in orders if o.status not in {"DELIVERED", "CANCELLED"})
    completed_orders = sum(1 for o in orders if o.status == "DELIVERED")
    cancelled_orders = sum(1 for o in orders if o.status == "CANCELLED")
    avg_order = (gross_revenue / len(orders)) if orders else 0.0

    return {
        "total_users": db.query(User).count(),
        "total_customers": db.query(User).filter(User.role == "CUSTOMER").count(),
        "total_restaurants": db.query(Restaurant).count(),
        "total_delivery_partners": db.query(User).filter(User.role == "DELIVERY_PARTNER").count(),
        "total_orders": len(orders),
        "active_orders": active_orders,
        "completed_orders": completed_orders,
        "cancelled_orders": cancelled_orders,
        "gross_order_value": round(gross_revenue, 2),
        "platform_revenue": round(gross_revenue * 0.18, 2),
        "average_order_value": round(avg_order, 2),
        "open_tickets": db.query(SupportTicket).filter(SupportTicket.status == "OPEN").count(),
    }

