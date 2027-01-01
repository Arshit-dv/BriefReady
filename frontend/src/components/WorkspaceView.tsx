"use client";

import React, { useState } from "react";
import { OriginalRequestPanel } from "./OriginalRequestPanel";
import { RequirementsPanel, type ReqTab } from "./RequirementsPanel";
import { ProjectBriefPanel } from "./ProjectBriefPanel";
import { ChecklistPanel } from "./ChecklistPanel";
import { QuestionsPanel } from "./QuestionsPanel";
import {
  evaluateWorkspaceConsistency,
  regenerateFromRecords,
} from "@/lib/workspaceEngine";
import type {
  AnalyzeResponse,
  ClarificationQuestion,
  Classification,
  DeliverableItem,
  HighlightTarget,
  ProjectBrief,
  RequirementRecord,
} from "@/lib/types";

interface WorkspaceViewProps {
  analysis: AnalyzeResponse;
  onUpdateAnalysis: (next: AnalyzeResponse) => void;
}

type MainSection = "requirements" | "brief" | "checklist" | "questions";

export function WorkspaceView({
  analysis,
  onUpdateAnalysis,
}: WorkspaceViewProps) {
  const [section, setSection] = useState<MainSection>("requirements");
  const [reqTab, setReqTab] = useState<ReqTab>("All");
  const [highlight, setHighlight] = useState<HighlightTarget | null>(null);
  const [showConsistency, setShowConsistency] = useState(false);

  const openRequirementsTab = (tab: ReqTab) => {
    setSection("requirements");
    setReqTab(tab);
  };

  const confirmedCount = analysis.records.filter(
    (r) => r.classification === "Confirmed"
  ).length;
  const unclearCount = analysis.records.filter(
    (r) => r.classification === "Unclear"
  ).length;
  const missingCount = analysis.records.filter(
    (r) => r.classification === "Missing"
  ).length;

  const handleUpdateRecord = (
    id: string,
    patch: Partial<Pick<RequirementRecord, "description" | "classification">>
  ) => {
    const nextRecords = analysis.records.map((r) => {
      if (r.id !== id) return r;
      const nextClass: Classification = patch.classification ?? r.classification;
      const wasEdited =
        patch.description !== undefined && patch.description !== r.description;
      return {
        ...r,
        ...patch,
        classification: nextClass,
        priority: nextClass === "Confirmed" ? null : r.priority ?? "MEDIUM",
        provenance: wasEdited
          ? ("user_edited" as const)
          : r.provenance ?? ("source_verified" as const),
      };
    });
    // Regenerate dependent Brief, Checklist, Exclusions, Questions, and Consistency report immediately.
    onUpdateAnalysis(regenerateFromRecords(analysis, nextRecords));
  };

  const handleRebuildOutputs = () => {
    onUpdateAnalysis(regenerateFromRecords(analysis, analysis.records));
  };

  const handleUpdateBrief = (project_brief: ProjectBrief) => {
    const updated: AnalyzeResponse = { ...analysis, project_brief };
    onUpdateAnalysis({
      ...updated,
      consistency: evaluateWorkspaceConsistency(updated),
    });
  };

  const handleUpdateChecklist = (deliverables_checklist: DeliverableItem[]) => {
    const updated: AnalyzeResponse = {
      ...analysis,
      deliverables_checklist,
      summary: {
        ...analysis.summary,
        deliverables_count: deliverables_checklist.length,
      },
    };
    onUpdateAnalysis({
      ...updated,
      consistency: evaluateWorkspaceConsistency(updated),
    });
  };

  const handleUpdateQuestions = (
    clarification_questions: ClarificationQuestion[]
  ) => {
    const updated: AnalyzeResponse = {
      ...analysis,
      clarification_questions,
      summary: {
        ...analysis.summary,
        questions_count: clarification_questions.length,
      },
    };
    onUpdateAnalysis({
      ...updated,
      consistency: evaluateWorkspaceConsistency(updated),
    });
  };

  const handleJumpToSource = (recordId: string) => {
    const target = analysis.records.find((r) => r.id === recordId);
    if (!target) return;
    setSection("requirements");
    setReqTab(target.classification);
    if (target.classification !== "Missing" && target.evidence.length > 0) {
      setHighlight({
        spans: target.evidence.map((e) => ({
          start: e.char_start,
          end: e.char_end,
          label: target.description,
        })),
        tone: target.classification === "Confirmed" ? "confirmed" : "unclear",
        sourceId: target.id,
      });
    } else {
      setHighlight(null);
    }
  };

  const navItems: Array<{ id: MainSection; label: string; count: number }> = [
    {
      id: "requirements",
      label: "Requirements",
      count: analysis.records.length,
    },
    {
      id: "brief",
      label: "Project Brief",
      count:
        analysis.project_brief.confirmed_deliverables.length +
        analysis.project_brief.confirmed_features.length,
    },
    {
      id: "checklist",
      label: "Deliverables",
      count: analysis.deliverables_checklist.length,
    },
    {
      id: "questions",
      label: "Client Questions",
      count: analysis.clarification_questions.length,
    },
  ];

  return (
    <main className="mx-auto max-w-[1440px] px-5 pb-20 pt-6 sm:px-8">
      {/* Demo / Verification Notice Banner */}
      {analysis.notice && (
        <div
          className={`mb-5 flex flex-wrap items-center justify-between gap-3 border px-4 py-2.5 text-xs ${
            analysis.mode === "demo"
              ? "border-unclear-border bg-unclear-bg text-unclear-ink"
              : "border-rule-strong bg-well text-ink-soft"
          }`}
        >
          <div>
            <span className="font-mono uppercase tracking-[0.1em] font-semibold">
              {analysis.mode === "demo" ? "Demo Mode · " : "Verification Notice · "}
            </span>
            <span>{analysis.notice}</span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em]">
            {analysis.analysis_id} · {analysis.model}
          </span>
        </div>
      )}

      {/* Editorial Metrics Strip (clickable navigation cards) */}
      <section className="mb-6 grid grid-cols-2 border border-rule bg-sheet sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => openRequirementsTab("All")}
          className={`border-b border-r border-rule px-4 py-3.5 text-left transition-colors hover:bg-well/60 focus:outline-none lg:border-b-0 ${
            section === "requirements" && reqTab === "All" ? "bg-well/70" : ""
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Total Extracted
          </p>
          <p className="mt-1 font-serif text-3xl leading-none text-ink">
            {analysis.records.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => openRequirementsTab("Confirmed")}
          className={`border-b border-rule px-4 py-3.5 text-left transition-colors hover:bg-confirmed-bg/60 focus:outline-none sm:border-r lg:border-b-0 ${
            section === "requirements" && reqTab === "Confirmed" ? "bg-confirmed-bg/70" : ""
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-confirmed-ink">
            Confirmed
          </p>
          <p className="mt-1 font-serif text-3xl leading-none text-confirmed-ink">
            {confirmedCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => openRequirementsTab("Unclear")}
          className={`border-b border-r border-rule px-4 py-3.5 text-left transition-colors hover:bg-unclear-bg/60 focus:outline-none lg:border-b-0 ${
            section === "requirements" && reqTab === "Unclear" ? "bg-unclear-bg/70" : ""
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-unclear-ink">
            Unclear
          </p>
          <p className="mt-1 font-serif text-3xl leading-none text-unclear-ink">
            {unclearCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => openRequirementsTab("Missing")}
          className={`border-b border-rule px-4 py-3.5 text-left transition-colors hover:bg-missing-bg/60 focus:outline-none lg:border-b-0 lg:border-r ${
            section === "requirements" && reqTab === "Missing" ? "bg-missing-bg/70" : ""
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-missing-ink">
            Missing
          </p>
          <p className="mt-1 font-serif text-3xl leading-none text-missing-ink">
            {missingCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => openRequirementsTab("Vague")}
          className={`border-r border-rule px-4 py-3.5 text-left transition-colors hover:bg-well/60 focus:outline-none ${
            section === "requirements" && reqTab === "Vague" ? "bg-well/70" : ""
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Vague Flags
          </p>
          <p className="mt-1 font-serif text-3xl leading-none text-ink">
            {analysis.vague_terms.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setShowConsistency((s) => !s)}
          className={`px-4 py-3.5 text-left transition-colors hover:bg-well/60 focus:outline-none ${
            showConsistency ? "bg-well/70" : ""
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Consistency
          </p>
          <p
            className={`mt-1.5 font-mono text-xs uppercase tracking-[0.08em] ${
              analysis.consistency.passed
                ? "text-confirmed-ink"
                : "text-missing-ink"
            }`}
          >
            {analysis.consistency.passed
              ? `${analysis.consistency.checks.filter((c) => c.severity !== "warning").length}/${analysis.consistency.checks.filter((c) => c.severity !== "warning").length} Passed${analysis.consistency.warnings.length > 0 ? " *" : ""}`
              : "Blocking Issue"}
          </p>
        </button>
      </section>

      {/* Expandable Consistency Validation Report */}
      {showConsistency && (
        <section className="mb-6 border border-rule bg-sheet px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2.5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
              Programmatic Consistency Checks
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRebuildOutputs}
                className="border border-rule bg-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-soft hover:border-ink hover:text-ink"
              >
                Rebuild outputs from records
              </button>
              <button
                type="button"
                onClick={() => setShowConsistency(false)}
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted hover:text-ink"
              >
                Close
              </button>
            </div>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {analysis.consistency.checks.map((chk) => (
              <li
                key={chk.check_name}
                className="flex items-start justify-between gap-3 border border-rule bg-paper/50 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-medium text-ink">{chk.check_name}</p>
                  <p className="mt-0.5 text-ink-muted">{chk.detail}</p>
                </div>
                <span
                  className={`shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] ${
                    chk.severity === "warning"
                      ? "text-unclear-ink"
                      : chk.passed
                      ? "text-confirmed-ink"
                      : "text-missing-ink"
                  }`}
                >
                  {chk.severity === "warning"
                    ? "Note"
                    : chk.passed
                    ? "Pass"
                    : "Fail"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Primary Split-Pane Workspace */}
      <div className="grid gap-6 lg:grid-cols-[0.40fr_0.60fr] lg:items-start">
        <OriginalRequestPanel
          originalText={analysis.original_text}
          highlight={highlight}
          onClearHighlight={() => setHighlight(null)}
        />

        <div className="min-w-0 space-y-5">
          {/* Primary Section Switcher */}
          <nav
            aria-label="Workspace sections"
            className="flex flex-wrap gap-2 border-b border-rule-strong pb-3"
          >
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`inline-flex items-center gap-2 border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                    active
                      ? "border-ink bg-ink text-paper"
                      : "border-rule bg-sheet text-ink-soft hover:border-ink hover:text-ink"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`text-[10px] ${
                      active ? "text-paper/75" : "text-ink-muted"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>

          {section === "requirements" && (
            <RequirementsPanel
              records={analysis.records}
              vagueTerms={analysis.vague_terms}
              rejectedRecords={analysis.rejected_records}
              activeTab={reqTab}
              onTabChange={setReqTab}
              activeHighlightId={highlight?.sourceId ?? null}
              onHighlight={setHighlight}
              onUpdateRecord={handleUpdateRecord}
            />
          )}

          {section === "brief" && (
            <ProjectBriefPanel
              brief={analysis.project_brief}
              records={analysis.records}
              onChangeBrief={handleUpdateBrief}
            />
          )}

          {section === "checklist" && (
            <ChecklistPanel
              checklist={analysis.deliverables_checklist}
              exclusions={analysis.exclusions_list}
              onChangeChecklist={handleUpdateChecklist}
            />
          )}

          {section === "questions" && (
            <QuestionsPanel
              questions={analysis.clarification_questions}
              onChangeQuestions={handleUpdateQuestions}
              onJumpToSource={handleJumpToSource}
            />
          )}
        </div>
      </div>
    </main>
  );
}
