# BriefReady

**Agreed in writing, not assumed in silence.**  
*Read between the lines — without inventing them.*

Turn rough client notes into scope you can actually sign off on. Spot the ambiguity before it becomes the rework.

BriefReady is a stateless, full-stack web application that transforms a single informal client project request (email, chat message, or discovery note) into a traceable, evidence-backed breakdown:

- **Confirmed** — explicitly stated details backed by verbatim, programmatically verified quotations.
- **Unclear** — vague, subjective, tentative, or contradictory statements preserved exactly as written and never silently resolved.
- **Missing** — relevant project decisions absent from the request, raised cleanly with zero invented quotations.

From those verified records, BriefReady generates three editable, copy-ready deliverables:

1. **Project Brief** — assembled exclusively from Confirmed records (open items explicitly marked `"To be confirmed"`).
2. **Deliverables Checklist** — populated only from Confirmed, non-tentative deliverables, visually separated from explicit exclusions.
3. **Prioritised Client Questions** — deduplicated `HIGH`, `MEDIUM`, and `LOW` clarification questions linked directly to their originating requirement records.

> **Core architectural invariant:** *The model interprets; the code enforces.* No AI-generated assumption is allowed to appear as an established client requirement.

---

## Key Engineering Highlights

- **Deterministic Evidence Verification (Hallucination Mitigation):** Every `Confirmed` and `Unclear` record must carry an exact verbatim substring matched in Python with stored character offsets (`char_start`, `char_end`). Fabricated or paraphrased quotations are rejected, retried once against the LLM with targeted feedback, and excluded if verification still fails.
- **Live Editing Consistency & Provenance Tracking:** Reclassifying or editing any requirement immediately regenerates the Project Brief, Deliverables Checklist, Exclusions, Client Questions, summary counts, and 7-point consistency report via `frontend/src/lib/workspaceEngine.ts`. Every item carries explicit provenance (`source_verified`, `user_edited`, or `manual`) in both the UI and copied plain-text outputs so manual additions are never misrepresented as client-confirmed facts.
- **Three-Way Classification Guardrails:** Rule-based post-processing ensures explicit negations remain `Confirmed` exclusions, tentative phrasing (`maybe`, `later`, `possibly`) is forced to `Unclear`, contradictions retain both conflicting quotes, contextually ambiguous terms (`modern`, `attractive`, `simple`, `premium`, `user-friendly`, `fast`, `scalable`, etc.) are flagged, and contextual missing decisions are checked for website, e-commerce, and mobile app requests.
- **Prompt-Injection Hardening & Deduplication:** Client requests are delimited as untrusted quoted data inside extraction prompts, instructing the model to ignore embedded override commands. Repeated deliverables are deduplicated in both the Project Brief and Deliverables Checklist.
- **Seven-Point Consistency Gate:** Before returning any response (and live after user edits), a programmatic validator checks quote integrity, brief isolation, checklist purity, exclusion separation, clarification coverage, question deduplication, and cross-output consistency — distinguishing `blocking` failures from non-blocking `warning` notes.
- **Production-Safe API Client:** `frontend/src/lib/api.ts` never falls back to `http://127.0.0.1:8000` in production builds, applies a 60-second request timeout, and surfaces clear errors for missing configuration, timeouts, or CORS issues.
- **Provider-Independent LLM Abstraction:** Clean service layer supporting **Google Gemini** (`gemini-3.5-flash-lite`), **OpenAI**, **Anthropic Claude**, and any **OpenAI-compatible** endpoint (`Groq`, `OpenRouter`, `Together`, `vLLM`) with structured JSON parsing, Pydantic v2 schema validation, timeouts, rate-limit handling, and bounded retries.
- **Zero-Database, Privacy-First Design:** No user accounts, no persistent database, and no server-side storage of client text. Temporary workspace state survives page refreshes within the same browser tab via `sessionStorage`. Routine backend logs omit request bodies and API keys.
- **Editorial Split-Pane Interface:** Responsive Next.js + TypeScript + Tailwind CSS workspace with a sticky immutable source manuscript panel, interactive inline quote highlighting, inline requirement editing/reclassification, and one-click copy feedback.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend — Next.js 14 / TypeScript / Tailwind CSS"]
        UI_Input["Input Screen\n(Composer, Validation, Samples)"]
        UI_Work["Workspace View\n(Split-Pane Editorial UI)"]
        UI_Src["Original Request Panel\n(Immutable Text + Inline Highlights)"]
        UI_Out["Editable Outputs\n(Brief · Checklist · Questions)"]
        SS[("Browser sessionStorage\n(Tab-Scoped, Unencrypted)")]
    end

    subgraph Backend["Backend — Python 3.12 / FastAPI / Pydantic v2"]
        API["REST API Layer\nGET /api/health · POST /api/analyze"]
        ORCH["Pipeline Orchestrator\n(extraction_service.py)"]
        LLM["LLM Service Abstraction\n(llm_service.py)"]
        DEMO["Deterministic Demo Extractor\n(Explicitly Labelled Fallback)"]
        VER["Evidence Verification Engine\n(Exact Substring + Char Offsets)"]
        CLS["Classification Guardrails\n(Negation · Tentative · Conflict · Vague)"]
        QGEN["Question Engine\n(H/M/L Priority + Deduplication)"]
        GEN["Document Generator\n(Confirmed-Only Brief & Checklist)"]
        CHK["Consistency Validator\n(7 Programmatic Invariants)"]
    end

    subgraph Providers["External AI Providers (Configured via .env)"]
        GEM["Google Gemini API\n(gemini-3.5-flash-lite)"]
        OAI["OpenAI API"]
        ANT["Anthropic Claude API"]
        COMPAT["OpenAI-Compatible REST"]
    end

    UI_Input -->|"POST /api/analyze (JSON)"| API
    API --> ORCH
    ORCH --> LLM
    LLM -->|"Live Mode"| GEM
    LLM -->|"Live Mode"| OAI
    LLM -->|"Live Mode"| ANT
    LLM -->|"Live Mode"| COMPAT
    LLM -.->|"No API Key / demo mode"| DEMO
    LLM --> VER
    VER -->|"Quote mismatch (retry once)"| LLM
    VER --> CLS
    CLS --> QGEN
    CLS --> GEN
    QGEN --> CHK
    GEN --> CHK
    CHK -->|"Validated AnalyzeResponse"| API
    API --> UI_Work
    UI_Work --> UI_Src
    UI_Work --> UI_Out
    UI_Work <--> SS
```

---

## End-to-End Analysis Pipeline (Process Model)

```mermaid
sequenceDiagram
    actor User
    participant FE as Next.js Frontend
    participant API as FastAPI Backend
    participant LLM as LLM Provider / Demo
    participant Ver as Python Verifier & Guardrails
    participant Gate as Consistency Gate

    User->>FE: Paste informal client request
    FE->>FE: Validate non-empty & max size (12,000 chars)
    FE->>API: POST /api/analyze { request_text }
    API->>LLM: Extract atomic JSON records (strict system prompt)
    LLM-->>API: RawExtractionPayload (validated with Pydantic v2)
    API->>Ver: Exact substring check + character offsets
    alt Unverified quote detected (Live Mode)
        Ver->>LLM: Retry once with verbatim failure feedback
        LLM-->>Ver: Revised RawExtractionPayload
        Ver->>Ver: Re-verify, exclude and report remaining failures
    end
    Ver->>Ver: Enforce exclusions, tentative, conflicts, vague terms & missing decisions
    Ver->>Gate: Assemble Brief (Confirmed only), Checklist & Prioritised Questions
    Gate->>Gate: Execute 7 programmatic consistency checks
    alt Critical check fails or API timeout/error
        Gate-->>FE: Explicit HTTP error (422 / 429 / 502 / 503 / 504) + Retry option
    else All checks pass
        Gate-->>FE: Structured AnalyzeResponse (200 OK)
        FE->>FE: Render split-pane workspace & persist to sessionStorage
        User->>FE: Highlight quotes, edit items & copy outputs
    end
```

---

## Requirement Classification & Evidence State Model

```mermaid
stateDiagram-v2
    [*] --> RawCandidate : Atomic extraction from request text
    RawCandidate --> Missing : Not addressed in request (quote = null)
    RawCandidate --> Verifying : Candidate quote provided

    Verifying --> Rejected : Quote not found verbatim after retry
    Verifying --> Confirmed : Exact quote verified + explicit & specific
    Verifying --> Unclear : Exact quote verified + vague / tentative / conflict

    Confirmed --> Exclusion : Explicit negation ("No login needed")
    Confirmed --> Deliverable : Named deliverable ("home page", "contact form")
    Confirmed --> FeatureOrResp : Feature / responsibility / established detail

    Deliverable --> BriefAndChecklist : Enters Brief + Deliverables Checklist
    Exclusion --> BriefAndExclusions : Enters Brief Exclusions (never Checklist)
    FeatureOrResp --> BriefOnly : Enters Project Brief

    Unclear --> QuestionsAndTBC : Becomes H/M/L Question + "To be confirmed"
    Missing --> QuestionsAndTBC : Becomes H/M/L Question + "To be confirmed"
    Rejected --> AuditNotice : Excluded from outputs and reported to user
```

---

## Tools & Technology Stack

| Layer | Technology | Role in BriefReady |
|---|---|---|
| **Frontend Framework** | Next.js `14.2.25` (App Router) | Static/SSR React framework, optimized production bundling |
| **UI Library** | React `18.3.1` | Component architecture, interactive state, controlled editing |
| **Language (Frontend)** | TypeScript `5.x` (`strict` mode) | End-to-end static type safety across API contracts and UI |
| **Styling & Design System** | Tailwind CSS `3.4.17`, PostCSS, Autoprefixer | Responsive utility-first styling, editorial grid, print-inspired tokens |
| **Typography** | Instrument Serif, DM Sans, JetBrains Mono | Editorial hierarchy distinguishing headings, UI, and citation metadata |
| **Client State Persistence** | Web Storage API (`sessionStorage`) | Temporary tab-scoped state survival across page reloads |
| **Backend Framework** | FastAPI `>=0.115` | High-performance asynchronous REST API with automatic OpenAPI docs |
| **Language (Backend)** | Python `3.12` | Core verification engine, classification guardrails, pipeline orchestration |
| **ASGI Server** | Uvicorn (`standard`) | Production-ready asynchronous server with hot reload in development |
| **Schema & Config Validation** | Pydantic v2, `pydantic-settings` | Strict runtime data validation, structured LLM output enforcement, `.env` loading |
| **HTTP Client** | HTTPX (`>=0.27`) | Async provider API calls with explicit timeouts and status handling |
| **Environment Management** | `python-dotenv`, `.env` | Backend-only API key isolation and absolute path env loading |
| **AI / LLM Providers** | Google Gemini (`gemini-3.5-flash-lite`), OpenAI (`gpt-4o-mini`), Anthropic Claude (`claude-3-5-sonnet-latest`), OpenAI-compatible REST | Structured JSON requirement extraction via provider-independent abstraction |
| **Automated Testing** | `pytest`, `pytest-asyncio`, FastAPI `TestClient` | Unit and integration testing across verification, classification, consistency, and API error paths |
| **Version Control & Hosting** | Git, GitHub, Vercel (Frontend), Render / Railway / Fly.io (Backend) | Source control and HTTPS cloud deployment |

---

## Technical Capabilities & Domain Keywords

- **Full-Stack Web Development:** Next.js, React, TypeScript, Tailwind CSS, Python, FastAPI, RESTful APIs, JSON, ASGI, CORS.
- **AI & LLM Engineering:** Large Language Model (LLM) Integration, Google Gemini API, OpenAI API, Anthropic Claude API, Prompt Engineering, Structured Output Extraction, Deterministic Verification, Hallucination Mitigation, Evidence Grounding, Retry-with-Feedback, Provider Abstraction Layer.
- **Software Architecture & Quality:** Modular Clean Architecture, Separation of Concerns, Stateless Microservice Design, Pydantic Schema Validation, Rule-Based Guardrails, Consistency Validation, Defensive Programming, Graceful Error Handling, Exponential/Bounded Retries, Timeout Handling, Rate-Limit Resilience.
- **Testing & Verification:** Test-Driven Validation, Unit Testing (`pytest`), Async Testing (`pytest-asyncio`), Integration Testing (`TestClient`), Edge-Case Testing (Negation, Ambiguity, Contradiction, Fabrication).
- **Security, Privacy & UX:** API Key Isolation, Environment-Based Configuration, Request Size Guardrails, Privacy-by-Design, Data Minimization, Accessible High-Contrast UI, Responsive Design, Human-in-the-Loop Review.

---

## Project Structure

```text
BriefReady/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes.py                 # GET /api/health, POST /api/analyze
│   │   ├── core/
│   │   │   └── config.py                 # Absolute-path .env loading & provider settings
│   │   ├── models/
│   │   │   └── schemas.py                # Strict Pydantic v2 request/response contracts
│   │   ├── prompts/
│   │   │   └── extraction_prompt.py      # Dedicated system & retry-feedback prompts
│   │   ├── services/
│   │   │   ├── llm_service.py            # Multi-provider async LLM abstraction
│   │   │   ├── demo_fixtures.py          # Explicit Demo Mode deterministic extractor
│   │   │   ├── verification_service.py   # Exact verbatim substring verifier & offsets
│   │   │   ├── classification_service.py # Rule enforcement, vague-term & missing checks
│   │   │   ├── question_service.py       # H/M/L prioritised, deduplicated questions
│   │   │   ├── generation_service.py     # Confirmed-only brief & checklist generator
│   │   │   ├── consistency_service.py    # 7-point programmatic consistency validator
│   │   │   └── extraction_service.py     # End-to-end pipeline orchestrator
│   │   ├── tests/
│   │   │   ├── test_verification.py      # Substring offsets, fabricated quote rejection
│   │   │   ├── test_classification.py    # Deliverables, exclusions, tentative, conflicts
│   │   │   └── test_consistency.py       # Invariants, retry-once, timeout & validation
│   │   └── main.py                       # FastAPI app, CORS, privacy-safe logging
│   ├── .env.example
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx                # Root metadata & Google Fonts stylesheet
│   │   │   ├── globals.css               # Design tokens & evidence highlight markers
│   │   │   └── page.tsx                  # Input/workspace controller + sessionStorage
│   │   ├── components/
│   │   │   ├── Masthead.tsx              # Header, brand mark & live/demo status badge
│   │   │   ├── InputScreen.tsx           # Composer, validation, sample loader & privacy bar
│   │   │   ├── WorkspaceView.tsx         # Split-pane layout, metrics strip & consistency drawer
│   │   │   ├── OriginalRequestPanel.tsx  # Sticky source manuscript with inline quote marks
│   │   │   ├── RequirementsPanel.tsx     # Tabbed cards (Confirmed/Unclear/Missing/Vague/Rejected)
│   │   │   ├── ProjectBriefPanel.tsx     # Editable confirmed-only brief folio
│   │   │   ├── ChecklistPanel.tsx        # Editable deliverables + separated exclusions
│   │   │   ├── QuestionsPanel.tsx        # Editable prioritised questions linked to records
│   │   │   └── CopyButton.tsx            # Clipboard copy control with state feedback
│   │   └── lib/
│   │       ├── api.ts                    # Typed REST API client & error wrapper
│   │       ├── formatters.ts             # Plain-text formatters for brief/checklist/questions
│   │       ├── samples.ts                # Built-in sample client requests
│   │       └── types.ts                  # Shared TypeScript interfaces
│   ├── .env.example
│   ├── next.config.js
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.ts
│   └── tsconfig.json
├── .gitignore
└── README.md
```

---

## API Reference

### `GET /api/health`
Returns service readiness, active provider, model name, execution mode (`live` or `demo`), and configured request size limit.

```json
{
  "status": "ok",
  "service": "BriefReady API",
  "version": "0.2.0",
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "mode": "live",
  "max_request_chars": 12000
}
```

### `POST /api/analyze`
Executes the full extraction, verification, classification, generation, and consistency-validation pipeline on one client project request.

**Request Body:**
```json
{
  "request_text": "Hi! We need a modern website for our bakery with a home page, a menu page and a contact form. Maybe customers can order online later. We want it live before Diwali. No login needed. We'll send the photos."
}
```

**Status Codes:**
- `200 OK` — Verified `AnalyzeResponse` payload containing summary, requirement records, rejected quotes (if any), vague-term flags, project brief, deliverables checklist, exclusions list, clarification questions, and consistency report.
- `413 Payload Too Large` — Request exceeds `MAX_REQUEST_CHARS`.
- `422 Unprocessable Entity` — Empty input or failed consistency invariant.
- `429 Too Many Requests` — Upstream LLM provider rate limit reached.
- `502 Bad Gateway` — Upstream LLM failure or malformed structured response.
- `503 Service Unavailable` — Missing or invalid provider API key configuration.
- `504 Gateway Timeout` — Upstream LLM provider timed out.

---

## Local Setup & Execution

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env to set LLM_PROVIDER and your API key (or keep demo mode)
uvicorn app.main:app --reload --port 8000
```

- Health check: `http://127.0.0.1:8000/api/health`
- Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (Next.js)

```powershell
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

> **Note:** `uvicorn --reload` watches Python source files only. Restart the backend process whenever you modify `backend/.env`.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Default |
|---|---|---|
| `LLM_PROVIDER` | `gemini`, `openai`, `anthropic`, `openai_compatible`, or `demo` | `demo` |
| `GEMINI_API_KEY` | Google Gemini API key | — |
| `GEMINI_MODEL` | Google Gemini model identifier | `gemini-3.5-flash-lite` |
| `OPENAI_API_KEY` | OpenAI API key | — |
| `OPENAI_MODEL` | OpenAI model identifier | `gpt-4o-mini` |
| `ANTHROPIC_API_KEY` | Anthropic API key | — |
| `ANTHROPIC_MODEL` | Anthropic model identifier | `claude-3-5-sonnet-latest` |
| `OPENAI_COMPATIBLE_BASE_URL` | Base URL for Groq, OpenRouter, Together, or self-hosted vLLM | — |
| `OPENAI_COMPATIBLE_API_KEY` | API key for OpenAI-compatible provider | — |
| `OPENAI_COMPATIBLE_MODEL` | Model identifier for OpenAI-compatible provider | — |
| `MAX_REQUEST_CHARS` | Maximum allowed length of a pasted request | `12000` |
| `LLM_TIMEOUT_SECONDS` | HTTP timeout for upstream LLM requests | `45` |
| `LLM_MAX_RETRIES` | Bounded retries for malformed JSON / transient provider errors | `2` |
| `ENABLE_DEMO_FALLBACK_WHEN_NO_KEY` | Enable clearly labelled Demo Mode if no key is configured | `true` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:3000,http://127.0.0.1:3000` |

### Frontend (`frontend/.env.local`)

| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Base URL of the FastAPI backend | `http://127.0.0.1:8000` |

---

## Automated Testing & Verification

Run the backend test suite:

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

Covered test cases (**28 passed** in `backend/app/tests/`):
- Clear deliverables split atomically and verified verbatim
- Tentative wording forced to `Unclear` and excluded from deliverables checklist
- Explicit exclusions (`No login`, `No payments`, `No accounts`) kept as `Confirmed` exclusions, never deliverables
- Contradictory statements retaining both conflicting quotes as `Unclear`
- Mixed requirement splitting (login `Confirmed`, authentication method `Missing`)
- Contextual missing decisions (website copy/hosting, contact form destination, e-commerce payment/shipping, mobile target platforms)
- Subjective/vague language detection (`modern`, `attractive`, `simple`, `premium`, `user-friendly`, `fast`)
- Underspecified input, prompt-injection guardrail, repeated-requirement deduplication, and irrelevant text handling
- Fabricated quote rejection and retry-once orchestration
- Consistency check catching excluded features inside the deliverables checklist
- API error paths: empty input (`422`), oversized request (`413`), rate limit (`429`), malformed JSON (`502`), missing API key (`503`), and simulated timeout (`504`)

Live AI Evaluation (`backend/scripts/live_eval.py` against `gemini-3.5-flash-lite`):
- **10 / 10** evaluation cases completed with `consistency_passed: true` and `0` unverified quotes displayed.

Run frontend type-check and production build:

```powershell
cd frontend
npx tsc --noEmit
npm run build
```

---

## Privacy & Security Model

- **No accounts, no database, no permanent history:** Requests are processed ephemerally and never stored server-side.
- **Tab-scoped client persistence:** Working state resides strictly in browser `sessionStorage` (unencrypted and cleared when the tab closes).
- **Backend secret isolation:** API keys live exclusively in backend environment variables and are never exposed to the browser.
- **Minimal logging:** Routine server logs exclude client request content and secrets.
- **Transparent AI disclosure:** Users are clearly informed when text is sent to an external AI provider (zero data retention is not claimed unless guaranteed by provider terms).
- **Human-in-the-loop authority:** Every extracted requirement, classification, brief line, checklist item, and question remains editable prior to sharing.

---

## Deployment Guide

### Backend (Render / Railway / Fly.io)
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Environment Variables:** Set `LLM_PROVIDER`, the corresponding API key, and `CORS_ORIGINS=https://your-frontend-domain.vercel.app`.

### Frontend (Vercel)
- **Root Directory:** `frontend`
- **Framework Preset:** `Next.js`
- **Environment Variable:** `NEXT_PUBLIC_API_BASE_URL=https://your-backend-service-url`
- HTTPS is enabled automatically on Vercel and standard PaaS hosts.

---

## Scope Boundaries

BriefReady intentionally focuses on single-request requirement clarity and evidence verification. Out of scope by design: project management boards, task tracking, cost/timeline estimation, contract or proposal generation, automated email/Slack/WhatsApp sending, client accounts, and persistent multi-project databases.
