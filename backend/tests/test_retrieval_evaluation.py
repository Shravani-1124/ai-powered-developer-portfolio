from pathlib import Path

from app.config import Settings
from app.evaluation.dataset import EvaluationDataset, load_evaluation_dataset
from app.evaluation.metrics import hit_at_k, mean_scores, precision_at_k, question_scores, recall_at_k, reciprocal_rank
from app.evaluation.retrieval_eval import evaluate_retrieval, format_retrieval_summary, write_retrieval_report
from app.services.retrieval import RetrievalError, RetrievedMatch


def _settings() -> Settings:
    return Settings(
        gemini_api_key=None,
        gemini_chat_model="gemini-3.5-flash-lite",
        gemini_embedding_model="gemini-embedding-001",
        supabase_url=None,
        supabase_publishable_key=None,
        portfolio_embeddings_database_url=None,
        cors_origins=(),
        retrieval_match_count=5,
        retrieval_min_similarity=0.5,
    )


def _match(document_id: str, similarity: float) -> RetrievedMatch:
    source_type, _, source_id = document_id.partition(":")
    return RetrievedMatch(
        id=document_id,
        content="record",
        source_type=source_type,
        source_id=source_id,
        metadata={},
        similarity=similarity,
    )


def test_metrics_use_rank_and_a_fixed_precision_denominator() -> None:
    retrieved = ["other:a", "project:stocklens", "project:equity-classification"]
    expected = {"project:stocklens", "project:equity-classification"}

    assert precision_at_k(retrieved, expected, 1) == 0.0
    assert precision_at_k(retrieved, expected, 3) == 2 / 3
    assert precision_at_k(["project:stocklens"], {"project:stocklens"}, 5) == 1 / 5
    assert recall_at_k(retrieved, expected, 1) == 0.0
    assert recall_at_k(retrieved, expected, 3) == 1.0
    assert hit_at_k(retrieved, expected, 1) == 0.0
    assert hit_at_k(retrieved, expected, 3) == 1.0
    assert reciprocal_rank(retrieved, expected) == 0.5
    assert reciprocal_rank(["other:a"], expected) == 0.0
    assert question_scores([], ["project:stocklens"])["mrr"] == 0.0

    averaged = mean_scores(
        [
            question_scores(["project:stocklens"], ["project:stocklens"]),
            question_scores(["other:a"], ["project:stocklens"]),
        ]
    )
    assert averaged["mrr"] == 0.5
    assert averaged["hit_rate@1"] == 0.5


def test_runner_keeps_production_rank_order() -> None:
    dataset = EvaluationDataset.model_validate(
        {
            "version": 1,
            "cases": [
                {
                    "id": "ranked",
                    "question": "What is StockLens?",
                    "category": "project",
                    "answerable": True,
                    "expected_facts": ["FastAPI"],
                    "expected_source_ids": ["project:stocklens"],
                    "history": [],
                    "unsupported_claims": [],
                }
            ],
        }
    )

    def retrieve(question: str, settings: Settings) -> list[RetrievedMatch]:
        assert question == "What is StockLens?"
        return [_match("other:first", 0.2), _match("project:stocklens", 0.99), _match("other:first", 0.1)]

    report = evaluate_retrieval(dataset, _settings(), retrieve)
    case = report["cases"][0]
    assert [item["id"] for item in case["retrieved"]] == ["other:first", "project:stocklens"]
    assert case["scores"]["mrr"] == 0.5
    assert case["scores"]["precision@1"] == 0.0
    assert report["metrics"]["overall"]["scores"]["hit_rate@3"] == 1.0


def test_follow_up_cases_retrieve_with_production_history_resolution() -> None:
    dataset = load_evaluation_dataset()
    queries: list[str] = []

    def retrieve(question: str, settings: Settings) -> list[RetrievedMatch]:
        queries.append(question)
        if "What was its backend built with?" in question:
            return [_match("project:stocklens", 0.8)]
        return []

    report = evaluate_retrieval(dataset, _settings(), retrieve)
    backend = next(case for case in report["cases"] if case["id"] == "follow-up-stocklens-backend")

    assert "Prior conversation, for resolving references only:" in backend["query"]
    assert "Tell me about StockLens." in backend["query"]
    assert backend["query"].endswith("Question: What was its backend built with?")
    assert backend["scores"]["hit_rate@1"] == 1.0
    factual = next(query for query in queries if query == "What is your name?")
    assert factual == "What is your name?"
    assert report["answer_generation"] is False


def test_unanswerable_hits_are_separate_from_ranking_metrics() -> None:
    dataset = load_evaluation_dataset()

    def retrieve(question: str, settings: Settings) -> list[RetrievedMatch]:
        if question == "What was your CPI at IIT Bombay?":
            return [_match("education:iit-bombay", 0.61)]
        if question == "What is your name?":
            return [_match("profile:site", 0.9)]
        return []

    report = evaluate_retrieval(dataset, _settings(), retrieve)
    unanswerable = report["unanswerable"]

    assert unanswerable["questions_with_false_sources"] == 1
    assert unanswerable["false_source_rate"] == 1 / 3
    flagged = next(case for case in unanswerable["cases"] if case["false_relevant"])
    assert flagged["id"] == "unanswerable-cpi"
    assert flagged["returned_sources"][0]["id"] == "education:iit-bombay"
    assert report["metrics"]["overall"]["count"] == 27
    assert "unanswerable" not in report["metrics"]["by_category"]
    summary = format_retrieval_summary(report)
    assert "False retrievals: 1/3" in summary
    assert "unanswerable-cpi: education:iit-bombay (0.610)" in summary
    assert "Precision@1" in summary


def test_report_writer_and_retrieval_failure_stay_free_of_secrets(tmp_path: Path) -> None:
    dataset = EvaluationDataset.model_validate(
        {
            "version": 1,
            "cases": [
                {
                    "id": "broken",
                    "question": "What is your name?",
                    "category": "factual",
                    "answerable": True,
                    "expected_facts": ["Sai Shravani"],
                    "expected_source_ids": ["profile:site"],
                    "history": [],
                    "unsupported_claims": [],
                }
            ],
        }
    )

    def retrieve(question: str, settings: Settings) -> list[RetrievedMatch]:
        raise RetrievalError("database-unavailable")

    try:
        evaluate_retrieval(dataset, _settings(), retrieve)
    except Exception as exc:
        assert str(exc) == "broken database-unavailable"
        assert "postgres://" not in str(exc)
    else:
        raise AssertionError("retrieval failure was not reported")

    report = {"answerable_count": 0, "note": "local"}
    destination = write_retrieval_report(report, tmp_path / "reports" / "retrieval.json")
    assert destination.read_text(encoding="utf-8").startswith("{")

    source = Path(__file__).resolve().parents[1].joinpath("app/evaluation/retrieval_eval.py").read_text(encoding="utf-8")
    assert "generate_portfolio_reply" not in source
    assert "embed_documents" not in source
