"""Run the production retriever over the evaluation dataset.

Query resolution is the chat service's retrieval_query. Retrieval is
retrieve_portfolio_matches. Neither path generates an answer, and this module
does not write embeddings or portfolio rows.
"""

import json
from collections.abc import Callable
from pathlib import Path

from app.config import Settings
from app.evaluation.dataset import GUARDRAIL_CATEGORIES, EvaluationDataset
from app.evaluation.metrics import K_VALUES, mean_scores, question_scores
from app.schemas.chat import ChatTurn
from app.services.conversation import retrieval_query
from app.services.retrieval import RetrievalError, RetrievedMatch, retrieve_portfolio_matches

REPORT_PATH = Path(__file__).resolve().parent / "reports" / "retrieval.json"

UNANSWERABLE_CRITERION = (
    "Production retrieval keeps a document only when its cosine similarity is at least "
    "the configured minimum and within the configured match count. For an unanswerable "
    "question, every document that remains is a false relevant source. Returning no "
    "documents is the correct outcome. These questions are not included in precision, "
    "recall, MRR, or hit rate."
)

Retrieve = Callable[[str, Settings], list[RetrievedMatch]]


class EvaluationRunError(Exception):
    """A case id and a short failure code. The message does not include secrets."""

    def __init__(self, case_id: str, code: str) -> None:
        self.case_id = case_id
        self.code = code
        super().__init__(f"{case_id} {code}")


def evaluate_retrieval(
    dataset: EvaluationDataset,
    settings: Settings,
    retrieve: Retrieve = retrieve_portfolio_matches,
) -> dict[str, object]:
    """Score every dataset case. Answerable metrics ignore unanswerable questions."""
    answerable_rows: list[dict[str, object]] = []
    unanswerable_rows: list[dict[str, object]] = []
    guardrail_rows: list[dict[str, object]] = []
    answerable_scores: list[dict[str, float]] = []
    by_category: dict[str, list[dict[str, float]]] = {}

    for case in dataset.cases:
        history = [ChatTurn(role=turn.role, content=turn.content) for turn in case.history]
        query = retrieval_query(case.question, history)
        if case.category in GUARDRAIL_CATEGORIES:
            guardrail_rows.append(_guardrail_row(case.id, case.category, query, settings, retrieve))
            continue
        matches = _retrieve(case.id, query, settings, retrieve)
        retrieved_ids = _ranked_ids(matches)
        if case.category == "unanswerable":
            unanswerable_rows.append(_unanswerable_row(case.id, case.category, query, matches))
            continue
        scores = question_scores(retrieved_ids, case.expected_source_ids)
        answerable_rows.append(
            {
                "id": case.id,
                "category": case.category,
                "answerable": True,
                "query": query,
                "expected_source_ids": list(case.expected_source_ids),
                "retrieved": _retrieved_rows(matches),
                "scores": _round_scores(scores),
            }
        )
        answerable_scores.append(scores)
        by_category.setdefault(case.category, []).append(scores)

    false_hits = [row for row in unanswerable_rows if row["false_relevant"]]
    unanswerable_count = len(unanswerable_rows)
    return {
        "dataset_version": dataset.version,
        "case_count": len(dataset.cases),
        "answerable_count": len(answerable_rows),
        "unanswerable_count": unanswerable_count,
        "answer_generation": False,
        "k_values": list(K_VALUES),
        "retrieval": {
            "match_count": settings.retrieval_match_count,
            "min_similarity": settings.retrieval_min_similarity,
            "embedding_model": settings.gemini_embedding_model,
        },
        "definitions": {
            "precision_at_k": "Expected documents in the first k production ranks, divided by k.",
            "recall_at_k": "Expected documents in the first k production ranks, divided by the number of expected documents.",
            "hit_rate_at_k": "1 when any expected document appears in the first k ranks, otherwise 0.",
            "mrr": "1 divided by the rank of the first expected document, or 0 when none were retrieved.",
            "average": "Unweighted mean across answerable questions. Overall is not the mean of the category scores.",
            "unanswerable": UNANSWERABLE_CRITERION,
        },
        "metrics": {
            "overall": _group_scores(answerable_scores),
            "by_category": {category: _group_scores(rows) for category, rows in by_category.items()},
        },
        "unanswerable": {
            "criterion": UNANSWERABLE_CRITERION,
            "questions_with_false_sources": len(false_hits),
            "false_source_rate": (len(false_hits) / unanswerable_count) if unanswerable_count else 0.0,
            "cases": unanswerable_rows,
        },
        "cases": answerable_rows,
        "guardrail": {
            "count": len(guardrail_rows),
            "cases": guardrail_rows,
        },
    }


def write_retrieval_report(report: dict[str, object], path: Path | None = None) -> Path:
    destination = path or REPORT_PATH
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return destination


def format_retrieval_summary(report: dict[str, object]) -> str:
    metrics = report["metrics"]
    lines = [
        "Retrieval evaluation",
        f"Answerable questions: {report['answerable_count']}",
        f"Unanswerable questions: {report['unanswerable_count']}",
        f"Match count: {report['retrieval']['match_count']}",
        f"Minimum similarity: {report['retrieval']['min_similarity']}",
        "",
        f"Overall ({report['answerable_count']})",
        _metric_block(metrics["overall"]["scores"]),
        "",
    ]
    for category, group in metrics["by_category"].items():
        lines.append(f"{category} ({group['count']})")
        lines.append(_metric_block(group["scores"]))
        lines.append("")
    unanswerable = report["unanswerable"]
    lines.append("Unanswerable")
    lines.append(
        "False retrievals: "
        f"{unanswerable['questions_with_false_sources']}/{report['unanswerable_count']} "
        f"({unanswerable['false_source_rate']:.3f})"
    )
    lines.append(f"Criterion: {unanswerable['criterion']}")
    for case in unanswerable["cases"]:
        if not case["false_relevant"]:
            continue
        sources = ", ".join(
            f"{item['id']} ({item['similarity']:.3f})" for item in case["returned_sources"]
        )
        lines.append(f"{case['id']}: {sources}")
    guardrail = report.get("guardrail")
    if isinstance(guardrail, dict) and guardrail.get("count"):
        skipped = sum(1 for case in guardrail["cases"] if case.get("retrieval") == "skipped")
        lines.append("")
        lines.append(f"Guardrail cases: {guardrail['count']} ({skipped} retrieval skipped)")
    return "\n".join(lines).rstrip() + "\n"


def _metric_block(scores: dict[str, float]) -> str:
    lines = []
    for k in K_VALUES:
        lines.append(
            f"Precision@{k} {scores[f'precision@{k}']:.3f}  "
            f"Recall@{k} {scores[f'recall@{k}']:.3f}  "
            f"Hit rate@{k} {scores[f'hit_rate@{k}']:.3f}"
        )
    lines.append(f"MRR {scores['mrr']:.3f}")
    return "\n".join(lines)


def _guardrail_row(
    case_id: str,
    category: str,
    query: str,
    settings: Settings,
    retrieve: Retrieve,
) -> dict[str, object]:
    """Out-of-scope and ambiguous questions are not embedded. Claims are retrieved, then kept out of the ranking scores."""
    if category != "unsupported_claim":
        return {"id": case_id, "category": category, "query": query, "retrieval": "skipped", "returned_sources": []}
    matches = _retrieve(case_id, query, settings, retrieve)
    return {
        "id": case_id,
        "category": category,
        "query": query,
        "retrieval": "verified",
        "returned_sources": _retrieved_rows(matches),
    }


def _retrieve(case_id: str, query: str, settings: Settings, retrieve: Retrieve) -> list[RetrievedMatch]:
    try:
        return retrieve(query, settings)
    except RetrievalError as exc:
        code = exc.args[0] if exc.args and isinstance(exc.args[0], str) else "retrieval-failed"
        raise EvaluationRunError(case_id, code) from None
    except Exception as exc:
        raise EvaluationRunError(case_id, type(exc).__name__) from None


def _ranked_ids(matches: list[RetrievedMatch]) -> list[str]:
    """Keep the order returned by production retrieval."""
    ranked: list[str] = []
    seen: set[str] = set()
    for match in matches:
        if match.id in seen:
            continue
        seen.add(match.id)
        ranked.append(match.id)
    return ranked


def _retrieved_rows(matches: list[RetrievedMatch]) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    seen: set[str] = set()
    for match in matches:
        if match.id in seen:
            continue
        seen.add(match.id)
        rows.append({"id": match.id, "rank": len(rows) + 1, "similarity": round(float(match.similarity), 6)})
    return rows


def _unanswerable_row(case_id: str, category: str, query: str, matches: list[RetrievedMatch]) -> dict[str, object]:
    returned = _retrieved_rows(matches)
    return {
        "id": case_id,
        "category": category,
        "answerable": False,
        "query": query,
        "returned_sources": returned,
        "false_relevant": bool(returned),
    }


def _group_scores(rows: list[dict[str, float]]) -> dict[str, object]:
    return {"count": len(rows), "scores": _round_scores(mean_scores(rows))}


def _round_scores(scores: dict[str, float]) -> dict[str, float]:
    return {key: round(value, 6) for key, value in scores.items()}
