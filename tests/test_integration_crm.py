"""CRM API integration tests — auth user, leads, projects, finance, calendar."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient


# ═══════════════════════════════════════════════════════════════════════
# USER AUTH
# ═══════════════════════════════════════════════════════════════════════

class TestUserAuth:
    def test_register_user(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/register", json={
            "email": "testuser@example.com",
            "full_name": "Test User",
            "password": "test1234",
            "username": "testuser",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert "access_token" in data
        assert data["user"]["email"] == "testuser@example.com"
        assert data["user"]["full_name"] == "Test User"
        assert data["user"]["username"] == "testuser"

    def test_register_duplicate_email(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/register", json={
            "email": "testuser@example.com",
            "full_name": "Another User",
            "password": "test1234",
        })
        assert resp.status_code == 409
        assert "allaqachon ro'yxatdan o'tgan" in resp.json()["detail"]

    def test_check_username_available(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/check-username", json={
            "username": "newuser12345",
        })
        assert resp.status_code == 200
        assert resp.json()["available"] is True

    def test_check_username_taken(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/check-username", json={
            "username": "testuser",
        })
        assert resp.status_code == 200
        assert resp.json()["available"] is False

    def test_check_username_too_short(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/check-username", json={
            "username": "abc",
        })
        # Pydantic min_length=6 validation — returns 422
        assert resp.status_code == 422

    def test_login_with_username(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/login", json={
            "username": "testuser",
            "password": "test1234",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert "access_token" in data
        assert data["user"]["email"] == "testuser@example.com"

    def test_login_wrong_password(self, client: TestClient) -> None:
        resp = client.post("/api/auth/user/login", json={
            "username": "testuser",
            "password": "wrongpassword",
        })
        assert resp.status_code == 401

    def test_get_current_user(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/auth/user/me", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert data["email"] == "testuser@example.com"
        assert data["full_name"] == "Test User"
        assert data["is_active"] is True
        assert data["trial_days"] >= 14

    def test_change_password(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/auth/user/change-password", headers=user_headers, json={
            "current_password": "test1234",
            "new_password": "newpass5678",
        })
        assert resp.status_code == 200
        assert resp.json()["success"] is True

        # Login with new password
        resp = client.post("/api/auth/user/login", json={
            "username": "testuser",
            "password": "newpass5678",
        })
        assert resp.status_code == 200

        # Change back
        new_token = resp.json()["access_token"]
        # Proper change back
        resp = client.post("/api/auth/user/change-password", headers={
            "Authorization": f"Bearer {new_token}",
        }, json={
            "current_password": "newpass5678",
            "new_password": "test1234",
        })
        assert resp.status_code == 200
        assert resp.json()["success"] is True


# ═══════════════════════════════════════════════════════════════════════
# SUPPORT CHAT
# ═══════════════════════════════════════════════════════════════════════

class TestSupportChat:
    def test_send_support_message(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/auth/user/support/send", headers=user_headers, json={
            "text": "Yordam kerak! Loyiha yaratishda xatolik.",
        })
        assert resp.status_code == 200
        assert resp.json()["sent"] is True
        assert "message_id" in resp.json()

    def test_send_empty_support_message(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/auth/user/support/send", headers=user_headers, json={
            "text": "",
        })
        assert resp.status_code == 400

    def test_get_support_messages(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/auth/user/support/messages", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        if len(data) > 0:
            msg = data[0]
            assert "text" in msg
            assert "user_email" in msg


# ═══════════════════════════════════════════════════════════════════════
# LEADS
# ═══════════════════════════════════════════════════════════════════════

class TestLeads:
    def test_list_leads_empty(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/leads", headers=user_headers)
        assert resp.status_code == 200
        assert resp.json() == []

    def test_list_leads_requires_auth(self, client: TestClient) -> None:
        resp = client.get("/api/leads")
        assert resp.status_code == 401

    def test_lead_status_transitions(self, client: TestClient, user_headers: dict[str, str],
                                     sample_lead_id: str) -> None:
        transitions = ["contacted", "qualified", "won", "lost"]
        for status in transitions:
            resp = client.post(f"/api/leads/{sample_lead_id}/status/{status}",
                               headers=user_headers)
            assert resp.status_code == 200, f"Failed transition to {status}"
            assert resp.json()["status"] == status

    def test_lead_invalid_status(self, client: TestClient, user_headers: dict[str, str],
                                 sample_lead_id: str) -> None:
        resp = client.post(f"/api/leads/{sample_lead_id}/status/invalid_status",
                           headers=user_headers)
        assert resp.status_code == 422

    def test_lead_not_found(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/leads/nonexistent-id/status/contacted",
                           headers=user_headers)
        assert resp.status_code == 404

    def test_update_lead_info(self, client: TestClient, user_headers: dict[str, str],
                              sample_lead_id: str) -> None:
        resp = client.patch(f"/api/leads/{sample_lead_id}", headers=user_headers, json={
            "estimated_budget": 500,
            "phone": "+998901234567",
            "email": "client@example.com",
            "notes": "Qiziqarli mijoz",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert float(data["estimated_budget"]) == 500.0
        assert data["phone"] == "+998901234567"
        assert data["email"] == "client@example.com"
        assert data["notes"] == "Qiziqarli mijoz"

    def test_lead_reminder_set_and_clear(self, client: TestClient, user_headers: dict[str, str],
                                         sample_lead_id: str) -> None:
        future = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()

        # Set reminder
        resp = client.post(f"/api/leads/{sample_lead_id}/reminder",
                           headers=user_headers, json={"reminder_at": future})
        assert resp.status_code == 200
        assert resp.json()["reminder_at"] is not None

        # List reminders
        resp = client.get("/api/leads/reminders", headers=user_headers)
        assert resp.status_code == 200
        assert len(resp.json()) >= 1

        # Clear reminder
        resp = client.delete(f"/api/leads/{sample_lead_id}/reminder",
                             headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["reminder_at"] is None

    def test_list_leads_with_filters(self, client: TestClient, user_headers: dict[str, str],
                                     sample_lead_id: str) -> None:
        # Filter by status
        resp = client.get("/api/leads?status=contacted", headers=user_headers)
        assert resp.status_code == 200

        # Filter by search
        resp = client.get("/api/leads?search=landing", headers=user_headers)
        assert resp.status_code == 200


# ═══════════════════════════════════════════════════════════════════════
# PROJECTS
# ═══════════════════════════════════════════════════════════════════════

class TestProjects:
    def test_list_projects(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/projects", headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_update_project_status(self, client: TestClient, user_headers: dict[str, str],
                                   sample_project_id: str) -> None:
        resp = client.patch(f"/api/projects/{sample_project_id}", headers=user_headers, json={
            "status": "in_progress",
        })
        assert resp.status_code == 200
        assert resp.json()["status"] == "in_progress"

    def test_update_project_keyword_group(self, client: TestClient, user_headers: dict[str, str],
                                          sample_project_id: str) -> None:
        resp = client.patch(f"/api/projects/{sample_project_id}", headers=user_headers, json={
            "keyword_group": "dizayn",
        })
        assert resp.status_code == 200
        assert resp.json()["keyword_group"] == "dizayn"

    def test_project_not_found(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.patch("/api/projects/nonexistent-id", headers=user_headers, json={
            "status": "done",
        })
        assert resp.status_code == 404

    def test_portfolio(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/projects/portfolio", headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_project_analytics(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/projects/analytics", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "total" in data
        assert "active" in data
        assert "completed" in data
        assert "deadline_risk" in data
        assert "group_breakdown" in data

    def test_time_entries(self, client: TestClient, user_headers: dict[str, str],
                          sample_project_id: str) -> None:
        # Create time entry
        resp = client.post(f"/api/projects/{sample_project_id}/time-entries",
                           headers=user_headers, json={
                               "minutes": 120,
                               "description": "Dizayn ustida ishladim",
                           })
        assert resp.status_code == 200
        data = resp.json()
        assert data["minutes"] == 120
        assert data["description"] == "Dizayn ustida ishladim"
        assert data["total_tracked_minutes"] >= 120

        # List time entries
        resp = client.get(f"/api/projects/{sample_project_id}/time-entries",
                          headers=user_headers)
        assert resp.status_code == 200
        assert len(resp.json()) >= 1

        # Delete time entry
        entry_id = data["id"]
        resp = client.delete(f"/api/projects/{sample_project_id}/time-entries/{entry_id}",
                             headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["deleted"] is True

    def test_project_communication(self, client: TestClient, user_headers: dict[str, str],
                                   sample_project_id: str) -> None:
        resp = client.get(f"/api/projects/{sample_project_id}/communication",
                          headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


# ═══════════════════════════════════════════════════════════════════════
# FINANCE
# ═══════════════════════════════════════════════════════════════════════

class TestFinance:
    def test_create_goal(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/finance/goals", headers=user_headers, json={
            "title": "Yangi kompyuter",
            "description": "MacBook Pro uchun jamg'arma",
            "target_amount": 2000,
            "deadline": str(date.today() + timedelta(days=180)),
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["title"] == "Yangi kompyuter"
        assert float(data["target_amount"]) == 2000

    def test_list_goals(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/finance/goals", headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_update_goal(self, client: TestClient, user_headers: dict[str, str],
                         sample_goal_id: str) -> None:
        resp = client.patch(f"/api/finance/goals/{sample_goal_id}",
                            headers=user_headers, json={
                                "saved_amount": 500,
                            })
        assert resp.status_code == 200
        assert float(resp.json()["saved_amount"]) == 500

    def test_delete_goal(self, client: TestClient, user_headers: dict[str, str],
                         sample_goal_id: str) -> None:
        resp = client.delete(f"/api/finance/goals/{sample_goal_id}",
                             headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["deleted"] is True

    def test_payment_breakdown(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/finance/payment-breakdown", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "total_paid" in data
        assert "total_remaining" in data
        assert "projects" in data
        assert "monthly" in data

    def test_monthly_summary(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/finance/monthly-summary", headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_apply_allocations(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/finance/apply-allocations", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "total_allocated" in data


# ═══════════════════════════════════════════════════════════════════════
# CALENDAR
# ═══════════════════════════════════════════════════════════════════════

class TestCalendar:
    def test_create_schedule_item(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/calendar", headers=user_headers, json={
            "title": "Loyiha uchrashuvi",
            "description": "Mijoz bilan zoom orqali",
            "date": str(date.today() + timedelta(days=3)),
            "time": "14:00",
            "is_all_day": False,
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["title"] == "Loyiha uchrashuvi"
        assert data["time"] == "14:00"

    def test_list_schedule(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/calendar", headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)
        # Should include project deadlines too
        assert len(resp.json()) >= 1

    def test_list_schedule_by_month(self, client: TestClient, user_headers: dict[str, str]) -> None:
        today = date.today()
        resp = client.get(f"/api/calendar?year={today.year}&month={today.month}",
                          headers=user_headers)
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_update_schedule_item(self, client: TestClient, user_headers: dict[str, str],
                                  sample_schedule_id: str) -> None:
        resp = client.patch(f"/api/calendar/{sample_schedule_id}",
                            headers=user_headers, json={
                                "status": "done",
                            })
        assert resp.status_code == 200
        assert resp.json()["status"] == "done"

    def test_delete_schedule_item(self, client: TestClient, user_headers: dict[str, str],
                                  sample_schedule_id: str) -> None:
        resp = client.delete(f"/api/calendar/{sample_schedule_id}",
                             headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["deleted"] is True

    def test_create_recurring_item(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.post("/api/calendar", headers=user_headers, json={
            "title": "Haftalik hisobot",
            "date": str(date.today()),
            "is_recurring": True,
            "repeat_type": "weekly",
            "repeat_interval": 1,
            "repeat_end_date": str(date.today() + timedelta(days=90)),
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["is_recurring"] is True
        assert data["repeat_type"] == "weekly"


# ═══════════════════════════════════════════════════════════════════════
# TELEGRAM (non-webhook)
# ═══════════════════════════════════════════════════════════════════════

class TestTelegramAPI:
    def test_telegram_status(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/telegram/status", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "bot_token_configured" in data

    def test_keywords_crud(self, client: TestClient, user_headers: dict[str, str]) -> None:
        # Create
        resp = client.post("/api/telegram/keywords", headers=user_headers, json={
            "phrase": "smm",
            "group": "marketing",
            "is_active": True,
        })
        assert resp.status_code == 200
        kw_id = resp.json()["id"]

        # List
        resp = client.get("/api/telegram/keywords", headers=user_headers)
        assert resp.status_code == 200
        assert len(resp.json()) >= 1

        # Update group
        resp = client.patch(f"/api/telegram/keywords/{kw_id}", headers=user_headers, json={
            "group": "marketing",
        })
        assert resp.status_code == 200
        assert resp.json()["group"] == "marketing"

        # Delete
        resp = client.delete(f"/api/telegram/keywords/{kw_id}", headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["deleted"] is True

    def test_monitored_chats_crud(self, client: TestClient, user_headers: dict[str, str]) -> None:
        # Create
        resp = client.post("/api/telegram/monitored-chats", headers=user_headers, json={
            "chat_id": "-1001234567890",
            "title": "Freelance Jobs",
            "is_active": True,
        })
        assert resp.status_code == 200
        chat_id = resp.json()["id"]

        # List
        resp = client.get("/api/telegram/monitored-chats", headers=user_headers)
        assert resp.status_code == 200
        assert len(resp.json()) >= 1

        # Delete
        resp = client.delete(f"/api/telegram/monitored-chats/{chat_id}",
                             headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["deleted"] is True

    def test_ad_filters_crud(self, client: TestClient, user_headers: dict[str, str]) -> None:
        # Create
        resp = client.post("/api/telegram/ad-filters", headers=user_headers, json={
            "phrase": "reklama",
            "is_active": True,
        })
        assert resp.status_code == 200
        filter_id = resp.json()["id"]

        # List
        resp = client.get("/api/telegram/ad-filters", headers=user_headers)
        assert resp.status_code == 200
        assert len(resp.json()) >= 1

        # Delete
        resp = client.delete(f"/api/telegram/ad-filters/{filter_id}",
                             headers=user_headers)
        assert resp.status_code == 200
        assert resp.json()["deleted"] is True

    def test_lead_stats(self, client: TestClient, user_headers: dict[str, str]) -> None:
        resp = client.get("/api/telegram/lead-stats", headers=user_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "total_leads" in data
        assert "total_messages" in data
        assert "by_chat" in data
        assert "by_keyword" in data


# ═══════════════════════════════════════════════════════════════════════
# WEBHOOK (unauthenticated)
# ═══════════════════════════════════════════════════════════════════════

class TestTelegramWebhook:
    def test_webhook_requires_secret(self, client: TestClient) -> None:
        resp = client.post("/api/telegram/webhook", json={})
        assert resp.status_code == 401
