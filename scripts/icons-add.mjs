/* Adds Phosphor icons to packages/design/icons.js.  node scripts/icons-add.mjs name1 name2 ... [--weights regular,bold,fill,duotone] */
import fs from 'node:fs';
const file = new URL('../packages/design/icons.js', import.meta.url);
const args = process.argv.slice(2);
const wi = args.indexOf('--weights');
const weights = wi >= 0 ? args.splice(wi, 2)[1].split(',') : ['regular', 'bold', 'fill', 'duotone'];
const src = fs.readFileSync(file, 'utf8');
const m = src.match(/export const ICONS = (\{.*?\});\n/s);
const ICONS = JSON.parse(m[1]);
const V = '2.1.1';
for (const name of args) {
  for (const w of weights) {
    const f = w === 'regular' ? name : `${name}-${w}`;
    const r = await fetch(`https://unpkg.com/@phosphor-icons/core@${V}/assets/${w}/${f}.svg`);
    if (!r.ok) { console.log('missing', w, name); continue; }
    const svg = await r.text();
    const body = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect width="256" height="256" fill="none"\/>/, '').trim();
    (ICONS[name] ||= {})[w] = body;
  }
}
fs.writeFileSync(file, src.replace(m[0], `export const ICONS = ${JSON.stringify(ICONS)};\n`));
console.log(Object.keys(ICONS).length, 'icons');
