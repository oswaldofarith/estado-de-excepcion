// Prueba rápida de las casas de las laderas (pipeline/build-laderas.mjs; corre en GitHub Actions, con three instalado):
// revisa los datos (cuántas casas por cerro, rectángulos sanos, pendiente y desnivel dentro de lo permitido, nada encima
// de una calle, de otra casa, de un árbol, de un bosque o área protegida, de una cantera, de Sauces 9, de una
// urbanización trazada o del campus de la ESPOL) y arma la fachada de una muestra de casas sin NaN.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadTerrain } from './terrain-node.mjs';
import { inSauces9 } from './sauces9.mjs';
import { Sectors } from '../src/sectors.js';
import { zoneOf, tierOf } from '../src/zones.js';

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const ORIGIN = { lat: -2.1917, lon: -79.8835 };
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const cen = (p) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / (p.length / 2), z / (p.length / 2)]; };

// ---- datos ----
const chunks = new Map();
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) chunks.set(k, c);
}
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json', 'utf8'));
const T = loadTerrain(new URL('../public/data/', import.meta.url));
const lad = [];
for (const [k, c] of chunks) {
  const n = c.buildings.filter((b) => b.lad).length;
  if (n && manifest.chunks[k][0] !== c.buildings.length) fail('el manifiesto no cuenta las casas nuevas en', k);
  for (const b of c.buildings) if (b.lad) lad.push({ b, k, c: cen(b.p) });
}
console.log('casas de ladera:', lad.length);
if (lad.length < 8000) fail('muy pocas casas de ladera:', lad.length);
const byHill = new Map();
for (const { c: [x, z] } of lad) {
  let best = null, bd = Infinity;
  for (const h of T.hills) { const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h.key; } }
  byHill.set(best, (byHill.get(best) || 0) + 1);
}
console.log('por cerro:', JSON.stringify(Object.fromEntries(byHill)));
for (const [key, min] of [['mapasingue', 2000], ['miradornorte', 1500], ['saneduardo', 1500], ['santaana', 200], ['carmen', 50]]) {
  if (!((byHill.get(key) || 0) >= min)) fail(`muy pocas casas en ${key}:`, byHill.get(key) || 0);
}
for (const key of ['chongon', 'sauces9']) if (byHill.get(key)) fail(`casas en ${key}:`, byHill.get(key));

// ---- forma, pendiente y desnivel ----
let steep = 0, step = 0, low = 0, shape = 0;
for (const { b, c: [x, z] } of lad) {
  if (b.p.length !== 8 || b.p.some((v) => !Number.isFinite(v)) || !b.g || ![4.2, 7.4, 10.6].includes(b.h)) { shape++; continue; }
  const e1 = Math.hypot(b.p[2] - b.p[0], b.p[3] - b.p[1]), e2 = Math.hypot(b.p[4] - b.p[2], b.p[5] - b.p[3]);
  if (e1 < 5.3 || e1 > 8.2 || e2 < 4.7 || e2 > 11.3) shape++;
  if (T.slopeAt(x, z).s > 0.56) steep++;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 8; i += 2) { const h = T.heightAt(b.p[i], b.p[i + 1]); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  if (hi - lo > 4.7) step++;
  if (T.heightAt(x, z) < 2.4) low++;
}
if (shape) fail('casas con forma rara:', shape);
if (steep) fail('casas en pendiente de más de 0,55:', steep);
if (step) fail('casas con más de 4,5 m de desnivel:', step);
if (low) fail('casas fuera de la ladera:', low);

// ---- encima de calles, casas o árboles ----
const near = (k, fn) => { const [i, j] = k.split('_').map(Number); for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const c = chunks.get(`${i + di}_${j + dj}`); if (c) fn(c); } };
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); return Math.hypot(ax + t * dx - x, az + t * dz - z); };
let onRoad = 0, overlap = 0, trees = 0;
for (const { b, k, c: [x, z] } of lad) {
  const pts = [[x, z], ...[0, 2, 4, 6].map((i) => [b.p[i], b.p[i + 1]])];
  near(k, (c) => {
    for (const r of c.roads) for (let i = 0; i + 3 < r.p.length; i += 2) {
      if (pts.some(([px, pz]) => segDist(px, pz, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]) < r.w / 2 - 0.05)) { onRoad++; return; }
    }
  });
  near(k, (c) => {
    for (const o of c.buildings) {
      if (o === b) continue;
      if (pip(x, z, o.p) || pts.slice(1).some(([px, pz]) => pip(px, pz, o.p))) { overlap++; return; }
      const [ox, oz] = cen(o.p);
      if (Math.abs(ox - x) < 12 && Math.abs(oz - z) < 12 && pip(ox, oz, b.p)) { overlap++; return; }
    }
  });
  const c = chunks.get(k);
  for (let i = 0; i < (c.trees || []).length; i += 2) if (pip(c.trees[i], c.trees[i + 1], b.p)) { trees++; break; }
}
if (onRoad) fail('casas encima de una calle:', onRoad);
if (overlap) fail('casas encimadas con otro edificio:', overlap);
if (trees) fail('árboles dentro de una casa:', trees);

// ---- donde no se construye ----
const sectors = new Sectors(JSON.parse(fs.readFileSync('public/data/sectors.json', 'utf8')));
let trazada = 0, s9 = 0;
for (const { c: [x, z] } of lad) {
  if (inSauces9(x, z)) s9++;
  sectors.lx = Infinity;
  const n = sectors.at(x, z), t = tierOf(n, x, z, zoneOf(n));
  if (/ESPOL/.test(n || '') || t === 'alto' || t === 'medio') trazada++;
}
if (s9) fail('casas dentro de Sauces 9:', s9);
// el borde del sector (los puntos de la casa vs. el centro del rectángulo) puede caer en otra etapa
if (trazada > lad.length * 0.003) fail('casas en urbanizaciones trazadas o en la ESPOL:', trazada);
const raw = JSON.parse(gunzipSync(fs.readFileSync('pipeline/raw/osm.json.gz')).toString('utf8'));
const nodes = new Map(), ways = new Map();
for (const e of raw.elements) if (e.type === 'node') nodes.set(e.id, e); else if (e.type === 'way') ways.set(e.id, e);
const forbidden = [];
const isNo = (t) => t.natural === 'wood' || t.landuse === 'forest' || t.landuse === 'quarry' || t.boundary === 'protected_area' || t.leisure === 'nature_reserve';
const ring = (w) => (w.nodes || []).map((id) => nodes.get(id)).filter(Boolean).flatMap((n) => proj(n.lat, n.lon));
for (const w of ways.values()) if (w.tags && isNo(w.tags) && w.nodes[0] === w.nodes[w.nodes.length - 1]) forbidden.push({ n: w.tags.name || w.id, p: ring(w) });
for (const r of raw.elements) if (r.type === 'relation' && r.tags && isNo(r.tags)) for (const m of r.members || []) if (m.type === 'way' && m.role === 'outer') { const w = ways.get(m.ref); if (w && w.nodes[0] === w.nodes[w.nodes.length - 1]) forbidden.push({ n: r.tags.name || r.id, p: ring(w) }); }
for (const f of forbidden) { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < f.p.length; i += 2) { x0 = Math.min(x0, f.p[i]); x1 = Math.max(x1, f.p[i]); z0 = Math.min(z0, f.p[i + 1]); z1 = Math.max(z1, f.p[i + 1]); } f.b = [x0, z0, x1, z1]; }
const inForbidden = new Map();
for (const { c: [x, z] } of lad) for (const f of forbidden) {
  if (x < f.b[0] || x > f.b[2] || z < f.b[1] || z > f.b[3] || !pip(x, z, f.p)) continue;
  inForbidden.set(f.n, (inForbidden.get(f.n) || 0) + 1);
  break;
}
if (inForbidden.size) fail('casas en bosques, áreas protegidas o canteras:', JSON.stringify(Object.fromEntries(inForbidden)));
console.log('zonas sin casas revisadas:', forbidden.length);

// ---- fachadas (con three) ----
let three = true;
try { await import('three'); } catch { three = false; }
if (three) {
  const { Builder } = await import('../src/geom.js');
  const { lookFor, addFacadeBuilding } = await import('../src/facades.js');
  const walls = new Builder(), roofs = new Builder();
  let n = 0;
  for (let i = 0; i < lad.length; i += Math.max(1, Math.floor(lad.length / 300))) {
    const { b, c: [x, z] } = lad[i];
    let mn = Infinity;
    for (let k = 0; k < 8; k += 2) mn = Math.min(mn, T.heightAt(b.p[k], b.p[k + 1]));
    const base = mn - 0.4, top = T.heightAt(x, z) + b.h;
    const look = lookFor(b, top - base, x, z, 'popular', false, 'popular');
    addFacadeBuilding(walls, roofs, b, base, top, x, z, look, 1, () => null);
    n++;
  }
  let nan = 0, verts = 0;
  for (const B of [walls, roofs]) { if (B.empty) continue; const g = B.build(); const a = g.attributes.position.array; verts += a.length / 3; for (const v of a) if (!Number.isFinite(v)) { nan++; break; } }
  console.log('fachadas armadas:', n, 'vértices', verts);
  if (!verts) fail('las fachadas no dieron geometría');
  if (nan) fail('fachadas con NaN');
} else console.log('sin three: no se arman las fachadas');

if (bad) process.exit(1);
console.log('laderas: todo bien');
