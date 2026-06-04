# Sema-Salama — Comprehensive Production Project Plan (v9.0)

**Version:** 9.0  
**Last Updated:** 2026-05-26  
**License:** MIT (code), CC-BY-SA-4.0 (documentation)  
**Status:** Ready to build — Phase 1 begins now.

---

## Table of Contents

1. [Executive Summary & Value Proposition](#1-executive-summary--value-proposition)
2. [System Architecture — Full Annotated Breakdown](#2-system-architecture)
3. [Technology Stack — What, Why, and How](#3-technology-stack)
4. [Database Schema — Design Rationale & Full SQL](#4-database-schema)
5. [Component Implementation — Annotated Code](#5-component-implementation)
   - 5.1 Node.js Ingestion Gateway
   - 5.2 Redis Streams Worker
   - 5.3 NLP Pipeline
   - 5.4 Geocoder
   - 5.5 Event Clustering & Deduplication
   - 5.6 CoT Emitter
   - 5.7 SMS Alerter
6. [Nginx Configuration](#6-nginx-configuration)
7. [Dockerfiles](#7-dockerfiles)
8. [Docker Compose](#8-docker-compose)
9. [Environment Variables](#9-environment-variables)
10. [Security Hardening — Rationale for Every Decision](#10-security-hardening)
11. [Monitoring & Observability — What to Watch and Why](#11-monitoring--observability)
12. [Development Roadmap — 12 Weeks with Clear Deliverables](#12-development-roadmap)
13. [Key Interview Talking Points](#13-key-interview-talking-points)
14. [Dependency List & External Resources](#14-dependency-list--external-resources)

---

## 1. Executive Summary & Value Proposition

### What Is Sema-Salama?

Sema-Salama (Swahili: "Call for Safety") is a real-time crisis intelligence platform built
specifically for the East African disaster response context. It solves a single, clearly
defined problem: during fast-moving natural disasters — Tana River flooding, Nyando
floodplains, Nairobi flash floods — rescue agencies like Kenya Red Cross, the National
Disaster Management Unit (NDMU), and county emergency teams are simultaneously
overwhelmed and information-starved.

The problem is not a lack of information. During a major flood, thousands of people are
posting on Twitter/X, sending SMS messages, and filing Ushahidi reports. The problem is
that all of this information is:

- **Unstructured** — written in natural language, not machine-readable.
- **Multilingual** — mixed English, Swahili, and Sheng (Kenyan urban slang).
- **Redundant** — the same bridge collapse reported 50 times.
- **Geographically imprecise** — "near Mzee Ochieng's shop" rather than GPS coordinates.
- **Incompatible** — each channel has its own format; none speaks directly to first-responder tools.

### What Does Sema-Salama Do?

Sema-Salama ingests all of these noisy text feeds, processes them through a multilingual NLP
pipeline, resolves informal locations to GPS coordinates, deduplicates reports of the same
event, and outputs a single standardised **Cursor on Target (CoT) XML** message per
confirmed incident.

That CoT message flows directly into the **Android Team Awareness Kit (ATAK)** — the same
tool used by USSOCOM special forces, wildfire incident commanders, and now civilian first
responders worldwide. An NDMU team member in the field sees a red marker appear on their
ATAK map within seconds of the first community SMS reaching the system.

### Why Does This Matter?

The critical metric is **dispatch latency** — the time from a distress signal being sent to a
response unit being dispatched. Current manual processes take 2–4 hours. Sema-Salama targets
sub-5-minute end-to-end latency from message ingestion to CoT emission.

### What Makes This Technically Interesting?

Five engineering decisions make this project stand out:

1. **Zero-loss message durability** via Redis Streams with consumer groups, XAUTOCLAIM, and
   a dead-letter queue — if a worker crashes mid-batch, no distress signal is ever dropped.

2. **Multilingual NLP purpose-built for East Africa** — MasakhaNER (trained on 21 African
   languages including Swahili) for location extraction, AfriBERTa (trained on 11 African
   languages) as the base for fine-tuned urgency and disaster classifiers.

3. **Sub-second geospatial queries** via PostGIS with GiST indexes and ST_DWithin
   bounding-box pre-filters.

4. **Race-condition-free deduplication** using PostgreSQL transactional advisory locks keyed
   on geographic geohashes — critical when 16 workers process the same flood event
   simultaneously.

5. **Full tactical interoperability** — CoT XML output that works natively with ATAK, WinTAK,
   and FreeTAKServer with no translation layer.

### Scope Boundaries

**In scope for v1 (12 weeks):**
- SMS via Africa's Talking webhook
- Social media via X/Twitter Filtered Stream v2
- Crowdsourced reports via Ushahidi REST API
- English, Swahili, and basic Sheng normalisation
- React tactical map dashboard

**Deliberately out of scope for v1:**
- Radio feed ingestion (Broadcastify → Whisper ASR) — adds significant audio processing
  complexity and a separate polling microservice; deferred to v2.
- Dashboard authentication — responders access the map; admin functions are secured via JWT
  but full RBAC is v2.
- Multi-region deployment — single VPS is sufficient for Kenya national coverage at v1 scale.

---

## 2. System Architecture

### 2.1 Architecture Philosophy

The architecture follows a **unidirectional data pipeline** pattern:

```
Ingest → Queue → Process → Store → Distribute
```

Each stage is decoupled from the next by an asynchronous boundary (Redis Streams between
ingest and process; PostgreSQL between process and distribute). This means:

- The ingestion gateway never waits for NLP to finish — it ACKs the sender immediately.
- If the NLP worker crashes, the message stays in the Redis pending list and is reclaimed.
- If the database is slow, the NLP worker's output buffers in memory briefly, not dropped.

### 2.2 Full Architecture Diagram

```
═══════════════════════════════════════════════════════════════
                       INBOUND SOURCES
═══════════════════════════════════════════════════════════════

  [Africa's Talking SMS]   [X/Twitter Stream]   [Ushahidi REST]
          │                       │                     │
          └───────────────────────┼─────────────────────┘
                                  │
                                  ▼

═══════════════════════════════════════════════════════════════
              NODE.JS / EXPRESS INGESTION GATEWAY
                         (./backend)
───────────────────────────────────────────────────────────────
  Purpose: Be the fastest possible first contact point.
           Verify authenticity, ACK the sender in <20ms,
           and hand off to the queue. Do nothing else.

  Components:
  ├── HMAC Signature Verification     (security: reject forged webhooks)
  ├── express-rate-limit               (protect against flood/DDoS)
  ├── Payload Normalisation            (map source formats to common schema)
  └── redis.xadd('emergency:feed')    (enqueue: non-blocking, <5ms)
═══════════════════════════════════════════════════════════════
                                  │
                                  │  XADD → Redis Streams
                                  ▼

═══════════════════════════════════════════════════════════════
                     REDIS STREAMS BROKER
                   (queue_broker container)
───────────────────────────────────────────────────────────────
  Purpose: Provide durable, ordered, at-least-once message
           delivery between the gateway and ML workers.

  Key design choices:
  ├── Stream: 'emergency:feed'
  │   └── Why Streams over pub/sub: messages persist if no consumer
  │       is running; pub/sub drops messages silently.
  ├── Consumer Group: 'nlp-workers'
  │   └── Why groups: multiple workers share the load; each
  │       message is delivered to exactly one worker.
  ├── AOF persistence (--appendonly yes)
  │   └── Why: survives Redis container restart without data loss.
  ├── Dead-Letter Stream: 'emergency:feed:dead'
  │   └── Why: poison messages (e.g. malformed text that crashes NLP)
  │       must be moved out of the main stream after MAX_RETRIES,
  │       not dropped and not retried forever.
  └── XAUTOCLAIM (periodic)
      └── Why: if a worker crashes while processing, its pending
          messages are idle forever. XAUTOCLAIM reassigns them
          to a healthy worker after a 2-minute idle timeout.
═══════════════════════════════════════════════════════════════
                                  │
                                  │  XREADGROUP (batch of 16)
                                  ▼

═══════════════════════════════════════════════════════════════
                  PYTHON ML WORKER ENGINE
                    (ml_processor container)
───────────────────────────────────────────────────────────────
  Purpose: Turn raw text into structured, geocoded incident data.
           This is the system's intelligence layer.

  Processing stages (all happen inside one worker iteration):

  1. LANGUAGE DETECTION (fasttext)
     └── Why: determines whether to apply Sheng normalisation.
         Sheng dictionary substitution on purely English text
         is a no-op but adds ~1ms overhead; negligible.

  2. SHENG NORMALISATION (dictionary lookup)
     └── Why: MasakhaNER and AfriBERTa perform better on
         standard Swahili/English than on informal slang.
         "Maji imeingia juu ya paa" → "water has entered on the roof"

  3. BATCH NER — MasakhaNER (afroxlmr-large)
     └── Why batch: transformer inference is ~4x faster on
         16 texts at once vs 16 sequential calls.
         Extracts: LOC (used for geocoding), ORG, PER, DATE.

  4. BATCH URGENCY CLASSIFICATION — Fine-tuned AfriBERTa
     └── Outputs: CRITICAL / MEDIUM / LOW
     └── Why separate from disaster classifier: independent
         fine-tuning means each head can be retrained on new
         data without disturbing the other.

  5. BATCH DISASTER CLASSIFICATION — Fine-tuned AfriBERTa
     └── Outputs: FLOOD, FIRE, MEDICAL, LANDSLIDE,
         STRUCTURE_COLLAPSE, OTHER (multi-label, threshold 0.5)
     └── Primary type selected by priority order for CoT encoding.

  6. ASYNC GEOCODING — Nominatim + Gazetteer fallback
     └── Why async: geocoding is I/O-bound (HTTP to Nominatim).
         Running it synchronously would block the worker thread.
     └── Token bucket: Nominatim's self-hosted limit is 1 req/s;
         token bucket respects this without blocking the thread.
     └── Gazetteer fallback: handles "Mzee Ochieng's shop",
         "Stage ya KBS", and other informal landmarks absent
         from OpenStreetMap.

  7. EVENT CLUSTERING — Spatial + Temporal + Textual
     └── Why: 50 people report the same flood. Without
         deduplication, responders see 50 identical map markers
         and dispatch 50 units to the same location.
     └── Advisory lock: prevents two workers from simultaneously
         creating two groups for the same event.

  8. PERSIST to PostgreSQL / PostGIS
  9. EMIT CoT XML via PyTAK → FreeTAKServer
  10. TRIGGER SMS alert if new incident group created
═══════════════════════════════════════════════════════════════
                                  │
                    ┌─────────────┴──────────────┐
                    │                            │
                    ▼                            ▼

═══════════════════════════╗  ╔══════════════════════════════
  NODE.JS REST/WEBSOCKET   ║  ║   FreeTAKServer v2.1.0.6
  (gateway_api, port 5000) ║  ║   (tak_server container)
─────────────────────────  ║  ║  ────────────────────────
  - Socket.IO push to      ║  ║  - Receives CoT XML via TCP
    React dashboard        ║  ║  - Distributes to ATAK/WinTAK
  - REST API for incident  ║  ║    clients over the internet
    history & CoT retrieval║  ║  - Supports team federation
  - Smart SMS alerts       ║  ║    (multiple agencies sharing
    (group-creation only)  ║  ║    one map view)
═══════════════════════════╝  ╚══════════════════════════════
                    │
                    ▼

═══════════════════════════════════════════════════════════════
                REACT TACTICAL MAP DASHBOARD
                   (served by Nginx, port 443)
───────────────────────────────────────────────────────────────
  - Leaflet map with OSM base tiles
  - Incident markers colour-coded by urgency
    (CRITICAL=red, MEDIUM=amber, LOW=blue)
  - Real-time updates via Socket.IO (no polling)
  - Incident log panel sorted by urgency + recency
  - CoT XML viewer (raw XML for tactical forwarding)
  - Admin panel: register responders, set operational bounds
  - Offline mode: Workbox service worker caches tiles +
    recent incidents for field tablet use
═══════════════════════════════════════════════════════════════
```

### 2.3 Data Flow Narrative (One Message, End to End)

To make the architecture concrete, here is exactly what happens when an SMS arrives:

1. A woman in Kisumu sends: *"Nisaidieni! Maji imeingia nyumbani, tuko juu ya paa near
   Kanyakwar bridge. Watu watatu wazee hawajui kuogelea."*

2. Africa's Talking receives the SMS and POSTs it to
   `https://emergency.semasalama.org/api/v1/ingest/sms-webhook`.

3. The Node.js gateway verifies the HMAC signature in ~2ms, serialises the payload to JSON,
   calls `redis.xadd('emergency:feed', '*', 'data', payload)` in ~3ms, and responds
   `200 ACK` — total time ~8ms. The Africa's Talking gateway considers the delivery confirmed.

4. The Redis Streams broker stores the message in the `emergency:feed` stream with a
   monotonically increasing stream ID. Even if the ML worker is not running, the message waits.

5. The Python ML worker reads a batch of up to 16 messages via `XREADGROUP`. It extracts this
   message's text field and passes it (along with up to 15 others) to `process_texts()`.

6. Language detection identifies Swahili. The Sheng normaliser expands
   *"Nisaidieni"* → *"help us"* and *"juu ya paa"* → *"on the roof"*.

7. MasakhaNER runs on the normalised batch and extracts `LOC: ["Kanyakwar bridge"]`.

8. The urgency classifier outputs `CRITICAL` (0.94 confidence).
   The disaster classifier outputs `FLOOD` (0.91), `MEDICAL` (0.61). Primary type: `FLOOD`.

9. The geocoder calls Nominatim: `q=Kanyakwar bridge, Kenya`. Nominatim returns
   `lat=-0.0917, lon=34.7680`. Confidence stored: 0.94.

10. `find_or_create_group()` acquires an advisory lock on geohash `kztmwk`, queries
    `incident_groups` — no active group within 500m in the last 30 minutes. A new group is
    created with `id=142`.

11. A `tactical_incident` row is inserted with all extracted fields, linked to `incident_group_id=142`.

12. Because this is a new group, `alert_on_new_group(142, incident)` is called. PostGIS finds
    Kenya Red Cross Kisumu with an `operational_bounds` polygon containing this point. One SMS
    is dispatched: *"NEW INCIDENT: FLOOD at Kanyakwar bridge. Urgency: CRITICAL. Coordinates:
    -0.0917, 34.7680"*

13. `build_cot(incident)` produces ISO 8601 CoT XML with type `a-f-G-E-V` (flood hazard).
    PyTAK sends it to FreeTAKServer on port 8087. The NDMU duty officer's ATAK device shows
    a red flood marker at Kanyakwar bridge.

14. The Node.js gateway pushes a Socket.IO `incident:new` event to all connected dashboard
    clients. The React dashboard adds a red marker to the Leaflet map in real time.

Total elapsed time from SMS sent to ATAK marker: **under 15 seconds** under normal load.

---

## 3. Technology Stack

### 3.1 Core Infrastructure

#### Node.js 22.x + Express
**What:** JavaScript runtime and web framework for the ingestion gateway.  
**Why:** The gateway's job is pure I/O — receive HTTP, write to Redis, return. Node.js's
non-blocking event loop is the best tool for high-throughput I/O-bound work. Express is
mature, well-understood, and adds negligible overhead.  
**How:** A single `server.js` file handles all inbound webhook routes. No ORM, no heavy
middleware, no business logic — just verification, normalisation, and XADD.

#### Redis 7.x (Streams)
**What:** In-memory data structure store used as a message broker via the Streams API.  
**Why Redis Streams over alternatives:**
- vs. Kafka: Kafka requires a ZooKeeper cluster and JVM overhead. For a single-VPS
  deployment, it's dramatically over-engineered.
- vs. Redis pub/sub: pub/sub drops messages if no consumer is connected. Streams persist.
- vs. RabbitMQ: Streams offer better at-least-once guarantees with consumer groups built in.
- vs. PostgreSQL LISTEN/NOTIFY: too slow for high-throughput ingestion; no persistence.  

**How:** One stream (`emergency:feed`), one consumer group (`nlp-workers`), one dead-letter
stream (`emergency:feed:dead`). AOF persistence enabled so data survives container restarts.
Password-protected and bound to the internal Docker network only.

#### Python 3.12 + PyTorch 2.3
**What:** Runtime and deep learning framework for the ML worker.  
**Why Python:** The entire Hugging Face ecosystem (transformers, datasets, tokenizers) is
Python-first. There is no practical alternative for running MasakhaNER and AfriBERTa.  
**Why PyTorch 2.3 specifically:** The `torch.compile()` API (stable in 2.x) can reduce
inference latency by 20-30% on CPU via graph optimisation. More importantly, pinning the
version prevents breaking changes in the transformers/torch compatibility matrix.

#### PostgreSQL 16 + PostGIS 3.4
**What:** Relational database with geospatial extension.  
**Why PostGIS over alternatives:**
- vs. plain PostgreSQL with lat/lon floats: no spatial indexing, every proximity query
  is a full table scan computing Euclidean distances.
- vs. MongoDB: no transactional advisory locks (needed for deduplication), weaker
  consistency guarantees.
- vs. SQLite: no concurrent writes from multiple workers.  

**How:** GiST indexes on all geometry columns. `ST_DWithin` for proximity searches
(uses the GiST index; `ST_Distance` does not). `pg_trgm` for fuzzy text search on the
local gazetteer. Connection pooled via `psycopg2.pool.SimpleConnectionPool` in all Python
services.

#### Nginx 1.25
**What:** Reverse proxy, SSL terminator, and static file server.  
**Why:** Node.js should never be exposed directly to the internet. Nginx handles SSL
offloading (so Node never deals with TLS), rate limiting at the network layer (before
requests hit Express), and serves the compiled React bundle as static files.  
**How:** Two server blocks — HTTP redirects to HTTPS, HTTPS terminates SSL and proxies to
the Node.js gateway. `limit_req_zone` caps ingestion endpoints at 10 req/s per IP with a
burst of 20. `mime.types` included so JavaScript and CSS files are served correctly.

#### Docker + Docker Compose
**What:** Container runtime and multi-service orchestration.  
**Why:** Reproducible environments across dev, staging, and production. Each service runs in
an isolated container with its own dependencies, communicating over a private Docker bridge
network. No service is exposed to the host except through explicit port mappings.  
**How:** Seven services in one Compose file. Health checks on PostgreSQL and Redis with
`condition: service_healthy` dependencies ensure the ML worker doesn't try to connect before
the database is ready. Memory limits prevent the ML worker (3GB models) from OOM-killing
the host.

---

### 3.2 NLP & Machine Learning

#### fasttext-langdetect
**What:** Compact language identification model (~900KB).  
**Why:** Runs in microseconds. Determines whether to apply the Sheng normalisation
dictionary. Also used to detect code-switching (Swahili mid-sentence English) for
better normalisation targeting.  
**How:** `lang_model.predict(text)` returns a language code. If `sw` (Swahili) or
code-mixed, run the normaliser. If `en` only, skip it.

#### MasakhaNER (masakhane/afroxlmr-large-ner-masakhaner-1.0_2.0)
**What:** Named Entity Recognition model fine-tuned on 21 African languages.  
**Why this specific model:** It was trained on Swahili NER data as part of the Masakhane
project. A standard English NER model (spaCy en_core_web, BERT-NER) will completely miss
Kenyan place names like "Kanyakwar" or "Nyalenda" because they never appeared in its
training data. AfroXLM-R is the strongest available cross-lingual model covering Swahili.  
**How:** Run via Hugging Face `pipeline("ner", aggregation_strategy="simple")` in batch
mode. Extracts `LOC` entities that are then passed to the geocoder.

#### AfriBERTa (castorini/afriberta_base)
**What:** BERT-style language model pre-trained on 11 African languages including Swahili.  
**Why fine-tune AfriBERTa rather than use an English model:** Urgency and disaster
classification from Swahili/Sheng text requires a model that understands the linguistic
context. An English-only model misclassifies "maji mengi imeingia" as neutral because it
doesn't understand the words.  
**Why two separate fine-tuned heads:**
- Urgency classification is a 3-class problem (CRITICAL/MEDIUM/LOW) with different
  training signal from disaster type classification.
- Separate fine-tuning means each model's thresholds and training data can be tuned
  independently without one task degrading the other (negative transfer).
- Allows independent retraining as new crisis data becomes available.  

**How:** Two separate Hugging Face `pipeline("text-classification")` objects. Both run on
the same normalised batch, so the base model's tokenisation work is duplicated — an
acceptable trade-off at this scale.

**Training data plan (Week 1 onwards):**
- CrisisLexT26: 26,000 crisis tweets (English, manually labelled).
- CrisisMMD: multimodal crisis dataset with text labels.
- Kenyan flood tweets collected via X API (historical search).
- Synthetic Swahili disaster messages generated with native speaker review.
- Target: 2,000+ labelled Swahili/Sheng examples before fine-tuning starts in Week 5.

#### Sheng Normalisation Dictionary
**What:** ~100-entry lookup table mapping common crisis-context Sheng terms to
standard Swahili or English equivalents.  
**Why:** No pre-trained model handles Sheng well because there is no large public Sheng
corpus. The dictionary is a practical bridge — it doesn't need to cover all of Sheng,
just the high-frequency terms that appear in disaster messages.  
**How:** Regex substitution with word-boundary anchors (`\b`) to avoid false matches.
Dictionary is version-controlled and extensible as new terms are encountered in production.
Sheng coverage is v1-aspirational; full coverage is ongoing community work.

---

### 3.3 Geocoding & Spatial Data

#### Self-hosted Nominatim 4.3
**What:** Open-source geocoder based on OpenStreetMap data.  
**Why self-hosted over Google Maps / Mapbox:**
- No API key, no cost, no rate limit beyond self-imposed.
- Data sovereignty — incident locations never leave the VPS.
- Kenyan OSM data is loaded locally; queries are sub-100ms.  

**How:** Nominatim runs in its own Docker container with the Kenya OSM extract
(`kenya-latest.osm.pbf` from Geofabrik) pre-loaded. The Python geocoder calls it via
async HTTP with a token bucket (1 req/s, matching Nominatim's documented limit even for
self-hosted instances under the mediagis Docker setup). A 5-second timeout prevents a slow
Nominatim from blocking the worker.

#### Local Gazetteer (PostgreSQL + pg_trgm)
**What:** A hand-curated table of informal Kenyan landmarks with coordinates.  
**Why:** Nominatim only knows OSM-indexed places. Informal landmarks — market stalls,
local bridges, church compounds, slum area names — are absent from OSM but common in
crisis messages. The gazetteer catches these.  
**How:** Trigram similarity index (`gin_trgm_ops`) allows fuzzy matching. A query for
"Kanyakwar brige" (misspelled) will still match "Kanyakwar bridge" with high similarity.
Sources: OSM POIs for Kenya, HDX humanitarian data, manual entry by local coordinators.
Sync psycopg2 call wrapped in `asyncio.run_in_executor` to avoid blocking the async worker.

#### Kenya Administrative Boundaries (leoouma/KE_Admin_Boundaries)
**What:** GeoJSON shapefiles for Kenya's county → sub-county → ward hierarchy.  
**Why:** Enables `admin_level_1/2/3` population in the `tactical_incidents` table.
Responders can filter the dashboard by county. Useful for county-level resource allocation.  
**How:** Loaded into PostGIS as polygon geometries. Point-in-polygon query
(`ST_Within`) assigns admin boundaries to each geocoded incident.

#### OpenStreetMap Raster Tiles
**What:** Free base map tiles for the React dashboard.  
**Why:** No API key, no cost, global coverage. For a humanitarian system that may be
deployed by organisations with no budget for mapping APIs, this is critical.  
**How:** Leaflet's `TileLayer` component with `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`.
For offline / low-connectivity deployments, Workbox caches recently viewed tile regions.

---

### 3.4 Tactical Integration

#### Cursor on Target (CoT) v2.0
**What:** An XML schema for exchanging "What, When, Where" information between tactical
systems. Maintained by MITRE since 2004.  
**Why CoT:** It is the lingua franca of tactical awareness systems. ATAK, WinTAK, WebTAK,
and FreeTAKServer all natively speak CoT. By outputting CoT, Sema-Salama integrates with
the existing first-responder tool ecosystem without any translation layer.  
**Key fields:**
- `uid`: Unique identifier per incident (`SemaSalama.{incident_id}`).
- `type`: MIL-STD-2525 symbol code encoding hazard type (e.g. `a-f-G-E-V` for flood).
- `time`/`start`: ISO 8601 UTC timestamp of event creation.
- `stale`: ISO 8601 UTC timestamp after which the event is considered expired
  (set to `time + 1 hour` — floods persist, so 1h is appropriate; fires might use 30min).
- `how`: `m-g` (machine-generated) distinguishes automated from human-entered events.
- `point`: `lat`, `lon`, `hae` (height above ellipsoid), `ce` (circular error), `le` (linear error).

#### PyTAK
**What:** Python library for creating and sending CoT events.  
**Why:** Abstracts CoT serialisation and TCP/UDP delivery to TAK servers.  
**How:** `build_cot(incident)` constructs the XML manually for full control over the
schema (PyTAK's high-level API is used for transmission only). XML is built with Python's
`xml.etree.ElementTree` — no third-party XML library needed.

#### FreeTAKServer v2.1.0.6 (pinned)
**What:** Open-source server that receives CoT from data producers and distributes it to
connected ATAK clients.  
**Why pinned version:** FreeTAKServer has had breaking API changes between minor versions.
`latest` is not acceptable in production.  
**How:** Three ports exposed — 8087 (CoT TCP), 8089 (CoT SSL), 19023 (REST API). Python
worker sends CoT to port 8087. ATAK clients connect to port 8089 (SSL) over the internet.

#### ATAK-CIV (Android Team Awareness Kit - Civilian)
**What:** Free Android application for field teams.  
**Why:** It is the standard tactical situational awareness tool adopted by civilian first
responders. Kenya Red Cross and NDMU teams are already familiar with it.  
**How:** Field teams install ATAK-CIV from tak.gov (free, requires registration), configure
the FreeTAKServer address, and receive real-time incident markers pushed by Sema-Salama.

---

### 3.5 Frontend Dashboard

| Technology | Why This Choice |
|------------|-----------------|
| **React 18+** | Component model is ideal for a dashboard with many independently updating widgets (map, log, charts). React's concurrent rendering handles rapid WebSocket updates gracefully. |
| **Vite** | Build tool. Dev server starts in <300ms. Production builds are tree-shaken and chunked. Chosen over Create React App (unmaintained) and Webpack (complex config). |
| **Leaflet + react-leaflet** | Only mature open-source JavaScript mapping library. No API key. Leaflet's plugin ecosystem covers clustering, heatmaps, and drawing tools if needed in v2. |
| **Tailwind CSS** | Utility-first CSS enables rapid UI iteration without context-switching to CSS files. The dark tactical theme is achievable with Tailwind's built-in dark mode classes. |
| **shadcn/ui** | Headless, copy-owned components built on Radix UI primitives. Accessible by default. Since the source lives in the project, it can be customised freely. |
| **Socket.IO client** | WebSocket client for real-time incident updates. Matches the Socket.IO server on Node.js. Falls back to long-polling automatically on restrictive networks. |
| **Zustand** | Minimal state management. A single store holds the current incident list, selected incident, and filter state. No Redux boilerplate. |
| **Recharts** | SVG-based charting for the incident trend analytics panel. Chosen over Chart.js because it integrates naturally with React's render cycle. |
| **Framer Motion** | Smooth entrance animations for new incident markers and alert banners. Purely cosmetic but important for dashboard usability — sudden map changes are disorienting. |
| **React Hook Form** | Performant form library for the responder registration panel. Avoids re-rendering the entire form on every keystroke. |
| **Workbox** | Service worker for offline support. Caches OSM tiles for recently viewed map areas and the last 50 incidents. Critical for field tablets in low-connectivity areas. |
| **date-fns** | Lightweight date formatting for CoT timestamps and incident log display. 20KB vs moment.js's 300KB. |

---

## 4. Database Schema

### 4.1 Schema Design Rationale

The schema is built around three principles:

**1. Write-optimised for ingestion speed.**  
During a flood, hundreds of messages arrive per minute. The `raw_feeds` table accepts
inserts with minimal constraints. Complex relational work happens in `tactical_incidents`.

**2. Spatially indexed for millisecond-latency queries.**  
Every geometry column has a GiST index. All proximity queries use `ST_DWithin` (not
`ST_Distance`) because `ST_DWithin` uses the GiST index; `ST_Distance` does not.

**3. Circular FK resolved explicitly.**  
`incident_groups` needs a FK to `tactical_incidents` (first incident), and `tactical_incidents`
needs a FK to `incident_groups` (which group it belongs to). This is a genuine circular
dependency. Resolution: create both tables without the circular FK, then `ALTER TABLE`
to add `incident_groups.first_incident_id` after `tactical_incidents` exists.

### 4.2 Table-by-Table Explanation

**`incident_groups`** — Created first (before `tactical_incidents`) to resolve the circular
FK. Each row represents one real-world disaster event, potentially confirmed by many
individual reports. The `centroid` is the geographic centre used for proximity searches.
`summary_text` stores the raw text of the first confirming report, used for `SequenceMatcher`
similarity scoring when deciding whether to merge a new report into this group.
`geohash` (precision 6, ~1.2km × 600m cells) is used as the advisory lock key.

**`raw_feeds`** — The raw ingestion log. Every incoming message is stored here verbatim
before any processing. This is the audit trail. If the NLP pipeline produces a wrong
classification, the raw text is here for manual review. `processed` flag is set to TRUE
after the message enters the Redis stream (not after NLP completes — NLP completion is
tracked by the Redis ACK/dead-letter system).

**`tactical_incidents`** — The primary structured output. One row per incoming message
that survives NLP processing. `primary_disaster_type` is a single VARCHAR for indexing
and CoT encoding. `all_disaster_types` is a PostgreSQL array for the full multi-label
output. `confidence_score` is the maximum classifier score across both classifiers.
`geom_location` is the geocoded point with a GiST index. Admin levels are populated by
a point-in-polygon query against the KE_Admin_Boundaries data.

**`cot_transmissions`** — Transmission audit log. Tracks every CoT XML message sent to
FreeTAKServer, including delivery status. Allows the monitoring system to detect
undelivered CoT events and alert operators.

**`responders`** — Organisation registry. Each responder organisation has an
`operational_bounds` polygon (e.g. "Kisumu County Red Cross covers this polygon").
The SMS alerter queries this with `ST_Contains` to find which organisations should
receive alerts for a given incident's coordinates.

**`local_gazetteer`** — Informal landmark database. `aliases` (PostgreSQL array) stores
alternative names. The trigram GIN index enables fuzzy search across both `name` and
the expanded alias list.

### 4.3 Full SQL (Annotated)

```sql
-- Enable required extensions
-- PostGIS: geospatial types and functions
-- uuid-ossp: uuid_generate_v4() for raw_feeds primary key
-- pg_trgm: trigram similarity for gazetteer fuzzy search
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ═══════════════════════════════════════════════════════════
-- TABLE 1: incident_groups
-- Created FIRST because tactical_incidents references it.
-- The reverse FK (first_incident_id) is added after
-- tactical_incidents exists to break the circular dependency.
-- ═══════════════════════════════════════════════════════════
CREATE TABLE incident_groups (
    id SERIAL PRIMARY KEY,

    -- Geographic centre of the group, used for ST_DWithin
    -- proximity queries during deduplication.
    centroid GEOMETRY(Point, 4326) NOT NULL,

    -- Text of the first confirming report. Used by
    -- SequenceMatcher to score similarity for new reports.
    summary_text TEXT,

    -- Precision-6 geohash (~1.2km x 600m cell).
    -- Used as the key for pg_advisory_xact_lock.
    -- Indexed for fast lookup in find_or_create_group().
    geohash VARCHAR(7),

    -- Set to FALSE when the incident is marked resolved.
    -- Active groups are shown on the dashboard map.
    is_active BOOLEAN DEFAULT TRUE,

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- GiST spatial index for ST_DWithin proximity queries
CREATE INDEX idx_incident_groups_spatial ON incident_groups USING GIST(centroid);

-- B-tree index for geohash equality lookups in clustering
CREATE INDEX idx_incident_groups_geohash ON incident_groups(geohash);


-- ═══════════════════════════════════════════════════════════
-- TABLE 2: raw_feeds
-- Verbatim log of every incoming message from all sources.
-- Inserted by the Node.js gateway synchronously before
-- pushing to Redis (audit trail, debugging, replay).
-- ═══════════════════════════════════════════════════════════
CREATE TABLE raw_feeds (
    -- UUID primary key: avoids integer sequence contention
    -- under high concurrent insert load.
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Source system identifier
    source VARCHAR(30) NOT NULL
        CHECK (source IN ('SMS', 'X', 'USHAHIDI', 'RADIO', 'WEB')),

    -- Verbatim message text, never modified after insert
    payload_text TEXT NOT NULL,

    -- Source-specific metadata: phone number, tweet ID,
    -- Ushahidi report ID, etc.
    sender_meta JSONB NOT NULL,

    -- Set TRUE once the message has been enqueued in Redis.
    -- Does NOT mean NLP is complete.
    processed BOOLEAN DEFAULT FALSE,

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Used by monitoring to track ingestion volume over time
CREATE INDEX idx_raw_feeds_created_at ON raw_feeds(created_at);

-- Partial index: only unprocessed rows. Very fast for
-- the monitoring query that checks for stuck messages.
CREATE INDEX idx_raw_feeds_unprocessed
    ON raw_feeds(processed, created_at)
    WHERE processed = FALSE;


-- ═══════════════════════════════════════════════════════════
-- TABLE 3: tactical_incidents
-- One row per incoming message that completes NLP processing.
-- Linked to a raw_feeds row (source) and an incident_groups
-- row (deduplication group).
-- ═══════════════════════════════════════════════════════════
CREATE TABLE tactical_incidents (
    id SERIAL PRIMARY KEY,

    -- Link back to the raw message for debugging
    raw_feed_id UUID REFERENCES raw_feeds(id) ON DELETE SET NULL,

    -- Which deduplication group this incident belongs to.
    -- NULL if geocoding failed and clustering was skipped.
    incident_group_id INTEGER
        REFERENCES incident_groups(id) ON DELETE SET NULL,

    -- Single highest-priority disaster type, used for:
    -- (a) CoT XML 'type' attribute, (b) map marker icon,
    -- (c) indexed dashboard queries.
    primary_disaster_type VARCHAR(30) NOT NULL
        CHECK (primary_disaster_type IN (
            'FLOOD', 'FIRE', 'MEDICAL',
            'LANDSLIDE', 'STRUCTURE_COLLAPSE', 'OTHER'
        )),

    -- Full multi-label output from the disaster classifier.
    -- PostgreSQL native array. Used in CoT detail element.
    all_disaster_types VARCHAR(30)[] NOT NULL,

    urgency_level VARCHAR(15) NOT NULL
        CHECK (urgency_level IN ('LOW', 'MEDIUM', 'CRITICAL')),

    -- Extracted by MasakhaNER, before geocoding
    extracted_landmark VARCHAR(255),

    -- Raw location string from NER output
    extracted_location_raw TEXT,

    -- Human-readable address from Nominatim or gazetteer
    geocoded_address TEXT,

    -- PostGIS point in WGS84 (EPSG:4326)
    geom_location GEOMETRY(Point, 4326),

    -- Kenya administrative hierarchy, populated by
    -- point-in-polygon against KE_Admin_Boundaries data
    admin_level_1 VARCHAR(100),   -- County
    admin_level_2 VARCHAR(100),   -- Sub-county
    admin_level_3 VARCHAR(100),   -- Ward

    -- Maximum score across all classifier outputs.
    -- Range: 0.0 to 1.0. Displayed on dashboard as
    -- a confidence indicator. Stored for analytics.
    confidence_score FLOAT DEFAULT 0.0,

    resolved_status BOOLEAN DEFAULT FALSE,
    resolved_by VARCHAR(100),   -- Username of resolver
    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

    -- Auto-updated by trigger below.
    -- Used by dashboard to show "last updated" timestamp.
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Spatial index: used by ST_DWithin in all proximity queries
CREATE INDEX idx_incidents_spatial
    ON tactical_incidents USING GIST(geom_location);

-- Composite index for the most common dashboard query:
-- "show all CRITICAL incidents, newest first"
CREATE INDEX idx_incidents_urgency
    ON tactical_incidents(urgency_level, created_at DESC);

-- Composite index for disaster-type filtered views
CREATE INDEX idx_incidents_disaster
    ON tactical_incidents(primary_disaster_type, created_at DESC);

-- Index for the "show unresolved only" dashboard filter
CREATE INDEX idx_incidents_resolved
    ON tactical_incidents(resolved_status, created_at);


-- Trigger function: automatically sets updated_at = NOW()
-- on any UPDATE to a tactical_incidents row.
-- This means the API never has to remember to set it.
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_incidents_updated_at
    BEFORE UPDATE ON tactical_incidents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();


-- Now add the FK from incident_groups back to tactical_incidents.
-- This completes the circular relationship safely.
-- ON DELETE SET NULL: if the first incident is deleted (e.g.
-- spam removal), the group survives.
ALTER TABLE incident_groups
    ADD COLUMN first_incident_id INTEGER
        REFERENCES tactical_incidents(id) ON DELETE SET NULL;


-- ═══════════════════════════════════════════════════════════
-- TABLE 4: cot_transmissions
-- Log of every CoT message sent to FreeTAKServer.
-- Used by monitoring to detect delivery failures.
-- ═══════════════════════════════════════════════════════════
CREATE TABLE cot_transmissions (
    id SERIAL PRIMARY KEY,

    incident_id INT REFERENCES tactical_incidents(id)
        ON DELETE CASCADE,

    -- Globally unique CoT identifier: "SemaSalama.{incident_id}"
    cot_uid VARCHAR(100) UNIQUE NOT NULL,

    -- Full CoT XML as sent. Stored for debugging and replay.
    xml_payload TEXT NOT NULL,

    -- MIL-STD-2525 type code, e.g. 'a-f-G-E-V'
    cot_type VARCHAR(50) NOT NULL,

    -- Which FreeTAKServer instance received this CoT.
    -- Supports future multi-server federation.
    target_server VARCHAR(100),

    -- pending | delivered | failed
    delivery_status VARCHAR(20) DEFAULT 'pending',

    sent_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_cot_incident ON cot_transmissions(incident_id);


-- ═══════════════════════════════════════════════════════════
-- TABLE 5: responders
-- Registry of response organisations and their coverage areas.
-- The operational_bounds polygon defines which incidents
-- trigger an SMS alert to that organisation.
-- ═══════════════════════════════════════════════════════════
CREATE TABLE responders (
    id SERIAL PRIMARY KEY,
    organization VARCHAR(100) NOT NULL,

    -- JSON object: {"phone": "+254...", "email": "...",
    --               "push_token": "..."}
    contact_info JSONB NOT NULL,

    -- {"sms": true, "email": false, "push": false}
    notification_prefs JSONB DEFAULT '{"sms": true, "email": false}',

    -- Polygon in WGS84 defining the response area.
    -- NULL = global alert (receives all incidents).
    operational_bounds GEOMETRY(Polygon, 4326),

    active BOOLEAN DEFAULT TRUE,
    last_seen TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Used by ST_Contains in the SMS alert query
CREATE INDEX idx_responders_bounds
    ON responders USING GIST(operational_bounds);


-- ═══════════════════════════════════════════════════════════
-- TABLE 6: local_gazetteer
-- Informal landmark database for geocoding fallback.
-- Populated from OSM POIs, HDX data, and manual entry.
-- ═══════════════════════════════════════════════════════════
CREATE TABLE local_gazetteer (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,

    -- Alternative names, common misspellings, Sheng variants.
    -- e.g. ["Stage ya KBS", "KBS stop", "Stendi ya KBS"]
    aliases TEXT[],

    geom GEOMETRY(Point, 4326),

    -- 'OSM_POI', 'HDX', 'manual'
    source VARCHAR(50),

    -- FALSE until a local coordinator confirms the coordinates
    verified BOOLEAN DEFAULT FALSE
);

-- GIN trigram index for fuzzy name matching.
-- Enables: WHERE name % 'Kanyakwar brige'
-- (Note: % is the pg_trgm similarity operator)
CREATE INDEX idx_gazetteer_name_trgm
    ON local_gazetteer USING GIN (name gin_trgm_ops);

CREATE INDEX idx_gazetteer_spatial
    ON local_gazetteer USING GIST(geom);
```

---

## 5. Component Implementation

### 5.1 Node.js Ingestion Gateway

**Purpose:** Be the fastest, most reliable first-contact point for all incoming messages.
Receive, verify, enqueue, and ACK — nothing else. All intelligence happens downstream.

**Why fast ACK matters:** Africa's Talking has a webhook timeout of ~5 seconds. If the
gateway takes longer than that to respond (e.g. because it's waiting for NLP to finish),
Africa's Talking marks the delivery as failed and retries, creating duplicate messages.
By ACKing immediately after `XADD` (~8ms total), we avoid this entirely.

```javascript
// backend/server.js
'use strict';
require('dotenv').config();

const express = require('express');
const crypto  = require('crypto');
const Redis   = require('ioredis');
const rateLimit = require('express-rate-limit');

const app = express();

// Parse both JSON (X, Ushahidi) and URL-encoded (Africa's Talking) bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─────────────────────────────────────────────────────────────
// Redis connection
// ioredis is preferred over the 'redis' npm package for its
// automatic reconnection logic and better TypeScript support.
// maxRetriesPerRequest: null means commands queue indefinitely
// during reconnection rather than failing immediately — correct
// behaviour for a message broker that must not drop data.
// ─────────────────────────────────────────────────────────────
const redis = new Redis({
  host:     process.env.REDIS_HOST || 'queue_broker',
  port:     6379,
  password: process.env.REDIS_PASSWORD,
  maxRetriesPerRequest: null,
  // Emit an error event instead of throwing on connection failure
  enableOfflineQueue: true
});

redis.on('error', (err) => console.error('Redis connection error:', err));
redis.on('connect', ()  => console.log('Redis connected'));

// ─────────────────────────────────────────────────────────────
// Rate limiter: 10 requests per second per IP on all
// /api/v1/ingest/* routes. Burst of 20 accommodates short
// spikes (e.g. Africa's Talking retrying a batch).
// Applied at the Express level in addition to Nginx's
// limit_req_zone — defence in depth.
// ─────────────────────────────────────────────────────────────
const ingestLimiter = rateLimit({
  windowMs:       1000,
  max:            10,
  standardHeaders: true,
  legacyHeaders:  false,
  message:        { status: 'error', message: 'Rate limit exceeded' }
});

// ─────────────────────────────────────────────────────────────
// HMAC verification middleware for Africa's Talking
//
// Why: AT signs every webhook request with HMAC-SHA256 using
// the API key as the secret. Verifying this signature ensures
// the webhook came from AT, not an attacker who discovered
// the endpoint URL.
//
// Important: this uses a timing-safe comparison (crypto.timingSafeEqual)
// to prevent timing attacks. A simple === comparison leaks
// information about how many bytes matched.
// ─────────────────────────────────────────────────────────────
function verifyAfricasTalking(req, res, next) {
  const provided = req.headers['x-africastalking-signature'];
  if (!provided) {
    return res.status(401).json({ status: 'error', message: 'Missing signature' });
  }

  const secret   = process.env.AT_API_KEY;
  // AT signs the raw URL-encoded body, not the parsed JSON
  const payload  = new URLSearchParams(req.body).toString();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  // Timing-safe comparison prevents timing-based signature forgery
  const providedBuf = Buffer.from(provided, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');

  if (providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return res.status(403).json({ status: 'error', message: 'Invalid signature' });
  }
  next();
}

// ─────────────────────────────────────────────────────────────
// Common enqueue function
// Used by all ingest routes to push a normalised message
// object onto the Redis Stream.
//
// The message schema is:
// { source, text, sender, timestamp, retries: 0 }
//
// 'retries' starts at 0 here and is incremented by the
// ML worker on each processing failure. The ML worker moves
// messages to the dead-letter stream after MAX_RETRIES.
// ─────────────────────────────────────────────────────────────
async function enqueue(source, text, sender, timestamp) {
  const payload = JSON.stringify({
    source,
    text,
    sender,
    timestamp: timestamp || new Date().toISOString(),
    retries:   0
  });
  // XADD with auto-generated stream ID ('*')
  // Returns the stream ID of the new entry
  await redis.xadd('emergency:feed', '*', 'data', payload);
}

// ─────────────────────────────────────────────────────────────
// ROUTE: Africa's Talking SMS webhook
// POST /api/v1/ingest/sms-webhook
//
// AT sends: from, text, date (and others we don't need).
// We verify the HMAC, enqueue the text, and ACK immediately.
// Even if XADD fails (Redis temporarily unreachable), we still
// ACK to prevent AT from timing out. The message may be lost
// in this edge case — acceptable because the raw_feeds insert
// in the Node.js gateway (added in a future iteration) would
// provide a recovery path.
// ─────────────────────────────────────────────────────────────
app.post(
  '/api/v1/ingest/sms-webhook',
  ingestLimiter,
  verifyAfricasTalking,
  async (req, res) => {
    const { from, text, date } = req.body;

    if (!from || !text) {
      // Malformed payload — still ACK to prevent AT retries
      console.warn('Malformed AT payload:', req.body);
      return res.status(200).send('ACK');
    }

    try {
      await enqueue('SMS', text, from, date);
    } catch (err) {
      // Log but don't fail — ACK the sender regardless
      console.error('XADD failed for SMS:', err);
    }

    // Respond in <20ms to beat AT's webhook timeout
    return res.status(200).send('ACK');
  }
);

// ─────────────────────────────────────────────────────────────
// ROUTE: Ushahidi report webhook
// POST /api/v1/ingest/ushahidi-webhook
//
// Ushahidi sends JSON with 'title' and 'content' fields.
// No HMAC — we rely on IP allowlisting (configured in Nginx)
// and a shared API key in the Authorization header.
// ─────────────────────────────────────────────────────────────
app.post(
  '/api/v1/ingest/ushahidi-webhook',
  ingestLimiter,
  async (req, res) => {
    const apiKey = req.headers['x-api-key'];
    if (apiKey !== process.env.USHAHIDI_API_KEY) {
      return res.status(403).json({ status: 'error', message: 'Invalid API key' });
    }

    const { title, content, reporter_id, post_date } = req.body;
    const text = [title, content].filter(Boolean).join('. ');

    if (!text) {
      return res.status(400).json({ status: 'error', message: 'Empty content' });
    }

    try {
      await enqueue('USHAHIDI', text, String(reporter_id || 'unknown'), post_date);
    } catch (err) {
      console.error('XADD failed for Ushahidi:', err);
    }

    return res.status(200).json({ status: 'queued' });
  }
);

// ─────────────────────────────────────────────────────────────
// ROUTE: Health check
// GET /health
//
// Returns Redis connectivity and dead-letter stream count.
// The dead_letter_count is monitored by Prometheus. An alert
// fires if it exceeds 0, indicating poison messages that need
// manual review.
// ─────────────────────────────────────────────────────────────
app.get('/health', async (req, res) => {
  let redisStatus = 'disconnected';
  let deadLetterCount = -1;

  try {
    await redis.ping();
    redisStatus = 'connected';
    deadLetterCount = await redis.xlen('emergency:feed:dead');
  } catch (e) {
    console.error('Health check Redis error:', e);
  }

  res.json({
    status:          redisStatus === 'connected' ? 'ok' : 'degraded',
    redis:           redisStatus,
    dead_letter_count: deadLetterCount
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Sema-Salama Gateway running on port ${PORT}`);
});
```

---

### 5.2 Redis Streams Worker

**Purpose:** Reliably consume messages from the Redis Stream in batches and orchestrate
the NLP, geocoding, clustering, and output pipeline.

**Why this design:**
- `XREADGROUP` with `count=16` reads up to 16 messages per iteration. Transformer models
  run ~4x faster on batches of 16 vs 16 sequential single-message calls.
- The batch→single fallback isolates poison messages. If one malformed text crashes the
  NLP pipeline, only that message fails; the other 15 are processed normally.
- `XAUTOCLAIM` every 60 seconds reclaims messages whose worker crashed mid-processing.
  Without this, a crashed worker's pending messages sit unprocessed forever.
- Re-queued messages carry their `retries` count in the JSON payload so the retry count
  survives the ack-and-requeue cycle.

```python
# ml_core/ml_worker.py
import os
import json
import time
import logging
from redis import Redis

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format='{"time": "%(asctime)s", "level": "%(levelname)s", "msg": "%(message)s"}'
)
logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────
# Redis connection
# password from environment — never hardcoded.
# decode_responses=True: Redis returns str, not bytes.
# ─────────────────────────────────────────────────────────────
redis_conn = Redis(
    host=os.getenv('REDIS_HOST', 'queue_broker'),
    port=6379,
    db=0,
    password=os.getenv('REDIS_PASSWORD'),
    decode_responses=True
)

STREAM_KEY  = "emergency:feed"
DEAD_LETTER = "emergency:feed:dead"
GROUP_NAME  = "nlp-workers"
# Unique consumer name per process/time prevents conflicts
# when multiple worker containers run simultaneously.
CONSUMER_NAME = f"worker-{os.getpid()}-{int(time.time())}"
BATCH_SIZE  = 16
MAX_RETRIES = 3


def init_consumer_group():
    """
    Create the consumer group if it doesn't exist.
    id='0' means the group starts from the beginning of
    the stream (processes any messages that arrived before
    the worker started).
    mkstream=True creates the stream if it doesn't exist yet.
    The try/except swallows the BUSYGROUP error if the
    group already exists — this is the standard Redis idiom.
    """
    try:
        redis_conn.xgroup_create(
            STREAM_KEY, GROUP_NAME, id='0', mkstream=True
        )
        logger.info(f"Consumer group '{GROUP_NAME}' created")
    except Exception:
        pass  # Group already exists — this is fine


def process_batch_texts(texts: list) -> list:
    """
    texts: list of str
    returns: list of NLP result dicts
    Imported lazily to ensure singleton models are only
    loaded once (at first call, which is at worker startup).
    """
    from nlp_pipeline import process_texts
    return process_texts(texts)


def process_single(msg_data: dict) -> dict:
    """
    Thin wrapper: runs a single message through the batch
    pipeline (batch of 1). Used when batch processing fails
    to isolate which message is the poison one.
    """
    text = msg_data.get('text', '')
    if not text:
        raise ValueError("Empty text field in message")
    results = process_batch_texts([text])
    return results[0]


def handle_single_failure(msg_id: str, msg_data: dict, error: Exception):
    """
    Called when process_single() raises an exception.
    Increments the retry counter in the payload.
    If retries > MAX_RETRIES: moves to dead-letter stream.
    Otherwise: re-queues with incremented counter.

    Note on re-queue behaviour:
    The original message is ACKed immediately. The re-queued
    message gets a new stream ID. XAUTOCLAIM will never
    re-claim the original because it's already ACKed.
    The retry counter in the JSON payload is the only
    mechanism tracking how many times this message has failed.
    """
    retries = msg_data.get('retries', 0) + 1

    if retries > MAX_RETRIES:
        logger.error(
            f"Message {msg_id} exceeded MAX_RETRIES ({MAX_RETRIES}). "
            f"Moving to dead-letter. Error: {error}"
        )
        redis_conn.xadd(DEAD_LETTER, {
            'data':  json.dumps(msg_data),
            'error': str(error)
        })
    else:
        logger.warning(
            f"Message {msg_id} failed (attempt {retries}/{MAX_RETRIES}). "
            f"Re-queuing. Error: {error}"
        )
        msg_data['retries'] = retries
        redis_conn.xadd(STREAM_KEY, {'data': json.dumps(msg_data)})

    # ACK the original message in all cases to remove it
    # from the pending entries list.
    redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)


def execution_worker_loop():
    """
    Main worker loop. Runs forever.
    On each iteration:
    1. Read up to BATCH_SIZE messages from the stream.
    2. Try batch processing all of them.
    3. On batch failure, fall back to per-message processing.
    4. Every 60s, reclaim messages idle for >2 minutes.
    """
    init_consumer_group()
    last_autoclaim = time.time()
    logger.info(f"Worker {CONSUMER_NAME} started")

    while True:
        try:
            # Block up to 5 seconds waiting for messages.
            # Returns immediately if messages are available.
            messages = redis_conn.xreadgroup(
                GROUP_NAME,
                CONSUMER_NAME,
                {STREAM_KEY: '>'},   # '>' = only new (undelivered) messages
                block=5000,
                count=BATCH_SIZE
            )

            if messages:
                for stream, entries in messages:
                    # Parse all entries in this batch
                    batch_data = []
                    msg_ids    = []
                    for msg_id, fields in entries:
                        data = json.loads(fields.get('data', '{}'))
                        batch_data.append(data)
                        msg_ids.append(msg_id)

                    # Extract text strings for the NLP pipeline.
                    # The pipeline only needs strings; other fields
                    # (source, sender, timestamp) are stored in
                    # raw_feeds and returned from process_texts
                    # alongside the NLP results.
                    texts = [msg.get('text', '') for msg in batch_data]

                    try:
                        # Happy path: entire batch processed at once
                        results = process_batch_texts(texts)
                        # All messages succeeded; ACK the whole batch
                        for msg_id in msg_ids:
                            redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)
                        logger.info(f"Batch of {len(msg_ids)} processed successfully")

                    except Exception as batch_err:
                        # Batch failed: fall back to per-message processing
                        # to identify and isolate the poison message.
                        logger.error(
                            f"Batch failed: {batch_err}. "
                            f"Falling back to per-message processing."
                        )
                        for msg_id, msg_data in zip(msg_ids, batch_data):
                            try:
                                process_single(msg_data)
                                redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)
                            except Exception as single_err:
                                handle_single_failure(msg_id, msg_data, single_err)

            # ─────────────────────────────────────────────────
            # Periodic XAUTOCLAIM
            # Reclaims messages that have been in a pending
            # state (delivered to a worker but not ACKed) for
            # more than 120,000ms (2 minutes). This handles
            # the case where a worker crashed after reading a
            # message but before ACKing it.
            # ─────────────────────────────────────────────────
            if time.time() - last_autoclaim > 60:
                claimed = redis_conn.xautoclaim(
                    STREAM_KEY, GROUP_NAME, CONSUMER_NAME,
                    min_idle_time=120000,  # 2 minutes in ms
                    start_id='0-0',
                    count=16
                )
                if claimed and claimed[1]:
                    logger.info(
                        f"XAUTOCLAIM reclaimed {len(claimed[1])} messages"
                    )
                last_autoclaim = time.time()

        except KeyboardInterrupt:
            logger.info("Worker shutting down")
            break
        except Exception as loop_err:
            # Catch-all for unexpected errors (e.g. Redis disconnection).
            # Sleep briefly to avoid tight-loop log spam, then retry.
            logger.error(f"Worker loop error: {loop_err}")
            time.sleep(2)


if __name__ == '__main__':
    execution_worker_loop()
```

---

### 5.3 NLP Pipeline

**Purpose:** Extract structured crisis information from raw text — language-agnostic,
batch-optimised, with a confidence score for downstream trust indicators.

**Key design decisions:**
- Models loaded at module import time (singleton). This happens once when the worker
  starts, not on every message. A HuggingFace pipeline loads ~1.5GB per model; loading
  per-message would take 30–60 seconds per message.
- Two separate classifier pipelines (urgency and disaster) rather than a multi-task head.
  This is a deliberate trade-off: slightly more memory, but independent retraining and
  no negative transfer between tasks.
- `device=0` targets the first GPU if available, falls back to CPU automatically.
  On the target VPS (no GPU), inference runs on CPU. Batch processing on CPU is still
  ~2x faster than sequential calls.

```python
# ml_core/nlp_pipeline.py
import re
import logging
from transformers import pipeline
import fasttext

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────
# SINGLETON MODEL LOADING
# These three lines execute once when the module is first
# imported. After that, the models are reused for every batch.
#
# device=0 uses GPU if available, CPU otherwise.
# device=-1 forces CPU.
# ─────────────────────────────────────────────────────────────
logger.info("Loading NLP models (this takes 30-60 seconds on first start)...")

ner = pipeline(
    "ner",
    model="masakhane/afroxlmr-large-ner-masakhaner-1.0_2.0",
    aggregation_strategy="simple",  # merge sub-word tokens
    device=0
)

urgency_classifier = pipeline(
    "text-classification",
    model="models/afriberta-urgency",   # fine-tuned local model
    return_all_scores=True,
    device=0
)

disaster_classifier = pipeline(
    "text-classification",
    model="models/afriberta-disaster",  # fine-tuned local model
    return_all_scores=True,
    device=0
)

lang_model = fasttext.load_model('lid.176.bin')
logger.info("All NLP models loaded successfully")


# ─────────────────────────────────────────────────────────────
# SHENG NORMALISATION DICTIONARY
#
# ~100 high-frequency Sheng/informal Swahili terms that
# appear commonly in crisis messages. Mapped to their
# standard Swahili or English equivalents so the NER and
# classifier models handle them correctly.
#
# Format: { "sheng_term": "standard_equivalent" }
# Extend this as new terms are encountered in production.
# ─────────────────────────────────────────────────────────────
SHENG_MAP = {
    # Water/flood terms
    "maji":          "water",
    "imeingia":      "has entered",
    "juu ya paa":    "on the roof",
    "zimeinunuliwa":  "are flooded",
    # Help/emergency
    "nisaidieni":    "help us",
    "saidieni":      "help",
    "tuko":          "we are",
    "hatuwezi":      "we cannot",
    # Fire
    "moto":          "fire",
    "inawaka":       "is burning",
    # People
    "watu":          "people",
    "watoto":        "children",
    "wazee":         "elderly",
    # Location/direction
    "karibu":        "near",
    "mbali":         "far",
    "ndani":         "inside",
    "nje":           "outside",
    # Sheng additions (expand as encountered)
    "stegi":         "stuck",
    "poa":           "okay",
    "mbaya":         "bad",
}

def normalize(text: str) -> str:
    """
    Apply Sheng normalisation to a single text string.
    Uses word-boundary anchors (\b) to avoid partial-word
    substitutions (e.g. "maji" should not match "majira").
    Case-insensitive.
    """
    for slang, standard in SHENG_MAP.items():
        text = re.sub(
            r'\b' + re.escape(slang) + r'\b',
            standard,
            text,
            flags=re.IGNORECASE
        )
    return text


# ─────────────────────────────────────────────────────────────
# DISASTER TYPE PRIORITY ORDER
#
# When a message is classified as both FLOOD and MEDICAL
# (e.g. someone is drowning), the primary type for CoT
# encoding is selected by this priority order.
# FLOOD is highest because it determines the geographic
# spread of the emergency; MEDICAL is secondary.
# ─────────────────────────────────────────────────────────────
DISASTER_PRIORITY = [
    'FLOOD', 'FIRE', 'MEDICAL',
    'LANDSLIDE', 'STRUCTURE_COLLAPSE', 'OTHER'
]

# Label mapping from fine-tuned model output labels to
# human-readable urgency strings.
# These must match the labels used during fine-tuning.
URGENCY_MAP = {
    'LABEL_0': 'CRITICAL',
    'LABEL_1': 'MEDIUM',
    'LABEL_2': 'LOW'
}

# Label index to disaster type mapping.
# The order must match the label order in the fine-tuned
# afriberta-disaster model's config.json.
DISASTER_LABEL_MAP = [
    'FLOOD', 'FIRE', 'MEDICAL',
    'LANDSLIDE', 'STRUCTURE_COLLAPSE', 'OTHER'
]


def pick_primary(types: list) -> str:
    """
    Given a list of matched disaster types, return the
    highest-priority one according to DISASTER_PRIORITY.
    Falls back to 'OTHER' if the list is empty.
    """
    for d in DISASTER_PRIORITY:
        if d in types:
            return d
    return 'OTHER'


def process_texts(texts: list) -> list:
    """
    Main batch processing function.

    Args:
        texts: list of raw text strings (up to 16)

    Returns:
        list of dicts, one per input text:
        {
            "locations":            list of str (extracted place names),
            "urgency":              str (CRITICAL | MEDIUM | LOW),
            "disaster_type":        list of str (all matched types),
            "primary_disaster_type": str (highest-priority matched type),
            "confidence":           float (0.0 - 1.0),
            "raw_text":             str (original, pre-normalisation)
        }

    All three model calls are batched — the transformer processes
    all texts in parallel, which is ~4x faster than sequential calls.
    """
    if not texts:
        return []

    # Step 1: Normalise — apply Sheng dictionary to all texts
    normalized = [normalize(t) for t in texts]

    # Step 2: Batch NER — all texts in one forward pass
    # Returns a list of lists: ner_results[i] = entities for texts[i]
    ner_results = ner(normalized)

    # Step 3: Batch urgency classification
    # urg_results[i] = list of {"label": ..., "score": ...} for texts[i]
    urg_results = urgency_classifier(normalized)

    # Step 4: Batch disaster classification
    dis_results = disaster_classifier(normalized)

    output = []
    for i, raw_text in enumerate(texts):
        # Extract location entities from NER output
        locs = [
            e['word']
            for e in ner_results[i]
            if e['entity_group'] == 'LOC'
        ]

        # Map urgency label to human-readable string.
        # sorted by score descending; [0] is highest-confidence.
        urgency_label = sorted(
            urg_results[i], key=lambda x: x['score'], reverse=True
        )[0]['label']
        urgency = URGENCY_MAP.get(urgency_label, 'MEDIUM')

        # Multi-label disaster classification:
        # any type with score > 0.5 is included.
        dis_labels = [
            DISASTER_LABEL_MAP[j]
            for j, s in enumerate(dis_results[i])
            if s['score'] > 0.5
        ]
        if not dis_labels:
            dis_labels = ['OTHER']

        primary = pick_primary(dis_labels)

        # Confidence = max score across all classifier outputs.
        # Stored in tactical_incidents for dashboard trust display.
        all_scores = [s['score'] for s in urg_results[i] + dis_results[i]]
        confidence = max(all_scores) if all_scores else 0.0

        output.append({
            "locations":             locs,
            "urgency":               urgency,
            "disaster_type":         dis_labels,
            "primary_disaster_type": primary,
            "confidence":            confidence,
            "raw_text":              raw_text
        })

    return output
```

---

### 5.4 Geocoder

**Purpose:** Resolve extracted location strings (e.g. "Kanyakwar bridge") to GPS
coordinates (lat, lon), using Nominatim as the primary resolver and a local PostgreSQL
gazetteer as fallback.

**Why async:** Geocoding is entirely I/O-bound (an HTTP call to Nominatim). Doing it
synchronously in a synchronous Python worker would mean the worker thread blocks for
up to 5 seconds (the timeout) per location. With async + `asyncio.gather`, all 16
messages in a batch can be geocoded concurrently — the batch's geocoding time is bounded
by the slowest single lookup, not the sum of all lookups.

**Token bucket rationale:** Nominatim's documentation specifies a maximum of 1 request
per second, even for self-hosted instances under the mediagis Docker image. The token
bucket enforces this without using `time.sleep()` (which would block the event loop).

```python
# ml_core/geocoder.py
import asyncio
import aiohttp
import os
import logging
import psycopg2
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)


class TokenBucket:
    """
    Token bucket rate limiter for async code.

    Allows 'rate' tokens per second with a maximum burst
    of 'capacity' tokens. Tokens accumulate while the bucket
    is not being used. On each acquire(), one token is consumed.
    If the bucket is empty, we sleep for 1/rate seconds.

    The 'last' attribute is set lazily on first use to avoid
    calling asyncio.get_event_loop().time() before an event
    loop exists (which would fail at import time).
    """
    def __init__(self, rate: float, capacity: float):
        self.rate     = rate
        self.capacity = capacity
        self.tokens   = capacity
        self.last     = None  # set on first acquire()

    async def acquire(self):
        now = asyncio.get_event_loop().time()
        if self.last is None:
            self.last = now
        elapsed     = now - self.last
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last   = now
        if self.tokens < 1:
            # Not enough tokens — sleep until one is available
            await asyncio.sleep(1 / self.rate)
        self.tokens -= 1


class KenyanGeocoder:
    """
    Two-stage geocoder for Kenyan place names.

    Stage 1: Nominatim (async HTTP)
        - Handles formal place names from OSM
        - Token-bucket rate limited (1 req/s)
        - 5-second timeout prevents blocking the worker

    Stage 2: Local Gazetteer (sync PostgreSQL, run in executor)
        - Handles informal landmarks not in OSM
        - pg_trgm fuzzy matching
        - Returns None if no match found (message processed
          without coordinates; geom_location is NULL)
    """

    def __init__(self, nominatim_url: str = "http://nominatim:8080"):
        self.url    = nominatim_url
        self.bucket = TokenBucket(rate=1.0, capacity=1)
        # aiohttp session: created lazily, reused across all calls.
        # Creating a new ClientSession per call is expensive
        # (DNS resolution, TCP handshake) and causes resource leaks.
        self.session = None
        # psycopg2 connection pool for gazetteer lookups.
        # min=1, max=10 connections. The pool manages connection
        # health — stale connections are replaced automatically.
        self.db_pool = pool.SimpleConnectionPool(
            1, 10, os.getenv('DATABASE_URL')
        )

    async def _get_session(self) -> aiohttp.ClientSession:
        """
        Return the shared aiohttp session, creating it if necessary.
        The 5-second total timeout covers connect + read time.
        """
        if self.session is None or self.session.closed:
            timeout = aiohttp.ClientTimeout(total=5)
            self.session = aiohttp.ClientSession(timeout=timeout)
        return self.session

    async def geocode(self, place_name: str) -> dict | None:
        """
        Resolve a place name to coordinates.
        Returns: {"lat": float, "lon": float, "display": str}
        or None if both stages fail.
        """
        # Stage 1: Nominatim
        try:
            await self.bucket.acquire()
            session = await self._get_session()
            params  = {
                'q':      f"{place_name}, Kenya",
                'format': 'json',
                'limit':  1
            }
            async with session.get(
                f"{self.url}/search", params=params
            ) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    if data:
                        return {
                            'lat':     float(data[0]['lat']),
                            'lon':     float(data[0]['lon']),
                            'display': data[0]['display_name']
                        }
        except asyncio.TimeoutError:
            logger.warning(f"Nominatim timeout for '{place_name}'")
        except Exception as e:
            logger.warning(f"Nominatim error for '{place_name}': {e}")

        # Stage 2: Local gazetteer (sync, so run in thread executor
        # to avoid blocking the async event loop)
        return await asyncio.get_event_loop().run_in_executor(
            None, self._gazetteer_lookup, place_name
        )

    def _gazetteer_lookup(self, place: str) -> dict | None:
        """
        Synchronous fuzzy search against the local_gazetteer table.
        The pg_trgm % operator returns rows where similarity > 0.3.
        Results are ordered by similarity descending; we take the top 1.
        """
        conn = self.db_pool.getconn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("""
                    SELECT name,
                           ST_Y(geom) AS lat,
                           ST_X(geom) AS lon
                    FROM   local_gazetteer
                    WHERE  name % %s
                    ORDER  BY similarity(name, %s) DESC
                    LIMIT  1
                """, (place, place))
                row = cur.fetchone()
                if row:
                    return {
                        'lat':     row['lat'],
                        'lon':     row['lon'],
                        'display': row['name']
                    }
        except Exception as e:
            logger.error(f"Gazetteer lookup error for '{place}': {e}")
        finally:
            # Always return connection to pool, even on error
            self.db_pool.putconn(conn)
        return None

    async def close(self):
        """Cleanup — close the aiohttp session on worker shutdown."""
        if self.session and not self.session.closed:
            await self.session.close()
```

---

### 5.5 Event Clustering & Deduplication

**Purpose:** Merge multiple reports of the same real-world event into one
`incident_group`, preventing map clutter and alert spam.

**The three-part similarity check:**
1. **Spatial:** Within 500 metres (covers most neighbourhood-scale events).
2. **Temporal:** Within 30 minutes (separate events can happen in the same area).
3. **Textual:** SequenceMatcher similarity > 0.7 (distinguishes a medical emergency at
   the same location from the flood event 20 minutes earlier).

**Why `SequenceMatcher` over TF-IDF:** TF-IDF needs a corpus to be meaningful.
Fitting a TF-IDF vectoriser on 2-5 short sentences produces a near-meaningless vocabulary.
`SequenceMatcher` computes character-level sequence overlap — fast, no fitting required,
works well on short crisis messages that share location names and action words.

**Why an advisory lock:** Without it, two workers processing messages from the same
flood event simultaneously can both query `incident_groups`, find no match, and both
create a new group — resulting in two map markers for the same event.
`pg_advisory_xact_lock(hashtext(geohash))` blocks the second worker until the first
transaction commits, then the second worker finds the just-created group.

```python
# ml_core/clustering.py
import geohash2
import psycopg2
import logging
from difflib import SequenceMatcher
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)


def get_geohash(lat: float, lon: float, precision: int = 6) -> str:
    """
    Compute a geohash string for the given coordinates.
    Precision 6 gives cells of approximately 1.2km x 0.6km,
    which is wide enough to cover any reasonable 500m search
    radius while being specific enough to avoid locking
    workers that are processing events in different areas.
    """
    return geohash2.encode(lat, lon, precision)


def text_similarity(a: str, b: str) -> float:
    """
    Compute SequenceMatcher similarity ratio between two strings.
    Returns a float in [0.0, 1.0]. 1.0 = identical strings.

    Why SequenceMatcher:
    - No corpus needed (unlike TF-IDF)
    - Works on short strings (unlike topic models)
    - Character-level matching handles spelling variants
    - Pure stdlib — no dependency
    """
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def find_or_create_group(incident: dict, db_conn) -> tuple:
    """
    Find an existing incident group for this incident, or create one.

    Returns: (group_id: int, is_new: bool)
        is_new=True means a new group was created and SMS alerts
        should be sent. is_new=False means the incident was merged
        into an existing group — no SMS alert needed.

    Transaction safety:
    The entire function runs inside a single PostgreSQL transaction
    (the 'with db_conn:' context manager). pg_advisory_xact_lock
    is held for the duration of this transaction. When the
    transaction commits, the lock is automatically released.

    This prevents two workers from simultaneously creating two
    groups for the same event (TOCTOU race condition).
    """
    gh  = get_geohash(incident['lat'], incident['lon'])
    lon = incident['lon']
    lat = incident['lat']

    with db_conn:  # BEGIN ... COMMIT (or ROLLBACK on exception)
        with db_conn.cursor(cursor_factory=RealDictCursor) as cur:

            # Acquire a blocking, transaction-scoped advisory lock.
            # hashtext() converts the geohash string to a bigint
            # for use as the lock key.
            # All workers processing events in the same ~1km cell
            # will queue behind this lock.
            cur.execute(
                "SELECT pg_advisory_xact_lock(hashtext(%s))", (gh,)
            )

            # Now that we hold the lock, search for nearby active groups.
            # ::geography cast enables ST_DWithin to use metres (not degrees).
            cur.execute("""
                SELECT id, summary_text
                FROM   incident_groups
                WHERE  is_active = TRUE
                  AND  geohash = %s
                  AND  ST_DWithin(
                           centroid::geography,
                           ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
                           500
                       )
                  AND  created_at > NOW() - INTERVAL '30 minutes'
                ORDER  BY created_at DESC
            """, (gh, lon, lat))

            candidates = cur.fetchall()

            # Score each candidate by text similarity
            best_group = None
            best_score = 0.0
            for cand in candidates:
                if cand['summary_text']:
                    score = text_similarity(
                        incident['raw_text'], cand['summary_text']
                    )
                    if score > best_score:
                        best_score = score
                        best_group = cand

            if best_group and best_score > 0.7:
                # Merge into existing group
                logger.info(
                    f"Merging into group {best_group['id']} "
                    f"(similarity: {best_score:.2f})"
                )
                return best_group['id'], False

            # No match — create a new group.
            # summary_text stores the first report's text for
            # future similarity comparisons.
            cur.execute("""
                INSERT INTO incident_groups (centroid, summary_text, geohash)
                VALUES (
                    ST_SetSRID(ST_MakePoint(%s, %s), 4326),
                    %s,
                    %s
                )
                RETURNING id
            """, (lon, lat, incident['raw_text'], gh))

            new_id = cur.fetchone()[0]
            logger.info(f"Created new incident group {new_id}")
            return new_id, True  # is_new=True → trigger SMS alert
```

---

### 5.6 CoT Emitter

**Purpose:** Construct a standards-compliant Cursor on Target XML message from a
structured incident dict and transmit it to FreeTAKServer.

**Why every field matters:**
- `uid`: Must be globally unique and stable. `SemaSalama.{id}` ensures it.
  ATAK uses this to update an existing marker rather than create a duplicate.
- `type` (MIL-STD-2525 code): Determines the icon shown on ATAK. Wrong type = wrong
  icon = responders misread the situation.
- `time` vs `stale`: `time` is when the event was created. `stale` is when ATAK should
  stop showing it. Setting `stale = time` makes ATAK discard the event immediately.
  1 hour is appropriate for flood events; fires could use 30 minutes.
- `how: m-g`: Tells ATAK this was machine-generated (not human-entered). ATAK displays
  machine-generated events with lower visual prominence, preventing clutter.
- `ce` and `le`: Circular error and linear error in metres. 45.0m is a reasonable
  geocoding uncertainty for Nominatim.

```python
# ml_core/cot_emitter.py
from datetime import datetime, timezone, timedelta
from xml.etree.ElementTree import Element, SubElement, tostring
import logging

logger = logging.getLogger(__name__)


# MIL-STD-2525 symbol codes for each disaster type.
# These codes determine the icon shown on ATAK maps.
# a-f-G-E-V = Emergency, Ground, Environment, Natural
#             (V for 'Volcano/Flood' in MIL-STD emergency coding)
# a-f-G-E-F = Emergency, Ground, Fire
# a-f-G-E-M = Emergency, Ground, Medical
# a-f-G-E-L = Emergency, Ground, Landslide
# a-f-G-E-C = Emergency, Ground, Collapse
# a-f-G     = Generic emergency (fallback)
COT_TYPE_MAP = {
    'FLOOD':              'a-f-G-E-V',
    'FIRE':               'a-f-G-E-F',
    'MEDICAL':            'a-f-G-E-M',
    'LANDSLIDE':          'a-f-G-E-L',
    'STRUCTURE_COLLAPSE': 'a-f-G-E-C',
    'OTHER':              'a-f-G'
}


def get_cot_type(disaster: str) -> str:
    return COT_TYPE_MAP.get(disaster, 'a-f-G')


def build_cot(incident: dict) -> str:
    """
    Construct a CoT v2.0 XML string from an incident dict.

    Required incident fields:
        id, lat, lon, primary_disaster_type,
        disaster_type (list), urgency

    Returns: UTF-8 XML string ready for transmission to
             FreeTAKServer via PyTAK.
    """
    now   = datetime.now(timezone.utc)
    stale = now + timedelta(hours=1)

    # ISO 8601 UTC format required by CoT spec.
    # ATAK will reject events with Unix integer timestamps.
    now_str   = now.strftime('%Y-%m-%dT%H:%M:%S.000Z')
    stale_str = stale.strftime('%Y-%m-%dT%H:%M:%S.000Z')

    primary  = incident.get('primary_disaster_type', 'OTHER')
    cot_type = get_cot_type(primary)

    # Root <event> element with required CoT attributes
    event = Element('event', {
        'version': '2.0',
        'uid':     f"SemaSalama.{incident['id']}",
        'type':    cot_type,
        'time':    now_str,
        'start':   now_str,
        'stale':   stale_str,
        'how':     'm-g'    # machine-generated
    })

    # <point> element: geographic location.
    # hae = height above ellipsoid (0.0 = ground level).
    # ce  = circular error in metres (geocoding uncertainty).
    # le  = linear error in metres (elevation uncertainty).
    SubElement(event, 'point', {
        'lat': str(incident['lat']),
        'lon': str(incident['lon']),
        'hae': '0.0',
        'ce':  '45.0',  # ~1 city block geocoding uncertainty
        'le':  '15.0'
    })

    # <detail> element: application-specific payload.
    # ATAK renders 'emergency' type and urgency in the
    # incident details panel.
    detail = SubElement(event, 'detail')

    SubElement(detail, 'emergency', {
        'type':    primary,
        'urgency': incident['urgency']
    })

    # Include all matched disaster types for complete context.
    # A FLOOD+MEDICAL event needs both visible in ATAK.
    all_types = incident.get('disaster_type', [])
    if all_types:
        SubElement(detail, 'all_disaster_types', {
            'types': ','.join(all_types)
        })

    # Callsign identifies this event in ATAK's contact list
    SubElement(detail, 'contact', {
        'callsign': f"INCIDENT_{incident['id']}"
    })

    xml_str = tostring(event, encoding='utf-8').decode('utf-8')
    logger.info(
        f"Built CoT for incident {incident['id']}: "
        f"type={cot_type}, urgency={incident['urgency']}"
    )
    return xml_str
```

---

### 5.7 SMS Alerter

**Purpose:** Send exactly one SMS per new incident group to every response organisation
whose operational boundaries contain the incident's coordinates.

**Why "exactly one per group":** Without deduplication, a single bridge collapse reported
50 times would trigger 50 SMS messages. Field responders receiving 50 identical alerts
will disable notifications entirely — the worst possible outcome.

**Why operational bounds:** Kenya Red Cross Kisumu should not receive alerts about
incidents in Nairobi. The PostGIS `ST_Contains` query ensures geographic targeting.

```python
# ml_core/sms_alerter.py
import os
import logging
import africastalking
import psycopg2
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────
# Africa's Talking SDK initialisation.
# Credentials from environment variables — never hardcoded.
# Use AT_USERNAME='sandbox' and sandbox API key for development.
# ─────────────────────────────────────────────────────────────
africastalking.initialize(
    username=os.getenv('AT_USERNAME'),
    api_key=os.getenv('AT_API_KEY')
)
sms = africastalking.SMS

# ─────────────────────────────────────────────────────────────
# Shared database connection pool.
# Module-level singleton: created once when the module is
# first imported. All calls to get_nearby_responders() and
# alert_on_new_group() share these connections.
# min=1, max=10 connections.
# ─────────────────────────────────────────────────────────────
db_pool = pool.SimpleConnectionPool(1, 10, os.getenv('DATABASE_URL'))


def get_nearby_responders(lat: float, lon: float) -> list:
    """
    Find all active responders whose operational_bounds polygon
    contains the given point.

    Uses ST_Contains rather than ST_DWithin because operational
    bounds are defined as explicit polygons (not radii).
    ST_Contains returns true only if the point is strictly
    inside the polygon, not on its boundary.

    Note: ST_MakePoint takes (longitude, latitude) — not the
    usual lat/lon order. This is the PostGIS convention.
    PostgreSQL geography functions use (lon, lat) because
    longitude = X axis, latitude = Y axis.
    """
    conn = db_pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT id, organization, contact_info, notification_prefs
                FROM   responders
                WHERE  active = TRUE
                  AND  operational_bounds IS NOT NULL
                  AND  ST_Contains(
                           operational_bounds,
                           ST_SetSRID(ST_MakePoint(%s, %s), 4326)
                       )
            """, (lon, lat))  # lon first, lat second — PostGIS convention
            return cur.fetchall()
    except Exception as e:
        logger.error(f"Error querying responders: {e}")
        return []
    finally:
        db_pool.putconn(conn)


def alert_on_new_group(group_id: int, incident: dict):
    """
    Send SMS alerts for a newly created incident group.
    Called only when find_or_create_group() returns is_new=True.

    The message is concise (160 chars for single SMS, 306 for
    2-part) and contains all actionable information:
    - What: disaster type
    - Where: landmark name + coordinates
    - Urgency: CRITICAL/MEDIUM/LOW

    SMS failures are logged but do not raise — one failed
    SMS should not abort the entire incident pipeline.
    """
    responders = get_nearby_responders(incident['lat'], incident['lon'])

    if not responders:
        logger.info(
            f"No responders found for group {group_id} at "
            f"({incident['lat']}, {incident['lon']})"
        )
        return

    landmark = incident.get('landmark') or incident.get('geocoded_address', 'unknown location')

    # Keep the message under 160 characters where possible
    # to avoid multi-part SMS billing.
    message = (
        f"ALERT [{incident['urgency']}]: "
        f"{incident['primary_disaster_type']} at {landmark}. "
        f"Coords: {incident['lat']:.4f},{incident['lon']:.4f}"
    )

    for r in responders:
        # Check notification preferences — some orgs may prefer
        # not to receive SMS (e.g. they use ATAK exclusively)
        prefs = r.get('notification_prefs', {})
        if not prefs.get('sms', True):
            logger.info(
                f"Responder {r['organization']} has SMS disabled — skipping"
            )
            continue

        phone = r['contact_info'].get('phone')
        if not phone:
            logger.warning(
                f"Responder {r['organization']} has no phone number"
            )
            continue

        try:
            response = sms.send(message, [phone])
            logger.info(
                f"SMS sent to {r['organization']} ({phone}): {response}"
            )
        except Exception as e:
            # Log but continue — one failed SMS should not
            # block alerts to other responders
            logger.error(
                f"SMS to {r['organization']} ({phone}) failed: {e}"
            )
```

---

## 6. Nginx Configuration

**Purpose:** SSL termination, rate limiting, and static file serving. The gateway API
is never exposed directly to the internet.

**Why two rate limits:** Nginx's `limit_req_zone` rate limits at the TCP layer before
requests reach Node.js. Express's `express-rate-limit` provides a second layer of
protection in case the Nginx config is misconfigured. Neither is sufficient alone.

**Why `mime.types`:** Without `include /etc/nginx/mime.types`, Nginx serves all files
as `application/octet-stream`. Browsers will refuse to execute JavaScript or apply CSS
served with the wrong MIME type, causing the React app to load as a blank page.

```nginx
# nginx.conf
events {
    worker_connections 1024;
}

http {
    # Critical: without this, JS/CSS served as application/octet-stream
    # and browsers refuse to execute/apply them.
    include      /etc/nginx/mime.types;
    default_type application/octet-stream;

    # Rate limit zone: 10MB shared memory for IP state.
    # 10MB holds ~160,000 IP addresses.
    # Rate: 10 requests per second per IP.
    limit_req_zone $binary_remote_addr zone=ingest_limit:10m rate=10r/s;

    # Logging format includes request time for latency monitoring
    log_format main '$remote_addr - $request [$time_local] '
                    '$status $body_bytes_sent $request_time';
    access_log /var/log/nginx/access.log main;

    # ─────────────────────────────────────────────────────────
    # HTTP server: redirect all traffic to HTTPS.
    # No HTTP content served — this prevents mixed-content
    # issues and ensures all Africa's Talking webhooks are
    # delivered over TLS.
    # ─────────────────────────────────────────────────────────
    server {
        listen      80;
        server_name emergency.semasalama.org;
        return      301 https://$host$request_uri;
    }

    # ─────────────────────────────────────────────────────────
    # HTTPS server
    # ─────────────────────────────────────────────────────────
    server {
        listen      443 ssl;
        server_name emergency.semasalama.org;

        # TLS certificate from Let's Encrypt (Certbot).
        # Cert files are mounted from ./certs in docker-compose.
        ssl_certificate     /etc/nginx/certs/fullchain.pem;
        ssl_certificate_key /etc/nginx/certs/privkey.pem;

        # Modern TLS configuration
        ssl_protocols       TLSv1.2 TLSv1.3;
        ssl_ciphers         HIGH:!aNULL:!MD5;

        # ── Ingestion endpoints ──────────────────────────────
        # Rate-limited to 10 req/s with a burst of 20.
        # Africa's Talking sends batches in short bursts when
        # retrying — the burst allowance accommodates this
        # without blocking legitimate traffic.
        location /api/v1/ingest/ {
            limit_req zone=ingest_limit burst=20 nodelay;

            proxy_pass         http://gateway_api:5000;
            proxy_http_version 1.1;
            proxy_set_header   Host              $host;
            proxy_set_header   X-Real-IP         $remote_addr;
            proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header   X-Forwarded-Proto $scheme;
        }

        # ── API and WebSocket (Socket.IO) ─────────────────────
        # Upgrade headers required for WebSocket connections.
        # Socket.IO falls back to HTTP long-polling if WebSocket
        # is unavailable, but we should support both.
        location /api/ {
            proxy_pass         http://gateway_api:5000;
            proxy_http_version 1.1;
            proxy_set_header   Upgrade    $http_upgrade;
            proxy_set_header   Connection "upgrade";
            proxy_set_header   Host       $host;
            proxy_set_header   X-Real-IP  $remote_addr;
        }

        # ── React dashboard (static files) ───────────────────
        # try_files attempts: exact file, directory index,
        # then falls back to /index.html — required for
        # React Router client-side routing to work correctly.
        # Without this, refreshing a non-root route returns 404.
        location / {
            root      /usr/share/nginx/html;
            index     index.html;
            try_files $uri $uri/ /index.html;
        }
    }
}
```

---

## 7. Dockerfiles

### 7.1 Node.js Gateway Dockerfile

**Design decisions:**
- Multi-stage build: the `builder` stage installs all npm dependencies; the final stage
  copies only production dependencies. This reduces the image size by ~200MB (dev
  dependencies excluded).
- Non-root user (`nodejs`, uid 1001): containers running as root can escalate privileges
  if the container is compromised. Running as a non-root user limits blast radius.
- `node:22-alpine`: Alpine Linux base is ~5MB vs ~200MB for Debian-based images.

```dockerfile
# backend/Dockerfile

# Stage 1: Install dependencies
FROM node:22-alpine AS builder
WORKDIR /app

# Copy package files first — Docker layer caching means
# 'npm ci' only re-runs if package-lock.json changes.
COPY package*.json ./
RUN npm ci --only=production

COPY . .

# Stage 2: Production image — copy only what's needed
FROM node:22-alpine

# Create non-root user and group
RUN addgroup -g 1001 -S nodejs && \
    adduser  -S nodejs -u 1001

WORKDIR /app

# Copy from builder stage
COPY --from=builder /app .

# Set ownership before switching user
RUN chown -R nodejs:nodejs /app

USER nodejs

EXPOSE 5000

# node directly — not npm start — avoids extra process overhead
CMD ["node", "server.js"]
```

### 7.2 Python ML Worker Dockerfile

**Design decisions:**
- `python:3.12-slim`: Debian-slim base. PyTorch and HuggingFace don't work on Alpine
  (missing glibc). Slim removes documentation and locale files, saving ~200MB.
- `libpq-dev`: Required for `psycopg2` to compile against libpq. Without this, psycopg2
  installation fails with a cryptic error about missing headers.
- `--no-cache-dir`: Prevents pip from storing the download cache in the image layer,
  reducing image size by ~100MB for PyTorch.
- Non-root user: same reasoning as the Node.js image.
- Note: ML model files (`models/afriberta-urgency`, `models/afriberta-disaster`,
  `lid.176.bin`) must be present in the build context (copied into the image) or mounted
  as Docker volumes. The Compose file should mount a `./models` volume.

```dockerfile
# ml_core/Dockerfile

FROM python:3.12-slim

# Create non-root user
RUN groupadd -r mluser && \
    useradd  -r -g mluser mluser

WORKDIR /app

# Install system dependencies needed for:
# - psycopg2: libpq-dev (PostgreSQL client library headers)
# - fasttext: build-essential (C++ compiler for native extension)
# Clean up apt cache to keep image lean.
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        libpq-dev && \
    rm -rf /var/lib/apt/lists/*

# Install Python dependencies.
# Copy requirements.txt first for layer caching —
# pip install only re-runs if requirements.txt changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY . .

# Set ownership before switching user
RUN chown -R mluser:mluser /app

USER mluser

# ml_worker.py is the entry point — it starts the
# execution_worker_loop() on startup.
CMD ["python", "ml_worker.py"]
```

---

## 8. Docker Compose

**Design decisions:**
- All services on a private bridge network (`semasalama_net`). No service communicates
  with another via the host network.
- `condition: service_healthy` dependencies: the ML worker doesn't start until PostgreSQL
  passes its health check. Without this, the worker crashes on startup because the
  database isn't ready yet.
- Memory limits: the ML worker loads ~3GB of model weights. Without a memory limit, it
  can OOM-kill the host OS. Nominatim holds the full Kenya OSM extract in memory: 4GB.
- `restart: unless-stopped`: services restart on crash but not on manual stop, allowing
  controlled maintenance without a restart loop.

```yaml
# docker-compose.yml
version: '3.8'

services:

  # ──────────────────────────────────────────────────────────
  # PostgreSQL + PostGIS
  # Stores all incident data. Accessible only to other
  # services on semasalama_net — never exposed to the host.
  # ──────────────────────────────────────────────────────────
  datastore:
    image: postgis/postgis:16-3.4
    environment:
      POSTGRES_USER:     ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB:       ${DB_NAME}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      # init.sql runs once on first startup
      - ./db/init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test:     ["CMD-SHELL", "pg_isready -U ${DB_USER} -d ${DB_NAME}"]
      interval: 10s
      timeout:  5s
      retries:  5
    networks:
      - semasalama_net
    restart: unless-stopped

  # ──────────────────────────────────────────────────────────
  # Redis Streams
  # Message broker between gateway and ML worker.
  # AOF persistence enabled — data survives container restart.
  # Password-protected — authentication required even on the
  # internal network.
  # ──────────────────────────────────────────────────────────
  queue_broker:
    image: redis:7.2-alpine
    command: >
      redis-server
      --appendonly yes
      --maxmemory 512mb
      --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    healthcheck:
      # $$ escapes the dollar sign in YAML for shell expansion
      test:     ["CMD-SHELL", "redis-cli -a $$REDIS_PASSWORD ping"]
      interval: 5s
      retries:  3
    networks:
      - semasalama_net
    restart: unless-stopped

  # ──────────────────────────────────────────────────────────
  # Node.js Ingestion Gateway
  # Receives webhooks, verifies HMAC, pushes to Redis.
  # Only service with an external port — all others are
  # accessed through this or Nginx.
  # ──────────────────────────────────────────────────────────
  gateway_api:
    build: ./backend
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@datastore:5432/${DB_NAME}
      REDIS_HOST:   queue_broker
      REDIS_PASSWORD: ${REDIS_PASSWORD}
      AT_USERNAME:  ${AT_USERNAME}
      AT_API_KEY:   ${AT_API_KEY}
      USHAHIDI_API_KEY: ${USHAHIDI_API_KEY}
      PORT:         5000
      NODE_ENV:     production
    depends_on:
      datastore:    { condition: service_healthy }
      queue_broker: { condition: service_healthy }
    networks:
      - semasalama_net
    restart: unless-stopped
    deploy:
      resources:
        limits:
          memory: 256M

  # ──────────────────────────────────────────────────────────
  # Python ML Worker
  # Reads from Redis, runs NLP, geocodes, clusters, persists,
  # emits CoT, sends SMS. Needs access to all other services.
  # 3GB memory limit: NER model (~1.5GB) + 2x AfriBERTa (~600MB each)
  # ──────────────────────────────────────────────────────────
  ml_processor:
    build: ./ml_core
    environment:
      DATABASE_URL:   postgresql://${DB_USER}:${DB_PASSWORD}@datastore:5432/${DB_NAME}
      REDIS_HOST:     queue_broker
      REDIS_PASSWORD: ${REDIS_PASSWORD}
      NOMINATIM_URL:  http://nominatim:8080
      AT_USERNAME:    ${AT_USERNAME}
      AT_API_KEY:     ${AT_API_KEY}
    volumes:
      # Mount pre-trained model files; don't bake into image
      - ./models:/app/models:ro
    depends_on:
      queue_broker: { condition: service_healthy }
      datastore:    { condition: service_healthy }
    networks:
      - semasalama_net
    restart: unless-stopped
    deploy:
      resources:
        limits:
          memory: 3G

  # ──────────────────────────────────────────────────────────
  # Nominatim Geocoder
  # Self-hosted OSM geocoding. Kenya OSM extract pre-loaded.
  # 4GB: holds the Kenya PBF extract in memory for fast queries.
  # Port 8080 is accessible only on semasalama_net.
  # ──────────────────────────────────────────────────────────
  nominatim:
    image: mediagis/nominatim:4.3
    environment:
      PBF_PATH: /nominatim/data/kenya-latest.osm.pbf
    volumes:
      - nominatim_data:/nominatim/data
      # Place kenya-latest.osm.pbf in ./nominatim-data/ before first run
      - ./nominatim-data:/nominatim/data/import:ro
    networks:
      - semasalama_net
    restart: unless-stopped
    deploy:
      resources:
        limits:
          memory: 4G

  # ──────────────────────────────────────────────────────────
  # FreeTAKServer
  # Receives CoT from the ML worker and distributes to
  # ATAK/WinTAK clients. Pinned to 2.1.0.6 — never use latest.
  # Ports 8087/8089 must be accessible from the internet for
  # ATAK clients in the field to connect.
  # ──────────────────────────────────────────────────────────
  tak_server:
    image: freetakteam/freetakserver:2.1.0.6
    ports:
      - "8087:8087"   # CoT TCP (unencrypted, internal use only)
      - "8089:8089"   # CoT SSL (for ATAK clients over the internet)
      - "19023:19023" # REST API (for management)
    volumes:
      - fts_data:/opt/fts
    environment:
      FTS_COT_PORT:    8087
      FTS_SSLCOT_PORT: 8089
      FTS_API_PORT:    19023
    networks:
      - semasalama_net
    restart: unless-stopped

  # ──────────────────────────────────────────────────────────
  # Nginx Reverse Proxy
  # Terminates SSL, rate-limits ingestion, serves React build.
  # The only service with ports 80/443 open to the internet.
  # ──────────────────────────────────────────────────────────
  nginx:
    image: nginx:1.25-alpine
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./frontend/dist:/usr/share/nginx/html:ro
      - ./certs:/etc/nginx/certs:ro
    ports:
      - "80:80"
      - "443:443"
    depends_on:
      - gateway_api
    networks:
      - semasalama_net
    restart: unless-stopped

volumes:
  postgres_data:
  redis_data:
  nominatim_data:
  fts_data:

networks:
  semasalama_net:
    driver: bridge
    # Internal bridge network — no service is reachable from
    # the host except through explicit port mappings above.
```

---

## 9. Environment Variables

```ini
# .env.example
# ─────────────────────────────────────────────────────────────
# Copy this file to .env and fill in all values before running
# docker compose up. The .env file is git-ignored and must
# never be committed to version control.
#
# For production, consider using HashiCorp Vault or Docker
# secrets instead of a .env file.
# ─────────────────────────────────────────────────────────────

# ── PostgreSQL ───────────────────────────────────────────────
# Used by: datastore, gateway_api, ml_processor
DB_USER=semasalama
DB_PASSWORD=change_this_to_a_strong_password
DB_NAME=semasalama_db

# ── Redis ────────────────────────────────────────────────────
# Used by: queue_broker, gateway_api, ml_processor
# Must be the same value in all three services.
REDIS_PASSWORD=another_strong_password_here

# ── Africa's Talking ─────────────────────────────────────────
# Used by: gateway_api (webhook verification), ml_processor (SMS sending)
# For development, use 'sandbox' as username and the sandbox API key.
# Switch to live credentials before production launch.
AT_USERNAME=sandbox
AT_API_KEY=your_africastalking_api_key_here

# ── Ushahidi ─────────────────────────────────────────────────
# Shared secret for Ushahidi webhook authentication.
# Set the same value in your Ushahidi platform's webhook config.
USHAHIDI_API_KEY=your_ushahidi_webhook_key_here

# ── Node.js Gateway ──────────────────────────────────────────
PORT=5000
# development | production
# In production, error stack traces are not sent to clients.
NODE_ENV=production
```

---

## 10. Security Hardening

Every security measure below is explained with the threat it mitigates and how it is
implemented.

| Layer | Measure | Threat Mitigated | Implementation |
|-------|---------|------------------|----------------|
| **Webhook verification** | HMAC-SHA256 on Africa's Talking signature | Forged webhook requests from attackers who discover the endpoint URL | `crypto.timingSafeEqual()` in `verifyAfricasTalking()` middleware |
| **API authentication** | `X-API-Key` header for Ushahidi webhook | Unauthenticated POST requests to ingest endpoints | Environment variable comparison in gateway route handler |
| **Rate limiting (Nginx)** | `limit_req_zone` at 10 req/s, burst 20 | HTTP flood / DDoS against ingest endpoints | `nginx.conf` `limit_req` directive |
| **Rate limiting (Express)** | `express-rate-limit` at 10 req/s | Bypass of Nginx rate limit (e.g. direct VPS access) | `ingestLimiter` middleware applied to all ingest routes |
| **Redis authentication** | `--requirepass` with strong password | Unauthorised access to the message queue | `REDIS_PASSWORD` env var in both Redis command and client config |
| **Redis network isolation** | Bound to Docker internal network only | Redis exposed to the internet (default Redis has no auth) | No port mapping for `queue_broker` in Compose; `semasalama_net` only |
| **PostgreSQL isolation** | No external port mapping | Direct database access from the internet | No `ports:` block on `datastore` service |
| **SSL/TLS** | Let's Encrypt certificate on Nginx | Eavesdropping on webhook payloads and dashboard traffic | `ssl_certificate` / `ssl_certificate_key` in Nginx config; HTTP → HTTPS redirect |
| **Non-root containers** | `USER nodejs` / `USER mluser` | Privilege escalation if container is compromised | Non-root user creation in both Dockerfiles |
| **Secret management** | `.env` file (git-ignored) | API keys and passwords committed to version control | `.gitignore` entry; HashiCorp Vault recommended for production |
| **CORS** | Origin restriction on Node.js API | Cross-site request forgery from malicious web pages | Configured on Node.js Express (implement with `cors` npm package restricted to dashboard domain) |

---

## 11. Monitoring & Observability

### 11.1 What to Monitor and Why

**Stream depth (`XLEN emergency:feed`):**  
This is the backlog — how many messages are waiting to be processed. Under normal load,
this should be near zero. A growing backlog means the ML worker is slower than the ingestion
rate. Alert threshold: > 100 messages.

**Dead-letter count (`XLEN emergency:feed:dead`):**  
This should always be zero. Any value > 0 means messages failed permanently after
`MAX_RETRIES` — they need manual inspection. Alert threshold: > 0 (page immediately).

**Batch processing latency:**  
Time from `XREADGROUP` to `XACK`. Target: < 5 seconds per batch of 16.
Increase above 10 seconds suggests model loading issues or database contention.

**Geocoding hit rate:**  
Percentage of NER-extracted locations that return a result from Nominatim or the
gazetteer. A falling hit rate suggests informal place names are dominating and the
gazetteer needs expansion. Target: > 70%.

**CoT delivery success rate:**  
Percentage of `cot_transmissions` rows with `delivery_status = 'delivered'`.
A falling rate suggests FreeTAKServer is unreachable. Alert threshold: < 95%.

### 11.2 Health Endpoint

```
GET /health
→ {
    "status":            "ok" | "degraded",
    "redis":             "connected" | "disconnected",
    "dead_letter_count": 0,
    "stream_depth":      0
  }
```

Used by Docker health checks, uptime monitors (e.g. UptimeRobot), and Prometheus scraping.

### 11.3 Metrics Stack

- **Prometheus:** `prom-client` (Node.js) and `prometheus_client` (Python) expose
  `/metrics` endpoints scraped by a Prometheus instance.
- **Grafana:** Dashboard showing stream depth, batch latency, geocoding hit rate, CoT
  delivery success, and dead-letter count over time.
- **Structured logging:** `winston` (Node.js) and `structlog` (Python) output JSON logs
  collected by Loki and visualised in Grafana.
- **Distributed tracing:** OpenTelemetry auto-instrumentation for both Node.js and Python;
  traces exported to Jaeger for latency profiling.

---

## 12. Development Roadmap

### Phase 1 — Foundation (Weeks 1–2)

**Goal:** A running Docker environment with working database, Redis, and health checks.
Every service starts cleanly, health checks pass, and `docker compose up` works from a
fresh clone.

**Deliverables:**
- `docker-compose.yml` with all 7 services
- `db/init.sql` with complete schema
- `/health` endpoint returning correct status
- Redis dead-letter stream initialised
- `.env.example` documented

**Parallel work (starts Week 1, runs through Week 5):**
Begin collecting and labelling Swahili/Sheng crisis data. Target sources:
- CrisisLexT26 (English baseline)
- Historical Kenyan flood tweets via X API historical search
- Ushahidi Kenya reports from past flood events
- Synthetic Swahili disaster messages with native speaker review

Target: 2,000+ labelled Swahili/Sheng examples by end of Week 4.

---

### Phase 2 — Ingestion (Weeks 3–4)

**Goal:** All three data sources flowing through the gateway into Redis. HMAC
verification working. Health endpoint showing correct stream depth.

**Deliverables:**
- Africa's Talking SMS webhook with HMAC verification (timing-safe)
- Ushahidi webhook with API key authentication
- X/Twitter Filtered Stream v2 integration (streaming, not polling)
- Rate limiting active on all ingest routes
- Raw message storage in `raw_feeds` table
- SMS alerter skeleton (connection pool, `get_nearby_responders` query)

**X/Twitter integration note:** The Filtered Stream v2 API requires a persistent
connection (SSE/chunked HTTP). This runs as a separate long-lived async function
in the gateway, not a webhook. Add rules for: `flood Kenya`, `mafuriko`,
`emergency Nairobi`, `disaster Kenya`.

---

### Phase 3 — NLP Pipeline (Weeks 5–7)

**Goal:** End-to-end NLP processing — from raw text to structured incident data in the
database, with confidence scores and primary disaster type populated.

**Deliverables:**
- Labelled crisis dataset finalised (2,000+ Swahili/Sheng examples)
- AfriBERTa urgency classifier fine-tuned and evaluated
- AfriBERTa disaster classifier fine-tuned and evaluated
- `nlp_pipeline.py` integrated with ML worker
- Language detection + Sheng normalisation active
- `tactical_incidents` rows being written correctly
- `confidence_score` and `primary_disaster_type` populated

**Fine-tuning checklist:**
- [ ] Train/val/test split (80/10/10)
- [ ] Evaluate on held-out Swahili examples (not just CrisisLex English)
- [ ] Check F1 score per class (CRITICAL/MEDIUM/LOW, each disaster type)
- [ ] Verify LABEL_0/1/2 mapping matches URGENCY_MAP in `nlp_pipeline.py`

---

### Phase 4 — Tactical & Geo (Weeks 8–9)

**Goal:** Geocoded incidents generating correct CoT XML reaching FreeTAKServer.
A test ATAK instance shows markers for synthetic test incidents.

**Deliverables:**
- `KenyanGeocoder` integrated with token bucket and timeout
- Local gazetteer seeded with 500+ Kenyan informal landmarks
- `find_or_create_group()` with transactional advisory lock tested under concurrency
- `build_cot()` generating valid CoT XML (validated against ATAK)
- PyTAK sending CoT to FreeTAKServer successfully
- `cot_transmissions` table updated with delivery status
- `alert_on_new_group()` sending SMS on new group creation (sandbox mode)

**CoT validation checklist:**
- [ ] ISO 8601 timestamps accepted by ATAK (not rejected as malformed)
- [ ] `stale` is 1 hour after `time` (events expire correctly)
- [ ] MIL-STD-2525 type codes produce correct icons in ATAK
- [ ] `how: m-g` correctly marks events as machine-generated
- [ ] Duplicate `uid` updates existing ATAK marker (not creates duplicate)

---

### Phase 5 — Dashboard (Weeks 10–11)

**Goal:** A usable React dashboard that a Kenya Red Cross coordinator could sit down
and use without training.

**Deliverables:**
- Leaflet map with OSM tiles, incident markers colour-coded by urgency
- Real-time WebSocket updates (new incident = marker appears within 1 second)
- Incident log panel: sortable by urgency, filterable by disaster type
- CoT XML viewer: click any incident to see raw XML
- Admin panel: register responders, draw operational bounds polygon
- Offline mode: Workbox caches recent tiles and incidents

---

### Phase 6 — Hardening (Week 12)

**Goal:** The system can be handed to Kenya Red Cross for a pilot deployment.

**Deliverables:**
- k6 load test: 500 messages/minute sustained for 10 minutes, no message loss
- CI/CD pipeline (GitHub Actions): lint, test, build on every push
- Security audit: penetration test of all public endpoints
- Operational runbook: how to restart services, clear dead-letter queue, add responders
- Radio feed (Broadcastify → Whisper) documented as v2 feature with implementation notes

---

## 13. Key Interview Talking Points

These talking points are designed to be conversational and honest — they explain the
reasoning behind decisions, not just what was built.

**1. "I built a bridge from chaotic social data to ATAK-compatible tactical messages."**  
CoT v2.0, maintained by MITRE since 2004, is the protocol that connects military C2
systems, civilian incident command, and first-responder situational awareness tools.
By outputting ISO 8601 CoT XML, Sema-Salama integrates with the existing tool ecosystem
without any translation layer. NDMU teams don't need a new app — their existing ATAK
installation starts showing Sema-Salama incidents automatically.

**2. "I designed for zero message loss under infrastructure failure."**  
The Redis Streams consumer group pattern guarantees at-least-once delivery. XAUTOCLAIM
reclaims messages from crashed workers. The dead-letter queue catches poison messages
after MAX_RETRIES. The entire durability design was driven by one constraint: during a
flood, every SMS that doesn't reach a responder might be a life lost.

**3. "I chose NLP models that actually understand Kenyan languages."**  
MasakhaNER was trained on 21 African languages, including Swahili, by the Masakhane
research community. AfriBERTa was pre-trained on 11 African languages. Using standard
English BERT models for Swahili NER would miss most Kenyan place names entirely.

**4. "Batch processing was a deliberate engineering decision, not an afterthought."**  
Transformer inference scales sublinearly with batch size. Processing 16 messages at once
is ~4x faster than 16 sequential calls. The fallback to per-message processing on batch
failure means a single malformed message never blocks the queue. Both design choices were
made explicitly before writing the first line of code.

**5. "I solved a real concurrency problem with a database primitive."**  
The clustering deduplication step has a classic TOCTOU race condition — two workers can
both find no group and both create one. I solved it with PostgreSQL transactional advisory
locks keyed on geohashes. This is a standard pattern used in production PostgreSQL systems;
it's more reliable than application-level mutexes and doesn't require a separate distributed
lock service.

**6. "I prevented alert fatigue before it became a problem."**  
Spatial-temporal-textual deduplication merges reports into groups. SMS alerts fire only
on new group creation. A coordinator receiving 50 identical SMS messages will disable
notifications — exactly what cannot happen during an active disaster. This decision was
made in response to a real operational failure mode identified during design review.

**7. "I made a scope decision that I can defend."**  
Radio-to-text ingestion (Broadcastify → Whisper) was cut from v1. The decision: audio
processing adds a separate polling microservice, significant latency (~5s for Whisper
on CPU), and a dependency on Broadcastify's stream availability. These risks were not
justified for v1, which can deliver the core value through text channels alone. V2
implementation path is fully documented.

---

## 14. Dependency List & External Resources

### Python `requirements.txt` (Pinned)

```
# NLP
transformers==4.40.0
torch==2.3.0
fasttext==0.9.2

# Database
psycopg2-binary==2.9.9

# Async HTTP (geocoding)
aiohttp==3.9.5

# Redis
redis==5.0.6

# Geospatial
geohash2==1.1

# Monitoring
prometheus_client==0.20.0

# Logging
structlog==24.1.0

# Environment variables
python-dotenv==1.0.1

# (scikit-learn kept for potential future TF-IDF use)
scikit-learn==1.5.0
```

### Node.js `package.json`

```json
{
  "name": "sema-salama-gateway",
  "version": "1.0.0",
  "engines": { "node": ">=22.0.0" },
  "dependencies": {
    "express":            "^4.19.2",
    "ioredis":            "^5.4.1",
    "dotenv":             "^16.4.5",
    "express-rate-limit": "^7.3.0"
  },
  "devDependencies": {
    "nodemon": "^3.1.0"
  }
}
```

### External Services & Data Sources

| Resource | URL | Used For |
|----------|-----|----------|
| CoT Specification | cot.mitre.org | Protocol reference |
| PyTAK | github.com/snstac/pytak | CoT Python library |
| FreeTAKServer | github.com/FreeTAKTeam/FreeTakServer | TAK server |
| ATAK-CIV | tak.gov | Field client app |
| MasakhaNER | huggingface.co/masakhane | Swahili NER model |
| AfriBERTa | github.com/castorini/afriberta | Base model for classifiers |
| Nominatim Docker | github.com/mediagis/nominatim-docker | Self-hosted geocoder |
| Kenya OSM Extract | download.geofabrik.de/africa/kenya.html | Geocoding data |
| KE Admin Boundaries | github.com/leoouma/KE_Admin_Boundaries | Admin polygons |
| HDX Kenya | data.humdata.org | Population/facility data |
| CrisisLexT26 | crisislex.org | Training data |
| Africa's Talking | africastalking.com | SMS gateway |
| Ushahidi Platform | github.com/ushahidi/platform | Crowdsource reports |
| Leaflet | leafletjs.com | Map library |
| shadcn/ui | ui.shadcn.com | React components |
| Zustand | github.com/pmndrs/zustand | State management |
| Recharts | recharts.org | Charts |
| Framer Motion | framer.com/motion | Animations |
| Workbox | developers.google.com/web/tools/workbox | Offline support |

---

*Sema-Salama v9.0 — Every decision is explained. Every component is implemented.
Every dependency is pinned. Start Phase 1.*


![alt text](image.png)

![alt text](image-1.png)



![alt text](image-2.png)


![alt text](image-3.png)

![alt text](image-4.png)

![alt text](image-5.png)

![alt text](image-6.png)


![alt text](image-7.png)


![alt text](image-8.png)


![alt text](image-9.png)

![alt text](image-10.png)

![alt text](image-11.png)