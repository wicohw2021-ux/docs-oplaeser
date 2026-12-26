// Gemmer appen på telefonen, så den kan åbnes uden net.
// Skift VERSION, hver gang en af filerne ændres.
const VERSION = "oplaeser-v2";
const FILES = ["./", "app.js", "mammoth.browser.min.js", "pdf.min.js", "pdf.worker.min.js",
  "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("oplaeser-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const key = e.request.mode === "navigate" ? "./" : e.request;
  e.respondWith(caches.open(VERSION).then(c => c.match(key)).then(hit => hit || fetch(e.request)));
});
