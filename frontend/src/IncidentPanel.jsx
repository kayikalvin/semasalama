import useIncidentStore from './store';

const urgencyColor = {
  CRITICAL: 'text-red-500',
  MEDIUM: 'text-yellow-500',
  LOW: 'text-blue-400',
};

export default function IncidentPanel() {
  const incidents = useIncidentStore((s) => s.incidents);

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Live Incidents</h2>
      {incidents.length === 0 && <p className="text-gray-400">No incidents yet.</p>}
      <ul className="space-y-2">
        {incidents.map((inc) => (
          <li key={inc.id} className="bg-gray-800 p-3 rounded">
            <span className={`font-bold ${urgencyColor[inc.urgency] || ''}`}>
              {inc.primary_disaster_type}
            </span>
            <div className="text-sm text-gray-300">{inc.geocoded_address}</div>
            <div className="text-xs text-gray-400">{inc.urgency}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}