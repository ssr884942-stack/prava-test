// Oflayn ishlash: qobiq oldindan, rasmlar birinchi ko'rilganda keshlanadi.
const CACHE = 'prava-v1';
const SHELL = ['./', 'app.js', 'questions.js', 'explanations.js', 'manifest.webmanifest', 'icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const keep = res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; };
  // Rasmlar o'zgarmaydi: avval kesh. Qolgani: avval tarmoq (yangilanish darhol ko'rinsin), tarmoq yo'q bo'lsa kesh.
  e.respondWith(url.pathname.includes('/img/')
    ? caches.match(e.request).then(hit => hit || fetch(e.request).then(keep))
    : fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
