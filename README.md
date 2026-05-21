# TrueNestAuto — Phase 1

Real-time dealer inventory analysis. Submit a VIN, JSON payload, or CSV — watch processing stream live via SSE, then view a rule-based summary per vehicle.

UI built with **Tailwind CSS + shadcn/ui**. Backend: **Next.js 15 + TypeScript + PostgreSQL**.

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 18+ |
| Docker | 20+ (for local Postgres) |
| psql | optional — only needed for manual migrations |

---

## Quick Start (Docker Compose — recommended)

```bash
# 1. Clone and enter the repo
git clone <repo-url>
cd truenest-auto

# 2. Start Postgres (init.sql runs automatically on first container boot)
docker compose up -d

# 3. Install dependencies
npm install

# 4. Configure environment
cp .env.example .env.local
# .env.local already has defaults that match docker-compose.yml

# 5. Start the dev server
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Manual Postgres Setup (alternative)

If you have an existing Postgres instance:

```bash
# Create the database
createdb truenest

# Apply migration
psql postgresql://postgres:postgres@localhost:5432/truenest -f migrations/init.sql

# Or using the npm script (reads DATABASE_URL from env)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/truenest npm run migrate
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/truenest` | Postgres connection string (port **5433** when using Docker Compose; maps to Postgres **5432** inside the container) |
| `PORT` | `3000` | Next.js listen port |
| `NODE_ENV` | `development` | Runtime environment |
| `SERVICE_ROLE_KEY` | `changeme` | Reserved for future auth middleware |

Copy `.env.example` to `.env.local` and edit as needed.

---

## Using the UI

### Landing Page — `http://localhost:3000`

| Field | What to enter |
|---|---|
| Your name / user ID | Any string e.g. `dealer_123` |
| VIN | 17-char VIN e.g. `1HGCM82633A004352` |
| JSON payload | Paste a full submission JSON |
| Dealer URL | `https://dealer.example.com` → prompts CSV upload or demo |
| CSV upload | Click the upload icon, select a `.csv` file |

Click **Analyze Inventory** → redirected to the streaming dashboard.

### Streaming Dashboard — `/dashboard/:jobId`

- Connects to SSE stream automatically
- Vehicle card updates in real time as the worker progresses
- Progress bar tracks: `normalizing → fetching_market_data → generating_summary → done`
- When complete, click **View Summary** on the card

### Summary Modal

Rule-based analysis (Phase 1, no AI required):

| Field | Calculation |
|---|---|
| Days on Lot | Today − submission date |
| Holding Cost | Days × $35/day |
| Market Estimate | Simulated ±4% of asking price |
| Competitor Delta | Asking price − market estimate |
| Recommendation | Auto-generated text based on delta |

---

## API Reference

### POST /api/vehicle/submit

Submit a vehicle for processing.

**Required fields:** `submitted_by` + `timestamp` + either `vehicle.vin` (17 chars) or `vehicle.year` + `vehicle.make` + `vehicle.model`.

**Idempotency:** Pass `Idempotency-Key: <unique-string>` header (or `idempotency_key` body field) to make the request safe to retry. A duplicate key returns `409` with the original result.

**Request**
```bash
curl -X POST http://localhost:3000/api/vehicle/submit \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: my-unique-key-001" \
  -d @sample_vehicle.json
```

**Success response (200)**
```json
{
  "submission_id": "a1b2c3d4-...",
  "job_id": "e5f6a7b8-...",
  "status": "pending"
}
```

**Validation error (400)**
```json
{
  "status": 400,
  "error": "validation_error",
  "details": [
    { "field": "submitted_by", "message": "submitted_by is required" }
  ]
}
```

**Duplicate idempotency key (409)**
```json
{
  "submission_id": "a1b2c3d4-...",
  "job_id": "e5f6a7b8-...",
  "status": "completed"
}
```

---

### GET /api/vehicle/jobs/:jobId

Fetch current job status.

```bash
curl http://localhost:3000/api/vehicle/jobs/<job_id>
```

**Response (200)**
```json
{
  "id": "e5f6a7b8-...",
  "submission_id": "a1b2c3d4-...",
  "status": "processing",
  "progress": { "step": "fetching_market_data", "percent": 60 },
  "error": null,
  "created_at": "2026-05-20T12:00:00Z",
  "updated_at": "2026-05-20T12:00:05Z"
}
```

---

### GET /api/vehicle/jobs/:jobId/stream

Stream live job progress via Server-Sent Events. The simulated worker advances the job through `pending → processing → completed` over ~10 seconds.

```bash
# -N disables curl buffering so events print as they arrive
curl -N http://localhost:3000/api/vehicle/jobs/<job_id>/stream
```

**Event stream**
```
event: progress
data: {"id":"...","status":"pending","progress":{},...}

event: progress
data: {"id":"...","status":"processing","progress":{"step":"normalizing","percent":25},...}

event: progress
data: {"id":"...","status":"processing","progress":{"step":"fetching_market_data","percent":60},...}

event: completed
data: {"id":"...","status":"completed","progress":{"step":"done","percent":100},...}
```

Named events: `progress` (update), `completed` (job done), `failed` (job failed), `timeout` (60 s limit reached), `error` (poll failure).

---

## Curl Examples

```bash
# Submit a vehicle (from project root)
curl -s -X POST http://localhost:3000/api/vehicle/submit \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: demo-001" \
  -d @sample_vehicle.json | jq .

# Submit without VIN — use year/make/model instead
curl -s -X POST http://localhost:3000/api/vehicle/submit \
  -H "Content-Type: application/json" \
  -d '{"submitted_by":"user_1","timestamp":"2026-05-20T12:00:00Z","vehicle":{"year":2020,"make":"Toyota","model":"Camry"}}' | jq .

# Check job status (replace <job_id>)
curl -s http://localhost:3000/api/vehicle/jobs/<job_id> | jq .

# Stream SSE events live
curl -N http://localhost:3000/api/vehicle/jobs/<job_id>/stream

# Trigger 409 — reuse the same idempotency key
curl -s -X POST http://localhost:3000/api/vehicle/submit \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: demo-001" \
  -d @sample_vehicle.json | jq .

# Trigger 400 — missing submitted_by
curl -s -X POST http://localhost:3000/api/vehicle/submit \
  -H "Content-Type: application/json" \
  -d '{"vehicle":{"make":"Ford","model":"F-150","year":2021}}' | jq .
```

---

## Smoke Tests

```bash
chmod +x verify_submission.sh
./verify_submission.sh
```

Runs 5 checks: submit (200), job status (200), duplicate idempotency key (409), validation error (400), SSE stream event received.

---

## Project Structure

```
truenest-auto/
├── migrations/init.sql              # DB schema (auto-runs via Docker Compose)
├── docker-compose.yml               # Postgres 15 service
├── tailwind.config.ts               # Tailwind CSS v3 config
├── postcss.config.mjs               # PostCSS config
├── sample_vehicle.json              # Example payload
├── verify_submission.sh             # Smoke test script
├── .env.example                     # Environment variable template
└── src/
    ├── lib/
    │   ├── db.ts                    # pg Pool singleton
    │   ├── schemas.ts               # Zod validation schemas
    │   └── utils.ts                 # cn() Tailwind helper
    ├── components/
    │   ├── ui/                      # shadcn-style base components
    │   │   ├── button.tsx
    │   │   ├── input.tsx
    │   │   ├── card.tsx
    │   │   ├── badge.tsx
    │   │   ├── dialog.tsx
    │   │   └── progress.tsx
    │   ├── AnalyzeForm.tsx          # Landing page form
    │   ├── VehicleCard.tsx          # Per-vehicle card with live progress
    │   └── VehicleModal.tsx         # Rule-based summary modal
    └── app/
        ├── globals.css              # Tailwind directives + CSS variables
        ├── layout.tsx               # Root layout
        ├── page.tsx                 # Landing page (/)
        ├── dashboard/[jobId]/
        │   └── page.tsx             # Streaming dashboard (/dashboard/:jobId)
        └── api/vehicle/
            ├── submit/route.ts      # POST /api/vehicle/submit
            └── jobs/[jobId]/
                ├── route.ts         # GET /api/vehicle/jobs/:jobId
                └── stream/route.ts  # GET /api/vehicle/jobs/:jobId/stream (SSE)
```

---

## Architecture Notes

**Idempotency**
The `vehicle_submissions` table has a partial unique index on `idempotency_key WHERE idempotency_key IS NOT NULL`. The submit handler does a pre-check read before writing; if two concurrent requests with the same key both pass the read, Postgres raises a `23505` unique constraint violation which is caught in the rollback handler — the loser re-queries and returns the winner's result as a 409.

**SSE / simulated worker**
`simulateWorker` is a fire-and-forget async function that writes directly to `vehicle_jobs` over ~10 seconds. The stream handler polls every 1.5 s and pushes the latest row as `event: progress` until a terminal state (`completed`/`failed`/`cancelled`) or a 60 s timeout. In production, replace `simulateWorker` with a real worker process (queue consumer, cron, etc.) — the stream handler needs no changes.

**UI**
Built with Tailwind CSS v3 + shadcn-style components (manually scaffolded, no CLI dependency). The dashboard page is a client component that opens an `EventSource` connection on mount and updates React state as SSE events arrive. The summary modal uses rule-based logic only — no external API calls required.

**No external API keys required**
MarketCheck and OpenAI integrations are deferred to Phase 2. The current worker simulates those steps with timed DB updates.

---

## Running Tests

```bash
npm test
```

36 unit tests covering: Zod schema validation, POST /api/vehicle/submit (happy path, idempotency, validation errors, race conditions), GET /api/vehicle/jobs/:jobId (200, 404, 400).

---

## Time Spent

~3 hours total: schema design, route implementation, idempotency edge-case handling, SSE streaming, UI (landing page, streaming dashboard, rule-based summary modal), smoke test script, documentation.