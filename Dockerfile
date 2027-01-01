# Stage 1: Build React + TypeScript + Vite frontend
FROM node:22-alpine AS frontend-build

WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
# Empty VITE_API_URL keeps frontend API and WebSocket calls on the same public origin (ALB)
ARG VITE_API_URL=""
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# Stage 2: FastAPI production runtime + static frontend SPA (AWS ECS Fargate)
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000 \
    STATIC_DIR=/app/static

WORKDIR /app

COPY backend/requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

# Run application as an unprivileged user
RUN groupadd --system revon \
    && useradd --system --gid revon --home-dir /app --shell /usr/sbin/nologin revon

COPY --chown=revon:revon backend/ ./
COPY --chown=revon:revon --from=frontend-build /build/frontend/dist ./static

RUN mkdir -p /app/uploads && chown -R revon:revon /app/uploads

USER revon
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import os, urllib.request; p = os.getenv('PORT', '8000'); urllib.request.urlopen(f'http://127.0.0.1:{p}/health', timeout=4).read()" || exit 1

# Run Alembic migrations as a controlled one-off ECS Fargate task in CI/CD, NOT on every web task.
# Use exec so uvicorn runs as PID 1 and handles SIGTERM gracefully behind ALB.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*' --timeout-graceful-shutdown 25 --ws-ping-interval 25 --ws-ping-timeout 20"]
