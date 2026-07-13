from __future__ import annotations

import httpx

from app.core.config import settings
from app.integrations.telegram.base import OutgoingTelegramMessage, TelegramGateway


class BotApiTelegramGateway(TelegramGateway):
    async def send_message(self, message: OutgoingTelegramMessage) -> str:
        if not settings.telegram_bot_token:
            raise RuntimeError("TELEGRAM_BOT_TOKEN is not configured")

        url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
        payload = {
            "chat_id": message.chat_id,
            "text": message.text,
            "disable_web_page_preview": True,
        }
        if message.reply_to_message_id:
            payload["reply_to_message_id"] = message.reply_to_message_id

        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            data = response.json()
            return str(data["result"]["message_id"])

    async def get_updates(self, offset: int | None = None, limit: int = 100) -> list[dict]:
        if not settings.telegram_bot_token:
            raise RuntimeError("TELEGRAM_BOT_TOKEN is not configured")

        url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/getUpdates"
        params: dict[str, int] = {"limit": limit, "timeout": 0}
        if offset is not None:
            params["offset"] = offset

        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            data = response.json()
            return data.get("result", [])
