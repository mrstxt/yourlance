from __future__ import annotations

from collections.abc import Generator

from fastapi import HTTPException, Request, status
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import settings


connect_args = {"check_same_thread": False} if settings.normalized_database_url.startswith("sqlite") else {}
engine_options: dict = {
    "pool_pre_ping": True,
    "connect_args": connect_args,
}
if settings.is_vercel:
    # Serverless instances should not retain idle database connections.
    engine_options["poolclass"] = NullPool

engine = create_engine(settings.normalized_database_url, **engine_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db(request: Request) -> Generator[Session, None, None]:
    if not getattr(request.app.state, "database_ready", False):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is unavailable. Check DATABASE_URL and deployment logs.",
        )

    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
