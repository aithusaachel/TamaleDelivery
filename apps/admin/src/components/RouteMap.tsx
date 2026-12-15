'use client';
/* Pickup, drop-off, the road route between them, and the rider's live position if they're on the job. */
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import TamaleMap from './TamaleMap';
import { browserDb } from '@/lib/supabase/client';

export async function roadRoute(a: [number, number], b: [number, number]) {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`).then((x) => x.json());
    if (r.code === 'Ok') return { km: r.routes[0].distance / 1000, coords: r.routes[0].geometry.coordinates as [number, number][], source: 'road' as const };
  } catch { /* fall through */ }
  const R = 6371, t = Math.PI / 180, dLat = (b[1] - a[1]) * t, dLng = (b[0] - a[0]) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * t) * Math.cos(b[1] * t) * Math.sin(dLng / 2) ** 2;
  return { km: 2 * R * Math.asin(Math.sqrt(h)) * 1.3, coords: [a, b], source: 'estimate' as const };
}

export function drawRoute(map: maplibregl.Map, coords: [number, number][]) {
  const data = { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} } as any;
  const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
  if (src) { src.setData(data); return; }
  map.addSource('route', { type: 'geojson', data });
  map.addLayer({ id: 'route-case', type: 'line', source: 'route', paint: { 'line-color': '#fff', 'line-width': 9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#3A35E0', 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
}

export default function RouteMap({ pickup, dropoff, riderId }: { pickup: [number, number]; dropoff: [number, number]; riderId: string | null }) {
  const rider = useRef<maplibregl.Marker | null>(null);
  useEffect(() => () => { rider.current?.remove(); }, []);
  return (
    <div className="mini-map">
      <TamaleMap className="map" center={pickup} zoom={14} onReady={(map) => {
        const mk = (cls: string) => { const n = document.createElement('div'); n.className = cls; return n; };
        new maplibregl.Marker({ element: mk('mk-pick') }).setLngLat(pickup).addTo(map);
        new maplibregl.Marker({ element: mk('mk-drop') }).setLngLat(dropoff).addTo(map);
        map.fitBounds(new maplibregl.LngLatBounds(pickup, pickup).extend(dropoff), { padding: 60, duration: 0, maxZoom: 16 });
        roadRoute(pickup, dropoff).then((r) => map.getStyle() && drawRoute(map, r.coords));
        if (!riderId) return;
        const sb = browserDb();
        const place = (lng: number, lat: number) => {
          if (!rider.current) { const n = mk('mk-rider busy'); n.textContent = '🛵'; rider.current = new maplibregl.Marker({ element: n }).setLngLat([lng, lat]).addTo(map); }
          else rider.current.setLngLat([lng, lat]);
        };
        sb.from('admin_riders').select('lng, lat').eq('id', riderId).single().then(({ data }) => data?.lng && place(data.lng, data.lat));
        const ch = sb.channel(`rider-${riderId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'rider_live_location', filter: `rider_id=eq.${riderId}` },
          () => sb.from('admin_riders').select('lng, lat').eq('id', riderId).single().then(({ data }) => data?.lng && place(data.lng, data.lat))).subscribe();
        return () => { sb.removeChannel(ch); };
      }} />
    </div>
  );
}
