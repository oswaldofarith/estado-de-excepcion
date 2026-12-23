// Prueba de los parterres y los pasos a desnivel sobre los datos ya armados (public/data), sin navegador:
//  - ningún parterre queda tendido encima de una calzada paralela (antes tapaban 45 km de carriles laterales)
//  - cada paso a desnivel deja calzada a nivel a sus lados y sus rampas caben dentro del puente
// Uso: node pipeline/smoke-pasos.mjs
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../public/data/', import.meta.url).pathname;
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const segs = [], medians = [];
for (const f of readdirSync(dir + 'regions')) {
  const reg = JSON.parse(readFileSync(dir + 'regions/' + f));
  for (const ch of Object.values(reg)) {
    for (const r of ch.roads || []) {
      if (!DRIVE.has(r.t) || r.u || r.e) continue;
      for (let i = 0; i + 3 < r.p.length; i += 2) segs.push({ a: [r.p[i], r.p[i + 1]], b: [r.p[i + 2], r.p[i + 3]], w: r.w });
    }
    for (const m of ch.medians || []) medians.push(m);
  }
}
const G = 40, idx = new Map();
const key = (i, j) => i * 100003 + j;
for (const s of segs) {
  const i0 = Math.floor(Math.min(s.a[0], s.b[0]) / G), i1 = Math.floor(Math.max(s.a[0], s.b[0]) / G), j0 = Math.floor(Math.min(s.a[1], s.b[1]) / G), j1 = Math.floor(Math.max(s.a[1], s.b[1]) / G);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(s); }
}
const fails = [];
// --- parterres: metros cuyo eje cae dentro de una calzada que corre paralela ---
let medLen = 0, medOver = 0, medMax = 0;
for (const m of medians) {
  for (let i = 0; i + 5 < m.p.length; i += 3) {
    const ax = m.p[i], az = m.p[i + 1], bx = m.p[i + 3], bz = m.p[i + 4], L = Math.hypot(bx - ax, bz - az);
    if (L < 0.5) continue;
    medLen += L; medMax = Math.max(medMax, m.p[i + 2]);
    const ux = (bx - ax) / L, uz = (bz - az) / L, n = Math.max(1, Math.round(L / 4));
    for (let k = 0; k < n; k++) {
      const x = ax + ux * L * (k + 0.5) / n, z = az + uz * L * (k + 0.5) / n;
      let hit = false;
      for (let ci = Math.floor((x - 14) / G); ci <= Math.floor((x + 14) / G) && !hit; ci++) for (let cj = Math.floor((z - 14) / G); cj <= Math.floor((z + 14) / G) && !hit; cj++) for (const s of idx.get(key(ci, cj)) || []) {
        const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz);
        if (l < 2 || Math.abs((dx * ux + dz * uz) / l) < 0.9) continue;
        const t = Math.max(0, Math.min(l, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / l));
        if (Math.hypot(x - s.a[0] - (dx / l) * t, z - s.a[1] - (dz / l) * t) < s.w / 2 - 0.6) { hit = true; break; }
      }
      if (hit) medOver += L / n;
    }
  }
}
console.log(`parterres: ${(medLen / 1000).toFixed(1)} km, ${(medOver / 1000).toFixed(2)} km encima de una calzada paralela, el más ancho ${medMax} m`);
if (medOver > 1500) fails.push(`hay ${(medOver / 1000).toFixed(1)} km de parterre encima de calzadas (máximo aceptado 1,5 km)`);
// --- pasos a desnivel ---
const el = JSON.parse(readFileSync(dir + 'elevated.json'));
let conRampas = 0, sinCalzada = 0;
for (const [i, o] of el.overpasses.entries()) {
  let L = 0; for (let k = 2; k + 1 < o.p.length; k += 2) L += Math.hypot(o.p[k] - o.p[k - 2], o.p[k + 1] - o.p[k - 1]);
  if (!(o.g >= o.w + 6)) { sinCalzada++; fails.push(`paso ${i} (${o.n || 's/n'}): sin calzada a nivel a los lados (g=${o.g}, w=${o.w})`); }
  if (o.r) {
    conRampas++;
    const [a, b, e, f] = o.r;
    if (!(a < b && b <= e && e < f && a >= -0.5 && f <= L + 0.5)) fails.push(`paso ${i} (${o.n || 's/n'}): rampas fuera de lugar ${JSON.stringify(o.r)} en ${L.toFixed(0)} m`);
    if (b - a < 30 || f - e < 30) fails.push(`paso ${i} (${o.n || 's/n'}): rampa demasiado corta ${JSON.stringify(o.r)}`);
  }
}
console.log(`pasos a desnivel: ${el.overpasses.length}, con rampas dentro del puente ${conRampas}, sin calzada a nivel ${sinCalzada}`);
if (fails.length) { console.error(fails.slice(0, 30).join('\n')); process.exit(1); }
console.log('todo bien');
