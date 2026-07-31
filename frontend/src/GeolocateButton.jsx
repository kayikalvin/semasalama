import { useState } from 'react';
import { useMap } from 'react-leaflet';
import { Crosshair } from 'lucide-react';
import L from 'leaflet';
import useIncidentStore from './store';

export default function GeolocateButton({ className }) {
  const map = useMap();
  const addToast = useIncidentStore((s) => s.addToast);
  const [locating, setLocating] = useState(false);

  const handleLocate = () => {
    if (!navigator.geolocation) {
      addToast?.('Geolocation not available on this device', 'warning');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latlng = [pos.coords.latitude, pos.coords.longitude];
        map.flyTo(latlng, 14, { duration: 1.2 });
        const marker = L.marker(latlng, {
          icon: L.divIcon({
            className: 'custom-marker',
            html: `<div style="width:14px;height:14px;border-radius:50%;background:#3b82f6;border:3px solid rgba(255,255,255,0.9);box-shadow:0 0 16px #3b82f680;"></div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          })
        }).addTo(map);
        marker.bindPopup('Your location').openPopup();
        setTimeout(() => { map.removeLayer(marker); }, 8000);
        setLocating(false);
        addToast?.('Centered on your location', 'info');
      },
      () => {
        addToast?.('Could not get your location. Check permissions.', 'error');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  return (
    <button
      onClick={handleLocate}
      className={`glass rounded-lg p-2 hover:bg-white/10 transition-colors shadow-lg ${locating ? 'animate-pulse' : ''} ${className || ''}`}
      title="Center on my location"
      aria-label="Center map on my current location"
    >
      <Crosshair size={16} className={locating ? 'text-blue-400' : 'text-gray-400'} />
    </button>
  );
}
