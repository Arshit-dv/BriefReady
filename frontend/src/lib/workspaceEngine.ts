import type {
  AnalyzeResponse,
  ClarificationQuestion,
  ConsistencyCheck,
  ConsistencyReport,
  DeliverableItem,
  Priority,
  ProjectBrief,
  RequirementRecord,
} from "./types";

const TBC = "To be confirmed";

const PRIORITY_RANK: Record<Priority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

function norm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function uniquePush(target: string[], seen: Set<string>, value: string): void {
  const key = norm(value);
  if (key && !seen.has(key)) {
    seen.add(key);
    target.push(value);
  }
}

export function buildProjectBriefFromRecords(
  records: RequirementRecord[],
  existingObjective: string
): ProjectBrief {
  const confirmed = records.filter((r) => r.classification === "Confirmed");
  const open = records.filter((r) => r.classification !== "Confirmed");

  const deliverables: string[] = [];
  const features: string[] = [];
  const exclusions: string[] = [];
  const responsibilities: string[] = [];
  const other: string[] = [];

  const seenD = new Set<string>();
  const seenF = new Set<string>();
  const seenE = new Set<string>();
  const seenR = new Set<string>();
  const seenO = new Set<string>();

  for (const rec of confirmed) {
    if (rec.requirement_type === "exclusion") {
      uniquePush(exclusions, seenE, rec.description);
    } else if (rec.requirement_type === "deliverable") {
      uniquePush(deliverables, seenD, rec.description);
    } else if (rec.requirement_type === "feature") {
      uniquePush(features, seenF, rec.description);
    } else if (rec.requirement_type === "responsibility") {
      uniquePush(responsibilities, seenR, rec.description);
    } else {
      uniquePush(other, seenO, rec.description);
    }
  }

  const open_fields: Record<string, string> = {};
  for (const rec of open) {
    if (rec.is_conflict) {
      open_fields[rec.description] = `${TBC} (conflicting statements in request)`;
    } else if (rec.is_tentative) {
      open_fields[rec.description] = `${TBC} (tentative / unconfirmed scope)`;
    } else if (rec.classification === "Missing") {
      open_fields[rec.description] = `${TBC} (not addressed in request)`;
    } else {
      open_fields[rec.description] = TBC;
    }
  }

  return {
    project_objective: existingObjective.trim() || TBC,
    confirmed_deliverables: deliverables,
    confirmed_features: features,
    confirmed_exclusions: exclusions,
    client_responsibilities: responsibilities,
    other_established_details: other,
    open_fields,
  };
}

export function buildDeliverablesFromRecords(
  records: RequirementRecord[],
  existingChecklist: DeliverableItem[]
): {
  deliverables_checklist: DeliverableItem[];
  exclusions_list: DeliverableItem[];
} {
  const checkedBySource = new Map<string, boolean>();
  const manualItems: DeliverableItem[] = [];

  for (const item of existingChecklist) {
    if (item.provenance === "manual" || item.source_record_id === "USER") {
      manualItems.push({ ...item, provenance: "manual" });
    } else {
      checkedBySource.set(item.source_record_id, item.checked);
    }
  }

  const deliverables_checklist: DeliverableItem[] = [];
  const exclusions_list: DeliverableItem[] = [];
  const seenD = new Set<string>();
  const seenE = new Set<string>();
  let dIdx = 1;
  let eIdx = 1;

  for (const rec of records) {
    if (rec.classification !== "Confirmed") continue;
    if (rec.is_tentative || rec.is_conflict) continue;

    const key = norm(rec.description);
    const provenance = rec.provenance ?? "source_verified";

    if (rec.requirement_type === "exclusion") {
      if (seenE.has(key)) continue;
      seenE.add(key);
      exclusions_list.push({
        id: `EXC-${String(eIdx++).padStart(3, "0")}`,
        label: rec.description,
        source_record_id: rec.id,
        evidence_quote: rec.quote ?? "",
        checked: false,
        provenance,
      });
    } else if (rec.requirement_type === "deliverable") {
      if (seenD.has(key)) continue;
      seenD.add(key);
      deliverables_checklist.push({
        id: `DEL-${String(dIdx++).padStart(3, "0")}`,
        label: rec.description,
        source_record_id: rec.id,
        evidence_quote: rec.quote ?? "",
        checked: checkedBySource.get(rec.id) ?? false,
        provenance,
      });
    }
  }

  // Keep user-added manual items visibly marked as manual additions.
  return {
    deliverables_checklist: [...deliverables_checklist, ...manualItems],
    exclusions_list,
  };
}

export function buildQuestionsFromRecords(
  records: RequirementRecord[],
  existingQuestions: ClarificationQuestion[]
): ClarificationQuestion[] {
  const existingBySource = new Map<string, ClarificationQuestion>();
  for (const q of existingQuestions) {
    for (const rid of q.source_record_ids) {
      if (!existingBySource.has(rid)) {
        existingBySource.set(rid, q);
      }
    }
  }

  const grouped = new Map<string, ClarificationQuestion>();

  for (const rec of records) {
    if (rec.classification === "Confirmed") continue;

    const existing = existingBySource.get(rec.id);
    const questionText =
      existing?.question?.trim() ||
      (rec.clarification_needed
        ? rec.clarification_needed.trim().endsWith("?")
          ? rec.clarification_needed.trim()
          : `${rec.clarification_needed.trim()}?`
        : rec.is_conflict
        ? `There are conflicting statements regarding ${rec.description}. Which requirement should we follow?`
        : rec.is_tentative
        ? `Should ${rec.description} be included in this project phase, or left for a later phase?`
        : `Could you clarify the exact expectation for: ${rec.description}?`);

    const priority: Priority = rec.priority || existing?.priority || "MEDIUM";
    const key = norm(questionText);

    const prev = grouped.get(key);
    if (prev) {
      const mergedIds = Array.from(new Set([...prev.source_record_ids, rec.id]));
      const strongerPriority =
        PRIORITY_RANK[priority] < PRIORITY_RANK[prev.priority]
          ? priority
          : prev.priority;
      grouped.set(key, {
        ...prev,
        priority: strongerPriority,
        source_record_ids: mergedIds,
      });
    } else {
      grouped.set(key, {
        id: "TMP",
        priority,
        question: questionText,
        rationale: rec.reason,
        source_record_ids: [rec.id],
        source_classification: rec.classification,
      });
    }
  }

  return Array.from(grouped.values())
    .sort(
      (a, b) =>
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        (a.source_classification === "Unclear" ? -1 : 1)
    )
    .map((q, idx) => ({
      ...q,
      id: `Q-${String(idx + 1).padStart(3, "0")}`,
    }));
}

export function evaluateWorkspaceConsistency(
  analysis: AnalyzeResponse
): ConsistencyReport {
  const {
    original_text,
    records,
    project_brief,
    deliverables_checklist,
    exclusions_list,
    clarification_questions,
  } = analysis;

  const checks: ConsistencyCheck[] = [];
  const warnings: string[] = [];
  const recordMap = new Map(records.map((r) => [r.id, r]));

  // 1. Evidence quote integrity
  const badQuotes: string[] = [];
  for (const rec of records) {
    if (rec.classification === "Missing") {
      if (rec.quote || rec.evidence.length > 0) {
        badQuotes.push(`${rec.id} (Missing must not contain quotes)`);
      }
      continue;
    }
    if (rec.provenance === "manual") continue;
    if (rec.evidence.length === 0) {
      badQuotes.push(`${rec.id} (no verified evidence span)`);
      continue;
    }
    for (const span of rec.evidence) {
      const slice = original_text.slice(span.char_start, span.char_end);
      if (slice !== span.quote || !original_text.includes(span.quote)) {
        badQuotes.push(`${rec.id} ("${span.quote}")`);
      }
    }
  }
  checks.push({
    check_name: "Evidence quote integrity",
    passed: badQuotes.length === 0,
    detail:
      badQuotes.length === 0
        ? "All source-verified quotes match the original request verbatim."
        : `Quote issues: ${badQuotes.join(", ")}`,
    severity: "blocking",
  });

  // 2. No Unclear/Missing item leaked into Confirmed brief sections
  const nonConfirmedDescs = new Set(
    records.filter((r) => r.classification !== "Confirmed").map((r) => norm(r.description))
  );
  const briefConfirmedItems = [
    ...project_brief.confirmed_deliverables,
    ...project_brief.confirmed_features,
    ...project_brief.confirmed_exclusions,
    ...project_brief.client_responsibilities,
    ...project_brief.other_established_details,
  ];
  const leaked = briefConfirmedItems.filter((item) =>
    nonConfirmedDescs.has(norm(item))
  );
  checks.push({
    check_name: "No unconfirmed items in brief",
    passed: leaked.length === 0,
    detail:
      leaked.length === 0
        ? "Confirmed brief sections contain no Unclear or Missing records."
        : `Unconfirmed items present in brief: ${leaked.join(", ")}`,
    severity: "blocking",
  });

  // 3. Checklist strictly confirmed (manual items allowed only when marked manual)
  const invalidChecklist = deliverables_checklist.filter((item) => {
    if (item.provenance === "manual" || item.source_record_id === "USER") {
      return false;
    }
    const rec = recordMap.get(item.source_record_id);
    return (
      !rec ||
      rec.classification !== "Confirmed" ||
      rec.is_tentative ||
      rec.is_conflict
    );
  });
  checks.push({
    check_name: "Checklist strictly confirmed",
    passed: invalidChecklist.length === 0,
    detail:
      invalidChecklist.length === 0
        ? "All source-backed checklist items map to Confirmed, non-tentative deliverables."
        : `Invalid checklist entries: ${invalidChecklist.map((i) => i.id).join(", ")}`,
    severity: "blocking",
  });

  // 4. Exclusions separated from deliverables
  const exclusionIds = new Set(
    records.filter((r) => r.requirement_type === "exclusion").map((r) => r.id)
  );
  const exclusionLabels = new Set(exclusions_list.map((e) => norm(e.label)));
  const excludedInChecklist = deliverables_checklist.filter(
    (item) =>
      exclusionIds.has(item.source_record_id) ||
      exclusionLabels.has(norm(item.label))
  );
  checks.push({
    check_name: "Exclusions separated from deliverables",
    passed: excludedInChecklist.length === 0,
    detail:
      excludedInChecklist.length === 0
        ? "No excluded features appear in the deliverables checklist."
        : `Exclusions found in checklist: ${excludedInChecklist.map((i) => i.label).join(", ")}`,
    severity: "blocking",
  });

  // 5. Open items linked to questions
  const coveredIds = new Set<string>();
  for (const q of clarification_questions) {
    for (const rid of q.source_record_ids) coveredIds.add(rid);
  }
  const uncovered = records
    .filter((r) => r.classification !== "Confirmed" && !coveredIds.has(r.id))
    .map((r) => r.id);
  checks.push({
    check_name: "Open items linked to questions",
    passed: uncovered.length === 0,
    detail:
      uncovered.length === 0
        ? "Every Unclear and Missing record links to a clarification question."
        : `Uncovered open records: ${uncovered.join(", ")}`,
    severity: "blocking",
  });

  // 6. No duplicate questions
  const seenQ = new Set<string>();
  const dupQ: string[] = [];
  for (const q of clarification_questions) {
    const key = norm(q.question);
    if (seenQ.has(key)) dupQ.push(q.id);
    seenQ.add(key);
  }
  checks.push({
    check_name: "No duplicate questions",
    passed: dupQ.length === 0,
    detail:
      dupQ.length === 0
        ? "All clarification questions are unique."
        : `Duplicate questions: ${dupQ.join(", ")}`,
    severity: "blocking",
  });

  // 7. Cross-output consistency
  const briefDelivNorm = new Set(
    project_brief.confirmed_deliverables.map((d) => norm(d))
  );
  const briefExclNorm = new Set(
    project_brief.confirmed_exclusions.map((e) => norm(e))
  );
  const contradictions = Array.from(briefDelivNorm).filter((d) =>
    briefExclNorm.has(d)
  );
  checks.push({
    check_name: "Cross-output consistency",
    passed: contradictions.length === 0,
    detail:
      contradictions.length === 0
        ? "Brief deliverables and exclusions do not contradict each other."
        : `Contradictory items in brief: ${contradictions.join(", ")}`,
    severity: "blocking",
  });

  const manualCount = deliverables_checklist.filter(
    (i) => i.provenance === "manual" || i.source_record_id === "USER"
  ).length;
  if (manualCount > 0) {
    const msg = `${manualCount} manually added checklist item(s) are labelled as manual additions and are not backed by the client's original request.`;
    warnings.push(msg);
    checks.push({
      check_name: "Manual additions disclosed",
      passed: true,
      detail: msg,
      severity: "warning",
    });
  }

  return {
    passed: checks
      .filter((c) => c.severity !== "warning")
      .every((c) => c.passed),
    checks,
    warnings,
  };
}

export function regenerateFromRecords(
  analysis: AnalyzeResponse,
  nextRecords: RequirementRecord[]
): AnalyzeResponse {
  const project_brief = buildProjectBriefFromRecords(
    nextRecords,
    analysis.project_brief.project_objective
  );
  const { deliverables_checklist, exclusions_list } =
    buildDeliverablesFromRecords(nextRecords, analysis.deliverables_checklist);
  const clarification_questions = buildQuestionsFromRecords(
    nextRecords,
    analysis.clarification_questions
  );

  const nextAnalysis: AnalyzeResponse = {
    ...analysis,
    records: nextRecords,
    project_brief,
    deliverables_checklist,
    exclusions_list,
    clarification_questions,
    summary: {
      ...analysis.summary,
      total_requirements: nextRecords.length,
      confirmed_count: nextRecords.filter((r) => r.classification === "Confirmed")
        .length,
      unclear_count: nextRecords.filter((r) => r.classification === "Unclear")
        .length,
      missing_count: nextRecords.filter((r) => r.classification === "Missing")
        .length,
      deliverables_count: deliverables_checklist.length,
      questions_count: clarification_questions.length,
    },
  };

  return {
    ...nextAnalysis,
    consistency: evaluateWorkspaceConsistency(nextAnalysis),
  };
}
