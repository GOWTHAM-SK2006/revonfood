import hashlib
import hmac
import math
from typing import Any, Optional

import httpx

from app.core.config import get_settings
from app.core.logging_config import logger

settings = get_settings()


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class RazorpayClient:
    """Real Razorpay REST client (test or live keys). Never simulates successful payments."""

    BASE_URL = "https://api.razorpay.com/v1"

    @property
    def is_configured(self) -> bool:
        return bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)

    @property
    def webhook_configured(self) -> bool:
        return bool(settings.RAZORPAY_WEBHOOK_SECRET)

    async def create_order(
        self,
        amount_paise: int,
        receipt: str,
        notes: Optional[dict[str, str]] = None,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError(
                "Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured."
            )
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.BASE_URL}/orders",
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
                json={
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": receipt[:40],
                    "notes": notes or {},
                },
            )
            resp.raise_for_status()
            return resp.json()

    async def create_refund(
        self,
        payment_id: str,
        amount_paise: int,
        notes: Optional[dict[str, str]] = None,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError(
                "Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured."
            )
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.BASE_URL}/payments/{payment_id}/refund",
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
                json={"amount": amount_paise, "notes": notes or {}},
            )
            resp.raise_for_status()
            return resp.json()

    @staticmethod
    def verify_payment_signature(
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
        secret: Optional[str] = None,
    ) -> bool:
        key_secret = secret if secret is not None else settings.RAZORPAY_KEY_SECRET
        if not key_secret:
            return False
        body = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
        expected = hmac.new(key_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, razorpay_signature)

    @staticmethod
    def verify_webhook_signature(
        raw_body: bytes,
        signature_header: str,
        secret: Optional[str] = None,
    ) -> bool:
        wh_secret = secret if secret is not None else settings.RAZORPAY_WEBHOOK_SECRET
        if not wh_secret or not signature_header:
            return False
        expected = hmac.new(wh_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature_header)


razorpay_client = RazorpayClient()


async def send_email_resend(to_email: str, subject: str, html: str) -> dict[str, Any]:
    if not settings.RESEND_API_KEY:
        logger.info(f"[EMAIL SKIPPED - RESEND_API_KEY unset] to={to_email} subject={subject}")
        return {"sent": False, "provider": "resend", "reason": "not_configured"}
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            json={
                "from": settings.EMAIL_FROM,
                "to": [to_email],
                "subject": subject,
                "html": html,
            },
        )
        ok = resp.status_code < 300
        if not ok:
            logger.warning(f"Resend email failed ({resp.status_code}): {resp.text}")
        return {"sent": ok, "provider": "resend", "status_code": resp.status_code}


async def send_sms_msg91(phone: str, message: str, otp: Optional[str] = None) -> dict[str, Any]:
    if not settings.MSG91_AUTH_KEY:
        logger.info(f"[SMS SKIPPED - MSG91_AUTH_KEY unset] to={phone} msg={message}")
        return {"sent": False, "provider": "msg91", "reason": "not_configured"}
    clean_phone = "".join(ch for ch in phone if ch.isdigit())
    if len(clean_phone) == 10:
        clean_phone = f"91{clean_phone}"
    async with httpx.AsyncClient(timeout=10.0) as client:
        if otp and settings.MSG91_OTP_TEMPLATE_ID:
            resp = await client.post(
                "https://control.msg91.com/api/v5/otp",
                headers={"authkey": settings.MSG91_AUTH_KEY},
                json={
                    "template_id": settings.MSG91_OTP_TEMPLATE_ID,
                    "mobile": clean_phone,
                    "otp": otp,
                },
            )
        else:
            resp = await client.post(
                "https://control.msg91.com/api/v5/flow/",
                headers={"authkey": settings.MSG91_AUTH_KEY},
                json={
                    "sender": settings.MSG91_SENDER_ID,
                    "mobiles": clean_phone,
                    "message": message,
                },
            )
        ok = resp.status_code < 300
        return {"sent": ok, "provider": "msg91", "status_code": resp.status_code}


async def send_fcm_push(tokens: list[str], title: str, body: str, data: Optional[dict] = None) -> dict[str, Any]:
    if not settings.FCM_SERVER_KEY or not tokens:
        return {"sent": False, "provider": "fcm", "reason": "not_configured_or_no_tokens"}
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            "https://fcm.googleapis.com/fcm/send",
            headers={"Authorization": f"key={settings.FCM_SERVER_KEY}"},
            json={
                "registration_ids": tokens,
                "notification": {"title": title, "body": body},
                "data": data or {},
            },
        )
        return {"sent": resp.status_code < 300, "provider": "fcm", "status_code": resp.status_code}

