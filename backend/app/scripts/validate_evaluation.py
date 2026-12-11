"""Check the portfolio evaluation dataset against the published content files.

Run it from backend/:

    python -m app.scripts.validate_evaluation

This command does not call the chatbot, Gemini, or Supabase.
"""

from app.evaluation.dataset import load_evaluation_dataset, validate_evaluation_dataset


def main() -> int:
    try:
        dataset = load_evaluation_dataset()
    except ValueError as exc:
        print(f"evaluation dataset: {exc}")
        return 1

    errors = validate_evaluation_dataset(dataset)
    if errors:
        for error in errors:
            print(f"evaluation dataset: {error}")
        return 1

    print(f"evaluation dataset: {len(dataset.cases)} cases valid")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
