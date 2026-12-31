"use client";

import React from "react";
import { SAMPLE_REQUESTS } from "@/lib/samples";
import type { HealthResponse } from "@/lib/types";

interface InputScreenProps {
  requestText: string;
  onChangeText: (value: string) => void;
  onAnalyze: () => void;
  isLoading: boolean;
  loadingStage: string;
  error: string | null;
  maxChars: number;
  health: HealthResponse | null;
}

export function InputScreen({
  requestText,
  onChangeText,
  onAnalyze,
  isLoading,
  loadingStage,
  error,
  maxChars,
  health,
}: InputScreenProps) {
  const charCount = requestText.length;
  const isTooLong = charCount > maxChars;
  const isEmpty = requestText.trim().length === 0;

  return (
    <main className="mx-auto max-w-[1160px] px-5 pb-20 pt-10 sm:px-8 sm:pt-16">
      {/* Editorial Hero */}
      <div className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            Read between the lines — without inventing them.
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.6rem,5.4vw,4.75rem)] leading-[0.99] tracking-[-0.02em] text-ink">
            Turn rough client notes into scope you can actually{" "}
            <em className="italic text-confirmed-ink">sign off on.</em>
          </h1>
        </div>
        <div className="border-l border-rule pl-6 lg:mb-2">
          <p className="font-serif text-xl italic leading-snug text-ink">
            Spot the ambiguity before it becomes the rework.
          </p>
          <p className="mt-2.5 text-[14px] leading-relaxed text-ink-soft">
            Paste one informal email or chat message. BriefReady breaks it into
            atomic records, programmatically verifies every quote against the
            original wording, separates what is settled from what is open, and
            assembles your brief strictly from confirmed evidence.
          </p>
        </div>
      </div>

      {/* Hairline Three-Step Methodology Strip */}
      <div className="mt-12 grid border-y border-rule sm:grid-cols-3">
        {[
          {
            num: "01",
            title: "Confirmed",
            desc: "Explicitly stated with exact verbatim evidence attached.",
            tone: "text-confirmed-ink",
          },
          {
            num: "02",
            title: "Unclear",
            desc: "Vague, tentative, or conflicting — never silently resolved.",
            tone: "text-unclear-ink",
          },
          {
            num: "03",
            title: "Missing",
            desc: "Relevant open decisions with zero invented quotations.",
            tone: "text-missing-ink",
          },
        ].map((item, idx) => (
          <div
            key={item.num}
            className={`py-5 ${idx > 0 ? "border-t border-rule sm:border-l sm:border-t-0 sm:pl-6" : ""} sm:pr-6`}
          >
            <div className="flex items-baseline justify-between">
              <span className={`font-mono text-xs uppercase tracking-[0.1em] ${item.tone}`}>
                {item.title}
              </span>
              <span className="font-mono text-[11px] text-ink-muted">
                {item.num}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-snug text-ink-soft">
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      {/* Manuscript Composer */}
      <section className="mt-10 border border-rule-strong bg-sheet shadow-folio">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-well/60 px-5 py-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
              Source Manuscript
            </span>
            <span className="hidden h-3 w-px bg-rule-strong sm:inline-block" />
            <span className="hidden font-mono text-[11px] text-ink-muted sm:inline">
              Original wording remains immutable throughout analysis
            </span>
          </div>
          <span
            className={`font-mono text-[11px] ${
              isTooLong ? "text-missing-ink font-semibold" : "text-ink-muted"
            }`}
          >
            {charCount.toLocaleString()} / {maxChars.toLocaleString()} chars
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <textarea
            value={requestText}
            onChange={(e) => onChangeText(e.target.value)}
            disabled={isLoading}
            placeholder="Paste one informal client project request here (email, WhatsApp note, Slack message, or discovery summary)..."
            rows={8}
            aria-label="Client project request"
            className="w-full resize-y border-0 bg-transparent font-sans text-[16px] leading-[1.7] text-ink placeholder:text-ink-muted/70 focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="flex flex-col gap-4 border-t border-rule bg-paper/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Load sample:
            </span>
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isLoading}
                onClick={() => onChangeText(sample.text)}
                title={sample.summary}
                className="border border-rule bg-sheet px-2.5 py-1 text-xs text-ink-soft transition-colors hover:border-ink hover:text-ink disabled:opacity-50"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isLoading || isEmpty || isTooLong}
            className="inline-flex min-w-[180px] items-center justify-center gap-2 border border-ink bg-ink px-6 py-2.5 font-mono text-xs uppercase tracking-[0.1em] text-paper transition-colors hover:bg-confirmed-ink hover:border-confirmed-ink disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isLoading ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-paper/30 border-t-paper" />
                <span>Analysing...</span>
              </>
            ) : (
              <span>Analyse Request</span>
            )}
          </button>
        </div>
      </section>

      {/* Progress Indicator during Analysis */}
      {isLoading && (
        <div className="mt-5 border border-rule bg-sheet px-5 py-3.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink">
              Pipeline active
            </span>
            <span className="font-mono text-xs text-ink-soft">
              {loadingStage}
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden bg-well">
            <div className="h-full w-2/3 animate-pulse bg-ink" />
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 border border-missing-border bg-missing-bg px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-missing-ink">
              Analysis could not be completed
            </p>
            <p className="mt-1 text-sm text-ink">{error}</p>
          </div>
          <button
            type="button"
            onClick={onAnalyze}
            disabled={isEmpty || isTooLong}
            className="shrink-0 border border-missing-ink bg-sheet px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-missing-ink hover:bg-missing-ink hover:text-paper"
          >
            Retry
          </button>
        </div>
      )}

      {/* Honest Privacy & Mode Notice */}
      <footer className="mt-8 grid gap-4 border-t border-rule pt-6 text-xs leading-relaxed text-ink-muted sm:grid-cols-2">
        <p>
          <span className="font-mono uppercase tracking-[0.08em] text-ink-soft">
            Privacy notice:{" "}
          </span>
          Requests are sent to the configured backend AI provider for structured
          extraction. BriefReady uses no user accounts, no database, and no
          permanent project history. Temporary workspace state is stored only in
          your browser <code className="font-mono text-ink-soft">sessionStorage</code>{" "}
          (unencrypted and cleared when this tab closes).
        </p>
        <p>
          <span className="font-mono uppercase tracking-[0.08em] text-ink-soft">
            Verification guarantee:{" "}
          </span>
          {health?.mode === "demo"
            ? "Currently connected in Demo Mode (no LLM API key configured on the backend). Outputs use deterministic rule-based extraction and exact quote verification, clearly labelled throughout."
            : "Every Confirmed and Unclear quote is verified verbatim against your original request before display. All outputs remain editable and subject to human review."}
        </p>
      </footer>
    </main>
  );
}
