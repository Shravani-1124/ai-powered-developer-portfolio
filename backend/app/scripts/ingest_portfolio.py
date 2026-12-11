"""Store embeddings for the published portfolio.

Run it from backend/ after the writer role and password are configured:

    python -m app.scripts.ingest_portfolio

This command is not served by FastAPI.
"""

import logging

from app.config import get_settings
from app.services.documents import prepare_documents
from app.services.embedding_store import EmbeddingStoreError, UpsertResult, store_portfolio_embeddings
from app.services.knowledge import KnowledgeError, load_portfolio_documents

logger = logging.getLogger(__name__)


def main() -> int:
    settings = get_settings()
    try:
        documents = prepare_documents(load_portfolio_documents(settings))
        result = store_portfolio_embeddings(documents, settings)
    except (KnowledgeError, EmbeddingStoreError) as exc:
        partial = getattr(exc, "partial", None)
        if isinstance(partial, UpsertResult) and partial.processed:
            _print_summary(partial)
        print(f"ingestion failed: {_code(exc)}")
        return 1
    except Exception:
        logger.warning("portfolio ingestion failed: unexpected-error")
        print("ingestion failed: unexpected-error")
        return 1

    _print_summary(result)
    return 0


def _print_summary(result: UpsertResult) -> None:
    print(f"processed {result.processed}, inserted {result.inserted}, updated {result.updated}")


def _code(exc: Exception) -> str:
    if not exc.args or not isinstance(exc.args[0], str):
        return "unexpected-error"
    code = exc.args[0]
    if not code or any(character.isspace() for character in code) or "://" in code:
        return "unexpected-error"
    return code


if __name__ == "__main__":
    raise SystemExit(main())
