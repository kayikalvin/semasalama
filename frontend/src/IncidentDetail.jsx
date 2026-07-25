import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Clock,
  MapPin,
  Crosshair,
  FileCode,
  ExternalLink,
  Copy,
  Check,
  Droplets,
  Flame,
  HeartPulse,
  Mountain,
  Building,
  AlertTriangle,
  Navigation,
  CheckCircle,
} from 'lucide-react';
import useIncidentStore from './store';

const urgencyStyle = {
  CRITICAL: 'bg-red-500/10 text-red-400 border-red-500/20',
  MEDIUM: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  LOW: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
};

const disasterIcon = {
  FLOOD: Droplets,
  FIRE: Flame,
  MEDICAL: HeartPulse,
  LANDSLIDE: Mountain,
  STRUCTURE_COLLAPSE: Building,
  OTHER: AlertTriangle,
};

const disasterAccent = {
  FLOOD: 'from-blue-500/20 to-blue-600/5',
  FIRE: 'from-orange-500/20 to-orange-600/5',
  MEDICAL: 'from-red-500/20 to-red-600/5',
  LANDSLIDE: 'from-amber-500/20 to-amber-600/5',
  STRUCTURE_COLLAPSE: 'from-purple-500/20 to-purple-600/5',
  OTHER: 'from-gray-500/20 to-gray-600/5',
};

function getCotType(disaster) {
  return {
    FLOOD: 'a-f-G-E-V',
    FIRE: 'a-f-G-E-F',
    MEDICAL: 'a-f-G-E-M',
    LANDSLIDE: 'a-f-G-E-L',
    STRUCTURE_COLLAPSE: 'a-f-G-E-C',
    OTHER: 'a-f-G',
  }[disaster] || 'a-f-G';
}

function generateCoTXml(incident) {
  const now = new Date().toISOString();
  const stale = new Date(Date.now() + 3600000).toISOString();
  return `<event version="2.0" uid="SemaSalama.${incident.id}" type="${getCotType(incident.primary_disaster_type)}" time="${now}" start="${now}" stale="${stale}" how="m-g">
  <point lat="${incident.lat}" lon="${incident.lon}" hae="0.0" ce="45.0" le="15.0"/>
  <detail>
    <emergency type="${incident.primary_disaster_type}" urgency="${incident.urgency}"/>
    <contact callsign="INCIDENT_${incident.id}"/>
  </detail>
</event>`;
}

export default function IncidentDetail({ incident, onClose }) {
  const [copied, setCopied] = useState(false);
  const [resolving, setResolving] = useState(false);
  const { resolveIncident, incidents } = useIncidentStore();
  if (!incident) return null;

  const liveIncident = incidents.find((i) => i.id === incident.id) || incident;
  if (liveIncident.resolved_status) {
    onClose();
    return null;
  }

  const Icon = disasterIcon[incident.primary_disaster_type] || AlertTriangle;
  const accent = disasterAccent[incident.primary_disaster_type] || 'from-gray-500/20 to-gray-600/5';

  const handleCopy = () => {
    navigator.clipboard.writeText(generateCoTXml(incident)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="glass rounded-2xl shadow-2xl shadow-black/40 w-[calc(100vw-1.5rem)] sm:w-80 overflow-hidden">
      {/* Gradient header */}
      <div className={`relative bg-gradient-to-br ${accent} px-4 pt-4 pb-3 border-b border-white/5`}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/10">
              <Icon size={18} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold text-white">
                  #{incident.id}
                </span>
                <span
                  className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${urgencyStyle[incident.urgency] || ''}`}
                >
                  {incident.urgency}
                </span>
              </div>
              <span className="text-[12px] text-gray-300 font-medium">
                {incident.primary_disaster_type?.replace(/_/g, ' ')}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {/* Location */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <MapPin size={11} className="text-gray-600" />
            <span className="text-[10px] uppercase tracking-widest text-gray-600 font-semibold">
              Location
            </span>
          </div>
          <p className="text-[13px] text-gray-300 leading-relaxed pl-0.5">
            {incident.geocoded_address || 'Location pending...'}
          </p>
          {incident.lat && incident.lon && (
            <div className="flex items-center gap-1.5 pl-0.5">
              <Crosshair size={10} className="text-gray-700" />
              <span className="text-[11px] text-gray-500 font-mono">
                {incident.lat.toFixed(6)}, {incident.lon.toFixed(6)}
              </span>
            </div>
          )}
        </div>

        {/* Time */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Clock size={11} className="text-gray-600" />
            <span className="text-[10px] uppercase tracking-widest text-gray-600 font-semibold">
              Reported
            </span>
          </div>
          <p className="text-[13px] text-gray-300 pl-0.5">
            {incident.created_at
              ? new Date(incident.created_at).toLocaleString()
              : 'Unknown'}
          </p>
        </div>

        {/* CoT Type */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <FileCode size={11} className="text-gray-600" />
            <span className="text-[10px] uppercase tracking-widest text-gray-600 font-semibold">
              CoT Type
            </span>
          </div>
          <div className="font-mono text-[11px] text-gray-400 bg-white/5 px-3 py-2 rounded-lg border border-white/5">
            {getCotType(incident.primary_disaster_type)}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <a
            href={`https://www.openstreetmap.org/?mlat=${incident.lat}&mlon=${incident.lon}#map=15/${incident.lat}/${incident.lon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-2 text-[12px] font-medium bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white py-2.5 rounded-xl border border-white/5 hover:border-white/10 transition-all duration-200"
          >
            <Navigation size={13} />
            Map
          </a>
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-2 text-[12px] font-medium bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white py-2.5 rounded-xl border border-white/5 hover:border-white/10 transition-all duration-200"
          >
            {copied ? (
              <>
                <Check size={13} className="text-green-400" />
                <span className="text-green-400">Copied</span>
              </>
            ) : (
              <>
                <Copy size={13} />
                CoT XML
              </>
            )}
          </button>
        </div>
        <button
          onClick={async () => {
            setResolving(true);
            const ok = await resolveIncident(incident.id);
            setResolving(false);
            if (ok) onClose();
          }}
          disabled={resolving}
          className="w-full flex items-center justify-center gap-2 text-[12px] font-medium bg-green-500/10 hover:bg-green-500/20 text-green-400 py-2.5 rounded-xl border border-green-500/20 hover:border-green-500/30 transition-all duration-200 disabled:opacity-50"
        >
          <CheckCircle size={13} />
          {resolving ? 'Resolving...' : 'Mark Resolved'}
        </button>
      </div>
    </div>
  );
}
