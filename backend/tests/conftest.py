import os
from types import SimpleNamespace

import pytest

os.environ.setdefault("OPENAI_API_KEY", "sk-test-should-not-leak")
os.environ.setdefault("OPENAI_MODEL", "gpt-test-model")


class OpenAIDouble:
    def __init__(self) -> None:
        self.content: str | None = "StockLens is a full-stack stock analysis platform."
        self.error: BaseException | None = None
        self.calls: list[dict] = []
        self.client_kwargs: dict | None = None
        self.constructed = 0

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        state = self

        class Completions:
            def create(self, **kwargs):
                state.calls.append(kwargs)
                if state.error:
                    raise state.error
                if state.content == "NO_CHOICES":
                    return SimpleNamespace(choices=[])
                return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=state.content))])

        class FakeOpenAI:
            def __init__(self, **kwargs):
                state.constructed += 1
                state.client_kwargs = kwargs
                self.chat = SimpleNamespace(completions=Completions())

        monkeypatch.setattr("app.services.llm.OpenAI", FakeOpenAI)


@pytest.fixture
def openai_double(monkeypatch: pytest.MonkeyPatch) -> OpenAIDouble:
    double = OpenAIDouble()
    double.install(monkeypatch)
    return double


@pytest.fixture(autouse=True)
def _keep_tests_off_the_network(openai_double: OpenAIDouble) -> OpenAIDouble:
    """Every test gets the fake client, so a forgotten patch cannot call OpenAI."""
    return openai_double
