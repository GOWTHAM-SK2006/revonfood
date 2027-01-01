# REVON FastAPI Backend Container (Cloudflare Containers)
# Note: React frontend (frontend/dist) is built separately and served from Cloudflare Workers Static Assets.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

COPY backend/requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

# Run FastAPI as an unprivileged user
RUN groupadd --system revon \
    && useradd --system --gid revon --home-dir /app --shell /usr/sbin/nologin revon

COPY --chown=revon:revon backend/ ./
RUN mkdir -p /app/uploads && chown -R revon:revon /app/uploads

USER revon
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import os, urllib.request; p = os.getenv('PORT', '8000'); urllib.request.urlopen(f'http://127.0.0.1:{p}/health', timeout=4).read()" || exit 1

# Run Alembic migrations as a controlled deployment/admin step, NOT on every container boot.
# Use exec so uvicorn runs as PID 1 and handles SIGTERM gracefully.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*' --timeout-graceful-shutdown 25 --ws-ping-interval 25 --ws-ping-timeout 20"]
