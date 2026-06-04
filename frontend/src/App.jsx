import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import useIncidentStore from './store';
import IncidentPanel from './IncidentPanel';

// Fix Leaflet's default icon paths (Vite/webpack often breaks them)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const socket = io();

function App() {
  const { incidents, addIncident, fetchIncidents } = useIncidentStore();

  useEffect(() => {
    fetchIncidents();                    // load existing incidents on mount
    socket.on('incident:new', (incident) => {
      addIncident(incident);
    });
    return () => socket.off('incident:new');
  }, []);

  return (
    <div style={{ display: 'flex', height: '100vh' }}>
      <div style={{ flex: 3 }}>
        <MapContainer center={[-0.5, 37]} zoom={7} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {incidents.map((inc) => (
            <Marker key={inc.id} position={[inc.lat, inc.lon]}>
              <Popup>
                <strong>{inc.primary_disaster_type}</strong> – {inc.urgency}<br />
                {inc.geocoded_address}
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <div style={{ flex: 1, background: '#1e293b', color: 'white', overflowY: 'auto' }}>
        <IncidentPanel />
      </div>
    </div>
  );
}

export default App;