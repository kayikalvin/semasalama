# ml_core/sms_alerter.py
import os
import logging
import africastalking
import psycopg2
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)

africastalking.initialize(os.getenv('AT_USERNAME'), os.getenv('AT_API_KEY'))
sms = africastalking.SMS

db_pool = pool.SimpleConnectionPool(1, 10, os.getenv('DATABASE_URL'))

def get_nearby_responders(lat, lon):
    conn = db_pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT id, organization, contact_info, notification_prefs
                FROM responders
                WHERE active = TRUE AND operational_bounds IS NOT NULL
                  AND ST_Contains(operational_bounds, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
            """, (lon, lat))
            return cur.fetchall()
    except Exception as e:
        logger.error(f"Responder query error: {e}")
        return []
    finally:
        db_pool.putconn(conn)

def alert_on_new_group(group_id, incident):
    responders = get_nearby_responders(incident['lat'], incident['lon'])
    if not responders:
        logger.info(f"No responders for group {group_id}")
        return
    landmark = incident.get('landmark') or incident.get('geocoded_address', 'unknown')
    message = f"ALERT [{incident['urgency']}]: {incident['primary_disaster_type']} at {landmark}. Coords: {incident['lat']:.4f},{incident['lon']:.4f}"
    for r in responders:
        prefs = r.get('notification_prefs', {})
        if not prefs.get('sms', True):
            continue
        phone = r['contact_info'].get('phone')
        if not phone:
            continue
        try:
            resp = sms.send(message, [phone])
            logger.info(f"SMS sent to {r['organization']}: {resp}")
        except Exception as e:
            logger.error(f"SMS failed for {r['organization']}: {e}")