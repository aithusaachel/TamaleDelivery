/* Copies the shared map and fonts into the admin's public folder (run before dev and build). */
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const pub = path.join(root, 'apps/admin/public');
const copy = (from, to) => {
  const src = path.join(root, from), dst = path.join(pub, to);
  if (!fs.existsSync(src)) { console.warn('missing', from); return; }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
};
copy('packages/map/web/tiles/tamale.pmtiles', 'map/tamale.pmtiles');
copy('packages/map/web/fonts', 'map/fonts');
copy('packages/map/web/style.js', 'map/style.js');
copy('packages/map/web/data/places.json', 'map/places.json');
copy('packages/map/web/vendor/pmtiles.js', 'map/pmtiles.js');
for (const f of ['Fraunces.woff2', 'Fraunces-ext.woff2', 'Inter.woff2', 'Inter-ext.woff2', 'JetBrainsMono.woff2']) copy(`packages/design/fonts/${f}`, `fonts/${f}`);
console.log('admin assets copied');
