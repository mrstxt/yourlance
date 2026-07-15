from __future__ import annotations

import pytest
from fastapi.testclient import TestClient


@pytest.mark.skip(reason="Auth endpoints moved to admin app (port 8002). "
                   "admin_headers fixture uses CRM app which no longer has /api/auth/login. "
                   "This test is replaced by test_integration_crm.py and test_integration_admin.py.")
def test_health_auth_and_telegram_ingestion(client: TestClient, admin_headers: dict[str, str]) -> None:
    pass
