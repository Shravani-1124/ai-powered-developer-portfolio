import json
from pathlib import Path

import pytest

from app.config import Settings
from app.scripts.ingest_portfolio import main
from app.services.documents import PortfolioDocument
from app.services.embedding_store import (
    UPSERT_EMBEDDING,
    EmbeddingStoreError,
    UpsertResult,
    _writer_url,
    store_portfolio_embeddings,
)
from app.services.embeddings import EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_MODEL, EmbeddedDocument
from app.services.knowledge import KnowledgeError

REPO_ROOT = Path(__file__).resolve().parents[2]
WRITER_MIGRATION = REPO_ROOT / "supabase" / "migrations" / "20261210160000_portfolio_embeddings_writer.sql"
STORE = REPO_ROOT / "backend" / "app" / "services" / "embedding_store.py"
SCRIPT = REPO_ROOT / "backend" / "app" / "scripts" / "ingest_portfolio.py"
CONFIG = REPO_ROOT / "backend" / "app" / "config.py"
CHAT = REPO_ROOT / "backend" / "app" / "services" / "chat.py"
MAIN = REPO_ROOT / "backend" / "app" / "main.py"
API = REPO_ROOT / "backend" / "app" / "api" / "chat.py"


def _settings(**overrides) -> Settings:
    values = {
        "gemini_api_key": "gemini-test",
        "gemini_chat_model": "gemini-test-model",
        "gemini_embedding_model": GEMINI_EMBEDDING_MODEL,
        "supabase_url": "https://example.supabase.co",
        "supabase_publishable_key": "sb_publishable_" + ("a" * 20),
        "portfolio_embeddings_database_url": None,
        "cors_origins": ("http://localhost:3000",),
    }
    values.update(overrides)
    return Settings(**values)


def _document(content: str = "Title: StockLens", source_id: str = "stocklens") -> PortfolioDocument:
    return PortfolioDocument(
        id=f"project:{source_id}",
        content=content,
        source_type="project",
        source_id=source_id,
        metadata={"title": "StockLens"},
    )


def _embed(width: int = EMBEDDING_DIMENSIONS, calls: list | None = None):
    def embed(documents, settings):
        if calls is not None:
            calls.append([document.content for document in documents])
        return [
            EmbeddedDocument(
                id=document.id,
                content=document.content,
                source_type=document.source_type,
                source_id=document.source_id,
                metadata=dict(document.metadata),
                embedding=[0.2468] * width,
            )
            for document in documents
        ]

    return embed


class PermissionDenied(Exception):
    sqlstate = "42501"


class FakeCursor:
    def __init__(self, connection) -> None:
        self.connection = connection
        self._rows: list[tuple[str]] = []

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback) -> bool:
        return False

    def execute(self, sql, params=None):
        normalized = " ".join(sql.split()).lower()
        if normalized.startswith("select"):
            ids = params[0]
            self._rows = [(item,) for item in ids if item in self.connection.existing]
            return
        if "on conflict (id) do update" not in normalized:
            raise AssertionError(normalized)
        self.connection.upsert_attempts += 1
        if self.connection.fail_on_upsert == self.connection.upsert_attempts:
            raise self.connection.error
        self.connection.pending.append(params)

    def fetchall(self):
        return self._rows


class FakeConnection:
    def __init__(self, existing: set[str] | None = None, fail_on_upsert: int | None = None, error: Exception | None = None):
        self.existing = set(existing or [])
        self.pending: list[tuple] = []
        self.upserts: list[tuple] = []
        self.commits = 0
        self.rollbacks = 0
        self.closed = False
        self.fail_on_upsert = fail_on_upsert
        self.error = error or RuntimeError("write failed")
        self.upsert_attempts = 0

    def cursor(self):
        return FakeCursor(self)

    def commit(self) -> None:
        self.commits += 1
        for params in self.pending:
            self.existing.add(params[0])
            self.upserts.append(params)
        self.pending.clear()

    def rollback(self) -> None:
        self.rollbacks += 1
        self.pending.clear()

    def close(self) -> None:
        self.closed = True


def _executable(sql: str) -> list[str]:
    return [line.strip() for line in sql.splitlines() if line.strip() and not line.strip().startswith("--")]


def test_ingestion_inserts_and_updates_without_duplicates():
    calls: list[list[str]] = []
    connection = FakeConnection(existing={"project:stocklens"})
    documents = [
        _document("Title: StockLens\nFirst"),
        _document("Title: StockLens\nDuplicate"),
        _document("   "),
        _document("Title: Other", source_id="other"),
    ]

    result = store_portfolio_embeddings(
        documents,
        _settings(),
        embed=_embed(calls=calls),
        connect=lambda settings: connection,
        batch_size=1,
    )

    assert result == UpsertResult(processed=2, inserted=1, updated=1)
    assert calls == [["Title: StockLens\nFirst"], ["Title: Other"]]
    assert [params[0] for params in connection.upserts] == ["project:stocklens", "project:other"]
    assert connection.upserts[0][1] == "Title: StockLens\nFirst"
    metadata = json.loads(connection.upserts[0][4])
    assert metadata["source_type"] == "project"
    assert metadata["source_id"] == "stocklens"
    assert len(json.loads(connection.upserts[0][5])) == EMBEDDING_DIMENSIONS
    assert "on conflict (id) do update" in UPSERT_EMBEDDING.lower()
    assert "delete" not in UPSERT_EMBEDDING.lower()
    assert connection.commits == 2
    assert connection.closed is True


def test_a_different_embedding_model_is_refused_before_any_call():
    def connect(settings):
        raise AssertionError("connect should not be called")

    with pytest.raises(EmbeddingStoreError, match="unsupported-embedding-model"):
        store_portfolio_embeddings(
            [_document()],
            _settings(gemini_embedding_model="gemini-embedding-2"),
            embed=_embed(),
            connect=connect,
        )


def test_a_missing_writer_url_fails_before_opening_the_network():
    with pytest.raises(EmbeddingStoreError, match="missing-database-url"):
        store_portfolio_embeddings([_document()], _settings(), embed=_embed())


def test_empty_documents_do_not_embed_or_connect():
    def embed(documents, settings):
        raise AssertionError("embed should not be called")

    def connect(settings):
        raise AssertionError("connect should not be called")

    result = store_portfolio_embeddings([_document("  ")], _settings(), embed=embed, connect=connect)

    assert result == UpsertResult(0, 0, 0)


def test_wrong_vector_width_is_rejected_before_write():
    connection = FakeConnection()

    with pytest.raises(EmbeddingStoreError) as caught:
        store_portfolio_embeddings(
            [_document()],
            _settings(),
            embed=_embed(width=3),
            connect=lambda settings: connection,
        )

    assert str(caught.value) == "invalid-dimensions"
    assert connection.upserts == []
    assert connection.commits == 0
    assert connection.closed is True


def test_database_connection_failure_is_a_short_code(caplog):
    def connect(settings):
        raise OSError("could not connect using postgresql://portfolio_embeddings_writer:writer-secret@db.example/postgres")

    with pytest.raises(EmbeddingStoreError) as caught:
        store_portfolio_embeddings([_document()], _settings(), embed=_embed(), connect=connect)

    assert str(caught.value) == "database-unavailable"
    assert "writer-secret" not in str(caught.value)
    assert "writer-secret" not in caplog.text
    assert "0.2468" not in caplog.text


def test_permission_failure_rolls_back_without_logging_the_vector(caplog):
    connection = FakeConnection(fail_on_upsert=1, error=PermissionDenied("secret-vector-0.2468"))

    with pytest.raises(EmbeddingStoreError) as caught:
        store_portfolio_embeddings(
            [_document()],
            _settings(),
            embed=_embed(),
            connect=lambda settings: connection,
        )

    assert str(caught.value) == "permission-denied"
    assert connection.commits == 0
    assert connection.rollbacks == 1
    assert connection.closed is True
    assert "0.2468" not in caplog.text
    assert "secret-vector" not in caplog.text


def test_a_failed_batch_keeps_earlier_commits():
    connection = FakeConnection(fail_on_upsert=2)

    with pytest.raises(EmbeddingStoreError) as caught:
        store_portfolio_embeddings(
            [_document("Title: StockLens"), _document("Title: Other", source_id="other")],
            _settings(),
            embed=_embed(),
            connect=lambda settings: connection,
            batch_size=1,
        )

    assert str(caught.value) == "database-unavailable"
    assert caught.value.partial == UpsertResult(processed=1, inserted=1, updated=0)
    assert connection.existing == {"project:stocklens"}
    assert connection.commits == 1
    assert connection.rollbacks == 1
    assert connection.closed is True


def test_writer_url_rejects_privileged_users_and_the_transaction_pooler():
    privileged = "postgresql://postgres:super-secret@db.example.supabase.co:5432/postgres"
    service = "postgresql://service_role.project:super-secret@aws-0.pooler.supabase.com:5432/postgres"
    pooled = "postgresql://portfolio_embeddings_writer.project:writer-secret@aws-0.pooler.supabase.com:6543/postgres"
    accepted = "postgresql://portfolio_embeddings_writer.project:writer-secret@aws-0.pooler.supabase.com:5432/postgres?sslmode=require"

    with pytest.raises(EmbeddingStoreError, match="rejected-connection"):
        _writer_url(_settings(portfolio_embeddings_database_url=privileged))
    with pytest.raises(EmbeddingStoreError, match="rejected-connection"):
        _writer_url(_settings(portfolio_embeddings_database_url=service))
    with pytest.raises(EmbeddingStoreError, match="session-connection-required"):
        _writer_url(_settings(portfolio_embeddings_database_url=pooled))
    reader = "postgresql://portfolio_embeddings_reader:reader-secret@db.example:5432/postgres"
    with pytest.raises(EmbeddingStoreError, match="rejected-connection"):
        _writer_url(_settings(portfolio_embeddings_database_url=reader))

    assert _writer_url(_settings(portfolio_embeddings_database_url=accepted)) == accepted


def test_ingestion_connects_as_the_writer_and_ignores_the_reader(monkeypatch):
    connection = FakeConnection()
    seen: list[tuple[str, str]] = []
    writer = "postgresql://portfolio_embeddings_writer:writer-secret@db.example:5432/postgres?sslmode=require"
    reader = "postgresql://portfolio_embeddings_reader:reader-secret@db.example:5432/postgres?sslmode=require"

    def connect(url, **kwargs):
        seen.append((url, kwargs["application_name"]))
        return connection

    monkeypatch.setattr("psycopg.connect", connect)
    result = store_portfolio_embeddings(
        [_document()],
        _settings(portfolio_embeddings_database_url=writer, portfolio_embeddings_reader_database_url=reader),
        embed=_embed(),
    )

    assert result.processed == 1
    assert seen == [(writer, "portfolio-embedding-ingest")]
    assert "portfolio_embeddings_reader_database_url" not in STORE.read_text(encoding="utf-8")
    assert connection.closed is True


def test_ingestion_command_prints_counts_without_vectors_or_secrets(capsys, monkeypatch):
    monkeypatch.setattr(
        "app.scripts.ingest_portfolio.load_portfolio_documents",
        lambda settings: [_document(), _document("duplicate")],
    )

    def store(documents, settings):
        assert [document.content for document in documents] == ["Title: StockLens"]
        return UpsertResult(1, 0, 1)

    monkeypatch.setattr("app.scripts.ingest_portfolio.store_portfolio_embeddings", store)

    assert main() == 0
    output = capsys.readouterr().out
    assert output.strip() == "processed 1, inserted 0, updated 1"
    assert "0.2468" not in output
    assert "sk-" not in output


def test_ingestion_command_reports_a_partial_batch_without_the_driver_message(capsys, monkeypatch):
    monkeypatch.setattr("app.scripts.ingest_portfolio.load_portfolio_documents", lambda settings: [_document()])

    def store(documents, settings):
        raise EmbeddingStoreError(
            "database-unavailable",
            UpsertResult(1, 1, 0),
        )

    monkeypatch.setattr("app.scripts.ingest_portfolio.store_portfolio_embeddings", store)

    assert main() == 1
    output = capsys.readouterr().out
    assert "processed 1, inserted 1, updated 0" in output
    assert "ingestion failed: database-unavailable" in output


def test_ingestion_command_does_not_print_a_connection_string(capsys, monkeypatch):
    def load(settings):
        raise KnowledgeError("postgresql://portfolio_embeddings_writer:writer-secret@db.example/postgres")

    monkeypatch.setattr("app.scripts.ingest_portfolio.load_portfolio_documents", load)

    assert main() == 1
    output = capsys.readouterr().out
    assert output.strip() == "ingestion failed: unexpected-error"
    assert "writer-secret" not in output


def test_writer_migration_limits_the_role_to_this_table():
    sql = WRITER_MIGRATION.read_text(encoding="utf-8")
    executable = _executable(sql)
    lowered = "\n".join(line.lower() for line in executable)

    assert "create role portfolio_embeddings_writer" in sql
    assert "nobypassrls" in lowered
    assert "noinherit" in lowered
    assert "login" in lowered
    assert "password" not in lowered
    assert "service_role" not in sql
    assert "for delete" not in lowered
    assert "grant select, insert, update on table public.portfolio_embeddings to portfolio_embeddings_writer;" in lowered
    assert "grant execute on function public.set_updated_at() to portfolio_embeddings_writer;" in lowered
    assert "grant execute on function public.match_portfolio_embeddings" not in lowered
    assert "revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from portfolio_embeddings_writer;" in lowered
    for policy in ("select", "insert", "update"):
        assert f"for {policy}" in lowered
        assert f"to portfolio_embeddings_writer" in lowered
    for table in ("profiles", "projects", "experience", "education", "skill_groups", "achievements", "leadership", "admin_users"):
        assert table not in lowered
    assert "schema auth" not in lowered


def test_storage_code_does_not_read_the_service_role_key_or_serve_ingestion():
    source = "\n".join(path.read_text(encoding="utf-8") for path in (STORE, SCRIPT, CONFIG, CHAT, MAIN, API))

    assert "SUPABASE_SERVICE_ROLE_KEY" not in source
    assert "store_portfolio_embeddings" not in CHAT.read_text(encoding="utf-8")
    assert "ingest_portfolio" not in MAIN.read_text(encoding="utf-8")
    assert "ingest_portfolio" not in API.read_text(encoding="utf-8")
    assert "service_role" in STORE.read_text(encoding="utf-8")
