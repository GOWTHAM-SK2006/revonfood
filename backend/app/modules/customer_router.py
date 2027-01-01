import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.providers import haversine_km
from app.core.rate_limit import cache
from app.models.entities import (
    Address,
    Banner,
    Cart,
    CartItem,
    Category,
    Coupon,
    CouponRedemption,
    DeliveryReview,
    Favourite,
    MenuItem,
    Notification,
    Order,
    Restaurant,
    RestaurantReview,
    User,
)
from app.modules.shared import (
    ensure_utc,
    get_setting_decimal,
    q2,
    serialize_menu_item,
    serialize_restaurant,
)

settings = get_settings()
router = APIRouter(tags=["Customer Catalog & Profile"])


class AddressCreate(BaseModel):
    label: str = Field(default="Home", max_length=60)
    line1: str = Field(..., min_length=4, max_length=255)
    landmark: Optional[str] = Field(default=None, max_length=160)
    area: str = Field(..., min_length=2, max_length=120)
    city: str = Field(default="Chennai", max_length=80)
    state: str = Field(default="Tamil Nadu", max_length=80)
    pincode: str = Field(default="600045", min_length=6, max_length=12)
    delivery_instructions: Optional[str] = Field(default=None, max_length=240)
    is_default: bool = False
    lat: Optional[float] = None
    lng: Optional[float] = None


class CartItemUpsert(BaseModel):
    menu_item_id: str
    quantity: int = Field(..., ge=1, le=50)
    variant_id: Optional[str] = None
    addon_ids: list[str] = Field(default_factory=list)
    customization: Optional[str] = Field(default=None, max_length=240)
    replace_existing: bool = False


class ValidateCouponRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=40)
    subtotal: float = Field(..., ge=0)


class ReviewCreate(BaseModel):
    order_id: str
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(default="", max_length=500)
    delivery_rating: Optional[int] = Field(default=None, ge=1, le=5)
    delivery_comment: str = Field(default="", max_length=500)


# ---------------------------------------------------------------------------
# Home, Discovery, Restaurant Detail, Search
# ---------------------------------------------------------------------------
@router.get("/home")
def get_home(db: Session = Depends(get_db)):
    cached = cache.get("home:v1")
    if cached:
        return json.loads(cached)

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
        .options(selectinload(MenuItem.variant_rows), selectinload(MenuItem.addon_rows))
        .filter(MenuItem.is_popular == True, MenuItem.is_available == True)
        .limit(8)
        .all()
    )
    rest_map = {r.id: r.name for r in restaurants}
    approved_ids = set(rest_map.keys())
    payload = {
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
        "top_restaurants": [serialize_restaurant(r) for r in restaurants[:6]],
        "popular_items": [
            serialize_menu_item(m, rest_map.get(m.restaurant_id, ""), include_options=True)
            for m in popular_items
            if m.restaurant_id in approved_ids
        ],
        "platform_fee": float(get_setting_decimal(db, "platform_fee", settings.PLATFORM_FEE)),
    }
    cache.set("home:v1", json.dumps(payload), ttl_seconds=60)
    return payload


@router.get("/restaurants")
def list_restaurants(
    q: Optional[str] = None,
    category: Optional[str] = None,
    veg_only: bool = False,
    open_only: bool = False,
    min_rating: Optional[float] = None,
    sort_by: str = "recommended",
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(Restaurant).filter(Restaurant.is_approved == True)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Restaurant.name.ilike(like),
                Restaurant.cuisines.ilike(like),
                Restaurant.area.ilike(like),
            )
        )
    if veg_only:
        query = query.filter(Restaurant.is_veg_only == True)
    if open_only:
        query = query.filter(Restaurant.is_open == True)
    if min_rating is not None:
        query = query.filter(Restaurant.rating >= Decimal(str(min_rating)))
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

    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    out = []
    for r in rows:
        dist = None
        if lat is not None and lng is not None and r.lat is not None and r.lng is not None:
            dist = haversine_km(lat, lng, float(r.lat), float(r.lng))
        out.append(serialize_restaurant(r, distance_km=dist))
    return out


@router.get("/restaurants/{slug_or_id}")
def get_restaurant(slug_or_id: str, db: Session = Depends(get_db)):
    r = (
        db.query(Restaurant)
        .options(selectinload(Restaurant.hours))
        .filter(
            or_(Restaurant.id == slug_or_id, Restaurant.slug == slug_or_id),
            Restaurant.is_approved == True,
        )
        .first()
    )
    if not r:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    items = (
        db.query(MenuItem)
        .options(selectinload(MenuItem.variant_rows), selectinload(MenuItem.addon_rows))
        .filter(MenuItem.restaurant_id == r.id)
        .all()
    )
    reviews = (
        db.query(RestaurantReview)
        .filter(RestaurantReview.restaurant_id == r.id)
        .order_by(RestaurantReview.created_at.desc())
        .limit(20)
        .all()
    )
    user_ids = {rv.user_id for rv in reviews}
    users_map = (
        {u.id: u.full_name for u in db.query(User).filter(User.id.in_(user_ids)).all()}
        if user_ids
        else {}
    )
    data = serialize_restaurant(r)
    data["platform_fee"] = float(get_setting_decimal(db, "platform_fee", settings.PLATFORM_FEE))
    data["food_gst_rate"] = settings.FOOD_GST_RATE
    data["service_gst_rate"] = settings.SERVICE_GST_RATE
    data["menu_items"] = [serialize_menu_item(m, r.name, include_options=True) for m in items]
    data["hours"] = [
        {
            "day_of_week": h.day_of_week,
            "open_time": h.open_time,
            "close_time": h.close_time,
            "is_closed": h.is_closed,
        }
        for h in sorted(r.hours, key=lambda x: x.day_of_week)
    ]
    data["reviews"] = [
        {
            "id": rv.id,
            "user_name": users_map.get(rv.user_id, "Customer"),
            "rating": rv.rating,
            "comment": rv.comment,
            "created_at": rv.created_at.isoformat() if rv.created_at else None,
        }
        for rv in reviews
    ]
    return data


@router.get("/search")
def search_all(q: str = Query(..., min_length=1, max_length=120), db: Session = Depends(get_db)):
    like = f"%{q.strip()}%"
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
        .limit(20)
        .all()
    )
    all_approved = db.query(Restaurant).filter(Restaurant.is_approved == True).all()
    rest_map = {r.id: r.name for r in all_approved}
    dishes = (
        db.query(MenuItem)
        .options(selectinload(MenuItem.variant_rows), selectinload(MenuItem.addon_rows))
        .filter(
            MenuItem.is_available == True,
            MenuItem.restaurant_id.in_(rest_map.keys()) if rest_map else False,
            or_(
                MenuItem.name.ilike(like),
                MenuItem.description.ilike(like),
                MenuItem.food_category_slug.ilike(like),
            ),
        )
        .limit(30)
        .all()
    )
    return {
        "restaurants": [serialize_restaurant(r) for r in restaurants],
        "dishes": [serialize_menu_item(d, rest_map.get(d.restaurant_id, ""), include_options=True) for d in dishes],
    }


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
@router.get("/coupons")
def list_coupons(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    coupons = db.query(Coupon).filter(Coupon.is_active == True).all()
    out = []
    for c in coupons:
        vf = ensure_utc(c.valid_from)
        vu = ensure_utc(c.valid_until)
        if (vf and vf > now) or (vu and vu < now):
            continue
        if c.usage_count >= c.usage_limit:
            continue
        out.append(
            {
                "id": c.id,
                "code": c.code,
                "title": c.title,
                "description": c.description,
                "discount_type": c.discount_type,
                "discount_value": float(c.discount_value),
                "min_order_amount": float(c.min_order_amount),
                "max_discount": float(c.max_discount) if c.max_discount is not None else None,
                "per_user_limit": c.per_user_limit,
                "valid_until": c.valid_until.isoformat() if c.valid_until else None,
            }
        )
    return out


def compute_coupon_discount(
    db: Session,
    code: Optional[str],
    subtotal: Decimal,
    user_id: Optional[str] = None,
    raise_on_invalid: bool = False,
) -> tuple[Decimal, Optional[Coupon]]:
    if not code:
        return Decimal("0.00"), None
    coupon = db.query(Coupon).filter(Coupon.code == code.upper().strip(), Coupon.is_active == True).first()
    if not coupon:
        if raise_on_invalid:
            raise HTTPException(status_code=404, detail="Invalid or expired coupon code")
        return Decimal("0.00"), None

    now = datetime.now(timezone.utc)
    vf = ensure_utc(coupon.valid_from)
    vu = ensure_utc(coupon.valid_until)
    if (vf and vf > now) or (vu and vu < now):
        if raise_on_invalid:
            raise HTTPException(status_code=400, detail="This coupon has expired or is not active yet")
        return Decimal("0.00"), None

    if coupon.usage_count >= coupon.usage_limit:
        if raise_on_invalid:
            raise HTTPException(status_code=400, detail="Coupon usage limit reached")
        return Decimal("0.00"), None

    if user_id:
        used_by_user = (
            db.query(CouponRedemption)
            .filter(CouponRedemption.coupon_id == coupon.id, CouponRedemption.user_id == user_id)
            .count()
        )
        if used_by_user >= coupon.per_user_limit:
            if raise_on_invalid:
                raise HTTPException(status_code=400, detail="You have already used this coupon the maximum number of times")
            return Decimal("0.00"), None

    if subtotal < Decimal(str(coupon.min_order_amount)):
        if raise_on_invalid:
            raise HTTPException(
                status_code=400,
                detail=f"Minimum order amount ₹{float(coupon.min_order_amount):.0f} required",
            )
        return Decimal("0.00"), None

    if coupon.discount_type == "FLAT":
        discount = Decimal(str(coupon.discount_value))
    else:
        discount = (subtotal * Decimal(str(coupon.discount_value))) / Decimal("100")
        if coupon.max_discount is not None:
            discount = min(discount, Decimal(str(coupon.max_discount)))
    return q2(min(discount, subtotal)), coupon


@router.post("/coupons/validate")
def validate_coupon(
    payload: ValidateCouponRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    discount, coupon = compute_coupon_discount(
        db, payload.code, q2(payload.subtotal), user_id=current_user.id, raise_on_invalid=True
    )
    assert coupon is not None
    return {"code": coupon.code, "discount_amount": float(discount), "title": coupon.title}


# ---------------------------------------------------------------------------
# Location Geocoding & Search (Google Maps when configured, Nominatim fallback)
# ---------------------------------------------------------------------------
def _nominatim_ua() -> str:
    app_url = settings.PUBLIC_APP_URL.strip().rstrip("/")
    return f"REVON-Food-App/1.0 ({app_url})" if app_url else "REVON-Food-App/1.0"

_FALLBACK_LOCALITIES = [
    ("Varadharajapuram", "Varadharajapuram", "Chennai", "Tamil Nadu", "600048", 12.9185, 80.1949),
    ("Tambaram", "Tambaram", "Chennai", "Tamil Nadu", "600045", 12.9249, 80.1275),
    ("Medavakkam", "Medavakkam", "Chennai", "Tamil Nadu", "600100", 12.9171, 80.1923),
    ("Chromepet", "Chromepet", "Chennai", "Tamil Nadu", "600044", 12.9516, 80.1462),
    ("Pallavaram", "Pallavaram", "Chennai", "Tamil Nadu", "600043", 12.9675, 80.1491),
    ("Velachery", "Velachery", "Chennai", "Tamil Nadu", "600042", 12.9815, 80.2180),
    ("Adyar", "Adyar", "Chennai", "Tamil Nadu", "600020", 13.0012, 80.2565),
    ("Guindy", "Guindy", "Chennai", "Tamil Nadu", "600032", 13.0067, 80.2206),
    ("Sholinganallur", "Sholinganallur", "Chennai", "Tamil Nadu", "600119", 12.9010, 80.2279),
    ("T. Nagar", "T. Nagar", "Chennai", "Tamil Nadu", "600017", 13.0418, 80.2341),
    ("Anna Nagar", "Anna Nagar", "Chennai", "Tamil Nadu", "600040", 13.0850, 80.2101),
    ("Porur", "Porur", "Chennai", "Tamil Nadu", "600116", 13.0382, 80.1565),
    ("Indiranagar", "Indiranagar", "Bengaluru", "Karnataka", "560038", 12.9719, 77.6412),
    ("RS Puram", "RS Puram", "Coimbatore", "Tamil Nadu", "641002", 11.0069, 76.9502),
    ("Anna Nagar", "Anna Nagar", "Madurai", "Tamil Nadu", "625020", 9.9200, 78.1460),
]


def _format_human_address(
    line1: str, area: str, city: str, state: str, pincode: str
) -> str:
    parts: list[str] = []
    for part in [line1, area, city]:
        clean = (part or "").strip()
        if clean and clean.lower() not in {p.lower() for p in parts}:
            parts.append(clean)
    if not parts and state:
        parts.append(state.strip())
    elif state and len(parts) <= 2 and state.strip().lower() not in {p.lower() for p in parts}:
        parts.append(state.strip())
    base = ", ".join(parts)
    pin = (pincode or "").strip()
    if pin and base and pin not in base:
        return f"{base} – {pin}"
    return base or "Selected delivery area"


def _http_get_json(url: str, headers: Optional[dict[str, str]] = None, timeout: float = 4.0):
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _reverse_from_google(lat: float, lng: float) -> Optional[dict]:
    if not settings.GOOGLE_MAPS_API_KEY:
        return None
    qs = urllib.parse.urlencode({"latlng": f"{lat},{lng}", "key": settings.GOOGLE_MAPS_API_KEY, "language": "en"})
    data = _http_get_json(f"https://maps.googleapis.com/maps/api/geocode/json?{qs}")
    results = data.get("results") or []
    if not results:
        return None
    top = results[0]
    comps = top.get("address_components") or []

    def pick(*types: str) -> str:
        for t in types:
            for c in comps:
                if t in (c.get("types") or []):
                    return c.get("long_name", "")
        return ""

    premise = " ".join(p for p in [pick("street_number"), pick("premise"), pick("route")] if p).strip()
    area = pick("sublocality_level_1", "sublocality", "neighborhood")
    city = pick("locality", "administrative_area_level_2")
    state = pick("administrative_area_level_1")
    pincode = pick("postal_code")
    formatted = _format_human_address(premise, area, city, state, pincode)
    return {
        "label": "Current Location",
        "title": area or city or "Current Location",
        "line1": premise or area or city,
        "area": area or city,
        "city": city,
        "state": state,
        "pincode": pincode,
        "formatted_address": formatted,
        "lat": lat,
        "lng": lng,
        "provider": "google",
    }


def _reverse_from_nominatim(lat: float, lng: float) -> Optional[dict]:
    qs = urllib.parse.urlencode({"format": "jsonv2", "lat": f"{lat:.6f}", "lon": f"{lng:.6f}", "addressdetails": 1})
    data = _http_get_json(
        f"https://nominatim.openstreetmap.org/reverse?{qs}",
        headers={"User-Agent": _nominatim_ua(), "Accept-Language": "en"},
    )
    addr = data.get("address") or {}
    if not addr:
        return None
    house = (addr.get("house_number") or addr.get("building") or "").strip()
    road = (addr.get("road") or addr.get("pedestrian") or addr.get("residential") or "").strip()
    line1 = " ".join(p for p in [house, road] if p).strip()
    area = (
        addr.get("suburb")
        or addr.get("neighbourhood")
        or addr.get("quarter")
        or addr.get("city_district")
        or addr.get("town")
        or addr.get("village")
        or ""
    ).strip()
    city = (
        addr.get("city")
        or addr.get("town")
        or addr.get("municipality")
        or addr.get("state_district")
        or ""
    ).strip()
    state = (addr.get("state") or "").strip()
    pincode = (addr.get("postcode") or "").strip()
    formatted = _format_human_address(line1, area, city, state, pincode)
    return {
        "label": "Current Location",
        "title": area or city or "Current Location",
        "line1": line1 or area or city,
        "area": area or city,
        "city": city,
        "state": state,
        "pincode": pincode,
        "formatted_address": formatted,
        "lat": lat,
        "lng": lng,
        "provider": "nominatim",
    }


def _reverse_from_fallback(lat: float, lng: float) -> dict:
    best = None
    best_dist = 999999.0
    for name, area, city, state, pin, fl_lat, fl_lng in _FALLBACK_LOCALITIES:
        d = haversine_km(lat, lng, fl_lat, fl_lng)
        if d < best_dist:
            best_dist = d
            best = (name, area, city, state, pin)
    if best and best_dist <= 20.0:
        name, area, city, state, pin = best
        return {
            "label": "Current Location",
            "title": area,
            "line1": area,
            "area": area,
            "city": city,
            "state": state,
            "pincode": pin,
            "formatted_address": _format_human_address("", area, city, state, pin),
            "lat": lat,
            "lng": lng,
            "provider": "directory",
        }
    return {
        "label": "Current Location",
        "title": "Current Location",
        "line1": "Selected delivery area",
        "area": "Selected area",
        "city": "",
        "state": "",
        "pincode": "",
        "formatted_address": "Current delivery area (tap to refine address)",
        "lat": lat,
        "lng": lng,
        "provider": "fallback",
    }


@router.get("/location/reverse")
def reverse_geocode(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
):
    cache_key = f"geo:rev:{lat:.4f}:{lng:.4f}"
    cached = cache.get(cache_key)
    if cached:
        return json.loads(cached)

    result = None
    for fn in (_reverse_from_google, _reverse_from_nominatim):
        try:
            result = fn(lat, lng)
            if result:
                break
        except Exception:
            continue
    if not result:
        result = _reverse_from_fallback(lat, lng)
    cache.set(cache_key, json.dumps(result), ttl_seconds=86400)
    return result


@router.get("/location/search")
def search_locations(q: str = Query(..., min_length=2, max_length=120)):
    clean = q.strip()
    cache_key = f"geo:srch:{clean.lower()}"
    cached = cache.get(cache_key)
    if cached:
        return json.loads(cached)

    items: list[dict] = []
    if settings.GOOGLE_MAPS_API_KEY:
        try:
            qs = urllib.parse.urlencode(
                {"address": f"{clean}, India", "key": settings.GOOGLE_MAPS_API_KEY, "language": "en"}
            )
            data = _http_get_json(f"https://maps.googleapis.com/maps/api/geocode/json?{qs}")
            for top in (data.get("results") or [])[:5]:
                loc = (top.get("geometry") or {}).get("location") or {}
                comps = top.get("address_components") or []

                def gpick(*types: str) -> str:
                    for t in types:
                        for c in comps:
                            if t in (c.get("types") or []):
                                return c.get("long_name", "")
                    return ""

                area = gpick("sublocality_level_1", "sublocality", "neighborhood")
                city = gpick("locality", "administrative_area_level_2")
                state = gpick("administrative_area_level_1")
                pin = gpick("postal_code")
                line1 = " ".join(p for p in [gpick("street_number"), gpick("route")] if p).strip() or area or clean
                formatted = top.get("formatted_address") or _format_human_address(line1, area, city, state, pin)
                items.append(
                    {
                        "title": area or line1,
                        "subtitle": formatted,
                        "line1": line1,
                        "area": area or city or clean,
                        "city": city,
                        "state": state,
                        "pincode": pin,
                        "formatted_address": formatted,
                        "lat": loc.get("lat"),
                        "lng": loc.get("lng"),
                    }
                )
        except Exception:
            items = []

    if not items:
        try:
            qs = urllib.parse.urlencode(
                {"format": "jsonv2", "q": clean, "countrycodes": "in", "limit": 5, "addressdetails": 1}
            )
            rows = _http_get_json(
                f"https://nominatim.openstreetmap.org/search?{qs}",
                headers={"User-Agent": _nominatim_ua(), "Accept-Language": "en"},
            )
            for row in rows or []:
                addr = row.get("address") or {}
                area = (
                    addr.get("suburb")
                    or addr.get("neighbourhood")
                    or addr.get("city_district")
                    or addr.get("town")
                    or addr.get("village")
                    or row.get("name")
                    or ""
                ).strip()
                city = (addr.get("city") or addr.get("town") or addr.get("state_district") or "").strip()
                state = (addr.get("state") or "").strip()
                pin = (addr.get("postcode") or "").strip()
                road = (addr.get("road") or "").strip()
                formatted = _format_human_address(road, area, city, state, pin)
                items.append(
                    {
                        "title": row.get("name") or area or clean,
                        "subtitle": formatted,
                        "line1": road or row.get("name") or area or clean,
                        "area": area or city or clean,
                        "city": city,
                        "state": state,
                        "pincode": pin,
                        "formatted_address": formatted,
                        "lat": float(row["lat"]) if row.get("lat") else None,
                        "lng": float(row["lon"]) if row.get("lon") else None,
                    }
                )
        except Exception:
            items = []

    if not items:
        needle = clean.lower()
        for name, area, city, state, pin, lat, lng in _FALLBACK_LOCALITIES:
            if needle in area.lower() or needle in city.lower() or needle in pin:
                formatted = _format_human_address("", area, city, state, pin)
                items.append(
                    {
                        "title": name,
                        "subtitle": formatted,
                        "line1": area,
                        "area": area,
                        "city": city,
                        "state": state,
                        "pincode": pin,
                        "formatted_address": formatted,
                        "lat": lat,
                        "lng": lng,
                    }
                )

    cache.set(cache_key, json.dumps(items), ttl_seconds=3600)
    return items


# ---------------------------------------------------------------------------
# Addresses CRUD
# ---------------------------------------------------------------------------
@router.get("/addresses")
def list_addresses(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Address).filter(Address.user_id == current_user.id).all()
    return [
        {
            "id": a.id,
            "label": a.label,
            "line1": a.line1,
            "landmark": a.landmark,
            "area": a.area,
            "city": a.city,
            "state": a.state,
            "pincode": a.pincode,
            "delivery_instructions": a.delivery_instructions,
            "is_default": a.is_default,
            "lat": float(a.lat) if a.lat is not None else None,
            "lng": float(a.lng) if a.lng is not None else None,
        }
        for a in rows
    ]


@router.post("/addresses", status_code=201)
def create_address(
    payload: AddressCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.is_default:
        db.query(Address).filter(Address.user_id == current_user.id).update({"is_default": False})
    addr = Address(user_id=current_user.id, **payload.model_dump())
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return {
        "id": addr.id,
        "label": addr.label,
        "line1": addr.line1,
        "landmark": addr.landmark,
        "area": addr.area,
        "city": addr.city,
        "state": addr.state,
        "pincode": addr.pincode,
        "delivery_instructions": addr.delivery_instructions,
        "is_default": addr.is_default,
        "lat": float(addr.lat) if addr.lat is not None else None,
        "lng": float(addr.lng) if addr.lng is not None else None,
    }


class AddressUpdate(BaseModel):
    label: Optional[str] = Field(default=None, max_length=60)
    line1: Optional[str] = Field(default=None, min_length=4, max_length=255)
    landmark: Optional[str] = Field(default=None, max_length=160)
    area: Optional[str] = Field(default=None, min_length=2, max_length=120)
    city: Optional[str] = Field(default=None, max_length=80)
    state: Optional[str] = Field(default=None, max_length=80)
    pincode: Optional[str] = Field(default=None, min_length=6, max_length=12)
    delivery_instructions: Optional[str] = Field(default=None, max_length=240)
    is_default: Optional[bool] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


@router.patch("/addresses/{address_id}")
def update_address(
    address_id: str,
    payload: AddressUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(Address)
        .filter(Address.id == address_id, Address.user_id == current_user.id)
        .first()
    )
    if not addr:
        raise HTTPException(status_code=404, detail="Address not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("is_default") is True:
        db.query(Address).filter(Address.user_id == current_user.id).update({"is_default": False})
    for k, v in data.items():
        setattr(addr, k, v)
    db.commit()
    db.refresh(addr)
    return {
        "id": addr.id,
        "label": addr.label,
        "line1": addr.line1,
        "landmark": addr.landmark,
        "area": addr.area,
        "city": addr.city,
        "state": addr.state,
        "pincode": addr.pincode,
        "delivery_instructions": addr.delivery_instructions,
        "is_default": addr.is_default,
        "lat": float(addr.lat) if addr.lat is not None else None,
        "lng": float(addr.lng) if addr.lng is not None else None,
    }


@router.delete("/addresses/{address_id}")
def delete_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(Address)
        .filter(Address.id == address_id, Address.user_id == current_user.id)
        .first()
    )
    if not addr:
        raise HTTPException(status_code=404, detail="Address not found")
    db.delete(addr)
    db.commit()
    return {"status": "deleted"}


# ---------------------------------------------------------------------------
# Favourites API
# ---------------------------------------------------------------------------
@router.get("/favourites")
def list_favourites(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    fav_ids = [
        row[0]
        for row in db.query(Favourite.restaurant_id)
        .filter(Favourite.user_id == current_user.id)
        .all()
    ]
    if not fav_ids:
        return {"restaurant_ids": [], "restaurants": []}
    rests = db.query(Restaurant).filter(Restaurant.id.in_(fav_ids), Restaurant.is_approved == True).all()
    return {"restaurant_ids": fav_ids, "restaurants": [serialize_restaurant(r) for r in rests]}


@router.post("/favourites/{restaurant_id}")
def toggle_favourite(
    restaurant_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not db.query(Restaurant.id).filter(Restaurant.id == restaurant_id).first():
        raise HTTPException(status_code=404, detail="Restaurant not found")
    existing = (
        db.query(Favourite)
        .filter(Favourite.user_id == current_user.id, Favourite.restaurant_id == restaurant_id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"restaurant_id": restaurant_id, "is_favourite": False}
    db.add(Favourite(user_id=current_user.id, restaurant_id=restaurant_id))
    db.commit()
    return {"restaurant_id": restaurant_id, "is_favourite": True}


# ---------------------------------------------------------------------------
# Server-side Persistent Cart
# ---------------------------------------------------------------------------
def _get_or_create_cart(db: Session, user_id: str) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user_id).first()
    if not cart:
        cart = Cart(user_id=user_id)
        db.add(cart)
        db.flush()
    return cart


@router.get("/cart")
def get_cart(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = _get_or_create_cart(db, current_user.id)
    rest = (
        db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
        if cart.restaurant_id
        else None
    )
    item_ids = [ci.menu_item_id for ci in cart.items]
    menu_map = (
        {
            m.id: m
            for m in db.query(MenuItem)
            .options(selectinload(MenuItem.variant_rows), selectinload(MenuItem.addon_rows))
            .filter(MenuItem.id.in_(item_ids))
            .all()
        }
        if item_ids
        else {}
    )
    items_out = []
    for ci in cart.items:
        m = menu_map.get(ci.menu_item_id)
        if not m:
            continue
        items_out.append(
            {
                "id": ci.id,
                "menu_item": serialize_menu_item(m, rest.name if rest else "", include_options=True),
                "quantity": ci.quantity,
                "variant_id": ci.variant_id,
                "addon_ids": ci.addon_ids or [],
                "customization": ci.customization,
            }
        )
    return {
        "restaurant_id": cart.restaurant_id,
        "restaurant_name": rest.name if rest else None,
        "delivery_fee": float(rest.delivery_fee) if rest else 0.0,
        "packaging_fee": float(rest.packaging_fee) if rest else 0.0,
        "platform_fee": float(get_setting_decimal(db, "platform_fee", settings.PLATFORM_FEE)),
        "items": items_out,
    }


@router.post("/cart/items")
def add_cart_item(
    payload: CartItemUpsert,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    menu_item = db.query(MenuItem).filter(MenuItem.id == payload.menu_item_id).first()
    if not menu_item or not menu_item.is_available:
        raise HTTPException(status_code=404, detail="Menu item unavailable")
    cart = _get_or_create_cart(db, current_user.id)
    if cart.restaurant_id and cart.restaurant_id != menu_item.restaurant_id and cart.items:
        if not payload.replace_existing:
            raise HTTPException(
                status_code=409,
                detail="Cart contains items from another restaurant. Confirm replacement.",
            )
        db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
        cart.items.clear()

    cart.restaurant_id = menu_item.restaurant_id
    existing = (
        db.query(CartItem)
        .filter(
            CartItem.cart_id == cart.id,
            CartItem.menu_item_id == menu_item.id,
            CartItem.variant_id == payload.variant_id,
        )
        .first()
    )
    if existing:
        existing.quantity = min(settings.MAX_ITEM_QUANTITY, existing.quantity + payload.quantity)
        existing.customization = payload.customization or existing.customization
        existing.addon_ids = payload.addon_ids or existing.addon_ids
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                menu_item_id=menu_item.id,
                quantity=payload.quantity,
                variant_id=payload.variant_id,
                addon_ids=payload.addon_ids,
                customization=payload.customization,
            )
        )
    db.commit()
    return get_cart(current_user, db)


@router.delete("/cart")
def clear_cart(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = _get_or_create_cart(db, current_user.id)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.restaurant_id = None
    db.commit()
    return {"status": "cleared"}


# ---------------------------------------------------------------------------
# Notifications & Reviews & Legal Compliance Info
# ---------------------------------------------------------------------------
@router.get("/notifications")
def list_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    unread = sum(1 for n in items if not n.is_read)
    return {
        "unread_count": unread,
        "items": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "category": n.category,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in items
        ],
    }


@router.post("/notifications/mark-read")
def mark_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id, Notification.is_read == False
    ).update({"is_read": True})
    db.commit()
    return {"status": "all_read"}


@router.post("/reviews", status_code=201)
def create_review(
    payload: ReviewCreate,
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
    if order.status != "DELIVERED":
        raise HTTPException(status_code=400, detail="Reviews can only be submitted after delivery")
    if (
        db.query(RestaurantReview)
        .filter(RestaurantReview.order_id == order.id, RestaurantReview.user_id == current_user.id)
        .first()
    ):
        raise HTTPException(status_code=400, detail="You have already reviewed this order")

    db.add(
        RestaurantReview(
            restaurant_id=order.restaurant_id,
            order_id=order.id,
            user_id=current_user.id,
            rating=payload.rating,
            comment=payload.comment.strip(),
        )
    )
    db.flush()
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    if rest:
        all_ratings = [
            rv[0]
            for rv in db.query(RestaurantReview.rating)
            .filter(RestaurantReview.restaurant_id == rest.id)
            .all()
        ]
        if all_ratings:
            rest.review_count = len(all_ratings)
            rest.rating = q2(sum(all_ratings) / len(all_ratings))

    if payload.delivery_rating and order.delivery_partner_id:
        db.add(
            DeliveryReview(
                partner_user_id=order.delivery_partner_id,
                order_id=order.id,
                user_id=current_user.id,
                rating=payload.delivery_rating,
                comment=payload.delivery_comment.strip(),
            )
        )
    db.commit()
    return {"status": "review_submitted"}


@router.get("/legal")
def legal_and_compliance_info():
    """India E-Commerce Rules (2020), FSSAI, DPDP Act 2023 & GST transparency metadata."""
    return {
        "company_name": settings.COMPANY_LEGAL_NAME,
        "gstin": settings.COMPANY_GSTIN,
        "registered_address": settings.COMPANY_ADDRESS,
        "grievance_officer": {
            "name": settings.GRIEVANCE_OFFICER_NAME,
            "email": settings.GRIEVANCE_OFFICER_EMAIL,
            "phone": settings.GRIEVANCE_OFFICER_PHONE,
            "acknowledgement_sla": "48 hours",
            "resolution_sla": "30 days",
        },
        "cancellation_policy": (
            "Orders may be cancelled for a full refund before restaurant preparation starts. "
            "Once preparation begins, cancellations may not be eligible for refund."
        ),
        "refund_timelines": "UPI: instant to T+1 business day; Cards & NetBanking: T+5 to T+7 business days.",
        "privacy_notice": (
            "Under the DPDP Act 2023, you can export your personal data or request account erasure "
            "anytime from Account → Privacy & Data."
        ),
        "tax_note": (
            "Applicable GST (Section 9(5) restaurant service GST and service GST on platform/delivery fees) "
            "should be verified by a qualified Chartered Accountant prior to live tax filing."
        ),
    }

