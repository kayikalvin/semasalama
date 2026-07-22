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
} from 'lucide-react';
import { useState } from 'react';

const urgencyBadge = {
  CRITICAL: 'bg-red-500/15 text-red-400 border border-red-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  LOW: 'bg-blue-500/15 text-blue-400 border border-blue-500/30',
};

const disasterIcon = {
  FLOOD: Droplets,
  FIRE: Flame,
  MEDICAL: HeartPulse,
  LANDSLIDE: Mountain,
  STRUCTURE_COLLAPSE: Building,
  OTHER: AlertTriangle,
};

export default function IncidentDetail({ incident, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!incident) return null;

  const Icon = disasterIcon[incident.primary_disaster_type] || AlertTriangle;

  const handleCopy = () => {
    const xml = generateCoTXml(incident);
    navigator.clipboard.writeText(xml).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="bg-gray-900/95 backdrop-blur border border-gray-700/60 rounded-xl shadow-2xl w-[calc(100vw-2rem)] sm:w-80 max-h-[60vh] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-gray-800/80">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-gray-800">
            <Icon size={14} className="text-gray-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">
                #{incident.id}
              </span>
              <span
                className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                  urgencyBadge[incident.urgency] || ''
                }`}
              >
                {incident.urgency}
              </span>
            </div>
            <span className="text-[11px] text-gray-500">
              {incident.primary_disaster_type?.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-gray-300 transition-colors p-1 rounded-md hover:bg-gray-800"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="p-3 space-y-3 overflow-y-auto max-h-[calc(60vh-52px)]">
        {/* Location */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <MapPin size={11} className="text-gray-600" />
            <span className="text-[10px] uppercase tracking-wider text-gray-600 font-medium">
              Location
            </span>
          </div>
          <div className="text-[13px] text-gray-300 leading-relaxed">
            {incident.geocoded_address || 'Location pending...'}
          </div>
          {incident.lat && incident.lon && (
            <div className="flex items-center gap-1.5 mt-1">
              <Crosshair size={10} className="text-gray-600" />
              <span className="text-[11px] text-gray-500 font-mono">
                {incident.lat.toFixed(6)}, {incident.lon.toFixed(6)}
              </span>
            </div>
          )}
        </div>

        {/* Timestamp */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <Clock size={11} className="text-gray-600" />
            <span className="text-[10px] uppercase tracking-wider text-gray-600 font-medium">
              Reported
            </span>
          </div>
          <div className="text-[13px] text-gray-300">
            {incident.created_at
              ? new Date(incident.created_at).toLocaleString()
              : 'Unknown'}
          </div>
        </div>

        {/* CoT Type */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <FileCode size={11} className="text-gray-600" />
            <span className="text-[10px] uppercase tracking-wider text-gray-600 font-medium">
              CoT Type
            </span>
          </div>
          <div className="text-[11px] text-gray-400 font-mono bg-gray-800/80 px-2.5 py-1.5 rounded-md border border-gray-700/40">
            {getCotType(incident.primary_disaster_type)}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <a
            href={`https://www.openstreetmap.org/?mlat=${incident.lat}&mlon=${incident.lon}#map=15/${incident.lat}/${incident.lon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 text-[11px] bg-gray-800/80 hover:bg-gray-700/80 text-gray-400 hover:text-gray-200 py-2 rounded-lg border border-gray-700/40 transition-all"
          >
            <ExternalLink size={12} />
            <span>OpenStreetMap</span>
          </a>
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-1.5 text-[11px] bg-gray-800/80 hover:bg-gray-700/80 text-gray-400 hover:text-gray-200 py-2 rounded-lg border border-gray-700/40 transition-all"
          >
            {copied ? (
              <>
                <Check size={12} className="text-green-400" />
                <span className="text-green-400">Copied</span>
              </>
            ) : (
              <>
                <Copy size={12} />
                <span>Copy CoT</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function getCotType(disaster) {
  const map = {
    FLOOD: 'a-f-G-E-V',
    FIRE: 'a-f-G-E-F',
    MEDICAL: 'a-f-G-E-M',
    LANDSLIDE: 'a-f-G-E-L',
    STRUCTURE_COLLAPSE: 'a-f-G-E-C',
    OTHER: 'a-f-G',
  };
  return map[disaster] || 'a-f-G';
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
