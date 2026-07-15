from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id


class TelegramProfileConnection(TimestampMixin, Base):
    """Stores Telegram profile credentials for service provider's session connection."""
    __tablename__ = "telegram_profile_connections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), unique=True, index=True)
    api_id: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, default=None)
    api_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, default=None)
    phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, default=None)
    session_authorized: Mapped[bool] = mapped_column(Boolean, default=False)
    session_2fa_required: Mapped[bool] = mapped_column(Boolean, default=False)
    session_code: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, default=None)
    session_phone_code_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, default=None)
    session_code_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    tg_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, default=None)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True, default=None)
    last_error_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
