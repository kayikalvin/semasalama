import os
import json
import logging
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

REGISTRY_PATH = os.path.join(os.path.dirname(__file__), 'model_registry.json')


def _load_registry() -> dict:
    if not os.path.exists(REGISTRY_PATH):
        return {}
    try:
        with open(REGISTRY_PATH, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Failed to load model registry: {e}")
        return {}


def _save_registry(registry: dict):
    try:
        with open(REGISTRY_PATH, 'w', encoding='utf-8') as f:
            json.dump(registry, f, indent=2)
    except Exception as e:
        logger.error(f"Failed to save model registry: {e}")


def register_model(name: str, version: str, metrics_dict: dict, file_path: str):
    registry = _load_registry()
    if name not in registry:
        registry[name] = []
    entry = {
        'name': name,
        'version': version,
        'training_date': datetime.now(timezone.utc).isoformat(),
        'metrics': metrics_dict,
        'file_path': file_path,
    }
    registry[name].append(entry)
    _save_registry(registry)
    logger.info(f"Registered model '{name}' version {version}")
    return entry


def get_latest_version(name: str) -> dict | None:
    registry = _load_registry()
    versions = registry.get(name, [])
    if not versions:
        return None
    return versions[-1]


def list_models() -> list:
    registry = _load_registry()
    return list(registry.keys())
