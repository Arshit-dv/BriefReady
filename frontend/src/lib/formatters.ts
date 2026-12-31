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

  lines.push("Note: Assembled strictly from verified, confirmed client statements.");
  return lines.join("\n").trim();
}

export function formatChecklistAsText(
  checklist: DeliverableItem[],
  exclusions: DeliverableItem[]
): string {
  const lines: string[] = [];
  lines.push("DELIVERABLES CHECKLIST (CONFIRMED ONLY)");
  lines.push("----------------------------------------");
  if (checklist.length === 0) {
    lines.push("No confirmed deliverables extracted yet.");
  } else {
    checklist.forEach((item) => {
      lines.push(`[${item.checked ? "x" : " "}] ${item.label}`);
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
