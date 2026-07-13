from __future__ import annotations

from fastapi import APIRouter

from app.schemas.common import GoalRead, MoneyEntryRead
from app.services.demo_data import DEMO_GOALS, DEMO_MONEY

router = APIRouter()


@router.get("/entries", response_model=list[MoneyEntryRead])
async def list_money_entries() -> list[dict]:
    return DEMO_MONEY


@router.get("/goals", response_model=list[GoalRead])
async def list_goals() -> list[dict]:
    return DEMO_GOALS

