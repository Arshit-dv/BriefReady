"use client";

import React, { useEffect, useMemo, useRef } from "react";
import type { HighlightTarget } from "@/lib/types";

interface OriginalRequestPanelProps {
  originalText: string;
  highlight: HighlightTarget | null;
  onClearHighlight: () => void;
}

interface TextSegment {
  text: string;
  tone: "none" | "confirmed" | "unclear" | "vague";
  label?: string;
}

export function OriginalRequestPanel({
  originalText,
  highlight,
  onClearHighlight,
}: OriginalRequestPanelProps) {
  const activeMarkRef = useRef<HTMLElement | null>(null);

  const segments = useMemo<TextSegment[]>(() => {
    if (!highlight || highlight.spans.length === 0) {
      return [{ text: originalText, tone: "none" }];
    }

    const sorted = [...highlight.spans]
      .filter((s) => s.start >= 0 && s.end > s.start && s.end <= originalText.length)
      .sort((a, b) => a.start - b.start);

    if (sorted.length === 0) {
      return [{ text: originalText, tone: "none" }];
    }

    const result: TextSegment[] = [];
    let cursor = 0;

    for (const span of sorted) {
      if (span.start < cursor) continue;
      if (span.start > cursor) {
        result.push({
          text: originalText.slice(cursor, span.start),
          tone: "none",
        });
      }
      result.push({
        text: originalText.slice(span.start, span.end),
        tone: highlight.tone,
        label: span.label,
      });
      cursor = span.end;
    }

    if (cursor < originalText.length) {
      result.push({
        text: originalText.slice(cursor),
        tone: "none",
      });
    }
    return result;
  }, [originalText, highlight]);

  useEffect(() => {
    if (highlight && activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [highlight]);

  const markClass = (tone: TextSegment["tone"]) => {
    if (tone === "confirmed") return "mark-confirmed";
    if (tone === "unclear") return "mark-unclear";
    if (tone === "vague") return "mark-vague";
    return "";
  };

  return (
    <aside className="flex flex-col border border-rule-strong bg-sheet shadow-folio lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-100px)]">
      <div className="flex items-center justify-between border-b border-rule bg-well/65 px-4 py-3">
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
            Original Request
          </h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Immutable source text · {originalText.length.toLocaleString()} chars
          </p>
        </div>
        {highlight && (
          <button
            type="button"
            onClick={onClearHighlight}
            className="border border-rule bg-sheet px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-soft hover:border-ink hover:text-ink"
          >
            Clear highlight
          </button>
        )}
      </div>

      <div className="overflow-y-auto px-5 py-5">
        <p className="whitespace-pre-wrap font-sans text-[15px] leading-[1.8] text-ink">
          {segments.map((seg, idx) => {
            if (seg.tone === "none") {
              return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
            }
            const isFirstMark =
              segments.findIndex((s) => s.tone !== "none") === idx;
            return (
              <mark
                key={idx}
                ref={isFirstMark ? activeMarkRef : undefined}
                className={`${markClass(seg.tone)} transition-all`}
                title={seg.label}
              >
                {seg.text}
              </mark>
            );
          })}
        </p>
      </div>

      <div className="border-t border-rule bg-paper/70 px-4 py-2.5 text-[11px] text-ink-muted">
        {highlight ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-ink-soft">
              Showing evidence for {highlight.sourceId}
            </span>
            <span className="font-mono">
              {highlight.spans
                .map((s) => `[char ${s.start}–${s.end}]`)
                .join("  ")}
            </span>
          </div>
        ) : (
          <span>
            Click any quote citation on the right to highlight its exact wording
            here.
          </span>
        )}
      </div>
    </aside>
  );
}
