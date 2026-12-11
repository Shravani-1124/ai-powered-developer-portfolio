import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import ConfigurationError, get_settings
from app.main import create_app
from app.serve import uvicorn_options

ROOT = Path(__file__).resolve().parents[1]
READER_URL = "postgresql://portfolio_embeddings_reader:reader-secret@db.example:5432/postgres?sslmode=require"
WRITER_URL = "postgresql://portfolio_embeddings_writer:writer-secret@db.example:5432/postgres?sslmode=require"


def apply_production_env(monkeypatch: pytest.MonkeyPatch, **overrides: str | None) -> None:
    values: dict[str, str | None] = {
        "APP_ENV": "production",
        "PORT": "10000",
        "CORS_ORIGINS": "https://portfolio.example",
        "TRUSTED_PROXIES": "10.0.0.0/8",
        "GEMINI_API_KEY": "test-gemini-key",
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test",
        "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL": READER_URL,
        "STREAM_DEADLINE_SECONDS": "45",
    }
    values.update(overrides)
    for name, value in values.items():
        if value is None:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)


def test_development_does_not_require_the_production_services(monkeypatch) -> None:
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("PORT", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("SUPABASE_URL", "")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "")
    monkeypatch.setenv("PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL", "")
    monkeypatch.setenv("PORTFOLIO_EMBEDDINGS_DATABASE_URL", "")
    monkeypatch.setenv("TRUSTED_PROXIES", "")
    monkeypatch.setenv("CORS_ORIGINS", "")

    settings = get_settings()

    assert settings.app_env == "development"
    assert settings.port == 8000
    assert settings.portfolio_embeddings_reader_database_url is None
    assert settings.portfolio_embeddings_database_url is None
    with pytest.raises(ConfigurationError, match="APP_ENV=production"):
        uvicorn_options(settings)


def test_production_serves_health_and_hides_docs(monkeypatch) -> None:
    apply_production_env(monkeypatch, PORTFOLIO_EMBEDDINGS_DATABASE_URL="")
    client = TestClient(create_app())

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "service": "portfolio-assistant"}
    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404
    assert client.get("/openapi.json").status_code == 404

    settings = get_settings()
    assert settings.port == 10000
    assert settings.trusted_proxies == ("10.0.0.0/8",)
    assert settings.portfolio_embeddings_database_url is None
    assert settings.portfolio_embeddings_reader_database_url == READER_URL
    assert READER_URL not in repr(settings)


def test_production_start_trusts_only_the_configured_proxies(monkeypatch) -> None:
    apply_production_env(monkeypatch)
    monkeypatch.setenv("FORWARDED_ALLOW_IPS", "*")
    options = uvicorn_options(get_settings())

    assert options["host"] == "0.0.0.0"
    assert options["port"] == 10000
    assert options["proxy_headers"] is True
    assert options["reload"] is False
    assert options["forwarded_allow_ips"] == ["10.0.0.0/8"]
    assert "*" not in options["forwarded_allow_ips"]
    assert "FORWARDED_ALLOW_IPS" not in options
    command = (ROOT / "app" / "serve.py").read_text(encoding="utf-8")
    assert "forwarded_allow_ips" in command
    assert 'forwarded_allow_ips="*"' not in command
    assert 'os.environ.get("FORWARDED_ALLOW_IPS"' not in command


def test_production_configuration_fails_closed_without_leaking_secrets(monkeypatch) -> None:
    checks = (
        ("GEMINI_API_KEY", "", "GEMINI_API_KEY must be set"),
        ("SUPABASE_URL", "", "SUPABASE_URL must be an https address"),
        ("SUPABASE_URL", "http://localhost:54321", "SUPABASE_URL must be an https address"),
        ("SUPABASE_URL", "https://user:password@example.supabase.co", "SUPABASE_URL must be an https address"),
        ("SUPABASE_PUBLISHABLE_KEY", "", "SUPABASE_PUBLISHABLE_KEY must be the public key"),
        ("SUPABASE_PUBLISHABLE_KEY", "sb_secret_test", "SUPABASE_PUBLISHABLE_KEY must be the public key"),
        ("SUPABASE_PUBLISHABLE_KEY", "header.service_role.sig", "SUPABASE_PUBLISHABLE_KEY must be the public key"),
        ("PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL", "", "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL must be set"),
        ("PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL", WRITER_URL, "portfolio_embeddings_reader role"),
        (
            "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL",
            "postgresql://portfolio_embeddings_reader:reader-secret@db.example:6543/postgres",
            "port 5432",
        ),
        ("PORT", "", "PORT must be set"),
        ("PORT", "postgresql://user:secret@db.example/postgres", "PORT must be set"),
        ("PORT", "0", "PORT must be set"),
        ("TRUSTED_PROXIES", "", "TRUSTED_PROXIES must list the Render proxy"),
        ("TRUSTED_PROXIES", "*", "TRUSTED_PROXIES must list IP addresses"),
        ("TRUSTED_PROXIES", "0.0.0.0/0", "TRUSTED_PROXIES cannot trust every address"),
        ("TRUSTED_PROXIES", "::/0", "TRUSTED_PROXIES cannot trust every address"),
    )
    hidden = (READER_URL, WRITER_URL, "test-gemini-key", "sb_secret_test", "reader-secret", "writer-secret", "password")

    for name, value, expected in checks:
        apply_production_env(monkeypatch, **{name: value})
        with pytest.raises(ConfigurationError, match=expected) as caught:
            get_settings()
        message = str(caught.value)
        assert all(secret not in message for secret in hidden)
        assert "://" not in message
        if value:
            assert value not in message


def test_writer_url_is_not_required_to_serve_chat(monkeypatch) -> None:
    apply_production_env(monkeypatch, PORTFOLIO_EMBEDDINGS_DATABASE_URL=WRITER_URL)
    with_writer = get_settings()
    apply_production_env(monkeypatch, PORTFOLIO_EMBEDDINGS_DATABASE_URL="")
    without_writer = get_settings()

    assert with_writer.portfolio_embeddings_reader_database_url == READER_URL
    assert without_writer.portfolio_embeddings_database_url is None
    assert without_writer.portfolio_embeddings_reader_database_url == READER_URL
    options = uvicorn_options(without_writer)
    rendered = json.dumps(options)
    assert READER_URL not in rendered
    assert WRITER_URL not in rendered


def test_runtime_requirements_keep_pytest_out_of_production() -> None:
    requirements = (ROOT / "requirements.txt").read_text(encoding="utf-8")
    development = (ROOT / "requirements-dev.txt").read_text(encoding="utf-8")
    readme = (ROOT / "README.md").read_text(encoding="utf-8")

    assert "pytest" not in requirements
    assert "uvicorn" in requirements
    assert "-r requirements.txt" in development
    assert "pytest" in development
    assert "pip install -r requirements.txt" in readme
    assert "python -m app.serve" in readme
    assert "PORTFOLIO_EMBEDDINGS_DATABASE_URL" in readme
    assert "NEXT_PUBLIC_ASSISTANT_API_URL" in readme
