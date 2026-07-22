import useIncidentStore from './store';

const urgencyColor = {
  CRITICAL: 'text-red-500 bg-red-500/10 border-red-500/30',
  MEDIUM: 'text-amber-500 bg-amber-500/10 border-amber-500/30',
  LOW: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
};

const disasterIcons = {
  FLOOD: '🌊',
  FIRE: '🔥',
  MEDICAL: '🏥',
  LANDSLIDE: '⛰️',
  STRUCTURE_COLLAPSE: '🏚️',
  OTHER: '⚠️',
};

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function IncidentPanel() {
  const incidents = useIncidentStore((s) => s.incidents);
  const filterUrgency = useIncidentStore((s) => s.filterUrgency);
  const filterDisaster = useIncidentStore((s) => s.filterDisaster);
  const setFilterUrgency = useIncidentStore((s) => s.setFilterUrgency);
  const setFilterDisaster = useIncidentStore((s) => s.setFilterDisaster);

  const filtered = incidents.filter((inc) => {
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster) return false;
    return true;
  });

  return (
    <div className="flex flex-col h-full">
      {/* Filters */}
      <div className="p-3 border-b border-gray-800 space-y-2">
        <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Filters</div>
        <div className="flex gap-1.5">
          <button
            onClick={() => setFilterUrgency(filterUrgency === 'CRITICAL' ? null : 'CRITICAL')}
            className={`text-xs px-2 py-1 rounded border transition-colors ${
              filterUrgency === 'CRITICAL'
                ? 'bg-red-500/20 border-red-500 text-red-400'
                : 'border-gray-700 text-gray-400 hover:border-gray-600'
            }`}
          >
            Critical
          </button>
          <button
            onClick={() => setFilterUrgency(filterUrgency === 'MEDIUM' ? null : 'MEDIUM')}
            className={`text-xs px-2 py-1 rounded border transition-colors ${
              filterUrgency === 'MEDIUM'
                ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                : 'border-gray-700 text-gray-400 hover:border-gray-600'
            }`}
          >
            Medium
          </button>
          <button
            onClick={() => setFilterUrgency(filterUrgency === 'LOW' ? null : 'LOW')}
            className={`text-xs px-2 py-1 rounded border transition-colors ${
              filterUrgency === 'LOW'
                ? 'bg-blue-500/20 border-blue-500 text-blue-400'
                : 'border-gray-700 text-gray-400 hover:border-gray-600'
            }`}
          >
            Low
          </button>
          {filterUrgency && (
            <button
              onClick={() => setFilterUrgency(null)}
              className="text-xs px-2 py-1 rounded border border-gray-700 text-gray-500 hover:text-gray-300"
            >
              Clear
            </button>
          )}
        </div>
        <select
          value={filterDisaster || ''}
          onChange={(e) => setFilterDisaster(e.target.value || null)}
          className="w-full text-xs bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-gray-300 focus:outline-none focus:border-gray-500"
        >
          <option value="">All disaster types</option>
          <option value="FLOOD">Flood</option>
          <option value="FIRE">Fire</option>
          <option value="MEDICAL">Medical</option>
          <option value="LANDSLIDE">Landslide</option>
          <option value="STRUCTURE_COLLAPSE">Structure Collapse</option>
          <option value="OTHER">Other</option>
        </select>
      </div>

      {/* Incident list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
          Live Incidents ({filtered.length})
        </div>
        {filtered.length === 0 && (
          <p className="text-gray-500 text-sm text-center py-8">No incidents yet.</p>
        )}
        {filtered.map((inc) => (
          <div
            key={inc.id}
            className={`rounded-lg border p-3 transition-colors hover:bg-gray-800/50 cursor-pointer ${
              urgencyColor[inc.urgency] || 'border-gray-700'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-base">{disasterIcons[inc.primary_disaster_type] || '⚠️'}</span>
                <span className="font-semibold text-sm text-white">
                  {inc.primary_disaster_type?.replace(/_/g, ' ')}
                </span>
              </div>
              <span className="text-[10px] text-gray-500 shrink-0">{timeAgo(inc.created_at)}</span>
            </div>
            <div className="text-xs text-gray-400 mt-1.5 leading-relaxed">
              {inc.geocoded_address || 'Location pending...'}
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">
                {inc.urgency}
              </span>
              {inc.lat && inc.lon && (
                <span className="text-[10px] text-gray-600">
                  {inc.lat.toFixed(4)}, {inc.lon.toFixed(4)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
