# ml_core/cot_emitter.py
from datetime import datetime, timezone, timedelta
from xml.etree.ElementTree import Element, SubElement, tostring
import logging

logger = logging.getLogger(__name__)

COT_TYPE_MAP = {
    'FLOOD': 'a-f-G-E-V',
    'FIRE': 'a-f-G-E-F',
    'MEDICAL': 'a-f-G-E-M',
    'LANDSLIDE': 'a-f-G-E-L',
    'STRUCTURE_COLLAPSE': 'a-f-G-E-C',
    'OTHER': 'a-f-G'
}

def get_cot_type(disaster: str) -> str:
    return COT_TYPE_MAP.get(disaster, 'a-f-G')


def build_cot(incident: dict) -> str:
    now = datetime.now(timezone.utc)
    stale = now + timedelta(hours=1)
    now_str = now.strftime('%Y-%m-%dT%H:%M:%S.000Z')
    stale_str = stale.strftime('%Y-%m-%dT%H:%M:%S.000Z')
    cot_type = COT_TYPE_MAP.get(incident.get('primary_disaster_type', 'OTHER'), 'a-f-G')

    event = Element('event', {
        'version': '2.0',
        'uid': f"SemaSalama.{incident['id']}",
        'type': cot_type,
        'time': now_str,
        'start': now_str,
        'stale': stale_str,
        'how': 'm-g'
    })
    SubElement(event, 'point', {
        'lat': str(incident['lat']),
        'lon': str(incident['lon']),
        'hae': '0.0',
        'ce': '45.0',
        'le': '15.0'
    })
    detail = SubElement(event, 'detail')
    SubElement(detail, 'emergency', {'type': incident['primary_disaster_type'], 'urgency': incident['urgency']})
    all_types = incident.get('disaster_type', [])
    if all_types:
        SubElement(detail, 'all_disaster_types', {'types': ','.join(all_types)})
    SubElement(detail, 'contact', {'callsign': f"INCIDENT_{incident['id']}"})
    return tostring(event, encoding='utf-8').decode('utf-8')