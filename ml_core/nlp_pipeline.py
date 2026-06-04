import re, os, logging
from transformers import pipeline

logger = logging.getLogger(__name__)

USE_DUMMY = os.getenv("USE_DUMMY_NLP", "true").lower() == "true"

# Sheng normalisation
SHENG_MAP = {
    "nisaidieni": "help us", "saidieni": "help", "maji": "water",
    "imeingia": "has entered", "juu ya paa": "on the roof",
    "tuko": "we are", "moto": "fire", "inawaka": "is burning",
    "watu": "people", "watoto": "children", "wazee": "elderly",
    "karibu": "near", "hatuwezi": "we cannot",
}

def normalize(text: str) -> str:
    for slang, standard in SHENG_MAP.items():
        text = re.sub(r'\b' + re.escape(slang) + r'\b', standard, text, flags=re.IGNORECASE)
    return text

DISASTER_PRIORITY = ['FLOOD', 'FIRE', 'MEDICAL', 'LANDSLIDE', 'STRUCTURE_COLLAPSE', 'OTHER']

# ---------- Real models ----------
ner_pipeline = None
zero_shot = None
models_loaded = False

def _load_models():
    global ner_pipeline, zero_shot, models_loaded
    if models_loaded:
        return
    try:
        logger.info("Loading NER model from local disk...")
        ner_pipeline = pipeline(
            "ner",
            model="/app/models/ner",
            aggregation_strategy="simple"
        )
    except Exception as e:
        logger.error(f"Failed to load NER model: {e}")
        ner_pipeline = None

    try:
        logger.info("Loading zero-shot model from local disk...")
        zero_shot = pipeline(
            "zero-shot-classification",
            model="/app/models/zero_shot"
        )
    except Exception as e:
        logger.error(f"Failed to load zero-shot model: {e}")
        zero_shot = None

    if ner_pipeline is not None and zero_shot is not None:
        models_loaded = True
    else:
        logger.warning("One or more models failed to load – using dummy NLP")

# Labels for zero-shot
DISASTER_LABELS = ["flood", "fire", "medical", "landslide", "structure collapse", "other"]
URGENCY_LABELS = ["critical", "medium", "low"]

def process_texts(texts: list) -> list:
    if not texts:
        return []

    normalized = [normalize(t) for t in texts]

    # Use dummy if explicitly set or if models failed to load
    if USE_DUMMY or not models_loaded:
        dummy = []
        for t in texts:
            lower = t.lower()
            has_water = any(w in lower for w in ["maji", "flood", "water", "imeingia"])
            if has_water:
                disaster = ["FLOOD"]; primary = "FLOOD"; urgency = "CRITICAL"
                locations = ["Kanyakwar bridge"] if "kanyakwar" in lower else []
            else:
                disaster = ["OTHER"]; primary = "OTHER"; urgency = "LOW"; locations = []
            dummy.append({
                "locations": [ "Kisumu"],
                "urgency": urgency,
                "disaster_type": disaster,
                "primary_disaster_type": primary,
                "confidence": 0.95,
                "raw_text": t
            })
        return dummy

    # Real inference
    output = []
    for t in normalized:
        locs = []
        if ner_pipeline:
            entities = ner_pipeline(t)
            locs = [e['word'] for e in entities if e['entity_group'] == 'LOC']

        urgency = "MEDIUM"
        confidence = 0.0
        if zero_shot:
            result = zero_shot(t, URGENCY_LABELS)
            urgency = result['labels'][0].upper()
            confidence = result['scores'][0]

        disaster_types = ["OTHER"]
        if zero_shot:
            result = zero_shot(t, DISASTER_LABELS)
            disaster_types = [
                label.upper().replace(" ", "_") for label, score in zip(result['labels'], result['scores']) if score > 0.5
            ]
            if not disaster_types:
                disaster_types = ["OTHER"]
            confidence = max(confidence, result['scores'][0])

        primary = "OTHER"
        for d in DISASTER_PRIORITY:
            if d in disaster_types:
                primary = d
                break

        output.append({
            "locations": locs,
            "urgency": urgency,
            "disaster_type": disaster_types,
            "primary_disaster_type": primary,
            "confidence": confidence,
            "raw_text": t
        })

    return output

# Eagerly load models when dummy is disabled (runs on import)
if not USE_DUMMY:
    _load_models()