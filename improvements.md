# Sema-Salama Improvements

Prioritized by impact:

---

## UX & Frontend

### Incident Submission Form
- **Why**: Users can only report via API or webhook; no UI for emergency reports
- **What**: "Report Incident" button in header opens a form with:
  - Disaster type selector (FLOOD/FIRE/MEDICAL/LANDSLIDE/STRUCTURE_COLLAPSE/OTHER)
  - Description/notes textarea
  - Location picker (map click or search box)
  - Optional contact info
  - Submitted via POST to `/api/v1/ingest/sms`

### Toast Notifications
- **Why**: No feedback when incidents arrive or actions succeed/fail
- **What**: Toast component (bottom-right) for live incident alerts, resolve confirmations, error messages

### Loading & Skeleton States
- **Why**: Initial data fetch shows blank screen
- **What**: Skeleton loaders for incident list, stat cards, analytics charts, responder list

### Pagination
- **Why**: `/api/incidents` returns 100 max with no pagination controls
- **What**: Add `_page` / `_limit` query params to API, prev/next controls in panel

### PWA Manifest + Service Worker
- **Why**: Not installable on mobile despite being fully responsive
- **What**: Web manifest, service worker for offline fallback, app-like fullscreen

### Audio Alerts for CRITICAL
- **Why**: Operators may miss critical incidents if not watching the screen
- **What**: Short notification sound on CRITICAL incidents via Web Audio API

### Geolocation Button
- **Why**: "Center on my location" helps operators assess nearby incidents
- **What**: Button in map controls that calls `navigator.geolocation.getCurrentPosition`

---

## Backend & API

### Input Validation (Zod)
- **Why**: Raw body goes directly into SQL — fragile despite parameterized queries
- **What**: Zod schemas for all endpoints: incidents, responders, dead-letter, ingest

### Gateway Health Endpoint
- **Why**: ML has `/health` but the gateway doesn't
- **What**: `GET /api/health` returns DB/Redis connection status, uptime

### Ingest Rate Limit Feedback
- **Why**: 429 responses return no Retry-After header
- **What**: Configure express-rate-limit to send Retry-After + proper error body

### Unified Error Response Format
- **Why**: Errors are ad-hoc strings, no consistent shape
- **What**: All errors return `{ error: string, code: string, status: number }`

### Webhook Signature Verification
- **Why**: Twitter/X webhook has no HMAC verification
- **What**: Verify webhook signatures for supported providers

---

## Map

### Marker Clustering
- **Why**: 41+ markers already crowd the map, worse at national zoom
- **What**: `leaflet.markercluster` groups markers by zoom level, auto-splits on zoom-in

### Incident Heatmap Persistence
- **Why**: Heatmap resets every time panel state changes
- **What**: Memoize heatmap layer data with `useMemo`

---

## ML / NLP Models (Eliminate Hardcoded Data)

### Current Problem
The system hardcodes three critical pieces of knowledge:

| Component | What's Hardcoded | Why It's Brittle |
|-----------|-----------------|------------------|
| `sheng_dict.json` | 199 Sheng → English translations | Doesn't generalize to new slang, regional variants, or evolving vocabulary |
| `geocoder.py` gazetteer | 369 Kenyan locations in `local_gazetteer` | Missing thousands of villages, informal settlements, landmarks |
| `nlp_pipeline.py` disaster classifier | Zero-shot candidate labels | Labels are static, don't adapt to regional disaster patterns |

### ML Improvements

#### 1. Replace hardcoded Sheng dict with a fine-tuned Seq2Seq model
- **What**: Train a small T5/Switch Transformer on Sheng→English parallel data
- **Data**: Use the 199 entries as seed + scrape Twitter/X, TikTok comments for code-switched Kenyan text
- **Deployment**: ONNX-optimized model loaded alongside the NER pipeline
- **Benefit**: Generalizes to unseen Sheng words, regional variants (Kiswahili + Sheng + English)

#### 2. Replace gazetteer + ILIKE with vector embeddings
- **What**: Use a sentence-transformer model to embed all known Kenyan locations, store vectors in PostGIS (`vector` extension) or in-memory FAISS index
- **Flow**: User text → NER extracts location entity → embed entity → cosine similarity search → nearest known location
- **Benefit**: Handles typos, partial names, phonetic spellings ("Kanyakwar" → "Kanyakwar bridge"), informal place names

#### 3. Replace static zero-shot labels with adaptive classification
- **What**: After N incidents are verified/resolved by operators, use those as training data for a lightweight classifier (distilbert or logistic regression over BERT embeddings)
- **Flow**: Verified incidents → extract embeddings + disaster type → train/fine-tune weekly → fall back to zero-shot if confidence < threshold
- **Benefit**: Classifier improves over time in the specific region (e.g., learns that "water entering house" → FLOOD in Kisumu context)

#### 4. Multilingual NER pipeline
- **What**: Replace `langdetect` + separate pipelines with a single multilingual model (e.g., `xlm-roberta-large-ner` or `mbert`)
- **Benefit**: Simultaneously handles English, Swahili, Sheng, code-switched text without explicit language detection

#### 5. Online learning loop
- **What**: When an operator marks an incident as resolved (verifying the type, location, urgency), feed that back to the ML pipeline
- **Flow**: `PATCH /api/incidents/:id/resolve` triggers a lightweight retraining job via Redis queue → model adapter updates incrementally
- **Benefit**: System gets smarter from every operator interaction

### Architectural Change
```
Current:  Rule-based → Static models → Output
Target:   Static models → Verified data → Continuous fine-tuning → Improved models
```

### Effort Estimate

| Improvement | Effort | Impact | Dependencies |
|-------------|--------|--------|--------------|
| Vector embedding for locations | Medium | High | pgvector extension or FAISS |
| Fine-tuned Sheng translation | High | Medium | Parallel corpus (hard to get) |
| Adaptive disaster classifier | Medium-High | High | ~1000 verified incidents |
| Multilingual NER | Low | Medium | Swap model checkpoint |
| Online learning loop | High | Medium | Verified incident pipeline |

---

## Operations

### Docker Compose Profiles
- **Why**: Full stack (Nominatim + FTS) is heavy for local dev
- **What**: Profiles: `full` (prod), `minimal` (dev — no Nominatim, no FTS), `ml` (isolated ML testing)

### Structured Logging to File
- **Why**: `docker logs` loses history on restart
- **What**: Gateway writes JSON logs to volume, rotated hourly

### Health Check Dashboard
- **Why**: No single-pane view of all service statuses
- **What**: `/health` page showing DB/Redis/ML/Nominatim status, model load state, queue depth
