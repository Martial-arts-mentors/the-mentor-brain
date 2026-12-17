// MAM Hub service worker: lets the app install and open without a connection.
// The app's own files come from the network first (so a new version shows straight away) and fall back to the last copy.
// Nothing from Supabase or any other site is stored: school data is never kept here.
const CACHE = 'mamhub-v2';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'db.js', 'config.js', 'vendor/supabase.js', 'img/icon.svg', 'img/mam-logo.png', 'img/brain.svg', 'fonts/anton-latin.woff2', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok && !u.pathname.includes('/demo/')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html'))));
});
