// Jaga Kasir: simpan aplikasi di perangkat supaya kasir tetap jalan tanpa internet.
const VERSION = 'jaga-kasir-v213';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'vendor/zxing.min.js', 'karakter/rayakan.webp', 'nada/notif-app.mp3', 'nada/dering.mp3'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // suara: biarkan browser mengambil langsung; pemutar HP (terutama iPhone) menolak salinan simpanan
  if (url.pathname.endsWith('.mp3') && req.headers.get('range')) return;
  if (url.origin !== location.origin) {
    // font dari Google: pakai simpanan bila ada, perbarui di belakang
    if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
      e.respondWith(caches.open(VERSION).then(c => c.match(req).then(hit => {
        const net = fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => hit);
        return hit || net;
      })));
    }
    return;
  }
  // halaman: jaringan dulu supaya pembaruan cepat sampai, simpanan bila offline
  // hanya halaman aplikasi yang disimpan sebagai index.html; halaman lain (tentang, privasi, pemilik) tidak menimpanya
  const appPath = new URL('./', self.registration.scope).pathname;
  const isApp = url.pathname === appPath || url.pathname === appPath + 'index.html';
  if (req.mode === 'navigate' && !isApp) { e.respondWith(fetch(req).catch(() => caches.match(req).then(h => h || caches.match('index.html')))); return; }
  if (isApp) {
    e.respondWith(fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put('index.html', cp)); } return r; })
      .catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) caches.open(VERSION).then(c => c.put(req, r.clone()));
    return r;
  })));
});
// notifikasi transaksi cabang: ketuk untuk membuka aplikasi
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    // jangan muat ulang halaman yang sudah terbuka: cukup minta aplikasi pindah ke halaman cabang
    for (const c of cs) { if ('focus' in c) { try { c.postMessage({ type: 'jk-go', to: (e.notification.data && e.notification.data.to) || 'cabang' }); } catch (x) {} return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
// Web Push dari server (notifikasi transaksi cabang walaupun aplikasi tertutup)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // aplikasi sedang dibuka: kartu dan nada sudah tampil dari aplikasi, jangan dobel
    if (cs.some(c => c.visibilityState === 'visible')) return;
    await self.registration.showNotification(d.title || 'Jaga Kasir', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'jk-tx', renotify: true, data: { url: './#cabang' } });
  })());
});
