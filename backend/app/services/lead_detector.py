from __future__ import annotations

import re
from datetime import datetime, timezone
from difflib import SequenceMatcher

DEFAULT_KEYWORDS = [
    "sayt kerak",
    "dizayn",
    "logo",
    "montaj",
    "bot kerak",
    "frontend",
    "landing",
    "narxi qancha",
]

# Xarid qilish niyatini bildiruvchi kalit so'zlar
BUYER_INTENT_KEYWORDS = [
    "kerak", "kerak edi", "kerak bo'l",
    "so'rayapman", "so'radim", "sorayapman", "soradim",
    "ishlatmoqchi", "qilmoqchi", "qildirmoqchi",
    "buyurtma", "buyurtma ber",
    "narxi qancha", "qancha turadi", "qancha bo'ladi",
    "narx", "byudjet", "budget",
    "ishlab ber", "yordam kerak", "yordam bering",
    "qila olasiz", "qila olasan", "qila olasizmi",
    "topshiriq", "loyiha", "ish", "vazifa",
    "kerak bo'lsa", "kerak bo'ladi",
    "qancha pul", "pul to'layman",
]

# Lead EMASligini bildiruvchi kalit so'zlar (inkor, bekor qilish)
NEGATIVE_KEYWORDS = [
    "kerak emas", "kerakmas", "shart emas",
    "yo'q", "yo'q keragi",
    "emas", "qiziq emas",
    "keragi yo'q", "hozircha yo'q",
    "olaman deb", "olmayman",
    "bajarildi", "topildi",
]

# Lead bo'lishi mumkin bo'lmagan qisqa, oddiy so'zlar
SPAM_WORDS = [
    "salom", "assalom", "rahmat", "ok",
    "ha", "yo'q", "qani",
]

MIN_MESSAGE_LENGTH = 15  # Minimal belgilar soni
FUZZY_MATCH_THRESHOLD = 0.88  # O'xshashlik chegarasi (0.0 - 1.0)
MIN_WORDS_FOR_FUZZY = 3  # Fuzzy match faqat shuncha so'zdan ko'p bo'lsa


def detect_lead(message: dict, keywords: list[str] | None = None) -> dict | None:
    """Leadni aniqlash. Keyword match + xarid niyati + sifat tekshiruvi."""
    raw_text = message.get("text") or ""
    text = normalize_text(raw_text)

    if not text or len(raw_text.strip()) < MIN_MESSAGE_LENGTH:
        return None

    active_keywords = keywords or DEFAULT_KEYWORDS
    matched = find_keyword_match(text, active_keywords)

    if not matched:
        return None

    # Salbiy kalit so'zlar tekshiruvi
    if contains_negative_keyword(text):
        return None

    # Spam/oddiy so'zlar tekshiruvi
    if is_spam_like(text):
        return None

    # Xarid niyati tahlili
    if not has_buyer_intent(text):
        # Agar aniq xarid niyati bo'lmasa, faqat aniq keyword match bo'lsa qabul qilamiz
        if not is_exact_keyword_match(text, normalize_text(matched)):
            return None

    return {
        "source_chat_id": message["chat_id"],
        "source_chat_title": message["chat_title"],
        "sender_name": message["sender_name"],
        "sender_username": message.get("sender_username"),
        "sender_telegram_id": message.get("sender_id"),
        "message_text": message["text"],
        "matched_keyword": matched,
        "status": "new",
        "detected_at": datetime.now(timezone.utc).isoformat(),
    }


def normalize_text(value: str) -> str:
    normalized = value.lower()
    normalized = re.sub(r"[^\w\s']", " ", normalized, flags=re.UNICODE)
    return re.sub(r"\s+", " ", normalized).strip()


def find_keyword_match(text: str, keywords: list[str], threshold: float = FUZZY_MATCH_THRESHOLD) -> str | None:
    """Keyword match + fuzzy match. Qisqa matnlarda faqat aniq match."""
    words = text.split()

    for keyword in keywords:
        normalized_keyword = normalize_text(keyword)
        if not normalized_keyword:
            continue

        # 1. Aniq match (tez va ishonchli)
        if normalized_keyword in text:
            return keyword

        # 2. Qisqa matnlarda fuzzy match qilmaymiz
        if len(words) < MIN_WORDS_FOR_FUZZY:
            continue

        # 3. Fuzzy match - faqat yetarlicha o'xshash bo'lsa
        keyword_words = normalized_keyword.split()
        window_size = max(1, len(keyword_words))

        # Har bir so'z oynasini tekshirish
        for start in range(max(1, len(words) - window_size + 1)):
            candidate = " ".join(words[start: start + window_size])
            if SequenceMatcher(None, normalized_keyword, candidate).ratio() >= threshold:
                return keyword

        # Alohida so'zlarni ham tekshirish
        for word in words:
            if len(word) >= 4 and SequenceMatcher(None, normalized_keyword, word).ratio() >= threshold:
                return keyword

    return None


def is_exact_keyword_match(text: str, keyword: str) -> bool:
    """Kalit so'z matn ichida aniq borligini tekshiradi."""
    return keyword in text


def has_buyer_intent(text: str) -> bool:
    """Xabarda xarid qilish niyati borligini tekshiradi."""
    for intent_word in BUYER_INTENT_KEYWORDS:
        if intent_word in text:
            return True
    return False


def contains_negative_keyword(text: str) -> bool:
    """Xabarda lead bo'lmasligi kerak bo'lgan so'zlar borligini tekshiradi."""
    for negative in NEGATIVE_KEYWORDS:
        if negative in text:
            return True
    return False


def is_spam_like(text: str) -> bool:
    """Xabar spam yoki oddiy salomlashish ekanligini tekshiradi."""
    words = text.split()
    if len(words) <= 2:
        for spam_word in SPAM_WORDS:
            if spam_word in text:
                return True
    return False
