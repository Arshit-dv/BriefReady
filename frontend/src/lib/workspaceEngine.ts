import type {
  AnalyzeResponse,
  BriefEntryMeta,
  BriefSectionKey,
  ClarificationQuestion,
  ConsistencyCheck,
  ConsistencyReport,
  DeliverableItem,
  Priority,
  ProjectBrief,
  RequirementRecord,
} from "./types";

const TBC = "To be confirmed";

const BRIEF_SECTIONS: BriefSectionKey[] = [
  "confirmed_deliverables",
  "confirmed_features",
  "confirmed_exclusions",
  "client_responsibilities",
  "other_established_details",
];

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

export function ensureBriefEntryMeta(
  brief: ProjectBrief,
  section: BriefSectionKey,
  records?: RequirementRecord[]
): BriefEntryMeta[] {
  const items = brief[section];
  const existing = brief.entry_meta?.[section];
  if (existing && existing.length === items.length) {
    return existing;
  }

  return items.map((text, idx) => {
    if (existing && existing[idx]) {
      return existing[idx];
    }
    const matchingRec = records?.find(
      (r) => r.classification === "Confirmed" && norm(r.description) === norm(text)
    );
    if (matchingRec) {
      return {
        provenance: matchingRec.provenance ?? "source_verified",
        source_record_id: matchingRec.id,
        original_text: text,
      };
    }
    // If we have records and cannot match the item to any Confirmed record, treat as manual.
    if (records && records.length > 0) {
      return { provenance: "manual" };
    }
    return { provenance: "source_verified", original_text: text };
  });
}

export function buildProjectBriefFromRecords(
  records: RequirementRecord[],
  existingBrief: ProjectBrief,
  previousRecords?: RequirementRecord[]
): { brief: ProjectBrief; editConflicts: string[] } {
  const confirmed = records.filter((r) => r.classification === "Confirmed");
  const open = records.filter((r) => r.classification !== "Confirmed");
  const editConflicts: string[] = [];

  // Map existing brief edits/manual entries per section so regeneration never discards user work.
  const preservedManual: Record<BriefSectionKey, Array<{ text: string; meta: BriefEntryMeta }>> = {
    confirmed_deliverables: [],
    confirmed_features: [],
    confirmed_exclusions: [],
    client_responsibilities: [],
    other_established_details: [],
  };
  const editedBySourceId = new Map<string, { text: string; meta: BriefEntryMeta; section: BriefSectionKey }>();

  for (const section of BRIEF_SECTIONS) {
    const items = existingBrief[section];
    const metas = ensureBriefEntryMeta(existingBrief, section, previousRecords ?? records);
    items.forEach((text, idx) => {
      const meta = metas[idx];
      if (!meta) return;
      if (meta.provenance === "manual") {
        if (text.trim()) {
          preservedManual[section].push({ text, meta: { provenance: "manual" } });
        }
      } else if (meta.provenance === "user_edited" && meta.source_record_id) {
        editedBySourceId.set(meta.source_record_id, { text, meta, section });
      }
    });
  }

  const nextItems: Record<BriefSectionKey, string[]> = {
    confirmed_deliverables: [],
    confirmed_features: [],
    confirmed_exclusions: [],
    client_responsibilities: [],
    other_established_details: [],
  };
  const nextMeta: Record<BriefSectionKey, BriefEntryMeta[]> = {
    confirmed_deliverables: [],
    confirmed_features: [],
    confirmed_exclusions: [],
    client_responsibilities: [],
    other_established_details: [],
  };
  const seenPerSection: Record<BriefSectionKey, Set<string>> = {
    confirmed_deliverables: new Set(),
    confirmed_features: new Set(),
    confirmed_exclusions: new Set(),
    client_responsibilities: new Set(),
    other_established_details: new Set(),
  };

  const pushEntry = (section: BriefSectionKey, text: string, meta: BriefEntryMeta) => {
    const key = norm(text);
    if (!key || seenPerSection[section].has(key)) return;
    seenPerSection[section].add(key);
    nextItems[section].push(text);
    nextMeta[section].push(meta);
  };

  const confirmedIds = new Set(confirmed.map((r) => r.id));

  for (const rec of confirmed) {
    const section: BriefSectionKey =
      rec.requirement_type === "exclusion"
        ? "confirmed_exclusions"
        : rec.requirement_type === "deliverable"
        ? "confirmed_deliverables"
        : rec.requirement_type === "feature"
        ? "confirmed_features"
        : rec.requirement_type === "responsibility"
        ? "client_responsibilities"
        : "other_established_details";

    const preservedEdit = editedBySourceId.get(rec.id);
    if (preservedEdit && preservedEdit.section === section) {
      pushEntry(section, preservedEdit.text, preservedEdit.meta);
    } else {
      pushEntry(section, rec.description, {
        provenance: rec.provenance ?? "source_verified",
        source_record_id: rec.id,
        original_text: rec.description,
      });
    }
  }

  // Re-append preserved manual additions with explicit manual provenance.
  for (const section of BRIEF_SECTIONS) {
    for (const entry of preservedManual[section]) {
      pushEntry(section, entry.text, entry.meta);
    }
  }

  // Flag any user-edited brief line whose source record is no longer Confirmed.
  editedBySourceId.forEach((edited, sourceId) => {
    if (!confirmedIds.has(sourceId)) {
      editConflicts.push(
        `Brief edit "${edited.text}" (${sourceId}) was removed from Confirmed sections because ${sourceId} is no longer Confirmed.`
      );
    }
  });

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
    brief: {
      project_objective: existingBrief.project_objective.trim() || TBC,
      confirmed_deliverables: nextItems.confirmed_deliverables,
      confirmed_features: nextItems.confirmed_features,
      confirmed_exclusions: nextItems.confirmed_exclusions,
      client_responsibilities: nextItems.client_responsibilities,
      other_established_details: nextItems.other_established_details,
      open_fields,
      entry_meta: nextMeta,
      objective_meta: existingBrief.objective_meta ?? { provenance: "source_verified" },
    },
    editConflicts,
  };
}

export function buildDeliverablesFromRecords(
  records: RequirementRecord[],
  existingChecklist: DeliverableItem[]
): {
  deliverables_checklist: DeliverableItem[];
  exclusions_list: DeliverableItem[];
  checklistConflicts: string[];
} {
  const existingBySource = new Map<string, DeliverableItem>();
  const manualItems: DeliverableItem[] = [];
  const checklistConflicts: string[] = [];

  for (const item of existingChecklist) {
    if (item.provenance === "manual" || item.source_record_id === "USER") {
      manualItems.push({ ...item, provenance: "manual" });
    } else {
      existingBySource.set(item.source_record_id, item);
    }
  }

  const deliverables_checklist: DeliverableItem[] = [];
  const exclusions_list: DeliverableItem[] = [];
  const seenD = new Set<string>();
  const seenE = new Set<string>();
  const activeConfirmedDeliverableIds = new Set<string>();
  let dIdx = 1;
  let eIdx = 1;

  for (const rec of records) {
    if (rec.classification !== "Confirmed") continue;
    if (rec.is_tentative || rec.is_conflict) continue;

    const key = norm(rec.description);

    if (rec.requirement_type === "exclusion") {
      if (seenE.has(key)) continue;
      seenE.add(key);
      exclusions_list.push({
        id: `EXC-${String(eIdx++).padStart(3, "0")}`,
        label: rec.description,
        source_record_id: rec.id,
        evidence_quote: rec.quote ?? "",
        checked: false,
        provenance: rec.provenance ?? "source_verified",
      });
    } else if (rec.requirement_type === "deliverable") {
      if (seenD.has(key)) continue;
      seenD.add(key);
      activeConfirmedDeliverableIds.add(rec.id);

      const prev = existingBySource.get(rec.id);
      const preserveUserLabel = prev?.provenance === "user_edited";
      deliverables_checklist.push({
        id: `DEL-${String(dIdx++).padStart(3, "0")}`,
        label: preserveUserLabel && prev ? prev.label : rec.description,
        source_record_id: rec.id,
        evidence_quote: rec.quote ?? "",
        checked: prev?.checked ?? false,
        provenance: preserveUserLabel
          ? "user_edited"
          : rec.provenance ?? "source_verified",
        original_label: prev?.original_label ?? rec.description,
      });
    }
  }

  // Warn if a user-edited checklist item had its source record reclassified away from Confirmed.
  existingBySource.forEach((prev, sourceId) => {
    if (
      prev.provenance === "user_edited" &&
      !activeConfirmedDeliverableIds.has(sourceId)
    ) {
      checklistConflicts.push(
        `Checklist edit "${prev.label}" (${sourceId}) is no longer a Confirmed deliverable and was removed from the confirmed list.`
      );
    }
  });

  return {
    deliverables_checklist: [...deliverables_checklist, ...manualItems],
    exclusions_list,
    checklistConflicts,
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
    const provenance = existing?.provenance ?? "source_verified";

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
        provenance:
          prev.provenance === "user_edited" || provenance === "user_edited"
            ? "user_edited"
            : "source_verified",
      });
    } else {
      grouped.set(key, {
        id: "TMP",
        priority,
        question: questionText,
        rationale: rec.reason,
        source_record_ids: [rec.id],
        source_classification: rec.classification,
        provenance,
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
  analysis: AnalyzeResponse,
  extraWarnings: string[] = []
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
  const warnings: string[] = [...extraWarnings];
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
  const leaked: string[] = [];
  let manualBriefCount = 0;
  let editedBriefCount = 0;

  for (const section of BRIEF_SECTIONS) {
    const items = project_brief[section];
    const metas = ensureBriefEntryMeta(project_brief, section, records);
    items.forEach((item, idx) => {
      const meta = metas[idx];
      if (meta?.provenance === "manual") {
        if (item.trim()) manualBriefCount += 1;
        return;
      }
      if (meta?.provenance === "user_edited") {
        editedBriefCount += 1;
      }
      if (meta?.source_record_id) {
        const rec = recordMap.get(meta.source_record_id);
        if (rec && rec.classification !== "Confirmed") {
          leaked.push(`${item} (${rec.id} is ${rec.classification})`);
        }
      } else if (nonConfirmedDescs.has(norm(item))) {
        leaked.push(item);
      }
    });
  }
  checks.push({
    check_name: "No unconfirmed items in brief",
    passed: leaked.length === 0,
    detail:
      leaked.length === 0
        ? "Source-backed brief sections contain only Confirmed records."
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

  // Non-blocking provenance & conflict notices
  const manualChecklistCount = deliverables_checklist.filter(
    (i) => i.provenance === "manual" || i.source_record_id === "USER"
  ).length;
  if (manualBriefCount > 0 || editedBriefCount > 0) {
    const msg = `Project Brief includes ${manualBriefCount} manual addition(s) and ${editedBriefCount} user-edited line(s) — labelled for human review.`;
    warnings.push(msg);
    checks.push({
      check_name: "Brief provenance disclosed",
      passed: true,
      detail: msg,
      severity: "warning",
    });
  }
  if (manualChecklistCount > 0) {
    const msg = `${manualChecklistCount} manually added checklist item(s) are not backed by the client's original request.`;
    warnings.push(msg);
    checks.push({
      check_name: "Checklist manual additions disclosed",
      passed: true,
      detail: msg,
      severity: "warning",
    });
  }
  for (const w of extraWarnings) {
    checks.push({
      check_name: "Regeneration conflict notice",
      passed: true,
      detail: w,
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
  const { brief: project_brief, editConflicts: briefConflicts } =
    buildProjectBriefFromRecords(
      nextRecords,
      analysis.project_brief,
      analysis.records
    );
  const {
    deliverables_checklist,
    exclusions_list,
    checklistConflicts,
  } = buildDeliverablesFromRecords(nextRecords, analysis.deliverables_checklist);
  const clarification_questions = buildQuestionsFromRecords(
    nextRecords,
    analysis.clarification_questions
  );

  const conflicts = [...briefConflicts, ...checklistConflicts];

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
    consistency: evaluateWorkspaceConsistency(nextAnalysis, conflicts),
  };
}
