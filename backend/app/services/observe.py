"""Structured logs for one portfolio chat request.

Records stay in the process log. Nothing is written to Supabase, and a logging
failure is ignored so the visitor still receives a reply. The user message,
conversation history, provider error text, and secrets are not fields.
"""

import json
import logging
import time
import uuid
from contextlib import contextmanager
from contextvars import ContextVar

_REQUEST_ID: ContextVar[str | None] = ContextVar("portfolio_request_id", default=None)

_SENSITIVE_KEYS = frozenset(
    {
        "api_key",
        "apikey",
        "authorization",
        "credential",
        "database_url",
        "password",
        "secret",
        "token",
    }
)
_SENSITIVE_VALUE = ("http://", "https://", "postgres://", "postgresql://", "aiza", "sb_secret", "sb_publishable", "bearer ")


def current_request_id() -> str | None:
    return _REQUEST_ID.get()


def ensure_request_id() -> str:
    """Return the id for this request, creating one when the route did not set it."""
    current = _REQUEST_ID.get()
    if current:
        return current
    identifier = new_request_id()
    _REQUEST_ID.set(identifier)
    return identifier


def new_request_id() -> str:
    return uuid.uuid4().hex


@contextmanager
def request_scope(request_id: str | None = None):
    """Bind one id for every log emitted while handling a chat request."""
    identifier = request_id or new_request_id()
    token = _REQUEST_ID.set(identifier)
    try:
        yield identifier
    finally:
        try:
            _REQUEST_ID.reset(token)
        except Exception:
            return


def elapsed_ms(started: float) -> float:
    return round((time.perf_counter() - started) * 1000, 1)


def log_event(logger: logging.Logger, level: int, event: str, **fields: object) -> None:
    """Write one JSON object. Exceptions raised while logging are discarded."""
    try:
        payload: dict[str, object] = {"event": event, "request_id": current_request_id()}
        payload.update(_safe_fields(fields))
        logger.log(level, "%s", json.dumps(payload, sort_keys=True, separators=(", ", ": ")))
    except Exception:
        return


def _sensitive_key(name: str) -> bool:
    if name in _SENSITIVE_KEYS:
        return True
    return name.endswith(("_api_key", "_secret", "_password", "_token"))


def _safe_fields(fields: dict[str, object]) -> dict[str, object]:
    safe: dict[str, object] = {}
    for key, value in fields.items():
        normalized = key.lower().replace("-", "_")
        if _sensitive_key(normalized):
            safe[key] = "[redacted]"
            continue
        safe[key] = _safe_value(value)
    return safe


def _safe_value(value: object) -> object:
    if isinstance(value, str):
        lowered = value.lower()
        if any(marker in lowered for marker in _SENSITIVE_VALUE):
            return "[redacted]"
        return value
    if isinstance(value, list):
        return [_safe_value(item) for item in value]
    if isinstance(value, dict):
        return _safe_fields({str(key): item for key, item in value.items()})
    if value is None or isinstance(value, (int, float, bool)):
        return value
    return str(type(value).__name__)
