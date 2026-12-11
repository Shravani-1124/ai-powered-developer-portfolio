from app.services.documents import documents_from_bundle, normalize_whitespace, prepare_documents, render_context
from app.services.documents import PortfolioDocument


def _project(**overrides):
    row = {
        "id": "stocklens",
        "slug": "stocklens",
        "title": "StockLens",
        "subtitle": "Stock Market Analysis",
        "short_description": "A full-stack stock analysis platform.",
        "overview": ["Brings market data into one interface."],
        "problem": None,
        "solution": None,
        "stack": ["Python", "FastAPI"],
        "features_label": "Key features",
        "features": ["Interactive stock price charts."],
        "challenges": [],
        "learnings_label": "What I learned",
        "learnings": [],
        "github_url": "https://github.com/Shravani-1124/stockLens",
        "live_url": None,
        "docs_url": "  ",
        "images": [
            {"alt": "Price chart", "src": "https://example.com/chart.png", "storagePath": "projects/secret.png"}
        ],
        "start_date": None,
        "end_date": None,
        "card_meta": None,
        "progress_note": None,
        "category": "Full-stack Development / Fintech",
        "indicators": [],
        "status": "published",
        "featured": False,
        "display_order": 1,
    }
    row.update(overrides)
    return row


def test_project_document_keeps_known_fields_and_skips_nulls():
    documents = prepare_documents(documents_from_bundle({"projects": [_project()]}))

    assert len(documents) == 1
    document = documents[0]
    assert document.id == "project:stocklens"
    assert document.source_type == "project"
    assert document.source_id == "stocklens"
    assert document.metadata["slug"] == "stocklens"
    assert document.metadata["title"] == "StockLens"
    assert document.metadata["display_order"] == 1
    assert document.metadata["source_type"] == "project"
    assert "Title: StockLens" in document.content
    assert "Description: A full-stack stock analysis platform." in document.content
    assert "Technologies:" in document.content
    assert "- Python" in document.content
    assert "- FastAPI" in document.content
    assert "GitHub: https://github.com/Shravani-1124/stockLens" in document.content
    assert "Image: Price chart (https://example.com/chart.png)" in document.content
    assert "Live demo" not in document.content
    assert "API docs" not in document.content
    assert "None" not in document.content
    assert "secret.png" not in document.content
    assert "storagePath" not in document.content


def test_drafts_and_blank_records_are_left_out():
    bundle = {
        "projects": [
            _project(id="draft-one", title="Hidden draft", status="draft"),
            _project(
                id="blank",
                title="   ",
                subtitle="  ",
                short_description=None,
                category="  ",
                stack=[],
                features=[],
                overview=[],
                github_url=None,
                images=[],
            ),
        ],
        "experience": [
            {
                "id": "secret-role",
                "organisation": "Hidden Lab",
                "role": "Intern",
                "start_date": "2020",
                "status": "draft",
                "display_order": 1,
            }
        ],
        "achievements": [{"id": "empty", "description": "   ", "status": "published", "display_order": 1}],
    }

    documents = prepare_documents(documents_from_bundle(bundle))

    assert documents == []


def test_duplicate_documents_keep_the_first_copy():
    first = _project(title="StockLens")
    second = _project(title="A different title")

    documents = prepare_documents(documents_from_bundle({"projects": [first, second]}))

    assert [document.id for document in documents] == ["project:stocklens"]
    assert "Title: StockLens" in documents[0].content
    assert "A different title" not in documents[0].content


def test_whitespace_is_normalized_and_ids_are_stable():
    messy = PortfolioDocument(
        id="ignored",
        content="  Title:  Stock   Lens  \r\n\r\n  \n Subtitle:\tAnalysis  ",
        source_type=" project ",
        source_id=" stocklens ",
        metadata={"slug": "stocklens"},
    )

    once = prepare_documents([messy])
    twice = prepare_documents([messy])

    assert once == twice
    assert once[0].id == "project:stocklens"
    assert once[0].source_type == "project"
    assert once[0].source_id == "stocklens"
    assert once[0].content == "Title: Stock Lens\nSubtitle: Analysis"
    assert once[0].metadata["source_type"] == "project"
    assert once[0].metadata["slug"] == "stocklens"
    assert normalize_whitespace(" \n\n ") == ""


def test_profile_contact_and_other_published_records_keep_their_source():
    bundle = {
        "profile": {
            "id": "site",
            "name": "Sai Shravani",
            "role": "AI + Full-stack Developer",
            "institution": "IIT Bombay",
            "headline": "Building intelligent products.",
            "introduction": ["Engineering Physics undergraduate."],
            "biography": [],
            "interests": ["Machine learning"],
            "portrait": {"alt": "Portrait", "storagePath": "portraits/private.jpg"},
        },
        "contact": {
            "id": "site",
            "title": "Let's build something interesting.",
            "line": "Interested in AI.",
            "note": "Reach out.",
            "email": "24b1825@iitb.ac.in",
            "linkedin_url": None,
            "github_url": "https://github.com/Shravani-1124",
            "resume_url": None,
        },
        "education": [
            {
                "id": "iit-bombay",
                "institution": "Indian Institute of Technology Bombay",
                "credential": "B.Tech. in Engineering Physics",
                "start_date": "2024",
                "end_date": "Present",
                "coursework": ["Linear Algebra"],
                "status": "published",
                "display_order": 1,
            }
        ],
        "skill_groups": [{"id": "programming", "label": "Programming", "items": ["Python"], "display_order": 1}],
        "leadership": [
            {
                "id": "silverscreen",
                "organisation": "SilverScreen, IIT Bombay",
                "role": "Institute Cultural Convener",
                "start_date": "July 2025",
                "end_date": None,
                "summary": None,
                "contributions": ["Coordinated screenings."],
                "status": "published",
                "display_order": 2,
            }
        ],
    }

    documents = prepare_documents(documents_from_bundle(bundle))
    by_id = {document.id: document for document in documents}

    assert set(by_id) == {
        "profile:site",
        "contact:site",
        "education:iit-bombay",
        "skill_group:programming",
        "leadership:silverscreen",
    }
    assert "Name: Sai Shravani" in by_id["profile:site"].content
    assert "private.jpg" not in by_id["profile:site"].content
    assert "Image: Portrait" in by_id["profile:site"].content
    assert "Email: 24b1825@iitb.ac.in" in by_id["contact:site"].content
    assert "LinkedIn" not in by_id["contact:site"].content
    assert "Coursework:" in by_id["education:iit-bombay"].content
    assert by_id["education:iit-bombay"].metadata["source_type"] == "education"
    assert "Label: Programming" in by_id["skill_group:programming"].content
    assert "- Coordinated screenings." in by_id["leadership:silverscreen"].content
    rendered = render_context(documents)
    assert "Source: profile site" in rendered
    assert "Source: education iit-bombay" in rendered
