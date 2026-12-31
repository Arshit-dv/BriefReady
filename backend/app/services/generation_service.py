from __future__ import annotations

from app.models.schemas import DeliverableItem, ProjectBrief, RequirementRecord


TBC = "To be confirmed"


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

    for rec in confirmed:
        if rec.requirement_type == "exclusion":
            exclusions.append(rec.description)
        elif rec.requirement_type == "deliverable":
            deliverables.append(rec.description)
        elif rec.requirement_type == "feature":
            features.append(rec.description)
        elif rec.requirement_type == "responsibility":
            responsibilities.append(rec.description)
        else:
            other.append(rec.description)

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

    d_idx = 1
    e_idx = 1

    for rec in records:
        if rec.classification != "Confirmed":
            continue
        if rec.is_tentative or rec.is_conflict:
            continue

        if rec.requirement_type == "exclusion":
            exclusions.append(
                DeliverableItem(
                    id=f"EXC-{e_idx:03d}",
                    label=rec.description,
                    source_record_id=rec.id,
                    evidence_quote=rec.quote or "",
                    checked=False,
                )
            )
            e_idx += 1
        elif rec.requirement_type == "deliverable":
            checklist.append(
                DeliverableItem(
                    id=f"DEL-{d_idx:03d}",
                    label=rec.description,
                    source_record_id=rec.id,
                    evidence_quote=rec.quote or "",
                    checked=False,
                )
            )
            d_idx += 1

    return checklist, exclusions
