/* Offline cache: app works without internet after first load */
const CACHE = 'fa-v8';
const FILES = [
  './', 'index.html', 'css/style.css', 'js/app.js', 'js/face.js', 'js/staff.js', 'js/attendance.js', 'js/today.js', 'js/reports.js',
  'js/settings.js', 'js/i18n.js', 'js/demo.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png',
  'lib/face-api.js',
  'models/tiny_face_detector_model-weights_manifest.json', 'models/tiny_face_detector_model.bin',
  'models/face_landmark_68_tiny_model-weights_manifest.json', 'models/face_landmark_68_tiny_model.bin',
  'models/face_recognition_model-weights_manifest.json', 'models/face_recognition_model.bin'
];
const BIG = /\/(lib|models)\//;   // large files that never change: cache-first

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* App files: network-first (gets updates), falls back to cache when offline.
   Library/models: cache-first (fast, saves data). */
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const save = res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return res; };
  if (BIG.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(save)));
  } else {
    e.respondWith(fetch(e.request).then(save).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
