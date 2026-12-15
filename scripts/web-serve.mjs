// Dev server for the web platforms. Usage: node scripts/web-serve.mjs [port]
//   /            side-by-side test bench (customer + rider phones)
//   /customer/   customer web app      -> apps/web-customer
//   /rider/      rider web app         -> apps/web-rider
//   /design/     shared design system  -> packages/design
//   /core/       shared logic          -> packages/core
//   /map/        Tamale map + tiles    -> packages/map/web
import { createServer } from 'node:http';
import { createReadStream, statSync, existsSync } from 'node:fs';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 5180);
const MOUNTS = [
  ['/customer/', 'apps/web-customer'],
  ['/rider/', 'apps/web-rider'],
  ['/design/', 'packages/design'],
  ['/core/', 'packages/core'],
  ['/map/', 'packages/map/web'],
  ['/', 'apps/web'],
];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.pmtiles': 'application/octet-stream',
  '.pbf': 'application/x-protobuf', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
};
const LONG = new Set(['.pmtiles', '.pbf', '.woff2']);

function resolve(url) {
  for (const [prefix, dir] of MOUNTS) {
    if (url === prefix.slice(0, -1) && prefix !== '/') return { redirect: prefix };
    if (url.startsWith(prefix)) {
      const base = join(ROOT, dir);
      let file = normalize(join(base, url.slice(prefix.length)));
      if (!file.startsWith(base)) return null;
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      return { file, base };
    }
  }
  return null;
}

createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const r = resolve(url);
  if (r && r.redirect) { res.writeHead(301, { Location: r.redirect }); return res.end(); }
  if (!r) { res.writeHead(403); return res.end(); }
  let { file } = r;
  if (!existsSync(file)) {
    if (url.startsWith('/map/fonts/') && url.endsWith('.pbf')) { // glyph range we don't host: empty set
      res.writeHead(200, { 'Content-Type': TYPES['.pbf'], 'Content-Length': 0 }); return res.end();
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found');
  }
  const ext = extname(file);
  const st = statSync(file), size = st.size;
  const etag = `"${size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const cache = LONG.has(ext) || file.includes(`${sep}vendor${sep}`) ? 'public, max-age=86400' : 'no-cache';
  const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ETag: etag };
  if (req.headers['if-none-match'] === etag && !req.headers.range) { res.writeHead(304, headers); return res.end(); }
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (range) {
    const start = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Tamale web platforms: http://localhost:${PORT}  (customer /customer/, rider /rider/)`));
