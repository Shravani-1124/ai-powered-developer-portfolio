import logging

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.config import get_settings
from app.http import client_ip
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.chat import UNAVAILABLE_NOTICE, answer_question
from app.services.limits import request_gate
from app.services.observe import log_event, request_scope
from app.services.stream import iter_chat_events, unavailable_frame

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest, http_request: Request) -> ChatResponse:
    settings = get_settings()
    ip = _client_ip(http_request, settings.trusted_proxies)
    with request_scope():
        allowed, _slot, reason = request_gate.admit(ip, stream=False, enabled=settings.app_env == "production")
        if not allowed:
            _log_limit(reason)
            return _limited(body)
        return answer_question(body, settings)


@router.post("/chat/stream")
async def chat_stream(body: ChatRequest, http_request: Request) -> StreamingResponse:
    """Stream one reply. Guardrails and retrieval finish before the first text event."""
    settings = get_settings()
    ip = _client_ip(http_request, settings.trusted_proxies)

    async def events():
        slot = False
        try:
            with request_scope():
                allowed, slot, reason = request_gate.admit(ip, stream=True, enabled=settings.app_env == "production")
                if not allowed:
                    _log_limit(reason)
                    yield unavailable_frame(body)
                    return
                async for item in iter_chat_events(body, settings, http_request):
                    yield item
        finally:
            if slot:
                request_gate.release_stream(ip)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _client_ip(http_request: Request, trusted: tuple[str, ...]) -> str:
    peer = http_request.client.host if http_request.client else None
    return client_ip(peer, http_request.headers.get("x-forwarded-for"), trusted)


def _limited(body: ChatRequest) -> ChatResponse:
    return ChatResponse(
        status="unavailable",
        reply=None,
        received_message=body.message,
        conversation_id=body.conversation_id,
        notice=UNAVAILABLE_NOTICE,
    )


def _log_limit(reason: str) -> None:
    log_event(logger, logging.WARNING, "chat.limited", reason=reason, http_status=200)
