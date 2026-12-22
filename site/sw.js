// MAM Hub service worker: lets the app install and open without a connection.
// The app's own files come from the network first (so a new version shows straight away) and fall back to the last copy.
// The Member Hub (member.html) is cached the same way. Nothing from Supabase or any other site is stored: school data is never kept here.
const CACHE = 'mamhub-v30w';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'tour.js', 'look.js', 'img/brain-emerald.svg', 'img/brain-gold.svg', 'img/brain-cobalt.svg', 'img/brain-lime.svg', 'db.js', 'config.js', 'vendor/supabase.js', 'img/icon.svg', 'img/mam-logo.png', 'img/brain.svg', 'fonts/anton-latin.woff2', 'manifest.webmanifest', 'member.html', 'member.js', 'quest.js', 'forms.js', 'family.html', 'family.js', 'party.html', 'party.js', 'camp.html', 'camp.js', 'lessons.html', 'lessons.js', 'grading.html', 'grading.js', 'pay.js', 'member.webmanifest', 'img/member-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok && !u.pathname.includes('/demo/')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match(u.pathname.endsWith('member.html') ? 'member.html' : 'index.html'))));
});
