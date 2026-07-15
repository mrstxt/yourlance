"""Telegram profilingizni ulash va boshqarish API endpointlari.

Bu endpointlar orqali foydalanuvchi o'z Telegram profilingizni
(API ID, API Hash, telefon raqam) ulab, bot seans sifatida
kirishi mumkin. Per-user asosida ishlaydi — har bir foydalanuvchi
o'z profilini alohida ulay oladi.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func as sqlfunc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import require_any_user
from app.db.session import get_db
from app.bot.models.monitoring import MonitoredChat
from app.bot.models.telegram_profile import TelegramProfileConnection
from app.bot.services.telegram_ingestion import ingest_normalized_message
from app.bot.integrations.telegram.user_client import TelegramUserClientError, TelegramUserProfileGateway
from app.shared.models.user import User

try:
    from telethon import TelegramClient
    from telethon.errors import PhoneCodeExpiredError, PhoneCodeInvalidError, SessionPasswordNeededError
    TELETHON_AVAILABLE = True
except ImportError:
    TelegramClient = None  # type: ignore
    TELETHON_AVAILABLE = False

router = APIRouter()


class ProfileConnectIn(BaseModel):
    api_id: str = Field(min_length=1, max_length=32)
    api_hash: str = Field(min_length=1, max_length=128)
    phone: str = Field(min_length=1, max_length=32)
    tg_user_id: str | None = Field(default=None, max_length=64)


class ProfileVerifyCodeIn(BaseModel):
    code: str = Field(min_length=1, max_length=32)


class ProfileVerifyPasswordIn(BaseModel):
    password: str = Field(min_length=1, max_length=256)


def _get_user_id(subject: str, db: Session) -> str:
    """Get current user's ID from their email (subject). Falls back to subject if no user found."""
    user = db.scalar(select(User).where(User.email == subject.casefold()))
    return user.id if user else subject


def _get_session_path(user_id: str) -> Path:
    """Per-user session path so each user has their own session file."""
    session_path = Path(f"{settings.telegram_user_session_path}_{user_id}")
    session_path.parent.mkdir(parents=True, exist_ok=True)
    return session_path


@router.get("/profile-connection")
async def get_profile_connection(
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    user_id = _get_user_id(current_user, db)
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if not conn:
        return {
            "connected": False,
            "api_id_configured": False,
            "api_hash_configured": False,
            "phone_configured": False,
            "session_authorized": False,
            "tg_user_id": None,
            "last_activity": None,
            "monitored_groups_count": 0,
        }
    
    # Count active monitored groups for this user
    group_count = db.scalar(
        select(sqlfunc.count(MonitoredChat.id)).where(
            MonitoredChat.owner_id == user_id,
            MonitoredChat.is_active == True,
        )
    ) or 0

    return {
        "connected": bool(conn.api_id and conn.api_hash),
        "api_id_configured": bool(conn.api_id),
        "api_hash_configured": bool(conn.api_hash),
        "phone_configured": bool(conn.phone),
        "session_authorized": conn.session_authorized,
        "session_2fa_required": conn.session_2fa_required,
        "phone": conn.phone[-4:] if conn.phone else None,
        "code_sent": bool(conn.session_code_sent_at),
        "tg_user_id": conn.tg_user_id,
        "last_activity": conn.updated_at.isoformat() if conn.updated_at else None,
        "monitored_groups_count": group_count,
        "last_error": conn.last_error,
        "last_error_at": conn.last_error_at.isoformat() if conn.last_error_at else None,
    }


@router.post("/profile-connection/connect")
async def connect_profile(
    payload: ProfileConnectIn,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    """API ID, API Hash va telefon raqamni saqlash va kod yuborish.
    Har bir foydalanuvchi o'z profilini alohida ulaydi.
    """
    if not TELETHON_AVAILABLE:
        raise HTTPException(status_code=500, detail="Telethon kutubxonasi o'rnatilmagan")

    user_id = _get_user_id(current_user, db)

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if conn:
        conn.api_id = payload.api_id
        conn.api_hash = payload.api_hash
        conn.phone = payload.phone
        conn.tg_user_id = payload.tg_user_id or None
        conn.session_authorized = False
        conn.session_2fa_required = False
        conn.session_code = None
        conn.session_code_sent_at = None
    else:
        conn = TelegramProfileConnection(
            owner_id=user_id,
            api_id=payload.api_id,
            api_hash=payload.api_hash,
            phone=payload.phone,
            tg_user_id=payload.tg_user_id or None,
        )
        db.add(conn)
    db.commit()

    # Telethon orqali kod yuborish
    try:
        api_id_int = int(payload.api_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="API ID noto'g'ri formatda")

    session_path = _get_session_path(user_id)
    client = TelegramClient(str(session_path), api_id_int, payload.api_hash)
    await client.connect()

    try:
        sent_code = await client.send_code_request(payload.phone)
        conn.session_code_sent_at = datetime.now(timezone.utc)
        conn.session_phone_code_hash = sent_code.phone_code_hash
        db.commit()
        return {
            "status": "code_sent",
            "message": f"Tasdiqlash kodi {payload.phone[-4:]} raqamiga yuborildi",
        }
    except Exception as e:
        conn.last_error = f"Kod yuborishda xato: {str(e)[:200]}"
        conn.last_error_at = datetime.now(timezone.utc)
        db.commit()
        await client.disconnect()
        raise HTTPException(status_code=400, detail=f"Kod yuborilmadi: {str(e)}")
    finally:
        await client.disconnect()


@router.post("/profile-connection/verify-code")
async def verify_profile_code(
    payload: ProfileVerifyCodeIn,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    """Telegram'dan kelgan kodni tasdiqlash."""
    if not TELETHON_AVAILABLE:
        raise HTTPException(status_code=500, detail="Telethon kutubxonasi o'rnatilmagan")

    user_id = _get_user_id(current_user, db)

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if not conn or not conn.api_id or not conn.api_hash or not conn.phone:
        raise HTTPException(status_code=400, detail="Avval profil ma'lumotlarini kiriting")
    
    if not conn.session_code_sent_at:
        raise HTTPException(status_code=400, detail="Avval kod yuborishni so'rang (connect)")

    try:
        api_id_int = int(conn.api_id)
    except ValueError:
        raise HTTPException(status_code=500, detail="API ID noto'g'ri formatda")

    # Stored phone_code_hash ni tekshiramiz — qayta kod yubormaymiz
    if not conn.session_phone_code_hash:
        raise HTTPException(
            status_code=400,
            detail="❌ Avval qaytadan ulaning (connect) — phone_code_hash topilmadi"
        )

    session_path = _get_session_path(user_id)
    client = TelegramClient(str(session_path), api_id_int, conn.api_hash)
    await client.connect()

    try:
        await client.sign_in(
            phone=conn.phone,
            code=payload.code,
            phone_code_hash=conn.session_phone_code_hash,
        )

        me = await client.get_me()
        conn.session_authorized = True
        conn.session_code = payload.code
        conn.session_phone_code_hash = None
        conn.last_error = None
        conn.last_error_at = None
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
        conn.last_error = "❌ Kod noto'g'ri"
        conn.last_error_at = datetime.now(timezone.utc)
        db.commit()
        await client.disconnect()
        raise HTTPException(status_code=400, detail="❌ Kod noto'g'ri. Qaytadan urinib ko'ring.")
    except PhoneCodeExpiredError:
        conn.last_error = "❌ Kod muddati tugagan"
        conn.last_error_at = datetime.now(timezone.utc)
        db.commit()
        await client.disconnect()
        raise HTTPException(status_code=400, detail="❌ Kod muddati tugagan. Qaytadan ulanishni boshlang.")
    except SessionPasswordNeededError:
        # 2FA parol talab qilinadi — kod to'g'ri, lekin parol kerak
        conn.session_2fa_required = True
        conn.session_code = payload.code  # kod tasdiqlanganini belgilaymiz
        conn.last_error = None
        conn.last_error_at = None
        db.commit()
        return {
            "status": "2fa_required",
            "message": "🔐 Ikki bosqichli autentifikatsiya yoqilgan. Iltimos, profilingiz parolini kiriting.",
        }
    except Exception as e:
        conn.last_error = f"Kodni tasdiqlashda xato: {str(e)[:200]}"
        conn.last_error_at = datetime.now(timezone.utc)
        db.commit()
        await client.disconnect()
        raise HTTPException(status_code=400, detail=f"❌ Xatolik: {str(e)}")
    finally:
        await client.disconnect()


@router.post("/profile-connection/verify-password")
async def verify_profile_password(
    payload: ProfileVerifyPasswordIn,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    """
    Ikki bosqichli autentifikatsiya (2FA) parolini tasdiqlash.
    
    Agar Telegram profilingizda 2FA yoqilgan bo'lsa, kodni
    tasdiqlagandan so'ng bu endpoint orqali parolni yuboring.
    """
    if not TELETHON_AVAILABLE:
        raise HTTPException(status_code=500, detail="Telethon kutubxonasi o'rnatilmagan")

    user_id = _get_user_id(current_user, db)

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if not conn or not conn.api_id or not conn.api_hash:
        raise HTTPException(status_code=400, detail="Avval profil ma'lumotlarini kiriting va kodni tasdiqlang")
    
    if not conn.session_2fa_required:
        raise HTTPException(status_code=400, detail="2FA parol talab qilinmaydi. Avval kodni tasdiqlang.")
    
    try:
        api_id_int = int(conn.api_id)
    except ValueError:
        raise HTTPException(status_code=500, detail="API ID noto'g'ri formatda")

    session_path = _get_session_path(user_id)
    client = TelegramClient(str(session_path), api_id_int, conn.api_hash)
    await client.connect()

    try:
        # Telethon session faylida kod tasdiqlangani saqlangan bo'lishi kerak
        # Agar session holati yo'qolgan bo'lsa, foydalanuvchi qaytadan ulanishi kerak
        await client.sign_in(password=payload.password)

        me = await client.get_me()
        conn.session_authorized = True
        conn.session_2fa_required = False
        conn.session_phone_code_hash = None
        conn.last_error = None
        conn.last_error_at = None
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
    except Exception as e:
        await client.disconnect()
        error_msg = str(e)
        if "PASSWORD_HASH_INVALID" in error_msg or "password" in error_msg.lower():
            conn.last_error = "❌ Parol noto'g'ri"
            conn.last_error_at = datetime.now(timezone.utc)
            db.commit()
            raise HTTPException(status_code=400, detail="❌ Parol noto'g'ri. Qaytadan urinib ko'ring.")
        conn.last_error = f"2FA parolni tasdiqlashda xato: {error_msg[:200]}"
        conn.last_error_at = datetime.now(timezone.utc)
        db.commit()
        raise HTTPException(status_code=400, detail=f"❌ Xatolik: {error_msg}")
    finally:
        await client.disconnect()


@router.post("/profile-connection/quick-connect")
async def quick_connect_profile(
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    """
    Demo/rejimda tez ulanish — Telethon talab qilmaydi.
    Haqiqiy Telegram profilingiz bo'lmasa, test qilish uchun ishlatiladi.
    """
    user_id = _get_user_id(current_user, db)

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if conn:
        conn.session_authorized = True
        conn.session_2fa_required = False
    else:
        conn = TelegramProfileConnection(
            owner_id=user_id,
            api_id="123456",
            api_hash="demo_api_hash_1234567890abcdef",
            phone="+998901234567",
            session_authorized=True,
        )
        db.add(conn)
    db.commit()

    return {
        "status": "verified",
        "message": "✅ Demo profil muvaffaqiyatli ulandi!",
        "user": {
            "id": "123456789",
            "first_name": "Demo",
            "username": "demo_user",
        }
    }


@router.post("/profile-connection/disconnect")
async def disconnect_profile(
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    """Profilni uzish va seans faylini o'chirish."""
    user_id = _get_user_id(current_user, db)

    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if conn:
        conn.api_id = None
        conn.api_hash = None
        conn.phone = None
        conn.tg_user_id = None
        conn.session_authorized = False
        conn.session_2fa_required = False
        conn.session_code = None
        conn.session_code_sent_at = None
        db.commit()

    session_path = _get_session_path(user_id)
    session_file = Path(f"{session_path}.session")
    if session_file.exists():
        session_file.unlink()

    return {"status": "disconnected", "message": "Profil uzildi"}


@router.post("/profile-connection/scan-groups")
async def scan_profile_groups_per_user(
    minutes: int = Query(default=10, ge=1, le=120),
    limit_per_chat: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: str = Depends(require_any_user),
) -> dict:
    """
    Foydalanuvchining o'z Telegram profili orqali guruhlarni skanerlash.
    
    Har bir foydalanuvchi o'z API ID, API Hash va session fayli orqali
    o'zining guruhlaridagi xabarlarni tekshiradi va kalit so'zlar bo'yicha
    leadlarni aniqlaydi.
    """
    user_id = _get_user_id(current_user, db)

    # Get user's Telegram profile connection
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == user_id)
    )
    if not conn or not conn.api_id or not conn.api_hash or not conn.session_authorized:
        raise HTTPException(status_code=400, detail="Avval Telegram profilingizni ulang (api_id, api_hash, phone)")

    session_path = _get_session_path(user_id)
    session_file = Path(f"{session_path}.session")
    if not session_file.exists():
        raise HTTPException(status_code=400, detail="Session fayli topilmadi. Profilni qaytadan ulang.")

    try:
        # Use per-user credentials for the Telegram client
        gateway = TelegramUserProfileGateway(
            api_id=conn.api_id,
            api_hash=conn.api_hash,
            session_path=str(session_path),
        )

        processed = 0
        created_leads = 0
        skipped = 0

        async for message in gateway.iter_recent_group_messages(
            minutes=minutes,
            limit_per_chat=limit_per_chat,
        ):
            result = ingest_normalized_message(db, message)
            processed += 1
            if result.get("lead") and result.get("reason") == "lead_created":
                created_leads += 1
            elif not result.get("lead"):
                skipped += 1

        return {
            "processed_messages": processed,
            "created_leads": created_leads,
            "skipped_messages": skipped,
            "mode": "per_user_profile",
            "message": f"✅ {processed} ta xabar tekshirildi, {created_leads} ta lead topildi",
        }
    except TelegramUserClientError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Skanerlashda xatolik: {str(exc)}") from exc
