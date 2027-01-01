# Deploying REVON on Cloudflare (Minimal Setup) + Supabase

REVON deploys as **one public Cloudflare URL**:
- **Cloudflare Workers** ([worker/src/index.ts](worker/src/index.ts)) — edge entry point and router.
- **Workers Static Assets** (`./frontend/dist`) — React 18 SPA with SPA route fallback.
- **Cloudflare Containers** ([Dockerfile](Dockerfile), native Durable Object Container API) — Python 3.12 + FastAPI backend with `enableInternet: true` for Supabase PostgreSQL over TLS (`port 5432`).
- **Cloudflare Workers Builds** — automatic deploy on every push to `main`.

> **Important:** Do **not** delete your existing Railway project until Cloudflare production is live and verified. See [Section 6](#6-post-verification-railway-cleanup-checklist).

---

## 1. Prerequisites

- Cloudflare account on the **Workers Paid plan** (required for Cloudflare Containers and SQLite-backed Durable Objects).
- GitHub repo: `GOWTHAM-SK2006/revonfood`.
- Existing Supabase PostgreSQL project (Session Pooler host on port `5432`).

---

## 2. Minimal Environment Variables

### Auto-configured in [wrangler.jsonc](wrangler.jsonc) — do NOT enter manually
| Variable | Value |
| --- | --- |
| `ENVIRONMENT` | `production` |
| `PORT` | `8000` |
| `AUTO_SEED` | `false` |
| `ALLOW_DEMO_LOGIN` | `false` |

All other defaults (same-origin mode with no CORS headers, auto-derived `PUBLIC_APP_URL`, `DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5`, container size `"basic"`, idle timeout `600000` ms) are handled automatically in source code.

### Enter ONLY these 6 Secrets in Cloudflare
Add them under **Workers & Pages → `revonfood` → Settings → Variables and Secrets → Add → Secret** (or with `npx wrangler secret put <NAME>`):

| Secret | Value |
| --- | --- |
| `PGHOST` | `aws-1-eu-west-1.pooler.supabase.com` |
| `PGPORT` | `5432` |
| `PGDATABASE` | `postgres` |
| `PGUSER` | `postgres.<PROJECT_REF>` |
| `PGPASSWORD` | Raw Supabase DB password *(auto URL-encoded by REVON)* |
| `SECRET_KEY` | Random 48-byte string (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) |

> **Never** store credentials in `wrangler.jsonc`, `Dockerfile`, or Git. Optional integrations (Razorpay, Redis, Google Maps, MSG91, Resend, FCM) stay gracefully disabled when unconfigured — you do not need to enter any of them to deploy.

---

## 3. Connect GitHub via Cloudflare Workers Builds

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git**.
2. Select **`GOWTHAM-SK2006/revonfood`**.
3. Use these exact settings:
   - **Worker name:** `revonfood`
   - **Production branch:** `main`
   - **Root directory:** `/`
   - **Build command:** `npm run build`
   - **Deploy command:** `npm run deploy`
4. Click **Save and Deploy**. If the first run stops reporting missing secrets, add the 6 Secrets from Section 2 and click **Retry build**.

---

## 4. Database Migrations (Controlled Step)

`Dockerfile` does **not** run `alembic upgrade head` on container boot so instances never race. Run migrations once when the schema changes:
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

## 5. Verify After Deploy

```bash
curl -sS https://<your-worker-url>/health
# Expected: {"status":"healthy","database":"connected","database_backend":"postgresql","environment":"production",...}

curl -sS -o /dev/null -w "GET / -> %{http_code}\n" https://<your-worker-url>/
curl -sS -o /dev/null -w "GET /discover -> %{http_code}\n" https://<your-worker-url>/discover
curl -sS -o /dev/null -w "GET /api/v1/home -> %{http_code}\n" https://<your-worker-url>/api/v1/home
```

Confirm all 5 roles (`SUPER_ADMIN`, `SUPPORT`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`, `CUSTOMER`) sign in cleanly and WebSockets connect over `wss://<your-worker-url>/ws/...`.

---

## 6. Post-Verification Railway Cleanup Checklist

Only after Cloudflare production passes all checks:
- [ ] Confirm zero webhooks or DNS records point to `*.up.railway.app`.
- [ ] Pause Railway for 24–48 hours while monitoring Cloudflare.
- [ ] Rotate the Supabase DB password and update `PGPASSWORD` in Cloudflare Secrets.
- [ ] Delete the Railway service/project and revoke unused GitHub App access.
