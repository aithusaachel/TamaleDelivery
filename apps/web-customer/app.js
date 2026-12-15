/* Customer web app. Each screen here becomes one Flutter screen. */
import { dragSheet, createTabbar, mountShell, createNav, icon, esc, toast, sheet, swipe, seg, countUp, words, busy, haptic, cedi, km, mins, ago, clock, greeting, first, phoneFmt, wait } from '/design/ui.js';
import { mascot, setMood } from '/design/mascot.js';
import { phoneScreen, codeScreen, termsSheet } from '/design/auth.js';
import { CONFIG } from '/core/config.js';
import { distanceKm } from '/core/geo.js';
import * as api from '/core/backend.js';
import { describe, search, popular, kindLabel } from '/core/places.js';
import { createMap, pinHtml, centerPin } from '/core/mapview.js';

const app = mountShell();
const SESSION = 'td.customer.session';
let me = null;                      // signed-in profile
let draft = null;                   // the delivery being composed
const newDraft = () => ({ pickup: null, dropoff: null, package_size: 'small', contents: null, package_description: '', receiver_name: '', receiver_phone: '', payer: 'sender', vehicle: 'motorbike', quote: null });

api.startEngine();

/* one map for the whole app, under every screen */
let stage = null;
function useMap({ center, zoom } = {}) {
  if (!stage) {
    const el = document.createElement('div'); el.className = 'mapstage'; app.prepend(el);
    stage = createMap(el, { quiet: true, center: center || CONFIG.map.center, zoom: zoom || 14.5 });
  }
  stage.clear();
  if (center) stage.map.easeTo({ center, zoom: zoom ?? stage.map.getZoom(), duration: 700, padding: stage.map.getPadding() });
  return stage;
}

/* ---------------------------------------------------------------- small shared bits */
const back = (light) => `<button class="iconbtn${light ? '' : ''}" data-back aria-label="Back">${icon('caret-left', { weight: 'bold', size: 20 })}</button>`;
const bindBack = (el, nav) => el.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => nav.pop()));
const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const vehicleIcon = (v, size = 26) => (v === 'moto_king' ? tricycle(size) : icon('motorcycle', { weight: 'fill', size }));
/* hand-drawn moto king (tricycle cargo) — no stock icon has one */
function tricycle(size = 26) {
  return `<svg class="i" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 9h12v10H3z" fill="currentColor" fill-opacity=".18"/><path d="M15 19h6l3-7h-4"/><path d="M21 12l-1.5-4H17"/><path d="M3 19h12"/>
    <circle cx="7" cy="23" r="3"/><circle cx="25" cy="23" r="3"/><path d="M10 23h12"/></svg>`;
}
const statusTone = (s) => api.STATUS[s] ? api.STATUS[s].tone : '';

/* bottom dock: ONE for the whole app. Tab screens mark themselves with dock(el, nav, tab); on any other
   screen it tucks away. During a delivery the tabs give way to a live status pill. */
const dockEl = document.createElement('div'); dockEl.className = 'dock away';
const tabsHost = document.createElement('div'); const liveHost = document.createElement('div'); liveHost.hidden = true;
dockEl.append(tabsHost, liveHost); app.append(dockEl);
let navRef = null, liveKey = null;
const tabs = createTabbar(tabsHost, [{ id: 'home', icon: 'house', label: 'Send' }, { id: 'activity', icon: 'receipt', label: 'Activity' }, { id: 'account', icon: 'user-circle', label: 'You' }],
  (id) => navRef.reset(id, {}, { anim: 'tab' }));
function syncDock() {
  const top = navRef && navRef.current, tab = top && top.el.dataset.tab;
  dockEl.classList.toggle('away', !tab);
  if (!tab) return;
  tabs.set(tab);
  const live = me && api.customerDeliveries(me.id).find(api.isActive);
  const k = live ? `${live.id}${live.status}${live.rider_id}` : '';
  tabsHost.hidden = !!live; liveHost.hidden = !live;
  if (k === liveKey) return; liveKey = k;
  if (!live) { liveHost.innerHTML = ''; return; }
  const r = live.rider_id && api.riderPublic(live.rider_id);
  const st = api.STATUS[live.status];
  liveHost.innerHTML = `<button class="livepill" data-live>
    <span class="av ${r ? 'fugu' : ''}">${r ? `<b style="font:800 17px/1 var(--display);text-shadow:0 1px 6px rgba(0,0,0,.5)">${initials(r.name)}</b>` : `<span class="spinner" style="color:#fff"></span>`}</span>
    <span class="grow"><span class="t">${esc(st.label)}</span><span class="s">${r ? `${esc(first(r.name))} · to ${esc(live.dropoff.text)}` : `Pickup at ${esc(live.pickup.text)}`}</span></span>
    <span class="go">${icon('arrow-up-right', { weight: 'bold', size: 18 })}</span></button>`;
  liveHost.querySelector('[data-live]').onclick = () => navRef.push('live', { id: live.id });
}
api.subscribe(syncDock);
function dock(host, nav, current) { host.dataset.tab = current; navRef = nav; syncDock(); return { draw: syncDock }; }


/* make a screen's map panel draggable; the map re-centres into whatever space the panel leaves */
function mapSheet(el, panel, mv, fallback, refit) {
  // the peek strip shows the panel down to its last .keep element (the headline), plus room for the dock
  const peek = () => {
    const keeps = [...panel.querySelectorAll('.keep')], top = panel.getBoundingClientRect().top;
    const b = keeps.length ? Math.max(...keeps.map((k) => k.getBoundingClientRect().bottom - top)) : fallback - 100;
    const dock = el.dataset.tab ? 104 : 18;
    return Math.round(b + 16 + dock + (parseFloat(getComputedStyle(el).getPropertyValue('--safe-bottom')) || 0));
  };
  const ds = dragSheet(panel, {
    peek, onSnap: (collapsed, h) => {
      el.style.setProperty('--sheet-h', `${h}px`);
      if (refit) refit(h); else mv.map.easeTo({ padding: { top: 60, bottom: Math.max(0, h - 20), left: 0, right: 0 }, duration: 600 });
    },
  });
  (el._cleanups = el._cleanups || []).push(() => ds.destroy());
  return ds;
}

/* ================================================================= screens */
const screens = {

  /* ---------------------------------------------------------------- welcome */
  welcome: {
    cls: 'welcome grain',
    render: () => `
      <header class="w-top">
        <span class="w-brand">${mascot({ size: 30 })}<span>Tamale Delivery</span></span>
        <a class="w-rider" href="/rider/">Ride with us ${icon('arrow-up-right', { weight: 'bold', size: 14 })}</a>
      </header>
      <h1 class="display w-title" id="wTitle">Send anything across Tamale.</h1>
      <div class="w-stage" aria-hidden="true">
        <svg class="w-route" viewBox="0 0 340 300" preserveAspectRatio="xMidYMid meet">
          <path id="wPath" d="M44 252 C 96 236, 70 160, 140 150 S 210 120, 236 96 S 280 52, 298 44" fill="none" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="1 10" opacity=".9"/>
          <path class="w-draw" d="M44 252 C 96 236, 70 160, 140 150 S 210 120, 236 96 S 280 52, 298 44" fill="none" stroke="var(--indigo)" stroke-width="5" stroke-linecap="round" pathLength="1"/>
          <circle cx="44" cy="252" r="9" fill="#fff" stroke="var(--ink)" stroke-width="5"/>
          <rect x="288" y="34" width="20" height="20" rx="5" fill="var(--indigo)"/>
          <g class="w-puck"><circle r="15" fill="var(--ink)"/><circle r="15" fill="none" stroke="#fff" stroke-width="3"/>
            <path d="M-6 3h12M-3 -4h6l2 7M-7 4a2.5 2.5 0 1 0 0.1 0M7 4a2.5 2.5 0 1 0 0.1 0" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            <animateMotion dur="7s" repeatCount="indefinite" rotate="0" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear"><mpath href="#wPath"/></animateMotion></g>
        </svg>
        <div class="w-card c1"><span class="av fugu"><b>KM</b></span><span><b>Kofi is on the way</b><small>Motorbike · 3 min away</small></span></div>
        <div class="w-card c2"><span class="tile saffron">${icon('money', { weight: 'fill', size: 20 })}</span><span><b>Pay cash on delivery</b><small>GH₵ 21.00 · no card needed</small></span></div>
        <div class="w-card c3"><span class="tile leaf">${icon('check-circle', { weight: 'fill', size: 20 })}</span><span><b>Delivered to Ama</b><small>Handover code matched</small></span></div>
      </div>
      <footer class="w-foot">
        <p>Parcels, lunch, documents. A rider at your door in minutes, from Choggu to Kalpohin.</p>
        <button class="btn block w-cta" id="start">Create an account <span class="arrow">${icon('arrow-right', { weight: 'bold', size: 20 })}</span></button>
        <button class="btn block w-login" id="login">I already have an account · <b>Log in</b></button>
      </footer>`,
    mount(el, p, nav) {
      words(el.querySelector('#wTitle'), { delay: 120, step: 70 });
      el.querySelector('#start').onclick = () => nav.push('signup');
      el.querySelector('#login').onclick = () => nav.push('login');
    },
  },

  /* ---------------------------------------------------------------- create account / log in (shared screens) */
  signup: phoneScreen({
    mode: 'signup', kicker: 'Create account', title: 'Let’s get you sending.',
    lead: 'Your name tells riders who they’re collecting from. Your number is how they reach you.',
    withName: true, consent: true,
    switchText: 'Already have an account?', switchLink: 'Log in', onSwitch: (nav, who) => nav.replace('login', who),
    next: (nav, who, sent) => nav.push('code', { ...who, sent, mode: 'signup' }),
  }),
  login: phoneScreen({
    mode: 'login', kicker: 'Log in', title: 'Welcome back.', lead: 'Enter the number on your account and we’ll text you a code.',
    chips: [{ label: 'Amina', phone: '0244123456' }],
    switchText: 'New here?', switchLink: 'Create an account', onSwitch: (nav, who) => nav.replace('signup', who),
    precheck: async (el, nav, who) => {
      if (api.accountExists(who.phone, 'customer')) return true;
      const s = sheet(el, `<div class="center-sheet">${mascot({ size: 78, mood: 'worry' })}
        <h2 class="display d3" style="margin:10px 0 8px">No account for this number</h2>
        <p class="body" style="margin:0 0 18px">We couldn’t find an account for <b class="ink">${esc(phoneFmt(who.phone))}</b>. Check the number, or create an account in a minute.</p>
        <button class="btn block" id="mk">Create an account</button><button class="btn ghost block" id="fix" style="margin-top:6px">Fix the number</button></div>`);
      s.el.querySelector('#mk').onclick = async () => { await s.close(); nav.replace('signup', { phone: who.phone }); };
      s.el.querySelector('#fix').onclick = () => s.close();
      return false;
    },
    next: (nav, who, sent) => nav.push('code', { ...who, sent, mode: 'login' }),
  }),
  code: codeScreen({
    role: 'customer',
    done: (nav, { profile, isNew, existed }) => {
      me = profile; localStorage.setItem(SESSION, me.id);
      if (existed) toast(`You already had an account. Welcome back, ${first(me.full_name)}.`, { icon: 'hand-waving', tone: 'leaf', ms: 3600 });
      if (isNew) nav.reset('setup', {}, { anim: 'rise-in' });
      else if (!me.full_name) nav.reset('name', {}, { anim: 'rise-in' });
      else nav.reset('home', {}, { anim: 'rise-in' });
    },
  }),

  /* ---------------------------------------------------------------- name (accounts made before names were asked up front) */
  name: {
    render: () => `
      <div class="auth enter">
        <h1 class="display d2">And your name?</h1>
        <p class="body lead">So riders know who they are collecting from.</p>
        <label class="field"><span class="label">Full name</span><input class="input" id="nm" autocomplete="name" placeholder="First and last name"></label>
        <div class="grow"></div>
        <div class="auth-foot"><button class="btn block" id="go" disabled>Continue</button></div>
      </div>`,
    mount(el, p, nav) {
      const nm = el.querySelector('#nm'), go = el.querySelector('#go');
      nm.oninput = () => (go.disabled = nm.value.trim().length < 3);
      setTimeout(() => nm.focus(), 400);
      go.onclick = () => busy(go, async () => { me = await api.updateProfile(me.id, { full_name: nm.value.trim() }); nav.reset('home', {}, { anim: 'rise-in' }); });
    },
  },

  /* ---------------------------------------------------------------- first-time setup: home */
  setup: {
    cls: 'onboard',
    render: () => `
      <div class="auth enter">
        <div class="progress-dots"><i class="on"></i><i class="on"></i><i></i></div>
        <div class="ob-art">${mascot({ size: 120, mood: 'happy', cls: 'hop' })}<span class="ob-pin">${icon('house', { weight: 'fill', size: 22 })}</span></div>
        <h1 class="display d2">Welcome, ${esc(first(me.full_name))}. Where’s home?</h1>
        <p class="body lead">Save it once and sending from home is one tap. In Tamale, directions matter more than street names, so add a landmark too.</p>
        <div class="grow"></div>
        <div class="auth-foot">
          <button class="btn block" id="go">${icon('map-pin', { weight: 'fill', size: 18 })}Set my home on the map</button>
          <button class="btn ghost block" id="skip">I’ll do it later</button>
        </div>
      </div>`,
    mount(el, p, nav) {
      el.querySelector('#go').onclick = () => nav.push('pick', { which: 'save', id: 'home', label: 'Home', icon: 'house', after: 'perms' });
      el.querySelector('#skip').onclick = () => nav.replace('perms');
    },
  },

  /* ---------------------------------------------------------------- first-time setup: permissions, each explained before the browser asks */
  perms: {
    cls: 'onboard',
    render: () => `
      <div class="auth enter">
        <div class="progress-dots"><i class="on"></i><i class="on"></i><i class="on"></i></div>
        <h1 class="display d2">Two quick things.</h1>
        <p class="body lead">Both are optional. You can change them any time in your phone’s settings.</p>
        <div class="perm" id="pLoc"><span class="tile indigo">${icon('navigation-arrow', { weight: 'fill', size: 22 })}</span>
          <span class="grow"><b>Your location</b><small>Starts your pickup where you are, so you don’t have to search.</small></span>
          <button class="btn xs" data-ask="loc">Allow</button></div>
        <div class="perm" id="pNot"><span class="tile saffron">${icon('bell-ringing', { weight: 'fill', size: 22 })}</span>
          <span class="grow"><b>Notifications</b><small>When a rider accepts, arrives, and delivers. Nothing else.</small></span>
          <button class="btn xs" data-ask="notify">Allow</button></div>
        <div class="grow"></div>
        <div class="auth-foot"><button class="btn block" id="done">Start sending ${icon('arrow-right', { weight: 'bold', size: 18 })}</button></div>
      </div>`,
    mount(el, p, nav) {
      const mark = (id, ok, text) => { const row = el.querySelector(id); row.classList.toggle('granted', ok); const b = row.querySelector('button'); b.outerHTML = `<span class="perm-state ${ok ? 'ok' : ''}">${ok ? icon('check-circle', { weight: 'fill', size: 18 }) : ''}${text}</span>`; };
      el.querySelector('[data-ask="loc"]').onclick = () => {
        if (!navigator.geolocation) return mark('#pLoc', false, 'Not available');
        navigator.geolocation.getCurrentPosition(() => mark('#pLoc', true, 'On'), () => mark('#pLoc', false, 'Not now'), { timeout: 10000 });
      };
      el.querySelector('[data-ask="notify"]').onclick = async () => {
        if (!('Notification' in window)) return mark('#pNot', false, 'Not available');
        const r = await Notification.requestPermission(); mark('#pNot', r === 'granted', r === 'granted' ? 'On' : 'Not now');
      };
      el.querySelector('#done').onclick = () => nav.reset('home', {}, { anim: 'rise-in' });
    },
  },

  /* ---------------------------------------------------------------- home */
  home: {
    cls: 'home', map: true,
    render: () => `
      <div class="topbar"><div class="brand">${mascot({ size: 30 })}<span>Tamale Delivery</span></div><span class="grow"></span>
        <button class="iconbtn" id="bell" aria-label="Notifications">${icon('bell', { weight: 'bold', size: 20 })}</button></div>
      <button class="iconbtn locate" id="locate" aria-label="Centre on pickup">${icon('crosshair-simple', { weight: 'bold', size: 20 })}</button>
      <div class="panel">
        <p class="hello keep" id="hello"></p>
        <h1 class="display d2 headline keep" id="headline"></h1>
        <div class="routecard"><div class="spine"></div>
          <button class="leg" data-pick="pickup"><span class="mark"><span class="ring-dot"></span></span><span class="grow"><div class="k">Pickup</div><div class="v" id="pv"></div></span>${icon('caret-right', { weight: 'bold', size: 16, cls: 'faint' })}</button>
          <button class="leg" data-pick="dropoff"><span class="mark"><span class="sq-dot"></span></span><span class="grow"><div class="k">Drop-off</div><div class="v ph" id="dv">Where is it going?</div></span>${icon('caret-right', { weight: 'bold', size: 16, cls: 'faint' })}</button>
        </div>
        <div class="pills scroll quick" id="quick"></div>
      </div>`,
    mount(el, p, nav) {
      if (!draft) draft = newDraft();
      const saved = api.savedPlaces(me.id);
      if (!draft.pickup) { const h = saved.find((s) => s.id === 'home') || saved[0]; draft.pickup = h ? { pt: h.pt, text: h.text, note: h.note || '' } : null; }
      const mv = useMap();
      const frame = () => { mv.map.setPadding({ top: 60, bottom: el.querySelector('.panel').offsetHeight - 20, left: 0, right: 0 }); mv.map.easeTo({ center: draft.pickup ? draft.pickup.pt : CONFIG.map.center, zoom: 14.6, duration: 700 }); };
      requestAnimationFrame(frame);
      mapSheet(el, el.querySelector('.panel'), mv, 205);
      const d = dock(el, nav, 'home');

      const paint = () => {
        if (nav.current && nav.current.el !== el) return;   // another screen owns the map
        const list = api.customerDeliveries(me.id), live = list.find(api.isActive);
        const name = esc(first(me.full_name));
        let line, head;
        if (live) {
          const st = api.STATUS[live.status];
          line = `${greeting()}, ${name} <span class="token ${st.tone}">${esc(st.short)}</span>`;
          head = `Your parcel to ${esc(live.dropoff.text)} is on its way.`;
        } else {
          const n = list.filter((x) => x.status === 'delivered').length;
          const near = api.nearbyRiders(draft.pickup ? draft.pickup.pt : CONFIG.map.center).length;
          line = `${greeting()}, ${name} ${near ? `<span class="token indigo"><span class="dot live" style="color:var(--indigo)"></span>${near} rider${near > 1 ? 's' : ''} nearby</span>` : n ? `<span class="token">${icon('package', { weight: 'fill' })}${n} sent</span>` : ''}`;
          head = n ? 'Where to next?' : 'What are we sending today?';
        }
        el.querySelector('#headline').textContent = head;
        el.querySelector('#hello').innerHTML = line;
        el.querySelector('#pv').textContent = draft.pickup ? draft.pickup.text : 'Set pickup';
        el.querySelector('#pv').classList.toggle('ph', !draft.pickup);
        const dv = el.querySelector('#dv'); dv.textContent = draft.dropoff ? draft.dropoff.text : 'Where is it going?'; dv.classList.toggle('ph', !draft.dropoff);
        // map: pickup pin + riders nearby as soft dots
        if (draft.pickup) mv.marker('pickup', pinHtml.pickup(), draft.pickup.pt, { anchor: 'bottom' });
        const riders = api.nearbyRiders(draft.pickup ? draft.pickup.pt : CONFIG.map.center, 5);
        Object.keys(mv.markers).filter((k) => k.startsWith('r:') && !riders.some((r) => 'r:' + r.id === k)).forEach((k) => mv.remove(k));
        riders.forEach((r) => mv.marker('r:' + r.id, pinHtml.ghost(), r.location));
        d.draw();
      };
      // quick drop-off suggestions: saved places, then recent drop-offs
      const recent = []; const seen = new Set(saved.map((s) => s.text));
      api.customerDeliveries(me.id).forEach((x) => { if (!seen.has(x.dropoff.text)) { seen.add(x.dropoff.text); recent.push(x.dropoff); } });
      const quick = [...saved.map((s) => ({ ...s, kind: 'saved' })), ...recent.slice(0, 4).map((r) => ({ label: r.text, pt: r.pt, text: r.text, note: r.note, icon: 'clock-countdown' }))];
      el.querySelector('#quick').innerHTML = quick.map((q, i) => `<button class="pill" data-q="${i}">${icon(q.icon || 'map-pin', { weight: 'bold', size: 17 })}${esc(q.label)}</button>`).join('');
      el.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => {
        const q = quick[+b.dataset.q];
        draft.dropoff = { pt: q.pt, text: q.text, note: q.note || '' };
        if (draft.pickup && distanceKm(draft.pickup.pt, draft.dropoff.pt) < 0.05) { toast('Pickup and drop-off are the same place', { icon: 'warning', tone: 'saffron' }); draft.dropoff = null; return; }
        paint(); haptic(6);
        if (draft.pickup) nav.push('details');
      }));
      el.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => nav.push('pick', { which: b.dataset.pick })));
      el.querySelector('#locate').onclick = () => draft.pickup && mv.map.flyTo({ center: draft.pickup.pt, zoom: 15.5, speed: 1.4 });
      el.querySelector('#bell').onclick = () => toast('No new notifications', { icon: 'bell', tone: '' });
      mv.ready.then(paint); paint();
      const un = api.subscribe(paint);
      const t = setInterval(paint, 5000);
      el._paint = () => { mv.clear(); frame(); paint(); };
      return () => { un(); clearInterval(t); };
    },
    resume(el) { el._paint && el._paint(); },
  },

  /* ---------------------------------------------------------------- choose a place: search or move the map */
  pick: {
    cls: 'pick', map: true,
    render: ({ which, label }) => `
      ${which === 'save' ? `<div class="save-head">${icon('house', { weight: 'fill', size: 16 })}Drag the map so the pin is on your ${esc((label || 'place').toLowerCase())}</div>` : ''}
      <div class="search"><button class="iconbtn" data-back aria-label="Back">${icon('caret-left', { weight: 'bold', size: 20 })}</button>
        <label class="bar">${icon('magnifying-glass', { weight: 'bold', size: 19, cls: 'faint' })}<input id="q" placeholder="${which === 'pickup' ? 'Search pickup: market, school, area' : which === 'save' ? 'Search your area or a landmark near you' : 'Search drop-off: market, school, area'}" autocomplete="off" spellcheck="false" enterkeyhint="search">
        <button class="iconbtn clear" id="clr" hidden aria-label="Clear" style="width:36px;height:36px">${icon('x', { weight: 'bold', size: 16 })}</button></label></div>
      <div class="results" id="results"></div>
      <button class="iconbtn myloc" id="myloc" aria-label="Use my location">${icon('navigation-arrow', { weight: 'fill', size: 20 })}</button>
      <div class="card-bottom">
        <div class="micro" style="color:${which === 'dropoff' ? 'var(--indigo)' : 'var(--ink-3)'}">${which === 'pickup' ? 'Pickup point' : which === 'save' ? `Your ${esc((label || 'place').toLowerCase())}` : 'Drop-off point'}</div>
        <div class="place-t" id="pt"><span class="skeleton" style="display:inline-block;width:70%;height:20px"></span></div>
        <div class="place-s" id="ps"></div>
        <div class="field" style="margin-top:14px"><input class="input" id="note" placeholder="Landmark or directions, e.g. green gate after the mosque" style="height:50px;font-size:15px"></div>
        <button class="btn block" id="ok" style="margin-top:12px" disabled>${which === 'save' ? `Save ${esc((label || 'place').toLowerCase())}` : `Confirm ${which === 'pickup' ? 'pickup' : 'drop-off'}`}</button>
      </div>`,
    mount(el, params, nav) {
      const { which } = params;
      bindBack(el, nav);
      if (!draft) draft = newDraft();
      const cur = which === 'save' ? api.savedPlaces(me.id).find((x) => x.id === params.id) : draft[which];
      const start = cur ? cur.pt : draft.pickup ? draft.pickup.pt : CONFIG.map.center;
      const mv = useMap();
      mv.map.setPadding({ top: 70, bottom: el.querySelector('.card-bottom').offsetHeight + 24, left: 0, right: 0 });
      mv.map.jumpTo({ center: start, zoom: 16.6 });
      if (which === 'dropoff' && draft.pickup) mv.marker('pickup', pinHtml.pickup(), draft.pickup.pt, { anchor: 'bottom' });
      let chosen = null, seq = 0, named = null;
      const pt = el.querySelector('#pt'), ps = el.querySelector('#ps'), ok = el.querySelector('#ok'), note = el.querySelector('#note');
      if (cur && cur.note) note.value = cur.note;
      const settle = async (ll, label) => {
        const my = ++seq; chosen = ll; ok.disabled = true;
        pt.innerHTML = '<span class="skeleton" style="display:inline-block;width:62%;height:20px"></span>'; ps.textContent = '';
        const d = label ? { title: label.title, sub: label.sub } : await describe(ll);
        if (my !== seq) return;
        named = d; pt.textContent = d.title; ps.textContent = d.sub; ok.disabled = false;
      };
      const stopPin = centerPin(el, mv.map, (ll) => { if (!skipNext) settle(ll); skipNext = false; });
      let skipNext = false;
      mv.map.getContainer().querySelector('.centerpin').classList.toggle('dark', which === 'dropoff');
      mv.ready.then(() => settle(start, cur ? { title: cur.text, sub: cur.note ? `“${cur.note}”` : '' } : null));

      // search
      const q = el.querySelector('#q'), results = el.querySelector('#results'), clr = el.querySelector('#clr');
      const near = draft.pickup ? draft.pickup.pt : CONFIG.map.center;
      const showList = (items, title) => {
        results.innerHTML = (title ? `<div class="micro">${title}</div>` : '') + (items.length ? items.map((p, i) => `
          <button class="row" data-i="${i}"><span class="tile">${icon(p.icon || ({ area: 'map-trifold', street: 'signpost', market: 'storefront', health: 'lifebuoy', education: 'identification-card', worship: 'sun', transport: 'motorcycle', money: 'money', food: 'bowl-food' })[p.c] || 'map-pin', { weight: 'bold', size: 20 })}</span>
          <span class="grow"><div class="t">${esc(p.label || p.n)}</div><div class="s">${esc(p.sub || kindLabel(p.c))}${p.p ? ` · ${km(distanceKm(near, p.p))}` : ''}</div></span></button>`).join('')
          : `<div class="empty-state">${mascot({ size: 80, mood: 'worry' })}<div class="h">Nothing called that yet</div><p class="small">Try a nearby market, school or area. Or close search and move the map to the exact spot.</p></div>`);
        results.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => {
          const p = items[+b.dataset.i]; const ll = p.p || p.pt;
          q.blur(); results.classList.remove('on'); skipNext = true;
          mv.map.flyTo({ center: ll, zoom: 17, speed: 1.6, curve: 1.2 });
          settle(ll, { title: p.label === 'Home' || p.label === 'Shop' ? p.text : (p.n || p.text), sub: p.c ? `${kindLabel(p.c)}${p.c === 'area' ? '' : ''}` : (p.note ? `“${p.note}”` : '') });
          if (p.note && !note.value) note.value = p.note;
        }));
      };
      const idle = async () => {
        const saved = api.savedPlaces(me.id).map((s) => ({ ...s, sub: s.text, p: s.pt }));
        const pop = (await popular()).map((p) => ({ ...p }));
        results.innerHTML = '';
        showList([...saved, ...pop], 'Saved and popular');
      };
      let st;
      q.onfocus = () => { results.classList.add('on'); if (!q.value) idle(); };
      q.oninput = () => { clr.hidden = !q.value; clearTimeout(st); st = setTimeout(async () => { if (q.value.trim().length < 2) return idle(); showList(await search(q.value, near)); }, 90); };
      clr.onclick = (e) => { e.preventDefault(); q.value = ''; clr.hidden = true; idle(); q.focus(); };
      el.querySelector('#myloc').onclick = () => {
        if (!navigator.geolocation) return toast('Location is not available', { icon: 'warning', tone: 'saffron' });
        navigator.geolocation.getCurrentPosition((pos) => {
          const ll = [pos.coords.longitude, pos.coords.latitude];
          if (distanceKm(ll, CONFIG.map.center) > 25) return toast('You seem to be outside Tamale. Move the map instead.', { icon: 'map-pin', tone: 'saffron' });
          mv.map.flyTo({ center: ll, zoom: 17.2 });
        }, () => toast('Could not get your location', { icon: 'warning', tone: 'laterite' }), { enableHighAccuracy: true, timeout: 8000 });
      };
      ok.onclick = async () => {
        if (which === 'save') {
          if (distanceKm(chosen, CONFIG.map.center) > 22) return toast('That is outside our Tamale area for now', { icon: 'map-pin', tone: 'saffron' });
          await api.savePlace(me.id, { id: params.id, label: params.label, icon: params.icon || 'map-pin', pt: chosen, text: named.title, note: note.value.trim() });
          haptic([8, 30, 8]); toast(`${params.label} saved`, { icon: 'check-circle', tone: 'leaf' });
          if (params.after) nav.replace(params.after); else nav.pop();
          return;
        }
        const other = which === 'pickup' ? draft.dropoff : draft.pickup;
        if (other && distanceKm(other.pt, chosen) < 0.05) return toast('Pickup and drop-off are the same spot', { icon: 'warning', tone: 'saffron' });
        if (distanceKm(chosen, CONFIG.map.center) > 22) return toast('That is outside our Tamale area for now', { icon: 'map-pin', tone: 'saffron' });
        draft[which] = { pt: chosen, text: named.title.replace(/^Near /, 'Near '), note: note.value.trim() };
        haptic(8);
        if (which === 'pickup' && !draft.dropoff) nav.replace('pick', { which: 'dropoff' });
        else if (draft.pickup && draft.dropoff) nav.replace('details');
        else nav.pop();
      };
      return () => { stopPin(); };
    },
  },

  /* ---------------------------------------------------------------- what and who */
  details: {
    cls: 'scrolly',
    render: () => {
      const sizes = Object.entries(CONFIG.sizes);
      return `
      <div class="topbar">${back()}<span class="grow"></span></div>
      <div class="wrap pad-top" style="padding-bottom:130px">
        <h1 class="display d2" style="margin:0 0 6px">What are we carrying?</h1>
        <p class="body" style="margin:0 0 24px">Helps us send the right bike and lets the rider handle it properly.</p>
        <div class="sec"><span class="micro">Size</span>
          <div class="options three">${sizes.map(([k, s]) => `<button class="option size ${draft.package_size === k ? 'on' : ''}" data-size="${k}"><span class="ic">${icon(s.icon, { weight: 'bold', size: 22 })}</span><span><div class="ot">${s.label}</div><div class="os">${s.blurb}</div></span><span class="check">${icon('check', { weight: 'bold', size: 12 })}</span></button>`).join('')}</div>
          <p class="small" id="sizeEx" style="margin:10px 2px 0">${esc(CONFIG.sizes[draft.package_size].example)}</p></div>
        <div class="sec"><span class="micro">Inside</span>
          <div class="pills">${CONFIG.contents.map((c) => `<button class="pill ${draft.contents === c.id ? 'on' : ''}" data-c="${c.id}">${icon(c.icon, { weight: 'bold', size: 17 })}${c.label}</button>`).join('')}</div>
          <div class="field" style="margin-top:12px"><input class="input" id="desc" placeholder="Anything the rider should know? (optional)" value="${esc(draft.package_description)}"></div></div>
        <div class="sec"><span class="micro">Who receives it</span>
          <div class="stack-sm">
            <div class="field"><input class="input" id="rname" placeholder="Receiver's name" autocomplete="off" value="${esc(draft.receiver_name)}"></div>
            <div class="field"><div class="input-group"><span class="prefix">${icon('phone', { weight: 'bold', size: 18 })}</span><input class="input" id="rphone" inputmode="tel" placeholder="Receiver's phone" value="${esc(phoneFmt(draft.receiver_phone))}" maxlength="13"></div>
              <div class="hint">They get the handover code. The rider calls them on arrival.</div></div>
            <button class="pill sm" id="myself" style="margin-top:2px">${icon('user', { weight: 'bold', size: 15 })}I'll receive it myself</button>
          </div></div>
        <div class="sec"><span class="micro">Who pays the rider</span>
          <div class="payer">
            <button class="option ${draft.payer === 'sender' ? 'on' : ''}" data-payer="sender"><span class="tile saffron">${icon('hand-coins', { weight: 'fill', size: 22 })}</span><span class="grow"><div class="ot">I pay at pickup</div><div class="os">Cash to the rider when they collect</div></span><span class="check">${icon('check', { weight: 'bold', size: 12 })}</span></button>
            <button class="option ${draft.payer === 'receiver' ? 'on' : ''}" data-payer="receiver"><span class="tile">${icon('money', { weight: 'fill', size: 22 })}</span><span class="grow"><div class="ot">Receiver pays</div><div class="os">Cash when the parcel arrives</div></span><span class="check">${icon('check', { weight: 'bold', size: 12 })}</span></button>
          </div></div>
      </div>
      <div class="footer"><button class="btn block" id="go">See price <span class="arrow">${icon('arrow-right', { weight: 'bold', size: 20 })}</span></button></div>`;
    },
    mount(el, p, nav) {
      bindBack(el, nav);
      el.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => {
        draft.package_size = b.dataset.size; haptic(4);
        el.querySelectorAll('[data-size]').forEach((x) => x.classList.toggle('on', x === b));
        el.querySelector('#sizeEx').textContent = CONFIG.sizes[draft.package_size].example;
        if (draft.package_size === 'large') { draft.vehicle = 'moto_king'; toast('Large parcels go by moto king', { icon: 'info', tone: 'indigo' }); }
      }));
      el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { draft.contents = draft.contents === b.dataset.c ? null : b.dataset.c; el.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x.dataset.c === draft.contents)); haptic(4); }));
      el.querySelectorAll('[data-payer]').forEach((b) => (b.onclick = () => { draft.payer = b.dataset.payer; el.querySelectorAll('[data-payer]').forEach((x) => x.classList.toggle('on', x === b)); haptic(4); }));
      const rn = el.querySelector('#rname'), rp = el.querySelector('#rphone');
      const digits = () => rp.value.replace(/\D/g, '').replace(/^233/, '0');
      rp.oninput = () => (rp.value = phoneFmt(digits()));
      el.querySelector('#myself').onclick = () => { rn.value = me.full_name; rp.value = phoneFmt(me.phone); haptic(4); };
      el.querySelector('#go').onclick = () => {
        draft.package_description = el.querySelector('#desc').value.trim();
        draft.receiver_name = rn.value.trim(); draft.receiver_phone = digits();
        const bad = [];
        if (draft.receiver_name.length < 2) bad.push(rn);
        if (!/^0\d{9}$/.test(draft.receiver_phone)) bad.push(rp);
        el.querySelectorAll('.field.error').forEach((f) => f.classList.remove('error'));
        if (bad.length) { bad.forEach((b) => b.closest('.field').classList.add('error')); bad[0].focus(); haptic([20, 30, 20]); return toast(bad[0] === rn ? 'Add the receiver\'s name' : 'Receiver\'s phone needs 10 digits', { icon: 'warning', tone: 'laterite' }); }
        nav.push('review');
      };
    },
  },

  /* ---------------------------------------------------------------- price and confirm */
  review: {
    cls: 'review', map: true,
    render: () => `
      <div class="topbar">${back()}<span class="grow"></span></div>
      <div class="panel">
        <div id="vehicles" class="keep"><div class="skeleton" style="height:72px;border-radius:22px"></div><div class="skeleton" style="height:72px;border-radius:22px;margin-top:10px"></div></div>
        <div class="summary"><span class="small" id="sum"></span><button class="btn soft xs" id="edit">Edit</button></div>
        <div id="sw"></div>
      </div>`,
    mount(el, p, nav) {
      bindBack(el, nav);
      const mv = useMap();
      mv.marker('pickup', pinHtml.pickup(), draft.pickup.pt, { anchor: 'bottom' });
      mv.marker('dropoff', pinHtml.dropoff(), draft.dropoff.pt, { anchor: 'bottom' });
      mv.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      const frame = () => mv.fit([draft.pickup.pt, draft.dropoff.pt], { top: 170, bottom: el.querySelector('.panel').offsetHeight + 40 });
      mv.ready.then(() => requestAnimationFrame(frame));
      mapSheet(el, el.querySelector('.panel'), mv, 128, (h) => mv.fit([draft.pickup.pt, draft.dropoff.pt], { top: 170, bottom: h + 40 }));
      const host = el.querySelector('#vehicles');
      let q = null;
      const paint = (animate) => {
        host.innerHTML = q.options.map((o) => `<button class="vehicle ${draft.vehicle === o.vehicle ? 'on' : ''}" data-v="${o.vehicle}" ${o.available ? '' : 'disabled'}>
          <span class="art">${vehicleIcon(o.vehicle, 28)}</span>
          <span class="grow"><div class="t">${CONFIG.fares[o.vehicle].label} <span class="faint" style="font-weight:500">· ${mins(o.eta)}</span></div><div class="s">${o.available ? CONFIG.fares[o.vehicle].blurb : 'Too small for a large parcel'}</div></span>
          <span class="money price" data-fare="${o.fare}">${cedi(o.fare)}</span></button>`).join('');
        host.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { draft.vehicle = b.dataset.v; haptic(4); paint(false); }));
        if (animate) host.querySelectorAll('[data-fare]').forEach((s) => countUp(s, +s.dataset.fare, { dur: 900, fmt: (n) => cedi(n) }));
        const o = q.options.find((x) => x.vehicle === draft.vehicle);
        el.querySelector('#sum').innerHTML = `${km(q.km)} by road · ${draft.payer === 'sender' ? 'you pay at pickup' : `${esc(first(draft.receiver_name))} pays on arrival`}${q.source === 'estimate' ? ' · approximate' : ''}`;
        sw.querySelector('.lbl span').textContent = `Slide to request · ${cedi(o.fare)}`;
      };
      const sw = el.querySelector('#sw');
      swipe(sw, async () => {
        try {
          const d = await api.requestDelivery({ customer_id: me.id, ...draft, km: q.km, route: q.route });
          draft = null; haptic([10, 40, 20]);
          await nav.reset('live', { id: d.id }, { anim: 'fade-in' });
        } catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite' }); throw e; }
      }, { label: 'Slide to request' });
      el.querySelector('#edit').onclick = () => nav.pop();
      api.quote({ pickup: draft.pickup.pt, dropoff: draft.dropoff.pt, size: draft.package_size }).then((res) => {
        q = draft.quote = res;
        if (!q.options.find((o) => o.vehicle === draft.vehicle).available) draft.vehicle = 'moto_king';
        paint(true);
        mv.route(q.route); frame();
      });
    },
  },

  /* ---------------------------------------------------------------- live: searching, tracking, delivered */
  live: {
    cls: 'live', map: true,
    render: () => `
      <div class="topbar"><button class="iconbtn" id="close" aria-label="Close">${icon('caret-down', { weight: 'bold', size: 20 })}</button><span class="grow"></span>
        <button class="iconbtn" id="help" aria-label="Help">${icon('lifebuoy', { weight: 'bold', size: 20 })}</button></div>
      <div class="sheet-fixed" id="panel"><div class="grab"></div><div id="body"></div></div>`,
    mount(el, { id }, nav) {
      const mv = useMap();
      mv.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      const body = el.querySelector('#body'), panel = el.querySelector('#panel');
      let lastStatus = null, fitted = false, rated = false, radar = null;
      el.querySelector('#close').onclick = () => (nav.depth > 1 ? nav.pop() : nav.reset('home', {}, { anim: 'fade-in' }));
      el.querySelector('#help').onclick = () => helpSheet(el, api.delivery(id));
      const setBottom = () => {};
      mapSheet(el, panel, mv, 170);

      const paint = () => {
        if (nav.current && nav.current.el !== el) return;
        const d = api.delivery(id); if (!d) return;
        const r = d.rider_id ? api.riderPublic(d.rider_id) : null;
        const changed = d.status !== lastStatus; lastStatus = d.status;
        // map
        mv.marker('pickup', pinHtml.pickup(), d.pickup.pt, { anchor: 'bottom' });
        mv.marker('dropoff', pinHtml.dropoff(), d.dropoff.pt, { anchor: 'bottom' });
        if (d.status === 'searching') {
          if (!radar) { radar = mv.marker('radar', '<div class="radar"><i></i><i></i><i></i></div>', d.pickup.pt); }
          const near = api.nearbyRiders(d.pickup.pt, 5);
          Object.keys(mv.markers).filter((k) => k.startsWith('r:') && !near.some((x) => 'r:' + x.id === k)).forEach((k) => mv.remove(k));
          near.forEach((x) => mv.marker('r:' + x.id, pinHtml.ghost(), x.location));
        } else {
          if (radar) { mv.remove('radar'); radar = null; }
          Object.keys(mv.markers).filter((k) => k.startsWith('r:')).forEach((k) => mv.remove(k));
        }
        if (r && api.isActive(d)) mv.rider(r.location, r.heading);
        else mv.remove('rider');

        if (!changed && api.isActive(d) && d.status !== 'searching') { updateEta(d, r); return; }
        // panel content per status
        if (d.status === 'searching') body.innerHTML = searchingView(d);
        else if (api.isActive(d)) body.innerHTML = trackingView(d, r);
        else if (d.status === 'delivered') body.innerHTML = deliveredView(d, r);
        else body.innerHTML = cancelledView(d);
        body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter');
        bind(d, r);
        requestAnimationFrame(setBottom);
        // camera
        if (d.status === 'searching') mv.ready.then(() => mv.map.easeTo({ center: d.pickup.pt, zoom: 15.2, duration: 900 }));
        else if (api.isActive(d) && r) {
          const target = ['accepted', 'arrived_pickup'].includes(d.status) ? d.pickup.pt : d.dropoff.pt;
          mv.ready.then(() => mv.fit([r.location, target], { top: 110, bottom: (panel.classList.contains('collapsed') ? 170 : panel.offsetHeight) + 30 }));
          if (['picked_up', 'arrived_dropoff'].includes(d.status) && d.route) mv.route(d.route, { draw: changed });
        } else if (d.status === 'delivered') { mv.ready.then(() => mv.fit([d.pickup.pt, d.dropoff.pt], { top: 110, bottom: (panel.classList.contains('collapsed') ? 170 : panel.offsetHeight) + 30 })); if (d.route) mv.route(d.route, { draw: false }); }
        if (changed && d.status === 'delivered' && !rated) { haptic([20, 60, 20, 60, 40]); confetti(el); }
        if (changed && ['accepted', 'arrived_pickup', 'arrived_dropoff'].includes(d.status)) haptic([15, 40, 15]);
        if (changed) updateEta(d, r);
      };

      function etaInfo(d, r) {
        if (!r) return null;
        const target = ['accepted', 'arrived_pickup'].includes(d.status) ? d.pickup.pt : d.dropoff.pt;
        const kmLeft = distanceKm(r.location, target) * 1.3;
        return { kmLeft, min: Math.max(1, Math.round((kmLeft / CONFIG.fares[d.vehicle].speedKmh) * 60)) };
      }
      function updateEta(d, r) {
        const e = etaInfo(d, r), big = body.querySelector('#eta');
        if (!e || !big) return;
        const atStop = ['arrived_pickup', 'arrived_dropoff'].includes(d.status);
        big.innerHTML = atStop ? 'Here' : `${e.min}<small>min</small>`;
        const sub = body.querySelector('#etaSub'); if (sub && !atStop) sub.textContent = `${km(e.kmLeft)} away · ${clock(Date.now() + e.min * 60000)}`;
      }

      function searchingView(d) {
        const near = api.nearbyRiders(d.pickup.pt, 5).length;
        const age = (Date.now() - d.created_at) / 1000;
        const stuck = d.no_rider && age > 6;
        return `<div class="searching">
          ${mascot({ size: 96, mood: stuck ? 'worry' : 'search' })}
          <h2 class="display d3">${stuck ? 'Every rider is busy' : 'Finding your rider'}</h2>
          <p class="body lead">${stuck ? `We'll keep asking riders near <b style="color:var(--ink)">${esc(d.pickup.text)}</b>. Most requests are picked up within a few minutes.`
            : `Asking ${near ? `<span class="token indigo">${near} rider${near > 1 ? 's' : ''}</span> ` : 'riders '}near <b style="color:var(--ink)">${esc(d.pickup.text)}</b>, closest first.`}</p>
          <div class="scanbar"></div>
          ${stuck && !api.settings().bots ? `<div class="demo-note" style="text-align:left;margin-bottom:14px">${icon('info', { weight: 'fill', size: 18 })}<span>Testing alone? Open the rider app and go online, or turn on test riders.</span></div>
            <button class="btn indigo block" id="bots" style="margin-bottom:10px">Turn on test riders</button>` : ''}
          <div class="card flat" style="text-align:left;padding:4px 16px;background:var(--card)">${tripLegs(d)}</div>
          <button class="btn danger block" id="cancel" style="margin-top:14px">Cancel request</button>
        </div>`;
      }
      function trackingView(d, r) {
        const steps = ['accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff'];
        const idx = steps.indexOf(d.status);
        const toPickup = idx < 2;
        const rn = esc(first(r ? r.name : 'Your rider'));
        const line = {
          accepted: `<b>${rn}</b> is riding to <span class="token">${esc(d.pickup.text)}</span> to collect your parcel.`,
          arrived_pickup: `<b>${rn}</b> is at the pickup. ${d.payer === 'sender' ? `Have <span class="token saffron">${icon('money', { weight: 'fill' })}${cedi(d.fare)}</span> ready in cash.` : 'Hand over the parcel.'}`,
          picked_up: `Parcel collected. <b>${rn}</b> is taking it to <span class="token indigo">${esc(first(d.receiver_name))}</span>.`,
          arrived_dropoff: `<b>${rn}</b> has arrived. <b>${esc(first(d.receiver_name))}</b> needs to give the code below${d.payer === 'receiver' ? ` and pay <span class="token saffron">${cedi(d.fare)}</span>` : ''}.`,
        }[d.status];
        const code = api.handoverCode(d.id), self = d.receiver_phone === me.phone;
        return `
          <div class="eta-row keep"><div><div class="micro" style="color:var(--indigo)">${toPickup ? 'Arriving for pickup' : 'Arriving at drop-off'}</div>
            <div class="money big" id="eta" style="margin-top:8px">–</div></div>
            <div style="text-align:right"><div class="small" id="etaSub"></div><div class="small faint" style="margin-top:2px">${esc(d.ref)}</div></div></div>
          <p class="status-line keep">${line}</p>
          <div class="steps">${steps.map((s, i) => `<i class="${i < idx ? 'done' : i === idx ? 'now done' : ''}"></i>`).join('')}</div>
          ${r ? `<div class="rider-card">
            <span class="avatar fugu"><span>${initials(r.name)}</span></span>
            <span class="grow"><div class="t">${esc(r.name)}</div><div class="s">${icon('star', { weight: 'fill', size: 13 })} ${r.rating.toFixed(1)} · ${CONFIG.fares[r.vehicle].label} <span class="plate">${esc(r.plate)}</span></div></span>
            <a class="iconbtn flat" href="tel:${esc(r.phone)}" aria-label="Call rider">${icon('phone', { weight: 'fill', size: 20 })}</a>
            <button class="iconbtn flat" id="msg" aria-label="Message rider">${icon('chat-circle-text', { weight: 'fill', size: 20 })}</button></div>` : ''}
          ${code ? `<div class="code-card ${d.status === 'arrived_dropoff' ? 'now' : ''}"><div class="fugu stripe"></div>
            <div class="k">${d.status === 'arrived_dropoff'
              ? (self ? 'The rider is here. Read this code out to them.' : `The rider is with ${esc(first(d.receiver_name))} now. Make sure they have this code.`)
              : (self ? 'Handover code. Give it to the rider when they arrive.' : `Handover code. Send it to ${esc(first(d.receiver_name))} now; the rider can't hand over without it.`)}</div>
            <div class="digits">${code.split('').map((c) => `<span>${c}</span>`).join('')}</div>
            ${self ? '' : `<div class="actions"><a class="btn on-dark xs" href="https://wa.me/233${d.receiver_phone.slice(1)}?text=${encodeURIComponent(`Your parcel from ${me.full_name} is on the way with ${r ? r.name : 'our rider'}. When they arrive, give them this code: ${code}`)}" target="_blank" rel="noopener">${icon('share-network', { weight: 'bold', size: 15 })}Send on WhatsApp</a>
              <button class="btn xs" style="--bg:rgba(255,255,255,.12)" id="copy">${icon('copy', { weight: 'bold', size: 15 })}Copy</button></div>`}
          </div>` : `<div class="code-card locked"><div class="k">${icon('lock-key', { weight: 'fill', size: 16 })} Your handover code unlocks once ${rn} has the parcel. ${self ? 'You’ll' : `${esc(first(d.receiver_name))} will`} give it to the rider at the drop-off.</div></div>`}
          <div class="card flat trip">${tripLegs(d)}<div class="kv"><span class="k">Fare, cash</span><span class="v money" style="font-size:18px">${cedi(d.fare)}</span></div></div>
          ${['accepted', 'arrived_pickup'].includes(d.status) ? `<button class="btn ghost block" id="cancel" style="margin-top:8px;color:var(--laterite)">Cancel delivery</button>` : ''}`;
      }
      function deliveredView(d, r) {
        return `<div class="done-view">
          ${mascot({ size: 104, mood: 'happy' })}
          <h2 class="display d2">Delivered.</h2>
          <p class="body" style="margin:0 0 4px"><b style="color:var(--ink)">${esc(first(d.receiver_name))}</b> has the parcel. ${clock(d.delivered_at)}, ${mins((d.delivered_at - d.created_at) / 60000)} from request.</p>
          ${d.rating ? `<p class="small" style="margin:14px 0 18px">You rated ${esc(first(r ? r.name : 'the rider'))} ${'★'.repeat(d.rating)}</p>` : `
          <div class="card pad" style="margin:18px 0 14px"><div class="h" style="margin-bottom:12px">How was ${esc(first(r ? r.name : 'your rider'))}?</div>
            <div class="stars" id="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-s="${n}" aria-label="${n} stars">${icon('star', { weight: 'fill', size: 38 })}</button>`).join('')}</div></div>`}
          <div class="card flat trip" style="text-align:left">${tripLegs(d)}<div class="kv"><span class="k">Paid in cash</span><span class="v money" style="font-size:18px">${cedi(d.fare)}</span></div></div>
          <button class="btn block" id="done" style="margin-top:14px">Done</button>
        </div>`;
      }
      function cancelledView(d) {
        return `<div class="done-view">${mascot({ size: 96, mood: 'worry' })}<h2 class="display d3">Cancelled</h2>
          <p class="body">${esc(d.cancel_reason || 'This delivery was cancelled.')}</p><button class="btn block" id="done" style="margin-top:18px">Back home</button></div>`;
      }
      function bind(d, r) {
        const c = body.querySelector('#cancel');
        if (c) c.onclick = () => cancelSheet(el, d);
        const b = body.querySelector('#bots'); if (b) b.onclick = () => busy(b, () => api.setBots(true)).then(() => toast('Test riders are online', { icon: 'motorcycle', tone: 'indigo' }));
        const cp = body.querySelector('#copy'); if (cp) cp.onclick = () => navigator.clipboard.writeText(api.handoverCode(d.id)).then(() => toast('Code copied'));
        const m = body.querySelector('#msg'); if (m) m.onclick = () => toast('Messaging comes with the live backend. Call for now.', { icon: 'chat-circle-text', tone: 'indigo' });
        const done = body.querySelector('#done'); if (done) done.onclick = () => nav.reset('home', {}, { anim: 'fade-in' });
        body.querySelectorAll('#stars [data-s]').forEach((s) => (s.onclick = async () => {
          const n = +s.dataset.s; body.querySelectorAll('#stars [data-s]').forEach((x) => x.classList.toggle('on', +x.dataset.s <= n)); haptic(6);
          rated = true; await api.rateDelivery(d.id, n); toast(n >= 4 ? `Thanks! We'll tell ${first(r ? r.name : 'them')}.` : 'Thanks. We read every rating.', { icon: 'heart', tone: 'leaf' });
        }));
      }
      const un = api.subscribe(paint);
      const t = setInterval(() => { const d = api.delivery(id); if (d && d.status === 'searching') { lastStatus = null; paint(); } }, 4000);
      mv.ready.then(paint); paint();
      return () => { un(); clearInterval(t); };
    },
  },

  /* ---------------------------------------------------------------- activity */
  activity: {
    cls: 'scrolly',
    render: () => {
      const list = api.customerDeliveries(me.id);
      const live = list.filter(api.isActive), past = list.filter((d) => !api.isActive(d));
      const row = (d) => `<button class="row dl-row" data-id="${d.id}">
        <span class="tile ${statusTone(d.status)}">${icon(d.status === 'delivered' ? 'check-circle' : d.status === 'cancelled' ? 'x' : 'motorcycle', { weight: 'fill', size: 20 })}</span>
        <span class="grow"><div class="t">${esc(d.dropoff.text)}</div><div class="s">${esc(api.STATUS[d.status].short)} · ${ago(d.delivered_at || d.cancelled_at || d.created_at)}</div></span>
        <span class="money" style="font-size:17px">${cedi(d.fare)}</span></button>`;
      return `<div class="wrap pad-bottom" style="padding-top:calc(var(--safe-top) + 24px)">
        <h1 class="display d2 page-title">Activity</h1>
        ${list.length ? `${live.length ? `<span class="micro group-label">Happening now</span><div class="card" style="padding:0 16px">${live.map(row).join('')}</div>` : ''}
          <span class="micro group-label">Earlier</span><div class="card" style="padding:0 16px">${past.map(row).join('') || '<p class="small" style="padding:16px 0">Nothing yet.</p>'}</div>`
          : `<div class="empty-state">${mascot({ size: 110, mood: 'sleep' })}<div class="title">Nothing sent yet</div><p class="body">Your deliveries will show up here.</p></div>`}
      </div>`;
    },
    mount(el, p, nav) {
      el.classList.add('enter');
      dock(el, nav, 'activity');
      el.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { const d = api.delivery(b.dataset.id); nav.push(api.isActive(d) ? 'live' : 'receipt', { id: d.id }); }));
    },
  },

  /* ---------------------------------------------------------------- receipt */
  receipt: {
    cls: 'scrolly',
    render: ({ id }) => {
      const d = api.delivery(id), r = d.rider_id && api.riderPublic(d.rider_id);
      return `<div class="topbar">${back()}</div>
      <div class="wrap pad-top enter" style="padding-bottom:40px">
        <span class="badge ${statusTone(d.status)}">${esc(api.STATUS[d.status].short)}</span>
        <h1 class="display d2" style="margin:12px 0 4px">${esc(d.dropoff.text)}</h1>
        <p class="body" style="margin:0 0 20px">${new Date(d.created_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${esc(d.ref)}</p>
        <div class="card pad">${tripLegs(d)}</div>
        <div class="card pad" style="margin-top:12px">
          ${r ? `<div class="kv"><span class="k">Rider</span><span class="v">${esc(r.name)}</span></div>` : ''}
          <div class="kv"><span class="k">Receiver</span><span class="v">${esc(d.receiver_name)}</span></div>
          <div class="kv"><span class="k">Parcel</span><span class="v">${CONFIG.sizes[d.package_size].label}${d.contents ? ', ' + esc((CONFIG.contents.find((c) => c.id === d.contents) || {}).label || '') : ''}</span></div>
          <div class="kv"><span class="k">Distance</span><span class="v">${km(d.distance_km)}</span></div>
          <div class="kv"><span class="k">Paid by</span><span class="v">${d.payer === 'sender' ? 'You, at pickup' : 'Receiver, on arrival'}</span></div>
          ${d.rating ? `<div class="kv"><span class="k">Your rating</span><span class="v" style="color:var(--saffron)">${'★'.repeat(d.rating)}</span></div>` : ''}
          <div class="total-row"><span class="h">Total, cash</span><span class="money">${cedi(d.fare)}</span></div>
        </div>
        <button class="btn soft block" id="again" style="margin-top:16px">${icon('arrows-left-right', { weight: 'bold', size: 18 })}Send the same again</button>
      </div>`;
    },
    mount(el, { id }, nav) {
      bindBack(el, nav);
      el.querySelector('#again').onclick = () => {
        const d = api.delivery(id);
        draft = { ...newDraft(), pickup: d.pickup, dropoff: d.dropoff, package_size: d.package_size, contents: d.contents, receiver_name: d.receiver_name, receiver_phone: d.receiver_phone, payer: d.payer, vehicle: d.vehicle };
        nav.reset('home').then(() => nav.push('details'));
      };
    },
  },

  /* ---------------------------------------------------------------- account */
  account: {
    cls: 'scrolly',
    render: () => {
      const saved = api.savedPlaces(me.id), n = api.customerDeliveries(me.id).filter((d) => d.status === 'delivered').length;
      const has = (id) => saved.some((x) => x.id === id);
      const row = (id, ic, t, sub, tone = '', tail = icon('caret-right', { weight: 'bold', size: 16, cls: 'faint' })) =>
        `<button class="row" data-act="${id}"><span class="tile ${tone}">${icon(ic, { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">${t}</div>${sub ? `<div class="s">${sub}</div>` : ''}</span>${tail}</button>`;
      return `<div class="wrap pad-bottom" style="padding-top:calc(var(--safe-top) + 24px)">
        <div class="enter">
          <div class="me-head">
            <span class="avatar fugu" style="width:68px;height:68px;font-size:24px"><span>${initials(me.full_name)}</span></span>
            <div><h1 class="display d3" style="margin:0">${esc(me.full_name || 'You')}</h1><div class="body">${esc(phoneFmt(me.phone))} · ${n} delivered</div></div>
          </div>
          <span class="micro group-label">Your details</span>
          <div class="card" style="padding:0 16px">
            ${row('name', 'user', 'Name', esc(me.full_name))}
            ${row('phone', 'device-mobile', 'Phone number', esc(phoneFmt(me.phone)))}
          </div>
          <span class="micro group-label">Saved places</span>
          <div class="card" style="padding:0 16px">
            ${saved.map((x) => `<button class="row" data-place="${esc(x.id)}"><span class="tile">${icon(x.icon || 'map-pin', { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">${esc(x.label)}</div><div class="s">${esc(x.text)}${x.note ? ` · “${esc(x.note)}”` : ''}</div></span>${icon('pencil-simple', { weight: 'bold', size: 16, cls: 'faint' })}</button>`).join('')}
            ${has('home') ? '' : row('add-home', 'house', 'Add home', 'One-tap pickup from home', 'indigo', icon('plus', { weight: 'bold', size: 16, cls: 'faint' }))}
            ${has('work') ? '' : row('add-work', 'briefcase', 'Add work', 'Your shop or office', 'indigo', icon('plus', { weight: 'bold', size: 16, cls: 'faint' }))}
          </div>
          <span class="micro group-label">Help</span>
          <div class="card" style="padding:0 16px">
            <a class="row" href="tel:${CONFIG.support.phone.replace(/\s/g, '')}" style="text-decoration:none"><span class="tile">${icon('headset', { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">Call support</div><div class="s">${CONFIG.support.phone}</div></span></a>
            <a class="row" href="https://wa.me/${CONFIG.support.whatsapp}" target="_blank" rel="noopener" style="text-decoration:none"><span class="tile leaf">${icon('chat-circle-text', { weight: 'fill', size: 20 })}</span><span class="grow"><div class="t">WhatsApp us</div><div class="s">Replies within minutes, 7am to 9pm</div></span></a>
          </div>
          <span class="micro group-label">Legal</span>
          <div class="card" style="padding:0 16px">
            ${row('terms', 'scroll', 'Terms', 'What you can send, cancelling, problems')}
            ${row('privacy', 'shield-check', 'Privacy', 'What we keep and why')}
          </div>
          <span class="micro group-label">Testing</span>
          <div class="card" style="padding:0 16px">
            <label class="row"><span class="tile indigo">${icon('motorcycle', { weight: 'fill', size: 20 })}</span><span class="grow"><div class="t">Test riders</div><div class="s">Bot riders who accept and drive by themselves</div></span><input type="checkbox" class="switch" id="bots" ${api.settings().bots ? 'checked' : ''}></label>
            <button class="row" id="reset"><span class="tile laterite">${icon('arrows-left-right', { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">Reset test data</div><div class="s">Clears every delivery and account in both apps</div></span></button>
          </div>
          <button class="btn soft block" id="out" style="margin-top:22px">${icon('sign-out', { weight: 'bold', size: 18 })}Log out</button>
          <button class="btn ghost block danger-text" id="del" style="margin-top:6px">Delete my account</button>
        </div></div>`;
    },
    mount(el, p, nav) {
      dock(el, nav, 'account');
      const refresh = () => nav.reset('account', {}, { anim: 'tab' });
      el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'name') return nameSheet(el, refresh);
        if (a === 'phone') return nav.push('newphone');
        if (a === 'add-home') return nav.push('pick', { which: 'save', id: 'home', label: 'Home', icon: 'house' });
        if (a === 'add-work') return nav.push('pick', { which: 'save', id: 'work', label: 'Work', icon: 'briefcase' });
        if (a === 'terms' || a === 'privacy') return termsSheet(el, a);
      }));
      el.querySelectorAll('[data-place]').forEach((b) => (b.onclick = () => { const x = api.savedPlaces(me.id).find((y) => y.id === b.dataset.place); nav.push('pick', { which: 'save', id: x.id, label: x.label, icon: x.icon }); }));
      el.querySelector('#bots').onchange = (e) => api.setBots(e.target.checked).then(() => toast(e.target.checked ? 'Test riders are online' : 'Test riders went offline', { icon: 'motorcycle', tone: 'indigo' }));
      el.querySelector('#reset').onclick = () => confirmSheet(el, 'Reset all test data?', 'Every delivery, account and wallet change in both apps goes back to the start.', 'Reset', async () => { await api.resetAll(); localStorage.removeItem(SESSION); me = null; draft = null; nav.reset('welcome'); });
      el.querySelector('#out').onclick = () => confirmSheet(el, 'Log out?', 'You’ll need a code sent to your phone to log back in.', 'Log out', async () => { localStorage.removeItem(SESSION); me = null; draft = null; nav.reset('welcome'); });
      el.querySelector('#del').onclick = () => deleteSheet(el, nav);
    },
  },
  /* change number: new number, then a code sent to it */
  newphone: phoneScreen({
    mode: 'change', kicker: 'Change number', title: 'Your new number', lead: 'We’ll text a code to the new number to make sure it’s yours.',
    precheck: async (el, nav, who) => {
      if (who.phone === me.phone) { toast('That’s already your number.', { icon: 'info', tone: 'indigo' }); return false; }
      if (api.accountExists(who.phone, 'customer')) { toast('That number already has an account.', { icon: 'warning', tone: 'laterite' }); return false; }
      return true;
    },
    next: (nav, who, sent) => nav.push('newphonecode', { ...who, sent }),
  }),
  newphonecode: codeScreen({
    role: 'customer',
    verify: (phone, code) => api.changePhone(me.id, phone, code),
    done: async (nav, profile) => { me = profile; toast('Number changed', { icon: 'check-circle', tone: 'leaf' }); await nav.popTo('account'); nav.reset('account', {}, { anim: 'tab' }); },
  }),
};

/* ---------------------------------------------------------------- shared fragments */
function tripLegs(d) {
  return `<div class="legs">
    <div class="leg"><span class="mk2 ring-dot"></span><div class="t">${esc(d.pickup.text)}</div><div class="s">${d.pickup.note ? '“' + esc(d.pickup.note) + '”' : 'Pickup'}</div></div>
    <div class="leg"><span class="mk2 sq-dot"></span><div class="t">${esc(d.dropoff.text)}</div><div class="s">${esc(d.receiver_name)} · ${esc(phoneFmt(d.receiver_phone))}</div></div>
  </div>`;
}
function nameSheet(host, after) {
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 14px">Your name</h2>
    <label class="field"><span class="label">Full name</span><input class="input" id="nm" autocomplete="name" value="${esc(me.full_name)}"></label>
    <button class="btn block" id="save" style="margin-top:18px">Save</button>`);
  const nm = s.el.querySelector('#nm'), b = s.el.querySelector('#save');
  nm.oninput = () => (b.disabled = nm.value.trim().length < 3);
  setTimeout(() => nm.focus(), 350);
  b.onclick = () => busy(b, async () => { me = await api.updateProfile(me.id, { full_name: nm.value.trim().replace(/\s+/g, ' ') }); await s.close(); toast('Name updated', { icon: 'check-circle', tone: 'leaf' }); after(); });
}
function deleteSheet(host, nav) {
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 8px">Delete your account?</h2>
    <p class="body" style="margin:0 0 6px">Your name, number and saved places are removed. Receipts of past deliveries are kept for 6 years without your details, as the law requires.</p>
    <p class="body" style="margin:0 0 16px">This can’t be undone. Type <b class="ink">DELETE</b> to confirm.</p>
    <input class="input" id="cf" autocomplete="off" autocapitalize="characters" placeholder="DELETE">
    <button class="btn block" id="go" style="margin-top:16px;--bg:var(--laterite)" disabled>Delete my account</button>
    <button class="btn ghost block" id="no" style="margin-top:6px">Keep my account</button>`);
  const cf = s.el.querySelector('#cf'), go = s.el.querySelector('#go');
  cf.oninput = () => (go.disabled = cf.value.trim().toUpperCase() !== 'DELETE');
  s.el.querySelector('#no').onclick = () => s.close();
  go.onclick = () => busy(go, async () => {
    try { await api.deleteAccount(me.id); } catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite', ms: 4200 }); return; }
    await s.close(); localStorage.removeItem(SESSION); me = null; draft = null; nav.reset('welcome'); toast('Your account has been deleted.', { icon: 'check-circle' });
  });
}
function cancelSheet(host, d) {
  const reasons = ['Changed my mind', 'Wrong address', 'Taking too long', 'Found another way'];
  let pick = reasons[0];
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 6px">Cancel this delivery?</h2>
    <p class="body" style="margin:0 0 16px">${d.status === 'searching' ? 'No charge, no rider has accepted yet.' : 'Your rider is already on the way. Please only cancel if you must.'}</p>
    <div class="pills" id="rs">${reasons.map((r, i) => `<button class="pill ${i ? '' : 'on'}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <button class="btn block" style="margin-top:20px;--bg:var(--laterite)" id="yes">Cancel delivery</button>
    <button class="btn ghost block" id="no" style="margin-top:6px">Keep it</button>`);
  s.el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { pick = b.dataset.r; s.el.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b)); }));
  s.el.querySelector('#no').onclick = () => s.close();
  s.el.querySelector('#yes').onclick = (e) => busy(e.currentTarget, async () => {
    try { await api.cancelDelivery(d.id, me.id, pick); s.close(); toast('Delivery cancelled', { icon: 'x', tone: 'laterite' }); } catch (err) { toast(err.message, { icon: 'warning', tone: 'laterite' }); }
  });
}
function helpSheet(host, d) {
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 16px">Need a hand?</h2>
    <div class="card" style="padding:0 16px">
      <a class="row" href="tel:${CONFIG.support.phone.replace(/\s/g, '')}" style="text-decoration:none"><span class="tile">${icon('headset', { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">Call dispatch</div><div class="s">Quote ${esc(d.ref)}</div></span></a>
      <a class="row" href="https://wa.me/${CONFIG.support.whatsapp}?text=${encodeURIComponent('Help with delivery ' + d.ref)}" target="_blank" rel="noopener" style="text-decoration:none"><span class="tile leaf">${icon('chat-circle-text', { weight: 'fill', size: 20 })}</span><span class="grow"><div class="t">WhatsApp dispatch</div><div class="s">We'll reply in minutes</div></span></a>
    </div><button class="btn soft block" style="margin-top:16px" id="x">Close</button>`);
  s.el.querySelector('#x').onclick = () => s.close();
}
function confirmSheet(host, title, text, yes, fn) {
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 8px">${esc(title)}</h2><p class="body" style="margin:0 0 20px">${esc(text)}</p>
    <button class="btn block" style="--bg:var(--laterite)" id="y">${esc(yes)}</button><button class="btn ghost block" style="margin-top:6px" id="n">Not now</button>`);
  s.el.querySelector('#n').onclick = () => s.close();
  s.el.querySelector('#y').onclick = async () => { await s.close(); fn(); };
}
function confetti(host) {
  const c = document.createElement('div'); c.className = 'confetti';
  const colors = ['#3A35E0', '#FFB21C', '#14130F', '#17955A', '#DE4A28', '#fff'];
  c.innerHTML = Array.from({ length: 70 }, () => {
    const x = Math.random() * 100, d = 1.6 + Math.random() * 1.6, delay = Math.random() * 0.5, r = (Math.random() * 720 - 360) | 0;
    return `<i style="left:${x}%;background:${colors[(Math.random() * colors.length) | 0]};animation-duration:${d}s;animation-delay:${delay}s;--r:${r}deg;${Math.random() > 0.5 ? 'width:6px;height:6px;border-radius:50%' : ''}"></i>`;
  }).join('');
  host.append(c); setTimeout(() => c.remove(), 3800);
}

/* code entry lives in the design package */
import * as uiExtra from '/design/ui.js';

/* ---------------------------------------------------------------- boot */
const nav = createNav(app, screens);
navRef = nav; nav.onChange = syncDock;
if (document.body.classList.contains('wide')) useMap();   // the map is the backdrop from the first screen
const sid = localStorage.getItem(SESSION);
me = sid && api.profile(sid);
if (me && me.deleted_at) me = null;
if (new URLSearchParams(location.search).has('welcome')) nav.reset('welcome');   // design preview of the first screen
else if (me && me.full_name) {
  const live = api.customerDeliveries(me.id).find(api.isActive);
  nav.reset('home').then(() => { if (live) nav.push('live', { id: live.id }); });
} else nav.reset('welcome');
