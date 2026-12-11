import os
from types import SimpleNamespace

import pytest

os.environ.setdefault("GEMINI_API_KEY", "gemini-test-should-not-leak")
os.environ.setdefault("GEMINI_CHAT_MODEL", "gemini-test-model")


class GeminiDouble:
    def __init__(self) -> None:
        self.content: str | None = "StockLens is a full-stack stock analysis platform."
        self.error: BaseException | None = None
        self.failures: list[BaseException] = []
        self.calls: list[dict] = []
        self.client_kwargs: dict | None = None
        self.constructed = 0
        self.usage_metadata = None
        self.stream_parts: list[str] | None = None
        self.stream_error: BaseException | None = None
        self.stream_error_after = 0

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        state = self

        class Models:
            def generate_content(self, **kwargs):
                state.calls.append(kwargs)
                if state.failures:
                    raise state.failures.pop(0)
                if state.error:
                    raise state.error
                if state.content == "NO_TEXT":
                    return SimpleNamespace(text=None, usage_metadata=state.usage_metadata)
                return SimpleNamespace(text=state.content, usage_metadata=state.usage_metadata)

            def generate_content_stream(self, **kwargs):
                state.calls.append(kwargs)
                if state.failures:
                    raise state.failures.pop(0)
                if state.stream_error is not None and state.stream_error_after <= 0:
                    raise state.stream_error
                if state.error is not None and state.stream_error is None:
                    raise state.error
                if state.stream_parts is not None:
                    parts = state.stream_parts
                elif state.content in (None, "NO_TEXT") or not state.content:
                    parts = []
                else:
                    split = max(1, len(state.content) // 2)
                    parts = [state.content[:split], state.content[split:]] if state.content[split:] else [state.content]
                for index, part in enumerate(parts):
                    if state.stream_error is not None and index >= state.stream_error_after:
                        raise state.stream_error
                    usage = state.usage_metadata if index == len(parts) - 1 else None
                    yield SimpleNamespace(text=part, usage_metadata=usage)

        class FakeClient:
            def __init__(self, **kwargs):
                state.constructed += 1
                state.client_kwargs = kwargs
                self.models = Models()

        monkeypatch.setattr("app.services.gemini_client.genai.Client", FakeClient)


@pytest.fixture
def gemini_double(monkeypatch: pytest.MonkeyPatch) -> GeminiDouble:
    double = GeminiDouble()
    double.install(monkeypatch)
    return double


@pytest.fixture(autouse=True)
def _keep_tests_off_the_network(gemini_double: GeminiDouble) -> GeminiDouble:
    """Every test gets the fake client, so a forgotten patch cannot call Gemini."""
    return gemini_double


@pytest.fixture(autouse=True)
def published_documents(monkeypatch: pytest.MonkeyPatch):
    """Chat tests see one retrieved record unless a test replaces retrieval."""
    from app.services.retrieval import RetrievedMatch

    matches = [
        RetrievedMatch(
            id="project:stocklens",
            content="Title: StockLens\nDescription: A full-stack stock analysis platform.",
            source_type="project",
            source_id="stocklens",
            metadata={"source_type": "project", "source_id": "stocklens", "title": "StockLens"},
            similarity=0.91,
        )
    ]
    monkeypatch.setattr("app.services.chat.retrieve_portfolio_matches", lambda question, settings: matches)
    return matches
