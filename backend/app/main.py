from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.ws import ws_manager
from app.seed import seed_database

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.AUTO_SEED:
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description=f"{settings.APP_TAGLINE} — Multi-Vendor Food Ordering & Delivery Platform API",
    version="1.0.0",
    lifespan=lifespan,
)

origins = settings.cors_origin_list
allow_all = "*" in origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all or not origins else origins,
    allow_credentials=False if allow_all or not origins else True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception:
        raise HTTPException(status_code=503, detail="Database unavailable")


@app.websocket("/ws/orders/{order_id}")
async def order_ws(websocket: WebSocket, order_id: str):
    await ws_manager.connect(order_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(order_id, websocket)


# Resolve built React SPA directory (Docker sets STATIC_DIR=/app/static)
_default_static = Path(__file__).resolve().parent.parent / "static"
static_dir = Path(settings.STATIC_DIR).resolve() if settings.STATIC_DIR else _default_static.resolve()
index_file = static_dir / "index.html"

if index_file.is_file():
    assets_dir = static_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/") or full_path == "ws" or full_path.startswith("ws/"):
            raise HTTPException(status_code=404, detail="Not found")
        if full_path:
            candidate = (static_dir / full_path).resolve()
            if candidate.is_relative_to(static_dir) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(index_file)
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
