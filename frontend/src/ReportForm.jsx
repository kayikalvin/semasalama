import { useState, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, useMapEvents, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import { motion } from 'framer-motion';
import { Shield, MapPin, Crosshair, Send, ArrowLeft, Loader2 } from 'lucide-react';
import useIncidentStore from './store';

const disasterTypes = [
  { value: 'FLOOD', label: 'Flood', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  { value: 'FIRE', label: 'Fire', color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' },
  { value: 'MEDICAL', label: 'Medical Emergency', color: 'text-red-400 bg-red-500/10 border-red-500/20' },
  { value: 'LANDSLIDE', label: 'Landslide', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  { value: 'STRUCTURE_COLLAPSE', label: 'Structure Collapse', color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  { value: 'OTHER', label: 'Other', color: 'text-gray-400 bg-gray-500/10 border-gray-500/20' },
];

function LocationMarker({ position, onPositionChange }) {
  useMapEvents({
    click(e) { onPositionChange([e.latlng.lat, e.latlng.lng]); },
  });
  return position ? <Marker position={position} /> : null;
}

function FlyToLocation({ position }) {
  const map = useMap();
  const done = useRef(false);
  if (position && !done.current) {
    map.flyTo(position, 14, { duration: 1 });
    done.current = true;
  }
  return null;
}

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

export default function ReportForm({ onBack }) {
  const addToast = useIncidentStore((s) => s.addToast);
  const [step, setStep] = useState('type');
  const [disasterType, setDisasterType] = useState('');
  const [description, setDescription] = useState('');
  const [position, setPosition] = useState(null);
  const [locationName, setLocationName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleLocate = useCallback(() => {
    if (!navigator.geolocation) {
      addToast('Geolocation not available', 'warning');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
      },
      () => { addToast('Could not get location', 'error'); setLocating(false); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [addToast]);

  const handleSubmit = async () => {
    if (!disasterType || description.length < 10) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/ingest/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disaster_type: disasterType,
          description,
          location_name: locationName || undefined,
          lat: position?.[0],
          lon: position?.[1],
          contact_name: contactName || undefined,
          contact_phone: contactPhone || undefined,
        }),
      });
      if (res.ok) {
        setSubmitted(true);
        addToast('Report submitted successfully', 'success');
      } else {
        const err = await res.json();
        addToast(err.error || 'Failed to submit report', 'error');
      }
    } catch {
      addToast('Network error. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#030712] text-gray-100 p-8">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
            <Send size={28} className="text-emerald-400" />
          </div>
          <h2 className="text-xl font-bold mb-2">Report Submitted</h2>
          <p className="text-gray-400 text-sm mb-6">Emergency services have been notified. Please stay safe and follow instructions from local authorities.</p>
          <button onClick={onBack} className="px-6 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] transition-colors text-sm font-medium">
            Return to map
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden">
      <header className="glass border-b border-white/[0.06] px-4 py-3 flex items-center gap-3 shrink-0">
        <button onClick={onBack} className="p-1.5 rounded-lg hover:bg-white/[0.05] transition-colors" aria-label="Back">
          <ArrowLeft size={18} className="text-gray-400" />
        </button>
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center">
          <Shield size={15} className="text-white" />
        </div>
        <div>
          <h1 className="text-[14px] font-bold gradient-text">Report an Incident</h1>
          <p className="text-[10px] text-gray-500">Your report helps save lives</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Step 1: Disaster Type */}
        {step === 'type' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <p className="text-[13px] text-gray-400">What type of emergency are you reporting?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {disasterTypes.map((dt) => (
                <button
                  key={dt.value}
                  onClick={() => { setDisasterType(dt.value); setStep('details'); }}
                  className={`text-left p-3 rounded-xl border transition-all ${dt.color} hover:scale-[1.02] active:scale-[0.98]`}
                >
                  <span className="text-[13px] font-semibold">{dt.label}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Step 2: Details + Location */}
        {step === 'details' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div>
              <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider mb-1.5 block">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what's happening... (min 10 characters)"
                className="w-full h-28 bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2.5 text-[13px] text-gray-200 placeholder-gray-600 resize-none focus:outline-none focus:border-white/15 transition-colors"
                maxLength={2000}
              />
              <span className="text-[10px] text-gray-600 mt-1 block text-right">{description.length}/2000</span>
            </div>

            <div>
              <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider mb-1.5 block">
                Location <span className="text-gray-600 normal-case">(click the map or use geolocation)</span>
              </label>
              <div className="relative h-48 rounded-xl overflow-hidden border border-white/[0.06]">
                <MapContainer center={[-1.2921, 36.8219]} zoom={6} style={{ height: '100%', width: '100%' }} zoomControl={false} dragging={true}>
                  <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
                  <LocationMarker position={position} onPositionChange={setPosition} />
                  <FlyToLocation position={position} />
                </MapContainer>
                <button
                  onClick={handleLocate}
                  className={`absolute top-2 right-2 z-[1000] glass rounded-lg p-1.5 hover:bg-white/10 transition-colors ${locating ? 'animate-pulse' : ''}`}
                  title="Use my location"
                  aria-label="Use my current location"
                >
                  <Crosshair size={14} className={locating ? 'text-blue-400' : 'text-gray-400'} />
                </button>
              </div>
              {position && (
                <p className="text-[10px] text-gray-600 mt-1 font-mono">
                  {position[0].toFixed(5)}, {position[1].toFixed(5)}
                </p>
              )}
              <input
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="Or type a location name (e.g. 'Nairobi, CBD')"
                className="w-full mt-2 bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2 text-[12px] text-gray-300 placeholder-gray-600 focus:outline-none focus:border-white/15 transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider mb-1.5 block">Your name <span className="text-gray-600 normal-case">(optional)</span></label>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Name"
                  className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2 text-[12px] text-gray-300 placeholder-gray-600 focus:outline-none focus:border-white/15 transition-colors"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider mb-1.5 block">Phone <span className="text-gray-600 normal-case">(optional)</span></label>
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2 text-[12px] text-gray-300 placeholder-gray-600 focus:outline-none focus:border-white/15 transition-colors"
                />
              </div>
            </div>

            <button
              onClick={handleSubmit}
              disabled={description.length < 10 || submitting}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-red-600 to-red-500 text-white font-semibold text-[13px] hover:from-red-500 hover:to-red-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-lg shadow-red-500/20"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              {submitting ? 'Submitting...' : 'Submit Emergency Report'}
            </button>
          </motion.div>
        )}
      </div>

      {/* Step indicator */}
      <div className="flex items-center justify-center gap-1.5 py-3 border-t border-white/[0.06] shrink-0">
        <div className={`w-2 h-2 rounded-full ${step === 'type' ? 'bg-red-500' : 'bg-emerald-500'}`} />
        <div className={`w-2 h-2 rounded-full ${step === 'details' ? 'bg-red-500' : 'bg-white/[0.12]'}`} />
      </div>
    </div>
  );
}
