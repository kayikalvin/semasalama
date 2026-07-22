import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { motion, AnimatePresence } from 'framer-motion';
import 'leaflet/dist/leaflet.css';
import './App.css';
import useIncidentStore from './store';
import IncidentPanel from './IncidentPanel';
import IncidentDetail from './IncidentDetail';
import {
  Shield,
  Radio,
  Menu,
  X,
  Zap,
  AlertTriangle,
  Waves,
  Flame,
} from 'lucide-react';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const urgencyConfig = {
  CRITICAL: {
    color: '#ef4444',
    bg: 'bg-red-500/10',
    text: 'text-red-400',
    border: 'border-red-500/20',
    glow: 'glow-red',
  },
  MEDIUM: {
    color: '#f59e0b',
    bg: 'bg-amber-500/10',
    text: 'text-amber-400',
    border: 'border-amber-500/20',
    glow: 'glow-amber',
  },
  LOW: {
    color: '#3b82f6',
    bg: 'bg-blue-500/10',
    text: 'text-blue-400',
    border: 'border-blue-500/20',
    glow: 'glow-blue',
  },
};

function createMarkerIcon(urgency) {
  const color = urgencyConfig[urgency]?.color || '#6b7280';
  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;width:20px;height:20px;border-radius:50%;background:${color}30;animation:pulse-ring 2s ease-out infinite;"></div>
        <div style="width:10px;height:10px;border-radius:50%;background:${color};border:2px solid rgba(255,255,255,0.9);box-shadow:0 0 12px ${color}80;position:relative;z-index:1;"></div>
      </div>
    `,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

const socket = io();

function MapEvents({ onSelectIncident, focusIncident }) {
  const map = useMap();
  useEffect(() => {
    map.on('click', () => onSelectIncident(null));
    return () => map.off('click');
  }, [map, onSelectIncident]);

  useEffect(() => {
    if (focusIncident?.lat && focusIncident?.lon) {
      map.flyTo([focusIncident.lat, focusIncident.lon], 14, { duration: 1.2 });
    }
  }, [focusIncident, map]);

  return null;
}

function StatCard({ icon: Icon, label, value, color, pulse }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={`relative flex items-center justify-center w-7 h-7 rounded-lg ${color}/10`}>
        <Icon size={14} className={`${color}`} />
        {pulse && (
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500">
            <span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-75" />
          </span>
        )}
      </div>
      <div>
        <div className="text-[13px] font-semibold leading-none text-white">{value}</div>
        <div className="text-[10px] text-gray-500 mt-0.5">{label}</div>
      </div>
    </div>
  );
}

export default function App() {
  const {
    incidents,
    addIncident,
    fetchIncidents,
    filterUrgency,
    filterDisaster,
  } = useIncidentStore();
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [focusIncident, setFocusIncident] = useState(null);
  const [panelOpen, setPanelOpen] = useState(true);

  useEffect(() => {
    fetchIncidents();
    socket.on('incident:new', (incident) => addIncident(incident));
    return () => socket.off('incident:new');
  }, []);

  const filtered = incidents.filter((inc) => {
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster) return false;
    return true;
  });

  const criticalCount = incidents.filter((i) => i.urgency === 'CRITICAL').length;
  const mediumCount = incidents.filter((i) => i.urgency === 'MEDIUM').length;
  const lowCount = incidents.filter((i) => i.urgency === 'LOW').length;
  const totalToday = incidents.length;

  return (
    <div className="h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden">
      {/* ─── Header ─── */}
      <header className="glass border-b border-white/5 px-3 sm:px-5 py-2.5 flex items-center justify-between shrink-0 z-30 relative">
        {/* Left */}
        <div className="flex items-center gap-3">
          <button
            className="lg:hidden text-gray-400 hover:text-white p-1.5 -ml-1 rounded-lg hover:bg-white/5 transition-colors"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {panelOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow-lg shadow-red-500/20">
                <Shield size={17} className="text-white" strokeWidth={2.5} />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-[#030712]" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-[15px] font-bold tracking-tight leading-none gradient-text">
                Sema-Salama
              </h1>
              <p className="text-[10px] text-gray-500 mt-0.5">
                Real-time crisis intelligence
              </p>
            </div>
            <h1 className="sm:hidden text-sm font-bold gradient-text">SS</h1>
          </div>
        </div>

        {/* Center — stats */}
        <div className="hidden md:flex items-center gap-5">
          <StatCard icon={Zap} label="Critical" value={criticalCount} color="text-red-400" pulse={criticalCount > 0} />
          <div className="w-px h-6 bg-white/5" />
          <StatCard icon={AlertTriangle} label="Medium" value={mediumCount} color="text-amber-400" />
          <div className="w-px h-6 bg-white/5" />
          <StatCard icon={Waves} label="Low" value={lowCount} color="text-blue-400" />
          <div className="w-px h-6 bg-white/5" />
          <StatCard icon={Radio} label="Total" value={totalToday} color="text-gray-400" />
        </div>

        {/* Right — live badge */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            <span className="text-[11px] font-medium text-green-400">LIVE</span>
          </div>
          {/* Mobile stats */}
          <div className="flex md:hidden items-center gap-2">
            <span className="flex items-center gap-1 text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span className="text-red-400 font-medium">{criticalCount}</span>
            </span>
            <span className="flex items-center gap-1 text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span className="text-amber-400">{mediumCount}</span>
            </span>
            <span className="flex items-center gap-1 text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span className="text-blue-400">{lowCount}</span>
            </span>
          </div>
        </div>
      </header>

      {/* ─── Body ─── */}
      <div className="flex flex-1 min-h-0 relative">
        {/* Map */}
        <div className="flex-1 relative">
          <MapContainer
            center={[-1.2921, 36.8219]}
            zoom={7}
            style={{ height: '100%', width: '100%' }}
            zoomControl={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            />
            <MapEvents onSelectIncident={setSelectedIncident} focusIncident={focusIncident} />
            {filtered.map((inc) => (
              <Marker
                key={inc.id}
                position={[inc.lat, inc.lon]}
                icon={createMarkerIcon(inc.urgency)}
                eventHandlers={{
                  click: (e) => {
                    e.originalEvent.stopPropagation();
                    setSelectedIncident(inc);
                  },
                }}
              >
                <Popup>
                  <div className="min-w-[160px]">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ background: urgencyConfig[inc.urgency]?.color }}
                      />
                      <span className="font-semibold text-white text-[13px]">
                        {inc.primary_disaster_type?.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div
                      className="text-[11px] font-medium mb-1"
                      style={{ color: urgencyConfig[inc.urgency]?.color }}
                    >
                      {inc.urgency}
                    </div>
                    <div className="text-[11px] text-gray-400 leading-relaxed">
                      {inc.geocoded_address}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Legend */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute bottom-4 left-3 sm:left-4 glass rounded-xl px-3.5 py-3 z-[1000] shadow-xl"
          >
            <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Legend
            </div>
            <div className="space-y-1.5">
              {Object.entries(urgencyConfig).map(([key, cfg]) => (
                <div key={key} className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: cfg.color, boxShadow: `0 0 8px ${cfg.color}60` }}
                  />
                  <span className="text-[11px] text-gray-400 capitalize">
                    {key.toLowerCase()}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Detail overlay */}
          <AnimatePresence>
            {selectedIncident && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="absolute top-3 left-3 z-[1000] max-w-[calc(100vw-1.5rem)] sm:max-w-sm"
              >
                <IncidentDetail
                  incident={selectedIncident}
                  onClose={() => setSelectedIncident(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ─── Side Panel ─── */}
        {/* Desktop: always visible static sidebar */}
        <div className="hidden lg:flex w-[340px] border-l border-white/5 flex-col shrink-0">
          <IncidentPanel
            onSelectIncident={(inc) => {
              setSelectedIncident(inc);
              setFocusIncident(inc);
            }}
          />
        </div>

        {/* Mobile: slide-in overlay panel */}
        <AnimatePresence>
          {panelOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-20 lg:hidden"
                onClick={() => setPanelOpen(false)}
              />
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                className="fixed inset-y-0 right-0 top-0 w-[85vw] sm:w-[360px] bg-gray-950 border-l border-white/5 flex flex-col shrink-0 z-30 pt-[49px] shadow-2xl lg:hidden"
              >
                <IncidentPanel
                  onSelectIncident={(inc) => {
                    setSelectedIncident(inc);
                    setFocusIncident(inc);
                    setPanelOpen(false);
                  }}
                />
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
