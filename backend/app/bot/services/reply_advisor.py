"""Kengaytirilgan reply advisor — bot miyasi bilan integratsiyalangan.

Bot endi:
1. O'z "miyasida" o'xshash suhbatlarni qidiradi
2. Agar topilsa, o'sha suhbatdagi admin javobini qaytaradi
3. Topilmasa, template-based javob beradi
4. Har bir suhbatni eslab qoladi (memory_service orqali)
"""

from __future__ import annotations

from difflib import SequenceMatcher
from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session

from app.crm.services.memory_service import (
    detect_category,
    detect_intent,
    find_similar_conversations,
    normalize_text as normalize_memory_text,
)

BLOCKED_PHRASES = ["crm panel", "panelga tushdi", "tez orada javob beraman"]

TEMPLATE_RESPONSES: dict[str, list[str]] = {
    "buying_price": [
        "Tushunarli. Aniq narx aytishim uchun ish hajmi, muddat va namuna/referenslarni yuborsangiz, sizga mos taklif beraman.",
        "Narxni aniqlash uchun loyiha hajmi va talablaringizni bilishim kerak. Qisqacha yozib yuboring.",
        "Har bir loyiha o'ziga xos, shuning uchun aniq talablaringizni bilsam, aniq narx aytaman.",
    ],
    "buying_design": [
        "Dizayn bo'yicha yordam bera olaman. Qaysi format kerak, muddat qachongacha va uslub bo'yicha namunangiz bormi?",
        "Dizayn sohasida tajribam bor. Loyiha haqida batafsilroq yozsangiz, taklif tayyorlab beraman.",
    ],
    "buying_dev": [
        "Loyiha bo'yicha gaplashsak bo'ladi. Qisqacha vazifa, kerakli funksiyalar va muddatni yozib yuborsangiz, yechim taklif qilaman.",
        "Dasturlash bo'yicha yordam kerak bo'lsa, texnik vazifani tushuntirib bering.",
    ],
    "greeting": [
        "Assalomu alaykum! Xush kelibsiz. Qanday xizmat turi bo'yicha yordam kerak?",
        "Assalomu alaykum! Sizga qanday yordam bera olaman?",
    ],
    "feedback_positive": [
        "Rahmat! Siz bilan ishlash juda yoqimli. Yana kerak bo'lsa, murojaat qiling.",
        "Xursandman! Har doim yordam berishga tayyorman.",
    ],
    "general": [
        "Xabaringizni oldim. Qisqacha kerakli ish, muddat va byudjetni yozib yuborsangiz, sizga aniq javob beraman.",
        "Tushunarli. Iltimos, loyiha haqida batafsilroq ma'lumot bering.",
        "Yordam kerak bo'lsa, yozing. Loyiha turi va muddatini aniqlab olsak, keyin narx va muddatni kelishamiz.",
    ],
    "follow_up": [
        "Tushunarli, davom ettiramiz. Yana aniqroq aytsangiz: muddat qachongacha va siz kutayotgan natija qanday bo'lishi kerak?",
        "Yaxshi, tushunarsiz joylarni aniqlab olsak bo'ladi. Sizni qiziqtirgan asosiy jihat nima?",
    ],
}


def suggest_reply(
    message_text: str,
    history: list[dict] | None = None,
    learning_history: list[dict] | None = None,
    db: Session | None = None,
) -> str:
    """Asosiy javob yaratish funksiyasi.

    Endi 4 qatlamli:
    1. Learning history dan o'xshash xabarga admin javobini topish
    2. Memory (DB) dan o'xshash suhbatlarni topish
    3. Intent/category asosida template javob
    4. Umumiy fallback
    """
    text = message_text.strip()
    if not text:
        return ""

    history = history or []
    learning_history = learning_history or []
    previous_reply = next((item["text"] for item in reversed(history) if item.get("sender_name") == "Me"), "")
    is_first_message = not any(item.get("sender_name") == "Me" for item in history)

    # 1-qatlam: Learning history dan o'rganish
    learned_reply = find_learned_reply(text, learning_history)
    if learned_reply:
        return learned_reply

    # 2-qatlam: Memory (DB) dan o'xshash suhbatlarni qidirish
    if db is not None:
        similar = find_similar_conversations(db, text, limit=1, min_similarity=0.35)
        if similar and similar[0].get("bot_reply") and similar[0]["similarity"] >= 0.4:
            return similar[0]["bot_reply"]

    # 3-qatlam: Intent va category bo'yicha template tanlash
    greeting = "" if not is_first_message else "Assalomu alaykum! "
    intent = detect_intent(text)
    category = detect_category(text)

    reply_key = _select_template_key(intent, category, is_first_message, bool(previous_reply))
    templates = TEMPLATE_RESPONSES.get(reply_key, TEMPLATE_RESPONSES["general"])

    # Deterministik tanlash (message uzunligi bo'yicha)
    template_idx = len(text) % len(templates)
    reply = templates[template_idx]

    # 4-qatlam: Umumiy fallback
    if not reply:
        reply = TEMPLATE_RESPONSES["general"][0]

    return f"{greeting}{reply}"


def _select_template_key(intent: str, category: str, is_first: bool, has_previous_reply: bool) -> str:
    """Intent va category ga qarab eng mos template kalitini tanlash."""
    if intent == "buying":
        if category in ("dizayn",):
            return "buying_design"
        if category in ("dasturlash", "video"):
            return "buying_dev"
        return "buying_price"
    if intent == "greeting" and is_first:
        return "greeting"
    if intent == "feedback":
        return "feedback_positive"
    if has_previous_reply:
        return "follow_up"
    return "general"


def store_conversation_memory(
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
) -> None:
    """Xabarni bot miyasiga saqlash (reply_advisor dan chaqirish uchun)."""
    from app.crm.services.memory_service import store_message as mem_store
    mem_store(
        db=db,
        user_telegram_id=user_telegram_id,
        user_name=user_name,
        user_username=user_username,
        chat_id=chat_id,
        chat_title=chat_title,
        message_text=message_text,
        message_date=message_date,
        bot_reply_text=bot_reply_text,
        is_outgoing=is_outgoing,
    )


def find_learned_reply(message_text: str, messages: list[dict]) -> str:
    """Eski suhbatlardan o'rganilgan javobni topish.

    Bunda foydalanuvchi xabari tarixdagi eng o'xshash xabar bilan
    taqqoslanadi va o'sha xabarga admin qanday javob bergan bo'lsa,
    shu javob qaytariladi.
    """
    ordered = sorted(messages, key=lambda item: item.get("message_date", ""))
    best_score = 0.0
    best_reply = ""

    for index, item in enumerate(ordered[:-1]):
        if item.get("sender_name") == "Me":
            continue
        score = SequenceMatcher(None, normalize_memory_text(message_text), normalize_memory_text(item.get("text", ""))).ratio()
        if score < 0.42 or score <= best_score:
            continue

        next_me =    next(
            (
                candidate
                for candidate in ordered[index + 1 : index + 6]
                if candidate.get("sender_name") == "Me" and _is_allowed_reply(candidate.get("text", ""))
            ),
            None,
        )
        if next_me:
            best_score = score
            best_reply = next_me["text"]

    return best_reply if best_score >= 0.5 else ""


def _is_allowed_reply(value: str) -> bool:
    """Bloklangan iboralarni tekshirish."""
    lowered = value.lower()
    return bool(value.strip()) and not any(phrase in lowered for phrase in BLOCKED_PHRASES)
