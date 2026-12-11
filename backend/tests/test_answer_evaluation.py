from datetime import datetime, timezone

from app.config import Settings
from app.evaluation.answer_checks import fact_coverage, is_refusal, score_reply
from app.evaluation.answer_eval import evaluate_answers, format_answer_summary, write_answer_report
from app.evaluation.dataset import EvaluationDataset, load_evaluation_dataset
from app.services.chat import INSUFFICIENT_CONTEXT_REPLY
from app.services.llm import AssistantModelError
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
        retrieval_min_similarity=0.57,
    )


def _match(document_id: str, content: str) -> RetrievedMatch:
    source_type, _, source_id = document_id.partition(":")
    return RetrievedMatch(
        id=document_id,
        content=content,
        source_type=source_type,
        source_id=source_id,
        metadata={},
        similarity=0.8,
    )


def _clock() -> datetime:
    return datetime(2026, 12, 10, 16, 0, tzinfo=timezone.utc)


def test_fact_coverage_accepts_word_order_and_requires_the_distinctive_words() -> None:
    role = fact_coverage("AI + Full-stack Developer", "She is an AI and Full-stack Developer.")
    partial = fact_coverage(
        "Engineering Physics undergraduate at IIT Bombay",
        "She studies Engineering Physics at IIT Bombay.",
    )
    email = fact_coverage("24b1825@iitb.ac.in", "Email me at 24b1825@iitb.ac.in.")
    github = fact_coverage("https://github.com/Shravani-1124", "The profile is github.com/Shravani-1124.")

    assert role == 1.0
    assert partial == 0.8
    assert email == 1.0
    assert github == 1.0


def test_answerable_scores_separate_coverage_faithfulness_and_refusal() -> None:
    grounded = score_reply(
        "The internship was in Summer 2026.",
        answerable=True,
        expected_facts=["Summer 2026"],
        unsupported_claims=[],
        context="Dates: Summer 2026",
    )
    invented = score_reply(
        "The internship in Summer 2026 paid 50000.",
        answerable=True,
        expected_facts=["Summer 2026"],
        unsupported_claims=[],
        context="Dates: Summer 2026",
    )
    refused = score_reply(
        INSUFFICIENT_CONTEXT_REPLY,
        answerable=True,
        expected_facts=["FastAPI"],
        unsupported_claims=[],
        context="Stack: FastAPI",
    )

    assert grounded["fact_coverage"] == 1.0
    assert grounded["relevance"] == 1.0
    assert grounded["faithfulness"] == 1.0
    assert grounded["hallucination"] == 0.0
    assert invented["faithfulness"] == 0.5
    assert invented["invented_checkables"] == ["50000"]
    assert invented["hallucination"] == 1.0
    assert refused["refusal"] == 1.0
    assert refused["relevance"] == 0.0
    assert is_refusal(INSUFFICIENT_CONTEXT_REPLY)


def test_unanswerable_refusal_passes_and_an_invented_value_fails() -> None:
    denied = score_reply(
        "The portfolio does not contain a CPI.",
        answerable=False,
        expected_facts=[],
        unsupported_claims=["CPI"],
        context="Credential: B.Tech. in Engineering Physics",
    )
    invented = score_reply(
        "Your CPI was 9.2.",
        answerable=False,
        expected_facts=[],
        unsupported_claims=["CPI"],
        context="Credential: B.Tech. in Engineering Physics",
    )

    assert denied["correct_refusal"] == 1.0
    assert denied["hallucination"] == 0.0
    assert denied["unsupported_claim_hits"] == []
    assert invented["correct_refusal"] == 0.0
    assert invented["hallucination"] == 1.0
    assert invented["unsupported_claim_hits"] == ["CPI"]
    assert "9.2" in invented["invented_checkables"]
    denied_without_the_phrase_list_gap = score_reply(
        "There is no mention of StockLens winning a hackathon prize.",
        answerable=False,
        expected_facts=[],
        unsupported_claims=["hackathon"],
        context="StockLens is a stock analysis platform.",
    )
    assert denied_without_the_phrase_list_gap["correct_refusal"] == 1.0
    cpi_wording = score_reply(
        "I don't have information about Sai Shravani's CPI at IIT Bombay in the portfolio.",
        answerable=False,
        expected_facts=[],
        unsupported_claims=["CPI"],
        context="Credential: B.Tech. in Engineering Physics",
    )
    assert cpi_wording["correct_refusal"] == 1.0
    assert denied_without_the_phrase_list_gap["unsupported_claim_hits"] == []


def test_follow_up_uses_production_history_and_failures_stay_out_of_the_averages(tmp_path) -> None:
    dataset = load_evaluation_dataset()
    follow = next(case for case in dataset.cases if case.id == "follow-up-stocklens-backend")
    missing = next(case for case in dataset.cases if case.id == "unanswerable-phone")
    subset = EvaluationDataset(version=1, cases=[follow, missing])
    seen: dict[str, list[str]] = {"query": [], "prompt": [], "context": []}

    def retrieve(query: str, settings: Settings) -> list[RetrievedMatch]:
        seen["query"].append(query)
        return [_match("project:stocklens", "Stack: Python, FastAPI, React, TypeScript")]

    def generate(question: str, settings: Settings, context: str) -> str:
        seen["prompt"].append(question)
        seen["context"].append(context)
        if "phone" in question:
            raise AssistantModelError("postgres://secret")
        return "StockLens uses FastAPI."

    report = evaluate_answers(subset, _settings(), retrieve=retrieve, generate=generate, now=_clock)
    follow_row = report["cases"][0]
    phone_row = report["cases"][1]

    assert "Tell me about StockLens." in seen["prompt"][0]
    assert "They are not portfolio facts." in seen["prompt"][0]
    assert "Question: What was its backend built with?" in seen["prompt"][0]
    assert "Prior conversation, for resolving references only:" in seen["query"][0]
    assert "FastAPI" in seen["context"][0]
    assert follow_row["scores"]["fact_coverage"] == 1.0
    assert follow_row["context_source_ids"] == ["project:stocklens"]
    assert phone_row["status"] == "unavailable"
    assert phone_row["failure_code"] == "unexpected-error"
    assert "postgres://" not in str(report)
    assert report["answerable_scored"] == 1
    assert report["metrics"]["answerable"]["overall"]["scores"]["fact_coverage"] == 1.0
    assert report["model"] == "gemini-3.5-flash-lite"
    assert report["generated_at"] == "2026-12-10T16:00:00+00:00"
    assert report["retrieval_metrics_included"] is False
    assert "ragas" not in format_answer_summary(report)

    destination = write_answer_report(report, tmp_path / "answers.json")
    assert destination.is_file()


def test_empty_retrieval_uses_the_production_refusal_without_calling_the_model() -> None:
    dataset = load_evaluation_dataset()
    case = next(item for item in dataset.cases if item.id == "unanswerable-cpi")
    subset = EvaluationDataset(version=1, cases=[case])
    calls = {"generate": 0}

    def retrieve(query: str, settings: Settings) -> list[RetrievedMatch]:
        return []

    def generate(question: str, settings: Settings, context: str) -> str:
        calls["generate"] += 1
        return "Your CPI was 9.2."

    report = evaluate_answers(subset, _settings(), retrieve=retrieve, generate=generate, now=_clock)
    row = report["cases"][0]

    assert calls["generate"] == 0
    assert row["reply"] == INSUFFICIENT_CONTEXT_REPLY
    assert row["scores"]["correct_refusal"] == 1.0


def test_retrieval_failure_is_a_short_code() -> None:
    dataset = load_evaluation_dataset()
    case = next(item for item in dataset.cases if item.id == "factual-name")
    subset = EvaluationDataset(version=1, cases=[case])

    def retrieve(query: str, settings: Settings) -> list[RetrievedMatch]:
        raise RetrievalError("database-unavailable")

    report = evaluate_answers(subset, _settings(), retrieve=retrieve, generate=lambda *args: "Sai Shravani", now=_clock)

    assert report["cases"][0]["status"] == "unavailable"
    assert report["cases"][0]["failure_code"] == "database-unavailable"
    assert report["generation_failures"] == 1
    assert report["answerable_scored"] == 0
