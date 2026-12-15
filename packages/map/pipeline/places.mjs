// Builds web/data/places.json: every named thing in the Tamale bbox, for search.
// Source: OpenStreetMap via the Overpass API (public data; only the bbox is sent).
// Usage: node pipeline/places.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'web', 'data', 'places.json');
// south, west, north, east (matches tamale.yml bounds)
const BBOX = [9.20, -1.10, 9.65, -0.60];
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const query = `[out:json][timeout:300][bbox:${BBOX.join(',')}];
(
  nwr[name];
  nwr["addr:housenumber"]["addr:street"];
);
out center tags qt;`;

async function fetchOverpass() {
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'tamale-map-builder/1.0' },
        body: 'data=' + encodeURIComponent(query),
      });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.json();
    } catch (e) {
      console.warn(`overpass ${url} failed: ${e.message}`);
    }
  }
  throw new Error('all Overpass endpoints failed');
}

// category -> test(tags). Order matters: first match wins.
const CATS = [
  ['area', t => t.place],
  ['street', t => t.highway && !['bus_stop', 'traffic_signals', 'crossing', 'street_lamp'].includes(t.highway)],
  ['transport', t => t.aeroway || t.railway || t.public_transport || t.highway === 'bus_stop' ||
    ['bus_station', 'taxi', 'fuel', 'parking', 'car_rental', 'ferry_terminal', 'motorcycle_parking'].includes(t.amenity)],
  ['food', t => ['restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'food_court', 'ice_cream', 'biergarten', 'nightclub'].includes(t.amenity) ||
    ['bakery', 'butcher', 'beverages', 'greengrocer', 'convenience', 'confectionery', 'deli', 'water'].includes(t.shop)],
  ['market', t => t.amenity === 'marketplace' || ['supermarket', 'mall', 'department_store', 'wholesale'].includes(t.shop)],
  ['health', t => ['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy', 'veterinary', 'nursing_home'].includes(t.amenity) || t.healthcare || t.shop === 'chemist'],
  ['worship', t => t.amenity === 'place_of_worship' || ['mosque', 'church', 'cathedral', 'chapel', 'shrine'].includes(t.building)],
  ['education', t => ['school', 'university', 'college', 'kindergarten', 'library', 'training', 'driving_school', 'research_institute'].includes(t.amenity) ||
    ['school', 'university', 'college', 'kindergarten'].includes(t.building)],
  ['money', t => ['bank', 'atm', 'bureau_de_change', 'money_transfer', 'mobile_money_agent', 'payment_centre'].includes(t.amenity) || t.shop === 'mobile_money'],
  ['stay', t => ['hotel', 'guest_house', 'hostel', 'motel', 'apartment', 'chalet'].includes(t.tourism)],
  ['gov', t => ['townhall', 'police', 'courthouse', 'post_office', 'fire_station', 'prison', 'embassy', 'customs'].includes(t.amenity) ||
    t.office === 'government' || t.military || t.government],
  ['leisure', t => t.leisure || ['attraction', 'museum', 'zoo', 'viewpoint', 'artwork', 'gallery'].includes(t.tourism) || t.historic ||
    ['cinema', 'theatre', 'community_centre', 'events_venue', 'arts_centre'].includes(t.amenity)],
  ['shop', t => t.shop || t.craft],
  ['office', t => t.office],
  ['service', t => t.amenity || t.man_made || t.power || t.emergency],
  ['water', t => t.natural === 'water' || t.waterway || t.water],
  ['land', t => t.landuse || t.natural],
  ['building', t => t.building],
];
const kindOf = t => t.amenity || t.shop || t.tourism || t.leisure || t.office || t.craft || t.healthcare ||
  t.place || t.highway || t.aeroway || t.railway || t.historic || t.man_made || t.landuse || t.natural ||
  t.waterway || t.building || '';

const r6 = n => Math.round(n * 1e6) / 1e6;

const data = await fetchOverpass();
console.log(`overpass returned ${data.elements.length} elements`);

const out = [];
const streets = new Map(); // name -> {sumLon,sumLat,n,kind}
for (const el of data.elements) {
  const t = el.tags || {};
  const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
  if (lon == null || lat == null) continue;
  const cat = (CATS.find(([, f]) => f(t)) || ['other'])[0];
  let name = t.name || t['name:en'];
  if (!name && t['addr:housenumber'] && t['addr:street']) name = `${t['addr:housenumber']} ${t['addr:street']}`;
  if (!name) continue;
  if (cat === 'street') { // merge street segments by name into one entry
    const s = streets.get(name) || { lon: 0, lat: 0, n: 0, kind: t.highway };
    s.lon += lon; s.lat += lat; s.n++; streets.set(name, s);
    continue;
  }
  const rec = { n: name, c: cat, k: kindOf(t), p: [r6(lon), r6(lat)], id: `${el.type[0]}${el.id}` };
  if (t['alt_name']) rec.a = t['alt_name'];
  if (t['addr:street']) rec.s = t['addr:street'];
  if (t.religion) rec.r = t.religion;
  out.push(rec);
}
for (const [name, s] of streets) {
  out.push({ n: name, c: 'street', k: s.kind, p: [r6(s.lon / s.n), r6(s.lat / s.n)] });
}
out.sort((a, b) => a.n.localeCompare(b.n));

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString(), bbox: BBOX, places: out }));
const counts = out.reduce((m, p) => (m[p.c] = (m[p.c] || 0) + 1, m), {});
console.log(`wrote ${out.length} places to ${OUT}`, counts);
