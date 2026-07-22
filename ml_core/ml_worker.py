import asyncio
from datetime import datetime
import os
import re
import json
import time
import logging
from redis import Redis
from nlp_pipeline import process_texts, COMMON_TOWNS
from geocoder import KenyanGeocoder
from clustering import find_or_create_group
from cot_emitter import build_cot, get_cot_type
from sms_alerter import alert_on_new_group
from psycopg2 import pool

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

redis_conn = Redis(host=os.getenv('REDIS_HOST', 'queue_broker'), port=int(os.getenv('REDIS_PORT', '6379')),
                   password=os.getenv('REDIS_PASSWORD'), decode_responses=True)

STREAM_KEY = "emergency:feed"
DEAD_LETTER = "emergency:feed:dead"
GROUP_NAME = "nlp-workers"
CONSUMER_NAME = f"worker-{os.getpid()}-{int(time.time())}"
BATCH_SIZE = int(os.getenv('BATCH_SIZE', '16'))
MAX_RETRIES = int(os.getenv('MAX_RETRIES', '3'))

db_pool = pool.SimpleConnectionPool(1, int(os.getenv('DB_POOL_MAX', '10')), os.getenv('DATABASE_URL'))
local_nominatim_url = os.getenv('LOCAL_NOMINATIM_URL') or 'http://nominatim:8080'
geocoder = KenyanGeocoder(
    os.getenv('NOMINATIM_URL', 'http://nominatim:8080'),
    local_nominatim_url
)


def publish_new_incident(incident):
    payload = json.dumps({
        "id": incident["id"],
        "primary_disaster_type": incident["primary_disaster_type"],
        "urgency": incident["urgency"],
        "lat": incident["lat"],
        "lon": incident["lon"],
        "geocoded_address": incident.get("geocoded_address", ""),
        "created_at": datetime.utcnow().isoformat() + "Z"
    })
    try:
        redis_conn.publish("incident:new", payload)
    except Exception as e:
        logger.warning(f"Failed to publish incident:new: {e}")


def init_consumer_group():
    try:
        redis_conn.xgroup_create(STREAM_KEY, GROUP_NAME, id='0', mkstream=True)
    except Exception:
        # group probably exists
        pass


async def send_cot_to_tak(cot_xml):
    try:
        reader, writer = await asyncio.open_connection(os.getenv('TAK_HOST', 'tak_server'), int(os.getenv('TAK_PORT', '8087')))
        writer.write(cot_xml.encode())
        await writer.drain()
        writer.close()
        await writer.wait_closed()
        logger.info("CoT sent to TAK server")
    except Exception as e:
        logger.error(f"Failed to send CoT to TAK: {e}")


async def process_single_message(msg_data):
    text = msg_data.get('text', '')
    if not text:
        raise ValueError("Empty text")

    # Run NLP (may be dummy or real)
    results = process_texts([text])
    if not results:
        logger.warning("NLP returned no results")
        return
    nlp = results[0]

    locations = nlp.get('locations', [])
    logger.info(f"Extracted locations for '{text}': {locations}")

    # If NLP returned no locations, apply a short heuristic match for common towns
    if not locations:
        try:
            tokens = [w.lower() for w in re.findall(r"[\w']+", text)]
            for tok in tokens:
                if tok in COMMON_TOWNS:
                    locations = [tok.capitalize()]
                    nlp['locations'] = locations
                    logger.info(f"Heuristic town match in worker: {locations} for text: {text}")
                    break
        except Exception as e:
            logger.warning(f"Worker heuristic town matcher failed: {e}")

    lat, lon, display = None, None, None
    # Try geocoding using Nominatim/local then gazetteer fallback inside KenyanGeocoder
    if locations:
        try:
            geo = await geocoder.geocode(locations[0])
            if geo:
                lat, lon, display = geo['lat'], geo['lon'], geo.get('display')
        except Exception as e:
            logger.warning(f"Geocoder error: {e}")

    if lat is None or lon is None:
        logger.warning(
            f"No geocoding for text: {text} (locations={locations}, primary_url={os.getenv('NOMINATIM_URL')}, local_url={local_nominatim_url})"
        )
        # Do not return here if NLP provided coordinates (rare). If no coords, bail.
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
            # Insert raw feed record first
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
                logger.info(f"CoT XML generated for incident {inc_id}")
                with conn.cursor() as cur2:
                    cur2.execute("""
                        INSERT INTO cot_transmissions (incident_id, cot_uid, xml_payload, cot_type, delivery_status)
                        VALUES (%s, %s, %s, %s, 'sent')
                    """, (inc_id, f"SemaSalama.{inc_id}", cot_xml, get_cot_type(incident['primary_disaster_type'])))
                    conn.commit()
                alert_on_new_group(group_id, incident)
                publish_new_incident(incident)
            except Exception as e:
                logger.error(f"CoT/SMS error: {e}")
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.autocommit = True
        db_pool.putconn(conn)


def execution_worker_loop():
    init_consumer_group()
    last_autoclaim = time.time()
    logger.info(f"Worker {CONSUMER_NAME} started")
    import asyncio as _asyncio
    loop = _asyncio.new_event_loop()
    _asyncio.set_event_loop(loop)

    while True:
        try:
            messages = redis_conn.xreadgroup(GROUP_NAME, CONSUMER_NAME, {STREAM_KEY: '>'}, block=5000, count=BATCH_SIZE)
            if messages:
                for stream, entries in messages:
                    for msg_id, fields in entries:
                        data = json.loads(fields.get('data', '{}'))
                        try:
                            loop.run_until_complete(process_single_message(data))
                            redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)
                        except Exception as e:
                            logger.error(f"Failed {msg_id}: {e}")
                            retries = data.get('retries', 0) + 1
                            if retries > MAX_RETRIES:
                                try:
                                    redis_conn.xadd(DEAD_LETTER, {'data': json.dumps(data), 'error': str(e)})
                                except Exception as ex:
                                    logger.error(f"Failed to add to dead letter: {ex}")
                            else:
                                data['retries'] = retries
                                try:
                                    redis_conn.xadd(STREAM_KEY, {'data': json.dumps(data)})
                                except Exception as ex:
                                    logger.error(f"Failed to requeue message: {ex}")
                            redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)  # always ACK

            if time.time() - last_autoclaim > 60:
                try:
                    claimed = redis_conn.xautoclaim(STREAM_KEY, GROUP_NAME, CONSUMER_NAME,
                                                    min_idle_time=120000, start_id='0-0', count=16)
                    if claimed and len(claimed) > 1 and claimed[1]:
                        logger.info(f"Reclaimed {len(claimed[1])} messages")
                except Exception as e:
                    logger.warning(f"xautoclaim failed: {e}")
                last_autoclaim = time.time()
        except KeyboardInterrupt:
            break
        except Exception as e:
            logger.error(f"Loop error: {e}")
            time.sleep(2)


if __name__ == '__main__':
    execution_worker_loop()