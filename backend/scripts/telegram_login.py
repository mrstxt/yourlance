from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.core.config import settings

try:
    from telethon import TelegramClient
except ImportError:
    print("Telethon is not installed. Run: pip install -r backend/requirements.txt")
    raise


async def main() -> None:
    if not settings.telegram_api_id or not settings.telegram_api_hash:
        raise RuntimeError("Set TELEGRAM_API_ID and TELEGRAM_API_HASH in backend/.env first")

    session_path = Path(settings.telegram_user_session_path)
    session_path.parent.mkdir(parents=True, exist_ok=True)

    client = TelegramClient(str(session_path), settings.telegram_api_id, settings.telegram_api_hash)
    await client.start()
    me = await client.get_me()
    if getattr(me, "bot", False):
        await client.log_out()
        raise RuntimeError(
            "You entered a bot token, so Telethon logged in as a bot. "
            "Profile mode needs your personal phone number, not TELEGRAM_BOT_TOKEN. "
            "Run this script again and enter your phone number in international format."
        )
    print("Telegram profile session saved.")
    print(f"User ID: {me.id}")
    print(f"Username: @{me.username}" if me.username else "Username: -")
    print(f"Session path: {session_path}")
    await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
