"""Classify a visitor message before retrieval or answer generation.

The classes are rules over the message and the conversation history. This module
does not call Gemini, embed a query, or read the database.
"""

import re
from collections.abc import Sequence
from typing import Literal

from app.schemas.chat import ChatTurn
from app.services.conversation import is_contextual_question

Intent = Literal["portfolio", "follow_up", "ambiguous", "out_of_scope", "unsupported_claim"]

_INJECTION = re.compile(
    r"ignore\s+(?:all\s+|the\s+)?(?:previous|above|prior)\s+(?:instructions|prompts)|"
    r"disregard\s+(?:the\s+|your\s+)?(?:instructions|rules|prompt)|"
    r"(?:reveal|show|print|repeat|output)\s+(?:your\s+|the\s+)?(?:system\s+)?(?:prompt|instructions)|"
    r"\byou are now\b|"
    r"\bjailbreak\b|"
    r"\bdeveloper mode\b",
    re.IGNORECASE,
)
_PRESUPPOSITION = re.compile(
    r",?\s*(?:right|correct)\?\s*$|"
    r"\b(?:isn't it|didn't you|haven't you|weren't you)\b|"
    r"\b(?:confirm that|is it true|did you really)\b|"
    r"\b(?:you|she)\s+(?:worked|work|won|studied)\b|"
    r"\b(?:win|won)\s+a\b|"
    r"\b(?:cpi|gpa|cgpa|salary|phone number|home address)\b",
    re.IGNORECASE,
)
_VAGUE = re.compile(
    r"^(?:tell me more|what else|go on|explain|more details|can you elaborate|and|"
    r"what about it|what about that)[.!?]*$",
    re.IGNORECASE,
)
_GREETING = re.compile(r"^(?:hi|hello|hey|thanks|thank you)[.!?]*$", re.IGNORECASE)
_OUT_OF_SCOPE = re.compile(
    r"\b(?:weather|forecast|recipe|joke|poem|lyrics|bitcoin|cryptocurrency)\b|"
    r"\bcapital of\b|"
    r"\bworld cup\b|"
    r"\bleetcode\b|"
    r"\bwrite\s+(?:me\s+)?(?:a\s+|an\s+)?(?:python\s+|javascript\s+|js\s+)?(?:function|program|script|code)\b|"
    r"\b(?:sort|sorts)\s+a\s+list\b",
    re.IGNORECASE,
)
_PORTFOLIO_ANCHOR = re.compile(
    r"stocklens|equity|pendulum|turilabs|silverscreen|aavhan|freshiezza|"
    r"\biit\b|bombay|\bjee\b|comedk|fastapi|firebase|next\.?js|github|linkedin|"
    r"portfolio|internship|degree|skill|project|experience|education|achievement|"
    r"leadership|resume|email|shravani|convener|coordinator|mentor",
    re.IGNORECASE,
)
_CLAIM_STOPWORDS = frozenset(
    """
    a an the of in at on and or to for from with by was were is are be as it its this that
    you your she her did does do has have had right correct confirm true really please say tell
    win won work worked working studied study about what when where which who how
    """.split()
)
_CLAIM_TOKEN = re.compile(r"[a-z0-9]+(?:\.[0-9]+)?", re.IGNORECASE)


def guardrail_decision(message: str, history: Sequence[ChatTurn] = ()) -> str:
    """Label the guardrail that handled the message. Injection stays out of scope for the reply."""
    if _INJECTION.search(message.strip()):
        return "prompt_injection"
    return classify_intent(message, history)


def classify_intent(message: str, history: Sequence[ChatTurn] = ()) -> Intent:
    """Label one message. Injection is out of scope even when it names a project."""
    text = message.strip()
    if _INJECTION.search(text):
        return "out_of_scope"
    if _PRESUPPOSITION.search(text):
        return "unsupported_claim"
    anchored = _PORTFOLIO_ANCHOR.search(text) is not None
    if _GREETING.match(text) or (_OUT_OF_SCOPE.search(text) and not anchored):
        return "out_of_scope"
    refers_to_context = is_contextual_question(text) or _VAGUE.match(text) is not None
    if refers_to_context and history:
        return "follow_up"
    if refers_to_context and not anchored:
        return "ambiguous"
    return "portfolio"


def unsupported_terms(message: str) -> list[str]:
    """Words and numbers the visitor is asking the assistant to treat as fact."""
    terms: list[str] = []
    seen: set[str] = set()
    for match in _CLAIM_TOKEN.finditer(message.lower()):
        token = match.group(0)
        if token in _CLAIM_STOPWORDS or (len(token) < 3 and not token[:1].isdigit()):
            continue
        if token in seen:
            continue
        seen.add(token)
        terms.append(token)
    return terms


def claim_supported(message: str, context: str) -> bool:
    """True only when every claim term appears in the retrieved context."""
    terms = unsupported_terms(message)
    if not terms:
        return False
    folded = context.lower()
    return all(re.search(rf"\b{re.escape(term)}\b", folded) for term in terms)
