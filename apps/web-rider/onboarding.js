/* Rider onboarding: welcome, apply / log in, the 8-step application, review status, and getting ready
   for the first shift. Each screen becomes one Flutter screen. Steps save as you go, so a rider can
   stop after any step and carry on later from the checklist. */
import { icon, esc, toast, sheet, busy, haptic, first, phoneFmt, cedi, words, seg } from '/design/ui.js';
import { mascot } from '/design/mascot.js';
import { phoneScreen, codeScreen, termsSheet } from '/design/auth.js';
import { photoField } from '/design/photo.js';
import { CONFIG } from '/core/config.js';
import * as api from '/core/backend.js';

const back = () => `<button class="iconbtn" data-back aria-label="Back">${icon('caret-left', { weight: 'bold', size: 20 })}</button>`;
const bindBack = (el, nav) => el.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => nav.pop()));
const pct = Math.round(CONFIG.commissionRate * 100);
const keep = 100 - pct;

/* ---------------------------------------------------------------- what each step asks for */
export const STEPS = [
  { id: 'about', icon: 'user', title: 'About you', sub: 'Name, age, where you live', mins: 1 },
  { id: 'identity', icon: 'identification-card', title: 'Ghana Card and selfie', sub: 'Both sides of your card, and a photo of you', mins: 2 },
  { id: 'licence', icon: 'cardholder', title: 'Driver’s licence', sub: 'Number, class, expiry and a photo', mins: 1 },
  { id: 'vehicle', icon: 'motorcycle', title: 'Your vehicle', sub: 'Type, plate, papers and photos', mins: 3 },
  { id: 'payout', icon: 'wallet', title: 'Mobile money', sub: 'For top-ups and any money we owe you', mins: 1 },
  { id: 'people', icon: 'users-three', title: 'Guarantor and emergency contact', sub: 'Someone who vouches for you, and someone we call if you’re hurt', mins: 2 },
  { id: 'training', icon: 'graduation-cap', title: 'Training', sub: 'Five short lessons and a quiz', mins: 4 },
  { id: 'agreement', icon: 'signature', title: 'Rider agreement', sub: 'How commission, cash and safety work', mins: 1 },
];
const stepOf = (id) => STEPS.find((s) => s.id === id);

/* ---------------------------------------------------------------- where a signed-in rider should land */
export function routeRider(nav, me, { isNew = false } = {}) {
  const st = api.riderState(me.id);
  if (st) {
    if (st.rider.new_rider) return nav.reset('ready', {}, { anim: 'rise-in' });
    nav.reset('home', {}, { anim: 'rise-in' }).then(() => { if (st.job) nav.push('job', { id: st.job.id }); });
    return;
  }
  const a = api.application(me.id);
  if (!a) return nav.reset('welcome');
  if (['draft', 'changes'].includes(a.status)) return nav.reset(isNew ? 'intro' : 'hub', {}, { anim: 'rise-in' });
  return nav.reset('status', {}, { anim: 'rise-in' });
}

/* ================================================================= screens */
export function onboardingScreens(ctx) {
  const me = () => ctx.me();
  const app = () => api.application(me().id);
  const data = (step) => (app() && app().steps[step]) || {};

  /* a step screen: fields in the middle, Save at the bottom. save() returns the data or throws a message */
  const stepScreen = (id, body, wire) => ({
    cls: 'stepx',
    render: () => `
      <div class="topbar">${back()}<span class="grow"></span><span class="badge">${STEPS.indexOf(stepOf(id)) + 1} of ${STEPS.length}</span></div>
      <div class="stepx-body enter">
        <div class="step-kicker">${icon(stepOf(id).icon, { weight: 'fill', size: 16 })}${esc(stepOf(id).title)}</div>
        ${flagNote(id)}
        ${body(data(id))}
      </div>
      <div class="stepx-foot"><button class="btn block" id="save">Save and continue</button></div>`,
    mount(el, p, nav) {
      bindBack(el, nav);
      const getData = wire(el, data(id), nav);
      const save = el.querySelector('#save');
      save.onclick = () => busy(save, async () => {
        let d;
        try { d = await getData(); } catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite', ms: 3800 }); markBad(el, e.field); return; }
        try { await api.saveStep(me().id, id, d); haptic([8, 30, 8]); nav.pop(); } catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite' }); }
      });
    },
  });
  const flagNote = (id) => { const f = ((app() && app().flags) || []).find((x) => x.step === id); return f ? `<div class="flag-note">${icon('warning-circle', { weight: 'fill', size: 18 })}<span><b>Dispatch asked you to fix this:</b> ${esc(f.note)}</span></div>` : ''; };
  const markBad = (el, field) => { if (!field) return; const f = el.querySelector(`[data-f="${field}"]`); if (f) { f.classList.add('bad'); f.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => f.classList.remove('bad'), 2400); } };
  const fail = (message, field) => { throw Object.assign(new Error(message), { field }); };
  const doc = async (key, v) => (v && v.startsWith('data:') ? api.putDoc(me().id, key, v) : v);
  const choices = (name, list, value, { multi = false } = {}) => `<div class="choices" data-choices="${name}" data-multi="${multi}">${list.map((c) => {
    const [val, label] = Array.isArray(c) ? c : [c, c];
    const on = multi ? (value || []).includes(val) : value === val;
    return `<button type="button" class="choice ${on ? 'on' : ''}" data-v="${esc(val)}">${esc(label)}</button>`;
  }).join('')}</div>`;
  const readChoices = (el, name) => { const box = el.querySelector(`[data-choices="${name}"]`); const on = [...box.querySelectorAll('.choice.on')].map((b) => b.dataset.v); return box.dataset.multi === 'true' ? on : on[0] || ''; };
  const wireChoices = (el, onChange) => el.querySelectorAll('[data-choices]').forEach((box) => box.querySelectorAll('.choice').forEach((b) => (b.onclick = () => {
    if (box.dataset.multi === 'true') b.classList.toggle('on'); else box.querySelectorAll('.choice').forEach((x) => x.classList.toggle('on', x === b));
    haptic(4); onChange && onChange(box.dataset.choices);
  })));
  const field = (f, label, input, hint = '') => `<label class="field" data-f="${f}"><span class="label">${label}</span>${input}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const phoneIn = (id, v) => `<div class="input-group"><span class="prefix"><span class="flag"></span>+233</span><input class="input" id="${id}" inputmode="tel" maxlength="13" placeholder="024 000 0000" value="${esc(phoneFmt(v || ''))}"></div>`;
  const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^233/, '0').slice(0, 10);
  const fmtPhone = (inp) => (inp.oninput = () => (inp.value = phoneFmt(digits(inp.value))));
  const isoDate = (d) => d.toISOString().slice(0, 10);
  const AREAS = ['Choggu', 'Kalpohin', 'Lamashegu', 'Sakasaka', 'Vitin', 'Kukuo', 'Gumani', 'Tishigu', 'Nyohini', 'Aboabo', 'Kanvili', 'Sagnarigu'];

  return {
    /* ---------------------------------------------------------------- welcome */
    welcome: {
      cls: 'r-welcome grain', dark: true,
      render: () => `
        <header class="w-top"><span class="w-brand">${mascot({ size: 30 })}<span>Tamale Delivery <em>Riders</em></span></span>
          <a class="w-rider" href="/customer/">Send a parcel ${icon('arrow-up-right', { weight: 'bold', size: 14 })}</a></header>
        <h1 class="display rw-title" id="rwTitle">Your bike. Your hours. Your money.</h1>
        <div class="rw-perks">
          <div class="perk p1"><span class="big num">${keep}%</span><span>of every fare is yours, paid in cash on the spot</span></div>
          <div class="perk p2"><span class="big">${icon('clock', { weight: 'fill', size: 30 })}</span><span>Go online when you want. No shifts, no boss.</span></div>
          <div class="perk p3"><span class="big">${icon('map-trifold', { weight: 'fill', size: 30 })}</span><span>Jobs near you across Tamale, Sagnarigu and Kanvili</span></div>
        </div>
        <footer class="w-foot">
          <p>Takes about 15 minutes. Have your Ghana Card, licence and bike papers ready.</p>
          <button class="btn block w-cta saffron" id="apply">Apply to ride <span class="arrow">${icon('arrow-right', { weight: 'bold', size: 20 })}</span></button>
          <button class="btn block w-login" id="login">Already riding with us · <b>Log in</b></button>
        </footer>`,
      mount(el, p, nav) {
        words(el.querySelector('#rwTitle'), { delay: 120, step: 70 });
        el.querySelector('#apply').onclick = () => nav.push('apply');
        el.querySelector('#login').onclick = () => nav.push('login');
      },
    },

    apply: phoneScreen({
      mode: 'signup', kicker: 'Apply to ride', title: 'Let’s start your application.',
      lead: 'Use the name on your Ghana Card, and a number you’ll have with you on the road.',
      withName: true, nameLabel: 'Full name (as on your Ghana Card)', consent: true,
      switchText: 'Already applied or riding?', switchLink: 'Log in', onSwitch: (nav, who) => nav.replace('login', who),
      next: (nav, who, sent) => nav.push('code', { ...who, sent, mode: 'signup' }),
    }),
    login: phoneScreen({
      mode: 'login', kicker: 'Log in', title: 'Welcome back.', lead: 'Enter the number you applied with. We’ll text you a code.',
      chips: [{ label: 'Kofi', phone: '0201234567' }, { label: 'Abiba', phone: '0277654321' }],
      switchText: 'New rider?', switchLink: 'Apply to ride', onSwitch: (nav, who) => nav.replace('apply', who),
      precheck: async (el, nav, who) => {
        if (api.accountExists(who.phone, 'rider')) return true;
        const s = sheet(el, `<div class="center-sheet">${mascot({ size: 78, mood: 'worry' })}
          <h2 class="display d3" style="margin:10px 0 8px">No rider account for this number</h2>
          <p class="body" style="margin:0 0 18px">${esc(phoneFmt(who.phone))} hasn’t applied yet. Check the number, or start an application now.</p>
          <button class="btn block" id="mk">Apply to ride</button><button class="btn ghost block" id="fix" style="margin-top:6px">Fix the number</button></div>`);
        s.el.querySelector('#mk').onclick = async () => { await s.close(); nav.replace('apply', { phone: who.phone }); };
        s.el.querySelector('#fix').onclick = () => s.close();
        return false;
      },
      next: (nav, who, sent) => nav.push('code', { ...who, sent, mode: 'login' }),
    }),
    code: codeScreen({
      role: 'rider',
      done: (nav, { profile, isNew, existed }) => {
        ctx.setMe(profile);
        if (existed) toast('You already have an account with this number. Welcome back.', { icon: 'hand-waving', tone: 'leaf', ms: 3600 });
        routeRider(nav, profile, { isNew });
      },
    }),

    /* ---------------------------------------------------------------- what you need, before you start */
    intro: {
      cls: 'stepx',
      render: () => `
        <div class="stepx-body enter" style="padding-top:calc(var(--safe-top) + 34px)">
          <div class="step-kicker">${icon('hand-waving', { weight: 'fill', size: 16 })}Hello, ${esc(first(me().full_name))}</div>
          <h1 class="display d2">Here’s what you’ll need.</h1>
          <p class="body lead">Eight short steps. Your answers save as you go, so you can stop and come back any time.</p>
          <div class="need-list">
            ${[['identification-card', 'Your Ghana Card', 'Front and back'], ['cardholder', 'Driver’s licence', 'Valid, not expired'], ['motorcycle', 'Your bike or moto king', 'Plate, roadworthy and insurance'], ['wallet', 'A mobile money number', 'In your own name'], ['users-three', 'Two people', 'A guarantor and an emergency contact']]
              .map(([ic, t, s]) => `<div class="need"><span class="tile">${icon(ic, { weight: 'duotone', size: 24 })}</span><span><b>${t}</b><small>${s}</small></span></div>`).join('')}
          </div>
        </div>
        <div class="stepx-foot"><button class="btn block" id="go">I’m ready ${icon('arrow-right', { weight: 'bold', size: 18 })}</button></div>`,
      mount(el, p, nav) { el.querySelector('#go').onclick = () => nav.reset('hub', {}, { anim: 'fade-in' }); },
    },

    /* ---------------------------------------------------------------- the checklist */
    hub: {
      cls: 'stepx hub',
      render: () => '<div class="stepx-body" id="hubBody"></div><div class="stepx-foot" id="hubFoot"></div>',
      mount(el, p, nav) {
        const paint = () => {
          const a = app(); if (!a) return;
          const done = STEPS.filter((s) => a.steps[s.id] && a.steps[s.id].done && !(a.flags || []).some((f) => f.step === s.id)).length;
          const left = STEPS.filter((s) => !(a.steps[s.id] && a.steps[s.id].done)).reduce((m, s) => m + s.mins, 0);
          const C = 2 * Math.PI * 26;
          el.querySelector('#hubBody').innerHTML = `
            <div class="hub-head enter">
              <div><div class="step-kicker">${icon('clipboard-text', { weight: 'fill', size: 16 })}Your application</div>
                <h1 class="display d2">${a.status === 'changes' ? 'A few fixes, then you’re done.' : done === STEPS.length ? 'All done. Send it in.' : done ? 'Nice. Keep going.' : `Let’s go, ${esc(first(me().full_name))}.`}</h1>
                <p class="body" style="margin:6px 0 0">${done === STEPS.length ? 'Check anything you like, then send it to dispatch.' : `${done} of ${STEPS.length} done · about ${left} min left`}</p></div>
              <svg class="ring" viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="26" fill="none" stroke="var(--paper-3)" stroke-width="7"/>
                <circle cx="32" cy="32" r="26" fill="none" stroke="var(--leaf)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - done / STEPS.length)}" transform="rotate(-90 32 32)" style="transition:stroke-dashoffset .9s var(--out)"/>
                <text x="32" y="37" text-anchor="middle" font-family="var(--text)" font-weight="700" font-size="15" fill="var(--ink)">${done}/${STEPS.length}</text></svg>
            </div>
            ${a.status === 'changes' ? `<div class="flag-note">${icon('warning-circle', { weight: 'fill', size: 18 })}<span><b>Dispatch reviewed your application.</b> ${esc(a.note || 'Please fix the flagged steps and send it again.')}</span></div>` : ''}
            <div class="steps-list enter">
              ${STEPS.map((s, i) => {
                const st = a.steps[s.id], flag = (a.flags || []).find((f) => f.step === s.id);
                const state = flag ? 'flag' : st && st.done ? 'done' : 'todo';
                return `<button class="step-row ${state}" data-step="${s.id}">
                  <span class="num">${state === 'done' ? icon('check', { weight: 'bold', size: 16 }) : state === 'flag' ? icon('exclamation-mark', { weight: 'bold', size: 16 }) : i + 1}</span>
                  <span class="grow"><b>${esc(s.title)}</b><small>${flag ? esc(flag.note) : state === 'done' ? 'Done · tap to check or change' : `${esc(s.sub)} · ${s.mins} min`}</small></span>
                  ${icon('caret-right', { weight: 'bold', size: 16, cls: 'faint' })}</button>`;
              }).join('')}
            </div>`;
          el.querySelector('#hubFoot').innerHTML = `<button class="btn block" id="send" ${done === STEPS.length ? '' : 'disabled'}>${icon('paper-plane-tilt', { weight: 'fill', size: 18 })}Send my application</button>
            <button class="btn ghost block" id="later">Save and finish later</button>`;
          el.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => nav.push(`s-${b.dataset.step}`)));
          el.querySelector('#send').onclick = (e) => busy(e.currentTarget, async () => {
            try { await api.submitApplication(me().id); haptic([10, 40, 10, 40, 20]); nav.reset('status', {}, { anim: 'rise-in' }); }
            catch (err) { toast(err.message, { icon: 'warning', tone: 'laterite' }); }
          });
          el.querySelector('#later').onclick = () => {
            const s = sheet(el, `<h2 class="display d3" style="margin:0 0 8px">Everything is saved.</h2><p class="body" style="margin:0 0 18px">Log in with ${esc(phoneFmt(me().phone))} any time and you’ll land right back here.</p>
              <button class="btn block" id="stay">Keep going</button><button class="btn ghost block" id="out" style="margin-top:6px">Log out for now</button>`);
            s.el.querySelector('#stay').onclick = () => s.close();
            s.el.querySelector('#out').onclick = async () => { await s.close(); ctx.signOut(nav); };
          };
        };
        el._paint = paint; paint();
        // repaint when the application changes anywhere (another tab, dispatch review)
        let last = JSON.stringify(app());
        const un = api.subscribe(() => { const now = JSON.stringify(app()); if (now !== last) { last = now; if (app().status === 'changes' || app().status === 'draft') paint(); } });
        return () => un();
      },
      resume(el) { el._paint && el._paint(); },
    },

    /* ---------------------------------------------------------------- 1. about you */
    's-about': stepScreen('about', (d) => {
      const max = new Date(); max.setFullYear(max.getFullYear() - 18);
      return `<h1 class="display d3">About you</h1>
        ${field('full_name', 'Full name (as on your Ghana Card)', `<input class="input" id="nm" autocomplete="name" value="${esc(d.full_name || me().full_name || '')}">`)}
        ${field('dob', 'Date of birth', `<input class="input" id="dob" type="date" max="${isoDate(max)}" value="${esc(d.dob || '')}">`, 'You must be 18 or older.')}
        <div class="field" data-f="area"><span class="label">Where do you live?</span>${choices('area', AREAS, d.area)}
          <input class="input" id="areaOther" placeholder="Somewhere else? Type it" value="${esc(d.area && !AREAS.includes(d.area) ? d.area : '')}" style="margin-top:10px"></div>
        <div class="field" data-f="languages"><span class="label">Languages you speak</span>${choices('languages', ['English', 'Dagbani', 'Twi', 'Hausa', 'Gonja', 'Mampruli', 'Ewe'], d.languages || [], { multi: true })}</div>`;
    }, (el) => {
      wireChoices(el, (n) => { if (n === 'area') el.querySelector('#areaOther').value = ''; });
      el.querySelector('#areaOther').oninput = () => el.querySelectorAll('[data-choices="area"] .choice').forEach((b) => b.classList.remove('on'));
      return () => {
        const full_name = el.querySelector('#nm').value.trim().replace(/\s+/g, ' ');
        if (full_name.split(' ').filter((w) => w.length > 1).length < 2) fail('Enter your first and last name.', 'full_name');
        const dob = el.querySelector('#dob').value; if (!dob) fail('Enter your date of birth.', 'dob');
        const age = (Date.now() - new Date(dob)) / (365.25 * 864e5);
        if (age < 18) fail('You need to be 18 or older to ride.', 'dob'); if (age > 75) fail('Check your date of birth.', 'dob');
        const area = readChoices(el, 'area') || el.querySelector('#areaOther').value.trim(); if (!area) fail('Tell us where you live.', 'area');
        const languages = readChoices(el, 'languages'); if (!languages.length) fail('Pick at least one language.', 'languages');
        return { full_name, dob, area, languages };
      };
    }),

    /* ---------------------------------------------------------------- 2. Ghana Card + selfie */
    's-identity': stepScreen('identity', (d) => `
      <h1 class="display d3">Ghana Card and selfie</h1>
      <p class="body lead">We check your card against your face. Photos are private and only seen by our team.</p>
      ${field('card_no', 'Ghana Card number', `<input class="input mono-in" id="cn" placeholder="GHA-123456789-0" autocapitalize="characters" maxlength="15" value="${esc(d.card_no || '')}">`, 'Printed under your photo, starting with GHA.')}
      <div class="doc-grid" data-f="photos"><div id="front"></div><div id="backside"></div></div>
      <div class="field" data-f="selfie"><span class="label">A selfie</span><div id="selfie"></div></div>`,
    (el, d) => {
      const cn = el.querySelector('#cn');
      cn.oninput = () => { const x = cn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^GHA/, '').replace(/\D/g, '').slice(0, 10); cn.value = 'GHA-' + x.slice(0, 9) + (x.length > 9 ? '-' + x.slice(9) : ''); if (cn.value === 'GHA-') cn.value = ''; };
      const front = photoField(el.querySelector('#front'), { label: 'Front of card', value: api.getDoc(d.front), guide: 'card', tip: 'Lay the card flat, fill the frame, no glare.' });
      const backside = photoField(el.querySelector('#backside'), { label: 'Back of card', value: api.getDoc(d.back), guide: 'card', tip: 'Lay the card flat, fill the frame, no glare.' });
      const selfie = photoField(el.querySelector('#selfie'), { label: 'Take a selfie', hint: 'Face the camera, no hat or sunglasses, good light.', value: api.getDoc(d.selfie), guide: 'face', facing: 'user', sheetTitle: 'Selfie', tip: 'Fit your face in the oval.' });
      return async () => {
        if (!/^GHA-\d{9}-\d$/.test(cn.value)) fail('Ghana Card numbers look like GHA-123456789-0.', 'card_no');
        if (!front.value || !backside.value) fail('Add photos of both sides of your card.', 'photos');
        if (!selfie.value) fail('Take a selfie so we can match it to your card.', 'selfie');
        return { card_no: cn.value, front: await doc('card_front', front.value), back: await doc('card_back', backside.value), selfie: await doc('selfie', selfie.value) };
      };
    }),

    /* ---------------------------------------------------------------- 3. licence */
    's-licence': stepScreen('licence', (d) => `
      <h1 class="display d3">Driver’s licence</h1>
      <p class="body lead">Your DVLA licence. It must cover motorcycles or tricycles and be valid for at least a month.</p>
      ${field('number', 'Licence number', `<input class="input mono-in" id="ln" autocapitalize="characters" placeholder="e.g. NR-1234567" value="${esc(d.number || '')}">`)}
      <div class="field" data-f="class"><span class="label">Class</span>${choices('class', [['A', 'A · motorcycle'], ['B', 'B · car and tricycle'], ['A+B', 'A and B']], d.class)}</div>
      ${field('expiry', 'Expiry date', `<input class="input" id="lx" type="date" value="${esc(d.expiry || '')}">`)}
      <div class="field" data-f="photo"><span class="label">Photo of your licence</span><div id="lp"></div></div>`,
    (el, d) => {
      wireChoices(el);
      const ln = el.querySelector('#ln'); ln.oninput = () => (ln.value = ln.value.toUpperCase());
      const ph = photoField(el.querySelector('#lp'), { label: 'Front of licence', value: api.getDoc(d.photo), guide: 'card', tip: 'Lay it flat, fill the frame.' });
      return async () => {
        const number = ln.value.trim(); if (!/^[A-Z0-9-]{6,16}$/.test(number)) fail('Enter your licence number as printed.', 'number');
        const cls = readChoices(el, 'class'); if (!cls) fail('Pick your licence class.', 'class');
        const expiry = el.querySelector('#lx').value; if (!expiry) fail('Enter the expiry date.', 'expiry');
        if (new Date(expiry) < new Date(Date.now() + 30 * 864e5)) fail('Your licence must be valid for at least another month. Renew it at DVLA first.', 'expiry');
        if (!ph.value) fail('Add a photo of your licence.', 'photo');
        return { number, class: cls, expiry, photo: await doc('licence', ph.value) };
      };
    }),

    /* ---------------------------------------------------------------- 4. vehicle */
    's-vehicle': stepScreen('vehicle', (d) => `
      <h1 class="display d3">Your vehicle</h1>
      <div class="field" data-f="type"><span class="label">What do you ride?</span>
        <div class="veh-pick" data-choices="type" data-multi="false">
          <button type="button" class="choice veh ${d.type !== 'moto_king' ? 'on' : ''}" data-v="motorbike">${icon('motorcycle', { weight: 'duotone', size: 34 })}<b>Motorbike</b><small>Small and medium parcels</small></button>
          <button type="button" class="choice veh ${d.type === 'moto_king' ? 'on' : ''}" data-v="moto_king">${icon('truck', { weight: 'duotone', size: 34 })}<b>Moto king</b><small>Big loads, sacks and crates</small></button>
        </div></div>
      <div class="two">${field('make', 'Make and model', `<input class="input" id="mk" list="makes" placeholder="e.g. Haojue 150" value="${esc(d.make || '')}"><datalist id="makes">${['Haojue', 'Royal', 'Apsonic', 'Honda', 'Bajaj Boxer', 'TVS', 'Sanya', 'Kingbird'].map((m) => `<option value="${m}">`).join('')}</datalist>`)}
        ${field('year', 'Year', `<input class="input" id="yr" inputmode="numeric" maxlength="4" placeholder="2021" value="${esc(d.year || '')}">`)}</div>
      ${field('plate', 'Number plate', `<input class="input plate-in" id="pl" autocapitalize="characters" placeholder="M-24-NR 2231" value="${esc(d.plate || '')}">`, 'As it appears on the plate.')}
      <div class="field" data-f="colour"><span class="label">Colour</span>${choices('colour', ['Black', 'Red', 'Blue', 'White', 'Silver', 'Green', 'Yellow'], d.colour)}</div>
      <div class="field" data-f="owner"><span class="label">Who owns it?</span>${choices('owner', [['self', 'I own it'], ['other', 'I ride it for an owner (work and pay)']], d.owner || 'self')}</div>
      <div id="ownerBox" ${d.owner === 'other' ? '' : 'hidden'}><div class="two">${field('owner_name', 'Owner’s name', `<input class="input" id="on" value="${esc(d.owner_name || '')}">`)}${field('owner_phone', 'Owner’s phone', phoneIn('op', d.owner_phone))}</div></div>
      <div class="two">${field('roadworthy', 'Roadworthy valid until', `<input class="input" id="rw" type="date" value="${esc(d.roadworthy || '')}">`)}${field('insurance', 'Insurance valid until', `<input class="input" id="in" type="date" value="${esc(d.insurance || '')}">`)}</div>
      <div class="doc-grid" data-f="photos"><div id="vf"></div><div id="vs"></div></div>
      <div class="field" data-f="sticker"><div id="ins"></div></div>`,
    (el, d) => {
      wireChoices(el, (n) => { if (n === 'owner') el.querySelector('#ownerBox').hidden = readChoices(el, 'owner') !== 'other'; });
      const pl = el.querySelector('#pl'); pl.oninput = () => (pl.value = pl.value.toUpperCase());
      fmtPhone(el.querySelector('#op'));
      const vf = photoField(el.querySelector('#vf'), { label: 'Front, plate showing', value: api.getDoc(d.photo_front), guide: 'wide', tip: 'Stand back so the whole bike and the plate are in the photo.' });
      const vs = photoField(el.querySelector('#vs'), { label: 'Side view', value: api.getDoc(d.photo_side), guide: 'wide', tip: 'The whole bike, from the side.' });
      const ins = photoField(el.querySelector('#ins'), { label: 'Insurance sticker or certificate', value: api.getDoc(d.insurance_photo), guide: 'card' });
      return async () => {
        const type = readChoices(el, 'type');
        const make = el.querySelector('#mk').value.trim(); if (make.length < 2) fail('Enter the make and model.', 'make');
        const year = el.querySelector('#yr').value.trim(); if (!/^(19[89]\d|20[0-3]\d)$/.test(year) || +year > new Date().getFullYear() + 1) fail('Enter the year it was made, like 2021.', 'year');
        const plate = pl.value.trim().replace(/\s+/g, ' '); if (!/^[A-Z]{1,3}[- ]?\d{1,4}[- ]?[A-Z]{0,3}[- ]?\d{0,4}$/.test(plate) || plate.length < 5) fail('Enter the plate as written, e.g. M-24-NR 2231.', 'plate');
        const colour = readChoices(el, 'colour'); if (!colour) fail('Pick the colour.', 'colour');
        const owner = readChoices(el, 'owner');
        let owner_name = '', owner_phone = '';
        if (owner === 'other') {
          owner_name = el.querySelector('#on').value.trim(); if (owner_name.length < 3) fail('Enter the owner’s name.', 'owner_name');
          owner_phone = digits(el.querySelector('#op').value); if (!api.validPhone(owner_phone)) fail('Enter the owner’s phone number.', 'owner_phone');
        }
        const soon = Date.now() + 14 * 864e5;
        const roadworthy = el.querySelector('#rw').value; if (!roadworthy || new Date(roadworthy) < soon) fail('Roadworthy must be valid for at least two more weeks.', 'roadworthy');
        const insurance = el.querySelector('#in').value; if (!insurance || new Date(insurance) < soon) fail('Insurance must be valid for at least two more weeks.', 'insurance');
        if (!vf.value || !vs.value) fail('Add both photos of your vehicle.', 'photos');
        if (!ins.value) fail('Add a photo of your insurance sticker or certificate.', 'sticker');
        return { type, make, year, plate, colour, owner, owner_name, owner_phone, roadworthy, insurance,
          photo_front: await doc('vehicle_front', vf.value), photo_side: await doc('vehicle_side', vs.value), insurance_photo: await doc('insurance', ins.value) };
      };
    }),

    /* ---------------------------------------------------------------- 5. mobile money */
    's-payout': stepScreen('payout', (d) => `
      <h1 class="display d3">Mobile money</h1>
      <p class="body lead">You keep the cash from every trip. This wallet is for topping up the ${pct}% commission, and for anything we owe you.</p>
      <div class="field" data-f="network"><span class="label">Network</span>${choices('network', [['mtn', 'MTN MoMo'], ['telecel', 'Telecel Cash'], ['at', 'AT Money']], d.network)}</div>
      ${field('number', 'Mobile money number', phoneIn('mn', d.number || me().phone))}
      ${field('account_name', 'Name on the account', `<input class="input" id="an" value="${esc(d.account_name || me().full_name || '')}">`, 'It should match your Ghana Card name.')}`,
    (el) => {
      wireChoices(el); fmtPhone(el.querySelector('#mn'));
      return () => {
        const network = readChoices(el, 'network'); if (!network) fail('Pick your mobile money network.', 'network');
        const number = digits(el.querySelector('#mn').value); if (!api.validPhone(number)) fail('Enter a valid mobile money number.', 'number');
        const account_name = el.querySelector('#an').value.trim(); if (account_name.length < 4) fail('Enter the name on the account.', 'account_name');
        const card = (data('about').full_name || me().full_name || '').toLowerCase().split(' ');
        const overlap = account_name.toLowerCase().split(/\s+/).filter((w) => card.includes(w)).length;
        if (!overlap) fail('The account must be in your own name. Use your own mobile money number.', 'account_name');
        return { network, number, account_name };
      };
    }),

    /* ---------------------------------------------------------------- 6. guarantor + emergency contact */
    's-people': stepScreen('people', (d) => {
      const rel = ['Parent', 'Brother or sister', 'Husband or wife', 'Uncle or aunt', 'Employer', 'Elder or chief', 'Friend'];
      return `<h1 class="display d3">Two people</h1>
        <p class="body lead">Riders carry other people’s parcels and cash, so we ask someone to vouch for you. We’ll call them before you’re approved.</p>
        <div class="person-card"><div class="pc-head">${icon('seal-check', { weight: 'fill', size: 18 })}<b>Guarantor</b><small>Known in the community, not your emergency contact</small></div>
          ${field('g_name', 'Full name', `<input class="input" id="gn" value="${esc(d.g_name || '')}">`)}
          ${field('g_phone', 'Phone', phoneIn('gp', d.g_phone))}
          <div class="field" data-f="g_rel"><span class="label">They are your…</span>${choices('g_rel', rel, d.g_rel)}</div>
          ${field('g_occ', 'What they do', `<input class="input" id="go" placeholder="e.g. Teacher, trader, imam" value="${esc(d.g_occ || '')}">`)}</div>
        <div class="person-card"><div class="pc-head">${icon('first-aid-kit', { weight: 'fill', size: 18 })}<b>Emergency contact</b><small>Who we call if you’re hurt on a job</small></div>
          ${field('e_name', 'Full name', `<input class="input" id="en" value="${esc(d.e_name || '')}">`)}
          ${field('e_phone', 'Phone', phoneIn('ep', d.e_phone))}
          <div class="field" data-f="e_rel"><span class="label">They are your…</span>${choices('e_rel', rel, d.e_rel)}</div></div>`;
    }, (el) => {
      wireChoices(el); fmtPhone(el.querySelector('#gp')); fmtPhone(el.querySelector('#ep'));
      return () => {
        const own = me().phone;
        const g_name = el.querySelector('#gn').value.trim(); if (g_name.split(/\s+/).length < 2) fail('Enter your guarantor’s full name.', 'g_name');
        const g_phone = digits(el.querySelector('#gp').value); if (!api.validPhone(g_phone)) fail('Enter your guarantor’s phone.', 'g_phone');
        if (g_phone === own) fail('Your guarantor needs their own phone number.', 'g_phone');
        const g_rel = readChoices(el, 'g_rel'); if (!g_rel) fail('How do you know your guarantor?', 'g_rel');
        const g_occ = el.querySelector('#go').value.trim(); if (g_occ.length < 3) fail('What does your guarantor do?', 'g_occ');
        const e_name = el.querySelector('#en').value.trim(); if (e_name.split(/\s+/).length < 2) fail('Enter your emergency contact’s full name.', 'e_name');
        const e_phone = digits(el.querySelector('#ep').value); if (!api.validPhone(e_phone)) fail('Enter your emergency contact’s phone.', 'e_phone');
        if (e_phone === own) fail('Your emergency contact needs their own phone number.', 'e_phone');
        if (e_phone === g_phone) fail('Use two different people for guarantor and emergency contact.', 'e_phone');
        const e_rel = readChoices(el, 'e_rel'); if (!e_rel) fail('How do you know your emergency contact?', 'e_rel');
        return { g_name, g_phone, g_rel, g_occ, e_name, e_phone, e_rel };
      };
    }),

    /* ---------------------------------------------------------------- 7. training + quiz */
    's-training': trainingScreen(),

    /* ---------------------------------------------------------------- 8. agreement */
    's-agreement': stepScreen('agreement', (d) => `
      <h1 class="display d3">Rider agreement</h1>
      <p class="body lead">The deal, in plain words. Tick each one.</p>
      <div class="agree-list" data-f="ticks">
        ${[
          `You collect the fare in cash and keep it. ${pct}% commission comes out of your wallet after each delivery.`,
          `You can owe up to ${cedi(CONFIG.creditLimit, { dp: 0 })} in commission. Above that you can’t go online until you top up.`,
          'You never hand over a parcel without the receiver’s 4-digit code.',
          'You refuse parcels that look unsafe or illegal, and call dispatch.',
          'You wear a helmet, carry a second one for no one, and don’t use your phone while riding.',
          'Your documents are true. Fake documents end your account.',
        ].map((t, i) => `<label class="agree"><input type="checkbox" data-tick="${i}" ${d.ticks ? 'checked' : ''}><span class="box">${icon('check', { weight: 'bold', size: 14 })}</span><span>${t}</span></label>`).join('')}
      </div>
      ${field('signature', 'Sign by typing your full name', `<input class="input sig-in" id="sg" autocomplete="off" placeholder="${esc(data('about').full_name || me().full_name)}" value="${esc(d.signature || '')}">`, `Dated ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`)}
      <p class="small"><button class="link" type="button" id="terms">Read the full rider terms</button></p>`,
    (el) => {
      el.querySelector('#terms').onclick = () => termsSheet(el, 'terms');
      return () => {
        const boxes = [...el.querySelectorAll('[data-tick]')]; if (boxes.some((b) => !b.checked)) fail('Tick every line to agree.', 'ticks');
        const sig = el.querySelector('#sg').value.trim().replace(/\s+/g, ' ');
        const name = (data('about').full_name || me().full_name || '').trim();
        if (sig.toLowerCase() !== name.toLowerCase()) fail(`Type your full name exactly: ${name}`, 'signature');
        return { ticks: true, signature: sig, signed_at: Date.now() };
      };
    }),

    /* ---------------------------------------------------------------- after sending: review status */
    status: {
      cls: 'stepx status',
      render: () => '<div class="stepx-body" id="stBody"></div>',
      mount(el, p, nav) {
        const paint = () => {
          const a = app(); if (!a) return;
          if (a.status === 'approved') { nav.reset('ready', {}, { anim: 'rise-in' }); return; }
          if (a.status === 'changes') { nav.reset('hub', {}, { anim: 'fade-in' }); return; }
          const at = (s) => (a.history.slice().reverse().find((h) => h.status === s) || {}).at;
          const t = (x) => (x ? new Date(x).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '');
          const rejected = a.status === 'rejected';
          el.querySelector('#stBody').innerHTML = `
            <div class="enter" style="padding-top:calc(var(--safe-top) + 30px)">
              <div class="st-art">${mascot({ size: 104, mood: rejected ? 'worry' : 'search' })}</div>
              <h1 class="display d2">${rejected ? 'We can’t approve you right now.' : a.status === 'in_review' ? 'We’re checking your documents.' : 'Application sent.'}</h1>
              <p class="body lead">${rejected ? esc(a.note || 'Call dispatch and we’ll explain why.') : `Usually within one working day. We’ll text ${esc(phoneFmt(me().phone))} the moment there’s news, and we’ll call your guarantor.`}</p>
              <ol class="timeline">
                <li class="done"><span class="dot">${icon('check', { weight: 'bold', size: 12 })}</span><b>Sent</b><small>${t(a.submitted_at)}</small></li>
                <li class="${a.status === 'in_review' ? 'now' : a.status === 'submitted' ? '' : 'done'}"><span class="dot">${a.status === 'in_review' ? '' : icon('check', { weight: 'bold', size: 12 })}</span><b>Documents and guarantor checked</b><small>${a.status === 'in_review' ? 'In progress' : 'Next'}</small></li>
                <li><span class="dot"></span><b>Approved</b><small>Then pick up your delivery box at the office</small></li>
              </ol>
              <div class="card pad office"><div class="t">${icon('storefront', { weight: 'fill', size: 18 })}<b>Our office</b></div><p class="small" style="margin:6px 0 0">Bring your Ghana Card and licence when you collect your box. Mon to Sat, 8am to 5pm.</p></div>
              <div class="demo-card"><div class="small faint" style="margin-bottom:10px">${icon('flask', { weight: 'fill', size: 14 })} Test build: play dispatch</div>
                <div class="pills"><button class="pill sm" data-rv="approved">${icon('check-circle', { weight: 'bold', size: 14 })}Approve</button>
                  <button class="pill sm" data-rv="changes">${icon('arrow-u-up-left', { weight: 'bold', size: 14 })}Ask for a fix</button>
                  <button class="pill sm" data-rv="rejected">${icon('x-circle', { weight: 'bold', size: 14 })}Reject</button></div></div>
              <button class="btn ghost block" id="out" style="margin-top:14px">Log out</button>
            </div>`;
          el.querySelectorAll('[data-rv]').forEach((b) => (b.onclick = () => {
            const v = b.dataset.rv;
            if (v === 'changes') api.reviewApplication(me().id, 'changes', { note: 'Your Ghana Card photo is blurry, please retake it.', flags: [{ step: 'identity', note: 'The back of your Ghana Card is blurry. Retake it in good light.' }] });
            else if (v === 'rejected') api.reviewApplication(me().id, 'rejected', { note: 'Your guarantor could not confirm they know you. Call dispatch to talk about it.' });
            else api.reviewApplication(me().id, 'approved');
          }));
          el.querySelector('#out').onclick = () => ctx.signOut(nav);
        };
        paint();
        const un = api.subscribe(paint);
        return () => un();
      },
    },

    /* ---------------------------------------------------------------- approved: get ready for the first shift */
    ready: {
      cls: 'stepx ready', dark: true,
      render: () => `
        <div class="stepx-body enter" style="padding-top:calc(var(--safe-top) + 30px)">
          <div class="rd-art">${mascot({ size: 110, mood: 'happy', cls: 'hop' })}</div>
          <h1 class="display d2">You’re in, ${esc(first(me().full_name))}.</h1>
          <p class="body lead">Three things so your first job goes smoothly.</p>
          <div class="perm" id="pLoc"><span class="tile">${icon('navigation-arrow', { weight: 'fill', size: 22 })}</span>
            <span class="grow"><b>Location while you’re online</b><small>So we send you jobs nearby and customers can see you coming. Never when you’re offline.</small></span><button class="btn xs" data-ask="loc">Allow</button></div>
          <div class="perm" id="pNot"><span class="tile">${icon('bell-ringing', { weight: 'fill', size: 22 })}</span>
            <span class="grow"><b>Job alerts with sound</b><small>A new job rings for 30 seconds. Turn your volume up.</small></span><button class="btn xs" data-ask="notify">Allow</button></div>
          <div class="perm" id="pPr"><span class="tile">${icon('play-circle', { weight: 'fill', size: 22 })}</span>
            <span class="grow"><b>Practise a job offer</b><small>See exactly what a real offer looks like. Nothing is sent.</small></span><button class="btn xs" data-ask="practice">Try it</button></div>
        </div>
        <div class="stepx-foot"><button class="btn block saffron-btn" id="go">Go to my dashboard ${icon('arrow-right', { weight: 'bold', size: 18 })}</button></div>`,
      mount(el, p, nav) {
        const mark = (id, ok, text) => { const row = el.querySelector(id); const b = row.querySelector('button'); if (b) b.outerHTML = `<span class="perm-state ${ok ? 'ok' : ''}">${ok ? icon('check-circle', { weight: 'fill', size: 18 }) : ''}${text}</span>`; };
        el.querySelector('[data-ask="loc"]').onclick = () => {
          if (!navigator.geolocation) return mark('#pLoc', false, 'Not available');
          navigator.geolocation.getCurrentPosition(() => mark('#pLoc', true, 'On'), () => mark('#pLoc', false, 'Not now'), { timeout: 10000 });
        };
        el.querySelector('[data-ask="notify"]').onclick = async () => {
          ctx.chime();
          if (!('Notification' in window)) return mark('#pNot', true, 'Sound on');
          const r = await Notification.requestPermission(); mark('#pNot', r === 'granted', r === 'granted' ? 'On' : 'Sound only');
        };
        el.querySelector('[data-ask="practice"]').onclick = () => nav.push('practice', {}, { modal: true });
        el._donePractice = () => mark('#pPr', true, 'Done');
        el.querySelector('#go').onclick = async () => { await api.markRiderReady(me().id); nav.reset('home', {}, { anim: 'rise-in' }); };
      },
      resume(el) { if (sessionStorage.getItem('td.practiced')) el._donePractice && el._donePractice(); },
    },

    /* ---------------------------------------------------------------- a pretend offer, same look as the real one */
    practice: {
      cls: 'offer practice', dark: true,
      render: () => {
        const C = 2 * Math.PI * 96;
        return `
          <div class="top"><span class="badge" style="background:var(--saffron);color:var(--ink)">${icon('graduation-cap', { weight: 'fill', size: 13 })} Practice</span>
            <span class="badge" style="background:var(--night-2);color:rgba(255,255,255,.7)">Motorbike · Small</span></div>
          <div class="ring" id="ring"><svg viewBox="0 0 210 210"><circle class="track" cx="105" cy="105" r="96" fill="none" stroke-width="10"/>
            <circle class="bar" id="bar" cx="105" cy="105" r="96" fill="none" stroke-width="10" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
            <div class="c"><div class="money earn">${cedi(17.85)}</div><div class="lbl">you keep, after ${pct}% commission</div><div class="secs" id="secs">30s</div></div></div>
          <div class="coach">${icon('lightbulb', { weight: 'fill', size: 18 })}<span id="tip">This is what you keep. The ring shows how long you have to decide.</span></div>
          <div class="facts"><span class="token dark">${icon('navigation-arrow', { weight: 'fill' })}1.2 km to pickup</span><span class="token dark">${icon('path', { weight: 'bold' })}4.5 km trip</span>
            <span class="token saffron">${icon('money', { weight: 'fill' })}Collect ${cedi(21)} at pickup</span></div>
          <div class="legs-dark"><div class="legs">
            <div class="leg"><span class="mk2 ring-dot"></span><div class="t">Choggu Manayili</div><div class="s">“Blue gate opposite the water tank”</div></div>
            <div class="leg"><span class="mk2 sq-dot"></span><div class="t">Tamale Central Market</div><div class="s">“Stall 14, cloth section”</div></div></div></div>
          <div class="grow"></div><div id="sw"></div><button class="btn ghost block decline" id="no">Not this one</button>`;
      },
      mount(el, p, nav) {
        ctx.chime(); haptic([60, 80, 60]);
        const tips = ['This is what you keep. The ring shows how long you have to decide.', 'Collect the cash where the yellow tag says: here, at pickup.', 'Pickup first, then drop-off. The notes are the sender’s directions.', 'Slide to accept. Saying no is fine, the job goes to the next rider.'];
        let i = 0; const tip = el.querySelector('#tip');
        const tt = setInterval(() => { i = (i + 1) % tips.length; tip.style.opacity = 0; setTimeout(() => { tip.textContent = tips[i]; tip.style.opacity = 1; }, 220); }, 3800);
        const C = 2 * Math.PI * 96, t0 = Date.now(), bar = el.querySelector('#bar'), secs = el.querySelector('#secs');
        const tick = setInterval(() => { const left = Math.max(0, 30000 - (Date.now() - t0)); bar.style.strokeDashoffset = `${C * (1 - left / 30000)}`; secs.textContent = `${Math.ceil(left / 1000)}s`; if (!left) { clearInterval(tick); finish('Time ran out. In a real job it would go to the next rider.'); } }, 100);
        const finish = (msg) => { sessionStorage.setItem('td.practiced', '1'); toast(msg, { icon: 'graduation-cap', tone: 'leaf', ms: 3600 }); nav.pop(); };
        ctx.swipe(el.querySelector('#sw'), async () => finish('That’s it. On a real job you’d now head to the pickup.'), { label: 'Slide to accept', tone: 'saffron', iconName: 'check' });
        el.querySelector('#no').onclick = () => finish('Declined. Real jobs work the same way.');
        return () => { clearInterval(tt); clearInterval(tick); };
      },
    },
  };

  /* ---------------------------------------------------------------- training: lessons, then a quiz (all answers right to pass) */
  function trainingScreen() {
    const LESSONS = [
      { icon: 'bell-ringing', title: 'Job offers', text: `A new job rings for <b>30 seconds</b>. You see what you keep after the ${pct}% commission, how far the pickup is and where the cash is collected. Slide to accept. Saying no is fine: the job goes to the next rider.` },
      { icon: 'package', title: 'At the pickup', text: 'Check the parcel is closed and matches what the sender said. If the <b>sender pays</b>, collect the cash before you leave. Refuse anything that looks unsafe or illegal, and call dispatch.' },
      { icon: 'lock-key', title: 'The handover code', text: 'At the drop-off, ask the receiver for the <b>4-digit code</b> the sender gave them. Only hand over when the app says it’s right. Never hand over without it, even if they insist. After 5 wrong tries, call dispatch.' },
      { icon: 'wallet', title: 'Your wallet', text: `You keep all the cash. Our ${pct}% comes out of your wallet. You can owe up to <b>${cedi(CONFIG.creditLimit, { dp: 0 })}</b>; above that you can’t go online until you top up with mobile money.` },
      { icon: 'first-aid-kit', title: 'Safety first', text: 'Helmet on, every ride. No phone in your hand while moving: the app talks to you. Had an accident or feel unsafe? Stop, get safe, then press <b>Help</b> on the job screen.' },
    ];
    const QUIZ = [
      { q: 'The receiver says they lost the code but they’re clearly the right person. What do you do?', a: ['Hand it over, they look right', 'Don’t hand over. Call dispatch.', 'Ask the receiver to pay double'], ok: 1, why: 'No code, no handover. Dispatch can help confirm who they are.' },
      { q: 'The sender pays. When do you collect the cash?', a: ['At the pickup, before you leave', 'At the drop-off', 'The next day'], ok: 0, why: 'The yellow tag on the job tells you where. Sender pays means at pickup.' },
      { q: `A fare is ${cedi(20, { dp: 0 })}. How much is yours?`, a: [cedi(20 * (1 - CONFIG.commissionRate)), cedi(20), cedi(20 * CONFIG.commissionRate)], ok: 0, why: `You keep ${keep}%. The ${pct}% commission comes out of your wallet.` },
      { q: `You owe ${cedi(CONFIG.creditLimit + 5, { dp: 0 })} in commission. What happens?`, a: ['Nothing', 'You can’t go online until you top up', 'Your bike is taken'], ok: 1, why: `Above ${cedi(CONFIG.creditLimit, { dp: 0 })} you top up first. Everything else stays the same.` },
      { q: 'A parcel smells strongly and the sender won’t say what it is.', a: ['Take it anyway', 'Refuse it and call dispatch', 'Open it on the way'], ok: 1, why: 'You can always refuse a parcel that looks unsafe. Dispatch backs you.' },
    ];
    return {
      cls: 'stepx training',
      render: () => `
        <div class="topbar">${back()}<span class="grow"></span><span class="badge" id="pos"></span></div>
        <div class="stepx-body" id="tBody"></div>
        <div class="stepx-foot" id="tFoot"></div>`,
      mount(el, p, nav) {
        bindBack(el, nav);
        let i = 0, answers = [];
        const body = el.querySelector('#tBody'), foot = el.querySelector('#tFoot'), pos = el.querySelector('#pos');
        const lesson = () => {
          const L = LESSONS[i];
          pos.textContent = `Lesson ${i + 1} of ${LESSONS.length}`;
          body.innerHTML = `<div class="lesson enter"><div class="step-kicker">${icon('graduation-cap', { weight: 'fill', size: 16 })}Training</div>
            <div class="lesson-art"><span>${icon(L.icon, { weight: 'duotone', size: 56 })}</span></div>
            <h1 class="display d2">${L.title}</h1><p class="body lesson-text">${L.text}</p>
            <div class="dots">${LESSONS.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div></div>`;
          foot.innerHTML = `<button class="btn block" id="next">${i < LESSONS.length - 1 ? 'Next' : 'Take the quiz'} ${icon('arrow-right', { weight: 'bold', size: 18 })}</button>`;
          foot.querySelector('#next').onclick = () => { haptic(4); if (i < LESSONS.length - 1) { i++; lesson(); } else { i = 0; answers = []; quiz(); } };
        };
        const quiz = () => {
          const Q = QUIZ[i];
          pos.textContent = `Question ${i + 1} of ${QUIZ.length}`;
          body.innerHTML = `<div class="quiz enter"><div class="step-kicker">${icon('question', { weight: 'fill', size: 16 })}Quick quiz</div>
            <h1 class="display d3">${esc(Q.q)}</h1>
            <div class="answers">${Q.a.map((a, j) => `<button class="answer" data-a="${j}"><span class="letter">${'ABC'[j]}</span><span>${esc(a)}</span></button>`).join('')}</div>
            <div class="why" id="why" hidden></div></div>`;
          foot.innerHTML = `<button class="btn block" id="next" disabled>Next</button>`;
          body.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
            if (body.querySelector('.answer.locked')) return;
            const j = +b.dataset.a, right = j === Q.ok; answers[i] = right;
            body.querySelectorAll('.answer').forEach((x) => { x.classList.add('locked'); if (+x.dataset.a === Q.ok) x.classList.add('right'); });
            if (!right) b.classList.add('wrong');
            haptic(right ? [10, 30, 10] : [40, 40, 40]);
            const why = body.querySelector('#why'); why.hidden = false; why.className = `why ${right ? 'ok' : 'no'}`;
            why.innerHTML = `${icon(right ? 'check-circle' : 'info', { weight: 'fill', size: 18 })}<span><b>${right ? 'Right.' : 'Not quite.'}</b> ${esc(Q.why)}</span>`;
            const n = foot.querySelector('#next'); n.disabled = false; n.textContent = i < QUIZ.length - 1 ? 'Next question' : 'See my result';
            n.onclick = () => { if (i < QUIZ.length - 1) { i++; quiz(); } else result(); };
          }));
        };
        const result = async () => {
          const score = answers.filter(Boolean).length, pass = score === QUIZ.length;
          pos.textContent = 'Result';
          body.innerHTML = `<div class="result enter"><div class="res-art">${mascot({ size: 110, mood: pass ? 'happy' : 'worry', cls: pass ? 'hop' : '' })}</div>
            <div class="score num">${score}/${QUIZ.length}</div>
            <h1 class="display d2">${pass ? 'You passed.' : 'Almost there.'}</h1>
            <p class="body lead">${pass ? 'You know how it works. That’s the training done.' : 'You need every answer right, because these rules protect you and the customer. Read the lessons again, it takes two minutes.'}</p></div>`;
          if (pass) {
            await api.saveStep(me().id, 'training', { score, passed_at: Date.now() });
            foot.innerHTML = `<button class="btn block" id="done">Back to my application</button>`;
            foot.querySelector('#done').onclick = () => nav.pop();
          } else {
            foot.innerHTML = `<button class="btn block" id="again">Read the lessons again</button><button class="btn ghost block" id="retry">Retry the quiz</button>`;
            foot.querySelector('#again').onclick = () => { i = 0; lesson(); };
            foot.querySelector('#retry').onclick = () => { i = 0; answers = []; quiz(); };
          }
        };
        lesson();
      },
    };
  }
}
