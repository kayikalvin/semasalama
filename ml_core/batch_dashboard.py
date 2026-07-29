import logging
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)


def get_batch_stats(db_pool) -> dict:
    conn = db_pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT
                    COUNT(*)                                       AS total_processed,
                    COALESCE(AVG(confidence_score), 0.0)          AS avg_confidence,
                    COUNT(*) FILTER (WHERE resolved_status = TRUE) AS resolved_count,
                    COUNT(*) FILTER (WHERE resolved_status = FALSE
                                     OR resolved_status IS NULL)   AS unresolved_count
                FROM tactical_incidents
            """)
            base = cur.fetchone()

            cur.execute("""
                SELECT COUNT(*) AS errors_count
                FROM raw_feeds
                WHERE processed = FALSE
            """)
            errors_row = cur.fetchone()

            cur.execute("""
                SELECT COUNT(DISTINCT primary_disaster_type) AS disaster_types_count
                FROM tactical_incidents
            """)
            types_row = cur.fetchone()

        total = int(base['total_processed'])
        resolution_rate = (int(base['resolved_count']) / total * 100) if total > 0 else 0.0

        return {
            'total_processed': total,
            'avg_confidence': round(float(base['avg_confidence']), 4),
            'resolved_count': int(base['resolved_count']),
            'unresolved_count': int(base['unresolved_count']),
            'resolution_rate': round(resolution_rate, 2),
            'errors_count': int(errors_row['errors_count']),
            'disaster_types_count': int(types_row['disaster_types_count']),
        }

    except Exception as e:
        logger.error("batch_stats_query_failed", extra={"error": str(e)})
        return {
            'total_processed': 0,
            'avg_confidence': 0.0,
            'resolved_count': 0,
            'unresolved_count': 0,
            'resolution_rate': 0.0,
            'errors_count': 0,
            'disaster_types_count': 0,
        }
    finally:
        db_pool.putconn(conn)
