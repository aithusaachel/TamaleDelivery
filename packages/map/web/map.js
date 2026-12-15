/* Tamale Map viewer: search, categories, 2D/3D, layers, feature details, pin coordinates. */
(function () {
  const { build, CATS, CAT_EXPR, GROUPS, GLYPHS, PINS, HEIGHT, BASE } = window.TamaleStyle;
  const $ = (id) => document.getElementById(id);

  const TAMALE = [-0.8393, 9.4034];
  const BOUNDS = [[-1.10, 9.20], [-0.60, 9.65]];

  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);

  const style = build();
  style.glyphs = new URL('fonts/{fontstack}/{range}.pbf', location.href).href.replace('%7Bfontstack%7D', '{fontstack}').replace('%7Brange%7D', '{range}');

  const map = new maplibregl.Map({
    container: 'map',
    style,
    center: TAMALE, zoom: 13.2, minZoom: 9, maxZoom: 20,
    maxBounds: [[BOUNDS[0][0] - 0.15, BOUNDS[0][1] - 0.15], [BOUNDS[1][0] + 0.15, BOUNDS[1][1] + 0.15]],
    maxPitch: 72, hash: true, attributionControl: false,
    // speed: cap the drawing resolution on very dense screens, keep more tiles in memory, quick label fades
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    maxTileCacheSize: 600, fadeDuration: 160, renderWorldCopies: false, refreshExpiredTiles: false,
    crossSourceCollisions: false,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
  map.scrollZoom.setWheelZoomRate(1 / 380);
  map.on('error', (e) => console.warn('map:', e.error && e.error.message));
  window.tamaleMap = map;

  // ---------------------------------------------------------------- POI pin icons (drawn once, on demand)
  const DPR = 2;
  function makePin(glyph, color) {
    const S = 30, c = document.createElement('canvas');
    c.width = c.height = S * DPR;
    const x = c.getContext('2d');
    x.scale(DPR, DPR);
    // soft shadow + white ring + coloured disc
    x.shadowColor = 'rgba(20,20,30,0.28)'; x.shadowBlur = 3; x.shadowOffsetY = 1;
    x.beginPath(); x.arc(S / 2, S / 2, 12, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
    x.shadowColor = 'transparent';
    x.beginPath(); x.arc(S / 2, S / 2, 10.4, 0, Math.PI * 2); x.fillStyle = color; x.fill();
    // glyph, 24-grid scaled into the disc
    const g = GLYPHS[glyph] || GLYPHS.other;
    x.save(); x.translate(S / 2 - 7, S / 2 - 7); x.scale(14 / 24, 14 / 24);
    x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = g.w || 2.3; x.lineCap = 'round'; x.lineJoin = 'round';
    (g.s || []).forEach((d) => x.stroke(new Path2D(d)));
    (g.f || []).forEach((d) => x.fill(new Path2D(d)));
    x.restore();
    return x.getImageData(0, 0, S * DPR, S * DPR);
  }
  map.on('styleimagemissing', (e) => {
    const pin = PINS[e.id] || (e.id.startsWith('poi-') && PINS['poi-other']);
    if (pin && !map.hasImage(e.id)) map.addImage(e.id, makePin(pin[0], pin[1]), { pixelRatio: DPR });
  });

  // ---------------------------------------------------------------- toast
  let toastT;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  // ---------------------------------------------------------------- 2D / 3D
  let is3d = false;
  function set3d(on) {
    if (on === is3d) return;
    is3d = on;
    const btn = $('dim');
    btn.textContent = on ? '2D' : '3D';
    btn.setAttribute('aria-label', on ? 'Switch to 2D' : 'Switch to 3D');
    btn.classList.toggle('on', on);
    if (on) {
      map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.94);
      map.setPaintProperty('building-3d', 'fill-extrusion-height', HEIGHT); // animates up (transition in style)
      map.setPaintProperty('building-3d', 'fill-extrusion-base', BASE);
      map.setPaintProperty('building-shadow', 'fill-opacity', 0);
      map.easeTo({ pitch: 60, bearing: map.getBearing() || -20, zoom: Math.max(map.getZoom(), 15.4), duration: 1200, easing: easeInOut });
    } else {
      map.setPaintProperty('building-3d', 'fill-extrusion-height', 0);
      map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0);
      map.setPaintProperty('building-shadow', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, 1]);
      map.easeTo({ pitch: 0, bearing: 0, duration: 900, easing: easeInOut });
    }
  }
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  $('dim').onclick = () => set3d(!is3d);
  map.on('pitchend', () => { if (!is3d && map.getPitch() > 25) set3d(true); }); // tilting also enters 3D

  $('north').onclick = () => map.easeTo({ bearing: 0, pitch: is3d ? map.getPitch() : 0, duration: 600, easing: easeInOut });
  const needle = $('needle');
  map.on('rotate', () => { needle.style.transform = `rotate(${-map.getBearing()}deg)`; });

  // ---------------------------------------------------------------- layers panel
  $('layersBtn').onclick = (e) => { e.stopPropagation(); $('layers').hidden = !$('layers').hidden; };
  document.addEventListener('click', (e) => { if (!e.target.closest('#layers')) $('layers').hidden = true; });
  document.querySelectorAll('#layers input').forEach((box) => {
    box.onchange = () => {
      const vis = box.checked ? 'visible' : 'none';
      GROUPS[box.dataset.group].forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', vis));
    };
  });

  // ---------------------------------------------------------------- my location
  let meMarker;
  $('locate').onclick = () => {
    if (!navigator.geolocation) return toast('Location is not available in this browser');
    navigator.geolocation.getCurrentPosition((p) => {
      const ll = [p.coords.longitude, p.coords.latitude];
      if (!meMarker) { const el = document.createElement('div'); el.className = 'me'; meMarker = new maplibregl.Marker({ element: el }); }
      meMarker.setLngLat(ll).addTo(map);
      const inside = ll[0] > BOUNDS[0][0] && ll[0] < BOUNDS[1][0] && ll[1] > BOUNDS[0][1] && ll[1] < BOUNDS[1][1];
      if (inside) map.flyTo({ center: ll, zoom: 17, speed: 1.6, curve: 1.3 }); else toast('You are outside the Tamale map area');
    }, () => toast('Could not get your location'), { enableHighAccuracy: true, timeout: 10000 });
  };

  // ---------------------------------------------------------------- places / search
  let PLACES = [];
  fetch('data/places.json').then((r) => r.json()).then((d) => {
    PLACES = d.places.map((p) => ({ ...p, key: norm(p.n + ' ' + (p.a || '') + ' ' + (p.s || '')) }));
  }).catch(() => toast('Search index failed to load'));

  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  const CAT_LABEL = { area: 'Neighbourhood', street: 'Street', building: 'Building', office: 'Office', service: 'Service', water: 'Water', land: 'Land' };
  const CAT_GLYPH = { area: 'other', street: 'other', building: 'gov', office: 'gov', service: 'other', water: 'other', land: 'leisure' };
  const catLabel = (c) => (CATS[c] && CATS[c].label) || CAT_LABEL[c] || 'Place';
  const catColor = (c) => (CATS[c] && CATS[c].color) || (c === 'area' ? '#454956' : c === 'street' ? '#9A927F' : '#7A808C');

  function search(q) {
    const nq = norm(q); if (!nq) return [];
    const words = nq.split(' ');
    const scored = [];
    for (const p of PLACES) {
      if (!words.every((w) => p.key.includes(w))) continue;
      let s = 0;
      if (p.key.startsWith(nq)) s += 100; else if (p.key.includes(' ' + nq)) s += 60;
      s += ({ area: 30, market: 25, health: 20, transport: 18, education: 15, street: 12 })[p.c] || 0;
      s -= p.n.length * 0.2;
      scored.push([s, p]);
    }
    return scored.sort((a, b) => b[0] - a[0]).slice(0, 30).map((x) => x[1]);
  }

  // tiny inline SVG of a category glyph, shared with the map pins
  function glyphSvg(name) {
    const g = GLYPHS[name] || GLYPHS.other;
    return `<svg viewBox="0 0 24 24" class="g" aria-hidden="true">${(g.s || []).map((d) => `<path d="${d}" style="stroke-width:${g.w || 2.3}"/>`).join('')}${(g.f || []).map((d) => `<path d="${d}" class="f"/>`).join('')}</svg>`;
  }
  const placeGlyph = (p) => (p.c === 'worship' ? (p.r === 'muslim' ? 'mosque' : p.r === 'christian' ? 'church' : 'worship') : CATS[p.c] ? p.c : CAT_GLYPH[p.c] || 'other');

  const sheet = $('sheet');
  function openSheet(html) { sheet.innerHTML = html; sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('open')); }
  function closeSheet() { sheet.classList.remove('open'); sheet.hidden = true; }

  function renderResults(list, title) {
    if (!list.length) return openSheet(`<p class="empty">No places found. Try a landmark, area or street name.</p>`);
    openSheet((title ? `<h2 class="sh">${title}</h2>` : '') + `<ul class="results">${list.map((p, i) => `
      <li><button data-i="${i}"><span class="badge" style="background:${catColor(p.c)}">${glyphSvg(placeGlyph(p))}</span>
      <span class="t"><b>${esc(p.n)}</b><small>${catLabel(p.c)}${p.k && p.k !== 'yes' && p.c !== 'area' ? ' · ' + esc(pretty(p.k)) : ''}</small></span></button></li>`).join('')}</ul>`);
    sheet.querySelectorAll('.results button').forEach((b) => { b.onclick = () => showPlace(list[+b.dataset.i]); });
  }

  let pin;
  function dropPin(ll, color) {
    if (!pin) { const el = document.createElement('div'); el.className = 'pin'; pin = new maplibregl.Marker({ element: el, anchor: 'bottom' }); }
    pin.getElement().style.setProperty('--c', color || '#2F6BF0');
    pin.setLngLat(ll).addTo(map);
    pin.getElement().classList.remove('drop'); void pin.getElement().offsetWidth; pin.getElement().classList.add('drop');
  }
  function showPlace(p) {
    dropPin(p.p, catColor(p.c));
    map.flyTo({ center: p.p, zoom: p.c === 'area' ? 15.5 : p.c === 'street' ? 16 : 17.3, speed: 1.6, curve: 1.3, essential: true });
    openSheet(`<div class="card"><div class="hd"><span class="badge lg" style="background:${catColor(p.c)}">${glyphSvg(placeGlyph(p))}</span>
      <div><span class="tag">${catLabel(p.c)}${p.k && p.k !== 'yes' && p.c !== 'area' ? ' · ' + esc(pretty(p.k)) : ''}</span><h2>${esc(p.n)}</h2></div></div>
      ${p.a ? `<p class="muted">Also called ${esc(p.a)}</p>` : ''}${p.s ? `<p class="muted">${esc(p.s)}</p>` : ''}
      ${coordRow(p.p)}${p.id ? osmLink({ n: 'node', w: 'way', r: 'relation' }[p.id[0]] + '/' + p.id.slice(1)) : ''}</div>`);
    bindCopy();
  }

  const q = $('q');
  let searchT;
  q.oninput = () => {
    $('qClear').hidden = !q.value; setChip(null);
    clearTimeout(searchT);
    searchT = setTimeout(() => { if (q.value.trim().length >= 2) renderResults(search(q.value)); else if (!q.value) closeSheet(); }, 60);
  };
  $('searchForm').onsubmit = (e) => { e.preventDefault(); const r = search(q.value); if (r.length) showPlace(r[0]); q.blur(); };
  $('qClear').onclick = () => { q.value = ''; $('qClear').hidden = true; closeSheet(); pin && pin.remove(); q.focus(); };
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); }
    if (e.key === 'Escape') { closeSheet(); q.blur(); }
  });

  // ---------------------------------------------------------------- category chips
  const chipCats = ['food', 'market', 'health', 'worship', 'education', 'money', 'transport', 'stay', 'gov', 'leisure', 'shop'];
  $('chips').innerHTML = chipCats.map((c) => `<button role="listitem" data-c="${c}" style="--c:${CATS[c].color}"><span class="badge" style="background:${CATS[c].color}">${glyphSvg(c)}</span>${CATS[c].label}</button>`).join('');
  let activeChip = null;
  const POI_LAYERS = ['poi-0', 'poi-1', 'poi-2', 'poi-3'];
  const baseFilters = {};
  map.on('load', () => POI_LAYERS.forEach((id) => { baseFilters[id] = map.getFilter(id); }));
  function setChip(c) {
    activeChip = c;
    document.querySelectorAll('#chips button').forEach((b) => b.classList.toggle('on', b.dataset.c === c));
    if (!map.isStyleLoaded() && !baseFilters['poi-0']) return;
    POI_LAYERS.forEach((id) => map.setFilter(id, c ? ['all', baseFilters[id], ['==', CAT_EXPR, c]] : baseFilters[id]));
  }
  $('chips').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const c = b.dataset.c === activeChip ? null : b.dataset.c;
    setChip(c);
    if (!c) return closeSheet();
    const list = PLACES.filter((p) => p.c === c).sort((a, b2) => dist(a.p) - dist(b2.p)).slice(0, 40);
    renderResults(list, `${CATS[c].label} nearby`);
    if (map.getZoom() < 14.5) map.easeTo({ zoom: 14.8, duration: 700, easing: easeInOut });
  };
  function dist(p) { const c = map.getCenter(); return (p[0] - c.lng) ** 2 + (p[1] - c.lat) ** 2; }

  // ---------------------------------------------------------------- tap a feature for details
  const CLICKABLE = ['poi-0', 'poi-1', 'poi-2', 'poi-3', 'building', 'building-3d', 'landuse', 'water', 'place-minor', 'place-mid', 'place-major',
    'service-fill', 'minor-fill', 'tertiary-fill', 'secondary-fill', 'primary-fill', 'trunk-fill', 'track', 'path'];
  map.on('click', (e) => {
    if (longPressed) { longPressed = false; return; }
    const layers = CLICKABLE.filter((id) => map.getLayer(id));
    const fs = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers });
    if (!fs.length) { closeSheet(); pin && pin.remove(); return; }
    const order = ['poi', 'place', 'road', 'building', 'water', 'landuse'];
    fs.sort((a, b) => order.indexOf(a.sourceLayer) - order.indexOf(b.sourceLayer));
    showFeature(fs[0], e.lngLat);
  });
  POI_LAYERS.concat(['place-minor', 'place-mid']).forEach((id) => {
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  });

  const LAYER_LABEL = { poi: 'Place', place: 'Area', road: 'Road', building: 'Building', water: 'Water', landuse: 'Land use' };
  function showFeature(f, lngLat) {
    const p = f.properties;
    const ll = f.geometry.type === 'Point' ? f.geometry.coordinates : [lngLat.lng, lngLat.lat];
    const rows = [];
    const add = (k, v) => v !== undefined && v !== null && v !== '' && rows.push(`<tr><th>${k}</th><td>${esc(String(v))}</td></tr>`);
    if (f.sourceLayer === 'road') {
      add('Type', pretty(p.kind)); add('Surface', p.surface !== 'unknown' ? pretty(p.surface) : null); add('Ref', p.ref);
      add('One-way', p.oneway ? 'Yes' : null); add('Lanes', p.lanes); add('Bridge', p.bridge ? 'Yes' : null);
    } else if (f.sourceLayer === 'building') {
      const h = p.height || (p.levels ? p.levels * 3.2 : null);
      add('Type', p.kind !== 'yes' ? pretty(p.kind) : null); add('Floors', p.levels); add('Height', h ? `${Math.round(h)} m` : null);
      add('House number', p.housenumber); add('Roof', p.roof); add('Material', p.material);
    } else if (f.sourceLayer === 'poi') {
      add('Type', pretty(p.kind)); add('Religion', pretty(p.religion)); add('Denomination', pretty(p.denomination)); add('Cuisine', pretty(p.cuisine));
      add('Brand', p.brand); add('Operator', p.operator); add('Phone', p.phone); add('Hours', p.opening_hours);
      add('Address', [p.housenumber, p.street].filter(Boolean).join(' '));
    } else {
      add('Type', pretty(p.kind)); add('Population', p.population);
    }
    const name = p.name || p.name_en;
    const cat = f.sourceLayer === 'poi' ? catOfFeature(p) : null;
    const color = cat ? catColor(cat) : '#5B6170';
    dropPin(ll, color);
    const glyph = cat ? (cat === 'worship' ? (p.religion === 'muslim' ? 'mosque' : p.religion === 'christian' ? 'church' : 'worship') : cat) : null;
    openSheet(`<div class="card"><div class="hd">${glyph ? `<span class="badge lg" style="background:${color}">${glyphSvg(glyph)}</span>` : ''}
      <div><span class="tag">${cat ? catLabel(cat) : LAYER_LABEL[f.sourceLayer] || ''}</span>
      <h2>${esc(name || (p.kind && p.kind !== 'yes' ? pretty(p.kind) : LAYER_LABEL[f.sourceLayer] || 'Feature'))}</h2></div></div>
      ${rows.length ? `<table>${rows.join('')}</table>` : ''}${coordRow(ll)}${p.osm_id ? osmLink(p.osm_id) : ''}</div>`);
    bindCopy();
  }
  function catOfFeature(p) {
    for (const [c, v] of Object.entries(CATS)) if (v.kinds.includes(p.kind)) return c;
    return { shop: 'shop', craft: 'shop', healthcare: 'health', historic: 'leisure', leisure: 'leisure', tourism: 'leisure' }[p.key] || 'other';
  }

  // ---------------------------------------------------------------- long-press / right-click: exact coordinates
  let pressT, longPressed = false;
  function showCoords(lngLat) {
    longPressed = true;
    const ll = [lngLat.lng, lngLat.lat];
    dropPin(ll, '#22252D');
    openSheet(`<div class="card"><span class="tag">Dropped pin</span><h2 class="mono">${fmt(ll)}</h2>${coordRow(ll)}
      <p class="muted">Exact point for a pickup or drop-off.</p></div>`);
    bindCopy();
    setTimeout(() => { longPressed = false; }, 400);
  }
  map.on('contextmenu', (e) => showCoords(e.lngLat));
  map.on('touchstart', (e) => { if (e.originalEvent.touches.length !== 1) return; clearTimeout(pressT); pressT = setTimeout(() => showCoords(e.lngLat), 550); });
  ['touchend', 'touchmove', 'movestart'].forEach((ev) => map.on(ev, () => clearTimeout(pressT)));

  // ---------------------------------------------------------------- helpers
  function fmt(ll) { return `${ll[1].toFixed(6)}, ${ll[0].toFixed(6)}`; }
  function coordRow(ll) { return `<div class="coord"><code>${fmt(ll)}</code><button class="copy" data-v="${fmt(ll)}">Copy</button></div>`; }
  function osmLink(path) { return `<a class="osm" href="https://www.openstreetmap.org/${path}" target="_blank" rel="noopener">View on OpenStreetMap ↗</a>`; }
  function bindCopy() {
    sheet.querySelectorAll('.copy').forEach((b) => { b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(b.dataset.v).then(() => toast('Coordinates copied'), () => toast(b.dataset.v)); }; });
  }
  function pretty(s) { return s ? String(s).replace(/_/g, ' ').replace(/;/g, ', ').replace(/^\w/, (c) => c.toUpperCase()) : s; }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

  // cursor coordinates readout, at most once per frame
  const coords = $('coords');
  let raf = 0, lastLL = null;
  map.on('mousemove', (e) => {
    lastLL = e.lngLat;
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; coords.hidden = false; coords.textContent = `${lastLL.lat.toFixed(5)}, ${lastLL.lng.toFixed(5)}  ·  z${map.getZoom().toFixed(1)}`; });
  });
  map.getCanvas().addEventListener('mouseleave', () => { coords.hidden = true; });

  map.on('load', () => {
    document.body.classList.add('ready');
    if (map.getPitch() > 25) set3d(true);
  });
})();
