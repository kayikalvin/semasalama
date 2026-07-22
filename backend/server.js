'use strict';
require('dotenv').config();

const express = require('express');
const http = require('http');
const crypto = require('crypto');
const Redis = require('ioredis');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const redis = new Redis({
  host: process.env.REDIS_HOST || 'queue_broker',
  port: 6379,
  password: process.env.REDIS_PASSWORD,
  maxRetriesPerRequest: null,
  enableOfflineQueue: true
});

// Redis subscriber for incident events
const subscriber = redis.duplicate();
subscriber.subscribe('incident:new', (err, count) => {
  if (err) console.error('Failed to subscribe:', err);
  else console.log(`Subscribed to incident:new (count: ${count})`);
});

subscriber.on('message', (channel, message) => {
  if (channel === 'incident:new') {
    try {
      const incident = JSON.parse(message);
      io.emit('incident:new', incident);
    } catch (e) {
      console.error('Invalid incident message:', e);
    }
  }
});

const ingestLimiter = rateLimit({
  windowMs: 1000,
  max: 10,
  message: { status: 'error', message: 'Rate limit exceeded' }
});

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

async function enqueue(source, text, sender, timestamp) {
  const payload = JSON.stringify({
    source,
    text,
    sender,
    timestamp: timestamp || new Date().toISOString(),
    retries: 0
  });
  await redis.xadd('emergency:feed', '*', 'data', payload);
}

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

// Test ingest endpoint (under /api for Nginx)
app.post('/api/test/ingest', async (req, res) => {
  const { text, sender, source } = req.body;
  if (!text) return res.status(400).json({ error: 'Missing text' });
  try {
    await enqueue(source || 'TEST', text, sender || 'unknown');
    res.json({ status: 'queued' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Real incidents API
app.get('/api/incidents', async (req, res) => {
  try {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const { rows } = await pool.query(
      `SELECT id, primary_disaster_type, urgency_level AS urgency,
              geocoded_address, ST_Y(geom_location) AS lat, ST_X(geom_location) AS lon,
              created_at
       FROM tactical_incidents
       WHERE resolved_status = FALSE
       ORDER BY created_at DESC
       LIMIT 50`
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.json([]);
  }
});

// Incident detail API
app.get('/api/incidents/:id', async (req, res) => {
  try {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const { rows } = await pool.query(
      `SELECT id, primary_disaster_type, all_disaster_types, urgency_level AS urgency,
              extracted_landmark, extracted_location_raw, geocoded_address,
              ST_Y(geom_location) AS lat, ST_X(geom_location) AS lon,
              confidence_score, admin_level_1, admin_level_2, admin_level_3,
              resolved_status, created_at, updated_at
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

// Health check
app.get('/health', async (req, res) => {
  let redisStatus = 'disconnected', deadLetterCount = -1, streamDepth = -1;
  try {
    await redis.ping();
    redisStatus = 'connected';
    deadLetterCount = await redis.xlen('emergency:feed:dead');
    streamDepth = await redis.xlen('emergency:feed');
  } catch(e) { console.error(e); }
  res.json({
    status: redisStatus === 'connected' ? 'ok' : 'degraded',
    redis: redisStatus,
    dead_letter_count: deadLetterCount,
    stream_depth: streamDepth
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));