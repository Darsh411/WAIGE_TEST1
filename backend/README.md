# PayAzzure AI Assistant Backend

An agentic AI backend for the PayAzzure HR chat assistant. It exposes the
PayAzzure read-only data API (FastAPI) to **Claude as tools** — Claude understands
the user's question, picks the right tool(s), the backend calls the data API with
the user's JWT, and Claude streams back an answer plus chart/table artifacts.

This is **not** the legacy `Beta_MCP` architecture. Routing is model-driven (no
regex intent maps); guardrails actually enforce; numbers are never fabricated.

## Stack

- **Node.js** (latest LTS, ≥ 22) + **TypeScript**, **Fastify**
- **Claude** via the official **`@anthropic-ai/sdk`** (manual streaming tool loop)
- In-memory session memory + structured audit logs
- Optional durable conversation history in Postgres (`uat3.tbl_rv_global`), off
  unless `CHAT_HISTORY_ENABLED=true` — the chat path never waits on it

## Setup

```bash
cd payazzure_fe/backend
nvm use            # or install the latest LTS
npm install
cp .env.example .env   # then fill CLAUDE_API_KEY (reuse the existing key)
npm run dev            # http://localhost:8787
```

### Required env (`.env`)

| Var | Purpose |
|---|---|
| `CLAUDE_API_KEY` | Anthropic key (reuse the existing one) |
| `CLAUDE_MODEL` | `claude-sonnet-4-6` (swap to `claude-opus-4-8` for harder reasoning) |
| `DATA_API_BASE_URL` | `https://api.payazzure.com` |
| `CORS_ORIGIN` | Frontend origin(s), comma-separated (e.g. `http://localhost:5173`) |
| `PORT` | default `8787` |

## Endpoints

| Method | Path | Notes |
|---|---|---|
| `POST` | `/agent/v1/auth/login` | Proxies to the data API; returns `{ access_token, token_type }` |
| `POST` | `/agent/v1/assistant/chat` | **SSE stream** — requires `Authorization: Bearer <JWT>` |
| `GET` | `/agent/health` | Liveness |
| `GET` | `/agent/ready` | Checks Claude key + data API reachability |

All backend routes live under the `/agent` base path.

### Chat request

```json
{ "message": "show my net salary trend for the last 3 months",
  "conversationId": "optional-id-for-follow-ups",
  "history": [{ "role": "user", "content": "..." }] }
```

### SSE events (BE → browser)

| `event:` | `data` |
|---|---|
| `step` | `{ label }` — a tool call, shown as a "thinking" step |
| `token` | `{ text }` — a chunk of the streamed answer |
| `artifact` | `{ artifact }` — a recharts-native `ChartSpec` or `TableSpec` |
| `done` | `{ conversationId, auditId }` |
| `error` | `{ message, refusal? }` |

## How it works

1. **Guardrail** (`services/guardrails.ts`) screens the message for
   prompt-injection / secret-exfiltration / abuse and short-circuits with a safe
   refusal before Claude is ever called.
2. **Orchestrator** (`ai/orchestrator.ts`) runs a streaming tool loop. Every
   read-only data endpoint is exposed as a Claude tool (`ai/tools.ts`); infra params
   (branch/company/FY) are auto-filled from the JWT + Global Variables, so the
   model only supplies semantic params (month, year).
3. **Charts/tables** are built deterministically from the real fetched rows
   (`services/artifacts.ts`) via `render_chart` / `render_table` — the model
   chooses fields, never values.
4. **PII** (PAN, Aadhaar, UAN, bank, IFSC, DOB, …) is redacted before tool data
   reaches Claude. A **numeric-drift** check flags any answer number not present
   in the fetched data.
5. **Authorization** is enforced by the data API (employee-scoped JWT, 403 for
   others' data) — no prompt can bypass it.

## Scripts

```bash
npm run dev        # watch mode
npm run build      # tsc -> dist/
npm start          # run compiled
npm run typecheck  # tsc --noEmit
npm test           # vitest
```

## Frontend wiring

Point the frontend at this backend and it works with the existing login flow:

```
# frontend/.env
VITE_API_BASE_URL=http://localhost:8787
```

The Assistant page (`src/pages/Assistant.tsx`) streams from `/agent/v1/assistant/chat`
via `src/services/assistant.service.ts` and renders artifacts with recharts
(`src/components/assistant/ArtifactView.tsx`).
