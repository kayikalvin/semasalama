import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
  ChevronDown,
  Crosshair,
  Navigation,
  CheckCircle2,
  Search,
  Calendar,
} from 'lucide-react';

const urgencyBg = {
  CRITICAL: 'bg-red-500/10',
  MEDIUM: 'bg-amber-500/10',
  LOW: 'bg-blue-500/10',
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
const urgencyBorder = {
  CRITICAL: 'border-red-500/20',
  MEDIUM: 'border-amber-500/20',
  LOW: 'border-blue-500/20',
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
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function IncidentCard({ inc, onSelect }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = disasterIcon[inc.primary_disaster_type] || AlertTriangle;
  const iconCls = disasterColor[inc.primary_disaster_type] || 'text-gray-400 bg-gray-500/10';

  return (
    <div
      className={`rounded-xl border transition-all duration-200 bg-white/[0.02] hover:bg-white/[0.04] ${inc.resolved_status ? 'opacity-50 border-emerald-500/15' : `${urgencyBorder[inc.urgency] || 'border-white/[0.06]'}`}`}
    >
      {/* Collapsed header — always visible */}
      <button
        onClick={() => {
          setExpanded(!expanded);
          onSelect?.(inc);
        }}
        className="w-full text-left p-3 flex items-start gap-3"
      >
        <div className={`p-2 rounded-lg shrink-0 ${iconCls}`}>
          <Icon size={14} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-white truncate">
              {inc.primary_disaster_type?.replace(/_/g, ' ')}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {inc.resolved_status && (
                <span className="flex items-center gap-1 text-[9px] font-medium text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                  <CheckCircle2 size={9} />
                  Resolved
                </span>
              )}
              <ChevronDown
                size={14}
                className={`text-gray-600 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              />
            </div>
          </div>
          <div className="flex items-center gap-2 mt-1">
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
      </button>

      {/* Expanded details */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 pt-0 space-y-2.5 border-t border-white/5 ml-[46px]">
              {/* Location */}
              <div className="flex items-start gap-1.5 pt-2.5">
                <MapPin size={10} className="text-gray-600 mt-0.5 shrink-0" />
                <span className="text-[11px] text-gray-400 leading-relaxed">
                  {inc.geocoded_address || 'Locating...'}
                </span>
              </div>

              {/* Coordinates */}
              {inc.lat && inc.lon && (
                <div className="flex items-center gap-1.5">
                  <Crosshair size={10} className="text-gray-700 shrink-0" />
                  <span className="text-[10px] text-gray-600 font-mono">
                    {inc.lat.toFixed(5)}, {inc.lon.toFixed(5)}
                  </span>
                </div>
              )}

              {/* Time */}
              <div className="flex items-center gap-1.5">
                <Clock size={10} className="text-gray-700 shrink-0" />
                <span className="text-[10px] text-gray-500">
                  {inc.created_at ? new Date(inc.created_at).toLocaleString() : ''}
                </span>
              </div>

              {/* Quick action */}
              <a
                href={`https://www.openstreetmap.org/?mlat=${inc.lat}&mlon=${inc.lon}#map=15/${inc.lat}/${inc.lon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[10px] font-medium text-gray-500 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 transition-all"
              >
                <Navigation size={10} />
                Open in map
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-xl border border-white/[0.06] p-3 space-y-2 animate-pulse">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-white/[0.04] shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-24 rounded bg-white/[0.04]" />
          <div className="flex gap-2">
            <div className="h-5 w-16 rounded-md bg-white/[0.04]" />
            <div className="h-5 w-14 rounded-md bg-white/[0.04]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function IncidentPanel({ onSelectIncident }) {
  const incidents = useIncidentStore((s) => s.incidents);
  const loading = useIncidentStore((s) => s.loading);
  const filterUrgency = useIncidentStore((s) => s.filterUrgency);
  const filterDisaster = useIncidentStore((s) => s.filterDisaster);
  const showResolved = useIncidentStore((s) => s.showResolved);
  const setFilterUrgency = useIncidentStore((s) => s.setFilterUrgency);
  const setFilterDisaster = useIncidentStore((s) => s.setFilterDisaster);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filtered = useMemo(() => incidents.filter((inc) => {
    if (!showResolved && inc.resolved_status) return false;
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const addr = (inc.geocoded_address || '').toLowerCase();
      const type = (inc.primary_disaster_type || '').toLowerCase();
      const landmark = (inc.extracted_landmark || '').toLowerCase();
      if (!addr.includes(q) && !type.includes(q) && !landmark.includes(q)) return false;
    }
    if (dateFrom && new Date(inc.created_at) < new Date(dateFrom)) return false;
    if (dateTo) {
      const end = new Date(dateTo);
      end.setDate(end.getDate() + 1);
      if (new Date(inc.created_at) > end) return false;
    }
    return true;
  }), [incidents, showResolved, filterUrgency, filterDisaster, searchQuery, dateFrom, dateTo]);

  const hasFilters = filterUrgency || filterDisaster || searchQuery || dateFrom || dateTo;
  const clearAll = () => {
    setFilterUrgency(null);
    setFilterDisaster(null);
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Activity size={13} className="text-gray-500" />
          <span className="text-[12px] font-semibold text-gray-300 tracking-wide">
            Incidents
          </span>
        </div>
        <span className="text-[10px] font-medium bg-white/[0.04] text-gray-400 px-2 py-0.5 rounded-full border border-white/[0.06]">
          {filtered.length}
        </span>
      </div>

      {/* Filters */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] space-y-2 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Filter size={10} className="text-gray-600" />
            <span className="text-[10px] font-medium text-gray-600 uppercase tracking-widest">
              Filter
            </span>
          </div>
          {hasFilters && (
            <button onClick={clearAll} className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors">
              Clear all
            </button>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-600" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search incidents..."
            className="w-full pl-7 pr-3 py-1.5 text-[11px] bg-white/[0.03] border border-white/[0.06] rounded-lg text-gray-300 placeholder-gray-600 focus:outline-none focus:border-white/15 transition-colors"
          />
        </div>

        {/* Date range */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Calendar size={10} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-600" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full pl-6 pr-2 py-1.5 text-[10px] bg-white/[0.03] border border-white/[0.06] rounded-lg text-gray-400 focus:outline-none focus:border-white/15 transition-colors [color-scheme:dark]"
              title="From date"
            />
          </div>
          <div className="relative flex-1">
            <Calendar size={10} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-600" />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full pl-6 pr-2 py-1.5 text-[10px] bg-white/[0.03] border border-white/[0.06] rounded-lg text-gray-400 focus:outline-none focus:border-white/15 transition-colors [color-scheme:dark]"
              title="To date"
            />
          </div>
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
                    ? `${urgencyBg[u]} ${urgencyBorder[u]} ${urgencyText[u]}`
                    : 'border-white/[0.04] text-gray-500 hover:border-white/10 hover:text-gray-400 bg-white/[0.02]'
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
          className="w-full text-[11px] bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-gray-300 focus:outline-none focus:border-white/15 transition-colors cursor-pointer"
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
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, delay: i * 0.05 }}
            >
              <SkeletonCard />
            </motion.div>
          ))
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center mb-2">
              <Activity size={18} className="text-gray-700" />
            </div>
            <p className="text-gray-500 text-[13px] font-medium">No incidents</p>
            <p className="text-gray-600 text-[11px] mt-1">
              Emergency reports appear here as they arrive
            </p>
          </div>
        ) : (
          filtered.map((inc, idx) => (
            <motion.div
              key={inc.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, delay: Math.min(idx * 0.03, 0.3) }}
            >
              <IncidentCard inc={inc} onSelect={onSelectIncident} />
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
