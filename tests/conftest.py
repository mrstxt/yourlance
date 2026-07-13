from __future__ import annotations

import os
import sys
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
