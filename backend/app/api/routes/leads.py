from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.lead import Lead
from app.schemas.common import LeadRead
from app.services.demo_data import DEMO_LEADS

router = APIRouter()


@router.get("", response_model=list[LeadRead])
async def list_leads(db: Session = Depends(get_db)) -> list:
    leads = db.scalars(select(Lead).order_by(desc(Lead.detected_at)).limit(100)).all()
    if not leads:
        return DEMO_LEADS
    return [lead_to_response(lead) for lead in leads]


@router.post("/{lead_id}/status/{status}")
async def update_lead_status(lead_id: str, status: str) -> dict[str, str]:
    return {"id": lead_id, "status": status}


def lead_to_response(lead: Lead) -> dict:
    return {
        "id": lead.id,
        "source_chat_title": lead.source_chat_title,
        "source_chat_id": lead.source_chat_id,
        "source_message_id": lead.source_message_id,
        "source_url": build_source_url(lead.source_chat_id, lead.source_message_id),
        "sender_name": lead.sender_name,
        "sender_username": lead.sender_username,
        "message_text": lead.message_text,
        "matched_keyword": lead.matched_keyword,
        "status": lead.status.value if hasattr(lead.status, "value") else str(lead.status),
        "estimated_budget": lead.estimated_budget,
        "detected_at": lead.detected_at,
    }


def build_source_url(chat_id: str | None, message_id: str | None) -> str | None:
    if not chat_id or not message_id:
        return None
    if chat_id.startswith("@"):
        return f"https://t.me/{chat_id[1:]}/{message_id}"
    if chat_id.startswith("-100"):
        return f"https://t.me/c/{chat_id[4:]}/{message_id}"
    return None
