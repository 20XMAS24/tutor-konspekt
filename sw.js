// Открывает сайт без сети и показывает уведомления. Данные учеников сюда не попадают.
const CACHE = 'konspekt-v5';
const SHELL = ['./', 'css/style.css', 'css/designs.css', 'js/theme.js', 'icon.svg', 'icon-192.png', 'manifest.webmanifest', 'js/app.js', 'js/views.js', 'js/logic.js', 'js/ui.js', 'js/store.js', 'js/backend-local.js', 'js/backend-cloud.js', 'js/config.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('konspekt-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // no-cache: после обновления сайта не остаётся старых файлов из кэша браузера.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
