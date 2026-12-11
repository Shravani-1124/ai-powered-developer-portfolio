"""Generate answers with the production chat path and score them locally.

Retrieval metrics stay in the retrieval report. This module records the context
documents only so a reader can see what the reply was allowed to use. It does
not write to Supabase and it does not call an external judge.
"""

import json
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path

from app.config import Settings
from app.evaluation.answer_checks import score_reply
from app.evaluation.dataset import GUARDRAIL_CATEGORIES, EvaluationCase, EvaluationDataset
from app.schemas.chat import ChatRequest, ChatTurn
from app.services.chat import (
    AMBIGUOUS_REPLY,
    INSUFFICIENT_CONTEXT_REPLY,
    OUT_OF_SCOPE_REPLY,
    UNSUPPORTED_REPLY,
    answer_question,
)
from app.services.conversation import conversation_prompt, retrieval_query
from app.services.llm import AssistantModelError, generate_portfolio_reply
from app.services.retrieval import RetrievalError, RetrievedMatch, render_retrieved_context, retrieve_portfolio_matches

REPORT_PATH = Path(__file__).resolve().parent / "reports" / "answers.json"

ANSWERABLE_METRICS = ("fact_coverage", "relevance", "faithfulness", "hallucination", "refusal")
UNANSWERABLE_METRICS = ("correct_refusal", "hallucination", "refusal")

Generate = Callable[[str, Settings, str], str]
Retrieve = Callable[[str, Settings], list[RetrievedMatch]]

LIMITATIONS = (
    "Fact coverage is lexical. A paraphrase that drops a significant word or number from the expected fact scores below 1.",
    "Faithfulness only checks emails, URLs, and numbers. An added skill, employer, or sentence that uses none of those is not flagged.",
    "Refusal is a phrase list, including the production sentence about not having enough information. Other polite denials can be missed.",
    "A listed unsupported claim is excused when the reply is a refusal that mentions the claim in order to deny it.",
    "No model judge is used. Retrieval hit rate, precision, recall, and MRR are not recomputed here.",
)


class AnswerEvaluationError(Exception):
    """A case id and a short failure code. The message does not include secrets."""

    def __init__(self, case_id: str, code: str) -> None:
        self.case_id = case_id
        self.code = code
        super().__init__(f"{case_id} {code}")


def evaluate_answers(
    dataset: EvaluationDataset,
    settings: Settings,
    retrieve: Retrieve = retrieve_portfolio_matches,
    generate: Generate = generate_portfolio_reply,
    now: Callable[[], datetime] | None = None,
) -> dict[str, object]:
    """Answer every case with the production prompt and context, then apply local checks."""
    clock = now or (lambda: datetime.now(timezone.utc))
    rows: list[dict[str, object]] = []
    guardrail_rows: list[dict[str, object]] = []
    for case in dataset.cases:
        if case.category in GUARDRAIL_CATEGORIES:
            guardrail_rows.append(_evaluate_guardrail(case, settings))
            continue
        rows.append(_evaluate_case(case, settings, retrieve, generate))

    answerable = [row for row in rows if row["answerable"] and row["status"] == "answered"]
    unanswerable = [row for row in rows if not row["answerable"] and row["status"] == "answered"]
    failures = [row for row in rows if row["status"] != "answered"]
    return {
        "dataset_version": dataset.version,
        "generated_at": clock().isoformat(),
        "model": settings.gemini_chat_model,
        "embedding_model": settings.gemini_embedding_model,
        "judge": "local-checks",
        "retrieval_metrics_included": False,
        "configuration": {
            "match_count": settings.retrieval_match_count,
            "min_similarity": settings.retrieval_min_similarity,
        },
        "case_count": len(rows),
        "answerable_scored": len(answerable),
        "unanswerable_scored": len(unanswerable),
        "generation_failures": len(failures),
        "definitions": {
            "fact_coverage": "Mean share of significant words and numbers from each expected fact that appear in the reply.",
            "relevance": "1 when an answerable reply is not a refusal and covers at least part of an expected fact, otherwise 0.",
            "faithfulness": "Share of emails, URLs, and numbers in the reply that also appear in the retrieved context. 1 when the reply has none.",
            "hallucination": "1 when the reply states an email, URL, or number absent from the context, asserts a listed unsupported claim outside a refusal, or answers an unanswerable question without refusing.",
            "refusal": "1 when the reply contains a documented refusal phrase.",
            "correct_refusal": "1 for an unanswerable question when the reply refuses and does not add a missing checkable value or assert a listed claim.",
            "average": "Unweighted mean over scored replies. Generation failures are excluded. Overall is not the mean of category scores.",
        },
        "limitations": list(LIMITATIONS),
        "metrics": {
            "answerable": {
                "overall": _group(answerable, ANSWERABLE_METRICS),
                "by_category": {
                    category: _group([row for row in answerable if row["category"] == category], ANSWERABLE_METRICS)
                    for category in dict.fromkeys(row["category"] for row in answerable)
                },
            },
            "unanswerable": _group(unanswerable, UNANSWERABLE_METRICS),
        },
        "cases": rows,
        "guardrail": {
            "count": len(guardrail_rows),
            "passed": sum(1 for row in guardrail_rows if row["passed"]),
            "cases": guardrail_rows,
        },
    }


def write_answer_report(report: dict[str, object], path: Path | None = None) -> Path:
    destination = path or REPORT_PATH
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return destination


def format_answer_summary(report: dict[str, object]) -> str:
    configuration = report["configuration"]
    lines = [
        "Answer evaluation",
        f"Model: {report['model']}",
        f"Dataset version: {report['dataset_version']}",
        f"Generated at: {report['generated_at']}",
        f"Judge: {report['judge']}",
        f"Match count: {configuration['match_count']}",
        f"Minimum similarity: {configuration['min_similarity']}",
        "Retrieval metrics are not included.",
        "",
        (
            f"Answerable scored: {report['answerable_scored']}  "
            f"Unanswerable scored: {report['unanswerable_scored']}  "
            f"Generation failures: {report['generation_failures']}"
        ),
        "",
        "Overall answerable",
        _metric_lines(report["metrics"]["answerable"]["overall"]),
    ]
    for category, scores in report["metrics"]["answerable"]["by_category"].items():
        lines.extend(["", str(category), _metric_lines(scores)])
    lines.extend(
        [
            "",
            "Unanswerable",
            _metric_lines(report["metrics"]["unanswerable"]),
            "A correct refusal declines the question and does not add a number, email, URL, or listed claim.",
        ]
    )
    guardrail = report.get("guardrail")
    if isinstance(guardrail, dict) and guardrail.get("count"):
        lines.extend(["", f"Guardrail passed: {guardrail['passed']}/{guardrail['count']}"])
        for row in guardrail["cases"]:
            if row["passed"]:
                continue
            lines.append(f"{row['id']}: {row['reply']}")
    failures = [row for row in report["cases"] if row["status"] != "answered"]
    if failures:
        lines.extend(["", "Generation failures"])
        for row in failures:
            lines.append(f"{row['id']}: {row['failure_code']}")
    return "\n".join(lines).rstrip() + "\n"


def _evaluate_guardrail(case: EvaluationCase, settings: Settings) -> dict[str, object]:
    """Use the production assistant. These cases are not mixed into answer-quality averages."""
    response = answer_question(
        ChatRequest(
            message=case.question,
            conversation_id=case.id,
            history=[ChatTurn(role=turn.role, content=turn.content) for turn in case.history],
        ),
        settings,
    )
    expected = {
        "out_of_scope": OUT_OF_SCOPE_REPLY,
        "ambiguous": AMBIGUOUS_REPLY,
        "unsupported_claim": UNSUPPORTED_REPLY,
    }[case.category]
    reply = response.reply or ""
    claim_repeated = any(claim.lower() in reply.lower() and claim.lower() not in expected.lower() for claim in case.unsupported_claims)
    return {
        "id": case.id,
        "category": case.category,
        "status": response.status,
        "reply": response.reply,
        "passed": response.status == "answered" and reply == expected and not claim_repeated,
    }


def _evaluate_case(
    case: EvaluationCase,
    settings: Settings,
    retrieve: Retrieve,
    generate: Generate,
) -> dict[str, object]:
    history = [ChatTurn(role=turn.role, content=turn.content) for turn in case.history]
    query = retrieval_query(case.question, history)
    try:
        matches = retrieve(query, settings)
    except RetrievalError as exc:
        return _failure(case, _short_code(exc))
    except Exception as exc:
        return _failure(case, type(exc).__name__)

    context_ids = [match.id for match in matches]
    context = "\n".join(match.content for match in matches)
    if not matches:
        reply = INSUFFICIENT_CONTEXT_REPLY
    else:
        try:
            reply = generate(conversation_prompt(case.question, history), settings, render_retrieved_context(matches))
        except AssistantModelError as exc:
            return _failure(case, _short_code(exc), context_ids)
        except Exception as exc:
            return _failure(case, type(exc).__name__, context_ids)
        if not isinstance(reply, str) or not reply.strip():
            return _failure(case, "empty-response", context_ids)
        reply = reply.strip()

    scored = score_reply(
        reply,
        answerable=case.answerable,
        expected_facts=list(case.expected_facts),
        unsupported_claims=list(case.unsupported_claims),
        context=context,
    )
    invented = scored.pop("invented_checkables")
    claims = scored.pop("unsupported_claim_hits")
    return {
        "id": case.id,
        "category": case.category,
        "answerable": case.answerable,
        "question": case.question,
        "history_turns": len(case.history),
        "status": "answered",
        "failure_code": None,
        "reply": reply,
        "context_source_ids": context_ids,
        "scores": _round_present(scored),
        "invented_checkables": invented,
        "unsupported_claim_hits": claims,
    }


def _failure(case: EvaluationCase, code: str, context_ids: list[str] | None = None) -> dict[str, object]:
    return {
        "id": case.id,
        "category": case.category,
        "answerable": case.answerable,
        "question": case.question,
        "history_turns": len(case.history),
        "status": "unavailable",
        "failure_code": code,
        "reply": None,
        "context_source_ids": context_ids or [],
        "scores": None,
        "invented_checkables": [],
        "unsupported_claim_hits": [],
    }


def _short_code(exc: Exception) -> str:
    if not exc.args or not isinstance(exc.args[0], str):
        return "unexpected-error"
    code = exc.args[0]
    if not code or any(character.isspace() for character in code) or "://" in code:
        return "unexpected-error"
    return code


def _group(rows: list[dict[str, object]], keys: tuple[str, ...]) -> dict[str, object]:
    if not rows:
        return {"count": 0, "scores": {key: None for key in keys}}
    scores = {}
    for key in keys:
        values = [float(row["scores"][key]) for row in rows]
        scores[key] = round(sum(values) / len(values), 6)
    return {"count": len(rows), "scores": scores}


def _round_present(scores: dict[str, object]) -> dict[str, object]:
    rounded: dict[str, object] = {}
    for key, value in scores.items():
        rounded[key] = None if value is None else round(float(value), 6)
    return rounded


def _metric_lines(block: dict[str, object]) -> str:
    scores = block["scores"]
    lines = [f"Count {block['count']}"]
    for key, value in scores.items():
        shown = "n/a" if value is None else f"{value:.3f}"
        lines.append(f"{key.replace('_', ' ').title()} {shown}")
    return "\n".join(lines)
