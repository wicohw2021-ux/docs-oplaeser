// Gemmer appen på telefonen, så den kan åbnes uden net.
// Skift VERSION, hver gang en af filerne nedenfor ændres.
// Oversætteren ligger i sin egen cache ("tolk-motor-...") og hentes kun, når brugeren beder om det.
const VERSION = "tolk-app-v4";
const FILES = ["./", "data.js", "translate.js", "ear.js", "speech.js", "app.js", "apple-touch-icon.png", "icon-192.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("tolk-app-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    return await c.match(e.request.mode === "navigate" ? "./" : e.request) || await caches.match(e.request) || fetch(e.request);
  })());
});
