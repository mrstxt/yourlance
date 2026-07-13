from __future__ import annotations

from difflib import SequenceMatcher


BLOCKED_PHRASES = ["crm panel", "panelga tushdi", "tez orada javob beraman"]


def suggest_reply(message_text: str, history: list[dict] | None = None, learning_history: list[dict] | None = None) -> str:
    text = message_text.lower()
    history = history or []
    learning_history = learning_history or []
    previous_reply = next((item["text"] for item in reversed(history) if item.get("sender_name") == "Me"), "")
    greeting = "" if any(item.get("sender_name") == "Me" for item in history) else "Assalomu alaykum! "
    learned_reply = find_learned_reply(message_text, learning_history)
    if learned_reply:
        return learned_reply

    if any(word in text for word in ["narx", "qancha", "цена", "price"]):
        return (
            f"{greeting}Tushunarli. Aniq narx aytishim uchun ish hajmi, muddat va "
            "namuna/referenslarni yuborsangiz, sizga mos taklif beraman."
        )

    if any(word in text for word in ["logo", "dizayn", "design", "banner", "post"]):
        return (
            f"{greeting}Dizayn bo'yicha yordam bera olaman. Qaysi format kerak, "
            "muddat qachongacha va uslub bo'yicha namunangiz bormi?"
        )

    if any(word in text for word in ["sayt", "web", "landing", "frontend", "bot"]):
        return (
            f"{greeting}Loyiha bo'yicha gaplashsak bo'ladi. Qisqacha vazifa, "
            "kerakli funksiyalar va muddatni yozib yuborsangiz, yechim taklif qilaman."
        )

    if previous_reply:
        return (
            "Tushunarli, davom ettiramiz. Yana aniqroq aytsangiz: muddat qachongacha va "
            "siz kutayotgan natija qanday bo'lishi kerak?"
        )

    return (
        f"{greeting}Xabaringizni oldim. Qisqacha kerakli ish, muddat va byudjetni "
        "yozib yuborsangiz, sizga aniq javob beraman."
    )


def find_learned_reply(message_text: str, messages: list[dict]) -> str:
    ordered = sorted(messages, key=lambda item: item.get("message_date", ""))
    best_score = 0.0
    best_reply = ""

    for index, item in enumerate(ordered[:-1]):
        if item.get("sender_name") == "Me":
            continue
        score = SequenceMatcher(None, normalize(message_text), normalize(item.get("text", ""))).ratio()
        if score < 0.42 or score <= best_score:
            continue

        next_me = next(
            (
                candidate
                for candidate in ordered[index + 1 : index + 6]
                if candidate.get("sender_name") == "Me" and is_allowed_reply(candidate.get("text", ""))
            ),
            None,
        )
        if next_me:
            best_score = score
            best_reply = next_me["text"]

    return best_reply if best_score >= 0.5 else ""


def normalize(value: str) -> str:
    return " ".join(value.lower().split())


def is_allowed_reply(value: str) -> bool:
    lowered = value.lower()
    return bool(value.strip()) and not any(phrase in lowered for phrase in BLOCKED_PHRASES)
