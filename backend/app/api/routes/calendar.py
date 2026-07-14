from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.finance import Goal, GoalAllocation, MoneyEntry, ScheduleItem
from app.models.project import Project
from pydantic import BaseModel, Field

router = APIRouter()

DEMO_OWNER_ID = "demo-owner"


class ScheduleItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    date: str  # YYYY-MM-DD
    time: str | None = Field(default=None, max_length=8)
    is_all_day: bool = False
    status: str = Field(default="planned", max_length=20)


class ScheduleItemUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    date: str | None = None
    time: str | None = Field(default=None, max_length=8)
    is_all_day: bool | None = None
    status: str | None = Field(default=None, max_length=20)


def _schedule_to_dict(item: ScheduleItem) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "date": item.date.isoformat(),
        "time": item.time,
        "status": item.status,
        "project_id": item.project_id,
        "is_all_day": item.is_all_day,
        "created_at": item.created_at.isoformat() if item.created_at else "",
    }


@router.get("")
async def list_schedule(
    year: int | None = Query(default=None),
    month: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Get schedule items, optionally filtered by year/month."""
    stmt = select(ScheduleItem).order_by(ScheduleItem.date, ScheduleItem.time)

    if year is not None and month is not None:
        if month < 1 or month > 12:
            month = 1
        stmt = stmt.where(
            ScheduleItem.date >= date(year, month, 1),
            ScheduleItem.date <= date(year, month, 31),
        )
    elif year is not None:
        stmt = stmt.where(
            ScheduleItem.date >= date(year, 1, 1),
            ScheduleItem.date <= date(year, 12, 31),
        )

    items = db.scalars(stmt).all()

    # Also get projects with deadlines for that period
    project_deadlines: list[dict] = []
    project_stmt = select(Project).where(Project.deadline.isnot(None))
    if year is not None and month is not None:
        project_stmt = project_stmt.where(
            Project.deadline >= date(year, month, 1),
            Project.deadline <= date(year, month, 31),
        )
    elif year is not None:
        project_stmt = project_stmt.where(
            Project.deadline >= date(year, 1, 1),
            Project.deadline <= date(year, 12, 31),
        )

    projects = db.scalars(project_stmt).all()
    for p in projects:
        if p.deadline:
            project_deadlines.append({
                "id": f"project-{p.id}",
                "title": f"📅 {p.title} — {p.client_name}",
                "description": f"Status: {p.status} · ${p.agreed_price}",
                "date": p.deadline.strftime("%Y-%m-%d") if isinstance(p.deadline, datetime) else p.deadline.isoformat(),
                "time": None,
                "status": "project_deadline",
                "project_id": p.id,
                "is_all_day": True,
                "created_at": "",
            })

    return [_schedule_to_dict(item) for item in items] + project_deadlines


@router.post("", status_code=201)
async def create_schedule_item(payload: ScheduleItemCreate, db: Session = Depends(get_db)) -> dict:
    try:
        item_date = date.fromisoformat(payload.date)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Noto'g'ri sana formati")

    item = ScheduleItem(
        owner_id=DEMO_OWNER_ID,
        title=payload.title,
        description=payload.description,
        date=item_date,
        time=payload.time,
        is_all_day=payload.is_all_day,
        status=payload.status,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _schedule_to_dict(item)


@router.patch("/{item_id}")
async def update_schedule_item(item_id: str, payload: ScheduleItemUpdate, db: Session = Depends(get_db)) -> dict:
    item = db.get(ScheduleItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Topshiriq topilmadi")

    if payload.title is not None:
        item.title = payload.title
    if payload.description is not None:
        item.description = payload.description
    if payload.date is not None:
        try:
            item.date = date.fromisoformat(payload.date)
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Noto'g'ri sana formati")
    if payload.time is not None:
        item.time = payload.time
    if payload.is_all_day is not None:
        item.is_all_day = payload.is_all_day
    if payload.status is not None:
        item.status = payload.status

    db.commit()
    db.refresh(item)
    return _schedule_to_dict(item)


@router.delete("/{item_id}")
async def delete_schedule_item(item_id: str, db: Session = Depends(get_db)) -> dict:
    item = db.get(ScheduleItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Topshiriq topilmadi")
    db.delete(item)
    db.commit()
    return {"deleted": True}
