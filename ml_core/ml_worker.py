import asyncio
from datetime import datetime
import os, json, time, logging
from redis import Redis
from nlp_pipeline import process_texts
from geocoder import KenyanGeocoder
from clustering import find_or_create_group
from cot_emitter import build_cot
from sms_alerter import alert_on_new_group
import psycopg2
from psycopg2 import pool

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

redis_conn = Redis(host=os.getenv('REDIS_HOST', 'queue_broker'), port=6379,
                   password=os.getenv('REDIS_PASSWORD'), decode_responses=True)

STREAM_KEY = "emergency:feed"
DEAD_LETTER = "emergency:feed:dead"
GROUP_NAME = "nlp-workers"
CONSUMER_NAME = f"worker-{os.getpid()}-{int(time.time())}"
BATCH_SIZE = 16
MAX_RETRIES = 3

db_pool = pool.SimpleConnectionPool(1, 10, os.getenv('DATABASE_URL'))
geocoder = KenyanGeocoder(
    os.getenv('NOMINATIM_URL', 'http://nominatim:8080'),
    os.getenv('LOCAL_NOMINATIM_URL', 'http://nominatim:8080')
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
    redis_conn.publish("incident:new", payload)


def init_consumer_group():
    try:
        redis_conn.xgroup_create(STREAM_KEY, GROUP_NAME, id='0', mkstream=True)
    except:
        pass


async def send_cot_to_tak(cot_xml):
    try:
        reader, writer = await asyncio.open_connection("tak_server", 8087)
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
    results = process_texts([text])
    nlp = results[0]

    locations = nlp.get('locations', [])
    lat, lon, display = None, None, None
    if locations:
        geo = await geocoder.geocode(locations[0])
        if geo:
            lat, lon, display = geo['lat'], geo['lon'], geo['display']
    if lat is None or lon is None:
        logger.warning(f"No geocoding for text: {text}")
        return

    incident = {
        'raw_text': text,
        'lat': lat, 'lon': lon,
        'geocoded_address': display,
        'primary_disaster_type': nlp['primary_disaster_type'],
        'disaster_type': nlp['disaster_type'],
        'urgency': nlp['urgency'],
        'confidence': nlp['confidence'],
        'locations': locations
    }

    conn = db_pool.getconn()
    try:
        conn.autocommit = False
        cur = conn.cursor()
        try:
            group_id, is_new = find_or_create_group(incident, cur)
            cur.execute("""
                INSERT INTO tactical_incidents
                (raw_feed_id, incident_group_id, primary_disaster_type, all_disaster_types,
                 urgency_level, extracted_landmark, extracted_location_raw,
                 geocoded_address, geom_location, confidence_score)
                VALUES (NULL, %s, %s, %s, %s, %s, %s, %s,
                        ST_SetSRID(ST_MakePoint(%s, %s), 4326), %s)
                RETURNING id
            """, (
                group_id, incident['primary_disaster_type'], incident['disaster_type'],
                incident['urgency'],
                locations[0] if locations else None,
                ', '.join(locations) if locations else None,
                display, lon, lat, incident['confidence']
            ))
            inc_id = cur.fetchone()[0]
            incident['id'] = inc_id
            conn.commit()
            cur.close()
        except Exception as inner_e:
            conn.rollback()
            cur.close()
            raise inner_e

        if is_new:
            try:
                cot_xml = build_cot(incident)
                await send_cot_to_tak(cot_xml)           # <-- added TAK sending
                logger.info(f"CoT XML generated for incident {inc_id}")
                cur2 = conn.cursor()
                cur2.execute("""
                    INSERT INTO cot_transmissions (incident_id, cot_uid, xml_payload, cot_type, delivery_status)
                    VALUES (%s, %s, %s, %s, 'sent')
                """, (inc_id, f"SemaSalama.{inc_id}", cot_xml, 'a-f-G'))
                conn.commit()
                cur2.close()
                alert_on_new_group(group_id, incident)
                publish_new_incident(incident)            # <-- added Socket.IO publish
            except Exception as e:
                logger.error(f"CoT/SMS error: {e}")
    finally:
        conn.autocommit = True
        db_pool.putconn(conn)


def execution_worker_loop():
    init_consumer_group()
    last_autoclaim = time.time()
    logger.info(f"Worker {CONSUMER_NAME} started")
    import asyncio
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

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
                                redis_conn.xadd(DEAD_LETTER, {'data': json.dumps(data), 'error': str(e)})
                            else:
                                data['retries'] = retries
                                redis_conn.xadd(STREAM_KEY, {'data': json.dumps(data)})
                            redis_conn.xack(STREAM_KEY, GROUP_NAME, msg_id)  # always ACK

            if time.time() - last_autoclaim > 60:
                claimed = redis_conn.xautoclaim(STREAM_KEY, GROUP_NAME, CONSUMER_NAME,
                                                min_idle_time=120000, start_id='0-0', count=16)
                if claimed and claimed[1]:
                    logger.info(f"Reclaimed {len(claimed[1])} messages")
                last_autoclaim = time.time()
        except KeyboardInterrupt:
            break
        except Exception as e:
            logger.error(f"Loop error: {e}")
            time.sleep(2)


if __name__ == '__main__':
    execution_worker_loop()