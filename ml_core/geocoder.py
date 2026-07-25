import asyncio
import aiohttp
import os
import time
import logging
from collections import OrderedDict
from psycopg2.extras import RealDictCursor
import db as _db

logger = logging.getLogger(__name__)


class TokenBucket:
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
            await asyncio.sleep((1 - self.tokens) / max(self.rate, 1e-6))
        self.tokens -= 1


# ─── #3 LRU cache for Nominatim results ──────────────────────
class LRUCache:
    """Thread-safe in-memory LRU cache with TTL expiration."""

    def __init__(self, max_size=512, ttl_seconds=3600):
        self._cache = OrderedDict()
        self._max_size = max_size
        self._ttl = ttl_seconds

    def get(self, key):
        if key in self._cache:
            val, ts = self._cache[key]
            if time.time() - ts < self._ttl:
                self._cache.move_to_end(key)
                return val
            del self._cache[key]
        return None

    def set(self, key, value):
        if key in self._cache:
            del self._cache[key]
        elif len(self._cache) >= self._max_size:
            self._cache.popitem(last=False)
        self._cache[key] = (value, time.time())

    def __len__(self):
        return len(self._cache)


class KenyanGeocoder:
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

        # Photon as secondary fallback (free, OSM-based, no key required)
        self._photon_url = os.getenv('PHOTON_URL', 'https://photon.komoot.io').rstrip('/')

        self.bucket = TokenBucket(rate=float(os.getenv('NOMINATIM_RATE', '1.0')), capacity=int(os.getenv('NOMINATIM_BURST', '1')))
        self.session = None
        self._cache = LRUCache(max_size=512, ttl_seconds=int(os.getenv('GEOCODE_CACHE_TTL', '3600')))
        logger.info(f"Geocoder initialized with {len(self.urls)} endpoints + Photon fallback, cache TTL={os.getenv('GEOCODE_CACHE_TTL', '3600')}s")

    async def _get_session(self):
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=float(os.getenv('NOMINATIM_TIMEOUT', '10'))))
        return self.session

    async def _try_search(self, url: str, place_name: str):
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
        if not place_name:
            return None

        # Check cache first
        cache_key = place_name.lower().strip()
        cached = self._cache.get(cache_key)
        if cached:
            logger.debug(f"Cache hit for '{place_name}'")
            return cached

        logger.info(f"Geocoding '{place_name}' against {self.urls}")
        try:
            await self.bucket.acquire()
            for url in self.urls:
                try:
                    result = await self._try_search(url, place_name)
                    if result:
                        self._cache.set(cache_key, result)
                        logger.info(f"Geocoded '{place_name}' via {url}: {result}")
                        return result
                except Exception as e:
                    logger.warning(f"Nominatim endpoint {url} failed: {e}")
        except Exception as e:
            logger.warning(f"Geocoding rate limiter or session error: {e}")

        # Try Photon as secondary fallback
        logger.info("Falling back to Photon geocoder")
        try:
            await self.bucket.acquire()
            photon_result = await self._try_photon(place_name)
            if photon_result:
                self._cache.set(cache_key, photon_result)
                logger.info(f"Photon geocoded '{place_name}': {photon_result}")
                return photon_result
        except Exception as e:
            logger.warning(f"Photon geocoder failed: {e}")

        # Final fallback: local gazetteer
        logger.info("Falling back to local gazetteer lookup")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, self._gazetteer_lookup, place_name)
        if result:
            self._cache.set(cache_key, result)
        return result

    async def _try_photon(self, place_name: str):
        """Photon geocoder: free OSM-based geocoder, no API key needed."""
        session = await self._get_session()
        params = {
            'q': f"{place_name}, Kenya",
            'limit': 1,
            'lang': 'en',
            'osm_tag': 'place',
        }
        headers = {
            'User-Agent': os.getenv('NOMINATIM_USER_AGENT', 'semasalama/1.0 (github.com/kayikalvin/semasalama)'),
        }
        try:
            async with session.get(f"{self._photon_url}/api", params=params, headers=headers) as resp:
                if resp.status != 200:
                    return None
                data = await resp.json()
                features = data.get('features', [])
                if features:
                    feature = features[0]
                    coords = feature.get('geometry', {}).get('coordinates', [])
                    props = feature.get('properties', {})
                    if len(coords) >= 2:
                        return {
                            'lat': float(coords[1]),
                            'lon': float(coords[0]),
                            'display': props.get('name', place_name),
                        }
        except Exception as e:
            logger.warning(f"Photon request failed: {e}")
        return None

    def _gazetteer_lookup(self, place: str):
        conn = None
        try:
            conn = _db.getconn()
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
                    _db.putconn(conn)
                except Exception:
                    pass
        return None

    async def close(self):
        if self.session and not self.session.closed:
            await self.session.close()
