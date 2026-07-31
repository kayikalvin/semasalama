import { useEffect, useState, lazy, Suspense } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.heat';
import { motion, AnimatePresence } from 'framer-motion';
import 'leaflet/dist/leaflet.css';
import './App.css';
import useIncidentStore from './store';
import IncidentPanel from './IncidentPanel';
import IncidentDetail from './IncidentDetail';
import ClusterLayer from './ClusterLayer';
import GeolocateButton from './GeolocateButton';
import ToastContainer from './ToastContainer';
import BottomSheet from './BottomSheet';
import {
  Shield,
  Radio,
  Zap,
  AlertTriangle,
  Waves,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronUp,
  ChevronDown,
  Settings,
  BarChart3,
  Users,
  Layers,
  Loader2,
  Plus,
} from 'lucide-react';

// ─── #4 Code splitting — lazy load admin panel ────────────────
const DeadLetterAdmin = lazy(() => import('./DeadLetterAdmin'));
const AnalyticsDashboard = lazy(() => import('./AnalyticsDashboard'));
const ResponderManager = lazy(() => import('./ResponderManager'));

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

function createMarkerIcon(urgency, resolved) {
  const color = urgencyConfig[urgency]?.color || '#6b7280';
  const opacity = resolved ? '0.4' : '1';
  const checkmark = resolved
    ? `<div style="position:absolute;top:-4px;right:-4px;width:14px;height:14px;border-radius:50%;background:#10b981;border:2px solid #030712;display:flex;align-items:center;justify-content:center;z-index:2;">
        <svg width="8" height="8" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
       </div>`
    : '';
  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;opacity:${opacity};">
        <div style="position:absolute;width:20px;height:20px;border-radius:50%;background:${color}30;${resolved ? '' : 'animation:pulse-ring 2s ease-out infinite;'}"></div>
        <div style="width:10px;height:10px;border-radius:50%;background:${color};border:2px solid rgba(255,255,255,0.9);box-shadow:0 0 12px ${color}80;position:relative;z-index:1;"></div>
        ${checkmark}
      </div>
    `,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

const ReportForm = lazy(() => import('./ReportForm'));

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

function HeatLayer({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    const heatData = points.map((p) => {
      const intensity = p.urgency === 'CRITICAL' ? 1.0 : p.urgency === 'MEDIUM' ? 0.6 : 0.3;
      return [p.lat, p.lon, intensity];
    });
    const layer = L.heatLayer(heatData, {
      radius: 30,
      blur: 20,
      maxZoom: 10,
      max: 1.0,
      gradient: { 0.2: '#3b82f6', 0.5: '#f59e0b', 0.8: '#ef4444', 1.0: '#ef4444' },
    }).addTo(map);
    return () => { map.removeLayer(layer); };
  }, [points, map]);
  return null;
}

function StatCard({ icon: Icon, label, value, color, bg, pulse }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.04]">
      <div className={`relative flex items-center justify-center w-7 h-7 rounded-lg ${bg}`}>
        <Icon size={13} className={color} />
        {pulse && (
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500">
            <span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-75" />
          </span>
        )}
      </div>
      <div className="flex flex-col">
        <span className="text-[15px] font-bold leading-none text-white tabular-nums">{value}</span>
        <span className="text-[10px] text-gray-500 mt-0.5 font-medium">{label}</span>
      </div>
    </div>
  );
}

function navigate(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export default function App() {
  const [route, setRoute] = useState(window.location.pathname);
  const isReport = route.startsWith('/report');

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const {
    incidents,
    loading,
    addIncident,
    fetchIncidents,
    filterUrgency,
    filterDisaster,
    showResolved,
    setShowResolved,
  } = useIncidentStore();
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [focusIncident, setFocusIncident] = useState(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showResponders, setShowResponders] = useState(false);
  const [mapLayer, setMapLayer] = useState('dark');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showLegend, setShowLegend] = useState(false);

  useEffect(() => {
    fetchIncidents();
    socket.on('incident:new', (incident) => addIncident(incident));
    return () => socket.off('incident:new');
  }, []);

  const filtered = incidents.filter((inc) => {
    if (!showResolved && inc.resolved_status) return false;
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster) return false;
    return true;
  });

  // Auto-clear selected incident if it's no longer visible
  useEffect(() => {
    if (selectedIncident && !filtered.find((f) => f.id === selectedIncident.id)) {
      setSelectedIncident(null);
    }
  }, [filtered, selectedIncident]);

  const activeIncidents = incidents.filter((i) => !i.resolved_status);
  const criticalCount = activeIncidents.filter((i) => i.urgency === 'CRITICAL').length;
  const mediumCount = activeIncidents.filter((i) => i.urgency === 'MEDIUM').length;
  const lowCount = activeIncidents.filter((i) => i.urgency === 'LOW').length;
  const totalToday = activeIncidents.length;

  return (
    <div className="h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden">
      {/* ═══ Main Map View ═══ always in React tree, CSS-hidden when on /report */}
      <div className={`flex-col flex-1 min-h-0 ${isReport ? 'hidden' : 'flex'}`}>
        {/* ─── Header ─── */}
        <header className="glass border-b border-white/[0.06] px-3 sm:px-5 py-2.5 flex items-center justify-between shrink-0 z-30 relative">
          {/* Left */}
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow-lg shadow-red-500/20">
                <Shield size={17} className="text-white" strokeWidth={2.5} />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-[#030712]" />
            </div>
            <div>
              <h1 className="text-[15px] font-bold tracking-tight leading-none gradient-text">
                Sema-Salama
              </h1>
              <p className="text-[10px] text-gray-500 mt-0.5 hidden sm:block">
                Real-time crisis intelligence
              </p>
            </div>
          </div>

          {/* Center — stats */}
          <div className="hidden md:flex items-center gap-2 px-2 py-1 rounded-2xl bg-white/[0.02] border border-white/[0.04]">
            <StatCard icon={Zap} label="Critical" value={criticalCount} color="text-red-400" bg="bg-red-500/10" pulse={criticalCount > 0} />
            <div className="w-px h-8 bg-white/[0.06]" />
            <StatCard icon={AlertTriangle} label="Medium" value={mediumCount} color="text-amber-400" bg="bg-amber-500/10" />
            <div className="w-px h-8 bg-white/[0.06]" />
            <StatCard icon={Waves} label="Low" value={lowCount} color="text-blue-400" bg="bg-blue-500/10" />
            <div className="w-px h-8 bg-white/[0.06]" />
            <StatCard icon={Radio} label="Active" value={totalToday} color="text-gray-400" bg="bg-gray-500/10" />
          </div>

          {/* Right — live badge + admin */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => navigate('/report')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors text-[10px] font-semibold"
              title="Report an incident"
            >
              <Plus size={12} />
              Report
            </button>

            {/* Desktop secondary buttons */}
            <div className="hidden sm:flex items-center gap-1.5">
              <button onClick={() => setShowAnalytics(true)} className="p-2 rounded-lg hover:bg-white/[0.05] text-gray-500 hover:text-gray-300 transition-colors" title="Analytics">
                <BarChart3 size={15} />
              </button>
              <button onClick={() => setShowResponders(true)} className="p-2 rounded-lg hover:bg-white/[0.05] text-gray-500 hover:text-gray-300 transition-colors" title="Responders">
                <Users size={15} />
              </button>
              <button onClick={() => setShowAdmin(true)} className="p-2 rounded-lg hover:bg-white/[0.05] text-gray-500 hover:text-gray-300 transition-colors" title="Dead Letter Queue">
                <Settings size={15} />
              </button>
              <button
                onClick={() => setShowResolved(!showResolved)}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-medium transition-colors ${showResolved ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'hover:bg-white/[0.05] text-gray-500 hover:text-gray-300 border border-transparent'}`}
                title={showResolved ? 'Hide resolved incidents' : 'Show resolved incidents'}
              >
                {showResolved ? 'Resolved ON' : 'Resolved OFF'}
              </button>
            </div>

            {/* Mobile more menu trigger — just the button */}
            <div className="sm:hidden">
              <button
                onClick={() => setShowMobileMenu(!showMobileMenu)}
                className="p-2 rounded-lg hover:bg-white/[0.05] text-gray-500 transition-colors"
                title="More options"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="8" cy="3" r="1" />
                  <circle cx="8" cy="8" r="1" />
                  <circle cx="8" cy="13" r="1" />
                </svg>
              </button>
            </div>

            {/* LIVE badge — desktop */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
              </span>
              <span className="text-[11px] font-medium text-green-400">LIVE</span>
            </div>

            {/* Mobile stats dots */}
            <div className="flex sm:hidden items-center gap-1">
              <span className="flex items-center gap-0.5 text-[9px] font-medium px-1 py-0.5 rounded-md bg-red-500/10">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                <span className="text-red-400">{criticalCount}</span>
              </span>
              <span className="flex items-center gap-0.5 text-[9px] font-medium px-1 py-0.5 rounded-md bg-amber-500/10">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span className="text-amber-400">{mediumCount}</span>
              </span>
              <span className="flex items-center gap-0.5 text-[9px] font-medium px-1 py-0.5 rounded-md bg-blue-500/10">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                <span className="text-blue-400">{lowCount}</span>
              </span>
            </div>
          </div>
        </header>

        {/* ─── Body ─── */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row relative">
          {/* Map — flex-1 always takes remaining space */}
          <div className="flex-1 min-h-0 min-w-0 relative">
            <MapContainer
              center={[-1.2921, 36.8219]}
              zoom={7}
              style={{ height: '100%', width: '100%' }}
              zoomControl={false}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
                url={mapLayer === 'satellite'
                  ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
                  : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
                }
              />
              <MapEvents onSelectIncident={setSelectedIncident} focusIncident={focusIncident} />
              {showHeatmap && <HeatLayer points={filtered} />}
              <ClusterLayer
                incidents={filtered}
                iconFn={createMarkerIcon}
                onSelect={(inc) => setSelectedIncident(inc)}
                urgencyConfig={urgencyConfig}
              />
              <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 1000, display: 'flex', gap: 6 }}>
                <GeolocateButton />
                <button onClick={() => setPanelCollapsed(!panelCollapsed)} className="glass rounded-lg p-2 hover:bg-white/10 transition-colors shadow-lg" title={panelCollapsed ? 'Show panel' : 'Hide panel'}>
                  <span className="hidden lg:block">{panelCollapsed ? <PanelLeftOpen size={16} className="text-gray-400" /> : <PanelLeftClose size={16} className="text-gray-400" />}</span>
                  <span className="lg:hidden">{panelCollapsed ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}</span>
                </button>
              </div>
            </MapContainer>

            {/* Legend + Layer controls — collapsible floating button */}
            <div className="absolute bottom-3 left-3 z-[1000]">
              {/* Toggle button */}
              <button
                onClick={() => setShowLegend(!showLegend)}
                className="glass rounded-xl px-3 py-2.5 shadow-xl hover:bg-white/[0.08] transition-colors flex items-center gap-2"
                title="Toggle legend and layers"
              >
                <Layers size={14} className="text-gray-400" />
                <span className="text-[10px] font-medium text-gray-400 hidden sm:inline">Layers</span>
              </button>

              {/* Backdrop for mobile */}
              {showLegend && <div className="fixed inset-0 z-40" onClick={() => setShowLegend(false)} />}

              {/* Popover */}
              {showLegend && (
                <div className="absolute bottom-full left-0 mb-2 flex flex-col sm:flex-row gap-2 min-w-[160px] z-50">
                  <div className="glass rounded-xl px-3 py-2.5 shadow-xl">
                    <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Layers</div>
                    <div className="space-y-1">
                      <button onClick={() => setMapLayer(mapLayer === 'dark' ? 'satellite' : 'dark')} className="flex items-center gap-2 text-[10px] text-gray-400 hover:text-white transition-colors w-full">
                        <Layers size={10} /> {mapLayer === 'dark' ? 'Satellite' : 'Dark'}
                      </button>
                      <button onClick={() => setShowHeatmap(!showHeatmap)} className={`flex items-center gap-2 text-[10px] transition-colors w-full ${showHeatmap ? 'text-orange-400' : 'text-gray-400 hover:text-white'}`}>
                        <span className="w-2 h-2 rounded-full" style={{ background: showHeatmap ? '#f59e0b' : '#6b7280' }} /> Heatmap
                      </button>
                    </div>
                  </div>
                  <div className="glass rounded-xl px-3 py-2.5 shadow-xl">
                    <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Legend</div>
                    <div className="space-y-1.5">
                      {Object.entries(urgencyConfig).map(([key, cfg]) => (
                        <div key={key} className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ background: cfg.color, boxShadow: `0 0 6px ${cfg.color}60` }} />
                          <span className="text-[10px] text-gray-400 capitalize">{key.toLowerCase()}</span>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 pt-1 border-t border-white/[0.06]">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-[10px] text-gray-400">Resolved</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Loading indicator */}
            {loading && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] glass rounded-full px-3 py-1.5 flex items-center gap-2 shadow-lg">
                <Loader2 size={12} className="text-blue-400 animate-spin" />
                <span className="text-[10px] text-gray-400 font-medium">Loading incidents...</span>
              </div>
            )}

            {/* Detail overlay */}
            <AnimatePresence>
              {selectedIncident && (
                <motion.div initial={{ opacity: 0, scale: 0.95, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -10 }} transition={{ duration: 0.2, ease: 'easeOut' }} className="absolute left-1/2 -translate-x-1/2 bottom-3 sm:top-3 sm:left-3 sm:translate-x-0 sm:bottom-auto z-[1000] w-[calc(100vw-1.5rem)] max-w-sm">
                  <IncidentDetail incident={selectedIncident} onClose={() => setSelectedIncident(null)} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop panel — side panel */}
          <div
            className="hidden lg:flex shrink-0 bg-gray-950 lg:border-l border-white/[0.06] overflow-hidden transition-[width] duration-300 ease-in-out flex-col min-h-0"
            style={{ width: panelCollapsed ? 0 : 340 }}
          >
            <div className="h-full w-[340px] flex flex-col min-h-0">
              <IncidentPanel
                onSelectIncident={(inc) => {
                  setSelectedIncident(inc);
                  setFocusIncident(inc);
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile more menu — at root level to avoid clipping */}
      {showMobileMenu && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setShowMobileMenu(false)} />
          <div className="fixed right-3 top-14 z-[9999] w-44 glass rounded-xl border border-white/[0.06] shadow-2xl py-1 overflow-hidden">
            <button onClick={() => { setShowMobileMenu(false); setShowAnalytics(true); }} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-gray-300 hover:bg-white/[0.05] transition-colors">
              <BarChart3 size={14} className="text-gray-500" /> Analytics
            </button>
            <button onClick={() => { setShowMobileMenu(false); setShowResponders(true); }} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-gray-300 hover:bg-white/[0.05] transition-colors">
              <Users size={14} className="text-gray-500" /> Responders
            </button>
            <button onClick={() => { setShowMobileMenu(false); setShowAdmin(true); }} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-gray-300 hover:bg-white/[0.05] transition-colors">
              <Settings size={14} className="text-gray-500" /> Dead Letter
            </button>
            <div className="border-t border-white/[0.06] my-1" />
            <button onClick={() => { setShowMobileMenu(false); setShowResolved(!showResolved); }} className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] transition-colors ${showResolved ? 'text-emerald-400' : 'text-gray-300 hover:bg-white/[0.05]'}`}>
              <span className={`w-3 h-3 rounded border flex items-center justify-center ${showResolved ? 'bg-emerald-500 border-emerald-500' : 'border-gray-600'}`}>
                {showResolved && <svg viewBox="0 0 12 12" fill="none" stroke="white" strokeWidth="3"><path d="M2 6l3 3 5-5" /></svg>}
              </span> Resolved
            </button>
          </div>
        </>
      )}

      {/* ═══ Report Form ═══ */}
      {isReport && (
        <div className="flex-1 min-h-0">
          <Suspense fallback={
            <div className="h-screen flex items-center justify-center bg-[#030712]">
              <Loader2 size={24} className="text-gray-500 animate-spin" />
            </div>
          }>
            <ReportForm onBack={() => navigate('/')} />
          </Suspense>
        </div>
      )}

      {/* Mobile bottom sheet */}
      <BottomSheet collapsed={panelCollapsed} onToggle={setPanelCollapsed}>
        <IncidentPanel
          onSelectIncident={(inc) => {
            setSelectedIncident(inc);
            setFocusIncident(inc);
          }}
        />
      </BottomSheet>

      {/* ─── #4 Code-split admin modal ─── */}
      <AnimatePresence>
        {showAdmin && (
          <Suspense fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <div className="text-gray-400 text-sm">Loading...</div>
            </div>
          }>
            <DeadLetterAdmin onClose={() => setShowAdmin(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      {/* ─── Analytics modal ─── */}
      <AnimatePresence>
        {showAnalytics && (
          <Suspense fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <div className="text-gray-400 text-sm">Loading...</div>
            </div>
          }>
            <AnalyticsDashboard onClose={() => setShowAnalytics(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      {/* ─── Responder manager modal ─── */}
      <AnimatePresence>
        {showResponders && (
          <Suspense fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <div className="text-gray-400 text-sm">Loading...</div>
            </div>
          }>
            <ResponderManager onClose={() => setShowResponders(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      <ToastContainer />
    </div>
  );
}
