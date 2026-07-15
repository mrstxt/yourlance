from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Enum, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id
from app.shared.models.enums import ProjectStatus


class Project(TimestampMixin, Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(String(36), index=True)
    client_name: Mapped[str] = mapped_column(String(255))
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[ProjectStatus] = mapped_column(Enum(ProjectStatus), default=ProjectStatus.BACKLOG)
    deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    keyword_group: Mapped[Optional[str]] = mapped_column(String(60), nullable=True, default=None)
    agreed_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    paid_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    paid_upfront: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    payment_type: Mapped[str] = mapped_column(String(20), default="full_after")  # "half_before" | "full_after"
    tracked_minutes: Mapped[int] = mapped_column(default=0)
    delivery_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    client_feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True, default=None)
    client_rating: Mapped[Optional[int]] = mapped_column(default=None)  # 1-5
