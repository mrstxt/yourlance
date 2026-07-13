from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, EmailStr

from app.core.security import create_access_token

router = APIRouter()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


@router.post("/login")
async def login(payload: LoginRequest) -> dict[str, str]:
    # MVP stub. Replace with DB-backed password verification before production.
    return {"access_token": create_access_token(payload.email), "token_type": "bearer"}

