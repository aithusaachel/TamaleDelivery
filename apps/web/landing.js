/* Landing page motion.
   The page glides on Lenis, and every moving part is tied to scroll position, so it moves with
   the reader instead of playing at them:
   - hero: the saffron field tucks in at the edges, the headline shrinks away, two phones rise through it
   - statement: words light up as you read
   - how it works: pinned; five cards travel sideways along a gentle arc
   - riders: pinned; job cards, earnings and pills fly up past a giant heading
   - headings rise out of a mask word by word; the footer parcel pops up */
import { mascot, lookAt } from '/design/mascot.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (p, a, b) => clamp((p - a) / (b - a));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 901px)');

/* mascots */
$$('[data-mascot]').forEach((el) => (el.innerHTML = mascot({ mood: el.dataset.mascot, size: Number(el.dataset.size) || 64 })));
const heroIcon = $('.hero-icon');
if (heroIcon && !calm) addEventListener('pointermove', (e) => {
  const r = heroIcon.getBoundingClientRect();
  lookAt(heroIcon, (e.clientX - r.left - r.width / 2) / 60, (e.clientY - r.top - r.height / 2) / 60);
}, { passive: true });

/* intro */
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('ready')));
setTimeout(() => $('.h1')?.classList.add('in'), calm ? 0 : 650);

/* smooth scroll */
let lenis = null;
if (!calm && window.Lenis) {
  lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.95, anchors: { offset: 0 } });
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
}

/* the changing word in the hero */
const words = ['lunch', 'documents', 'cloth', 'phone', 'groceries', 'cake', 'keys'];
const swap = $('.swap-in');
let wi = 0;
if (swap && !calm) setInterval(() => {
  if (document.hidden) return;
  swap.classList.add('out');
  setTimeout(() => {
    wi = (wi + 1) % words.length;
    swap.textContent = words[wi];
    swap.classList.remove('out'); swap.classList.add('pre');
    void swap.offsetWidth;
    swap.classList.remove('pre');
  }, 420);
}, 2200);

/* headings: each word rises out of its own mask */
$$('.h2, .mega, .h1').forEach((h) => {
  const lines = h.innerHTML.split(/<br\s*\/?>/i);
  let n = 0;
  h.innerHTML = lines.map((line) => line.trim().split(/\s+/).map((w) => `<span class="m"><span style="--i:${n++}">${w}</span></span>`).join(' ')).join('<br>');
  h.classList.add('masked');
  if (h.classList.contains('h1')) {
    let k = 0;
    $$('.m > span', h).forEach((w) => { w.innerHTML = [...w.textContent].map((ch) => `<span class="c" style="--i:${k++}">${ch}</span>`).join(''); });
  }
});

/* text that rolls up on hover: nav links and buttons */
$$('.nav-links a, .btn').forEach((a) => {
  if (a.children.length) return;
  const t = a.textContent.trim();
  a.innerHTML = `<span class="roll"><span data-t="${t}">${t}</span></span>`;
});

/* nav: a pill glides to the link you point at; the bar steps aside while you read and returns when you scroll up */
const nav = $('.nav'), ind = $('.nav-ind');
$$('.nav-links a').forEach((a) => a.addEventListener('pointerenter', () => {
  ind.style.width = `${a.offsetWidth}px`; ind.style.transform = `translateX(${a.offsetLeft}px)`; ind.style.opacity = '1';
}));
$('.nav-links')?.addEventListener('pointerleave', () => { ind.style.opacity = '0'; });
setTimeout(() => document.documentElement.classList.add('settled'), 2400);
let lastY = 0;
const navSections = $$('[data-nav]');
const navLinks = $$('.nav-links a');
const navDots = $$('.nav-dots i');
const cta = $('.nav-cta');
const CTA = { customer: ['Send a parcel', '/customer/'], rider: ['Apply to ride', '/rider/'] };
let ctaKind = 'customer';
function setCta(kind) {
  if (kind === ctaKind) return;
  ctaKind = kind;
  const [label, href] = CTA[kind];
  cta.href = href;
  const inner = cta.querySelector('.roll > span');
  inner.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-60%)', opacity: 0 }], { duration: 180, easing: 'ease-in' }).onfinish = () => {
    inner.textContent = label; inner.dataset.t = label;
    inner.animate([{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  };
  nav.dataset.cta = kind;
}
function navOnScroll(y) {
  nav.classList.toggle('lifted', y > 30);
  const probe = 70;
  const sec = navSections.find((s) => { const r = s.getBoundingClientRect(); return r.top <= probe && r.bottom > probe; });
  const state = sec ? sec.dataset.nav : 'links';
  if (nav.dataset.state !== state) nav.dataset.state = state;
  navLinks.forEach((a) => a.classList.toggle('on', !!sec && a.getAttribute('href') === '#' + sec.id));
  setCta(sec && sec.dataset.cta === 'rider' ? 'rider' : 'customer');
}

/* hero floats follow the pointer, each at its own depth */
const floats = $$('.fl');
let mx = 0, my = 0, tmx = 0, tmy = 0;
if (!calm) addEventListener('pointermove', (e) => { tmx = e.clientX / innerWidth - 0.5; tmy = e.clientY / innerHeight - 0.5; }, { passive: true });
let heroP = 0;
(function drift() {
  mx += (tmx - mx) * 0.07; my += (tmy - my) * 0.07;
  if (wide.matches) floats.forEach((f) => {
    const d = Number(f.dataset.depth) || 1;
    f.style.translate = `${mx * d * 34}px ${my * d * 26 - heroP * d * innerHeight * 0.55}px`;
  });
  requestAnimationFrame(drift);
})();
const style = document.createElement('style');
style.textContent = `
.masked .m { display: inline-block; overflow: hidden; vertical-align: top; padding: 0 .04em .12em; margin: 0 -.04em -.12em; }
.masked .m > span { display: inline-block; transform: translateY(105%) rotate(4deg); transform-origin: 0 100%; transition: transform 1.1s cubic-bezier(.16,1,.3,1); transition-delay: calc(var(--i) * 55ms); }
.masked.in .m > span { transform: none; }
@media (prefers-reduced-motion: reduce) { .masked .m > span { transform: none; transition: none; } }`;
document.head.appendChild(style);

/* statement words */
const read = $('[data-read]');
const ws = [];
if (read) {
  read.innerHTML = read.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');
  ws.push(...read.querySelectorAll('.w'));
}

/* one-time reveals */
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -12% 0px' });
$$('.areas li').forEach((li, i) => li.style.setProperty('--i', i));
$$('.up, .masked:not(.h1), .foot, .areas').forEach((el) => io.observe(el));

/* live apps load when the reader gets close */
const tryIO = new IntersectionObserver((es) => {
  if (!es.some((e) => e.isIntersecting)) return;
  if (matchMedia('(max-width: 900px), (hover: none)').matches) { tryIO.disconnect(); return; }
  $$('iframe[data-src]').forEach((f) => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
  tryIO.disconnect();
}, { rootMargin: '600px 0px' });
const tryEl = $('.try'); if (tryEl) tryIO.observe(tryEl);

/* ------------------------------------------------------------------ scroll-linked scenes */
const hero = $('.hero'), heroCopy = $('.hero-copy'), heroPhones = $('.hero-phones');
const phoneEls = heroPhones ? $$('.device', heroPhones) : [];
const how = $('.how'), cardsRow = $('.how .cards'), cardEls = $$('.how .card'), dots = $$('.dots i');
const mapTile = $('.tile-map');
const riders = $('.riders'), mega = $('.riders .mega'), ridersCopy = $('.riders-copy');
const flyers = $$('.fly .f');
const FLY = [ // speed, sideways drift, start rotation, end rotation
  [1.00, -30, -8, 4], [1.30, 40, 10, -6], [0.78, 20, -4, 6], [1.45, -50, 6, -4], [0.66, 30, -10, 2], [1.12, -20, 8, -8],
];

/* how far through a pinned section we are: 0 when it reaches the top, 1 when it is about to leave */
const pinned = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };

function reset() {
  [heroCopy, heroPhones, cardsRow, mega, ridersCopy, ...phoneEls, ...cardEls, ...flyers].forEach((el) => el && (el.style.cssText = el.style.cssText.replace(/(transform|opacity)[^;]*;?/g, '')));
  hero?.style.removeProperty('--inset'); hero?.style.removeProperty('--rt');
  mapTile?.style.setProperty('--draw', '0');
}

function frame() {
  const vh = innerHeight, vw = innerWidth;
  navOnScroll(scrollY);

  if (read) {
    const r = read.getBoundingClientRect();
    const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.3));
    const lit = Math.round(p * ws.length);
    ws.forEach((w, i) => w.classList.toggle('on', i < lit));
  }

  if (!wide.matches) return;

  /* dark panels open from narrow to full width as they come up */
  [riders, $('.faq')].forEach((el) => {
    if (!el) return;
    const t = easeOut(clamp(1 - el.getBoundingClientRect().top / vh));
    el.style.setProperty('--cx', `${(1 - t) * vw * 0.07}px`);
    el.style.setProperty('--cr', `${44 + (1 - t) * 60}px`);
  });

  /* live phones drift at two speeds */
  $$('.live .device').forEach((d, i) => {
    const r = d.getBoundingClientRect();
    const c = (r.top + r.height / 2 - vh / 2) / vh;
    d.style.transform = `translateY(${c * (i ? -70 : 40)}px) rotate(${c * (i ? 3 : -3)}deg)`;
  });

  /* hero */
  if (hero && hero.getBoundingClientRect().bottom > 0) {
    const p = pinned(hero);
    heroP = p;
    floats.forEach((f) => f.style.setProperty('--fo', String(1 - range(p, 0.2, 0.5))));
    const tuck = easeOut(range(p, 0, 0.18));
    hero.style.setProperty('--inset', `${tuck * 12}px`);
    hero.style.setProperty('--rt', `${tuck * 44}px`);
    const out = easeInOut(range(p, 0.04, 0.42));
    heroCopy.style.transform = `translateY(${-out * 90}px) scale(${1 - out * 0.12})`;
    heroCopy.style.opacity = String(1 - range(p, 0.12, 0.42));
    const phonesH = heroPhones.offsetHeight;
    const rise = easeInOut(p);
    const copyBottom = heroCopy.offsetTop + heroCopy.offsetHeight + 56;
    const peek = clamp(vh - copyBottom, 110, vh * 0.36);
    heroPhones.style.transform = `translateY(${-peek - rise * (phonesH + vh * 0.1)}px)`;
    if (phoneEls[0]) phoneEls[0].style.transform = `translateX(${-rise * 150}px) rotate(${-rise * 7}deg)`;
    if (phoneEls[1]) phoneEls[1].style.transform = `translateX(${170 - rise * 20}px) rotate(${8 - rise * 2}deg)`;
  }

  /* how it works */
  if (how) {
    const r = how.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) {
      const p = pinned(how);
      const travel = cardsRow.scrollWidth - vw;
      const v = lenis ? clamp(lenis.velocity / 40, -1, 1) : 0;
      cardsRow.style.transform = `translate3d(${-easeInOut(p) * travel}px,0,0) skewX(${-v * 6}deg)`;
      cardEls.forEach((c) => {
        const cr = c.getBoundingClientRect();
        const d = (cr.left + cr.width / 2 - vw / 2) / vw;
        c.style.transform = `translateY(${d * d * 140}px) rotate(${d * 7}deg)`;
        c.style.opacity = String(clamp(1.25 - Math.abs(d) * 0.9, 0.35, 1));
        c.style.filter = `blur(${clamp(Math.abs(d) - 0.28, 0, 1) * 7}px)`;
        c.classList.toggle('act', Math.abs(d) < 0.3);
      });
      const active = Math.round(p * (dots.length - 1));
      dots.forEach((d, i) => d.classList.toggle('on', i === active));
      navDots.forEach((d, i) => d.classList.toggle('on', i === active));
      if (mapTile) {
        const mr = mapTile.getBoundingClientRect();
        const t = clamp((vw * 0.95 - mr.left) / (vw * 0.5));
        mapTile.style.setProperty('--draw', String(360 * (1 - easeOut(t))));
      }
    }
  }

  /* riders */
  if (riders) {
    const r = riders.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) {
      const p = pinned(riders);
      const enter = easeOut(clamp(1 - r.top / vh));
      mega.style.transform = `scale(${0.82 + enter * 0.18 - range(p, 0.75, 1) * 0.06})`;
      ridersCopy.style.opacity = String(1 - range(p, 0.82, 1) * 0.6);
      flyers.forEach((f, i) => {
        const [speed, drift, r0, r1] = FLY[i % FLY.length];
        const q = clamp(p * speed * 1.15 - i * 0.03, 0, 1.4);
        const y = -q * (vh + f.offsetHeight + 120);
        f.style.transform = `translate3d(${drift * q}px, ${y}px, 0) rotate(${r0 + (r1 - r0) * q}deg)`;
      });
    }
  }
}

let ticking = false;
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; frame(); }); } };
if (lenis) lenis.on('scroll', onScroll); else addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
wide.addEventListener('change', () => { reset(); onScroll(); });
frame();


/* ------------------------------------------------------------------ cursor */
if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const cur = document.createElement('div'); cur.className = 'cur'; document.body.appendChild(cur);
  document.documentElement.classList.add('has-cur');
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y, w = 12, h = 12, cw = 12, ch = 12, r = 99, target = null;
  addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY; cur.classList.add('on');
    const t = e.target.closest?.('[data-cursor]');
    target = t || null;
    cur.classList.toggle('stick', !!target);
    const dark = e.target.closest?.('.dark, .tile-rider, .fl4');
    cur.classList.toggle('light', !!dark);
  }, { passive: true });
  document.addEventListener('mouseleave', () => cur.classList.remove('on'));
  addEventListener('blur', () => cur.classList.remove('on'));
  (function loop() {
    let tx = x, ty = y, tw = 12, th = 12, tr = 99;
    if (target && target.isConnected) {
      const b = target.getBoundingClientRect();
      const pad = 6;
      tw = b.width + pad * 2; th = b.height + pad * 2;
      tx = b.left + b.width / 2 + (x - (b.left + b.width / 2)) * 0.12;
      ty = b.top + b.height / 2 + (y - (b.top + b.height / 2)) * 0.12;
      tr = Math.min(parseFloat(getComputedStyle(target).borderRadius) || 12, th / 2) + pad;
      target.style.translate = `${(x - (b.left + b.width / 2)) * 0.1}px ${(y - (b.top + b.height / 2)) * 0.1}px`;
    }
    $$('[data-cursor]').forEach((el) => { if (el !== target && el.style.translate) el.style.translate = ''; });
    const k = target ? 0.22 : 0.28;
    cx += (tx - cx) * k; cy += (ty - cy) * k; cw += (tw - cw) * 0.2; ch += (th - ch) * 0.2; r += (tr - r) * 0.2;
    cur.style.width = cw + 'px'; cur.style.height = ch + 'px'; cur.style.borderRadius = r + 'px';
    cur.style.transform = `translate3d(${cx - cw / 2}px, ${cy - ch / 2}px, 0)`;
    requestAnimationFrame(loop);
  })();
}
