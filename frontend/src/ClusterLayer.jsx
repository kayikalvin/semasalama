import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

export default function ClusterLayer({ incidents, iconFn, onSelect, urgencyConfig }) {
  const map = useMap();
  const mcgRef = useRef(null);

  useEffect(() => {
    if (!incidents.length) return;

    const mcg = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      iconCreateFunction: (cluster) => {
        const count = cluster.getChildCount();
        let bg = '#3b82f6';
        if (count > 5) bg = '#f59e0b';
        if (count > 15) bg = '#ef4444';
        return L.divIcon({
          html: `<div style="background:${bg}20;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid ${bg}40;box-shadow:0 0 20px ${bg}40;">
            <span style="color:white;font-size:11px;font-weight:700;font-family:Inter,system-ui,sans-serif;">${count}</span>
          </div>`,
          className: 'cluster-icon',
          iconSize: L.point(36, 36),
        });
      },
    });

    incidents.forEach((inc) => {
      if (!inc.lat || !inc.lon) return;
      const marker = L.marker([inc.lat, inc.lon], { icon: iconFn(inc) });
      marker.bindPopup(`
        <div class="min-w-[160px]">
          <div class="flex items-center gap-2 mb-1">
            <span class="w-2 h-2 rounded-full" style="background:${urgencyConfig[inc.urgency]?.color || '#6b7280'}"></span>
            <span class="font-semibold text-white text-[13px]">${inc.primary_disaster_type?.replace(/_/g, ' ') || 'Unknown'}</span>
          </div>
          <div class="text-[11px] font-medium mb-1" style="color:${urgencyConfig[inc.urgency]?.color || '#6b7280'}">${inc.urgency || ''}</div>
          <div class="text-[11px] text-gray-400">${inc.geocoded_address || ''}</div>
        </div>
      `, { className: 'custom-popup' });
      marker.on('click', () => onSelect?.(inc));
      mcg.addLayer(marker);
    });

    map.addLayer(mcg);
    mcgRef.current = mcg;

    return () => { map.removeLayer(mcg); };
  }, [incidents, map, iconFn, onSelect, urgencyConfig]);

  return null;
}
