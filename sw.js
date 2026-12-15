// Parcours de soins service worker.
// Network first: online you always get the latest files from GitHub Pages.
// Each same-origin file that loads is also kept in a cache, so screens and
// district files you have already opened still work offline.
// Other sites (NAVER Map, Google Fonts) are not touched.
const CACHE = 'pds-v1';
const SHELL = [
  './', 'index.html', 'manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-48.png',
  'data/seoul/index.js', 'data/seoul/er.js',
  'img/amb.png', 'img/bell.png', 'img/cal.png', 'img/clock.png', 'img/cough.png', 'img/derm.png',
  'img/doctor.png', 'img/ent.png', 'img/eye.png', 'img/fever.png', 'img/gi.png', 'img/globe.png',
  'img/head.png', 'img/hospital.png', 'img/idcard.png', 'img/im.png', 'img/map.png', 'img/moon.png',
  'img/neuro.png', 'img/ortho.png', 'img/page.png', 'img/peds.png', 'img/phone.png', 'img/pill.png',
  'img/pin.png', 'img/rash.png', 'img/resp.png', 'img/robot.png', 'img/speech.png', 'img/surg.png',
  'img/uro.png', 'img/woman.png'
];

self.addEventListener('install', e => {
  // One missing file must not stop the install, so each is added on its own.
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('pds-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('index.html');
      return Response.error();
    }))
  );
});
