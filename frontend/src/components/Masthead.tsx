"use client";

import React from "react";
import type { HealthResponse } from "@/lib/types";

interface MastheadProps {
  health: HealthResponse | null;
  hasAnalysis: boolean;
  onNewRequest: () => void;
}

export function Masthead({
  health,
  hasAnalysis,
  onNewRequest,
}: MastheadProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/92 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-3.5 sm:px-8">
        <button
          type="button"
          onClick={onNewRequest}
          className="group flex items-center gap-3 text-left focus:outline-none"
        >
          {/* Minimal architectural bracket / registration mark */}
          <span className="flex h-8 w-8 items-center justify-center border border-ink bg-ink text-paper transition-colors group-hover:bg-confirmed-ink group-hover:border-confirmed-ink">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <path d="M8 5H5v14h3" />
              <path d="M16 5h3v14h-3" />
              <line x1="9" y1="12" x2="15" y2="12" />
            </svg>
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-serif text-2xl tracking-[-0.015em] text-ink">
              BriefReady
            </span>
            <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Agreed in writing, not assumed in silence.
            </span>
          </div>
        </button>

        <div className="flex items-center gap-3">
          {health && (
            <div
              className={`hidden sm:inline-flex items-center gap-2 border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.06em] ${
                health.mode === "demo"
                  ? "border-unclear-border bg-unclear-bg text-unclear-ink"
                  : "border-confirmed-border bg-confirmed-bg text-confirmed-ink"
              }`}
              title={`Provider: ${health.provider} | Model: ${health.model}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health.mode === "demo" ? "bg-unclear-ink" : "bg-confirmed-ink"
                }`}
              />
              <span>
                {health.mode === "demo" ? "Demo Mode" : `Live · ${health.provider}`}
              </span>
            </div>
          )}

          {hasAnalysis && (
            <button
              type="button"
              onClick={onNewRequest}
              className="border border-ink bg-sheet px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-paper"
            >
              New Request
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
