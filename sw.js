/* Metocean web: guarda la app (página, código, mareas EOT20, iconos) para abrir sin conexión.
   Los datos del pronóstico no pasan por aquí: la app guarda el último por su cuenta. */
const VERSION = "2f2e0fbe2589";
const CACHE = "metocean-" + VERSION;
const CORE = ["./","_expo/static/js/web/index-bb4e90c57632e2601cb51f1e3ef37a71.js","apple-touch-icon.png","eot20.bin","favicon.ico","icon-192.png","icon-512.png","index.html","manifest.webmanifest"];
// (primero la app; las mareas EOT20 —15,8 MB— aparte y sin bloquear: si fallan con una conexión mala, la app queda
// guardada igual y EOT20 se guarda la primera vez que la app la pida)
const BIG = (f) => /eot20\.bin$/.test(f);
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.filter((f) => !BIG(f))).then(() => {
    CORE.filter(BIG).forEach((f) => c.add(f).catch(() => { /* se guardará al pedirla */ }));
  })).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("metocean-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;          // pronóstico, mapas: directo
  if (url.pathname.includes("/gdacs/")) return;                                // ciclones: siempre los últimos
  if (req.mode === "navigate") {                                              // la página: nueva si hay red
    // (solo una respuesta buena sustituye a la guardada: un 404/500 de un momento no deja la app sin abrir offline)
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put("./", cp)); } return r; })
      .catch(() => caches.match("./").then((r) => r || caches.match(req))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); }
    return r;
  })));
});
