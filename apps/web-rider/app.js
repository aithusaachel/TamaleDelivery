/* Rider web app. Each screen here becomes one Flutter screen. */
import { dragSheet, createTabbar, mountShell, createNav, icon, esc, toast, sheet, swipe, countUp, busy, haptic, cedi, km, mins, ago, clock, greeting, first, phoneFmt, codeEntry, chrome } from '/design/ui.js';
import { mascot, setMood } from '/design/mascot.js';
import { onboardingScreens, routeRider } from './onboarding.js';
import { CONFIG } from '/core/config.js';
import { distanceKm, along, remaining } from '/core/geo.js';
import * as api from '/core/backend.js';
import { route } from '/core/route.js';
import { describe } from '/core/places.js';
import { createMap, pinHtml } from '/core/mapview.js';

const app = mountShell();
const SESSION = 'td.rider.session';
let me = null;
api.startEngine();

/* one map for the whole app, under every screen */
let stage = null;
function useMap() {
  if (!stage) { const el = document.createElement('div'); el.className = 'mapstage'; app.prepend(el); stage = createMap(el, { quiet: true, zoom: 15 }); }
  stage.clear();
  return stage;
}

const back = () => `<button class="iconbtn" data-back aria-label="Back">${icon('caret-left', { weight: 'bold', size: 20 })}</button>`;
const bindBack = (el, nav) => el.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => nav.pop()));
const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const customerOf = (d) => api.profile(d.customer_id) || { full_name: 'Customer', phone: '' };
const navLink = (pt) => `https://www.google.com/maps/dir/?api=1&destination=${pt[1]},${pt[0]}&travelmode=driving`;

/* a short two-note chime for new offers, made on the fly */
function chime() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [[880, 0], [1320, 0.16]].forEach(([f, t]) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.5);
      o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.55);
    });
  } catch {}
}

const RIDER_STEP = { accepted: 'Head to pickup', arrived_pickup: 'Collect the parcel', picked_up: 'Head to drop-off', arrived_dropoff: 'Hand it over' };

/* bottom dock: ONE for the whole app (see the customer app); a live job pill replaces the tabs during a job */
const dockEl = document.createElement('div'); dockEl.className = 'dock away';
const tabsHost = document.createElement('div'); const liveHost = document.createElement('div'); liveHost.hidden = true;
dockEl.append(tabsHost, liveHost); app.append(dockEl);
let navRef = null, jobKey = null;
const tabs = createTabbar(tabsHost, [{ id: 'home', icon: 'motorcycle', label: 'Ride' }, { id: 'earnings', icon: 'trend-up', label: 'Earnings' }, { id: 'wallet', icon: 'wallet', label: 'Wallet' }, { id: 'profile', icon: 'user-circle', label: 'You' }],
  (id) => navRef.reset(id, {}, { anim: 'tab' }));
function syncDock() {
  const top = navRef && navRef.current, tab = top && top.el.dataset.tab;
  dockEl.classList.toggle('away', !tab || !me);
  if (!tab || !me) return;
  tabs.set(tab); tabs.dark(top.el.classList.contains('on'));
  const st = api.riderState(me.id), d = st && st.job;
  const k = d ? `${d.id}${d.status}` : '';
  tabsHost.hidden = !!d; liveHost.hidden = !d;
  if (k === jobKey) return; jobKey = k;
  if (!d) { liveHost.innerHTML = ''; return; }
  liveHost.innerHTML = `<button class="livepill" data-job><span class="av" style="background:var(--saffron);color:var(--ink)">${icon('package', { weight: 'fill', size: 24 })}</span>
    <span class="grow"><span class="t">${esc(RIDER_STEP[d.status])}</span><span class="s">${esc(['accepted', 'arrived_pickup'].includes(d.status) ? d.pickup.text : d.dropoff.text)}</span></span>
    <span class="go">${icon('arrow-up-right', { weight: 'bold', size: 18 })}</span></button>`;
  liveHost.querySelector('[data-job]').onclick = () => navRef.push('job', { id: d.id });
}
api.subscribe(syncDock);
function dock(host, nav, current) { host.dataset.tab = current; navRef = nav; syncDock(); return { draw: syncDock }; }

/* ---------------------------------------------------------------- offers: watched globally so they pop over any screen */
let offerShown = null;
function watchOffers(nav) {
  const check = () => {
    if (!me) return;
    const st = api.riderState(me.id);
    if (st && st.offer && offerShown !== st.offer.id) {
      offerShown = st.offer.id; chime(); haptic([60, 80, 60, 80, 60]);
      nav.push('offer', { id: st.offer.id }, { modal: true });
    }
  };
  api.subscribe(check); setInterval(check, 1000);
}

/* ---------------------------------------------------------------- simulated riding (until we read the real GPS) */
const sim = { on: false, timer: null, path: null, started: 0, offset: 0, jobLeg: null };
async function startSim(job) {
  const leg = ['accepted', 'arrived_pickup'].includes(job.status) ? 'pickup' : 'dropoff';
  const target = leg === 'pickup' ? job.pickup.pt : job.dropoff.pt;
  const st = api.riderState(me.id);
  const r = leg === 'dropoff' && job.route ? { coords: remaining(job.route, st.rider.location) } : await route(st.rider.location, target);
  sim.path = r.coords; sim.started = performance.now(); sim.on = true; sim.jobLeg = job.id + leg;
  clearInterval(sim.timer);
  const SPEED = (CONFIG.fares[job.vehicle].speedKmh * 3) / 3600000; // 3x real speed
  sim.timer = setInterval(() => {
    const pos = along(sim.path, (performance.now() - sim.started) * SPEED);
    api.updateLocation(me.id, pos.point, pos.heading);
    if (pos.done) stopSim();
  }, 1000);
}
function stopSim() { sim.on = false; clearInterval(sim.timer); sim.timer = null; }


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
  ...onboardingScreens({
    me: () => me,
    setMe: (p) => { me = p; localStorage.setItem(SESSION, p.id); },
    signOut: (nav) => { stopSim(); localStorage.removeItem(SESSION); me = null; nav.reset('welcome'); },
    chime, swipe,
  }),

  /* ---------------------------------------------------------------- home: go online, wait for jobs */
  home: {
    cls: 'r-home', map: true,
    render: () => `
      <div class="topbar"><div class="chip" id="chip"><span class="dot"></span><span id="chipT">Offline</span></div><span class="grow"></span>
        <button class="iconbtn" id="center" aria-label="Centre on me">${icon('crosshair-simple', { weight: 'bold', size: 20 })}</button></div>
      <div class="panel"><div id="body"></div></div>`,
    mount(el, p, nav) {
      const st0 = api.riderState(me.id);
      const mv = useMap();
      const frame = () => { mv.map.setPadding({ top: 60, bottom: el.querySelector('.panel').offsetHeight - 20, left: 0, right: 0 }); mv.map.easeTo({ center: api.riderState(me.id).rider.location, zoom: 15.2, duration: 700 }); };
      const d = dock(el, nav, 'home');
      const body = el.querySelector('#body');
      let lastOn = null, area = '';
      const paint = async () => {
        if (nav.current && nav.current.el !== el) return;   // another screen owns the map
        const st = api.riderState(me.id); if (!st) return;
        const on = st.rider.online;
        mv.rider(st.rider.location, st.rider.heading, { tone: on ? 'indigo' : 'ink' });
        el.classList.toggle('on', on); chrome(false);
        el.querySelector('#chipT').textContent = on ? 'Online' : 'Offline';
        d.draw();
        requestAnimationFrame(() => mv.map.setPadding({ top: 60, bottom: el.querySelector('.panel').offsetHeight - 20, left: 0, right: 0 }));
        if (on === lastOn && body.childElementCount) { const e = body.querySelector('#earned'); if (e) e.textContent = cedi(st.today.earned); return; }
        lastOn = on;
        const owed = -st.rider.wallet_balance, limit = CONFIG.creditLimit;
        body.innerHTML = `
          ${st.overLimit ? `<div class="warn">${icon('warning', { weight: 'fill', size: 20 })}<span>You owe ${cedi(owed)} in commission. Top up to go online.</span><button class="btn xs" style="--bg:var(--laterite)" id="topup">Top up</button></div>`
            : owed > limit * 0.75 ? `<div class="warn" style="background:var(--saffron-soft);color:var(--saffron-ink)">${icon('warning', { weight: 'fill', size: 20 })}<span>${cedi(owed)} owed of your ${cedi(limit, { dp: 0 })} limit. Top up soon.</span></div>` : ''}
          <div class="state keep">
            <div class="grow">
              <h2 class="display d2">${on ? 'You\'re online.' : `${greeting()}, ${esc(first(me.full_name))}.`}</h2>
              <p id="line">${on ? `Jobs near <span class="token dark">${icon('map-pin', { weight: 'fill' })}<span id="area">${esc(area || 'you')}</span></span> come to you. Keep the app open.` : 'You\'re offline. Go online when you\'re ready to take jobs.'}</p>
            </div>
            ${mascot({ size: 70, mood: on ? 'search' : 'sleep' })}
          </div>
          <div class="stats">
            <div class="stat"><div class="k">Earned today</div><div class="v money" id="earned">${cedi(0)}</div></div>
            <div class="stat"><div class="k">Trips</div><div class="v money">${st.today.trips}</div></div>
            <div class="stat"><div class="k">Rating</div><div class="v money">${st.rider.rating.toFixed(1)}</div></div>
          </div>
          <div id="sw"></div>`;
        countUp(body.querySelector('#earned'), st.today.earned, { dur: 800, fmt: (n) => cedi(n) });
        const sw = body.querySelector('#sw');
        swipe(sw, async () => {
          try { await api.setOnline(me.id, !on); toast(on ? 'You\'re offline. Rest well.' : 'You\'re online. Jobs will come to you.', { icon: on ? 'moon' : 'broadcast', tone: on ? '' : 'leaf' }); }
          catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite', ms: 3800 }); throw e; }
        }, { label: on ? 'Slide to go offline' : 'Slide to go online', tone: on ? '' : 'leaf', iconName: on ? 'moon' : 'power' });
        if (on) sw.style.background = 'var(--night-3)';
        const tu = body.querySelector('#topup'); if (tu) tu.onclick = () => topUpSheet(el);
        if (on) describe(st.rider.location).then((x) => { area = x.area; const a = body.querySelector('#area'); if (a) a.textContent = area; });
      };
      el.querySelector('#center').onclick = () => mv.map.flyTo({ center: api.riderState(me.id).rider.location, zoom: 15.5 });
      mv.ready.then(paint); paint(); requestAnimationFrame(frame);
      const sheetCtl = mapSheet(el, el.querySelector('.panel'), mv, 205);
      const un = api.subscribe(paint);
      el._show = () => { mv.clear(); frame(); paint(); };
      return () => { un(); };
    },
    resume(el) { el._show && el._show(); },
  },

  /* ---------------------------------------------------------------- offer: full-screen, 30 seconds */
  offer: {
    cls: 'offer', dark: true,
    render: ({ id }) => {
      const st = api.riderState(me.id); const o = st.offer; if (!o || o.id !== id) return '<div></div>';
      const d = o.delivery, earn = d.fare - Math.round(d.fare * CONFIG.commissionRate * 100) / 100;
      const C = 2 * Math.PI * 96;
      return `
        <div class="top"><span class="badge" style="background:var(--night-2);color:#fff">${icon('lightning', { weight: 'fill', size: 13 })} New job</span>
          <span class="badge" style="background:var(--night-2);color:rgba(255,255,255,.7)">${CONFIG.fares[d.vehicle].label} · ${CONFIG.sizes[d.package_size].label}</span></div>
        <div class="ring" id="ring"><svg viewBox="0 0 210 210"><circle class="track" cx="105" cy="105" r="96" fill="none" stroke-width="10"/>
          <circle class="bar" id="bar" cx="105" cy="105" r="96" fill="none" stroke-width="10" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
          <div class="c"><div class="money earn" id="earn">${cedi(earn)}</div><div class="lbl">you keep, after ${Math.round(CONFIG.commissionRate * 100)}% commission</div><div class="secs" id="secs">30s</div></div></div>
        <div class="facts">
          <span class="token dark">${icon('navigation-arrow', { weight: 'fill' })}${km(o.toPickupKm)} to pickup</span>
          <span class="token dark">${icon('path', { weight: 'bold' })}${km(d.distance_km)} trip</span>
          <span class="token saffron">${icon('money', { weight: 'fill' })}Collect ${cedi(d.fare)} ${d.payer === 'sender' ? 'at pickup' : 'at drop-off'}</span>
        </div>
        <div class="legs-dark"><div class="legs">
          <div class="leg"><span class="mk2 ring-dot"></span><div class="t">${esc(d.pickup.text)}</div><div class="s">${d.pickup.note ? '“' + esc(d.pickup.note) + '”' : 'Pickup'}</div></div>
          <div class="leg"><span class="mk2 sq-dot"></span><div class="t">${esc(d.dropoff.text)}</div><div class="s">${d.dropoff.note ? '“' + esc(d.dropoff.note) + '”' : 'Drop-off'}</div></div>
        </div></div>
        <div class="grow"></div>
        <div id="sw"></div>
        <button class="btn ghost block decline" id="no">Not this one</button>`;
    },
    mount(el, { id }, nav) {
      const st = api.riderState(me.id); const o = st.offer;
      if (!o || o.id !== id) { setTimeout(() => nav.pop(), 50); return; }
      countUp(el.querySelector('#earn'), +(o.delivery.fare * (1 - CONFIG.commissionRate)).toFixed(2), { dur: 700, fmt: (n) => cedi(n) });
      const bar = el.querySelector('#bar'), secs = el.querySelector('#secs'), ring = el.querySelector('#ring');
      const C = 2 * Math.PI * 96, total = o.expires_at - o.created_at;
      let closed = false;
      const close = () => { if (!closed) { closed = true; nav.pop(); } };
      const t = setInterval(() => {
        const left = o.expires_at - Date.now();
        bar.style.strokeDashoffset = `${C * (1 - Math.max(0, left) / total)}`;
        secs.textContent = `${Math.max(0, Math.ceil(left / 1000))}s`;
        ring.classList.toggle('hurry', left < 8000);
        if (left <= 0) { clearInterval(t); toast('Job passed to the next rider', { icon: 'clock', tone: '' }); close(); }
      }, 100);
      const un = api.subscribe(() => { const s = api.riderState(me.id); if (!closed && (!s.offer || s.offer.id !== id) && !s.job) { toast('That job was cancelled', { icon: 'x', tone: 'laterite' }); close(); } });
      swipe(el.querySelector('#sw'), async () => {
        try { const d = await api.respondOffer(id, me.id, true); closed = true; haptic([20, 50, 20]); await nav.pop(); nav.push('job', { id: d.id }); }
        catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite' }); close(); }
      }, { label: 'Slide to accept', tone: 'saffron', iconName: 'check' });
      el.querySelector('#no').onclick = async () => { closed = true; clearInterval(t); try { await api.respondOffer(id, me.id, false); } catch {} nav.pop(); };
      return () => { clearInterval(t); un(); };
    },
  },

  /* ---------------------------------------------------------------- job: the step-by-step run */
  job: {
    cls: 'job', map: true,
    render: () => `
      <div class="topbar"><button class="iconbtn" id="close" aria-label="Minimise">${icon('caret-down', { weight: 'bold', size: 20 })}</button><span class="grow"></span>
        <button class="iconbtn" id="help" aria-label="Help">${icon('lifebuoy', { weight: 'bold', size: 20 })}</button></div>
      <div class="sheet-fixed" id="panel"><div class="grab"></div><div id="body"></div></div>`,
    mount(el, { id }, nav) {
      const d0 = api.delivery(id);
      const mv = useMap();
      mv.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      const body = el.querySelector('#body'), panel = el.querySelector('#panel');
      let last = null, cash = false, pad = null, routeFor = null;
      el.querySelector('#close').onclick = () => (nav.depth > 1 ? nav.pop() : nav.reset('home', {}, { anim: 'fade-in' }));
      el.querySelector('#help').onclick = () => helpSheet(el, api.delivery(id));

      const paint = async () => {
        if (nav.current && nav.current.el !== el) return;
        const d = api.delivery(id); if (!d) return;
        const st = api.riderState(me.id);
        mv.rider(st.rider.location, st.rider.heading);
        mv.marker('pickup', pinHtml.pickup(), d.pickup.pt, { anchor: 'bottom' });
        mv.marker('dropoff', pinHtml.dropoff(), d.dropoff.pt, { anchor: 'bottom' });
        const dist = body.querySelector('#dist');
        const toPickup = ['accepted', 'arrived_pickup'].includes(d.status);
        const target = toPickup ? d.pickup.pt : d.dropoff.pt;
        if (dist) dist.textContent = `${km(distanceKm(st.rider.location, target) * 1.3)} · ${mins((distanceKm(st.rider.location, target) * 1.3 / CONFIG.fares[d.vehicle].speedKmh) * 60)}`;
        const simBtn = body.querySelector('#sim'); if (simBtn) { simBtn.classList.toggle('on', sim.on); simBtn.querySelector('span').textContent = sim.on ? 'Riding…' : 'Simulate ride'; }
        if (d.status === last) return;
        last = d.status; cash = false; if (pad) { pad.destroy(); pad = null; }
        if (d.status === 'cancelled') { stopSim(); body.innerHTML = cancelled(d); bindDone(); return; }
        if (d.status === 'delivered') { stopSim(); nav.replace('complete', { id }); return; }
        body.innerHTML = step(d);
        body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter');
        bind(d);
        // route on the map for the current leg
        const leg = d.id + (toPickup ? 'p' : 'd');
        if (routeFor !== leg) {
          routeFor = leg;
          const r = toPickup ? await route(st.rider.location, d.pickup.pt) : { coords: d.route || [d.pickup.pt, d.dropoff.pt] };
          mv.route(r.coords);
          mv.ready.then(() => mv.fit([st.rider.location, target, ...(toPickup ? [] : [d.pickup.pt])], { top: 100, bottom: (panel.classList.contains('collapsed') ? 150 : panel.offsetHeight) + 20 }));
        }
        if (['arrived_pickup', 'arrived_dropoff'].includes(d.status)) stopSim();
      };

      function step(d) {
        const c = customerOf(d);
        const n = { accepted: 1, arrived_pickup: 2, picked_up: 3, arrived_dropoff: 4 }[d.status];
        const head = (title) => `<div class="stepper keep"><span class="n">${n}/4</span><span class="bars">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'done' : ''}"></i>`).join('')}</span><span class="badge saffron">${esc(d.ref)}</span></div><h2 class="display d3 keep">${title}</h2>`;
        const place = (p, who, phone, kind) => `<div class="where"><div class="micro" style="margin-bottom:6px">${kind}</div><div class="t">${esc(p.text)}</div>
          ${p.note ? `<div class="note">${icon('signpost', { weight: 'fill', size: 18 })}<span>“${esc(p.note)}”</span></div>` : ''}
          <div class="person"><span class="avatar fugu" style="width:40px;height:40px;font-size:15px"><span>${initials(who)}</span></span><span class="grow"><div class="t" style="font-size:15px">${esc(who)}</div><div class="s" style="margin:0">${esc(phoneFmt(phone))}</div></span>
            <a class="iconbtn flat" href="tel:${esc(phone)}" aria-label="Call">${icon('phone', { weight: 'fill', size: 20 })}</a></div></div>`;
        const tools = (pt) => `<div class="tools"><a class="btn soft sm" href="${navLink(pt)}" target="_blank" rel="noopener">${icon('navigation-arrow', { weight: 'fill', size: 17 })}Navigate</a>
          <button class="btn soft sm sim" id="sim">${icon('motorcycle', { weight: 'fill', size: 17 })}<span>Simulate ride</span></button></div>`;
        const cashBox = (who) => `<button class="cash" id="cash"><span class="grow"><div class="t">Collect cash from ${esc(first(who))}</div><div class="money v">${cedi(d.fare)}</div></span><span class="box">${icon('check', { weight: 'bold', size: 18 })}</span></button>`;
        if (d.status === 'accepted') return `${head('Head to pickup')}<p class="body" style="margin:0" id="dist"></p>${place(d.pickup, c.full_name, c.phone, 'Pickup')}${tools(d.pickup.pt)}<div id="sw"></div>`;
        if (d.status === 'arrived_pickup') return `${head('Collect the parcel')}
          <p class="body" style="margin:0 0 14px">${CONFIG.sizes[d.package_size].label} parcel${d.contents ? ', ' + esc((CONFIG.contents.find((x) => x.id === d.contents) || {}).label || '').toLowerCase() : ''}.${d.package_description ? ` “${esc(d.package_description)}”` : ''} Check it's sealed before you ride.</p>
          ${d.payer === 'sender' ? cashBox(c.full_name) : `<div class="where" style="margin-top:0"><div class="t" style="font-size:15px">No cash here</div><div class="s">${esc(first(d.receiver_name))} pays ${cedi(d.fare)} at drop-off.</div></div>`}
          <div id="sw"></div>`;
        if (d.status === 'picked_up') return `${head('Head to drop-off')}<p class="body" style="margin:0" id="dist"></p>${place(d.dropoff, d.receiver_name, d.receiver_phone, 'Drop-off')}${tools(d.dropoff.pt)}<div id="sw"></div>`;
        return `${head('Hand it over')}
          ${d.payer === 'receiver' ? cashBox(d.receiver_name) : ''}
          <p class="body" style="margin:0 0 4px">Ask <b style="color:var(--ink)">${esc(first(d.receiver_name))}</b> for the 4-digit code from the sender. Only hand over when it's right.</p>
          <div id="pad" style="margin-top:16px"></div>`;
      }
      function bind(d) {
        const simBtn = body.querySelector('#sim');
        if (simBtn) simBtn.onclick = () => { if (sim.on) stopSim(); else startSim(d); paint(); };
        const cb = body.querySelector('#cash');
        if (cb) cb.onclick = () => { cash = !cash; cb.classList.toggle('on', cash); haptic(cash ? [10, 30, 10] : 6); const s = body.querySelector('#sw .lbl span'); if (s && d.status === 'arrived_pickup') s.parentElement.parentElement.style.opacity = cash || d.payer !== 'sender' ? 1 : 0.4; };
        const sw = body.querySelector('#sw');
        if (sw) {
          const labels = { accepted: 'Slide when you arrive', arrived_pickup: 'Slide when parcel is on the bike', picked_up: 'Slide when you arrive' };
          const next = { accepted: 'arrived_pickup', arrived_pickup: 'picked_up', picked_up: 'arrived_dropoff' };
          swipe(sw, async () => {
            if (d.status === 'arrived_pickup' && d.payer === 'sender' && !cash) { toast('Tick the cash box first', { icon: 'money', tone: 'saffron' }); throw new Error('cash'); }
            const far = distanceKm(api.riderState(me.id).rider.location, d.status === 'accepted' ? d.pickup.pt : d.dropoff.pt);
            if (d.status !== 'arrived_pickup' && far > 0.25) toast(`You look ${km(far)} away. Marked as arrived anyway.`, { icon: 'map-pin', tone: 'saffron' });
            try { await api.advance(d.id, me.id, next[d.status], { cash }); haptic([10, 40, 10]); }
            catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite' }); throw e; }
          }, { label: labels[d.status], tone: d.status === 'arrived_pickup' ? 'leaf' : '', iconName: d.status === 'arrived_pickup' ? 'package' : 'map-pin' });
          if (d.status === 'arrived_pickup' && d.payer === 'sender') sw.style.opacity = 0.4;
        }
        const p = body.querySelector('#pad');
        if (p) pad = codeEntry(p, {
          onComplete: async (v) => {
            if (d.payer === 'receiver' && !cash) { toast('Tick the cash box first', { icon: 'money', tone: 'saffron' }); return false; }
            try {
              const r = await api.completeWithCode(d.id, me.id, v, { cash: true });
              if (!r.ok) toast(r.left > 0 ? `Wrong code. ${r.left} tries left.` : 'Code locked. Call dispatch.', { icon: 'warning', tone: 'laterite' });
              return r.ok;
            } catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite' }); return false; }
          },
        });
      }
      function cancelled(d) {
        return `<div style="text-align:center;padding:8px 0">${mascot({ size: 90, mood: 'worry' })}<h2 class="display d3" style="margin:8px 0 6px">Job cancelled</h2>
          <p class="body">The sender cancelled: “${esc(d.cancel_reason || 'no reason')}”. You're free for the next one.</p><button class="btn block" id="done" style="margin-top:16px">Back to jobs</button></div>`;
      }
      function bindDone() { body.querySelector('#done').onclick = () => nav.reset('home', {}, { anim: 'fade-in' }); }
      mapSheet(el, panel, mv, 150);
      mv.ready.then(paint); paint();
      const un = api.subscribe(paint);
      return () => { un(); if (pad) pad.destroy(); };
    },
  },

  /* ---------------------------------------------------------------- job complete */
  complete: {
    cls: 'complete', dark: true,
    render: ({ id }) => {
      const d = api.delivery(id);
      return `<div class="enter">
        <div class="burst">${mascot({ size: 110, mood: 'happy' })}</div>
        <div class="micro" style="color:rgba(255,255,255,.5);margin-top:8px">Delivered to ${esc(first(d.receiver_name))}</div>
        <div class="money big" id="earn" style="margin-top:12px">${cedi(0)}</div>
        <p style="margin:10px 0 0;color:rgba(255,255,255,.6)">yours from this trip</p>
        <div class="rows">
          <div class="kv"><span class="k">Cash you collected</span><span class="v">${cedi(d.fare)}</span></div>
          <div class="kv"><span class="k">Commission to wallet</span><span class="v" style="color:var(--saffron)">− ${cedi(d.commission_amount)}</span></div>
          <div class="kv"><span class="k">Trip</span><span class="v">${km(d.distance_km)} · ${mins((d.delivered_at - d.accepted_at) / 60000)}</span></div>
        </div>
        <button class="btn on-dark block" id="next">Back to jobs</button></div>`;
    },
    mount(el, { id }, nav) {
      const d = api.delivery(id); haptic([20, 60, 20, 60, 40]); chime();
      setTimeout(() => countUp(el.querySelector('#earn'), d.rider_earning, { dur: 1100, fmt: (n) => `+${cedi(n)}` }), 250);
      el.querySelector('#next').onclick = () => nav.reset('home', {}, { anim: 'fade-in' });
    },
  },

  /* ---------------------------------------------------------------- earnings */
  earnings: {
    cls: 'scrolly',
    render: () => {
      const hist = api.riderHistory(me.id).filter((d) => d.status === 'delivered');
      const days = Array.from({ length: 7 }, (_, i) => { const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - (6 - i)); return t; });
      const sums = days.map((t) => hist.filter((d) => d.delivered_at >= t.getTime() && d.delivered_at < t.getTime() + 864e5).reduce((a, d) => a + d.rider_earning, 0));
      const week = sums.reduce((a, b) => a + b, 0), max = Math.max(10, ...sums);
      return `<div class="wrap pad-bottom" style="padding-top:calc(var(--safe-top) + 24px)">
        <div class="micro">Last 7 days</div>
        <div class="money hero-num" id="wk">${cedi(week)}</div>
        <p class="body" style="margin:0">After commission, from <span class="token">${hist.filter((d) => d.delivered_at > days[0].getTime()).length} trips</span>.</p>
        <div class="chart">${sums.map((s, i) => `<div class="col ${i === 6 ? 'today' : ''}"><div class="bar" style="height:${Math.max(3, (s / max) * 100)}%;animation-delay:${i * 50}ms" title="${cedi(s)}"></div><span class="d">${i === 6 ? 'Today' : days[i].toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2)}</span></div>`).join('')}</div>
        <span class="micro group-label">Trips</span>
        <div class="card" style="padding:0 16px">${hist.map((d) => `<div class="row"><span class="tile leaf">${icon('check-circle', { weight: 'fill', size: 20 })}</span>
          <span class="grow"><div class="t">${esc(d.dropoff.text)}</div><div class="s">${ago(d.delivered_at)} · ${km(d.distance_km)}</div></span><span class="money" style="font-size:17px">+${cedi(d.rider_earning)}</span></div>`).join('') || '<p class="small" style="padding:16px 0;margin:0">No trips yet. Go online to start.</p>'}</div>
      </div>`;
    },
    mount(el, p, nav) {
      el.classList.add('enter'); dock(el, nav, 'earnings');
      const w = el.querySelector('#wk'); const v = parseFloat(w.textContent.replace(/[^\d.]/g, '')); countUp(w, v, { dur: 900, fmt: (n) => cedi(n) });
    },
  },

  /* ---------------------------------------------------------------- wallet: commission owed */
  wallet: {
    cls: 'scrolly',
    render: () => {
      const st = api.riderState(me.id), bal = st.rider.wallet_balance, owed = Math.max(0, -bal), lim = CONFIG.creditLimit;
      const pct = Math.min(100, (owed / lim) * 100), tone = pct >= 100 ? 'bad' : pct > 75 ? 'warn' : '';
      return `<div class="wrap pad-bottom" style="padding-top:calc(var(--safe-top) + 24px)">
        <div class="micro">${bal < 0 ? 'You owe in commission' : 'Wallet balance'}</div>
        <div class="money hero-num" style="color:${bal < 0 ? 'var(--ink)' : 'var(--leaf)'}">${cedi(Math.abs(bal))}</div>
        <p class="body" style="margin:0">You keep the cash from every trip. Our ${Math.round(CONFIG.commissionRate * 100)}% comes out of this wallet. You can owe up to <span class="token">${cedi(lim, { dp: 0 })}</span> before you need to top up.</p>
        <div class="meter ${tone}"><i style="width:${pct}%"></i></div>
        <div class="small">${pct >= 100 ? 'Over the limit. Top up to go online again.' : `${cedi(Math.max(0, lim - owed))} left before the limit`}</div>
        <button class="btn block" id="top" style="margin-top:18px">${icon('plus', { weight: 'bold', size: 18 })}Top up with mobile money</button>
        <span class="micro group-label">History</span>
        <div class="card" style="padding:0 16px">${api.walletTx(me.id).map((t) => `<div class="row"><span class="tile ${t.amount > 0 ? 'leaf' : ''}">${icon(t.amount > 0 ? 'hand-coins' : 'receipt', { weight: 'bold', size: 20 })}</span>
          <span class="grow"><div class="t">${t.type === 'topup' ? 'Top-up' : 'Commission'}</div><div class="s">${ago(t.at)}${t.note ? ' · ' + esc(t.note) : ''}</div></span>
          <span class="money" style="font-size:17px;color:${t.amount > 0 ? 'var(--leaf)' : 'var(--ink)'}">${t.amount > 0 ? '+' : '−'}${cedi(Math.abs(t.amount))}</span></div>`).join('') || '<p class="small" style="padding:16px 0;margin:0">Nothing yet.</p>'}</div>
      </div>`;
    },
    mount(el, p, nav) { el.classList.add('enter'); dock(el, nav, 'wallet'); el.querySelector('#top').onclick = () => topUpSheet(el, () => nav.replace('wallet')); },
  },

  /* ---------------------------------------------------------------- profile */
  profile: {
    cls: 'scrolly',
    render: () => {
      const st = api.riderState(me.id), r = st.rider;
      return `<div class="wrap pad-bottom enter" style="padding-top:calc(var(--safe-top) + 24px)">
        <div style="display:flex;align-items:center;gap:16px">
          <span class="avatar fugu" style="width:68px;height:68px;font-size:24px"><span>${initials(me.full_name)}</span></span>
          <div><h1 class="display d3" style="margin:0">${esc(me.full_name)}</h1><div class="body">${icon('star', { weight: 'fill', size: 14, cls: '' })} ${r.rating.toFixed(2)} · ${r.trips} trips</div></div></div>
        <span class="micro group-label">Your bike</span>
        <div class="card pad"><div class="kv"><span class="k">Type</span><span class="v">${CONFIG.fares[r.vehicle].label}</span></div><div class="kv"><span class="k">Plate</span><span class="v"><span class="plate" style="padding:4px 8px;border-radius:6px;background:var(--saffron);font:700 12.5px var(--mono)">${esc(r.plate)}</span></span></div>
          <div class="kv"><span class="k">Status</span><span class="v"><span class="badge leaf">${icon('seal-check', { weight: 'fill', size: 13 })} Approved</span></span></div></div>
        <span class="micro group-label">Help</span>
        <div class="card" style="padding:0 16px"><a class="row" href="tel:${CONFIG.support.phone.replace(/\s/g, '')}" style="text-decoration:none"><span class="tile">${icon('headset', { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">Call dispatch</div><div class="s">${CONFIG.support.phone}</div></span></a></div>
        <button class="btn soft block" id="out" style="margin-top:22px">${icon('sign-out', { weight: 'bold', size: 18 })}Sign out</button></div>`;
    },
    mount(el, p, nav) {
      dock(el, nav, 'profile');
      el.querySelector('#out').onclick = async () => { try { await api.setOnline(me.id, false); } catch {} stopSim(); localStorage.removeItem(SESSION); me = null; nav.reset('welcome'); };
    },
  },
};

/* ---------------------------------------------------------------- sheets */
function topUpSheet(host, after) {
  let amt = 50;
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 6px">Top up wallet</h2>
    <p class="body" style="margin:0 0 16px">Pay with MTN MoMo, Telecel Cash or AT Money. In this test build the money is not real.</p>
    <div class="amounts">${[20, 50, 100, 200].map((a) => `<button class="pill ${a === amt ? 'on' : ''}" data-a="${a}">${cedi(a, { dp: 0 })}</button>`).join('')}</div>
    <button class="btn block" id="pay" style="margin-top:18px">Pay ${cedi(amt, { dp: 0 })}</button>`);
  const pay = s.el.querySelector('#pay');
  s.el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { amt = +b.dataset.a; s.el.querySelectorAll('[data-a]').forEach((x) => x.classList.toggle('on', x === b)); pay.textContent = `Pay ${cedi(amt, { dp: 0 })}`; haptic(4); }));
  pay.onclick = () => busy(pay, async () => { await api.topUp(me.id, amt); await s.close(); toast(`${cedi(amt, { dp: 0 })} added to your wallet`, { icon: 'hand-coins', tone: 'leaf' }); after && after(); });
}
function helpSheet(host, d) {
  const s = sheet(host, `<h2 class="display d3" style="margin:0 0 16px">Problem with this job?</h2>
    <div class="card" style="padding:0 16px"><a class="row" href="tel:${CONFIG.support.phone.replace(/\s/g, '')}" style="text-decoration:none"><span class="tile">${icon('headset', { weight: 'bold', size: 20 })}</span><span class="grow"><div class="t">Call dispatch</div><div class="s">Quote ${esc(d.ref)}</div></span></a></div>
    <p class="small" style="margin:14px 2px 0">Can't find the place, receiver not answering, or parcel looks damaged: call before you leave.</p>
    <button class="btn soft block" style="margin-top:16px" id="x">Close</button>`);
  s.el.querySelector('#x').onclick = () => s.close();
}

/* ---------------------------------------------------------------- boot */
const nav = createNav(app, screens);
navRef = nav; nav.onChange = syncDock;
if (document.body.classList.contains('wide')) useMap();   // the map is the backdrop from the first screen
const sid = localStorage.getItem(SESSION);
me = sid && api.profile(sid);
if (me && me.deleted_at) me = null;
if (new URLSearchParams(location.search).has('welcome')) nav.reset('welcome');   // design preview of the first screen
else if (me) routeRider(nav, me);
else nav.reset('welcome');
watchOffers(nav);
