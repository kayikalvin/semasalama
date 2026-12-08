# Sema-Salama — Architecture & Codebase Guide

> Swahili for **"Call for Safety"** — a real-time crisis intelligence platform that turns
> noisy, multilingual emergency reports (SMS, social media, crowdsourced) into geolocated,
> deduplicated incidents pushed to the tactical maps first responders already use.

| | |
|---|---|
| **Status** | Working MVP — full pipeline running end-to-end in Docker Compose |
| **License** | MIT (code) |
| **Grant pitch** | See [`GRANT_SUMMARY.md`](GRANT_SUMMARY.md) |
| **Repository** | `github.com/kayikalvin/semasalama` |

**One-line summary:** community members send an SMS in Swahili or Sheng; within ~15 seconds
a deduplicated, geocoded, severity-rated incident appears as a map marker on responder
**ATAK** tactical displays and on a live web dashboard — collapsing disaster-response
dispatch latency from a manual 2–4 hours toward a sub-5-minute target.

---

## 1. The problem this codebase solves

During a major flood in Kenya (Tana River, Nyando floodplains, Nairobi flash floods),
response agencies such as the **Kenya Red Cross** and the **National Disaster Management
Unit (NDMU)** are simultaneously *overwhelmed and information-starved*. The signals exist —
thousands of SMS, social posts, and crowdsourced reports — but they are:

- **Unstructured** — natural language, not machine-readable
- **Multilingual** — mixed English, Swahili, and Sheng (Kenyan urban slang)
- **Redundant** — the same bridge collapse reported 50 times
- **Geographically imprecise** — "near Mzee Ochieng's shop" rather than GPS coordinates
- **Incompatible** — no channel speaks directly to the tools responders actually use

Sema-Salama is the translation and routing layer between those raw signals and first
responders.

---

## 2. System architecture at a glance

The system is a **unidirectional data pipeline** with three guarantees: *zero message loss*,
*one incident per event* (deduplication), and *standard tactical output* (CoT XML).

```
                        INGESTION                     PROCESSING                    DELIVERY
┌─────────────────┐   ┌─────────────────┐   ┌────────────────────────┐   ┌──────────────────────┐
│  SMS (Africa's  │   │                 │   │                        │   │  ATAK / WinTAK /     │
│  Talking)       │──▶│                 │   │   Python ML Worker     │   │  FreeTAKServer       │
│  X / Twitter    │   │   API Gateway   │   │   (batch, async)       │   │  (CoT XML over TCP)  │
│  Ushahidi       │──▶│   (Node.js,     │──▶│                        │──▶│                      │
│  Public report  │   │   Express)      │   │  NLP → Geocode →       │   │  React map dashboard │
│  form           │   │                 │   │  Dedupe → PostGIS      │   │  (Socket.IO live)    │
└─────────────────┘   └────────┬────────┘   └───────────┬────────────┘   │                      │
                              │                        │                │  SMS alerts to       │
                              │  Redis Streams         │                │  nearby responders   │
                              │  (durable queue)       │                │  (Africa's Talking)  │
                              └────────────────────────┘                └──────────────────────┘
```

```mermaid
flowchart LR
    subgraph Ingest
        SMS[SMS webhook] --> GW
        X[X/Twitter webhook] --> GW
        USH[Ushahidi webhook] --> GW
        PUB[Public report form] --> GW
        GW[API Gateway<br/>backend/server.js]
    end
    GW -->|"XADD emergency:feed"| RS[(Redis Streams)]
    RS -->|"XREADGROUP batch"| W[ML Worker<br/>ml_core/]
    W -->|"find_or_create_group"| PG[(PostGIS<br/>db/)]
    W -->|"CoT XML"| TAK[(FreeTAKServer)]
    W -->|"incident:notifications"| RS2[(Redis Stream)]
    W -->|"SMS alert"| AT[Africa's Talking]
    RS2 --> SIO[Socket.IO]
    SIO --> UI[React dashboard]
    PG --> API[/api/incidents/]
    API --> UI
```

### Pipeline stages

| Stage | Technology | Role |
|---|---|---|
| **Ingestion** | Node.js + Express (`backend/server.js`) | Verified webhooks for every channel; first line of rate limiting |
| **Queue** | Redis Streams | Durable, replayable message backbone with consumer groups |
| **Processing** | Python worker (`ml_core/ml_worker.py`) | Batch NLP, geocoding, deduplication, persistence, CoT + SMS output |
| **Store** | PostgreSQL + PostGIS | Incident, group, responder, gazetteer, and transmission records |
| **Geocoding** | Nominatim → Photon → local gazetteer | Resolves informal Kenyan landmarks to GPS coordinates |
| **Tactical out** | CoT XML emitter | One standard Cursor on Target message per incident, native to ATAK |
| **Live out** | Redis Stream → Socket.IO | Real-time push to the web dashboard |
| **Web** | React + Leaflet (`frontend/`) | Tactical map, analytics, admin, and public reporting UI |
| **Edge** | nginx | Reverse proxy, static hosting, second rate-limiting layer |

---

## 3. Repository layout

```
semasalama/
├── docker-compose.yml        # 7-service orchestration (single command to run the platform)
├── nginx.conf                # Reverse proxy: /api → gateway, / → static dashboard, rate limits
├── fts_config.yml            # FreeTAKServer configuration (CoT ports)
├── .env                      # Environment secrets (never committed)
│
├── backend/                  # Ingestion gateway (Node.js 22+, Express 4)
│   ├── server.js             # ALL API routes, webhooks, rate limits, auth, Redis streams, metrics
│   ├── swagger.json          # OpenAPI spec served at /api/docs
│   ├── tests/api.test.js     # Mocha integration tests (rate limits, auth, endpoints)
│   └── Dockerfile
│
├── ml_core/                  # Python ML worker (Python 3, psycopg2, transformers)
│   ├── ml_worker.py          # Consumer-group worker loop, batching, retries, dead-letter, CoT/SMS out
│   ├── nlp_pipeline.py       # Sheng normalization, language detect, NER + zero-shot classification,
│   │                         #   gazetteer/heuristic location fallbacks
│   ├── geocoder.py           # Token-bucketed Nominatim → Photon → local gazetteer, LRU cache
│   ├── clustering.py         # Geohash + advisory-lock deduplication into incident groups
│   ├── cot_emitter.py        # Builds CoT XML (ATAK-compatible) for each incident
│   ├── sms_alerter.py        # Alerts responders whose coverage polygon contains the incident
│   ├── db.py                 # Shared Postgres connection pool
│   ├── model_versioning.py   # model_registry.json — versioned model tracking
│   ├── feedback_loop.py      # Resolved incidents → feedback:train stream (future fine-tuning)
│   ├── batch_dashboard.py    # Aggregate pipeline statistics
│   ├── sheng_dict.json       # 266+ Sheng→English crisis vocabulary
│   └── Dockerfile
│
├── db/
│   ├── init.sql              # Full schema: PostGIS extensions, tables, indexes, triggers
│   ├── seed.sql              # Kenya Red Cross responder + starter gazetteer
│   └── seed_kenya_gazetteer.sql  # 369+ Kenyan landmarks for offline geocoding
│
├── frontend/                 # React 19 + Vite dashboard (react-leaflet, zustand, socket.io-client)
│   └── src/
│       ├── main.jsx / App.jsx        # Shell, map, responsive layout, routing (/report)
│       ├── store.js                  # Zustand global store: incidents, filters, analytics, responders
│       ├── IncidentPanel.jsx         # Urgency-coded live incident list
│       ├── IncidentDetail.jsx        # Detail card (landmark, geocode, confidence, resolve)
│       ├── ClusterLayer.jsx          # Leaflet marker-cluster + heat layer
│       ├── GeolocateButton.jsx       # Locate-me control (temporary map pin)
│       ├── ReportForm.jsx            # Public incident reporting form
│       ├── ResponderManager.jsx      # Admin CRUD for response organizations
│       ├── DeadLetterAdmin.jsx       # Dead-letter queue inspection/replay
│       ├── AnalyticsDashboard.jsx    # Charts: urgency, disaster type, hourly, resolution rate
│       ├── BottomSheet.jsx           # Mobile incident sheet
│       ├── ToastContainer.jsx        # Live notification toasts
│       ├── ErrorBoundary.jsx         # Crash isolation
│       └── __tests__/store.test.js   # Vitest store tests
│
└── infra/terraform/          # Azure IaC scaffold (Container Apps, Postgres Flex, Redis)
```

---

## 4. Component walkthrough

### 4.1 API Gateway — `backend/server.js`

A single Express process owns **all external entry points** and the **real-time fan-out**.

**Ingestion webhooks** (`POST /api/v1/ingest/*`) all funnel into one `enqueue()` helper that
writes to the Redis stream `emergency:feed` — the gateway never touches the database for
ingest, so the write path is fast and decoupled:

| Endpoint | Verification | Notes |
|---|---|---|
| `/api/v1/ingest/sms-webhook` | HMAC-SHA256 of body (`x-africastalking-signature`), timing-safe compare | Africa's Talking SMS |
| `/api/v1/ingest/ushahidi-webhook` | `x-api-key` header | Crowdsourced reports |
| `/api/v1/ingest/twitter-webhook` | — | Filtered-stream matches (text + optional geo) |
| `/api/v1/ingest/report` | Zod validation (disaster type enum, 10–2000 chars) | Public report form, no auth |
| `/api/test/ingest` | Zod validation | Development/test harness |

**Read/command API:** paginated incident listing with PostGIS geometry extraction,
incident detail, resolve/unresolve (`PATCH /api/incidents/:id/resolve`), analytics summary
(multi-query `Promise.all`), and full responder CRUD (polygon coverage via
`ST_GeomFromGeoJSON`).

**Admin:** dead-letter queue listing/removal behind a Bearer token
(`crypto.timingSafeEqual`, `ADMIN_TOKEN` env).

**Rate limiting** is layered: per-route `express-rate-limit` here *and* nginx zones upstream.

**Real-time:** the gateway consumes the `incident:notifications` stream in a consumer group
and broadcasts every incident to connected dashboards via Socket.IO (`io.emit('incident:new')`),
with `XACK` after each message.

**Observability & docs:** Prometheus metrics (`/api/metrics`, histogram + default collectors),
liveness endpoint (`/api/health`, reports Redis/DB/dead-letter/stream depth), and Swagger UI
(`/api/docs`).

### 4.2 Message backbone — Redis Streams

Replaces a plain pub/sub with an **append-only, replayable, durable** log. Every message is a
disaster report that must not be lost.

- `emergency:feed` — inbound reports (written by the gateway, read by ML workers)
- `emergency:feed:dead` — poison messages after **3 failed retries**
- `incident:notifications` — confirmed incidents fanning out to dashboards
- `feedback:train` — resolved incidents collected for future model fine-tuning

Consumers use **consumer groups** (gateway has `gateway-readers`, ML has `nlp-workers`) so
messages are distributed across instances, and `XAUTOCLAIM` re-assigns messages from dead
workers. The ML worker acks only *after* successful processing — a crash mid-batch never
silently drops a distress signal.

### 4.3 ML Worker — `ml_core/`

`ml_worker.py` runs an async loop that:

1. **Batches** up to `BATCH_SIZE` (16) messages with `XREADGROUP`.
2. Runs the batch through **NLP** (`nlp_pipeline.py`):
   - **Sheng normalization** — 266+ slang terms rewritten to standard Swahili/English
     (e.g. `nisaidieni` → "help us").
   - **Location extraction** — HuggingFace NER model trained for African languages
     (e.g. MasakhaNER) from `/app/models/ner`; falls back to gazetteer lookup and a
     built-in common-towns list for short messages like "Mafuriko Kisumu".
   - **Classification** — zero-shot model scores disaster type (flood/fire/medical/
     landslide/structure collapse) and urgency (critical/medium/low); disaster priority
     ordering picks the primary type.
   - Degrades gracefully to heuristic rules (`USE_DUMMY_NLP`) when models are absent.
3. **Geocodes** the top location (`geocoder.py`) with a strict cascade and resilience:
   - Self-hosted **Nominatim** (Kenya OSM extract) → **Photon** (free OSM) → **local
     gazetteer** (trigram `ILIKE` search).
   - A **token-bucket** honors Nominatim's 1 req/s policy; an **LRU cache** (512 entries,
     1 h TTL) avoids repeat lookups. This design keeps the pipeline functional offline —
     critical where connectivity is intermittent.
4. **Deduplicates** (`clustering.py`): `find_or_create_group` takes a **transactional
   advisory lock keyed on the incident's geohash**, then merges reports that are within
   500 m, in the same geohash, in the last 30 minutes, and textually similar (>0.7
   SequenceMatcher). This is what turns 50 reports of one flood into **one** map marker —
   safely even when 16 workers process the same event concurrently.
5. **Persists** atomically: `raw_feeds` row + incident group + `tactical_incidents` row
   with a PostGIS point, all in one transaction.
6. **Emits outputs** for *new* groups only:
   - **CoT XML** (`cot_emitter.py`) → TCP to FreeTAKServer (`TAK_HOST:TAK_PORT`), recorded
     in `cot_transmissions` with ATAK type codes per disaster (`a-f-G-E-V` flood, etc.).
   - **SMS alerts** (`sms_alerter.py`) via Africa's Talking to every active responder whose
     `operational_bounds` polygon **contains** the incident point (`ST_Contains`).
   - **Live notification** to `incident:notifications` for the dashboard.

**Support modules:** `model_versioning.py` (JSON model registry), `feedback_loop.py`
(pushes resolved incidents to `feedback:train` for future fine-tuning), `batch_dashboard.py`
(aggregate stats), and `db.py` (shared psycopg2 pool). The worker also runs a small HTTP
health server (`/health`) used by Docker healthchecks.

### 4.4 Database — PostGIS (`db/init.sql`)

Extensions: `postgis`, `uuid-ossp`, `pg_trgm`. Tables:

| Table | Purpose | Key indexes |
|---|---|---|
| `raw_feeds` | Immutable inbound messages (source, text, sender meta) | partial index on unprocessed |
| `incident_groups` | Deduplicated event clusters with geohash | GiST spatial, geohash |
| `tactical_incidents` | Confirmed incidents: disaster type(s), urgency, geocode, point, confidence, admin levels, resolution state | GiST spatial, urgency, disaster type, resolved |
| `cot_transmissions` | CoT XML delivery audit (uid, type, status) | incident FK |
| `responders` | Organizations + notification prefs + coverage polygon | GiST on bounds |
| `local_gazetteer` | 369+ Kenyan landmarks with aliases (trigram-matched) | GIN trigram, GiST spatial |

`tactical_incidents` has a trigger keeping `updated_at` fresh; geometry is stored in SRID
4326 (WGS84) for direct Leaflet compatibility. Queries use `ST_Y`/`ST_X` extraction and
pagination is bounded (max 200 rows/page) for map-scale reads.

### 4.5 Frontend — React tactical dashboard (`frontend/`)

- **State:** one zustand store (`store.js`) holding incidents, filters, analytics,
  responders, and the admin token; it fetches `/api/incidents`, `/api/analytics/summary`,
  `/api/responders`, and merges real-time `incident:new` pushes.
- **Map:** react-leaflet with dark and satellite baselayers, marker clustering
  (`ClusterLayer.jsx`), an optional heat layer, urgency-coded pins, and a geolocate
  control with a temporary location pin.
- **Panels:** live incident list (`IncidentPanel.jsx`), detail card with geocode +
  confidence + resolve action (`IncidentDetail.jsx`), and a mobile bottom sheet
  (`BottomSheet.jsx`).
- **Admin:** responder manager (CRUD), dead-letter inspection, and an analytics dashboard
  (recharts) showing urgency/distribution/hourly/resolution-rate.
- **Public:** geo-enabled report form (`ReportForm.jsx` → `/api/v1/ingest/report`).
- **UX robustness:** responsive layout, `ErrorBoundary.jsx`, live toast notifications.
- **Tests:** vitest suite for the store (`__tests__/store.test.js`).

### 4.6 Reverse proxy — `nginx.conf`

Serves the built dashboard as static files (immutable asset caching), proxies `/api/` and
`/socket.io/` (WebSocket upgrade) to the gateway, and applies a **second** rate-limit layer:
`ingest_limit` (10 r/s burst 20) for webhooks, `api_limit` (60 r/m burst 10) for admin.

---

## 5. End-to-end worked example

1. A resident near Kanyakwar bridge sends: *"Maji yameingia ndani ya nyumba zetu. Msaada!
   tuko karibu na Kanyakwar bridge."*
2. The SMS webhook verifies the Africa's Talking HMAC signature and `XADD`s the message to
   `emergency:feed`.
3. The ML worker batch-processes it: Sheng normalized (`maji` → water, `tuko karibu` →
   "we are near"), classified **FLOOD / CRITICAL**, location extracted and geocoded to
   `34.7680, -0.0917` via the local gazetteer.
4. `find_or_create_group` takes the geohash advisory lock; it's a **new** event → a new
   `incident_groups` row and a `tactical_incidents` row are committed atomically.
5. CoT XML is sent over TCP to FreeTAKServer (a red `a-f-G-E-V` marker appears on ATAK),
   an SMS alert is sent to Kenya Red Cross (whose coverage polygon contains the point),
   and the event lands on `incident:notifications`.
6. The gateway's stream listener `XACK`s the message and Socket.IO pushes it to every open
   dashboard: a red pin appears, a toast fires, and the incident list updates — all without
   a page reload.
7. A second SMS reports the same flood from a nearby estate. It is **merged** into the
   existing group (geohash + 500 m + similarity), producing *no duplicate marker* and no
   duplicate alerts.

---

## 6. Reliability & resilience design

- **No lost messages:** Redis Streams consumer groups + `XAUTOCLAIM` re-claim messages from
  crashed workers; acks happen only after successful DB commit.
- **Poison-message isolation:** 3 retries, then the message moves to `emergency:feed:dead`
  — visible in the admin UI instead of blocking the pipeline.
- **Race-free deduplication:** PostgreSQL advisory locks keyed on geohash serialize group
  creation across concurrent workers.
- **Geocoding cascade:** local Nominatim → Photon → bundled gazetteer, each with caching;
  the pipeline keeps working even if external geocoders are unreachable.
- **Crash-consistent persistence:** single transaction across raw feed + group + incident.
- **Graceful shutdown:** the worker drains pending messages on SIGTERM/SIGINT.

## 7. Security posture

- Webhook verification with **constant-time** HMAC comparison (SMS) and API keys (Ushahidi).
- Admin routes behind a Bearer token checked with `crypto.timingSafeEqual`.
- **Two layers of rate limiting** (nginx zones + per-route `express-rate-limit`).
- All input validated with **Zod** schemas before touching the pipeline.
- Parameterized SQL throughout (no string-built queries).
- Secrets live only in `.env` (gitignored); the Terraform scaffold marks them `sensitive`.

## 8. Observability & admin tooling

- **`GET /api/metrics`** — Prometheus (HTTP duration histogram + default Node metrics).
- **`GET /api/health`** — dependency liveness, dead-letter count, stream depth.
- **`GET /api/docs`** — live Swagger UI for the whole API.
- **Dead-letter admin** — inspect and purge failed messages.
- **Analytics dashboard** — urgency/disaster/hourly breakdowns + resolution rate.
- **`ml_core` health endpoints** — worker readiness (`:8080`) and feedback collector (`:8081`).

## 9. Deployment

### Local / single-host (Docker Compose — 7 services)

`docker compose up --build` starts: `datastore` (PostGIS 16), `queue_broker` (Redis 7 with
AOF persistence), `gateway_api` (256 MB limit), `ml_processor` (3 GB, mounts local models),
`nominatim` (Kenya OSM extract), `tak_server` (FreeTAKServer, CoT ports 8087/8089/19023),
and `nginx` (serves `frontend/dist` on :80).

Set the required variables in `.env` (see §11). The gateway is published on `5001:5000`
for direct API access during development.

### Production (Azure — `infra/terraform/`)

Terraform scaffold provisions an Azure Container Apps environment, PostgreSQL Flexible
Server (v16), and Redis Cache, with `random_password` for DB admin and a `sensitive`
admin token. Extend for your target region/scale.

## 10. Running the frontend in development

```bash
cd frontend
npm install
npm run dev        # Vite dev server (proxies /api to the gateway)
npm run build      # production bundle → dist/ (served by nginx)
npm test           # vitest store tests
```

Backend integration tests:

```bash
cd backend
npm test           # mocha — rate limits, auth, endpoint behavior
```

## 11. Environment variables (`.env`)

| Variable | Used by | Purpose |
|---|---|---|
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | gateway, ml, datastore | Postgres credentials |
| `DATABASE_URL` | gateway, ml | Full connection string |
| `REDIS_PASSWORD` | gateway, ml, broker | Redis auth |
| `AT_USERNAME`, `AT_API_KEY` | gateway, ml | Africa's Talking SMS |
| `USHAHIDI_API_KEY` | gateway | Ushahidi webhook verification |
| `ADMIN_TOKEN` | gateway | Admin API bearer token |
| `CORS_ORIGIN` | gateway | Socket.IO/API CORS |
| `NOMINATIM_URL`, `NOMINATIM_EMAIL`, `NOMINATIM_USER_AGENT` | ml | Nominatim geocoder |
| `USE_DUMMY_NLP` | ml | Skip model loading (heuristics only) |
| `PORT` | gateway | API port (default 5000) |

## 12. API surface summary

| Method & path | Access | Purpose |
|---|---|---|
| `POST /api/v1/ingest/sms-webhook` | signed webhook | SMS ingest |
| `POST /api/v1/ingest/ushahidi-webhook` | API key | Crowdsourced ingest |
| `POST /api/v1/ingest/twitter-webhook` | — | Social ingest |
| `POST /api/v1/ingest/report` | public | Community report form |
| `POST /api/test/ingest` | dev | Test harness |
| `GET /api/incidents[?include_resolved][&_page][&_limit]` | public | Paginated incidents |
| `GET /api/incidents/:id` | public | Incident detail |
| `PATCH /api/incidents/:id/resolve` | public | Resolve/unresolve |
| `GET /api/analytics/summary` | public | Dashboard stats |
| `GET/POST /api/responders` | read public / write admin | Responder CRUD |
| `PUT/DELETE /api/responders/:id` | admin | Responder CRUD |
| `GET/DELETE /api/admin/dead-letter[/:id]` | admin | Dead-letter queue |
| `GET /api/health`, `GET /api/metrics`, `GET /api/docs` | ops | Health, metrics, docs |

---

## 13. Related documents

- **`PROJECT_OVERVIEW.md`** — repository-wide mission, architecture, component map,
  report flow, current maturity, limitations, and operational roadmap.
- **`GRANT_SUMMARY.md`** — problem, solution, technical innovation, beneficiaries, SDG
  alignment, funding rationale, and funding sources.
- **`improvements.md`** — development log and roadmap of hardening/extension work.

*Project plan v9.0 (the original build specification, 3042 lines) is preserved in git
history: `git show HEAD~1:README.md` or earlier commits.*
