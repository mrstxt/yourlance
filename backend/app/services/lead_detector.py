from __future__ import annotations

from datetime import datetime, timezone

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
    text = (message.get("text") or "").lower()
    active_keywords = keywords or DEFAULT_KEYWORDS
    matched = next((keyword for keyword in active_keywords if keyword in text), None)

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

