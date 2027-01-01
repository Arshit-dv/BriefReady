from __future__ import annotations

import re
from app.models.schemas import DeliverableItem, ProjectBrief, RequirementRecord


TBC = "To be confirmed"


def _norm_key(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]+", "", text.lower())).strip()


def _append_unique(target: list[str], seen: set[str], value: str) -> None:
    key = _norm_key(value)
    if key and key not in seen:
        seen.add(key)
        target.append(value)


def generate_project_brief(
    records: list[RequirementRecord],
    verified_objective: str | None = None,
) -> ProjectBrief:
    """Assemble the Project Brief EXCLUSIVELY from Confirmed records.

    Open or unresolved fields are explicitly marked 'To be confirmed'.
    Never fills gaps with AI assumptions.
    """
    confirmed = [r for r in records if r.classification == "Confirmed"]
    unclear = [r for r in records if r.classification == "Unclear"]
    missing = [r for r in records if r.classification == "Missing"]

    deliverables: list[str] = []
    features: list[str] = []
    exclusions: list[str] = []
    responsibilities: list[str] = []
    other: list[str] = []

    seen_d: set[str] = set()
    seen_f: set[str] = set()
    seen_e: set[str] = set()
    seen_r: set[str] = set()
    seen_o: set[str] = set()

    for rec in confirmed:
        if rec.requirement_type == "exclusion":
            _append_unique(exclusions, seen_e, rec.description)
        elif rec.requirement_type == "deliverable":
            _append_unique(deliverables, seen_d, rec.description)
        elif rec.requirement_type == "feature":
            _append_unique(features, seen_f, rec.description)
        elif rec.requirement_type == "responsibility":
            _append_unique(responsibilities, seen_r, rec.description)
        else:
            _append_unique(other, seen_o, rec.description)

    open_fields: dict[str, str] = {}
    for rec in [*unclear, *missing]:
        label = rec.description
        if rec.is_conflict:
            open_fields[label] = f"{TBC} (conflicting statements in request)"
        elif rec.is_tentative:
            open_fields[label] = f"{TBC} (tentative / unconfirmed scope)"
        elif rec.classification == "Missing":
            open_fields[label] = f"{TBC} (not addressed in request)"
        else:
            open_fields[label] = TBC

    # If no explicit confirmed objective exists, keep it honestly marked TBC.
    objective = verified_objective if verified_objective else TBC

    return ProjectBrief(
        project_objective=objective,
        confirmed_deliverables=deliverables,
        confirmed_features=features,
        confirmed_exclusions=exclusions,
        client_responsibilities=responsibilities,
        other_established_details=other,
        open_fields=open_fields,
    )


def generate_deliverables_checklist(
    records: list[RequirementRecord],
) -> tuple[list[DeliverableItem], list[DeliverableItem]]:
    """Build deliverables checklist ONLY from Confirmed deliverable records.

    Returns (deliverables_checklist, exclusions_list).
    Exclusions, tentative items, and Missing decisions never enter the checklist.
    """
    checklist: list[DeliverableItem] = []
    exclusions: list[DeliverableItem] = []
    seen_d: set[str] = set()
    seen_e: set[str] = set()

    d_idx = 1
    e_idx = 1

    for rec in records:
        if rec.classification != "Confirmed":
            continue
        if rec.is_tentative or rec.is_conflict:
            continue

        key = _norm_key(rec.description)
        if rec.requirement_type == "exclusion":
            if key in seen_e:
                continue
            seen_e.add(key)
            exclusions.append(
                DeliverableItem(
                    id=f"EXC-{e_idx:03d}",
                    label=rec.description,
                    source_record_id=rec.id,
                    evidence_quote=rec.quote or "",
                    checked=False,
                    provenance=rec.provenance,
                )
            )
            e_idx += 1
        elif rec.requirement_type == "deliverable":
            if key in seen_d:
                continue
            seen_d.add(key)
            checklist.append(
                DeliverableItem(
                    id=f"DEL-{d_idx:03d}",
                    label=rec.description,
                    source_record_id=rec.id,
                    evidence_quote=rec.quote or "",
                    checked=False,
                    provenance=rec.provenance,
                )
            )
            d_idx += 1

    return checklist, exclusions
