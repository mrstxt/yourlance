"""Admin panel API endpointlari — to'liq boshqaruv paneli."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
import bcrypt as _bcrypt
from pydantic import BaseModel, Field
from sqlalchemy import func, select, delete
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import require_admin, create_access_token, decode_access_token, verify_admin_credentials
from app.db.session import get_db
from app.admin.models import AuditLog, TariffPlan, AdminUser, UserSubscription
from app.bot.models.monitoring import AppSetting
from app.bot.models.telegram_profile import TelegramProfileConnection
from app.shared.models.user import User

router = APIRouter(dependencies=[Depends(require_admin)])


# ═══════════════════════════════════════════════════════════════════════
# HELPER
# ═══════════════════════════════════════════════════════════════════════

def _log_audit(db: Session, actor: str, action: str, resource_type: str,
               resource_id: str | None = None, details: str | None = None,
               ip_address: str | None = None) -> None:
    log = AuditLog(
        actor=actor, action=action, resource_type=resource_type,
        resource_id=resource_id, details=details, ip_address=ip_address,
    )
    db.add(log)


def _get_app_setting(db: Session, key: str) -> str:
    setting = db.get(AppSetting, key)
    return setting.value if setting else ""


def _set_app_setting(db: Session, key: str, value: str) -> None:
    setting = db.get(AppSetting, key)
    if setting:
        setting.value = value
    else:
        setting = AppSetting(key=key, value=value)
        db.add(setting)


# ═══════════════════════════════════════════════════════════════════════
# 1. ADMIN PROFIL SOZLAMALARI
# ═══════════════════════════════════════════════════════════════════════

class AdminProfileOut(BaseModel):
    email: str
    username: str
    full_name: str
    role: str
    last_login_at: str | None = None


class AdminProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)
    email: str | None = Field(default=None, max_length=255)


class AdminPasswordChange(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=6, max_length=256)


@router.get("/admin/profile", response_model=AdminProfileOut)
async def admin_get_profile(
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProfileOut:
    """Admin profil ma'lumotlarini olish."""
    # First check AdminUser table, fallback to env config
    admin_user = db.scalar(
        select(AdminUser).where(AdminUser.email == admin_email)
    )
    if admin_user:
        return AdminProfileOut(
            email=admin_user.email,
            username=admin_user.username,
            full_name=admin_user.full_name,
            role=admin_user.role,
            last_login_at=admin_user.last_login_at.isoformat() if admin_user.last_login_at else None,
        )
    # Fallback: env admin
    return AdminProfileOut(
        email=settings.admin_email or settings.admin_username or "admin",
        username=settings.admin_username or "admin",
        full_name="Super Admin",
        role="superadmin",
    )


@router.patch("/admin/profile", response_model=AdminProfileOut)
async def admin_update_profile(
    payload: AdminProfileUpdate,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProfileOut:
    """Admin profilini yangilash."""
    admin_user = db.scalar(
        select(AdminUser).where(AdminUser.email == admin_email)
    )
    if admin_user:
        if payload.full_name is not None:
            admin_user.full_name = payload.full_name
        if payload.email is not None:
            old_email = admin_user.email
            admin_user.email = payload.email.strip().lower()
            _log_audit(db, admin_email, "admin_email_changed",
                       "admin_user", admin_user.id,
                       f"Email o'zgartirildi: {old_email} → {admin_user.email}",
                       request.client.host if request.client else None)
        db.commit()
        db.refresh(admin_user)
        return AdminProfileOut(
            email=admin_user.email, username=admin_user.username,
            full_name=admin_user.full_name, role=admin_user.role,
            last_login_at=admin_user.last_login_at.isoformat() if admin_user.last_login_at else None,
        )

    # If using env admin, can't update profile via API
    raise HTTPException(status_code=400, detail="Faqat DB dagi adminlar profilini o'zgartira oladi. Super admin sozlamalari .env faylida.")


@router.post("/admin/change-password", response_model=dict)
async def admin_change_password(
    payload: AdminPasswordChange,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Admin parolini o'zgartirish."""
    admin_user = db.scalar(
        select(AdminUser).where(AdminUser.email == admin_email)
    )
    if not admin_user:
        raise HTTPException(status_code=400, detail="Faqat DB dagi adminlar parol o'zgartira oladi")

    if not _bcrypt.checkpw(payload.current_password.encode('utf-8'), admin_user.hashed_password.encode('utf-8')):
        raise HTTPException(status_code=403, detail="Joriy parol noto'g'ri")

    admin_user.hashed_password = _bcrypt.hashpw(payload.new_password.encode('utf-8'), _bcrypt.gensalt()).decode('utf-8')
    _log_audit(db, admin_email, "admin_password_changed",
               "admin_user", admin_user.id, "Parol o'zgartirildi",
               request.client.host if request.client else None)
    db.commit()
    return {"success": True, "message": "✅ Parol muvaffaqiyatli o'zgartirildi"}


# ═══════════════════════════════════════════════════════════════════════
# 2. ADMIN TAYINLASH (AdminUser CRUD)
# ═══════════════════════════════════════════════════════════════════════

class AdminUserCreate(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    username: str = Field(min_length=3, max_length=100)
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=6, max_length=256)
    role: str = Field(default="admin", max_length=30)


class AdminUserOut(BaseModel):
    id: str
    email: str
    username: str
    full_name: str
    role: str
    is_active: bool
    last_login_at: str | None = None
    created_at: str | None = None


@router.get("/admin/admins", response_model=list[AdminUserOut])
async def admin_list_admins(
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> list[AdminUserOut]:
    """Barcha adminlarni ro'yxatlash."""
    admins = db.scalars(select(AdminUser).order_by(AdminUser.created_at.desc())).all()
    return [
        AdminUserOut(
            id=a.id, email=a.email, username=a.username,
            full_name=a.full_name, role=a.role, is_active=a.is_active,
            last_login_at=a.last_login_at.isoformat() if a.last_login_at else None,
            created_at=a.created_at.isoformat() if a.created_at else None,
        )
        for a in admins
    ]


@router.post("/admin/admins", response_model=AdminUserOut, status_code=201)
async def admin_create_admin(
    payload: AdminUserCreate,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUserOut:
    """Yangi admin yaratish (tayinlash)."""
    existing_email = db.scalar(select(AdminUser).where(AdminUser.email == payload.email.strip().lower()))
    if existing_email:
        raise HTTPException(status_code=409, detail="Bu email bilan admin allaqachon mavjud")

    existing_username = db.scalar(select(AdminUser).where(AdminUser.username == payload.username.strip()))
    if existing_username:
        raise HTTPException(status_code=409, detail="Bu username bilan admin allaqachon mavjud")

    admin_user = AdminUser(
        email=payload.email.strip().lower(),
        username=payload.username.strip(),
        full_name=payload.full_name.strip(),
        hashed_password=_bcrypt.hashpw(payload.password.encode('utf-8'), _bcrypt.gensalt()).decode('utf-8'),
        role=payload.role,
    )
    db.add(admin_user)
    db.flush()

    _log_audit(db, admin_email, "admin_created", "admin_user",
               admin_user.id,
               f"Yangi admin: {admin_user.email} ({admin_user.role})",
               request.client.host if request.client else None)
    db.commit()
    db.refresh(admin_user)

    return AdminUserOut(
        id=admin_user.id, email=admin_user.email, username=admin_user.username,
        full_name=admin_user.full_name, role=admin_user.role,
        is_active=admin_user.is_active,
        created_at=admin_user.created_at.isoformat() if admin_user.created_at else None,
    )


@router.patch("/admin/admins/{admin_id}/status", response_model=dict)
async def admin_toggle_admin_status(
    admin_id: str,
    payload: dict,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Adminni faollashtirish yoki bloklash."""
    admin_user = db.get(AdminUser, admin_id)
    if not admin_user:
        raise HTTPException(status_code=404, detail="Admin topilmadi")
    if admin_user.email == admin_email:
        raise HTTPException(status_code=400, detail="O'zingizni bloklay olmaysiz")

    is_active = payload.get("is_active", True)
    old_status = admin_user.is_active
    admin_user.is_active = is_active

    _log_audit(db, admin_email, "admin_status_changed", "admin_user",
               admin_user.id,
               f"Status: {old_status} → {is_active}",
               request.client.host if request.client else None)
    db.commit()

    return {"id": admin_user.id, "is_active": admin_user.is_active, "email": admin_user.email}


# ═══════════════════════════════════════════════════════════════════════
# 3. CRM USER MANAGEMENT (existing)
# ═══════════════════════════════════════════════════════════════════════

class UserListItem(BaseModel):
    id: str
    email: str
    full_name: str
    username: str | None = None
    is_active: bool
    trial_start_date: str | None = None
    trial_days: int = 14
    trial_remaining_days: int = 14
    trial_expired: bool = False
    subscription_plan: str | None = None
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


@router.get("/admin/users", response_model=UserListResponse)
async def admin_users_list(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> UserListResponse:
    """CRM foydalanuvchilari ro'yxati (tarif ma'lumoti bilan)."""
    offset = (page - 1) * limit
    today = date.today()

    stmt = select(User).order_by(User.created_at.desc())

    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(User.email.ilike(term) | User.full_name.ilike(term))

    if status == "active":
        stmt = stmt.where(User.is_active == True)
    elif status == "inactive":
        stmt = stmt.where(User.is_active == False)
    elif status == "trial_expired":
        # Load all and filter in Python (timedelta needs Python int, not InstrumentedAttribute)
        all_users = db.scalars(select(User)).all()
        expired_ids = [
            u.id for u in all_users
            if u.trial_start_date and (today > u.trial_start_date + timedelta(days=u.trial_days))
        ]
        stmt = stmt.where(User.id.in_(expired_ids))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    users = db.scalars(stmt.offset(offset).limit(limit)).all()

    result: list[UserListItem] = []
    for u in users:
        trial_end = u.trial_start_date + timedelta(days=u.trial_days) if u.trial_start_date else today
        remaining = max(0, (trial_end - today).days) if u.trial_start_date else 0
        expired = today > trial_end if u.trial_start_date else False

        # Get user's active subscription plan name
        sub = db.scalar(
            select(UserSubscription).where(
                UserSubscription.user_id == u.id,
                UserSubscription.is_active == True,
            )
        )
        plan_name = None
        if sub:
            plan = db.get(TariffPlan, sub.tariff_plan_id)
            if plan:
                plan_name = plan.name

        result.append(UserListItem(
            id=u.id, email=u.email, full_name=u.full_name,
            username=u.username,
            is_active=u.is_active,
            trial_start_date=str(u.trial_start_date) if u.trial_start_date else None,
            trial_days=u.trial_days, trial_remaining_days=remaining,
            trial_expired=expired, subscription_plan=plan_name,
            created_at=str(u.created_at) if u.created_at else None,
        ))

    total_active = db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    total_inactive = db.scalar(select(func.count(User.id)).where(User.is_active == False)) or 0
    # Count trial expired in Python (InstrumentedAttribute can't be used in timedelta)
    all_users_for_count = db.scalars(select(User)).all()
    total_trial_expired = sum(
        1 for u in all_users_for_count
        if u.trial_start_date and (today > u.trial_start_date + timedelta(days=u.trial_days))
    ) or 0

    return UserListResponse(
        total=total, page=page, limit=limit,
        total_active=total_active, total_inactive=total_inactive,
        total_trial_expired=total_trial_expired, users=result,
    )


@router.patch("/admin/users/{user_id}/status", response_model=dict)
async def admin_update_user_status(
    user_id: str, payload: UserStatusUpdate,
    request: Request, admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")

    old_status = user.is_active
    user.is_active = payload.is_active
    _log_audit(db, admin_email, "user_status_changed", "user", user.id,
               f"Status: {old_status} → {payload.is_active}",
               request.client.host if request.client else None)
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


# ═══════════════════════════════════════════════════════════════════════
# 4. AUDIT LOG (existing, improved)
# ═══════════════════════════════════════════════════════════════════════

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


@router.get("/admin/audit-log", response_model=AuditLogResponse)
async def admin_audit_log(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    action: str | None = None,
    actor: str | None = None,
    resource_type: str | None = None,
    db: Session = Depends(get_db),
) -> AuditLogResponse:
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
        total=total, page=page, limit=limit,
        entries=[AuditLogItem(
            id=e.id, actor=e.actor, action=e.action,
            resource_type=e.resource_type, resource_id=e.resource_id,
            details=e.details, ip_address=e.ip_address,
            timestamp=e.timestamp.isoformat(),
        ) for e in entries],
    )


# ═══════════════════════════════════════════════════════════════════════
# 5. TARIFF PLAN CRUD
# ═══════════════════════════════════════════════════════════════════════

class TariffPlanIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    slug: str = Field(min_length=1, max_length=50)
    description: str | None = Field(default=None, max_length=2000)
    price_monthly: float = Field(default=0, ge=0)
    price_yearly: float = Field(default=0, ge=0)
    trial_days: int = Field(default=14, ge=0)
    max_leads: int = Field(default=50, ge=0)
    max_projects: int = Field(default=10, ge=0)
    max_team_members: int = Field(default=1, ge=1)
    telegram_monitoring: bool = False
    telegram_profile_session: bool = False
    analytics_enabled: bool = True
    csv_export: bool = False
    bot_memory_access: bool = False
    api_access: bool = False
    is_active: bool = True
    is_default: bool = False
    sort_order: int = 0
    features: str | None = None


class TariffPlanOut(BaseModel):
    id: str
    name: str
    slug: str
    description: str | None = None
    price_monthly: float
    price_yearly: float
    trial_days: int
    max_leads: int
    max_projects: int
    max_team_members: int
    telegram_monitoring: bool
    telegram_profile_session: bool
    analytics_enabled: bool
    csv_export: bool
    bot_memory_access: bool
    api_access: bool
    is_active: bool
    is_default: bool
    sort_order: int
    features: str | None = None
    created_at: str | None = None


@router.get("/admin/tariffs", response_model=list[TariffPlanOut])
async def admin_list_tariffs(
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> list[TariffPlanOut]:
    """Barcha tarif rejalarini olish."""
    plans = db.scalars(select(TariffPlan).order_by(TariffPlan.sort_order.asc())).all()
    return [_plan_to_out(p) for p in plans]


@router.get("/admin/tariffs/{plan_id}", response_model=TariffPlanOut)
async def admin_get_tariff(
    plan_id: str,
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> TariffPlanOut:
    plan = db.get(TariffPlan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Tarif topilmadi")
    return _plan_to_out(plan)


@router.post("/admin/tariffs", response_model=TariffPlanOut, status_code=201)
async def admin_create_tariff(
    payload: TariffPlanIn,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> TariffPlanOut:
    """Yangi tarif rejasini yaratish."""
    existing = db.scalar(select(TariffPlan).where(
        (TariffPlan.slug == payload.slug.strip()) | (TariffPlan.name == payload.name.strip())
    ))
    if existing:
        raise HTTPException(status_code=409, detail="Bu nom yoki slug bilan tarif allaqachon mavjud")

    plan = TariffPlan(
        name=payload.name.strip(),
        slug=payload.slug.strip(),
        description=payload.description,
        price_monthly=Decimal(str(payload.price_monthly)),
        price_yearly=Decimal(str(payload.price_yearly)),
        trial_days=payload.trial_days,
        max_leads=payload.max_leads,
        max_projects=payload.max_projects,
        max_team_members=payload.max_team_members,
        telegram_monitoring=payload.telegram_monitoring,
        telegram_profile_session=payload.telegram_profile_session,
        analytics_enabled=payload.analytics_enabled,
        csv_export=payload.csv_export,
        bot_memory_access=payload.bot_memory_access,
        api_access=payload.api_access,
        is_active=payload.is_active,
        is_default=payload.is_default,
        sort_order=payload.sort_order,
        features=payload.features,
    )
    db.add(plan)
    db.flush()

    _log_audit(db, admin_email, "tariff_created", "tariff", plan.id,
               f"Yangi tarif: {plan.name} (${plan.price_monthly})",
               request.client.host if request.client else None)
    db.commit()
    db.refresh(plan)
    return _plan_to_out(plan)


@router.patch("/admin/tariffs/{plan_id}", response_model=TariffPlanOut)
async def admin_update_tariff(
    plan_id: str, payload: TariffPlanIn,
    request: Request, admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> TariffPlanOut:
    """Tarif rejasini yangilash."""
    plan = db.get(TariffPlan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Tarif topilmadi")

    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "price_monthly":
            setattr(plan, field, Decimal(str(value)))
        elif field == "price_yearly":
            setattr(plan, field, Decimal(str(value)))
        else:
            setattr(plan, field, value)

    _log_audit(db, admin_email, "tariff_updated", "tariff", plan.id,
               f"Tarif yangilandi: {plan.name}",
               request.client.host if request.client else None)
    db.commit()
    db.refresh(plan)
    return _plan_to_out(plan)


@router.delete("/admin/tariffs/{plan_id}", response_model=dict)
async def admin_delete_tariff(
    plan_id: str,
    request: Request, admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Tarif rejasini o'chirish."""
    plan = db.get(TariffPlan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Tarif topilmadi")

    _log_audit(db, admin_email, "tariff_deleted", "tariff", plan.id,
               f"Tarif o'chirildi: {plan.name}",
               request.client.host if request.client else None)
    db.delete(plan)
    db.commit()
    return {"deleted": True, "slug": plan.slug}


def _plan_to_out(plan: TariffPlan) -> TariffPlanOut:
    return TariffPlanOut(
        id=plan.id, name=plan.name, slug=plan.slug,
        description=plan.description,
        price_monthly=float(plan.price_monthly),
        price_yearly=float(plan.price_yearly),
        trial_days=plan.trial_days,
        max_leads=plan.max_leads, max_projects=plan.max_projects,
        max_team_members=plan.max_team_members,
        telegram_monitoring=plan.telegram_monitoring,
        telegram_profile_session=plan.telegram_profile_session,
        analytics_enabled=plan.analytics_enabled,
        csv_export=plan.csv_export,
        bot_memory_access=plan.bot_memory_access,
        api_access=plan.api_access,
        is_active=plan.is_active, is_default=plan.is_default,
        sort_order=plan.sort_order, features=plan.features,
        created_at=plan.created_at.isoformat() if plan.created_at else None,
    )


# ═══════════════════════════════════════════════════════════════════════
# 6. USER SUBSCRIPTIONS
# ═══════════════════════════════════════════════════════════════════════

class SubscriptionOut(BaseModel):
    id: str
    user_id: str
    user_email: str | None = None
    tariff_plan_id: str
    tariff_name: str | None = None
    start_date: str
    end_date: str
    is_active: bool
    auto_renew: bool
    price_paid: float
    currency: str


@router.get("/admin/subscriptions", response_model=list[SubscriptionOut])
async def admin_list_subscriptions(
    db: Session = Depends(get_db),
) -> list[SubscriptionOut]:
    """Barcha obunalarni ro'yxatlash."""
    subs = db.scalars(
        select(UserSubscription).order_by(UserSubscription.start_date.desc())
    ).all()

    result = []
    for sub in subs:
        user = db.get(User, sub.user_id)
        plan = db.get(TariffPlan, sub.tariff_plan_id)
        result.append(SubscriptionOut(
            id=sub.id, user_id=sub.user_id,
            user_email=user.email if user else None,
            tariff_plan_id=sub.tariff_plan_id,
            tariff_name=plan.name if plan else None,
            start_date=sub.start_date.isoformat(),
            end_date=sub.end_date.isoformat(),
            is_active=sub.is_active, auto_renew=sub.auto_renew,
            price_paid=float(sub.price_paid),
            currency=sub.currency,
        ))
    return result


@router.patch("/admin/subscriptions/{sub_id}", response_model=SubscriptionOut)
async def admin_update_subscription(
    sub_id: str,
    payload: dict,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SubscriptionOut:
    """Obunani yangilash (faollashtirish/o'chirish, auto_renew)."""
    sub = db.get(UserSubscription, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Obuna topilmadi")

    if "is_active" in payload:
        sub.is_active = payload["is_active"]
    if "auto_renew" in payload:
        sub.auto_renew = payload["auto_renew"]
    if "end_date" in payload:
        from datetime import date as dt_date
        sub.end_date = dt_date.fromisoformat(payload["end_date"])

    _log_audit(db, admin_email, "subscription_updated", "subscription", sub.id,
               f"Obuna yangilandi: active={sub.is_active}, auto_renew={sub.auto_renew}",
               request.client.host if request.client else None)
    db.commit()
    db.refresh(sub)

    user = db.get(User, sub.user_id)
    plan = db.get(TariffPlan, sub.tariff_plan_id)
    return SubscriptionOut(
        id=sub.id, user_id=sub.user_id, user_email=user.email if user else None,
        tariff_plan_id=sub.tariff_plan_id, tariff_name=plan.name if plan else None,
        start_date=sub.start_date.isoformat(), end_date=sub.end_date.isoformat(),
        is_active=sub.is_active, auto_renew=sub.auto_renew,
        price_paid=float(sub.price_paid), currency=sub.currency,
    )


@router.delete("/admin/subscriptions/{sub_id}", response_model=dict)
async def admin_delete_subscription(
    sub_id: str,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Obunani o'chirish."""
    sub = db.get(UserSubscription, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Obuna topilmadi")

    _log_audit(db, admin_email, "subscription_deleted", "subscription", sub.id,
               f"Obuna o'chirildi: user={sub.user_id}",
               request.client.host if request.client else None)
    db.delete(sub)
    db.commit()
    return {"deleted": True}


@router.post("/admin/subscriptions", response_model=SubscriptionOut, status_code=201)
async def admin_create_subscription(
    payload: dict,
    request: Request, admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SubscriptionOut:
    """Foydalanuvchiga obuna yaratish (admin tomonidan)."""
    user_id = payload.get("user_id")
    plan_id = payload.get("tariff_plan_id")
    if not user_id or not plan_id:
        raise HTTPException(status_code=400, detail="user_id va tariff_plan_id kerak")

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")
    plan = db.get(TariffPlan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Tarif topilmadi")

    today = date.today()
    end_date = today + timedelta(days=30)

    sub = UserSubscription(
        user_id=user_id, tariff_plan_id=plan_id,
        start_date=today, end_date=end_date,
        is_active=True, auto_renew=payload.get("auto_renew", False),
        price_paid=Decimal(str(payload.get("price_paid", plan.price_monthly))),
        currency=payload.get("currency", "USD"),
    )
    db.add(sub)
    db.flush()

    _log_audit(db, admin_email, "subscription_created", "subscription", sub.id,
               f"Obuna: {user.email} → {plan.name}",
               request.client.host if request.client else None)
    db.commit()
    db.refresh(sub)

    return SubscriptionOut(
        id=sub.id, user_id=sub.user_id, user_email=user.email,
        tariff_plan_id=sub.tariff_plan_id, tariff_name=plan.name,
        start_date=sub.start_date.isoformat(), end_date=sub.end_date.isoformat(),
        is_active=sub.is_active, auto_renew=sub.auto_renew,
        price_paid=float(sub.price_paid), currency=sub.currency,
    )


# ═══════════════════════════════════════════════════════════════════════
# 7. TELEGRAM BOT SOZLAMALARI (existing, improved)
# ═══════════════════════════════════════════════════════════════════════

class TelegramConfigIn(BaseModel):
    bot_token: str = Field("", max_length=256)
    webhook_secret: str = Field("", max_length=256)
    owner_user_id: str = Field("", max_length=128)
    bot_username: str | None = Field(default=None, max_length=128)
    profile_auto_reply_enabled: bool = False
    profile_auto_reply_text: str = ""


class TelegramConfigOut(BaseModel):
    bot_token_configured: bool
    bot_token_preview: str = ""
    bot_username: str = ""
    webhook_secret_configured: bool
    owner_user_id_configured: bool
    webhook_url: str = ""
    profile_auto_reply_enabled: bool = False
    profile_auto_reply_text: str = ""


@router.get("/admin/telegram-config", response_model=TelegramConfigOut)
async def admin_get_telegram_config(db: Session = Depends(get_db)) -> TelegramConfigOut:
    bot_token = _get_app_setting(db, "telegram_bot_token")
    webhook_secret = _get_app_setting(db, "telegram_webhook_secret")
    owner_user_id = _get_app_setting(db, "telegram_owner_user_id")
    bot_username = _get_app_setting(db, "telegram_bot_username")
    auto_reply_enabled = _get_app_setting(db, "telegram_auto_reply_enabled")
    auto_reply_text = _get_app_setting(db, "telegram_auto_reply_text")

    # Fallback to env
    if not bot_token:
        bot_token = settings.telegram_bot_token or ""
    if not webhook_secret:
        webhook_secret = settings.telegram_webhook_secret or ""
    if not owner_user_id:
        owner_user_id = settings.telegram_owner_user_id or ""
    if not auto_reply_text:
        auto_reply_text = settings.telegram_profile_auto_reply_text or ""

    preview = bot_token[:12] + "..." + bot_token[-4:] if len(bot_token) > 20 else "✅"

    return TelegramConfigOut(
        bot_token_configured=bool(bot_token),
        bot_token_preview=preview,
        bot_username=bot_username,
        webhook_secret_configured=bool(webhook_secret),
        owner_user_id_configured=bool(owner_user_id),
        webhook_url=f"https://api.telegram.org/bot{bot_token[:15]}.../setWebhook" if bot_token else "",
        profile_auto_reply_enabled=auto_reply_enabled == "true",
        profile_auto_reply_text=auto_reply_text,
    )


@router.post("/admin/telegram-config", response_model=TelegramConfigOut)
async def admin_save_telegram_config(
    payload: TelegramConfigIn,
    request: Request, admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> TelegramConfigOut:
    if payload.bot_token:
        _set_app_setting(db, "telegram_bot_token", payload.bot_token.strip())
    if payload.webhook_secret:
        _set_app_setting(db, "telegram_webhook_secret", payload.webhook_secret.strip())
    if payload.owner_user_id:
        _set_app_setting(db, "telegram_owner_user_id", payload.owner_user_id.strip())
    if payload.bot_username is not None:
        _set_app_setting(db, "telegram_bot_username", payload.bot_username.strip())
    _set_app_setting(db, "telegram_auto_reply_enabled",
                     "true" if payload.profile_auto_reply_enabled else "false")
    if payload.profile_auto_reply_text:
        _set_app_setting(db, "telegram_auto_reply_text", payload.profile_auto_reply_text.strip())

    db.commit()
    _log_audit(db, admin_email, "telegram_config_updated", "telegram",
               details="Bot sozlamalari yangilandi",
               ip_address=request.client.host if request.client else None)
    return await admin_get_telegram_config(db)


@router.post("/admin/telegram-config/test", response_model=dict)
async def admin_test_telegram_config(
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    bot_token = _get_app_setting(db, "telegram_bot_token")
    if not bot_token:
        bot_token = settings.telegram_bot_token or ""
    if not bot_token:
        raise HTTPException(status_code=400, detail="Bot token sozlanmagan")

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(f"https://api.telegram.org/bot{bot_token}/getMe")
            data = resp.json()
            if data.get("ok"):
                bot_info = data.get("result", {})
                return {
                    "success": True, "bot_username": bot_info.get("username", ""),
                    "bot_name": bot_info.get("first_name", ""),
                    "can_connect": True,
                    "message": f"✅ Bot @{bot_info.get('username', '')} ga ulanish muvaffaqiyatli!",
                }
            return {
                "success": False,
                "message": f"❌ Telegram API xatosi: {data.get('description', 'Noma\'lum xato')}",
            }
    except httpx.HTTPError as exc:
        return {"success": False, "message": f"❌ Ulanish xatosi: {str(exc)}"}


# ═══════════════════════════════════════════════════════════════════════
# 8. BOT SETTINGS — Bot nomi, tavsifi, start xabari, komandalar
# ═══════════════════════════════════════════════════════════════════════

class BotSettingsIn(BaseModel):
    bot_name: str = Field(default="", max_length=128)
    bot_description: str = Field(default="", max_length=512)
    bot_short_description: str = Field(default="", max_length=120)
    start_message: str = Field(default="", max_length=4096)
    bot_commands: str = Field(default="", max_length=2000)  # JSON array: [{"command":"start","description":"..."}]


class BotSettingsOut(BaseModel):
    bot_name: str = ""
    bot_description: str = ""
    bot_short_description: str = ""
    start_message: str = ""
    bot_commands: str = "[]"
    bot_token_configured: bool = False
    bot_username: str = ""


@router.get("/admin/bot-settings", response_model=BotSettingsOut)
async def admin_get_bot_settings(
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> BotSettingsOut:
    """Bot sozlamalarini olish (nom, tavsif, start xabari, komandalar)."""
    bot_name = _get_app_setting(db, "bot_name")
    bot_description = _get_app_setting(db, "bot_description")
    bot_short_description = _get_app_setting(db, "bot_short_description")
    start_message = _get_app_setting(db, "bot_start_message")
    bot_commands = _get_app_setting(db, "bot_commands") or "[]"
    bot_username = _get_app_setting(db, "telegram_bot_username")
    bot_token = _get_app_setting(db, "telegram_bot_token")

    if not bot_token:
        bot_token = settings.telegram_bot_token or ""
    if not bot_username:
        bot_username = _get_app_setting(db, "telegram_bot_username")

    # Default start message if not set
    if not start_message:
        start_message = (
            "👋 Xush kelibsiz!\n\n"
            "Bu bot orqali siz Freelancer CRM ga ulanasiz.\n"
            "Bot sizning Telegram profilingizni CRM ga ulashda yordam beradi.\n\n"
            "📌 Sizning Telegram ID: {user_id}\n\n"
            "📱 **CRM ga ulanish:**\n"
            "1. CRM saytiga o'ting\n"
            "2. Ro'yxatdan o'ting yoki kiring\n"
            "3. Profil sozlamalarida «Telegram profilni ulash» bo'limiga kiring\n"
            "4. API ID, API Hash va telefon raqamingizni kiriting\n"
            "5. Bot orqali kelgan kodni tasdiqlang\n\n"
            "💡 API ma'lumotlarini my.telegram.org saytidan olishingiz mumkin."
        )

    return BotSettingsOut(
        bot_name=bot_name,
        bot_description=bot_description,
        bot_short_description=bot_short_description,
        start_message=start_message,
        bot_commands=bot_commands,
        bot_token_configured=bool(bot_token),
        bot_username=bot_username,
    )


@router.post("/admin/bot-settings", response_model=BotSettingsOut)
async def admin_save_bot_settings(
    payload: BotSettingsIn,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> BotSettingsOut:
    """Bot sozlamalarini saqlash va Telegram API ga yuborish."""
    if payload.bot_name:
        _set_app_setting(db, "bot_name", payload.bot_name.strip())
    if payload.bot_description:
        _set_app_setting(db, "bot_description", payload.bot_description.strip())
    if payload.bot_short_description:
        _set_app_setting(db, "bot_short_description", payload.bot_short_description.strip())
    if payload.start_message:
        _set_app_setting(db, "bot_start_message", payload.start_message.strip())
    if payload.bot_commands:
        _set_app_setting(db, "bot_commands", payload.bot_commands.strip())

    # Update Telegram API if bot token is available
    bot_token = _get_app_setting(db, "telegram_bot_token")
    if not bot_token:
        bot_token = settings.telegram_bot_token or ""

    if bot_token:
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                # Set bot name
                if payload.bot_name:
                    await client.post(
                        f"https://api.telegram.org/bot{bot_token}/setMyName",
                        json={"name": payload.bot_name.strip()}
                    )
                # Set bot description
                if payload.bot_description:
                    await client.post(
                        f"https://api.telegram.org/bot{bot_token}/setMyDescription",
                        json={"description": payload.bot_description.strip()}
                    )
                # Set bot short description
                if payload.bot_short_description:
                    await client.post(
                        f"https://api.telegram.org/bot{bot_token}/setMyShortDescription",
                        json={"short_description": payload.bot_short_description.strip()}
                    )
                # Set bot commands
                if payload.bot_commands and payload.bot_commands != "[]":
                    try:
                        import json as _json
                        commands = _json.loads(payload.bot_commands)
                        if isinstance(commands, list) and len(commands) > 0:
                            await client.post(
                                f"https://api.telegram.org/bot{bot_token}/setMyCommands",
                                json={"commands": commands}
                            )
                    except Exception:
                        pass  # Ignore invalid commands JSON
        except Exception:
            pass  # Don't fail if Telegram API is unreachable

    _log_audit(db, admin_email, "bot_settings_updated", "bot",
               details="Bot settings updated",
               ip_address=request.client.host if request.client else None)
    db.commit()
    return await admin_get_bot_settings(db)


# ═══════════════════════════════════════════════════════════════════════
# 9. BOT XOTIRASI VA SUHBAT MONITORINGI
# ═══════════════════════════════════════════════════════════════════════

class BotMemoryStatsOut(BaseModel):
    total_conversations: int
    total_messages: int
    unique_users: int
    conversations_today: int
    messages_today: int
    avg_messages_per_conversation: float
    sentiment_breakdown: dict[str, int] = {}
    category_breakdown: dict[str, int] = {}
    intent_breakdown: dict[str, int] = {}
    language_breakdown: dict[str, int] = {}
    top_keywords: list[dict] = []
    conversation_quality: dict[str, float] = {}


@router.get("/admin/bot/memory-stats", response_model=BotMemoryStatsOut)
async def admin_bot_memory_stats(
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> BotMemoryStatsOut:
    """Bot xotirasi va suhbatlar statistikasi."""
    try:
        from app.crm.models.memory import BotMemoryEntry, BotConversation

        today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

        total_convs = db.scalar(select(func.count(BotConversation.id))) or 0
        total_msgs = db.scalar(select(func.count(BotMemoryEntry.id))) or 0
        unique_users = db.scalar(
            select(func.count(func.distinct(BotMemoryEntry.user_telegram_id)))
        ) or 0
        convs_today = db.scalar(
            select(func.count(BotConversation.id)).where(
                BotConversation.started_at >= today_start
            )
        ) or 0
        msgs_today = db.scalar(
            select(func.count(BotMemoryEntry.id)).where(
                BotMemoryEntry.message_date >= today_start
            )
        ) or 0

        avg_msgs = round(total_msgs / max(1, total_convs), 1)

        # Sentiment breakdown (from analyzed entries)
        sentiment_rows = db.execute(
            select(BotMemoryEntry.sentiment, func.count(BotMemoryEntry.id))
            .where(BotMemoryEntry.sentiment.isnot(None))
            .group_by(BotMemoryEntry.sentiment)
        ).all()
        sentiment_breakdown = {row[0] or "unknown": row[1] for row in sentiment_rows}

        # Category breakdown
        cat_rows = db.execute(
            select(BotMemoryEntry.category, func.count(BotMemoryEntry.id))
            .where(BotMemoryEntry.category.isnot(None))
            .group_by(BotMemoryEntry.category)
        ).all()
        category_breakdown = {row[0] or "other": row[1] for row in cat_rows}

        # Intent breakdown
        intent_rows = db.execute(
            select(BotMemoryEntry.intent, func.count(BotMemoryEntry.id))
            .where(BotMemoryEntry.intent.isnot(None))
            .group_by(BotMemoryEntry.intent)
        ).all()
        intent_breakdown = {row[0] or "unknown": row[1] for row in intent_rows}

        # Language breakdown
        lang_rows = db.execute(
            select(BotMemoryEntry.language, func.count(BotMemoryEntry.id))
            .where(BotMemoryEntry.language.isnot(None))
            .group_by(BotMemoryEntry.language)
        ).all()
        language_breakdown = {row[0] or "unknown": row[1] for row in lang_rows}

        # Top keywords
        keyword_rows = db.execute(
            select(BotMemoryEntry.extracted_keywords, func.count(BotMemoryEntry.id))
            .where(BotMemoryEntry.extracted_keywords.isnot(None))
            .group_by(BotMemoryEntry.extracted_keywords)
            .order_by(func.count(BotMemoryEntry.id).desc())
            .limit(10)
        ).all()
        top_keywords = [
            {"keyword": row[0], "count": row[1]}
            for row in keyword_rows if row[0]
        ]

        # Conversation quality metrics
        completed_convs = db.scalar(
            select(func.count(BotConversation.id)).where(
                BotConversation.is_completed == True
            )
        ) or 0
        lead_convs = db.scalar(
            select(func.count(BotConversation.id)).where(
                BotConversation.lead_status.isnot(None)
            )
        ) or 0
        quality = {
            "completion_rate": round(completed_convs / max(1, total_convs) * 100, 1),
            "lead_generation_rate": round(lead_convs / max(1, total_convs) * 100, 1),
            "avg_messages_per_conversation": avg_msgs,
            "unique_users": unique_users,
        }

        return BotMemoryStatsOut(
            total_conversations=total_convs, total_messages=total_msgs,
            unique_users=unique_users, conversations_today=convs_today,
            messages_today=msgs_today, avg_messages_per_conversation=avg_msgs,
            sentiment_breakdown=sentiment_breakdown,
            category_breakdown=category_breakdown,
            intent_breakdown=intent_breakdown,
            language_breakdown=language_breakdown,
            top_keywords=top_keywords,
            conversation_quality=quality,
        )
    except Exception:
        return BotMemoryStatsOut(
            total_conversations=0, total_messages=0, unique_users=0,
            conversations_today=0, messages_today=0,
            avg_messages_per_conversation=0,
        )


class BotConversationOut(BaseModel):
    id: str
    user_name: str
    user_username: str | None = None
    chat_title: str
    message_count: int
    started_at: str
    last_message_at: str
    is_completed: bool
    summary: str | None = None
    outcome: str | None = None
    topics: str | None = None
    lead_status: str | None = None


@router.get("/admin/bot/conversations", response_model=list[BotConversationOut])
async def admin_bot_conversations(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    completed: bool | None = None,
    has_lead: bool | None = None,
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> list[BotConversationOut]:
    """Bot suhbatlari ro'yxati (conversation threads)."""
    try:
        from app.crm.models.memory import BotConversation

        offset = (page - 1) * limit
        stmt = select(BotConversation).order_by(BotConversation.last_message_at.desc())

        if completed is not None:
            stmt = stmt.where(BotConversation.is_completed == completed)
        if has_lead:
            stmt = stmt.where(BotConversation.lead_status.isnot(None))

        convs = db.scalars(stmt.offset(offset).limit(limit)).all()
        return [
            BotConversationOut(
                id=c.id, user_name=c.user_name, user_username=c.user_username,
                chat_title=c.chat_title, message_count=c.message_count,
                started_at=c.started_at.isoformat(),
                last_message_at=c.last_message_at.isoformat(),
                is_completed=c.is_completed, summary=c.summary,
                outcome=c.outcome, topics=c.topics, lead_status=c.lead_status,
            )
            for c in convs
        ]
    except Exception:
        return []


class ConversationMessageOut(BaseModel):
    id: str
    user_name: str
    message_text: str
    bot_reply_text: str | None = None
    sentiment: str | None = None
    category: str | None = None
    intent: str | None = None
    message_date: str
    is_outgoing: bool


@router.get("/admin/bot/conversations/{conv_id}/messages", response_model=list[ConversationMessageOut])
async def admin_bot_conversation_messages(
    conv_id: str,
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> list[ConversationMessageOut]:
    """Suhbatdagi xabarlarni olish."""
    try:
        from app.crm.models.memory import BotConversation, BotMemoryEntry

        conv = db.get(BotConversation, conv_id)
        if not conv:
            raise HTTPException(status_code=404, detail="Suhbat topilmadi")

        msgs = db.scalars(
            select(BotMemoryEntry)
            .where(BotMemoryEntry.user_telegram_id == conv.user_telegram_id)
            .where(BotMemoryEntry.chat_id == conv.chat_id)
            .order_by(BotMemoryEntry.message_date.asc())
        ).all()

        return [
            ConversationMessageOut(
                id=m.id, user_name=m.user_name,
                message_text=m.message_text, bot_reply_text=m.bot_reply_text,
                sentiment=m.sentiment, category=m.category, intent=m.intent,
                message_date=m.message_date.isoformat(),
                is_outgoing=m.is_outgoing,
            )
            for m in msgs
        ]
    except Exception:
        return []


# ═══════════════════════════════════════════════════════════════════════
# 9. PLATFORM STATS (existing)
# ═══════════════════════════════════════════════════════════════════════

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


@router.get("/admin/support-messages")
async def admin_get_support_messages(
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Admin panel uchun support xabarlar (CRM backend dan olinadi)."""
    try:
        import httpx
        async with httpx.AsyncClient(timeout=5) as client:
            resp = await client.get("http://localhost:8001/api/auth/user/support/messages")
            if resp.status_code == 200:
                return resp.json()
    except Exception:
        pass
    return []


@router.post("/admin/support-reply")
async def admin_support_reply(
    payload: dict,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Admin paneldan support xabarga javob yozish (CRM backend ga forward)."""
    try:
        import httpx
        text = (payload.get("text") or "").strip()
        reply_to_id = (payload.get("reply_to_id") or "").strip()
        if text and reply_to_id:
            async with httpx.AsyncClient(timeout=5) as client:
                resp = await client.post(
                    "http://localhost:8001/api/auth/user/support/reply",
                    json={"text": text, "reply_to_id": reply_to_id},
                )
                if resp.status_code == 200:
                    return resp.json()
    except Exception:
        pass
    return {"sent": False, "error": "Xabar yuborilmadi"}


@router.get("/admin/platform-stats", response_model=AdminPlatformStats)
async def admin_platform_stats(db: Session = Depends(get_db)) -> AdminPlatformStats:
    today = date.today()
    week_ago = today - timedelta(days=7)

    total_crm = db.scalar(select(func.count(User.id))) or 0
    active_crm = db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    # Count trial expired in Python (InstrumentedAttribute can't be used in timedelta)
    all_user_rows = db.scalars(select(User)).all()
    trial_expired = sum(
        1 for u in all_user_rows
        if u.trial_start_date and (today > u.trial_start_date + timedelta(days=u.trial_days))
    ) or 0

    try:
        from app.crm.models.memory import BotConversation, BotMemoryEntry, PlatformUser, DailyPlatformStats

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

        weekly = db.scalars(
            select(DailyPlatformStats)
            .where(DailyPlatformStats.stat_date >= week_ago)
            .order_by(DailyPlatformStats.stat_date.asc())
        ).all()
        weekly_growth = [
            {"date": s.stat_date.isoformat(), "new_users": s.new_users,
             "active_users": s.active_users, "new_messages": s.new_messages}
            for s in weekly
        ]
    except Exception:
        total_tg_users = total_convs = total_msgs = bot_conn = active_today = 0
        weekly_growth = []

    return AdminPlatformStats(
        total_crm_users=total_crm, active_crm_users=active_crm,
        trial_expired_users=trial_expired,
        total_telegram_users=total_tg_users, total_conversations=total_convs,
        total_messages=total_msgs, bot_connected=bot_conn,
        active_today=active_today, weekly_growth=weekly_growth,
    )


# ═══════════════════════════════════════════════════════════════════════
# 10. TELEGRAM PROFILE CONNECTION MANAGEMENT (Admin)
# ═══════════════════════════════════════════════════════════════════════

class ProfileConnectionInfo(BaseModel):
    owner_id: str
    user_email: str | None = None
    user_full_name: str | None = None
    api_id_configured: bool = False
    phone: str | None = None
    session_authorized: bool = False
    tg_user_id: str | None = None
    last_error: str | None = None
    last_error_at: str | None = None
    created_at: str | None = None
    last_activity: str | None = None


class ProfileConnectionStatsOut(BaseModel):
    total_connections: int
    active_sessions: int
    inactive_sessions: int
    total_errors: int
    errors_today: int
    errors_this_week: int
    errors_this_month: int
    connections_with_api_id: int
    connections_with_phone: int
    connections_this_week: int
    connections_this_month: int
    top_errors: list[dict] = []
    error_trend: list[dict] = []
    connections_trend: list[dict] = []
    connection_detail: list[dict] = []


@router.get("/admin/profile-connections/stats", response_model=ProfileConnectionStatsOut)
async def admin_profile_connections_stats(
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> ProfileConnectionStatsOut:
    """Telegram profil ulanishlari bo'yicha to'liq statistika."""
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = now_naive.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=today_start.weekday())
    month_start = today_start.replace(day=1)

    conns = db.scalars(select(TelegramProfileConnection)).all()

    total = len(conns)
    active = sum(1 for c in conns if c.session_authorized)
    inactive = total - active
    with_api = sum(1 for c in conns if c.api_id)
    with_phone = sum(1 for c in conns if c.phone)
    errors_now = sum(1 for c in conns if c.last_error)
    errors_today = sum(1 for c in conns if c.last_error_at and c.last_error_at >= today_start)
    errors_this_week = sum(1 for c in conns if c.last_error_at and c.last_error_at >= week_start)
    errors_this_month = sum(1 for c in conns if c.last_error_at and c.last_error_at >= month_start)

    conns_this_week = sum(1 for c in conns if c.created_at and c.created_at >= week_start)
    conns_this_month = sum(1 for c in conns if c.created_at and c.created_at >= month_start)

    # Top errors
    error_counts: dict[str, int] = {}
    for c in conns:
        if c.last_error:
            key = c.last_error[:60]
            error_counts[key] = error_counts.get(key, 0) + 1
    top_errors = [
        {"error": err, "count": cnt}
        for err, cnt in sorted(error_counts.items(), key=lambda x: -x[1])[:10]
    ]

    # Error trend (last 7 days)
    error_trend = []
    for i in range(6, -1, -1):
        day = today_start - timedelta(days=i)
        day_end = day + timedelta(days=1)
        cnt = sum(1 for c in conns if c.last_error_at and day <= c.last_error_at < day_end)
        error_trend.append({
            "date": day.strftime("%Y-%m-%d"),
            "count": cnt,
            "label": day.strftime("%a"),
        })

    # Connection trend (last 7 days)
    connections_trend = []
    for i in range(6, -1, -1):
        day = today_start - timedelta(days=i)
        day_end = day + timedelta(days=1)
        cnt = sum(1 for c in conns if c.created_at and day <= c.created_at < day_end)
        connections_trend.append({
            "date": day.strftime("%Y-%m-%d"),
            "count": cnt,
            "label": day.strftime("%a"),
        })

    # Connection detail (last 10)
    connection_detail = []
    for c in sorted(conns, key=lambda x: x.updated_at or x.created_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)[:10]:
        user = db.get(User, c.owner_id)
        connection_detail.append({
            "owner_id": c.owner_id,
            "user_email": user.email if user else None,
            "user_full_name": user.full_name if user else None,
            "phone": c.phone[-4:] if c.phone else None,
            "session_authorized": c.session_authorized,
            "tg_user_id": c.tg_user_id,
            "last_error": c.last_error,
            "last_error_at": str(c.last_error_at) if c.last_error_at else None,
            "last_activity": str(c.updated_at) if c.updated_at else str(c.created_at) if c.created_at else None,
        })

    return ProfileConnectionStatsOut(
        total_connections=total,
        active_sessions=active,
        inactive_sessions=inactive,
        total_errors=errors_now,
        errors_today=errors_today,
        errors_this_week=errors_this_week,
        errors_this_month=errors_this_month,
        connections_with_api_id=with_api,
        connections_with_phone=with_phone,
        connections_this_week=conns_this_week,
        connections_this_month=conns_this_month,
        top_errors=top_errors,
        error_trend=error_trend,
        connections_trend=connections_trend,
        connection_detail=connection_detail,
    )


@router.get("/admin/profile-connections", response_model=list[ProfileConnectionInfo])
async def admin_list_profile_connections(
    db: Session = Depends(get_db),
    admin_email: str = Depends(require_admin),
) -> list[ProfileConnectionInfo]:
    """Barcha foydalanuvchilarning Telegram profil ulanishlarini ro'yxatlash."""
    conns = db.scalars(
        select(TelegramProfileConnection).order_by(TelegramProfileConnection.updated_at.desc())
    ).all()

    result = []
    for conn in conns:
        user = db.get(User, conn.owner_id)
        result.append(ProfileConnectionInfo(
            owner_id=conn.owner_id,
            user_email=user.email if user else None,
            user_full_name=user.full_name if user else None,
            api_id_configured=bool(conn.api_id),
            phone=conn.phone[-4:] if conn.phone else None,
            session_authorized=conn.session_authorized,
            tg_user_id=conn.tg_user_id,
            last_error=conn.last_error,
            last_error_at=conn.last_error_at.isoformat() if conn.last_error_at else None,
            created_at=conn.created_at.isoformat() if conn.created_at else None,
            last_activity=conn.updated_at.isoformat() if conn.updated_at else None,
        ))
    return result


def _clear_profile_connection(conn: TelegramProfileConnection, db: Session, error_msg: str) -> None:
    """Helper to clear all connection data and delete session file."""
    conn.api_id = None
    conn.api_hash = None
    conn.phone = None
    conn.tg_user_id = None
    conn.session_authorized = False
    conn.session_2fa_required = False
    conn.session_code = None
    conn.session_code_sent_at = None
    conn.session_phone_code_hash = None
    conn.last_error = error_msg
    conn.last_error_at = datetime.now(timezone.utc)

    from pathlib import Path as _Path
    session_path = _Path(f"{settings.telegram_user_session_path}_{conn.owner_id}")
    session_file = _Path(f"{session_path}.session")
    if session_file.exists():
        session_file.unlink()


@router.post("/admin/profile-connections/{owner_id}/disconnect", response_model=dict)
async def admin_disconnect_profile(
    owner_id: str,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Foydalanuvchining Telegram profil ulanishini majburiy uzish."""
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == owner_id)
    )
    if not conn:
        raise HTTPException(status_code=404, detail="Profil ulanishi topilmadi")

    user = db.get(User, owner_id)
    user_ident = user.email if user else owner_id

    _clear_profile_connection(conn, db, "🔒 Admin tomonidan uzildi")
    _log_audit(db, admin_email, "profile_connection_disconnected", "telegram_profile",
               owner_id, f"Telegram profil uzildi: {user_ident}",
               request.client.host if request.client else None)
    db.commit()

    return {
        "success": True,
        "message": f"✅ {user_ident} ning Telegram profili uzildi",
        "owner_id": owner_id,
    }


@router.post("/admin/profile-connections/{owner_id}/block", response_model=dict)
async def admin_block_profile(
    owner_id: str,
    request: Request,
    admin_email: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Foydalanuvchining Telegram profil ulanishini bloklash (disconnect + block)."""
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == owner_id)
    )
    if not conn:
        raise HTTPException(status_code=404, detail="Profil ulanishi topilmadi")

    user = db.get(User, owner_id)
    user_ident = user.email if user else owner_id

    # Block user account
    if user:
        user.is_active = False

    _clear_profile_connection(conn, db, "🔒 Admin tomonidan bloklandi")
    _log_audit(db, admin_email, "profile_connection_blocked", "telegram_profile",
               owner_id, f"Telegram profil bloklandi: {user_ident}",
               request.client.host if request.client else None)
    db.commit()

    return {
        "success": True,
        "message": f"✅ {user_ident} bloklandi va Telegram profili uzildi",
        "owner_id": owner_id,
    }
