from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.shared.models.enums import LeadStatus
from app.crm.models.lead import Lead
from app.bot.models.monitoring import AdFilterWord, Keyword, MonitoredChat, TelegramMessage
from app.bot.services.lead_detector import DEFAULT_KEYWORDS, MIN_MESSAGE_LENGTH, detect_lead, is_advertisement
from app.bot.services.outreach import queue_first_outreach

DEMO_OWNER_ID = "demo-user"


def serialize_lead(lead: Lead) -> dict:
    return {
        "id": lead.id,
        "source_chat_id": lead.source_chat_id,
        "source_chat_title": lead.source_chat_title,
        "source_message_id": lead.source_message_id,
        "source_url": build_source_url(lead.source_chat_id, lead.source_message_id),
        "sender_name": lead.sender_name,
        "sender_username": lead.sender_username,
        "sender_telegram_id": lead.sender_telegram_id,
        "message_text": lead.message_text,
        "matched_keyword": lead.matched_keyword,
        "status": lead.status.value if hasattr(lead.status, "value") else str(lead.status),
        "estimated_budget": str(lead.estimated_budget) if lead.estimated_budget is not None else None,
        "detected_at": lead.detected_at.isoformat(),
    }


def build_source_url(chat_id: str | None, message_id: str | None) -> str | None:
    if not chat_id or not message_id:
        return None
    if chat_id.startswith("@"):
        return f"https://t.me/{chat_id[1:]}/{message_id}"
    if chat_id.startswith("-100"):
        return f"https://t.me/c/{chat_id[4:]}/{message_id}"
    return None


def serialize_message(message: TelegramMessage) -> dict:
    return {
        "id": message.id,
        "chat_id": message.chat_id,
        "chat_title": message.chat_title,
        "message_id": message.message_id,
        "sender_id": message.sender_id,
        "sender_name": message.sender_name,
        "sender_username": message.sender_username,
        "text": message.text,
        "message_date": message.message_date.isoformat(),
        "processed_as_lead": message.processed_as_lead,
        "filtered_as_ad": message.filtered_as_ad,
    }


def ensure_default_keywords(db: Session) -> None:
    existing = db.scalar(select(Keyword.id).limit(1))
    if existing:
        return

    db.add_all([Keyword(owner_id=DEMO_OWNER_ID, phrase=phrase) for phrase in DEFAULT_KEYWORDS])
    db.commit()


def get_active_keywords(db: Session) -> list[str]:
    ensure_default_keywords(db)
    rows = db.scalars(select(Keyword).where(Keyword.is_active.is_(True))).all()
    return [row.phrase.lower() for row in rows]


def is_chat_monitored(db: Session, chat_id: str, chat_title: str) -> bool:
    chat = db.scalar(select(MonitoredChat).where(MonitoredChat.chat_id == chat_id))
    if chat:
        return chat.is_active

    # Private chats are accepted by default; groups must be explicitly tracked after first sight.
    if chat_id.startswith("-"):
        db.add(MonitoredChat(owner_id=DEMO_OWNER_ID, chat_id=chat_id, title=chat_title, is_active=True))
        db.commit()
    return True


def normalize_update(update: dict) -> dict | None:
    message = update.get("message") or update.get("business_message")
    if not message:
        return None

    text = message.get("text") or message.get("caption") or ""
    if not text:
        return None

    chat = message.get("chat") or {}
    sender = message.get("from") or {}
    message_date = datetime.fromtimestamp(message.get("date", datetime.now(timezone.utc).timestamp()), tz=timezone.utc)

    return {
        "update_id": update.get("update_id"),
        "chat_id": str(chat.get("id", "")),
        "chat_title": chat.get("title") or chat.get("username") or "Private chat",
        "message_id": str(message.get("message_id", "")) if message.get("message_id") else None,
        "sender_id": str(sender.get("id", "")) if sender.get("id") else None,
        "sender_name": sender.get("first_name") or sender.get("username") or "Unknown",
        "sender_username": sender.get("username"),
        "text": text,
        "message_date": message_date,
    }


def ingest_normalized_message(db: Session, message: dict) -> dict:
    skip_lead_detection = bool(message.pop("skip_lead_detection", False))
    is_group_chat = bool(message.pop("is_group_chat", message["chat_id"].startswith("-")))
    if not is_chat_monitored(db, message["chat_id"], message["chat_title"]):
        return {"stored": False, "lead": None, "reason": "chat_not_monitored"}

    existing_message = None
    if message.get("update_id") is not None:
        existing_message = db.scalar(select(TelegramMessage).where(TelegramMessage.update_id == message["update_id"]))
    elif message.get("message_id"):
        existing_message = db.scalar(
            select(TelegramMessage).where(
                TelegramMessage.chat_id == message["chat_id"],
                TelegramMessage.message_id == message["message_id"],
            )
        )

    if existing_message:
        return {"stored": False, "message": serialize_message(existing_message), "lead": None, "reason": "duplicate_message"}

    stored_message = TelegramMessage(**message)
    db.add(stored_message)
    db.flush()

    if skip_lead_detection:
        db.commit()
        return {"stored": True, "lead": None, "reason": "lead_detection_skipped"}

    keywords = get_active_keywords(db)

    # Reklama filtr so'zlarini yuklash
    ad_filter_rows = db.scalars(
        select(AdFilterWord).where(AdFilterWord.is_active == True)
    ).all()
    ad_filters = [row.phrase.lower() for row in ad_filter_rows]

    detected = detect_lead(
        {
            "chat_id": message["chat_id"],
            "chat_title": message["chat_title"],
            "sender_id": message.get("sender_id"),
            "sender_name": message["sender_name"],
            "sender_username": message.get("sender_username"),
            "text": message["text"],
        },
        keywords=keywords,
        ad_filters=ad_filters,
    )

    if not detected:
        # Keyword match bo'lmasa ham, ad filter statistikasi uchun belgilaymiz
        if is_advertisement(message["text"], extra_ad_keywords=ad_filters):
            stored_message.filtered_as_ad = True
        db.commit()
        return {"stored": True, "lead": None, "reason": "keyword_not_matched"}

    # Lead sifatini baholash
    quality = assess_lead_quality(detected)
    if quality["score"] < 1:
        db.commit()
        return {"stored": True, "lead": None, "reason": "low_quality", "quality": quality}

    duplicate_lead = None
    if message.get("message_id"):
        duplicate_lead = db.scalar(
            select(Lead).where(
                Lead.source_chat_id == message["chat_id"],
                Lead.source_message_id == message["message_id"],
            )
        )

    if duplicate_lead:
        db.commit()
        return {"stored": True, "lead": serialize_lead(duplicate_lead), "reason": "duplicate_lead"}

    lead = Lead(
        owner_id=DEMO_OWNER_ID,
        source_chat_id=detected["source_chat_id"],
        source_chat_title=detected["source_chat_title"],
        source_message_id=message.get("message_id"),
        sender_name=detected["sender_name"],
        sender_username=detected.get("sender_username"),
        sender_telegram_id=detected.get("sender_telegram_id"),
        message_text=detected["message_text"],
        matched_keyword=detected["matched_keyword"],
        status=LeadStatus.NEW,
        estimated_budget=None,
        detected_at=message["message_date"],
    )
    stored_message.processed_as_lead = True
    db.add(lead)
    db.flush()
    if is_group_chat:
        queue_first_outreach(db, lead)
    db.commit()
    db.refresh(lead)
    return {"stored": True, "lead": serialize_lead(lead), "reason": "lead_created", "quality": quality}


def assess_lead_quality(detected: dict) -> dict:
    """Lead sifatini baholaydi. 0-3 ball.
    
    - score < 1: lead yaratilmaydi (past sifat)
    - score >= 1: lead yaratiladi
    
    Ballar:
    - Matn uzunligi (0-1)
    - Byudjet/aloqa ma'lumoti (0-1)
    - Xarid niyati aniqligi (0-1)
    """
    score = 0
    signals = []
    text = detected.get("message_text", "").strip()
    text_lower = text.lower()

    # 1. Matn uzunligi (15-50+ chars)
    length = len(text)
    if length >= 50:
        score += 1
        signals.append("uzun_matn")
    elif length >= 30:
        score += 0.5
        signals.append("orta_matn")
    elif length >= MIN_MESSAGE_LENGTH:
        score += 0.25
        signals.append("qisqa_matn")

    # 2. Byudjet yoki aloqa ma'lumoti
    budget_signals = ["$", "usd", "so'm", "sum", "narx", "byudjet", "budget", "pul", "tolov", "to'lov",
                      "telegram", "@", "+998", "998", "nomer", "raqam"]
    budget_found = any(signal in text_lower for signal in budget_signals)
    if budget_found:
        score += 1
        signals.append("byudjet")

    # 3. Xarid niyati aniqligi
    strong_intent = ["kerak", "kerak edi", "kerak bo'l", "buyurtma", "ishlab ber", "qila olasiz"]
    strong_found = any(intent in text_lower for intent in strong_intent)
    if strong_found:
        score += 1
        signals.append("aniq_niyat")

    return {
        "score": score,
        "signals": signals,
        "length": length,
    }


def ingest_telegram_update(db: Session, update: dict) -> dict:
    message = normalize_update(update)
    if not message:
        return {"stored": False, "lead": None, "reason": "unsupported_update"}
    return ingest_normalized_message(db, message)
