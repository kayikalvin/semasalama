# Sema-Salama — Project Summary for Grant Funding

**Project name:** Sema-Salama ("Call for Safety")
**Type:** Open-source crisis intelligence platform for disaster response
**Region:** East Africa (Kenya first, regionally scalable)
**Stage:** Working MVP — full pipeline deployed end-to-end, ready for pilot
**Licensing:** MIT (code) — freely adoptable by any responding agency

---

## 1. The Problem

When disaster strikes in East Africa — Tana River flooding, Nairobi flash floods, Nyando
floodplain crises — response agencies (Kenya Red Cross, National Disaster Management Unit,
county emergency teams) are simultaneously **overwhelmed and information-starved**.

The raw signals exist: thousands of SMS messages, social media posts, and community
reports pour in during a flood. But they are:

- **Unstructured** — natural language, not machine-readable
- **Multilingual** — mixed English, Swahili, and Sheng (Kenyan urban slang)
- **Redundant** — the same bridge collapse reported 50 times
- **Geographically imprecise** — "near Mzee Ochieng's shop" instead of GPS coordinates
- **Incompatible** — no channel speaks directly to first-responder tools

**The result:** dispatch latency is 2–4 hours from distress signal to deployed unit.
People die in that gap.

---

## 2. The Solution

Sema-Salama ingests noisy multilingual crisis messages, processes them through a purpose-built
NLP pipeline, resolves informal locations to GPS coordinates, deduplicates reports of the
same event, and outputs **one standardised Cursor on Target (CoT) message per confirmed
incident** — pushed live to ATAK tactical maps (the tool already used by civilian and
military first responders worldwide) and to a real-time web dashboard.

**Target:** sub-5-minute end-to-end latency from message ingestion to responder dispatch.

**How it works today (one end-to-end path):**
1. A community member sends an SMS in Swahili or Sheng.
2. The system verifies it, classifies disaster type and urgency with fine-tuned
   African-language models (AfriBERTa, MasakhaNER), extracts locations, and geocodes
   them — including informal landmarks absent from OpenStreetMap.
3. Duplicate reports are clustered into a single incident group.
4. A red marker appears on responder ATAK maps and the web dashboard within ~15 seconds.
5. SMS alerts reach the right organisations based on their operational coverage areas.

---

## 3. Technical Innovation

1. **Multilingual NLP purpose-built for East Africa** — fine-tuned AfriBERTa and
   MasakhaNER for Swahili/Sheng disaster text, plus a community-grown Sheng dictionary
   (266+ terms) covering informal crisis vocabulary.

2. **Informal-location geocoding** — a local gazetteer of 369+ Kenyan landmarks with
   fuzzy trigram matching catches locations (markets, bridges, estates) that global
   geocoders cannot resolve.

3. **Zero-loss message durability** — Redis Streams with consumer groups, auto-reclaim,
   and a dead-letter queue guarantee no distress signal is ever silently dropped.

4. **Race-condition-free deduplication** — transactional advisory locks keyed on geohashes
   ensure 50 reports of one flood become one map marker, not 50.

5. **Full tactical interoperability** — native Cursor on Target (CoT) XML output works
   with ATAK/WinTAK/FreeTAKServer with zero translation layer.

6. **Privacy-preserving and sovereign** — fully self-hosted (Nominatim geocoding, OSM
   tiles); incident data never leaves the operator's own infrastructure.

---

## 4. What Already Exists (Built & Working)

- **Working end-to-end pipeline** running in Docker Compose: ingestion gateway → Redis
  Streams broker → Python ML worker → PostGIS → CoT emitter → React dashboard.
- **Real-time web dashboard** with live Socket.IO updates, urgency-coded markers,
  heatmaps, incident clustering, search, filters, and a mobile-responsive UI.
- **Public incident reporting form** (SMS-style, geo-enabled) for community reporting.
- **Responder management** — register organisations, define operational coverage areas,
  toggle active status.
- **SMS alerting integration** (Africa's Talking) with HMAC-verified webhooks.
- **Admin tooling** — dead-letter queue inspection, analytics dashboard, Swagger API docs,
  Prometheus metrics, backup scripts, health checks.
- **Automated test suites** (backend + frontend).
- **Terraform infrastructure-as-code** scaffold for Azure deployment.
- **TAK ecosystem integration** via FreeTAKServer with live CoT emission.

---

## 5. Target Beneficiaries

| Beneficiary | How they benefit |
|---|---|
| **Kenya Red Cross & NDMU** | Real-time incident feed on the tactical tools they already use |
| **County emergency teams** | Sub-5-minute dispatch targeting vs. 2–4 hour manual process |
| **Community members** | Their SMS in Swahili/Sheng is understood and acted upon |
| **Vulnerable populations** (flood-prone Tana River, Nyando, informal settlements) | Faster rescue — directly reduces flood mortality |
| **Humanitarian data community** | Open-source multilingual models + gazetteer contribute to the field |

---

## 6. Alignment with Sustainable Development Goals

- **SDG 1 (No Poverty)** — disasters push vulnerable households into poverty; faster
  response reduces loss of life and livelihoods.
- **SDG 3 (Good Health)** — MEDICAL incidents classified and dispatched automatically.
- **SDG 9 (Industry, Innovation)** — builds local AI capability; African-language NLP.
- **SDG 11 (Sustainable Cities & Communities)** — resilient communities, flood-resilient
  urban areas (Nairobi flash floods, informal settlements).
- **SDG 13 (Climate Action)** — early warning and rapid response for climate-driven
  flooding — Kenya's most frequent disaster.
- **SDG 17 (Partnerships)** — interoperable with the global ATAK/TAK responder ecosystem
  and open-source humanitarian tools (Ushahidi, OpenStreetMap).

---

## 7. Why This Is a Strong Grant Investment

- **Deployed, not theoretical** — the pipeline is built and running; funding advances a
  pilot, not a research sketch.
- **Open source** — outcomes are a public good, reusable by every agency, not a
  proprietary deliverable.
- **Low unit cost** — self-hosted, open-source stack (PostGIS, Redis, OSM, open NLP
  models); no per-user licensing fees.
- **Leverages existing responder culture** — outputs to ATAK, which responders already use.
- **African-first technology** — Swahili/Sheng NLP and local gazetteer directly address
  a documented gap in humanitarian technology for the region.
- **Measurable impact** — dispatch latency, incident-to-alert time, deduplication rate,
  and coverage are all directly trackable.

---

## 8. What Funding Would Enable

| Area | Use of funds |
|---|---|
| **Field pilot with a response agency** | Kenya Red Cross or county NDMA pilot; ATAK devices; on-the-ground testing |
| **Training data & model improvement** | 2,000+ labelled Swahili/Sheng crisis examples; model fine-tuning; community verification of gazetteer |
| **SMS & connectivity** | Africa's Talking airtime/SMS costs; multi-region hosting; SMS shortcodes |
| **Security & scale hardening** | Full RBAC, penetration testing, multi-region deployment, audit logging |
| **Community engagement** | Gazetteer expansion, Sheng dictionary growth with native speakers |
| **Sustainability & rollout** | Documentation, training materials, agency onboarding, regional expansion to Tanzania/Uganda |

---

## 9. Suggested Funding Sources

- **Humanitarian technology / innovation**: GSMA Innovation Fund for Humanitarian
  Challenges, H2H Network, Grand Challenges (Gates Foundation), Innovation for
  Climate Adaptation
- **Disaster preparedness**: USAID Bureau for Humanitarian Assistance (BHA), FCDO
  Climate & Humanitarian programmes, World Bank GFDRR, UNDP Accelerator Labs
- **AI for social good / open source**: Mozilla Technology Fund, Lacuna Fund
  (for African-language NLP data), AI4D Africa, Digital Public Goods Alliance (opensource.org
  certification pathway)
- **Climate resilience**: Climate Change Adaptation grants (AFDB, GIZ), Kenya Climate
  Innovation Centre (KCIC)

---

## 10. Key Contact Information

_To be completed with project lead details before submission._

**Project lead:**
**Organisation (if any):**
**Email:**
**GitHub:** https://github.com/kayikalvin/semasalama

---

*Technical deep-dive, architecture, and full database schema available in README.md.*
