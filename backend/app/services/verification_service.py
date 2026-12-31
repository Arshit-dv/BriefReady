from __future__ import annotations

from dataclasses import dataclass, field
from app.models.schemas import (
    EvidenceSpan,
    RawExtractionPayload,
    RejectedRecord,
    RequirementRecord,
    VagueTermFlag,
)


@dataclass
class VerificationResult:
    verified_records: list[RequirementRecord] = field(default_factory=list)
    rejected_records: list[RejectedRecord] = field(default_factory=list)
    verified_vague_terms: list[VagueTermFlag] = field(default_factory=list)
    project_objective: str | None = None
    project_objective_verified: bool = False
    retry_reasons: list[str] = field(default_factory=list)

    @property
    def has_quote_failures(self) -> bool:
        return len(self.rejected_records) > 0


def locate_exact_substring(
    original_text: str,
    quote: str | None,
    used_ranges: set[tuple[int, int]] | None = None,
) -> tuple[int, int] | None:
    """Find the exact character range of a verbatim quote in original_text.

    Preserves exact wording, capitalization, and punctuation.
    Returns (char_start, char_end) or None if not found verbatim.
    """
    if not quote:
        return None
    cleaned = quote.strip()
    if not cleaned:
        return None

    # Exact verbatim search (strict substring match).
    search_start = 0
    first_match: tuple[int, int] | None = None
    while True:
        idx = original_text.find(cleaned, search_start)
        if idx == -1:
            break
        span = (idx, idx + len(cleaned))
        if first_match is None:
            first_match = span
        if used_ranges is None or span not in used_ranges:
            return span
        search_start = idx + 1

    return first_match


def verify_extraction(
    original_text: str,
    payload: RawExtractionPayload,
) -> VerificationResult:
    """Programmatically verify every quote against original_text.

    - Confirmed and Unclear records MUST have exact substring evidence.
    - Missing records MUST NOT carry quotes.
    - Rejected records are excluded from verified_records and reported.
    """
    result = VerificationResult()

    # Verify optional project objective quote if provided.
    if payload.project_objective and payload.project_objective_quote:
        obj_span = locate_exact_substring(original_text, payload.project_objective_quote)
        if obj_span is not None:
            result.project_objective = payload.project_objective.strip()
            result.project_objective_verified = True

    used_ranges: set[tuple[int, int]] = set()
    seq = 1

    for raw in payload.records:
        record_id = raw.id.strip() or f"REQ-{seq:03d}"
        seq += 1

        if raw.classification == "Missing":
            # Missing records MUST NOT have fabricated quotations.
            result.verified_records.append(
                RequirementRecord(
                    id=record_id,
                    description=raw.description.strip(),
                    quote=None,
                    evidence=[],
                    classification="Missing",
                    reason=raw.reason.strip(),
                    clarification_needed=(raw.clarification_needed or "").strip() or None,
                    priority=raw.priority or "MEDIUM",
                    requirement_type=raw.requirement_type,
                    is_conflict=False,
                    is_tentative=False,
                    verification_status="not_applicable",
                )
            )
            continue

        # Confirmed or Unclear: require exact verbatim quote in original_text.
        primary_span = locate_exact_substring(original_text, raw.quote, used_ranges)
        if primary_span is None:
            reason = (
                f"Record '{record_id}' ({raw.description}) has a quote that does not exist verbatim in the original request."
                if raw.quote
                else f"Record '{record_id}' ({raw.description}) is marked {raw.classification} but has no source quote."
            )
            result.rejected_records.append(
                RejectedRecord(
                    id=record_id,
                    description=raw.description.strip(),
                    attempted_quote=raw.quote,
                    reason=reason,
                )
            )
            result.retry_reasons.append(
                f"Record {record_id} ({raw.description}): quote {raw.quote!r} was not found verbatim in input."
            )
            continue

        start, end = primary_span
        used_ranges.add(primary_span)
        exact_primary_quote = original_text[start:end]
        evidence_spans = [
            EvidenceSpan(
                quote=exact_primary_quote,
                char_start=start,
                char_end=end,
                verified=True,
            )
        ]

        # Verify any secondary quotes (used for contradictions).
        missing_secondary = False
        for sec_quote in raw.secondary_quotes:
            sec_span = locate_exact_substring(original_text, sec_quote, used_ranges)
            if sec_span is None:
                missing_secondary = True
                result.retry_reasons.append(
                    f"Record {record_id} ({raw.description}): secondary quote {sec_quote!r} was not found verbatim in input."
                )
                continue
            s_start, s_end = sec_span
            if sec_span != primary_span:
                used_ranges.add(sec_span)
                evidence_spans.append(
                    EvidenceSpan(
                        quote=original_text[s_start:s_end],
                        char_start=s_start,
                        char_end=s_end,
                        verified=True,
                    )
                )

        if missing_secondary and raw.is_conflict and len(evidence_spans) < 2:
            result.rejected_records.append(
                RejectedRecord(
                    id=record_id,
                    description=raw.description.strip(),
                    attempted_quote="; ".join(raw.secondary_quotes),
                    reason=f"Conflict record '{record_id}' is missing a verified secondary quote.",
                )
            )
            continue

        result.verified_records.append(
            RequirementRecord(
                id=record_id,
                description=raw.description.strip(),
                quote=exact_primary_quote,
                evidence=evidence_spans,
                classification=raw.classification,
                reason=raw.reason.strip(),
                clarification_needed=(raw.clarification_needed or "").strip() or None,
                priority=raw.priority,
                requirement_type=raw.requirement_type,
                is_conflict=raw.is_conflict,
                is_tentative=raw.is_tentative,
                verification_status="verified",
            )
        )

    # Verify vague terms against original text.
    vt_seq = 1
    for vt in payload.vague_terms:
        expr_candidate = vt.quote or vt.expression
        vt_span = locate_exact_substring(original_text, expr_candidate)
        if vt_span is None:
            # Try exact expression fallback (case-insensitive locate only for display offset? Keep strict!)
            vt_span = locate_exact_substring(original_text, vt.expression)
        if vt_span is None:
            continue
        start, end = vt_span
        result.verified_vague_terms.append(
            VagueTermFlag(
                id=f"VAG-{vt_seq:03d}",
                expression=original_text[start:end],
                why_ambiguous=vt.why_ambiguous.strip(),
                decision_needed=vt.decision_needed.strip(),
                char_start=start,
                char_end=end,
            )
        )
        vt_seq += 1

    return result
