import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const outDir = path.join(frontendRoot, ".test-dist");

// Compile only pure lib modules into CommonJS/ES temp output for Node testing.
function loadModules() {
  fs.rmSync(outDir, { recursive: true, force: true });
  const tscBin = path.join(
    frontendRoot,
    "node_modules",
    "typescript",
    "bin",
    "tsc"
  );
  execFileSync(
    process.execPath,
    [
      tscBin,
      "--types",
      "node",
      "--module",
      "commonjs",
      "--moduleResolution",
      "node",
      "--target",
      "ES2020",
      "--esModuleInterop",
      "--outDir",
      outDir,
      path.join(frontendRoot, "src", "lib", "workspaceEngine.ts"),
      path.join(frontendRoot, "src", "lib", "formatters.ts"),
      path.join(frontendRoot, "src", "lib", "types.ts"),
    ],
    { stdio: "inherit" }
  );

  // Use dynamic import via createRequire so ESM test file loads compiled CJS cleanly.
  return import("node:module").then(({ createRequire }) => {
    const req = createRequire(import.meta.url);
    return {
      workspaceEngine: req(path.join(outDir, "workspaceEngine.js")),
      formatters: req(path.join(outDir, "formatters.js")),
    };
  });
}

function makeBaseAnalysis() {
  return {
    analysis_id: "BR-TEST",
    original_text:
      "We need a home page and a contact form. Maybe add online ordering later.",
    mode: "live",
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    notice: null,
    summary: {
      total_requirements: 3,
      confirmed_count: 2,
      unclear_count: 1,
      missing_count: 0,
      vague_term_count: 0,
      rejected_count: 0,
      questions_count: 1,
      deliverables_count: 2,
    },
    records: [
      {
        id: "REQ-001",
        description: "Home page",
        quote: "home page",
        evidence: [
          { quote: "home page", char_start: 10, char_end: 19, verified: true },
        ],
        classification: "Confirmed",
        reason: "Explicit deliverable",
        clarification_needed: null,
        priority: null,
        requirement_type: "deliverable",
        is_conflict: false,
        is_tentative: false,
        verification_status: "verified",
        provenance: "source_verified",
      },
      {
        id: "REQ-002",
        description: "Contact form",
        quote: "contact form",
        evidence: [
          { quote: "contact form", char_start: 26, char_end: 38, verified: true },
        ],
        classification: "Confirmed",
        reason: "Explicit deliverable",
        clarification_needed: null,
        priority: null,
        requirement_type: "deliverable",
        is_conflict: false,
        is_tentative: false,
        verification_status: "verified",
        provenance: "source_verified",
      },
      {
        id: "REQ-003",
        description: "Online ordering",
        quote: "Maybe add online ordering later",
        evidence: [
          {
            quote: "Maybe add online ordering later",
            char_start: 40,
            char_end: 71,
            verified: true,
          },
        ],
        classification: "Unclear",
        reason: "Tentative wording",
        clarification_needed: "Should online ordering be included in phase 1?",
        priority: "HIGH",
        requirement_type: "feature",
        is_conflict: false,
        is_tentative: true,
        verification_status: "verified",
        provenance: "source_verified",
      },
    ],
    rejected_records: [],
    vague_terms: [],
    project_brief: {
      project_objective: "Build a website",
      confirmed_deliverables: ["Home page", "Contact form"],
      confirmed_features: [],
      confirmed_exclusions: [],
      client_responsibilities: [],
      other_established_details: [],
      open_fields: { "Online ordering": "To be confirmed" },
      objective_meta: { provenance: "source_verified" },
      entry_meta: {
        confirmed_deliverables: [
          {
            provenance: "source_verified",
            source_record_id: "REQ-001",
            original_text: "Home page",
          },
          {
            provenance: "source_verified",
            source_record_id: "REQ-002",
            original_text: "Contact form",
          },
        ],
      },
    },
    deliverables_checklist: [
      {
        id: "DEL-001",
        label: "Home page",
        source_record_id: "REQ-001",
        evidence_quote: "home page",
        checked: false,
        provenance: "source_verified",
      },
      {
        id: "DEL-002",
        label: "Contact form",
        source_record_id: "REQ-002",
        evidence_quote: "contact form",
        checked: false,
        provenance: "source_verified",
      },
    ],
    exclusions_list: [],
    clarification_questions: [
      {
        id: "Q-001",
        priority: "HIGH",
        question: "Should online ordering be included in phase 1?",
        rationale: "Tentative wording",
        source_record_ids: ["REQ-003"],
        source_classification: "Unclear",
        provenance: "source_verified",
      },
    ],
    consistency: { passed: true, checks: [], warnings: [] },
  };
}

let workspaceEngine;
let formatters;

test.before(async () => {
  const mods = await loadModules();
  workspaceEngine = mods.workspaceEngine;
  formatters = mods.formatters;
});

test.after(() => {
  fs.rmSync(outDir, { recursive: true, force: true });
});

test("preserves manual & user-edited brief entries and objective provenance across regeneration", () => {
  const analysis = makeBaseAnalysis();
  analysis.project_brief.project_objective = "Build a custom bakery website";
  analysis.project_brief.objective_meta = {
    provenance: "user_edited",
    original_text: "Build a website",
  };
  analysis.project_brief.confirmed_deliverables = [
    "Custom Home page",
    "Contact form",
    "Manual Brand Kit",
  ];
  analysis.project_brief.entry_meta.confirmed_deliverables = [
    {
      provenance: "user_edited",
      source_record_id: "REQ-001",
      original_text: "Home page",
    },
    {
      provenance: "source_verified",
      source_record_id: "REQ-002",
      original_text: "Contact form",
    },
    { provenance: "manual" },
  ];

  // Reclassify Contact form from Confirmed -> Unclear
  const nextRecords = analysis.records.map((r) =>
    r.id === "REQ-002"
      ? { ...r, classification: "Unclear", priority: "HIGH" }
      : r
  );
  const regen = workspaceEngine.regenerateFromRecords(analysis, nextRecords);

  assert.equal(regen.project_brief.project_objective, "Build a custom bakery website");
  assert.equal(regen.project_brief.objective_meta.provenance, "user_edited");
  assert.ok(regen.project_brief.confirmed_deliverables.includes("Custom Home page"));
  assert.ok(regen.project_brief.confirmed_deliverables.includes("Manual Brand Kit"));
  assert.ok(!regen.project_brief.confirmed_deliverables.includes("Contact form"));
  assert.equal(regen.consistency.passed, true);
  assert.ok(regen.consistency.warnings.length >= 1);
});

test("preserves checklist checked states, edited labels, and manual additions across regeneration", () => {
  const analysis = makeBaseAnalysis();
  analysis.deliverables_checklist = [
    {
      ...analysis.deliverables_checklist[0],
      label: "Custom Home Label",
      checked: true,
      provenance: "user_edited",
      original_label: "Home page",
    },
    analysis.deliverables_checklist[1],
    {
      id: "DEL-USER-01",
      label: "Manual Style Guide",
      source_record_id: "USER",
      evidence_quote: "Not stated in original client request",
      checked: true,
      provenance: "manual",
    },
  ];

  const nextRecords = analysis.records.map((r) =>
    r.id === "REQ-002"
      ? { ...r, classification: "Unclear", priority: "HIGH" }
      : r
  );
  const regen = workspaceEngine.regenerateFromRecords(analysis, nextRecords);

  const homeItem = regen.deliverables_checklist.find(
    (i) => i.source_record_id === "REQ-001"
  );
  const manualItem = regen.deliverables_checklist.find(
    (i) => i.provenance === "manual"
  );
  assert.ok(homeItem);
  assert.equal(homeItem.label, "Custom Home Label");
  assert.equal(homeItem.checked, true);
  assert.equal(homeItem.provenance, "user_edited");
  assert.ok(manualItem);
  assert.equal(manualItem.label, "Manual Style Guide");
  assert.equal(manualItem.checked, true);
  assert.ok(
    !regen.deliverables_checklist.some((i) => i.source_record_id === "REQ-002")
  );
});

test("preserves user-edited clarification questions across regeneration", () => {
  const analysis = makeBaseAnalysis();
  analysis.clarification_questions[0] = {
    ...analysis.clarification_questions[0],
    question: "Custom edited question about online ordering?",
    provenance: "user_edited",
  };

  const nextRecords = analysis.records.map((r) =>
    r.id === "REQ-002"
      ? { ...r, classification: "Unclear", priority: "HIGH" }
      : r
  );
  const regen = workspaceEngine.regenerateFromRecords(analysis, nextRecords);

  const q = regen.clarification_questions.find((item) =>
    item.source_record_ids.includes("REQ-003")
  );
  assert.ok(q);
  assert.equal(q.question, "Custom edited question about online ordering?");
  assert.equal(q.provenance, "user_edited");
});

test("flags reclassification conflict when user-edited brief/checklist item leaves Confirmed", () => {
  const analysis = makeBaseAnalysis();
  analysis.project_brief.confirmed_deliverables[1] = "Edited Contact Form";
  analysis.project_brief.entry_meta.confirmed_deliverables[1] = {
    provenance: "user_edited",
    source_record_id: "REQ-002",
    original_text: "Contact form",
  };
  analysis.deliverables_checklist[1] = {
    ...analysis.deliverables_checklist[1],
    label: "Edited Contact Checklist",
    provenance: "user_edited",
    original_label: "Contact form",
  };

  const nextRecords = analysis.records.map((r) =>
    r.id === "REQ-002"
      ? { ...r, classification: "Unclear", priority: "HIGH" }
      : r
  );
  const regen = workspaceEngine.regenerateFromRecords(analysis, nextRecords);

  assert.ok(
    regen.consistency.warnings.some((w) => w.includes("Edited Contact Form"))
  );
  assert.ok(
    regen.consistency.warnings.some((w) =>
      w.includes("Edited Contact Checklist")
    )
  );
});

test("exports retain provenance tags and remove blanket source-verified claim", () => {
  const analysis = makeBaseAnalysis();
  analysis.project_brief.project_objective = "Updated objective";
  analysis.project_brief.objective_meta = {
    provenance: "user_edited",
    original_text: "Build a website",
  };
  analysis.project_brief.confirmed_deliverables.push("Manual Brand Kit");
  analysis.project_brief.entry_meta.confirmed_deliverables.push({
    provenance: "manual",
  });
  analysis.project_brief.confirmed_deliverables[0] = "Edited Home page";
  analysis.project_brief.entry_meta.confirmed_deliverables[0] = {
    provenance: "user_edited",
    source_record_id: "REQ-001",
    original_text: "Home page",
  };

  const exportedBrief = formatters.formatBriefAsText(
    analysis.project_brief,
    analysis.records
  );
  assert.ok(exportedBrief.includes("[Edited by reviewer]"));
  assert.ok(exportedBrief.includes("[Manual addition — confirm with client]"));
  assert.ok(!exportedBrief.includes("Assembled from source-verified"));

  const cleanBase = makeBaseAnalysis();
  const cleanExport = formatters.formatBriefAsText(
    cleanBase.project_brief,
    cleanBase.records
  );
  assert.ok(cleanExport.includes("Assembled from source-verified"));
});

test("consistency gate blocks Unclear items leaked into confirmed brief sections", () => {
  const analysis = makeBaseAnalysis();
  // Force an Unclear item into confirmed_deliverables
  analysis.project_brief.confirmed_deliverables.push("Online ordering");
  analysis.project_brief.entry_meta.confirmed_deliverables.push({
    provenance: "source_verified",
    source_record_id: "REQ-003",
    original_text: "Online ordering",
  });

  const report = workspaceEngine.evaluateWorkspaceConsistency(analysis);
  assert.equal(report.passed, false);
  const check = report.checks.find(
    (c) => c.check_name === "No unconfirmed items in brief"
  );
  assert.ok(check);
  assert.equal(check.passed, false);
  assert.equal(check.severity, "blocking");
});
