import logging
import time

from app.config import Settings
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.conversation import conversation_prompt, retrieval_query
from app.services.embeddings import EmbeddingError
from app.services.intent import claim_supported, classify_intent, guardrail_decision
from app.services.llm import AssistantModelError, generate_portfolio_reply
from app.services.observe import elapsed_ms, ensure_request_id, log_event
from app.services.retrieval import RetrievalError, render_retrieved_context, retrieve_portfolio_matches

logger = logging.getLogger(__name__)

UNAVAILABLE_NOTICE = "The assistant could not answer just now. Please try again in a moment."
INSUFFICIENT_CONTEXT_REPLY = "The portfolio does not contain enough information to answer that."
OUT_OF_SCOPE_REPLY = (
    "I can answer questions about Sai Shravani's portfolio. "
    "That question is outside what this assistant covers."
)
AMBIGUOUS_REPLY = "Could you name the project, role, or part of the portfolio you mean?"
UNSUPPORTED_REPLY = "I can't confirm that from the portfolio. The published records do not state it."


def answer_question(request: ChatRequest, settings: Settings) -> ChatResponse:
    """Return a grounded reply, or a visitor-safe notice when retrieval cannot run."""
    started = time.perf_counter()
    ensure_request_id()
    observed: dict[str, object] = {
        "retrieval_ms": None,
        "generation_ms": None,
        "document_count": None,
        "empty_retrieval": None,
        "outcome": "success",
        "response_status": "answered",
        "guardrail": guardrail_decision(request.message, request.history),
    }
    try:
        return _answer(request, settings, observed)
    except Exception:
        observed["outcome"] = "failure"
        observed["response_status"] = "unavailable"
        logger.warning("portfolio assistant unavailable: unexpected-error")
        return _unavailable(request)
    finally:
        log_event(
            logger,
            logging.INFO if observed["outcome"] == "success" else logging.WARNING,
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


class PreparedReply:
    """A finished refusal, or the prompt and context the model may stream."""

    def __init__(self, reply: str | None = None, prompt: str = "", context: str = "", failed: bool = False) -> None:
        self.reply = reply
        self.prompt = prompt
        self.context = context
        self.failed = failed


def prepare_reply(request: ChatRequest, settings: Settings, observed: dict[str, object]) -> PreparedReply:
    """Run guardrails and retrieval before any model text is produced."""
    intent = classify_intent(request.message, request.history)
    if intent == "out_of_scope":
        return PreparedReply(reply=OUT_OF_SCOPE_REPLY)
    if intent == "ambiguous":
        return PreparedReply(reply=AMBIGUOUS_REPLY)
    started = time.perf_counter()
    try:
        matches = retrieve_portfolio_matches(retrieval_query(request.message, request.history), settings)
    except (RetrievalError, EmbeddingError) as exc:
        observed["outcome"] = "failure"
        observed["response_status"] = "unavailable"
        observed["retrieval_ms"] = elapsed_ms(started)
        logger.warning("portfolio assistant unavailable: %s", _code(exc))
        return PreparedReply(failed=True)
    observed["retrieval_ms"] = elapsed_ms(started)
    observed["document_count"] = len(matches)
    observed["empty_retrieval"] = not matches
    log_event(
        logger,
        logging.INFO,
        "retrieval.completed",
        duration_ms=observed["retrieval_ms"],
        document_count=len(matches),
        source_ids=[match.id for match in matches],
        similarities=[round(match.similarity, 3) for match in matches],
        empty=not matches,
        error=None,
    )
    if not matches:
        return PreparedReply(reply=INSUFFICIENT_CONTEXT_REPLY)
    context = render_retrieved_context(matches)
    if intent == "unsupported_claim" and not claim_supported(request.message, context):
        return PreparedReply(reply=UNSUPPORTED_REPLY)
    return PreparedReply(prompt=conversation_prompt(request.message, request.history), context=context)


def _answer(request: ChatRequest, settings: Settings, observed: dict[str, object]) -> ChatResponse:
    prepared = prepare_reply(request, settings, observed)
    if prepared.failed:
        return _unavailable(request)
    if prepared.reply is not None:
        return _answered(request, prepared.reply)
    started = time.perf_counter()
    try:
        reply = generate_portfolio_reply(prepared.prompt, settings, prepared.context)
    except AssistantModelError as exc:
        observed["outcome"] = "failure"
        observed["response_status"] = "unavailable"
        logger.warning("portfolio assistant unavailable: %s", _code(exc))
        return _unavailable(request)
    finally:
        observed["generation_ms"] = elapsed_ms(started)
    return _answered(request, reply)


def _answered(request: ChatRequest, reply: str) -> ChatResponse:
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


def _code(exc: Exception) -> str:
    if not exc.args or not isinstance(exc.args[0], str):
        return "unexpected-error"
    code = exc.args[0]
    if not code or any(character.isspace() for character in code) or "://" in code:
        return "unexpected-error"
    return code
