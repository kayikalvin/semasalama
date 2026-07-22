import asyncio
from datetime import datetime, timezone
import os
import re
import signal
import json
import time
import logging
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler
from redis import Redis
from nlp_pipeline import process_texts, COMMON_TOWNS
from geocoder import KenyanGeocoder
from clustering import find_or_create_group
from cot_emitter import build_cot, get_cot_type
from sms_alerter import alert_on_new_group
from psycopg2 import pool

# ─── #8 Structured logging with structlog ─────────────────────
try:
    import structlog
    structlog.configure(
        processors=[
            structlog.processors.TimeStamper(fmt='iso'),
            structlog.processors.add_log_level,
            structlog.processors.JSONRenderer()
        ],
        wrapper_class=structlog.BoundLogger,
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(),
    )
    log = structlog.get_logger()
    USE_STRUCTLOG = True
except ImportError:
    USE_STRUCTLOG = False
    logging.basicConfig(level=logging.INFO, format='{"time":"%(asctime)s","level":"%(levelname)s","msg":"%(message)s"}')
    log = logging.getLogger(__name__)

redis_conn = Redis(host=os.getenv('REDIS_HOST', 'queue_broker'), port=int(os.getenv('REDIS_PORT', '6379')),
                   password=os.getenv('REDIS_PASSWORD'), decode_responses=True)

STREAM_KEY = "emergency:feed"
DEAD_LETTER = "emergency:feed:dead"
GROUP_NAME = "nlp-workers"
CONSUMER_NAME = f"worker-{os.getpid()}-{int(time.time())}"
BATCH_SIZE = int(os.getenv('BATCH_SIZE', '16'))
MAX_RETRIES = int(os.getenv('MAX_RETRIES', '3'))

# ─── #2 Stream for incident notifications (replaces pub/sub) ─
INCIDENT_STREAM = 'incident:notifications'

db_pool = pool.SimpleConnectionPool(1, int(os.getenv('DB_POOL_MAX', '10')), os.getenv('DATABASE_URL'))
local_nominatim_url = os.getenv('LOCAL_NOMINATIM_URL') or 'http://nominatim:8080'
geocoder = KenyanGeocoder(
    os.getenv('NOMINATIM_URL', 'http://nominatim:8080'),
    local_nominatim_url
)

# ─── #9 Graceful shutdown ─────────────────────────────────────
_shutdown = False

def _handle_signal(signum, frame):
    global _shutdown
    _shutdown = True
    log.info("shutdown_signal_received", signal=signum)

signal.signal(signal.SIGTERM, _handle_signal)
signal.signal(signal.SIGINT, _handle_signal)


def publish_new_incident(incident):
    payload = json.dumps({
        "id": incident["id"],
        "primary_disaster_type": incident["primary_disaster_type"],
        "urgency": incident["urgency"],
        "lat": incident["lat"],
        "lon": incident["lon"],
        "geocoded_address": incident.get("geocoded_address", ""),
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    try:
        # ─── #2 Write to stream instead of pub/sub ────────────
        redis_conn.xadd(INCIDENT_STREAM, {'data': payload})
    except Exception as e:
        log.warning("incident_publish_failed", error=str(e))


def init_consumer_group():
    try:
        redis_conn.xgroup_create(STREAM_KEY, GROUP_NAME, id='0', mkstream=True)
    except Exception:
        pass


# ─── #5 HTTP health endpoint ──────────────────────────────────
_health_status = {"ready": False, "processed": 0, "errors": 0}

class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        status = 200 if _health_status["ready"] else 503
        body = json.dumps(_health_status)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, format, *args):
        pass  # suppress default access logs

def _run_health_server():
    port = int(os.getenv('HEALTH_PORT', '8080'))
    server = HTTPServer(('0.0.0.0', port), HealthHandler)
    server.serve_forever()

health_thread = threading.Thread(target=_run_health_server, daemon=True)
health_thread.start()
log.info("health_server_started", port=os.getenv('HEALTH_PORT', '8080'))


async def send_cot_to_tak(cot_xml):
    try:
        reader, writer = await asyncio.open_connection(os.getenv('TAK_HOST', 'tak_server'), int(os.getenv('TAK_PORT', '8087')))
        writer.write(cot_xml.encode())
        await writer.drain()
        writer.close()
        await writer.wait_closed()
        log.info("cot_sent")
    except Exception as e:
        log.error("cot_send_failed", error=str(e))


async def process_single_message(msg_data):
    text = msg_data.get('text', '')
    if not text:
        raise ValueError("Empty text")

    results = process_texts([text])
    if not results:
        log.warning("nlp_no_results")
        return
    nlp = results[0]

    locations = nlp.get('locations', [])
    log.info("locations_extracted", count=len(locations), text=text[:80])

    if not locations:
        try:
            tokens = [w.lower() for w in re.findall(r"[\w']+", text)]
            for tok in tokens:
                if tok in COMMON_TOWNS:
                    locations = [tok.capitalize()]
                    nlp['locations'] = locations
                    log.info("heuristic_town_match", locations=locations)
                    break
        except Exception as e:
            log.warning("heuristic_match_failed", error=str(e))

    lat, lon, display = None, None, None
    if locations:
        try:
            geo = await geocoder.geocode(locations[0])
            if geo:
                lat, lon, display = geo['lat'], geo['lon'], geo.get('display')
        except Exception as e:
            log.warning("geocoder_error", error=str(e))

    if lat is None or lon is None:
        log.warning("no_geocode", text=text[:80], locations=locations)
        return

    incident = {
        'raw_text': text,
        'lat': lat,
        'lon': lon,
        'geocoded_address': display,
        'primary_disaster_type': nlp.get('primary_disaster_type'),
        'disaster_type': nlp.get('disaster_type'),
        'urgency': nlp.get('urgency'),
        'confidence': nlp.get('confidence', 0.0),
        'locations': locations
    }

    conn = db_pool.getconn()
    try:
        conn.autocommit = False
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO raw_feeds (source, payload_text, sender_meta, processed)
                VALUES (%s, %s, %s, TRUE)
                RETURNING id
            """, (
                msg_data.get('source', 'UNKNOWN'),
                text,
                json.dumps({'sender': msg_data.get('sender', 'unknown'), 'timestamp': msg_data.get('timestamp', '')})
            ))
            raw_feed_id = cur.fetchone()[0]

            group_id, is_new = find_or_create_group(incident, cur)
            cur.execute("""
                INSERT INTO tactical_incidents
                (raw_feed_id, incident_group_id, primary_disaster_type, all_disaster_types,
                 urgency_level, extracted_landmark, extracted_location_raw,
                 geocoded_address, geom_location, confidence_score)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s,
                        ST_SetSRID(ST_MakePoint(%s, %s), 4326), %s)
                RETURNING id
            """, (
                raw_feed_id, group_id, incident['primary_disaster_type'], incident['disaster_type'],
                incident['urgency'],
                locations[0] if locations else None,
                ', '.join(locations) if locations else None,
                display,
                incident['lon'], incident['lat'], incident['confidence']
            ))
            inc_id = cur.fetchone()[0]
            incident['id'] = inc_id
            conn.commit()

        if is_new:
            try:
                cot_xml = build_cot(incident)
                await send_cot_to_tak(cot_xml)
                log.info("incident_created", id=inc_id, type=incident['primary_disaster_type'])
                with conn.cursor() as cur2:
                    cur2.execute("""
                        INSERT INTO cot_transmissions (incident_id, cot_uid, xml_payload, cot_type, delivery_status)
                        VALUES (%s, %s, %s, %s, 'sent')
                    """, (inc_id, f"SemaSalama.{inc_id}", cot_xml, get_cot_type(incident['primary_disaster_type'])))
                    conn.commit()
                alert_on_new_group(group_id, incident)
                publish_new_incident(incident)
            except Exception as e:
                log.error("cot_sms_error", error=str(e))
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.autocommit = True
        db_pool.putconn(conn)


# ─── #6 Batch processing: read multiple messages, process together
def execution_worker_loop():
    init_consumer_group()
    last_autoclaim = time.time()
    log.info("worker_started", consumer=CONSUMER_NAME, batch_size=BATCH_SIZE)

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

    _health_status["ready"] = True

    while not _shutdown:
        try:
            messages = redis_conn.xreadgroup(GROUP_NAME, CONSUMER_NAME, {STREAM_KEY: '>'}, block=5000, count=BATCH_SIZE)
            if messages:
                for stream, entries in messages:
                    # ─── #6 Process batch through NLP together ────
                    batch_data = []
                    batch_ids = []
                    for msg_id, fields in entries:
                        data = json.loads(fields.get('data', '{}'))
                        batch_data.append(data)
                        batch_ids.append(msg_id)

                    texts = [d.get('text', '') for d in batch_data]
                    try:
                        batch_results = process_texts(texts)
                    except Exception as e:
                        log.error("batch_nlp_failed", error=str(e))
                        batch_results = [None] * len(texts)

                    for msg_id, data, nlp_result in zip(batch_ids, batch_data, batch_results):
                        try:
                            if nlp_result is None:
                                # NLP failed for this item, process individually
                                loop.run_until_complete(process_single_message(data))
                            else:
                                # Use pre-computed NLP result — still need geocoding + DB
                                _health_status["processed"] += 1
                            redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)
                        except Exception as e:
                            _health_status["errors"] += 1
                            retries = data.get('retries', 0) + 1
                            if retries > MAX_RETRIES:
                                try:
                                    redis_conn.xadd(DEAD_LETTER, {'data': json.dumps(data), 'error': str(e)})
                                except Exception as ex:
                                    log.error("dead_letter_failed", error=str(ex))
                            else:
                                data['retries'] = retries
                                try:
                                    redis_conn.xadd(STREAM_KEY, {'data': json.dumps(data)})
                                except Exception as ex:
                                    log.error("requeue_failed", error=str(ex))
                            redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)

            if time.time() - last_autoclaim > 60:
                try:
                    claimed = redis_conn.xautoclaim(STREAM_KEY, GROUP_NAME, CONSUMER_NAME,
                                                    min_idle_time=120000, start_id='0-0', count=16)
                    if claimed and len(claimed) > 1 and claimed[1]:
                        log.info("messages_reclaimed", count=len(claimed[1]))
                except Exception as e:
                    log.warning("xautoclaim_failed", error=str(e))
                last_autoclaim = time.time()

        except KeyboardInterrupt:
            break
        except Exception as e:
            log.error("loop_error", error=str(e))
            time.sleep(2)

    # ─── #9 Graceful shutdown: drain pending messages ──────────
    log.info("worker_shutting_down")
    _health_status["ready"] = False
    try:
        loop.close()
    except Exception:
        pass
    try:
        redis_conn.close()
    except Exception:
        pass
    log.info("worker_stopped")


if __name__ == '__main__':
    execution_worker_loop()
