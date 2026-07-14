from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import models  # noqa: F401
from app.api.routes import admin, analytics, auth, auth_user, calendar, demo, finance, leads, platform_admin, projects, telegram, telegram_profile
from app.core.config import settings
from app.core.security import require_admin, require_any_user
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


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Telegram-Bot-Api-Secret-Token"],
    )

    # Admin-only routes
    admin_protected = [Depends(require_admin)]
    app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
    app.include_router(demo.router, prefix="/api/demo", tags=["demo"])
    app.include_router(platform_admin.router, prefix="/api", tags=["platform-admin"], dependencies=admin_protected)
    app.include_router(admin.router, prefix="/api", tags=["admin"], dependencies=admin_protected)

    # CRM routes — admin OR user can access
    crm_protected = [Depends(require_any_user)]
    app.include_router(leads.router, prefix="/api/leads", tags=["leads"], dependencies=crm_protected)
    app.include_router(projects.router, prefix="/api/projects", tags=["projects"], dependencies=crm_protected)
    app.include_router(finance.router, prefix="/api/finance", tags=["finance"], dependencies=crm_protected)
    app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"], dependencies=crm_protected)
    app.include_router(calendar.router, prefix="/api/calendar", tags=["calendar"], dependencies=crm_protected)
    app.include_router(telegram.webhook_router, prefix="/api/telegram", tags=["telegram-webhook"])
    app.include_router(telegram.router, prefix="/api/telegram", tags=["telegram"], dependencies=crm_protected)
    app.include_router(telegram_profile.router, prefix="/api/telegram", tags=["telegram-profile"], dependencies=crm_protected)
    app.include_router(auth_user.router, prefix="/api/auth/user", tags=["auth-user"])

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
            "persistent_database": "configured" if settings.persistent_database_configured else "not_configured",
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


app = create_app()
