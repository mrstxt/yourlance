from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import settings


ALGORITHM = "HS256"
TOKEN_ISSUER = "freelancer-crm"
bearer_scheme = HTTPBearer(auto_error=False)


def verify_admin_credentials(username: str, password: str) -> bool:
    """
    Username yoki email orqali adminni tekshirish.
    ADMIN_USERNAME yoki ADMIN_EMAIL ishlatiladi.
    """
    if not settings.auth_configured:
        return False

    clean_username = username.strip().casefold()
    username_matches = bool(settings.admin_username) and secrets.compare_digest(
        clean_username, settings.admin_username.strip().casefold()
    )
    email_matches = bool(settings.admin_email) and secrets.compare_digest(
        clean_username, settings.admin_email.strip().casefold()
    )
    password_matches = secrets.compare_digest(password, settings.admin_password)
    return (username_matches or email_matches) and password_matches


def create_access_token(subject: str) -> str:
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": subject.strip(),
        "iss": TOKEN_ISSUER,
        "iat": now,
        "exp": expires_at,
        "type": "access",
    }
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str) -> str:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM], issuer=TOKEN_ISSUER)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    subject = payload.get("sub")
    if payload.get("type") != "access" or not isinstance(subject, str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return subject


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str:
    if not settings.auth_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin authentication is not configured",
        )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    subject = decode_access_token(credentials.credentials)

    # Token ichidagi subject username yoki email bo'lishi mumkin
    configured_usernames = []
    if settings.admin_username.strip():
        configured_usernames.append(settings.admin_username.strip())
    if settings.admin_email.strip():
        configured_usernames.append(settings.admin_email.strip())

    if not any(
        secrets.compare_digest(subject, configured.lower()) for configured in configured_usernames
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return subject
