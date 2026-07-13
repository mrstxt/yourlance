from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token
from app.db.session import get_db
from app.models.enums import LeadStatus
from app.models.finance import Goal, MoneyEntry
from app.models.lead import Lead
from app.models.monitoring import Keyword, LeadOutreachLog, MonitoredChat, OutgoingProfileMessage, TelegramMessage
from app.models.project import Project

router = APIRouter()

DEMO_OWNER_ID = "demo-user"


@router.post("/setup")
async def demo_setup(db: Session = Depends(get_db)) -> dict:
    """Seed the database with demo data and return an access token."""
    # Clean existing demo data
    _clean_demo_data(db)

    # Seed keywords
    keyword_phrases = ["sayt kerak", "dizayn", "logo", "montaj", "bot kerak", "frontend", "landing", "narxi qancha"]
    for phrase in keyword_phrases:
        db.add(Keyword(owner_id=DEMO_OWNER_ID, phrase=phrase, is_active=True))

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

    # Seed goals
    db.add(Goal(
        owner_id=DEMO_OWNER_ID,
        title="Yangi noutbuk",
        target_amount=Decimal("1500"),
        saved_amount=Decimal("420"),
        currency="USD",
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


def _clean_demo_data(db: Session) -> None:
    """Remove all existing demo data from the database."""
    db.query(LeadOutreachLog).delete()
    db.query(OutgoingProfileMessage).delete()
    db.query(TelegramMessage).delete()
    db.query(Lead).delete()
    db.query(Project).delete()
    db.query(MoneyEntry).delete()
    db.query(Goal).delete()
    db.query(Keyword).delete()
    db.query(MonitoredChat).delete()
