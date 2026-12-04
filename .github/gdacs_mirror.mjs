// Copia de los ciclones de GDACS junto a la página web (su servidor no deja que una página los lea directamente).
// Mismo pedido que hace la app (últimos 10 días) + la geometría de cada uno. Escribe gdacs/list.json y gdacs/geom/*.json.
import fs from "node:fs";
const API = "https://www.gdacs.org/gdacsapi/api";
const ymd = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const now = Date.now() / 1000;
const q = new URLSearchParams({ eventlist: "TC", fromDate: ymd(now - 10 * 86400), toDate: ymd(now + 86400), alertlevel: "Green;Orange;Red" });
const get = async (u) => { const r = await fetch(u, { headers: { accept: "application/json" } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const list = await get(`${API}/events/geteventlist/SEARCH?${q}`);
fs.rmSync("gdacs", { recursive: true, force: true });
fs.mkdirSync("gdacs/geom", { recursive: true });
for (const f of list.features || []) {
  const p = f.properties || {}, u = p.url?.geometry;
  if (!u) continue;
  const name = `${p.eventid}-${p.episodeid ?? 0}.json`;
  try { fs.writeFileSync(`gdacs/geom/${name}`, JSON.stringify(await get(u))); p.url.geometry = `gdacs/geom/${name}`; }
  catch (e) { console.log("geometry failed", u, String(e)); p.url.geometry = null; }
}
fs.writeFileSync("gdacs/list.json", JSON.stringify({ ...list, mirrored: new Date().toISOString() }));
console.log(`gdacs: ${(list.features || []).length} storms`);
