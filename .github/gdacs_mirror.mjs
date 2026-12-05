// Copia de los ciclones de GDACS junto a la página web (su servidor no deja que una página los lea directamente).
// Mismo pedido que hace la app (últimos 10 días) + la geometría de cada uno. Escribe gdacs/list.json y gdacs/geom/*.json.
import fs from "node:fs";
const API = "https://www.gdacs.org/gdacsapi/api";
const ymd = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const now = Date.now() / 1000;
const q = new URLSearchParams({ eventlist: "TC", fromDate: ymd(now - 10 * 86400), toDate: ymd(now + 86400), alertlevel: "Green;Orange;Red" });
// (como mucho 30 s por petición: una respuesta colgada no debe dejar la copia sin renovar; si falla la lista, la copia
// anterior se queda como está, porque solo se borra después de tenerla)
const get = async (u) => { const r = await fetch(u, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(30_000) }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const list = await get(`${API}/events/geteventlist/SEARCH?${q}`);
fs.rmSync("gdacs", { recursive: true, force: true });
fs.mkdirSync("gdacs/geom", { recursive: true });
for (const f of list.features || []) {
  const p = f.properties || {}, u = p.url?.geometry;
  if (!u) continue;
  const name = `${p.eventid}-${p.episodeid ?? 0}.json`;
  try { fs.writeFileSync(`gdacs/geom/${name}`, JSON.stringify(await get(u))); p.url.geometry = `gdacs/geom/${name}`; }
  // (sin geometría: se marca, para que la app diga «no se pudo bajar su trayectoria» y no «sin pronóstico»)
  catch (e) { console.log("geometry failed", u, String(e)); p.url.geometry = null; p.url.geometryFailed = true; }
}
fs.writeFileSync("gdacs/list.json", JSON.stringify({ ...list, mirrored: new Date().toISOString() }));
console.log(`gdacs: ${(list.features || []).length} storms`);
