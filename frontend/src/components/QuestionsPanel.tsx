"use client";

import React from "react";
import { CopyButton } from "./CopyButton";
import { formatQuestionsAsText } from "@/lib/formatters";
import type { ClarificationQuestion, Priority } from "@/lib/types";

interface QuestionsPanelProps {
  questions: ClarificationQuestion[];
  onChangeQuestions: (next: ClarificationQuestion[]) => void;
  onJumpToSource: (recordId: string) => void;
}

const PRIORITY_META: Record<
  Priority,
  { heading: string; desc: string; badge: string }
> = {
  HIGH: {
    heading: "High Priority",
    desc: "Changes scope, deadline, responsibilities, or blocks other work.",
    badge: "border-missing-border bg-missing-bg text-missing-ink",
  },
  MEDIUM: {
    heading: "Medium Priority",
    desc: "Changes how an agreed deliverable must be implemented.",
    badge: "border-unclear-border bg-unclear-bg text-unclear-ink",
  },
  LOW: {
    heading: "Low Priority",
    desc: "Refines preference or presentation without changing scope.",
    badge: "border-rule bg-well text-ink-soft",
  },
};

export function QuestionsPanel({
  questions,
  onChangeQuestions,
  onJumpToSource,
}: QuestionsPanelProps) {
  const updateQuestion = (id: string, value: string) => {
    onChangeQuestions(
      questions.map((q) =>
        q.id === id ? { ...q, question: value, provenance: "user_edited" } : q
      )
    );
  };

  return (
    <section className="border border-rule-strong bg-sheet shadow-folio">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-well/50 px-6 py-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            Generated From Unclear &amp; Missing Records
          </p>
          <h2 className="mt-0.5 font-serif text-3xl text-ink">
            Prioritised Client Questions
          </h2>
        </div>
        <CopyButton
          text={formatQuestionsAsText(questions)}
          label="Copy All Questions"
          size="md"
        />
      </div>

      {questions.length === 0 ? (
        <p className="px-6 py-10 text-center font-serif text-lg italic text-ink-muted">
          No open clarification questions remain.
        </p>
      ) : (
        <div className="divide-y divide-rule">
          {(["HIGH", "MEDIUM", "LOW"] as Priority[]).map((level) => {
            const group = questions.filter((q) => q.priority === level);
            if (group.length === 0) return null;
            const meta = PRIORITY_META[level];

            return (
              <div key={level} className="px-6 py-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${meta.badge}`}
                    >
                      {level}
                    </span>
                    <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
                      {meta.heading}
                    </h3>
                  </div>
                  <p className="text-xs text-ink-muted">{meta.desc}</p>
                </div>

                <div className="mt-4 space-y-3">
                  {group.map((q) => (
                    <div
                      key={q.id}
                      className="border border-rule bg-paper/45 p-3.5"
                    >
                      <div className="flex items-start gap-3">
                        <textarea
                          rows={2}
                          value={q.question}
                          onChange={(e) => updateQuestion(q.id, e.target.value)}
                          aria-label={`Question ${q.id}`}
                          className="flex-1 resize-y border border-transparent bg-transparent text-[15px] leading-snug text-ink focus:border-ink focus:bg-sheet focus:px-2 focus:py-1 focus:outline-none"
                        />
                        <CopyButton text={q.question} label="Copy" />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-rule/70 pt-2 text-[11px] text-ink-muted">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{q.rationale}</span>
                          {q.provenance === "user_edited" && (
                            <span className="border border-rule-strong bg-well px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-soft">
                              User-edited
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {q.source_record_ids.map((rid) => (
                            <button
                              key={rid}
                              type="button"
                              onClick={() => onJumpToSource(rid)}
                              className="border border-rule bg-sheet px-1.5 py-0.5 font-mono text-[10px] text-ink-soft hover:border-ink hover:text-ink"
                            >
                              {rid}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
