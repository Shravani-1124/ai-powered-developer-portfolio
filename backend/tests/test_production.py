import asyncio
import json
import logging
import threading
from dataclasses import replace

import httpx
import pytest
from fastapi.testclient import TestClient
from google.genai import errors

from app.config import ConfigurationError, get_settings
from tests.test_render import apply_production_env
from app.http import MAX_BODY_BYTES, BodySizeLimit, client_ip
from app.main import create_app
from app.schemas.chat import ChatRequest
from app.services.chat import UNAVAILABLE_NOTICE
from app.services.limits import request_gate
from app.services.llm import AssistantModelError, stream_portfolio_reply
from app.services.stream import iter_chat_events

QUESTION = {"message": "What is StockLens?", "conversation_id": "visit-1"}
HISTORY_SECRET = "HISTORY-SECRET-SHOULD-NOT-ECHO"
BODY_SECRET = "BODY-SECRET-SHOULD-NOT-ECHO"
INPUT_SECRET = "INPUT-SECRET-SHOULD-NOT-ECHO"


class Connected:
    async def is_disconnected(self) -> bool:
        return False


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


def _logs(caplog: pytest.LogCaptureFixture) -> list[dict]:
    found = []
    for message in caplog.messages:
        try:
            found.append(json.loads(message))
        except json.JSONDecodeError:
            continue
    return found


@pytest.fixture
def production(monkeypatch: pytest.MonkeyPatch):
    apply_production_env(monkeypatch)
    request_gate.reset()
    app = create_app()
    try:
        yield app
    finally:
        request_gate.reset()


def test_development_does_not_rate_limit_and_keeps_docs(monkeypatch, gemini_double) -> None:
    monkeypatch.setenv("APP_ENV", "development")
    request_gate.reset()
    client = TestClient(create_app())

    for _ in range(11):
        response = client.post("/api/chat", json=QUESTION)
        assert response.status_code == 200
        assert response.json()["status"] == "answered"

    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200
    assert client.get("/openapi.json").status_code == 200
    assert gemini_double.constructed > 0
    request_gate.reset()


def test_production_shares_one_limit_and_hides_the_reason(production, gemini_double, caplog) -> None:
    request_gate.now = lambda: 1_000.0
    client = TestClient(production)
    for _ in range(6):
        assert client.post("/api/chat", json=QUESTION).json()["status"] == "answered"
    for index in range(4):
        streamed = client.post(
            "/api/chat/stream",
            json=QUESTION,
            headers={"X-Forwarded-For": f"203.0.113.{index}"},
        )
        assert [name for name, _payload in _events(streamed.text)][-1] == "done"

    before = gemini_double.constructed
    limited = {
        **QUESTION,
        "history": [{"role": "user", "content": HISTORY_SECRET}],
    }
    with caplog.at_level(logging.INFO):
        blocked = client.post("/api/chat", json=limited, headers={"X-Forwarded-For": "198.51.100.20"})
        blocked_stream = client.post("/api/chat/stream", json=limited)

    assert blocked.status_code == 200
    assert blocked.json() == {
        "status": "unavailable",
        "reply": None,
        "received_message": "What is StockLens?",
        "conversation_id": "visit-1",
        "notice": UNAVAILABLE_NOTICE,
    }
    assert gemini_double.constructed == before
    assert HISTORY_SECRET not in blocked.text
    assert HISTORY_SECRET not in blocked_stream.text
    assert "203.0.113" not in blocked.text
    stream_error = [payload for name, payload in _events(blocked_stream.text) if name == "error"][0]
    assert stream_error["status"] == "unavailable"
    assert stream_error["reply"] is None
    assert stream_error["notice"] == UNAVAILABLE_NOTICE
    assert "rate" not in blocked.text
    assert "rate" not in blocked_stream.text
    reasons = [item for item in _logs(caplog) if item.get("event") == "chat.limited"]
    assert [item["reason"] for item in reasons] == ["rate", "rate"]
    assert all(item["http_status"] == 200 and item["request_id"] for item in reasons)
    assert HISTORY_SECRET not in caplog.text
    assert "What is StockLens?" not in caplog.text

    request_gate.now = lambda: 1_061.0
    assert client.post("/api/chat", json=QUESTION).json()["status"] == "answered"


def test_forwarded_header_is_ignored_unless_the_peer_is_trusted(monkeypatch, gemini_double) -> None:
    apply_production_env(monkeypatch, TRUSTED_PROXIES="10.0.0.0/8")
    request_gate.reset()
    request_gate.now = lambda: 2_000.0
    try:
        proxied = TestClient(create_app(), client=("10.0.0.1", 1234))
        direct = TestClient(create_app(), client=("testclient", 50000))
        for _ in range(10):
            response = proxied.post(
                "/api/chat",
                json=QUESTION,
                headers={"X-Forwarded-For": "9.9.9.9, 203.0.113.8"},
            )
            assert response.json()["status"] == "answered"
        denied = proxied.post("/api/chat", json=QUESTION, headers={"X-Forwarded-For": "203.0.113.8"})
        other = proxied.post("/api/chat", json=QUESTION, headers={"X-Forwarded-For": "203.0.113.9"})
        garbage = proxied.post("/api/chat", json=QUESTION, headers={"X-Forwarded-For": "not-an-ip"})
        spoofed = direct.post("/api/chat", json=QUESTION, headers={"X-Forwarded-For": "203.0.113.8"})
        assert denied.json()["status"] == "unavailable"
        assert denied.json()["notice"] == UNAVAILABLE_NOTICE
        assert other.json()["status"] == "answered"
        assert garbage.json()["status"] == "answered"
        assert spoofed.json()["status"] == "answered"
        assert gemini_double.constructed > 0
    finally:
        request_gate.reset()


def test_client_ip_walks_only_a_trusted_proxy_chain() -> None:
    assert client_ip("testclient", "203.0.113.8", []) == "testclient"
    assert client_ip("10.0.0.1", "9.9.9.9, 203.0.113.8", ["10.0.0.1"]) == "203.0.113.8"
    assert client_ip("10.0.0.1", "9.9.9.9, 203.0.113.8, 10.0.0.2", ["10.0.0.1", "10.0.0.2"]) == "203.0.113.8"
    assert client_ip("10.1.2.3", "198.51.100.4, 10.9.9.9", ["10.0.0.0/8"]) == "198.51.100.4"
    assert client_ip("10.0.0.1", "not-an-ip", ["10.0.0.1"]) == "10.0.0.1"
    assert client_ip(None, "203.0.113.8", []) == "unknown"


def _scope(path: str, body: bytes, client: tuple[str, int], spec_version: str) -> dict:
    return {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": spec_version},
        "http_version": "1.1",
        "method": "POST",
        "headers": [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode()),
        ],
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "server": ("test", 80),
        "client": client,
        "root_path": "",
    }


def _start_stream(app, client: tuple[str, int], done: asyncio.Event, spec_version: str = "2.5"):
    body = json.dumps(QUESTION).encode()
    delivered = False
    chunks: list[bytes] = []

    async def receive():
        nonlocal delivered
        if not delivered:
            delivered = True
            return {"type": "http.request", "body": body, "more_body": False}
        await done.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        if message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    task = asyncio.create_task(app(_scope("/api/chat/stream", body, client, spec_version), receive, send))
    return task, chunks


def test_two_streams_is_the_production_maximum(production, caplog) -> None:
    release = asyncio.Event()
    ready = asyncio.Event()
    started: list[int] = []

    async def hang(*_args, **_kwargs):
        started.append(1)
        if len(started) == 2:
            ready.set()
        await release.wait()
        if False:
            yield ""

    patch = pytest.MonkeyPatch()
    patch.setattr("app.api.chat.iter_chat_events", hang)
    peer = ("127.0.0.1", 123)

    async def hold() -> None:
        finished = asyncio.Event()
        first, _left = _start_stream(production, peer, finished)
        second, _right = _start_stream(production, peer, finished)
        await asyncio.wait_for(ready.wait(), timeout=5)
        assert request_gate.stream_count("127.0.0.1") == 2
        denied_task, denied_chunks = _start_stream(production, peer, asyncio.Event())
        await asyncio.wait_for(denied_task, timeout=5)
        denied = b"".join(denied_chunks).decode()
        error = [payload for name, payload in _events(denied) if name == "error"][0]
        assert error["notice"] == UNAVAILABLE_NOTICE
        assert error["reply"] is None
        assert "concurrency" not in denied
        assert len(started) == 2
        release.set()
        finished.set()
        await asyncio.wait_for(asyncio.gather(first, second), timeout=5)

    try:
        with caplog.at_level(logging.INFO):
            asyncio.run(hold())
        assert request_gate.stream_count("127.0.0.1") == 0
        limited = [item for item in _logs(caplog) if item.get("event") == "chat.limited"][-1]
        assert limited["reason"] == "concurrency"
        assert limited["request_id"]
    finally:
        release.set()
        patch.undo()
        request_gate.reset()


def test_stream_slots_are_released_on_disconnect_error_and_completion(production, gemini_double) -> None:
    class Hold:
        def __init__(self) -> None:
            self.calls = 0
            self.closed = False
            self.release = threading.Event()

        def __iter__(self):
            return self

        def __next__(self):
            self.calls += 1
            if self.calls == 1:
                return "Hello"
            self.release.wait(5)
            raise StopIteration

        def close(self) -> None:
            self.closed = True
            self.release.set()

    held = Hold()
    patch = pytest.MonkeyPatch()
    patch.setattr("app.services.stream.stream_portfolio_reply", lambda *_args, **_kwargs: held)

    async def cancelled() -> None:
        saw_hello = asyncio.Event()
        allow_disconnect = asyncio.Event()
        body = json.dumps(QUESTION).encode()
        delivered = False

        async def receive():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {"type": "http.request", "body": body, "more_body": False}
            await allow_disconnect.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            if message["type"] == "http.response.body" and b"Hello" in message.get("body", b""):
                saw_hello.set()

        task = asyncio.create_task(
            production(_scope("/api/chat/stream", body, ("127.0.0.1", 123), "2.0"), receive, send)
        )
        await asyncio.wait_for(saw_hello.wait(), timeout=5)
        assert request_gate.stream_count("127.0.0.1") == 1
        allow_disconnect.set()
        await asyncio.wait_for(task, timeout=5)

    try:
        asyncio.run(cancelled())
        assert held.closed is True
        assert request_gate.stream_count("127.0.0.1") == 0

        patch.undo()
        gemini_double.stream_error = httpx.TimeoutException("provider-secret-should-not-leak")
        client = TestClient(production)
        failed = client.post("/api/chat/stream", json=QUESTION)
        gemini_double.stream_error = None
        finished = client.post("/api/chat/stream", json=QUESTION)
        assert failed.status_code == 200
        assert "provider-secret-should-not-leak" not in failed.text
        assert request_gate.stream_count("testclient") == 0
        assert [name for name, _payload in _events(finished.text)][-1] == "done"
        assert request_gate.stream_count("testclient") == 0
    finally:
        held.release.set()
        patch.undo()
        request_gate.reset()


def test_bodies_over_32kb_are_rejected_before_they_are_echoed(monkeypatch) -> None:
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    client = TestClient(create_app())
    oversized = (BODY_SECRET + ("y" * (MAX_BODY_BYTES + 1))).encode()
    response = client.post(
        "/api/chat",
        content=oversized,
        headers={"content-type": "application/json", "origin": "http://localhost:3000"},
    )
    assert response.status_code == 413
    assert response.json() == {"detail": "The request is too large."}
    assert BODY_SECRET not in response.text
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"

    exact = client.post(
        "/api/chat",
        content=b"x" * MAX_BODY_BYTES,
        headers={"content-type": "application/json"},
    )
    assert exact.status_code == 422
    assert exact.json() == {"detail": "The request could not be read."}


def test_declared_content_length_stops_before_the_body_is_read() -> None:
    read = False

    async def receive():
        nonlocal read
        read = True
        return {"type": "http.request", "body": BODY_SECRET.encode(), "more_body": False}

    async def app(_scope, _receive, _send):
        raise AssertionError("the body should not reach the application")

    sent: list[dict] = []

    async def send(message):
        sent.append(message)

    async def run() -> None:
        middleware = BodySizeLimit(app)
        await middleware(
            {"type": "http", "method": "POST", "headers": [(b"content-length", b"99999")]},
            receive,
            send,
        )

    asyncio.run(run())
    assert read is False
    assert sent[0]["status"] == 413
    assert BODY_SECRET.encode() not in sent[1]["body"]


def test_later_receive_calls_forward_client_disconnect() -> None:
    messages = [
        {"type": "http.request", "body": b"{}", "more_body": False},
        {"type": "http.disconnect"},
    ]

    async def receive():
        return messages.pop(0)

    seen: list[dict] = []

    async def app(_scope, receive, send):
        seen.append(await receive())
        seen.append(await receive())
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok", "more_body": False})

    async def send(_message):
        return None

    async def run() -> None:
        await BodySizeLimit(app)({"type": "http", "method": "POST", "headers": []}, receive, send)

    asyncio.run(run())
    assert seen[0]["type"] == "http.request"
    assert seen[1]["type"] == "http.disconnect"


def test_validation_errors_do_not_echo_the_submitted_body(gemini_double) -> None:
    client = TestClient(create_app())
    response = client.post(
        "/api/chat",
        json={
            "message": f"  {INPUT_SECRET}  ",
            "history": [{"role": "system", "content": HISTORY_SECRET}],
        },
    )
    blank = client.post("/api/chat", json={"message": "   "})

    assert response.status_code == 422
    assert blank.status_code == 422
    assert response.json() == {"detail": "The request could not be read."}
    assert blank.json() == {"detail": "The request could not be read."}
    assert INPUT_SECRET not in response.text
    assert HISTORY_SECRET not in response.text
    assert "system" not in response.text
    assert gemini_double.constructed == 0


def test_stream_deadline_cancels_generation_and_stays_generic(monkeypatch, caplog) -> None:
    class Hold:
        def __init__(self) -> None:
            self.calls = 0
            self.closed = False
            self.release = threading.Event()

        def __iter__(self):
            return self

        def __next__(self):
            self.calls += 1
            if self.calls == 1:
                return "partial"
            self.release.wait(5)
            return "should-not-stream"

        def close(self) -> None:
            self.closed = True
            self.release.set()

    hold = Hold()
    monkeypatch.setattr("app.services.stream.stream_portfolio_reply", lambda *_args, **_kwargs: hold)
    settings = replace(get_settings(), stream_deadline_seconds=0.4)

    async def collect():
        events = []
        request = ChatRequest(message="What is StockLens?", conversation_id="visit-1")
        async for event in iter_chat_events(request, settings, Connected()):
            events.append(event)
        return events

    try:
        with caplog.at_level(logging.INFO):
            events = asyncio.run(collect())
    finally:
        hold.release.set()

    assert hold.closed is True
    assert "partial" in events[0]
    assert "should-not-stream" not in "".join(events)
    assert "stream-timeout" not in "".join(events)
    error = [payload for name, payload in _events("".join(events)) if name == "error"][0]
    assert error["notice"] == UNAVAILABLE_NOTICE
    assert error["reply"] is None
    assert "stream-timeout" in caplog.text
    assert "What is StockLens?" not in caplog.text
    summary = [item for item in _logs(caplog) if item.get("event") == "chat.request"][-1]
    assert summary["outcome"] == "failure"
    assert summary["response_status"] == "unavailable"
    assert summary["request_id"]


def test_an_expired_deadline_does_not_start_generation(monkeypatch, gemini_double, caplog) -> None:
    def fail(*_args, **_kwargs):
        raise AssertionError("generation should not start")

    monkeypatch.setattr("app.services.stream.prepare_reply", fail)
    monkeypatch.setattr("app.services.stream.stream_portfolio_reply", fail)
    settings = replace(get_settings(), stream_deadline_seconds=0)

    async def collect():
        events = []
        request = ChatRequest(message="What is StockLens?", conversation_id="visit-1")
        async for event in iter_chat_events(request, settings, Connected()):
            events.append(event)
        return events

    with caplog.at_level(logging.INFO):
        events = asyncio.run(collect())

    body = "".join(events)
    assert "stream-timeout" not in body
    assert [payload for name, payload in _events(body) if name == "error"][0]["notice"] == UNAVAILABLE_NOTICE
    assert gemini_double.constructed == 0
    assert "stream-timeout" in caplog.text


def test_stream_retry_stops_when_the_deadline_has_passed(monkeypatch) -> None:
    slept: list[float] = []
    ticks = [0.0, 0.0, 100.0]

    class Models:
        def generate_content_stream(self, **_kwargs):
            raise errors.ServerError(503, {"error": {"message": "overloaded secret", "status": "UNAVAILABLE"}})

    class Client:
        models = Models()

    monkeypatch.setattr("app.services.llm._sleep", lambda seconds: slept.append(seconds))
    monkeypatch.setattr("app.services.llm.time.monotonic", lambda: ticks.pop(0) if ticks else 100.0)

    with pytest.raises(AssistantModelError) as caught:
        list(stream_portfolio_reply("What is StockLens?", get_settings(), "Title: StockLens", client=Client(), deadline=1.0))

    assert caught.value.args == ("stream-timeout",)
    assert slept == []
    assert "overloaded secret" not in str(caught.value)


def test_a_late_stream_chunk_is_closed_at_the_deadline(monkeypatch) -> None:
    ticks = [0.0, 0.0, 0.0, 100.0]

    class Stream:
        def __init__(self) -> None:
            self.closed = False
            self.calls = 0

        def __iter__(self):
            return self

        def __next__(self):
            self.calls += 1
            return type("Chunk", (), {"text": "Hello" if self.calls == 1 else "more", "usage_metadata": None})()

        def close(self) -> None:
            self.closed = True

    stream = Stream()

    class Models:
        def generate_content_stream(self, **_kwargs):
            return stream

    class Client:
        models = Models()

    monkeypatch.setattr("app.services.llm.time.monotonic", lambda: ticks.pop(0) if ticks else 100.0)
    generated = stream_portfolio_reply("What is StockLens?", get_settings(), "Title: StockLens", client=Client(), deadline=1.0)

    assert next(generated) == "Hello"
    with pytest.raises(AssistantModelError) as caught:
        next(generated)
    assert caught.value.args == ("stream-timeout",)
    assert stream.closed is True
    assert stream.calls == 2


def test_production_configuration_rejects_local_and_missing_values(monkeypatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CORS_ORIGINS", " ")
    with pytest.raises(ConfigurationError, match="CORS_ORIGINS must be set"):
        get_settings()

    for origin in (
        "*",
        "https://*.example.com",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://[::1]:3000",
        "http://0.0.0.0:8000",
        "https://portfolio.example,http://localhost:3000",
    ):
        monkeypatch.setenv("CORS_ORIGINS", origin)
        with pytest.raises(ConfigurationError, match="localhost") as caught:
            get_settings()
        assert origin not in str(caught.value)

    monkeypatch.setenv("APP_ENV", "staging")
    monkeypatch.setenv("CORS_ORIGINS", "https://portfolio.example")
    with pytest.raises(ConfigurationError, match="APP_ENV must be development or production"):
        get_settings()

    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("TRUSTED_PROXIES", "proxy.internal")
    with pytest.raises(ConfigurationError, match="TRUSTED_PROXIES must list IP addresses") as caught:
        get_settings()
    assert "proxy.internal" not in str(caught.value)
    assert "postgres" not in str(caught.value).lower()

    monkeypatch.setenv("TRUSTED_PROXIES", "")
    monkeypatch.setenv("STREAM_DEADLINE_SECONDS", "0")
    with pytest.raises(ConfigurationError, match="STREAM_DEADLINE_SECONDS"):
        get_settings()
    monkeypatch.setenv("STREAM_DEADLINE_SECONDS", "no")
    with pytest.raises(ConfigurationError, match="STREAM_DEADLINE_SECONDS"):
        get_settings()

    monkeypatch.setenv("STREAM_DEADLINE_SECONDS", "")
    monkeypatch.setenv("CORS_ORIGINS", "")
    settings = get_settings()
    assert settings.app_env == "development"
    assert settings.cors_origins == ("http://localhost:3000", "http://127.0.0.1:3000")
    assert settings.stream_deadline_seconds == 45.0


def test_production_hides_documentation(monkeypatch) -> None:
    apply_production_env(monkeypatch, TRUSTED_PROXIES="10.0.0.1", STREAM_DEADLINE_SECONDS="45")
    client = TestClient(create_app())

    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404
    assert client.get("/openapi.json").status_code == 404
    assert client.get("/health").status_code == 200
    assert get_settings().trusted_proxies == ("10.0.0.1",)
    assert get_settings().stream_deadline_seconds == 45.0
