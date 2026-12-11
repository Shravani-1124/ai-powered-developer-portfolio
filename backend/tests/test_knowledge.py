import base64
import json
import logging

import httpx
import pytest

from app.config import get_settings
from app.services.knowledge import KnowledgeError, is_publishable_key, load_portfolio_documents

PUBLISHABLE = "sb_publishable_" + ("a" * 20)


def _jwt(role: str) -> str:
    header = base64.urlsafe_b64encode(b'{"alg":"none"}').decode().rstrip("=")
    payload = base64.urlsafe_b64encode(json.dumps({"role": role}).encode()).decode().rstrip("=")
    return f"{header}.{payload}.sig"


def _configure(monkeypatch, url="https://example.supabase.co", key=PUBLISHABLE) -> None:
    monkeypatch.setenv("SUPABASE_URL", url)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", key)


def test_fetch_uses_published_filters_and_skips_admin_data(monkeypatch):
    calls = []

    def fetch(url, headers, params, timeout):
        calls.append({"url": url, "headers": headers, "params": params, "timeout": timeout})
        if url.endswith("/profiles"):
            return [{"id": "site", "name": "Sai Shravani", "role": "AI + Full-stack Developer"}]
        if url.endswith("/projects"):
            return [
                {
                    "id": "stocklens",
                    "slug": "stocklens",
                    "title": "StockLens",
                    "short_description": "A full-stack stock analysis platform.",
                    "stack": ["Python"],
                    "github_url": "https://github.com/Shravani-1124/stockLens",
                    "live_url": None,
                    "status": "published",
                    "display_order": 1,
                    "images": [{"storagePath": "projects/secret.png"}],
                },
                {
                    "id": "draft-project",
                    "title": "Unpublished",
                    "status": "draft",
                    "display_order": 2,
                },
            ]
        return []

    _configure(monkeypatch)
    documents = load_portfolio_documents(get_settings(), fetch=fetch)

    tables = [call["url"].removeprefix("https://example.supabase.co/rest/v1/") for call in calls]
    assert "admin_users" not in tables
    assert tables == [
        "profiles",
        "contact",
        "projects",
        "experience",
        "education",
        "skill_groups",
        "achievements",
        "leadership",
    ]
    project_call = next(call for call in calls if call["url"].endswith("/projects"))
    assert project_call["params"]["status"] == "eq.published"
    assert project_call["params"]["order"] == "display_order.asc"
    skill_call = next(call for call in calls if call["url"].endswith("/skill_groups"))
    assert "status" not in skill_call["params"]
    assert project_call["headers"]["apikey"] == PUBLISHABLE
    assert project_call["headers"]["Authorization"] == f"Bearer {PUBLISHABLE}"
    assert project_call["timeout"] == 10.0
    ids = [document.id for document in documents]
    assert ids == ["profile:site", "project:stocklens"]
    stocklens = documents[1]
    assert "secret.png" not in stocklens.content
    assert "Unpublished" not in stocklens.content
    assert PUBLISHABLE not in stocklens.content


def test_missing_configuration_does_not_call_supabase(monkeypatch):
    _configure(monkeypatch, url="", key="")
    calls = []

    with pytest.raises(KnowledgeError) as raised:
        load_portfolio_documents(get_settings(), fetch=lambda *args: calls.append(args))

    assert raised.value.args == ("missing-supabase-config",)
    assert calls == []


def test_service_role_key_is_rejected_and_not_logged(monkeypatch, caplog):
    secret = "sb_secret_" + ("b" * 24)
    _configure(monkeypatch, key=secret)

    with caplog.at_level(logging.WARNING):
        with pytest.raises(KnowledgeError) as raised:
            load_portfolio_documents(get_settings(), fetch=lambda *args: [])

    assert raised.value.args == ("rejected-key",)
    assert secret not in caplog.text
    assert "rejected-key" in caplog.text
    assert is_publishable_key(_jwt("service_role")) is False
    assert is_publishable_key(_jwt("anon")) is True


def test_request_failures_stay_visitor_safe(monkeypatch):
    _configure(monkeypatch)

    def fetch(*args):
        raise httpx.ConnectError("connection refused to secret.internal")

    with pytest.raises(KnowledgeError) as raised:
        load_portfolio_documents(get_settings(), fetch=fetch)

    assert raised.value.args == ("supabase-unavailable",)
    assert "secret.internal" not in raised.value.args[0]


def test_unexpected_payload_does_not_invent_documents(monkeypatch):
    _configure(monkeypatch)

    with pytest.raises(KnowledgeError) as raised:
        load_portfolio_documents(get_settings(), fetch=lambda *args: {"message": "not a list"})

    assert raised.value.args == ("supabase-unavailable",)
