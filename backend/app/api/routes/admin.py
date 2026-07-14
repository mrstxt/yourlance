"""Admin panel API endpointlari — CRM foydalanuvchilarni boshqarish va audit log."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import require_admin
from app.db.session import get_db
from app.models.admin import AuditLog
from app.models.user import User

router = APIRouter(dependencies=[Depends(require_admin)])


class UserListItem(BaseModel):
    id: str
    email: str
    full_name: str
    is_active: bool
    trial_start_date: str | None = None
    trial_days: int = 14
    trial_remaining_days: int = 14
    trial_expired: bool = False
    created_at: str | None = None
    last_active: str | None = None


class UserListResponse(BaseModel):
    total: int
    page: int
    limit: int
    total_active: int
    total_inactive: int
    total_trial_expired: int
    users: list[UserListItem]


class UserStatusUpdate(BaseModel):
    is_active: bool


class AuditLogItem(BaseModel):
    id: str
    actor: str
    action: str
    resource_type: str
    resource_id: str | None = None
    details: str | None = None
    ip_address: str | None = None
    timestamp: str


class AuditLogResponse(BaseModel):
    total: int
    page: int
    limit: int
    entries: list[AuditLogItem]


class AdminPlatformStats(BaseModel):
    total_crm_users: int
    active_crm_users: int
    trial_expired_users: int
    total_telegram_users: int
    total_conversations: int
    total_messages: int
    bot_connected: int
    active_today: int
    weekly_growth: list[dict]


def _log_audit(db: Session, actor: str, action: str, resource_type: str, resource_id: str | None = None, details: str | None = None, ip_address: str | None = None) -> None:
    """Audit logga yozuv qo'shish."""
    log = AuditLog(
        actor=actor,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        details=details,
        ip_address=ip_address,
    )
    db.add(log)


@router.get("/admin/users", response_model=UserListResponse)
async def admin_users_list(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None, description="Email yoki ism bo'yicha qidirish"),
    status: str | None = Query(default=None, description="active / inactive / trial_expired"),
    db: Session = Depends(get_db),
) -> UserListResponse:
    """CRM foydalanuvchilari ro'yxati."""
    offset = (page - 1) * limit
    today = date.today()

    stmt = select(User).order_by(User.created_at.desc())

    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            User.email.ilike(term) | User.full_name.ilike(term)
        )

    if status == "active":
        stmt = stmt.where(User.is_active == True)
    elif status == "inactive":
        stmt = stmt.where(User.is_active == False)
    elif status == "trial_expired":
        stmt = stmt.where(
            User.trial_start_date + timedelta(days=User.trial_days) < today
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    users = db.scalars(stmt.offset(offset).limit(limit)).all()

    result: list[UserListItem] = []
    for u in users:
        trial_end = u.trial_start_date + timedelta(days=u.trial_days) if u.trial_start_date else today
        remaining = max(0, (trial_end - today).days) if u.trial_start_date else 0
        expired = today > trial_end if u.trial_start_date else False

        result.append(UserListItem(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            is_active=u.is_active,
            trial_start_date=str(u.trial_start_date) if u.trial_start_date else None,
            trial_days=u.trial_days,
            trial_remaining_days=remaining,
            trial_expired=expired,
            created_at=str(u.created_at) if u.created_at else None,
            last_active=None,
        ))

    # Aggregate stats
    today = date.today()
    total_active = db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    total_inactive = db.scalar(select(func.count(User.id)).where(User.is_active == False)) or 0
    total_trial_expired = db.scalar(
        select(func.count(User.id)).where(
            User.trial_start_date + timedelta(days=User.trial_days) < today
        )
    ) or 0

    return UserListResponse(
        total=total,
        page=page,
        limit=limit,
        total_active=total_active,
        total_inactive=total_inactive,
        total_trial_expired=total_trial_expired,
        users=result,
    )


@router.patch("/admin/users/{user_id}/status", response_model=dict)
async def admin_update_user_status(
    user_id: str,
    payload: UserStatusUpdate,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Foydalanuvchini faollashtirish yoki bloklash."""
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")

    old_status = user.is_active
    user.is_active = payload.is_active
    db.flush()

    _log_audit(
        db=db,
        actor=admin_email,
        action="user_status_changed",
        resource_type="user",
        resource_id=user.id,
        details=f"Status o'zgartirildi: {old_status} → {payload.is_active}",
        ip_address=request.client.host if request.client else None,
    )

    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.get("/admin/audit-log", response_model=AuditLogResponse)
async def admin_audit_log(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    action: str | None = Query(default=None, description="Action filtri"),
    actor: str | None = Query(default=None, description="Kim tomonidan"),
    resource_type: str | None = Query(default=None, description="Resurs turi"),
    db: Session = Depends(get_db),
) -> AuditLogResponse:
    """Audit log yozuvlari."""
    offset = (page - 1) * limit

    stmt = select(AuditLog).order_by(AuditLog.timestamp.desc())

    if action:
        stmt = stmt.where(AuditLog.action == action.strip())
    if actor:
        stmt = stmt.where(AuditLog.actor.ilike(f"%{actor.strip()}%"))
    if resource_type:
        stmt = stmt.where(AuditLog.resource_type == resource_type.strip())

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    entries = db.scalars(stmt.offset(offset).limit(limit)).all()

    return AuditLogResponse(
        total=total,
        page=page,
        limit=limit,
        entries=[
            AuditLogItem(
                id=e.id,
                actor=e.actor,
                action=e.action,
                resource_type=e.resource_type,
                resource_id=e.resource_id,
                details=e.details,
                ip_address=e.ip_address,
                timestamp=e.timestamp.isoformat(),
            )
            for e in entries
        ],
    )


@router.get("/admin/platform-stats", response_model=AdminPlatformStats)
async def admin_platform_stats(db: Session = Depends(get_db)) -> AdminPlatformStats:
    """Admin dashboard uchun umumiy platforma statistikasi."""
    today = date.today()
    week_ago = today - timedelta(days=7)

    # CRM users
    total_crm = db.scalar(select(func.count(User.id))) or 0
    active_crm = db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    trial_expired = db.scalar(
        select(func.count(User.id)).where(
            User.trial_start_date + timedelta(days=User.trial_days) < today
        )
    ) or 0

    # Telegram platform stats
    try:
        from app.models.memory import BotConversation, BotMemoryEntry, PlatformUser

        total_tg_users = db.scalar(select(func.count(PlatformUser.id))) or 0
        total_convs = db.scalar(select(func.count(BotConversation.id))) or 0
        total_msgs = db.scalar(select(func.count(BotMemoryEntry.id))) or 0
        bot_conn = db.scalar(
            select(func.count(PlatformUser.id)).where(PlatformUser.bot_connected == True)
        ) or 0
        active_today = db.scalar(
            select(func.count(PlatformUser.id)).where(
                PlatformUser.last_active_at >= datetime.now(timezone.utc) - timedelta(days=1)
            )
        ) or 0

        # Weekly growth
        from app.models.memory import DailyPlatformStats

        weekly = db.scalars(
            select(DailyPlatformStats)
            .where(DailyPlatformStats.stat_date >= week_ago)
            .order_by(DailyPlatformStats.stat_date.asc())
        ).all()
        weekly_growth = [
            {
                "date": s.stat_date.isoformat(),
                "new_users": s.new_users,
                "active_users": s.active_users,
                "new_messages": s.new_messages,
            }
            for s in weekly
        ]
    except Exception:
        total_tg_users = total_convs = total_msgs = bot_conn = active_today = 0
        weekly_growth = []

    return AdminPlatformStats(
        total_crm_users=total_crm,
        active_crm_users=active_crm,
        trial_expired_users=trial_expired,
        total_telegram_users=total_tg_users,
        total_conversations=total_convs,
        total_messages=total_msgs,
        bot_connected=bot_conn,
        active_today=active_today,
        weekly_growth=weekly_growth,
    )
