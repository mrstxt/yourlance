from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.integrations.telegram.base import OutgoingTelegramMessage
from app.integrations.telegram.bot_api import BotApiTelegramGateway
from app.integrations.telegram.user_client import TelegramUserClientError, TelegramUserProfileGateway
from app.models.monitoring import AdFilterWord, Keyword, MonitoredChat, OutgoingProfileMessage, TelegramMessage
from app.services.outreach import get_outreach_settings, set_outreach_settings
from app.services.reply_advisor import suggest_reply
from app.services.telegram_ingestion import DEMO_OWNER_ID, ingest_normalized_message, ingest_telegram_update, serialize_message

logger = logging.getLogger(__name__)
router = APIRouter()
webhook_router = APIRouter()


class TelegramMessageIn(BaseModel):
    chat_id: str = Field(min_length=1, max_length=128)
    chat_title: str = Field(min_length=1, max_length=255)
    sender_id: str | None = Field(default=None, max_length=128)
    sender_name: str = Field(min_length=1, max_length=255)
    sender_username: str | None = Field(default=None, max_length=255)
    text: str = Field(min_length=1, max_length=10_000)


class TelegramSendIn(BaseModel):
    chat_id: str = Field(min_length=1, max_length=128)
    text: str = Field(min_length=1, max_length=4096)


class TelegramProfileSendIn(BaseModel):
    peer: str = Field(min_length=1, max_length=255)
    text: str = Field(min_length=1, max_length=4096)
    chat_id: str | None = Field(default=None, max_length=128)


class MonitoredChatIn(BaseModel):
    chat_id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=255)
    is_active: bool = True


class KeywordIn(BaseModel):
    phrase: str = Field(min_length=1, max_length=120)
    group: str | None = Field(default=None, max_length=60)
    is_active: bool = True


class KeywordGroupUpdate(BaseModel):
    group: str | None = Field(default=None, max_length=60)


class OutreachSettingsIn(BaseModel):
    enabled: bool
    template: str = Field(default="", max_length=4096)
    templates: dict[str, str] | None = None


def format_profile_link_reply(sender: dict) -> str:
    user_id = str(sender.get("id", ""))
    username = sender.get("username")
    configured_id = settings.telegram_owner_user_id.strip()
    profile_line = f"Username: @{username}\n" if username else ""

    if configured_id and configured_id == user_id:
        return (
            "CRM profilingizga ulandi.\n\n"
            f"Telegram user ID: {user_id}\n"
            f"{profile_line}"
        ).strip()

    if configured_id and configured_id != user_id:
        return (
            "Bu Telegram profil CRM egasi sifatida sozlanmagan.\n\n"
            f"Sizning Telegram user ID: {user_id}\n"
            f"{profile_line}"
            "Shu IDni backend/.env ichidagi TELEGRAM_OWNER_USER_ID qiymatiga yozing."
        ).strip()

    return (
        "Telegram profilingiz IDsi topildi.\n\n"
        f"Telegram user ID: {user_id}\n"
        f"{profile_line}"
        "Profilni CRMga bog'lash uchun shu IDni backend/.env ichidagi "
        "TELEGRAM_OWNER_USER_ID qiymatiga yozing va backendni qayta ishga tushiring."
    ).strip()


async def notify_owner_about_lead(lead: dict | None) -> None:
    owner_chat_id = settings.telegram_owner_user_id.strip()
    if not owner_chat_id or not lead:
        return

    username = lead.get("sender_username")
    sender = lead.get("sender_name") or "Unknown"
    if username:
        sender = f"{sender} (@{username})"

    text = (
        "Yangi buyurtma topildi\n\n"
        f"Guruh: {lead.get('source_chat_title')}\n"
        f"Keyword: {lead.get('matched_keyword')}\n"
        f"Kimdan: {sender}\n\n"
        f"{lead.get('message_text')}"
    )

    gateway = BotApiTelegramGateway()
    try:
        await gateway.send_message(OutgoingTelegramMessage(chat_id=owner_chat_id, text=text))
    except (httpx.HTTPError, RuntimeError):
        # The lead is already committed. Do not make Telegram retry the webhook
        # and create misleading failures only because an owner notification failed.
        logger.exception("Could not notify the CRM owner about lead %s", lead.get("id"))


async def process_telegram_update(update: dict, db: Session) -> dict:
    message = update.get("message") or update.get("business_message")
    text = (message or {}).get("text") or ""
    if text.startswith("/start") or text.startswith("/id"):
        chat = (message or {}).get("chat") or {}
        sender = (message or {}).get("from") or {}
        reply = format_profile_link_reply(sender)
        if chat.get("id") and settings.telegram_bot_token:
            gateway = BotApiTelegramGateway()
            await gateway.send_message(OutgoingTelegramMessage(chat_id=str(chat["id"]), text=reply))
        return {"stored": False, "lead": None, "reason": "profile_link_command", "reply": reply}

    result = ingest_telegram_update(db, update)
    await notify_owner_about_lead(result.get("lead"))
    return result


@router.post("/ingest")
async def ingest_message(payload: TelegramMessageIn, db: Session = Depends(get_db)) -> dict:
    result = ingest_normalized_message(
        db,
        {
            "update_id": None,
            "chat_id": payload.chat_id,
            "chat_title": payload.chat_title,
            "message_id": None,
            "sender_id": payload.sender_id,
            "sender_name": payload.sender_name,
            "sender_username": payload.sender_username,
            "text": payload.text,
            "message_date": datetime.now(timezone.utc),
        },
    )
    return {"accepted": True, **result}


@webhook_router.post("/webhook")
async def telegram_webhook(
    update: dict,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict:
    configured_secret = settings.telegram_webhook_secret
    if settings.is_production and not configured_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="TELEGRAM_WEBHOOK_SECRET is not configured",
        )
    if configured_secret and (
        x_telegram_bot_api_secret_token is None
        or not secrets.compare_digest(x_telegram_bot_api_secret_token, configured_secret)
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Telegram webhook secret")

    result = await process_telegram_update(update, db)
    return {"accepted": True, **result}


@router.post("/send")
async def send_telegram_message(payload: TelegramSendIn) -> dict[str, str]:
    gateway = BotApiTelegramGateway()
    try:
        message_id = await gateway.send_message(OutgoingTelegramMessage(chat_id=payload.chat_id, text=payload.text))
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Telegram API request failed") from exc
    return {"message_id": message_id, "status": "sent", "mode": "bot"}


@router.get("/status")
async def telegram_status() -> dict[str, bool]:
    profile_configured = bool(settings.telegram_api_id and settings.telegram_api_hash)
    profile_session_exists = Path(f"{settings.telegram_user_session_path}.session").exists()

    return {
        "bot_token_configured": bool(settings.telegram_bot_token),
        "webhook_secret_configured": bool(settings.telegram_webhook_secret),
        "owner_user_id_configured": bool(settings.telegram_owner_user_id),
        "profile_mode_enabled": settings.telegram_profile_mode_enabled,
        "profile_api_configured": profile_configured,
        "profile_session_authorized": profile_session_exists,
    }


@router.post("/profile/send")
async def send_as_profile(payload: TelegramProfileSendIn, db: Session = Depends(get_db)) -> dict[str, str]:
    if settings.telegram_profile_mode_enabled:
        outgoing = OutgoingProfileMessage(peer=payload.peer, text=payload.text, status="pending")
        db.add(outgoing)
        db.commit()
        db.refresh(outgoing)
        return {"message_id": outgoing.id, "status": "queued", "mode": "profile_worker"}

    # Vercel cannot run the long-lived Telethon profile worker. Private users who
    # already contacted the bot can still receive a direct Bot API reply.
    chat_id = (payload.chat_id or "").strip()
    if not chat_id.isdigit():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Profile mode is disabled. Bot replies require a numeric private chat_id.",
        )

    gateway = BotApiTelegramGateway()
    try:
        sent_message_id = await gateway.send_message(OutgoingTelegramMessage(chat_id=chat_id, text=payload.text))
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Telegram API request failed") from exc

    stored = TelegramMessage(
        update_id=None,
        chat_id=chat_id,
        chat_title=payload.peer,
        message_id=sent_message_id,
        sender_id=settings.telegram_owner_user_id or None,
        sender_name="Me",
        sender_username=payload.peer.removeprefix("@") if payload.peer.startswith("@") else None,
        text=payload.text,
        message_date=datetime.now(timezone.utc),
        processed_as_lead=False,
    )
    db.add(stored)
    db.commit()
    return {"message_id": sent_message_id, "status": "sent", "mode": "bot"}


@router.get("/profile/inbox")
async def profile_inbox(limit: int = Query(default=50, ge=1, le=200), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(TelegramMessage).order_by(desc(TelegramMessage.message_date)).limit(limit)).all()
    return [serialize_message(row) for row in rows]


@router.delete("/profile/inbox/{message_id}")
async def delete_profile_message(message_id: str, db: Session = Depends(get_db)) -> dict[str, bool]:
    message = db.get(TelegramMessage, message_id)
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    db.delete(message)
    db.commit()
    return {"deleted": True}


@router.get("/profile/inbox/{message_id}/suggest-reply")
async def suggest_profile_reply(message_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    message = db.get(TelegramMessage, message_id)
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    history_rows = db.scalars(
        select(TelegramMessage)
        .where(TelegramMessage.chat_id == message.chat_id)
        .order_by(TelegramMessage.message_date.asc())
        .limit(30)
    ).all()
    history = [serialize_message(row) for row in history_rows]
    learning_rows = db.scalars(
        select(TelegramMessage)
        .order_by(TelegramMessage.message_date.desc())
        .limit(300)
    ).all()
    learning_history = [serialize_message(row) for row in reversed(learning_rows)]
    return {"reply": suggest_reply(message.text, history, learning_history)}


@router.post("/profile/scan-recent")
async def scan_profile_groups(
    minutes: int = Query(default=10, ge=1, le=120),
    limit_per_chat: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict:
    if not settings.telegram_profile_mode_enabled:
        raise HTTPException(status_code=400, detail="Telegram profile mode is disabled")

    processed = 0
    created_leads = 0
    skipped = 0
    try:
        async for message in TelegramUserProfileGateway().iter_recent_group_messages(
            minutes=minutes,
            limit_per_chat=limit_per_chat,
        ):
            result = ingest_normalized_message(db, message)
            processed += 1
            if result.get("lead") and result.get("reason") == "lead_created":
                created_leads += 1
            elif not result.get("lead"):
                skipped += 1
    except TelegramUserClientError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "processed_messages": processed,
        "created_leads": created_leads,
        "skipped_messages": skipped,
        "mode": "telegram_user_profile",
    }


@router.get("/monitored-chats")
async def list_monitored_chats(db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(MonitoredChat).order_by(MonitoredChat.created_at.desc())).all()
    return [
        {"id": row.id, "chat_id": row.chat_id, "title": row.title, "is_active": row.is_active}
        for row in rows
    ]


@router.post("/monitored-chats")
async def upsert_monitored_chat(payload: MonitoredChatIn, db: Session = Depends(get_db)) -> dict:
    chat = db.scalar(select(MonitoredChat).where(MonitoredChat.chat_id == payload.chat_id))
    if chat:
        chat.title = payload.title
        chat.is_active = payload.is_active
    else:
        chat = MonitoredChat(
            owner_id=DEMO_OWNER_ID,
            chat_id=payload.chat_id,
            title=payload.title,
            is_active=payload.is_active,
        )
        db.add(chat)
    db.commit()
    db.refresh(chat)
    return {"id": chat.id, "chat_id": chat.chat_id, "title": chat.title, "is_active": chat.is_active}


# ── Ad Filter Words ──


class AdFilterWordIn(BaseModel):
    phrase: str = Field(min_length=1, max_length=120)
    is_active: bool = True


@router.get("/ad-filters")
async def list_ad_filters(db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(AdFilterWord).order_by(AdFilterWord.created_at.desc())).all()
    return [
        {"id": row.id, "phrase": row.phrase, "is_active": row.is_active}
        for row in rows
    ]


@router.post("/ad-filters")
async def add_ad_filter(payload: AdFilterWordIn, db: Session = Depends(get_db)) -> dict:
    phrase = payload.phrase.strip().lower()
    if not phrase:
        raise HTTPException(status_code=400, detail="So'z kiritilmadi")
    existing = db.scalar(select(AdFilterWord).where(AdFilterWord.phrase == phrase))
    if existing:
        existing.is_active = payload.is_active
    else:
        existing = AdFilterWord(owner_id=DEMO_OWNER_ID, phrase=phrase, is_active=payload.is_active)
        db.add(existing)
    db.commit()
    db.refresh(existing)
    return {"id": existing.id, "phrase": existing.phrase, "is_active": existing.is_active}


@router.delete("/ad-filters/{filter_id}")
async def delete_ad_filter(filter_id: str, db: Session = Depends(get_db)) -> dict[str, bool]:
    row = db.get(AdFilterWord, filter_id)
    if not row:
        raise HTTPException(status_code=404, detail="Filter so'zi topilmadi")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@router.get("/keywords")
async def list_keywords(db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(Keyword).order_by(Keyword.created_at.desc())).all()
    return [
        {"id": row.id, "phrase": row.phrase, "group": row.group, "is_active": row.is_active}
        for row in rows
    ]


@router.post("/keywords")
async def upsert_keyword(payload: KeywordIn, db: Session = Depends(get_db)) -> dict:
    phrase = payload.phrase.strip().lower()
    if not phrase:
        raise HTTPException(status_code=400, detail="Keyword phrase is required")

    keyword = db.scalar(select(Keyword).where(Keyword.phrase == phrase))
    if keyword:
        keyword.is_active = payload.is_active
        if payload.group is not None:
            keyword.group = payload.group
    else:
        keyword = Keyword(
            owner_id=DEMO_OWNER_ID,
            phrase=phrase,
            group=payload.group,
            is_active=payload.is_active,
        )
        db.add(keyword)
    db.commit()
    db.refresh(keyword)
    return {"id": keyword.id, "phrase": keyword.phrase, "group": keyword.group, "is_active": keyword.is_active}


@router.patch("/keywords/{keyword_id}", response_model=dict)
async def update_keyword_group(keyword_id: str, payload: KeywordGroupUpdate, db: Session = Depends(get_db)) -> dict:
    keyword = db.get(Keyword, keyword_id)
    if not keyword:
        raise HTTPException(status_code=404, detail="Keyword not found")
    if payload.group is not None:
        keyword.group = payload.group
    db.commit()
    db.refresh(keyword)
    return {"id": keyword.id, "phrase": keyword.phrase, "group": keyword.group, "is_active": keyword.is_active}


@router.delete("/keywords/{keyword_id}")
async def delete_keyword(keyword_id: str, db: Session = Depends(get_db)) -> dict[str, bool]:
    keyword = db.get(Keyword, keyword_id)
    if not keyword:
        raise HTTPException(status_code=404, detail="Keyword not found")
    db.delete(keyword)
    db.commit()
    return {"deleted": True}


@router.get("/outreach-settings")
async def read_outreach_settings(db: Session = Depends(get_db)) -> dict:
    return get_outreach_settings(db)


@router.post("/outreach-settings")
async def save_outreach_settings(payload: OutreachSettingsIn, db: Session = Depends(get_db)) -> dict:
    return set_outreach_settings(db, enabled=payload.enabled, template=payload.template, templates=payload.templates)


@router.post("/backfill")
async def backfill_recent_updates(
    minutes: int = Query(default=10, ge=1, le=120),
    db: Session = Depends(get_db),
) -> dict:
    gateway = BotApiTelegramGateway()
    updates = await gateway.get_updates()
    since = datetime.now(timezone.utc) - timedelta(minutes=minutes)
    processed = 0
    created_leads = 0
    skipped = 0

    for update in updates:
        message = update.get("message") or update.get("business_message") or {}
        message_date = datetime.fromtimestamp(message.get("date", 0), tz=timezone.utc)
        if message_date < since:
            skipped += 1
            continue
        result = await process_telegram_update(update, db)
        processed += 1
        if result.get("lead"):
            created_leads += 1

    return {
        "processed_updates": processed,
        "created_leads": created_leads,
        "skipped_old_updates": skipped,
        "note": "Bot API only returns pending updates delivered to the bot, not full chat history.",
    }


@router.post("/poll-once")
async def poll_once(db: Session = Depends(get_db)) -> dict:
    gateway = BotApiTelegramGateway()
    updates = await gateway.get_updates()
    processed = 0
    created_leads = 0
    profile_commands = 0
    max_update_id: int | None = None

    for update in updates:
        update_id = update.get("update_id")
        if update_id is not None:
            max_update_id = max(max_update_id or update_id, update_id)

        result = await process_telegram_update(update, db)
        processed += 1
        if result.get("lead"):
            created_leads += 1
        if result.get("reason") == "profile_link_command":
            profile_commands += 1

    if max_update_id is not None:
        await gateway.get_updates(offset=max_update_id + 1, limit=1)

    return {
        "processed_updates": processed,
        "created_leads": created_leads,
        "profile_commands": profile_commands,
    }
