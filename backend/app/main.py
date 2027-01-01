from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.logging_config import RequestContextMiddleware, logger
from app.core.security import decode_token
from app.core.ws import ws_manager
from app.models.entities import Order, Restaurant, User
from app.seed import seed_database

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.validate_production_safety()
    logger.info(f"Database selected: {settings.database_backend_summary}")
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        logger.info("Database connectivity verified")
    except Exception:
        logger.exception("Database connectivity check failed")
        raise
    if settings.is_sqlite and not settings.is_production:
        Base.metadata.create_all(bind=engine)
    if settings.AUTO_SEED and not settings.is_production:
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
    await ws_manager.start()
    logger.info(f"REVON API started (env={settings.ENVIRONMENT})")
    yield
    logger.info("REVON API shutting down gracefully")
    await ws_manager.stop()
    engine.dispose()


class ImmutableAssetsStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        resp = await super().get_response(path, scope)
        if resp.status_code == 200:
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description=f"{settings.APP_TAGLINE} — Multi-Vendor Food Ordering & Delivery Platform API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(RequestContextMiddleware)

origins = settings.cors_origin_list
if not origins and not settings.is_production:
    origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
if origins and "*" not in origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
elif "*" in origins and not settings.is_production:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "status": "healthy",
            "database": "connected",
            "database_backend": settings.database_backend,
            "environment": settings.ENVIRONMENT,
            "redis_pubsub": ws_manager._redis is not None,
            "razorpay_configured": bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET),
        }
    except Exception:
        raise HTTPException(status_code=503, detail="Database unavailable")


def _authenticate_ws(token: Optional[str]) -> Optional[User]:
    if not token:
        return None
    payload = decode_token(token, expected_type="access")
    if not payload or not payload.get("sub"):
        return None
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == payload["sub"], User.is_active == True).first()
        return user
    finally:
        db.close()


@app.websocket("/ws/orders/{order_id}")
async def order_ws(websocket: WebSocket, order_id: str, token: Optional[str] = Query(default=None)):
    user = _authenticate_ws(token)
    if not user:
        await websocket.close(code=4401)
        return

    db = SessionLocal()
    try:
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            await websocket.close(code=4404)
            return
        rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
        authorized = (
            user.role in {"SUPER_ADMIN", "SUPPORT"}
            or order.customer_id == user.id
            or order.delivery_partner_id == user.id
            or (rest is not None and rest.owner_id == user.id)
        )
        if not authorized:
            await websocket.close(code=4403)
            return
    finally:
        db.close()

    channel = f"order:{order_id}"
    await ws_manager.connect(channel, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(channel, websocket)


@app.websocket("/ws/restaurant/{restaurant_id}")
async def restaurant_ws(websocket: WebSocket, restaurant_id: str, token: Optional[str] = Query(default=None)):
    user = _authenticate_ws(token)
    if not user:
        await websocket.close(code=4401)
        return
    db = SessionLocal()
    try:
        rest = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
        if not rest or (user.role != "SUPER_ADMIN" and rest.owner_id != user.id):
            await websocket.close(code=4403)
            return
    finally:
        db.close()

    channel = f"restaurant:{restaurant_id}"
    await ws_manager.connect(channel, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(channel, websocket)


@app.websocket("/ws/delivery")
async def delivery_ws(websocket: WebSocket, token: Optional[str] = Query(default=None)):
    user = _authenticate_ws(token)
    if not user or user.role not in {"DELIVERY_PARTNER", "SUPER_ADMIN"}:
        await websocket.close(code=4401)
        return
    channel = f"delivery:{user.id}"
    await ws_manager.connect(channel, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(channel, websocket)


@app.websocket("/ws/notifications")
async def notifications_ws(websocket: WebSocket, token: Optional[str] = Query(default=None)):
    user = _authenticate_ws(token)
    if not user:
        await websocket.close(code=4401)
        return
    channel = f"user:{user.id}"
    await ws_manager.connect(channel, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(channel, websocket)


@app.websocket("/ws/admin")
async def admin_ws(websocket: WebSocket, token: Optional[str] = Query(default=None)):
    user = _authenticate_ws(token)
    if not user or user.role not in {"SUPER_ADMIN", "SUPPORT"}:
        await websocket.close(code=4403)
        return
    channel = "admin:global"
    await ws_manager.connect(channel, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(channel, websocket)


# Resolve built React SPA directory (Docker sets STATIC_DIR=/app/static)
_default_static = Path(__file__).resolve().parent.parent / "static"
static_dir = Path(settings.STATIC_DIR).resolve() if settings.STATIC_DIR else _default_static.resolve()
index_file = static_dir / "index.html"

if index_file.is_file():
    assets_dir = static_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", ImmutableAssetsStaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/") or full_path == "ws" or full_path.startswith("ws/"):
            raise HTTPException(status_code=404, detail="Not found")
        if full_path:
            candidate = (static_dir / full_path).resolve()
            if candidate.is_relative_to(static_dir) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(index_file, headers={"Cache-Control": "no-cache"})
else:
    @app.get("/")
    def root():
        return {
            "brand": settings.APP_NAME,
            "tagline": settings.APP_TAGLINE,
            "environment": settings.ENVIRONMENT,
            "status": "ok",
            "docs": "/docs",
        }
