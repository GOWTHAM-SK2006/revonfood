# Deploying REVON on Railway + Supabase

This repository is pre-configured to deploy **both** the FastAPI backend and React frontend on **Railway**, backed by **Supabase PostgreSQL**.

```text
React SPA (Railway: frontend/)
    │  VITE_API_URL → HTTPS / WSS
    ▼
FastAPI API (Railway: backend/)
    │  DATABASE_URL (Session Pooler, SSL)
    ▼
Supabase PostgreSQL
```

---

## 1. Set Up Supabase PostgreSQL

1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. Save the database password you create during setup.
3. Open **Connect** in your Supabase project header and select **Session pooler** (port `5432`).
   > **Important:** Use the **Session pooler** URI (`aws-0-<region>.pooler.supabase.com:5432`), not the direct `db.<ref>.supabase.co` URI. Railway runs on IPv4, and the Session Pooler provides an IPv4-compatible endpoint with full SQLAlchemy support.
4. Copy the connection string:
   ```text
   postgresql://postgres.<PROJECT_REF>:<YOUR_DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   *(If your password has special characters like `@`, `#`, or `:`, URL-encode them first.)*
5. **Tables:** The FastAPI backend automatically creates all tables and seeds demo data on first startup when `AUTO_SEED=true`.
   - If you prefer creating the schema manually in advance, run [supabase/schema.sql](supabase/schema.sql) in the **Supabase SQL Editor**.
   - After your first deploy, you can set `AUTO_SEED=false` if you want to skip the startup seed check.

---

## 2. Deploy the Backend Service on Railway

1. Push this repository to GitHub (the root `.gitignore` excludes `.env`, `revon.db`, and `node_modules`).
2. Create a new project in [Railway](https://railway.com/dashboard) → **Deploy from GitHub repo**.
3. Select this repo, then open **Settings → Source → Root Directory** and set:
   ```text
   backend
   ```
   Railway automatically detects [backend/railway.json](backend/railway.json) and builds with [backend/Dockerfile](backend/Dockerfile).
4. Open **Variables** and add:
   | Variable | Value |
   | --- | --- |
   | `ENVIRONMENT` | `production` |
   | `SECRET_KEY` | Strong random string (e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
   | `DATABASE_URL` | Your Supabase **Session pooler** URI (`?sslmode=require`) |
   | `CORS_ORIGINS` | `https://<your-frontend>.up.railway.app,http://localhost:5173` *(update after Step 3)* |
   | `AUTO_SEED` | `true` |
5. Open **Settings → Networking → Generate Domain** and copy the backend URL (e.g. `https://revon-api-production.up.railway.app`).
6. Verify health check: open `https://<your-backend>.up.railway.app/health` — it should return:
   ```json
   {"status":"healthy","database":"connected"}
   ```

---

## 3. Deploy the Frontend Service on Railway

1. Inside the **same Railway project**, click **+ New → GitHub Repo** and select this same repo again.
2. Open **Settings → Source → Root Directory** and set:
   ```text
   frontend
   ```
   Railway automatically detects [frontend/railway.json](frontend/railway.json) and builds the multi-stage React + Nginx container via [frontend/Dockerfile](frontend/Dockerfile).
3. Open **Variables** and add:
   | Variable | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://<your-backend>.up.railway.app` *(no trailing slash)* |
   > Because Vite embeds `VITE_API_URL` during `npm run build`, redeploy the frontend whenever you change this variable.
4. Open **Settings → Networking → Generate Domain** and copy the frontend URL (e.g. `https://revon-web-production.up.railway.app`).
5. Go back to the **backend** service → **Variables** → update `CORS_ORIGINS` to include your frontend URL (no trailing slash), then let it redeploy.

---

## 4. Verify Deployment

- Backend root: `https://<your-backend>.up.railway.app/` → returns `"status": "ok"`
- Backend docs: `https://<your-backend>.up.railway.app/docs`
- Backend health: `https://<your-backend>.up.railway.app/health` → `{"status":"healthy","database":"connected"}`
- Frontend health: `https://<your-frontend>.up.railway.app/health` → `ok`
- Frontend app: open `https://<your-frontend>.up.railway.app/` and confirm restaurants load from Supabase.

### Demo Accounts (seeded when `AUTO_SEED=true`, password: `revon123`)
- Customer: `customer@revon.app`
- Restaurant Owner: `restaurant@revon.app`
- Delivery Partner: `delivery@revon.app`
- Support Executive: `support@revon.app`
- Super Admin: `admin@revon.app`

---

## 5. Notes for Future Updates

- **Alembic Migrations:** `backend/alembic.ini` and `backend/alembic/env.py` are already wired to `settings.sqlalchemy_database_url` (run `alembic revision --autogenerate -m "..."` and `alembic upgrade head` inside `backend/`).
- **Local Development:** Without `DATABASE_URL` or `VITE_API_URL`, the backend keeps using local SQLite (`backend/revon.db`) and Vite proxies `/api` and `/ws` to `http://localhost:8000`.
- **URL Normalization:** The backend automatically converts `postgres://` to `postgresql://` and appends `sslmode=require` for Supabase hosts.
- **Nginx Dynamic Port:** `frontend/nginx.conf.template` uses `${PORT}` automatically so Railway's assigned port works with zero changes, including SPA route fallback and `/health`.

