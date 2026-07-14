"""
Telegram profilingizni ulash va kanallardan lead yig'ish testi.

Ishlatish:
  python scripts/test_connection.py

Bu skript:
1. .env dan API ID/API Hash ni o'qiydi
2. Telethon orqali Telegram'ga ulanadi
3. So'nggi xabarlarni skan qiladi
4. Kalit so'zlarga mos keladigan lead'larni ko'rsatadi

Test qilish uchun backend/.env faylida quyidagilar bo'lishi kerak:
  TELEGRAM_API_ID=12345
  TELEGRAM_API_HASH=your_api_hash
  TELEGRAM_USER_SESSION_PATH=.sessions/telegram_user

Agar session fayli bo'lmasa, avval telegram_login.py ni ishga tushiring:
  python scripts/telegram_login.py
"""

from __future__ import annotations

import asyncio
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.core.config import settings

try:
    from telethon import TelegramClient
    from telethon.tl.types import Channel, Chat
except ImportError:
    print("❌ Telethon is not installed. Run: pip install -r backend/requirements.txt")
    raise

# ── Lead detection test keywords ──
TEST_KEYWORDS = [
    "sayt kerak", "dizayn", "logo", "bot kerak", "frontend",
    "landing", "narxi qancha", "smm", "target", "montaj",
    "web sayt", "telegram bot", "illustratsiya",
]

AD_KEYWORDS = [
    "arzon", "sotiladi", "taklif", "chegirma", "bepul",
    "qilaman", "bajaramiz", "xizmat ko'rsatamiz",
]


def check_env() -> bool:
    """.env sozlamalarini tekshirish."""
    ok = True

    if not settings.telegram_api_id:
        print("❌  TELEGRAM_API_ID .env faylida ko'rsatilmagan")
        ok = False
    else:
        print(f"✅  TELEGRAM_API_ID = {settings.telegram_api_id}")

    if not settings.telegram_api_hash:
        print("❌  TELEGRAM_API_HASH .env faylida ko'rsatilmagan")
        ok = False
    else:
        print(f"✅  TELEGRAM_API_HASH = {settings.telegram_api_hash[:8]}...")

    session_path = Path(settings.telegram_user_session_path)
    session_file = Path(f"{session_path}.session")
    if session_file.exists():
        print(f"✅  Session fayli mavjud: {session_file}")
    else:
        print(f"⚠️  Session fayli topilmadi: {session_file}")
        print("   Avval 'python scripts/telegram_login.py' ni ishga tushiring.")

    if not settings.database_url.startswith("sqlite"):
        print(f"✅  Ma'lumotlar bazasi: {settings.database_url.split('@')[-1] if '@' in settings.database_url else settings.database_url[:40]}...")
    else:
        print(f"✅  Ma'lumotlar bazasi: {settings.database_url}")

    return ok


async def test_connection() -> None:
    """Telegram'ga ulanish va dialoglarni tekshirish."""
    print("\n╔══════════════════════════════════════════╗")
    print("║   🔌 Telegram ulanish testi             ║")
    print("╚══════════════════════════════════════════╝\n")

    session_path = Path(settings.telegram_user_session_path)
    session_path.parent.mkdir(parents=True, exist_ok=True)

    client = TelegramClient(
        str(session_path),
        settings.telegram_api_id,
        settings.telegram_api_hash,
    )

    print("🔄  Telegram'ga ulanmoqda...")
    await client.connect()

    if not await client.is_user_authorized():
        print("❌  Session authorized emas!")
        print("   'python scripts/telegram_login.py' ni ishga tushiring.")
        await client.disconnect()
        return False

    me = await client.get_me()
    print(f"✅  Ulanish muvaffaqiyatli!")
    print(f"   Foydalanuvchi: {me.first_name} (@{me.username})")
    print(f"   User ID: {me.id}\n")

    # ── Dialoglar ro'yxati ──
    print("╔══════════════════════════════════════════╗")
    print("║   📋 Guruhlar va Kanallar               ║")
    print("╚══════════════════════════════════════════╝\n")

    dialog_count = 0
    group_count = 0
    channel_count = 0
    total_messages = 0
    potential_leads = []

    async for dialog in client.iter_dialogs():
        entity = dialog.entity
        is_group = isinstance(entity, (Channel, Chat))

        if not is_group:
            continue

        dialog_count += 1
        if isinstance(entity, Channel):
            channel_count += 1
            chat_type = "📢 Kanal"
        else:
            group_count += 1
            chat_type = "👥 Guruh"

        title = dialog.name or "(nomsiz)"
        msg_count = dialog.message.total if hasattr(dialog.message, "total") else "?"

        print(f"  {chat_type}: {title}")
        print(f"     ID: {entity.id} | Xabarlar: ~{msg_count}")

        # So'nggi 20 ta xabarni skan qilish
        recent_messages = []
        async for msg in client.iter_messages(entity, limit=20):
            if msg.message and msg.message.strip():
                recent_messages.append({
                    "text": msg.message,
                    "sender_id": str(msg.sender_id) if msg.sender_id else "?",
                    "date": msg.date,
                })

        print(f"     Tekshirilgan: {len(recent_messages)} ta xabar")

        # Lead detection
        for msg in recent_messages:
            total_messages += 1
            text_lower = msg["text"].lower()

            # Reklama filtrini tekshirish
            is_ad = any(ad_word in text_lower for ad_word in AD_KEYWORDS)

            # Keyword match
            matched = None
            for kw in TEST_KEYWORDS:
                if kw in text_lower:
                    matched = kw
                    break

            if matched:
                # Agar reklama bo'lsa, lead EMAS
                if is_ad:
                    print(f"     ⛔  Reklama filtrlandi: \"{msg['text'][:60]}...\"")
                    print(f"         Kalit so'z: \"{matched}\" + Reklama so'zi topildi")
                else:
                    potential_leads.append({
                        "chat": title,
                        "text": msg["text"],
                        "keyword": matched,
                        "date": msg["date"],
                    })
                    print(f"     🎯  LEAD: \"{msg['text'][:80]}...\"")
                    print(f"         Kalit so'z: \"{matched}\"")

        print()

    # ── Xulosa ──
    print("\n╔══════════════════════════════════════════╗")
    print("║   📊 Test natijalari                    ║")
    print("╚══════════════════════════════════════════╝\n")

    print(f"   Jami guruhlar: {dialog_count}")
    print(f"   Kanallar: {channel_count}")
    print(f"   Guruhlar: {group_count}")
    print(f"   Tekshirilgan xabarlar: {total_messages}")
    print(f"   Topilgan lead'lar: {len(potential_leads)}")

    if potential_leads:
        print("\n   🎯 Topilgan lead'lar:")
        for i, lead in enumerate(potential_leads[:10], 1):
            print(f"   {i}. [{lead['chat']}] \"{lead['keyword']}\" → {lead['text'][:60]}...")
        if len(potential_leads) > 10:
            print(f"      ... va yana {len(potential_leads) - 10} ta")

    print("\n✅  Test tugadi!")
    await client.disconnect()
    return True


async def main() -> None:
    print("╔══════════════════════════════════════════╗")
    print("║   🤖 Telegram Profil Testi              ║")
    print("║   Yourlance Platform                    ║")
    print("╚══════════════════════════════════════════╝\n")

    print("📋  .Env sozlamalarini tekshirish:\n")
    if not check_env():
        print("\n❌  .env sozlamalarida xatolik bor. Avval .env faylini to'g'rilang.")
        sys.exit(1)

    await test_connection()


if __name__ == "__main__":
    asyncio.run(main())
