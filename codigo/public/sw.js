// Service worker: guarda o jogo para abrir sem internet.
// - Página do jogo: tenta a rede primeiro (pega a versão nova) e cai no cache se estiver offline.
// - Bibliotecas da CDN (three.js, MediaPipe): cache primeiro, porque a versão é fixa na URL e nunca muda.
// Dois caches: o do JOGO muda a cada versão; o das BIBLIOTECAS (versão fixa na URL) fica para sempre.
// Antes era um cache só, e cada versão nova apagava também as bibliotecas e o modelo da mão (~8 MB).
const CACHE = 'reino-v38', LIBS = 'reino-libs-1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
// pré-baixadas em segundo plano: assim o jogo abre e reconhece a mão mesmo offline,
// mesmo que a pessoa nunca tenha aberto a câmera com internet
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const WARM = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.es.js',
  MP + '/vision_bundle.mjs', MP + '/wasm/vision_wasm_internal.js', MP + '/wasm/vision_wasm_internal.wasm',
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js', 'https://unpkg.com/@microsoft/signalr@8.0.7/dist/browser/signalr.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
  // não trava a instalação: se algum download falhar, o cache "na hora do uso" (abaixo) cobre
  caches.open(LIBS).then(c => Promise.all(WARM.map(u => c.match(u).then(hit => hit || fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {})))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== LIBS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/api/')) return; // placar online nunca vem do cache
  if (req.mode === 'navigate' || url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  if (/cdn\.jsdelivr\.net|storage\.googleapis\.com|unpkg\.com/.test(url.host)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(LIBS).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
