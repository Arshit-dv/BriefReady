from __future__ import annotations

import re
from app.models.schemas import ClarificationQuestion, Priority, RequirementRecord


PRIORITY_RANK: dict[Priority, int] = {
    "HIGH": 0,
    "MEDIUM": 1,
    "LOW": 2,
}


def _normalize_question_key(text: str) -> str:
    lowered = text.lower().strip()
    lowered = re.sub(r"[^a-z0-9\s]+", "", lowered)
    lowered = re.sub(r"\s+", " ", lowered)
    return lowered


def _default_priority(record: RequirementRecord) -> Priority:
    if record.priority:
        return record.priority
    if record.is_conflict or record.is_tentative:
        return "HIGH"
    if record.requirement_type in ("deadline", "responsibility", "exclusion"):
        return "HIGH"
    if record.requirement_type in ("preference",):
        return "LOW"
    return "MEDIUM"


def _default_question(record: RequirementRecord) -> str:
    if record.clarification_needed:
        q = record.clarification_needed.strip()
        return q if q.endswith("?") else f"{q}?"

    if record.is_conflict:
        return f"There are conflicting statements regarding {record.description}. Which requirement should we follow?"
    if record.is_tentative:
        return f"Should {record.description} be included in this project phase, or left for a later phase?"
    if record.requirement_type == "deadline":
        return f"What exact target date should be confirmed for: {record.description}?"
    if record.requirement_type == "responsibility":
        return f"Who will be responsible for: {record.description}?"
    if record.requirement_type == "preference":
        return f"Could you share 2–3 examples illustrating your preference for: {record.description}?"
    return f"Could you clarify the exact expectation for: {record.description}?"


def generate_questions(records: list[RequirementRecord]) -> list[ClarificationQuestion]:
    """Build deduplicated, prioritised client questions strictly from Unclear and Missing records."""
    grouped: dict[str, ClarificationQuestion] = {}

    for rec in records:
        if rec.classification == "Confirmed":
            continue

        question_text = _default_question(rec)
        key = _normalize_question_key(question_text)
        priority = _default_priority(rec)

        if key in grouped:
            existing = grouped[key]
            merged_ids = list(dict.fromkeys([*existing.source_record_ids, rec.id]))
            stronger_priority = (
                priority
                if PRIORITY_RANK[priority] < PRIORITY_RANK[existing.priority]
                else existing.priority
            )
            grouped[key] = existing.model_copy(
                update={
                    "priority": stronger_priority,
                    "source_record_ids": merged_ids,
                }
            )
            continue

        grouped[key] = ClarificationQuestion(
            id="TMP",
            priority=priority,
            question=question_text,
            rationale=rec.reason,
            source_record_ids=[rec.id],
            source_classification=rec.classification,
        )

    ordered = sorted(
        grouped.values(),
        key=lambda q: (PRIORITY_RANK[q.priority], 0 if q.source_classification == "Unclear" else 1),
    )

    return [
        q.model_copy(update={"id": f"Q-{idx:03d}"})
        for idx, q in enumerate(ordered, start=1)
    ]
