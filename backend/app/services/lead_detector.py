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

# REKLAMA (SERVICE-OFFERING) kalit so'zlar — kimdir xizmat taklif qilayotganda
# Bu so'zlar bilan birga keyword kelsa, lead EMAS deb hisoblanadi
AD_KEYWORDS = [
    # Narx/sotuv
    "arzon", "chegirma", "skidka", "aksiya", "promo",
    "sotiladi", "sotaman", "sotamiz", "sotuv",
    "bepul", "tekin", "kinga",
    # Taklif/tavsiya
    "taklif", "taklif qilamiz", "taklif etamiz",
    "xizmat ko'rsatamiz", "xizmatimiz", "hizmat",
    "buyurtma qabul", "buyurtmalar qabul",
    "professional", "yuqori sifat", "tezkor",
    "kafolat", "kafolat bilan",
    # Portfolio/showcase
    "portfolio", "galereya", "namuna",
    "ishlarimiz", "ishlarim", "bajardik",
    "bajaramiz", "qilamiz", "qilaman",
    "tayyorlaymiz", "tayyorlab beramiz",
    # Reklama/call-to-action
    "yozing", "murojaat qiling", "bog'laning",
    "adminga yozing", "admin", "biz bilan bog'laning",
    "telegram", "kanal", "guruhga",
    "obuna bo'ling", "obuna",
    # Mijozlarni chaqirish
    "kerak bo'lsa", "kerak bo'lganlarga",
    "kerak bo'lganlar", "kerak bulsa",
    "izlayotganlar", "izlayotganlar uchun",
    "elon", "reklama",
]

# Xizmat taklif qilish namunalari (regex patternlar)
AD_PATTERNS = [
    r"\d+%",                    # 50%, 20% chegirma
    r"\$\d+",                   # $20, $50
    r"so'mdan",                  # 50000 so'mdan
    r"@\w+",                     # @username (reklama uchun)
    r"bepul\s+.*(?:logo|dizayn|bot|sayt|smm)",  # bepul logo, bepul dizayn
    r"(?:logo|dizayn|bot|sayt|smm)\s+.*(?:arzon|tekin|bepul)",  # logo arzon, bot tekin
]

# Xizmat taklif qilishni aniqlash uchun nisbat
# Agar so'zlar sonining 30%+ i AD_KEYWORDSdan bo'lsa — reklama deb hisobla
AD_WORD_RATIO_THRESHOLD = 0.30

MIN_MESSAGE_LENGTH = 15  # Minimal belgilar soni
FUZZY_MATCH_THRESHOLD = 0.88  # O'xshashlik chegarasi (0.0 - 1.0)
MIN_WORDS_FOR_FUZZY = 3  # Fuzzy match faqat shuncha so'zdan ko'p bo'lsa


def detect_lead(message: dict, keywords: list[str] | None = None, ad_filters: list[str] | None = None) -> dict | None:
    """Leadni aniqlash. Keyword match + xarid niyati + sifat tekshiruvi + reklama filtri."""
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

    # Reklama (xizmat taklif qilish) tekshiruvi
    # Agar xabar xizmat taklif qilayotgan bo'lsa → lead EMAS
    if is_advertisement(text, extra_ad_keywords=ad_filters):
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


def is_advertisement(text: str, extra_ad_keywords: list[str] | None = None) -> bool:
    """
    Xabar reklama yoki xizmat taklifi ekanligini tekshiradi.
    
    Kimdir "logo qilaman", "dizayn arzon", "bot tayyorlayman"
    deb yozsa — bu lead EMAS, balki xizmat taklifi.
    
    Returns:
        True — agar xabar reklama bo'lsa (lead emas)
        False — agar xabar haqiqiy lead bo'lishi mumkin bo'lsa
    """
    words = text.split()
    if len(words) < 4:
        return False

    all_ad_keywords = set(AD_KEYWORDS)
    if extra_ad_keywords:
        all_ad_keywords.update(k.lower().strip() for k in extra_ad_keywords if k)

    # 1. AD_KEYWORDS asosida tekshirish
    # Har bir ad so'zining matnda necha marta takrorlanganini hisoblaymiz
    total_ad_occurrences = 0
    for ad_word in all_ad_keywords:
        if ad_word in text:
            total_ad_occurrences += text.count(ad_word)

    # Agar xizmat taklif qiluvchi so'zlar ko'p bo'lsa — reklama
    if total_ad_occurrences > 0:
        # Nisbatni hisoblash: AD so'zlar takrori / jami so'zlar
        ratio = total_ad_occurrences / max(1, len(words))
        if ratio >= AD_WORD_RATIO_THRESHOLD:
            return True

    # 2. AD_PATTERNS asosida tekshirish
    for pattern in AD_PATTERNS:
        if re.search(pattern, text):
            return True

    # 3. Xizmat taklifi vs Xarid so'rovi farqlash
    # Agar matnda "kerak" va "qilaman" birga bo'lsa
    # "logotip kerak edi" → xarid (lead)
    # "logotip qilaman" → taklif (reklama)
    offering_words = {"qilaman", "qilamiz", "bajaramiz", "tayyorlayman", "tayyorlaymiz",
                     "sotaman", "sotamiz", "taklif qilaman", "taklif qilamiz"}
    intent_offering = sum(1 for w in offering_words if w in text)
    intent_buying = sum(1 for w in BUYER_INTENT_KEYWORDS if w in text)

    # Agar taklif so'zlari xarid so'zlaridan ko'p bo'lsa — reklama
    if intent_offering > intent_buying:
        return True

    # 4. Matn tuzilishini tekshirish: ko'p emoji/undov belgilar
    # Faqat ad_keywords BILAN birga kelsa (sof emoji spam emas)
    exclamation_count = text.count("!") + text.count("❗") + text.count("🔥") + text.count("💰")
    if exclamation_count >= 5 and total_ad_occurrences >= 2:
        return True

    return False
