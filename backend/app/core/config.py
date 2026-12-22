from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "REVON"
    APP_TAGLINE: str = "Food. Delivery. Connected."
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "revon-dev-secret-key-change-in-production-2026"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    ALGORITHM: str = "HS256"

    # Defaults to local SQLite for instant setup; set Supabase PostgreSQL URI in production
    DATABASE_URL: str = "sqlite:///./revon.db"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    AUTO_SEED: bool = True
    # Optional path to built React frontend dist folder (set to /app/static in Docker)
    STATIC_DIR: str = ""

    # Fees & Taxes (calculated strictly on backend)
    PLATFORM_FEE: float = 12.00
    TAX_RATE: float = 0.05  # 5% GST
    DEFAULT_DELIVERY_FEE: float = 29.00

    @property
    def sqlalchemy_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://") :]

        # Supabase requires TLS; append sslmode=require if not already set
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


@lru_cache
def get_settings() -> Settings:
    return Settings()
