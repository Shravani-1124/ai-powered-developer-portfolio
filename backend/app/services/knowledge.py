"""Fetch published portfolio rows with the public Supabase key.

The service-role key is never read. Drafts are excluded by the query and again
when rows are converted into documents.
"""

import base64
import json
import logging
import re
from collections.abc import Callable
from typing import Any

import httpx

from app.config import Settings
from app.services.documents import PortfolioDocument, documents_from_bundle, prepare_documents

logger = logging.getLogger(__name__)

REQUEST_TIMEOUT_SECONDS = 10.0
PUBLISHABLE_PREFIX = "sb_publishable_"

Fetch = Callable[[str, dict[str, str], dict[str, str], float], Any]

_QUERIES: tuple[tuple[str, str, dict[str, str], str], ...] = (
    (
        "profiles",
        "id,name,role,institution,headline,introduction,biography,interests,portrait",
        {"id": "eq.site"},
        "profile",
    ),
    (
        "contact",
        "id,title,line,note,email,linkedin_url,github_url,resume_url",
        {"id": "eq.site"},
        "contact",
    ),
    (
        "projects",
        "id,slug,title,subtitle,short_description,overview,problem,solution,stack,features_label,features,challenges,learnings_label,learnings,github_url,live_url,docs_url,images,start_date,end_date,card_meta,progress_note,category,indicators,status,featured,display_order",
        {"status": "eq.published", "order": "display_order.asc"},
        "projects",
    ),
    (
        "experience",
        "id,organisation,role,employment_type,start_date,end_date,description,responsibilities,achievements,technologies,status,display_order",
        {"status": "eq.published", "order": "display_order.asc"},
        "experience",
    ),
    (
        "education",
        "id,institution,credential,start_date,end_date,coursework,status,display_order",
        {"status": "eq.published", "order": "display_order.asc"},
        "education",
    ),
    (
        "skill_groups",
        "id,label,items,display_order",
        {"order": "display_order.asc"},
        "skill_groups",
    ),
    (
        "achievements",
        "id,description,status,display_order",
        {"status": "eq.published", "order": "display_order.asc"},
        "achievements",
    ),
    (
        "leadership",
        "id,organisation,role,start_date,end_date,summary,contributions,status,display_order",
        {"status": "eq.published", "order": "display_order.asc"},
        "leadership",
    ),
)


class KnowledgeError(Exception):
    """The published portfolio could not be read. The message is a short code, not a secret."""


def is_publishable_key(key: str) -> bool:
    if key.startswith("sb_secret_"):
        return False
    if key.startswith(PUBLISHABLE_PREFIX):
        suffix = key[len(PUBLISHABLE_PREFIX) :]
        return re.fullmatch(r"[A-Za-z0-9_-]{20,}", suffix) is not None
    return _jwt_role(key) == "anon"


def load_portfolio_documents(settings: Settings, fetch: Fetch | None = None) -> list[PortfolioDocument]:
    bundle = _fetch_bundle(settings, fetch or _default_fetch)
    return prepare_documents(documents_from_bundle(bundle))


def _fetch_bundle(settings: Settings, fetch: Fetch) -> dict[str, Any]:
    url = (settings.supabase_url or "").rstrip("/")
    key = settings.supabase_publishable_key or ""
    if not url or not key:
        raise KnowledgeError("missing-supabase-config")
    if not is_publishable_key(key):
        logger.warning("portfolio knowledge unavailable: rejected-key")
        raise KnowledgeError("rejected-key")

    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"}
    bundle: dict[str, Any] = {}
    for table, columns, filters, slot in _QUERIES:
        params = {"select": columns, **filters}
        try:
            payload = fetch(f"{url}/rest/v1/{table}", headers, params, REQUEST_TIMEOUT_SECONDS)
        except KnowledgeError:
            raise
        except Exception:
            logger.warning("portfolio knowledge unavailable: supabase-unavailable")
            raise KnowledgeError("supabase-unavailable") from None
        if not isinstance(payload, list):
            logger.warning("portfolio knowledge unavailable: unexpected-payload")
            raise KnowledgeError("supabase-unavailable")
        if slot in {"profile", "contact"}:
            bundle[slot] = payload[0] if payload and isinstance(payload[0], dict) else None
        else:
            bundle[slot] = [row for row in payload if isinstance(row, dict)]
    return bundle


def _default_fetch(url: str, headers: dict[str, str], params: dict[str, str], timeout: float) -> Any:
    try:
        response = httpx.get(url, headers=headers, params=params, timeout=timeout)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError):
        logger.warning("portfolio knowledge request failed: %s", "http-error")
        raise KnowledgeError("supabase-unavailable") from None


def _jwt_role(key: str) -> str | None:
    parts = key.split(".")
    if len(parts) < 2 or not parts[1]:
        return None
    padding = "=" * (-len(parts[1]) % 4)
    try:
        decoded = base64.urlsafe_b64decode(parts[1] + padding)
        payload = json.loads(decoded)
    except (ValueError, json.JSONDecodeError):
        return None
    role = payload.get("role") if isinstance(payload, dict) else None
    return role if isinstance(role, str) else None
