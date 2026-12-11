"""Score retrieval for the 30-question evaluation dataset.

Run it from backend/:

    python -m app.scripts.evaluate_retrieval

The command embeds each resolved question and reads the closest stored documents.
It does not generate answers and it does not write to Supabase.
"""

from app.config import get_settings
from app.evaluation.dataset import load_evaluation_dataset
from app.evaluation.retrieval_eval import (
    EvaluationRunError,
    evaluate_retrieval,
    format_retrieval_summary,
    write_retrieval_report,
)


def main() -> int:
    try:
        dataset = load_evaluation_dataset()
    except ValueError as exc:
        print(f"retrieval evaluation failed: {exc}")
        return 1

    try:
        report = evaluate_retrieval(dataset, get_settings())
    except EvaluationRunError as exc:
        print(f"retrieval evaluation failed: {exc.code} case={exc.case_id}")
        return 1

    destination = write_retrieval_report(report)
    print(format_retrieval_summary(report), end="")
    print(f"Wrote {destination.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
