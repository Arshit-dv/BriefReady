"use client";

import React, { useState } from "react";
import { CopyButton } from "./CopyButton";
import { formatChecklistAsText } from "@/lib/formatters";
import type { DeliverableItem } from "@/lib/types";

interface ChecklistPanelProps {
  checklist: DeliverableItem[];
  exclusions: DeliverableItem[];
  onChangeChecklist: (next: DeliverableItem[]) => void;
}

export function ChecklistPanel({
  checklist,
  exclusions,
  onChangeChecklist,
}: ChecklistPanelProps) {
  const [newLabel, setNewLabel] = useState("");

  const toggleItem = (id: string) => {
    onChangeChecklist(
      checklist.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      )
    );
  };

  const updateLabel = (id: string, label: string) => {
    onChangeChecklist(
      checklist.map((item) =>
        item.id === id
          ? {
              ...item,
              label,
              original_label: item.original_label ?? item.label,
              provenance:
                item.provenance === "manual" || item.source_record_id === "USER"
                  ? "manual"
                  : "user_edited",
            }
          : item
      )
    );
  };

  const removeItem = (id: string) => {
    onChangeChecklist(checklist.filter((item) => item.id !== id));
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const nextNum = checklist.length + 1;
    onChangeChecklist([
      ...checklist,
      {
        id: `DEL-USER-${String(nextNum).padStart(2, "0")}`,
        label: trimmed,
        source_record_id: "USER",
        evidence_quote: "Not stated in original client request",
        checked: false,
        provenance: "manual",
      },
    ]);
    setNewLabel("");
  };

  const doneCount = checklist.filter((i) => i.checked).length;

  return (
    <div className="space-y-6">
      <section className="border border-rule-strong bg-sheet shadow-folio">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-well/50 px-6 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-confirmed-ink">
              Confirmed Deliverables Only
            </p>
            <h2 className="mt-0.5 font-serif text-3xl text-ink">
              Deliverables Checklist
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-ink-muted">
              {doneCount} / {checklist.length} checked
            </span>
            <CopyButton
              text={formatChecklistAsText(checklist, exclusions)}
              label="Copy Checklist"
            />
          </div>
        </div>

        <div className="divide-y divide-rule px-6 py-2">
          {checklist.length === 0 ? (
            <p className="py-8 text-center font-serif text-lg italic text-ink-muted">
              No confirmed deliverables were extracted from this request.
            </p>
          ) : (
            checklist.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-3 py-3.5"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => toggleItem(item.id)}
                  aria-label={`Mark ${item.label}`}
                  className="mt-1 h-4 w-4 accent-confirmed-ink"
                />
                <div className="min-w-0 flex-1">
                  <input
                    value={item.label}
                    onChange={(e) => updateLabel(item.id, e.target.value)}
                    className={`w-full border-b border-transparent bg-transparent text-[15px] focus:border-ink focus:outline-none ${
                      item.checked
                        ? "text-ink-muted line-through"
                        : "text-ink font-medium"
                    }`}
                  />
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-muted">
                    {item.provenance === "manual" || item.source_record_id === "USER" ? (
                      <span className="border border-unclear-border bg-unclear-bg px-1.5 py-0.5 uppercase tracking-[0.06em] text-unclear-ink">
                        Manual addition
                      </span>
                    ) : item.provenance === "user_edited" ? (
                      <span className="border border-rule-strong bg-well px-1.5 py-0.5 uppercase tracking-[0.06em] text-ink-soft">
                        User-edited
                      </span>
                    ) : (
                      <span className="border border-confirmed-border bg-confirmed-bg px-1.5 py-0.5 uppercase tracking-[0.06em] text-confirmed-ink">
                        Source-verified
                      </span>
                    )}
                    <span>{item.source_record_id}</span>
                    <span className="text-rule-strong">/</span>
                    <span className="italic">
                      {item.provenance === "manual" || item.source_record_id === "USER"
                        ? item.evidence_quote
                        : `“${item.evidence_quote}”`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted hover:text-missing-ink"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={addItem}
          className="flex flex-col gap-2 border-t border-rule bg-paper/70 px-6 py-3.5 sm:flex-row"
        >
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Add a deliverable manually after confirming with client..."
            className="flex-1 border border-rule bg-sheet px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
          />
          <button
            type="submit"
            className="border border-ink bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper hover:bg-confirmed-ink hover:border-confirmed-ink"
          >
            Add Item
          </button>
        </form>
      </section>

      {/* Explicitly Separated Exclusions */}
      <section className="border border-missing-border bg-missing-bg/35 px-6 py-5">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-missing-ink">
            Explicit Exclusions — Kept Out Of Checklist
          </h3>
          <span className="font-mono text-[11px] text-missing-ink">
            {exclusions.length}
          </span>
        </div>
        {exclusions.length === 0 ? (
          <p className="mt-2 text-xs text-ink-muted">
            No explicit exclusions were stated in the request.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {exclusions.map((exc) => (
              <li
                key={exc.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-missing-border/50 pb-2 text-sm last:border-b-0 last:pb-0"
              >
                <span className="font-medium text-ink">{exc.label}</span>
                <span className="font-mono text-[11px] italic text-missing-ink">
                  &ldquo;{exc.evidence_quote}&rdquo; ({exc.source_record_id})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
