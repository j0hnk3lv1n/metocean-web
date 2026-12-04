/* Metocean web: guarda la app (página, código, mareas EOT20, iconos) para abrir sin conexión.
   Los datos del pronóstico no pasan por aquí: la app guarda el último por su cuenta. */
const VERSION = "b942581c1f8f";
const CACHE = "metocean-" + VERSION;
const CORE = ["./","_expo/static/js/web/index-7bfaa1509e08136593b91babf3b4a470.js","apple-touch-icon.png","eot20.bin","favicon.ico","icon-192.png","icon-512.png","index.html","manifest.webmanifest"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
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
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put("./", cp)); return r; })
      .catch(() => caches.match("./").then((r) => r || caches.match(req))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); }
    return r;
  })));
});
