from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

DEMO_LEADS = [
    {
        "id": "lead-1",
        "source_chat_title": "Uzbek Freelance Jobs",
        "sender_name": "Azizbek",
        "sender_username": "aziz_brand",
        "message_text": "Logo va Instagram post dizayn kerak. Bugun gaplashsak bo'ladimi?",
        "matched_keyword": "logo",
        "status": "new",
        "estimated_budget": Decimal("80"),
        "detected_at": datetime.now(timezone.utc),
    },
    {
        "id": "lead-2",
        "source_chat_title": "Dasturchilar Guruhi",
        "sender_name": "Madina",
        "sender_username": "madina_shop",
        "message_text": "Online do'kon uchun sayt kerak, to'lov Click/Payme bo'lsin.",
        "matched_keyword": "sayt kerak",
        "status": "qualified",
        "estimated_budget": Decimal("450"),
        "detected_at": datetime.now(timezone.utc),
    },
]

DEMO_PROJECTS = [
    {
        "id": "project-1",
        "client_name": "Madina Shop",
        "title": "E-commerce landing + checkout",
        "status": "in_progress",
        "deadline": datetime.now(timezone.utc),
        "agreed_price": Decimal("450"),
        "paid_amount": Decimal("150"),
        "tracked_minutes": 360,
    },
    {
        "id": "project-2",
        "client_name": "Aziz Brand",
        "title": "Logo package",
        "status": "review",
        "deadline": datetime.now(timezone.utc),
        "agreed_price": Decimal("80"),
        "paid_amount": Decimal("40"),
        "tracked_minutes": 95,
    },
]

DEMO_MONEY = [
    {
        "id": "money-1",
        "direction": "income",
        "amount": Decimal("150"),
        "currency": "USD",
        "category": "Avans",
        "note": "Madina Shop avans",
        "entry_date": datetime.now(timezone.utc).date(),
    },
    {
        "id": "money-2",
        "direction": "expense",
        "amount": Decimal("18"),
        "currency": "USD",
        "category": "Tools",
        "note": "Design subscription",
        "entry_date": datetime.now(timezone.utc).date(),
    },
]

DEMO_KEYWORDS = [
    {"phrase": "logo", "group": "dizayn", "is_active": True},
    {"phrase": "dizayn", "group": "dizayn", "is_active": True},
    {"phrase": "logotip", "group": "dizayn", "is_active": True},
    {"phrase": "banner", "group": "dizayn", "is_active": True},
    {"phrase": "branding", "group": "dizayn", "is_active": True},
    {"phrase": "sayt kerak", "group": "dasturlash", "is_active": True},
    {"phrase": "bot", "group": "dasturlash", "is_active": True},
    {"phrase": "backend", "group": "dasturlash", "is_active": True},
    {"phrase": "telegram bot", "group": "dasturlash", "is_active": True},
    {"phrase": "smm", "group": "marketing", "is_active": True},
    {"phrase": "target", "group": "marketing", "is_active": True},
    {"phrase": "reklama", "group": "marketing", "is_active": True},
]

DEMO_AD_FILTERS = [
    {"phrase": "arzon", "is_active": True},
    {"phrase": "sotiladi", "is_active": True},
    {"phrase": "taklif", "is_active": True},
    {"phrase": "chegirma", "is_active": True},
    {"phrase": "bepul", "is_active": True},
    {"phrase": "sotaman", "is_active": True},
    {"phrase": "sotib oling", "is_active": True},
    {"phrase": "aksiya", "is_active": True},
    {"phrase": "skidka", "is_active": True},
    {"phrase": "narx", "is_active": True},
    {"phrase": "tez yetkazish", "is_active": True},
    {"phrase": "ishonchli", "is_active": True},
    {"phrase": "kafolat", "is_active": True},
    {"phrase": "professional", "is_active": True},
    {"phrase": "tajribali", "is_active": True},
]

DEMO_GOALS = [
    {
        "id": "goal-1",
        "title": "Yangi noutbuk",
        "description": "16GB RAM, M1 yoki shunga o'xshash noutbuk sotib olish",
        "target_amount": Decimal("1500"),
        "saved_amount": Decimal("420"),
        "currency": "USD",
    }
]

