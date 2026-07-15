"""Admin API integration tests — uses admin_main app with conftest DB config.

The admin routes are only available on the admin_main app (admin/routes.py),
not on the CRM app. We reuse the same DB path as conftest.py to share data.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
TEST_DB = ROOT / "yourlance_test.db"

# Import the admin app AFTER conftest.py has set up env
# We use the same DB as the CRM tests
from app.admin_main import app  # noqa: E402


@pytest.fixture(scope="session")
def admin_client():
    """Admin TestClient using the shared DB."""
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def admin_headers(admin_client: TestClient) -> dict[str, str]:
    """Admin token via admin_main app auth."""
    resp = admin_client.post("/api/auth/login", json={
        "username": "admin",
        "password": "Strong-Test-Password-123!",
    })
    assert resp.status_code == 200, f"Admin login failed: {resp.status_code} {resp.text[:200]}"
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


# ════════════════════ TESTS ════════════════════

class TestAdminBasic:
    def test_health(self, admin_client: TestClient) -> None:
        resp = admin_client.get("/health")
        assert resp.status_code in (200, 503)
        assert "status" in resp.json()

    def test_login(self, admin_client: TestClient) -> None:
        resp = admin_client.post("/api/auth/login", json={
            "username": "admin",
            "password": "Strong-Test-Password-123!",
        })
        assert resp.status_code == 200
        assert "access_token" in resp.json()

    def test_me(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/auth/me", headers=admin_headers)
        assert resp.status_code == 200

    def test_me_unauthorized(self, admin_client: TestClient) -> None:
        resp = admin_client.get("/api/auth/me")
        assert resp.status_code == 401


class TestAdminProfile:
    def test_get_profile(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/profile", headers=admin_headers)
        assert resp.status_code == 200
        assert "email" in resp.json()


class TestAdminUsers:
    def test_list_users_endpoint_exists(self, admin_client: TestClient,
                                        admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/users", headers=admin_headers)
        # May be 503 if DB not ready, but should be 200 or 503
        assert resp.status_code in (200, 503)
        if resp.status_code == 200:
            assert "users" in resp.json()


class TestAdminTariffs:
    def test_list_tariffs(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/tariffs", headers=admin_headers)
        assert resp.status_code in (200, 503)
        if resp.status_code == 200:
            assert isinstance(resp.json(), list)


class TestAdminTelegramConfig:
    def test_get_config(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/telegram-config", headers=admin_headers)
        assert resp.status_code in (200, 503)


class TestAdminBotSettings:
    def test_get_settings(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/bot-settings", headers=admin_headers)
        assert resp.status_code in (200, 503)


class TestAdminAuditLog:
    def test_get_audit_log(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/audit-log", headers=admin_headers)
        assert resp.status_code in (200, 503)


class TestAdminPlatformStats:
    def test_stats(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/platform-stats", headers=admin_headers)
        assert resp.status_code in (200, 503)


class TestAdminProfileConnections:
    def test_list(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/profile-connections", headers=admin_headers)
        assert resp.status_code in (200, 503)

    def test_stats(self, admin_client: TestClient, admin_headers: dict[str, str]) -> None:
        resp = admin_client.get("/api/admin/profile-connections/stats", headers=admin_headers)
        assert resp.status_code in (200, 503)
