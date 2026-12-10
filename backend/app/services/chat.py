import logging

from app.config import Settings
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.llm import AssistantModelError, generate_portfolio_reply

logger = logging.getLogger(__name__)

UNAVAILABLE_NOTICE = "The assistant could not answer just now. Please try again in a moment."


def answer_question(request: ChatRequest, settings: Settings) -> ChatResponse:
    """Return a model reply, or a visitor-safe notice when the model cannot answer."""
    try:
        reply = generate_portfolio_reply(request.message, settings)
    except AssistantModelError as exc:
        logger.warning("portfolio assistant unavailable: %s", exc.args[0] if exc.args else "unknown")
        return _unavailable(request)
    except Exception:
        logger.warning("portfolio assistant unavailable: unexpected-error")
        return _unavailable(request)

    return ChatResponse(
        status="answered",
        reply=reply,
        received_message=request.message,
        conversation_id=request.conversation_id,
        notice="",
    )


def _unavailable(request: ChatRequest) -> ChatResponse:
    return ChatResponse(
        status="unavailable",
        reply=None,
        received_message=request.message,
        conversation_id=request.conversation_id,
        notice=UNAVAILABLE_NOTICE,
    )
