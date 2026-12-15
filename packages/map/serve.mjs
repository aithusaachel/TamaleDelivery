// Static server for web/ with HTTP Range support (PMTiles reads the tile file in byte ranges).
// Usage: node serve.mjs [port]
import { createServer } from 'node:http';
import { createReadStream, statSync, existsSync } from 'node:fs';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'web');
const PORT = Number(process.argv[2] || process.env.PORT || 5173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.pmtiles': 'application/octet-stream',
  '.pbf': 'application/x-protobuf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};
// tiles, fonts and the place index change only on rebuild: let the browser keep them for a day.
// app code is revalidated every load so edits show immediately.
const cacheFor = (ext, file = '') => (['.pmtiles', '.pbf'].includes(ext) || file.includes(`${sep}vendor${sep}`) ? 'public, max-age=86400' : 'no-cache');

createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(ROOT, url === '/' ? 'index.html' : url));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (!existsSync(file) || statSync(file).isDirectory()) {
    // a glyph range we don't host (e.g. Arabic script): an empty glyph set lets the label fall back quietly
    if (url.startsWith('/fonts/') && url.endsWith('.pbf')) {
      res.writeHead(200, { 'Content-Type': TYPES['.pbf'], 'Content-Length': 0, 'Cache-Control': cacheFor('.pbf') });
      return res.end();
    }
    res.writeHead(404); return res.end('not found');
  }
  const ext = extname(file);
  const st = statSync(file), size = st.size;
  const etag = `"${size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cacheFor(ext, file), ETag: etag };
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
}).listen(PORT, () => console.log(`Tamale map: http://localhost:${PORT}`));
