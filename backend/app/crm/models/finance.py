from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Enum, Numeric, String, Text, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, new_id
from app.shared.models.enums import MoneyDirection


class MoneyEntry(TimestampMixin, Base):
    __tablename__ = "money_entries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    project_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    direction: Mapped[MoneyDirection] = mapped_column(Enum(MoneyDirection))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String(8), default="USD")
    category: Mapped[str] = mapped_column(String(120))
    note: Mapped[str] = mapped_column(String(500), default="")
    entry_date: Mapped[date] = mapped_column(Date)


class Goal(TimestampMixin, Base):
    __tablename__ = "goals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True, default=None)
    target_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    saved_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    currency: Mapped[str] = mapped_column(String(8), default="USD")
    deadline: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    goal_achieved_notified: Mapped[bool] = mapped_column(Boolean, default=False)
    allocations: Mapped[list[GoalAllocation]] = relationship(
        "GoalAllocation", back_populates="goal", cascade="all, delete-orphan"
    )


class GoalAllocation(TimestampMixin, Base):
    __tablename__ = "goal_allocations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    goal_id: Mapped[str] = mapped_column(ForeignKey("goals.id"), index=True)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    keyword_group: Mapped[Optional[str]] = mapped_column(String(60), nullable=True, default=None)
    percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2))  # 0.00 - 100.00
    goal: Mapped[Goal] = relationship("Goal", back_populates="allocations")


class ScheduleItem(TimestampMixin, Base):
    __tablename__ = "schedule_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True, default=None)
    date: Mapped[date] = mapped_column(Date, index=True)
    time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True, default=None)  # HH:MM
    status: Mapped[str] = mapped_column(String(20), default="planned")  # planned, done, cancelled
    project_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    is_all_day: Mapped[bool] = mapped_column(Boolean, default=False)
    # ── Repeat / Recurring fields ──
    is_recurring: Mapped[bool] = mapped_column(Boolean, default=False)
    repeat_type: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, default=None)  # daily, weekly, monthly, yearly, weekday
    repeat_interval: Mapped[int] = mapped_column(default=1)
    repeat_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True, default=None)
    repeat_days_of_week: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, default=None)  # JSON array: "[1,3,5]"
    parent_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, default=None)
