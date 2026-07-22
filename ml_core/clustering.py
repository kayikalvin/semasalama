import geohash2, psycopg2, logging
from difflib import SequenceMatcher

logger = logging.getLogger(__name__)

def get_geohash(lat, lon, precision=6):
    return geohash2.encode(lat, lon, precision)

def text_similarity(a, b):
    if not a or not b: return 0.0
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()

def find_or_create_group(incident: dict, cur) -> tuple:
    gh = get_geohash(incident['lat'], incident['lon'])
    lon, lat = incident['lon'], incident['lat']

    cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (gh,))

    cur.execute("""
        SELECT id, summary_text FROM incident_groups
        WHERE is_active = TRUE AND geohash = %s
          AND ST_DWithin(centroid::geography,
                         ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography, 500)
          AND created_at > NOW() - INTERVAL '30 minutes'
        ORDER BY created_at DESC
    """, (gh, lon, lat))
    candidates = cur.fetchall()

    best_group, best_score = None, 0.0
    for cand in candidates:
        cand_id, cand_text = cand[0], cand[1]
        if cand_text:
            score = text_similarity(incident['raw_text'], cand_text)
            if score > best_score:
                best_score = score
                best_group = cand_id

    if best_group and best_score > 0.7:
        logger.info(f"Merging into group {best_group} (sim={best_score:.2f})")
        return best_group, False

    cur.execute("""
        INSERT INTO incident_groups (centroid, summary_text, geohash)
        VALUES (ST_SetSRID(ST_MakePoint(%s, %s), 4326), %s, %s)
        RETURNING id
    """, (lon, lat, incident['raw_text'], gh))
    new_id = cur.fetchone()[0]
    logger.info(f"Created new incident group {new_id}")
    return new_id, True