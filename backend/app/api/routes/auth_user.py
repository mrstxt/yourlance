from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, status
import bcrypt as _bcrypt
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.db.session import get_db
from app.shared.models.user import User

router = APIRouter()

TRIAL_DAYS = 14


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=4, max_length=256)
    username: str | None = Field(default=None, min_length=6, max_length=60)


class CheckUsernameRequest(BaseModel):
    username: str = Field(min_length=6, max_length=60)


class UserLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=256)


class UserTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: dict


class UserInfoResponse(BaseModel):
    id: str
    email: str
    full_name: str
    username: str | None = None
    is_active: bool
    trial_start_date: str
    trial_days: int
    trial_remaining_days: int
    trial_expired: bool


# ── Support Chat Message Model (inlined for simplicity) ──

class SupportMessage(BaseModel):
    id: str
    user_email: str
    user_name: str
    username: str | None = None
    text: str
    created_at: str
    is_from_crm: bool  # True = CRM user, False = admin reply


# ── In-memory support chat messages ──
# In production this would be a DB table
_support_messages: list[dict] = []
_SUPPORT_MESSAGE_ID = 0


def _get_next_support_id() -> str:
    global _SUPPORT_MESSAGE_ID
    _SUPPORT_MESSAGE_ID += 1
    return f"support_msg_{_SUPPORT_MESSAGE_ID}"


def get_user_from_token(authorization: str = Header(default="")) -> str:
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentifikatsiya talab qilinadi",
        )
    token = authorization[7:]
    subject = decode_access_token(token)

    # User token bo'lishi kerak, admin emas
    configured = []
    if settings.admin_username.strip():
        configured.append(settings.admin_username.strip().casefold())
    if settings.admin_email.strip():
        configured.append(settings.admin_email.strip().casefold())

    if any(subject.casefold() == c for c in configured):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin token bilan user API ga kirish mumkin emas",
        )

    return subject


@router.post("/register", response_model=UserTokenResponse)
async def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> UserTokenResponse:
    email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu email bilan foydalanuvchi allaqachon ro'yxatdan o'tgan",
        )

    # Username tekshirish
    username = None
    if payload.username:
        username = payload.username.strip().lower()
        if len(username) < 6:
            raise HTTPException(status_code=400, detail="Username kamida 6 ta harfdan iborat bo'lishi kerak")
        existing_username = db.scalar(select(User).where(User.username == username))
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"'{username}' username allaqachon band",
            )

    hashed = _bcrypt.hashpw(payload.password.encode('utf-8'), _bcrypt.gensalt()).decode('utf-8')
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        username=username,
        hashed_password=hashed,
        trial_start_date=date.today(),
        trial_days=TRIAL_DAYS,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.email)
    return UserTokenResponse(
        access_token=token,
        expires_in=3600,
        user={
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "username": user.username,
            "trial_start_date": str(user.trial_start_date),
            "trial_days": user.trial_days,
        },
    )


@router.post("/check-username")
async def check_username(payload: CheckUsernameRequest, db: Session = Depends(get_db)) -> dict:
    """Username mavjudligini tekshirish. Bor bo'lsa error, bo'lmasa ok."""
    username = payload.username.strip().lower()
    if len(username) < 6:
        return {"available": False, "reason": "Kamida 6 ta harf bo'lishi kerak"}
    
    existing = db.scalar(select(User).where(User.username == username))
    return {"available": existing is None, "reason": None if existing is None else "Bu username allaqachon band"}


@router.post("/login", response_model=UserTokenResponse)
async def user_login(payload: UserLoginRequest, db: Session = Depends(get_db)) -> UserTokenResponse:
    username_or_email = payload.username.strip().lower()
    # Avval username bo'yicha qidirish, topilmasa email bo'yicha (eski userlar uchun)
    user = db.scalar(select(User).where(User.username == username_or_email))
    if not user:
        user = db.scalar(select(User).where(User.email == username_or_email))

    if not _bcrypt.checkpw(payload.password.encode('utf-8'), user.hashed_password.encode('utf-8')):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username yoki parol noto'g'ri",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hisob faol emas. Admin bilan bog'lang.",
        )

    token = create_access_token(user.email)
    return UserTokenResponse(
        access_token=token,
        expires_in=3600,
        user={
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "username": user.username,
            "trial_start_date": str(user.trial_start_date),
            "trial_days": user.trial_days,
        },
    )


@router.post("/change-password")
async def user_change_password(
    payload: dict,
    subject: str = Depends(get_user_from_token),
    db: Session = Depends(get_db),
) -> dict:
    """CRM user parolni o'zgartirish."""
    current_password = (payload.get("current_password") or "").strip()
    new_password = (payload.get("new_password") or "").strip()

    if not current_password or not new_password:
        raise HTTPException(status_code=400, detail="Joriy va yangi parolni kiriting")
    if len(new_password) < 4:
        raise HTTPException(status_code=400, detail="Yangi parol kamida 4 belgidan iborat bo'lishi kerak")

    user = db.scalar(select(User).where(User.email == subject))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi")

    if not _bcrypt.checkpw(current_password.encode('utf-8'), user.hashed_password.encode('utf-8')):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Joriy parol noto'g'ri")

    hashed = _bcrypt.hashpw(new_password.encode('utf-8'), _bcrypt.gensalt()).decode('utf-8')
    user.hashed_password = hashed
    db.commit()

    return {"success": True, "message": "Parol muvaffaqiyatli o'zgartirildi"}


@router.get("/me", response_model=UserInfoResponse)
async def user_me(
    subject: str = Depends(get_user_from_token),
    db: Session = Depends(get_db),
) -> UserInfoResponse:
    user = db.scalar(select(User).where(User.email == subject))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi")

    today = date.today()
    trial_end = user.trial_start_date + timedelta(days=user.trial_days)
    remaining = max(0, (trial_end - today).days)
    expired = today > trial_end

    return UserInfoResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        username=user.username,
        is_active=user.is_active,
        trial_start_date=str(user.trial_start_date),
        trial_days=user.trial_days,
        trial_remaining_days=remaining,
        trial_expired=expired,
    )


# ═══════════════════════════════════════════════
#  SUPPORT CHAT — CRM dan admin panelga xabarlar
# ═══════════════════════════════════════════════


@router.post("/support/send")
async def support_send_message(
    payload: dict,
    subject: str = Depends(get_user_from_token),
    db: Session = Depends(get_db),
) -> dict:
    """CRM user support xabar yuborish — admin panelga tushadi."""
    text = (payload.get("text") or "").strip()
    if not text or len(text) > 2000:
        raise HTTPException(status_code=400, detail="Xabar matni noto'g'ri")

    user = db.scalar(select(User).where(User.email == subject))
    if not user:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")

    msg = {
        "id": _get_next_support_id(),
        "user_email": user.email,
        "user_name": user.full_name,
        "username": user.username,
        "text": text,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "is_from_crm": True,
    }
    _support_messages.insert(0, msg)  # newest first
    return {"sent": True, "message_id": msg["id"]}


@router.get("/support/messages")
async def support_get_messages(
    db: Session = Depends(get_db),
    subject: str = Depends(get_user_from_token),
) -> list[dict]:
    """Admin panel uchun — barcha support xabarlar."""
    return _support_messages[:100]  # last 100 messages


@router.post("/support/reply")
async def support_reply_message(
    payload: dict,
    db: Session = Depends(get_db),
    subject: str = Depends(get_user_from_token),
) -> dict:
    """Admin paneldan CRM userga javob yozish."""
    text = (payload.get("text") or "").strip()
    original_msg_id = (payload.get("reply_to_id") or "").strip()
    if not text or not original_msg_id:
        raise HTTPException(status_code=400, detail="Xabar va reply_to_id kerak")

    # Find original message
    original = next((m for m in _support_messages if m["id"] == original_msg_id), None)
    if not original:
        raise HTTPException(status_code=404, detail="Original xabar topilmadi")

    msg = {
        "id": _get_next_support_id(),
        "user_email": original["user_email"],
        "user_name": "Admin",
        "username": None,
        "text": text,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "is_from_crm": False,
        "reply_to_id": original_msg_id,
    }
    _support_messages.insert(0, msg)
    return {"sent": True, "message_id": msg["id"]}
