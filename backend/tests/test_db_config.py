from configparser import ConfigParser
from urllib.parse import parse_qs, urlsplit

import pytest

from app.core.config import Settings


def _make_settings(**kwargs) -> Settings:
    return Settings(_env_file=None, **kwargs)


@pytest.fixture(autouse=True)
def _clean_db_env(monkeypatch):
    for var in (
        "DATABASE_URL",
        "PGHOST",
        "PGPORT",
        "PGDATABASE",
        "PGUSER",
        "PGPASSWORD",
        "PGSSLMODE",
    ):
        monkeypatch.delenv(var, raising=False)


def test_pg_vars_build_encoded_supabase_url_and_hide_secrets():
    s = _make_settings(
        ENVIRONMENT="production",
        SECRET_KEY="a" * 40,
        PGHOST="aws-1-eu-west-1.pooler.supabase.com",
        PGPORT="5432",
        PGDATABASE="postgres",
        PGUSER="postgres.wlnhyhikwfqsieqnmttr",
        PGPASSWORD="p@ss:word/with#special%chars",
    )
    url = s.sqlalchemy_database_url
    parts = urlsplit(url)
    assert parts.scheme == "postgresql"
    assert parts.hostname == "aws-1-eu-west-1.pooler.supabase.com"
    assert parts.port == 5432
    assert parts.path == "/postgres"
    assert parts.username == "postgres.wlnhyhikwfqsieqnmttr"
    assert parts.password == "p%40ss%3Aword%2Fwith%23special%25chars"
    assert parse_qs(parts.query)["sslmode"] == ["require"]
    assert s.database_backend == "postgresql"
    assert s.is_sqlite is False

    summary = s.database_backend_summary
    assert "PostgreSQL" in summary
    assert "aws-1-eu-west-1.pooler.supabase.com" in summary
    assert "sslmode=require" in summary
    assert "p@ss" not in summary
    assert "p%40ss" not in summary
    assert "postgres.wlnhyhikwfqsieqnmttr" not in summary

    # Alembic ConfigParser interpolation round-trip preserves percent-encoding
    cp = ConfigParser()
    cp.add_section("alembic")
    cp.set("alembic", "sqlalchemy.url", url.replace("%", "%%"))
    assert cp.get("alembic", "sqlalchemy.url") == url

    s.validate_production_safety()


def test_pg_vars_take_priority_over_database_url():
    s = _make_settings(
        ENVIRONMENT="development",
        DATABASE_URL="sqlite:///./should_be_ignored.db",
        PGHOST="aws-1-eu-west-1.pooler.supabase.com",
        PGPORT="5432",
        PGDATABASE="postgres",
        PGUSER="postgres.demo",
        PGPASSWORD="secret@password",
    )
    assert s.database_backend == "postgresql"
    assert s.sqlalchemy_database_url.startswith("postgresql://")
    assert "PG_ENV" in s.database_backend_summary


def test_partial_pg_vars_fail_clearly_without_leaking_values():
    s = _make_settings(
        ENVIRONMENT="production",
        PGHOST="aws-1-eu-west-1.pooler.supabase.com",
        PGUSER="postgres.demo",
        PGPASSWORD="super-secret-value",
    )
    with pytest.raises(RuntimeError) as exc:
        _ = s.sqlalchemy_database_url
    msg = str(exc.value)
    assert "PGPORT" in msg
    assert "PGDATABASE" in msg
    assert "super-secret-value" not in msg
    assert "postgres.demo" not in msg


def test_invalid_pg_port_fails():
    s = _make_settings(
        PGHOST="aws-1-eu-west-1.pooler.supabase.com",
        PGPORT="not-a-port",
        PGDATABASE="postgres",
        PGUSER="postgres.demo",
        PGPASSWORD="secret",
    )
    with pytest.raises(RuntimeError, match="PGPORT"):
        _ = s.sqlalchemy_database_url


def test_production_rejects_missing_database_config():
    s = _make_settings(ENVIRONMENT="production", SECRET_KEY="a" * 40)
    with pytest.raises(RuntimeError, match="missing in production"):
        s.validate_production_safety()


def test_production_rejects_sqlite_database_url():
    s = _make_settings(
        ENVIRONMENT="production",
        SECRET_KEY="a" * 40,
        DATABASE_URL="sqlite:///./revon.db",
    )
    with pytest.raises(RuntimeError, match="SQLite is not permitted in production"):
        _ = s.sqlalchemy_database_url


def test_development_preserves_sqlite_default():
    s = _make_settings(ENVIRONMENT="development")
    assert s.database_backend == "sqlite"
    assert s.is_sqlite is True
    assert s.sqlalchemy_database_url == "sqlite:///./revon.db"
    assert "SQLite" in s.database_backend_summary
