// Orillas naturales del Guayas, el Daule y los esteros: los tramos sin calles ni casas cerca.
// En el Guayas y el Daule el juego pone ahí manglar en vez de la baranda y los faroles del malecón;
// en los esteros, manglar alto detrás de la franja del agua (world.js / water.js).
// Lee public/data/water.json y las regiones; escribe public/data/shore.json.
// Uso: node pipeline/build-shore.mjs   (va al final de npm run data:build)
import fs from 'node:fs';
import path from 'node:path';

const DATA = path.resolve('public/data');
const RIVER = /^R[ií]o (Guayas|Daule)\b/i; // igual que RIVER_RE de world.js (el Babahoyo va como estero)
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road', 'pedestrian', 'footway']);
const ROAD_R = 60; // a menos de esto de una calle o paseo, la orilla es malecón
const BUILD_R = 40; // a menos de esto de una casa, también
const STEP = 10; // muestreo de la orilla (m)
const MIN_NATURAL = 80; // tramos naturales más cortos se quedan como malecón
const MAX_GAP = 40; // huecos urbanos más cortos dentro de un tramo natural se vuelven naturales

const water = JSON.parse(fs.readFileSync(path.join(DATA, 'water.json')));
const B = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'))).bounds;

// puntos de calles (cada 10 m) y de casas en una rejilla de 20 m
const G = 20;
const grid = new Map();
const put = (x, z) => {
  const k = Math.floor(x / G) * 100003 + Math.floor(z / G);
  let l = grid.get(k);
  if (!l) grid.set(k, (l = []));
  l.push(x, z);
};
const bgrid = new Map();
const putB = (x, z) => {
  const k = Math.floor(x / G) * 100003 + Math.floor(z / G);
  let l = bgrid.get(k);
  if (!l) bgrid.set(k, (l = []));
  l.push(x, z);
};
for (const f of fs.readdirSync(path.join(DATA, 'regions'))) {
  const reg = JSON.parse(fs.readFileSync(path.join(DATA, 'regions', f)));
  for (const c of Object.values(reg)) {
    for (const r of c.roads || []) {
      if (!DRIVE.has(r.t) || r.b) continue; // los puentes cruzan el río: no cuentan
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const x1 = r.p[i], z1 = r.p[i + 1], x2 = r.p[i + 2], z2 = r.p[i + 3];
        const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 10));
        for (let k = 0; k <= n; k++) put(x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n);
      }
    }
    for (const b of c.buildings || []) for (let i = 0; i < b.p.length; i += 2) putB(b.p[i], b.p[i + 1]);
  }
}
// el Guasmo Sur y el puerto (pipeline/south3.mjs): los muelles, la Base Naval, ANDEC y los patios de
// contenedores son orilla construida aunque OSM no tenga casas junto al agua
{
  const S3 = (JSON.parse(fs.readFileSync(path.join(DATA, 'places.json'))).south3) || {};
  const seg = (x1, z1, x2, z2) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 10));
    for (let k = 0; k <= n; k++) putB(x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n);
  };
  for (const k of ['andec', 'basenaval', 'puerto', 'contecon', 'capitania', 'fertisa', 'fertisa1', 'contsud', 'investmega', 'cartonera', 'cartonera2']) {
    const r = S3[k];
    if (!Array.isArray(r) || r.length < 6) continue;
    const n = r.length / 2;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; seg(r[i * 2], r[i * 2 + 1], r[j * 2], r[j * 2 + 1]); }
  }
  for (const list of Object.values(S3.quay || {})) for (const q of list) seg(q[0], q[1], q[2], q[3]);
}
const near = (g, x, z, r) => {
  const n = Math.ceil(r / G), i0 = Math.floor(x / G), j0 = Math.floor(z / G), r2 = r * r;
  for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
    const l = g.get((i0 + a) * 100003 + j0 + b);
    if (!l) continue;
    for (let k = 0; k < l.length; k += 2) { const dx = l[k] - x, dz = l[k + 1] - z; if (dx * dx + dz * dz < r2) return true; }
  }
  return false;
};
const onBorder = (x1, z1, x2, z2) =>
  (Math.abs(x1 - x2) < 0.5 && (Math.abs(x1 - B.minX) < 1 || Math.abs(x1 - B.maxX) < 1)) ||
  (Math.abs(z1 - z2) < 0.5 && (Math.abs(z1 - B.minZ) < 1 || Math.abs(z1 - B.maxZ) < 1));

// borde entre dos aguas (donde el Daule se junta con el Guayas): ni baranda ni manglar
const boxes = water.map((w) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); }
  return { p: w.p, x0, x1, z0, z1 };
});
const pip = (x, z, p) => {
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
const inWater = (x, z) => boxes.some((w) => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pip(x, z, w.p));

const out = { v: 1, polys: [] };
let total = 0, natural = 0;
water.forEach((w, wi) => {
  const n = w.p.length / 2;
  // mismos criterios que world.js: río grande con malecón, o estero (cualquier agua con más de 40 vértices)
  if (!(w.n && RIVER.test(w.n)) && n <= 40) return;
  // muestras a lo largo de todo el contorno: [borde, t0, t1, natural]
  const S = [];
  const seams = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x1 = w.p[i * 2], z1 = w.p[i * 2 + 1], x2 = w.p[j * 2], z2 = w.p[j * 2 + 1];
    const L = Math.hypot(x2 - x1, z2 - z1);
    if (L < 0.01) continue;
    const border = onBorder(x1, z1, x2, z2);
    const m = Math.max(1, Math.round(L / STEP));
    for (let k = 0; k < m; k++) {
      const t = (k + 0.5) / m, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      const nx = -(z2 - z1) / L * 6, nz = (x2 - x1) / L * 6;
      const seam = !border && inWater(x + nx, z + nz) && inWater(x - nx, z - nz);
      if (seam) { seams.push(i, round(k / m), round((k + 1) / m)); continue; }
      const nat = !border && !near(grid, x, z, ROAD_R) && !near(bgrid, x, z, BUILD_R);
      S.push([i, k / m, (k + 1) / m, nat, L / m, border]);
    }
  }
  // suavizado: rachas por longitud
  const runs = [];
  for (const s of S) {
    const last = runs[runs.length - 1];
    if (last && last.nat === s[3]) { last.items.push(s); last.len += s[4]; } else runs.push({ nat: s[3], items: [s], len: s[4] });
  }
  for (let r = 1; r < runs.length - 1; r++) if (!runs[r].nat && runs[r].len < MAX_GAP && runs[r - 1].nat && runs[r + 1].nat && !runs[r].items.some((s) => s[5])) runs[r].nat = true;
  // vuelve a juntar y quita tramos naturales cortos
  const flat = [];
  for (const r of runs) for (const s of r.items) flat.push([...s.slice(0, 3), r.nat, s[4]]);
  const runs2 = [];
  for (const s of flat) {
    const last = runs2[runs2.length - 1];
    if (last && last.nat === s[3]) { last.items.push(s); last.len += s[4]; } else runs2.push({ nat: s[3], items: [s], len: s[4] });
  }
  const spans = [];
  for (const r of runs2) {
    for (const s of r.items) total += s[4];
    if (!r.nat || r.len < MIN_NATURAL) continue;
    natural += r.len;
    for (const s of r.items) {
      const last = spans.length ? spans.slice(-3) : null;
      if (last && last[0] === s[0] && Math.abs(last[2] - s[1]) < 1e-3) spans[spans.length - 1] = round(s[2]);
      else spans.push(s[0], round(s[1]), round(s[2]));
    }
  }
  // une los pedazos de borde entre aguas
  const w2 = [];
  for (let k = 0; k < seams.length; k += 3) {
    const L = w2.length;
    if (L && w2[L - 3] === seams[k] && Math.abs(w2[L - 1] - seams[k + 1]) < 1e-3) w2[L - 1] = seams[k + 2];
    else w2.push(seams[k], seams[k + 1], seams[k + 2]);
  }
  out.polys.push({ i: wi, n: w.n, c: n, s: spans, w: w2 });
});
function round(t) { return Math.round(t * 1e4) / 1e4; }
fs.writeFileSync(path.join(DATA, 'shore.json'), JSON.stringify(out));
console.log(`shore.json: ${out.polys.length} ríos y esteros, ${Math.round(natural)} de ${Math.round(total)} m de orilla con manglar`);
for (const p of out.polys) if (p.s.length > 30) console.log(` ${p.n || 'agua ' + p.i}: ${p.s.length / 3} tramos naturales, ${p.w.length / 3} bordes entre aguas`);
