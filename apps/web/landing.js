/* Tamale Delivery: landing page motion.
   One requestAnimationFrame loop reads the scroll once per frame and drives every scroll-linked
   effect; IntersectionObserver handles one-shot reveals. Heavy things (the map, the live app
   iframes) only load when the reader gets near them. */
import { icon } from '/design/icons.js';
import { mascot, lookAt, setMood } from '/design/mascot.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------------------------------------------------------------- assets into the markup */
$$('[data-icon]').forEach((el) => { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon, { weight: 'fill', size: el.classList.contains('note-ic') ? 22 : 18 })); });
$$('[data-mascot]').forEach((el) => { el.innerHTML = mascot({ mood: el.dataset.mascot, size: Number(el.dataset.size) || 120 }); });

/* split headings into masked lines at each <br> */
$$('.split').forEach((h) => {
  const lines = h.innerHTML.split(/<br\s*\/?>/i).map((l) => l.trim()).filter(Boolean);
  h.innerHTML = lines.map((l) => `<span class="sl"><span>${l}</span></span>`).join('');
});

/* manifesto: wrap each word (outside the chips) so it can light up */
const mText = $('[data-words]');
if (mText) {
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) frag.append(part);
          else { const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.append(s); }
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && !n.classList.contains('chip')) walk(n);
    });
  };
  walk(mText);
}
const words = $$('.manifesto-text .w, .manifesto-text .chip');

/* hero rider: a filled motorbike inside the dark puck */
const riderG = $('#heroRider');
if (riderG) {
  riderG.querySelector('.rider-ic').remove();
  riderG.insertAdjacentHTML('beforeend', icon('motorcycle', { weight: 'fill', size: 22 }).replace('<svg ', '<svg x="-11" y="-11" fill="#FFB21C" '));
}

/* ---------------------------------------------------------------- loader */
const countEl = $('.loader-count span');
const t0 = performance.now();
const minTime = calm ? 0 : 1300;
const ready = Promise.all([document.fonts.ready, new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true })))]);
let isReady = false; ready.then(() => (isReady = true));
(function tick() {
  const t = performance.now() - t0;
  let p = clamp(t / minTime);
  if (!isReady) p = Math.min(p, 0.9);
  countEl.textContent = Math.round((1 - Math.pow(1 - p, 3)) * 100);
  if (p < 1 || !isReady) return requestAnimationFrame(tick);
  document.body.classList.add('loaded');
  document.body.classList.remove('is-loading');
  setTimeout(() => $$('.note').forEach((n, i) => setTimeout(() => n.classList.add('in'), i * 260)), 900);
  setTimeout(() => $('.loader')?.remove(), 1600);
})();

/* ---------------------------------------------------------------- one-shot reveals */
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in'); io.unobserve(e.target);
  if (e.target.dataset.count !== undefined) countUp(e.target);
}), { rootMargin: '0px 0px -12% 0px' });
$$('.split, .reveal-up, .riders, .foot, [data-count]').forEach((el) => { if (!el.closest('.hero')) io.observe(el); });
$$('.hero .reveal-up').forEach((el) => el.classList.add('in'));

function countUp(el) {
  const to = Number(el.dataset.count), pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
  const fmt = (v) => pre + (el.dataset.sep !== undefined ? Math.round(v).toLocaleString('en-GB') : Math.round(v)) + suf;
  if (calm) { el.textContent = fmt(to); return; }
  const start = performance.now(), dur = 1600;
  (function f(now) { const p = clamp((now - start) / dur); el.textContent = fmt(to * (1 - Math.pow(1 - p, 4))); if (p < 1) requestAnimationFrame(f); })(start);
}

/* ---------------------------------------------------------------- pointer: cursor, parallax, mascot eyes, magnets */
const cursor = $('.cursor'), cLabel = $('.cursor-label');
let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
const heroMascot = $('.hero-mascot');
addEventListener('pointermove', (e) => {
  mx = e.clientX; my = e.clientY;
  cursor.classList.add('show');
}, { passive: true });
document.addEventListener('pointerleave', () => cursor.classList.remove('show'));
$$('[data-cursor]').forEach((el) => {
  el.addEventListener('pointerenter', () => { if (!el.dataset.cursor) return; cLabel.textContent = el.dataset.cursor; cursor.classList.add('big'); });
  el.addEventListener('pointerleave', () => cursor.classList.remove('big'));
});
if (fine && !calm) $$('.magnetic').forEach((b) => {
  b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`; });
  b.addEventListener('pointerleave', () => (b.style.transform = ''));
});

/* the hero parcel gets happy when you hover the main button */
$('.hero-ctas .btn-ink')?.addEventListener('pointerenter', () => heroMascot && setMood(heroMascot, 'happy'));
$('.hero-ctas .btn-ink')?.addEventListener('pointerleave', () => heroMascot && setMood(heroMascot, 'idle'));

/* ---------------------------------------------------------------- nav */
const nav = $('.nav');
let lastY = scrollY;
const darkSections = $$('[data-tone="ink"], [data-tone="night"], [data-tone="laterite"]');

/* ---------------------------------------------------------------- how it works: active step */
const steps = $$('.step'), screens = $$('.screen'), howN = $('.how-count .n');
let activeStep = -1;
function setStep(i) {
  if (i === activeStep) return; activeStep = i;
  steps.forEach((s, k) => s.classList.toggle('on', k === i));
  screens.forEach((s, k) => { s.classList.toggle('on', k === i); if (k === i) s.querySelectorAll('.typing, .ui-route path, .ui-code span').forEach((a) => { a.style.animation = 'none'; void a.offsetWidth; a.style.animation = ''; }); });
  if (howN) howN.textContent = String(i + 1).padStart(2, '0');
}

/* ---------------------------------------------------------------- hero route rider */
const routePath = $('#routePath');
const routeLen = routePath ? routePath.getTotalLength() : 0;

/* ---------------------------------------------------------------- dispatch console riders wander */
const cRiders = $$('.c-rider');
setInterval(() => { if (document.hidden) return; cRiders.forEach((r) => { r.style.left = `${15 + Math.random() * 70}%`; r.style.top = `${18 + Math.random() * 66}%`; }); }, 3200);

/* ---------------------------------------------------------------- lazy: live phones */
const tryIO = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  $$('iframe[data-src]', e.target).forEach((f) => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
  tryIO.disconnect();
}), { rootMargin: '600px 0px' });
tryIO.observe($('.try'));

/* ---------------------------------------------------------------- lazy: the real Tamale map, in 3D */
let map = null, mapVisible = false, orbiting = true;
const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
const loadCss = (href) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.append(l); };
const mapIO = new IntersectionObserver(async (es) => {
  for (const e of es) {
    mapVisible = e.isIntersecting;
    if (!e.isIntersecting || map) continue;
    map = 'loading';
    try {
      loadCss('/map/vendor/maplibre-gl.css');
      await Promise.all([loadScript('/map/vendor/maplibre-gl.js'), loadScript('/map/vendor/pmtiles.js'), loadScript('/map/style.js')]);
      const proto = new pmtiles.Protocol(); maplibregl.addProtocol('pmtiles', proto.tile);
      const style = TamaleStyle.build({ tiles: `pmtiles://${location.origin}/map/tiles/tamale.pmtiles` });
      style.glyphs = `${location.origin}/map/fonts/{fontstack}/{range}.pbf`;
      const m = new maplibregl.Map({
        container: 'landingMap', style, center: [-0.8393, 9.4035], zoom: 15.2, pitch: 62, bearing: -18,
        interactive: false, attributionControl: { compact: true }, fadeDuration: 0, maxPitch: 75, pixelRatio: Math.min(devicePixelRatio, 1.75),
      });
      m.on('load', () => {
        m.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.95);
        m.setPaintProperty('building-3d', 'fill-extrusion-height', TamaleStyle.HEIGHT);
        m.setPaintProperty('building-3d', 'fill-extrusion-base', TamaleStyle.BASE);
      });
      map = m;
    } catch (err) {
      map = null; $('#landingMap').innerHTML = '<div class="map-fallback">The map could not load.</div>';
    }
  }
}, { rootMargin: '400px 0px' });
mapIO.observe($('.mapsec'));
$$('.map-tags li').forEach((li) => li.addEventListener('click', () => {
  if (!map || map === 'loading') return;
  $$('.map-tags li').forEach((x) => x.classList.toggle('on', x === li));
  const [lng, lat] = li.dataset.fly.split(',').map(Number);
  orbiting = false;
  map.flyTo({ center: [lng, lat], zoom: 16.2, pitch: 64, bearing: map.getBearing() + 40, duration: 2600, essential: true });
  map.once('moveend', () => (orbiting = true));
}));

/* ---------------------------------------------------------------- the frame loop */
const hero = $('.hero'), manif = $('.manifesto'), how = $('.how'), riders = $('.riders'), consoleEl = $('.console'), cards = $$('.rcard');
let last = performance.now(), routeT = 0;
function frame(now) {
  const dt = Math.min(64, now - last); last = now;
  const y = scrollY, vh = innerHeight;

  /* cursor (eased) + colour over dark sections */
  cx = lerp(cx, mx, 0.2); cy = lerp(cy, my, 0.2);
  cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
  const onDark = darkSections.some((s) => { const r = s.getBoundingClientRect(); return my >= r.top && my <= r.bottom; });
  cursor.classList.toggle('on-dark', onDark);

  /* nav */
  nav.classList.toggle('solid', y > 40);
  nav.classList.toggle('hide', y > 500 && y > lastY + 2);
  if (y < lastY - 2) nav.classList.remove('hide');
  lastY = y;

  /* hero: rider along the route, notes and mascot follow the pointer a little */
  const hr = hero.getBoundingClientRect();
  if (hr.bottom > 0 && routeLen) {
    if (!calm) routeT = (routeT + dt / 9000) % 1;
    const p = routePath.getPointAtLength(routeLen * (calm ? 0.55 : routeT));
    riderG.setAttribute('transform', `translate(${p.x} ${p.y})`);
    const nx = (mx / innerWidth - 0.5), ny = (my / innerHeight - 0.5);
    $$('.note.in').forEach((n, i) => { n.style.setProperty('--mx', `${nx * (14 + i * 8)}px`); n.style.setProperty('--my', `${ny * (10 + i * 6) - y * 0.06 * (i + 1)}px`); });
    if (heroMascot) {
      const r = heroMascot.getBoundingClientRect();
      lookAt(heroMascot, (mx - (r.left + r.width / 2)) / 40, (my - (r.top + r.height / 2)) / 40);
    }
  }

  /* manifesto: light words up as the paragraph passes through the middle of the screen */
  const mr = manif.getBoundingClientRect();
  if (mr.top < vh && mr.bottom > 0) {
    const prog = clamp((vh * 0.82 - mr.top) / (mr.height * 0.9));
    const lit = Math.round(prog * words.length);
    words.forEach((w, i) => w.classList.toggle('lit', i < lit));
  }

  /* how it works: whichever step is closest to the middle */
  const hwr = how.getBoundingClientRect();
  if (hwr.top < vh && hwr.bottom > 0) {
    let best = 0, bestD = Infinity;
    steps.forEach((s, i) => { const r = s.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - vh * 0.5); if (d < bestD) { bestD = d; best = i; } });
    setStep(best);
  }

  /* map: a slow orbit while it's on screen */
  if (mapVisible && map && map !== 'loading' && orbiting && !calm && !map.isMoving()) map.setBearing((map.getBearing() + dt * 0.0035) % 360);

  /* riders: cards drift at different speeds and straighten as they arrive */
  const rr = riders.getBoundingClientRect();
  if (rr.top < vh && rr.bottom > 0) {
    const p = clamp(1 - (rr.top + rr.height / 2) / (vh + rr.height / 2), 0, 1) - 0.5;
    cards.forEach((c, i) => { const rot = parseFloat(getComputedStyle(c).getPropertyValue('--rot')) || 0; c.style.transform = `translate3d(0, ${p * (-120 - i * 90)}px, 0) rotate(${rot * (1 - Math.abs(p))}deg)`; });
  }

  /* dispatch: the console tips up flat as you scroll to it */
  const cr = consoleEl.getBoundingClientRect();
  if (cr.top < vh && cr.bottom > 0) {
    const p = clamp((vh - cr.top) / (vh * 0.8));
    consoleEl.style.setProperty('--tilt', `${(1 - p) * 24}deg`);
    consoleEl.style.setProperty('--sc', `${0.92 + p * 0.08}`);
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
