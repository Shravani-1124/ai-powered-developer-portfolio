"""Turn portfolio documents into Gemini embedding vectors.

The vectors stay in memory here. Saving them is the manual ingestion command's job.
Nothing here writes to Supabase or answers a chat request.
"""

import logging
import math
from dataclasses import dataclass

import httpx
from google.genai import errors, types

from app.config import Settings
from app.services.documents import PortfolioDocument
from app.services.gemini_client import GeminiClientError, build_gemini_client, provider_failure_code

logger = logging.getLogger(__name__)

EMBEDDING_BATCH_SIZE = 128
EMBEDDING_DIMENSIONS = 1536
GEMINI_EMBEDDING_MODEL = "gemini-embedding-001"
RETRIEVAL_DOCUMENT = "RETRIEVAL_DOCUMENT"
RETRIEVAL_QUERY = "RETRIEVAL_QUERY"


class EmbeddingError(Exception):
    """A short failure code. The message never includes the API key or the provider error text."""


@dataclass(frozen=True)
class EmbeddedDocument:
    id: str
    content: str
    source_type: str
    source_id: str
    metadata: dict[str, str | int | bool]
    embedding: list[float]


def embed_documents(
    documents: list[PortfolioDocument],
    settings: Settings,
    client=None,
    batch_size: int = EMBEDDING_BATCH_SIZE,
) -> list[EmbeddedDocument]:
    """Embed document text in batches. Blank documents are skipped and not sent."""
    if batch_size < 1:
        raise EmbeddingError("invalid-batch")

    pending = [document for document in documents if document.content.strip()]
    if not pending:
        return []

    embedded: list[EmbeddedDocument] = []
    for start in range(0, len(pending), batch_size):
        batch = pending[start : start + batch_size]
        vectors = embed_texts(
            [document.content for document in batch],
            settings,
            client=client,
            task_type=RETRIEVAL_DOCUMENT,
        )
        embedded.extend(
            EmbeddedDocument(
                id=document.id,
                content=document.content,
                source_type=document.source_type,
                source_id=document.source_id,
                metadata=dict(document.metadata),
                embedding=vector,
            )
            for document, vector in zip(batch, vectors, strict=True)
        )
    return embedded


def embed_query(question: str, settings: Settings, client=None) -> list[float]:
    """Embed one visitor question for similarity search. Retrieval calls this."""
    text = question.strip()
    if not text:
        raise EmbeddingError("empty-query")
    return embed_texts([text], settings, client=client, task_type=RETRIEVAL_QUERY)[0]


def embed_texts(
    texts: list[str],
    settings: Settings,
    client=None,
    task_type: str = RETRIEVAL_DOCUMENT,
) -> list[list[float]]:
    if not texts:
        return []
    try:
        gemini = build_gemini_client(settings, client)
    except GeminiClientError as exc:
        raise EmbeddingError(exc.args[0] if exc.args else "missing-api-key") from exc

    try:
        response = gemini.models.embed_content(
            model=settings.gemini_embedding_model,
            contents=texts,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=EMBEDDING_DIMENSIONS,
            ),
        )
    except (errors.APIError, TimeoutError, httpx.TimeoutException) as exc:
        code = provider_failure_code(exc, "embedding-request-failed")
        logger.warning("portfolio embedding request failed: %s %s", code, type(exc).__name__)
        raise EmbeddingError(code) from exc

    rows = getattr(response, "embeddings", None)
    if not isinstance(rows, list) or len(rows) != len(texts):
        logger.warning("portfolio embedding request failed: invalid-response")
        raise EmbeddingError("invalid-response")
    return [_vector(getattr(row, "values", None)) for row in rows]


def _vector(value: object) -> list[float]:
    if not isinstance(value, list) or not value:
        raise EmbeddingError("invalid-response")
    numbers: list[float] = []
    for item in value:
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            raise EmbeddingError("invalid-response")
        numbers.append(float(item))
    if len(numbers) != EMBEDDING_DIMENSIONS:
        raise EmbeddingError("invalid-dimensions")
    return normalize_embedding(numbers)


def normalize_embedding(numbers: list[float]) -> list[float]:
    """gemini-embedding-001 returns a 3072-number vector and truncates it when 1536 is requested.

    Google documents that this shorter vector must be normalized. The database
    compares direction with cosine distance, and a later query embedding uses
    the same step.
    """
    squared = sum(number * number for number in numbers)
    if squared <= 0:
        raise EmbeddingError("invalid-response")
    scale = math.sqrt(squared)
    return [number / scale for number in numbers]
