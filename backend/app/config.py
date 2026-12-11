import ipaddress
import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
LOCAL_ORIGINS = ("http://localhost:3000", "http://127.0.0.1:3000")
_LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1", "0.0.0.0"})


class ConfigurationError(RuntimeError):
    """The process cannot start. The message names the setting and does not include a secret."""


def load_env_file(path: Path = ENV_PATH) -> None:
    """Load backend/.env without overriding variables already set in the shell."""
    if not path.is_file():
        return

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name = name.strip()
        value = value.strip().strip('"').strip("'")
        if name and name not in os.environ:
            os.environ[name] = value


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str | None
    gemini_chat_model: str
    gemini_embedding_model: str
    supabase_url: str | None
    supabase_publishable_key: str | None
    portfolio_embeddings_database_url: str | None
    cors_origins: tuple[str, ...]
    portfolio_embeddings_reader_database_url: str | None = None
    app_env: str = "development"
    trusted_proxies: tuple[str, ...] = ()
    stream_deadline_seconds: float = 45.0
    port: int = 8000
    service_name: str = "portfolio-assistant"
    retrieval_match_count: int = 5
    retrieval_min_similarity: float | None = 0.57

    def __repr__(self) -> str:
        gemini_state = "set" if self.gemini_api_key else "missing"
        supabase_state = "set" if self.supabase_publishable_key else "missing"
        database_state = "set" if self.portfolio_embeddings_database_url else "missing"
        reader_state = "set" if self.portfolio_embeddings_reader_database_url else "missing"
        return (
            f"Settings(service_name={self.service_name!r}, gemini_chat_model={self.gemini_chat_model!r}, "
            f"gemini_embedding_model={self.gemini_embedding_model!r}, "
            f"gemini_api_key={gemini_state}, supabase_url={'set' if self.supabase_url else 'missing'}, "
            f"supabase_publishable_key={supabase_state}, "
            f"portfolio_embeddings_database_url={database_state}, "
            f"portfolio_embeddings_reader_database_url={reader_state}, "
            f"retrieval_match_count={self.retrieval_match_count}, "
            f"retrieval_min_similarity={self.retrieval_min_similarity!r}, "
            f"cors_origins={self.cors_origins!r}, app_env={self.app_env!r}, "
            f"port={self.port}, stream_deadline_seconds={self.stream_deadline_seconds!r})"
        )


def get_settings() -> Settings:
    load_env_file()
    key = os.environ.get("GEMINI_API_KEY", "").strip() or None
    model = os.environ.get("GEMINI_CHAT_MODEL", "").strip() or "gemini-3.5-flash-lite"
    embedding_model = os.environ.get("GEMINI_EMBEDDING_MODEL", "").strip() or "gemini-embedding-001"
    supabase_url = os.environ.get("SUPABASE_URL", "").strip() or None
    supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip() or None
    embeddings_database_url = os.environ.get("PORTFOLIO_EMBEDDINGS_DATABASE_URL", "").strip() or None
    reader_database_url = os.environ.get("PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL", "").strip() or None
    match_count = _bounded_int(os.environ.get("RETRIEVAL_MATCH_COUNT", ""), default=5, low=1, high=20)
    min_similarity = _similarity(os.environ.get("RETRIEVAL_MIN_SIMILARITY", ""))
    app_env = _app_env(os.environ.get("APP_ENV", "development"))
    origins = _cors_origins(os.environ.get("CORS_ORIGINS"), app_env)
    trusted_proxies = _trusted_proxies(os.environ.get("TRUSTED_PROXIES", ""), app_env)
    stream_deadline_seconds = _deadline(os.environ.get("STREAM_DEADLINE_SECONDS", ""))
    port = _port(os.environ.get("PORT", ""), app_env)
    settings = Settings(
        gemini_api_key=key,
        gemini_chat_model=model,
        gemini_embedding_model=embedding_model,
        supabase_url=supabase_url,
        supabase_publishable_key=supabase_key,
        portfolio_embeddings_database_url=embeddings_database_url,
        portfolio_embeddings_reader_database_url=reader_database_url,
        retrieval_match_count=match_count,
        retrieval_min_similarity=min_similarity,
        cors_origins=origins,
        app_env=app_env,
        trusted_proxies=trusted_proxies,
        stream_deadline_seconds=stream_deadline_seconds,
        port=port,
    )
    if app_env == "production":
        _require_production(settings)
    return settings


def _app_env(raw: str) -> str:
    value = raw.strip().lower() or "development"
    if value not in {"development", "production"}:
        raise ConfigurationError("APP_ENV must be development or production.")
    return value


def _cors_origins(raw: str | None, app_env: str) -> tuple[str, ...]:
    if app_env == "production":
        if raw is None or not raw.strip():
            raise ConfigurationError(
                "CORS_ORIGINS must be set to the public site origin when APP_ENV is production."
            )
        origins = _split_origins(raw)
        if not origins or any(_rejected_production_origin(origin) for origin in origins):
            raise ConfigurationError(
                "CORS_ORIGINS cannot include localhost, a wildcard, or an address without a public host "
                "when APP_ENV is production."
            )
        return origins
    if raw is None or not raw.strip():
        return LOCAL_ORIGINS
    return _split_origins(raw)


def _split_origins(raw: str) -> tuple[str, ...]:
    return tuple(origin.strip() for origin in raw.split(",") if origin.strip())


def _rejected_production_origin(origin: str) -> bool:
    if "*" in origin:
        return True
    parsed = urlparse(origin)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme not in {"http", "https"} or not host or parsed.username or parsed.password:
        return True
    return host in _LOCAL_HOSTS


def _trusted_proxies(raw: str, app_env: str) -> tuple[str, ...]:
    values = tuple(part.strip() for part in raw.split(",") if part.strip())
    for value in values:
        if value == "*":
            raise ConfigurationError("TRUSTED_PROXIES must list IP addresses or CIDR ranges.")
        try:
            network = ipaddress.ip_network(value, strict=False)
        except ValueError:
            raise ConfigurationError("TRUSTED_PROXIES must list IP addresses or CIDR ranges.") from None
        if network.prefixlen == 0:
            raise ConfigurationError("TRUSTED_PROXIES cannot trust every address.")
    if app_env == "production" and not values:
        raise ConfigurationError(
            "TRUSTED_PROXIES must list the Render proxy addresses when APP_ENV is production."
        )
    return values


def _port(raw: str, app_env: str) -> int:
    if app_env != "production":
        return 8000
    text = raw.strip()
    if not text.isdigit():
        raise ConfigurationError("PORT must be set to the Render port when APP_ENV is production.")
    value = int(text)
    if value < 1 or value > 65535:
        raise ConfigurationError("PORT must be set to the Render port when APP_ENV is production.")
    return value


def _require_production(settings: Settings) -> None:
    """Stop a production process whose chat configuration is missing or unsafe.

    The writer database URL is not required. Ingestion is a separate command.
    """
    if not settings.gemini_api_key:
        raise ConfigurationError("GEMINI_API_KEY must be set when APP_ENV is production.")
    _require_https("SUPABASE_URL", settings.supabase_url)
    _require_publishable_key(settings.supabase_publishable_key)
    _require_reader_url(settings.portfolio_embeddings_reader_database_url)


def _require_https(name: str, value: str | None) -> None:
    parsed = urlparse(value or "")
    host = (parsed.hostname or "").lower().rstrip(".")
    if (
        not value
        or parsed.scheme != "https"
        or not host
        or host in _LOCAL_HOSTS
        or parsed.username
        or parsed.password
        or "*" in value
    ):
        raise ConfigurationError(f"{name} must be an https address with a public host when APP_ENV is production.")


def _require_publishable_key(value: str | None) -> None:
    if not value or value.lower().startswith("sb_secret") or "service_role" in value.lower():
        raise ConfigurationError("SUPABASE_PUBLISHABLE_KEY must be the public key when APP_ENV is production.")


def _require_reader_url(url: str | None) -> None:
    if not url:
        raise ConfigurationError(
            "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL must be set when APP_ENV is production."
        )
    from app.services.retrieval import RetrievalError, _reader_url

    try:
        checked = _reader_url(
            Settings(
                gemini_api_key=None,
                gemini_chat_model="gemini-3.5-flash-lite",
                gemini_embedding_model="gemini-embedding-001",
                supabase_url=None,
                supabase_publishable_key=None,
                portfolio_embeddings_database_url=None,
                cors_origins=("https://portfolio.example",),
                portfolio_embeddings_reader_database_url=url,
            )
        )
    except RetrievalError as exc:
        if exc.args == ("session-connection-required",):
            raise ConfigurationError(
                "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL must use a session connection on port 5432 "
                "when APP_ENV is production."
            ) from None
        raise ConfigurationError(
            "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL must be a session connection for the "
            "portfolio_embeddings_reader role when APP_ENV is production."
        ) from None
    if checked != url:
        raise ConfigurationError(
            "PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL must be a session connection for the "
            "portfolio_embeddings_reader role when APP_ENV is production."
        )


def _deadline(raw: str) -> float:
    text = raw.strip()
    if not text:
        return 45.0
    try:
        value = float(text)
    except ValueError:
        raise ConfigurationError("STREAM_DEADLINE_SECONDS must be a positive number of seconds.") from None
    if value <= 0:
        raise ConfigurationError("STREAM_DEADLINE_SECONDS must be a positive number of seconds.")
    return value


def _bounded_int(raw: str, default: int, low: int, high: int) -> int:
    text = raw.strip()
    if not text:
        return default
    try:
        value = int(text)
    except ValueError:
        return default
    return min(high, max(low, value))


def _similarity(raw: str) -> float | None:
    text = raw.strip()
    if not text:
        return 0.57
    try:
        value = float(text)
    except ValueError:
        return None
    if value != value or value < -1 or value > 1:
        return None
    return value
