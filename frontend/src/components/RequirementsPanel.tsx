"use client";

import React, { useState } from "react";
import type {
  Classification,
  HighlightTarget,
  RejectedRecord,
  RequirementRecord,
  VagueTermFlag,
} from "@/lib/types";

export type ReqTab = "All" | "Confirmed" | "Unclear" | "Missing" | "Vague" | "Rejected";

interface RequirementsPanelProps {
  records: RequirementRecord[];
  vagueTerms: VagueTermFlag[];
  rejectedRecords: RejectedRecord[];
  activeTab: ReqTab;
  onTabChange: (tab: ReqTab) => void;
  activeHighlightId: string | null;
  onHighlight: (target: HighlightTarget) => void;
  onUpdateRecord: (
    id: string,
    patch: Partial<Pick<RequirementRecord, "description" | "classification">>
  ) => void;
}

const BADGE_STYLE: Record<Classification, string> = {
  Confirmed: "border-confirmed-border bg-confirmed-bg text-confirmed-ink",
  Unclear: "border-unclear-border bg-unclear-bg text-unclear-ink",
  Missing: "border-missing-border bg-missing-bg text-missing-ink",
};

export function RequirementsPanel({
  records,
  vagueTerms,
  rejectedRecords,
  activeTab: tab,
  onTabChange: setTab,
  activeHighlightId,
  onHighlight,
  onUpdateRecord,
}: RequirementsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftDesc, setDraftDesc] = useState<string>("");

  const confirmed = records.filter((r) => r.classification === "Confirmed");
  const unclear = records.filter((r) => r.classification === "Unclear");
  const missing = records.filter((r) => r.classification === "Missing");

  const startEdit = (rec: RequirementRecord) => {
    setEditingId(rec.id);
    setDraftDesc(rec.description);
  };

  const commitEdit = (id: string) => {
    const trimmed = draftDesc.trim();
    if (trimmed) {
      onUpdateRecord(id, { description: trimmed });
    }
    setEditingId(null);
  };

  const tabs: Array<{ id: ReqTab; label: string; count: number; accent: string }> = [
    { id: "All", label: "All", count: records.length, accent: "text-ink" },
    { id: "Confirmed", label: "Confirmed", count: confirmed.length, accent: "text-confirmed-ink" },
    { id: "Unclear", label: "Unclear", count: unclear.length, accent: "text-unclear-ink" },
    { id: "Missing", label: "Missing", count: missing.length, accent: "text-missing-ink" },
    { id: "Vague", label: "Vague terms", count: vagueTerms.length, accent: "text-ink-soft" },
  ];
  if (rejectedRecords.length > 0) {
    tabs.push({
      id: "Rejected",
      label: "Rejected quotes",
      count: rejectedRecords.length,
      accent: "text-missing-ink",
    });
  }

  const displayedRecords =
    tab === "All"
      ? records
      : tab === "Confirmed"
      ? confirmed
      : tab === "Unclear"
      ? unclear
      : missing;

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap border-b border-rule">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm transition-colors ${
                active
                  ? "border-ink font-medium text-ink"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              <span>{t.label}</span>
              <span className={`font-mono text-[11px] ${active ? t.accent : "text-ink-muted"}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Requirement Cards */}
      {(tab === "All" || tab === "Confirmed" || tab === "Unclear" || tab === "Missing") && (
        <div className="space-y-3">
          {displayedRecords.length === 0 ? (
            <div className="border border-dashed border-rule-strong bg-sheet/60 px-6 py-10 text-center text-sm text-ink-muted">
              {tab === "All"
                ? "No requirement records extracted."
                : `No records currently classified as ${tab}.`}
            </div>
          ) : (
            displayedRecords.map((rec) => {
              const isHighlighted = activeHighlightId === rec.id;
              return (
                <article
                  key={rec.id}
                  className={`border bg-sheet p-4 transition-colors ${
                    isHighlighted
                      ? rec.classification === "Confirmed"
                        ? "border-confirmed-ink ring-1 ring-confirmed-border"
                        : "border-unclear-ink ring-1 ring-unclear-border"
                      : "border-rule hover:border-rule-strong"
                  }`}
                >
                  {/* Card Top Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-ink-muted">
                        {rec.id}
                      </span>
                      <span
                        className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${BADGE_STYLE[rec.classification]}`}
                      >
                        {rec.classification}
                      </span>
                      <span className="border border-rule bg-well/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-soft">
                        {rec.requirement_type}
                      </span>
                      {rec.is_conflict && (
                        <span className="border border-unclear-border bg-unclear-bg px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-unclear-ink">
                          Conflict
                        </span>
                      )}
                      {rec.is_tentative && (
                        <span className="border border-unclear-border bg-unclear-bg px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-unclear-ink">
                          Tentative
                        </span>
                      )}
                      {rec.priority && rec.classification !== "Confirmed" && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                          Priority: {rec.priority}
                        </span>
                      )}
                      {rec.provenance === "user_edited" && (
                        <span className="border border-rule-strong bg-well px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-soft">
                          User-edited
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Reclassify ${rec.id}`}
                        value={rec.classification}
                        onChange={(e) =>
                          onUpdateRecord(rec.id, {
                            classification: e.target.value as Classification,
                          })
                        }
                        className="border border-rule bg-paper px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-soft focus:border-ink focus:outline-none"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Unclear">Unclear</option>
                        <option value="Missing">Missing</option>
                      </select>
                      {editingId !== rec.id && (
                        <button
                          type="button"
                          onClick={() => startEdit(rec)}
                          className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted hover:text-ink"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <div className="mt-3">
                    {editingId === rec.id ? (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          value={draftDesc}
                          onChange={(e) => setDraftDesc(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitEdit(rec.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 border border-ink bg-paper px-2.5 py-1.5 text-sm text-ink focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitEdit(rec.id)}
                          className="border border-ink bg-ink px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-paper"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="border border-rule px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-soft"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-[15px] font-medium text-ink">
                        {rec.description}
                      </h3>
                    )}
                  </div>

                  {/* Evidence Quotes (only Confirmed & Unclear) */}
                  {rec.classification !== "Missing" && rec.evidence.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {rec.evidence.map((span, idx) => (
                        <button
                          key={`${rec.id}-ev-${idx}`}
                          type="button"
                          onClick={() =>
                            onHighlight({
                              spans: rec.evidence.map((e) => ({
                                start: e.char_start,
                                end: e.char_end,
                                label: rec.description,
                              })),
                              tone:
                                rec.classification === "Confirmed"
                                  ? "confirmed"
                                  : "unclear",
                              sourceId: rec.id,
                            })
                          }
                          className={`group flex w-full items-start justify-between gap-3 border-l-2 px-3 py-2 text-left transition-colors ${
                            rec.classification === "Confirmed"
                              ? "border-confirmed-ink bg-confirmed-bg/60 hover:bg-confirmed-bg"
                              : "border-unclear-ink bg-unclear-bg/70 hover:bg-unclear-bg"
                          }`}
                        >
                          <span className="font-serif text-[16px] italic leading-snug text-ink">
                            &ldquo;{span.quote}&rdquo;
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-ink-muted group-hover:text-ink">
                            [{span.char_start}–{span.char_end}]
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {rec.classification === "Missing" && (
                    <p className="mt-2 font-mono text-[11px] text-missing-ink">
                      No source quote attached — decision is absent from the original request.
                    </p>
                  )}

                  {/* Reason & Clarification */}
                  <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                    <span className="font-mono uppercase tracking-[0.06em] text-ink-muted">
                      Why:{" "}
                    </span>
                    {rec.reason}
                  </p>
                  {rec.clarification_needed && rec.classification !== "Confirmed" && (
                    <p className="mt-1.5 text-xs leading-relaxed text-ink">
                      <span className="font-mono uppercase tracking-[0.06em] text-ink-muted">
                        Clarification:{" "}
                      </span>
                      {rec.clarification_needed}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Vague Terms Section (shown on Vague tab and at bottom of All tab) */}
      {(tab === "Vague" || (tab === "All" && vagueTerms.length > 0)) && (
        <div className={tab === "All" ? "space-y-3 border-t border-rule pt-4" : "space-y-3"}>
          {tab === "All" && (
            <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              Vague Terms ({vagueTerms.length})
            </h3>
          )}
          {vagueTerms.length === 0 ? (
            <div className="border border-dashed border-rule-strong bg-sheet/60 px-6 py-10 text-center text-sm text-ink-muted">
              No contextually ambiguous expressions flagged.
            </div>
          ) : (
            vagueTerms.map((vt) => (
              <article
                key={vt.id}
                className="border border-rule bg-sheet p-4 transition-colors hover:border-rule-strong"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-muted">
                      {vt.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (vt.char_start !== null && vt.char_end !== null) {
                          onHighlight({
                            spans: [
                              {
                                start: vt.char_start,
                                end: vt.char_end,
                                label: vt.expression,
                              },
                            ],
                            tone: "vague",
                            sourceId: vt.id,
                          });
                        }
                      }}
                      className="border border-unclear-border bg-unclear-bg px-2 py-0.5 font-serif text-base italic text-unclear-ink hover:border-unclear-ink"
                    >
                      &ldquo;{vt.expression}&rdquo;
                    </button>
                  </div>
                  {vt.char_start !== null && vt.char_end !== null && (
                    <span className="font-mono text-[10px] text-ink-muted">
                      [{vt.char_start}–{vt.char_end}]
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-ink-soft">
                  <span className="font-mono uppercase tracking-[0.06em] text-ink-muted">
                    Why ambiguous:{" "}
                  </span>
                  {vt.why_ambiguous}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">
                  <span className="font-mono uppercase tracking-[0.06em] text-ink-muted">
                    Decision needed:{" "}
                  </span>
                  {vt.decision_needed}
                </p>
              </article>
            ))
          )}
        </div>
      )}

      {/* Rejected Quotes Tab */}
      {tab === "Rejected" && (
        <div className="space-y-3">
          {rejectedRecords.map((rej) => (
            <article
              key={rej.id}
              className="border border-missing-border bg-missing-bg/60 p-4"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-missing-ink">
                  {rej.id}
                </span>
                <span className="border border-missing-border bg-sheet px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-missing-ink">
                  Excluded by verifier
                </span>
              </div>
              <h3 className="mt-2 text-sm font-medium text-ink">
                {rej.description}
              </h3>
              {rej.attempted_quote && (
                <p className="mt-1 font-mono text-xs text-missing-ink">
                  Rejected quote: &ldquo;{rej.attempted_quote}&rdquo;
                </p>
              )}
              <p className="mt-1.5 text-xs text-ink-soft">{rej.reason}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
