"""Admin-only FastAPI app — alohida server (port 8002).

Bu fayl faqat admin panel uchun mo'ljallangan:
- Admin auth (login/me)
- Demo setup
- Admin panel CRUD (tariflar, adminlar, sozlamalar)
- Platform admin (bot xotirasi, foydalanuvchilar, statistika)
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import models  # noqa: F401
from app.crm.models import memory as crm_memory_models  # noqa: F401 — BotMemoryEntry, BotConversation, PlatformUser, DailyPlatformStats

from app.admin.routes import router as admin_router
from app.admin.platform import router as platform_admin_router
from app.api.routes import auth as admin_auth_router
from app.api.routes import demo as demo_router

from app.core.config import settings
from app.core.security import require_admin
from app.db.base import Base
from app.db.session import SessionLocal, engine

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.database_ready = False
    app.state.database_error = None

    if not settings.persistent_database_configured:
        app.state.database_error = "A hosted PostgreSQL DATABASE_URL is required on Vercel"
        logger.error(app.state.database_error)
    else:
        try:
            Base.metadata.create_all(bind=engine)
            app.state.database_ready = True
        except SQLAlchemyError:
            app.state.database_error = "Database initialization failed"
            logger.exception("Database initialization failed")

    yield
    engine.dispose()


def create_admin_app() -> FastAPI:
    app = FastAPI(
        title="Yourlance Admin Panel",
        version="0.2.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    # Admin himoyasi — barcha admin routerlarga avtomatik qo'shiladi
    admin_protected = [Depends(require_admin)]

    # Admin auth (login/me) — himoyasiz
    app.include_router(admin_auth_router.router, prefix="/api/auth", tags=["auth"])
    # Demo — himoyasiz
    app.include_router(demo_router.router, prefix="/api/demo", tags=["demo"])
    # Admin panel — himoyalangan
    app.include_router(
        platform_admin_router, prefix="/api",
        tags=["platform-admin"], dependencies=admin_protected,
    )
    app.include_router(
        admin_router, prefix="/api",
        tags=["admin"], dependencies=admin_protected,
    )

    @app.get("/health", tags=["system"])
    async def health() -> JSONResponse:
        database_status = "unavailable"
        if app.state.database_ready:
            try:
                with SessionLocal() as db:
                    db.execute(text("SELECT 1"))
                database_status = "ok"
            except SQLAlchemyError:
                logger.exception("Database health check failed")

        checks = {
            "database": database_status,
            "authentication": "configured" if settings.auth_configured else "not_configured",
            "persistent_database": (
                "configured" if settings.persistent_database_configured else "not_configured"
            ),
        }
        is_ready = all(
            [
                database_status == "ok",
                settings.auth_configured,
                settings.persistent_database_configured,
            ]
        )
        return JSONResponse(
            status_code=200 if is_ready else 503,
            content={"status": "ok" if is_ready else "degraded", "checks": checks},
        )

    return app


app = create_admin_app()
