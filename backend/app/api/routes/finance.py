from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.finance import Goal, MoneyEntry
from app.schemas.common import GoalRead, MoneyEntryRead

router = APIRouter()


@router.get("/entries", response_model=list[MoneyEntryRead])
async def list_money_entries(db: Session = Depends(get_db)) -> list[MoneyEntry]:
    return list(db.scalars(select(MoneyEntry).order_by(desc(MoneyEntry.entry_date))).all())


@router.get("/goals", response_model=list[GoalRead])
async def list_goals(db: Session = Depends(get_db)) -> list[Goal]:
    return list(db.scalars(select(Goal).order_by(desc(Goal.created_at))).all())
