"""Ranking metrics for one retrieved list.

Precision@k is the number of expected documents in the first k ranks, divided by k.
Missing ranks count as not relevant. Recall@k divides that same overlap by the number
of expected documents. Hit rate@k is 1 when any expected document is in the first k
ranks. Reciprocal rank is 1 divided by the first relevant rank, or 0 when none of the
expected documents were retrieved. Averages elsewhere are the unweighted mean of these
per-question scores.
"""

K_VALUES = (1, 3, 5)


def precision_at_k(retrieved: list[str], expected: set[str], k: int) -> float:
    if k < 1:
        return 0.0
    return _overlap(retrieved, expected, k) / k


def recall_at_k(retrieved: list[str], expected: set[str], k: int) -> float:
    if not expected or k < 1:
        return 0.0
    return _overlap(retrieved, expected, k) / len(expected)


def hit_at_k(retrieved: list[str], expected: set[str], k: int) -> float:
    if k < 1:
        return 0.0
    return 1.0 if _overlap(retrieved, expected, k) else 0.0


def reciprocal_rank(retrieved: list[str], expected: set[str]) -> float:
    for rank, document_id in enumerate(retrieved, start=1):
        if document_id in expected:
            return 1.0 / rank
    return 0.0


def question_scores(retrieved: list[str], expected: list[str]) -> dict[str, float]:
    """Score one question from the production rank order."""
    relevant = set(expected)
    scores = {"mrr": reciprocal_rank(retrieved, relevant)}
    for k in K_VALUES:
        scores[f"precision@{k}"] = precision_at_k(retrieved, relevant, k)
        scores[f"recall@{k}"] = recall_at_k(retrieved, relevant, k)
        scores[f"hit_rate@{k}"] = hit_at_k(retrieved, relevant, k)
    return scores


def mean_scores(rows: list[dict[str, float]]) -> dict[str, float]:
    if not rows:
        return question_scores([], [])
    keys = rows[0].keys()
    return {key: sum(row[key] for row in rows) / len(rows) for key in keys}


def _overlap(retrieved: list[str], expected: set[str], k: int) -> int:
    return sum(1 for document_id in retrieved[:k] if document_id in expected)
