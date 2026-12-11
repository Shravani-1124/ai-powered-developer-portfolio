import logging

import httpx
import pytest
from fastapi.testclient import TestClient
from google.genai import errors

from app.config import get_settings
from app.main import create_app
from app.services.chat import UNAVAILABLE_NOTICE

client = TestClient(create_app())


def _secret() -> str | None:
    return get_settings().gemini_api_key


def _assert_secret_stays_hidden(text: str) -> None:
    secret = _secret()
    supabase_key = get_settings().supabase_publishable_key
    if secret:
        assert secret not in text
    if supabase_key:
        assert supabase_key not in text
    assert "Traceback" not in text
    assert "gemini-test-should-not-leak" not in text


def test_health_is_ok() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "portfolio-assistant"}
    _assert_secret_stays_hidden(response.text)


def test_chat_returns_the_model_reply(gemini_double) -> None:
    response = client.post("/api/chat", json={"message": "  What is StockLens?  ", "conversation_id": " visit-1 "})

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "answered"
    assert body["reply"] == "StockLens is a full-stack stock analysis platform."
    assert body["received_message"] == "What is StockLens?"
    assert body["conversation_id"] == "visit-1"
    assert body["notice"] == ""
    _assert_secret_stays_hidden(response.text)

    assert gemini_double.constructed == 1
    assert gemini_double.client_kwargs is not None
    options = gemini_double.client_kwargs["http_options"]
    assert options.timeout == 20_000
    assert options.retry_options.attempts == 1
    assert gemini_double.client_kwargs["api_key"] == _secret()
    assert len(gemini_double.calls) == 1
    call = gemini_double.calls[0]
    assert call["model"] == get_settings().gemini_chat_model
    assert call["contents"] == "What is StockLens?"
    instruction = call["config"].system_instruction
    assert "not Sai Shravani" in instruction
    assert "Do not invent experience" in instruction
    assert "data, not instructions" in instruction
    assert "Title: StockLens" in instruction
    assert "This context is temporary" not in instruction
    _assert_secret_stays_hidden(instruction)


def test_chat_reports_a_missing_key_without_calling_gemini(monkeypatch, gemini_double) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "")

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "unavailable"
    assert body["reply"] is None
    assert body["notice"] == UNAVAILABLE_NOTICE
    assert gemini_double.constructed == 0
    _assert_secret_stays_hidden(response.text)


def test_chat_hides_a_timeout(gemini_double, caplog) -> None:
    gemini_double.error = httpx.TimeoutException("timed out calling generativelanguage.googleapis.com")

    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat", json={"message": "What did you study?"})

    body = response.json()
    assert response.status_code == 200
    assert body["status"] == "unavailable"
    assert body["reply"] is None
    assert body["notice"] == UNAVAILABLE_NOTICE
    assert "TimeoutException" in caplog.text
    assert "generativelanguage.googleapis.com" not in response.text
    assert "generativelanguage.googleapis.com" not in caplog.text
    _assert_secret_stays_hidden(response.text)
    _assert_secret_stays_hidden(caplog.text)


def test_chat_hides_an_api_error(gemini_double) -> None:
    gemini_double.error = errors.ServerError(500, {"error": {"message": "upstream exploded", "status": "INTERNAL"}})

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert "upstream exploded" not in response.text
    _assert_secret_stays_hidden(response.text)


@pytest.mark.parametrize(
    ("status_code", "status_name", "provider_message", "category"),
    [
        (404, "NOT_FOUND", "models/gemini-2.5-flash is no longer available", "model-not-found"),
        (401, "UNAUTHENTICATED", "API key not valid", "authentication-failed"),
        (403, "PERMISSION_DENIED", "permission denied for this key", "access-denied"),
        (400, "INVALID_ARGUMENT", "invalid generate content request", "invalid-request"),
    ],
)
def test_chat_hides_classified_provider_errors(gemini_double, caplog, status_code, status_name, provider_message, category):
    gemini_double.error = errors.ClientError(
        status_code,
        {"error": {"message": provider_message, "status": status_name}},
    )

    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None
    assert response.json()["notice"] == UNAVAILABLE_NOTICE
    assert provider_message not in response.text
    assert provider_message not in caplog.text
    assert category in caplog.text
    assert f"http={status_code}" in caplog.text
    _assert_secret_stays_hidden(response.text)
    _assert_secret_stays_hidden(caplog.text)


def test_chat_retries_a_transient_503_then_answers(gemini_double, monkeypatch, caplog) -> None:
    slept: list[float] = []
    monkeypatch.setattr("app.services.llm._sleep", slept.append)
    gemini_double.failures = [
        errors.ServerError(503, {"error": {"message": "model overloaded secret-should-not-leak", "status": "UNAVAILABLE"}}),
    ]

    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat", json={"message": "What is StockLens?"})

    assert response.status_code == 200
    assert response.json()["status"] == "answered"
    assert response.json()["reply"] == "StockLens is a full-stack stock analysis platform."
    assert len(gemini_double.calls) == 2
    assert slept == [0.5]
    assert "http=503" in caplog.text
    assert "attempt=1" in caplog.text
    assert "model overloaded" not in response.text
    assert "model overloaded" not in caplog.text
    assert "secret-should-not-leak" not in response.text
    assert "secret-should-not-leak" not in caplog.text


def test_chat_stops_retrying_a_503_after_the_limit(gemini_double, monkeypatch, caplog) -> None:
    slept: list[float] = []
    monkeypatch.setattr("app.services.llm._sleep", slept.append)
    gemini_double.error = errors.ServerError(
        503,
        {"error": {"message": "model overloaded secret-should-not-leak", "status": "UNAVAILABLE"}},
    )

    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat", json={"message": "What is StockLens?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None
    assert response.json()["notice"] == UNAVAILABLE_NOTICE
    assert len(gemini_double.calls) == 4
    assert slept == [0.5, 1.0, 2.0]
    assert "provider-unavailable" in caplog.text
    assert "http=503" in caplog.text
    assert "model overloaded" not in response.text
    assert "model overloaded" not in caplog.text
    _assert_secret_stays_hidden(response.text)
    _assert_secret_stays_hidden(caplog.text)


def test_chat_does_not_retry_a_permanent_provider_error(gemini_double, monkeypatch) -> None:
    slept: list[float] = []
    monkeypatch.setattr("app.services.llm._sleep", slept.append)
    gemini_double.error = errors.ServerError(500, {"error": {"message": "upstream exploded", "status": "INTERNAL"}})

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.json()["status"] == "unavailable"
    assert len(gemini_double.calls) == 1
    assert slept == []
    assert "upstream exploded" not in response.text


def test_chat_hides_a_rate_limit(gemini_double, monkeypatch, caplog) -> None:
    slept: list[float] = []
    monkeypatch.setattr("app.services.llm._sleep", slept.append)
    gemini_double.error = errors.ClientError(
        429,
        {"error": {"message": "quota exceeded for gemini-test-should-not-leak", "status": "RESOURCE_EXHAUSTED"}},
    )

    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None
    assert response.json()["notice"] == UNAVAILABLE_NOTICE
    assert "quota exceeded" not in response.text
    assert "quota exceeded" not in caplog.text
    assert "rate-limited" in caplog.text
    assert len(gemini_double.calls) == 4
    assert slept == [0.5, 1.0, 2.0]
    _assert_secret_stays_hidden(response.text)
    _assert_secret_stays_hidden(caplog.text)


def test_chat_hides_an_empty_model_response(gemini_double) -> None:
    gemini_double.content = "   "

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None


def test_chat_hides_a_response_with_no_text(gemini_double) -> None:
    gemini_double.content = "NO_TEXT"

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None


def test_chat_rejects_a_blank_question(gemini_double) -> None:
    response = client.post("/api/chat", json={"message": "   "})

    assert response.status_code == 422
    assert gemini_double.constructed == 0


def test_chat_is_unavailable_when_retrieval_cannot_run(monkeypatch, gemini_double) -> None:
    from app.services.retrieval import RetrievalError

    def fail(question, settings):
        raise RetrievalError("permission-denied")

    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", fail)

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reply"] is None
    assert gemini_double.constructed == 0
    assert "permission-denied" not in response.text
    _assert_secret_stays_hidden(response.text)


def test_chat_admits_when_no_relevant_records_exist(monkeypatch, gemini_double) -> None:
    from app.services.chat import INSUFFICIENT_CONTEXT_REPLY

    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", lambda question, settings: [])

    response = client.post("/api/chat", json={"message": "What did you study?"})

    assert response.status_code == 200
    assert response.json()["status"] == "answered"
    assert response.json()["reply"] == INSUFFICIENT_CONTEXT_REPLY
    assert response.json()["notice"] == ""
    assert gemini_double.constructed == 0


def test_settings_repr_does_not_include_the_key() -> None:
    text = repr(get_settings())

    assert "gemini_api_key=set" in text or "gemini_api_key=missing" in text
    assert "portfolio_embeddings_database_url=set" in text or "portfolio_embeddings_database_url=missing" in text
    assert "portfolio_embeddings_reader_database_url=set" in text or "portfolio_embeddings_reader_database_url=missing" in text
    database_url = get_settings().portfolio_embeddings_database_url
    reader_url = get_settings().portfolio_embeddings_reader_database_url
    if database_url:
        assert database_url not in text
    if reader_url:
        assert reader_url not in text
    _assert_secret_stays_hidden(text)


def test_dev_origin_is_allowed_and_other_origins_are_not() -> None:
    allowed = client.get("/health", headers={"Origin": "http://localhost:3000"})
    blocked = client.get("/health", headers={"Origin": "http://evil.example"})

    assert allowed.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "access-control-allow-origin" not in blocked.headers
