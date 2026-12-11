from pathlib import Path

from app.config import get_settings
from app.services.embeddings import EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_MODEL

REPO_ROOT = Path(__file__).resolve().parents[2]
MIGRATION = REPO_ROOT / "supabase" / "migrations" / "20261210143000_portfolio_embeddings.sql"
EMBEDDINGS = REPO_ROOT / "backend" / "app" / "services" / "embeddings.py"
CHAT = REPO_ROOT / "backend" / "app" / "services" / "chat.py"
CONFIG = REPO_ROOT / "backend" / "app" / "config.py"


def _sql() -> str:
    return MIGRATION.read_text(encoding="utf-8")


def _executable_lines(sql: str) -> list[str]:
    return [line.strip() for line in sql.splitlines() if line.strip() and not line.strip().startswith("--")]


def test_migration_uses_the_default_embedding_width():
    sql = _sql()
    embeddings = EMBEDDINGS.read_text(encoding="utf-8")
    config = CONFIG.read_text(encoding="utf-8")

    assert GEMINI_EMBEDDING_MODEL == "gemini-embedding-001"
    assert EMBEDDING_DIMENSIONS == 1536
    assert f"vector({EMBEDDING_DIMENSIONS})" in sql
    assert 'or "gemini-embedding-001"' in config
    assert "output_dimensionality=EMBEDDING_DIMENSIONS" in embeddings
    assert 'task_type=RETRIEVAL_DOCUMENT' in embeddings
    assert "embed_content(" in embeddings


def test_migration_keeps_embeddings_private_and_searchable_by_cosine():
    sql = _sql()
    executable = _executable_lines(sql)

    assert "create extension if not exists vector with schema extensions;" in sql
    assert "create table public.portfolio_embeddings" in sql
    assert "id text primary key" in sql
    assert "metadata jsonb not null" in sql
    assert "constraint portfolio_embeddings_source_unique unique (source_type, source_id)" in sql
    assert "using hnsw (embedding extensions.vector_cosine_ops)" in sql
    assert "alter table public.portfolio_embeddings enable row level security;" in sql
    assert "create policy" not in sql.lower()
    assert not any(line.lower().startswith("grant ") for line in executable)
    assert "security invoker" in sql
    assert "1 - (portfolio_embeddings.embedding <=> query_embedding) as similarity" in sql
    assert "order by portfolio_embeddings.embedding <=> query_embedding" in sql
    for role in ("public", "anon", "authenticated", "service_role"):
        assert f"revoke all on table public.portfolio_embeddings from {role};" in sql
        assert (
            f"revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from {role};" in sql
        )


def test_chat_does_not_call_the_vector_search(monkeypatch):
    monkeypatch.delenv("GEMINI_EMBEDDING_MODEL", raising=False)
    chat = CHAT.read_text(encoding="utf-8")

    assert "portfolio_embeddings" not in chat
    assert "match_portfolio_embeddings" not in chat
    assert "embed_query" not in chat
    assert get_settings().gemini_embedding_model == GEMINI_EMBEDDING_MODEL
