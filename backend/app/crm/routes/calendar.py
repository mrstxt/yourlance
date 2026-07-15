from __future__ import annotations

import json
from calendar import monthrange
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.crm.models.finance import ScheduleItem
from app.crm.models.project import Project
from pydantic import BaseModel, Field

router = APIRouter()

DEMO_OWNER_ID = "demo-owner"

# ── Pydantic schemas ──


class ScheduleItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    date: str  # YYYY-MM-DD
    time: str | None = Field(default=None, max_length=8)
    is_all_day: bool = False
    status: str = Field(default="planned", max_length=20)
    # Repeat fields
    is_recurring: bool = False
    repeat_type: str | None = Field(default=None, max_length=20)  # daily, weekly, monthly, yearly, weekday
    repeat_interval: int = Field(default=1, ge=1)
    repeat_end_date: str | None = Field(default=None)
    repeat_days_of_week: str | None = Field(default=None, max_length=50)  # JSON array: "[1,3,5]"


class ScheduleItemUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    date: str | None = None
    time: str | None = Field(default=None, max_length=8)
    is_all_day: bool | None = None
    status: str | None = Field(default=None, max_length=20)
    # Repeat fields
    is_recurring: bool | None = None
    repeat_type: str | None = Field(default=None, max_length=20)
    repeat_interval: int | None = Field(default=None, ge=1)
    repeat_end_date: str | None = Field(default=None)
    repeat_days_of_week: str | None = Field(default=None, max_length=50)
    update_all: bool = False  # If True, update all occurrences of a recurring series


class ScheduleItemDelete(BaseModel):
    delete_all: bool = False  # If True, delete entire recurring series


# ── Helpers ──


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
        "is_recurring": item.is_recurring,
        "repeat_type": item.repeat_type,
        "repeat_interval": item.repeat_interval,
        "repeat_end_date": item.repeat_end_date.isoformat() if item.repeat_end_date else None,
        "repeat_days_of_week": item.repeat_days_of_week,
        "parent_id": item.parent_id,
        "created_at": item.created_at.isoformat() if item.created_at else "",
    }


def _generate_recurrences(item: ScheduleItem, start_date: date, end_date: date) -> list[dict]:
    """Generate recurring instances of a ScheduleItem within a date range."""
    if not item.is_recurring or not item.repeat_type:
        return []

    instances: list[dict] = []
    current = item.date
    interval = max(item.repeat_interval, 1)
    end_bound = item.repeat_end_date if item.repeat_end_date else end_date

    # Parse repeat_days_of_week if set
    days_of_week: list[int] = []
    if item.repeat_days_of_week:
        try:
            days_of_week = json.loads(item.repeat_days_of_week)
        except (json.JSONDecodeError, TypeError):
            days_of_week = []

    max_iterations = 400  # Safety limit
    iteration = 0

    while current <= end_bound and iteration < max_iterations:
        iteration += 1

        if current >= start_date and current <= end_date:
            # Skip the original date — it's already returned as the main item
            if current != item.date:
                instances.append({
                    "id": f"recur-{item.id}-{current.isoformat()}",
                    "title": item.title,
                    "description": item.description,
                    "date": current.isoformat(),
                    "time": item.time,
                    "status": item.status,
                    "project_id": item.project_id,
                    "is_all_day": item.is_all_day,
                    "is_recurring": True,
                    "repeat_type": item.repeat_type,
                    "repeat_interval": item.repeat_interval,
                    "repeat_end_date": item.repeat_end_date.isoformat() if item.repeat_end_date else None,
                    "repeat_days_of_week": item.repeat_days_of_week,
                    "parent_id": item.id,
                    "created_at": item.created_at.isoformat() if item.created_at else "",
                })

        # Advance to next occurrence
        if item.repeat_type == "daily":
            current += timedelta(days=interval)
        elif item.repeat_type == "weekday":
            # Move to next weekday (Mon-Fri)
            current += timedelta(days=1)
            while current.weekday() >= 5:  # Saturday=5, Sunday=6
                current += timedelta(days=1)
        elif item.repeat_type == "weekly":
            if days_of_week:
                # Find next day in the days_of_week list
                next_day = current + timedelta(days=1)
                # Search up to 14 days ahead to find next matching day
                found = False
                for _ in range(14):
                    if next_day.weekday() in days_of_week:
                        current = next_day
                        found = True
                        break
                    next_day += timedelta(days=1)
                if not found:
                    # Fall back to +7 days * interval
                    current += timedelta(weeks=interval)
            else:
                current += timedelta(weeks=interval)
        elif item.repeat_type == "monthly":
            # Same day of month, add N months
            month = current.month + interval
            year = current.year + (month - 1) // 12
            month = ((month - 1) % 12) + 1
            day = min(current.day, monthrange(year, month)[1])
            current = date(year, month, day)
        elif item.repeat_type == "yearly":
            year = current.year + interval
            day = min(current.day, monthrange(year, current.month)[1])
            current = date(year, current.month, day)
        else:
            break

    return instances


def _get_period_bound(year: int | None, month: int | None) -> tuple[date, date]:
    """Calculate start and end dates for a period."""
    if year is not None and month is not None:
        _, last_day = monthrange(year, month)
        return date(year, month, 1), date(year, month, last_day)
    elif year is not None:
        return date(year, 1, 1), date(year, 12, 31)
    else:
        return date(2020, 1, 1), date(2030, 12, 31)


# ── Routes ──


@router.get("")
async def list_schedule(
    year: int | None = Query(default=None),
    month: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Get schedule items, optionally filtered by year/month.
    For recurring items, generates instances within the requested period.
    """
    start_date, end_date = _get_period_bound(year, month)

    # Fetch items within the period + recurring items that start before the period end
    stmt = select(ScheduleItem).where(
        ScheduleItem.date <= end_date,
        or_(
            ScheduleItem.date >= start_date,
            ScheduleItem.is_recurring == True,  # noqa: E712
        ),
    ).order_by(ScheduleItem.date, ScheduleItem.time)

    items = db.scalars(stmt).all()

    result: list[dict] = []

    for item in items:
        item_dict = _schedule_to_dict(item)

        # If the item is within the period, include it
        if start_date <= item.date <= end_date:
            result.append(item_dict)

        # Generate recurrences
        if item.is_recurring and item.repeat_type:
            recurrences = _generate_recurrences(item, start_date, end_date)
            result.extend(recurrences)

    # Also get projects with deadlines for that period
    project_stmt = select(Project).where(
        Project.deadline.isnot(None),
        Project.deadline >= start_date,
        Project.deadline <= end_date,
    )
    projects = db.scalars(project_stmt).all()
    for p in projects:
        if p.deadline:
            dl = p.deadline if isinstance(p.deadline, date) else p.deadline.date()
            result.append({
                "id": f"project-{p.id}",
                "title": f"📅 {p.title} — {p.client_name}",
                "description": f"Status: {p.status} · ${p.agreed_price}",
                "date": dl.isoformat(),
                "time": None,
                "status": "project_deadline",
                "project_id": p.id,
                "is_all_day": True,
                "is_recurring": False,
                "repeat_type": None,
                "repeat_interval": 1,
                "repeat_end_date": None,
                "repeat_days_of_week": None,
                "parent_id": None,
                "created_at": "",
            })

    # Sort by date then time
    result.sort(key=lambda x: (x["date"], x["time"] or ""))
    return result


@router.post("", status_code=201)
async def create_schedule_item(payload: ScheduleItemCreate, db: Session = Depends(get_db)) -> dict:
    try:
        item_date = date.fromisoformat(payload.date)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Noto'g'ri sana formati")

    repeat_end = None
    if payload.repeat_end_date:
        try:
            repeat_end = date.fromisoformat(payload.repeat_end_date)
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Noto'g'ri takrorlanish tugash sanasi")

    item = ScheduleItem(
        owner_id=DEMO_OWNER_ID,
        title=payload.title,
        description=payload.description,
        date=item_date,
        time=payload.time,
        is_all_day=payload.is_all_day,
        status=payload.status,
        is_recurring=payload.is_recurring,
        repeat_type=payload.repeat_type if payload.is_recurring else None,
        repeat_interval=payload.repeat_interval if payload.is_recurring else 1,
        repeat_end_date=repeat_end,
        repeat_days_of_week=payload.repeat_days_of_week if payload.is_recurring else None,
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

    # If update_all is True and item has a parent_id, update the parent instead
    if payload.update_all and item.parent_id:
        parent = db.get(ScheduleItem, item.parent_id)
        if parent:
            return await _apply_update(parent, payload, db)

    return await _apply_update(item, payload, db)


async def _apply_update(item: ScheduleItem, payload: ScheduleItemUpdate, db: Session) -> dict:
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
    if payload.is_recurring is not None:
        item.is_recurring = payload.is_recurring
        if not payload.is_recurring:
            item.repeat_type = None
            item.repeat_days_of_week = None
    if payload.repeat_type is not None:
        item.repeat_type = payload.repeat_type
    if payload.repeat_interval is not None:
        item.repeat_interval = payload.repeat_interval
    if payload.repeat_end_date is not None:
        try:
            item.repeat_end_date = date.fromisoformat(payload.repeat_end_date) if payload.repeat_end_date else None
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Noto'g'ri takrorlanish tugash sanasi")
    if payload.repeat_days_of_week is not None:
        item.repeat_days_of_week = payload.repeat_days_of_week

    db.commit()
    db.refresh(item)
    return _schedule_to_dict(item)


@router.delete("/{item_id}")
async def delete_schedule_item(
    item_id: str,
    delete_all: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> dict:
    item = db.get(ScheduleItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Topshiriq topilmadi")

    # If delete_all is True and it's a recurring item, delete the parent
    if delete_all and item.parent_id:
        parent = db.get(ScheduleItem, item.parent_id)
        if parent:
            db.delete(parent)
            db.commit()
            return {"deleted": True, "mode": "all"}

    db.delete(item)
    db.commit()
    return {"deleted": True, "mode": "single"}