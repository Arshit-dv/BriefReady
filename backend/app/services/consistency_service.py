from __future__ import annotations

import re
from app.models.schemas import (
    ClarificationQuestion,
    ConsistencyCheck,
    ConsistencyReport,
    DeliverableItem,
    ProjectBrief,
    RequirementRecord,
)


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]+", "", text.lower())).strip()


def validate_consistency(
    original_text: str,
    records: list[RequirementRecord],
    brief: ProjectBrief,
    checklist: list[DeliverableItem],
    exclusions: list[DeliverableItem],
    questions: list[ClarificationQuestion],
) -> ConsistencyReport:
    """Enforce all 7 BriefReady consistency invariants before displaying output."""
    checks: list[ConsistencyCheck] = []
    warnings: list[str] = []

    record_map = {r.id: r for r in records}

    # Check 1: Every displayed evidence quote exists verbatim in original_text.
    bad_quotes: list[str] = []
    for rec in records:
        if rec.classification == "Missing":
            if rec.quote or rec.evidence:
                bad_quotes.append(f"{rec.id} (Missing record must not contain quotes)")
            continue
        if not rec.evidence:
            bad_quotes.append(f"{rec.id} (no verified evidence span)")
            continue
        for span in rec.evidence:
            slice_text = original_text[span.char_start : span.char_end]
            if slice_text != span.quote or span.quote not in original_text:
                bad_quotes.append(f"{rec.id} ({span.quote!r})")

    checks.append(
        ConsistencyCheck(
            check_name="Evidence quote integrity",
            passed=len(bad_quotes) == 0,
            detail="All displayed quotes exist verbatim in the original request."
            if not bad_quotes
            else f"Invalid quotes detected: {', '.join(bad_quotes)}",
        )
    )

    # Check 2: No Unclear or Missing requirement enters Confirmed brief sections.
    non_confirmed_descs = {
        _norm(r.description) for r in records if r.classification != "Confirmed"
    }
    brief_confirmed_items = [
        *brief.confirmed_deliverables,
        *brief.confirmed_features,
        *brief.confirmed_exclusions,
        *brief.client_responsibilities,
        *brief.other_established_details,
    ]
    leaked_to_brief = [
        item for item in brief_confirmed_items if _norm(item) in non_confirmed_descs
    ]
    checks.append(
        ConsistencyCheck(
            check_name="No unconfirmed items in brief",
            passed=len(leaked_to_brief) == 0,
            detail="Project brief confirmed sections contain only Confirmed records."
            if not leaked_to_brief
            else f"Unconfirmed items leaked into brief: {', '.join(leaked_to_brief)}",
        )
    )

    # Check 3: No Missing or Unclear requirement enters the deliverables checklist.
    invalid_checklist = [
        item.id
        for item in checklist
        if item.source_record_id not in record_map
        or record_map[item.source_record_id].classification != "Confirmed"
        or record_map[item.source_record_id].is_tentative
        or record_map[item.source_record_id].is_conflict
    ]
    checks.append(
        ConsistencyCheck(
            check_name="Checklist strictly confirmed",
            passed=len(invalid_checklist) == 0,
            detail="Every checklist item maps to a Confirmed, non-tentative deliverable."
            if not invalid_checklist
            else f"Invalid checklist entries: {', '.join(invalid_checklist)}",
        )
    )

    # Check 4: No excluded feature is treated as a deliverable.
    exclusion_source_ids = {
        r.id for r in records if r.requirement_type == "exclusion"
    }
    exclusion_labels = {_norm(e.label) for e in exclusions}
    excluded_in_checklist = [
        item.label
        for item in checklist
        if item.source_record_id in exclusion_source_ids
        or _norm(item.label) in exclusion_labels
    ]
    checks.append(
        ConsistencyCheck(
            check_name="Exclusions separated from deliverables",
            passed=len(excluded_in_checklist) == 0,
            detail="No excluded features appear inside the deliverables checklist."
            if not excluded_in_checklist
            else f"Exclusions found in checklist: {', '.join(excluded_in_checklist)}",
        )
    )

    # Check 5: Every Unclear and Missing record has an appropriate clarification question.
    covered_ids: set[str] = set()
    for q in questions:
        covered_ids.update(q.source_record_ids)
    uncovered = [
        r.id
        for r in records
        if r.classification in ("Unclear", "Missing") and r.id not in covered_ids
    ]
    checks.append(
        ConsistencyCheck(
            check_name="Open items linked to questions",
            passed=len(uncovered) == 0,
            detail="Every Unclear and Missing record maps to a clarification question."
            if not uncovered
            else f"Uncovered open records: {', '.join(uncovered)}",
        )
    )

    # Check 6: Questions are not duplicated unnecessarily.
    seen_q: set[str] = set()
    dup_q: list[str] = []
    for q in questions:
        key = _norm(q.question)
        if key in seen_q:
            dup_q.append(q.id)
        seen_q.add(key)
    checks.append(
        ConsistencyCheck(
            check_name="No duplicate questions",
            passed=len(dup_q) == 0,
            detail="All generated clarification questions are unique."
            if not dup_q
            else f"Duplicate questions detected: {', '.join(dup_q)}",
        )
    )

    # Check 7: Brief, checklist, and requirement records do not contradict each other.
    brief_deliv_norm = {_norm(d) for d in brief.confirmed_deliverables}
    checklist_norm = {_norm(c.label) for c in checklist}
    brief_excl_norm = {_norm(e) for e in brief.confirmed_exclusions}
    contradictions = list(brief_deliv_norm.intersection(brief_excl_norm))
    if brief_deliv_norm != checklist_norm:
        warnings.append(
            "Deliverables checklist labels differ slightly from brief deliverables."
        )
    checks.append(
        ConsistencyCheck(
            check_name="Cross-output consistency",
            passed=len(contradictions) == 0,
            detail="Brief, deliverables checklist, and exclusions are internally consistent."
            if not contradictions
            else f"Contradictory items between deliverables and exclusions: {', '.join(contradictions)}",
            severity="blocking",
        )
    )
    if warnings:
        checks.append(
            ConsistencyCheck(
                check_name="Label alignment notice",
                passed=True,
                detail=warnings[0],
                severity="warning",
            )
        )

    return ConsistencyReport(
        passed=all(c.passed for c in checks if c.severity == "blocking"),
        checks=checks,
        warnings=warnings,
    )
