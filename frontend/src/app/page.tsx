"use client";

import React, { useEffect, useState } from "react";
import { Masthead } from "@/components/Masthead";
import { InputScreen } from "@/components/InputScreen";
import { WorkspaceView } from "@/components/WorkspaceView";
import { analyzeProjectRequest, fetchHealth } from "@/lib/api";
import type { AnalyzeResponse, HealthResponse } from "@/lib/types";

const SESSION_ANALYSIS_KEY = "briefready_analysis_v1";
const SESSION_DRAFT_KEY = "briefready_draft_v1";

const LOADING_STAGES = [
  "Splitting atomic requirement records...",
  "Verifying quotes verbatim against source text...",
  "Enforcing classification rules & vague-term flags...",
  "Assembling confirmed brief & prioritised questions...",
  "Running consistency validation checks...",
];

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [requestText, setRequestText] = useState<string>("");
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState(LOADING_STAGES[0]);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Restore draft and analysis from sessionStorage (same tab refresh survival).
  useEffect(() => {
    try {
      const savedDraft = sessionStorage.getItem(SESSION_DRAFT_KEY);
      if (savedDraft) setRequestText(savedDraft);

      const savedAnalysis = sessionStorage.getItem(SESSION_ANALYSIS_KEY);
      if (savedAnalysis) {
        setAnalysis(JSON.parse(savedAnalysis) as AnalyzeResponse);
      }
    } catch {
      // Ignore malformed session data
    } finally {
      setHydrated(true);
    }
  }, []);

  // Fetch backend health status.
  useEffect(() => {
    fetchHealth()
      .then((h) => setHealth(h))
      .catch(() => {
        // Keep null if backend is offline; analyze call will report real error.
      });
  }, []);

  // Persist draft in sessionStorage.
  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(SESSION_DRAFT_KEY, requestText);
    } catch {
      // ignore quota errors
    }
  }, [requestText, hydrated]);

  // Persist analysis & edits in sessionStorage.
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (analysis) {
        sessionStorage.setItem(SESSION_ANALYSIS_KEY, JSON.stringify(analysis));
      } else {
        sessionStorage.removeItem(SESSION_ANALYSIS_KEY);
      }
    } catch {
      // ignore quota errors
    }
  }, [analysis, hydrated]);

  const handleAnalyze = async () => {
    if (!requestText.trim()) {
      setError("Please paste a client project request before analysing.");
      return;
    }

    setError(null);
    setIsLoading(true);
    let stageIdx = 0;
    setLoadingStage(LOADING_STAGES[0]);
    const timer = window.setInterval(() => {
      stageIdx = (stageIdx + 1) % LOADING_STAGES.length;
      setLoadingStage(LOADING_STAGES[stageIdx]);
    }, 900);

    try {
      const result = await analyzeProjectRequest(requestText);
      setAnalysis(result);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not reach the BriefReady backend. Ensure the FastAPI server is running.";
      setError(msg);
    } finally {
      window.clearInterval(timer);
      setIsLoading(false);
    }
  };

  const handleNewRequest = () => {
    setAnalysis(null);
    setError(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead
        health={health}
        hasAnalysis={Boolean(analysis)}
        onNewRequest={handleNewRequest}
      />

      {!hydrated ? (
        <main className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8">
          <div className="h-4 w-40 animate-pulse bg-well" />
          <div className="mt-4 h-12 w-3/4 animate-pulse bg-well" />
        </main>
      ) : analysis ? (
        <WorkspaceView
          analysis={analysis}
          onUpdateAnalysis={setAnalysis}
        />
      ) : (
        <InputScreen
          requestText={requestText}
          onChangeText={setRequestText}
          onAnalyze={handleAnalyze}
          isLoading={isLoading}
          loadingStage={loadingStage}
          error={error}
          maxChars={health?.max_request_chars ?? 12000}
          health={health}
        />
      )}
    </div>
  );
}
