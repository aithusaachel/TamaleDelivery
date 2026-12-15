/* Tamale place search and "describe this point" — same index and rules as the customer app
   (packages/core/places.js), so the console and the apps name places the same way. */
export type Place = { n: string; c: string; k?: string; p: [number, number]; a?: string; key: string };
let PLACES: Place[] | null = null; let loading: Promise<Place[]> | null = null;
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const JUNK = /^[#\d]|gomicron|^\(old\)/i;
const LANDMARK = new Set(['market', 'worship', 'education', 'health', 'money', 'transport', 'stay', 'gov', 'leisure', 'food', 'shop', 'office', 'building']);
export const KIND: Record<string, string> = { area: 'Area', street: 'Street', food: 'Food', market: 'Market', health: 'Health', worship: 'Worship', education: 'School', money: 'Bank', transport: 'Transport', stay: 'Hotel', gov: 'Government', leisure: 'Leisure', shop: 'Shop', office: 'Office', service: 'Service', water: 'Water', land: 'Place', building: 'Building' };
export const km = (a: [number, number], b: [number, number]) => {
  const R = 6371, t = Math.PI / 180, dLat = (b[1] - a[1]) * t, dLng = (b[0] - a[0]) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * t) * Math.cos(b[1] * t) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export function loadPlaces() {
  if (PLACES) return Promise.resolve(PLACES);
  return (loading ||= fetch('/map/places.json').then((r) => r.json()).then((d) => (PLACES = d.places.filter((p: any) => !JUNK.test(p.n)).map((p: any) => ({ ...p, key: norm(`${p.n} ${p.a || ''}`) })))));
}
export async function search(q: string, near?: [number, number]) {
  const all = await loadPlaces(); const nq = norm(q); if (!nq) return [];
  const words = nq.split(' '); const out: [number, Place][] = [];
  for (const p of all) {
    if (!words.every((w) => p.key.includes(w))) continue;
    let s = 0;
    if (p.key.startsWith(nq)) s += 100; else if (p.key.includes(' ' + nq)) s += 55;
    s += ({ area: 30, market: 26, transport: 20, health: 18, education: 14, worship: 12, street: 10 } as Record<string, number>)[p.c] || 0;
    if (near) s -= Math.min(30, km(near, p.p) * 2.5);
    s -= p.n.length * 0.15; out.push([s, p]);
  }
  const seen = new Set<string>();
  return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]).filter((p) => { const k = p.n + p.c; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 12);
}
export async function describe(pt: [number, number]) {
  const all = await loadPlaces();
  let area: Place | null = null, areaD = Infinity, mark: Place | null = null, markD = Infinity, street: Place | null = null, streetD = Infinity;
  for (const p of all) {
    const d = km(pt, p.p);
    if (p.c === 'area' && d < areaD) { areaD = d; area = p; }
    else if (p.c === 'street' && d < streetD) { streetD = d; street = p; }
    else if (LANDMARK.has(p.c) && d < markD) { markD = d; mark = p; }
  }
  const areaName = area && areaD < 2.5 ? area.n : 'Tamale';
  if (mark && markD < 0.06) return { title: mark.n, sub: areaName };
  if (mark && markD < 0.35) return { title: `Near ${mark.n}`, sub: `${Math.round(markD * 1000)} m away · ${areaName}` };
  if (street && streetD < 0.12) return { title: street.n, sub: areaName };
  return { title: areaName, sub: 'Pinned location' };
}
