"""Short-term memory for one portfolio conversation.

History resolves references such as "it" or "that project". It is not portfolio
knowledge. Facts still come from retrieved records.
"""

import re
from collections.abc import Sequence

from app.schemas.chat import HISTORY_CONTENT_LIMIT, HISTORY_MESSAGE_LIMIT, ChatTurn

RETRIEVAL_HISTORY_EXCERPT = 800

_REFERENCE = re.compile(
    r"\b(?:it|its|it's|itself|that|this|those|these|they|them|their|theirs)\b"
    r"|\b(?:the|that|this)\s+(?:project|one|backend|stack|app|application)\b",
    re.IGNORECASE,
)
_VAGUE_FOLLOW_UP = re.compile(
    r"^(?:tell me more|what else|go on|explain|more details|can you elaborate|and|"
    r"what about it|what about that)[.!?]*$",
    re.IGNORECASE,
)


def is_contextual_question(message: str) -> bool:
    """True when the question points at something said earlier."""
    text = message.strip()
    return _REFERENCE.search(text) is not None or _VAGUE_FOLLOW_UP.match(text) is not None


def retrieval_query(message: str, history: Sequence[ChatTurn]) -> str:
    """Embed a standalone question, or the question plus recent turns when it refers back."""
    if not history or not is_contextual_question(message):
        return message

    lines = [_turn_line(turn, RETRIEVAL_HISTORY_EXCERPT) for turn in history[-HISTORY_MESSAGE_LIMIT:]]
    prior = "\n".join(lines)
    return f"Prior conversation, for resolving references only:\n{prior}\nQuestion: {message}"


def conversation_prompt(message: str, history: Sequence[ChatTurn]) -> str:
    """Give the model the new question. Earlier turns are labeled as references, not facts."""
    if not history:
        return message

    lines = [_turn_line(turn, HISTORY_CONTENT_LIMIT) for turn in history[-HISTORY_MESSAGE_LIMIT:]]
    return (
        'Earlier messages are only for resolving references such as "it" or "that project". '
        "They are not portfolio facts.\n"
        + "\n".join(lines)
        + f"\n\nQuestion: {message}"
    )


def _turn_line(turn: ChatTurn, limit: int) -> str:
    speaker = "User" if turn.role == "user" else "Assistant"
    text = turn.content.strip()
    if len(text) > limit:
        text = text[:limit]
    return f"{speaker}: {text}"
