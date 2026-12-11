"""Turn published portfolio rows into text documents for the assistant.

`embeddings.py` can turn these documents into vectors. This module does not call Gemini.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class PortfolioDocument:
    id: str
    content: str
    source_type: str
    source_id: str
    metadata: dict[str, str | int | bool] = field(default_factory=dict)


def normalize_whitespace(value: str) -> str:
    """Collapse runs of whitespace and drop blank lines."""
    lines: list[str] = []
    for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        collapsed = " ".join(line.split())
        if collapsed:
            lines.append(collapsed)
    return "\n".join(lines)


def prepare_documents(documents: list[PortfolioDocument]) -> list[PortfolioDocument]:
    """Normalize text, drop empty documents, and keep the first copy of each id."""
    prepared: list[PortfolioDocument] = []
    seen: set[str] = set()

    for document in documents:
        source_type = document.source_type.strip()
        source_id = document.source_id.strip()
        content = normalize_whitespace(document.content)
        if not source_type or not source_id or not content:
            continue

        document_id = f"{source_type}:{source_id}"
        if document_id in seen:
            continue
        seen.add(document_id)

        metadata = dict(document.metadata)
        metadata["source_type"] = source_type
        metadata["source_id"] = source_id
        prepared.append(
            PortfolioDocument(
                id=document_id,
                content=content,
                source_type=source_type,
                source_id=source_id,
                metadata=metadata,
            )
        )

    return prepared


def render_context(documents: list[PortfolioDocument]) -> str:
    blocks = [f"Source: {document.source_type} {document.source_id}\n{document.content}" for document in documents]
    return "\n\n".join(blocks)


def documents_from_bundle(bundle: dict[str, object]) -> list[PortfolioDocument]:
    documents: list[PortfolioDocument] = []
    profile = bundle.get("profile")
    if isinstance(profile, dict):
        _append(documents, _profile_document(profile))

    contact = bundle.get("contact")
    if isinstance(contact, dict):
        _append(documents, _contact_document(contact))

    for row in _rows(bundle.get("projects")):
        _append(documents, _project_document(row))
    for row in _rows(bundle.get("experience")):
        _append(documents, _experience_document(row))
    for row in _rows(bundle.get("education")):
        _append(documents, _education_document(row))
    for row in _rows(bundle.get("skill_groups")):
        _append(documents, _skill_document(row))
    for row in _rows(bundle.get("achievements")):
        _append(documents, _achievement_document(row))
    for row in _rows(bundle.get("leadership")):
        _append(documents, _leadership_document(row))

    return documents


def _rows(value: object) -> list[dict[str, object]]:
    if not isinstance(value, list):
        return []
    return [row for row in value if isinstance(row, dict)]


def _append(documents: list[PortfolioDocument], document: PortfolioDocument | None) -> None:
    if document is not None:
        documents.append(document)


def _inline(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    collapsed = " ".join(value.split())
    return collapsed or None


def _items(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in (_inline(entry) for entry in value) if item]


def _source_id(row: dict[str, object]) -> str | None:
    return _inline(row.get("id"))


def _published(row: dict[str, object]) -> bool:
    return row.get("status") == "published"


def _integer(value: object) -> int | None:
    if type(value) is int:
        return value
    return None


def _add_text(lines: list[str], label: str, value: object) -> None:
    text = _inline(value)
    if text:
        lines.append(f"{label}: {text}")


def _add_items(lines: list[str], label: str, value: object) -> None:
    items = _items(value)
    if not items:
        return
    lines.append(f"{label}:")
    lines.extend(f"- {item}" for item in items)


def _add_images(lines: list[str], value: object) -> None:
    if not isinstance(value, list):
        return
    for image in value:
        if not isinstance(image, dict):
            continue
        alt = _inline(image.get("alt"))
        src = _inline(image.get("src"))
        if alt and src:
            lines.append(f"Image: {alt} ({src})")
        elif alt:
            lines.append(f"Image: {alt}")
        elif src:
            lines.append(f"Image: {src}")


def _document(
    source_type: str,
    source_id: str,
    lines: list[str],
    metadata: dict[str, str | int | bool],
) -> PortfolioDocument | None:
    content = "\n".join(lines)
    if not normalize_whitespace(content):
        return None
    metadata = {"source_type": source_type, "source_id": source_id, **metadata}
    return PortfolioDocument(
        id=f"{source_type}:{source_id}",
        content=content,
        source_type=source_type,
        source_id=source_id,
        metadata=metadata,
    )


def _common_metadata(row: dict[str, object], **extra: str) -> dict[str, str | int | bool]:
    metadata: dict[str, str | int | bool] = {}
    display_order = _integer(row.get("display_order"))
    if display_order is not None:
        metadata["display_order"] = display_order
    for key, value in extra.items():
        if value:
            metadata[key] = value
    return metadata


def _profile_document(row: dict[str, object]) -> PortfolioDocument | None:
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Name", row.get("name"))
    _add_text(lines, "Role", row.get("role"))
    _add_text(lines, "Institution", row.get("institution"))
    _add_text(lines, "Headline", row.get("headline"))
    _add_items(lines, "Introduction", row.get("introduction"))
    _add_items(lines, "Biography", row.get("biography"))
    _add_items(lines, "Interests", row.get("interests"))
    portrait = row.get("portrait")
    if isinstance(portrait, dict):
        _add_images(lines, [portrait])
    name = _inline(row.get("name")) or ""
    return _document("profile", source_id, lines, _common_metadata(row, title=name))


def _contact_document(row: dict[str, object]) -> PortfolioDocument | None:
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Title", row.get("title"))
    _add_text(lines, "Line", row.get("line"))
    _add_text(lines, "Note", row.get("note"))
    _add_text(lines, "Email", row.get("email"))
    _add_text(lines, "LinkedIn", row.get("linkedin_url"))
    _add_text(lines, "GitHub", row.get("github_url"))
    _add_text(lines, "Resume", row.get("resume_url"))
    return _document("contact", source_id, lines, _common_metadata(row, title="Contact"))


def _project_document(row: dict[str, object]) -> PortfolioDocument | None:
    if not _published(row):
        return None
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Title", row.get("title"))
    _add_text(lines, "Subtitle", row.get("subtitle"))
    _add_text(lines, "Category", row.get("category"))
    _add_text(lines, "Description", row.get("short_description"))
    _add_items(lines, "Overview", row.get("overview"))
    _add_text(lines, "Problem", row.get("problem"))
    _add_text(lines, "Solution", row.get("solution"))
    _add_items(lines, "Technologies", row.get("stack"))
    features = _items(row.get("features"))
    if features:
        label = _inline(row.get("features_label")) or "Features"
        lines.append(f"{label}:")
        lines.extend(f"- {item}" for item in features)
    _add_items(lines, "Challenges", row.get("challenges"))
    learnings = _items(row.get("learnings"))
    if learnings:
        label = _inline(row.get("learnings_label")) or "Learnings"
        lines.append(f"{label}:")
        lines.extend(f"- {item}" for item in learnings)
    _add_text(lines, "GitHub", row.get("github_url"))
    _add_text(lines, "Live demo", row.get("live_url"))
    _add_text(lines, "API docs", row.get("docs_url"))
    _add_text(lines, "Start", row.get("start_date"))
    _add_text(lines, "End", row.get("end_date"))
    _add_text(lines, "Card meta", row.get("card_meta"))
    _add_text(lines, "Progress", row.get("progress_note"))
    _add_items(lines, "Indicators", row.get("indicators"))
    _add_images(lines, row.get("images"))
    if row.get("featured") is True:
        lines.append("Featured: yes")
    title = _inline(row.get("title")) or ""
    slug = _inline(row.get("slug")) or ""
    return _document("project", source_id, lines, _common_metadata(row, title=title, slug=slug))


def _experience_document(row: dict[str, object]) -> PortfolioDocument | None:
    if not _published(row):
        return None
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Organisation", row.get("organisation"))
    _add_text(lines, "Role", row.get("role"))
    _add_text(lines, "Employment type", row.get("employment_type"))
    _add_text(lines, "Start", row.get("start_date"))
    _add_text(lines, "End", row.get("end_date"))
    _add_text(lines, "Description", row.get("description"))
    _add_items(lines, "Responsibilities", row.get("responsibilities"))
    _add_items(lines, "Achievements", row.get("achievements"))
    _add_items(lines, "Technologies", row.get("technologies"))
    organisation = _inline(row.get("organisation")) or ""
    role = _inline(row.get("role")) or ""
    title = " ".join(part for part in (role, organisation) if part)
    return _document("experience", source_id, lines, _common_metadata(row, title=title))


def _education_document(row: dict[str, object]) -> PortfolioDocument | None:
    if not _published(row):
        return None
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Credential", row.get("credential"))
    _add_text(lines, "Institution", row.get("institution"))
    _add_text(lines, "Start", row.get("start_date"))
    _add_text(lines, "End", row.get("end_date"))
    _add_items(lines, "Coursework", row.get("coursework"))
    credential = _inline(row.get("credential")) or ""
    return _document("education", source_id, lines, _common_metadata(row, title=credential))


def _skill_document(row: dict[str, object]) -> PortfolioDocument | None:
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Label", row.get("label"))
    _add_items(lines, "Items", row.get("items"))
    label = _inline(row.get("label")) or ""
    return _document("skill_group", source_id, lines, _common_metadata(row, title=label))


def _achievement_document(row: dict[str, object]) -> PortfolioDocument | None:
    if not _published(row):
        return None
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Description", row.get("description"))
    return _document("achievement", source_id, lines, _common_metadata(row))


def _leadership_document(row: dict[str, object]) -> PortfolioDocument | None:
    if not _published(row):
        return None
    source_id = _source_id(row)
    if not source_id:
        return None
    lines: list[str] = []
    _add_text(lines, "Organisation", row.get("organisation"))
    _add_text(lines, "Role", row.get("role"))
    _add_text(lines, "Start", row.get("start_date"))
    _add_text(lines, "End", row.get("end_date"))
    _add_text(lines, "Summary", row.get("summary"))
    _add_items(lines, "Contributions", row.get("contributions"))
    organisation = _inline(row.get("organisation")) or ""
    role = _inline(row.get("role")) or ""
    title = " ".join(part for part in (role, organisation) if part)
    return _document("leadership", source_id, lines, _common_metadata(row, title=title))
