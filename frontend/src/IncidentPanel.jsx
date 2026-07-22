import useIncidentStore from './store';
import {
  Droplets,
  Flame,
  HeartPulse,
  Mountain,
  Building,
  AlertTriangle,
  Clock,
  MapPin,
  Filter,
  ChevronDown,
  Activity,
} from 'lucide-react';

const urgencyColor = {
  CRITICAL: 'border-red-500/40 bg-red-500/5',
  MEDIUM: 'border-amber-500/40 bg-amber-500/5',
  LOW: 'border-blue-500/40 bg-blue-500/5',
};

const urgencyText = {
  CRITICAL: 'text-red-400',
  MEDIUM: 'text-amber-400',
  LOW: 'text-blue-400',
};

const disasterIcon = {
  FLOOD: Droplets,
  FIRE: Flame,
  MEDICAL: HeartPulse,
  LANDSLIDE: Mountain,
  STRUCTURE_COLLAPSE: Building,
  OTHER: AlertTriangle,
};

const disasterColor = {
  FLOOD: 'text-blue-400',
  FIRE: 'text-orange-400',
  MEDICAL: 'text-red-400',
  LANDSLIDE: 'text-amber-400',
  STRUCTURE_COLLAPSE: 'text-purple-400',
  OTHER: 'text-gray-400',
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

export default function IncidentPanel({ onSelectIncident }) {
  const incidents = useIncidentStore((s) => s.incidents);
  const filterUrgency = useIncidentStore((s) => s.filterUrgency);
  const filterDisaster = useIncidentStore((s) => s.filterDisaster);
  const setFilterUrgency = useIncidentStore((s) => s.setFilterUrgency);
  const setFilterDisaster = useIncidentStore((s) => s.setFilterDisaster);

  const filtered = incidents.filter((inc) => {
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster)
      return false;
    return true;
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Stats bar */}
      <div className="px-3 py-2.5 border-b border-gray-800 flex items-center gap-2">
        <Activity size={14} className="text-gray-500" />
        <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider">
          Incidents
        </span>
        <span className="ml-auto text-[10px] bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">
          {filtered.length}
        </span>
      </div>

      {/* Filters */}
      <div className="px-3 py-2.5 border-b border-gray-800 space-y-2">
        <div className="flex items-center gap-1.5">
          <Filter size={11} className="text-gray-500" />
          <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">
            Filters
          </span>
          {(filterUrgency || filterDisaster) && (
            <button
              onClick={() => {
                setFilterUrgency(null);
                setFilterDisaster(null);
              }}
              className="ml-auto text-[10px] text-gray-500 hover:text-gray-300 transition-colors"
            >
              Clear all
            </button>
          )}
        </div>
        <div className="flex gap-1.5">
          {['CRITICAL', 'MEDIUM', 'LOW'].map((u) => (
            <button
              key={u}
              onClick={() =>
                setFilterUrgency(filterUrgency === u ? null : u)
              }
              className={`text-[11px] px-2.5 py-1 rounded-md border transition-all ${
                filterUrgency === u
                  ? u === 'CRITICAL'
                    ? 'bg-red-500/15 border-red-500/50 text-red-400'
                    : u === 'MEDIUM'
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-400'
                    : 'bg-blue-500/15 border-blue-500/50 text-blue-400'
                  : 'border-gray-700/50 text-gray-500 hover:border-gray-600 hover:text-gray-400'
              }`}
            >
              {u.charAt(0) + u.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div className="relative">
          <select
            value={filterDisaster || ''}
            onChange={(e) => setFilterDisaster(e.target.value || null)}
            className="w-full text-[11px] bg-gray-800/80 border border-gray-700/50 rounded-md px-2.5 py-1.5 text-gray-300 appearance-none cursor-pointer focus:outline-none focus:border-gray-500 transition-colors"
          >
            <option value="">All types</option>
            <option value="FLOOD">Flood</option>
            <option value="FIRE">Fire</option>
            <option value="MEDICAL">Medical</option>
            <option value="LANDSLIDE">Landslide</option>
            <option value="STRUCTURE_COLLAPSE">Structure Collapse</option>
            <option value="OTHER">Other</option>
          </select>
          <ChevronDown
            size={12}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
          />
        </div>
      </div>

      {/* Incident list */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <Activity size={24} className="text-gray-700 mb-2" />
            <p className="text-gray-500 text-sm">No incidents yet</p>
            <p className="text-gray-600 text-xs mt-1">
              Messages will appear here as they are processed
            </p>
          </div>
        ) : (
          <div className="p-2 space-y-1.5">
            {filtered.map((inc) => {
              const Icon =
                disasterIcon[inc.primary_disaster_type] || AlertTriangle;
              const iconColor =
                disasterColor[inc.primary_disaster_type] || 'text-gray-400';

              return (
                <button
                  key={inc.id}
                  onClick={() => onSelectIncident?.(inc)}
                  className={`w-full text-left rounded-lg border p-3 transition-all hover:bg-gray-800/60 cursor-pointer ${
                    urgencyColor[inc.urgency] || 'border-gray-700/30'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`mt-0.5 p-1.5 rounded-md bg-gray-800/80 ${iconColor}`}
                    >
                      <Icon size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-white truncate">
                          {inc.primary_disaster_type?.replace(/_/g, ' ')}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <Clock size={10} className="text-gray-600" />
                          <span className="text-[10px] text-gray-600">
                            {timeAgo(inc.created_at)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        <MapPin size={10} className="text-gray-600 shrink-0" />
                        <span className="text-[11px] text-gray-500 truncate">
                          {inc.geocoded_address || 'Location pending...'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                            urgencyText[inc.urgency] || 'text-gray-400'
                          } bg-gray-800/80`}
                        >
                          {inc.urgency}
                        </span>
                        {inc.lat && inc.lon && (
                          <span className="text-[10px] text-gray-600 font-mono">
                            {inc.lat.toFixed(3)}, {inc.lon.toFixed(3)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
