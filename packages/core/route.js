/* Road routing. Uses public OSRM (OpenStreetMap road data, the same data as our map) until a
   routing provider is chosen; only the two coordinates are sent. Falls back to a straight-line
   estimate with a typical Tamale road detour factor when offline. Results are cached. */
import { distanceKm } from './geo.js';

const SERVERS = [
  (a, b) => `https://router.project-osrm.org/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`,
  (a, b) => `https://routing.openstreetmap.de/routed-car/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`,
];
const DETOUR = 1.32;
const cache = new Map();
const key = (a, b) => [a, b].map((p) => p.map((v) => v.toFixed(4)).join(',')).join(';');

export async function route(a, b) {
  const k = key(a, b);
  if (cache.has(k)) return cache.get(k);
  try { const s = JSON.parse(localStorage.getItem('td.route.' + k)); if (s) { cache.set(k, s); return s; } } catch {}
  for (const url of SERVERS) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(url(a, b), { signal: ctl.signal }); clearTimeout(t);
      if (!r.ok) continue;
      const j = await r.json();
      const best = j.routes && j.routes[0];
      if (!best) continue;
      const out = { coords: best.geometry.coordinates, km: best.distance / 1000, source: 'osrm' };
      out.coords[0] = a; out.coords[out.coords.length - 1] = b;
      cache.set(k, out);
      try { localStorage.setItem('td.route.' + k, JSON.stringify(out)); } catch {}
      return out;
    } catch { /* try the next server */ }
  }
  const out = { coords: [a, b], km: distanceKm(a, b) * DETOUR, source: 'estimate' };
  cache.set(k, out);
  return out;
}
