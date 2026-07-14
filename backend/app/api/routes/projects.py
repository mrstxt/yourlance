from __future__ import annotations

from datetime import datetime, date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select, func
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.project import Project
from app.models.lead import Lead
from app.schemas.common import ProjectRead, ProjectUpdate

router = APIRouter()


@router.get("", response_model=list[ProjectRead])
async def list_projects(db: Session = Depends(get_db)) -> list[Project]:
    return list(db.scalars(select(Project).order_by(desc(Project.created_at))).all())


@router.patch("/{project_id}", response_model=ProjectRead)
async def update_project(project_id: str, payload: ProjectUpdate, db: Session = Depends(get_db)) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if payload.keyword_group is not None:
        project.keyword_group = payload.keyword_group
    if payload.status is not None:
        project.status = payload.status
    if payload.paid_upfront is not None:
        project.paid_upfront = payload.paid_upfront
    if payload.payment_type is not None:
        project.payment_type = payload.payment_type
    if payload.delivery_date is not None:
        try:
            project.delivery_date = date.fromisoformat(payload.delivery_date)
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Noto'g'ri sana")
    if payload.client_feedback is not None:
        project.client_feedback = payload.client_feedback
    if payload.client_rating is not None:
        project.client_rating = payload.client_rating
    db.commit()
    db.refresh(project)
    return project


@router.get("/portfolio")
async def portfolio(db: Session = Depends(get_db)) -> list[dict]:
    """Return completed (paid/done) projects as portfolio items with stats."""
    projects = db.scalars(
        select(Project).where(
            Project.status.in_(["paid", "done"])
        ).order_by(desc(Project.updated_at))
    ).all()

    result = []
    for p in projects:
        # Calculate days taken
        days_taken = None
        if p.created_at and p.delivery_date:
            days = (datetime.combine(p.delivery_date, datetime.min.time()) - p.created_at).days
            if days >= 0:
                days_taken = days

        hours_tracked = round(p.tracked_minutes / 60, 1) if p.tracked_minutes else 0
        agreed = float(p.agreed_price)
        paid = float(p.paid_amount)
        upfront = float(p.paid_upfront or 0)
        remaining = max(0, agreed - paid)
        payment_pct = round((paid / max(1, agreed)) * 100, 1)

        result.append({
            "id": p.id,
            "title": p.title,
            "description": p.description,
            "client_name": p.client_name,
            "keyword_group": p.keyword_group,
            "agreed_price": agreed,
            "paid_amount": paid,
            "payment_type": p.payment_type or "to'liq",
            "paid_upfront": upfront,
            "remaining": remaining,
            "payment_pct": payment_pct,
            "days_taken": days_taken,
            "hours_tracked": hours_tracked,
            "delivery_date": p.delivery_date.isoformat() if p.delivery_date else None,
            "client_feedback": p.client_feedback,
            "client_rating": p.client_rating,
            "completed_at": p.updated_at.isoformat() if p.updated_at else None,
        })

    return result


@router.get("/analytics")
async def project_analytics(db: Session = Depends(get_db)) -> dict:
    """ML analysis of projects - deadline risk, progress, group breakdown."""
    projects = db.scalars(select(Project)).all()
    now = datetime.now()

    total = len(projects)
    active = [p for p in projects if p.status not in ["paid", "done", "backlog"]]
    completed = [p for p in projects if p.status == "paid"]
    backlog = [p for p in projects if p.status == "backlog"]

    # By group
    group_counts: dict[str, int] = {}
    group_revenue: dict[str, float] = {}
    for p in projects:
        g = p.keyword_group or "unknown"
        group_counts[g] = group_counts.get(g, 0) + 1
        group_revenue[g] = group_revenue.get(g, 0) + float(p.paid_amount)

    # Deadline risk (projects with approaching deadlines)
    deadline_risk = []
    for p in active:
        if p.deadline:
            days_left = (p.deadline - now).days
            if 0 <= days_left <= 7:
                paid_pct = float(p.paid_amount) / max(1, float(p.agreed_price)) * 100
                deadline_risk.append({
                    "project_id": p.id,
                    "title": p.title,
                    "client": p.client_name,
                    "days_left": days_left,
                    "payment_pct": round(paid_pct, 1),
                    "status": p.status,
                })

    # Average delivery time (from backlog/creation to paid)
    avg_delivery_days = 0
    completed_with_dates = [p for p in completed if p.delivery_date]
    if completed_with_dates:
        total_days = 0
        count = 0
        for p in completed_with_dates:
            if p.created_at and p.delivery_date:
                days = (datetime.combine(p.delivery_date, datetime.min.time()) - p.created_at).days
                if days >= 0:
                    total_days += days
                    count += 1
        if count > 0:
            avg_delivery_days = round(total_days / count, 1)

    # Avg client rating
    rated = [p for p in completed if p.client_rating]
    avg_rating = round(sum(p.client_rating for p in rated) / len(rated), 1) if rated else 0

    return {
        "total": total,
        "active": len(active),
        "completed": len(completed),
        "backlog": len(backlog),
        "completed_revenue": sum(float(p.paid_amount) for p in completed),
        "active_revenue": sum(float(p.paid_amount) for p in active),
        "expected_revenue": sum(max(0, float(p.agreed_price) - float(p.paid_amount)) for p in active),
        "group_breakdown": [{"group": k, "count": v, "revenue": round(group_revenue.get(k, 0), 0)} for k, v in sorted(group_counts.items(), key=lambda x: -x[1])],
        "deadline_risk": sorted(deadline_risk, key=lambda x: x["days_left"]),
        "avg_delivery_days": avg_delivery_days,
        "avg_client_rating": avg_rating,
        "completion_rate": round(len(completed) / max(1, total) * 100, 1),
        "revenue_per_project": round(sum(float(p.paid_amount) for p in projects) / max(1, total), 0) if total > 0 else 0,
    }
