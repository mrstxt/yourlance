from __future__ import annotations

from fastapi import APIRouter

from app.schemas.common import ProjectRead
from app.services.demo_data import DEMO_PROJECTS

router = APIRouter()


@router.get("", response_model=list[ProjectRead])
async def list_projects() -> list[dict]:
    return DEMO_PROJECTS

