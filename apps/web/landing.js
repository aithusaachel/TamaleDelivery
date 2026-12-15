/* Landing page: four quiet behaviours and nothing else.
   1 the parcel mascot, 2 the word that changes in the hero, 3 the statement lighting up as you read,
   4 gentle reveals, plus the hero phone drifting up and the live apps loading only when near. */
import { mascot, lookAt } from '/design/mascot.js';

const $$ = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 1 · mascots */
$$('[data-mascot]').forEach((el) => (el.innerHTML = mascot({ mood: el.dataset.mascot, size: Number(el.dataset.size) || 64 })));
const heroIcon = document.querySelector('.hero-icon');
if (heroIcon && !calm) addEventListener('pointermove', (e) => {
  const r = heroIcon.getBoundingClientRect();
  lookAt(heroIcon, (e.clientX - r.left - r.width / 2) / 60, (e.clientY - r.top - r.height / 2) / 60);
}, { passive: true });

/* 2 · the changing word */
const words = ['lunch', 'documents', 'cloth', 'phone', 'groceries', 'cake', 'keys'];
const swap = document.querySelector('.swap-in');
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

/* 3 · statement: split into words */
const read = document.querySelector('[data-read]');
const ws = [];
if (read) {
  read.innerHTML = read.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');
  ws.push(...read.querySelectorAll('.w'));
}

/* 4 · reveals */
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
$$('.up').forEach((el) => io.observe(el));

/* live apps load when the reader gets close */
const tryIO = new IntersectionObserver((es) => {
  if (!es.some((e) => e.isIntersecting)) return;
  $$('iframe[data-src]').forEach((f) => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
  tryIO.disconnect();
}, { rootMargin: '500px 0px' });
const tryEl = document.querySelector('.try'); if (tryEl) tryIO.observe(tryEl);

/* scroll: hero phone drifts up, statement lights word by word */
const phone = document.querySelector('.hero-phone');
let ticking = false;
function onScroll() {
  ticking = false;
  const y = scrollY, vh = innerHeight;
  if (phone && !calm && y < vh * 1.2) phone.style.transform = `translateY(${-y * 0.12}px)`;
  if (read) {
    const r = read.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height + vh * 0.25)));
    const lit = calm ? ws.length : Math.round(p * ws.length);
    ws.forEach((w, i) => w.classList.toggle('on', i < lit));
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
