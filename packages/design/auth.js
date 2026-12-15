/* Sign-in screens shared by the customer and rider apps: phone number, then a one-time code.
   Same rules in both apps; each app passes its own words and what happens after. */
import { icon, esc, toast, busy, haptic, phoneFmt, codeEntry, sheet } from './ui.js';
import * as api from '/core/backend.js';

const back = () => `<button class="iconbtn" data-back aria-label="Back">${icon('caret-left', { weight: 'bold', size: 20 })}</button>`;
const digitsOf = (v) => String(v || '').replace(/\D/g, '').replace(/^233/, '0').replace(/^([1-9])/, '0$1').slice(0, 10);

/* Terms and privacy, short and plain. The full legal text comes with launch. */
export function termsSheet(host, kind = 'terms') {
  const body = kind === 'privacy' ? `
      <h2 class="display d3" style="margin:0 0 12px">Your privacy</h2>
      <div class="legal-copy">
        <p><b>What we keep.</b> Your name, phone number, the places you send from and to, and your deliveries. Riders also give us ID, licence and vehicle documents.</p>
        <p><b>Why.</b> To match you with a rider, show where your parcel is, settle payments and keep everyone safe.</p>
        <p><b>Who sees it.</b> Your rider sees your first name, number and the pickup and drop-off for that delivery only. We never sell your data.</p>
        <p><b>Your rights.</b> Under Ghana’s Data Protection Act, 2012 (Act 843) you can ask to see, correct or delete your data at any time from the app or by calling support.</p>
      </div>` : `
      <h2 class="display d3" style="margin:0 0 12px">Terms, in plain words</h2>
      <div class="legal-copy">
        <p><b>Payment.</b> Fares are cash. You see the price before you request, and it doesn’t change.</p>
        <p><b>What you can send.</b> No money, weapons, drugs, animals or anything illegal. Riders may refuse a parcel that looks unsafe.</p>
        <p><b>Handover.</b> The receiver gives the rider a 4-digit code. Without it the parcel isn’t handed over.</p>
        <p><b>Cancelling.</b> Free until the rider has your parcel.</p>
        <p><b>Problems.</b> Call support. We look into every lost or damaged parcel.</p>
      </div>`;
  const s = sheet(host, `${body}<button class="btn block" style="margin-top:18px" id="ok">Got it</button>`);
  s.el.querySelector('#ok').onclick = () => s.close();
}

/* Number entry for "Create account" and "Log in".
   opts: { kicker, title, lead, hint, role, mode: 'signup'|'login', withName, nameLabel, consent, chips,
           precheck?(el, nav, {phone, name}) -> bool, next(nav, {phone, name}, sent) } */
export function phoneScreen(opts) {
  return {
    cls: 'authx',
    render: (p = {}) => `
      <div class="topbar">${back()}</div>
      <div class="auth enter">
        <div class="step-kicker">${icon(opts.mode === 'login' ? 'sign-in' : 'user-plus', { weight: 'fill', size: 16 })}${esc(opts.kicker)}</div>
        <h1 class="display d2">${esc(opts.title)}</h1>
        <p class="body lead">${esc(opts.lead)}</p>
        ${opts.withName ? `<label class="field"><span class="label">${esc(opts.nameLabel || 'Full name')}</span>
          <input class="input" id="nm" autocomplete="name" autocapitalize="words" placeholder="e.g. Amina Alhassan" value="${esc(p.name || '')}"></label><div style="height:14px"></div>` : ''}
        <label class="field"><span class="label">Mobile number</span>
          <div class="input-group" id="grp"><span class="prefix"><span class="flag" aria-hidden="true"></span>+233</span><input class="input" id="ph" inputmode="tel" autocomplete="tel-national" placeholder="024 412 3456" maxlength="13" aria-describedby="hint" value="${esc(phoneFmt(p.phone || ''))}"></div>
          <div class="hint" id="hint">${esc(opts.hint || 'MTN, Telecel or AirtelTigo.')}</div></label>
        ${opts.chips ? `<div class="demo-chips"><span class="small faint">Test accounts</span>${opts.chips.map((c) => `<button class="pill sm" data-demo="${c.phone}">${esc(c.label)}</button>`).join('')}</div>` : ''}
        <div class="grow"></div>
        <div class="auth-foot">
          ${opts.consent ? `<label class="consent-row"><input type="checkbox" id="agree"><span class="box">${icon('check', { weight: 'bold', size: 14 })}</span>
            <span>I agree to the <button type="button" class="link" data-legal="terms">Terms</button> and <button type="button" class="link" data-legal="privacy">Privacy notice</button>.</span></label>` : ''}
          <button class="btn block" id="go" disabled>Send code</button>
          ${opts.switchText ? `<p class="switch">${esc(opts.switchText)} <button class="link" id="switch">${esc(opts.switchLink)}</button></p>` : ''}
        </div>
      </div>`,
    mount(el, p = {}, nav) {
      el.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => nav.pop()));
      el.querySelectorAll('[data-legal]').forEach((b) => (b.onclick = (e) => { e.preventDefault(); termsSheet(el, b.dataset.legal); }));
      const ph = el.querySelector('#ph'), go = el.querySelector('#go'), hint = el.querySelector('#hint'), grp = el.querySelector('#grp');
      const nm = el.querySelector('#nm'), agree = el.querySelector('#agree');
      const check = () => {
        const d = digitsOf(ph.value); ph.value = phoneFmt(d);
        const full = d.length === 10, ok = api.validPhone(d);
        const nameOk = !nm || nm.value.trim().split(/\s+/).filter((w) => w.length > 1).length >= 2;
        go.disabled = !(ok && nameOk && (!agree || agree.checked));
        grp.classList.toggle('bad', full && !ok);
        hint.textContent = full && !ok ? 'Ghana mobile numbers start with 02 or 05.' : (opts.hint || 'MTN, Telecel or AirtelTigo.');
        hint.classList.toggle('bad', full && !ok);
      };
      ph.oninput = check; if (nm) nm.oninput = check; if (agree) agree.onchange = check;
      check();
      el.querySelectorAll('[data-demo]').forEach((b) => (b.onclick = () => { ph.value = b.dataset.demo; check(); haptic(4); }));
      const sw = el.querySelector('#switch'); if (sw) sw.onclick = () => opts.onSwitch(nav, { phone: digitsOf(ph.value), name: nm ? nm.value : '' });
      setTimeout(() => (nm && !nm.value ? nm : ph).focus({ preventScroll: true }), 450);
      const submit = () => busy(go, async () => {
        const who = { phone: digitsOf(ph.value), name: nm ? nm.value.trim().replace(/\s+/g, ' ') : '' };
        if (opts.precheck && !(await opts.precheck(el, nav, who))) return;
        try { const sent = await api.sendCode(who.phone); opts.next(nav, who, sent); }
        catch (e) {
          if (e.code === 'wait') { opts.next(nav, who, null); return; }   // a code is already on its way: go and enter it
          toast(e.message, { icon: 'warning', tone: 'laterite', ms: 4200 });
        }
      });
      go.onclick = submit; ph.onkeydown = (e) => { if (e.key === 'Enter' && !go.disabled) submit(); };
    },
  };
}

/* One-time code. opts: { role, mode, verify?(phone, code, params), done(nav, result, params) } */
export function codeScreen(opts) {
  return {
    cls: 'authx',
    render: ({ phone, sent, title }) => `
      <div class="topbar">${back()}</div>
      <div class="auth enter">
        <div class="step-kicker">${icon('chat-circle-dots', { weight: 'fill', size: 16 })}Check your messages</div>
        <h1 class="display d2">${esc(title || 'Enter the 4-digit code')}</h1>
        <p class="body lead">We sent it by SMS to <b class="ink">${esc(phoneFmt(phone))}</b>. <button class="link" data-back>Change</button></p>
        ${sent && sent.demoCode ? `<div class="demo-note">${icon('flask', { weight: 'fill', size: 18 })}<span>Test build: no SMS is sent. Your code is <b>${esc(sent.demoCode)}</b></span></div>` : ''}
        <div id="pad" style="margin-top:22px"></div>
        <div class="resend" id="resend"></div>
      </div>`,
    mount(el, params, nav) {
      const { phone, sent } = params;
      el.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => nav.pop()));
      const rs = el.querySelector('#resend');
      let resendAt = sent ? sent.resendAt : Date.now() + api.OTP.resendMs, timer;
      const paintResend = () => {
        const left = Math.ceil((resendAt - Date.now()) / 1000);
        if (left > 0) rs.innerHTML = `<span class="small faint">Didn’t get it? You can ask again in <b class="num">0:${String(left).padStart(2, '0')}</b></span>`;
        else {
          clearInterval(timer);
          rs.innerHTML = `<div class="small faint" style="margin-bottom:10px">Didn’t get it?</div>
            <div class="pills" style="justify-content:center"><button class="pill sm" id="again">${icon('arrow-clockwise', { weight: 'bold', size: 14 })}Send again</button>
            <button class="pill sm" id="call">${icon('phone', { weight: 'bold', size: 14 })}Call me with it</button></div>`;
          rs.querySelector('#again').onclick = async () => {
            try {
              const s2 = await api.sendCode(phone); resendAt = s2.resendAt; start(); c.clear();
              const note = el.querySelector('.demo-note b'); if (note) note.textContent = s2.demoCode;
              else if (s2.demoCode) el.querySelector('#pad').insertAdjacentHTML('beforebegin', `<div class="demo-note">${icon('flask', { weight: 'fill', size: 18 })}<span>Test build: no SMS is sent. Your code is <b>${esc(s2.demoCode)}</b></span></div>`);
              toast('New code sent', { icon: 'chat-circle-dots', tone: 'leaf' });
            } catch (e) { toast(e.message, { icon: 'warning', tone: 'laterite' }); }
          };
          rs.querySelector('#call').onclick = () => toast('Voice codes come with the live SMS service.', { icon: 'phone', tone: 'indigo' });
        }
      };
      const start = () => { clearInterval(timer); paintResend(); timer = setInterval(paintResend, 1000); };
      start();
      const c = codeEntry(el.querySelector('#pad'), {
        onComplete: async (v) => {
          try {
            const r = await (opts.verify ? opts.verify(phone, v, params) : api.verifyCode(phone, v, opts.role, { mode: params.mode || opts.mode, name: params.name || '' }));
            setTimeout(() => opts.done(nav, r, params), 380);
            return true;
          } catch (e) {
            toast(e.message, { icon: 'warning', tone: 'laterite', ms: 4200 });
            if (['too_many', 'code_expired'].includes(e.code)) { resendAt = 0; start(); }
            return false;
          }
        },
      });
      return () => { clearInterval(timer); c.destroy(); };
    },
  };
}
