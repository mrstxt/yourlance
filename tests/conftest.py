from __future__ import annotations

import os
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
TEST_DATABASE = ROOT / "yourlance_test.db"

os.environ.update(
    {
        "APP_ENV": "test",
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-characters",
        "ADMIN_USERNAME": "admin",
        "ADMIN_EMAIL": "admin@example.com",
        "ADMIN_PASSWORD": "Strong-Test-Password-123!",
        "DATABASE_URL": f"sqlite:///{TEST_DATABASE}",
        "TELEGRAM_WEBHOOK_SECRET": "test_webhook_secret",
        "TELEGRAM_BOT_TOKEN": "",
    }
)
os.environ.pop("VERCEL", None)
sys.path.insert(0, str(ROOT / "backend"))

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    TEST_DATABASE.unlink(missing_ok=True)
    with TestClient(app) as test_client:
        yield test_client
    TEST_DATABASE.unlink(missing_ok=True)


@pytest.fixture(scope="session")
def admin_headers(client: TestClient) -> dict[str, str]:
    # Username bilan login
    response = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "Strong-Test-Password-123!"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def admin_headers_email(client: TestClient) -> dict[str, str]:
    # Email bilan login (backward compatibility)
    response = client.post(
        "/api/auth/login",
        json={"username": "admin@example.com", "password": "Strong-Test-Password-123!"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def user_headers(client: TestClient) -> dict[str, str]:
    """CRM foydalanuvchi tokeni."""
    # First register a user
    client.post("/api/auth/user/register", json={
        "email": "testuser@example.com",
        "full_name": "Test User",
        "password": "test1234",
        "username": "testuser",
    })
    # Login
    resp = client.post("/api/auth/user/login", json={
        "username": "testuser",
        "password": "test1234",
    })
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture(scope="session")
def sample_lead_id(client: TestClient, user_headers: dict[str, str]) -> str:
    """Ingest a lead via webhook and return its ID."""
    from app.db.session import SessionLocal
    from app.crm.models.lead import Lead
    from app.shared.models.enums import LeadStatus
    from datetime import datetime, timezone

    # Create lead directly in DB for reliable testing
    db = SessionLocal()
    try:
        lead = Lead(
            owner_id="test-owner",
            source_chat_title="Test Jobs",
            source_chat_id="-100123456",
            source_message_id="50",
            sender_name="Ali",
            sender_username="ali_test",
            message_text="Menga landing sayt kerak",
            matched_keyword="landing",
            status=LeadStatus.NEW,
            detected_at=datetime.now(timezone.utc),
        )
        db.add(lead)
        db.commit()
        lead_id = lead.id
    finally:
        db.close()
    return lead_id


@pytest.fixture(scope="session")
def sample_project_id(client: TestClient, user_headers: dict[str, str]) -> str:
    """Create a sample project and return its ID."""
    from app.db.session import SessionLocal
    from app.crm.models.project import Project
    from app.shared.models.enums import ProjectStatus
    from decimal import Decimal

    db = SessionLocal()
    try:
        project = Project(
            owner_id="test-owner",
            client_name="Ali Client",
            title="Logo dizayn",
            description="Logotip yaratish",
            status=ProjectStatus.BACKLOG,
            agreed_price=Decimal("500"),
            paid_amount=Decimal("0"),
            keyword_group="dizayn",
        )
        db.add(project)
        db.commit()
        project_id = project.id
    finally:
        db.close()
    return project_id


@pytest.fixture(scope="session")
def sample_goal_id(client: TestClient, user_headers: dict[str, str]) -> str:
    """Create a sample goal and return its ID."""
    from app.db.session import SessionLocal
    from app.crm.models.finance import Goal
    from decimal import Decimal
    from datetime import date, timedelta

    db = SessionLocal()
    try:
        goal = Goal(
            owner_id="test-owner",
            title="Yangi kompyuter",
            target_amount=Decimal("2000"),
            saved_amount=Decimal("0"),
            deadline=date.today() + timedelta(days=180),
        )
        db.add(goal)
        db.commit()
        goal_id = goal.id
    finally:
        db.close()
    return goal_id


@pytest.fixture(scope="session")
def sample_schedule_id(client: TestClient, user_headers: dict[str, str]) -> str:
    """Create a sample schedule item and return its ID."""
    from app.db.session import SessionLocal
    from app.crm.models.finance import ScheduleItem
    from datetime import date, timedelta

    db = SessionLocal()
    try:
        item = ScheduleItem(
            owner_id="test-owner",
            title="Test uchrashuv",
            date=date.today() + timedelta(days=3),
            time="14:00",
        )
        db.add(item)
        db.commit()
        item_id = item.id
    finally:
        db.close()
    return item_id




