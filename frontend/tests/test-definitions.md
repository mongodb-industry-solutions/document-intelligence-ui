# Document Intelligence - Test Definitions

## Info
| Field | Value |
|-------|-------|
| **App** | `document-intelligence` |
| **Industry** | fsi |
| **Source repo** | `document-intelligence` (Document Intelligence UI, frontend Next.js) |
| **Local URL** | http://localhost:3000 |
| **Staging Frontend** | `document-intelligence-ui-web-app` (verify Kanopy service name — the Drone release is `document-intelligence-ui`) |
| **TC ID prefix** | `FS-DI` |

## Stack Notes

Next.js 15 / React 19 frontend (LeafyGreen UI) fronting a FastAPI + LangGraph
backend on PlanetScale/SQL — the demo drives a supervisor multi-agent ingestion
pipeline and an agentic RAG Q&A, backed by MongoDB Atlas Search + Vector Search,
AWS Bedrock (Claude 3.5 Sonnet v2) and VoyageAI embeddings.

The frontend is pure UI — it talks only to its own FastAPI backend (the
`/api/**` proxy routes), never directly to MongoDB. So the Browser UI surface is
fully testable from the frontend; everything past the sources step requires the
live backend + Atlas + Bedrock + Voyage wiring.

**Port note:** the UI repo's `package.json` `dev` script hardcodes `--port 8080`,
but the repo's `make run`/`make frontend` **overrides** it with `--port 3000`. The
real local frontend is therefore **:3000** (backend uvicorn is :8080). Use
`make run` in the repo to start both; the backend needs `document-intelligence/
backend/.venv/bin/uvicorn` to exist.

Routes under test:
- `/` — redirects to `/use-case`
- `/use-case` — FSI use-case selection (5 cards)
- `/sources` — data-source selection + ingestion kickoff
- `/document-intelligence` — documents sidebar + agentic RAG assistant

**Layout gotchas (LeafyGreen):**
- Use-case cards are `<Card onClick>` — a plain `<div>`, **no ARIA role** — so
  they are selected by clicking their visible `<h3>` title.
- Data-source "cards" are role-less `<div>`s, selected by **default** (a source
  select toggles them via click if needed); the happy path never needs to click
  them.
- `Continue` (on Sources) is substring-ambiguous with `Continue with Selection`
  (on Use Case) — always use `{ exact: true }` for the Sources "Continue" button.
- The "Quick Questions" control renders as a `<select>` **dropdown** (not a button
  grid) below its 2000px width breakpoint — which every Playwright viewport is —
  so select a question via `combobox` `selectOption(<id>)`, e.g. `capabilities`.
- Do **not** hard-navigate to `/sources` by URL: that page redirects to
  `/use-case` when no use case is in context, and that check races the provider's
  localStorage load. Reach it through the forward flow (select use case →
  Continue). (`/document-intelligence` is safe to hard-navigate — its redirect is
  guarded by `isLoading`.)

## Test Cases

### FS-DI-01: Landing Page Redirects to Use Case Selection

**Pre-conditions**: Navigate to `http://localhost:8080`

**Steps**:

1. Open the application.
2. Confirm the browser lands on the Use Case step.

**Expected Results**:

1. The URL is `/use-case`.
2. The "Choose a Use Case" heading (H1) is visible.

**Status**: Pending - Awaiting implementation

---

### FS-DI-02: Use Case Page Renders the FSI Options and a Disabled Continue

**Pre-conditions**: Navigate to `http://localhost:8080` (lands on `/use-case`)

**Steps**:

1. Check the heading and instruction text.
2. Confirm all five FSI use-case cards are present.
3. Check the "Continue with Selection" button.

**Expected Results**:

1. The "Choose a Use Case" heading and the instruction body are visible.
2. Five cards are visible: Companies Credit Rating and Market Research; Exception Handling in Payment Processing; AI-Powered Investment Research Summarization; Client Onboarding KYC Document Review; Loan Origination Document Intelligence.
3. The "Continue with Selection" button is disabled (nothing selected yet).

**Status**: Pending - Awaiting implementation

---

### FS-DI-03: Selecting a Use Case Enables Continue and Navigates to Sources

**Pre-conditions**: Navigate to `http://localhost:8080/use-case`

**Steps**:

1. Click the "Companies Credit Rating and Market Research" card.
2. Confirm "Continue with Selection" becomes active.
3. Click "Continue with Selection".

**Expected Results**:

1. The card is selected (highlighted).
2. The "Continue with Selection" button is enabled.
3. The browser navigates to `/sources` and the "Set-up your Sources" heading is visible.

**Status**: Pending - Awaiting implementation

---

### FS-DI-04: Sources Page Default State (all selected, sync enabled, continue disabled)

**Pre-conditions**: A use case is selected (or seed `selectedUseCase` in localStorage) and the page is at `/sources`

**Steps**:

1. Check the "Set-up your Sources" heading.
2. Confirm the three data sources are listed and selected.
3. Check the "Sync Sources" and "Continue" buttons.

**Expected Results**:

1. The "Set-up your Sources" heading is visible.
2. "Connect with a local drive", "Connect with S3" and "Connect with Google Drive" are visible and the "Select All Sources" checkbox is checked.
3. "Sync Sources" is enabled; "Continue" is disabled until an ingestion completes.

**Status**: Pending - Awaiting implementation

---

### FS-DI-05: Document Intelligence Renders the Assistant and Q&A Interface

**Pre-conditions**: A use case + sources are selected (seed `selectedUseCase` / `selectedSources` in localStorage) and the page is at `/document-intelligence`

**Steps**:

1. Confirm the documents sidebar renders.
2. Confirm the assistant header renders with the selected use case.
3. Confirm the global controls (Start Over, Scheduled Report Open) are present.
4. Confirm the Q&A controls (Quick Questions, question input, Ask button) are present.

**Expected Results**:

1. "Available Documents" heading and "Add a local file" button are visible.
2. "Document Assistant" heading and "Available for Credit Rating" text are visible.
3. "Start Over" and "Open" (Scheduled Report) buttons are visible.
4. "Quick Questions" heading, the question input, and the "Ask" button are visible.

**Status**: Pending - Awaiting implementation

---

### FS-DI-06: Syncing Sources Completes Ingestion and Continue Opens Document Intelligence

**Pre-conditions**: Full stack running — the backend + a live MongoDB Atlas cluster with Search + Vector Search, Bedrock access, and a Voyage AI key (running from the staged CI job).

**Steps**:

1. Select the "Companies Credit Rating and Market Research" use case and Continue to `/sources`.
2. Click "Sync Sources".
3. Wait for the ingestion log console to report completion.
4. Click "Continue".

**Expected Results**:

1. The "Set-up your Sources" heading is visible.
2. The "Sync Sources" button switches to "Syncing…" and log lines stream into the console (role="log").
3. "Continue" becomes enabled within the timeout (a "completed successfully" log line is detected).
4. The browser navigates to `/document-intelligence` and the "Document Assistant" heading is visible.

**Status**: Pending - Awaiting implementation

> Ingestion runs a supervisor multi-agent pipeline and can take a minute or two;
> the test allows up to 240s. Requires a live AI backend — it is **skipped**
> automatically when the beforeAll probe through the frontend proxy finds no
> reachable backend (e.g. a frontend-only local build).

---

### FS-DI-07: Asking a Question Renders an AI Answer

**Pre-conditions**: At `/document-intelligence` with the backend Q&A endpoint live (Atlas + Bedrock + Voyage wired). The "What can you do for me?" question is answered even before any document is selected.

**Steps**:

1. Select "What can you do for me?" from the Quick Questions dropdown (the `<select>` renders on the 1280px test viewport; its option value is `capabilities`).
2. Wait for the assistant to respond.

**Expected Results**:

1. The assistant begins answering (a user + assistant exchange appears).
2. "Start New Chat" becomes visible — this control only renders once a real conversation exchange exists, which is the reliable non-deterministic-safe signal that a response was produced.

**Status**: Pending - Awaiting implementation

> AI output is non-deterministic — assert only that a response rendered, never
> the answer text (QA rule 4). Skipped when the backend is unavailable, so a
> frontend-only local run stays green.
