import asyncio
import json
import logging
from types import SimpleNamespace

import httpx
from fastapi.testclient import TestClient
from google.genai import errors

from app.config import get_settings
from app.main import create_app
from app.schemas.chat import ChatRequest
from app.services.chat import (
    AMBIGUOUS_REPLY,
    INSUFFICIENT_CONTEXT_REPLY,
    OUT_OF_SCOPE_REPLY,
    UNAVAILABLE_NOTICE,
    UNSUPPORTED_REPLY,
)
from app.services.retrieval import RetrievalError, RetrievedMatch
from app.services.stream import iter_chat_events

client = TestClient(create_app())
SECRET_MARKERS = (
    "gemini-test-should-not-leak",
    "You are the AI assistant",
    "Portfolio context:",
    "postgres://",
    "sb_secret",
)


def _events(body: str) -> list[tuple[str, dict]]:
    found: list[tuple[str, dict]] = []
    for block in body.split("\n\n"):
        if not block.strip():
            continue
        name = "message"
        data: list[str] = []
        for line in block.split("\n"):
            if line.startswith("event:"):
                name = line.split(":", 1)[1].strip()
            elif line.startswith("data:"):
                data.append(line.split(":", 1)[1].strip())
        found.append((name, json.loads("".join(data))))
    return found


def _logs(caplog) -> list[dict]:
    found = []
    for message in caplog.messages:
        try:
            found.append(json.loads(message))
        except json.JSONDecodeError:
            continue
    return found


def _assert_safe(body: str) -> None:
    for marker in SECRET_MARKERS:
        assert marker not in body


def test_json_chat_still_answers(gemini_double) -> None:
    response = client.post("/api/chat", json={"message": "What is StockLens?", "conversation_id": "visit-1"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert response.json()["status"] == "answered"
    assert response.json()["reply"] == gemini_double.content
    assert gemini_double.calls[0].get("contents") == "What is StockLens?"


def test_stream_sends_chunks_then_the_full_reply(gemini_double, caplog) -> None:
    gemini_double.usage_metadata = SimpleNamespace(
        prompt_token_count=12,
        candidates_token_count=7,
        total_token_count=19,
    )
    with caplog.at_level(logging.INFO):
        response = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    events = _events(response.text)
    chunks = [payload["text"] for name, payload in events if name == "chunk"]
    done = [payload for name, payload in events if name == "done"]
    assert "".join(chunks) == gemini_double.content
    assert done[0]["reply"] == gemini_double.content
    assert done[0]["status"] == "answered"
    assert done[0]["conversation_id"] == "visit-1"
    _assert_safe(response.text)

    logged = _logs(caplog)
    request_ids = {item["request_id"] for item in logged if item.get("event") in {"retrieval.completed", "gemini.completed", "chat.request"}}
    assert len(request_ids) == 1
    summary = [item for item in logged if item.get("event") == "chat.request"][-1]
    completed = [item for item in logged if item.get("event") == "gemini.completed"][-1]
    assert summary["outcome"] == "success"
    assert summary["document_count"] == 1
    assert summary["generation_ms"] is not None
    assert completed["prompt_tokens"] == 12
    assert completed["output_tokens"] == 7
    assert "What is StockLens?" not in " ".join(caplog.messages)


def test_empty_stream_is_an_error_event(gemini_double, caplog) -> None:
    gemini_double.content = "NO_TEXT"
    with caplog.at_level(logging.INFO):
        response = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})

    events = _events(response.text)
    assert [name for name, _payload in events] == ["error"]
    assert events[0][1]["status"] == "unavailable"
    assert events[0][1]["reply"] is None
    assert events[0][1]["notice"] == UNAVAILABLE_NOTICE
    assert "empty-response" not in response.text
    _assert_safe(response.text)
    assert any(item.get("event") == "gemini.failed" and item.get("error") == "empty-response" for item in _logs(caplog))
    summary = [item for item in _logs(caplog) if item.get("event") == "chat.request"][-1]
    assert summary["outcome"] == "failure"
    assert summary["response_status"] == "unavailable"


def test_provider_failure_during_the_stream_stays_generic(gemini_double, caplog) -> None:
    gemini_double.stream_error = errors.ServerError(
        500,
        {"error": {"message": "provider-secret-should-not-leak", "status": "INTERNAL"}},
    )
    gemini_double.stream_error_after = 1
    with caplog.at_level(logging.INFO):
        response = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})

    events = _events(response.text)
    assert events[0][0] == "chunk"
    assert events[-1][0] == "error"
    assert events[-1][1]["notice"] == UNAVAILABLE_NOTICE
    assert "provider-secret-should-not-leak" not in response.text
    assert "provider-secret-should-not-leak" not in " ".join(caplog.messages)
    assert not any(name == "done" for name, _payload in events)
    failed = [item for item in _logs(caplog) if item.get("event") == "gemini.failed"][-1]
    assert failed["error"] == "model-request-failed"
    assert failed["provider_http_status"] == 500


def test_timeout_during_the_stream_is_generic(gemini_double, caplog) -> None:
    gemini_double.stream_error = httpx.TimeoutException("read timed out secret-should-not-leak")
    with caplog.at_level(logging.WARNING):
        response = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})

    assert _events(response.text)[0][0] == "error"
    assert "secret-should-not-leak" not in response.text
    assert "secret-should-not-leak" not in " ".join(caplog.messages)
    assert "TimeoutException" in " ".join(caplog.messages)
    failed = [item for item in _logs(caplog) if item.get("event") == "gemini.failed"][-1]
    assert failed["error"] == "timeout"


def test_transient_stream_failure_is_retried(gemini_double, monkeypatch) -> None:
    monkeypatch.setattr("app.services.llm._sleep", lambda _seconds: None)
    gemini_double.failures = [
        errors.ServerError(503, {"error": {"message": "overloaded secret-should-not-leak", "status": "UNAVAILABLE"}}),
    ]
    response = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})
    events = _events(response.text)
    assert [payload for name, payload in events if name == "done"][0]["reply"] == gemini_double.content
    assert len(gemini_double.calls) == 2
    assert "overloaded secret-should-not-leak" not in response.text


def test_guardrails_finish_without_calling_the_model(gemini_double, monkeypatch) -> None:
    def fail_retrieve(*_args, **_kwargs):
        raise AssertionError("retrieval should not run")

    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", fail_retrieve)
    weather = client.post("/api/chat/stream", json={"message": "What is the weather?", "conversation_id": "visit-1"})
    vague = client.post("/api/chat/stream", json={"message": "Tell me more.", "conversation_id": "visit-1"})

    weather_done = [payload for name, payload in _events(weather.text) if name == "done"][0]
    vague_done = [payload for name, payload in _events(vague.text) if name == "done"][0]
    assert weather_done["reply"] == OUT_OF_SCOPE_REPLY
    assert vague_done["reply"] == AMBIGUOUS_REPLY
    assert gemini_double.constructed == 0
    _assert_safe(weather.text + vague.text)


def test_unsupported_claim_and_empty_retrieval_do_not_call_the_model(gemini_double, monkeypatch) -> None:
    claim = client.post(
        "/api/chat/stream",
        json={"message": "Did you win a hackathon prize?", "conversation_id": "visit-1"},
    )
    assert [payload for name, payload in _events(claim.text) if name == "done"][0]["reply"] == UNSUPPORTED_REPLY

    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", lambda question, settings: [])
    empty = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})
    assert [payload for name, payload in _events(empty.text) if name == "done"][0]["reply"] == INSUFFICIENT_CONTEXT_REPLY
    assert gemini_double.constructed == 0


def test_retrieval_failure_is_a_generic_error(monkeypatch) -> None:
    def fail(*_args, **_kwargs):
        raise RetrievalError("database-unavailable")

    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", fail)
    response = client.post("/api/chat/stream", json={"message": "What is StockLens?", "conversation_id": "visit-1"})
    events = _events(response.text)
    assert events[0][0] == "error"
    assert events[0][1]["notice"] == UNAVAILABLE_NOTICE
    assert "database-unavailable" not in response.text
    _assert_safe(response.text)


def test_follow_up_uses_history_for_retrieval_and_the_prompt(gemini_double, monkeypatch) -> None:
    seen: list[str] = []
    match = RetrievedMatch(
        id="project:stocklens",
        content="Title: StockLens\nDescription: A full-stack stock analysis platform.",
        source_type="project",
        source_id="stocklens",
        metadata={},
        similarity=0.91,
    )

    def retrieve(question, settings):
        seen.append(question)
        return [match]

    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", retrieve)
    secret = "PORT-9999-SECRET-HISTORY"
    response = client.post(
        "/api/chat/stream",
        json={
            "message": "What was its backend built with?",
            "conversation_id": "visit-1",
            "history": [
                {"role": "user", "content": "Tell me about StockLens."},
                {"role": "assistant", "content": secret},
            ],
        },
    )
    done = [payload for name, payload in _events(response.text) if name == "done"][0]
    assert done["reply"] == gemini_double.content
    assert "Prior conversation" in seen[0]
    assert secret in seen[0]
    assert secret in gemini_double.calls[0]["contents"]
    assert "What was its backend built with?" in gemini_double.calls[0]["contents"]
    assert secret not in response.text
    assert "You are the AI assistant" not in response.text


def test_client_disconnect_stops_the_generator(monkeypatch, caplog) -> None:
    class Connection:
        def __init__(self) -> None:
            self.disconnected = False

        async def is_disconnected(self) -> bool:
            return self.disconnected

    class Chunks:
        def __init__(self) -> None:
            self.calls = 0
            self.closed = False

        def __iter__(self):
            return self

        def __next__(self):
            self.calls += 1
            if self.calls == 1:
                return "CHUNK-SECRET"
            return "should-not-stream"

        def close(self) -> None:
            self.closed = True

    chunks = Chunks()
    monkeypatch.setattr("app.services.stream.stream_portfolio_reply", lambda *_args, **_kwargs: chunks)
    connection = Connection()

    async def collect():
        events = []
        request = ChatRequest(message="What is StockLens?", conversation_id="visit-1")
        async for event in iter_chat_events(request, get_settings(), connection):
            events.append(event)
            connection.disconnected = True
        return events

    with caplog.at_level(logging.INFO):
        events = asyncio.run(collect())

    assert chunks.calls == 1
    assert chunks.closed is True
    assert len(events) == 1
    assert "should-not-stream" not in events[0]
    assert "CHUNK-SECRET" not in " ".join(caplog.messages)
    summary = [item for item in _logs(caplog) if item.get("event") == "chat.request"][-1]
    assert summary["outcome"] == "cancelled"
    assert summary["request_id"]
