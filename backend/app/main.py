from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import models  # noqa: F401

# New structured imports
from app.bot.routes.telegram import (
    router as telegram_router,
    webhook_router as telegram_webhook_router,
)
from app.bot.routes.telegram_profile import router as telegram_profile_router
from app.crm.routes.analytics import router as analytics_router
from app.crm.routes.calendar import router as calendar_router
from app.crm.routes.finance import router as finance_router
from app.crm.routes.leads import router as leads_router
from app.crm.routes.projects import router as projects_router

from app.api.routes import auth_user
from app.core.config import settings
from app.core.security import require_any_user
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


def create_crm_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name + " — CRM",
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

    # CRM routes — admin OR user can access
    crm_protected = [Depends(require_any_user)]
    app.include_router(leads_router, prefix="/api/leads", tags=["leads"], dependencies=crm_protected)
    app.include_router(projects_router, prefix="/api/projects", tags=["projects"], dependencies=crm_protected)
    app.include_router(finance_router, prefix="/api/finance", tags=["finance"], dependencies=crm_protected)
    app.include_router(analytics_router, prefix="/api/analytics", tags=["analytics"], dependencies=crm_protected)
    app.include_router(calendar_router, prefix="/api/calendar", tags=["calendar"], dependencies=crm_protected)

    # Telegram — webhook himoyasiz, qolgani himoyalangan
    app.include_router(telegram_webhook_router, prefix="/api/telegram", tags=["telegram-webhook"])
    app.include_router(telegram_router, prefix="/api/telegram", tags=["telegram"], dependencies=crm_protected)
    app.include_router(telegram_profile_router, prefix="/api/telegram", tags=["telegram-profile"], dependencies=crm_protected)

    # User auth (CRM user register/login/me)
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


app = create_crm_app()
