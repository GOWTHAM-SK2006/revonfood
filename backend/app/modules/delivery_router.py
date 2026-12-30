from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.providers import haversine_km
from app.core.ws import ws_manager
from app.models.entities import (
    DeliveryAssignment,
    DeliveryLocation,
    DeliveryPartner,
    Order,
    Payout,
    Restaurant,
    User,
)
from app.modules.shared import ensure_utc, log_audit, notify_user, q2, record_order_history

router = APIRouter(prefix="/delivery", tags=["Delivery Partner & GPS"])


class KycUpdateRequest(BaseModel):
    vehicle_type: str = "BIKE"
    vehicle_number: Optional[str] = None
    driving_license_masked: Optional[str] = None
    id_proof_type: Optional[str] = None
    id_proof_masked: Optional[str] = None
    bank_upi_id: Optional[str] = None


class StatusToggleRequest(BaseModel):
    is_online: bool


class LocationUpdateRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    heading: Optional[float] = None
    order_id: Optional[str] = None


def _get_or_create_partner(db: Session, user: User) -> DeliveryPartner:
    p = db.query(DeliveryPartner).filter(DeliveryPartner.user_id == user.id).first()
    if not p:
        p = DeliveryPartner(user_id=user.id, kyc_status="PENDING", is_online=False)
        db.add(p)
        db.flush()
    return p


@router.get("/profile")
def get_partner_profile(
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    p = _get_or_create_partner(db, current_user)
    payouts = (
        db.query(Payout)
        .filter(Payout.partner_user_id == current_user.id)
        .order_by(Payout.created_at.desc())
        .all()
    )
    return {
        "id": p.id,
        "vehicle_type": p.vehicle_type,
        "vehicle_number": p.vehicle_number,
        "kyc_status": p.kyc_status,
        "is_online": p.is_online,
        "current_lat": float(p.current_lat) if p.current_lat is not None else None,
        "current_lng": float(p.current_lng) if p.current_lng is not None else None,
        "bank_upi_id": p.bank_upi_id,
        "cod_cash_in_hand": float(p.cod_cash_in_hand),
        "total_earnings": float(p.total_earnings),
        "rating": float(p.rating),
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


@router.patch("/kyc")
def update_kyc(
    payload: KycUpdateRequest,
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER"])),
    db: Session = Depends(get_db),
):
    p = _get_or_create_partner(db, current_user)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    if p.kyc_status == "REJECTED":
        p.kyc_status = "PENDING"
    db.commit()
    return {"status": "kyc_updated", "kyc_status": p.kyc_status}


@router.patch("/online")
def toggle_online(
    payload: StatusToggleRequest,
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER"])),
    db: Session = Depends(get_db),
):
    p = _get_or_create_partner(db, current_user)
    if payload.is_online and p.kyc_status != "APPROVED":
        raise HTTPException(
            status_code=403,
            detail="KYC approval from Admin is required before going online",
        )
    p.is_online = payload.is_online
    db.commit()
    return {"is_online": p.is_online}


@router.post("/location")
async def push_location(
    payload: LocationUpdateRequest,
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER"])),
    db: Session = Depends(get_db),
):
    p = _get_or_create_partner(db, current_user)
    p.current_lat = Decimal(str(round(payload.lat, 6)))
    p.current_lng = Decimal(str(round(payload.lng, 6)))
    p.last_location_at = datetime.now(timezone.utc)

    db.add(
        DeliveryLocation(
            order_id=payload.order_id,
            partner_user_id=current_user.id,
            lat=p.current_lat,
            lng=p.current_lng,
            heading=payload.heading,
        )
    )
    db.commit()

    if payload.order_id:
        order = (
            db.query(Order)
            .filter(Order.id == payload.order_id, Order.delivery_partner_id == current_user.id)
            .first()
        )
        if order and order.status in {"DELIVERY_PARTNER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"}:
            await ws_manager.broadcast_order(
                order.id,
                {
                    "event": "GPS_UPDATE",
                    "order_id": order.id,
                    "lat": payload.lat,
                    "lng": payload.lng,
                    "heading": payload.heading,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                },
            )
    return {"status": "location_updated"}


@router.get("/orders/{order_id}/live-location")
def get_order_live_location(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    # Strict authorization: only order customer, assigned rider, or admin/support
    if current_user.role == "CUSTOMER" and order.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    if current_user.role == "DELIVERY_PARTNER" and order.delivery_partner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    if not order.delivery_partner_id or order.status not in {
        "DELIVERY_PARTNER_ASSIGNED",
        "PICKED_UP",
        "OUT_FOR_DELIVERY",
    }:
        return {"active": False, "location": None}

    p = db.query(DeliveryPartner).filter(DeliveryPartner.user_id == order.delivery_partner_id).first()
    rider_user = db.query(User).filter(User.id == order.delivery_partner_id).first()
    if not p or p.current_lat is None or p.current_lng is None:
        return {"active": False, "location": None}
    return {
        "active": True,
        "partner_name": rider_user.full_name if rider_user else "Delivery Partner",
        "vehicle_type": p.vehicle_type,
        "location": {
            "lat": float(p.current_lat),
            "lng": float(p.current_lng),
            "updated_at": p.last_location_at.isoformat() if p.last_location_at else None,
        },
    }


async def _offer_nearest_rider(db: Session, order: Order) -> Optional[DeliveryAssignment]:
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    excluded = {
        row[0]
        for row in db.query(DeliveryAssignment.partner_user_id)
        .filter(
            DeliveryAssignment.order_id == order.id,
            DeliveryAssignment.status.in_(["REJECTED", "OFFERED"]),
        )
        .all()
    }
    candidates = (
        db.query(DeliveryPartner)
        .filter(
            DeliveryPartner.kyc_status == "APPROVED",
            DeliveryPartner.is_online == True,
        )
        .all()
    )
    candidates = [c for c in candidates if c.user_id not in excluded]
    if not candidates:
        return None

    def dist_key(dp: DeliveryPartner) -> float:
        if rest and rest.lat and rest.lng and dp.current_lat and dp.current_lng:
            return haversine_km(float(rest.lat), float(rest.lng), float(dp.current_lat), float(dp.current_lng))
        return 999.0

    candidates.sort(key=dist_key)
    chosen = candidates[0]
    distance = dist_key(chosen)
    payout = q2(Decimal("35.00") + Decimal(str(order.tip_amount)))
    assignment = DeliveryAssignment(
        order_id=order.id,
        partner_user_id=chosen.user_id,
        status="OFFERED",
        distance_km=q2(distance) if distance < 999 else None,
        payout_amount=payout,
        expires_at=datetime.now(timezone.utc) + timedelta(seconds=60),
    )
    db.add(assignment)
    db.flush()
    await notify_user(
        db,
        chosen.user_id,
        f"New delivery offer: {order.order_number}",
        f"Earn ₹{float(payout):.0f} • Accept within 60s.",
        category="DELIVERY",
    )
    await ws_manager.broadcast_delivery(
        chosen.user_id,
        {
            "event": "DELIVERY_OFFER",
            "assignment_id": assignment.id,
            "order_id": order.id,
            "order_number": order.order_number,
            "payout_amount": float(payout),
        },
    )
    return assignment


@router.post("/assign/{order_id}")
async def assign_nearest_rider(
    order_id: str,
    current_user: User = Depends(require_roles(["RESTAURANT_OWNER", "SUPER_ADMIN", "SUPPORT"])),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if current_user.role == "RESTAURANT_OWNER":
        rest_check = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
        if not rest_check or rest_check.owner_id != current_user.id:
            raise HTTPException(status_code=403, detail="Not authorized for this restaurant's order")
    if order.delivery_partner_id:
        raise HTTPException(status_code=400, detail="Order already has an assigned delivery partner")
    assignment = await _offer_nearest_rider(db, order)
    if not assignment:
        raise HTTPException(status_code=404, detail="No approved online delivery partners available")
    db.commit()
    return {"assignment_id": assignment.id, "partner_user_id": assignment.partner_user_id, "status": assignment.status}


@router.get("/offers")
def list_my_offers(
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    offers = (
        db.query(DeliveryAssignment)
        .filter(
            DeliveryAssignment.partner_user_id == current_user.id,
            DeliveryAssignment.status == "OFFERED",
        )
        .all()
    )
    order_ids = {a.order_id for a in offers}
    order_map = {o.id: o for o in db.query(Order).filter(Order.id.in_(order_ids)).all()} if order_ids else {}
    rest_ids = {o.restaurant_id for o in order_map.values()}
    rest_map = {r.id: r for r in db.query(Restaurant).filter(Restaurant.id.in_(rest_ids)).all()} if rest_ids else {}
    out = []
    for a in offers:
        exp = ensure_utc(a.expires_at)
        if exp and exp < now:
            a.status = "EXPIRED"
            continue
        o = order_map.get(a.order_id)
        rest_obj = rest_map.get(o.restaurant_id) if o else None
        out.append(
            {
                "id": a.id,
                "order_id": a.order_id,
                "order_number": o.order_number if o else "",
                "restaurant_name": rest_obj.name if rest_obj else "",
                "restaurant_address": rest_obj.address if rest_obj else "",
                "delivery_address": o.delivery_address if o else "",
                "distance_km": float(a.distance_km) if a.distance_km is not None else None,
                "payout_amount": float(a.payout_amount),
                "expires_at": a.expires_at.isoformat(),
            }
        )
    db.commit()
    return out


@router.post("/offers/{assignment_id}/accept")
async def accept_offer(
    assignment_id: str,
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER"])),
    db: Session = Depends(get_db),
):
    assignment = (
        db.query(DeliveryAssignment)
        .filter(
            DeliveryAssignment.id == assignment_id,
            DeliveryAssignment.partner_user_id == current_user.id,
        )
        .first()
    )
    if not assignment or assignment.status != "OFFERED":
        raise HTTPException(status_code=404, detail="Offer not available")
    exp = ensure_utc(assignment.expires_at)
    if exp and exp < datetime.now(timezone.utc):
        assignment.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=400, detail="Delivery offer has expired")

    # Atomic conditional update prevents two delivery partners from claiming the same order
    result = db.execute(
        update(Order)
        .where(Order.id == assignment.order_id, Order.delivery_partner_id.is_(None))
        .values(
            delivery_partner_id=current_user.id,
            status="DELIVERY_PARTNER_ASSIGNED",
            updated_at=datetime.now(timezone.utc),
        )
    )
    if result.rowcount == 0:
        assignment.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=409, detail="Order already accepted by another partner")

    assignment.status = "ACCEPTED"
    assignment.responded_at = datetime.now(timezone.utc)
    order = db.query(Order).filter(Order.id == assignment.order_id).first()
    if order:
        record_order_history(
            db, order, "READY_FOR_PICKUP", "DELIVERY_PARTNER_ASSIGNED", actor=current_user, note="Offer accepted"
        )
        log_audit(db, current_user, "DELIVERY_ACCEPTED", "order", order.id)
        await notify_user(
            db,
            order.customer_id,
            f"Rider assigned to {order.order_number}",
            f"{current_user.full_name} is on the way to pick up your order.",
        )
    db.commit()
    if order:
        await ws_manager.broadcast_order(order.id, {"event": "STATUS_UPDATED", "order": {"id": order.id, "status": "DELIVERY_PARTNER_ASSIGNED"}})
        await ws_manager.broadcast_restaurant(order.restaurant_id, {"event": "STATUS_UPDATED", "order": {"id": order.id, "status": "DELIVERY_PARTNER_ASSIGNED"}})
        await ws_manager.broadcast_admin({"event": "STATUS_UPDATED", "order": {"id": order.id, "status": "DELIVERY_PARTNER_ASSIGNED"}})
    return {"status": "accepted", "order_id": assignment.order_id}


@router.post("/offers/{assignment_id}/reject")
async def reject_offer(
    assignment_id: str,
    current_user: User = Depends(require_roles(["DELIVERY_PARTNER"])),
    db: Session = Depends(get_db),
):
    assignment = (
        db.query(DeliveryAssignment)
        .filter(
            DeliveryAssignment.id == assignment_id,
            DeliveryAssignment.partner_user_id == current_user.id,
        )
        .first()
    )
    if not assignment or assignment.status != "OFFERED":
        raise HTTPException(status_code=404, detail="Offer not found")
    assignment.status = "REJECTED"
    assignment.responded_at = datetime.now(timezone.utc)
    order = db.query(Order).filter(Order.id == assignment.order_id).first()
    reassigned = None
    if order and not order.delivery_partner_id:
        next_offer = await _offer_nearest_rider(db, order)
        reassigned = next_offer.id if next_offer else None
    db.commit()
    return {"status": "rejected", "reassigned_offer_id": reassigned}

