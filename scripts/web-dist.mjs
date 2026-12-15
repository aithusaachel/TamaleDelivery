/* Packs the web platforms into one static folder with the same URL layout as scripts/web-serve.mjs.
   Usage: node scripts/web-dist.mjs <outDir> */
import { cpSync, rmSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2]; if (!out) throw new Error('give an output folder');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const MOUNTS = [['customer', 'apps/web-customer'], ['rider', 'apps/web-rider'], ['design', 'packages/design'], ['core', 'packages/core'], ['map', 'packages/map/web'], ['', 'apps/web']];
for (const [to, from] of MOUNTS) if (existsSync(join(ROOT, from))) cpSync(join(ROOT, from), join(out, to), { recursive: true, filter: (p) => !/node_modules|\.range$/.test(p) });
writeFileSync(join(out, 'vercel.json'), JSON.stringify({
  cleanUrls: false, trailingSlash: true,
  headers: [
    { source: '/map/tiles/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] },
    { source: '/(.*)\.(woff2|pbf)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
  ],
}, null, 2));
console.log('packed into', out);
