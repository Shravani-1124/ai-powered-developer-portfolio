import math
from types import SimpleNamespace

import httpx
import pytest
from google.genai import errors

from app.config import get_settings
from app.services.documents import PortfolioDocument
from app.services.embeddings import (
    EMBEDDING_DIMENSIONS,
    RETRIEVAL_DOCUMENT,
    RETRIEVAL_QUERY,
    EmbeddingError,
    embed_documents,
    embed_query,
)


def _document(source_id: str, content: str, **metadata) -> PortfolioDocument:
    return PortfolioDocument(
        id=f"project:{source_id}",
        content=content,
        source_type="project",
        source_id=source_id,
        metadata={"source_type": "project", "source_id": source_id, "title": source_id, **metadata},
    )


def _raw_vector(marker: float, width: int = EMBEDDING_DIMENSIONS) -> list[float]:
    values = [0.0] * width
    if width:
        values[0] = marker
        if width > 1:
            values[1] = 1.0
    return values


class FakeModels:
    def __init__(self, rows=None, error=None, explicit: bool = False) -> None:
        self.rows = rows
        self.error = error
        self.explicit = explicit
        self.calls: list[dict] = []

    def embed_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        if self.explicit:
            return SimpleNamespace(embeddings=self.rows)
        texts = kwargs["contents"]
        return SimpleNamespace(
            embeddings=[SimpleNamespace(values=_raw_vector(float(index + 1))) for index, _text in enumerate(texts)]
        )


class FakeClient:
    def __init__(self, models: FakeModels) -> None:
        self.models = models


def test_valid_embedding_preserves_identity_and_requests_1536_document_vectors():
    document = _document("stocklens", "Title: StockLens")
    models = FakeModels()
    client = FakeClient(models)

    embedded = embed_documents([document], get_settings(), client=client)

    assert len(embedded) == 1
    assert embedded[0].id == "project:stocklens"
    assert embedded[0].content == "Title: StockLens"
    assert embedded[0].source_type == "project"
    assert embedded[0].source_id == "stocklens"
    assert embedded[0].metadata["title"] == "stocklens"
    assert len(embedded[0].embedding) == EMBEDDING_DIMENSIONS
    assert sum(value * value for value in embedded[0].embedding) == pytest.approx(1)
    assert embedded[0].embedding[0] / embedded[0].embedding[1] == pytest.approx(1)
    document.metadata["title"] = "Changed after embedding"
    assert embedded[0].metadata["title"] == "stocklens"
    call = models.calls[0]
    assert call["model"] == get_settings().gemini_embedding_model
    assert call["contents"] == ["Title: StockLens"]
    assert call["config"].task_type == RETRIEVAL_DOCUMENT
    assert call["config"].output_dimensionality == 1536


def test_batches_documents_and_keeps_input_order():
    documents = [_document(f"item-{index}", f"Document {index}") for index in range(5)]
    models = FakeModels()
    client = FakeClient(models)

    embedded = embed_documents(documents, get_settings(), client=client, batch_size=2)

    assert [len(call["contents"]) for call in models.calls] == [2, 2, 1]
    assert [call["contents"] for call in models.calls] == [
        ["Document 0", "Document 1"],
        ["Document 2", "Document 3"],
        ["Document 4"],
    ]
    assert [call["config"].task_type for call in models.calls] == [RETRIEVAL_DOCUMENT] * 3
    assert [item.id for item in embedded] == [document.id for document in documents]
    assert [item.embedding[0] / item.embedding[1] for item in embedded] == pytest.approx([1, 2, 1, 2, 1])
    assert all(len(item.embedding) == EMBEDDING_DIMENSIONS for item in embedded)
    assert embedded[3].metadata["source_id"] == "item-3"


def test_query_embedding_uses_the_retrieval_query_task():
    models = FakeModels()

    vector = embed_query("  What is StockLens? ", get_settings(), client=FakeClient(models))

    assert len(vector) == 1536
    assert math.isclose(sum(value * value for value in vector), 1)
    assert models.calls[0]["contents"] == ["What is StockLens?"]
    assert models.calls[0]["config"].task_type == RETRIEVAL_QUERY
    assert models.calls[0]["config"].output_dimensionality == 1536


def test_blank_documents_are_not_sent():
    models = FakeModels()
    client = FakeClient(models)
    documents = [
        _document("blank", "   \n"),
        _document("stocklens", "Title: StockLens"),
        _document("empty", ""),
    ]

    embedded = embed_documents(documents, get_settings(), client=client)

    assert [item.id for item in embedded] == ["project:stocklens"]
    assert models.calls[0]["contents"] == ["Title: StockLens"]
    assert embed_documents([_document("blank", " ")], get_settings(), client=client) == []
    assert len(models.calls) == 1


def test_api_error_hides_the_provider_message(caplog):
    error = httpx.TimeoutException("timed out calling generativelanguage.googleapis.com")
    client = FakeClient(FakeModels(error=error))
    secret = get_settings().gemini_api_key or ""

    with caplog.at_level("WARNING"):
        with pytest.raises(EmbeddingError) as raised:
            embed_documents([_document("stocklens", "Title: StockLens")], get_settings(), client=client)

    assert raised.value.args == ("embedding-request-failed",)
    assert "generativelanguage.googleapis.com" not in str(raised.value)
    assert "generativelanguage.googleapis.com" not in caplog.text
    if secret:
        assert secret not in str(raised.value)
        assert secret not in caplog.text
    assert "TimeoutException" in caplog.text


def test_rate_limit_is_a_short_code(caplog):
    error = errors.ClientError(429, {"error": {"message": "quota exceeded for gemini-test-should-not-leak", "status": "RESOURCE_EXHAUSTED"}})
    client = FakeClient(FakeModels(error=error))

    with caplog.at_level("WARNING"):
        with pytest.raises(EmbeddingError) as raised:
            embed_documents([_document("stocklens", "Title: StockLens")], get_settings(), client=client)

    assert raised.value.args == ("rate-limited",)
    assert "quota exceeded" not in str(raised.value)
    assert "quota exceeded" not in caplog.text
    assert "rate-limited" in caplog.text


def test_missing_api_key_is_a_short_code(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")

    with pytest.raises(EmbeddingError) as raised:
        embed_documents([_document("stocklens", "Title: StockLens")], get_settings())

    assert raised.value.args == ("missing-api-key",)


def test_wrong_vector_width_is_rejected():
    rows = [SimpleNamespace(values=_raw_vector(1, width=3))]
    client = FakeClient(FakeModels(rows=rows, explicit=True))

    with pytest.raises(EmbeddingError) as raised:
        embed_documents([_document("stocklens", "Title: StockLens")], get_settings(), client=client)

    assert raised.value.args == ("invalid-dimensions",)


@pytest.mark.parametrize(
    "rows",
    [
        None,
        [],
        [SimpleNamespace(values=_raw_vector(1))],
        [SimpleNamespace(values=[]), SimpleNamespace(values=_raw_vector(1))],
        [SimpleNamespace(values=[0.2, "nope"]), SimpleNamespace(values=_raw_vector(1))],
        [SimpleNamespace(values=None), SimpleNamespace(values=_raw_vector(1))],
    ],
)
def test_invalid_embedding_responses_are_rejected(rows):
    documents = [_document("one", "One"), _document("two", "Two")]
    client = FakeClient(FakeModels(rows=rows, explicit=True))

    with pytest.raises(EmbeddingError) as raised:
        embed_documents(documents, get_settings(), client=client)

    assert raised.value.args == ("invalid-response",)
