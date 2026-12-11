"""Save portfolio embeddings with the writer role.

Chat does not call this and does not read the writer URL here. The ingestion
command does, and only through the portfolio_embeddings_writer connection.
"""

import json
import logging
from dataclasses import dataclass
from urllib.parse import unquote, urlparse

from app.config import Settings
from app.services.documents import PortfolioDocument
from app.services.embeddings import (
    EMBEDDING_BATCH_SIZE,
    EMBEDDING_DIMENSIONS,
    GEMINI_EMBEDDING_MODEL,
    EmbeddedDocument,
    EmbeddingError,
    embed_documents,
)

logger = logging.getLogger(__name__)

WRITER_ROLE = "portfolio_embeddings_writer"
PRIVILEGED_ROLES = frozenset(
    {
        "postgres",
        "supabase_admin",
        "authenticator",
        "service_role",
        "anon",
        "authenticated",
        "supabase_auth_admin",
        "supabase_storage_admin",
        "pgbouncer",
        "dashboard_user",
    }
)

SELECT_EXISTING = """
select id
from public.portfolio_embeddings
where id = any(%s)
"""

UPSERT_EMBEDDING = """
insert into public.portfolio_embeddings (
  id, content, source_type, source_id, metadata, embedding
) values (%s, %s, %s, %s, %s::jsonb, %s::extensions.vector)
on conflict (id) do update set
  content = excluded.content,
  source_type = excluded.source_type,
  source_id = excluded.source_id,
  metadata = excluded.metadata,
  embedding = excluded.embedding
"""


@dataclass(frozen=True)
class UpsertResult:
    processed: int
    inserted: int
    updated: int


class EmbeddingStoreError(Exception):
    """A short failure code. The message never includes a connection string or a vector."""

    def __init__(self, code: str, partial: UpsertResult | None = None) -> None:
        super().__init__(code)
        self.partial = partial


def store_portfolio_embeddings(
    documents: list[PortfolioDocument],
    settings: Settings,
    embed=embed_documents,
    connect=None,
    batch_size: int = EMBEDDING_BATCH_SIZE,
) -> UpsertResult:
    """Embed published documents and upsert one row per document id."""
    pending = _pending(documents)
    if not pending:
        return UpsertResult(0, 0, 0)
    if batch_size < 1:
        raise EmbeddingStoreError("invalid-batch")
    if settings.gemini_embedding_model != GEMINI_EMBEDDING_MODEL:
        raise EmbeddingStoreError("unsupported-embedding-model")

    connector = connect or open_writer_connection
    connection = None
    processed = 0
    inserted = 0
    updated = 0
    try:
        connection = _open(connector, settings)
        for start in range(0, len(pending), batch_size):
            batch = pending[start : start + batch_size]
            partial = UpsertResult(processed, inserted, updated)
            try:
                embedded = embed(batch, settings)
            except EmbeddingError as exc:
                code = exc.args[0] if exc.args else "embedding-request-failed"
                raise EmbeddingStoreError(code, partial) from None
            rows = _rows(embedded, expected=len(batch), partial=partial)
            try:
                batch_inserted, batch_updated = _write_batch(connection, rows)
            except Exception as exc:
                code = "permission-denied" if getattr(exc, "sqlstate", None) == "42501" else "database-unavailable"
                logger.warning(
                    "portfolio embedding store failed: %s %s",
                    type(exc).__name__,
                    getattr(exc, "sqlstate", "") or "",
                )
                raise EmbeddingStoreError(code, partial) from None
            processed += len(rows)
            inserted += batch_inserted
            updated += batch_updated
    finally:
        _close(connection)

    return UpsertResult(processed, inserted, updated)


def open_writer_connection(settings: Settings, application_name: str = "portfolio-embedding-ingest"):
    """Open a session as portfolio_embeddings_writer. Privileged users are refused."""
    url = _writer_url(settings)
    try:
        import psycopg
    except ImportError:
        logger.warning("portfolio embedding store unavailable: missing-driver")
        raise EmbeddingStoreError("database-unavailable") from None
    try:
        return psycopg.connect(
            url,
            connect_timeout=10,
            autocommit=False,
            application_name=application_name,
        )
    except Exception as exc:
        logger.warning("portfolio embedding store unavailable: %s", type(exc).__name__)
        raise EmbeddingStoreError("database-unavailable") from None


def _writer_url(settings: Settings) -> str:
    url = (settings.portfolio_embeddings_database_url or "").strip()
    if not url:
        raise EmbeddingStoreError("missing-database-url")
    parsed = urlparse(url)
    username = unquote(parsed.username or "")
    role = username.split(".", 1)[0].lower()
    if parsed.scheme not in {"postgresql", "postgres"} or not parsed.hostname or not parsed.password:
        raise EmbeddingStoreError("rejected-connection")
    if role in PRIVILEGED_ROLES or role != WRITER_ROLE:
        logger.warning("portfolio embedding store rejected the database user")
        raise EmbeddingStoreError("rejected-connection")
    if parsed.port == 6543:
        raise EmbeddingStoreError("session-connection-required")
    return url


def _pending(documents: list[PortfolioDocument]) -> list[PortfolioDocument]:
    pending: list[PortfolioDocument] = []
    seen: set[str] = set()
    for document in documents:
        source_type = document.source_type.strip()
        source_id = document.source_id.strip()
        if not source_type or not source_id or not document.content.strip():
            continue
        document_id = f"{source_type}:{source_id}"
        if document_id in seen:
            continue
        seen.add(document_id)
        metadata = dict(document.metadata)
        metadata["source_type"] = source_type
        metadata["source_id"] = source_id
        pending.append(
            PortfolioDocument(
                id=document_id,
                content=document.content,
                source_type=source_type,
                source_id=source_id,
                metadata=metadata,
            )
        )
    return pending


def _rows(embedded: object, expected: int, partial: UpsertResult) -> list[EmbeddedDocument]:
    if not isinstance(embedded, list) or len(embedded) != expected:
        raise EmbeddingStoreError("invalid-response", partial)
    rows: list[EmbeddedDocument] = []
    for item in embedded:
        if not isinstance(item, EmbeddedDocument):
            raise EmbeddingStoreError("invalid-response", partial)
        _validate_row(item, partial)
        rows.append(item)
    return rows


def _validate_row(row: EmbeddedDocument, partial: UpsertResult) -> None:
    if row.id != f"{row.source_type}:{row.source_id}" or not row.content.strip():
        raise EmbeddingStoreError("invalid-document", partial)
    if not isinstance(row.metadata, dict):
        raise EmbeddingStoreError("invalid-document", partial)
    embedding = row.embedding
    if not isinstance(embedding, list) or len(embedding) != EMBEDDING_DIMENSIONS:
        raise EmbeddingStoreError("invalid-dimensions", partial)
    if any(isinstance(value, bool) or not isinstance(value, (int, float)) for value in embedding):
        raise EmbeddingStoreError("invalid-dimensions", partial)


def _write_batch(connection, rows: list[EmbeddedDocument]) -> tuple[int, int]:
    try:
        with connection.cursor() as cursor:
            cursor.execute(SELECT_EXISTING, ([row.id for row in rows],))
            existing = {record[0] for record in cursor.fetchall()}
            for row in rows:
                cursor.execute(
                    UPSERT_EMBEDDING,
                    (
                        row.id,
                        row.content,
                        row.source_type,
                        row.source_id,
                        json.dumps(row.metadata, separators=(",", ":")),
                        json.dumps(row.embedding, separators=(",", ":")),
                    ),
                )
        connection.commit()
    except Exception:
        _rollback(connection)
        raise
    inserted = sum(1 for row in rows if row.id not in existing)
    return inserted, len(rows) - inserted


def _open(connector, settings: Settings):
    try:
        return connector(settings)
    except EmbeddingStoreError:
        raise
    except Exception as exc:
        logger.warning("portfolio embedding store unavailable: %s", type(exc).__name__)
        raise EmbeddingStoreError("database-unavailable") from None


def _rollback(connection) -> None:
    try:
        connection.rollback()
    except Exception as exc:
        logger.warning("portfolio embedding store rollback failed: %s", type(exc).__name__)


def _close(connection) -> None:
    if connection is None:
        return
    try:
        connection.close()
    except Exception as exc:
        logger.warning("portfolio embedding store close failed: %s", type(exc).__name__)
