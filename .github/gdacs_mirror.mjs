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
// Trayectorias y boletines: cada ciclón a la vez, con dos intentos. Si GDACS no responde a tiempo (pasa a menudo
// desde los equipos de GitHub), se conserva la copia anterior de ESE ciclón (la del mismo episodio o, si no, la más
// reciente del mismo ciclón): antes se borraba todo al empezar y, con un fallo, el mapa se quedaba sin trayectorias.
const old = (dir, eventid, episodeid) => {
  try {
    const fs0 = fs.readdirSync(`gdacs/${dir}`).filter((f) => f.startsWith(`${eventid}-`));
    const same = fs0.find((f) => f === `${eventid}-${episodeid ?? 0}.json`);
    const best = same ?? fs0.sort((x, y) => Number(y.split("-")[1].split(".")[0]) - Number(x.split("-")[1].split(".")[0]))[0];
    return best ? { name: best, body: fs.readFileSync(`gdacs/${dir}/${best}`, "utf8") } : null;
  } catch { return null; }
};
const twice = async (f) => { try { return await f(); } catch (e) { await new Promise((r) => setTimeout(r, 8000)); return f(); } };
const out = { geom: new Map(), timeline: new Map() };
await Promise.all((list.features || []).map(async (f) => {
  const p = f.properties || {};
  if (!p.url) p.url = {};
  const name = `${p.eventid}-${p.episodeid ?? 0}.json`;
  const u = p.url.geometry;
  if (u) {
    try { out.geom.set(name, JSON.stringify(await twice(() => get(u)))); p.url.geometry = `gdacs/geom/${name}`; }
    catch (e) {
      const o = old("geom", p.eventid, p.episodeid);
      console.log("geometry failed", u, String(e), o ? `→ keeping ${o.name}` : "→ none kept");
      // (sin geometría nueva ni anterior: se marca, para que la app diga «no se pudo bajar su trayectoria»)
      if (o) { out.geom.set(o.name, o.body); p.url.geometry = `gdacs/geom/${o.name}`; p.url.geometryStale = true; }
      else { p.url.geometry = null; p.url.geometryFailed = true; }
    }
  }
  // detalle del aviso (intensidad de cada boletín del centro regional: viento medio, rachas…): para mostrar el viento
  // oficial y no el titular de GDACS, que a veces no cuadra. Si falla, la anterior o la categoría de la trayectoria.
  try {
    const tlName = await twice(async () => {
      const det = await get(`${API}/events/getepisodedata?eventtype=TC&eventid=${p.eventid}&episodeid=${p.episodeid}`);
      const tl = (det?.properties?.impacts || []).map((x) => x?.resource?.timeline).find(Boolean);
      if (!tl) return null;
      const r = await fetch(tl, { signal: AbortSignal.timeout(45_000) });
      if (!r.ok) throw new Error(`${r.status} ${tl}`);
      // (solo lo que usa la app: hora, posición, viento, rachas, presión y categoría de cada boletín; el original
      // pesa ~400 kB por los contornos de viento)
      const keep = ["advisory_datetime", "actual", "current", "latitude", "longitude", "wind_speed", "wind_gusts", "pressure", "storm_status"];
      const items = ((await r.json())?.channel?.item || []).map((it) => Object.fromEntries(keep.map((k) => [k, it[k]])));
      out.timeline.set(name, JSON.stringify({ channel: { item: items } }));
      return name;
    });
    if (tlName) p.url.timeline = `gdacs/timeline/${tlName}`;
  } catch (e) {
    const o = old("timeline", p.eventid, p.episodeid);
    console.log("timeline failed", p.eventid, String(e), o ? `→ keeping ${o.name}` : "→ none kept");
    if (o) { out.timeline.set(o.name, o.body); p.url.timeline = `gdacs/timeline/${o.name}`; }
  }
}));
// (ahora sí: la copia nueva sustituye a la anterior, con lo bajado y lo conservado)
fs.rmSync("gdacs", { recursive: true, force: true });
fs.mkdirSync("gdacs/geom", { recursive: true });
fs.mkdirSync("gdacs/timeline", { recursive: true });
for (const [n, b] of out.geom) fs.writeFileSync(`gdacs/geom/${n}`, b);
for (const [n, b] of out.timeline) fs.writeFileSync(`gdacs/timeline/${n}`, b);
fs.writeFileSync("gdacs/list.json", JSON.stringify({ ...list, mirrored: new Date().toISOString() }));
console.log(`gdacs: ${(list.features || []).length} storms`);
