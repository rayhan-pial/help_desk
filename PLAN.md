# SupportHub — Learning Project Plan

**Goal:** Master a new stack by building one real project that uses every topic deeply:
**Bun · Hono · TypeScript · SST · AWS SQS · OpenSearch · OpenAI Agents SDK · DynamoDB** (+ OpenAPI docs as a bonus).

**How we work:** Claude is the mentor, you write the code. Each phase has concepts to learn,
concrete tasks, and a checkpoint we verify together before moving on.

---

## 1. What we're building

**SupportHub** — an AI-powered help desk & knowledge base (think a mini Zendesk/Intercom):

- Customers create **support tickets**; staff manage them through a REST API.
- A **knowledge base** of help articles.
- Every ticket action triggers **async background work** (notifications, audit log, SLA escalation) — the stuff you'd use Celery for today, done with SQS.
- **Full-text search** with filters, facets, and autocomplete over tickets + articles, powered by OpenSearch, kept in sync automatically via DynamoDB Streams.
- An **AI support agent** (OpenAI Agents SDK) that chats with users, answers from the knowledge base, looks up ticket status, and escalates by creating tickets — with multi-agent handoffs, guardrails, and streamed responses.
- Everything defined and deployed to AWS with **SST**.

This domain is chosen deliberately: it has CRUD, async workflows, search, and an obvious AI use case — so every topic gets used for a *real reason*, not bolted on.

## 2. Architecture

```
                     ┌─────────────────────────────────────────────┐
                     │              SST (Infrastructure)           │
                     │   defines & deploys everything below        │
                     └─────────────────────────────────────────────┘

 Client (HTTP / SSE)
        │
        ▼
┌───────────────────┐    read/write     ┌───────────────────┐
│   Hono API (TS)   │ ────────────────▶ │     DynamoDB      │
│  on AWS Lambda    │                   │  (single table)   │
│  - REST + SSE     │                   └─────────┬─────────┘
│  - zod validation │                             │ Streams
│  - JWT auth       │                             ▼
│  - OpenAPI docs   │                   ┌───────────────────┐
└─────────┬─────────┘                   │  Indexer Lambda   │
          │ enqueue                     └─────────┬─────────┘
          ▼                                       ▼
┌───────────────────┐                   ┌───────────────────┐
│    SQS queues     │                   │    OpenSearch     │
│ standard + FIFO   │                   │ full-text, facets,│
│      + DLQs       │                   │   autocomplete    │
└─────────┬─────────┘                   └───────────────────┘
          ▼
┌───────────────────┐    ┌────────────────────────────────────┐
│  Worker Lambdas   │    │   AI Agent (OpenAI Agents SDK)     │
│  notifications,   │    │  triage agent → handoffs to        │
│  audit, escalate  │    │  specialist agents; tools call     │
└─────────▲─────────┘    │  OpenSearch, DynamoDB, SQS;        │
          │              │  guardrails; streaming via SSE     │
     SST Cron            └────────────────────────────────────┘
   (SLA checker)
```

## 3. Topic coverage map

| Topic | Where it's used in SupportHub |
|---|---|
| **Bun** | Runtime for local dev, package manager, test runner (`bun test`), scripts, bundling |
| **TypeScript** | Entire codebase: types, generics, discriminated unions, zod inference, strict mode |
| **Hono** | The API: routing, middleware (auth/logging/CORS/errors), zod validation, SSE streaming, testing via `app.request()` |
| **DynamoDB** | All persistence: single-table design, GSIs, Query vs Scan, pagination, condition expressions, transactions, TTL, **Streams** |
| **SQS** | Async workers (your Celery replacement): standard + FIFO queues, DLQs, visibility timeout, batching, partial batch failure, idempotency |
| **OpenSearch** | Search: mappings, analyzers, bulk indexing, multi_match, filters, aggregations (facets), highlighting, search_after pagination, autocomplete |
| **SST** | All infra as code: `sst dev` live dev, Lambda, API, queues, table, cron, secrets, resource linking, stages (dev/prod) |
| **OpenAI Agents SDK** | The AI agent: function tools, multi-agent handoffs, guardrails, structured outputs, sessions/memory, streaming |
| **OpenAPI** (bonus) | Auto-generated spec + Swagger/Scalar UI via `@hono/zod-openapi` |

## 4. Translation guide (your world → new world)

| You know (Python) | You're learning | Key mindset shift |
|---|---|---|
| pip + venv + uvicorn | **Bun** | One tool does packages, runtime, tests, bundling |
| FastAPI | **Hono** | Very similar feel: decorators→chained routes, Pydantic→zod |
| Pydantic | **zod** | Schema defined once, TS types *inferred* from it |
| PostgreSQL | **DynamoDB** | Biggest shift: design for access patterns first, no joins, no ad-hoc queries |
| Celery + Redis | **SQS + Lambda workers** | No worker daemon; queue triggers functions. Visibility timeout ≈ ack; DLQ ≈ dead letter |
| Postgres full-text / ES | **OpenSearch** | Same family as Elasticsearch — inverted index, analyzers, aggregations |
| Django settings/deploys | **SST** | Infra lives in code next to app code; `sst dev` runs cloud resources against local code |
| celery beat | **SST Cron** | Cron-triggered Lambdas |

---

## 5. The phases

Rough total: **7–9 weeks part-time** — at the user's pace of 4–5 h/day, realistically **3–4 weeks**. Each phase ends with a checkpoint — we don't move on until it passes.

### Phase 0 — Foundations: Bun + TypeScript (≈ 3–4 days)
**Learn:** Bun install/init/run/test; tsconfig strict mode; TS fundamentals through exercises — primitives, interfaces vs types, generics, unions & discriminated unions, `unknown` vs `any`, async typing; zod basics.
**Do:**
1. Install Bun, init the repo (`bun init`), set up `tsconfig.json` (strict).
2. Build the domain types package: `Ticket`, `Article`, `User` as discriminated unions + zod schemas with inferred types.
3. Write `bun test` unit tests for the schemas.
**Checkpoint:** `bun test` green; you can explain why we infer TS types from zod instead of writing both.

### Phase 1 — Hono API core (≈ 4–5 days)
**Learn:** Hono app structure, routing, Context, middleware chain, `@hono/zod-validator`, error handling, environment bindings, testing handlers without a server.
**Do:**
1. Hono app running locally on Bun with `/health`.
2. CRUD routes for tickets + articles backed by a simple **in-memory repository** (we add the real DB next phase — one new concept at a time).
3. Middleware: request logger, CORS, central error handler, stub auth.
4. Tests using `app.request()`.
**Checkpoint:** Full CRUD over HTTP with validation errors returning clean 400s; tests green.

### Phase 2 — DynamoDB (≈ 6–7 days — the biggest mental shift)
**Learn:** Partition/sort keys, single-table design, access patterns, GSIs, Query vs Scan, cursor pagination, condition expressions, transactions, TTL, capacity modes.
**Do:**
1. Run DynamoDB Local in Docker.
2. **Before writing code:** write `docs/data-model.md` listing every access pattern (get ticket by id, list tickets by user, list by status sorted by date, …) and design the table + GSIs on paper.
3. Implement DynamoDB repositories with `@aws-sdk/lib-dynamodb`, swap them in behind the same repository interface (your in-memory repo becomes the test fake).
4. Add cursor-based pagination to list endpoints.
**Checkpoint:** API fully backed by DynamoDB Local; you can explain why "add a WHERE clause later" doesn't work in Dynamo.

### Phase 3 — SST: to the cloud (≈ 4–5 days)
**Learn:** SST v3 concepts: components, stages, resource linking, secrets, `sst dev` (live Lambda development), what actually runs where (Bun locally, Node on Lambda).
**Do:**
1. `sst init`; define the DynamoDB table and the Hono app as a Lambda (via `sst.aws.Function` + URL or ApiGatewayV2) in `sst.config.ts`.
2. Use resource linking so handlers get the table name without env-var plumbing.
3. Run `sst dev` and hit your cloud-backed API while editing code live.
4. Add a secret (e.g. JWT secret) via `sst secret`.
**Checkpoint:** Deployed `dev` stage; `curl` works against the real AWS URL; you can explain stages.

### Phase 4 — SQS: async pipeline (≈ 5–6 days)
**Learn:** Standard vs FIFO queues, visibility timeout, DLQs + redrive, batch consumption, partial batch failure reporting, idempotent consumers, message attributes; how this maps to everything you did with Celery.
**Do:**
1. Standard queue + worker Lambda: on ticket create/update → enqueue → worker "sends" notification (logs it) and writes an audit record.
2. FIFO queue for the ticket event log (ordering per ticket via message group id).
3. DLQ with maxReceiveCount; send a poison message and watch it land there; set up redrive.
4. Make workers idempotent (conditional writes in Dynamo).
5. SST Cron: SLA checker runs every N minutes, finds overdue tickets, enqueues escalations.
**Checkpoint:** Create a ticket → async side effects appear; poison message ends in DLQ; you can explain visibility timeout vs Celery acks_late.

### Phase 5 — OpenSearch (≈ 6–7 days)
**Learn:** Index mappings, analyzers, inverted index intuition, bulk API, multi_match, bool queries (must/filter/should), aggregations, highlighting, search_after, autocomplete strategies; the DynamoDB→OpenSearch sync pattern.
**Do:**
1. Run OpenSearch + Dashboards locally in Docker; design mappings for tickets + articles.
2. **Event-driven sync:** enable DynamoDB Streams → indexer Lambda → upsert/delete documents in OpenSearch (the canonical AWS pattern).
3. Search endpoints: `/search` with full-text + filters + facet counts (by status/category) + highlighting + search_after pagination; `/search/suggest` autocomplete.
4. Deploy a small AWS OpenSearch domain via SST (cost note below), point the deployed stack at it.
**Checkpoint:** Create/update a ticket via the API → it's searchable within seconds with no explicit indexing call in the API code.

### Phase 6 — OpenAI Agents SDK (≈ 6–7 days)
**Learn:** Agents (instructions/model/tools), function tools with zod parameters, multi-agent handoffs, input/output guardrails, structured outputs, sessions & memory, streaming, tracing.
**Do:**
1. Simple agent with one tool: `searchKnowledgeBase` (calls your OpenSearch service). Chat endpoint answers questions from your KB.
2. Add tools: `getTicketStatus` (Dynamo), `createTicket` (your service + SQS side effects fire automatically).
3. Multi-agent: **triage agent** hands off to **billing** / **technical** specialist agents.
4. Guardrails: input guardrail (off-topic detection), output guardrail (no internal IDs/PII leak).
5. Conversation memory persisted in DynamoDB (session id → history).
6. Stream agent responses over SSE with Hono's `streamSSE`.
**Checkpoint:** A chat session where the agent answers from the KB, checks a real ticket, and escalates by creating one — streamed token by token.

### Phase 7 — Production polish (≈ 4–6 days)
**Learn:** JWT auth in Hono, rate limiting, structured logging, OpenAPI generation, multi-stage deploys, basic observability.
**Do:**
1. Real JWT auth middleware (`hono/jwt`) with roles (customer vs staff); protect routes.
2. Rate limiting middleware.
3. Migrate routes to `@hono/zod-openapi` → auto-generated OpenAPI spec + Scalar docs UI.
4. Harden tests; deploy a `prod` stage; CloudWatch: find your logs, add a DLQ alarm.
5. Write the README with the architecture diagram — explaining it cements it.
**Checkpoint:** Documented, tested, authenticated system on a prod stage. Project complete. 🎉

---

## 6. Cost notes (important)

- **Lambda, SQS, DynamoDB, API Gateway:** effectively **free** at learning scale (generous free tiers).
- **OpenAI API:** a few dollars total for the agent phase (use `gpt-4o-mini` while developing).
- **AWS OpenSearch is the only real cost** (~$25–30/month for the smallest `t3.small.search` domain, no meaningful free tier). Strategy: do all OpenSearch learning against **local Docker**, deploy the AWS domain only during Phase 5's deploy step and the demo, then `sst remove` it. Expected: **$5–15 total**.
- Always develop in a `dev` stage you can tear down with `sst remove`.

## 7. Prerequisites

- [x] Bun installed
- [ ] Docker Desktop — install at start of Phase 2
- [ ] AWS account + IAM credentials (`aws configure`) — create at start of Phase 3 (new AWS accounts get free-plan credits; we'll check OpenSearch eligibility then)
- [ ] OpenAI API key — get at start of Phase 6
- [ ] Node.js installed (SST's CLI and Lambda runtime use it; Bun remains our dev tool) — check at Phase 3

## 8. Progress

| Phase | Status |
|---|---|
| 0 — Bun + TypeScript | 🔄 in progress (started 2026-07-17) |
| 1 — Hono API | ⬜ not started |
| 2 — DynamoDB | ⬜ not started |
| 3 — SST | ⬜ not started |
| 4 — SQS | ⬜ not started |
| 5 — OpenSearch | ⬜ not started |
| 6 — OpenAI Agents SDK | ⬜ not started |
| 7 — Polish | ⬜ not started |
