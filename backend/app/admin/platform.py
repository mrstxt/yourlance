"""Platforma admin paneli API endpointlari.

Bu Freelancer CRM dan alohida — platforma miqyosidagi admin panel.
Bot miyasi, foydalanuvchi analitikasi va tizim holatini ko'rish uchun.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import require_admin
from app.db.session import get_db
from app.crm.models.memory import BotConversation, BotMemoryEntry, DailyPlatformStats, PlatformUser
from app.crm.services.memory_service import compute_daily_stats, consolidate_conversations, find_similar_conversations

router = APIRouter(dependencies=[Depends(require_admin)])


@router.get("/platform/stats")
async def platform_stats(db: Session = Depends(get_db)) -> dict:
    """Platforma umumiy statistikasi."""
    total_users = db.scalar(select(func.count(PlatformUser.id))) or 0
    active_today = db.scalar(
        select(func.count(PlatformUser.id)).where(
            PlatformUser.last_active_at >= datetime.now(timezone.utc) - timedelta(days=1)
        )
    ) or 0
    total_conversations = db.scalar(select(func.count(BotConversation.id))) or 0
    total_messages = db.scalar(select(func.count(BotMemoryEntry.id))) or 0
    bot_connected = db.scalar(
        select(func.count(PlatformUser.id)).where(PlatformUser.bot_connected == True)
    ) or 0

    # Oxirgi 7 kunlik stats
    week_ago = date.today() - timedelta(days=7)
    weekly_stats = db.scalars(
        select(DailyPlatformStats).where(DailyPlatformStats.stat_date >= week_ago)
        .order_by(DailyPlatformStats.stat_date.asc())
    ).all()

    return {
        "total_users": total_users,
        "active_today": active_today,
        "total_conversations": total_conversations,
        "total_messages": total_messages,
        "bot_connected": bot_connected,
        "weekly_stats": [
            {
                "date": s.stat_date.isoformat(),
                "active_users": s.active_users,
                "new_users": s.new_users,
                "new_messages": s.new_messages,
                "new_conversations": s.new_conversations,
            }
            for s in weekly_stats
        ],
    }


@router.get("/platform/users")
async def platform_users(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> dict:
    """Platforma foydalanuvchilari ro'yxati."""
    offset = (page - 1) * limit
    total = db.scalar(select(func.count(PlatformUser.id))) or 0
    users = db.scalars(
        select(PlatformUser)
        .order_by(PlatformUser.last_active_at.desc().nullslast())
        .offset(offset)
        .limit(limit)
    ).all()

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "users": [
            {
                "id": u.id,
                "telegram_id": u.telegram_id,
                "username": u.telegram_username,
                "full_name": u.full_name,
                "is_active": u.is_active,
                "bot_connected": u.bot_connected,
                "last_active_at": u.last_active_at.isoformat() if u.last_active_at else None,
                "registered_at": u.registered_at.isoformat() if u.registered_at else None,
            }
            for u in users
        ],
    }


@router.get("/platform/memory")
async def bot_memory(
    search: str | None = Query(default=None, description="Qidirish matni"),
    category: str | None = Query(default=None, description="Kategoriya filtri"),
    intent: str | None = Query(default=None, description="Intent filtri"),
    sentiment: str | None = Query(default=None, description="Sentiment filtri"),
    user_id: str | None = Query(default=None, description="Foydalanuvchi telegram_id si"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
) -> dict:
    """Bot miyasidagi xabarlarni ko'rish."""
    offset = (page - 1) * limit

    stmt = select(BotMemoryEntry).order_by(BotMemoryEntry.message_date.desc())

    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            BotMemoryEntry.message_text.ilike(search_term) |
            BotMemoryEntry.user_name.ilike(search_term)
        )
    if category:
        stmt = stmt.where(BotMemoryEntry.category == category.strip())
    if intent:
        stmt = stmt.where(BotMemoryEntry.intent == intent.strip())
    if sentiment:
        stmt = stmt.where(BotMemoryEntry.sentiment == sentiment.strip())
    if user_id:
        stmt = stmt.where(BotMemoryEntry.user_telegram_id == user_id.strip())

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    entries = db.scalars(stmt.offset(offset).limit(limit)).all()

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "entries": [
            {
                "id": e.id,
                "user_telegram_id": e.user_telegram_id,
                "user_name": e.user_name,
                "user_username": e.user_username,
                "chat_title": e.chat_title,
                "message_text": e.message_text,
                "bot_reply_text": e.bot_reply_text,
                "message_date": e.message_date.isoformat(),
                "is_outgoing": e.is_outgoing,
                "analyzed": e.analyzed,
                "extracted_keywords": e.extracted_keywords,
                "sentiment": e.sentiment,
                "category": e.category,
                "intent": e.intent,
                "language": e.language,
            }
            for e in entries
        ],
    }


@router.get("/platform/memory/similar")
async def find_similar(
    text: str = Query(min_length=3, max_length=500),
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
) -> dict:
    """Berilgan xabarga o'xshash eski suhbatlarni topish."""
    results = find_similar_conversations(db, text, limit=limit)
    return {"results": results}


@router.get("/platform/conversations")
async def bot_conversations(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    completed: bool | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    """Bot conversation lari ro'yxati."""
    offset = (page - 1) * limit

    stmt = select(BotConversation).order_by(BotConversation.last_message_at.desc())
    if completed is not None:
        stmt = stmt.where(BotConversation.is_completed == completed)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    convs = db.scalars(stmt.offset(offset).limit(limit)).all()

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "conversations": [
            {
                "id": c.id,
                "user_telegram_id": c.user_telegram_id,
                "user_name": c.user_name,
                "user_username": c.user_username,
                "chat_title": c.chat_title,
                "message_count": c.message_count,
                "started_at": c.started_at.isoformat(),
                "last_message_at": c.last_message_at.isoformat(),
                "is_completed": c.is_completed,
                "summary": c.summary,
                "outcome": c.outcome,
                "topics": c.topics,
                "lead_status": c.lead_status,
            }
            for c in convs
        ],
    }


@router.get("/platform/memory/categories")
async def memory_categories(db: Session = Depends(get_db)) -> dict:
    """Bot miyasidagi kategoriyalar va ularning statistikasi."""
    total = db.scalar(select(func.count(BotMemoryEntry.id))) or 1
    rows = db.execute(
        select(
            BotMemoryEntry.category,
            func.count(BotMemoryEntry.id).label("count"),
        )
        .where(BotMemoryEntry.category.isnot(None))
        .group_by(BotMemoryEntry.category)
        .order_by(func.count(BotMemoryEntry.id).desc())
    ).all()

    return {
        "categories": [
            {
                "category": row.category,
                "count": row.count,
                "percentage": round((row.count / total) * 100, 1),
            }
            for row in rows
        ],
        "total": total,
    }


@router.post("/platform/consolidate")
async def consolidate(db: Session = Depends(get_db)) -> dict:
    """Conversation larni konsolidatsiya qilish (tugallanganlarni yopish)."""
    result = consolidate_conversations(db)
    db.commit()
    return result


@router.post("/platform/compute-stats")
async def compute_stats(target_date: str | None = Query(default=None), db: Session = Depends(get_db)) -> dict:
    """Kunlik statistikani hisoblash."""
    if target_date:
        dt = date.fromisoformat(target_date)
    else:
        dt = date.today()
    stats = compute_daily_stats(db, dt)
    db.commit()
    return {
        "stat_date": stats.stat_date.isoformat(),
        "total_users": stats.total_users,
        "active_users": stats.active_users,
        "new_users": stats.new_users,
        "total_conversations": stats.total_conversations,
        "new_messages": stats.new_messages,
        "bot_connected_count": stats.bot_connected_count,
    }


@router.get("/platform/daily-stats")
async def daily_stats_history(
    days: int = Query(default=30, ge=1, le=365),
    db: Session = Depends(get_db),
) -> dict:
    """Kunlik statistika tarixi."""
    start_date = date.today() - timedelta(days=days)
    stats = db.scalars(
        select(DailyPlatformStats)
        .where(DailyPlatformStats.stat_date >= start_date)
        .order_by(DailyPlatformStats.stat_date.asc())
    ).all()

    return {
        "stats": [
            {
                "date": s.stat_date.isoformat(),
                "total_users": s.total_users,
                "active_users": s.active_users,
                "new_users": s.new_users,
                "total_conversations": s.total_conversations,
                "new_conversations": s.new_conversations,
                "total_messages": s.total_messages,
                "new_messages": s.new_messages,
                "bot_connected_count": s.bot_connected_count,
            }
            for s in stats
        ]
    }
