from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import create_access_token, require_admin, verify_admin_credentials

router = APIRouter()


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=256, description="Username yoki email")
    password: str = Field(min_length=1, max_length=256)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest) -> TokenResponse:
    if not settings.auth_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ADMIN_USERNAME/ADMIN_EMAIL, ADMIN_PASSWORD and a strong SECRET_KEY must be configured",
        )
    if not verify_admin_credentials(payload.username, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username or password is incorrect",
        )
    return TokenResponse(
        access_token=create_access_token(payload.username),
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.get("/me")
async def current_admin(admin_email: str = Depends(require_admin)) -> dict[str, str]:
    return {"email": admin_email}
