/* ==========================================================================
   Stand-in backend. Same tables, statuses and rules as the Supabase schema,
   kept in localStorage and shared live between tabs, so the customer and
   rider apps can run real deliveries against each other before the database
   is wired. Every exported function maps to one Supabase RPC later.
   ========================================================================== */
import { CONFIG, fareFor, etaMinutes, commissionOn } from './config.js';
import { distanceKm, along, bearing } from './geo.js';
import { route } from './route.js';

const KEY = 'td.db.v1';
const ACTIVE = ['accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff'];
export const STATUS = {
  searching: { label: 'Finding a rider', short: 'Searching', tone: 'indigo' },
  accepted: { label: 'Rider on the way to pickup', short: 'To pickup', tone: 'indigo' },
  arrived_pickup: { label: 'Rider is at pickup', short: 'At pickup', tone: 'saffron' },
  picked_up: { label: 'On the way to drop-off', short: 'On the way', tone: 'indigo' },
  arrived_dropoff: { label: 'Rider is at drop-off', short: 'At drop-off', tone: 'saffron' },
  delivered: { label: 'Delivered', short: 'Delivered', tone: 'leaf' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', tone: 'laterite' },
};
export const isActive = (d) => d && (d.status === 'searching' || ACTIVE.includes(d.status));

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const ref = () => 'TD-' + Math.random().toString(36).slice(2, 6).toUpperCase();
const now = () => Date.now();
const err = (code, message) => Object.assign(new Error(message), { code });

/* ---------------------------------------------------------------- seed */
const SPOT = {
  market: [-0.8395, 9.4012], hospital: [-0.8236, 9.4106], aboabo: [-0.8306, 9.4057], lamashegu: [-0.8601, 9.3795], kalpohin: [-0.8251, 9.4423],
  choggu: [-0.8437, 9.4417], sakasaka: [-0.8582, 9.4128], vitin: [-0.8070, 9.3803], kukuo: [-0.8150, 9.4176],
};
function seed() {
  const s = { v: 1, profiles: {}, riders: {}, deliveries: {}, codes: {}, offers: {}, wallet_tx: [], saved: {}, otp: {}, applications: {}, settings: { bots: false } };
  const person = (id, role, full_name, phone) => (s.profiles[id] = { id, role, full_name, phone, created_at: now() });
  person('cust-amina', 'customer', 'Amina Alhassan', '0244123456');
  s.saved['cust-amina'] = [
    { id: 'home', label: 'Home', icon: 'house', pt: [-0.8445, 9.4397], text: 'Choggu Manayili', note: 'Blue gate opposite the water tank' },
    { id: 'shop', label: 'Shop', icon: 'storefront', pt: [-0.8393, 9.4018], text: 'Tamale Central Market', note: 'Stall 14, cloth section' },
  ];
  const rider = (id, full_name, phone, vehicle, plate, at, extra = {}) => {
    person(id, 'rider', full_name, phone);
    s.riders[id] = { profile_id: id, vehicle, plate, rating: 4.9, trips: 214, verification: 'approved', online: false, location: at, heading: 0,
      wallet_balance: 0, updated_at: now(), ...extra };
  };
  rider('rider-kofi', 'Kofi Mahama', '0201234567', 'motorbike', 'M-24-NR 2231', SPOT.market, { rating: 4.92, trips: 388 });
  rider('rider-abiba', 'Abiba Sulemana', '0277654321', 'moto_king', 'M-23-NR 0907', SPOT.aboabo, { rating: 4.87, trips: 156, wallet_balance: -42.6 });
  // test riders: only active when "test riders" is switched on; they accept and drive by themselves
  rider('bot-1', 'Issah (test)', '0500000001', 'motorbike', 'TEST 01', SPOT.kalpohin, { bot: true });
  rider('bot-2', 'Fuseini (test)', '0500000002', 'motorbike', 'TEST 02', SPOT.lamashegu, { bot: true });
  rider('bot-3', 'Rahina (test)', '0500000003', 'moto_king', 'TEST 03', SPOT.kukuo, { bot: true });
  // a little history so screens are not empty on first open
  const past = (minsAgo, from, to, fare, riderId, stars) => {
    const id = uid(), t = now() - minsAgo * 60000;
    const commission = commissionOn(fare);
    s.deliveries[id] = {
      id, ref: ref(), customer_id: 'cust-amina', rider_id: riderId, status: 'delivered', vehicle: 'motorbike',
      pickup: { pt: from.pt, text: from.text, note: '' }, dropoff: { pt: to.pt, text: to.text, note: '' },
      receiver_name: to.who, receiver_phone: '0240000000', package_size: 'small', contents: 'documents', package_description: '',
      distance_km: Math.round(distanceKm(from.pt, to.pt) * 1.32 * 10) / 10, fare, commission_rate: CONFIG.commissionRate, commission_amount: commission,
      rider_earning: Math.round((fare - commission) * 100) / 100, payer: 'sender', created_at: t, accepted_at: t + 60000, picked_up_at: t + 9 * 60000,
      delivered_at: t + 24 * 60000, rating: stars, tried: [], route: null,
    };
    s.riders[riderId].wallet_balance -= commission;
    s.wallet_tx.push({ id: uid(), rider_id: riderId, type: 'commission', amount: -commission, delivery_id: id, at: t + 24 * 60000 });
  };
  past(60 * 26, { pt: SPOT.market, text: 'Tamale Central Market' }, { pt: SPOT.hospital, text: 'Tamale Teaching Hospital', who: 'Dr. Salifu' }, 18.5, 'rider-kofi', 5);
  past(60 * 50, { pt: SPOT.choggu, text: 'Choggu Manayili' }, { pt: SPOT.sakasaka, text: 'Sakasaka', who: 'Mariam' }, 15, 'rider-kofi', 4);
  past(60 * 8, { pt: SPOT.vitin, text: 'Vitin Estate' }, { pt: SPOT.market, text: 'Tamale Central Market' , who: 'Abu' }, 21, 'rider-kofi', 5);
  return s;
}

/* ---------------------------------------------------------------- storage, locking, sync */
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) { s.applications ||= {}; return s; } } catch {}
  const s = seed(); localStorage.setItem(KEY, JSON.stringify(s)); return s;
}
const bc = 'BroadcastChannel' in self ? new BroadcastChannel('td-sync') : null;
const listeners = new Set();
const notify = () => listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
if (bc) bc.onmessage = () => notify();
addEventListener('storage', (e) => { if (e.key === KEY) notify(); });

const lock = (name, fn) => (navigator.locks ? navigator.locks.request(name, fn) : fn());
async function write(fn) {
  return lock('td-db', async () => {
    const s = load(); const r = await fn(s);
    localStorage.setItem(KEY, JSON.stringify(s));
    bc && bc.postMessage('changed'); queueMicrotask(notify);
    return r;
  });
}
const read = () => load();
const latency = (ms = 180 + Math.random() * 220) => new Promise((r) => setTimeout(r, ms));

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export async function resetAll() { localStorage.removeItem(KEY); load(); bc && bc.postMessage('changed'); notify(); }
export function settings() { return read().settings; }
export async function setBots(on) {
  return write((s) => { s.settings.bots = on; Object.values(s.riders).filter((r) => r.bot).forEach((r) => { r.online = on; r.updated_at = now(); }); });
}

/* ---------------------------------------------------------------- auth (phone + one-time code) */
/* Ghana mobile numbers: 0 + network prefix (20-29, 50-59) + 7 digits */
export const validPhone = (p) => /^0(2\d|5\d)\d{7}$/.test(String(p || ''));
export const OTP = { ttlMs: 5 * 60e3, resendMs: 30e3, maxTries: 5, maxSendsPerHour: 5 };

export async function sendCode(phone) {
  await latency();
  if (!validPhone(phone)) throw err('bad_phone', 'That doesn’t look like a Ghana mobile number. It should start with 02 or 05 and have 10 digits.');
  return write((s) => {
    const prev = s.otp[phone], t = now();
    if (prev && t - prev.at < OTP.resendMs) {
      const wait = Math.ceil((OTP.resendMs - (t - prev.at)) / 1000);
      throw Object.assign(err('wait', `Please wait ${wait}s before asking for a new code.`), { retryIn: wait });
    }
    const sends = ((prev && prev.sends) || []).filter((x) => t - x < 3600e3);
    if (sends.length >= OTP.maxSendsPerHour) throw err('too_many_sends', 'Too many codes asked for. Try again in an hour or call support.');
    const code = String(Math.floor(1000 + Math.random() * 9000));
    s.otp[phone] = { code, at: t, tries: 0, sends: [...sends, t] };
    // a real SMS provider sends the code; demoCode only exists in this test build
    return { sent: true, demoCode: code, resendAt: t + OTP.resendMs, expiresAt: t + OTP.ttlMs };
  });
}
async function checkCode(s, phone, code) {
  const o = s.otp[phone];
  if (!o) throw err('no_code', 'Ask for a new code first.');
  if (now() - o.at > OTP.ttlMs) { delete s.otp[phone]; throw err('code_expired', 'That code has expired. Ask for a new one.'); }
  if (o.code !== code) {
    o.tries += 1;
    const left = OTP.maxTries - o.tries;
    if (left <= 0) { delete s.otp[phone]; throw err('too_many', 'Too many wrong tries. Ask for a new code.'); }
    throw Object.assign(err('bad_code', `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.`), { left });
  }
  delete s.otp[phone];
}
/* is there an account for this number? (log in checks before sending a code, so no SMS is wasted) */
export const accountExists = (phone, role) => Object.values(read().profiles).some((p) => p.phone === phone && p.role === role && !p.deleted_at);
/* mode: 'login' (account must exist) | 'signup' (creates it; if it already exists you are simply logged in) */
export async function verifyCode(phone, code, role, { mode = 'signup', name = '' } = {}) {
  await latency();
  return write(async (s) => {
    const existing = Object.values(s.profiles).find((p) => p.phone === phone && p.role === role && !p.deleted_at);
    if (!existing && mode === 'login') throw err('no_account', 'There’s no account with this number yet.');
    await checkCode(s, phone, code);
    if (existing) return { profile: existing, isNew: false, existed: mode === 'signup' };
    const id = (role === 'rider' ? 'rider-' : 'cust-') + uid().slice(0, 8);
    s.profiles[id] = { id, role, full_name: name.trim(), phone, created_at: now(), terms_accepted_at: now() };
    if (role === 'rider') s.applications[id] = { id, status: 'draft', steps: {}, flags: [], history: [{ status: 'draft', at: now() }], created_at: now() };
    else s.saved[id] = [];
    return { profile: s.profiles[id], isNew: true };
  });
}

/* ---------------------------------------------------------------- customer account */
export async function changePhone(id, newPhone, code) {
  await latency();
  return write(async (s) => {
    const me = s.profiles[id];
    if (Object.values(s.profiles).some((p) => p.id !== id && p.phone === newPhone && p.role === me.role && !p.deleted_at)) throw err('taken', 'That number already has an account.');
    await checkCode(s, newPhone, code);
    me.phone = newPhone; me.phone_changed_at = now();
    return me;
  });
}
export async function deleteAccount(id) {
  await latency(500);
  return write((s) => {
    const me = s.profiles[id];
    if (Object.values(s.deliveries).some((d) => d.customer_id === id && isActive(d))) throw err('active', 'You have a delivery in progress. Delete your account once it’s finished.');
    me.deleted_at = now(); me.full_name = 'Deleted user'; me.phone = `deleted-${id}`;
    delete s.saved[id];
  });
}

/* ---------------------------------------------------------------- rider applications
   Steps are filled in any order and saved as they go, so a rider can stop and continue later.
   In Supabase: a rider_applications table + a private storage bucket for the documents. */
export const APP_STEPS = ['about', 'identity', 'licence', 'vehicle', 'payout', 'people', 'training', 'agreement'];
export const application = (id) => read().applications[id] || null;
export async function saveStep(id, step, data) {
  await latency(150);
  return write((s) => {
    const a = s.applications[id];
    if (!a) throw err('missing', 'Application not found.');
    if (!['draft', 'changes'].includes(a.status)) throw err('locked', 'Your application is being reviewed. You can’t change it right now.');
    a.steps[step] = { ...data, done: true, at: now() };
    a.flags = (a.flags || []).filter((f) => f.step !== step);
    if (step === 'about' && data.full_name) s.profiles[id].full_name = data.full_name;
    a.updated_at = now();
    return a;
  });
}
export async function submitApplication(id) {
  await latency(600);
  return write((s) => {
    const a = s.applications[id];
    const missing = APP_STEPS.filter((k) => !(a.steps[k] && a.steps[k].done));
    if (missing.length) throw err('incomplete', 'Finish every step before you send your application.');
    if ((a.flags || []).length) throw err('flags', 'Fix the items we flagged first.');
    a.status = 'submitted'; a.submitted_at = now(); a.history.push({ status: 'submitted', at: now() });
    return a;
  });
}
/* dispatch's decision (the admin app calls this). decision: in_review | approved | changes | rejected */
export async function reviewApplication(id, decision, { flags = [], note = '' } = {}) {
  await latency();
  return write((s) => {
    const a = s.applications[id], p = s.profiles[id];
    a.status = decision; a.note = note; a.flags = decision === 'changes' ? flags : [];
    a.history.push({ status: decision, at: now(), note });
    if (decision === 'approved') {
      const v = a.steps.vehicle || {};
      s.riders[id] = { profile_id: id, vehicle: v.type || 'motorbike', plate: v.plate || '', rating: 5, trips: 0, verification: 'approved', online: false,
        location: CONFIG.map.center, heading: 0, wallet_balance: 0, updated_at: now(), payout: a.steps.payout || null, new_rider: true };
      p.full_name = (a.steps.about && a.steps.about.full_name) || p.full_name;
    }
    return a;
  });
}
export async function markRiderReady(id) { return write((s) => { if (s.riders[id]) s.riders[id].new_rider = false; }); }

/* documents: images are kept out of the main record (in Supabase, a private storage bucket) */
const DOC = (appId, kind) => `td.doc.${appId}.${kind}`;
export async function putDoc(appId, kind, dataUrl) {
  try { localStorage.setItem(DOC(appId, kind), dataUrl); } catch { throw err('too_big', 'That photo is too large. Try again with a smaller one.'); }
  return DOC(appId, kind);
}
export const getDoc = (key) => (key ? localStorage.getItem(key) : null);

export async function updateProfile(id, patch) { return write((s) => Object.assign(s.profiles[id], patch)); }
export const profile = (id) => read().profiles[id] || null;

/* ---------------------------------------------------------------- saved places */
export const savedPlaces = (cid) => read().saved[cid] || [];
export async function savePlace(cid, place) {
  return write((s) => { const list = (s.saved[cid] ||= []); const i = list.findIndex((p) => p.id === place.id); if (i >= 0) list[i] = place; else list.push({ ...place, id: place.id || uid() }); });
}

/* ---------------------------------------------------------------- customer: quote, request, track */
export async function quote({ pickup, dropoff, size = 'small' }) {
  const r = await route(pickup, dropoff);
  const kmR = Math.round(r.km * 10) / 10;   // one rounding, used by both quote and request, so prices always match
  const options = Object.keys(CONFIG.fares).map((vehicle) => ({
    vehicle, fare: fareFor({ distanceKm: kmR, vehicle, size }), eta: etaMinutes(kmR, vehicle),
    available: size !== 'large' || vehicle === 'moto_king',
  }));
  return { km: kmR, route: r.coords, source: r.source, options, quoted_at: now() };
}

export async function requestDelivery(p) {
  await latency(500);
  return write((s) => {
    const open = Object.values(s.deliveries).find((d) => d.customer_id === p.customer_id && d.status === 'searching');
    if (open) throw err('already_searching', 'You already have a request looking for a rider.');
    const id = uid();
    const fare = fareFor({ distanceKm: p.km, vehicle: p.vehicle, size: p.package_size });   // the server recomputes; never trusts the client
    s.deliveries[id] = {
      id, ref: ref(), customer_id: p.customer_id, rider_id: null, status: 'searching', vehicle: p.vehicle,
      pickup: p.pickup, dropoff: p.dropoff, receiver_name: p.receiver_name, receiver_phone: p.receiver_phone,
      package_size: p.package_size, contents: p.contents, package_description: p.package_description || '',
      distance_km: p.km, fare, commission_rate: CONFIG.commissionRate, commission_amount: null, rider_earning: null, payer: p.payer,
      created_at: now(), accepted_at: null, arrived_pickup_at: null, picked_up_at: null, arrived_dropoff_at: null, delivered_at: null,
      cancelled_at: null, cancel_reason: null, cash_collected: false, tried: [], route: p.route, rating: null,
    };
    s.codes[id] = { code: String(Math.floor(1000 + Math.random() * 9000)), failed: 0 };
    return s.deliveries[id];
  }).then((d) => { tick(); return d; });
}
export async function cancelDelivery(id, by, reason = 'Changed my mind') {
  await latency();
  return write((s) => {
    const d = s.deliveries[id];
    if (!d) throw err('missing', 'Delivery not found');
    if (!['searching', 'accepted', 'arrived_pickup'].includes(d.status)) throw err('too_late', 'The parcel is already on its way. Call support to stop it.');
    d.status = 'cancelled'; d.cancelled_at = now(); d.cancelled_by = by; d.cancel_reason = reason;
    Object.values(s.offers).filter((o) => o.delivery_id === id && o.status === 'offered').forEach((o) => { o.status = 'withdrawn'; });
  });
}
export async function rateDelivery(id, stars, note = '') {
  return write((s) => {
    const d = s.deliveries[id]; d.rating = stars; d.rating_note = note;
    const r = d.rider_id && s.riders[d.rider_id];
    if (r) { r.rating = Math.round(((r.rating * r.trips + stars) / (r.trips + 1)) * 100) / 100; }
  });
}
export const delivery = (id) => read().deliveries[id] || null;
export const customerDeliveries = (cid) => Object.values(read().deliveries).filter((d) => d.customer_id === cid).sort((a, b) => b.created_at - a.created_at);
/* the sender only gets the code once the rider has the parcel; the rider never gets it.
   In Supabase this is a function that checks status before returning the code. */
const CODE_FROM = ['picked_up', 'arrived_dropoff'];
export function handoverCode(id) {
  const s = read(), d = s.deliveries[id];
  return d && CODE_FROM.includes(d.status) ? (s.codes[id] || {}).code : null;
}
const codeForBot = (id) => (read().codes[id] || {}).code;
export function riderPublic(riderId) {
  const s = read(); const r = s.riders[riderId], p = s.profiles[riderId];
  if (!r) return null;
  return { id: riderId, name: p.full_name, phone: p.phone, vehicle: r.vehicle, plate: r.plate, rating: r.rating, trips: r.trips, location: r.location, heading: r.heading, updated_at: r.updated_at, bot: !!r.bot };
}
export function nearbyRiders(pt, radiusKm = 4) {
  return Object.values(read().riders).filter((r) => r.online && distanceKm(r.location, pt) < radiusKm).map((r) => ({ id: r.profile_id, location: r.location, heading: r.heading }));
}

/* ---------------------------------------------------------------- rider */
export function riderState(riderId) {
  const s = read(); const r = s.riders[riderId]; if (!r) return null;
  const offerRow = Object.values(s.offers).find((o) => o.rider_id === riderId && o.status === 'offered' && o.expires_at > now());
  const job = Object.values(s.deliveries).find((d) => d.rider_id === riderId && ACTIVE.includes(d.status)) || null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const done = Object.values(s.deliveries).filter((d) => d.rider_id === riderId && d.status === 'delivered');
  const todayDone = done.filter((d) => d.delivered_at >= today.getTime());
  return {
    rider: r, profile: s.profiles[riderId],
    offer: offerRow ? { ...offerRow, delivery: s.deliveries[offerRow.delivery_id], toPickupKm: distanceKm(r.location, s.deliveries[offerRow.delivery_id].pickup.pt) } : null,
    job,
    today: { trips: todayDone.length, earned: todayDone.reduce((a, d) => a + d.rider_earning, 0), cash: todayDone.reduce((a, d) => a + d.fare, 0) },
    overLimit: r.wallet_balance < -CONFIG.creditLimit,
  };
}
export async function setOnline(riderId, on) {
  await latency();
  return write((s) => {
    const r = s.riders[riderId];
    if (on && r.verification !== 'approved') throw err('not_approved', 'Your account is waiting for approval.');
    if (on && r.wallet_balance < -CONFIG.creditLimit) throw err('credit_limit', 'You owe more than the limit. Top up your wallet to go online.');
    if (!on && Object.values(s.deliveries).some((d) => d.rider_id === riderId && ACTIVE.includes(d.status))) throw err('busy', 'Finish your current delivery first.');
    r.online = on; r.updated_at = now();
    if (!on) Object.values(s.offers).filter((o) => o.rider_id === riderId && o.status === 'offered').forEach((o) => { o.status = 'declined'; markTried(s, o); });
  }).then(() => { tick(); });
}
export async function updateLocation(riderId, pt, heading) {
  // location pings are frequent: skip the latency and keep it cheap
  return write((s) => { const r = s.riders[riderId]; if (!r) return; if (heading == null) heading = distanceKm(r.location, pt) > 0.002 ? bearing(r.location, pt) : r.heading; r.location = pt; r.heading = heading; r.updated_at = now(); });
}
export async function respondOffer(offerId, riderId, accept) {
  await latency(accept ? 400 : 150);
  return write((s) => {
    const o = s.offers[offerId];
    if (!o || o.rider_id !== riderId) throw err('missing', 'This job is no longer available.');
    const d = s.deliveries[o.delivery_id];
    if (o.status !== 'offered' || o.expires_at <= now() || d.status !== 'searching') { o.status = o.status === 'offered' ? 'expired' : o.status; throw err('gone', 'Too late, this job went to another rider.'); }
    if (!accept) { o.status = 'declined'; o.responded_at = now(); markTried(s, o); return null; }
    if (Object.values(s.deliveries).some((x) => x.rider_id === riderId && ACTIVE.includes(x.status))) throw err('busy', 'You already have a job.');
    o.status = 'accepted'; o.responded_at = now();
    d.rider_id = riderId; d.status = 'accepted'; d.accepted_at = now();
    return d;
  }).then((d) => { tick(); return d; });
}
const NEXT = { accepted: 'arrived_pickup', arrived_pickup: 'picked_up', picked_up: 'arrived_dropoff' };
export async function advance(deliveryId, riderId, to, { cash = false } = {}) {
  await latency();
  return write((s) => {
    const d = s.deliveries[deliveryId];
    if (!d || d.rider_id !== riderId) throw err('missing', 'This is not your job.');
    if (NEXT[d.status] !== to) throw err('order', 'Steps must happen in order.');
    if (to === 'picked_up' && d.payer === 'sender' && !cash) throw err('cash', 'Confirm you collected the cash first.');
    d.status = to; d[`${to}_at`] = now();
    if (to === 'picked_up' && d.payer === 'sender') d.cash_collected = true;
    return d;
  });
}
export async function completeWithCode(deliveryId, riderId, code, { cash = false } = {}) {
  await latency(350);
  return write((s) => {
    const d = s.deliveries[deliveryId], c = s.codes[deliveryId];
    if (!d || d.rider_id !== riderId || d.status !== 'arrived_dropoff') throw err('order', 'You need to be at the drop-off first.');
    if (d.payer === 'receiver' && !cash) throw err('cash', 'Confirm you collected the cash first.');
    if (c.failed >= CONFIG.handoverAttempts) throw err('locked', 'Too many wrong codes. Call dispatch to release this parcel.');
    if (c.code !== code) { c.failed += 1; return { ok: false, left: CONFIG.handoverAttempts - c.failed }; }
    const commission = commissionOn(d.fare);
    d.status = 'delivered'; d.delivered_at = now(); d.cash_collected = true;
    d.commission_amount = commission; d.rider_earning = Math.round((d.fare - commission) * 100) / 100;
    const r = s.riders[riderId]; r.wallet_balance = Math.round((r.wallet_balance - commission) * 100) / 100; r.trips += 1;
    s.wallet_tx.push({ id: uid(), rider_id: riderId, type: 'commission', amount: -commission, delivery_id: d.id, at: now() });
    return { ok: true, delivery: d };
  });
}
export const riderHistory = (riderId) => Object.values(read().deliveries).filter((d) => d.rider_id === riderId && ['delivered', 'cancelled'].includes(d.status)).sort((a, b) => (b.delivered_at || b.cancelled_at) - (a.delivered_at || a.cancelled_at));
export const walletTx = (riderId) => read().wallet_tx.filter((t) => t.rider_id === riderId).sort((a, b) => b.at - a.at);
export async function topUp(riderId, amount) {
  await latency(900);
  return write((s) => {
    const r = s.riders[riderId]; r.wallet_balance = Math.round((r.wallet_balance + amount) * 100) / 100;
    s.wallet_tx.push({ id: uid(), rider_id: riderId, type: 'topup', amount, at: now(), note: 'Mobile money' });
  });
}

/* ---------------------------------------------------------------- dispatch engine (one tab runs it at a time) */
/* a rider can be asked again about the same request: 30 s after letting an offer run out, 2 min after declining */
function cooling(s, deliveryId, riderId, t) {
  const last = Object.values(s.offers).filter((o) => o.delivery_id === deliveryId && o.rider_id === riderId).sort((a, b) => b.created_at - a.created_at)[0];
  if (!last) return false;
  const end = last.responded_at || last.expires_at;
  return t - end < (last.status === 'declined' ? 120000 : 30000);
}
function markTried(s, o) { const d = s.deliveries[o.delivery_id]; if (d && !d.tried.includes(o.rider_id)) d.tried.push(o.rider_id); }
const busyRiders = (s) => new Set([
  ...Object.values(s.deliveries).filter((d) => ACTIVE.includes(d.status)).map((d) => d.rider_id),
  ...Object.values(s.offers).filter((o) => o.status === 'offered').map((o) => o.rider_id),
]);

export async function tick() {
  const st = read();
  if (Object.values(st.applications || {}).some((a) => a.status === 'submitted' && now() - a.submitted_at > 4000))
    await write((s) => { for (const a of Object.values(s.applications)) if (a.status === 'submitted' && now() - a.submitted_at > 4000) { a.status = 'in_review'; a.history.push({ status: 'in_review', at: now() }); } });
  if (!navigator.locks) return dispatch();
  return navigator.locks.request('td-dispatch', { ifAvailable: true }, async (l) => { if (l) await dispatch(); });
}
async function dispatch() {
  const botJobs = [];
  await write((s) => {
    const t = now();
    for (const o of Object.values(s.offers)) if (o.status === 'offered' && o.expires_at <= t) { o.status = 'expired'; markTried(s, o); }
    const busy = busyRiders(s);
    for (const d of Object.values(s.deliveries)) {
      if (d.status !== 'searching') continue;
      if (Object.values(s.offers).some((o) => o.delivery_id === d.id && o.status === 'offered')) continue;
      const pool = Object.values(s.riders).filter((r) => r.online && r.verification === 'approved' && !busy.has(r.profile_id)
        && r.wallet_balance >= -CONFIG.creditLimit && !cooling(s, d.id, r.profile_id, t)
        && (d.package_size !== 'large' || r.vehicle === 'moto_king') && (d.vehicle !== 'moto_king' || r.vehicle === 'moto_king'))
        .map((r) => ({ r, km: distanceKm(r.location, d.pickup.pt) })).filter((x) => x.km < 12).sort((a, b) => a.km - b.km);
      d.no_rider = pool.length === 0;
      if (!pool.length) continue;
      const pick = pool[0].r, id = uid();
      s.offers[id] = { id, delivery_id: d.id, rider_id: pick.profile_id, status: 'offered', created_at: t, expires_at: t + CONFIG.offerSeconds * 1000 };
      busy.add(pick.profile_id);
    }
    // test riders: accept after a beat, then drive the job through on their own
    for (const o of Object.values(s.offers)) {
      const r = s.riders[o.rider_id];
      if (o.status === 'offered' && r.bot && t - o.created_at > 2500) {
        const d = s.deliveries[o.delivery_id];
        o.status = 'accepted'; o.responded_at = t; d.rider_id = r.profile_id; d.status = 'accepted'; d.accepted_at = t;
      }
    }
    for (const d of Object.values(s.deliveries)) if (ACTIVE.includes(d.status) && s.riders[d.rider_id] && s.riders[d.rider_id].bot) botJobs.push(d.id);
  });
  for (const id of botJobs) await driveBot(id);
}

const botPaths = new Map();
async function driveBot(id) {
  const d = delivery(id); const r = read().riders[d.rider_id];
  const leg = ['accepted', 'arrived_pickup'].includes(d.status) ? 'pickup' : 'dropoff';
  const k = id + leg;
  if (!botPaths.has(k)) {
    botPaths.set(k, null);
    const target = leg === 'pickup' ? d.pickup.pt : d.dropoff.pt;
    const rr = leg === 'dropoff' && d.route ? { coords: d.route } : await route(r.location, target);
    botPaths.set(k, { coords: rr.coords, startedAt: now(), waitUntil: 0 });
  }
  const path = botPaths.get(k); if (!path) return;
  const SPEED = 26 * 3 / 3600000; // km per ms at 3x real speed, so a test run takes a few minutes
  if (d.status === 'accepted' || d.status === 'picked_up') {
    const pos = along(path.coords, (now() - path.startedAt) * SPEED);
    await write((s) => { const rr = s.riders[d.rider_id]; rr.location = pos.point; rr.heading = pos.heading; rr.updated_at = now();
      if (pos.done) { const dd = s.deliveries[id]; const to = dd.status === 'accepted' ? 'arrived_pickup' : 'arrived_dropoff'; dd.status = to; dd[`${to}_at`] = now(); } });
  } else if (d.status === 'arrived_pickup' && now() - d.arrived_pickup_at > 6000) {
    await write((s) => { const dd = s.deliveries[id]; dd.status = 'picked_up'; dd.picked_up_at = now(); if (dd.payer === 'sender') dd.cash_collected = true; });
  } else if (d.status === 'arrived_dropoff' && now() - d.arrived_dropoff_at > 8000) {
    await completeWithCode(id, d.rider_id, codeForBot(id), { cash: true });
  }
}

/* run the engine in every open tab; the lock makes sure only one does work at a time */
let loop;
export function startEngine() { if (!loop) { loop = setInterval(tick, 1000); tick(); } }
