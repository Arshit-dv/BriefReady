import type { AnalyzeResponse, HealthResponse } from "./types";

const CONFIGURED_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim();
const API_BASE = (
  CONFIGURED_API_BASE ||
  (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:8000")
).replace(/\/$/, "");

const REQUEST_TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function requireApiBase(): string {
  if (!API_BASE) {
    throw new ApiError(
      "API backend URL is not configured (NEXT_PUBLIC_API_BASE_URL). Please check the deployment environment settings.",
      0
    );
  }
  return API_BASE;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError(
        "The analysis request timed out. If the backend is waking up from sleep, please wait a few seconds and retry.",
        504
      );
    }
    throw new ApiError(
      "Could not reach the BriefReady backend API. Verify the backend is online and CORS allows this origin.",
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const base = requireApiBase();
  const res = await fetchWithTimeout(
    `${base}/api/health`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    },
    15_000
  );
  if (!res.ok) {
    throw new ApiError("Backend health check failed.", res.status);
  }
  return res.json();
}

export async function analyzeProjectRequest(
  requestText: string
): Promise<AnalyzeResponse> {
  const base = requireApiBase();
  const res = await fetchWithTimeout(`${base}/api/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ request_text: requestText }),
  });

  if (!res.ok) {
    let detail = `Analysis failed with HTTP ${res.status}.`;
    try {
      const body = await res.json();
      if (body && typeof body.detail === "string") {
        detail = body.detail;
      }
    } catch {
      // keep default detail
    }
    throw new ApiError(detail, res.status);
  }

  return res.json();
}
