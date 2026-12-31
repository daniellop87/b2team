// Solo hace una cosa: si no hay conexión, enseña una página propia en vez del error del navegador. No guarda nada más,
// para que una versión nueva de la web se vea siempre a la primera.
const C = 'pina-1', F = ['/sin-conexion.html', '/css/base.css', '/icono.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(F)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const p = new URL(e.request.url).pathname;
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/sin-conexion.html')));
  else if (e.request.method === 'GET' && F.includes(p)) e.respondWith(fetch(e.request).catch(() => caches.match(p)));
});
