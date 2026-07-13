from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.core.config import settings
from app.integrations.telegram.base import OutgoingTelegramMessage
from app.integrations.telegram.bot_api import BotApiTelegramGateway
from app.services.lead_detector import detect_lead

router = APIRouter()


class TelegramMessageIn(BaseModel):
    chat_id: str
    chat_title: str
    sender_id: str | None = None
    sender_name: str
    sender_username: str | None = None
    text: str


class TelegramSendIn(BaseModel):
    chat_id: str
    text: str


@router.post("/ingest")
async def ingest_message(payload: TelegramMessageIn) -> dict:
    lead = detect_lead(payload.model_dump())
    return {"accepted": True, "lead": lead}


@router.post("/webhook")
async def telegram_webhook(
    update: dict,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
) -> dict:
    if settings.telegram_webhook_secret and x_telegram_bot_api_secret_token != settings.telegram_webhook_secret:
        raise HTTPException(status_code=401, detail="Invalid Telegram webhook secret")

    message = update.get("message") or update.get("business_message")
    if not message:
        return {"accepted": True, "lead": None}

    text = message.get("text") or ""
    chat = message.get("chat") or {}
    sender = message.get("from") or {}

    if text.startswith("/start"):
        return {
            "accepted": True,
            "lead": None,
            "reply": "Freelancer CRM bot ulandi. Guruhga qo'shing yoki Telegram Business orqali ruxsat bering.",
        }

    lead = detect_lead(
        {
            "chat_id": str(chat.get("id", "")),
            "chat_title": chat.get("title") or chat.get("username") or "Private chat",
            "sender_id": str(sender.get("id", "")) if sender.get("id") else None,
            "sender_name": sender.get("first_name") or sender.get("username") or "Unknown",
            "sender_username": sender.get("username"),
            "text": text,
        }
    )
    return {"accepted": True, "lead": lead}


@router.post("/send")
async def send_telegram_message(payload: TelegramSendIn) -> dict[str, str]:
    gateway = BotApiTelegramGateway()
    message_id = await gateway.send_message(OutgoingTelegramMessage(chat_id=payload.chat_id, text=payload.text))
    return {"message_id": message_id}


@router.get("/status")
async def telegram_status() -> dict[str, bool]:
    return {
        "bot_token_configured": bool(settings.telegram_bot_token),
        "webhook_secret_configured": bool(settings.telegram_webhook_secret),
    }
