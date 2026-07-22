const urgencyBadge = {
  CRITICAL: 'bg-red-500/20 text-red-400 border-red-500/40',
  MEDIUM: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
  LOW: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
};

export default function IncidentDetail({ incident, onClose }) {
  if (!incident) return null;

  return (
    <div className="bg-gray-900/95 backdrop-blur border border-gray-700 rounded-xl shadow-2xl w-80 max-h-[70vh] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold text-white">
            #{incident.id}
          </span>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${urgencyBadge[incident.urgency] || ''}`}>
            {incident.urgency}
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-gray-300 transition-colors text-lg leading-none"
        >
          &times;
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        {/* Disaster type */}
        <div>
          <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Type</div>
          <div className="text-sm font-semibold text-white">
            {incident.primary_disaster_type?.replace(/_/g, ' ')}
          </div>
        </div>

        {/* Location */}
        <div>
          <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Location</div>
          <div className="text-sm text-gray-300">
            {incident.geocoded_address || 'Location pending...'}
          </div>
          {incident.lat && incident.lon && (
            <div className="text-xs text-gray-500 mt-1 font-mono">
              {incident.lat.toFixed(6)}, {incident.lon.toFixed(6)}
            </div>
          )}
        </div>

        {/* Timestamp */}
        <div>
          <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Reported</div>
          <div className="text-sm text-gray-300">
            {incident.created_at
              ? new Date(incident.created_at).toLocaleString()
              : 'Unknown'}
          </div>
        </div>

        {/* CoT type */}
        <div>
          <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">CoT Type</div>
          <div className="text-xs text-gray-400 font-mono bg-gray-800 px-2 py-1 rounded">
            {getCotType(incident.primary_disaster_type)}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 pt-2">
          <a
            href={`https://www.openstreetmap.org/?mlat=${incident.lat}&mlon=${incident.lon}#map=15/${incident.lat}/${incident.lon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 text-center text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 py-2 rounded-lg transition-colors"
          >
            Open in OSM
          </a>
          <button
            onClick={() => {
              const xml = generateCoTXml(incident);
              navigator.clipboard.writeText(xml);
            }}
            className="flex-1 text-center text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 py-2 rounded-lg transition-colors"
          >
            Copy CoT XML
          </button>
        </div>
      </div>
    </div>
  );
}

function getCotType(disaster) {
  const map = {
    FLOOD: 'a-f-G-E-V',
    FIRE: 'a-f-G-E-F',
    MEDICAL: 'a-f-G-E-M',
    LANDSLIDE: 'a-f-G-E-L',
    STRUCTURE_COLLAPSE: 'a-f-G-E-C',
    OTHER: 'a-f-G',
  };
  return map[disaster] || 'a-f-G';
}

function generateCoTXml(incident) {
  const now = new Date().toISOString();
  const stale = new Date(Date.now() + 3600000).toISOString();
  return `<event version="2.0" uid="SemaSalama.${incident.id}" type="${getCotType(incident.primary_disaster_type)}" time="${now}" start="${now}" stale="${stale}" how="m-g">
  <point lat="${incident.lat}" lon="${incident.lon}" hae="0.0" ce="45.0" le="15.0"/>
  <detail>
    <emergency type="${incident.primary_disaster_type}" urgency="${incident.urgency}"/>
    <contact callsign="INCIDENT_${incident.id}"/>
  </detail>
</event>`;
}
