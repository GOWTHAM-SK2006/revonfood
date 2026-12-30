from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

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

    # Database (SQLite locally; Supabase PostgreSQL Session Pooler in production)
    DATABASE_URL: str = "sqlite:///./revon.db"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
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

    @property
    def sqlalchemy_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://") :]
        if url.startswith("postgresql"):
            parts = urlsplit(url)
            host = (parts.hostname or "").lower()
            if "supabase.co" in host or "supabase.com" in host:
                params = dict(parse_qsl(parts.query))
                if "sslmode" not in params:
                    params["sslmode"] = "require"
                    url = urlunsplit(
                        (parts.scheme, parts.netloc, parts.path, urlencode(params), parts.fragment)
                    )
        return url

    @property
    def is_sqlite(self) -> bool:
        return self.sqlalchemy_database_url.startswith("sqlite")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def validate_production_safety(self) -> None:
        if not self.is_production:
            return
        if self.SECRET_KEY.strip() in _INSECURE_DEFAULT_SECRETS or len(self.SECRET_KEY.strip()) < 32:
            raise RuntimeError(
                "CRITICAL: SECRET_KEY must be set to a strong random value (>=32 chars) in production."
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
