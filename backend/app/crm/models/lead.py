from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import DateTime, Enum, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id
from app.shared.models.enums import LeadStatus


class Lead(TimestampMixin, Base):
    __tablename__ = "leads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    source_chat_title: Mapped[str] = mapped_column(String(255))
    source_chat_id: Mapped[str] = mapped_column(String(128), index=True)
    source_message_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    sender_name: Mapped[str] = mapped_column(String(255))
    sender_username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    sender_telegram_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    message_text: Mapped[str] = mapped_column(Text)
    matched_keyword: Mapped[str] = mapped_column(String(120))
    status: Mapped[LeadStatus] = mapped_column(Enum(LeadStatus), default=LeadStatus.NEW)
    estimated_budget: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, default=None)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, default=None)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True, default=None)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    reminder_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
