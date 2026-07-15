from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.crm.models.finance import MoneyEntry
from app.crm.models.lead import Lead
from app.crm.models.project import Project
from app.shared.schemas.common import MetricCard

router = APIRouter()


@router.get("/summary", response_model=list[MetricCard])
async def summary(db: Session = Depends(get_db)) -> list[MetricCard]:
    leads = db.scalars(select(Lead)).all()
    money = db.scalars(select(MoneyEntry)).all()
    projects = db.scalars(select(Project)).all()
    income = sum(entry.amount for entry in money if status_value(entry.direction) == "income")
    expense = sum(entry.amount for entry in money if status_value(entry.direction) == "expense")
    open_projects = len([project for project in projects if status_value(project.status) != "paid"])
    lead_budget = sum((lead.estimated_budget or Decimal("0")) for lead in leads)

    return [
        MetricCard(label="Yangi leadlar", value=str(len(leads)), change="real data"),
        MetricCard(label="Aktiv ishlar", value=str(open_projects), change="ochiq buyurtmalar"),
        MetricCard(label="Sof kirim", value=f"${income - expense}", change="jami hisob"),
        MetricCard(label="Lead qiymati", value=f"${lead_budget}", change="taxminiy pipeline"),
    ]


def status_value(value: object) -> str:
    return value.value if hasattr(value, "value") else str(value)
