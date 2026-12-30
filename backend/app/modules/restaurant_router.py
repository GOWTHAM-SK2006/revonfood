from decimal import Decimal
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.rate_limit import cache
from app.models.entities import (
    Addon,
    FinancialLedger,
    FoodVariant,
    MenuItem,
    Order,
    Restaurant,
    RestaurantDocument,
    RestaurantHour,
    Settlement,
    User,
)
from app.modules.shared import log_audit, q2, serialize_menu_item, serialize_restaurant

router = APIRouter(prefix="/restaurant-portal", tags=["Restaurant Portal"])


class RestaurantApplyRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=140)
    description: str = Field(default="", max_length=500)
    cuisines: str = Field(..., min_length=2, max_length=200)
    area: str = Field(..., min_length=2, max_length=120)
    city: str = Field(default="Chennai", max_length=80)
    state: str = Field(default="Tamil Nadu", max_length=80)
    pincode: str = Field(default="600045", min_length=6, max_length=12)
    address: str = Field(..., min_length=5, max_length=255)
    cover_image: str = Field(
        default="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=85"
    )
    delivery_fee: float = Field(default=29.0, ge=0, le=200)
    packaging_fee: float = Field(default=10.0, ge=0, le=100)
    fssai_license: Optional[str] = Field(default=None, max_length=20)
    gstin: Optional[str] = Field(default=None, max_length=20)
    pan_number: Optional[str] = Field(default=None, max_length=16)


class RestaurantUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    cuisines: Optional[str] = None
    address: Optional[str] = None
    area: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    cover_image: Optional[str] = None
    logo_url: Optional[str] = None
    opening_hours: Optional[str] = None
    delivery_time_min: Optional[int] = Field(default=None, ge=5, le=180)
    delivery_time_max: Optional[int] = Field(default=None, ge=10, le=240)
    delivery_fee: Optional[float] = Field(default=None, ge=0, le=200)
    packaging_fee: Optional[float] = Field(default=None, ge=0, le=100)
    is_veg_only: Optional[bool] = None
    is_open: Optional[bool] = None
    fssai_license: Optional[str] = None
    gstin: Optional[str] = None
    bank_account_holder: Optional[str] = None
    bank_account_masked: Optional[str] = None
    bank_ifsc: Optional[str] = None


class DocumentCreate(BaseModel):
    restaurant_id: str
    doc_type: str  # FSSAI, GST, PAN, BANK_CHEQUE
    doc_number: Optional[str] = None
    file_url: str


class MenuItemCreate(BaseModel):
    restaurant_id: str
    name: str = Field(..., min_length=2, max_length=140)
    description: str = Field(default="", max_length=500)
    category_section: str = Field(default="Recommended", max_length=80)
    food_category_slug: str = Field(default="biryani", max_length=60)
    price: float = Field(..., gt=0, le=50000)
    discount_price: Optional[float] = Field(default=None, ge=0, le=50000)
    image_url: str = Field(..., max_length=500)
    is_veg: bool = True
    is_available: bool = True
    allergen_info: Optional[str] = None


class MenuItemUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = Field(default=None, gt=0, le=50000)
    discount_price: Optional[float] = Field(default=None, ge=0, le=50000)
    is_available: Optional[bool] = None
    is_veg: Optional[bool] = None
    category_section: Optional[str] = None


class VariantCreate(BaseModel):
    label: str = Field(..., min_length=1, max_length=80)
    price_delta: float = Field(default=0.0, ge=0, le=10000)
    is_default: bool = False


class AddonCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    price: float = Field(default=0.0, ge=0, le=5000)
    is_veg: bool = True


def _get_owned_restaurant(db: Session, rest_id: str, user: User) -> Restaurant:
    rest = db.query(Restaurant).filter(Restaurant.id == rest_id).first()
    if not rest:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    if user.role != "SUPER_ADMIN" and rest.owner_id != user.id:
        raise HTTPException(status_code=403, detail="You can manage only your own restaurant")
    return rest


def _slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


@router.get("/restaurants")
def my_restaurants(
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    query = db.query(Restaurant).options(
        selectinload(Restaurant.menu_items).selectinload(MenuItem.variant_rows),
        selectinload(Restaurant.menu_items).selectinload(MenuItem.addon_rows),
        selectinload(Restaurant.documents),
        selectinload(Restaurant.hours),
    )
    if current_user.role != "SUPER_ADMIN":
        query = query.filter(Restaurant.owner_id == current_user.id)
    out = []
    for r in query.all():
        d = serialize_restaurant(r)
        d["menu_items"] = [serialize_menu_item(m, r.name, include_options=True) for m in r.menu_items]
        d["documents"] = [
            {
                "id": doc.id,
                "doc_type": doc.doc_type,
                "doc_number": doc.doc_number,
                "file_url": doc.file_url,
                "status": doc.status,
            }
            for doc in r.documents
        ]
        out.append(d)
    return out


@router.post("/apply", status_code=201)
def apply_restaurant(
    payload: RestaurantApplyRequest,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN", "CUSTOMER"])),
    db: Session = Depends(get_db),
):
    base_slug = _slugify(payload.name)
    slug = base_slug
    counter = 1
    while db.query(Restaurant.id).filter(Restaurant.slug == slug).first():
        counter += 1
        slug = f"{base_slug}-{counter}"

    rest = Restaurant(
        owner_id=current_user.id,
        name=payload.name.strip(),
        slug=slug,
        description=payload.description.strip(),
        cuisines=payload.cuisines.strip(),
        area=payload.area.strip(),
        city=payload.city.strip(),
        state=payload.state.strip(),
        pincode=payload.pincode.strip(),
        address=payload.address.strip(),
        cover_image=payload.cover_image,
        delivery_fee=q2(payload.delivery_fee),
        packaging_fee=q2(payload.packaging_fee),
        fssai_license=payload.fssai_license,
        gstin=payload.gstin,
        pan_number=payload.pan_number,
        is_approved=False,
        approval_status="PENDING",
        is_open=False,
    )
    db.add(rest)
    db.flush()
    for d in range(7):
        db.add(RestaurantHour(restaurant_id=rest.id, day_of_week=d))
    log_audit(db, current_user, "RESTAURANT_APPLIED", "restaurant", rest.id, {"name": rest.name})
    db.commit()
    db.refresh(rest)
    return serialize_restaurant(rest)


@router.patch("/restaurants/{restaurant_id}")
def update_restaurant(
    restaurant_id: str,
    payload: RestaurantUpdateRequest,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rest = _get_owned_restaurant(db, restaurant_id, current_user)
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if k in {"delivery_fee", "packaging_fee"} and v is not None:
            setattr(rest, k, q2(v))
        else:
            setattr(rest, k, v)
    log_audit(db, current_user, "RESTAURANT_UPDATED", "restaurant", rest.id, list(data.keys()) and {"fields": list(data.keys())})
    db.commit()
    cache.delete_prefix("home:")
    return serialize_restaurant(rest)


@router.post("/documents", status_code=201)
def upload_document_record(
    payload: DocumentCreate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rest = _get_owned_restaurant(db, payload.restaurant_id, current_user)
    doc = RestaurantDocument(
        restaurant_id=rest.id,
        doc_type=payload.doc_type.upper(),
        doc_number=payload.doc_number,
        file_url=payload.file_url,
        status="PENDING",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return {"id": doc.id, "doc_type": doc.doc_type, "status": doc.status}


@router.post("/menu", status_code=201)
def create_menu_item(
    payload: MenuItemCreate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rest = _get_owned_restaurant(db, payload.restaurant_id, current_user)
    item = MenuItem(
        restaurant_id=rest.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        category_section=payload.category_section.strip(),
        food_category_slug=payload.food_category_slug.strip().lower(),
        price=q2(payload.price),
        discount_price=q2(payload.discount_price) if payload.discount_price is not None else None,
        image_url=payload.image_url,
        is_veg=payload.is_veg,
        is_available=payload.is_available,
        allergen_info=payload.allergen_info,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    cache.delete_prefix("home:")
    return serialize_menu_item(item, rest.name, include_options=True)


@router.patch("/menu/{item_id}")
def update_menu_item(
    item_id: str,
    payload: MenuItemUpdate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    item = db.query(MenuItem).filter(MenuItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")
    _get_owned_restaurant(db, item.restaurant_id, current_user)
    for k, v in payload.model_dump(exclude_unset=True).items():
        if k in {"price", "discount_price"} and v is not None:
            setattr(item, k, q2(v))
        else:
            setattr(item, k, v)
    db.commit()
    cache.delete_prefix("home:")
    return serialize_menu_item(item, include_options=True)


@router.delete("/menu/{item_id}")
def delete_menu_item(
    item_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    item = db.query(MenuItem).filter(MenuItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")
    _get_owned_restaurant(db, item.restaurant_id, current_user)
    db.delete(item)
    db.commit()
    cache.delete_prefix("home:")
    return {"status": "deleted"}


@router.post("/menu/{item_id}/variants", status_code=201)
def add_variant(
    item_id: str,
    payload: VariantCreate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    item = db.query(MenuItem).filter(MenuItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")
    _get_owned_restaurant(db, item.restaurant_id, current_user)
    v = FoodVariant(
        menu_item_id=item.id,
        label=payload.label,
        price_delta=q2(payload.price_delta),
        is_default=payload.is_default,
    )
    db.add(v)
    db.commit()
    db.refresh(v)
    return {"id": v.id, "label": v.label, "price_delta": float(v.price_delta)}


@router.post("/menu/{item_id}/addons", status_code=201)
def add_addon(
    item_id: str,
    payload: AddonCreate,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    item = db.query(MenuItem).filter(MenuItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found")
    _get_owned_restaurant(db, item.restaurant_id, current_user)
    a = Addon(menu_item_id=item.id, name=payload.name, price=q2(payload.price), is_veg=payload.is_veg)
    db.add(a)
    db.commit()
    db.refresh(a)
    return {"id": a.id, "name": a.name, "price": float(a.price), "is_veg": a.is_veg}


@router.delete("/variants/{variant_id}")
def delete_variant(
    variant_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    v = db.query(FoodVariant).filter(FoodVariant.id == variant_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Variant not found")
    item = db.query(MenuItem).filter(MenuItem.id == v.menu_item_id).first()
    if item:
        _get_owned_restaurant(db, item.restaurant_id, current_user)
    db.delete(v)
    db.commit()
    return {"status": "deleted"}


@router.delete("/addons/{addon_id}")
def delete_addon(
    addon_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    a = db.query(Addon).filter(Addon.id == addon_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Add-on not found")
    item = db.query(MenuItem).filter(MenuItem.id == a.menu_item_id).first()
    if item:
        _get_owned_restaurant(db, item.restaurant_id, current_user)
    db.delete(a)
    db.commit()
    return {"status": "deleted"}


@router.get("/finance/{restaurant_id}")
def restaurant_finance(
    restaurant_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    rest = _get_owned_restaurant(db, restaurant_id, current_user)
    orders = db.query(Order).filter(Order.restaurant_id == rest.id).all()
    delivered = [o for o in orders if o.status == "DELIVERED"]
    gross = sum(float(o.subtotal) for o in delivered)
    ledger = db.query(FinancialLedger).filter(FinancialLedger.restaurant_id == rest.id).all()
    commission = sum(float(l.credit) for l in ledger if l.entry_type == "PLATFORM_COMMISSION")
    net_payable = sum(float(l.credit) for l in ledger if l.entry_type == "RESTAURANT_PAYABLE")
    settlements = db.query(Settlement).filter(Settlement.restaurant_id == rest.id).order_by(Settlement.created_at.desc()).all()
    return {
        "restaurant_id": rest.id,
        "restaurant_name": rest.name,
        "total_orders": len(orders),
        "delivered_orders": len(delivered),
        "pending_orders": sum(1 for o in orders if o.status in {"PLACED", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP"}),
        "gross_sales": round(gross, 2),
        "commission_rate": float(rest.commission_rate),
        "commission_amount": round(commission, 2),
        "net_earnings": round(net_payable, 2),
        "settlements": [
            {
                "id": s.id,
                "period_start": s.period_start.isoformat(),
                "period_end": s.period_end.isoformat(),
                "gross_sales": float(s.gross_sales),
                "commission_amount": float(s.commission_amount),
                "net_payable": float(s.net_payable),
                "status": s.status,
                "reference_id": s.reference_id,
            }
            for s in settlements
        ],
    }

