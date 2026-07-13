from __future__ import annotations

from fastapi import APIRouter

from app.schemas.common import LeadRead
from app.services.demo_data import DEMO_LEADS

router = APIRouter()


@router.get("", response_model=list[LeadRead])
async def list_leads() -> list[dict]:
    return DEMO_LEADS


@router.post("/{lead_id}/status/{status}")
async def update_lead_status(lead_id: str, status: str) -> dict[str, str]:
    return {"id": lead_id, "status": status}

