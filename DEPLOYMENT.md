# Deploying REVON on Cloudflare (Workers + Static Assets + Containers) + Supabase

REVON deploys as **one public Cloudflare URL** powered by:
- **Cloudflare Workers** ([worker/src/index.ts](worker/src/index.ts)) — edge router & entry point.
- **Workers Static Assets** (`./frontend/dist`) — serves the React 18 SPA globally with SPA fallback (`not_found_handling: "single-page-application"`).
- **Cloudflare Containers** ([Dockerfile](Dockerfile), native Durable Object Container API) — runs the existing Python 3.12 + FastAPI modular monolith with `enableInternet: true` so it connects to Supabase PostgreSQL, Redis, Razorpay, and Maps APIs.
- **Cloudflare Workers Builds** — automatic Git-based build and deploy on push to `main`.

```text
GitHub Push (main)
       │
       ▼
Cloudflare Workers Builds (`npm run build` → `npm run deploy`)
       │
       ▼
Single Cloudflare URL (https://<worker>.workers.dev or custom domain)
  ├── / , /discover, /admin, /restaurant, /delivery, /assets/*  ──▶ Workers Static Assets (frontend/dist)
  ├── /api/*, /ws/*, /health, /docs, /redoc, /openapi.json      ──▶ Worker ──▶ RevonBackendContainer (DO)
                                                                                     │
                                                                                     ▼  TLS :5432 (sslmode=require)
                                                                            Supabase PostgreSQL (unchanged)
```

> **Important:** Do **not** delete your existing Railway project, service, variables, or deployment until the Cloudflare production deployment is live and all checks pass. See [Section 8](#8-post-verification-railway-cleanup-checklist).

---

## 1. Prerequisites

- Cloudflare account on the **Workers Paid plan** (required for Cloudflare Containers & Durable Objects).
- GitHub repo: `GOWTHAM-SK2006/revonfood`.
- Existing Supabase PostgreSQL project (do **not** create a new database). Use the **Session Pooler** host on port `5432`.
- Optional custom domain already on Cloudflare DNS.

---

## 2. Configure Cloudflare Secrets (Only 6 Required)

All non-secret production settings (`ENVIRONMENT=production`, `PORT=8000`, `AUTO_SEED=false`, `ALLOW_DEMO_LOGIN=false`, `CORS_ORIGINS=""`, `DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5`, `CONTAINER_INSTANCE_SIZE="basic"`, `CONTAINER_IDLE_TIMEOUT_MS="600000"`) are **already defined in [wrangler.jsonc](wrangler.jsonc)** under `"vars"` and sync automatically on every deploy. **Do not enter them manually in the Cloudflare Dashboard.**

> **Why the Create App wizard asks for many env vars:** Cloudflare's Create App wizard only inspects what is currently pushed on GitHub and does not automatically ingest `wrangler.jsonc` until this configuration is pushed. With `wrangler.jsonc` on `main`, `"secrets.required"` enforces **only these 6 secrets** — Wrangler will refuse to deploy until all 6 are set (preventing a broken container from going live).

Generate a strong `SECRET_KEY`:
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Add these secrets via **Cloudflare Dashboard → Workers & Pages → `revon` → Settings → Variables and Secrets → Add → Secret** (or with Wrangler CLI):

```bash
npx wrangler secret put PGHOST        # aws-1-eu-west-1.pooler.supabase.com
npx wrangler secret put PGPORT        # 5432
npx wrangler secret put PGDATABASE    # postgres
npx wrangler secret put PGUSER        # postgres.<PROJECT_REF>
npx wrangler secret put PGPASSWORD    # raw Supabase DB password (REVON URL-encodes @, :, etc. automatically)
npx wrangler secret put SECRET_KEY    # 48-byte random string
```

Optional integration secrets (only add when configured):
```bash
npx wrangler secret put REDIS_URL
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
npx wrangler secret put GOOGLE_MAPS_API_KEY
npx wrangler secret put MSG91_AUTH_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put FCM_SERVER_KEY
npx wrangler secret put CLOUDINARY_URL
npx wrangler secret put SENTRY_DSN
```

---

## 3. Connect GitHub via Cloudflare Workers Builds (Automatic Deploy)

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**.
2. Select repository **`GOWTHAM-SK2006/revonfood`**.
3. Configure:
   - **Worker name:** `revon` *(must match `"name"` in [wrangler.jsonc](wrangler.jsonc))*
   - **Production branch:** `main`
   - **Root directory:** `/`
   - **Build command:** `npm run build` *(runs `npm --prefix frontend ci && npm --prefix frontend run build`)*
   - **Deploy command:** `npm run deploy` *(runs pinned `wrangler deploy` from root `devDependencies`)*
     > **Important:** Use `npm run deploy` (NOT `wrangler versions upload`) on `main` so Cloudflare rebuilds and publishes the Docker container image alongside the Worker and Static Assets.
4. Click **Save and Deploy** (note: if the first build stops with `Missing required secret(s)`, add the 6 secrets from Section 2 under **Worker → Settings → Variables and Secrets → Secret**, then click **Retry build**). Every future push to `main` automatically builds the React frontend, builds the FastAPI Docker image, updates the Worker + Container, and routes everything through one public HTTPS URL.
   > **Never put a plain-text `var` in `wrangler.jsonc` with the same name as a Secret** — Wrangler treats `wrangler.jsonc` as the single source of truth and would overwrite/delete the secret.
5. *(Optional)* Attach a custom domain under **Worker → Settings → Domains & Routes**, then set `PUBLIC_APP_URL` in `wrangler.jsonc` `vars` (e.g., `"https://app.yourdomain.com"`).

### Important notes on Cloudflare Containers & DB pooling
- `RevonBackendContainer` uses a single named Durable Object instance (`idFromName("primary")`), preserving the modular monolith architecture and avoiding excessive Supabase connections.
- SQLAlchemy pool defaults are `DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5`, `pool_pre_ping=True`, `pool_recycle=300` (safe for Supabase Session Pooler on port `5432`).
- `CONTAINER_IDLE_TIMEOUT_MS` defaults to `600000` (10 minutes). Cold starts poll `http://container/health` until FastAPI is ready before forwarding requests.
- `enableInternet: true` is explicitly passed in `container.start(...)` because the native Durable Object Container API defaults it to `false`.
- **Single-origin security:** `CORS_ORIGINS` is explicitly forwarded as `""` in production so FastAPI does not mount `CORSMiddleware` or fall back to localhost dev origins.
- **Internal container isolation:** The FastAPI container port `8000` is only reachable through the Worker's Durable Object binding — no internal container URL is exposed publicly.

---

## 4. Database Migrations (Controlled Step — Never Per Container Boot)

`Dockerfile` intentionally does **not** run `alembic upgrade head` on container startup so instances never race on schema changes.

When you add a new Alembic migration, run it once from a trusted workstation (or controlled CI job) using the same 5 `PG*` variables:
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

## 5. Verify Production After Deploy

Replace `https://<your-worker-url>` with your live `*.workers.dev` or custom domain:

```bash
# 1. Health endpoint (must show postgresql & production)
curl -sS https://<your-worker-url>/health
# Expected: {"status":"healthy","database":"connected","database_backend":"postgresql","environment":"production",...}

# 2. Frontend SPA & client-side route refresh
curl -sS -o /dev/null -w "GET / -> %{http_code}\n" https://<your-worker-url>/
curl -sS -o /dev/null -w "GET /discover -> %{http_code}\n" https://<your-worker-url>/discover
curl -sS -o /dev/null -w "GET /admin -> %{http_code}\n" https://<your-worker-url>/admin

# 3. API endpoint
curl -sS -o /dev/null -w "GET /api/v1/home -> %{http_code}\n" https://<your-worker-url>/api/v1/home
```

Also verify manually in the browser:
- All 5 roles authenticate (`SUPER_ADMIN`, `SUPPORT`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`, `CUSTOMER`) and land on the right portal.
- Real-time WebSockets connect cleanly over `wss://<your-worker-url>/ws/...`.
- Cloudflare Workers observability logs (`Workers & Pages → revon → Observability`) show:
  - `Database selected: PostgreSQL (source=PG_ENV, host=aws-1-eu-west-1.pooler.supabase.com, port=5432, db=postgres, sslmode=require)`
  - `Database connectivity verified`
  - **Zero** usernames, passwords, or secret values printed.
- Confirm `AUTO_SEED=false` and `ALLOW_DEMO_LOGIN=false` in production.

---

## 6. Local Development & Tests

- **Backend** (SQLite `backend/revon.db` when `PG*` / `DATABASE_URL` are unset):
  ```powershell
  cd backend
  uvicorn app.main:app --reload
  ```
- **Frontend** (Vite proxies `/api` and `/ws` to `http://localhost:8000`):
  ```powershell
  cd frontend
  npm run dev
  ```
- **Full Worker + Container local test** (requires Docker running locally):
  ```bash
  cp .dev.vars.example .dev.vars   # fill local values (git-ignored)
  npm run build
  npx wrangler dev
  ```
- **Automated tests:**
  ```powershell
  # Backend tests (13 tests)
  cd backend; pytest -v
  # Worker typecheck + routing/env-isolation tests
  npm ci
  npm run check:worker
  npm run test:worker
  # Frontend build
  cd frontend; npm run build
  ```

---

## 7. Rollback

- **Quick code rollback:** Open **Cloudflare Dashboard → Workers & Pages → `revon` → Deployments** and roll back to a previous Worker deployment, **or** revert the commit on `main` so Workers Builds rebuilds both frontend assets and the container image together.
- **Note:** Because Containers ship an image alongside the Worker, rolling back via Git revert + Workers Builds guarantees frontend, Worker, and container image versions match cleanly.

---

## 8. Post-Verification Railway Cleanup Checklist

> Only execute these steps **after** Cloudflare production is live, HTTPS works, `/health` reports `"database_backend": "postgresql"`, and all logins/portals/WebSockets pass.

- [ ] Confirm zero webhook URLs (e.g., Razorpay webhooks) or DNS records still point to `*.up.railway.app`.
- [ ] Update Capacitor `server.url` (if used) to your Cloudflare URL.
- [ ] Export any Railway logs you want to keep.
- [ ] Pause the Railway service first and monitor Cloudflare for 24–48 hours.
- [ ] Rotate the Supabase DB password and update `PGPASSWORD` in Cloudflare Secrets (`npx wrangler secret put PGPASSWORD`).
- [ ] Delete the Railway service and project.
- [ ] Revoke unused Railway GitHub App repository permissions.
