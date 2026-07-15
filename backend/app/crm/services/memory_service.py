"""Bot "miyasi" xizmati — suhbatlarni tahlil qilish, eslab qolish va o'rganish.

Asosiy funksiyalar:
- Xabarlarni tahlil qilish (kategoriya, sentiment, intent)
- Suhbatlarni conversation ga gruhlash
- O'xshash suhbatlarni topish (memory-based learning)
- Kunlik statistikani hisoblash
- Platforma foydalanuvchilarini kuzatish
"""

from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone
from difflib import SequenceMatcher
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.crm.models.memory import BotConversation, BotMemoryEntry, DailyPlatformStats, PlatformUser

# ── Kategoriyalar va intentlar ──

BUYER_KEYWORDS = [
    "kerak", "kerak edi", "kerak bo'l", "kerakm", "izlayman", "qidiryapman",
    "buyurtma", "zakaz", "ishlatmoqchi", "qilishim kerak", "topshiriq",
    "ish ber", "qil", "yordam", "yordam kerak",
]

SERVICE_OFFER_KEYWORDS = [
    "qilaman", "qila olaman", "taklif", "sotaman", "sotiladi", "arzon",
    "chegirma", "bepul", "qilamiz", "bajaramiz", "xizmat ko'rsataman",
    "professional", "portfolio", "ishlarimiz", "bajardik",
]

GREETING_KEYWORDS = [
    "salom", "assalomu", "assalom", "alom", "hey", "hello", "hi",
    "rahmat", "tashakkur",
]

FEEDBACK_KEYWORDS = [
    "yaxshi", "zo'r", "a'lo", "alo", "ajoyib", "rahmat", "ma'qul",
    "qoniqdim", "yoqdi", "yomon", "yon", "xato", "noto'g'ri", "qayta",
]

INTENT_PATTERNS: dict[str, list[str]] = {
    "buying": BUYER_KEYWORDS,
    "offering": SERVICE_OFFER_KEYWORDS,
    "greeting": GREETING_KEYWORDS,
    "feedback": FEEDBACK_KEYWORDS,
}

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "dizayn": ["logo", "dizayn", "design", "banner", "post", "branding", "logotip", "illustration", "vektor", "grafika"],
    "dasturlash": ["sayt", "web", "landing", "frontend", "backend", "bot", "telegram bot", "dastur", "mobile", "app"],
    "marketing": ["smm", "target", "reklama", "marketing", "promotion", "instagram", "facebook"],
    "video": ["montaj", "video", "animatsiya", "motion", "3d", "vfx"],
    "matn": ["kopirayting", "matn", "content", "blog", "maqola"],
}

SENTIMENT_WORDS: dict[str, list[str]] = {
    "positive": ["yaxshi", "zo'r", "a'lo", "ajoyib", "ma'qul", "qoniqdim", "kerak", "yoqdi", "rahmat"],
    "negative": ["yomon", "yon", "xato", "noto'g'ri", "qayta", "pul yo'q", "qimmat"],
}

INACTIVE_HOURS = 24  # 24 soatdan keyin conversation "completed" deb belgilanadi


# ── Tahlil funksiyalari ──

def normalize_text(text: str) -> str:
    """Matnni normalizatsiya qilish — kichik harf, ortiqcha bo'shliqlarni olib tashlash."""
    return " ".join(re.sub(r"[^\w\s]", " ", text.lower()).split())


def extract_keywords(text: str) -> list[str]:
    """Matndan muhim so'zlarni ajratib olish."""
    normalized = normalize_text(text)
    words = normalized.split()
    # Stop-words
    stop_words = {"va", "bilan", "uchun", "bilan", "kerak", "bu", "shu", "o'sha", "bir", "o'z", "uni", "ular", "biz", "siz", "men"}
    keywords = [w for w in words if w not in stop_words and len(w) > 2]
    return keywords[:20]


def detect_intent(text: str) -> str:
    """Xabardagi asosiy intentni aniqlash."""
    normalized = normalize_text(text)
    for intent, words in INTENT_PATTERNS.items():
        for word in words:
            if word in normalized:
                return intent
    return "general"


def detect_category(text: str) -> str:
    """Xabarning kategoriyasini aniqlash (dizayn, dasturlash vs)."""
    normalized = normalize_text(text)
    for category, words in CATEGORY_KEYWORDS.items():
        for word in words:
            if word in normalized:
                return category
    return "general"


def detect_sentiment(text: str) -> str:
    """Sentiment tahlili — positive/negative/neutral."""
    normalized = normalize_text(text)
    pos_count = sum(1 for w in SENTIMENT_WORDS["positive"] if w in normalized)
    neg_count = sum(1 for w in SENTIMENT_WORDS["negative"] if w in normalized)
    if pos_count > neg_count:
        return "positive"
    if neg_count > pos_count:
        return "negative"
    return "neutral"


def detect_language(text: str) -> str:
    """Tilni aniqlash (sodda usul)."""
    latin_uz_chars = set("o'g'shchaeiou'") 
    latin_uz_count = sum(1 for ch in text.lower() if ch in latin_uz_chars)
    cyrillic_count = sum(1 for ch in text if "\u0400" <= ch <= "\u04FF")
    if cyrillic_count > 3:
        return "uz_cyrl"
    if latin_uz_count > 3 and len(text) > 5:
        return "uz_latn"
    # Check for English
    english_words = sum(1 for w in text.split() if w.isascii() and w.isalpha() and len(w) > 3)
    if english_words > 3:
        return "en"
    return "uz_latn"


# ── Asosiy xizmat funksiyalari ──

def store_message(
    db: Session,
    user_telegram_id: str,
    user_name: str,
    user_username: str | None,
    chat_id: str,
    chat_title: str,
    message_text: str,
    message_date: datetime,
    bot_reply_text: str | None = None,
    is_outgoing: bool = False,
) -> BotMemoryEntry:
    """Xabarni bot miyasiga saqlash va tezkor tahlil qilish."""
    entry = BotMemoryEntry(
        user_telegram_id=user_telegram_id,
        user_name=user_name,
        user_username=user_username,
        chat_id=chat_id,
        chat_title=chat_title,
        message_text=message_text,
        bot_reply_text=bot_reply_text,
        message_date=message_date,
        is_outgoing=is_outgoing,
        extracted_keywords=",".join(extract_keywords(message_text)[:10]),
        sentiment=detect_sentiment(message_text),
        category=detect_category(message_text),
        intent=detect_intent(message_text),
        language=detect_language(message_text),
        normalized_text=normalize_text(message_text),
    )
    db.add(entry)

    # Update or create conversation
    _ensure_conversation(db, user_telegram_id, user_name, user_username, chat_id, chat_title, message_date)

    # Track platform user
    _track_platform_user(db, user_telegram_id, user_name, user_username, message_date)

    return entry


def _ensure_conversation(
    db: Session,
    user_telegram_id: str,
    user_name: str,
    user_username: str | None,
    chat_id: str,
    chat_title: str,
    message_date: datetime,
) -> BotConversation:
    """Mavjud conversation ni topish yoki yangisini yaratish.

    Agar oxirgi xabardan beri INACTIVE_HOURS dan ko'p vaqt o'tgan bo'lsa
    yoki conversation mavjud bo'lmasa, yangi conversation ochiladi.
    """
    existing = db.scalar(
        select(BotConversation).where(
            BotConversation.user_telegram_id == user_telegram_id,
            BotConversation.is_completed == False,
        ).order_by(BotConversation.last_message_at.desc()).limit(1)
    )

    if existing:
        time_since_last = message_date - existing.last_message_at
        if time_since_last > timedelta(hours=INACTIVE_HOURS):
            existing.is_completed = True
            db.flush()
            conv = BotConversation(
                user_telegram_id=user_telegram_id,
                user_name=user_name,
                user_username=user_username,
                chat_id=chat_id,
                chat_title=chat_title,
                message_count=1,
                started_at=message_date,
                last_message_at=message_date,
            )
            db.add(conv)
            return conv
        else:
            existing.message_count += 1
            existing.last_message_at = message_date
            return existing

    conv = BotConversation(
        user_telegram_id=user_telegram_id,
        user_name=user_name,
        user_username=user_username,
        chat_id=chat_id,
        chat_title=chat_title,
        message_count=1,
        started_at=message_date,
        last_message_at=message_date,
    )
    db.add(conv)
    return conv


def _track_platform_user(
    db: Session,
    telegram_id: str,
    full_name: str,
    username: str | None,
    message_date: datetime,
) -> None:
    """Foydalanuvchini platforma user sifatida kuzatish."""
    existing = db.scalar(
        select(PlatformUser).where(PlatformUser.telegram_id == telegram_id).limit(1)
    )
    if existing:
        existing.last_active_at = message_date
    else:
        user = PlatformUser(
            telegram_id=telegram_id,
            telegram_username=username,
            full_name=full_name,
            last_active_at=message_date,
            registered_at=message_date,
        )
        db.add(user)


def find_similar_conversations(
    db: Session,
    message_text: str,
    limit: int = 5,
    min_similarity: float = 0.35,
) -> list[dict]:
    """Xabarga o'xshash bo'lgan eski suhbatlarni topish.

    Bu funksiya orqali bot o'z "miyasida" eng o'xshash xabarlarni qidiradi
    va ularga admin qanday javob berganini topadi.
    """
    normalized = normalize_text(message_text)
    keywords = set(extract_keywords(message_text))

    # Eng so'nggi 500 ta incoming xabarni olish
    entries = db.scalars(
        select(BotMemoryEntry)
        .where(BotMemoryEntry.is_outgoing == False)
        .order_by(BotMemoryEntry.message_date.desc())
        .limit(500)
    ).all()

    scored: list[tuple[float, BotMemoryEntry]] = []
    for entry in entries:
        if not entry.normalized_text:
            continue

        # Matn o'xshashligi
        text_sim = SequenceMatcher(None, normalized, entry.normalized_text).ratio()

        # Kalit so'z o'xshashligi
        entry_kw = set(kw for kw in entry.extracted_keywords.split(",") if kw.strip()) if entry.extracted_keywords else set()
        kw_overlap = len(keywords & entry_kw) / max(len(keywords | entry_kw), 1) if keywords or entry_kw else 0

        # Kategoriya o'xshashligi
        cat_bonus = 0.1 if entry.category == detect_category(message_text) else 0

        combined = (text_sim * 0.6) + (kw_overlap * 0.3) + cat_bonus
        if combined >= min_similarity:
            scored.append((combined, entry))

    scored.sort(key=lambda x: x[0], reverse=True)

    results: list[dict] = []
    for score, entry in scored[:limit]:
        # O'sha conversation dan bot javobini topish
        bot_reply = None
        if entry.user_telegram_id:
            reply_entry = db.scalar(
                select(BotMemoryEntry).where(
                    BotMemoryEntry.user_telegram_id == entry.user_telegram_id,
                    BotMemoryEntry.is_outgoing == True,
                    BotMemoryEntry.message_date > entry.message_date,
                ).order_by(BotMemoryEntry.message_date.asc()).limit(1)
            )
            if reply_entry:
                bot_reply = reply_entry.message_text

        results.append({
            "similarity": round(score, 3),
            "user_name": entry.user_name,
            "message_text": entry.message_text[:200],
            "bot_reply": bot_reply[:500] if bot_reply else None,
            "category": entry.category,
            "intent": entry.intent,
            "message_date": entry.message_date.isoformat(),
        })

    return results


def consolidate_conversations(db: Session) -> dict:
    """Tugallanmagan conversation larni tekshirish va yopish.

    Batch jarayon: INACTIVE_HOURS dan ortiq vaqt davomida xabar
    bo'lmagan conversation larni yopadi.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(hours=INACTIVE_HOURS)
    stale = db.scalars(
        select(BotConversation).where(
            BotConversation.is_completed == False,
            BotConversation.last_message_at < cutoff,
        )
    ).all()

    for conv in stale:
        conv.is_completed = True
        # Conversation xulosasini yaratish
        entries = db.scalars(
            select(BotMemoryEntry).where(
                BotMemoryEntry.user_telegram_id == conv.user_telegram_id,
                BotMemoryEntry.chat_id == conv.chat_id,
                BotMemoryEntry.message_date >= conv.started_at,
                BotMemoryEntry.message_date <= conv.last_message_at,
            ).order_by(BotMemoryEntry.message_date.asc())
        ).all()

        if entries:
            topics = set()
            for e in entries:
                if e.category and e.category != "general":
                    topics.add(e.category)
                if e.extracted_keywords:
                    for kw in e.extracted_keywords.split(","):
                        if kw.strip():
                            topics.add(kw.strip())
            conv.topics = ",".join(topics)[:500]
            conv.summary = f"{len(entries)} xabar, mavzu: {conv.topics[:100]}" if conv.topics else f"{len(entries)} xabar"

    return {"closed": len(stale)}


def compute_daily_stats(db: Session, target_date: date | None = None) -> DailyPlatformStats:
    """Kunlik platforma statistikasini hisoblash."""
    if target_date is None:
        target_date = date.today()

    day_start = datetime(target_date.year, target_date.month, target_date.day, tzinfo=timezone.utc)
    day_end = day_start + timedelta(days=1)

    total_users = db.scalar(select(func.count(PlatformUser.id)))
    active_users = db.scalar(
        select(func.count(PlatformUser.id)).where(
            PlatformUser.last_active_at >= day_start,
            PlatformUser.last_active_at < day_end,
        )
    ) or 0
    new_users = db.scalar(
        select(func.count(PlatformUser.id)).where(
            PlatformUser.registered_at >= day_start,
            PlatformUser.registered_at < day_end,
        )
    ) or 0

    total_conversations = db.scalar(select(func.count(BotConversation.id)))
    new_conversations = db.scalar(
        select(func.count(BotConversation.id)).where(
            BotConversation.started_at >= day_start,
            BotConversation.started_at < day_end,
        )
    ) or 0

    total_messages = db.scalar(select(func.count(BotMemoryEntry.id)))
    new_messages = db.scalar(
        select(func.count(BotMemoryEntry.id)).where(
            BotMemoryEntry.message_date >= day_start,
            BotMemoryEntry.message_date < day_end,
        )
    ) or 0

    bot_connected = db.scalar(
        select(func.count(PlatformUser.id)).where(PlatformUser.bot_connected == True)
    ) or 0

    # Avval mavjud statistikani topish, yo'q bo'lsa yangisini yaratish
    existing = db.scalar(
        select(DailyPlatformStats).where(DailyPlatformStats.stat_date == target_date).limit(1)
    )

    if existing:
        existing.total_users = total_users or 0
        existing.active_users = active_users
        existing.new_users = new_users
        existing.total_conversations = total_conversations or 0
        existing.new_conversations = new_conversations
        existing.total_messages = total_messages or 0
        existing.new_messages = new_messages
        existing.bot_connected_count = bot_connected
        stats = existing
    else:
        stats = DailyPlatformStats(
            stat_date=target_date,
            total_users=total_users or 0,
            active_users=active_users,
            new_users=new_users,
            total_conversations=total_conversations or 0,
            new_conversations=new_conversations,
            total_messages=total_messages or 0,
            new_messages=new_messages,
            bot_connected_count=bot_connected,
        )
        db.add(stats)

    return stats
