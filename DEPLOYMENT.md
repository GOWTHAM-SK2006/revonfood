# Deploying REVON on Railway + Supabase

This repository uses a **single root [Dockerfile](Dockerfile)** and **[railway.json](railway.json)** that build the React frontend and run the FastAPI backend together on **one Railway service**, connected to **Supabase PostgreSQL**.

Because both the frontend and backend share the same domain:
- No Root Directory configuration needed in Railway (defaults to `/`)
- No `VITE_API_URL` required
- No CORS issues (`/api/v1` and `/ws` run on the same origin)

```text
Single Railway Service (root Dockerfile)
 ├── React SPA (built from frontend/ -> /app/static)
 └── FastAPI API (/api/v1, /ws, /docs, /health)
            │
            │  DATABASE_URL (Session Pooler, SSL)
            ▼
     Supabase PostgreSQL
```

---

## 1. Set Up Supabase PostgreSQL

1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. Save the database password you create during setup.
3. Click **Connect** in your Supabase project header and choose **Session pooler** (port `5432`).
   > **Important:** Use the **Session pooler** URI (`aws-0-<region>.pooler.supabase.com:5432`), not the direct `db.<ref>.supabase.co` URI. Railway runs on IPv4, and the Session Pooler provides an IPv4-compatible endpoint with full SQLAlchemy support.
4. Copy the URI:
   ```text
   postgresql://postgres.<PROJECT_REF>:<YOUR_DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   *(URL-encode any special characters in the password like `@`, `#`, or `:`.)*
5. Tables are automatically created on first startup by FastAPI (and seeded if `AUTO_SEED=true`). You can also run [supabase/schema.sql](supabase/schema.sql) manually in the **Supabase SQL Editor** if you prefer.

---

## 2. Deploy on Railway (Single Service — Auto Deploy)

1. Go to [Railway](https://railway.com/dashboard) → **New Project → Deploy from GitHub repo**.
2. Select `GOWTHAM-SK2006/revonfood`.
   - Leave **Root Directory** blank (`/`).
   - Railway automatically detects [railway.json](railway.json) and builds the root [Dockerfile](Dockerfile) (React build + FastAPI runtime).
3. Open **Variables** and add:
   | Variable | Value |
   | --- | --- |
   | `ENVIRONMENT` | `production` |
   | `SECRET_KEY` | Strong random string (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
   | `DATABASE_URL` | Your Supabase **Session pooler** URI (`?sslmode=require`) |
   | `AUTO_SEED` | `true` *(optional: set `false` after first deploy)* |
4. Open **Settings → Networking → Generate Domain**.
5. Every push to `main` automatically rebuilds and redeploys **both frontend and backend** together.

---

## 3. Verify Deployment

- Web App: `https://<your-app>.up.railway.app/` → loads REVON UI
- SPA Route Refresh: `https://<your-app>.up.railway.app/discover` → loads REVON UI
- Health Check: `https://<your-app>.up.railway.app/health` → `{"status":"healthy","database":"connected"}`
- API Home: `https://<your-app>.up.railway.app/api/v1/home` → returns banners, categories, restaurants
- Swagger Docs: `https://<your-app>.up.railway.app/docs`

### Demo Accounts (seeded when `AUTO_SEED=true`, password: `revon123`)
- Customer: `customer@revon.app`
- Restaurant Owner: `restaurant@revon.app`
- Delivery Partner: `delivery@revon.app`
- Support Executive: `support@revon.app`
- Super Admin: `admin@revon.app`

---

## 4. Local Development

- **Backend** (uses SQLite `backend/revon.db` when `DATABASE_URL` is unset):
  ```powershell
  cd backend
  uvicorn app.main:app --reload
  ```
- **Frontend** (Vite proxies `/api` and `/ws` to `http://localhost:8000`):
  ```powershell
  cd frontend
  npm run dev
  ```
- **Alembic Migrations:** `backend/alembic.ini` and `backend/alembic/env.py` are wired to `DATABASE_URL` (`alembic upgrade head`).
