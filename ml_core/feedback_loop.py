import os
import json
import logging
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)

FEEDBACK_STREAM = 'feedback:train'

_feedback_status = {"collected": 0, "errors": 0}


class FeedbackHealthHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps(_feedback_status)
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, format, *args):
        pass


def _run_health_server():
    port = int(os.getenv('FEEDBACK_PORT', '8081'))
    server = HTTPServer(('0.0.0.0', port), FeedbackHealthHandler)
    server.serve_forever()


health_thread = threading.Thread(target=_run_health_server, daemon=True)
health_thread.start()
logger.info("feedback_health_server_started", extra={"port": os.getenv('FEEDBACK_PORT', '8081')})


def collect_feedback(db_pool, redis_client):
    conn = db_pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT ti.id, ti.primary_disaster_type, ti.urgency_level,
                       ti.geocoded_address, ti.extracted_location_raw,
                       ST_X(ti.geom_location::geometry) AS lon,
                       ST_Y(ti.geom_location::geometry) AS lat,
                       ti.confidence_score, ti.resolution_data,
                       rf.payload_text
                FROM tactical_incidents ti
                JOIN raw_feeds rf ON rf.id = ti.raw_feed_id
                WHERE ti.resolved_status = TRUE
                ORDER BY ti.id
            """)
            rows = cur.fetchall()

        for row in rows:
            feedback = {
                'incident_id': row['id'],
                'original_text': row['payload_text'],
                'disaster_type': row['primary_disaster_type'],
                'urgency': row['urgency_level'],
                'geocoded_address': row['geocoded_address'],
                'location_raw': row['extracted_location_raw'],
                'lat': float(row['lat']) if row['lat'] else None,
                'lon': float(row['lon']) if row['lon'] else None,
                'confidence': float(row['confidence_score']) if row['confidence_score'] else 0.0,
                'resolution_data': row['resolution_data'],
            }
            try:
                redis_client.xadd(FEEDBACK_STREAM, {'data': json.dumps(feedback)})
                _feedback_status["collected"] += 1
            except Exception as e:
                _feedback_status["errors"] += 1
                logger.error("feedback_push_failed", extra={"incident_id": row['id'], "error": str(e)})

        if rows:
            logger.info("feedback_collected", extra={"count": len(rows)})
        return len(rows)

    except Exception as e:
        logger.error("feedback_query_failed", extra={"error": str(e)})
        return 0
    finally:
        db_pool.putconn(conn)
