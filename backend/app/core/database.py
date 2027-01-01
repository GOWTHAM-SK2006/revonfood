from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import get_settings

settings = get_settings()

database_url = settings.sqlalchemy_database_url

if settings.is_sqlite:
    engine = create_engine(
        database_url,
        connect_args={"check_same_thread": False},
        future=True,
    )
else:
    # Tuned for PostgreSQL / Supabase Session & Transaction Pooler on AWS ECS Fargate
    engine = create_engine(
        database_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        pool_recycle=300,
        future=True,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
