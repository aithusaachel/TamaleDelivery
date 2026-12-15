/* The Tamale map inside the apps. Needs maplibre-gl, pmtiles and /map/style.js loaded as globals. */
import { CONFIG } from './config.js';
import { bbox } from './geo.js';

let protocolAdded = false;

export function createMap(container, { center = CONFIG.map.center, zoom = 14.6, interactive = true, quiet = false } = {}) {
  if (!protocolAdded) { const p = new pmtiles.Protocol(); maplibregl.addProtocol('pmtiles', p.tile); protocolAdded = true; }
  const origin = location.origin;
  const style = TamaleStyle.build({ tiles: `pmtiles://${origin}/map/tiles/tamale.pmtiles` });
  style.glyphs = `${origin}/map/fonts/{fontstack}/{range}.pbf`;
  if (quiet) {
    // inside the apps the map is a stage, not the star: fewer small pins, softer labels
    style.layers = style.layers.filter((l) => !['poi-3', 'address', 'building-number', 'oneway', 'power', 'structure'].includes(l.id));
    for (const l of style.layers) if (l.id === 'poi-2') l.minzoom = 16;
  }
  const map = new maplibregl.Map({
    container, style, center, zoom, minZoom: 10, maxZoom: 19.5, interactive,
    maxBounds: [[CONFIG.map.bounds[0][0] - 0.1, CONFIG.map.bounds[0][1] - 0.1], [CONFIG.map.bounds[1][0] + 0.1, CONFIG.map.bounds[1][1] + 0.1]],
    attributionControl: false, pitchWithRotate: false, dragRotate: false, touchPitch: false,
    pixelRatio: Math.min(devicePixelRatio || 1, 2), fadeDuration: 150, renderWorldCopies: false, maxTileCacheSize: 400,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '' }), 'bottom-right');
  /* on wide screens the app is a column on the left: whatever padding a screen asks for, keep the
     interesting part of the map in the open area to the right of the column */
  const adapt = (p) => {
    if (!document.body.classList.contains('wide')) return p;
    const col = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--col')) || 420;
    return { top: 60, bottom: 60, left: col + 64, right: 60 };
  };
  for (const fn of ['easeTo', 'flyTo', 'jumpTo', 'fitBounds']) {
    const orig = map[fn].bind(map);
    map[fn] = (a, o, ...rest) => {
      if (fn === 'fitBounds') return orig(a, o && o.padding !== undefined ? { ...o, padding: adapt(o.padding) } : { ...(o || {}), padding: adapt({}) }, ...rest);
      return orig(a && a.padding !== undefined ? { ...a, padding: adapt(a.padding) } : a, o, ...rest);
    };
  }
  const setPad = map.setPadding.bind(map);
  map.setPadding = (p) => setPad(adapt(p));
  addEventListener('resize', () => setPad(adapt(map.getPadding())));
  map.touchZoomRotate.disableRotation();
  map.on('styleimagemissing', (e) => {
    const pin = TamaleStyle.PINS[e.id] || (e.id.startsWith('poi-') && TamaleStyle.PINS['poi-other']);
    if (pin && !map.hasImage(e.id)) map.addImage(e.id, drawPin(pin[0], pin[1]), { pixelRatio: 2 });
  });
  map.on('error', (e) => console.warn('map', e.error && e.error.message));

  const ready = new Promise((r) => (map.loaded() ? r() : map.once('load', r)));
  const api = {
    map, ready,
    markers: {},
    /* a DOM marker that animates between positions */
    marker(id, html, ll, { anchor = 'center', cls = '' } = {}) {
      let m = api.markers[id];
      if (!m) {
        const el = document.createElement('div'); el.className = `mk ${cls}`; el.innerHTML = html;
        m = api.markers[id] = new maplibregl.Marker({ element: el, anchor }).setLngLat(ll).addTo(map);
        el.classList.add('mk-in');
      } else m.setLngLat(ll);
      return m;
    },
    remove(id) { const m = api.markers[id]; if (m) { m.getElement().classList.add('mk-out'); setTimeout(() => m.remove(), 260); delete api.markers[id]; } },
    clear() { Object.values(api.markers).forEach((m) => m.remove()); api.markers = {}; api.route(null); },
    /* rider puck glides to new positions and turns to its heading */
    rider(ll, heading = 0, { id = 'rider', tone = 'indigo' } = {}) {
      const html = `<div class="puck ${tone}"><div class="cone" style="transform:rotate(${heading}deg)"></div><div class="body"><svg viewBox="0 0 256 256" width="20" height="20" fill="#fff">${TamaleStyle_moto}</svg></div></div>`;
      const m = api.markers[id];
      if (!m) { api.marker(id, html, ll); return; }
      const el = m.getElement(); el.querySelector('.cone').style.transform = `rotate(${heading}deg)`;
      glide(m, ll);
    },
    async route(coords, { draw = true, id = 'route', color = '#3A35E0' } = {}) {
      await ready;
      const src = map.getSource(id);
      const data = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords || [] } };
      if (!coords) { if (src) src.setData({ ...data, geometry: { type: 'LineString', coordinates: [] } }); return; }
      if (!src) {
        map.addSource(id, { type: 'geojson', data: { ...data, geometry: { type: 'LineString', coordinates: [] } } });
        map.addLayer({ id: `${id}-case`, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 6, 17, 13] } });
        map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 17, 7] } });
      }
      const s = map.getSource(id);
      if (!draw || coords.length < 3) { s.setData(data); return; }
      // draw the line in over ~0.8s
      const t0 = performance.now(), n = coords.length;
      const step = (t) => { const p = Math.min(1, (t - t0) / 800), e = 1 - Math.pow(1 - p, 3); s.setData({ ...data, geometry: { type: 'LineString', coordinates: coords.slice(0, Math.max(2, Math.ceil(n * e))) } }); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    },
    fit(points, { top = 120, bottom = 360, side = 60, duration = 900, maxZoom = 16.5 } = {}) {
      if (!points.length) return;
      if (points.length === 1) return map.easeTo({ center: points[0], zoom: 16, duration, padding: { top, bottom, left: side, right: side } });
      map.fitBounds(bbox(points), { padding: { top, bottom, left: side, right: side }, duration, maxZoom, easing: (t) => 1 - Math.pow(1 - t, 3) });
    },
    pad(bottom, top = 100) { map.easeTo({ padding: { top, bottom, left: 0, right: 0 }, duration: 500 }); },
  };
  return api;
}

/* smooth marker motion between GPS pings */
function glide(m, to) {
  const from = m.getLngLat(); const t0 = performance.now(), D = 950;
  cancelAnimationFrame(m._glide);
  const step = (t) => { const p = Math.min(1, (t - t0) / D), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    m.setLngLat([from.lng + (to[0] - from.lng) * e, from.lat + (to[1] - from.lat) * e]); if (p < 1) m._glide = requestAnimationFrame(step); };
  m._glide = requestAnimationFrame(step);
}

/* marker markup */
export const pinHtml = {
  pickup: (label = '') => `<div class="pinx pickup"><div class="head"><span class="core"></span></div>${label ? `<div class="tag">${label}</div>` : ''}</div>`,
  dropoff: (label = '') => `<div class="pinx dropoff"><div class="head"><svg viewBox="0 0 256 256" width="16" height="16" fill="#fff"><path d="M232 56v120a8 8 0 0 1-2.76 6c-15.28 13.23-29.89 18-43.82 18-18.91 0-36.57-8.74-53-16.85C105.87 170 82.79 158.61 56 179.77V224a8 8 0 0 1-16 0V56a8 8 0 0 1 2.77-6c36-31.18 68.31-15.21 96.79-1.12C167 62.46 190.79 74.2 218.76 50A8 8 0 0 1 232 56Z"/></svg></div>${label ? `<div class="tag">${label}</div>` : ''}</div>`,
  me: () => `<div class="me-dot"></div>`,
  ghost: () => `<div class="ghost-rider"></div>`,
};

/* the centre pin used when choosing a spot: lifts while the map moves, drops when it stops */
export function centerPin(host, map, onSettle) {
  const el = document.createElement('div'); el.className = 'centerpin';
  el.innerHTML = `<div class="stem"></div><div class="ball"><span></span></div><div class="shadow"></div>`;
  map.getContainer().append(el);
  const place = () => { const pd = map.getPadding(), c = map.getContainer(), h = c.clientHeight, w = c.clientWidth;
    el.style.top = `${pd.top + (h - pd.top - pd.bottom) / 2}px`; el.style.left = `${pd.left + (w - pd.left - pd.right) / 2}px`; };
  place(); map.on('resize', place); map.on('move', place);
  const up = () => el.classList.add('up');
  const down = () => { el.classList.remove('up'); const c = map.getCenter(); onSettle([c.lng, c.lat]); };
  map.on('movestart', up); map.on('moveend', down);
  return () => { map.off('movestart', up); map.off('moveend', down); map.off('resize', place); map.off('move', place); el.remove(); };
}

const TamaleStyle_moto = '<path d="M216,120a41,41,0,0,0-6.6.55l-5.82-15.14A55.64,55.64,0,0,1,216,104a8,8,0,0,0,0-16H196.88L183.47,53.13A8,8,0,0,0,176,48H144a8,8,0,0,0,0,16h26.51l9.23,24H152c-18.5,0-33.5,4.31-43.37,12.46a16,16,0,0,1-16.76,2.07C81.29,97.72,31.13,77.33,26.71,75.6L21,73.36A17.74,17.74,0,0,0,16,72a8,8,0,0,0-2.87,15.46h0c.46.18,47.19,18.3,72.13,29.63a32.15,32.15,0,0,0,33.56-4.29c4.86-4,14.57-8.8,33.19-8.8h18.82a71.74,71.74,0,0,0-24.17,36.59A15.86,15.86,0,0,1,131.32,152H79.2a40,40,0,1,0,0,16h52.12a31.91,31.91,0,0,0,30.74-23.1,56,56,0,0,1,26.59-33.72l5.82,15.13A40,40,0,1,0,216,120ZM40,168H62.62a24,24,0,1,1,0-16H40a8,8,0,0,0,0,16Zm176,16a24,24,0,0,1-15.58-42.23l8.11,21.1a8,8,0,1,0,14.94-5.74L215.35,136l.65,0a24,24,0,0,1,0,48Z"/>';

function drawPin(glyph, color) {
  const S = 30, D = 2, c = document.createElement('canvas'); c.width = c.height = S * D;
  const x = c.getContext('2d'); x.scale(D, D);
  x.shadowColor = 'rgba(20,20,30,0.25)'; x.shadowBlur = 3; x.shadowOffsetY = 1;
  x.beginPath(); x.arc(S / 2, S / 2, 11, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.shadowColor = 'transparent';
  x.beginPath(); x.arc(S / 2, S / 2, 9.4, 0, Math.PI * 2); x.fillStyle = color; x.fill();
  const g = TamaleStyle.GLYPHS[glyph] || TamaleStyle.GLYPHS.other;
  x.save(); x.translate(S / 2 - 6.3, S / 2 - 6.3); x.scale(12.6 / 24, 12.6 / 24);
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = g.w || 2.3; x.lineCap = 'round'; x.lineJoin = 'round';
  (g.s || []).forEach((d) => x.stroke(new Path2D(d))); (g.f || []).forEach((d) => x.fill(new Path2D(d)));
  x.restore();
  return x.getImageData(0, 0, S * D, S * D);
}

/* marker styles injected once */
const css = `
.mk-in { animation: mk-in .5s cubic-bezier(.34,1.56,.64,1) both; }
.mk-out { animation: mk-out .25s ease both; }
@keyframes mk-in { from { opacity: 0; scale: .4; } }
@keyframes mk-out { to { opacity: 0; scale: .6; } }
.pinx { display: flex; flex-direction: column; align-items: center; transform: translateY(-22px); }
.pinx .head { width: 36px; height: 36px; border-radius: 50% 50% 50% 6px; transform: rotate(-45deg); display: grid; place-items: center; border: 3px solid #fff; box-shadow: 0 6px 16px rgba(20,19,15,.28); }
.pinx .head > * { transform: rotate(45deg); }
.pinx.pickup .head { background: #14130F; }
.pinx.pickup .core { width: 10px; height: 10px; border-radius: 50%; background: #fff; }
.pinx.dropoff .head { background: #3A35E0; }
.pinx .tag { position: absolute; top: 46px; white-space: nowrap; padding: 5px 10px; border-radius: 99px; background: #14130F; color: #fff; font: 650 12px/1 Inter, sans-serif; box-shadow: 0 4px 12px rgba(20,19,15,.2); }
.puck { position: relative; width: 44px; height: 44px; display: grid; place-items: center; }
.puck .body { position: relative; z-index: 1; width: 36px; height: 36px; border-radius: 50%; background: #3A35E0; display: grid; place-items: center; border: 3px solid #fff; box-shadow: 0 6px 16px rgba(38,32,181,.4); }
.puck .cone { position: absolute; inset: -14px; transition: transform .9s ease; }
.puck .cone::before { content: ''; position: absolute; left: 50%; top: 0; width: 0; height: 0; transform: translateX(-50%); border-left: 9px solid transparent; border-right: 9px solid transparent; border-bottom: 14px solid #3A35E0; opacity: .9; }
.puck::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: #3A35E0; opacity: .25; animation: ping 2s cubic-bezier(.165,.84,.44,1) infinite; }
.puck.ink .body, .puck.ink .cone::before, .puck.ink::after { background: #14130F; border-bottom-color: #14130F; }
.ghost-rider { width: 14px; height: 14px; border-radius: 50%; background: #3A35E0; border: 2.5px solid #fff; box-shadow: 0 2px 6px rgba(38,32,181,.35); opacity: .75; }
.me-dot { width: 18px; height: 18px; border-radius: 50%; background: #3A35E0; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(58,53,224,.18); }
.centerpin { position: absolute; left: 50%; top: 40%; z-index: 5; pointer-events: none; width: 0; height: 0; }
.centerpin .ball { position: absolute; left: -19px; top: -62px; width: 38px; height: 38px; border-radius: 50%; background: #14130F; display: grid; place-items: center; box-shadow: 0 8px 18px rgba(20,19,15,.3); transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
.centerpin .ball span { width: 12px; height: 12px; border-radius: 50%; background: #fff; }
.centerpin .stem { position: absolute; left: -1.5px; top: -26px; width: 3px; height: 26px; border-radius: 2px; background: #14130F; transition: transform .35s cubic-bezier(.34,1.56,.64,1); transform-origin: bottom; }
.centerpin .shadow { position: absolute; left: -6px; top: -3px; width: 12px; height: 6px; border-radius: 50%; background: rgba(20,19,15,.3); transition: transform .35s cubic-bezier(.34,1.56,.64,1), opacity .35s; }
.centerpin.up .ball { transform: translateY(-14px); }
.centerpin.up .stem { transform: translateY(-14px); }
.centerpin.up .shadow { transform: scale(1.6); opacity: .5; }
.centerpin.dark .ball, .centerpin.dark .stem { background: #3A35E0; }
`;
if (!document.getElementById('mapview-css')) { const s = document.createElement('style'); s.id = 'mapview-css'; s.textContent = css; document.head.append(s); }
