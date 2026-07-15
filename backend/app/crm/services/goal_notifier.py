from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from app.core.config import settings
from app.bot.integrations.telegram.base import OutgoingTelegramMessage
from app.bot.integrations.telegram.bot_api import BotApiTelegramGateway
from app.crm.models.finance import Goal

logger = logging.getLogger(__name__)


async def _check_and_notify_goal(goal: Goal, db: Session) -> bool:
    """Check if a goal is achieved and send Telegram notification if not yet notified.
    Returns True if notification was sent."""
    if goal.goal_achieved_notified:
        return False

    if goal.saved_amount < goal.target_amount:
        return False

    owner_chat_id = settings.telegram_owner_user_id.strip()
    if not owner_chat_id:
        logger.warning("TELEGRAM_OWNER_USER_ID not configured; cannot notify about goal: %s", goal.title)
        return False

    if not settings.telegram_bot_token:
        logger.warning("TELEGRAM_BOT_TOKEN not configured; cannot notify about goal: %s", goal.title)
        return False

    deadline_str = goal.deadline.isoformat() if goal.deadline else "Belgilanmagan"
    text = (
        "✅ Maqsadga erishildi!\n\n"
        f"Maqsad: {goal.title}\n"
        f"Maqsad miqdori: ${float(goal.target_amount):.2f}\n"
        f"Yig'ilgan: ${float(goal.saved_amount):.2f}\n"
        f"Muddat: {deadline_str}\n\n"
        "Tabriklaymiz! 🎉"
    )

    try:
        gateway = BotApiTelegramGateway()
        await gateway.send_message(OutgoingTelegramMessage(chat_id=owner_chat_id, text=text))
    except Exception:
        logger.exception("Failed to send goal achievement notification for: %s", goal.title)
        return False

    goal.goal_achieved_notified = True
    db.flush()
    return True


async def notify_goals_achieved(db: Session) -> list[str]:
    """Check all goals and send Telegram notifications for newly achieved ones.
    Returns list of goal titles that were notified."""
    goals = db.query(Goal).filter(
        Goal.saved_amount >= Goal.target_amount,
        Goal.goal_achieved_notified == False,  # noqa: E712
    ).all()

    notified = []
    for goal in goals:
        if await _check_and_notify_goal(goal, db):
            notified.append(goal.title)

    if notified:
        db.commit()

    return notified
