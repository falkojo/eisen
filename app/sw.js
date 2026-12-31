// Hält die App offline verfügbar. VERSION und FILES schreibt `npm run release`.
const VERSION = "3e7859c4d013";
const FILES = ["./","demo/","demo/index.html","icons/plate-192.png","icons/plate-512.png","icons/plate-blue-180.png","icons/plate-lavender-180.png","icons/plate-mint-180.png","icons/plate-peach-180.png","icons/plate-pink-180.png","icons/plate-red-180.png","index.html","js/app.js","js/demo.js","js/exercises.js","js/flame.js","js/model.js","js/partner.js","js/party.js","js/sort.js","js/stats.js","js/store.js","js/swipe.js","js/ui.js","js/views.js","js/wheel.js","manifest.webmanifest","style.css"];
const CACHE = `eisen-${VERSION}`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("eisen-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
