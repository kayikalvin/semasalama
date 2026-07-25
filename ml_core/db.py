import os
import logging
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)

_pool = None


def get_pool():
    global _pool
    if _pool is None:
        dsn = os.getenv('DATABASE_URL')
        if not dsn:
            raise RuntimeError("DATABASE_URL not set")
        _pool = pool.SimpleConnectionPool(
            1,
            int(os.getenv('DB_POOL_MAX', '10')),
            dsn,
        )
        logger.info("Database pool initialized")
    return _pool


def getconn():
    return get_pool().getconn()


def putconn(conn):
    try:
        get_pool().putconn(conn)
    except Exception:
        pass
