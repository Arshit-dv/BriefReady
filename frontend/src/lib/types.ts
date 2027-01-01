export type Classification = "Confirmed" | "Unclear" | "Missing";
export type Priority = "HIGH" | "MEDIUM" | "LOW";
export type Provenance = "source_verified" | "user_edited" | "manual";
export type RequirementType =
  | "deliverable"
  | "feature"
  | "exclusion"
  | "responsibility"
  | "deadline"
  | "preference"
  | "constraint"
  | "decision";

export interface EvidenceSpan {
  quote: string;
  char_start: number;
  char_end: number;
  verified: boolean;
}

export interface RequirementRecord {
  id: string;
  description: string;
  quote: string | null;
  evidence: EvidenceSpan[];
  classification: Classification;
  reason: string;
  clarification_needed: string | null;
  priority: Priority | null;
  requirement_type: RequirementType;
  is_conflict: boolean;
  is_tentative: boolean;
  verification_status: "verified" | "not_applicable" | "rejected";
  provenance?: Provenance;
}

export interface RejectedRecord {
  id: string;
  description: string;
  attempted_quote: string | null;
  reason: string;
}

export interface VagueTermFlag {
  id: string;
  expression: string;
  why_ambiguous: string;
  decision_needed: string;
  char_start: number | null;
  char_end: number | null;
  linked_record_id: string | null;
}

export type BriefSectionKey =
  | "confirmed_deliverables"
  | "confirmed_features"
  | "confirmed_exclusions"
  | "client_responsibilities"
  | "other_established_details";

export interface BriefEntryMeta {
  provenance: Provenance;
  source_record_id?: string;
  original_text?: string;
}

export interface ProjectBrief {
  project_objective: string;
  confirmed_deliverables: string[];
  confirmed_features: string[];
  confirmed_exclusions: string[];
  client_responsibilities: string[];
  other_established_details: string[];
  open_fields: Record<string, string>;
  entry_meta?: Partial<Record<BriefSectionKey, BriefEntryMeta[]>>;
  objective_meta?: BriefEntryMeta;
}

export interface DeliverableItem {
  id: string;
  label: string;
  source_record_id: string;
  evidence_quote: string;
  checked: boolean;
  provenance?: Provenance;
  original_label?: string;
}

export interface ClarificationQuestion {
  id: string;
  priority: Priority;
  question: string;
  rationale: string;
  source_record_ids: string[];
  source_classification: Classification;
  provenance?: Provenance;
}

export interface ConsistencyCheck {
  check_name: string;
  passed: boolean;
  detail: string;
  severity?: "blocking" | "warning";
}

export interface ConsistencyReport {
  passed: boolean;
  checks: ConsistencyCheck[];
  warnings: string[];
}

export interface AnalysisSummary {
  total_requirements: number;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  vague_term_count: number;
  rejected_count: number;
  questions_count: number;
  deliverables_count: number;
}

export interface AnalyzeResponse {
  analysis_id: string;
  original_text: string;
  mode: "live" | "demo";
  provider: string;
  model: string;
  notice: string | null;
  summary: AnalysisSummary;
  records: RequirementRecord[];
  rejected_records: RejectedRecord[];
  vague_terms: VagueTermFlag[];
  project_brief: ProjectBrief;
  deliverables_checklist: DeliverableItem[];
  exclusions_list: DeliverableItem[];
  clarification_questions: ClarificationQuestion[];
  consistency: ConsistencyReport;
}

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  provider: string;
  model: string;
  mode: "live" | "demo";
  max_request_chars: number;
}

export interface HighlightTarget {
  spans: Array<{ start: number; end: number; label: string }>;
  tone: "confirmed" | "unclear" | "vague";
  sourceId: string;
}
