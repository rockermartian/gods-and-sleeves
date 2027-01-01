// Régénère sw.js : liste des fichiers à mettre en cache et version calculée sur leur contenu.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p.replaceAll('\\', '/')]; });
const all = ['index.html', 'manifest.webmanifest', ...['css', 'js', 'assets'].flatMap(walk)].sort();
const h = createHash('sha256'); all.forEach((f) => h.update(f).update(readFileSync(f)));
const big = (f) => f.includes('/lg/') || f.includes('/cut/');
const core = ['./', ...all.filter((f) => !big(f))], lg = all.filter(big);
writeFileSync('sw.js', `// Fichier généré par tools/build-sw.js : ne pas modifier à la main.
const P = self.registration.scope.endsWith('/v2/') ? 'gsv2-' : 'gs-'; // deux versions peuvent partager le domaine
const V = P + '${h.digest('hex').slice(0, 12)}';
const CORE = ${JSON.stringify(core)};
const LARGE = ${JSON.stringify(lg)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith(P) && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
// les grandes images arrivent après le premier affichage, pour un jeu entièrement hors ligne
self.addEventListener('message', (e) => { if (e.data === 'warm') e.waitUntil(caches.open(V).then(async (c) => { for (const u of LARGE) if (!(await c.match(u))) await c.add(u).catch(() => {}); })); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit;
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { if (e.request.mode === 'navigate') return c.match('./'); throw x; }
  }));
});
`);
console.log(`sw.js : ${core.length} fichiers essentiels, ${lg.length} grandes images`);
