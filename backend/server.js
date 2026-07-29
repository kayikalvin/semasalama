'use strict';
require('dotenv').config();

const express = require('express');
const http = require('http');
const crypto = require('crypto');
const Redis = require('ioredis');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const { z } = require('zod');
const { Server } = require('socket.io');
const { Pool } = require('pg');
const swaggerDoc = require('./swagger.json');
const promClient = require('prom-client');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CORS_ORIGIN || '*' } });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined'));

// ─── #1 Singleton DB pool ────────────────────────────────────
const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

// ─── Redis ───────────────────────────────────────────────────
const redis = new Redis({
  host: process.env.REDIS_HOST || 'queue_broker',
  port: 6379,
  password: process.env.REDIS_PASSWORD,
  maxRetriesPerRequest: null,
  enableOfflineQueue: true
});

// ─── #2 Redis Streams for incident events ─────────────────────
const INCIDENT_STREAM = 'incident:notifications';
const INC_GROUP = 'gateway-readers';
const INC_CONSUMER = `gateway-${process.pid}`;

async function initIncidentStream() {
  try {
    await redis.xgroup_create(INCIDENT_STREAM, INC_GROUP, '0', { mkstream: true });
  } catch (e) { /* group exists */ }
}

function startIncidentListener() {
  initIncidentStream().then(() => {
    const poll = async () => {
      try {
        const msgs = await redis.xreadgroup('GROUP', INC_GROUP, INC_CONSUMER,
          { [INCIDENT_STREAM]: '>' }, 10, 1000);
        if (msgs) {
          for (const [, entries] of msgs) {
            for (const [id, fields] of entries) {
              try {
                const incident = JSON.parse(fields.data);
                io.emit('incident:new', incident);
              } catch (e) { /* skip bad messages */ }
              await redis.xack(INCIDENT_STREAM, INC_GROUP, id);
            }
          }
        }
      } catch (e) { /* stream not ready yet */ }
      setTimeout(poll, 200);
    };
    poll();
    console.log('Incident stream listener started');
  });
}
startIncidentListener();

// ─── Rate limiters ───────────────────────────────────────────
const ingestLimiter = rateLimit({
  windowMs: 1000,
  max: 10,
  message: { status: 'error', message: 'Rate limit exceeded' },
  standardHeaders: true, legacyHeaders: false,
});

const testLimiter = rateLimit({
  windowMs: 60000,
  max: 20,
  message: { status: 'error', message: 'Test rate limit exceeded (20/min)' },
  standardHeaders: true, legacyHeaders: false,
});

const adminLimiter = rateLimit({
  windowMs: 60000,
  max: 60,
  message: { status: 'error', message: 'Admin rate limit exceeded' },
  standardHeaders: true, legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 60000,
  max: 120,
  message: { status: 'error', message: 'API rate limit exceeded (120/min)' },
  standardHeaders: true, legacyHeaders: false,
});

// ─── Zod validation schemas ──────────────────────────────────
const TestIngestSchema = z.object({
  text: z.string().min(1, 'Missing text'),
  sender: z.string().optional().default('unknown'),
  source: z.string().optional().default('TEST'),
});

const ResolveSchema = z.object({
  resolved: z.boolean().optional(),
  resolved_by: z.string().optional().default('operator'),
});

const ResponderCreateSchema = z.object({
  organization: z.string().min(1, 'Missing organization'),
  contact_info: z.record(z.unknown()).optional().default({}),
  notification_prefs: z.record(z.unknown()).optional().default({ sms: true, email: false }),
  operational_bounds: z.unknown().optional(),
});

const ResponderUpdateSchema = z.object({
  organization: z.string().optional(),
  contact_info: z.record(z.unknown()).optional(),
  notification_prefs: z.record(z.unknown()).optional(),
  active: z.boolean().optional(),
  operational_bounds: z.unknown().optional(),
}).refine(d => Object.keys(d).length > 0, { message: 'No fields to update' });

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: 'Validation failed', details: result.error.flatten().fieldErrors });
    }
    req.body = result.data;
    next();
  };
}

// ─── #4 Auth middleware for admin routes ──────────────────────
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'semasalama-admin-token-change-me';

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  const token = authHeader.slice(7);
  if (!crypto.timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_TOKEN))) {
    return res.status(403).json({ error: 'Invalid admin token' });
  }
  next();
}

function verifyAfricasTalking(req, res, next) {
  const provided = req.headers['x-africastalking-signature'];
  if (!provided) return res.status(401).json({ error: 'Missing signature' });
  const secret = process.env.AT_API_KEY;
  const payload = new URLSearchParams(req.body).toString();
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const providedBuf = Buffer.from(provided, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return res.status(403).json({ error: 'Invalid signature' });
  }
  next();
}

async function enqueue(source, text, sender, timestamp, extra) {
  const payload = JSON.stringify({
    source,
    text,
    sender,
    timestamp: timestamp || new Date().toISOString(),
    retries: 0,
    ...extra,
  });
  await redis.xadd('emergency:feed', '*', 'data', payload);
}

// ─── Ingestion endpoints ─────────────────────────────────────

// Africa's Talking SMS webhook
app.post('/api/v1/ingest/sms-webhook', ingestLimiter, verifyAfricasTalking, async (req, res) => {
  const { from, text, date } = req.body;
  if (!from || !text) return res.status(200).send('ACK');
  try { await enqueue('SMS', text, from, date); } catch(e) { console.error(e); }
  return res.status(200).send('ACK');
});

// Ushahidi webhook
app.post('/api/v1/ingest/ushahidi-webhook', ingestLimiter, async (req, res) => {
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== process.env.USHAHIDI_API_KEY) return res.status(403).json({ error: 'Invalid API key' });
  const { title, content, reporter_id, post_date } = req.body;
  const text = [title, content].filter(Boolean).join('. ');
  if (!text) return res.status(400).json({ error: 'Empty content' });
  try { await enqueue('USHAHIDI', text, String(reporter_id || 'unknown'), post_date); } catch(e) { console.error(e); }
  return res.status(200).json({ status: 'queued' });
});

// Twitter/X webhook (receives filtered stream matches)
app.post('/api/v1/ingest/twitter-webhook', ingestLimiter, async (req, res) => {
  const { text, author_id, created_at, lang, geo } = req.body;
  if (!text) return res.status(400).json({ error: 'Missing text' });
  try {
    await enqueue('X', text, `twitter:${author_id || 'unknown'}`, created_at, { lang, geo });
    res.json({ status: 'queued' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Test ingest endpoint
app.post('/api/test/ingest', testLimiter, validate(TestIngestSchema), async (req, res) => {
  const { text, sender, source } = req.body;
  try {
    await enqueue(source || 'TEST', text, sender || 'unknown');
    res.json({ status: 'queued' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Public incident report endpoint (no auth required)
const ReportSchema = z.object({
  disaster_type: z.enum(['FLOOD', 'FIRE', 'MEDICAL', 'LANDSLIDE', 'STRUCTURE_COLLAPSE', 'OTHER'], { errorMap: () => ({ message: 'Invalid disaster type' }) }),
  description: z.string().min(10, 'Description must be at least 10 characters').max(2000),
  location_name: z.string().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  contact_name: z.string().optional(),
  contact_phone: z.string().optional(),
});

app.post('/api/v1/ingest/report', ingestLimiter, validate(ReportSchema), async (req, res) => {
  const { disaster_type, description, location_name, lat, lon, contact_name, contact_phone } = req.body;
  const text = `${disaster_type}: ${description}${location_name ? ` near ${location_name}` : ''}`;
  const extra = { disaster_type, location_name, lat, lon, contact_name, contact_phone };
  try {
    await enqueue('PUBLIC_REPORT', text, contact_phone || 'anonymous', new Date().toISOString(), extra);
    res.status(201).json({ status: 'queued', message: 'Your report has been submitted. Emergency services have been notified.' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Incident endpoints ──────────────────────────────────────

app.get('/api/incidents', apiLimiter, async (req, res) => {
  try {
    const includeResolved = req.query.include_resolved === 'true';
    const page = Math.max(1, parseInt(req.query._page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query._limit, 10) || 100));
    const offset = (page - 1) * limit;

    const countResult = await db.query(
      `SELECT COUNT(*)::int as total FROM tactical_incidents ${includeResolved ? '' : 'WHERE resolved_status = FALSE'}`
    );
    const total = countResult.rows[0].total;

    const { rows } = await db.query(
      `SELECT id, primary_disaster_type, urgency_level AS urgency,
              geocoded_address, ST_Y(geom_location) AS lat, ST_X(geom_location) AS lon,
              resolved_status, resolved_by, resolved_at, created_at
       FROM tactical_incidents
       ${includeResolved ? '' : 'WHERE resolved_status = FALSE'}
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json({ data: rows, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (e) {
    console.error(e);
    res.json({ data: [], total: 0, page: 1, limit: 100, totalPages: 0 });
  }
});

app.get('/api/incidents/:id', apiLimiter, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, primary_disaster_type, all_disaster_types, urgency_level AS urgency,
              extracted_landmark, extracted_location_raw, geocoded_address,
              ST_Y(geom_location) AS lat, ST_X(geom_location) AS lon,
              confidence_score, admin_level_1, admin_level_2, admin_level_3,
              resolved_status, resolved_by, resolved_at, created_at, updated_at
       FROM tactical_incidents
       WHERE id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Resolve / unresolve an incident
app.patch('/api/incidents/:id/resolve', apiLimiter, validate(ResolveSchema), async (req, res) => {
  try {
    const { resolved, resolved_by } = req.body;
    const { rows } = await db.query(
      `UPDATE tactical_incidents
       SET resolved_status = $1,
           resolved_by = $2,
           resolved_at = CASE WHEN $1 THEN NOW() ELSE NULL END
       WHERE id = $3
       RETURNING id, resolved_status, resolved_by, resolved_at`,
      [resolved !== false, resolved_by || 'operator', req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── Analytics endpoints ─────────────────────────────────────

app.get('/api/analytics/summary', apiLimiter, async (req, res) => {
  try {
    const [byUrgency, byDisaster, overTime, responseStats] = await Promise.all([
      db.query(`SELECT urgency_level, COUNT(*)::int as count FROM tactical_incidents GROUP BY urgency_level`),
      db.query(`SELECT primary_disaster_type, COUNT(*)::int as count FROM tactical_incidents GROUP BY primary_disaster_type ORDER BY count DESC`),
      db.query(`SELECT date_trunc('hour', created_at) as hour, COUNT(*)::int as count FROM tactical_incidents WHERE created_at > NOW() - INTERVAL '24 hours' GROUP BY hour ORDER BY hour`),
      db.query(`SELECT
        COUNT(*)::int as total,
        COUNT(*) FILTER (WHERE resolved_status)::int as resolved,
        COUNT(*) FILTER (WHERE NOT resolved_status)::int as unresolved,
        COUNT(*) FILTER (WHERE urgency_level = 'CRITICAL')::int as critical,
        AVG(confidence_score)::float as avg_confidence
       FROM tactical_incidents`),
    ]);
    res.json({
      by_urgency: byUrgency.rows,
      by_disaster: byDisaster.rows,
      hourly: overTime.rows,
      totals: responseStats.rows[0],
    });
  } catch (e) {
    console.error(e);
    res.json({ by_urgency: [], by_disaster: [], hourly: [], totals: {} });
  }
});

// ─── Responder CRUD ──────────────────────────────────────────

app.get('/api/responders', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, organization, contact_info, notification_prefs, active,
              last_seen, created_at
       FROM responders
       ORDER BY organization`
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.json([]);
  }
});

app.get('/api/responders/:id', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, organization, contact_info, notification_prefs, active,
              ST_AsGeoJSON(operational_bounds) as coverage_area,
              last_seen, created_at
       FROM responders WHERE id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/responders', requireAuth, validate(ResponderCreateSchema), async (req, res) => {
  const { organization, contact_info, notification_prefs, operational_bounds } = req.body;
  try {
    const contactJson = contact_info ? (typeof contact_info === 'string' ? contact_info : JSON.stringify(contact_info)) : '{}';
    const notifJson = notification_prefs ? (typeof notification_prefs === 'string' ? notification_prefs : JSON.stringify(notification_prefs)) : '{"sms":true,"email":false}';
    let query, params;
    if (operational_bounds) {
      query = `INSERT INTO responders (organization, contact_info, notification_prefs, operational_bounds)
               VALUES ($1, $2::jsonb, $3::jsonb, ST_GeomFromGeoJSON($4::jsonb))
               RETURNING id, organization, contact_info, notification_prefs, active, created_at`;
      params = [organization, contactJson, notifJson, JSON.stringify(operational_bounds)];
    } else {
      query = `INSERT INTO responders (organization, contact_info, notification_prefs)
               VALUES ($1, $2::jsonb, $3::jsonb)
               RETURNING id, organization, contact_info, notification_prefs, active, created_at`;
      params = [organization, contactJson, notifJson];
    }
    const { rows } = await db.query(query, params);
    res.status(201).json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/responders/:id', requireAuth, validate(ResponderUpdateSchema), async (req, res) => {
  const { organization, contact_info, notification_prefs, active, operational_bounds } = req.body;
  try {
    const setClauses = [];
    const values = [];
    let idx = 1;

    if (organization !== undefined) { setClauses.push(`organization = $${idx++}`); values.push(organization); }
    if (contact_info !== undefined) { setClauses.push(`contact_info = $${idx++}::jsonb`); values.push(typeof contact_info === 'string' ? contact_info : JSON.stringify(contact_info)); }
    if (notification_prefs !== undefined) { setClauses.push(`notification_prefs = $${idx++}::jsonb`); values.push(typeof notification_prefs === 'string' ? notification_prefs : JSON.stringify(notification_prefs)); }
    if (active !== undefined) { setClauses.push(`active = $${idx++}`); values.push(active); }
    if (operational_bounds !== undefined) { setClauses.push(`operational_bounds = ST_GeomFromGeoJSON($${idx}::jsonb)`); values.push(JSON.stringify(operational_bounds)); idx++; }

    values.push(req.params.id);
    const { rows } = await db.query(
      `UPDATE responders SET ${setClauses.join(', ')} WHERE id = $${idx}
       RETURNING id, organization, contact_info, notification_prefs, active, created_at`,
      values
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/responders/:id', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      'DELETE FROM responders WHERE id = $1 RETURNING id',
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ status: 'deleted' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// ─── Dead letter queue API ───────────────────────────────────
app.get('/api/admin/dead-letter', adminLimiter, requireAuth, async (req, res) => {
  try {
    const entries = await redis.xrange('emergency:feed:dead', '-', '+', 'COUNT', 50);
    const parsed = entries.map(([id, fields]) => ({
      id,
      data: JSON.parse(fields.data || '{}'),
      error: fields.error || '',
    }));
    res.json(parsed);
  } catch (e) {
    console.error(e);
    res.json([]);
  }
});

app.delete('/api/admin/dead-letter/:id', adminLimiter, requireAuth, async (req, res) => {
  try {
    await redis.xdel('emergency:feed:dead', req.params.id);
    res.json({ status: 'deleted' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Health check ────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  const checks = { redis: 'disconnected', database: 'disconnected' };
  try {
    await redis.ping();
    checks.redis = 'connected';
  } catch(e) { checks.redis = 'error'; }
  try {
    await db.query('SELECT 1');
    checks.database = 'connected';
  } catch(e) { checks.database = 'error'; }

  const allOk = Object.values(checks).every(s => s === 'connected');
  res.status(allOk ? 200 : 503).json({
    status: allOk ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
    dead_letter_count: checks.redis === 'connected' ? await redis.xlen('emergency:feed:dead').catch(() => -1) : -1,
    stream_depth: checks.redis === 'connected' ? await redis.xlen('emergency:feed').catch(() => -1) : -1,
  });
});

// Legacy alias
app.get('/health', (req, res) => res.redirect('/api/health'));

// ─── Prometheus metrics ────────────────────────────────────
promClient.collectDefaultMetrics({ prefix: 'semasalama_' });

const httpRequestDuration = new promClient.Histogram({
  name: 'semasalama_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
});

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const route = req.route?.path || req.originalUrl;
    httpRequestDuration.observe(
      { method: req.method, route, status: res.statusCode },
      (Date.now() - start) / 1000
    );
  });
  next();
});

app.get('/api/metrics', async (req, res) => {
  res.set('Content-Type', promClient.register.contentType);
  res.end(await promClient.register.metrics());
});

// ─── API docs (Swagger) ─────────────────────────────────────
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc, {
  customCss: '.swagger-ui .topbar { display: none } .swagger-ui { background: #030712 }',
  customSiteTitle: 'Sema-Salama API Docs',
}));

// ─── Centralized error handler ──────────────────────────────
app.use((err, req, res, _next) => {
  console.error(`[ERROR] ${req.method} ${req.originalUrl} — ${err.message}`);
  res.status(err.status || 500).json({
    error: err.expose ? err.message : 'Internal server error',
    ...(process.env.NODE_ENV !== 'production' && { detail: err.stack }),
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));
