"""Server-sent events for one portfolio reply.

Guardrails and retrieval finish before the first text event. The model then
yields pieces of the reply. A final event carries the whole reply so the
browser can store one assistant turn.
"""

import asyncio
import json
import logging
import threading
import time
from typing import Protocol

import anyio

from app.config import Settings
from app.schemas.chat import ChatRequest
from app.services.chat import UNAVAILABLE_NOTICE, prepare_reply
from app.services.intent import guardrail_decision
from app.services.llm import AssistantModelError, stream_portfolio_reply
from app.services.observe import elapsed_ms, ensure_request_id, log_event

logger = logging.getLogger(__name__)

_END = object()


class ClientConnection(Protocol):
    async def is_disconnected(self) -> bool: ...


def unavailable_frame(request: ChatRequest) -> str:
    return _event("error", _error_payload(request))


async def iter_chat_events(request: ChatRequest, settings: Settings, http_request: ClientConnection):
    """Yield SSE frames. Stops pulling model text after the browser disconnects or the deadline."""
    started = time.perf_counter()
    deadline = time.monotonic() + settings.stream_deadline_seconds
    ensure_request_id()
    observed: dict[str, object] = {
        "retrieval_ms": None,
        "generation_ms": None,
        "document_count": None,
        "empty_retrieval": None,
        "outcome": "success",
        "response_status": "answered",
        "guardrail": None,
    }
    finished = False
    try:
        observed["guardrail"] = guardrail_decision(request.message, request.history)
        if _expired(deadline):
            _mark_timeout(observed)
            yield unavailable_frame(request)
            return
        try:
            prepared = await asyncio.wait_for(
                asyncio.to_thread(prepare_reply, request, settings, observed),
                timeout=_remaining(deadline),
            )
        except TimeoutError:
            _mark_timeout(observed)
            yield unavailable_frame(request)
            return
        if await http_request.is_disconnected():
            observed["outcome"] = "cancelled"
            observed["response_status"] = "cancelled"
            return
        if prepared.failed:
            yield _event("error", _error_payload(request))
            return
        if prepared.reply is not None:
            yield _event("chunk", {"text": prepared.reply})
            yield _event("done", _done_payload(request, prepared.reply))
            finished = True
            return

        generation_started = time.perf_counter()
        iterator = stream_portfolio_reply(prepared.prompt, settings, prepared.context, deadline=deadline)
        stop = _Stop()
        parts: list[str] = []
        try:
            while True:
                if await http_request.is_disconnected():
                    observed["outcome"] = "cancelled"
                    observed["response_status"] = "cancelled"
                    return
                if _expired(deadline):
                    _mark_timeout(observed)
                    _close(iterator, stop)
                    yield unavailable_frame(request)
                    return
                try:
                    item = await asyncio.wait_for(
                        asyncio.to_thread(_pull, iterator, stop),
                        timeout=_remaining(deadline),
                    )
                except TimeoutError:
                    _mark_timeout(observed)
                    _close(iterator, stop)
                    yield unavailable_frame(request)
                    return
                except AssistantModelError as exc:
                    observed["outcome"] = "failure"
                    observed["response_status"] = "unavailable"
                    logger.warning("portfolio assistant unavailable: %s", _public_code(exc))
                    yield _event("error", _error_payload(request))
                    return
                if item is _END:
                    break
                parts.append(item)
                yield _event("chunk", {"text": item})
            reply = "".join(parts).strip()
            if not reply:
                observed["outcome"] = "failure"
                observed["response_status"] = "unavailable"
                logger.warning("portfolio assistant unavailable: empty-response")
                yield _event("error", _error_payload(request))
                return
            yield _event("done", _done_payload(request, reply))
            finished = True
        finally:
            observed["generation_ms"] = elapsed_ms(generation_started)
            with anyio.CancelScope(shield=True):
                await asyncio.to_thread(_close, iterator, stop)
    except Exception:
        if observed["outcome"] == "success":
            observed["outcome"] = "failure"
            observed["response_status"] = "unavailable"
            logger.warning("portfolio assistant unavailable: unexpected-error")
        if not finished:
            yield _event("error", _error_payload(request))
    finally:
        if observed["outcome"] == "success" and not finished:
            observed["outcome"] = "cancelled"
            observed["response_status"] = "cancelled"
        if observed["outcome"] == "cancelled":
            logger.info("portfolio assistant stream cancelled")
        log_event(
            logger,
            logging.WARNING if observed["outcome"] == "failure" else logging.INFO,
            "chat.request",
            http_status=200,
            outcome=observed["outcome"],
            response_status=observed["response_status"],
            duration_ms=elapsed_ms(started),
            retrieval_ms=observed["retrieval_ms"],
            generation_ms=observed["generation_ms"],
            document_count=observed["document_count"],
            empty_retrieval=observed["empty_retrieval"],
            guardrail=observed["guardrail"],
            model=settings.gemini_chat_model,
        )


class _Stop:
    def __init__(self) -> None:
        self.event = threading.Event()


def _pull(iterator, stop: _Stop):
    if stop.event.is_set():
        return _END
    try:
        return next(iterator)
    except StopIteration:
        return _END


def _close(iterator, stop: _Stop) -> None:
    stop.event.set()
    close = getattr(iterator, "close", None)
    if not callable(close):
        return
    try:
        close()
    except Exception:
        return


def _remaining(deadline: float) -> float:
    return max(deadline - time.monotonic(), 0.001)


def _expired(deadline: float) -> bool:
    return time.monotonic() >= deadline


def _mark_timeout(observed: dict[str, object]) -> None:
    observed["outcome"] = "failure"
    observed["response_status"] = "unavailable"
    logger.warning("portfolio assistant unavailable: stream-timeout")


def _event(name: str, payload: dict) -> str:
    return f"event: {name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _done_payload(request: ChatRequest, reply: str) -> dict:
    return {
        "status": "answered",
        "reply": reply,
        "received_message": request.message,
        "conversation_id": request.conversation_id,
        "notice": "",
    }


def _error_payload(request: ChatRequest) -> dict:
    return {
        "status": "unavailable",
        "reply": None,
        "received_message": request.message,
        "conversation_id": request.conversation_id,
        "notice": UNAVAILABLE_NOTICE,
    }


def _public_code(exc: Exception) -> str:
    if not exc.args or not isinstance(exc.args[0], str):
        return "unexpected-error"
    code = exc.args[0]
    if not code or any(character.isspace() for character in code) or "://" in code:
        return "unexpected-error"
    return code
