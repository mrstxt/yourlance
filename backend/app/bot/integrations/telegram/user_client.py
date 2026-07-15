from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import AsyncIterator

from app.core.config import settings

try:
    from telethon import TelegramClient
    from telethon.tl.types import Channel, Chat, User
except ImportError:  # pragma: no cover - handled at runtime when dependency is missing.
    TelegramClient = None
    Channel = Chat = User = None


class TelegramUserClientError(RuntimeError):
    pass


class TelegramUserProfileGateway:
    """
    Telegram user profile gateway.
    
    Supports both global (env-based) and per-user (DB-stored) credentials.
    Per-user mode is used when an api_id, api_hash, and session_path are provided.
    """

    def __init__(
        self,
        api_id: int | str | None = None,
        api_hash: str | None = None,
        session_path: str | Path | None = None,
    ) -> None:
        if TelegramClient is None:
            raise TelegramUserClientError("Telethon is not installed")

        # Use provided credentials or fall back to global settings
        if api_id is not None and api_hash is not None and session_path is not None:
            self.api_id = int(api_id)
            self.api_hash = api_hash
            self.session_path = Path(session_path)
        else:
            if not settings.telegram_api_id or not settings.telegram_api_hash:
                raise TelegramUserClientError("TELEGRAM_API_ID and TELEGRAM_API_HASH are required")
            self.api_id = settings.telegram_api_id
            self.api_hash = settings.telegram_api_hash
            self.session_path = Path(settings.telegram_user_session_path)

        self.session_path.parent.mkdir(parents=True, exist_ok=True)
        self.client = TelegramClient(str(self.session_path), self.api_id, self.api_hash)

    async def is_authorized(self) -> bool:
        await self.client.connect()
        try:
            return await self.client.is_user_authorized()
        finally:
            await self.client.disconnect()

    async def send_message_as_user(self, peer: str, text: str) -> str:
        await self.client.connect()
        try:
            if not await self.client.is_user_authorized():
                raise TelegramUserClientError("Telegram user session is not authorized")
            message = await self.client.send_message(peer, text)
            return str(message.id)
        finally:
            await self.client.disconnect()

    async def send_message_with_chat_info(self, peer: str, text: str) -> dict[str, str | None]:
        await self.client.connect()
        try:
            if not await self.client.is_user_authorized():
                raise TelegramUserClientError("Telegram user session is not authorized")
            entity = await self.client.get_entity(peer)
            message = await self.client.send_message(entity, text)
            return {
                "message_id": str(message.id),
                "chat_id": str(getattr(entity, "id", peer)),
                "chat_title": getattr(entity, "title", None) or _sender_name(entity),
                "username": getattr(entity, "username", None),
            }
        finally:
            await self.client.disconnect()

    async def iter_recent_group_messages(self, minutes: int = 10, limit_per_chat: int = 50) -> AsyncIterator[dict]:
        since = datetime.now(timezone.utc) - timedelta(minutes=minutes)

        await self.client.connect()
        try:
            if not await self.client.is_user_authorized():
                raise TelegramUserClientError("Telegram user session is not authorized")

            async for dialog in self.client.iter_dialogs():
                entity = dialog.entity
                if not isinstance(entity, (Channel, Chat)):
                    continue

                chat_id = str(getattr(entity, "id", ""))
                chat_title = getattr(entity, "title", None) or dialog.name or "Telegram group"

                async for message in self.client.iter_messages(entity, limit=limit_per_chat):
                    if not message.message:
                        continue

                    message_date = message.date
                    if message_date.tzinfo is None:
                        message_date = message_date.replace(tzinfo=timezone.utc)
                    if message_date < since:
                        break

                    sender = await message.get_sender()
                    sender_name = _sender_name(sender)
                    sender_username = getattr(sender, "username", None)
                    sender_id = str(getattr(sender, "id", "")) if sender else None

                    yield {
                        "update_id": None,
                        "chat_id": chat_id,
                        "chat_title": chat_title,
                        "message_id": str(message.id),
                        "sender_id": sender_id,
                        "sender_name": sender_name,
                        "sender_username": sender_username,
                        "text": message.message,
                        "message_date": message_date,
                        "is_group_chat": True,
                    }
        finally:
            await self.client.disconnect()


def _sender_name(sender: object | None) -> str:
    if sender is None:
        return "Unknown"

    first_name = getattr(sender, "first_name", None)
    last_name = getattr(sender, "last_name", None)
    username = getattr(sender, "username", None)
    title = getattr(sender, "title", None)
    name = " ".join(part for part in [first_name, last_name] if part)
    return name or username or title or "Unknown"
