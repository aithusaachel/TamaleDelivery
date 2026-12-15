/* Tamale places: search and "what is near this point" from the map's place index. */
import { distanceKm } from './geo.js';

let PLACES = null, loading = null;
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const JUNK = /^[#\d]|gomicron|^\(old\)/i;
const KIND_LABEL = {
  area: 'Area', street: 'Street', food: 'Food', market: 'Market', health: 'Health', worship: 'Worship', education: 'School', money: 'Bank',
  transport: 'Transport', stay: 'Hotel', gov: 'Government', leisure: 'Leisure', shop: 'Shop', office: 'Office', service: 'Service', water: 'Water', land: 'Place', building: 'Building',
};
// which kinds make good spoken landmarks ("near the Central Mosque")
const LANDMARK = new Set(['market', 'worship', 'education', 'health', 'money', 'transport', 'stay', 'gov', 'leisure', 'food', 'shop', 'office', 'building']);

export function loadPlaces() {
  if (PLACES) return Promise.resolve(PLACES);
  return (loading ||= fetch('/map/data/places.json').then((r) => r.json()).then((d) => {
    PLACES = d.places.filter((p) => !JUNK.test(p.n)).map((p) => ({ ...p, key: norm(`${p.n} ${p.a || ''}`) }));
    return PLACES;
  }));
}
export const kindLabel = (c) => KIND_LABEL[c] || 'Place';

export async function search(q, near) {
  const all = await loadPlaces(); const nq = norm(q); if (!nq) return [];
  const words = nq.split(' ');
  const out = [];
  for (const p of all) {
    if (!words.every((w) => p.key.includes(w))) continue;
    let s = 0;
    if (p.key.startsWith(nq)) s += 100; else if (p.key.includes(' ' + nq)) s += 55;
    s += ({ area: 30, market: 26, transport: 20, health: 18, education: 14, worship: 12, street: 10 })[p.c] || 0;
    if (near) s -= Math.min(30, distanceKm(near, p.p) * 2.5);
    s -= p.n.length * 0.15;
    out.push([s, p]);
  }
  // one entry per name+kind (buildings are often split in OSM)
  const seen = new Set();
  return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]).filter((p) => { const k = p.n + p.c; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 20);
}

/* describe a point the way people give directions here: nearest landmark + area */
export async function describe(pt) {
  const all = await loadPlaces();
  let area = null, areaD = Infinity, mark = null, markD = Infinity, street = null, streetD = Infinity;
  for (const p of all) {
    const d = distanceKm(pt, p.p);
    if (p.c === 'area' && d < areaD) { areaD = d; area = p; }
    else if (p.c === 'street' && d < streetD) { streetD = d; street = p; }
    else if (LANDMARK.has(p.c) && d < markD) { markD = d; mark = p; }
  }
  const areaName = area && areaD < 2.5 ? area.n : 'Tamale';
  let title, sub;
  if (mark && markD < 0.06) { title = mark.n; sub = areaName; }
  else if (mark && markD < 0.35) { title = `Near ${mark.n}`; sub = `${Math.round(markD * 1000)} m away · ${areaName}`; }
  else if (street && streetD < 0.12) { title = street.n; sub = areaName; }
  else { title = areaName; sub = 'Pinned location'; }
  return { title, sub, area: areaName, landmark: mark && markD < 0.35 ? mark.n : null };
}

/* well-known spots to suggest before the user types */
export async function popular() {
  const all = await loadPlaces();
  const want = ['Tamale Central Market', 'Tamale Teaching Hospital', 'Tamale Airport', 'Metro Mass Bus Station', 'Tamale Central Mosque', 'Tamale Polytechnic', 'Aboabo Market', 'Lamashegu'];
  return want.map((w) => all.find((p) => p.n.toLowerCase() === w.toLowerCase()) || all.find((p) => p.key.includes(norm(w)))).filter(Boolean);
}
