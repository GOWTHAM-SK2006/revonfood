from functools import lru_cache
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit

from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_DEFAULT_SECRETS = {
    "revon-dev-secret-key-change-in-production-2026",
    "replace-with-a-strong-random-secret-key",
    "changeme",
    "secret",
    "",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "REVON"
    APP_TAGLINE: str = "Food. Delivery. Connected."
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"  # development | staging | production
    SECRET_KEY: str = "revon-dev-secret-key-change-in-production-2026"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    ALGORITHM: str = "HS256"

    # Database: 5 PG* variables take priority (Cloudflare Secrets -> Supabase Session Pooler).
    # DATABASE_URL is supported as an alternative; SQLite is allowed only in non-production.
    DATABASE_URL: str = ""
    PGDATABASE: str = ""
    PGHOST: str = ""
    PGPASSWORD: str = ""
    PGPORT: str = ""
    PGUSER: str = ""
    PGSSLMODE: str = ""
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    PUBLIC_APP_URL: str = ""
    # Empty by default for single-origin production; local dev uses localhost:5173 automatically in main.py.
    CORS_ORIGINS: str = ""
    AUTO_SEED: bool = False
    ALLOW_DEMO_LOGIN: bool = False
    STATIC_DIR: str = ""

    # Redis (Pub/Sub for multi-instance WebSockets, caching, distributed rate limiting)
    REDIS_URL: str = ""

    # Razorpay Payment Gateway (use test keys rzp_test_... first; never commit real secrets)
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""

    # External Providers (all optional in dev; fail explicitly or log stubbed delivery when unset)
    GOOGLE_MAPS_API_KEY: str = ""
    MSG91_AUTH_KEY: str = ""
    MSG91_SENDER_ID: str = "REVONF"
    MSG91_OTP_TEMPLATE_ID: str = ""
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "REVON <no-reply@revon.app>"
    FCM_SERVER_KEY: str = ""
    CLOUDINARY_URL: str = ""
    S3_BUCKET: str = ""
    S3_REGION: str = "ap-south-1"
    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_MB: int = 5
    SENTRY_DSN: str = ""

    # India-specific Fee & Tax Configuration (verify exact GST 9(5) / TDS 194-O treatment with CA)
    PLATFORM_FEE: float = 12.00
    FOOD_GST_RATE: float = 0.05  # 5% GST on restaurant services (split 2.5% CGST + 2.5% SGST intra-state)
    SERVICE_GST_RATE: float = 0.18  # 18% GST on delivery/platform fee (configurable)
    TCS_RATE: float = 0.005  # Section 52 TCS placeholder (verify current rate with CA)
    TDS_RATE: float = 0.001  # Section 194-O TDS placeholder (0.1% for verified PAN; verify with CA)
    DEFAULT_DELIVERY_FEE: float = 29.00
    DEFAULT_COMMISSION_RATE: float = 18.00
    COD_MAX_AMOUNT: float = 1500.00
    MAX_ITEM_QUANTITY: int = 50
    GRIEVANCE_OFFICER_NAME: str = "Grievance Officer, REVON Foods Pvt. Ltd."
    GRIEVANCE_OFFICER_EMAIL: str = "grievance@revon.app"
    GRIEVANCE_OFFICER_PHONE: str = "+91 44 0000 0000"
    COMPANY_GSTIN: str = "PENDING-REGISTRATION"
    COMPANY_LEGAL_NAME: str = "REVON Foods Private Limited"
    COMPANY_ADDRESS: str = "Chennai, Tamil Nadu, India"

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() == "production"

    @property
    def demo_login_enabled(self) -> bool:
        return (not self.is_production) and self.ALLOW_DEMO_LOGIN

    def _resolve_database_info(self) -> tuple[str, str, dict[str, str]]:
        pg_values = {
            "PGHOST": self.PGHOST.strip(),
            "PGPORT": self.PGPORT.strip(),
            "PGDATABASE": self.PGDATABASE.strip(),
            "PGUSER": self.PGUSER.strip(),
            "PGPASSWORD": self.PGPASSWORD,
        }
        present_pg = [name for name, val in pg_values.items() if val != ""]

        if len(present_pg) == 5:
            host = pg_values["PGHOST"]
            try:
                port = int(pg_values["PGPORT"])
            except ValueError as exc:
                raise RuntimeError(
                    "Invalid PGPORT value: must be an integer between 1 and 65535."
                ) from exc
            if not (1 <= port <= 65535):
                raise RuntimeError(
                    "Invalid PGPORT value: must be an integer between 1 and 65535."
                )

            host_lower = host.lower()
            host_uri = f"[{host}]" if ":" in host and not (host.startswith("[") and host.endswith("]")) else host
            user_enc = quote(pg_values["PGUSER"], safe="")
            pass_enc = quote(pg_values["PGPASSWORD"], safe="")
            db_enc = quote(pg_values["PGDATABASE"], safe="")

            sslmode = self.PGSSLMODE.strip()
            if not sslmode and (
                "supabase.co" in host_lower
                or "supabase.com" in host_lower
                or host_lower not in {"localhost", "127.0.0.1", "::1"}
            ):
                sslmode = "require"

            query = f"?sslmode={quote(sslmode, safe='')}" if sslmode else ""
            url = f"postgresql://{user_enc}:{pass_enc}@{host_uri}:{port}/{db_enc}{query}"
            return (
                url,
                "PG_ENV",
                {
                    "backend": "postgresql",
                    "host": host,
                    "port": str(port),
                    "database": pg_values["PGDATABASE"],
                    "sslmode": sslmode or "default",
                },
            )

        raw_url = self.DATABASE_URL.strip()
        if present_pg and not raw_url:
            missing = [name for name, val in pg_values.items() if val == ""]
            raise RuntimeError(
                f"Incomplete PostgreSQL configuration. Missing environment variable(s): {', '.join(missing)}."
            )

        if raw_url:
            url = raw_url
            if url.startswith("postgres://"):
                url = "postgresql://" + url[len("postgres://") :]
            parts = urlsplit(url)
            scheme = parts.scheme.lower()
            if scheme.startswith("sqlite"):
                if self.is_production:
                    raise RuntimeError(
                        "CRITICAL: SQLite is not permitted in production. "
                        "Configure PGHOST, PGPORT, PGDATABASE, PGUSER, and PGPASSWORD (or a PostgreSQL DATABASE_URL)."
                    )
                return url, "DATABASE_URL", {"backend": "sqlite"}
            if scheme.startswith("postgresql"):
                host_lower = (parts.hostname or "").lower()
                params = dict(parse_qsl(parts.query))
                if ("supabase.co" in host_lower or "supabase.com" in host_lower) and "sslmode" not in params:
                    params["sslmode"] = "require"
                    url = urlunsplit(
                        (parts.scheme, parts.netloc, parts.path, urlencode(params), parts.fragment)
                    )
                return (
                    url,
                    "DATABASE_URL",
                    {
                        "backend": "postgresql",
                        "host": parts.hostname or "",
                        "port": str(parts.port or 5432),
                        "database": parts.path.lstrip("/"),
                        "sslmode": params.get("sslmode", "default"),
                    },
                )
            return url, "DATABASE_URL", {"backend": scheme}

        if self.is_production:
            raise RuntimeError(
                "CRITICAL: Database configuration is missing in production. "
                "Set PGHOST, PGPORT, PGDATABASE, PGUSER, and PGPASSWORD (or DATABASE_URL)."
            )
        return "sqlite:///./revon.db", "SQLITE_DEV_DEFAULT", {"backend": "sqlite"}

    @property
    def sqlalchemy_database_url(self) -> str:
        return self._resolve_database_info()[0]

    @property
    def database_backend(self) -> str:
        return self._resolve_database_info()[2].get("backend", "unknown")

    @property
    def database_backend_summary(self) -> str:
        _, source, meta = self._resolve_database_info()
        backend = meta.get("backend", "unknown")
        if backend == "postgresql":
            return (
                f"PostgreSQL (source={source}, host={meta.get('host', '')}, "
                f"port={meta.get('port', '')}, db={meta.get('database', '')}, "
                f"sslmode={meta.get('sslmode', 'default')})"
            )
        if backend == "sqlite":
            return f"SQLite (source={source})"
        return f"{backend} (source={source})"

    @property
    def is_sqlite(self) -> bool:
        return self.database_backend == "sqlite"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def validate_production_safety(self) -> None:
        if not self.is_production:
            return
        self._resolve_database_info()
        if self.SECRET_KEY.strip() in _INSECURE_DEFAULT_SECRETS or len(self.SECRET_KEY.strip()) < 32:
            raise RuntimeError(
                "CRITICAL: SECRET_KEY must be set to a strong random value (>=32 chars) in production."
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
