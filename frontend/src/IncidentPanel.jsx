import { motion } from 'framer-motion';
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
  Activity,
  ChevronRight,
} from 'lucide-react';

const urgencyColor = {
  CRITICAL: 'border-red-500/30',
  MEDIUM: 'border-amber-500/30',
  LOW: 'border-blue-500/30',
};

const urgencyBg = {
  CRITICAL: 'bg-red-500/8',
  MEDIUM: 'bg-amber-500/8',
  LOW: 'bg-blue-500/8',
};

const urgencyText = {
  CRITICAL: 'text-red-400',
  MEDIUM: 'text-amber-400',
  LOW: 'text-blue-400',
};

const urgencyDot = {
  CRITICAL: 'bg-red-500',
  MEDIUM: 'bg-amber-500',
  LOW: 'bg-blue-500',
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
  FLOOD: 'text-blue-400 bg-blue-500/10',
  FIRE: 'text-orange-400 bg-orange-500/10',
  MEDICAL: 'text-red-400 bg-red-500/10',
  LANDSLIDE: 'text-amber-400 bg-amber-500/10',
  STRUCTURE_COLLAPSE: 'text-purple-400 bg-purple-500/10',
  OTHER: 'text-gray-400 bg-gray-500/10',
};

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export default function IncidentPanel({ onSelectIncident }) {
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

  const hasFilters = filterUrgency || filterDisaster;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950/50">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Activity size={13} className="text-gray-500" />
          <span className="text-[12px] font-semibold text-gray-300 tracking-wide">
            Incidents
          </span>
        </div>
        <span className="text-[10px] font-medium bg-white/5 text-gray-400 px-2 py-0.5 rounded-full">
          {filtered.length}
        </span>
      </div>

      {/* Filters */}
      <div className="px-4 py-3 border-b border-white/5 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Filter size={10} className="text-gray-600" />
            <span className="text-[10px] font-medium text-gray-600 uppercase tracking-widest">
              Filter
            </span>
          </div>
          {hasFilters && (
            <button
              onClick={() => {
                setFilterUrgency(null);
                setFilterDisaster(null);
              }}
              className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex gap-1.5">
          {['CRITICAL', 'MEDIUM', 'LOW'].map((u) => (
            <button
              key={u}
              onClick={() => setFilterUrgency(filterUrgency === u ? null : u)}
              className={`
                flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border transition-all duration-200
                ${
                  filterUrgency === u
                    ? `${urgencyBg[u]} ${urgencyColor[u]} ${urgencyText[u]}`
                    : 'border-white/5 text-gray-500 hover:border-white/10 hover:text-gray-400'
                }
              `}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${urgencyDot[u]} ${filterUrgency === u ? 'opacity-100' : 'opacity-40'}`} />
              {u.charAt(0) + u.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <select
          value={filterDisaster || ''}
          onChange={(e) => setFilterDisaster(e.target.value || null)}
          className="w-full text-[11px] bg-white/5 border border-white/5 rounded-lg px-3 py-2 text-gray-300 focus:outline-none focus:border-white/15 transition-colors cursor-pointer"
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

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-3">
              <Activity size={20} className="text-gray-700" />
            </div>
            <p className="text-gray-500 text-sm font-medium">No incidents</p>
            <p className="text-gray-600 text-xs mt-1 leading-relaxed">
              Emergency reports will appear here
              <br />
              as they are processed
            </p>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {filtered.map((inc, idx) => {
              const Icon = disasterIcon[inc.primary_disaster_type] || AlertTriangle;
              const iconCls = disasterColor[inc.primary_disaster_type] || 'text-gray-400 bg-gray-500/10';

              return (
                <motion.button
                  key={inc.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.3) }}
                  onClick={() => onSelectIncident?.(inc)}
                  className={`
                    w-full text-left rounded-xl p-3 border transition-all duration-200
                    hover:bg-white/[0.03] hover:border-white/10
                    active:scale-[0.98]
                    ${urgencyColor[inc.urgency] || 'border-white/5'}
                    bg-white/[0.01]
                  `}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg shrink-0 ${iconCls}`}>
                      <Icon size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-white truncate">
                          {inc.primary_disaster_type?.replace(/_/g, ' ')}
                        </span>
                        <ChevronRight size={14} className="text-gray-700 shrink-0" />
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <MapPin size={10} className="text-gray-600 shrink-0" />
                        <span className="text-[11px] text-gray-500 truncate">
                          {inc.geocoded_address || 'Locating...'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md ${urgencyBg[inc.urgency]} ${urgencyText[inc.urgency]}`}>
                          <span className={`w-1 h-1 rounded-full ${urgencyDot[inc.urgency]}`} />
                          {inc.urgency}
                        </span>
                        <div className="flex items-center gap-1 text-gray-600">
                          <Clock size={9} />
                          <span className="text-[10px]">{timeAgo(inc.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
