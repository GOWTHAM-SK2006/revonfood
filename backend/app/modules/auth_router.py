from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.providers import send_email_resend, send_sms_msg91
from app.core.rate_limit import limit_requests
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_otp,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.entities import (
    Address,
    DeliveryPartner,
    DeviceToken,
    Order,
    OtpRecord,
    RefreshToken,
    User,
)
from app.modules.shared import ensure_utc, log_audit

settings = get_settings()
router = APIRouter(prefix="/auth", tags=["Auth & Account"])


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = "CUSTOMER"
    privacy_consent: bool = True


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: Optional[str] = None


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)
    dietary_preference: Optional[str] = Field(default=None, max_length=32)


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class OtpSendRequest(BaseModel):
    target: str = Field(..., min_length=5, max_length=255)
    purpose: str = "VERIFY_PHONE"  # VERIFY_PHONE | RESET_PASSWORD


class OtpVerifyRequest(BaseModel):
    target: str
    purpose: str = "VERIFY_PHONE"
    code: str = Field(..., min_length=4, max_length=8)
    new_password: Optional[str] = Field(default=None, min_length=8, max_length=128)


class DeviceTokenRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=500)
    platform: str = "WEB"


def _issue_session(db: Session, user: User, response: Response) -> dict:
    access = create_access_token(user.id, user.role)
    refresh, refresh_exp = create_refresh_token(user.id, user.role)
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(refresh),
            expires_at=refresh_exp,
        )
    )
    db.commit()
    response.set_cookie(
        key="revon_refresh",
        value=refresh,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": _serialize_user(user),
    }


def _serialize_user(u: User) -> dict:
    return {
        "id": u.id,
        "full_name": u.full_name,
        "email": u.email,
        "phone": u.phone,
        "role": u.role,
        "is_email_verified": u.is_email_verified,
        "is_phone_verified": u.is_phone_verified,
        "dietary_preference": u.dietary_preference,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


@router.get("/config")
def auth_config():
    return {
        "demo_login_enabled": settings.demo_login_enabled,
        "environment": settings.ENVIRONMENT,
        "razorpay_enabled": bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET),
        "razorpay_key_id": settings.RAZORPAY_KEY_ID if settings.RAZORPAY_KEY_ID else None,
        "maps_enabled": bool(settings.GOOGLE_MAPS_API_KEY),
    }


@router.post("/register", status_code=201, dependencies=[Depends(limit_requests("auth_register", 15, 60))])
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    if not payload.privacy_consent:
        raise HTTPException(status_code=400, detail="Privacy consent is required to register")
    email = payload.email.lower().strip()
    if db.query(User.id).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Never allow self-registration as SUPER_ADMIN or SUPPORT.
    # Restaurant owners / delivery partners still require Admin KYC approval before going live.
    allowed_self_roles = {"CUSTOMER", "RESTAURANT_OWNER", "DELIVERY_PARTNER"}
    role = payload.role if payload.role in allowed_self_roles else "CUSTOMER"

    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        role=role,
        privacy_consent_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()

    if role == "DELIVERY_PARTNER":
        db.add(DeliveryPartner(user_id=user.id, kyc_status="PENDING", is_online=False))

    log_audit(db, user, "USER_REGISTERED", "user", user.id, {"role": role})
    return _issue_session(db, user, response)


@router.post("/login", dependencies=[Depends(limit_requests("auth_login", 20, 60))])
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return _issue_session(db, user, response)


@router.post("/refresh", dependencies=[Depends(limit_requests("auth_refresh", 40, 60))])
def refresh_tokens(
    payload: RefreshRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    raw_token = payload.refresh_token or request.cookies.get("revon_refresh")
    if not raw_token:
        raise HTTPException(status_code=401, detail="Refresh token missing")

    decoded = decode_token(raw_token, expected_type="refresh")
    if not decoded or not decoded.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    token_hash = hash_token(raw_token)
    stored = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()
    now = datetime.now(timezone.utc)
    if not stored or stored.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Refresh token has been revoked")
    exp = ensure_utc(stored.expires_at)
    if exp and exp < now:
        raise HTTPException(status_code=401, detail="Refresh token expired")

    user = db.query(User).filter(User.id == decoded["sub"]).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")

    # Rotate refresh token (revoke old token, link replacement)
    new_access = create_access_token(user.id, user.role)
    new_refresh, new_exp = create_refresh_token(user.id, user.role)
    new_hash = hash_token(new_refresh)
    stored.revoked_at = now
    stored.replaced_by_hash = new_hash
    db.add(RefreshToken(user_id=user.id, token_hash=new_hash, expires_at=new_exp))
    db.commit()

    response.set_cookie(
        key="revon_refresh",
        value=new_refresh,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )
    return {
        "access_token": new_access,
        "refresh_token": new_refresh,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": _serialize_user(user),
    }


@router.post("/logout")
def logout(
    payload: RefreshRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    raw_token = payload.refresh_token or request.cookies.get("revon_refresh")
    if raw_token:
        stored = db.query(RefreshToken).filter(RefreshToken.token_hash == hash_token(raw_token)).first()
        if stored and stored.revoked_at is None:
            stored.revoked_at = datetime.now(timezone.utc)
            db.commit()
    response.delete_cookie("revon_refresh")
    return {"status": "logged_out"}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.patch("/me")
def update_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()
    if payload.dietary_preference is not None:
        current_user.dietary_preference = payload.dietary_preference.strip()
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.password_hash = hash_password(payload.new_password)
    # Revoke all active refresh tokens on password change
    db.query(RefreshToken).filter(
        RefreshToken.user_id == current_user.id, RefreshToken.revoked_at.is_(None)
    ).update({"revoked_at": datetime.now(timezone.utc)})
    log_audit(db, current_user, "PASSWORD_CHANGED", "user", current_user.id)
    db.commit()
    return {"status": "password_updated"}


@router.post("/otp/send", dependencies=[Depends(limit_requests("otp_send", 5, 60))])
async def send_otp(payload: OtpSendRequest, db: Session = Depends(get_db)):
    if payload.purpose not in {"VERIFY_PHONE", "RESET_PASSWORD"}:
        raise HTTPException(status_code=400, detail="Invalid OTP purpose")
    target = payload.target.strip().lower()
    code = generate_otp(6)
    rec = OtpRecord(
        target=target,
        purpose=payload.purpose,
        code_hash=hash_token(code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db.add(rec)
    db.commit()

    if "@" in target:
        delivery = await send_email_resend(
            target, "Your REVON Verification Code", f"<p>Your OTP is <strong>{code}</strong>. Valid for 10 minutes.</p>"
        )
    else:
        delivery = await send_sms_msg91(target, f"Your REVON OTP is {code}", otp=code)
    result = {"status": "otp_sent", "delivery": delivery}
    # Never expose OTP in production responses
    if not settings.is_production and not delivery.get("sent"):
        result["dev_note"] = "External SMS/Email provider not configured; set MSG91_AUTH_KEY or RESEND_API_KEY."
    return result


@router.post("/otp/verify", dependencies=[Depends(limit_requests("otp_verify", 10, 60))])
def verify_otp(payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    target = payload.target.strip().lower()
    rec = (
        db.query(OtpRecord)
        .filter(
            OtpRecord.target == target,
            OtpRecord.purpose == payload.purpose,
            OtpRecord.consumed_at.is_(None),
        )
        .order_by(OtpRecord.created_at.desc())
        .first()
    )
    now = datetime.now(timezone.utc)
    exp = ensure_utc(rec.expires_at) if rec else None
    if not rec or not exp or exp < now or rec.attempts >= 5:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    rec.attempts += 1
    if rec.code_hash != hash_token(payload.code.strip()):
        db.commit()
        raise HTTPException(status_code=400, detail="Incorrect OTP code")
    rec.consumed_at = now

    if payload.purpose == "VERIFY_PHONE":
        user = db.query(User).filter(User.phone == payload.target.strip()).first()
        if user:
            user.is_phone_verified = True
    elif payload.purpose == "RESET_PASSWORD":
        if not payload.new_password:
            raise HTTPException(status_code=400, detail="new_password is required for reset")
        user = db.query(User).filter(User.email == target).first()
        if user:
            user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"status": "verified"}


@router.post("/device-token")
def register_device_token(
    payload: DeviceTokenRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.query(DeviceToken).filter(DeviceToken.token == payload.token).first()
    if existing:
        existing.user_id = current_user.id
        existing.platform = payload.platform.upper()
    else:
        db.add(DeviceToken(user_id=current_user.id, token=payload.token, platform=payload.platform.upper()))
    db.commit()
    return {"status": "registered"}


@router.get("/privacy/export")
def export_my_data(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """DPDP Act 2023 data portability export for the authenticated user."""
    addresses = db.query(Address).filter(Address.user_id == current_user.id).all()
    orders = db.query(Order).filter(Order.customer_id == current_user.id).all()
    return {
        "user": _serialize_user(current_user),
        "addresses": [
            {"label": a.label, "line1": a.line1, "area": a.area, "city": a.city, "pincode": a.pincode}
            for a in addresses
        ],
        "orders_count": len(orders),
        "order_numbers": [o.order_number for o in orders],
    }


@router.delete("/privacy/delete-account")
def delete_my_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """DPDP Act 2023 erasure request (anonymizes PII while preserving statutory order/tax ledger)."""
    current_user.full_name = "Deleted User"
    current_user.email = f"deleted-{current_user.id}@revon.local"
    current_user.phone = None
    current_user.is_active = False
    current_user.deleted_at = datetime.now(timezone.utc)
    db.query(Address).filter(Address.user_id == current_user.id).delete()
    db.query(DeviceToken).filter(DeviceToken.user_id == current_user.id).delete()
    db.query(RefreshToken).filter(RefreshToken.user_id == current_user.id).update(
        {"revoked_at": datetime.now(timezone.utc)}
    )
    log_audit(db, current_user, "ACCOUNT_ERASED", "user", current_user.id)
    db.commit()
    return {"status": "account_deactivated_and_anonymized"}

