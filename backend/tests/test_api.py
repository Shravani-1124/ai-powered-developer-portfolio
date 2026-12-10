import logging

import httpx
from fastapi.testclient import TestClient
from openai import APIStatusError, APITimeoutError

from app.config import get_settings
from app.main import create_app
from app.services.chat import UNAVAILABLE_NOTICE

client = TestClient(create_app())


def _secret() -> str | None:
    return get_settings().openai_api_key


def _assert_secret_stays_hidden(text: str) -> None:
    secret = _secret()
    if secret:
        assert secret not in text
    assert "Traceback" not in text
    assert "sk-test-should-not-leak" not in text


def test_health_is_ok() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "portfolio-assistant"}
    _assert_secret_stays_hidden(response.text)


def test_chat_returns_the_model_reply(openai_double) -> None:
    response = client.post("/api/chat", json={"message": "  What is StockLens?  ", "conversation_id": " visit-1 "})

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "answered"
    assert body["reply"] == "StockLens is a full-stack stock analysis platform."
    assert body["received_message"] == "What is StockLens?"
    assert body["conversation_id"] == "visit-1"
    assert body["notice"] == ""
    _assert_secret_stays_hidden(response.text)

    assert openai_double.constructed == 1
    assert openai_double.client_kwargs is not None
    assert openai_double.client_kwargs["timeout"] == 20.0
    assert openai_double.client_kwargs["max_retries"] == 0
    assert openai_double.client_kwargs["api_key"] == _secret()
    assert len(openai_double.calls) == 1
    call = openai_double.calls[0]
    assert call["model"] == get_settings().openai_model
    messages = call["messages"]
    assert messages[0]["role"] == "system"
    assert "not Sai Shravani" in messages[0]["content"]
    assert "Do not invent experience" in messages[0]["content"]
    assert "This context is temporary" in messages[0]["content"]
    assert messages[1] == {"role": "user", "content": "What is StockLens?"}
    _assert_secret_stays_hidden(messages[0]["content"])


def test_chat_reports_a_missing_key_without_calling_openai(monkeypatch, openai_double) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "")

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "unavailable"
    assert body["reply"] is None
    assert body["notice"] == UNAVAILABLE_NOTICE
    assert openai_double.constructed == 0
    _assert_secret_stays_hidden(response.text)


def test_chat_hides_a_timeout(openai_double, caplog) -> None:
    request = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
    openai_double.error = APITimeoutError(request)

    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat", json={"message": "What did you study?"})

    body = response.json()
    assert response.status_code == 200
    assert body["status"] == "unavailable"
    assert body["reply"] is None
    assert body["notice"] == UNAVAILABLE_NOTICE
    assert "APITimeoutError" in caplog.text
    assert "api.openai.com" not in response.text
    _assert_secret_stays_hidden(response.text)
    _assert_secret_stays_hidden(caplog.text)


def test_chat_hides_an_api_error(openai_double) -> None:
    request = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
    response_error = httpx.Response(500, request=request)
    openai_double.error = APIStatusError("upstream exploded", response=response_error, body=None)

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert "upstream exploded" not in response.text
    _assert_secret_stays_hidden(response.text)


def test_chat_hides_an_empty_model_response(openai_double) -> None:
    openai_double.content = "   "

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None


def test_chat_hides_a_response_with_no_choices(openai_double) -> None:
    openai_double.content = "NO_CHOICES"

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None


def test_chat_rejects_a_blank_question(openai_double) -> None:
    response = client.post("/api/chat", json={"message": "   "})

    assert response.status_code == 422
    assert openai_double.constructed == 0


def test_settings_repr_does_not_include_the_key() -> None:
    text = repr(get_settings())

    assert "openai_api_key=set" in text or "openai_api_key=missing" in text
    _assert_secret_stays_hidden(text)


def test_dev_origin_is_allowed_and_other_origins_are_not() -> None:
    allowed = client.get("/health", headers={"Origin": "http://localhost:3000"})
    blocked = client.get("/health", headers={"Origin": "http://evil.example"})

    assert allowed.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "access-control-allow-origin" not in blocked.headers
