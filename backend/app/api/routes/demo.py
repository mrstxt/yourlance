from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token
from app.db.session import get_db
from app.shared.models.enums import LeadStatus
from app.crm.models.finance import Goal, GoalAllocation, MoneyEntry, ScheduleItem
from app.crm.models.lead import Lead
from app.bot.models.monitoring import AdFilterWord, Keyword, LeadOutreachLog, MonitoredChat, OutgoingProfileMessage, TelegramMessage
from app.crm.models.project import Project
from app.bot.models.telegram_profile import TelegramProfileConnection
from app.crm.services.demo_data import DEMO_AD_FILTERS, DEMO_KEYWORDS

router = APIRouter()

DEMO_OWNER_ID = "demo-user"


@router.post("/setup")
async def demo_setup(db: Session = Depends(get_db)) -> dict:
    """Seed the database with demo data and return an access token."""
    # Clean existing demo data
    _clean_demo_data(db)

    # Seed keywords with groups
    for kw in DEMO_KEYWORDS:
        db.add(Keyword(owner_id=DEMO_OWNER_ID, phrase=kw["phrase"], group=kw["group"], is_active=kw["is_active"]))

    # Seed ad filters (reklama filtr so'zlari)
    for af in DEMO_AD_FILTERS:
        db.add(AdFilterWord(owner_id=DEMO_OWNER_ID, phrase=af["phrase"], is_active=af["is_active"]))

    # Seed monitored chats
    db.add(MonitoredChat(owner_id=DEMO_OWNER_ID, chat_id="-1001234567890", title="Uzbek Freelance Jobs", is_active=True))
    db.add(MonitoredChat(owner_id=DEMO_OWNER_ID, chat_id="-1009876543210", title="Dasturchilar Guruhi", is_active=True))

    # Seed leads - "Mijoz yozgan" (incoming, no outreach)
    now = datetime.now(timezone.utc)
    lead1 = Lead(
        owner_id=DEMO_OWNER_ID,
        source_chat_title="Uzbek Freelance Jobs",
        source_chat_id="-1001234567890",
        source_message_id="101",
        sender_name="Azizbek",
        sender_username="aziz_brand",
        sender_telegram_id="1001",
        message_text="Logo va Instagram post dizayn kerak. Bugun gaplashsak bo'ladimi?",
        matched_keyword="logo",
        status=LeadStatus.NEW,
        estimated_budget=Decimal("80"),
        detected_at=now,
    )
    db.add(lead1)

    lead2 = Lead(
        owner_id=DEMO_OWNER_ID,
        source_chat_title="Dasturchilar Guruhi",
        source_chat_id="-1009876543210",
        source_message_id="201",
        sender_name="Madina",
        sender_username="madina_shop",
        sender_telegram_id="1002",
        message_text="Online do'kon uchun sayt kerak, to'lov Click/Payme bo'lsin.",
        matched_keyword="sayt kerak",
        status=LeadStatus.QUALIFIED,
        estimated_budget=Decimal("450"),
        detected_at=now,
    )
    db.add(lead2)

    lead3 = Lead(
        owner_id=DEMO_OWNER_ID,
        source_chat_title="IT Mutaxassislar",
        source_chat_id="-1005555555555",
        source_message_id="301",
        sender_name="Jahongir",
        sender_username="jahon_dev",
        sender_telegram_id="1003",
        message_text="Telegram bot kerak. Buyurtma qabul qilish va to'lov statistikasi chiqsin.",
        matched_keyword="bot kerak",
        status=LeadStatus.CONTACTED,
        estimated_budget=Decimal("200"),
        detected_at=now,
    )
    db.add(lead3)

    # Seed leads - "Reklama yuborilgan" (outreach sent, has LeadOutreachLog)
    lead4 = Lead(
        owner_id=DEMO_OWNER_ID,
        source_chat_title="Web Dizayn Group",
        source_chat_id="-1001111111111",
        source_message_id="401",
        sender_name="Dildora",
        sender_username="dildora_creativ",
        sender_telegram_id="1004",
        message_text="Landing page kerak edi. Bitta mahsulot uchun.",
        matched_keyword="landing",
        status=LeadStatus.NEW,
        estimated_budget=Decimal("120"),
        detected_at=now,
    )
    db.add(lead4)
    db.flush()
    db.add(LeadOutreachLog(
        lead_id=lead4.id,
        peer="@dildora_creativ",
        message_text="Assalomu alaykum, Dildora. Web Dizayn Group guruhidagi xabaringizni ko'rdim. Landing page bo'yicha yordam bera olaman.",
        status="queued",
    ))

    lead5 = Lead(
        owner_id=DEMO_OWNER_ID,
        source_chat_title="Freelance Uzbekistan",
        source_chat_id="-1002222222222",
        source_message_id="501",
        sender_name="Shohruh",
        sender_username="shohruh_web",
        sender_telegram_id="1005",
        message_text="Frontend developer kerak. React va Next.js bilan ishlaydigan.",
        matched_keyword="frontend",
        status=LeadStatus.QUALIFIED,
        estimated_budget=Decimal("600"),
        detected_at=now,
    )
    db.add(lead5)
    db.flush()
    db.add(LeadOutreachLog(
        lead_id=lead5.id,
        peer="@shohruh_web",
        message_text="Assalomu alaykum, Shohruh. Frontend bo'yicha tajribam bor, gaplashsak bo'ladimi? Qanday loyiha haqida kelishib olgan edik? Deadline yaqinlashyapti.",
        status="sent",
    ))

    # Seed projects
    db.add(Project(
        owner_id=DEMO_OWNER_ID,
        client_name="Madina Shop",
        title="E-commerce landing + checkout",
        status="in_progress",
        deadline=datetime.now(timezone.utc),
        agreed_price=Decimal("450"),
        paid_amount=Decimal("150"),
        tracked_minutes=360,
    ))
    db.add(Project(
        owner_id=DEMO_OWNER_ID,
        client_name="Aziz Brand",
        title="Logo package",
        status="review",
        deadline=datetime.now(timezone.utc),
        agreed_price=Decimal("80"),
        paid_amount=Decimal("40"),
        tracked_minutes=95,
    ))

    # Seed money entries
    db.add(MoneyEntry(
        owner_id=DEMO_OWNER_ID,
        direction="income",
        amount=Decimal("150"),
        currency="USD",
        category="Avans",
        note="Madina Shop avans",
        entry_date=now.date(),
    ))
    db.add(MoneyEntry(
        owner_id=DEMO_OWNER_ID,
        direction="expense",
        amount=Decimal("18"),
        currency="USD",
        category="Tools",
        note="Design subscription",
        entry_date=now.date(),
    ))

    # Seed schedule items for calendar — 12 ta demo topshiriq
    from datetime import timedelta
    today = now.date()
    demo_schedule = [
        {"title": "Logo dizaynini topshirish", "desc": "Aziz Brand uchun logo variantlarini tayyorlash", "days": 1, "time": "14:00"},
        {"title": "Madina Shop bilan uchrashuv", "desc": "Saytni to'liq ko'rib chiqish va fikr olish", "days": 2, "time": "10:30"},
        {"title": "Instagram post tayyorlash", "desc": "3 ta mahsulot uchun post dizayn", "days": 2, "time": "16:00"},
        {"title": "Portfolio saytini yangilash", "desc": "Yangi loyihalarni portfolio'ga qo'shish", "days": 3, "time": "09:00"},
        {"title": "Mijoz bilan telefon orqali muloqot", "desc": "Jahongir bilan bot loyihasi tafsilotlari", "days": 4, "time": "11:00"},
        {"title": "Frontend loyihasi prezentatsiyasi", "desc": "Shohruh bilan React loyihasi bo'yicha texnik spetsifikatsiya", "days": 5, "time": "15:00"},
        {"title": "Figma dizaynni yakunlash", "desc": "5 sahifali sayt dizaynini tugatish", "days": 6, "time": "18:00"},
        {"title": "SMM strategiyasini tayyorlash", "desc": "Marketing bo'yicha kelishilgan rejani ishlab chiqish", "days": 7, "time": None},
        {"title": "Domen va hosting sozlash", "desc": "Mijoz sayti uchun domen xarid qilish va hosting sozlash", "days": 8, "time": "12:00"},
        {"title": "Hisobotni topshirish", "desc": "Oy yakuni bo'yicha hisobot", "days": 10, "time": "09:00"},
        {"title": "Telegram bot test", "desc": "Botni sinovdan o'tkazish va xatoliklarni tuzatish", "days": 12, "time": "14:30"},
        {"title": "Loyiha yakuni — topshirish", "desc": "Madina Shop saytini to'liq topshirish", "days": 14, "time": "10:00"},
    ]
    for s in demo_schedule:
        db.add(ScheduleItem(
            owner_id=DEMO_OWNER_ID,
            title=s["title"],
            description=s["desc"],
            date=today + timedelta(days=s["days"]),
            time=s["time"],
            status="planned",
        ))
    db.flush()

    # One 'done' task for yesterday (to show checkmark)
    db.add(ScheduleItem(
        owner_id=DEMO_OWNER_ID,
        title="Dizayn konsepsiyasini tasdiqlash",
        description="Aziz Brand bilan logo bo'yicha final konsepsiyani kelishish",
        date=today - timedelta(days=1),
        time="15:30",
        status="done",
    ))
    db.flush()

    # Seed goals
    goal = Goal(
        owner_id=DEMO_OWNER_ID,
        title="Yangi noutbuk",
        description="16GB RAM, M1 yoki shunga o'xshash noutbuk sotib olish",
        target_amount=Decimal("1500"),
        saved_amount=Decimal("420"),
        currency="USD",
    )
    db.add(goal)
    db.flush()

    # Seed goal allocations
    db.add(GoalAllocation(
        goal_id=goal.id,
        owner_id=DEMO_OWNER_ID,
        keyword_group="dizayn",
        percentage=Decimal("20"),
    ))
    db.add(GoalAllocation(
        goal_id=goal.id,
        owner_id=DEMO_OWNER_ID,
        keyword_group="dasturlash",
        percentage=Decimal("15"),
    ))

    # Seed demo Telegram profile connection (quick connect without real Telethon)
    db.add(TelegramProfileConnection(
        owner_id=DEMO_OWNER_ID,
        api_id="123456",
        api_hash="demo_api_hash_1234567890abcdef",
        phone="+998901234567",
        session_authorized=True,
    ))

    db.commit()

    # Create access token for the configured admin
    admin_subject = settings.admin_username.strip() or settings.admin_email.strip() or "admin"
    token = create_access_token(admin_subject)

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "admin_email": admin_subject,
    }



@router.post("/quick-connect")
async def demo_quick_connect(db: Session = Depends(get_db)) -> dict:
    """Quick mock Telegram profile connection for demo mode.

    This endpoint creates/updates a TelegramProfileConnection
    with session_authorized=True without requiring real Telethon.
    """
    # Upsert demo connection
    conn = db.scalar(
        select(TelegramProfileConnection).where(TelegramProfileConnection.owner_id == DEMO_OWNER_ID)
    )
    if conn:
        conn.session_authorized = True
    else:
        conn = TelegramProfileConnection(
            owner_id=DEMO_OWNER_ID,
            api_id="123456",
            api_hash="demo_api_hash_1234567890abcdef",
            phone="+998901234567",
            session_authorized=True,
        )
        db.add(conn)
    db.commit()

    return {
        "status": "verified",
        "message": "✅ Demo profil muvaffaqiyatli ulandi!",
        "user": {
            "id": "123456789",
            "first_name": "Demo",
            "username": "demo_user",
        }
    }


def _clean_demo_data(db: Session) -> None:
    """Remove all existing demo data from the database."""
    db.query(LeadOutreachLog).delete()
    db.query(OutgoingProfileMessage).delete()
    db.query(TelegramMessage).delete()
    db.query(Lead).delete()
    db.query(Project).delete()
    db.query(MoneyEntry).delete()
    db.query(GoalAllocation).delete()
    db.query(Goal).delete()
    db.query(ScheduleItem).delete()
    db.query(TelegramProfileConnection).delete()
    db.query(AdFilterWord).delete()
    db.query(Keyword).delete()
    db.query(MonitoredChat).delete()
