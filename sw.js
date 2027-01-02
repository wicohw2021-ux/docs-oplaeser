// Gemmer appen på telefonen, så den kan åbnes uden net.
// Skift VERSION, hver gang en af filerne nedenfor ændres.
// Den engelske stemme ligger i sin egen cache ("stemme-...") og hentes kun, når brugeren beder om det.
const VERSION = "oplaeser-v4";
// Tolken i undermappen tolk/ er en selvstændig app med sin egen sw.js.
const TOLK = new URL("tolk/", self.location).pathname;
const FILES = ["./", "app.js", "neural.js", "mammoth.browser.min.js", "pdf.min.js", "pdf.worker.min.js",
  "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("oplaeser-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    // En ældre udgave kan have vist Oplæser på Tolkens adresse. Genindlæs den, så den rigtige app kommer frem.
    .then(() => self.clients.matchAll({type: "window"}))
    .then(cs => { for (const c of cs) if (new URL(c.url).pathname.startsWith(TOLK)) c.navigate(c.url).catch(() => {}); }));
});
// Disse headere giver stemmen lov til at bruge flere processorkerner.
function isolate(r){
  if (!r || !r.ok || r.type === "opaque") return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(r.body, {status: r.status, statusText: r.statusText, headers: h});
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.startsWith(TOLK)) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(e.request.mode === "navigate" ? "./" : e.request) || await caches.match(e.request);
    return isolate(hit || await fetch(e.request));
  })());
});
