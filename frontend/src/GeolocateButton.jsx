import { useState } from 'react';
import { useMap } from 'react-leaflet';
import { Crosshair } from 'lucide-react';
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
        map.flyTo([pos.coords.latitude, pos.coords.longitude], 14, { duration: 1.2 });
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
