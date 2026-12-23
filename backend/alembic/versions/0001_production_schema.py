"""Production readiness schema (additive & non-destructive).

Revision ID: 0001_production_schema
Revises:
Create Date: 2026-12-23
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.core.database import Base
from app.models import entities  # noqa: F401 - load all models on metadata

revision: str = "0001_production_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _column_type_sql(col: sa.Column, dialect) -> str:
    return col.type.compile(dialect=dialect)


def upgrade() -> None:
    """Safely create missing tables and add missing columns without dropping existing data."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. Create any tables that do not exist yet
    for table in Base.metadata.sorted_tables:
        if table.name not in existing_tables:
            table.create(bind=bind, checkfirst=True)

    # 2. Add any missing columns on pre-existing tables (e.g. upgrading from v0.1 12-table DB)
    dialect = bind.dialect
    for table in Base.metadata.sorted_tables:
        if table.name not in existing_tables:
            continue
        existing_cols = {c["name"] for c in inspector.get_columns(table.name)}
        for col in table.columns:
            if col.name in existing_cols:
                continue
            type_sql = _column_type_sql(col, dialect)
            default_sql = ""
            if col.name in {"is_email_verified", "is_phone_verified", "is_closed", "is_internal"}:
                default_sql = " DEFAULT FALSE" if dialect.name == "postgresql" else " DEFAULT 0"
            elif col.name in {"per_user_limit"}:
                default_sql = " DEFAULT 3"
            elif col.name in {"approval_status"}:
                default_sql = " DEFAULT 'APPROVED'"
            elif col.name in {"state"}:
                default_sql = " DEFAULT 'Tamil Nadu'"
            elif col.name in {"pincode"}:
                default_sql = " DEFAULT '600045'"
            elif col.name in {"channel"}:
                default_sql = " DEFAULT 'IN_APP'"
            elif col.name in {"category"}:
                default_sql = " DEFAULT 'ORDER'"
            elif col.name in {
                "packaging_fee",
                "tip_amount",
                "food_gst_amount",
                "service_gst_amount",
            }:
                default_sql = " DEFAULT 0.00"
            elif col.name == "delivery_otp":
                default_sql = " DEFAULT '0000'"
            nullable_sql = " NULL" if (col.nullable or default_sql == "") else " NOT NULL"
            # Avoid NOT NULL failure on existing rows when no default is defined
            if not col.nullable and not default_sql:
                nullable_sql = " NULL"
            bind.execute(
                sa.text(
                    f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {type_sql}{default_sql}{nullable_sql}'
                )
            )


def downgrade() -> None:
    # Non-destructive downgrade: intentionally no-op to protect production data.
    pass

