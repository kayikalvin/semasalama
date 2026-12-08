# Prompt — Role-based dashboards for Sema-Salama

> Paste everything below the line into Claude Code (or any coding agent) from the repo root.

---

You are a senior product designer + full-stack engineer. Your job is to design and build
**three role-based dashboards** for **Sema-Salama** — a real-time crisis-intelligence
platform for Kenya — to a standard that could win a design award (Awwwards / Red Dot /
Fast Company Innovation by Design) **while being genuinely usable by an exhausted
responder at 3 a.m. during a flood on a cracked Android phone with 2G signal.**
Beauty that slows someone down in an emergency is a failure.

## 0. Understand the project before you touch anything

Read these first, in order, and summarise back what you learned (one short paragraph per
item) before you write a plan:

1. `README.md` — architecture, pipeline, API surface, worked example
2. `PROJECT_OVERVIEW.md`, `improvements.md`, `GRANT_SUMMARY.md` — mission, roadmap, audience
3. `db/init.sql` — the real data model (`tactical_incidents`, `incident_groups`,
   `raw_feeds`, `responders`, `cot_transmissions`, `local_gazetteer`)
4. `backend/server.js` — every route, `requireAuth`, Socket.IO fan-out, `/api/health`,
   `/api/metrics`, `/api/analytics/summary`
5. `frontend/src/` — `App.jsx`, `store.js` (zustand), `IncidentPanel`, `IncidentDetail`,
   `ClusterLayer`, `AnalyticsDashboard`, `ResponderManager`, `DeadLetterAdmin`,
   `ReportForm`, `BottomSheet`
6. `ml_core/ml_worker.py`, `clustering.py`, `sms_alerter.py` — what an incident actually
   contains and when it is emitted

**What the system is, in one breath:** citizens send SMS / web reports in English,
Swahili or Sheng → Express gateway → Redis Streams → Python ML worker (Sheng
normalisation, NER, zero-shot disaster/urgency classification, Nominatim→Photon→gazetteer
geocoding, geohash dedup within 500 m / 30 min) → PostGIS → CoT XML to ATAK, SMS alerts to
responders whose coverage polygon contains the point, and a live Socket.IO push
(`incident:new`) to the React + Leaflet dashboard.

**Known gaps you must account for (verify each yourself):**

- There are **no user accounts or roles**. The only auth is a single shared
  `ADMIN_TOKEN` bearer checked in `requireAuth`.
- `PATCH /api/incidents/:id/resolve` is **public**; `resolved_by` is a free-text string.
- There is no incident lifecycle beyond resolved/unresolved — no acknowledge, assign,
  en-route, on-scene.
- `responders` are *organisations* (with an `operational_bounds` polygon), not people.
- Analytics are global; nothing is scoped to an organisation's area.
- `/api/incidents` exposes raw data publicly — check what a citizen should and should
  not see (e.g. `sender_meta` phone numbers must never reach the public UI).

Do not invent fields. If a widget needs data that doesn't exist, say so and add it
properly (migration + API + test), or drop the widget.

## 1. The three audiences

### A. Citizen / public user — "Am I safe, and was I heard?"
Context: frightened, possibly in danger, low literacy is possible, low-end phone, metered
data, Swahili-first. Often arrives from an SMS link.

- **Report** — keep/upgrade `ReportForm`: one-thumb flow, big disaster-type tiles with
  icons, "use my location" + tap-on-map fallback, voice-note friendly copy, works offline
  (queue and retry when back online).
- **Report receipt & status** — after submitting, a reference code and a live status
  ("Received → Verified → Responders notified → Resolved"). No login required; status
  looked up by reference code.
- **Nearby alerts** — public, *privacy-safe* view of active incidents near me
  (aggregated/approximate location, no reporter text or contact details), with
  plain-language guidance ("Avoid Kanyakwar bridge — flooding reported 12 min ago").
- **Safety info** — emergency numbers (Kenya Red Cross 1199, 999/112), evacuation
  guidance per disaster type.
- Full **English / Kiswahili** toggle; Sheng-aware copy where natural.

### B. First responder (organisation member) — "What needs me right now, and where?"
Context: in a vehicle or field, gloves, glare or darkness, one hand, intermittent data,
interrupted constantly.

- **Mission queue** scoped to *their organisation's* `operational_bounds`: sorted by
  urgency then age, with live "time since report" counters that escalate visually.
- **Incident lifecycle**: Acknowledge → Assign (to me / teammate) → En route → On scene →
  Resolved, each stamped with user + time (replace free-text `resolved_by`).
- **Tactical map**: existing clusters/heat layer + their coverage polygon, their own
  position, routing hand-off ("Open in Google Maps / OsmAnd"), satellite toggle.
- **Incident detail**: disaster types, urgency, landmark vs geocoded address, confidence
  score shown honestly ("Location confidence: low — verify on arrival"), number of merged
  reports in the group, original report text (translated + original), CoT delivery status.
- **Alerts**: audio + vibration for CRITICAL in their area (respect mute), toast stack.
- **Shift view**: what I handled today, open items to hand over.
- **Glove/night mode**: huge touch targets (≥ 56 px), high-contrast dark theme as default,
  minimal text, red-light-safe palette option.

### C. Superadmin — "Is the system healthy, and is the response working?"
Context: operations centre, large screens, multiple monitors, needs the whole picture and
the levers.

- **Command overview**: national map, live incident ticker, KPIs — active critical,
  mean time-to-acknowledge, mean time-to-resolve, reports-to-incidents dedup ratio,
  incidents per county (`admin_level_1`), unassigned critical > 10 min.
- **Pipeline health** (from `/api/health`, `/api/metrics`, Redis stream depth, ML worker
  `/health`): ingest rate per source (SMS / WEB / USHAHIDI / X), queue lag, dead-letter
  count with drill-in (reuse `DeadLetterAdmin`), geocoder fallback mix
  (Nominatim/Photon/gazetteer), CoT delivery success rate, SMS alert success rate.
- **AI quality**: confidence distribution, low-confidence incidents needing human review,
  manual reclassification (feeds `feedback:train`), current model versions
  (`model_registry.json`).
- **Organisations & people**: responder org CRUD (reuse `ResponderManager`) with a
  polygon drawing tool for coverage areas; user management (invite, role, org,
  deactivate).
- **Gazetteer**: search, add, verify local landmarks; show "unresolved locations" that
  failed geocoding as candidates to add.
- **Audit log**: who did what, when — every lifecycle change, role change, config change.

## 2. Required backend work (do this properly, not as a hack)

1. **Auth & RBAC**: `users` table (id, name, phone, email, password hash via argon2/bcrypt,
   role `SUPERADMIN | RESPONDER`, `responder_id` FK, active, last_login). Citizens stay
   anonymous. Short-lived JWT access token + httpOnly refresh cookie. Middleware
   `requireRole(...)`. Keep `ADMIN_TOKEN` only as a bootstrap path to create the first
   superadmin, then document how to disable it.
2. **Lock down routes**: resolve/lifecycle requires RESPONDER (in-bounds) or SUPERADMIN;
   responder CRUD, dead-letter, users, gazetteer writes require SUPERADMIN. Public
   endpoints return a sanitised projection.
3. **Incident lifecycle**: `incident_events` table (incident_id, status, actor_user_id,
   note, created_at) + `status` / `assigned_to` on `tactical_incidents`. Emit
   `incident:updated` over Socket.IO; use Socket.IO rooms per organisation so responders
   only receive their area.
4. **Public receipt**: return a short reference code from `/api/v1/ingest/report`;
   `GET /api/public/reports/:ref` returns a status only.
5. **Analytics endpoints** scoped by role/org and time range, including time-to-ack and
   time-to-resolve, per-county counts, per-source ingest, CoT/SMS delivery rates.
6. **Audit log** table written by middleware.
7. Migrations must be additive and safe on existing data; update `swagger.json` and
   `backend/tests/api.test.js` (auth, role denial, IDOR — a responder must not act on
   another org's incident).

## 3. Design direction — what "award-winning" means here

- **Concept**: "calm under pressure". A dark tactical base (deep navy/charcoal, not pure
  black) with a strict, *meaningful* colour system: red = CRITICAL, amber = MEDIUM,
  teal/blue = LOW, green = resolved. Colour is never the only signal — pair with icon,
  shape and label (colour-blind safe). Provide a light theme for daylight/outdoor glare.
- **Hierarchy**: one obvious primary action per screen. Numbers that matter are large;
  everything else recedes.
- **Motion with purpose** (framer-motion): new incidents slide in and pulse once; ageing
  unacknowledged criticals breathe slowly; nothing loops forever; honour
  `prefers-reduced-motion`.
- **Signature moments**: a live "pipeline pulse" strip showing a report travelling
  SMS → AI → Map in real time; a county choropleth that warms as incidents rise; a
  dedup visual ("47 reports → 1 incident").
- **Typography**: one variable sans with tabular numerals for counters; Swahili strings
  are ~30 % longer — design for it.
- **Accessibility**: WCAG 2.2 AA minimum, full keyboard navigation, screen-reader labels
  on map markers and charts (provide table alternatives), focus states visible on dark.
- **Performance budget**: first load < 200 KB JS gzipped for the citizen view, usable on
  3G in < 3 s; lazy-load admin modules (pattern already exists in `App.jsx`); PWA with
  offline shell and queued reports.
- **Empty, loading and error states** designed, not defaulted — including "Connection
  lost — showing data from 4 min ago".

## 4. Constraints

- Stack stays as is: React 19, Vite, Tailwind 4, zustand, react-leaflet + markercluster
  + leaflet.heat, recharts, framer-motion, lucide-react, socket.io-client; Express +
  PostGIS on the back end. Justify any new dependency in one sentence.
- Routes: `/` (role-aware landing), `/report`, `/status/:ref`, `/alerts`, `/login`,
  `/responder/*`, `/admin/*`. Don't break the existing map experience or `/report`.
- Split `store.js` into slices (auth, incidents, analytics, admin) rather than growing it.
- Never expose reporter phone numbers or `sender_meta` outside the superadmin view.
- No real credentials in code; seed a demo superadmin and one demo responder per seeded
  org in `db/seed.sql` with clearly fake values.

## 5. How to work

1. **Understand** — deliver the summary from §0 and list any gaps or contradictions you
   found between docs and code.
2. **Plan** — information architecture per role (sitemap), wireframe-level description
   of each key screen, the data each widget reads, and the backend changes. Wait for my
   approval.
3. **Build in vertical slices**, each shippable and tested:
   1. Auth + RBAC + route lockdown + tests
   2. Responder mission queue + lifecycle + scoped Socket.IO rooms
   3. Superadmin command overview + pipeline health
   4. Citizen receipt/status + privacy-safe nearby alerts + i18n
   5. AI-quality, gazetteer, audit log, polish, PWA
4. After each slice: run `npm test` in `backend/` and `frontend/`, `npm run lint`,
   `npm run build`, then run the app and verify the slice in a browser at mobile (375 px)
   and desktop widths, in dark and light themes. Report what you verified and what you
   could not.

Success = a responder can go from "phone buzzes" to "acknowledged, navigating" in
**under 10 seconds and 3 taps**; a superadmin can tell whether the system is healthy in
**one glance**; a citizen knows **they were heard**.
