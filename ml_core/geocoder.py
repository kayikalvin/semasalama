import asyncio, aiohttp, os, logging
import psycopg2
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)

class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate = rate; self.capacity = capacity; self.tokens = capacity; self.last = None
    async def acquire(self):
        now = asyncio.get_event_loop().time()
        if self.last is None: self.last = now
        elapsed = now - self.last
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = now
        if self.tokens < 1: await asyncio.sleep(1 / self.rate)
        self.tokens -= 1

class KenyanGeocoder:
    def __init__(self, primary_url="http://nominatim:8080", fallback_url="http://nominatim:8080"):
        self.urls = [primary_url]
        if fallback_url and fallback_url != primary_url:
            self.urls.append(fallback_url)
        self.bucket = TokenBucket(rate=1.0, capacity=1)
        self.session = None
        self.db_pool = pool.SimpleConnectionPool(1, 10, os.getenv('DATABASE_URL'))

    async def _get_session(self):
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=5))
        return self.session

    async def _try_search(self, url: str, place_name: str) -> dict | None:
        session = await self._get_session()
        params = {'q': f"{place_name}, Kenya", 'format': 'json', 'limit': 1}
        async with session.get(f"{url}/search", params=params) as resp:
            if resp.status == 200:
                data = await resp.json()
                if data:
                    return {'lat': float(data[0]['lat']), 'lon': float(data[0]['lon']),
                            'display': data[0]['display_name']}
        return None

    async def geocode(self, place_name: str) -> dict | None:
        try:
            await self.bucket.acquire()
            for url in self.urls:
                try:
                    result = await self._try_search(url, place_name)
                    if result:
                        return result
                except Exception as e:
                    logger.warning(f"Nominatim endpoint {url} failed: {e}")
        except Exception as e:
            logger.warning(f"Geocoding rate limiter or session error: {e}")

        return await asyncio.get_event_loop().run_in_executor(None, self._gazetteer_lookup, place_name)

    def _gazetteer_lookup(self, place: str) -> dict | None:
        conn = self.db_pool.getconn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("""
                    SELECT name, ST_Y(geom) AS lat, ST_X(geom) AS lon
                    FROM local_gazetteer
                    WHERE name %% %s
                    ORDER BY similarity(name, %s) DESC LIMIT 1
                """, (place, place))
                row = cur.fetchone()
                if row:
                    return {'lat': row['lat'], 'lon': row['lon'], 'display': row['name']}
        except Exception as e:
            logger.error(f"Gazetteer error: {e}")
        finally:
            self.db_pool.putconn(conn)
        return None

    async def close(self):
        if self.session and not self.session.closed:
            await self.session.close()