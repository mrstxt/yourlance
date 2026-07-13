from __future__ import annotations

from functools import cached_property

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    app_name: str = "Freelancer CRM"
    app_env: str = "local"
    secret_key: str = Field(default="dev-secret-change-before-production", min_length=16)
    access_token_expire_minutes: int = 60
    database_url: str = "sqlite:///./freelancer_crm.db"
    redis_url: str = "redis://localhost:6379/0"
    backend_cors_origins: str = "http://localhost:5173"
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

    @cached_property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]


settings = Settings()
