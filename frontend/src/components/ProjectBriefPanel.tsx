"use client";

import React from "react";
import { CopyButton } from "./CopyButton";
import { formatBriefAsText } from "@/lib/formatters";
import { ensureBriefEntryMeta } from "@/lib/workspaceEngine";
import type {
  BriefEntryMeta,
  BriefSectionKey,
  ProjectBrief,
  Provenance,
  RequirementRecord,
} from "@/lib/types";

interface ProjectBriefPanelProps {
  brief: ProjectBrief;
  records: RequirementRecord[];
  onChangeBrief: (next: ProjectBrief) => void;
}

function ProvenancePill({ provenance }: { provenance: Provenance }) {
  if (provenance === "manual") {
    return (
      <span className="shrink-0 border border-unclear-border bg-unclear-bg px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-unclear-ink">
        Manual — confirm
      </span>
    );
  }
  if (provenance === "user_edited") {
    return (
      <span className="shrink-0 border border-rule-strong bg-well px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-soft">
        User-edited
      </span>
    );
  }
  return (
    <span className="shrink-0 border border-confirmed-border bg-confirmed-bg px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-confirmed-ink">
      Source-verified
    </span>
  );
}

function EditableListSection({
  title,
  emptyLabel,
  items,
  metas,
  tone = "default",
  onChange,
}: {
  title: string;
  emptyLabel: string;
  items: string[];
  metas: BriefEntryMeta[];
  tone?: "default" | "exclusion" | "confirmed";
  onChange: (nextItems: string[], nextMetas: BriefEntryMeta[]) => void;
}) {
  const headingTone =
    tone === "exclusion"
      ? "text-missing-ink"
      : tone === "confirmed"
      ? "text-confirmed-ink"
      : "text-ink-muted";

  const updateItem = (idx: number, val: string) => {
    const nextItems = [...items];
    const nextMetas = [...metas];
    nextItems[idx] = val;
    const prevMeta = nextMetas[idx] ?? { provenance: "manual" as const };
    nextMetas[idx] =
      prevMeta.provenance === "manual"
        ? prevMeta
        : {
            ...prevMeta,
            provenance: "user_edited",
            original_text: prevMeta.original_text ?? items[idx],
          };
    onChange(nextItems, nextMetas);
  };

  const removeItem = (idx: number) => {
    onChange(
      items.filter((_, i) => i !== idx),
      metas.filter((_, i) => i !== idx)
    );
  };

  const addItem = () => {
    onChange([...items, ""], [...metas, { provenance: "manual" }]);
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
          + Add manual line
        </button>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 font-serif text-base italic text-ink-muted">
          {emptyLabel}
        </p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {items.map((item, idx) => {
            const meta = metas[idx] ?? { provenance: "source_verified" as const };
            return (
              <li key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <span className="font-mono text-xs text-ink-muted">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <input
                  value={item}
                  onChange={(e) => updateItem(idx, e.target.value)}
                  placeholder="Enter item (will be marked Manual — confirm)..."
                  className="min-w-[160px] flex-1 border-b border-transparent bg-transparent py-1 text-sm text-ink transition-colors hover:border-rule focus:border-ink focus:outline-none"
                />
                <ProvenancePill provenance={meta.provenance} />
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  aria-label="Remove item"
                  className="px-1.5 font-mono text-xs text-ink-muted hover:text-missing-ink"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ProjectBriefPanel({
  brief,
  records,
  onChangeBrief,
}: ProjectBriefPanelProps) {
  const openEntries = Object.entries(brief.open_fields);

  const getMetas = (section: BriefSectionKey) =>
    ensureBriefEntryMeta(brief, section, records);

  const updateSection = (
    section: BriefSectionKey,
    nextItems: string[],
    nextMetas: BriefEntryMeta[]
  ) => {
    onChangeBrief({
      ...brief,
      [section]: nextItems,
      entry_meta: {
        ...(brief.entry_meta ?? {}),
        [section]: nextMetas,
      },
    });
  };

  const hasManualOrEdited = (
    [
      "confirmed_deliverables",
      "confirmed_features",
      "confirmed_exclusions",
      "client_responsibilities",
      "other_established_details",
    ] as BriefSectionKey[]
  ).some((sec) =>
    getMetas(sec).some(
      (m) => m.provenance === "manual" || m.provenance === "user_edited"
    )
  ) || brief.objective_meta?.provenance === "user_edited";

  return (
    <article className="border border-rule-strong bg-sheet shadow-folio">
      {/* Document Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule bg-well/50 px-6 py-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            {hasManualOrEdited
              ? "Editable Document · Includes User Edits / Manual Lines"
              : "Editable Document · Source-Verified Confirmed Records"}
          </p>
          <h2 className="mt-1 font-serif text-3xl text-ink">Project Brief</h2>
        </div>
        <CopyButton
          text={formatBriefAsText(brief, records)}
          label="Copy Complete Brief"
          size="md"
        />
      </div>

      {hasManualOrEdited && (
        <div className="border-b border-unclear-border bg-unclear-bg/60 px-6 py-2.5 text-xs text-unclear-ink">
          This brief contains user-edited or manually added entries. Those lines are
          tagged inline and in copied exports so they are not confused with client-stated
          evidence.
        </div>
      )}

      {/* Document Body */}
      <div className="space-y-6 px-6 py-6">
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="brief-objective"
              className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted"
            >
              Project Objective
            </label>
            <ProvenancePill
              provenance={brief.objective_meta?.provenance ?? "source_verified"}
            />
          </div>
          <textarea
            id="brief-objective"
            rows={2}
            value={brief.project_objective}
            onChange={(e) =>
              onChangeBrief({
                ...brief,
                project_objective: e.target.value,
                objective_meta: {
                  provenance: "user_edited",
                  original_text:
                    brief.objective_meta?.original_text ?? brief.project_objective,
                },
              })
            }
            className="mt-2 w-full resize-y border border-rule bg-paper/50 px-3 py-2 font-serif text-xl leading-snug text-ink focus:border-ink focus:bg-sheet focus:outline-none"
          />
        </div>

        <EditableListSection
          title="Confirmed Deliverables"
          emptyLabel="To be confirmed"
          items={brief.confirmed_deliverables}
          metas={getMetas("confirmed_deliverables")}
          tone="confirmed"
          onChange={(items, metas) =>
            updateSection("confirmed_deliverables", items, metas)
          }
        />

        <EditableListSection
          title="Confirmed Features"
          emptyLabel="No additional confirmed features specified."
          items={brief.confirmed_features}
          metas={getMetas("confirmed_features")}
          onChange={(items, metas) =>
            updateSection("confirmed_features", items, metas)
          }
        />

        <EditableListSection
          title="Confirmed Exclusions (Not In Scope)"
          emptyLabel="No explicit exclusions stated."
          items={brief.confirmed_exclusions}
          metas={getMetas("confirmed_exclusions")}
          tone="exclusion"
          onChange={(items, metas) =>
            updateSection("confirmed_exclusions", items, metas)
          }
        />

        <EditableListSection
          title="Client Responsibilities"
          emptyLabel="To be confirmed"
          items={brief.client_responsibilities}
          metas={getMetas("client_responsibilities")}
          onChange={(items, metas) =>
            updateSection("client_responsibilities", items, metas)
          }
        />

        {brief.other_established_details.length > 0 && (
          <EditableListSection
            title="Other Established Details"
            emptyLabel="To be confirmed"
            items={brief.other_established_details}
            metas={getMetas("other_established_details")}
            onChange={(items, metas) =>
              updateSection("other_established_details", items, metas)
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
