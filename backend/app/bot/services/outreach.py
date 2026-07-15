from __future__ import annotations

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.crm.models.lead import Lead
from app.bot.models.monitoring import AppSetting, LeadOutreachLog, OutgoingProfileMessage

OUTREACH_ENABLED_KEY = "lead_outreach_enabled"
OUTREACH_TEMPLATE_KEY = "lead_outreach_template"
OUTREACH_TEMPLATES_KEY = "lead_outreach_templates"
DEFAULT_OUTREACH_TEMPLATE = (
    "Assalomu alaykum, {full_name}. {group} guruhidagi xabaringizni ko'rdim. "
    "{service} bo'yicha yordam bera olaman. Qisqacha talablaringizni yozib yuborasizmi?"
)
DEFAULT_OUTREACH_TEMPLATES = {
    "first_contact": DEFAULT_OUTREACH_TEMPLATE,
    "follow_up": "Assalomu alaykum, {full_name}. Kecha yozgan xabaringiz bo'yicha yana gaplashsak bo'ladimi?",
    "price_request": "{service} bo'yicha aniq narx aytishim uchun hajmi, muddat va namunani yuborsangiz.",
    "deadline_check": "Ishni qaysi sanagacha topshirish kerak? Deadline aniq bo'lsa, reja qilib beraman.",
}


def get_setting(db: Session, key: str, default: str = "") -> str:
    setting = db.get(AppSetting, key)
    return setting.value if setting else default


def set_setting(db: Session, key: str, value: str) -> AppSetting:
    setting = db.get(AppSetting, key)
    if setting:
        setting.value = value
    else:
        setting = AppSetting(key=key, value=value)
        db.add(setting)
    db.commit()
    db.refresh(setting)
    return setting


def get_outreach_settings(db: Session) -> dict:
    enabled = get_setting(db, OUTREACH_ENABLED_KEY, "false").lower() == "true"
    templates = get_outreach_templates(db)
    return {"enabled": enabled, "template": templates["first_contact"], "templates": templates}


def set_outreach_settings(db: Session, enabled: bool, template: str = "", templates: dict[str, str] | None = None) -> dict:
    clean_templates = sanitize_templates(templates, fallback_template=template)
    set_setting(db, OUTREACH_ENABLED_KEY, "true" if enabled else "false")
    set_setting(db, OUTREACH_TEMPLATE_KEY, clean_templates["first_contact"])
    set_setting(db, OUTREACH_TEMPLATES_KEY, json.dumps(clean_templates, ensure_ascii=False))
    return {"enabled": enabled, "template": clean_templates["first_contact"], "templates": clean_templates}


def queue_first_outreach(db: Session, lead: Lead) -> bool:
    outreach_settings = get_outreach_settings(db)
    if not settings.telegram_profile_mode_enabled:
        return False
    if not outreach_settings["enabled"] or not lead.sender_username:
        return False

    existing = db.scalar(select(LeadOutreachLog).where(LeadOutreachLog.lead_id == lead.id))
    if existing:
        return False

    text = render_outreach_template(outreach_settings["templates"]["first_contact"], lead)
    peer = f"@{lead.sender_username}"
    db.add(OutgoingProfileMessage(peer=peer, text=text, status="pending"))
    db.add(LeadOutreachLog(lead_id=lead.id, peer=peer, message_text=text, status="queued"))
    return True


def get_outreach_templates(db: Session) -> dict[str, str]:
    raw = get_setting(db, OUTREACH_TEMPLATES_KEY, "")
    if raw:
        try:
            loaded = json.loads(raw)
            if isinstance(loaded, dict):
                return sanitize_templates({str(key): str(value) for key, value in loaded.items()})
        except json.JSONDecodeError:
            pass

    legacy_template = get_setting(db, OUTREACH_TEMPLATE_KEY, DEFAULT_OUTREACH_TEMPLATE)
    return sanitize_templates({}, fallback_template=legacy_template)


def sanitize_templates(templates: dict[str, str] | None, fallback_template: str = "") -> dict[str, str]:
    clean = dict(DEFAULT_OUTREACH_TEMPLATES)
    if fallback_template.strip():
        clean["first_contact"] = fallback_template.strip()
    for key, value in (templates or {}).items():
        if key in clean and value.strip():
            clean[key] = value.strip()
    return clean


def render_outreach_template(template: str, lead: Lead) -> str:
    values = {
        "full_name": lead.sender_name,
        "username": f"@{lead.sender_username}" if lead.sender_username else "",
        "service": lead.matched_keyword,
        "keyword": lead.matched_keyword,
        "group": lead.source_chat_title,
        "message": lead.message_text,
    }
    rendered = template
    for key, value in values.items():
        rendered = rendered.replace("{" + key + "}", value or "")
    return rendered.strip()
