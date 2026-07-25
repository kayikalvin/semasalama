import re
import os
import logging
from psycopg2.extras import RealDictCursor
import db as _db

logger = logging.getLogger(__name__)

# Language detection
try:
    from langdetect import detect as _detect_lang, LangDetectException
    HAS_LANGDETECT = True
except ImportError:
    HAS_LANGDETECT = False

# Try to load real models if available; fall back to dummy behavior if not.
USE_DUMMY = os.getenv('USE_DUMMY_NLP', 'false').lower() == 'true'

SHENG_MAP = {
    'nisaidieni': 'help us',
    'saidieni': 'help',
    'maji': 'water',
    'imeingia': 'has entered',
    'juu ya paa': 'on the roof',
    'tuko': 'we are',
    'moto': 'fire',
    'inawaka': 'is burning',
    'watu': 'people',
    'watoto': 'children',
    'wazee': 'elderly',
    'karibu': 'near',
    'hatuwezi': 'we cannot',
    'mafuriko': 'floods',
    'mvua': 'rain',
    'mnyeshe': 'raining',
    'jumba': 'building',
    'ollapsed': 'collapsed',
    'died': 'died',
    'dead': 'dead',
    'injured': 'injured',
    'sick': 'sick',
    'hospital': 'hospital',
    'ambulance': 'ambulance',
    'magonjwa': 'diseases',
    'stuck': 'stuck',
    'stegi': 'stuck',
    'mbaya': 'bad',
    'poa': 'okay',
    'ndani': 'inside',
    'nje': 'outside',
    'haraka': 'quick',
    'polepole': 'slowly',
    'sawa': 'okay',
    'ndege': 'airplane',
    'gari': 'car',
    'barabara': 'road',
    'daraja': 'bridge',
    'mtoni': 'river',
    'mlimani': 'mountain',
    'shule': 'school',
    'kanisa': 'church',
    'soko': 'market',
    'nyumba': 'house',
    'umeme': 'electricity',
    'maji baridi': 'cold water',
    'maji moto': 'hot water',
    'chakula': 'food',
    'njaa': 'hungry',
    'kiu': 'thirsty',
    'baridi': 'cold',
    'joto': 'heat',
    'upepo': 'wind',
    'dhoruba': 'storm',
    'ukame': 'drought',
    'tetemeko': 'earthquake',
    'mlipuko': 'explosion',
}


def detect_language(text: str) -> str:
    """Detect language of text. Returns ISO 639-1 code (e.g. 'sw', 'en')."""
    if not HAS_LANGDETECT:
        return 'en'
    try:
        return _detect_lang(text)
    except LangDetectException:
        return 'en'


def normalize(text: str) -> str:
    for slang, standard in SHENG_MAP.items():
        text = re.sub(r'\b' + re.escape(slang) + r'\b', standard, text, flags=re.IGNORECASE)
    return text


DISASTER_PRIORITY = [
    'FLOOD',
    'FIRE',
    'MEDICAL',
    'LANDSLIDE',
    'STRUCTURE_COLLAPSE',
    'OTHER',
]

# Lazy-loaded transformers pipelines (optional)
ner_pipeline = None
zero_shot = None
models_loaded = False

# Use shared DB pool from db module
try:
    _db.get_pool()
    logger.info('Initialized shared DB pool for gazetteer fallback')
except Exception as e:
    logger.warning(f'Failed to initialize shared DB pool: {e}')


def _load_models():
    global ner_pipeline, zero_shot, models_loaded
    if models_loaded or USE_DUMMY:
        return

    try:
        from transformers import pipeline
    except Exception as e:
        logger.warning(f"transformers not available: {e}")
        return

    try:
        logger.info('Loading NER model from local disk...')
        ner_pipeline = pipeline(
            'ner',
            model='/app/models/ner',
            aggregation_strategy='simple',
        )
    except Exception as e:
        logger.error(f'Failed to load NER model: {e}')
        ner_pipeline = None

    try:
        logger.info('Loading zero-shot model from local disk...')
        zero_shot = pipeline('zero-shot-classification', model='/app/models/zero_shot')
    except Exception as e:
        logger.error(f'Failed to load zero-shot model: {e}')
        zero_shot = None

    models_loaded = (ner_pipeline is not None and zero_shot is not None)
    if not models_loaded:
        logger.warning('One or more NLP models failed to load – falling back to dummy logic.')


DISASTER_LABELS = [
    'flood',
    'fire',
    'medical',
    'landslide',
    'structure collapse',
    'other',
]

URGENCY_LABELS = ['critical', 'medium', 'low']

# Quick heuristic list of common Kenyan towns/places for short-message fallback
COMMON_TOWNS = {
    'nairobi', 'mombasa', 'nakuru', 'eldoret', 'kisumu', 'kisii', 'thika', 'kitale',
    'garissa', 'malindi', 'kisumu', 'meru', 'nyeri', 'nakuru', 'machakos', 'embu'
}


def _dummy_for_text(t: str) -> dict:
    lower = t.lower()

    # Extract location from text: check common towns first, then look for "near X", "at X"
    locations = []
    for town in COMMON_TOWNS:
        if town in lower:
            locations = [town.capitalize()]
            break

    if not locations:
        # Try "near/at/in <place>" patterns
        m = re.search(r'\b(?:near|at|in|around|kwa|karibu)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)', t, re.IGNORECASE)
        if m:
            locations = [m.group(1).strip()]
        else:
            # Fallback: check for capitalized words that might be place names
            words = re.findall(r'\b[A-Z][a-z]{3,}\b', t)
            # Filter out common non-place words
            skip = {'Help', 'Please', 'Water', 'Fire', 'Flood', 'Medical', 'Emergency', 'Alert', 'Nisaidieni', 'Saidieni'}
            places = [w for w in words if w not in skip]
            if places:
                locations = [places[0]]

    if not locations:
        locations = ['Nairobi']  # absolute fallback

    has_water = any(w in lower for w in ['maji', 'flood', 'water', 'imeingia', 'mafuriko', 'mnyeshe', 'mvua'])
    has_fire = any(w in lower for w in ['moto', 'fire', 'inawaka', 'burning'])
    has_medical = any(w in lower for w in ['died', 'dead', 'injured', 'sick', 'hospital', 'ambulance', 'magonjwa'])
    has_landslide = any(w in lower for w in ['landslide', 'maporomoko', 'rocks falling'])
    has_collapse = any(w in lower for w in ['collapse', 'ollapsed', 'building fell', 'jumba'])

    # Determine urgency from text signals
    urgent_words = ['help', 'emergency', 'help us', 'help me', 'sos', 'help', 'nisaidieni', 'urgent', 'dying', 'trapped', 'suffocating']
    has_urgency = any(w in lower for w in urgent_words)

    if has_water:
        disaster = ['FLOOD']
        primary = 'FLOOD'
        urgency = 'CRITICAL'
    elif has_fire:
        disaster = ['FIRE']
        primary = 'FIRE'
        urgency = 'CRITICAL'
    elif has_medical:
        disaster = ['MEDICAL']
        primary = 'MEDICAL'
        urgency = 'CRITICAL'
    elif has_landslide:
        disaster = ['LANDSLIDE']
        primary = 'LANDSLIDE'
        urgency = 'CRITICAL'
    elif has_collapse:
        disaster = ['STRUCTURE_COLLAPSE']
        primary = 'STRUCTURE_COLLAPSE'
        urgency = 'CRITICAL'
    elif has_urgency:
        disaster = ['OTHER']
        primary = 'OTHER'
        urgency = 'CRITICAL'
    else:
        disaster = ['OTHER']
        primary = 'OTHER'
        urgency = 'LOW'

    return {
        'locations': locations,
        'urgency': urgency,
        'disaster_type': disaster,
        'primary_disaster_type': primary,
        'confidence': 0.95,
        'raw_text': t,
    }


def process_texts(texts: list) -> list:
    """Process a list of texts and return structured NLP outputs.

    Each returned dict includes:
      - locations: list[str]
      - urgency: str
      - disaster_type: list[str]
      - primary_disaster_type: str
      - confidence: float
      - raw_text: str
    """
    if not texts:
        return []

    _load_models()

    if USE_DUMMY or not models_loaded:
        results = [_dummy_for_text(t) for t in texts]
        for r, t in zip(results, texts):
            r['language'] = detect_language(t)
        return results

    output = []
    normalized_texts = [normalize(t) for t in texts]
    for orig, t in zip(texts, normalized_texts):
        locs = []
        try:
            if ner_pipeline:
                entities = ner_pipeline(t)
                # aggregation_strategy='simple' returns 'word' and 'entity_group'
                locs = [e['word'] for e in entities if e.get('entity_group') in ('LOC', 'LOCATION', 'GPE')]
        except Exception as e:
            logger.warning(f"NER pipeline failed on text '{t}': {e}")
            locs = []

        # If NER produced no locations, attempt a lightweight gazetteer lookup
        if not locs and os.getenv('ENABLE_GAZETTEER_FALLBACK', 'true').lower() == 'true':
            try:
                gaz_results = _gazetteer_lookup_sync(orig)
                if gaz_results:
                    locs = gaz_results
                    logger.info(f"Gazetteer fallback found locations: {locs} for text: {orig}")
            except Exception as e:
                logger.warning(f"Gazetteer fallback failed: {e}")

        # Quick heuristic fallback: check tokens against a small built-in town list
        # This helps short Swahili messages like "Mafuriko Kisumu" where NER misses the place
        if not locs:
            try:
                tokens = [w.lower() for w in re.findall(r"[\w']+", orig)]
                logger.info(f"Heuristic tokens for '{orig}': {tokens}")
                common_hits = list(COMMON_TOWNS.intersection(set(tokens)))
                logger.info(f"Heuristic common_hits: {common_hits}")
                heuristic_matches = [t.capitalize() for t in tokens if t in COMMON_TOWNS]
                if heuristic_matches:
                    # Deduplicate while preserving order
                    seen = set()
                    dedup = []
                    for nm in heuristic_matches:
                        if nm not in seen:
                            seen.add(nm)
                            dedup.append(nm)
                    locs = dedup
                    logger.info(f"Heuristic town match found locations: {locs} for text: {orig}")
            except Exception as e:
                logger.warning(f"Heuristic town matcher failed: {e}")

        urgency = 'MEDIUM'
        confidence = 0.0
        try:
            if zero_shot:
                rez = zero_shot(t, URGENCY_LABELS)
                if rez and 'labels' in rez and rez['labels']:
                    urgency = rez['labels'][0].upper()
                    confidence = float(rez['scores'][0]) if rez.get('scores') else 0.0
        except Exception as e:
            logger.warning(f"Urgency classification failed: {e}")

        disaster_types = ['OTHER']
        try:
            if zero_shot:
                rez = zero_shot(t, DISASTER_LABELS)
                if rez and 'labels' in rez:
                    disaster_types = [
                        label.upper().replace(' ', '_')
                        for label, score in zip(rez['labels'], rez.get('scores', []))
                        if score and score > 0.5
                    ]
                    if not disaster_types:
                        disaster_types = ['OTHER']
                    confidence = max(confidence, float(rez.get('scores', [0.0])[0]))
        except Exception as e:
            logger.warning(f"Disaster classification failed: {e}")

        primary = 'OTHER'
        for d in DISASTER_PRIORITY:
            if d in disaster_types:
                primary = d
                break

        output.append({
            'locations': locs,
            'urgency': urgency,
            'disaster_type': disaster_types,
            'primary_disaster_type': primary,
            'confidence': confidence,
            'raw_text': orig,
            'language': detect_language(orig),
        })

    return output


def _gazetteer_lookup_sync(text: str) -> list:
    """Synchronous heuristic gazetteer lookup: tries n-grams from the text against local_gazetteer.

    Returns list of matched place names (may be empty).
    """
    words = re.findall(r"[\w']+", text)
    max_ngram = 4
    found = []
    conn = None
    try:
        conn = _db.getconn()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # check longer n-grams first
            for n in range(min(max_ngram, len(words)), 0, -1):
                for i in range(0, len(words) - n + 1):
                    ngram = ' '.join(words[i:i + n])
                    # exact-ish match using ILIKE
                    cur.execute(
                        "SELECT name FROM local_gazetteer WHERE name ILIKE %s ORDER BY similarity(name, %s) DESC LIMIT 3",
                        (f"%{ngram}%", ngram)
                    )
                    rows = cur.fetchall()
                    for r in rows:
                        name = r.get('name')
                        if name and name not in found:
                            found.append(name)
                if found:
                    # prefer longest matching n-gram(s)
                    return found
    except Exception as e:
        logger.warning(f"Gazetteer lookup error: {e}")
    finally:
        if conn:
            try:
                _db.putconn(conn)
            except Exception:
                pass
    return found
