/* Service worker D4FINDO: menyimpan "cangkang" aplikasi agar terbuka cepat dan tetap tampil saat sinyal buruk.
   Data transaksi TIDAK disimpan di sini — selalu dari server (Google Apps Script). */
const VER = 'd4-v3';
const CANGKANG = ['./', './index.html', './css/style.css', './js/config.js', './js/app.js', './js/pwa.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => c.addAll(CANGKANG)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== VER).map((n) => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then((res) => { if (res.ok) { const s = res.clone(); caches.open(VER).then((c) => c.put(r, s)); } return res; }).catch(() => caches.match(r).then((m) => m || caches.match('./index.html'))));
});
