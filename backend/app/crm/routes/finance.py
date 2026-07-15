from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.shared.models.enums import MoneyDirection
from app.crm.models.finance import Goal, GoalAllocation, MoneyEntry
from app.bot.models.monitoring import Keyword
from app.crm.models.project import Project
from app.shared.schemas.common import GoalAllocationCreate, GoalAllocationRead, GoalCreate, GoalRead, GoalUpdate, MoneyEntryRead
from app.crm.services.goal_notifier import notify_goals_achieved

router = APIRouter()

DEMO_OWNER_ID = "demo-owner"


@router.get("/entries", response_model=list[MoneyEntryRead])
async def list_money_entries(db: Session = Depends(get_db)) -> list[MoneyEntry]:
    return list(db.scalars(select(MoneyEntry).order_by(desc(MoneyEntry.entry_date))).all())


@router.get("/goals", response_model=list[GoalRead])
async def list_goals(db: Session = Depends(get_db)) -> list[Goal]:
    stmt = select(Goal).options(joinedload(Goal.allocations)).order_by(desc(Goal.created_at))
    return list(db.scalars(stmt).unique().all())


@router.post("/goals", response_model=GoalRead, status_code=201)
async def create_goal(payload: GoalCreate, db: Session = Depends(get_db)) -> Goal:
    goal = Goal(
        owner_id=DEMO_OWNER_ID,
        title=payload.title,
        description=payload.description,
        target_amount=payload.target_amount,
        saved_amount=payload.saved_amount or 0,
        currency=payload.currency,
        deadline=payload.deadline,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)

    await notify_goals_achieved(db)

    return goal


@router.patch("/goals/{goal_id}", response_model=GoalRead)
async def update_goal(goal_id: str, payload: GoalUpdate, db: Session = Depends(get_db)) -> Goal:
    stmt = select(Goal).options(joinedload(Goal.allocations)).where(Goal.id == goal_id)
    goal = db.scalars(stmt).unique().first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    if payload.title is not None:
        goal.title = payload.title
    if payload.description is not None:
        goal.description = payload.description
    if payload.target_amount is not None:
        goal.target_amount = payload.target_amount
    if payload.saved_amount is not None:
        goal.saved_amount = payload.saved_amount
    if payload.deadline is not None:
        goal.deadline = payload.deadline
    db.commit()
    db.refresh(goal)

    # Check if goal was achieved by this update
    await notify_goals_achieved(db)

    return goal


@router.delete("/goals/{goal_id}", response_model=dict)
async def delete_goal(goal_id: str, db: Session = Depends(get_db)) -> dict:
    goal = db.get(Goal, goal_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    db.delete(goal)
    db.commit()
    return {"deleted": True}


# ── Goal Allocations ──


@router.get("/goals/{goal_id}/allocations", response_model=list[GoalAllocationRead])
async def list_allocations(goal_id: str, db: Session = Depends(get_db)) -> list[GoalAllocation]:
    return list(db.scalars(
        select(GoalAllocation).where(GoalAllocation.goal_id == goal_id)
    ).all())


@router.post("/goals/{goal_id}/allocations", response_model=GoalAllocationRead, status_code=201)
async def create_allocation(goal_id: str, payload: GoalAllocationCreate, db: Session = Depends(get_db)) -> GoalAllocation:
    goal = db.get(Goal, goal_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    allocation = GoalAllocation(
        goal_id=goal_id,
        owner_id=DEMO_OWNER_ID,
        keyword_group=payload.keyword_group,
        percentage=payload.percentage,
    )
    db.add(allocation)
    db.commit()
    db.refresh(allocation)
    return allocation


@router.delete("/goals/{goal_id}/allocations/{allocation_id}", response_model=dict)
async def delete_allocation(goal_id: str, allocation_id: str, db: Session = Depends(get_db)) -> dict:
    allocation = db.get(GoalAllocation, allocation_id)
    if not allocation:
        raise HTTPException(status_code=404, detail="Allocation not found")
    db.delete(allocation)
    db.commit()
    return {"deleted": True}


# ── Apply Allocations ──


@router.post("/apply-allocations")
async def apply_allocations(db: Session = Depends(get_db)) -> dict:
    """Distribute project payments to goals based on allocation rules."""
    # Get all active keywords grouped by group
    keywords = db.scalars(select(Keyword).where(Keyword.is_active == True)).all()
    group_phrases_dc: dict[str, set[str]] = defaultdict(set)
    for kw in keywords:
        group_phrases_dc[kw.group or ""].add(kw.phrase.lower())

    def _detect_group(title: str, client_name: str) -> str | None:
        """Try to match a project to a keyword group by scanning its title and client name."""
        text = (title + " " + client_name).lower()
        for group, phrases in group_phrases_dc.items():
            for phrase in phrases:
                if phrase in text:
                    return group if group else None
        return None

    # Get all goals with allocations
    goals = db.scalars(
        select(Goal).options(joinedload(Goal.allocations)).order_by(Goal.created_at)
    ).unique().all()

    # Reset saved_amount for goals with allocations (idempotent: recalculates from scratch)
    for goal in goals:
        if goal.allocations:
            goal.saved_amount = Decimal("0")
    db.flush()

    # Get all projects with payments
    projects = db.scalars(
        select(Project).where(Project.paid_amount > 0)
    ).all()

    allocations_made: list[dict] = []
    total_allocated = Decimal("0")

    for goal in goals:
        if not goal.allocations:
            continue
        goal_allocated = Decimal("0")

        for alloc in goal.allocations:
            pct = alloc.percentage / Decimal("100")
            for project in projects:
                paid = project.paid_amount
                if paid <= 0:
                    continue
                # Try to match project to this allocation's keyword group
                if alloc.keyword_group:
                    # First check explicit keyword_group on project
                    if project.keyword_group:
                        if project.keyword_group != alloc.keyword_group:
                            continue
                    else:
                        # Fall back to auto-detection from title/client name
                        detected = _detect_group(project.title, project.client_name)
                        if detected != alloc.keyword_group:
                            continue
                # Calculate allocation amount
                amount = (paid * pct).quantize(Decimal("0.01"))
                if amount > 0:
                    goal_allocated += amount
                    total_allocated += amount
                    allocations_made.append({
                        "goal_title": goal.title,
                        "keyword_group": alloc.keyword_group or "Barcha",
                        "project": project.title,
                        "project_paid": float(paid),
                        "percentage": float(alloc.percentage),
                        "amount": float(amount),
                    })

        # Update goal saved_amount (build from zero, so idempotent)
        if goal_allocated > 0:
            goal.saved_amount = goal_allocated.quantize(Decimal("0.01"))

    db.commit()

    # Notify about achieved goals
    notified = await notify_goals_achieved(db)

    return {
        "total_allocated": round(float(total_allocated), 2),
        "goals_updated": len([g for g in goals if g.allocations]),
        "allocations": allocations_made,
        "goals_notified": notified,
    }


# ── Payment Breakdown by Project ──


@router.get("/payment-breakdown")
async def payment_breakdown(db: Session = Depends(get_db)) -> dict:
    """Return payments grouped by project with monthly breakdown."""
    projects = db.scalars(
        select(Project).order_by(Project.created_at)
    ).all()

    breakdown = []
    total_paid = 0.0
    total_agreed = 0.0
    total_upfront = 0.0
    total_remaining = 0.0
    paid_count = 0
    debt_count = 0
    fully_paid_count = 0

    for p in projects:
        paid = float(p.paid_amount)
        agreed = float(p.agreed_price)
        upfront = float(p.paid_upfront or 0)
        remaining = max(0, agreed - paid)
        pct = round((paid / max(1, agreed)) * 100, 1)

        total_paid += paid
        total_agreed += agreed
        total_upfront += upfront
        total_remaining += remaining

        if paid > 0:
            paid_count += 1
        if remaining > 0:
            debt_count += 1
        if remaining == 0 and paid > 0:
            fully_paid_count += 1

        breakdown.append({
            "project_id": p.id,
            "project_title": p.title,
            "client_name": p.client_name,
            "status": p.status,
            "paid_amount": paid,
            "agreed_price": agreed,
            "remaining": remaining,
            "payment_pct": pct,
            "tracked_hours": round(p.tracked_minutes / 60, 1),
            "keyword_group": p.keyword_group,
            "payment_type": p.payment_type or "to'liq",
            "paid_upfront": upfront,
            "client_payment_pct": pct,
        })

    # Group totals by keyword_group
    group_totals: dict[str, dict] = {}
    for p in breakdown:
        g = p["keyword_group"] or "nomalum"
        if g not in group_totals:
            group_totals[g] = {
                "group": g,
                "project_count": 0,
                "total_agreed": 0.0,
                "total_paid": 0.0,
                "total_remaining": 0.0,
                "paid_pct": 0.0,
                "projects": [],
            }
        gt = group_totals[g]
        gt["project_count"] += 1
        gt["total_agreed"] += p["agreed_price"]
        gt["total_paid"] += p["paid_amount"]
        gt["total_remaining"] += p["remaining"]
        gt["projects"].append({
            "project_id": p["project_id"],
            "project_title": p["project_title"],
        })

    for gt in group_totals.values():
        gt["paid_pct"] = round((gt["total_paid"] / max(1, gt["total_agreed"])) * 100, 1)

    # Monthly totals
    money_entries = db.scalars(select(MoneyEntry).order_by(MoneyEntry.entry_date)).all()
    monthly: dict[str, dict] = {}
    for e in money_entries:
        key = e.entry_date.strftime("%Y-%m")
        if key not in monthly:
            monthly[key] = {"month": key, "income": 0.0, "expense": 0.0}
        monthly[key][e.direction.value] += float(e.amount)

    total_debt = max(0, total_agreed - total_paid)
    overall_pct = round((total_paid / max(1, total_agreed)) * 100, 1)

    return {
        "projects": breakdown,
        "monthly": sorted(monthly.values(), key=lambda x: x["month"]),
        "group_totals": list(group_totals.values()),
        "total_paid": round(total_paid, 2),
        "total_remaining": round(total_remaining, 2),
        "total_agreed": round(total_agreed, 2),
        "total_projects": len(breakdown),
        "total_debt": round(total_debt, 2),
        "overall_pct": overall_pct,
        "paid_project_count": paid_count,
        "debt_project_count": debt_count,
        "fully_paid_count": fully_paid_count,
    }


# ── Monthly Summary for Charts ──


@router.get("/monthly-summary")
async def monthly_summary(db: Session = Depends(get_db)) -> list[dict]:
    """Return monthly income/expense totals for chart display."""
    entries = db.scalars(select(MoneyEntry).order_by(MoneyEntry.entry_date)).all()

    monthly: dict[str, dict[str, float]] = defaultdict(lambda: {"income": 0.0, "expense": 0.0})
    for e in entries:
        key = e.entry_date.strftime("%Y-%m")
        monthly[key][e.direction.value] += float(e.amount)

    result = []
    for month_key in sorted(monthly.keys()):
        d = monthly[month_key]
        result.append({
            "month": month_key,
            "income": round(d["income"], 2),
            "expense": round(d["expense"], 2),
        })
    return result


# ── CSV Report ──


def _fmt(val: object) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime):
        return val.strftime("%Y-%m-%d %H:%M")
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, Decimal):
        return str(round(val, 2))
    return str(val)


@router.get("/report/csv")
async def download_csv_report(db: Session = Depends(get_db)) -> StreamingResponse:
    output = io.StringIO()
    writer = csv.writer(output)

    # ── Financial Summary ──
    projects = list(db.scalars(select(Project)).all())
    total_agreed = sum(p.agreed_price for p in projects)
    total_earned = sum(p.paid_amount for p in projects)
    debt = max(total_agreed - total_earned, 0)
    total_hours = sum(p.tracked_minutes for p in projects) / 60
    avg_rate = round(total_earned / total_hours, 2) if total_hours > 0 else 0
    payment_pct = round((total_earned / total_agreed) * 100, 1) if total_agreed > 0 else 0

    writer.writerow(["=== MOLIYAVIY HISOBOT ==="])
    writer.writerow([])
    writer.writerow(["Ko'rsatkich", "Qiymat"])
    writer.writerow(["Jami shartnoma", f"${_fmt(total_agreed)}"])
    writer.writerow(["To'langan", f"${_fmt(total_earned)}"])
    writer.writerow(["Qarzdorlik", f"${_fmt(debt)}"])
    writer.writerow(["To'lov ko'rsatkichi", f"{payment_pct}%"])
    writer.writerow(["Ishlangan soat", f"{_fmt(total_hours)}"])
    writer.writerow(["O'rtacha soatlik", f"${_fmt(avg_rate)}/soat"])

    # ── Projects ──
    writer.writerow([])
    writer.writerow(["=== LOYIHALAR ==="])
    writer.writerow([])
    writer.writerow(["Mijoz", "Loyiha", "Holat", "Shartnoma ($)", "To'langan ($)", "Ishlangan (soat)"])
    for p in projects:
        writer.writerow([
            p.client_name, p.title, p.status,
            _fmt(p.agreed_price), _fmt(p.paid_amount),
            round(p.tracked_minutes / 60, 1),
        ])

    # ── Goals ──
    goals = list(db.scalars(
        select(Goal).options(joinedload(Goal.allocations)).order_by(desc(Goal.created_at))
    ).unique().all())

    writer.writerow([])
    writer.writerow(["=== MAQSADLAR ==="])
    writer.writerow([])
    writer.writerow(["Sarlavha", "Tavsif", "Maqsad ($)", "Yig'ilgan ($)", "Progress", "Muddat"])
    for g in goals:
        target_f = float(g.target_amount)
        saved_f = float(g.saved_amount)
        pct = min(100, round((saved_f / target_f) * 100, 1)) if target_f > 0 else 0
        writer.writerow([
            g.title,
            g.description or "",
            _fmt(g.target_amount),
            _fmt(g.saved_amount),
            f"{pct}%",
            _fmt(g.deadline),
        ])

    # ── Goal Allocations ──
    writer.writerow([])
    writer.writerow(["Ajratma foizlari:"])
    writer.writerow(["Maqsad", "Buyurtma turi", "Foiz"])
    for g in goals:
        for a in g.allocations:
            writer.writerow([
                g.title,
                a.keyword_group or "Barcha buyurtmalar",
                f"{a.percentage}%",
            ])

    # ── Money entries ──
    money_entries = list(db.scalars(
        select(MoneyEntry).order_by(desc(MoneyEntry.entry_date))
    ).all())

    writer.writerow([])
    writer.writerow(["=== KIRIM/CHIQIM ==="])
    writer.writerow([])
    writer.writerow(["Sana", "Yo'nalish", "Summa", "Valyuta", "Kategoriya", "Izoh"])
    for m in money_entries:
        writer.writerow([
            _fmt(m.entry_date),
            m.direction,
            _fmt(m.amount),
            m.currency,
            m.category,
            m.note,
        ])

    writer.writerow([])
    writer.writerow([f"Hisobot yaratildi: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}"])

    output.seek(0)
    filename = f"moliyaviy_hisobot_{date.today().isoformat()}.csv"

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
