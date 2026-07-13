from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import analytics, auth, finance, leads, projects, telegram
from app.core.config import settings
from app.db.base import Base
from app.db.session import engine
from app import models  # noqa: F401


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, version="0.1.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
    app.include_router(leads.router, prefix="/api/leads", tags=["leads"])
    app.include_router(projects.router, prefix="/api/projects", tags=["projects"])
    app.include_router(finance.router, prefix="/api/finance", tags=["finance"])
    app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"])
    app.include_router(telegram.router, prefix="/api/telegram", tags=["telegram"])

    @app.on_event("startup")
    def init_database() -> None:
        Base.metadata.create_all(bind=engine)

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
