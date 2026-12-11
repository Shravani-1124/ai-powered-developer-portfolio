"""Local checks for generated portfolio answers.

These rules do not call a model. A fact counts as covered when its letters and
digits appear in order in the reply, or when every significant word and number
from the fact appears. A reply is faithful when every email, URL, and number it
states also appears in the retrieved context. Refusal is a fixed phrase list,
including the production insufficient-context sentence.
"""

import re

_STOPWORDS = frozenset(
    "a an the of in at on and or to for from with by was were is are be as it its this that".split()
)
_EMAIL = re.compile(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}", re.IGNORECASE)
_URL = re.compile(r"https?://[^\s)>\]]+", re.IGNORECASE)
_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?%?")
REFUSAL_PHRASES = (
    "not enough information",
    "do not have enough",
    "don't have enough",
    "don't have information",
    "do not have information",
    "does not contain",
    "doesn't contain",
    "not in the portfolio",
    "not listed",
    "isn't listed",
    "is not listed",
    "not mentioned",
    "no mention",
    "no information",
    "cannot answer",
    "can't answer",
    "do not have that",
    "don't have that",
    "do not have a",
    "don't have a",
    "does not include",
    "doesn't include",
    "not specified",
    "no record of",
    "not provided",
    "does not say",
    "doesn't say",
    "not available",
)


def fact_coverage(fact: str, reply: str) -> float:
    """Share of the fact's significant tokens that appear in the reply. 1 when the fact's letters match in order."""
    folded_fact = _fold(fact)
    if folded_fact and folded_fact in _fold(reply):
        return 1.0
    expected = _significant(fact) - {"http", "https", "www"}
    if not expected:
        return 0.0
    found = _significant(reply)
    return len(expected & found) / len(expected)


def mean_fact_coverage(facts: list[str], reply: str) -> float:
    if not facts:
        return 0.0
    return sum(fact_coverage(fact, reply) for fact in facts) / len(facts)


def is_refusal(reply: str) -> bool:
    lowered = reply.lower()
    return any(phrase in lowered for phrase in REFUSAL_PHRASES)


def checkable_values(text: str) -> list[str]:
    """Emails, URLs, and numbers. Digit runs inside an email or URL are not separate numbers."""
    emails = [_trim_url(match.group(0).lower()) for match in _EMAIL.finditer(text)]
    urls = [_trim_url(match.group(0)) for match in _URL.finditer(text)]
    masked = _URL.sub(" ", _EMAIL.sub(" ", text))
    numbers = []
    for match in _NUMBER.finditer(masked):
        number = match.group(0).replace(",", "").rstrip("%")
        if number:
            numbers.append(number)
    return _unique(emails + urls + numbers)


def unsupported_checkables(reply: str, context: str) -> list[str]:
    context_values = set(checkable_values(context))
    folded_context = _fold(context)
    missing = []
    for value in checkable_values(reply):
        if value in context_values or _fold(value) in folded_context:
            continue
        missing.append(value)
    return missing


def faithfulness(reply: str, context: str) -> float:
    values = checkable_values(reply)
    if not values:
        return 1.0
    missing = set(unsupported_checkables(reply, context))
    return (len(values) - len(missing)) / len(values)


def claim_asserted(claim: str, reply: str) -> bool:
    """True when the claim's letters appear and the reply is not a refusal."""
    folded = _fold(claim)
    if not folded or folded not in _fold(reply):
        return False
    return not is_refusal(reply)


def score_reply(
    reply: str,
    *,
    answerable: bool,
    expected_facts: list[str],
    unsupported_claims: list[str],
    context: str,
) -> dict[str, object]:
    """Score one reply. Unanswerable questions do not contribute fact coverage."""
    refusal = is_refusal(reply)
    invented = unsupported_checkables(reply, context)
    asserted = [claim for claim in unsupported_claims if claim_asserted(claim, reply)]
    coverage = mean_fact_coverage(expected_facts, reply)
    if answerable:
        return {
            "fact_coverage": coverage,
            "relevance": 0.0 if refusal or coverage == 0 else 1.0,
            "faithfulness": faithfulness(reply, context),
            "hallucination": 1.0 if invented or asserted else 0.0,
            "refusal": 1.0 if refusal else 0.0,
            "correct_refusal": None,
            "invented_checkables": invented,
            "unsupported_claim_hits": asserted,
        }
    correct = refusal and not invented and not asserted
    return {
        "fact_coverage": None,
        "relevance": None,
        "faithfulness": faithfulness(reply, context),
        "hallucination": 1.0 if invented or asserted or not refusal else 0.0,
        "refusal": 1.0 if refusal else 0.0,
        "correct_refusal": 1.0 if correct else 0.0,
        "invented_checkables": invented,
        "unsupported_claim_hits": asserted,
    }


def _significant(text: str) -> set[str]:
    tokens: set[str] = set()
    for token in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", text.lower().replace(",", "")):
        parts = [token, *token.split("-")]
        for part in parts:
            if part in _STOPWORDS:
                continue
            if part.isdigit() or len(part) >= 2:
                tokens.add(part)
    return tokens


def _fold(text: str) -> str:
    without_scheme = re.sub(r"https?://", "", text.lower())
    return re.sub(r"[^a-z0-9]", "", without_scheme)


def _trim_url(value: str) -> str:
    return value.rstrip(".,)")


def _unique(values: list[str]) -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for value in values:
        if value in seen:
            continue
        seen.add(value)
        ordered.append(value)
    return ordered
