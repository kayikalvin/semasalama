# Sema-Salama Project Overview

## Purpose

Sema-Salama is an end-to-end crisis intelligence MVP for East Africa. It converts
unstructured emergency reports from SMS, public web submissions, Ushahidi, and social
channels into geolocated, deduplicated incidents that can be viewed on a live web
dashboard and sent to ATAK-compatible tactical systems.

The project is optimized for Kenya, with the local data and language components needed
for Swahili/Sheng disaster reports and Kenyan place names. The architecture is intended
to be reusable in other regions, but the included models, gazetteer, seeds, and deployment
assumptions are Kenya-first.

## The operational problem

During floods and other emergencies, responders receive many overlapping reports that are:

- Written in informal or mixed-language text.
- Ambiguous about the exact location.
- Repeated by multiple witnesses.
- Too slow to normalize, combine, and route manually.
- Not directly compatible with the mapping tools used by response teams.

Sema-Salama is the ingestion, interpretation, routing, and operator-facing layer between
those reports and response organizations.

## Intended outcome

The target user journey is:

1. A person sends or submits an emergency report.
2. The report is durably queued.
3. A worker identifies disaster type, urgency, and location.
4. The location is geocoded and converted to a PostGIS point.
5. Similar nearby reports are grouped into one incident.
6. A new incident is sent to an ATAK/FreeTAKServer destination.
7. Relevant responders receive an SMS.
8. Operators see the incident immediately on the web dashboard.

The primary design goal is to reduce incident triage latency. The repository describes a
target of sub-five-minute end-to-end handling and includes approximately 15-second live
delivery behavior, but these timings should be measured against an actual pilot rather
than treated as guaranteed SLA values.

## Repository map

| Project area | Responsibility |
|---|---|
| `backend/` | Express ingestion gateway, REST API, Socket.IO fan-out, validation, rate limits, authentication, metrics, health, and Swagger |
| `ml_core/` | Redis consumer worker, text/NLP processing, geocoding, deduplication, CoT generation, and responder SMS alerts |
| `db/` | PostgreSQL/PostGIS schema and seed data |
| `frontend/` | React tactical map, incident operations, public report form, responder management, analytics, and dead-letter administration |
| `docker-compose.yml` | Local orchestration for PostGIS, Redis, gateway, ML worker, Nominatim, FreeTAKServer, and nginx |
| `infra/terraform/` | Initial Azure infrastructure scaffold |
| `GRANT_SUMMARY.md` | Funding and social-impact narrative |
| `improvements.md` | Prioritized product, ML, operations, and UX roadmap |

## Runtime components

```text
SMS / Ushahidi / X / Web report
             |
             v
      Express gateway
             |
             v
      Redis Streams
             |
             v
        ML worker
     /      |      \
    v       v       v
PostGIS   CoT XML   SMS
    |         |       |
    v         v       v
REST API  FreeTAK  Africa's Talking
    |
    v
React dashboard + Socket.IO
```

### Ingestion gateway

The gateway is an Express process in `backend/server.js`. It owns external webhooks,
public reports, REST reads and commands, responder administration, health and metrics,
Swagger, and live incident fan-out.

It writes submitted reports to the `emergency:feed` Redis Stream. Read and write operations
are separated: ingestion does not synchronously write through the ML/database path.

### Redis Streams

Redis is used as the durable async boundary.

- `emergency:feed`: inbound reports.
- `emergency:feed:dead`: messages that exhausted retry attempts.
- `incident:notifications`: confirmed incidents for dashboard fan-out.
- `feedback:train`: resolved incident feedback intended for future training.

Consumer groups and acknowledgements allow multiple workers to share the workload.
`XAUTOCLAIM` is used to recover work left by stopped workers.

### ML worker

The Python worker processes messages in batches. Its responsibilities are:

- Normalize Sheng terms through a bundled dictionary.
- Detect language.
- Extract place names.
- Classify disaster type and urgency.
- Geocode the selected location.
- Merge reports into incident groups.
- Persist raw and tactical incident records.
- Emit CoT XML for new groups.
- Alert responders inside matching coverage polygons.
- Publish live incident notifications.

The worker supports two NLP modes:

- **Model mode:** loads local NER and zero-shot model directories.
- **Fallback mode:** uses language heuristics and a common-town list when models are
  missing or `USE_DUMMY_NLP=true`.

The repository does not include downloaded model weights. The deployment therefore needs
local model files under `models/ner` and `models/zero_shot`, or it should run deliberately
in fallback mode.

### Geocoding and deduplication

Geocoding tries self-hosted Nominatim, Photon, and the local PostGIS gazetteer. It has
rate limiting, caching, and a geocoder fallback chain.

Deduplication uses:

- A geohash advisory transaction lock.
- A 500-metre spatial distance.
- A 30-minute activity window.
- Text similarity above 0.7.

This makes concurrent processing safer and prevents exact or near-exact nearby reports
from immediately becoming duplicate new incidents.

### Tactical interoperability

Each new incident group can produce CoT XML for FreeTAKServer. Disaster types map to
ATAK-compatible CoT type prefixes, and the transmission is audited in PostGIS.

The live web dashboard is a separate output path and does not replace the tactical output.

### Data store

PostGIS stores:

- Raw report data.
- Incident groups and centroids.
- Tactical incident records.
- Geocoded point coordinates.
- Disaster and urgency classifications.
- CoT delivery records.
- Responder organizations and coverage polygons.
- Local Kenya place-name gazetteer entries.

Resolved status is operator-managed and exposed through the REST API.

### Responder routing

Responder records include organization details, notification preferences, active status,
and an optional polygon. SMS alerts are sent only to active responders whose coverage
polygon contains the incident location.

### Web dashboard

The React/Vite frontend provides:

- Live Leaflet map.
- Urgency-coded markers.
- Marker clustering and heat visualization.
- Search and filters.
- Incident details and resolution controls.
- Mobile incident bottom sheet.
- Public incident report form.
- Responder management.
- Dead-letter queue administration.
- Analytics for urgency, disaster type, hourly volume, and resolution state.

The frontend uses Zustand for client state and Socket.IO for live incident additions.

## Data flow by report source

| Source | Entry point | Verification |
|---|---|---|
| Africa's Talking SMS | `POST /api/v1/ingest/sms-webhook` | HMAC-SHA256 signature |
| Ushahidi | `POST /api/v1/ingest/ushahidi-webhook` | `x-api-key` header |
| X/Twitter | `POST /api/v1/ingest/twitter-webhook` | No signature implemented |
| Public web form | `POST /api/v1/ingest/report` | Zod body validation and rate limiting |
| Test harness | `POST /api/test/ingest` | Zod body validation and test rate limiting |

The source types accepted in the database are `SMS`, `X`, `USHAHIDI`, `RADIO`, `WEB`,
and `TEST`. The public report gateway currently labels its queued source as
`PUBLIC_REPORT`, so source normalization should be added or the database check should be
updated before treating public reports as production-ready.

## API groups

- **Ingest:** SMS, Ushahidi, X, public report, test.
- **Incidents:** list/detail/resolution.
- **Analytics:** urgency, disaster type, time series, and totals.
- **Responders:** public reads and bearer-authenticated CRUD.
- **Admin:** dead-letter queue operations.
- **Operations:** health, Prometheus metrics, and Swagger documentation.
- **Live:** Socket.IO `incident:new` events.

The API is documented interactively at `/api/docs`.

## Deployment model

### Docker Compose

The provided Compose file is the complete local/single-host environment. It runs:

- PostGIS and PostgreSQL.
- Redis with append-only persistence.
- Express gateway.
- Python ML worker.
- Local Nominatim.
- FreeTAKServer.
- nginx/static frontend.

Before deployment, create `.env` values for database credentials, Redis credentials,
Africa's Talking credentials, webhook keys, admin token, and geocoder settings.

The Nominatim image requires a local Kenya PBF extract at
`nominatim-data/kenya-260705.osm.pbf`.

### Azure

`infra/terraform/` is an infrastructure starting point for Azure Container Apps,
PostgreSQL Flexible Server, and Redis Cache. It is not a complete production deployment:
networking, secrets, TLS, model storage, observability, Nominatim, TAK integration, and
scaling policies still require deployment-specific work.

## Current maturity

The repository demonstrates a working MVP pipeline and includes Docker orchestration,
REST APIs, live dashboard updates, basic tests, database schema, and infrastructure
scaffolding.

It should be described as **prototype/MVP**, not as a production-certified emergency
dispatch system. Before operational use, the following need explicit validation:

- Real NLP model quality and model availability.
- Public report source normalization.
- X webhook signature verification.
- Latency and reliability under a pilot load.
- SMS/provider failover and cost controls.
- Authentication scope for incident resolution.
- End-to-end security review.
- Database backup and disaster recovery.
- TAK delivery confirmation and retry behavior.
- Privacy, consent, retention, and audit requirements.
- False-positive and false-negative risk in emergency classification.

## Roadmap priorities

The repository's own improvement plan identifies:

1. Health and operations visibility.
2. Stronger input and error handling.
3. HMAC verification for every supported webhook.
4. PWA/offline behavior and audio alerts.
5. Pagination and loading states.
6. Adaptive location and language models.
7. Verified-incident feedback and model retraining.
8. Production Docker profiles and deployment hardening.
9. RBAC, audit logging, TLS, and penetration testing.

The ML roadmap should not assume that an initial model or gazetteer is sufficient:
accuracy must be measured using region-specific reports and verified by Kenyan responders
and native-language reviewers.

## Run and test

```bash
# Full local stack
docker compose up --build

# Gateway tests
cd backend
npm test

# Frontend tests
cd frontend
npm test

# Frontend production bundle
npm run build
```

The gateway currently exposes the container on host port `5001`, nginx exposes the web
application on port `80`, and the ML worker exposes Docker health checking on port `8080`.
