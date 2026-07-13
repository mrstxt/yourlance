"""
Railway worker kirish nuqtasi.

Bu skript TELEGRAM_USER_SESSION_PATH da session fayli borligini tekshiradi
va telegram_profile_worker.py ni ishga tushiradi.

Muhim: Railway environment variables da:
  TELEGRAM_USER_SESSION_PATH=/app/data/.sessions/telegram_user

Bu session fayli Railway Volume da saqlanishini ta'minlaydi.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

# Session path settings dan olinadi, Railway env var orqali
from app.core.config import settings

session_path_str = settings.telegram_user_session_path
session_file = Path(f"{session_path_str}.session")

if not session_file.exists():
    print("=" * 60)
    print("  Telegram session fayli topilmadi!")
    print("=" * 60)
    print()
    print(f"  Kutilgan joy: {session_file}")
    print()
    print("  Railway'da birinchi marta ishga tushiryapsiz:")
    print()
    print("  1. Railway dashboard → Worker Service → Shell")
    print("  2. Quyidagi buyruqni bajaring:")
    print(f"     python backend/scripts/telegram_login.py")
    print("  3. Telefon raqam va Telegram kodini kiriting")
    print(f"  Session fayl {session_path_str}.session ga saqlanadi")
    print()
    print("  Muhim: Railway Volume ulanganligiga ishonch hosil qiling!")
    print("  Volume bo'lmasa, session har safar o'chib ketadi.")
    print("=" * 60)
    sys.exit(1)

print(f"Telegram session fayli topildi: {session_file}")
print("Telegram profile worker ishga tushirilmoqda...")

from scripts.telegram_profile_worker import main as worker_main

if __name__ == "__main__":
    import asyncio
    asyncio.run(worker_main())
