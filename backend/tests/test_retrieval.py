import json
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace

import pytest
from google.genai import errors

from app.config import get_settings
from app.services.embeddings import EMBEDDING_DIMENSIONS, RETRIEVAL_QUERY
from app.services.retrieval import (
    SEARCH_SQL,
    RetrievalError,
    _reader_url,
    retrieve_portfolio_matches,
)


REPO_ROOT = Path(__file__).resolve().parents[2]
GRANT = REPO_ROOT / "supabase" / "migrations" / "20261210170000_portfolio_embeddings_search_grant.sql"
READER_MIGRATION = REPO_ROOT / "supabase" / "migrations" / "20261211020000_portfolio_embeddings_reader.sql"
RETRIEVAL = REPO_ROOT / "backend" / "app" / "services" / "retrieval.py"
READER_URL = "postgresql://portfolio_embeddings_reader:reader-secret@db.example:5432/postgres?sslmode=require"
WRITER_URL = "postgresql://portfolio_embeddings_writer:writer-secret@db.example:5432/postgres?sslmode=require"


def _raw_vector(marker: float) -> list[float]:
    values = [0.0] * EMBEDDING_DIMENSIONS
    values[0] = marker
    values[1] = 1.0
    return values


class FakeModels:
    def __init__(self, error=None) -> None:
        self.error = error
        self.calls: list[dict] = []

    def embed_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        texts = kwargs["contents"]
        return SimpleNamespace(
            embeddings=[SimpleNamespace(values=_raw_vector(float(index + 1))) for index, _text in enumerate(texts)]
        )


class FakeClient:
    def __init__(self, models: FakeModels) -> None:
        self.models = models


class PermissionDenied(Exception):
    sqlstate = "42501"

    def __str__(self) -> str:
        return "permission denied for secret-vector"


class FakeCursor:
    def __init__(self, connection) -> None:
        self.connection = connection
        self._rows: list[tuple] = []

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback) -> bool:
        return False

    def execute(self, sql, params=None):
        self.connection.sql = sql
        self.connection.params = params
        if self.connection.error:
            raise self.connection.error
        self._rows = self.connection.rows

    def fetchall(self):
        return self._rows


class FakeConnection:
    def __init__(self, rows=None, error=None) -> None:
        self.rows = rows or []
        self.error = error
        self.sql = ""
        self.params = None
        self.rollbacks = 0
        self.closed = False

    def cursor(self):
        return FakeCursor(self)

    def rollback(self) -> None:
        self.rollbacks += 1

    def close(self) -> None:
        self.closed = True


def _settings(**overrides):
    values = {"retrieval_match_count": 5, "retrieval_min_similarity": 0.5}
    values.update(overrides)
    return replace(get_settings(), **values)


def _record(source_id: str, similarity: float, content: str | None = None) -> tuple:
    return (
        f"project:{source_id}",
        content or f"Title: {source_id}",
        "project",
        source_id,
        {"source_type": "project", "source_id": source_id},
        similarity,
    )


def test_retrieval_embeds_the_question_and_searches_with_a_normalized_vector():
    models = FakeModels()
    connection = FakeConnection(rows=[_record("stocklens", 0.82, "Title: StockLens")])

    matches = retrieve_portfolio_matches(
        "What is StockLens?",
        _settings(),
        client=FakeClient(models),
        connect=lambda settings: connection,
    )

    assert models.calls[0]["contents"] == ["What is StockLens?"]
    assert models.calls[0]["config"].task_type == RETRIEVAL_QUERY
    assert models.calls[0]["config"].output_dimensionality == 1536
    assert "match_portfolio_embeddings" in connection.sql
    assert "::extensions.vector" in connection.sql
    sent = json.loads(connection.params[0])
    assert len(sent) == 1536
    assert sum(value * value for value in sent) == pytest.approx(1)
    assert connection.params[1] == 20
    assert [match.id for match in matches] == ["project:stocklens"]
    assert matches[0].similarity == 0.82
    assert connection.closed is True


def test_retrieval_ranks_limits_and_filters_by_similarity():
    connection = FakeConnection(
        rows=[
            _record("low", 0.2),
            _record("best", 0.93),
            _record("edge", 0.5),
            _record("mid", 0.7),
        ]
    )

    matches = retrieve_portfolio_matches(
        "portfolio",
        _settings(retrieval_match_count=2, retrieval_min_similarity=0.5),
        embed=lambda question, settings, client=None: _raw_vector(1),
        connect=lambda settings: connection,
    )

    assert [match.id for match in matches] == ["project:best", "project:mid"]
    assert connection.params[1] == 20
    assert matches[0].similarity > matches[1].similarity


def test_empty_search_returns_no_matches():
    connection = FakeConnection(rows=[])

    matches = retrieve_portfolio_matches(
        "portfolio",
        _settings(),
        embed=lambda question, settings, client=None: _raw_vector(1),
        connect=lambda settings: connection,
    )

    assert matches == []
    assert connection.closed is True


def test_permission_failure_is_a_short_code(caplog):
    connection = FakeConnection(error=PermissionDenied())

    with caplog.at_level("WARNING"):
        with pytest.raises(RetrievalError) as caught:
            retrieve_portfolio_matches(
                "portfolio",
                _settings(),
                embed=lambda question, settings, client=None: _raw_vector(1),
                connect=lambda settings: connection,
            )

    assert str(caught.value) == "permission-denied"
    assert connection.rollbacks == 1
    assert connection.closed is True
    assert "secret-vector" not in str(caught.value)
    assert "secret-vector" not in caplog.text


def test_database_connection_failure_does_not_include_the_driver_text(caplog):
    def connect(settings):
        raise OSError("could not connect using postgresql://portfolio_embeddings_writer:writer-secret@db.example/postgres")

    with caplog.at_level("WARNING"):
        with pytest.raises(RetrievalError) as caught:
            retrieve_portfolio_matches(
                "portfolio",
                _settings(),
                embed=lambda question, settings, client=None: _raw_vector(1),
                connect=connect,
            )

    assert str(caught.value) == "database-unavailable"
    assert "writer-secret" not in str(caught.value)
    assert "writer-secret" not in caplog.text


def test_short_query_vector_is_rejected_before_the_database():
    def connect(settings):
        raise AssertionError("connect should not be called")

    with pytest.raises(RetrievalError, match="invalid-dimensions"):
        retrieve_portfolio_matches(
            "portfolio",
            _settings(),
            embed=lambda question, settings, client=None: [0.2, 0.3],
            connect=connect,
        )


def test_embedding_rate_limit_stops_before_the_database():
    models = FakeModels(
        error=errors.ClientError(
            429,
            {"error": {"message": "quota exceeded for gemini-test-should-not-leak", "status": "RESOURCE_EXHAUSTED"}},
        )
    )

    def connect(settings):
        raise AssertionError("connect should not be called")

    with pytest.raises(RetrievalError, match="rate-limited"):
        retrieve_portfolio_matches(
            "portfolio",
            _settings(),
            client=FakeClient(models),
            connect=connect,
        )


def _row(document_id: str, similarity: float, content: str, title: str = "") -> tuple:
    source_type, source_id = document_id.split(":", 1)
    return (
        document_id,
        content,
        source_type,
        source_id,
        {"title": title, "source_type": source_type, "source_id": source_id},
        similarity,
    )


def _search(question: str, rows: list[tuple], minimum: float = 0.57) -> list[str]:
    connection = FakeConnection(rows=rows)
    matches = retrieve_portfolio_matches(
        question,
        _settings(retrieval_min_similarity=minimum),
        embed=lambda question, settings, client=None: _raw_vector(1),
        connect=lambda settings: connection,
    )
    return [match.id for match in matches]


def test_profile_name_and_role_outrank_near_ties():
    profile = "Name: Sai Shravani\nRole: AI + Full-stack Developer\nInstitution: IIT Bombay"
    name_order = _search(
        "What is your name?",
        [
            _row("contact:site", 0.6084, "Email: 24b1825@iitb.ac.in\nGitHub: https://github.com/Shravani-1124", "Contact"),
            _row("profile:site", 0.5901, profile, "Sai Shravani"),
        ],
    )
    role_order = _search(
        "What is your role?",
        [
            _row("leadership:silverscreen-convener", 0.6179, "Organisation: SilverScreen, IIT Bombay\nRole: Institute Cultural Convener", "Institute Cultural Convener SilverScreen, IIT Bombay"),
            _row("experience:turilabs", 0.6044, "Organisation: TuriLabs\nRole: AI Engineer Intern", "AI Engineer Intern TuriLabs"),
            _row("contact:site", 0.5953, "Email: 24b1825@iitb.ac.in", "Contact"),
            _row("profile:site", 0.5926, profile, "Sai Shravani"),
        ],
    )

    assert name_order[0] == "profile:site"
    assert role_order[0] == "profile:site"


def test_named_roles_stay_ahead_of_the_profile():
    profile = _row("profile:site", 0.657, "Name: Sai Shravani\nRole: AI + Full-stack Developer", "Sai Shravani")
    silver = _search(
        "What is your role at SilverScreen, IIT Bombay?",
        [
            _row("leadership:silverscreen-convener", 0.7686, "Organisation: SilverScreen, IIT Bombay\nRole: Institute Cultural Convener", "Institute Cultural Convener SilverScreen, IIT Bombay"),
            profile,
        ],
    )
    turi = _search(
        "What was your role at TuriLabs?",
        [
            _row("experience:turilabs", 0.7321, "Organisation: TuriLabs\nRole: AI Engineer Intern", "AI Engineer Intern TuriLabs"),
            _row("profile:site", 0.59, "Name: Sai Shravani\nRole: AI + Full-stack Developer", "Sai Shravani"),
        ],
    )

    assert silver[0] == "leadership:silverscreen-convener"
    assert turi[0] == "experience:turilabs"


def test_github_profile_prefers_the_profile_url():
    order = _search(
        "Where can someone find your GitHub profile?",
        [
            _row("skill_group:tools", 0.6063, "Label: Tools\nItems:\n- GitHub", "Tools"),
            _row("contact:site", 0.6043, "GitHub: https://github.com/Shravani-1124", "Contact"),
        ],
    )

    assert order[0] == "contact:site"


def test_similarity_floor_drops_weak_neighbours_and_keeps_the_overlap_band():
    # The weakest correct evaluation match was 0.580. Unanswerable nearest neighbours were 0.608 to 0.689.
    order = _search(
        "What was your CPI at IIT Bombay?",
        [
            _row("education:iit-bombay", 0.6496, "Credential: B.Tech. in Engineering Physics", "B.Tech. in Engineering Physics"),
            _row("achievement:scholastic-jee-advanced", 0.50, "Description: JEE Advanced", "JEE Advanced"),
        ],
    )

    assert order == ["education:iit-bombay"]


def test_search_grant_lets_only_the_writer_execute_the_function():
    sql = GRANT.read_text(encoding="utf-8").lower()
    executable = [line.strip() for line in sql.splitlines() if line.strip() and not line.strip().startswith("--")]
    body = "\n".join(executable)

    assert "grant execute on function public.match_portfolio_embeddings(extensions.vector, integer) to portfolio_embeddings_writer;" in body
    for role in ("public", "anon", "authenticated", "service_role"):
        assert f"revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from {role};" in body
    assert "security definer" not in body
    assert "password" not in body
    assert "grant select" not in body
    assert "projects" not in body
    assert "match_portfolio_embeddings" in SEARCH_SQL


def test_retrieval_connects_as_the_reader_and_ignores_the_writer(monkeypatch):
    connection = FakeConnection(rows=[_record("stocklens", 0.9)])
    seen: list[tuple[str, str]] = []

    def connect(url, **kwargs):
        seen.append((url, kwargs["application_name"]))
        return connection

    monkeypatch.setattr("psycopg.connect", connect)
    matches = retrieve_portfolio_matches(
        "What is StockLens?",
        _settings(
            portfolio_embeddings_reader_database_url=READER_URL,
            portfolio_embeddings_database_url=WRITER_URL,
        ),
        embed=lambda question, settings, client=None: _raw_vector(1),
    )

    assert seen == [(READER_URL, "portfolio-embedding-retrieval")]
    assert [match.id for match in matches] == ["project:stocklens"]
    assert "open_writer_connection" not in RETRIEVAL.read_text(encoding="utf-8")
    assert "portfolio_embeddings_database_url" not in RETRIEVAL.read_text(encoding="utf-8")


def test_missing_reader_configuration_fails_without_using_the_writer(monkeypatch, caplog):
    def connect(url, **kwargs):
        raise AssertionError(url)

    monkeypatch.setattr("psycopg.connect", connect)

    with caplog.at_level("WARNING"):
        with pytest.raises(RetrievalError, match="missing-database-url") as caught:
            retrieve_portfolio_matches(
                "What is StockLens?",
                _settings(portfolio_embeddings_reader_database_url=None, portfolio_embeddings_database_url=WRITER_URL),
                embed=lambda question, settings, client=None: _raw_vector(1),
            )

    assert "writer-secret" not in str(caught.value)
    assert "writer-secret" not in caplog.text
    assert WRITER_URL not in caplog.text


def test_reader_url_rejects_the_writer_role_and_the_transaction_pooler():
    writer = "postgresql://portfolio_embeddings_writer.project:writer-secret@aws-0.pooler.supabase.com:5432/postgres"
    pooled = "postgresql://portfolio_embeddings_reader.project:reader-secret@aws-0.pooler.supabase.com:6543/postgres"
    privileged = "postgresql://postgres:super-secret@db.example:5432/postgres"

    with pytest.raises(RetrievalError, match="rejected-connection"):
        _reader_url(_settings(portfolio_embeddings_reader_database_url=writer, portfolio_embeddings_database_url=WRITER_URL))
    with pytest.raises(RetrievalError, match="rejected-connection"):
        _reader_url(_settings(portfolio_embeddings_reader_database_url=privileged))
    with pytest.raises(RetrievalError, match="session-connection-required"):
        _reader_url(_settings(portfolio_embeddings_reader_database_url=pooled))

    assert _reader_url(_settings(portfolio_embeddings_reader_database_url=READER_URL)) == READER_URL


def test_reader_migration_grants_select_and_search_only():
    sql = READER_MIGRATION.read_text(encoding="utf-8")
    executable = [line.strip() for line in sql.splitlines() if line.strip() and not line.strip().startswith("--")]
    lowered = "\n".join(line.lower() for line in executable)

    assert "create role portfolio_embeddings_reader" in sql
    assert "login" in lowered
    assert "nobypassrls" in lowered
    assert "noinherit" in lowered
    assert "connection limit 3" in lowered
    assert "password" not in lowered
    assert "grant select on table public.portfolio_embeddings to portfolio_embeddings_reader;" in lowered
    assert "grant execute on function public.match_portfolio_embeddings(extensions.vector, integer) to portfolio_embeddings_reader;" in lowered
    assert "revoke all on function public.set_updated_at() from portfolio_embeddings_reader;" in lowered
    assert "for select" in lowered
    assert "to portfolio_embeddings_reader" in lowered
    for privilege in ("insert", "update", "delete", "truncate"):
        assert f"grant {privilege}" not in lowered
        assert f"for {privilege}" not in lowered
    assert "portfolio_embeddings_writer" not in lowered
    for table in ("profiles", "projects", "experience", "education", "skill_groups", "achievements", "leadership", "admin_users"):
        assert table not in lowered
    assert "schema auth" not in lowered
    assert "security definer" not in lowered
    assert "create or replace function" not in lowered
    assert "alter role portfolio_embeddings_writer" not in lowered
    assert "revoke all on table public.portfolio_embeddings from public" not in lowered
    assert lowered.index("alter table public.portfolio_embeddings enable row level security;") < lowered.index(
        "create policy portfolio_embeddings_reader_select"
    )
    assert "pg_auth_members" in lowered
    assert "portfolio_embeddings_reader must not belong to other roles" in lowered
    assert "public.match_portfolio_embeddings(extensions.vector, integer)'::regprocedure" in lowered
    assert "prosecdef" in lowered
    assert "must be security invoker" in lowered
    assert "has_table_privilege('portfolio_embeddings_reader', 'public.portfolio_embeddings', privilege)" in lowered
    for privilege in ("INSERT", "UPDATE", "DELETE", "TRUNCATE"):
        assert f"'{privilege}'" in sql
