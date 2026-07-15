from __future__ import annotations

import os
from functools import cached_property

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_SECRET_KEY = "dev-secret-change-before-production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Freelancer CRM"
    app_env: str = "local"
    secret_key: str = Field(default=DEFAULT_SECRET_KEY, min_length=16)
    access_token_expire_minutes: int = Field(default=60, ge=5, le=10_080)
    admin_username: str = ""
    admin_email: str = ""
    admin_password: str = ""

    database_url: str = "sqlite:///./freelancer_crm.db"
    backend_cors_origins: str = "http://localhost:5173,http://localhost:5174,http://localhost:3000"

    telegram_bot_token: str = ""
    telegram_webhook_secret: str = ""
    telegram_owner_user_id: str = ""
    telegram_api_id: int = 0
    telegram_api_hash: str = ""
    telegram_user_session_path: str = ".sessions/telegram_user"
    telegram_profile_mode_enabled: bool = False
    telegram_profile_auto_reply_enabled: bool = False
    telegram_profile_auto_reply_text: str = (
        "Assalomu alaykum! Xabaringizni oldim. Qisqacha talab, muddat va byudjetni yozib yuborsangiz."
    )
    encryption_key: str = ""

    @field_validator("telegram_api_id", mode="before")
    @classmethod
    def empty_telegram_api_id_is_zero(cls, value: object) -> object:
        return 0 if value in (None, "") else value

    @cached_property
    def cors_origins(self) -> list[str]:
        origins = [origin.strip().rstrip("/") for origin in self.backend_cors_origins.split(",") if origin.strip()]
        vercel_url = os.getenv("VERCEL_URL", "").strip()
        if vercel_url:
            origins.append(f"https://{vercel_url}")
        return list(dict.fromkeys(origins))

    @cached_property
    def normalized_database_url(self) -> str:
        """Use psycopg 3 for common hosted PostgreSQL connection strings."""
        value = self.database_url.strip()
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @property
    def is_vercel(self) -> bool:
        return bool(os.getenv("VERCEL"))

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production" or self.is_vercel

    @property
    def auth_configured(self) -> bool:
        return bool(
            self.admin_password
            and self.secret_key != DEFAULT_SECRET_KEY
            and len(self.secret_key) >= 32
            and (self.admin_username.strip() or self.admin_email.strip())
        )

    @property
    def persistent_database_configured(self) -> bool:
        return not (self.is_production and self.normalized_database_url.startswith("sqlite"))


settings = Settings()
