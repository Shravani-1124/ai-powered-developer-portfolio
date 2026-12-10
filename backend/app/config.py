import os
from dataclasses import dataclass
from pathlib import Path

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"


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
    openai_api_key: str | None
    openai_model: str
    cors_origins: tuple[str, ...]
    service_name: str = "portfolio-assistant"

    def __repr__(self) -> str:
        key_state = "set" if self.openai_api_key else "missing"
        return (
            f"Settings(service_name={self.service_name!r}, openai_model={self.openai_model!r}, "
            f"openai_api_key={key_state}, cors_origins={self.cors_origins!r})"
        )


def get_settings() -> Settings:
    load_env_file()
    key = os.environ.get("OPENAI_API_KEY", "").strip() or None
    model = os.environ.get("OPENAI_MODEL", "").strip() or "gpt-4o-mini"
    origins = tuple(
        origin.strip()
        for origin in os.environ.get("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if origin.strip()
    )
    return Settings(openai_api_key=key, openai_model=model, cors_origins=origins)
