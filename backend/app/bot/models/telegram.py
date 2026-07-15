from __future__ import annotations

from typing import Optional

from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id


class TelegramConnection(TimestampMixin, Base):
    __tablename__ = "telegram_connections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    provider: Mapped[str] = mapped_column(String(40), default="business_bot")
    external_account_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    display_name: Mapped[str] = mapped_column(String(255))
    encrypted_secret_ref: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    consent_version: Mapped[str] = mapped_column(String(40), default="v1")
