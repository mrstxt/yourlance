"""
Bot worker kirish nuqtasi.

Bu skript admin panel orqali sozlangan bot token va start xabarini
ishlatib, Telegram Bot API ni polling qiladi.

Agar Telegram profil session fayli ham mavjud bo'lsa,
telegram_profile_worker.py ni ham ishga tushiradi.

Ishlatish:
  python scripts/worker_entrypoint.py
"""

from __future__ import annotations

import asyncio
import json
import logging
import signal
import sys
from pathlib import Path

import httpx

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.core.config import settings
from app.db.base import Base
from app.db.session import SessionLocal, engine

logger = logging.getLogger(__name__)


# ── Helper: DB dan sozlamalarni olish ──

def _get_db_setting(key: str) -> str:
    """AppSetting jadvalidan sozlamani olish."""
    try:
        from app.bot.models.monitoring import AppSetting
        from sqlalchemy import select
        db = SessionLocal()
        try:
            setting = db.get(AppSetting, key)
            return setting.value if setting else ""
        finally:
            db.close()
    except Exception:
        return ""


def _get_bot_config() -> dict:
    """DB va env dan bot sozlamalarini yig'ish."""
    db_token = _get_db_setting("telegram_bot_token")
    db_webhook = _get_db_setting("telegram_webhook_secret")
    db_owner = _get_db_setting("telegram_owner_user_id")
    db_bot_username = _get_db_setting("telegram_bot_username")
    db_start_msg = _get_db_setting("bot_start_message")

    bot_token = db_token or settings.telegram_bot_token or ""
    webhook_secret = db_webhook or settings.telegram_webhook_secret or ""
    owner_user_id = db_owner or settings.telegram_owner_user_id or ""
    bot_username = db_bot_username or ""
    start_message = db_start_msg or ""

    return {
        "bot_token": bot_token,
        "webhook_secret": webhook_secret,
        "owner_user_id": owner_user_id,
        "bot_username": bot_username,
        "start_message": start_message,
    }


# ── Bot API polling (getUpdates) ──

class BotPoller:
    """Bot token orqali Telegram dan xabarlarni polling qiladi."""

    def __init__(self, bot_token: str, bot_username: str = "",
                 start_message: str = "", owner_user_id: str = ""):
        self.bot_token = bot_token
        self.bot_username = bot_username
        self.start_message = start_message
        self.owner_user_id = owner_user_id
        self.api_base = f"https://api.telegram.org/bot{bot_token}"
        self.offset = 0
        self.stop_event = asyncio.Event()
        self.crm_url = "https://yourlance.uz"

    async def _api_call(self, method: str, data: dict | None = None) -> dict | None:
        """Telegram Bot API ga so'rov yuborish."""
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                url = f"{self.api_base}/{method}"
                if data:
                    resp = await client.post(url, json=data)
                else:
                    resp = await client.get(url)
                if resp.status_code == 200:
                    result = resp.json()
                    if result.get("ok"):
                        return result.get("result")
                logger.warning("Telegram API error: %s %s", method, resp.text)
                return None
        except httpx.HTTPError as exc:
            logger.error("Telegram API connection error: %s", exc)
            return None

    def _format_start_reply(self, user_id: str, username: str | None = None) -> str:
        """Start xabarini shakllantirish."""
        profile_line = f"Username: @{username}\n" if username else ""
        bot_link = f"@{self.bot_username}" if self.bot_username else "CRM bot"

        if self.start_message:
            msg = self.start_message
            msg = msg.replace("{user_id}", user_id)
            msg = msg.replace("{username}", username or "")
            msg = msg.replace("{bot_link}", bot_link)
            msg = msg.replace("{crm_url}", self.crm_url)
            return msg.strip()

        # Default message
        return (
            f"👋 Xush kelibsiz! Bu {bot_link} orqali CRM ga ulanasiz.\n\n"
            f"📌 Sizning Telegram ID: {user_id}\n"
            f"{profile_line}"
            "\n"
            "📱 CRM ga ulanish:\n"
            f"1. {self.crm_url} saytiga o'ting\n"
            "2. Ro'yxatdan o'ting yoki kiring\n"
            "3. Profil sozlamalarida «Telegram profilni ulash» bo'limiga kiring\n"
            "4. API ID, API Hash va telefon raqamingizni kiriting\n"
            "5. Bot orqali kelgan kodni tasdiqlang\n"
            "\n"
            "💡 API ma'lumotlarini my.telegram.org saytidan olishingiz mumkin."
        ).strip()

    async def _handle_message(self, update: dict) -> None:
        """Kelgan xabarni qayta ishlash."""
        message = update.get("message") or update.get("business_message") or {}
        text = (message.get("text") or "").strip()
        chat = message.get("chat") or {}
        sender = message.get("from") or {}
        chat_id = chat.get("id")
        user_id = str(sender.get("id", ""))
        username = sender.get("username")

        if not chat_id or not text:
            return

        if text.startswith("/start"):
            reply = self._format_start_reply(user_id, username)
            await self._api_call("sendMessage", {
                "chat_id": chat_id,
                "text": reply,
                "parse_mode": "Markdown",
            })
            print(f"✅ /start → user={user_id} (@{username or '?'}) — reply sent")
            return

        if text.startswith("/id"):
            reply = (
                f"📌 Sizning Telegram ID: {user_id}\n"
            )
            if username:
                reply += f"👤 Username: @{username}\n"
            reply += (
                f"\n"
                f"🔗 CRM: {self.crm_url}\n"
            )
            await self._api_call("sendMessage", {
                "chat_id": chat_id,
                "text": reply,
            })
            print(f"📌 /id → user={user_id}")
            return

        # Other messages: store in DB + check for leads
        try:
            from app.bot.services.telegram_ingestion import ingest_normalized_message
            from datetime import datetime, timezone

            normalized = {
                "update_id": update.get("update_id"),
                "chat_id": str(chat_id),
                "chat_title": chat.get("title") or chat.get("first_name", "") + " " + chat.get("last_name", ""),
                "message_id": str(message.get("message_id", "")),
                "sender_id": user_id,
                "sender_name": sender.get("first_name", "") + " " + sender.get("last_name", ""),
                "sender_username": username,
                "text": text,
                "message_date": datetime.fromtimestamp(message.get("date", 0), tz=timezone.utc),
            }

            db = SessionLocal()
            try:
                result = ingest_normalized_message(db, normalized)
                if result.get("lead"):
                    print(f"🎯 Lead: {result['lead']['matched_keyword']} — {normalized['chat_title']}")
                    # Notify owner
                    if self.owner_user_id:
                        owner_chat_id = self.owner_user_id.strip()
                        if owner_chat_id and owner_chat_id != str(chat_id):
                            lead = result.get("lead", {})
                            notify_text = (
                                "🎯 Yangi lead topildi!\n\n"
                                f"Guruh: {lead.get('source_chat_title', normalized['chat_title'])}\n"
                                f"Keyword: {lead.get('matched_keyword')}\n"
                                f"Kimdan: {normalized['sender_name']} (@{username})\n"
                                f"Xabar: {text[:200]}"
                            )
                            await self._api_call("sendMessage", {
                                "chat_id": owner_chat_id,
                                "text": notify_text,
                            })
                elif result.get("stored"):
                    pass  # Stored silently
            finally:
                db.close()
        except Exception as exc:
            logger.error("Message processing error: %s", exc)

    async def poll_forever(self) -> None:
        """Doimiy polling sikl."""
        print(f"🤖 Bot polling started (bot_username: @{self.bot_username or '?'})")
        print(f"📝 Start message: {'✅ Custom' if self.start_message else '🔴 Default'}")
        print(f"👤 Owner ID: {self.owner_user_id or 'Not set'}")
        print("─" * 40)

        # Try to set webhook first, then fall back to polling
        await self._api_call("deleteWebhook")

        while not self.stop_event.is_set():
            try:
                result = await self._api_call("getUpdates", {
                    "offset": self.offset,
                    "timeout": 30,
                    "allowed_updates": ["message", "business_message"],
                })

                if result and isinstance(result, list):
                    for update in result:
                        update_id = update.get("update_id")
                        if update_id is not None:
                            self.offset = max(self.offset, update_id + 1)
                        await self._handle_message(update)

                if not result:
                    await asyncio.sleep(2)
            except Exception as exc:
                logger.error("Polling error: %s", exc)
                await asyncio.sleep(5)

        print("🤖 Bot polling stopped.")

    def stop(self) -> None:
        self.stop_event.set()


# ── Profile worker (session fayl bilan) ──

async def run_profile_worker() -> None:
    """Telegram profil worker ni ishga tushirish (session fayl kerak)."""
    try:
        from scripts.telegram_profile_worker import main as profile_main
        print("📱 Telegram profile worker starting...")
        await profile_main()
    except Exception as exc:
        print(f"📱 Profile worker error: {exc}")


# ── Main ──

async def main() -> None:
    Base.metadata.create_all(bind=engine)

    # Bot sozlamalarini olish
    config = _get_bot_config()
    bot_token = config["bot_token"]

    if not bot_token:
        print("=" * 60)
        print("  🤖 Bot token topilmadi!")
        print("=" * 60)
        print()
        print("  Bot token sozlanmagan. Iltimos:")
        print("  1. Admin panelga kiring (http://localhost:5174)")
        print("  2. 'Botni sozlash' bo'limiga o'ting")
        print("  3. Bot token kiriting va saqlang")
        print("  4. Keyin ushbu workerni qayta ishga tushiring")
        print()
        print("  Yoki .env faylida TELEGRAM_BOT_TOKEN ni sozlang")
        print("=" * 60)
        sys.exit(1)

    poller = BotPoller(
        bot_token=bot_token,
        bot_username=config["bot_username"],
        start_message=config["start_message"],
        owner_user_id=config["owner_user_id"],
    )

    # Signal handler
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, poller.stop)

    # Bot polling ni boshlash
    poll_task = asyncio.create_task(poller.poll_forever())

    # Profile session fayli bormi?
    session_path_str = settings.telegram_user_session_path
    session_file = Path(f"{session_path_str}.session")
    profile_task = None

    if session_file.exists() and settings.telegram_profile_mode_enabled:
        print(f"📁 Session file found: {session_file}")
        profile_task = asyncio.create_task(run_profile_worker())
    else:
        print(f"📁 Session file not found (expected: {session_file})")
        if session_file.exists():
            print("   Profile mode is disabled (TELEGRAM_PROFILE_MODE_ENABLED=false)")
        print("   Bot API polling is working. Profile features require session file.")

    print()
    print("=" * 50)
    print("  🤖 Yourlance Bot Worker ishga tushdi!")
    print(f"  Token: {bot_token[:12]}...{bot_token[-4:]}")
    print(f"  Polling: {'✅ Active' if bot_token else '❌ No token'}")
    print(f"  Profile: {'✅ Active' if profile_task else '⏸️  Inactive'}")
    print("  To'xtatish: Ctrl+C")
    print("=" * 50)

    try:
        await poll_task
    except asyncio.CancelledError:
        pass

    if profile_task:
        profile_task.cancel()
        try:
            await profile_task
        except asyncio.CancelledError:
            pass


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n👋 Worker stopped.")
