from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


Classification = Literal["Confirmed", "Unclear", "Missing"]
Priority = Literal["HIGH", "MEDIUM", "LOW"]
RequirementType = Literal[
    "deliverable",
    "feature",
    "exclusion",
    "responsibility",
    "deadline",
    "preference",
    "constraint",
    "decision",
]


class EvidenceSpan(BaseModel):
    quote: str
    char_start: int = Field(..., ge=0)
    char_end: int = Field(..., gt=0)
    verified: bool = True


class RawExtractedRecord(BaseModel):
    id: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    quote: str | None = None
    secondary_quotes: list[str] = Field(default_factory=list)
    classification: Classification
    reason: str = Field(..., min_length=1)
    clarification_needed: str | None = None
    priority: Priority | None = None
    requirement_type: RequirementType = "feature"
    is_conflict: bool = False
    is_tentative: bool = False


class RawVagueTerm(BaseModel):
    expression: str = Field(..., min_length=1)
    why_ambiguous: str = Field(..., min_length=1)
    decision_needed: str = Field(..., min_length=1)
    quote: str | None = None


class RawExtractionPayload(BaseModel):
    project_objective: str | None = None
    project_objective_quote: str | None = None
    records: list[RawExtractedRecord] = Field(default_factory=list)
    vague_terms: list[RawVagueTerm] = Field(default_factory=list)


class RequirementRecord(BaseModel):
    id: str
    description: str
    quote: str | None = None
    evidence: list[EvidenceSpan] = Field(default_factory=list)
    classification: Classification
    reason: str
    clarification_needed: str | None = None
    priority: Priority | None = None
    requirement_type: RequirementType = "feature"
    is_conflict: bool = False
    is_tentative: bool = False
    verification_status: Literal["verified", "not_applicable", "rejected"] = "verified"
    provenance: Literal["source_verified", "user_edited", "manual"] = "source_verified"


class RejectedRecord(BaseModel):
    id: str
    description: str
    attempted_quote: str | None = None
    reason: str


class VagueTermFlag(BaseModel):
    id: str
    expression: str
    why_ambiguous: str
    decision_needed: str
    char_start: int | None = None
    char_end: int | None = None
    linked_record_id: str | None = None


class BriefSection(BaseModel):
    key: str
    title: str
    items: list[str] = Field(default_factory=list)
    status: Literal["confirmed", "tbc"] = "confirmed"


class ProjectBrief(BaseModel):
    project_objective: str = "To be confirmed"
    confirmed_deliverables: list[str] = Field(default_factory=list)
    confirmed_features: list[str] = Field(default_factory=list)
    confirmed_exclusions: list[str] = Field(default_factory=list)
    client_responsibilities: list[str] = Field(default_factory=list)
    other_established_details: list[str] = Field(default_factory=list)
    open_fields: dict[str, str] = Field(default_factory=dict)


class DeliverableItem(BaseModel):
    id: str
    label: str
    source_record_id: str
    evidence_quote: str
    checked: bool = False
    provenance: Literal["source_verified", "user_edited", "manual"] = "source_verified"


class ClarificationQuestion(BaseModel):
    id: str
    priority: Priority
    question: str
    rationale: str
    source_record_ids: list[str] = Field(default_factory=list)
    source_classification: Classification


class ConsistencyCheck(BaseModel):
    check_name: str
    passed: bool
    detail: str
    severity: Literal["blocking", "warning"] = "blocking"


class ConsistencyReport(BaseModel):
    passed: bool
    checks: list[ConsistencyCheck] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class AnalysisSummary(BaseModel):
    total_requirements: int
    confirmed_count: int
    unclear_count: int
    missing_count: int
    vague_term_count: int
    rejected_count: int
    questions_count: int
    deliverables_count: int


class AnalyzeRequest(BaseModel):
    request_text: str = Field(..., description="One informal client project request.")

    @field_validator("request_text")
    @classmethod
    def validate_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Project request cannot be empty.")
        return value


class AnalyzeResponse(BaseModel):
    analysis_id: str
    original_text: str
    mode: Literal["live", "demo"]
    provider: str
    model: str
    notice: str | None = None
    summary: AnalysisSummary
    records: list[RequirementRecord]
    rejected_records: list[RejectedRecord] = Field(default_factory=list)
    vague_terms: list[VagueTermFlag] = Field(default_factory=list)
    project_brief: ProjectBrief
    deliverables_checklist: list[DeliverableItem]
    exclusions_list: list[DeliverableItem]
    clarification_questions: list[ClarificationQuestion]
    consistency: ConsistencyReport


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "BriefReady API"
    version: str = "0.2.0"
    provider: str
    model: str
    mode: Literal["live", "demo"]
    max_request_chars: int
