from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class MetricCard(BaseModel):
    label: str
    value: str
    change: str


class LeadRead(ORMModel):
    id: str
    source_chat_title: str
    source_chat_id: str | None = None
    source_message_id: str | None = None
    source_url: str | None = None
    source_type: str = "incoming"
    sender_name: str
    sender_username: str | None = None
    message_text: str
    matched_keyword: str
    status: str
    estimated_budget: Decimal | None = None
    notes: str | None = None
    detected_at: datetime


class LeadUpdate(BaseModel):
    estimated_budget: Decimal | None = Field(default=None)
    notes: str | None = Field(default=None, max_length=2000)


class ProjectRead(ORMModel):
    id: str
    client_name: str
    title: str
    status: str
    deadline: datetime | None = None
    agreed_price: Decimal
    paid_amount: Decimal
    tracked_minutes: int


class MoneyEntryRead(ORMModel):
    id: str
    direction: str
    amount: Decimal
    currency: str
    category: str
    note: str
    entry_date: date


class GoalRead(ORMModel):
    id: str
    title: str
    target_amount: Decimal
    saved_amount: Decimal
    currency: str
