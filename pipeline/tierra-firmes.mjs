// Los caminos del mapa que OpenStreetMap marca con piso duro (concreto, asfalto, adoquín, madera): no llevan tierra.
//   node pipeline/tierra-firmes.mjs   → src/tierrafirme.js
// Se corre después de build-chunks.mjs. Cada pedazo se reconoce por sus dos primeros puntos.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ORIGIN } from './config.mjs';

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const DURO = /^(concrete|asphalt|paved|paving_stones|sett|cobblestone|wood|metal|bricks|tiles)/;
const els = JSON.parse(gunzipSync(readFileSync(new URL('./raw/osm.json.gz', import.meta.url)))).elements;
const nodos = new Map();
for (const e of els) if (e.type === 'node') nodos.set(e.id, [(e.lon - ORIGIN.lon) * KX, (ORIGIN.lat - e.lat) * KZ]);
const duros = [], CS = 50, idx = new Map();
for (const w of els) {
  if (w.type !== 'way' || !w.tags || w.tags.highway !== 'track' || !w.nodes || !DURO.test(w.tags.surface || '')) continue;
  const p = w.nodes.map((n) => nodos.get(n)).filter(Boolean);
  for (let i = 1; i < p.length; i++) {
    const s = duros.push([...p[i - 1], ...p[i]]) - 1;
    const [ax, az, bx, bz] = duros[s];
    for (let a = Math.floor((Math.min(ax, bx) - 2) / CS); a <= Math.floor((Math.max(ax, bx) + 2) / CS); a++)
      for (let b = Math.floor((Math.min(az, bz) - 2) / CS); b <= Math.floor((Math.max(az, bz) + 2) / CS); b++) { const k = a + ',' + b; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(s); }
  }
}
const encima = (x, z) => (idx.get(Math.floor(x / CS) + ',' + Math.floor(z / CS)) || []).some((s) => {
  const [ax, az, bx, bz] = duros[s], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < 0.6;
});
const dir = new URL('../public/data/regions/', import.meta.url), claves = new Set();
let m = 0, total = 0;
for (const f of readdirSync(dir)) for (const c of Object.values(JSON.parse(readFileSync(new URL(f, dir))))) for (const r of c.roads || []) {
  if (r.t !== 'track') continue;
  const p = r.p; let si = 0, L = 0;
  for (let i = 0; i < p.length - 2; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); L += l; if (encima((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2)) si += l; }
  total += L;
  if (si > L * 0.6) { claves.add(p.slice(0, 4).join()); m += L; }
}
writeFileSync(new URL('../src/tierrafirme.js', import.meta.url), `// Generado por pipeline/tierra-firmes.mjs: caminos con piso duro (concreto, asfalto, madera), que no llevan tierra.
export const FIRMES = new Set('${[...claves].join(' ')}'.split(' '));
`);
console.log(claves.size, 'pedazos,', Math.round(m), 'm de', Math.round(total));
