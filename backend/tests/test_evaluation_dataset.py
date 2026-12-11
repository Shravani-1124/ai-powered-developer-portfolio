import json
from pathlib import Path

from app.evaluation.dataset import (
    CASE_COUNT,
    CATEGORIES,
    DATASET_PATH,
    load_evaluation_dataset,
    published_source_text,
    validate_evaluation_dataset,
)
from app.scripts.validate_evaluation import main


def test_dataset_has_thirty_cases_grounded_in_published_content() -> None:
    dataset = load_evaluation_dataset()
    errors = validate_evaluation_dataset(dataset)

    assert errors == []
    assert len(dataset.cases) == CASE_COUNT
    assert dataset.version == 1
    counts = {category: 0 for category in CATEGORIES}
    for case in dataset.cases:
        counts[case.category] += 1
        if case.answerable:
            assert case.expected_facts
            assert case.expected_source_ids
        else:
            assert case.expected_facts == []
            assert case.expected_source_ids == []
            if case.category in {"unanswerable", "unsupported_claim"}:
                assert case.unsupported_claims
    assert counts["factual"] >= 4
    assert counts["semantic"] >= 4
    assert counts["project"] >= 4
    assert counts["experience"] >= 2
    assert counts["leadership"] >= 2
    assert counts["follow_up"] >= 3
    assert counts["unanswerable"] >= 3
    assert counts["out_of_scope"] >= 2
    assert counts["ambiguous"] >= 2
    assert counts["unsupported_claim"] >= 2
    assert main() == 0


def test_source_slices_stay_on_one_published_record() -> None:
    stocklens = published_source_text("project:stocklens")
    portfolio = published_source_text("project:developer-portfolio")

    assert "FastAPI" in stocklens
    assert "Next.js" not in stocklens
    assert "Next.js" in portfolio
    assert published_source_text("profile:site").count("Sai Shravani") >= 1
    assert published_source_text("profile:other") == ""
    assert published_source_text("missing:stocklens") == ""


def test_validation_rejects_invented_facts_and_unknown_sources(tmp_path: Path) -> None:
    dataset = load_evaluation_dataset()
    payload = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    payload["cases"][0]["expected_facts"] = ["Invented hometown"]
    payload["cases"][1]["expected_source_ids"] = ["project:not-a-project"]
    broken = tmp_path / "dataset.json"
    broken.write_text(json.dumps(payload), encoding="utf-8")

    errors = validate_evaluation_dataset(load_evaluation_dataset(broken))

    assert any("Invented hometown" in error for error in errors)
    assert any("unknown source project:not-a-project" in error for error in errors)


def test_validation_rejects_an_unanswerable_claim_that_exists(tmp_path: Path) -> None:
    payload = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    for case in payload["cases"]:
        if case["id"] == "unanswerable-cpi":
            case["unsupported_claims"] = ["Sai Shravani"]
    broken = tmp_path / "dataset.json"
    broken.write_text(json.dumps(payload), encoding="utf-8")

    errors = validate_evaluation_dataset(load_evaluation_dataset(broken))

    assert any("unsupported claim is present" in error for error in errors)


def test_production_chat_does_not_import_the_evaluation_dataset() -> None:
    root = Path(__file__).resolve().parents[1] / "app"
    production = (
        (root / "main.py").read_text(encoding="utf-8")
        + (root / "api" / "chat.py").read_text(encoding="utf-8")
        + (root / "services" / "chat.py").read_text(encoding="utf-8")
        + (root / "services" / "retrieval.py").read_text(encoding="utf-8")
        + (root / "services" / "llm.py").read_text(encoding="utf-8")
    )

    assert "app.evaluation" not in production
    assert "validate_evaluation" not in production
