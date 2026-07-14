from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, status
from passlib.hash import bcrypt
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.db.session import get_db
from app.models.user import User

router = APIRouter()

TRIAL_DAYS = 14


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=4, max_length=256)


class UserLoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=256)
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
    is_active: bool
    trial_start_date: str
    trial_days: int
    trial_remaining_days: int
    trial_expired: bool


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

    hashed = bcrypt.hash(payload.password)
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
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
            "trial_start_date": str(user.trial_start_date),
            "trial_days": user.trial_days,
        },
    )


@router.post("/login", response_model=UserTokenResponse)
async def user_login(payload: UserLoginRequest, db: Session = Depends(get_db)) -> UserTokenResponse:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email yoki parol noto'g'ri",
        )

    if not bcrypt.verify(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email yoki parol noto'g'ri",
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
            "trial_start_date": str(user.trial_start_date),
            "trial_days": user.trial_days,
        },
    )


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
        is_active=user.is_active,
        trial_start_date=str(user.trial_start_date),
        trial_days=user.trial_days,
        trial_remaining_days=remaining,
        trial_expired=expired,
    )
