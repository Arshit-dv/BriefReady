"use client";

import React from "react";
import { CopyButton } from "./CopyButton";
import { formatBriefAsText } from "@/lib/formatters";
import type { ProjectBrief } from "@/lib/types";

interface ProjectBriefPanelProps {
  brief: ProjectBrief;
  onChangeBrief: (next: ProjectBrief) => void;
}

function EditableListSection({
  title,
  emptyLabel,
  items,
  tone = "default",
  onChange,
}: {
  title: string;
  emptyLabel: string;
  items: string[];
  tone?: "default" | "exclusion" | "confirmed";
  onChange: (next: string[]) => void;
}) {
  const headingTone =
    tone === "exclusion"
      ? "text-missing-ink"
      : tone === "confirmed"
      ? "text-confirmed-ink"
      : "text-ink-muted";

  const updateItem = (idx: number, val: string) => {
    const copy = [...items];
    copy[idx] = val;
    onChange(copy);
  };

  const removeItem = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  const addItem = () => {
    onChange([...items, ""]);
  };

  return (
    <div className="border-t border-rule pt-5">
      <div className="flex items-center justify-between">
        <h3 className={`font-mono text-[11px] uppercase tracking-[0.12em] ${headingTone}`}>
          {title}
        </h3>
        <button
          type="button"
          onClick={addItem}
          className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted hover:text-ink"
        >
          + Add line
        </button>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 font-serif text-base italic text-ink-muted">
          {emptyLabel}
        </p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-center gap-2">
              <span className="font-mono text-xs text-ink-muted">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <input
                value={item}
                onChange={(e) => updateItem(idx, e.target.value)}
                placeholder="Enter confirmed item..."
                className="flex-1 border-b border-transparent bg-transparent py-1 text-sm text-ink transition-colors hover:border-rule focus:border-ink focus:outline-none"
              />
              <button
                type="button"
                onClick={() => removeItem(idx)}
                aria-label="Remove item"
                className="px-1.5 font-mono text-xs text-ink-muted hover:text-missing-ink"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProjectBriefPanel({
  brief,
  onChangeBrief,
}: ProjectBriefPanelProps) {
  const openEntries = Object.entries(brief.open_fields);

  return (
    <article className="border border-rule-strong bg-sheet shadow-folio">
      {/* Document Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule bg-well/50 px-6 py-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            Editable Document · Confirmed Records Only
          </p>
          <h2 className="mt-1 font-serif text-3xl text-ink">Project Brief</h2>
        </div>
        <CopyButton text={formatBriefAsText(brief)} label="Copy Complete Brief" size="md" />
      </div>

      {/* Document Body */}
      <div className="space-y-6 px-6 py-6">
        <div>
          <label
            htmlFor="brief-objective"
            className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted"
          >
            Project Objective
          </label>
          <textarea
            id="brief-objective"
            rows={2}
            value={brief.project_objective}
            onChange={(e) =>
              onChangeBrief({ ...brief, project_objective: e.target.value })
            }
            className="mt-2 w-full resize-y border border-rule bg-paper/50 px-3 py-2 font-serif text-xl leading-snug text-ink focus:border-ink focus:bg-sheet focus:outline-none"
          />
        </div>

        <EditableListSection
          title="Confirmed Deliverables"
          emptyLabel="To be confirmed"
          items={brief.confirmed_deliverables}
          tone="confirmed"
          onChange={(confirmed_deliverables) =>
            onChangeBrief({ ...brief, confirmed_deliverables })
          }
        />

        <EditableListSection
          title="Confirmed Features"
          emptyLabel="No additional confirmed features specified."
          items={brief.confirmed_features}
          onChange={(confirmed_features) =>
            onChangeBrief({ ...brief, confirmed_features })
          }
        />

        <EditableListSection
          title="Confirmed Exclusions (Not In Scope)"
          emptyLabel="No explicit exclusions stated."
          items={brief.confirmed_exclusions}
          tone="exclusion"
          onChange={(confirmed_exclusions) =>
            onChangeBrief({ ...brief, confirmed_exclusions })
          }
        />

        <EditableListSection
          title="Client Responsibilities"
          emptyLabel="To be confirmed"
          items={brief.client_responsibilities}
          onChange={(client_responsibilities) =>
            onChangeBrief({ ...brief, client_responsibilities })
          }
        />

        {brief.other_established_details.length > 0 && (
          <EditableListSection
            title="Other Established Details"
            emptyLabel="To be confirmed"
            items={brief.other_established_details}
            onChange={(other_established_details) =>
              onChangeBrief({ ...brief, other_established_details })
            }
          />
        )}

        {openEntries.length > 0 && (
          <div className="border-t border-rule pt-5">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-unclear-ink">
              Open Fields — To Be Confirmed
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              Unresolved items are intentionally left unassumed until clarified by the client.
            </p>
            <dl className="mt-3 divide-y divide-rule border border-unclear-border/70 bg-unclear-bg/40">
              {openEntries.map(([field, status]) => (
                <div
                  key={field}
                  className="grid gap-1 px-3.5 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4"
                >
                  <dt className="text-sm font-medium text-ink">{field}</dt>
                  <dd className="font-mono text-[11px] text-unclear-ink">
                    {status}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </article>
  );
}
