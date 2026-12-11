"""Builds the Gemini client from settings.

Chat replies and embeddings both use this, so the API key is read in one place.
"""

import httpx
from google import genai
from google.genai import errors, types

from app.config import Settings

REQUEST_TIMEOUT_MS = 20_000
TRANSIENT_HTTP_STATUSES = frozenset({429, 503})


class GeminiClientError(Exception):
    """A short failure code. The message never includes the API key."""


def build_gemini_client(settings: Settings, client=None):
    if client is not None:
        return client
    if not settings.gemini_api_key:
        raise GeminiClientError("missing-api-key")
    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(
            timeout=REQUEST_TIMEOUT_MS,
            # One SDK attempt. Chat retries 429 and 503 itself. Embeddings are not retried.
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


def provider_failure_code(exc: Exception, default: str) -> str:
    """Map a provider failure to a short code. The provider message is not used."""
    category = provider_error_category(exc)
    if category:
        return category
    return default


def provider_http_status(exc: Exception) -> int | None:
    """Return an HTTP status when the provider sent one. Nothing else from the error is kept."""
    code = getattr(exc, "code", None)
    if isinstance(code, int) and not isinstance(code, bool) and 100 <= code <= 599:
        return code
    return None


def provider_error_category(exc: Exception) -> str | None:
    if not isinstance(exc, errors.APIError):
        return None
    code = exc.code if isinstance(exc.code, int) and not isinstance(exc.code, bool) else None
    status = exc.status if isinstance(exc.status, str) else ""
    if code == 401 or status == "UNAUTHENTICATED":
        return "authentication-failed"
    if code == 403 or status == "PERMISSION_DENIED":
        return "access-denied"
    if code == 404 or status == "NOT_FOUND":
        return "model-not-found"
    if code == 400 or status == "INVALID_ARGUMENT":
        return "invalid-request"
    if code == 429 or status == "RESOURCE_EXHAUSTED":
        return "rate-limited"
    if code == 503 or status == "UNAVAILABLE":
        return "provider-unavailable"
    return None


def is_transient_provider_error(exc: Exception) -> bool:
    """True for a short-lived rate limit or provider outage. The provider message is ignored."""
    return provider_http_status(exc) in TRANSIENT_HTTP_STATUSES
