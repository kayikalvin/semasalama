import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './App.css';
import useIncidentStore from './store';
import IncidentPanel from './IncidentPanel';
import IncidentDetail from './IncidentDetail';

// Fix Leaflet's default icon paths
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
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
    html: `<div style="
      width:18px;height:18px;border-radius:50%;
      background:${color};border:2px solid white;
      box-shadow:0 0 6px ${color}80;
    "></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

const socket = io();

function MapEvents({ onSelectIncident }) {
  const map = useMap();
  useEffect(() => {
    map.on('click', () => onSelectIncident(null));
    return () => map.off('click');
  }, [map, onSelectIncident]);
  return null;
}

function App() {
  const { incidents, addIncident, fetchIncidents, filterUrgency, filterDisaster } = useIncidentStore();
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [showPanel, setShowPanel] = useState(true);

  useEffect(() => {
    fetchIncidents();
    socket.on('incident:new', (incident) => {
      addIncident(incident);
    });
    return () => socket.off('incident:new');
  }, []);

  const filtered = incidents.filter((inc) => {
    if (filterUrgency && inc.urgency !== filterUrgency) return false;
    if (filterDisaster && inc.primary_disaster_type !== filterDisaster) return false;
    return true;
  });

  const criticalCount = incidents.filter(i => i.urgency === 'CRITICAL').length;
  const mediumCount = incidents.filter(i => i.urgency === 'MEDIUM').length;
  const lowCount = incidents.filter(i => i.urgency === 'LOW').length;

  return (
    <div className="h-screen flex flex-col bg-gray-950 text-white">
      {/* Top bar */}
      <header className="bg-gray-900 border-b border-gray-800 px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-red-600 flex items-center justify-center font-bold text-sm">SS</div>
          <h1 className="text-lg font-bold tracking-tight">Sema-Salama</h1>
          <span className="text-xs text-gray-400 hidden sm:inline">Crisis Intelligence Platform</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
            <span className="text-red-400 font-medium">{criticalCount} Critical</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
            <span className="text-amber-400">{mediumCount} Medium</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
            <span className="text-blue-400">{lowCount} Low</span>
          </div>
          <span className="text-gray-500">|</span>
          <span className="text-gray-400">{filtered.length} shown</span>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 min-h-0">
        {/* Map */}
        <div className="flex-1 relative">
          <MapContainer center={[-0.5, 37]} zoom={7} style={{ height: '100%', width: '100%' }} zoomControl={false}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapEvents onSelectIncident={setSelectedIncident} />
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
                  <div className="text-sm">
                    <strong className="text-gray-900">{inc.primary_disaster_type?.replace('_', ' ')}</strong>
                    <span className="ml-1" style={{color: urgencyColors[inc.urgency]}}>{inc.urgency}</span>
                    <br />
                    <span className="text-gray-600">{inc.geocoded_address}</span>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Legend */}
          <div className="absolute bottom-4 left-4 bg-gray-900/90 backdrop-blur rounded-lg px-3 py-2 text-xs z-[1000]">
            <div className="font-semibold mb-1 text-gray-300">Legend</div>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="w-3 h-3 rounded-full bg-red-500"></span> CRITICAL
            </div>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="w-3 h-3 rounded-full bg-amber-500"></span> MEDIUM
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-blue-500"></span> LOW
            </div>
          </div>

          {/* Selected incident detail overlay */}
          {selectedIncident && (
            <div className="absolute top-4 left-4 z-[1000]">
              <IncidentDetail incident={selectedIncident} onClose={() => setSelectedIncident(null)} />
            </div>
          )}
        </div>

        {/* Side panel */}
        {showPanel && (
          <div className="w-80 bg-gray-900 border-l border-gray-800 flex flex-col shrink-0">
            <IncidentPanel />
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
