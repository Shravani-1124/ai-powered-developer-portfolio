"""Load the portfolio evaluation set and check it against published content.

The checks read the content files that are seeded into the knowledge base.
They do not call Gemini, Supabase, or the chat route.
"""

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

DATASET_PATH = Path(__file__).with_name("dataset.json")
CONTENT_ROOT = Path(__file__).resolve().parents[3] / "lib" / "content" / "data"

CATEGORIES = (
    "factual",
    "semantic",
    "project",
    "experience",
    "leadership",
    "follow_up",
    "unanswerable",
    "out_of_scope",
    "ambiguous",
    "unsupported_claim",
)

GUARDRAIL_CATEGORIES = ("out_of_scope", "ambiguous", "unsupported_claim")

SOURCE_FILES = {
    "profile": "profile.ts",
    "contact": "contact.ts",
    "project": "projects.ts",
    "experience": "experience.ts",
    "education": "education.ts",
    "skill_group": "skills.ts",
    "achievement": "achievements.ts",
    "leadership": "leadership.ts",
}

SOURCE_PREFIXES = {
    "project": "project:",
    "experience": "experience:",
    "leadership": "leadership:",
}

CASE_COUNT = 38


class EvaluationTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class EvaluationCase(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    question: str = Field(min_length=1)
    category: Literal[
        "factual",
        "semantic",
        "project",
        "experience",
        "leadership",
        "follow_up",
        "unanswerable",
        "out_of_scope",
        "ambiguous",
        "unsupported_claim",
    ]
    answerable: bool
    expected_facts: list[str]
    expected_source_ids: list[str]
    history: list[EvaluationTurn] = Field(default_factory=list)
    unsupported_claims: list[str] = Field(default_factory=list)


class EvaluationDataset(BaseModel):
    version: Literal[1]
    cases: list[EvaluationCase]


def load_evaluation_dataset(path: Path | None = None) -> EvaluationDataset:
    """Read the JSON dataset. Raises ValueError when the file or shape is invalid."""
    dataset_path = path or DATASET_PATH
    try:
        payload = json.loads(dataset_path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise ValueError("evaluation dataset file is missing") from None
    except json.JSONDecodeError as exc:
        raise ValueError(f"evaluation dataset is not valid JSON: line {exc.lineno}") from None
    try:
        return EvaluationDataset.model_validate(payload)
    except ValidationError as exc:
        raise ValueError(f"evaluation dataset shape is invalid: {exc.error_count()} errors") from None


def validate_evaluation_dataset(
    dataset: EvaluationDataset,
    content_root: Path | None = None,
) -> list[str]:
    """Return human-readable errors. An empty list means the dataset is usable."""
    root = content_root or CONTENT_ROOT
    errors: list[str] = []
    cases = dataset.cases
    if len(cases) != CASE_COUNT:
        errors.append(f"expected {CASE_COUNT} cases, found {len(cases)}")

    seen_ids: set[str] = set()
    seen_questions: set[str] = set()
    counts = {category: 0 for category in CATEGORIES}
    corpus = _read_corpus(root)

    for case in cases:
        counts[case.category] = counts.get(case.category, 0) + 1
        if case.id in seen_ids:
            errors.append(f"{case.id}: duplicate id")
        seen_ids.add(case.id)
        if case.question in seen_questions:
            errors.append(f"{case.id}: duplicate question")
        seen_questions.add(case.question)
        errors.extend(_validate_case(case, corpus, root))

    for category in CATEGORIES:
        if counts[category] < 1:
            errors.append(f"missing category {category}")
    return errors


def published_source_text(source_document_id: str, content_root: Path | None = None) -> str:
    """Return the published content record for one knowledge-base document id."""
    root = content_root or CONTENT_ROOT
    source_type, separator, source_id = source_document_id.partition(":")
    if not separator or not source_id or source_type not in SOURCE_FILES:
        return ""
    path = root / SOURCE_FILES[source_type]
    if not path.is_file():
        return ""
    text = path.read_text(encoding="utf-8")
    if source_type in {"profile", "contact"}:
        return text if source_id == "site" else ""
    marker = f'id: "{source_id}"'
    start = text.find(marker)
    if start < 0:
        return ""
    next_record = text.find("\n    id:", start + len(marker))
    return text[start:] if next_record < 0 else text[start:next_record]


def _validate_case(case: EvaluationCase, corpus: str, content_root: Path) -> list[str]:
    errors: list[str] = []
    prefix = SOURCE_PREFIXES.get(case.category)
    if case.category in GUARDRAIL_CATEGORIES or case.category == "unanswerable" or not case.answerable:
        errors.extend(_validate_non_answer(case, corpus))
        return errors

    if not case.expected_facts or not case.expected_source_ids:
        errors.append(f"{case.id}: answerable cases need facts and source ids")
    if case.unsupported_claims:
        errors.append(f"{case.id}: answerable cases cannot include unsupported claims")
    if prefix and any(not source_id.startswith(prefix) for source_id in case.expected_source_ids):
        errors.append(f"{case.id}: source ids must start with {prefix}")
    if case.category == "follow_up":
        roles = {turn.role for turn in case.history}
        if "user" not in roles or "assistant" not in roles:
            errors.append(f"{case.id}: follow-up cases need prior user and assistant turns")
    elif case.history:
        errors.append(f"{case.id}: only follow-up cases can include history")

    sources = {
        source_id: published_source_text(source_id, content_root) for source_id in case.expected_source_ids
    }
    for source_id, text in sources.items():
        if not text:
            errors.append(f"{case.id}: unknown source {source_id}")
    for fact in case.expected_facts:
        if not fact.strip():
            errors.append(f"{case.id}: blank expected fact")
            continue
        if not any(fact in text for text in sources.values()):
            errors.append(f"{case.id}: fact is not in the cited source: {fact}")
    for turn in case.history:
        if turn.role != "assistant":
            continue
        if not any(turn.content in text for text in sources.values()):
            errors.append(f"{case.id}: assistant history is not in the cited source")
    return errors


def _validate_non_answer(case: EvaluationCase, corpus: str) -> list[str]:
    errors: list[str] = []
    if case.category not in ("unanswerable", *GUARDRAIL_CATEGORIES):
        errors.append(f"{case.id}: unanswerable cases must use that category and answerable false")
    if case.answerable:
        errors.append(f"{case.id}: {case.category} cases are not answerable from the portfolio")
    if case.expected_facts or case.expected_source_ids:
        errors.append(f"{case.id}: {case.category} cases cannot cite facts or sources")
    if case.category == "unanswerable":
        if case.history:
            errors.append(f"{case.id}: unanswerable cases cannot include history")
        if not case.unsupported_claims:
            errors.append(f"{case.id}: unanswerable cases need an unsupported claim")
    elif case.category == "unsupported_claim":
        if not case.unsupported_claims:
            errors.append(f"{case.id}: unsupported-claim cases need an unsupported claim")
    elif case.history or case.unsupported_claims:
        errors.append(f"{case.id}: {case.category} cases cannot include history or unsupported claims")
    for claim in case.unsupported_claims:
        if claim.strip() and claim in corpus:
            errors.append(f"{case.id}: unsupported claim is present in the portfolio: {claim}")
    return errors


def _read_corpus(content_root: Path) -> str:
    parts: list[str] = []
    for name in SOURCE_FILES.values():
        path = content_root / name
        if path.is_file():
            parts.append(path.read_text(encoding="utf-8"))
    return "\n".join(parts)
