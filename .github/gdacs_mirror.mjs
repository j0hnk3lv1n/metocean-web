// Copia de los ciclones de GDACS junto a la página web (su servidor no deja que una página los lea directamente).
// Mismo pedido que hace la app (últimos 10 días) + la geometría de cada uno. Escribe gdacs/list.json, gdacs/geom/*.json y la «timeline» de cada aviso (gdacs/timeline: intensidad de cada boletín).
import fs from "node:fs";
const API = "https://www.gdacs.org/gdacsapi/api";
const ymd = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const now = Date.now() / 1000;
const q = new URLSearchParams({ eventlist: "TC", fromDate: ymd(now - 10 * 86400), toDate: ymd(now + 86400), alertlevel: "Green;Orange;Red" });
// (como mucho 30 s por petición: una respuesta colgada no debe dejar la copia sin renovar; si falla la lista, la copia
// anterior se queda como está, porque solo se borra después de tenerla)
const get = async (u) => { const r = await fetch(u, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(45_000) }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
// (GDACS a veces no responde a tiempo: tres intentos espaciados; si ninguno llega, la copia anterior se queda y el
// trabajo termina bien —sin correo de fallo—; la app ya dice la antigüedad de la copia)
let list = null;
for (let i = 0; i < 3 && !list; i++) {
  try { list = await get(`${API}/events/geteventlist/SEARCH?${q}`); }
  catch (e) { console.log(`list attempt ${i + 1} failed:`, String(e)); if (i < 2) await new Promise((r) => setTimeout(r, 20_000)); }
}
if (!list) { console.log("::warning::GDACS did not answer; the previous copy stays"); process.exit(0); }
fs.rmSync("gdacs", { recursive: true, force: true });
fs.mkdirSync("gdacs/geom", { recursive: true });
for (const f of list.features || []) {
  const p = f.properties || {}, u = p.url?.geometry;
  if (!u) continue;
  const name = `${p.eventid}-${p.episodeid ?? 0}.json`;
  try { fs.writeFileSync(`gdacs/geom/${name}`, JSON.stringify(await get(u))); p.url.geometry = `gdacs/geom/${name}`; }
  // (sin geometría: se marca, para que la app diga «no se pudo bajar su trayectoria» y no «sin pronóstico»)
  catch (e) { console.log("geometry failed", u, String(e)); p.url.geometry = null; p.url.geometryFailed = true; }
  // detalle del aviso (intensidad de cada boletín del centro regional: viento medio, rachas…): para mostrar el viento
  // oficial y no el titular de GDACS, que a veces no cuadra. Si falla, la app sigue con la categoría de la trayectoria.
  // (el detalle del episodio lleva el enlace a su «timeline»: la trayectoria con la intensidad de cada boletín)
  try {
    const det = await get(`${API}/events/getepisodedata?eventtype=TC&eventid=${p.eventid}&episodeid=${p.episodeid}`);
    const tl = (det?.properties?.impacts || []).map((x) => x?.resource?.timeline).find(Boolean);
    if (tl) {
      const r = await fetch(tl, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`${r.status} ${tl}`);
      // (solo lo que usa la app: hora, posición, viento, rachas, presión y categoría de cada boletín; el original
      // pesa ~400 kB por los contornos de viento)
      const keep = ["advisory_datetime", "actual", "current", "latitude", "longitude", "wind_speed", "wind_gusts", "pressure", "storm_status"];
      const items = ((await r.json())?.channel?.item || []).map((it) => Object.fromEntries(keep.map((k) => [k, it[k]])));
      fs.mkdirSync("gdacs/timeline", { recursive: true });
      fs.writeFileSync(`gdacs/timeline/${p.eventid}-${p.episodeid ?? 0}.json`, JSON.stringify({ channel: { item: items } }));
      p.url.timeline = `gdacs/timeline/${p.eventid}-${p.episodeid ?? 0}.json`;
    }
  } catch (e) { console.log("timeline failed", p.eventid, String(e)); }
}
fs.writeFileSync("gdacs/list.json", JSON.stringify({ ...list, mirrored: new Date().toISOString() }));
console.log(`gdacs: ${(list.features || []).length} storms`);
