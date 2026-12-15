/* The parcel. Hand-built SVG character with moods:
   idle (breathes, blinks, glances), search (eyes dart), happy (^ ^ and a hop), sleep (closed + zz), worry (brows).
   mascot({ mood, size }) -> markup; setMood(el, mood) to change live. */

const SAFFRON = '#FFB21C', SAFFRON_DARK = '#E89A06', LID = '#FFC54A', INK = '#14130F', INDIGO = '#2620B5';

export function mascot({ mood = 'idle', size = 120, cls = '' } = {}) {
  return `<span class="parcel ${cls}" data-mood="${mood}" style="--s:${size}px">
<svg viewBox="0 0 140 150" width="${size}" height="${size * 150 / 140}" aria-hidden="true">
  <ellipse class="p-shadow" cx="70" cy="140" rx="40" ry="6" fill="${INK}" opacity=".12"/>
  <g class="p-body">
    <!-- box: a slightly irregular rounded shape so it feels drawn, not generated -->
    <path d="M24 48 C24 40 29 36 37 35.5 L103 34 C111 34 116.5 38.5 116.5 46.5 L117.5 113 C117.5 121.5 112 126.5 103.5 126.8 L37.5 127.8 C29 128 23.5 123 23.5 114.5 Z" fill="${SAFFRON}"/>
    <path d="M23.8 104 C40 110 95 111 117.3 103 L117.5 113 C117.5 121.5 112 126.5 103.5 126.8 L37.5 127.8 C29 128 23.5 123 23.5 114.5 Z" fill="${SAFFRON_DARK}" opacity=".55"/>
    <!-- lid -->
    <path d="M21 44 C21 37.5 26 33 33 33 L107 31.5 C114 31.5 119 36 119 42.5 L119 50 C119 52.5 117 54 114.5 54 L25.5 55.5 C23 55.5 21 53.8 21 51.3 Z" fill="${LID}"/>
    <!-- fugu tape across the lid and down the front -->
    <g class="p-tape">
      <path d="M62 31.9 L78 31.6 L78.2 62 L70.3 58.5 L62.2 62.3 Z" fill="${INDIGO}"/>
      <path d="M65.3 32 V60.6" stroke="#fff" stroke-width="1.6" opacity=".9"/>
      <path d="M70 31.8 V58.4" stroke="#fff" stroke-width=".8" opacity=".55"/>
      <path d="M74.6 31.7 V60.4" stroke="#fff" stroke-width="1.6" opacity=".9"/>
    </g>
    <!-- face -->
    <g class="p-face">
      <ellipse class="p-cheek" cx="35" cy="96" rx="7" ry="4.2" fill="#E8552D" opacity=".28"/>
      <ellipse class="p-cheek" cx="105" cy="96" rx="7" ry="4.2" fill="#E8552D" opacity=".28"/>
      <g class="p-eyes">
        <g class="p-eye" transform="translate(46 82)">
          <g class="p-ball"><ellipse rx="12.5" ry="14.5" fill="#fff" stroke="${INK}" stroke-width="2.4"/>
          <g class="p-pupil"><circle r="6.2" cx="1.5" cy="2" fill="${INK}"/><circle r="2" cx="3.6" cy="-0.6" fill="#fff"/></g></g>
          <path class="p-closed" d="M-9 0 C-5 6 5 6 9 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
          <path class="p-happy" d="M-8 3 C-4 -5 4 -5 8 3" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
          <path class="p-brow" d="M-10 -21 L9 -17" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g class="p-eye" transform="translate(94 82)">
          <g class="p-ball"><ellipse rx="12.5" ry="14.5" fill="#fff" stroke="${INK}" stroke-width="2.4"/>
          <g class="p-pupil"><circle r="6.2" cx="1.5" cy="2" fill="${INK}"/><circle r="2" cx="3.6" cy="-0.6" fill="#fff"/></g></g>
          <path class="p-closed" d="M-9 0 C-5 6 5 6 9 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
          <path class="p-happy" d="M-8 3 C-4 -5 4 -5 8 3" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
          <path class="p-brow" d="M10 -21 L-9 -17" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
        </g>
      </g>
      <path class="p-mouth" d="M62 104 C66 109.5 74 109.5 78 104" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
      <path class="p-o" d="M70 101.5 a4.2 5 0 1 0 .01 0" fill="${INK}"/>
    </g>
  </g>
  <g class="p-z" fill="${INK}" font-family="Fraunces, serif" font-weight="800">
    <text x="112" y="30" font-size="16">z</text><text x="124" y="16" font-size="11">z</text>
  </g>
</svg></span>`;
}

export function setMood(root, mood) {
  const p = root.classList && root.classList.contains('parcel') ? root : root.querySelector('.parcel');
  if (p && p.dataset.mood !== mood) { p.dataset.mood = mood; if (mood === 'happy') { p.classList.remove('hop'); void p.offsetWidth; p.classList.add('hop'); } }
}

/* glance: pupils follow a point (e.g. the pointer) */
export function lookAt(root, dx, dy) {
  root.querySelectorAll('.p-pupil').forEach((g) => { g.style.transform = `translate(${Math.max(-4, Math.min(4, dx))}px, ${Math.max(-4, Math.min(4, dy))}px)`; });
}

/* styles injected once */
const css = `
.parcel { display: inline-block; line-height: 0; }
.parcel svg { overflow: visible; }
.parcel .p-body { transform-origin: 70px 128px; animation: p-breathe 3.6s ease-in-out infinite; }
.parcel .p-shadow { transform-origin: 70px 140px; animation: p-shadow 3.6s ease-in-out infinite; }
.parcel .p-ball { transform-box: fill-box; transform-origin: center; animation: p-blink 5.2s infinite; }
.parcel .p-eye:nth-child(2) .p-ball { animation-delay: 0.04s; }
.parcel .p-pupil { transition: transform .35s cubic-bezier(.34,1.56,.64,1); animation: p-glance 9s ease-in-out infinite; }
.parcel .p-happy, .parcel .p-closed, .parcel .p-brow, .parcel .p-o, .parcel .p-z { opacity: 0; }
.parcel .p-happy { transition: opacity .2s; }

.parcel[data-mood="search"] .p-pupil { animation: p-search 1.8s ease-in-out infinite; }
.parcel[data-mood="search"] .p-body { animation: p-lean 1.8s ease-in-out infinite; }

.parcel[data-mood="happy"] .p-ball { opacity: 0; animation: none; }
.parcel[data-mood="happy"] .p-happy { opacity: 1; }
.parcel[data-mood="happy"] .p-mouth { d: path("M60 102 C64 112 76 112 80 102"); }
.parcel[data-mood="happy"] .p-cheek { opacity: .5; }
.parcel.hop .p-body { animation: p-hop .7s cubic-bezier(.34,1.56,.64,1), p-breathe 3.6s ease-in-out .7s infinite; }

.parcel[data-mood="sleep"] .p-ball { opacity: 0; animation: none; }
.parcel[data-mood="sleep"] .p-closed { opacity: 1; }
.parcel[data-mood="sleep"] .p-mouth { opacity: 0; }
.parcel[data-mood="sleep"] .p-o { opacity: 1; transform-origin: 70px 104px; transform: scale(.7); }
.parcel[data-mood="sleep"] .p-z { opacity: 1; animation: p-z 2.4s ease-in-out infinite; }
.parcel[data-mood="sleep"] .p-body { animation-duration: 5s; }

.parcel[data-mood="worry"] .p-brow { opacity: 1; }
.parcel[data-mood="worry"] .p-mouth { d: path("M62 107 C66 102 74 102 78 107"); }
.parcel[data-mood="worry"] .p-pupil { animation: none; transform: translate(0, 3px); }

@keyframes p-breathe { 0%,100% { transform: scale(1,1); } 50% { transform: scale(1.015,.975); } }
@keyframes p-shadow { 0%,100% { transform: scale(1); } 50% { transform: scale(1.04); } }
@keyframes p-blink { 0%, 46%, 50%, 100% { transform: scaleY(1); } 48% { transform: scaleY(0.08); } }
@keyframes p-glance { 0%, 30% { transform: none; } 34%, 52% { transform: translate(-3px, 1px); } 56%, 76% { transform: translate(3px, -1px); } 80%, 100% { transform: none; } }
@keyframes p-search { 0%, 100% { transform: translate(-4px, 0); } 25% { transform: translate(-4px, -2px); } 50% { transform: translate(4px, 0); } 75% { transform: translate(4px, -2px); } }
@keyframes p-lean { 0%, 100% { transform: rotate(-3deg); } 50% { transform: rotate(3deg); } }
@keyframes p-hop { 0% { transform: none; } 30% { transform: translateY(-18px) scale(.96, 1.06); } 60% { transform: translateY(0) scale(1.08, .92); } 100% { transform: none; } }
@keyframes p-z { 0% { transform: translate(0, 4px); opacity: 0; } 40% { opacity: 1; } 100% { transform: translate(6px, -8px); opacity: 0; } }
`;
if (!document.getElementById('parcel-css')) { const s = document.createElement('style'); s.id = 'parcel-css'; s.textContent = css; document.head.append(s); }
