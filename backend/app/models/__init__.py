"""Models package — imports all models from restructured modules."""

# ── Admin ──
from app.admin.models import AuditLog, TariffPlan, AdminUser, UserSubscription

# ── Bot ──
from app.bot.models.monitoring import (
    AdFilterWord,
    AppSetting,
    Keyword,
    LeadOutreachLog,
    MonitoredChat,
    OutgoingProfileMessage,
    TelegramMessage,
)
from app.bot.models.telegram import TelegramConnection
from app.bot.models.telegram_profile import TelegramProfileConnection

# ── CRM ──
from app.crm.models.finance import Goal, GoalAllocation, MoneyEntry, ScheduleItem
from app.crm.models.lead import Lead
from app.crm.models.memory import BotConversation, BotMemoryEntry, DailyPlatformStats, PlatformUser
from app.crm.models.project import Project
from app.crm.models.time_entry import TimeEntry

# ── Shared ──
from app.shared.models.user import User


__all__ = [
    "AdFilterWord",
    "AppSetting",
    "AdminUser",
    "AuditLog",
    "BotConversation",
    "BotMemoryEntry",
    "DailyPlatformStats",
    "Goal",
    "GoalAllocation",
    "Keyword",
    "Lead",
    "LeadOutreachLog",
    "MonitoredChat",
    "MoneyEntry",
    "OutgoingProfileMessage",
    "PlatformUser",
    "Project",
    "ScheduleItem",
    "TelegramConnection",
    "TelegramProfileConnection",
    "TelegramMessage",
    "TariffPlan",
    "TimeEntry",
    "User",
    "UserSubscription",
]
