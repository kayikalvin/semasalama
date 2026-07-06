import asyncio
import aiohttp
import os
import logging
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)


class TokenBucket:
    """Simple async token bucket rate limiter."""
    def __init__(self, rate: float, capacity: int):
        self.rate = float(rate)
        self.capacity = float(capacity)
        self.tokens = float(capacity)
        self.last = None

    async def acquire(self):
        now = asyncio.get_event_loop().time()
        if self.last is None:
            self.last = now
        elapsed = now - self.last
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = now
        if self.tokens < 1:
            # sleep the time until 1 token is available
            await asyncio.sleep((1 - self.tokens) / max(self.rate, 1e-6))
        self.tokens -= 1


class KenyanGeocoder:
    """Nominatim + local gazetteer fallback geocoder.

    Fallback order:
      1. primary_url (ENV NOMINATIM_URL)
      2. fallback_url (ENV LOCAL_NOMINATIM_URL)
      3. local Postgres `local_gazetteer` table (via _gazetteer_lookup)
    """
    def __init__(self, primary_url: str = None, fallback_url: str = None):
        self.urls = []
        if primary_url:
            self.urls.append(primary_url.rstrip('/'))
        if fallback_url:
            fallback_url = fallback_url.rstrip('/')
            if fallback_url not in self.urls:
                self.urls.append(fallback_url)
        if not self.urls:
            self.urls = ['http://nominatim:8080']

        self.bucket = TokenBucket(rate=float(os.getenv('NOMINATIM_RATE', '1.0')), capacity=int(os.getenv('NOMINATIM_BURST', '1')))
        self.session = None
        self.db_pool = pool.SimpleConnectionPool(1, int(os.getenv('DB_POOL_MAX', '10')), os.getenv('DATABASE_URL'))

    async def _get_session(self):
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=float(os.getenv('NOMINATIM_TIMEOUT', '10'))))
        return self.session

    async def _try_search(self, url: str, place_name: str):
        """Query a Nominatim-compatible endpoint and return {'lat','lon','display'} or None."""
        session = await self._get_session()
        params = {'q': f"{place_name}, Kenya", 'format': 'json', 'limit': 1}
        headers = {
            'User-Agent': os.getenv('NOMINATIM_USER_AGENT', 'semasalama/1.0 (github.com/kayikalvin/semasalama)'),
        }
        email = os.getenv('NOMINATIM_EMAIL')
        if email:
            params['email'] = email
        try:
            url = url.rstrip('/') + '/search'
            async with session.get(url, params=params, headers=headers) as resp:
                text = await resp.text()
                if resp.status != 200:
                    logger.warning(f"Geocoding request to {url} returned status {resp.status}: {text}")
                    return None
                try:
                    data = await resp.json()
                except Exception as e:
                    logger.warning(f"Failed to parse geocoding response from {url}: {e} / {text}")
                    return None
                if isinstance(data, list) and data:
                    item = data[0]
                    return {'lat': float(item['lat']), 'lon': float(item['lon']), 'display': item.get('display_name')}
        except Exception as e:
            logger.warning(f"Geocoding request to {url} failed: {e}")
        return None

    async def geocode(self, place_name: str):
        """Public async geocode method. Attempts remote endpoints then falls back to gazetteer."""
        if not place_name:
            return None
        logger.info(f"Geocoding '{place_name}' against {self.urls}")
        try:
            await self.bucket.acquire()
            for url in self.urls:
                try:
                    result = await self._try_search(url, place_name)
                    if result:
                        logger.info(f"Geocoded '{place_name}' via {url}: {result}")
                        return result
                except Exception as e:
                    logger.warning(f"Nominatim endpoint {url} failed: {e}")
        except Exception as e:
            logger.warning(f"Geocoding rate limiter or session error: {e}")

        logger.info("Falling back to local gazetteer lookup")
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, self._gazetteer_lookup, place_name)

    def _gazetteer_lookup(self, place: str):
        """Synchronous DB lookup against local_gazetteer. Returns {'lat','lon','display'} or None."""
        conn = None
        try:
            conn = self.db_pool.getconn()
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    "SELECT name, ST_Y(geom) AS lat, ST_X(geom) AS lon "
                    "FROM local_gazetteer "
                    "WHERE name ILIKE %s "
                    "ORDER BY similarity(name, %s) DESC "
                    "LIMIT 1",
                    (f"%{place}%", place)
                )
                row = cur.fetchone()
                if row:
                    return {'lat': float(row['lat']), 'lon': float(row['lon']), 'display': row['name']}
        except Exception as e:
            logger.error(f"Gazetteer error: {e}")
        finally:
            if conn:
                try:
                    self.db_pool.putconn(conn)
                except Exception:
                    pass
        return None

    async def close(self):
        if self.session and not self.session.closed:
            await self.session.close()