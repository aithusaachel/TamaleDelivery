/* Photos for documents and the selfie: live camera with a guide (card or face), or upload from files.
   Every photo is shrunk to ~1100px JPEG before it is stored. In Flutter: camera + image_picker. */
import { icon, esc, sheet, toast, haptic } from './ui.js';

export async function compress(src, { max = 1100, quality = 0.74 } = {}) {
  const img = src instanceof HTMLCanvasElement ? src : await new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = typeof src === 'string' ? src : URL.createObjectURL(src);
  });
  const w = img.width || img.videoWidth, h = img.height || img.videoHeight, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

export function pickFile({ capture } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; if (capture) inp.capture = capture;
    inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return resolve(null); try { resolve(await compress(f)); } catch { toast('That file isn’t a photo we can read.', { icon: 'warning', tone: 'laterite' }); resolve(null); } };
    inp.addEventListener('cancel', () => resolve(null));
    inp.click();
  });
}

/* camera sheet. guide: 'card' (landscape frame) | 'face' (oval) | 'wide' (vehicle) */
export function cameraSheet(host, { title = 'Take a photo', tip = '', guide = 'card', facing = 'environment' } = {}) {
  return new Promise((resolve) => {
    let stream = null, done = false, mode = facing;
    const s = sheet(host, `
      <div class="cam">
        <div class="cam-head"><h2 class="title" style="margin:0">${esc(title)}</h2>${tip ? `<p class="small" style="margin:4px 0 0">${esc(tip)}</p>` : ''}</div>
        <div class="cam-view ${guide}"><video playsinline muted autoplay></video><div class="cam-guide"></div><div class="cam-msg small">Starting camera…</div></div>
        <div class="cam-bar">
          <button class="iconbtn flat" id="file" aria-label="Upload from files">${icon('image', { weight: 'bold', size: 22 })}</button>
          <button class="shutter" id="snap" aria-label="Take photo" disabled><span></span></button>
          <button class="iconbtn flat" id="flip" aria-label="Switch camera">${icon('camera-rotate', { weight: 'bold', size: 22 })}</button>
        </div>
      </div>`, { onClose: () => finish(null) });
    const video = s.el.querySelector('video'), msg = s.el.querySelector('.cam-msg'), snap = s.el.querySelector('#snap');
    const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
    const finish = (v) => { if (done) return; done = true; stop(); resolve(v); };
    const start = async () => {
      stop(); snap.disabled = true; msg.hidden = false; msg.textContent = 'Starting camera…';
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false });
        video.srcObject = stream; await video.play(); msg.hidden = true; snap.disabled = false;
        video.classList.toggle('mirror', mode === 'user');
      } catch {
        msg.innerHTML = `${icon('camera-slash', { weight: 'bold', size: 26 })}<span>No camera available. Upload a photo instead.</span>`;
      }
    };
    s.el.querySelector('#flip').onclick = () => { mode = mode === 'user' ? 'environment' : 'user'; start(); };
    s.el.querySelector('#file').onclick = async () => { const v = await pickFile(); if (v) { finish(v); s.close(); } };
    snap.onclick = async () => {
      haptic(12);
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      const g = c.getContext('2d'); if (mode === 'user') { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(video, 0, 0);
      s.el.querySelector('.cam-view').classList.add('flash');
      const v = await compress(c); finish(v); setTimeout(() => s.close(), 160);
    };
    start();
  });
}

/* a tile that holds one document photo. value is a dataURL (or null). */
export function photoField(host, { label, hint = '', value = null, guide = 'card', facing = 'environment', sheetTitle, tip, onChange, required = true }) {
  let v = value;
  const draw = () => {
    host.innerHTML = v
      ? `<div class="docphoto has"><img src="${v}" alt="${esc(label)}"><span class="ok">${icon('check', { weight: 'bold', size: 14 })}</span>
          <div class="meta"><b>${esc(label)}</b><button class="link" type="button">Retake</button></div></div>`
      : `<button type="button" class="docphoto"><span class="ic">${icon(guide === 'face' ? 'user-focus' : guide === 'wide' ? 'motorcycle' : 'identification-card', { weight: 'duotone', size: 30 })}</span>
          <b>${esc(label)}${required ? '' : ' <span class="faint">(optional)</span>'}</b>${hint ? `<small>${esc(hint)}</small>` : ''}<span class="add">${icon('camera', { weight: 'bold', size: 16 })}Add photo</span></button>`;
    host.querySelector('button').onclick = async () => {
      const r = await cameraSheet(host.closest('.screen'), { title: sheetTitle || label, tip, guide, facing });
      if (r) { v = r; draw(); haptic([8, 30, 8]); onChange && onChange(v); }
    };
  };
  draw();
  return { get value() { return v; } };
}
