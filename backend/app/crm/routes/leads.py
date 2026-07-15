from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status as http_status
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.shared.models.enums import LeadStatus
from app.crm.models.lead import Lead
from app.bot.models.monitoring import Keyword, LeadOutreachLog
from app.shared.schemas.common import LeadRead, LeadUpdate

router = APIRouter()

SORTABLE_FIELDS = {"detected_at", "sender_name", "status", "matched_keyword", "source_chat_title"}
SOURCE_TYPE_CHOICES = {"incoming", "outreach"}


@router.get("", response_model=list[LeadRead])
async def list_leads(
    status: str | None = Query(default=None, description="Filter by lead status (new, contacted, qualified, won, lost)"),
    keyword: str | None = Query(default=None, description="Filter by matched keyword"),
    search: str | None = Query(default=None, max_length=200, description="Search in message text or sender name"),
    sort_by: str = Query(default="detected_at", description="Field to sort by"),
    sort_order: str = Query(default="desc", description="Sort order: asc or desc"),
    limit: int = Query(default=100, ge=1, le=500, description="Max results"),
    source_type: str | None = Query(default=None, description="Filter by source: incoming (mijoz yozgan) or outreach (reklama yuborilgan)"),
    keyword_group: str | None = Query(default=None, description="Filter by keyword group (dizayn, dasturlash, marketing)"),
    db: Session = Depends(get_db),
) -> list[dict]:
    sort_field = sort_by if sort_by in SORTABLE_FIELDS else "detected_at"
    sort_col = getattr(Lead, sort_field, Lead.detected_at)
    order_fn = asc if sort_order.lower() == "asc" else desc

    stmt = select(Lead).order_by(order_fn(sort_col)).limit(limit)

    if status:
        try:
            parsed_status = LeadStatus(status.lower())
            stmt = stmt.where(Lead.status == parsed_status)
        except ValueError:
            pass

    if keyword:
        stmt = stmt.where(Lead.matched_keyword.ilike(f"%{keyword.strip()}%"))

    if keyword_group:
        group_phrases = db.scalars(
            select(Keyword.phrase).where(
                Keyword.group == keyword_group.strip(),
                Keyword.is_active == True,
            )
        ).all()
        if group_phrases:
            stmt = stmt.where(Lead.matched_keyword.in_(group_phrases))

    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            (Lead.message_text.ilike(search_term)) | (Lead.sender_name.ilike(search_term))
        )

    leads = db.scalars(stmt).all()
    result = [lead_to_response(lead, db) for lead in leads]

    if source_type and source_type in SOURCE_TYPE_CHOICES:
        result = [r for r in result if r["source_type"] == source_type]

    return result


@router.post("/{lead_id}/status/{new_status}", response_model=LeadRead)
async def update_lead_status(
    lead_id: str,
    new_status: str,
    db: Session = Depends(get_db),
) -> dict:
    try:
        parsed_status = LeadStatus(new_status)
    except ValueError as exc:
        allowed = ", ".join(item.value for item in LeadStatus)
        raise HTTPException(
            status_code=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid lead status. Allowed values: {allowed}",
        ) from exc

    lead = db.get(Lead, lead_id)
    if lead is None:
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Lead not found")

    lead.status = parsed_status
    db.commit()
    db.refresh(lead)
    return lead_to_response(lead, db)


# ── Follow-up Reminder ──


class SetReminderIn(BaseModel):
    reminder_at: str = Field(min_length=1, max_length=40, description="ISO datetime for reminder")


@router.post("/{lead_id}/reminder", response_model=dict)
async def set_lead_reminder(
    lead_id: str,
    payload: SetReminderIn,
    db: Session = Depends(get_db),
) -> dict:
    """Lead uchun follow-up reminder belgilash."""
    lead = db.get(Lead, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    try:
        lead.reminder_at = datetime.fromisoformat(payload.reminder_at)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Noto'g'ri sana formati. ISO formatida kiriting (YYYY-MM-DDTHH:MM)")

    db.commit()
    return {"reminder_at": lead.reminder_at.isoformat() if lead.reminder_at else None}


@router.delete("/{lead_id}/reminder", response_model=dict)
async def clear_lead_reminder(
    lead_id: str,
    db: Session = Depends(get_db),
) -> dict:
    """Lead reminderini o'chirish."""
    lead = db.get(Lead, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    lead.reminder_at = None
    db.commit()
    return {"reminder_at": None}


@router.get("/reminders", response_model=list[dict])
async def list_leads_with_reminders(
    due_only: bool = Query(default=False, description="Only show overdue/today reminders"),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Reminder belgilangan leadlarni olish."""
    now = datetime.now(timezone.utc)
    stmt = select(Lead).where(Lead.reminder_at.isnot(None))

    if due_only:
        stmt = stmt.where(Lead.reminder_at <= now)

    leads = db.scalars(stmt.order_by(Lead.reminder_at.asc()).limit(50)).all()
    return [lead_to_response(l, db) for l in leads]


@router.patch("/{lead_id}", response_model=LeadRead)
async def update_lead(
    lead_id: str,
    payload: LeadUpdate,
    db: Session = Depends(get_db),
) -> dict:
    lead = db.get(Lead, lead_id)
    if lead is None:
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Lead not found")

    if payload.estimated_budget is not None:
        lead.estimated_budget = payload.estimated_budget
    if payload.phone is not None:
        lead.phone = payload.phone
    if payload.email is not None:
        lead.email = payload.email
    if payload.notes is not None:
        lead.notes = payload.notes

    db.commit()
    db.refresh(lead)
    return lead_to_response(lead, db)


def lead_to_response(lead: Lead, db: Session | None = None) -> dict:
    # Determine source type: "incoming" (mijoz yozgan) or "outreach" (reklama yuborilgan)
    if db is not None:
        outreach_log = db.scalar(
            select(LeadOutreachLog).where(LeadOutreachLog.lead_id == lead.id).limit(1)
        )
        source_type = "outreach" if outreach_log is not None else "incoming"
    else:
        source_type = "incoming"

    return {
        "id": lead.id,
        "source_chat_title": lead.source_chat_title,
        "source_chat_id": lead.source_chat_id,
        "source_message_id": lead.source_message_id,
        "source_url": build_source_url(lead.source_chat_id, lead.source_message_id),
        "source_type": source_type,
        "sender_name": lead.sender_name,
        "sender_username": lead.sender_username,
        "message_text": lead.message_text,
        "matched_keyword": lead.matched_keyword,
        "status": lead.status.value if hasattr(lead.status, "value") else str(lead.status),
        "estimated_budget": lead.estimated_budget,
        "phone": lead.phone,
        "email": lead.email,
        "notes": lead.notes,
        "detected_at": lead.detected_at,
        "reminder_at": lead.reminder_at.isoformat() if lead.reminder_at else None,
    }


def build_source_url(chat_id: str | None, message_id: str | None) -> str | None:
    if not chat_id or not message_id:
        return None
    if chat_id.startswith("@"):
        return f"https://t.me/{chat_id[1:]}/{message_id}"
    if chat_id.startswith("-100"):
        return f"https://t.me/c/{chat_id[4:]}/{message_id}"
    return None
