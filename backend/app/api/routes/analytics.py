from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter

from app.schemas.common import MetricCard
from app.services.demo_data import DEMO_LEADS, DEMO_MONEY, DEMO_PROJECTS

router = APIRouter()


@router.get("/summary", response_model=list[MetricCard])
async def summary() -> list[MetricCard]:
    income = sum(entry["amount"] for entry in DEMO_MONEY if entry["direction"] == "income")
    expense = sum(entry["amount"] for entry in DEMO_MONEY if entry["direction"] == "expense")
    open_projects = len([project for project in DEMO_PROJECTS if project["status"] != "paid"])
    lead_budget = sum((lead["estimated_budget"] or Decimal("0")) for lead in DEMO_LEADS)

    return [
        MetricCard(label="Yangi leadlar", value=str(len(DEMO_LEADS)), change="+12% hafta"),
        MetricCard(label="Aktiv ishlar", value=str(open_projects), change="2 deadline yaqin"),
        MetricCard(label="Sof kirim", value=f"${income - expense}", change="bugungi hisob"),
        MetricCard(label="Lead qiymati", value=f"${lead_budget}", change="taxminiy pipeline"),
    ]

