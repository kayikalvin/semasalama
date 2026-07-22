import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './App.css';
import useIncidentStore from './store';
import IncidentPanel from './IncidentPanel';
import IncidentDetail from './IncidentDetail';
import {
  Shield,
  AlertTriangle,
  Flame,
  HeartPulse,
  Mountain,
  Building,
  HelpCircle,
  Menu,
  X,
} from 'lucide-react';

// Fix Leaflet's default icon paths
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const urgencyColors = {
  CRITICAL: '#ef4444',
  MEDIUM: '#f59e0b',
  LOW: '#3b82f6',
};

function createMarkerIcon(urgency) {
  const color = urgencyColors[urgency] || '#6b7280';
  return L.divIcon({
    className: 'custom-marker',
    html: `<div style="width:16px;height:16px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 0 8px ${color}90;"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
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
    if (focusIncident && focusIncident.lat && focusIncident.lon) {
      map.flyTo([focusIncident.lat, focusIncident.lon], 14, {
        duration: 1.2,
      });
    }
  }, [focusIncident, map]);

  return null;
}

function App() {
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
    socket.on('incident:new', (incident) => {
      addIncident(incident);
    });
    return () => socket.off('incident:new');
  }, []);

  const filtered = incidents.filter((inc) => {
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster)
      return false;
    return true;
  });

  const criticalCount = incidents.filter((i) => i.urgency === 'CRITICAL').length;
  const mediumCount = incidents.filter((i) => i.urgency === 'MEDIUM').length;
  const lowCount = incidents.filter((i) => i.urgency === 'LOW').length;

  return (
    <div className="h-screen flex flex-col bg-gray-950 text-white">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800 px-3 sm:px-4 py-2.5 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            className="lg:hidden text-gray-400 hover:text-white p-1"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {panelOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="w-8 h-8 rounded-lg bg-red-600/90 flex items-center justify-center">
            <Shield size={16} className="text-white" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-base font-bold tracking-tight leading-none">
              Sema-Salama
            </h1>
            <span className="text-[10px] text-gray-500">
              Crisis Intelligence Platform
            </span>
          </div>
          <h1 className="sm:hidden text-sm font-bold">SS</h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-red-400 font-medium hidden sm:inline">
              {criticalCount}
            </span>
            <span className="text-red-400 sm:hidden">{criticalCount}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span className="text-amber-400 hidden sm:inline">
              {mediumCount}
            </span>
            <span className="text-amber-400 sm:hidden">{mediumCount}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            <span className="text-blue-400 hidden sm:inline">{lowCount}</span>
            <span className="text-blue-400 sm:hidden">{lowCount}</span>
          </div>
          <div className="hidden sm:block w-px h-4 bg-gray-700" />
          <span className="text-gray-500 hidden sm:inline">
            {filtered.length} shown
          </span>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 min-h-0 relative">
        {/* Map */}
        <div className="flex-1 relative">
          <MapContainer
            center={[-0.5, 37]}
            zoom={7}
            style={{ height: '100%', width: '100%' }}
            zoomControl={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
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
                  <div className="text-sm min-w-[140px]">
                    <div className="font-semibold text-gray-900">
                      {inc.primary_disaster_type?.replace(/_/g, ' ')}
                    </div>
                    <div
                      className="text-xs font-medium"
                      style={{ color: urgencyColors[inc.urgency] }}
                    >
                      {inc.urgency}
                    </div>
                    <div className="text-gray-500 text-xs mt-1">
                      {inc.geocoded_address}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Legend */}
          <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 bg-gray-900/90 backdrop-blur rounded-lg px-3 py-2 text-[11px] z-[1000] border border-gray-800">
            <div className="font-semibold mb-1.5 text-gray-300">Legend</div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span className="text-gray-400">Critical</span>
            </div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-gray-400">Medium</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span className="text-gray-400">Low</span>
            </div>
          </div>

          {/* Detail overlay */}
          {selectedIncident && (
            <div className="absolute top-3 left-3 z-[1000] max-w-[calc(100vw-2rem)]">
              <IncidentDetail
                incident={selectedIncident}
                onClose={() => setSelectedIncident(null)}
              />
            </div>
          )}
        </div>

        {/* Side panel */}
        <div
          className={`
            ${panelOpen ? 'translate-x-0' : 'translate-x-full'}
            lg:translate-x-0
            fixed lg:static inset-y-0 right-0 top-0
            w-80 sm:w-[340px] lg:w-80
            bg-gray-900 border-l border-gray-800
            flex flex-col shrink-0 z-20
            transition-transform duration-200 ease-in-out
            pt-[45px] lg:pt-0
          `}
        >
          <IncidentPanel
            onSelectIncident={(inc) => {
              setSelectedIncident(inc);
              setFocusIncident(inc);
              setPanelOpen(false);
            }}
          />
        </div>

        {/* Backdrop for mobile panel */}
        {panelOpen && (
          <div
            className="fixed inset-0 bg-black/50 z-10 lg:hidden"
            onClick={() => setPanelOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

export default App;
