# Deploying REVON (Cloudflare Free Plan + Railway Backend + Supabase PostgreSQL)

100% **Cloudflare Workers Free Plan** compatible — **zero Containers, zero Durable Objects, zero Docker builds on Cloudflare, zero Cloudflare secrets**.

```text
Browser (Single Public URL: https://revonfood.<subdomain>.workers.dev)
  ├── / , /discover, /orders, /offers, /account, /admin/*, /restaurant/*, /delivery/*
  │     └──▶ Cloudflare Workers Static Assets (./frontend/dist — FREE plan)
  └── /api/*, /ws/*, /health, /docs, /redoc, /openapi.json
        └──▶ Cloudflare Worker Proxy (worker/src/index.ts — FREE plan)
               └──▶ Railway FastAPI Backend (https://revonfood-production.up.railway.app)
                      └──▶ Supabase PostgreSQL (PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD, SSL required)
```

---

## 1. Cloudflare Free Plan Setup (GitHub Auto-Deploy)

1. Open **Cloudflare Dashboard → Workers & Pages → `revonfood` → Settings → Builds**.
2. Confirm settings:
   - **Repository:** `GOWTHAM-SK2006/revonfood`
   - **Production branch:** `main`
   - **Root directory:** `/`
   - **Build command:** `npm run build` *(builds `frontend/dist`)*
   - **Deploy command:** `npx wrangler deploy` *(or `npm run deploy`)*
3. **Secrets required on Cloudflare:** **NONE (`0`)**.
   - [wrangler.jsonc](wrangler.jsonc) already sets `"BACKEND_ORIGIN": "https://revonfood-production.up.railway.app"`.
   - All database credentials (`PG*`) and `SECRET_KEY` remain strictly on **Railway** and never enter frontend code or Cloudflare.
4. Click **Retry build** (or push to `main`). No Workers Paid plan is needed.

---

## 2. Railway Backend Variables (Keep Existing Service)

Do **not** delete your Railway project or Supabase database. Ensure your Railway backend service has:

| Variable | Value |
| --- | --- |
| `PGHOST` | `aws-1-eu-west-1.pooler.supabase.com` |
| `PGPORT` | `5432` |
| `PGDATABASE` | `postgres` |
| `PGUSER` | `postgres.<PROJECT_REF>` |
| `PGPASSWORD` | Your Supabase DB password *(auto URL-encoded by REVON)* |
| `SECRET_KEY` | Random 48-byte string (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
| `ENVIRONMENT` | `production` |
| `AUTO_SEED` | `false` |
| `ALLOW_DEMO_LOGIN` | `false` |

> **If your Railway URL changes**, update `"BACKEND_ORIGIN"` in [wrangler.jsonc](wrangler.jsonc) and push to `main`.

---

## 3. WebSocket & Auth Notes

- Frontend ([frontend/src/lib/api.ts](frontend/src/lib/api.ts)) uses relative `/api/v1` and same-origin `wss://<cloudflare-host>/ws/...`.
- [worker/src/index.ts](worker/src/index.ts) forwards `Authorization`, `Cookie` (HttpOnly `revon_refresh`), `X-Forwarded-Proto`, `X-Forwarded-Host`, and `Upgrade: websocket` handshakes (`101 Switching Protocols`) transparently on the Free plan.
- Upstream `Location` redirects pointing to Railway are rewritten back to the Cloudflare origin while preserving `Set-Cookie` headers.

---

## 4. Database Migrations (Controlled Step)

Run Alembic manually when schema changes occur:
```powershell
cd backend
$env:PGHOST = "aws-1-eu-west-1.pooler.supabase.com"
$env:PGPORT = "5432"
$env:PGDATABASE = "postgres"
$env:PGUSER = "postgres.<PROJECT_REF>"
$env:PGPASSWORD = "<SUPABASE_DB_PASSWORD>"
alembic upgrade head
```

---

## 5. Verification Checklist

```bash
curl -sS https://<your-worker-url>/health
# Expected: {"status":"healthy","database":"connected","database_backend":"postgresql","environment":"production",...}

curl -sS -o /dev/null -w "GET / -> %{http_code}\n" https://<your-worker-url>/
curl -sS -o /dev/null -w "GET /discover -> %{http_code}\n" https://<your-worker-url>/discover
curl -sS -o /dev/null -w "GET /api/v1/home -> %{http_code}\n" https://<your-worker-url>/api/v1/home
```

Also verify in browser:
- All 5 roles (`SUPER_ADMIN`, `SUPPORT`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`, `CUSTOMER`) sign in cleanly and land on their portal.
- WebSockets connect over `wss://<your-worker-url>/ws/...`.

---

## 6. Local Development & Tests

```powershell
# Backend (SQLite locally when PG* unset)
cd backend; uvicorn app.main:app --reload

# Frontend (Vite proxies /api and /ws to localhost:8000)
cd frontend; npm run dev

# Full checks
npm run check:worker
npm run test:worker
npm run build
cd backend; pytest -v
```
