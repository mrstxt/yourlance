from __future__ import annotations

import asyncio
import signal
import sys
from datetime import timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.core.config import settings
from app.db.base import Base
from app.db.session import SessionLocal, engine
from sqlalchemy import select

from app.bot.models.monitoring import OutgoingProfileMessage, TelegramMessage
from app.bot.services.reply_advisor import suggest_reply
from app.bot.services.telegram_ingestion import ingest_normalized_message, serialize_message

try:
    from telethon import TelegramClient, events
    from telethon.tl.types import Channel, Chat
except ImportError:
    print("Telethon is not installed. Run: pip install -r backend/requirements.txt")
    raise


def sender_name(sender: object | None) -> str:
    if sender is None:
        return "Unknown"
    first_name = getattr(sender, "first_name", None)
    last_name = getattr(sender, "last_name", None)
    username = getattr(sender, "username", None)
    title = getattr(sender, "title", None)
    name = " ".join(part for part in [first_name, last_name] if part)
    return name or username or title or "Unknown"


async def main() -> None:
    if not settings.telegram_api_id or not settings.telegram_api_hash:
        raise RuntimeError("Set TELEGRAM_API_ID and TELEGRAM_API_HASH in backend/.env")
    if not settings.telegram_profile_mode_enabled:
        raise RuntimeError("Set TELEGRAM_PROFILE_MODE_ENABLED=true in backend/.env")

    Base.metadata.create_all(bind=engine)

    session_path = Path(settings.telegram_user_session_path)
    session_path.parent.mkdir(parents=True, exist_ok=True)
    client = TelegramClient(str(session_path), settings.telegram_api_id, settings.telegram_api_hash)

    await client.connect()
    if not await client.is_user_authorized():
        await client.disconnect()
        raise RuntimeError("Telegram profile session is not authorized. Run: python scripts/telegram_login.py")

    @client.on(events.NewMessage(incoming=True))
    async def handle_new_message(event: events.NewMessage.Event) -> None:
        message = event.message
        if not message.message:
            return

        chat = await event.get_chat()
        sender = await event.get_sender()
        is_group = isinstance(chat, (Channel, Chat))
        chat_username = getattr(chat, "username", None)
        chat_title = getattr(chat, "title", None) or chat_username or sender_name(sender)
        message_date = message.date
        if message_date.tzinfo is None:
            message_date = message_date.replace(tzinfo=timezone.utc)

        normalized = {
            "update_id": None,
            "chat_id": f"@{chat_username}" if chat_username else str(event.chat_id),
            "chat_title": chat_title or ("Telegram group" if is_group else "Private chat"),
            "message_id": str(message.id),
            "sender_id": str(getattr(sender, "id", "")) if sender else None,
            "sender_name": sender_name(sender),
            "sender_username": getattr(sender, "username", None),
            "text": message.message,
            "message_date": message_date,
            "is_group_chat": is_group,
        }

        # Xabarni saqlashda xatolik bo'lsa ham auto-reply ishlashi kerak
        try:
            db = SessionLocal()
            try:
                result = ingest_normalized_message(db, normalized)
                if result.get("lead"):
                    print(f"Lead created: {result['lead']['matched_keyword']} from {normalized['chat_title']}")
                elif result.get("stored"):
                    print(f"Message stored: {normalized['chat_title']}")
            finally:
                db.close()
        except Exception as exc:
            print(f"Message storage failed for {normalized['chat_title']}: {exc}")

        if not is_group and settings.telegram_profile_auto_reply_enabled:
            try:
                db = SessionLocal()
                try:
                    history_rows = db.scalars(
                        select(TelegramMessage)
                        .where(TelegramMessage.chat_id == normalized["chat_id"])
                        .order_by(TelegramMessage.message_date.asc())
                        .limit(30)
                    ).all()
                    learning_rows = db.scalars(
                        select(TelegramMessage)
                        .order_by(TelegramMessage.message_date.desc())
                        .limit(300)
                    ).all()
                    auto_reply_text = suggest_reply(
                        normalized["text"],
                        [serialize_message(row) for row in history_rows],
                        [serialize_message(row) for row in reversed(learning_rows)],
                    )
                finally:
                    db.close()

                if not auto_reply_text.strip():
                    auto_reply_text = settings.telegram_profile_auto_reply_text

                await client.send_message(
                    event.chat_id,
                    auto_reply_text,
                )
                print(f"Auto-replied to {normalized['chat_title']}")
            except Exception as exc:
                print(f"Auto-reply failed for {normalized['chat_title']}: {exc}")

    @client.on(events.NewMessage(outgoing=True))
    async def handle_outgoing_message(event: events.NewMessage.Event) -> None:
        message = event.message
        if not message.message:
            return

        chat = await event.get_chat()
        chat_username = getattr(chat, "username", None)
        chat_title = getattr(chat, "title", None) or chat_username or sender_name(chat)
        message_date = message.date
        if message_date.tzinfo is None:
            message_date = message_date.replace(tzinfo=timezone.utc)

        normalized = {
            "update_id": None,
            "chat_id": f"@{chat_username}" if chat_username else str(event.chat_id),
            "chat_title": chat_title or "Private chat",
            "message_id": str(message.id),
            "sender_id": settings.telegram_owner_user_id or "me",
            "sender_name": "Me",
            "sender_username": chat_username,
            "text": message.message,
            "message_date": message_date,
            "skip_lead_detection": True,
        }

        db = SessionLocal()
        try:
            result = ingest_normalized_message(db, normalized)
            if result.get("stored"):
                print(f"Outgoing message stored: {normalized['chat_title']}")
        finally:
            db.close()

    async def send_pending_messages() -> None:
        while not stop_event.is_set():
            db = SessionLocal()
            try:
                pending = db.scalars(
                    select(OutgoingProfileMessage)
                    .where(OutgoingProfileMessage.status == "pending")
                    .order_by(OutgoingProfileMessage.created_at.asc())
                    .limit(10)
                ).all()
                for item in pending:
                    try:
                        entity = await client.get_entity(item.peer)
                        sent = await client.send_message(entity, item.text)
                        item.status = "sent"
                        item.sent_message_id = str(sent.id)
                        ingest_normalized_message(
                            db,
                            {
                                "update_id": None,
                                "chat_id": f"@{getattr(entity, 'username', None)}"
                                if getattr(entity, "username", None)
                                else str(getattr(entity, "id", item.peer)),
                                "chat_title": getattr(entity, "title", None) or sender_name(entity),
                                "message_id": str(sent.id),
                                "sender_id": settings.telegram_owner_user_id or "me",
                                "sender_name": "Me",
                                "sender_username": getattr(entity, "username", None),
                                "text": item.text,
                                "message_date": sent.date.replace(tzinfo=timezone.utc) if sent.date.tzinfo is None else sent.date,
                                "skip_lead_detection": True,
                            },
                        )
                        print(f"Queued reply sent to {item.peer}")
                    except Exception as exc:
                        item.status = "failed"
                        item.error = str(exc)
                        print(f"Queued reply failed for {item.peer}: {exc}")
                db.commit()
            finally:
                db.close()
            await asyncio.sleep(1)

    stop_event = asyncio.Event()

    def stop() -> None:
        stop_event.set()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stop)

    print("Telegram profile worker is running.")
    print("Incoming private messages will be stored in CRM.")
    print("Private auto-reply is enabled." if settings.telegram_profile_auto_reply_enabled else "Private auto-reply is disabled.")
    print("Group messages matching keywords will become leads.")
    sender_task = asyncio.create_task(send_pending_messages())
    await stop_event.wait()
    sender_task.cancel()
    await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
