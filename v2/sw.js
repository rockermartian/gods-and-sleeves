// L'ancienne version de test /v2/ est devenue la version principale : ce service worker efface son cache, se retire et renvoie vers le jeu.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('gsv2-')) await caches.delete(k);
  await self.clients.claim();
  const pages = await self.clients.matchAll({ type: 'window' });
  await self.registration.unregister();
  await Promise.all(pages.map((c) => c.navigate(new URL('../', self.registration.scope).href).catch(() => {})));
})()));
