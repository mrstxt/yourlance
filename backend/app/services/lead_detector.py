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


def detect_lead(message: dict, keywords: list[str] | None = None) -> dict | None:
    text = normalize_text(message.get("text") or "")
    active_keywords = keywords or DEFAULT_KEYWORDS
    matched = find_keyword_match(text, active_keywords)

    if not matched:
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


def find_keyword_match(text: str, keywords: list[str], threshold: float = 0.72) -> str | None:
    words = text.split()
    for keyword in keywords:
        normalized_keyword = normalize_text(keyword)
        if not normalized_keyword:
            continue
        if normalized_keyword in text:
            return keyword

        keyword_words = normalized_keyword.split()
        window_size = max(1, len(keyword_words))
        candidates = [" ".join(words[index : index + window_size]) for index in range(max(1, len(words) - window_size + 1))]
        candidates.extend(words)
        if any(SequenceMatcher(None, normalized_keyword, candidate).ratio() >= threshold for candidate in candidates):
            return keyword
    return None
