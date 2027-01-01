import hashlib
import hmac
import json
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Use an isolated temp SQLite database for tests so dev/prod data is never touched
for _pg_var in ("PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD", "PGSSLMODE"):
    os.environ.pop(_pg_var, None)
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["ENVIRONMENT"] = "development"
os.environ["AUTO_SEED"] = "true"
os.environ["RAZORPAY_WEBHOOK_SECRET"] = "test_wh_secret_123"
os.environ["RAZORPAY_KEY_SECRET"] = "test_key_secret_123"

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.providers import RazorpayClient  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import DeliveryPartner, FinancialLedger, Order, Payment, Restaurant, User  # noqa: E402
from app.seed import seed_database  # noqa: E402


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_database(db)
    db.close()
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str = "revon123") -> dict:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()


def _hdr(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_catalog(client: TestClient):
    assert client.get("/health").status_code == 200
    home = client.get("/api/v1/home")
    assert home.status_code == 200
    assert len(home.json()["top_restaurants"]) == 6
    assert client.get("/api/v1/legal").status_code == 200


def test_refresh_token_cannot_be_used_as_access_and_rotation_works(client: TestClient):
    session = _login(client, "customer@revon.app")
    refresh_token = session["refresh_token"]

    # Refresh token MUST NOT authenticate /auth/me
    bad = client.get("/api/v1/auth/me", headers=_hdr(refresh_token))
    assert bad.status_code == 401

    # Rotation issues new tokens and revokes old refresh token
    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert ref.status_code == 200
    new_refresh = ref.json()["refresh_token"]
    assert new_refresh != refresh_token

    reused = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert reused.status_code == 401

    # Logout revokes the active refresh token
    assert client.post("/api/v1/auth/logout", json={"refresh_token": new_refresh}).status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": new_refresh}).status_code == 401


def test_rbac_blocks_customer_from_admin_dashboard_and_other_users_orders(client: TestClient):
    cust = _login(client, "customer@revon.app")
    assert client.get("/api/v1/dashboard/summary", headers=_hdr(cust["access_token"])).status_code == 403

    # Register a second customer and verify IDOR protection on sample order
    r2 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Other User",
            "email": "other@revon.app",
            "password": "Password123!",
            "privacy_consent": True,
        },
    )
    assert r2.status_code == 201
    other_token = r2.json()["access_token"]

    admin = _login(client, "admin@revon.app")
    admin_orders = client.get("/api/v1/orders", headers=_hdr(admin["access_token"])).json()
    target_order_id = admin_orders[0]["id"]

    assert client.get(f"/api/v1/orders/{target_order_id}", headers=_hdr(other_token)).status_code == 403
    assert client.get("/api/v1/dashboard/summary", headers=_hdr(admin["access_token"])).status_code == 200


def test_order_validation_blocks_negative_qty_and_runs_full_lifecycle(client: TestClient):
    cust = _login(client, "customer@revon.app")
    owner = _login(client, "restaurant@revon.app")
    rider = _login(client, "delivery@revon.app")
    admin = _login(client, "admin@revon.app")

    rest = client.get("/api/v1/restaurants/the-curry-house").json()
    item = rest["menu_items"][0]

    # Negative quantity MUST be rejected
    bad_order = client.post(
        "/api/v1/orders",
        headers=_hdr(cust["access_token"]),
        json={
            "restaurant_id": rest["id"],
            "items": [{"menu_item_id": item["id"], "quantity": -2}],
            "delivery_address": "12 Test Road, Tambaram, Chennai",
            "contact_phone": "+91 98765 43210",
            "payment_method": "COD",
        },
    )
    assert bad_order.status_code == 422

    # Valid COD order with idempotency key
    payload = {
        "restaurant_id": rest["id"],
        "items": [{"menu_item_id": item["id"], "quantity": 2}],
        "delivery_address": "12 Test Road, Tambaram, Chennai",
        "contact_phone": "+91 98765 43210",
        "payment_method": "COD",
        "tip_amount": 20,
        "idempotency_key": "idem-lifecycle-001",
    }
    o1 = client.post("/api/v1/orders", headers=_hdr(cust["access_token"]), json=payload)
    assert o1.status_code == 201, o1.text
    o2 = client.post("/api/v1/orders", headers=_hdr(cust["access_token"]), json=payload)
    assert o2.json()["id"] == o1.json()["id"]  # Idempotent duplicate prevented!

    oid = o1.json()["id"]
    otp = o1.json()["delivery_otp"]
    assert o1.json()["payment_status"] == "PENDING"

    # Illegal jump PLACED -> DELIVERED MUST fail
    assert (
        client.patch(
            f"/api/v1/orders/{oid}/status",
            headers=_hdr(owner["access_token"]),
            json={"status": "DELIVERED"},
        ).status_code
        in {400, 403}
    )

    # Restaurant moves order cleanly through prep
    assert client.patch(f"/api/v1/orders/{oid}/status", headers=_hdr(owner["access_token"]), json={"status": "CONFIRMED"}).status_code == 200
    assert client.patch(f"/api/v1/orders/{oid}/status", headers=_hdr(owner["access_token"]), json={"status": "PREPARING"}).status_code == 200
    assert client.patch(f"/api/v1/orders/{oid}/status", headers=_hdr(owner["access_token"]), json={"status": "READY_FOR_PICKUP"}).status_code == 200

    # Auto-assign rider & accept
    assign = client.post(f"/api/v1/delivery/assign/{oid}", headers=_hdr(owner["access_token"]))
    assert assign.status_code == 200, assign.text
    aid = assign.json()["assignment_id"]
    assert client.post(f"/api/v1/delivery/offers/{aid}/accept", headers=_hdr(rider["access_token"])).status_code == 200

    # Rider pushes GPS & progresses delivery
    assert client.post("/api/v1/delivery/location", headers=_hdr(rider["access_token"]), json={"lat": 12.93, "lng": 80.13, "order_id": oid}).status_code == 200
    assert client.patch(f"/api/v1/orders/{oid}/status", headers=_hdr(rider["access_token"]), json={"status": "PICKED_UP"}).status_code == 200
    assert client.patch(f"/api/v1/orders/{oid}/status", headers=_hdr(rider["access_token"]), json={"status": "OUT_FOR_DELIVERY"}).status_code == 200

    # Wrong OTP MUST be blocked
    assert (
        client.patch(
            f"/api/v1/orders/{oid}/status",
            headers=_hdr(rider["access_token"]),
            json={"status": "DELIVERED", "delivery_otp": "0000" if otp != "0000" else "9999"},
        ).status_code
        == 400
    )

    # Correct OTP completes delivery and records ledger entries
    done = client.patch(
        f"/api/v1/orders/{oid}/status",
        headers=_hdr(rider["access_token"]),
        json={"status": "DELIVERED", "delivery_otp": otp},
    )
    assert done.status_code == 200
    ledger = client.get("/api/v1/admin/ledger", headers=_hdr(admin["access_token"])).json()
    assert any(l["order_id"] == oid and l["entry_type"] == "PLATFORM_COMMISSION" for l in ledger)

    # Customer can submit review and view GST invoice
    assert client.post("/api/v1/reviews", headers=_hdr(cust["access_token"]), json={"order_id": oid, "rating": 5, "comment": "Excellent!"}).status_code == 201
    inv = client.get(f"/api/v1/orders/{oid}/invoice", headers=_hdr(cust["access_token"]))
    assert inv.status_code == 200 and inv.json()["invoice_number"]


def test_razorpay_hmac_and_webhook_idempotency(client: TestClient):
    cust = _login(client, "customer@revon.app")
    rest = client.get("/api/v1/restaurants/the-curry-house").json()
    item = rest["menu_items"][0]

    # Online order starts as PENDING_PAYMENT (never PAID!)
    ord_resp = client.post(
        "/api/v1/orders",
        headers=_hdr(cust["access_token"]),
        json={
            "restaurant_id": rest["id"],
            "items": [{"menu_item_id": item["id"], "quantity": 1}],
            "delivery_address": "12 Test Road, Tambaram, Chennai",
            "contact_phone": "+91 98765 43210",
            "payment_method": "RAZORPAY",
        },
    )
    assert ord_resp.status_code == 201
    order_id = ord_resp.json()["id"]
    assert ord_resp.json()["status"] == "PENDING_PAYMENT"
    assert ord_resp.json()["payment_status"] == "PENDING"

    # Seed payment record simulating Razorpay order id
    db = SessionLocal()
    db.add(
        Payment(
            order_id=order_id,
            user_id=ord_resp.json()["customer_id"],
            provider="RAZORPAY",
            provider_order_id="order_test_001",
            amount=ord_resp.json()["total_amount"],
            status="CREATED",
        )
    )
    db.commit()
    db.close()

    # Signature mismatch fails cleanly
    assert not RazorpayClient.verify_payment_signature("order_test_001", "pay_1", "bad_sig", secret="test_key_secret_123")
    good_sig = hmac.new(b"test_key_secret_123", b"order_test_001|pay_1", hashlib.sha256).hexdigest()
    assert RazorpayClient.verify_payment_signature("order_test_001", "pay_1", good_sig, secret="test_key_secret_123")

    # Webhook verifies signature & ignores duplicate event_id
    body = json.dumps(
        {
            "event": "payment.captured",
            "payload": {"payment": {"entity": {"id": "pay_wh_001", "order_id": "order_test_001", "method": "upi"}}},
        }
    ).encode()
    wh_sig = hmac.new(b"test_wh_secret_123", body, hashlib.sha256).hexdigest()
    r_bad = client.post("/api/v1/payments/webhooks/razorpay", content=body, headers={"X-Razorpay-Signature": "wrong", "X-Razorpay-Event-Id": "evt_1"})
    assert r_bad.status_code == 400
    r_ok = client.post("/api/v1/payments/webhooks/razorpay", content=body, headers={"X-Razorpay-Signature": wh_sig, "X-Razorpay-Event-Id": "evt_1"})
    assert r_ok.status_code == 200 and r_ok.json()["status"] == "processed"
    r_dup = client.post("/api/v1/payments/webhooks/razorpay", content=body, headers={"X-Razorpay-Signature": wh_sig, "X-Razorpay-Event-Id": "evt_1"})
    assert r_dup.status_code == 200 and r_dup.json()["status"] == "duplicate_ignored"

    order_after = client.get(f"/api/v1/orders/{order_id}", headers=_hdr(cust["access_token"])).json()
    assert order_after["payment_status"] == "PAID" and order_after["status"] == "PLACED"


def test_websocket_requires_authentication(client: TestClient):
    cust = _login(client, "customer@revon.app")
    orders = client.get("/api/v1/orders", headers=_hdr(cust["access_token"])).json()
    oid = orders[0]["id"]

    # Unauthenticated WS must close with 4401
    with pytest.raises(Exception):
        with client.websocket_connect(f"/ws/orders/{oid}"):
            pass

    # Authenticated owner WS connects and answers heartbeat ping
    with client.websocket_connect(f"/ws/orders/{oid}?token={cust['access_token']}") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"

