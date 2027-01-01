import type {
  ClarificationQuestion,
  DeliverableItem,
  ProjectBrief,
} from "./types";

export function formatBriefAsText(brief: ProjectBrief): string {
  const lines: string[] = [];
  lines.push("PROJECT BRIEF");
  lines.push("========================================");
  lines.push(`Objective: ${brief.project_objective}`);
  lines.push("");

  const addSection = (title: string, items: string[]) => {
    lines.push(title.toUpperCase());
    if (items.length === 0) {
      lines.push("- To be confirmed");
    } else {
      items.forEach((item) => lines.push(`- ${item}`));
    }
    lines.push("");
  };

  addSection("Confirmed Deliverables", brief.confirmed_deliverables);
  if (brief.confirmed_features.length > 0) {
    addSection("Confirmed Features", brief.confirmed_features);
  }
  addSection("Confirmed Exclusions", brief.confirmed_exclusions);
  addSection("Client Responsibilities", brief.client_responsibilities);
  if (brief.other_established_details.length > 0) {
    addSection("Other Established Details", brief.other_established_details);
  }

  const openEntries = Object.entries(brief.open_fields);
  if (openEntries.length > 0) {
    lines.push("OPEN ITEMS (TO BE CONFIRMED)");
    openEntries.forEach(([k, v]) => lines.push(`- ${k}: ${v}`));
    lines.push("");
  }

  lines.push("Note: Assembled strictly from confirmed records (subject to human review).");
  return lines.join("\n").trim();
}

export function formatChecklistAsText(
  checklist: DeliverableItem[],
  exclusions: DeliverableItem[]
): string {
  const lines: string[] = [];
  lines.push("DELIVERABLES CHECKLIST");
  lines.push("----------------------------------------");
  const sourceItems = checklist.filter(
    (item) => item.provenance !== "manual" && item.source_record_id !== "USER"
  );
  const manualItems = checklist.filter(
    (item) => item.provenance === "manual" || item.source_record_id === "USER"
  );

  if (sourceItems.length === 0) {
    lines.push("No source-confirmed deliverables extracted.");
  } else {
    sourceItems.forEach((item) => {
      const tag =
        item.provenance === "user_edited" ? " [Edited by reviewer]" : "";
      lines.push(`[${item.checked ? "x" : " "}] ${item.label}${tag}`);
    });
  }

  if (manualItems.length > 0) {
    lines.push("");
    lines.push("MANUALLY ADDED ITEMS (NOT IN ORIGINAL REQUEST)");
    lines.push("----------------------------------------");
    manualItems.forEach((item) => {
      lines.push(
        `[${item.checked ? "x" : " "}] ${item.label} [Manual addition — confirm with client]`
      );
    });
  }

  if (exclusions.length > 0) {
    lines.push("");
    lines.push("EXPLICIT EXCLUSIONS (NOT IN SCOPE)");
    lines.push("----------------------------------------");
    exclusions.forEach((item) => {
      lines.push(`- ${item.label}`);
    });
  }
  return lines.join("\n");
}

export function formatQuestionsAsText(
  questions: ClarificationQuestion[]
): string {
  const lines: string[] = [];
  lines.push("CLARIFICATION QUESTIONS FOR CLIENT");
  lines.push("----------------------------------------");
  (["HIGH", "MEDIUM", "LOW"] as const).forEach((level) => {
    const group = questions.filter((q) => q.priority === level);
    if (group.length === 0) return;
    lines.push("");
    lines.push(`${level} PRIORITY`);
    group.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q.question}`);
    });
  });
  return lines.join("\n").trim();
}
