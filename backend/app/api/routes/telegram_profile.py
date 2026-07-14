"""Telegram profilingizni ulash va boshqarish API endpointlari.

Bu endpointlar orqali foydalanuvchi o'z Telegram profilingizni
(API ID, API Hash, telefon raqam) ulab, bot seans sifatida
kirishi mumkin. Haqiqiy Telethon ssenariysi bilan ishlaydi.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.telegram_profile import TelegramProfileConnection

try:
    from telethon import TelegramClient
    from telethon.errors import PhoneCodeExpiredError, PhoneCodeInvalidError, SessionPasswordNeededError
    TELETHON_AVAILABLE = True
except ImportError:
    TelegramClient = None  # type: ignore
    TELETHON_AVAILABLE = False

router = APIRouter()

DEMO_OWNER_ID = "demo-owner"


class ProfileConnectIn(BaseModel):
    api_id: str = Field(min_length=1, max_length=32)
    api_hash: str = Field(min_length=1, max_length=128)
    phone: str = Field(min_length=1, max_length=32)


class ProfileVerifyCodeIn(BaseModel):
    code: str = Field(min_length=1, max_length=32)


def _get_session_path() -> Path:
    session_path = Path(settings.telegram_user_session_path)
    session_path.parent.mkdir(parents=True, exist_ok=True)
    return session_path


@router.get("/profile-connection")
async def get_profile_connection(db: Session = Depends(get_db)) -> dict:
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == DEMO_OWNER_ID)
    )
    if not conn:
        return {
            "connected": False,
            "api_id_configured": False,
            "api_hash_configured": False,
            "phone_configured": False,
            "session_authorized": False,
        }
    return {
        "connected": bool(conn.api_id and conn.api_hash),
        "api_id_configured": bool(conn.api_id),
        "api_hash_configured": bool(conn.api_hash),
        "phone_configured": bool(conn.phone),
        "session_authorized": conn.session_authorized,
        "phone": conn.phone[-4:] if conn.phone else None,
        "code_sent": bool(conn.session_code_sent_at),
    }


@router.post("/profile-connection/connect")
async def connect_profile(payload: ProfileConnectIn, db: Session = Depends(get_db)) -> dict:
    """API ID, API Hash va telefon raqamni saqlash va kod yuborish.

    Telethon orqali Telegram'ga ulanib, telefon raqamga tasdiqlash
    kodini yuborish uchun so'rov yuboradi.
    """
    if not TELETHON_AVAILABLE:
        raise HTTPException(status_code=500, detail="Telethon kutubxonasi o'rnatilmagan")

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == DEMO_OWNER_ID)
    )
    if conn:
        conn.api_id = payload.api_id
        conn.api_hash = payload.api_hash
        conn.phone = payload.phone
        conn.session_authorized = False
        conn.session_code = None
        conn.session_code_sent_at = None
    else:
        conn = TelegramProfileConnection(
            owner_id=DEMO_OWNER_ID,
            api_id=payload.api_id,
            api_hash=payload.api_hash,
            phone=payload.phone,
        )
        db.add(conn)
    db.commit()

    # Telethon orqali kod yuborish
    try:
        api_id_int = int(payload.api_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="API ID noto'g'ri formatda")

    session_path = _get_session_path()
    client = TelegramClient(str(session_path), api_id_int, payload.api_hash)
    await client.connect()

    try:
        # Telefon raqamga kod yuborish
        await client.send_code_request(payload.phone)
        conn.session_code_sent_at = datetime.now(timezone.utc)
        db.commit()
        return {
            "status": "code_sent",
            "message": f"Tasdiqlash kodi {payload.phone[-4:]} raqamiga yuborildi",
        }
    except Exception as e:
        await client.disconnect()
        raise HTTPException(status_code=400, detail=f"Kod yuborilmadi: {str(e)}")
    finally:
        await client.disconnect()


@router.post("/profile-connection/verify-code")
async def verify_profile_code(payload: ProfileVerifyCodeIn, db: Session = Depends(get_db)) -> dict:
    """Telegram'dan kelgan kodni tasdiqlash.

    Kiritilgan kodni Telethon orqali tekshiradi va muvaffaqiyatli
    bo'lsa, seans faylini saqlaydi.
    """
    if not TELETHON_AVAILABLE:
        raise HTTPException(status_code=500, detail="Telethon kutubxonasi o'rnatilmagan")

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == DEMO_OWNER_ID)
    )
    if not conn or not conn.api_id or not conn.api_hash or not conn.phone:
        raise HTTPException(status_code=400, detail="Avval profil ma'lumotlarini kiriting")
    
    if not conn.session_code_sent_at:
        raise HTTPException(status_code=400, detail="Avval kod yuborishni so'rang (connect)")

    try:
        api_id_int = int(conn.api_id)
    except ValueError:
        raise HTTPException(status_code=500, detail="API ID noto'g'ri formatda")

    session_path = _get_session_path()
    client = TelegramClient(str(session_path), api_id_int, conn.api_hash)
    await client.connect()

    try:
        # phone_code_hash avvalgi client da qolgan. Yangi client uchun
        # kodni qayta yuboramiz (Telegram bir necha marta yuborishga ruxsat beradi)
        await client.send_code_request(conn.phone)
        await client.sign_in(phone=conn.phone, code=payload.code)

        # Muvaffaqiyatli — seans saqlandi
        me = await client.get_me()
        conn.session_authorized = True
        conn.session_code = payload.code
        db.commit()

        return {
            "status": "verified",
            "message": f"✅ Profil muvaffaqiyatli ulandi! {me.first_name} (@{me.username})",
            "user": {
                "id": str(me.id),
                "first_name": me.first_name,
                "username": me.username,
            }
        }
    except PhoneCodeInvalidError:
        await client.disconnect()
        raise HTTPException(status_code=400, detail="❌ Kod noto'g'ri. Qaytadan urinib ko'ring.")
    except PhoneCodeExpiredError:
        await client.disconnect()
        raise HTTPException(status_code=400, detail="❌ Kod muddati tugagan. Qaytadan ulanishni boshlang.")
    except SessionPasswordNeededError:
        await client.disconnect()
        raise HTTPException(status_code=400, detail="🔐 Ikki bosqichli autentifikatsiya yoqilgan. Password kerak.")
    except Exception as e:
        await client.disconnect()
        raise HTTPException(status_code=400, detail=f"❌ Xatolik: {str(e)}")
    finally:
        await client.disconnect()


@router.post("/profile-connection/disconnect")
async def disconnect_profile(db: Session = Depends(get_db)) -> dict:
    """Profilni uzish va seans faylini o'chirish."""
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == DEMO_OWNER_ID)
    )
    if conn:
        conn.api_id = None
        conn.api_hash = None
        conn.phone = None
        conn.session_authorized = False
        conn.session_code = None
        conn.session_code_sent_at = None
        db.commit()

    # Seans faylini o'chirish
    session_path = _get_session_path()
    session_file = Path(f"{session_path}.session")
    if session_file.exists():
        session_file.unlink()

    return {"status": "disconnected", "message": "Profil uzildi"}
