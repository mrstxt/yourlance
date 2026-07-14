from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id


class MonitoredChat(TimestampMixin, Base):
    __tablename__ = "monitored_chats"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    chat_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Keyword(TimestampMixin, Base):
    __tablename__ = "keywords"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    phrase: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    group: Mapped[Optional[str]] = mapped_column(String(60), nullable=True, default=None)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class TelegramMessage(TimestampMixin, Base):
    __tablename__ = "telegram_messages"
    __table_args__ = (UniqueConstraint("chat_id", "message_id", name="uq_telegram_messages_chat_message"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    update_id: Mapped[Optional[int]] = mapped_column(Integer, unique=True, nullable=True, index=True)
    chat_id: Mapped[str] = mapped_column(String(128), index=True)
    chat_title: Mapped[str] = mapped_column(String(255))
    message_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    sender_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    sender_name: Mapped[str] = mapped_column(String(255))
    sender_username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    text: Mapped[str] = mapped_column(Text)
    message_date: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    processed_as_lead: Mapped[bool] = mapped_column(Boolean, default=False)
    filtered_as_ad: Mapped[bool] = mapped_column(Boolean, default=False)


class OutgoingProfileMessage(TimestampMixin, Base):
    __tablename__ = "outgoing_profile_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    peer: Mapped[str] = mapped_column(String(255), index=True)
    text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="pending", index=True)
    sent_message_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class AppSetting(TimestampMixin, Base):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")


class LeadOutreachLog(TimestampMixin, Base):
    __tablename__ = "lead_outreach_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    lead_id: Mapped[str] = mapped_column(String(36), unique=True, index=True)
    peer: Mapped[str] = mapped_column(String(255), index=True)
    message_text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="queued", index=True)


class AdFilterWord(TimestampMixin, Base):
    """Reklama/aniq lead bo'lmagan xabarlarni filtrlash uchun kalit so'zlar.
    
    Agar xabar tarkibida shu so'zlardan biri bo'lsa va asosiy keyword bilan birga kelsa,
    bu xabar lead EMAS deb hisoblanadi (xizmat taklifi/reklma deb qaraladi).
    """
    __tablename__ = "ad_filter_words"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    phrase: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
