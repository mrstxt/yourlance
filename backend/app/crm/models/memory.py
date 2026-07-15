"""Bot memory & conversation models.

Bot "miyasi" — suhbatlarni eslab qolish, tahlil qilish va
kategorizatsiya qilish uchun mo'ljallangan modellar.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Float, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id


class BotMemoryEntry(TimestampMixin, Base):
    """Bot miyasidagi har bir xabar — conversation memory cell.

    Foydalanuvchi bilan bo'lgan har bir suhbatdagi xabar saqlanadi va
    keyinroq tahlil qilinib, kategorizatsiya qilinadi.
    """
    __tablename__ = "bot_memory_entries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    # Foydalanuvchi identifikatori
    user_telegram_id: Mapped[str] = mapped_column(String(128), index=True)
    user_name: Mapped[str] = mapped_column(String(255))
    user_username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # Xabar
    chat_id: Mapped[str] = mapped_column(String(128), index=True)
    chat_title: Mapped[str] = mapped_column(String(255))
    message_text: Mapped[str] = mapped_column(Text)
    bot_reply_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    message_date: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_outgoing: Mapped[bool] = mapped_column(Boolean, default=False)
    # Tahlil maydonlari (batch jarayonida to'ldiriladi)
    analyzed: Mapped[bool] = mapped_column(Boolean, default=False)
    extracted_keywords: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    sentiment: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    intent: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    language: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    # O'xshashlik uchun embedding (soddaroq: kalit so'zlar)
    normalized_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class BotConversation(TimestampMixin, Base):
    """Guruhlashtirilgan suhbatlar — conversation threads.

    Bir foydalanuvchi bilan bo'lgan barcha xabarlar bitta conversation ga
    to'planadi. Avtomatik yopiladi (agar 24 soat davomida xabar bo'lmasa).
    """
    __tablename__ = "bot_conversations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_telegram_id: Mapped[str] = mapped_column(String(128), index=True)
    user_name: Mapped[str] = mapped_column(String(255))
    user_username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    chat_id: Mapped[str] = mapped_column(String(128), index=True)
    chat_title: Mapped[str] = mapped_column(String(255))
    message_count: Mapped[int] = mapped_column(Integer, default=0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_message_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    # Tahlil
    summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    outcome: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    topics: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    lead_status: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)


class PlatformUser(TimestampMixin, Base):
    """Platforma foydalanuvchilari — kimlar botdan foydalanayotgani.

    Bu Freelancer CRM User modelidan farqli — bu platforma miqyosidagi
    foydalanuvchilar (freelancerlar, xizmat ko'rsatuvchilar).
    """
    __tablename__ = "platform_users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    telegram_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    telegram_username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str] = mapped_column(String(255))
    phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_active_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    registered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Bot ulanganmi?
    bot_connected: Mapped[bool] = mapped_column(Boolean, default=False)
    bot_connected_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class DailyPlatformStats(TimestampMixin, Base):
    """Kunlik platforma statistikasi.

    Har kuni avtomatik hisoblanadi: nechta foydalanuvchi, nechta xabar,
    nechta conversation va h.k.
    """
    __tablename__ = "daily_platform_stats"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    stat_date: Mapped[date] = mapped_column(Date, unique=True, index=True)
    total_users: Mapped[int] = mapped_column(Integer, default=0)
    active_users: Mapped[int] = mapped_column(Integer, default=0)
    new_users: Mapped[int] = mapped_column(Integer, default=0)
    total_conversations: Mapped[int] = mapped_column(Integer, default=0)
    new_conversations: Mapped[int] = mapped_column(Integer, default=0)
    total_messages: Mapped[int] = mapped_column(Integer, default=0)
    new_messages: Mapped[int] = mapped_column(Integer, default=0)
    auto_replies_sent: Mapped[int] = mapped_column(Integer, default=0)
    leads_generated: Mapped[int] = mapped_column(Integer, default=0)
    # Additional
    avg_response_time_seconds: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    bot_connected_count: Mapped[int] = mapped_column(Integer, default=0)
