// Petit serveur local : npm start, puis http://localhost:8080
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), port = +(process.env.PORT || 8080);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try { const b = await readFile(join(root, p.endsWith('/') ? `${p}index.html` : p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || (p.endsWith('/') ? TYPES['.html'] : 'application/octet-stream'), 'cache-control': 'no-cache' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
