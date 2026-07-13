from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_auth_and_telegram_ingestion(client: TestClient, admin_headers: dict[str, str]) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    assert client.get("/api/leads").status_code == 401
    assert client.get("/api/leads", headers=admin_headers).json() == []

    assert client.post("/api/telegram/webhook", json={}).status_code == 401

    update = {
        "update_id": 1001,
        "message": {
            "message_id": 50,
            "date": 1_700_000_000,
            "chat": {"id": -100123, "title": "Test Jobs"},
            "from": {"id": 77, "first_name": "Ali", "username": "ali"},
            "text": "Menga landing sayt kerak",
        },
    }
    webhook_headers = {"X-Telegram-Bot-Api-Secret-Token": "test_webhook_secret"}
    accepted = client.post("/api/telegram/webhook", json=update, headers=webhook_headers)
    assert accepted.status_code == 200
    assert accepted.json()["reason"] == "lead_created"

    leads = client.get("/api/leads", headers=admin_headers).json()
    assert len(leads) == 1
    assert leads[0]["source_url"] == "https://t.me/c/123/50"

    updated = client.post(
        f"/api/leads/{leads[0]['id']}/status/contacted",
        headers=admin_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "contacted"

    duplicate = client.post("/api/telegram/webhook", json=update, headers=webhook_headers)
    assert duplicate.status_code == 200
    assert duplicate.json()["reason"] == "duplicate_message"
