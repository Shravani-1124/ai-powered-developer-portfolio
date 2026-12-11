"""Score generated answers for the 30-question evaluation dataset.

Run it from backend/:

    python -m app.scripts.evaluate_answers

The command calls the production retrieval and Gemini chat path for each question.
It does not write to Supabase. Answer checks are local; retrieval metrics are left
in the retrieval report.
"""

from app.config import get_settings
from app.evaluation.answer_eval import evaluate_answers, format_answer_summary, write_answer_report
from app.evaluation.dataset import load_evaluation_dataset


def main() -> int:
    try:
        dataset = load_evaluation_dataset()
    except ValueError as exc:
        print(f"answer evaluation failed: {exc}")
        return 1

    report = evaluate_answers(dataset, get_settings())
    destination = write_answer_report(report)
    print(format_answer_summary(report), end="")
    print(f"Wrote {destination.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
