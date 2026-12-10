from typing import Literal

from pydantic import BaseModel, Field, field_validator


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = Field(default=None, max_length=80)

    @field_validator("message")
    @classmethod
    def message_is_not_blank(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Add a question.")
        return trimmed

    @field_validator("conversation_id")
    @classmethod
    def conversation_id_is_trimmed(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        return trimmed or None


class ChatResponse(BaseModel):
    """Same fields the chat window already reads.

    `answered` carries the model text in `reply`.
    `unavailable` leaves `reply` empty and explains the failure in `notice`.
    """

    status: Literal["answered", "unavailable"]
    reply: str | None
    received_message: str
    conversation_id: str | None
    notice: str
