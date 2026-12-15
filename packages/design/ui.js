/* Shared UI behaviour: screen stack, sheets, toasts, swipe-to-confirm, code entry, count-ups, word reveals.
   Plain DOM so each piece maps 1:1 onto a Flutter widget later. */
import { icon } from './icons.js';
export { icon };

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const haptic = (p = 8) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };

/* ---------------------------------------------------------------- formatting (voice lives here too) */
export const cedi = (n, { dp = 2 } = {}) => `GH₵ ${Number(n || 0).toFixed(dp)}`;
export const km = (k) => (k < 1 ? `${Math.round(k * 1000)} m` : `${k.toFixed(k < 10 ? 1 : 0)} km`);
export const mins = (m) => (m < 1 ? 'now' : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`);
export const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 50) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`;
  const d = new Date(t), today = new Date();
  if (d.toDateString() === today.toDateString()) return `today, ${clock(t)}`;
  const y = new Date(today); y.setDate(today.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `yesterday, ${clock(t)}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
export const first = (name) => String(name || '').trim().split(/\s+/)[0] || '';
export const phoneFmt = (p) => String(p || '').replace(/\D/g, '').replace(/^233/, '0').replace(/^(\d{3})(\d{3})(\d{0,4}).*/, '$1 $2 $3').trim();

/* ---------------------------------------------------------------- app frame */
export function mountShell({ statusbar = true } = {}) {
  /* three layouts: phones get the app full screen; wide windows get the map full screen with the app in a
     floating column; ?phone shows the true-size phone mock-up for design review */
  const qs = new URLSearchParams(location.search);
  const framed = qs.has('phone');
  const layout = () => {
    const wide = !framed && !qs.has('bare') && innerWidth >= 760 && innerHeight >= 500;
    document.body.classList.toggle('wide', wide);
    document.documentElement.style.setProperty('--col', `${Math.round(Math.min(440, Math.max(380, innerWidth * 0.3)))}px`);
    return wide;
  };
  layout(); addEventListener('resize', layout);
  document.body.classList.toggle('framed', framed);
  document.body.innerHTML = `<div class="device"><div class="app" id="app">
    ${statusbar ? `<div class="statusbar"><span class="num" id="sbTime"></span><span class="island"></span><span class="sys">
      <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
      <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.3-1.4A10.6 10.6 0 0 0 8 .3 10.6 10.6 0 0 0 .7 3.2L2 4.6a8.7 8.7 0 0 1 6-2.4Zm0 3.8c1.3 0 2.5.5 3.4 1.3l1.3-1.4A6.7 6.7 0 0 0 8 4.1a6.7 6.7 0 0 0-4.7 1.8l1.3 1.4C5.5 6.5 6.7 6 8 6Zm0 3.7 2-2.1a2.9 2.9 0 0 0-4 0l2 2.1Z"/></svg>
      <span class="bat"></span></span></div>` : ''}
    <div class="homebar"></div>
    <div class="toast" id="toast"></div>
  </div></div>`;
  if (framed) {
    const fit = () => document.querySelector('.device').style.setProperty('--fit', Math.min(1, (innerHeight - 24) / 874, (innerWidth - 24) / 402).toFixed(4));
    fit(); addEventListener('resize', fit);
  }
  const t = document.getElementById('sbTime');
  if (t) { const tick = () => { t.textContent = new Date().toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }); }; tick(); setInterval(tick, 15000); }
  return document.getElementById('app');
}
/* light or dark system chrome for the current screen */
export const isWide = () => document.body.classList.contains('wide');
export function chrome(dark) {
  const app = document.getElementById('app');
  app.style.setProperty('--sb', dark ? '#fff' : 'var(--ink)');
  app.style.setProperty('--hb', dark ? '#fff' : 'var(--ink)');
}

/* ---------------------------------------------------------------- screen stack */
/* A screen is { id, render(params, nav) -> HTMLElement-ready markup or node, mount(el, params, nav), unmount(el), dark } */
export function createNav(app, screens) {
  const stack = [];
  const make = (name, params) => {
    const def = screens[name]; if (!def) throw new Error(`no screen ${name}`);
    const el = document.createElement('section');
    el.className = `screen ${def.cls || ''} ${def.map ? 'on-map' : ''}`; el.dataset.screen = name;
    const out = def.render ? def.render(params, nav) : '';
    if (typeof out === 'string') el.innerHTML = out; else if (out) el.append(out);
    return { name, params, el, def, cleanup: null };
  };
  const mount = (s) => { chrome(!!s.def.dark); s.cleanup = s.def.mount ? s.def.mount(s.el, s.params, nav) : null; };
  const unmount = (s) => { if (typeof s.cleanup === 'function') s.cleanup(); (s.el._cleanups || []).forEach((f) => f()); if (s.def.unmount) s.def.unmount(s.el); };
  const insert = (s) => { const toast = document.getElementById('toast'); app.insertBefore(s.el, toast); };
  async function animate(inEl, inCls, outEl, outCls) {
    const done = (el, cls) => new Promise((r) => { if (!el) return r(); el.classList.add(cls); const end = () => { el.classList.remove(cls); r(); };
      el.addEventListener('animationend', end, { once: true }); setTimeout(end, 900); });
    await Promise.all([done(inEl, inCls), done(outEl, outCls)]);
  }
  /* moves run one after another: a move asked for mid-animation waits its turn instead of being lost */
  const changed = () => { if (nav.onChange) nav.onChange(nav.current); };
  let queue = Promise.resolve();
  const run = (fn) => (queue = queue.then(fn, fn));
  const ops = {
    async push(name, params = {}, { modal = false } = {}) {
      const prev = nav.current;
      if (prev && prev.name === name && JSON.stringify(prev.params) === JSON.stringify(params)) return prev; // double tap
      const next = make(name, params); next.modal = modal;
      stack.push(next); insert(next); mount(next); changed();
      await animate(next.el, modal ? 'rise-in' : 'push-in', modal ? null : prev && prev.el, 'push-out');
      if (prev && !modal) prev.el.hidden = true;
      return next;
    },
    async pop() {
      if (stack.length < 2) return;
      const top = stack.pop(), under = nav.current;
      under.el.hidden = false; chrome(!!under.def.dark); changed();
      await animate(top.modal ? null : under.el, 'pop-in', top.el, top.modal ? 'sink-out' : 'pop-out');
      unmount(top); top.el.remove();
      if (under.def.resume) under.def.resume(under.el, under.params, nav);
    },
    /* replace everything with one screen (cross-fade); used for big state changes like signing in */
    async reset(name, params = {}, { anim = 'fade-in' } = {}) {
      if (anim === 'tab') {
        /* switching tabs: swap in place, no screen-sized motion. The old screen goes at once; the new one's
           content settles in while its tab bar (same place, same size) slides its highlight across. */
        const next = make(name, params);
        const old = stack.splice(0); stack.push(next);
        next.el.classList.add('tab-in'); insert(next); mount(next); changed();
        old.forEach((s) => { unmount(s); s.el.remove(); });
        setTimeout(() => next.el.classList.remove('tab-in'), 420);
        return next;
      }
      const next = make(name, params);
      const old = stack.splice(0); stack.push(next); insert(next); mount(next); changed();
      await animate(next.el, anim, old.length ? old[old.length - 1].el : null, 'fade-out');
      old.forEach((s) => { unmount(s); s.el.remove(); });
      return next;
    },
    /* replace the top screen in place */
    async replace(name, params = {}) {
      const top = stack.pop(), next = make(name, params); next.modal = top && top.modal;
      stack.push(next); insert(next); mount(next); changed();
      await animate(next.el, 'fade-in', top && top.el, 'fade-out');
      if (top) { unmount(top); top.el.remove(); }
      return next;
    },
    async popTo(name) { while (stack.length > 1 && nav.current.name !== name) await ops.pop(); },
  };
  const nav = {
    get current() { return stack[stack.length - 1]; },
    get depth() { return stack.length; },
    has: (name) => stack.some((s) => s.name === name),
    push: (...a) => run(() => ops.push(...a)),
    pop: () => run(() => ops.pop()),
    reset: (...a) => run(() => ops.reset(...a)),
    replace: (...a) => run(() => ops.replace(...a)),
    popTo: (n) => run(() => ops.popTo(n)),
  };
  return nav;
}

/* ---------------------------------------------------------------- tab bar
   One bar for the whole app, living above the screens, like a native tab bar controller: it never
   moves or re-renders when you switch tabs; only the ink highlight springs to the tab you picked. */
export function createTabbar(host, tabs, onPick) {
  host.innerHTML = `<nav class="tabbar" style="--n:${tabs.length};--i:0" role="tablist">
    <span class="thumb" aria-hidden="true"></span>
    ${tabs.map((t) => `<button role="tab" data-tab="${t.id}">
      <span class="ic">${icon(t.icon, { weight: 'regular', size: 23, cls: 'off' })}${icon(t.icon, { weight: 'fill', size: 23, cls: 'onic' })}</span><span class="lbl">${t.label}</span></button>`).join('')}
  </nav>`;
  const el = host.querySelector('.tabbar');
  let current = null;
  const set = (id) => {
    const i = tabs.findIndex((t) => t.id === id); if (i < 0) return;
    current = id; el.style.setProperty('--i', i);
    el.querySelectorAll('[data-tab]').forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-selected', j === i); });
  };
  el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { if (b.dataset.tab === current) return; haptic(4); set(b.dataset.tab); onPick(b.dataset.tab); }));
  return { el, set, dark: (on) => el.classList.toggle('dark', !!on) };
}

/* ---------------------------------------------------------------- draggable map sheet
   Drag a map panel down to a small peek strip to use the map; drag up or tap the handle to bring it back.
   Fling to snap. With a mouse the whole panel drags; with touch, scrolling panels drag from the handle strip. */
export function dragSheet(panel, { peek = 160, onSnap } = {}) {
  let grab = panel.querySelector(':scope > .grab');
  if (!grab) { grab = document.createElement('div'); grab.className = 'grab'; panel.prepend(grab); }
  grab.setAttribute('role', 'button'); grab.setAttribute('aria-label', 'Show or hide panel'); grab.tabIndex = 0;
  panel.classList.add('draggable');
  let collapsed = false, cur = 0, base = 0, startY = 0, active = false, decided = false, onGrab = false, pts = [];
  const pk = () => (typeof peek === 'function' ? peek() : peek);
  const range = () => Math.max(0, panel.offsetHeight - pk());
  const apply = (y, anim) => {
    panel.style.transition = anim ? 'transform 560ms var(--spring-soft)' : 'none';
    panel.style.transform = y > 0.5 ? `translate3d(0, ${y}px, 0)` : ''; cur = y;
  };
  const snap = (c, quiet) => {
    const was = collapsed; collapsed = c; apply(c ? range() : 0, true); panel.classList.toggle('collapsed', c);
    if (!quiet && was !== c) haptic(5);
    if (onSnap) onSnap(c, c ? pk() : panel.offsetHeight);
  };
  const skip = (t) => !t.closest('.grab') && t.closest('button, a, input, textarea, select, label, .swipe, .keypad, .codeboxes, .pills.scroll, .stars, [data-nodrag]');
  const down = (e) => {
    if (e.button > 0 || skip(e.target)) return;
    const scrolls = panel.scrollHeight > panel.clientHeight + 2;
    if (e.pointerType !== 'mouse' && scrolls && !collapsed && !e.target.closest('.grab') && e.clientY - panel.getBoundingClientRect().top > 44) return;
    active = true; decided = false; onGrab = !!e.target.closest('.grab'); startY = e.clientY; base = cur; pts = [[e.clientY, performance.now()]];
  };
  const move = (e) => {
    if (!active) return;
    const dy = e.clientY - startY;
    if (!decided) {
      if (Math.abs(dy) < 6) return;
      if (panel.scrollTop > 0 && dy > 0 && !collapsed) { active = false; return; }   // let the panel scroll back up first
      decided = true; try { panel.setPointerCapture(e.pointerId); } catch {}
    }
    e.preventDefault();
    const r = range(); let y = base + dy;
    if (y < 0) y = -Math.pow(-y, 0.7); else if (y > r) y = r + Math.pow(y - r, 0.7);   // rubber band at both ends
    apply(y, false);
    pts.push([e.clientY, performance.now()]); if (pts.length > 5) pts.shift();
  };
  const up = (e) => {
    if (!active) return; active = false;
    if (!decided) { if (onGrab) snap(!collapsed); return; }
    const [y0, t0] = pts[0], [y1, t1] = pts[pts.length - 1], v = (y1 - y0) / Math.max(1, t1 - t0);   // px per ms
    snap(v > 0.45 ? true : v < -0.45 ? false : cur > range() / 2);
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; panel.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => panel.removeEventListener('click', stop, { capture: true }), 0);
  };
  grab.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); snap(!collapsed); } });
  panel.addEventListener('pointerdown', down);
  addEventListener('pointermove', move, { passive: false });
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  // content changes height while collapsed (live updates): stay a peek
  const ro = new ResizeObserver(() => { if (collapsed && !active) apply(range(), false); });
  ro.observe(panel);
  return {
    collapse: () => snap(true), expand: () => snap(false), get collapsed() { return collapsed; },
    destroy() { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); ro.disconnect(); },
  };
}

/* ---------------------------------------------------------------- toast */
let toastT;
export function toast(msg, { icon: ic = 'check-circle', tone = 'leaf', ms = 2600 } = {}) {
  const t = document.getElementById('toast'); if (!t) return;
  t.innerHTML = `${ic ? `<span class="tile ${tone}">${icon(ic, { weight: 'fill', size: 18 })}</span>` : ''}<span>${esc(msg)}</span>`;
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------------------------------------------------------------- bottom sheet over the current screen */
export function sheet(host, html, { onClose, dismissable = true, cls = '' } = {}) {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const el = document.createElement('div'); el.className = `sheet ${cls}`;
  el.innerHTML = `<div class="grab"></div>${html}`;
  host.append(scrim, el);
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('on'); el.classList.add('open'); }));
  const close = (v) => new Promise((r) => {
    el.classList.remove('open'); scrim.classList.remove('on');
    setTimeout(() => { el.remove(); scrim.remove(); onClose && onClose(v); r(v); }, 420);
  });
  if (dismissable) scrim.onclick = () => close();
  dragToClose(el, () => dismissable && close());
  return { el, close };
}
function dragToClose(el, close) {
  const grab = el.querySelector('.grab'); let y0 = null, dy = 0;
  const down = (e) => { y0 = e.clientY; dy = 0; el.style.transition = 'none'; grab.setPointerCapture(e.pointerId); };
  const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); el.style.transform = `translateY(${dy}px)`; };
  const up = () => { if (y0 == null) return; y0 = null; el.style.transition = ''; el.style.transform = ''; if (dy > 90) close(); };
  grab.style.touchAction = 'none'; grab.style.cursor = 'grab'; grab.style.padding = '8px 0'; grab.style.margin = '-8px auto 6px'; grab.style.backgroundClip = 'content-box';
  grab.addEventListener('pointerdown', down); grab.addEventListener('pointermove', move); grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
}

/* ---------------------------------------------------------------- swipe to confirm */
export function swipe(el, onDone, { label = 'Slide to confirm', tone = '', iconName = 'arrow-right' } = {}) {
  el.classList.add('swipe'); if (tone) el.classList.add(tone);
  el.innerHTML = `<div class="fill"></div><div class="lbl"><span>${esc(label)}</span></div><div class="knob">${icon(iconName, { weight: 'bold', size: 22 })}</div>`;
  const knob = el.querySelector('.knob');
  let x0 = null, x = 0, max = 0, finished = false;
  const set = (v) => { x = v; knob.style.transform = `translateX(${v}px)`; el.style.setProperty('--p', max ? v / max : 0); };
  knob.addEventListener('pointerdown', (e) => { if (finished) return; max = el.clientWidth - knob.offsetWidth - 12; x0 = e.clientX - x; knob.classList.remove('back'); knob.setPointerCapture(e.pointerId); haptic(5); });
  knob.addEventListener('pointermove', (e) => { if (x0 == null) return; set(Math.max(0, Math.min(max, e.clientX - x0))); });
  const release = () => {
    if (x0 == null) return; x0 = null;
    if (x > max * 0.86) {
      finished = true; el.classList.add('done'); set(max); haptic([10, 40, 18]);
      knob.innerHTML = '<span class="spinner"></span>';
      Promise.resolve(onDone()).catch(() => {}).finally(() => { reset(); });
    } else { knob.classList.add('back'); set(0); }
  };
  const reset = () => { finished = false; el.classList.remove('done'); knob.classList.add('back'); set(0); knob.innerHTML = icon(iconName, { weight: 'bold', size: 22 }); };
  knob.addEventListener('pointerup', release); knob.addEventListener('pointercancel', release);
  // keyboard: Enter on the knob confirms
  knob.tabIndex = 0; knob.setAttribute('role', 'button'); knob.setAttribute('aria-label', label);
  knob.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !finished) { max = el.clientWidth - knob.offsetWidth - 12; x0 = 0; set(max); release(); } });
  return { reset };
}

/* ---------------------------------------------------------------- segmented control */
export function seg(el, onChange) {
  const btns = [...el.querySelectorAll('button')];
  let thumb = el.querySelector('.thumb'); if (!thumb) { thumb = document.createElement('span'); thumb.className = 'thumb'; el.prepend(thumb); }
  const place = () => { const on = el.querySelector('button.on') || btns[0]; thumb.style.width = `${on.offsetWidth}px`; thumb.style.transform = `translateX(${on.offsetLeft - 4}px)`; };
  btns.forEach((b) => b.addEventListener('click', () => { btns.forEach((x) => x.classList.toggle('on', x === b)); place(); haptic(4); onChange && onChange(b.dataset.v); }));
  requestAnimationFrame(place);
  return { place };
}

/* ---------------------------------------------------------------- 4-digit code entry with an on-screen keypad */
export function codeEntry(host, { length = 4, onComplete } = {}) {
  host.innerHTML = `<div class="codeboxes">${Array.from({ length }, () => '<div class="box"></div>').join('')}</div>
    <div class="keypad" style="margin-top:22px">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join('')}
    <span></span><button data-k="0">0</button><button data-k="del" aria-label="Delete">${icon('arrow-left', { weight: 'bold', size: 24 })}</button></div>`;
  const boxes = [...host.querySelectorAll('.box')], wrap = host.querySelector('.codeboxes');
  let v = '';
  const paint = () => boxes.forEach((b, i) => { b.textContent = v[i] || ''; b.classList.toggle('filled', !!v[i]); b.classList.toggle('cur', i === v.length); });
  const press = (k) => {
    if (wrap.classList.contains('good')) return;
    wrap.classList.remove('bad');
    if (k === 'del') v = v.slice(0, -1); else if (v.length < length) v += k;
    haptic(4); paint();
    if (v.length === length) Promise.resolve(onComplete(v)).then((ok) => {
      if (ok) { wrap.classList.add('good'); haptic([10, 30, 10]); } else { wrap.classList.add('bad'); haptic([30, 40, 30]); setTimeout(() => { v = ''; paint(); }, 450); }
    });
  };
  host.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
  const key = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
  document.addEventListener('keydown', key);
  paint();
  return { destroy: () => document.removeEventListener('keydown', key), clear: () => { v = ''; wrap.classList.remove('bad', 'good'); paint(); } };
}

/* ---------------------------------------------------------------- numbers that count up (prices, earnings) */
export function countUp(el, to, { from = 0, dur = 900, fmt = (n) => n.toFixed(2) } = {}) {
  const t0 = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const step = (t) => { const p = Math.min(1, (t - t0) / dur); el.textContent = fmt(from + (to - from) * ease(p)); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------------------------------------------------------------- headline that arrives word by word */
export function words(el, { delay = 0, step = 70 } = {}) {
  const text = el.innerHTML;
  // keep <br> and inline tags intact; animate plain words
  el.innerHTML = text.split(/(<[^>]+>|\s+)/).map((part) => {
    if (!part || /^\s+$/.test(part) || part.startsWith('<')) return part;
    return `<span class="w">${part}</span>`;
  }).join('');
  el.classList.add('words');
  [...el.querySelectorAll('.w')].forEach((w, i) => { w.style.animationDelay = `${delay + i * step}ms`; });
}

/* ---------------------------------------------------------------- pull a button into loading while a promise runs */
export async function busy(btn, fn) {
  btn.classList.add('loading');
  try { return await fn(); } finally { btn.classList.remove('loading'); }
}

/* tiny event bus for screen <-> app communication */
export function emitter() {
  const m = new Map();
  return { on: (k, f) => { (m.get(k) || m.set(k, new Set()).get(k)).add(f); return () => m.get(k).delete(f); }, emit: (k, v) => (m.get(k) || []).forEach((f) => f(v)) };
}
