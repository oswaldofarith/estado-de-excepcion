// Mapa de la ciudad para la pantalla completa (tecla M): calles, parques, nombres de calles y de barrios.
// Uso: node pipeline/build-map.mjs   (después de build-chunks y build-sectors; lee public/data/regions y sectors.json)
// Salida: public/data/citymap.json
//
// El juego solo tiene en memoria las calles cerca del jugador; el mapa necesita toda la ciudad, así que aquí
// se arma una versión liviana: líneas simplificadas (Douglas-Peucker), coordenadas enteras en metros y
// cada línea guardada como primer punto y diferencias. El agua sale de water.json (ya la carga el juego).

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const DATA = new URL('../public/data/', import.meta.url);
const OUT = new URL('./citymap.json', DATA);

// clases de calle en el mapa: 0 avenidas grandes, 1 avenidas medianas, 2 calles, 3 peatonales, 4 pista del aeropuerto
const CLS = {
  motorway: 0, trunk: 0, primary: 0, motorway_link: 0, trunk_link: 0, primary_link: 0,
  secondary: 1, tertiary: 1, secondary_link: 1, tertiary_link: 1,
  residential: 2, living_street: 2, unclassified: 2, service: 2, road: 2,
  footway: 3, cycleway: 3, pedestrian: 3, steps: 3, path: 3, track: 3,
  runway: 4, taxiway: 4,
};
// áreas: p parque o bosque, c cancha, u campus o colegio, a aeropuerto, z plaza
const AREA = { park: 'p', wood: 'p', pitch: 'c', campus: 'u', airfield: 'a', apron: 'a', plaza: 'z' };

function dp(pts, tol) {
  // pts: [[x,z],...]
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const pairs = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
function enc(pts) {
  // primer punto entero y luego diferencias enteras (se acumula el redondeo para no desviarse)
  const out = [];
  let px = 0, pz = 0;
  for (const [x, z] of pts) {
    const rx = Math.round(x), rz = Math.round(z);
    if (out.length && rx === px && rz === pz) continue;
    out.push(rx - px, rz - pz);
    px = rx; pz = rz;
  }
  return out;
}

// ---------- calles ----------
const segs = []; // {c, n, p:[[x,z]...]}
const areas = [];
const seenArea = new Set();
const dir = new URL('./regions/', DATA);
for (const f of readdirSync(dir)) {
  const reg = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  for (const c of Object.values(reg)) {
    for (const r of c.roads) {
      const cl = CLS[r.t];
      if (cl === undefined) continue;
      segs.push({ c: cl, n: r.n || '', p: pairs(r.p) });
    }
    for (const a of c.areas) {
      const k = AREA[a.k];
      if (!k) continue;
      const p = pairs(a.p);
      let ar = 0;
      for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; ar += p[i][0] * p[j][1] - p[j][0] * p[i][1]; }
      ar = Math.abs(ar / 2);
      if (ar < (k === 'c' ? 150 : 400)) continue;
      // un área grande se repite en cada chunk que toca
      const id = k + a.p.slice(0, 4).join(',') + ':' + a.p.length;
      if (seenArea.has(id)) continue;
      seenArea.add(id);
      areas.push({ k, ar, p });
    }
  }
}

// los chunks parten las calles en sus bordes: se vuelven a unir los tramos de la misma calle y clase
// que comparten un extremo, para tener menos líneas y que los nombres caigan en tramos largos
const key = (q) => Math.round(q[0] * 2) + ',' + Math.round(q[1] * 2);
const ends = new Map();
const addEnd = (k, s) => { let l = ends.get(k); if (!l) ends.set(k, (l = [])); l.push(s); };
for (const s of segs) { addEnd(key(s.p[0]), s); addEnd(key(s.p[s.p.length - 1]), s); }
const used = new Set();
const lines = [];
const takeNext = (k, cur) => {
  const l = ends.get(k);
  if (!l) return null;
  const cand = l.filter((s) => !used.has(s) && s !== cur && s.c === cur.c && s.n === cur.n);
  // solo se une donde no hay cruce ambiguo (exactamente un tramo que sigue)
  return cand.length === 1 && l.filter((s) => !used.has(s) && s !== cur).length === 1 ? cand[0] : null;
};
for (const s of segs) {
  if (used.has(s)) continue;
  used.add(s);
  let pts = s.p.slice();
  // hacia adelante
  for (let nx = takeNext(key(pts[pts.length - 1]), s); nx; nx = takeNext(key(pts[pts.length - 1]), nx)) {
    used.add(nx);
    const fwd = key(nx.p[0]) === key(pts[pts.length - 1]);
    const q = fwd ? nx.p : nx.p.slice().reverse();
    pts = pts.concat(q.slice(1));
    if (pts.length > 4000) break;
  }
  // hacia atrás
  for (let nx = takeNext(key(pts[0]), s); nx; nx = takeNext(key(pts[0]), nx)) {
    if (used.has(nx)) break;
    used.add(nx);
    const fwd = key(nx.p[nx.p.length - 1]) === key(pts[0]);
    const q = fwd ? nx.p : nx.p.slice().reverse();
    pts = q.slice(0, -1).concat(pts);
    if (pts.length > 4000) break;
  }
  lines.push({ c: s.c, n: s.n, p: pts });
}

const TOL = [2, 1.5, 1.2, 1.2, 3];
const roads = [[], [], [], [], []];
for (const l of lines) {
  const e = enc(dp(l.p, TOL[l.c]));
  if (e.length >= 4) roads[l.c].push(e);
}

// ---------- nombres de calles ----------
// por calle, un nombre cada ~700 m (avenidas) o ~350 m (calles): el tramo recto más largo de cada celda
const NAME_CELL = [700, 600, 380];
const best = new Map();
for (const l of lines) {
  if (!l.n || l.c > 2) continue;
  const C = NAME_CELL[l.c];
  // tramos casi rectos (cambio de rumbo menor a ~10°) sobre la línea simplificada
  const q = dp(l.p, 4);
  for (let i = 0; i < q.length - 1;) {
    const a0 = Math.atan2(q[i + 1][1] - q[i][1], q[i + 1][0] - q[i][0]);
    let j = i + 1;
    while (j < q.length - 1) {
      const a1 = Math.atan2(q[j + 1][1] - q[j][1], q[j + 1][0] - q[j][0]);
      let da = Math.abs(a1 - a0); if (da > Math.PI) da = 2 * Math.PI - da;
      if (da > 0.17) break;
      j++;
    }
    const [ax, az] = q[i], [bx, bz] = q[j];
    i = j;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < (l.c === 2 ? 45 : 70)) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const k = l.n + '|' + Math.floor(mx / C) + ',' + Math.floor(mz / C);
    const b = best.get(k);
    if (!b || len > b.len) best.set(k, { len, mx, mz, a: Math.atan2(bz - az, bx - ax), n: l.n, c: l.c });
  }
}
const names = [];
for (const b of best.values()) {
  let a = b.a;
  if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI; // que el texto no quede de cabeza
  names.push([Math.round(b.mx), Math.round(b.mz), Math.round(a * 100), b.c, Math.round(b.len), b.n]);
}
names.sort((p, q) => p[3] - q[3] || q[4] - p[4]);

// ---------- áreas ----------
const ar = { p: [], c: [], u: [], a: [], z: [] };
for (const a of areas.sort((p, q) => q.ar - p.ar)) {
  // anillo cerrado: se parte en el punto más lejano del primero y se simplifica cada mitad
  const p = a.p, tol = a.k === 'c' ? 1 : 2.5;
  let m = 1, md = -1;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > md) { md = d; m = i; } }
  const s = dp(p.slice(0, m + 1), tol).concat(dp(p.slice(m).concat([p[0]]), tol).slice(1, -1));
  if (s.length < 3) continue;
  ar[a.k].push(enc(s));
}

// ---------- barrios ----------
// un nombre por barrio, en el centro de su contorno más grande (los puntos sin contorno van donde están)
const sectors = existsSync(new URL('./sectors.json', DATA)) ? JSON.parse(readFileSync(new URL('./sectors.json', DATA), 'utf8')) : { polys: [], pts: [] };
const byName = new Map();
for (const q of sectors.polys) {
  const p = pairs(q.p);
  let A = 0, cx = 0, cz = 0;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length, cr = p[i][0] * p[j][1] - p[j][0] * p[i][1];
    A += cr; cx += (p[i][0] + p[j][0]) * cr; cz += (p[i][1] + p[j][1]) * cr;
  }
  if (Math.abs(A) < 1) continue;
  cx /= 3 * A; cz /= 3 * A; A = Math.abs(A / 2);
  // el centroide de una figura en L puede caer afuera: entonces el centro de la caja
  const b = q.b;
  if (cx < b[0] || cx > b[2] || cz < b[1] || cz > b[3]) { cx = (b[0] + b[2]) / 2; cz = (b[1] + b[3]) / 2; }
  const prev = byName.get(q.n);
  if (!prev || A > prev.a) byName.set(q.n, { n: q.n, x: cx, z: cz, a: A });
}
for (const p of sectors.pts) if (!byName.has(p.n)) byName.set(p.n, { n: p.n, x: p.x, z: p.z, a: Math.PI * (p.r || 500) ** 2 * 0.35 });
const hoods = [...byName.values()].sort((p, q) => q.a - p.a).map((h) => [Math.round(h.x), Math.round(h.z), Math.round(h.a), h.n]);

const out = { v: 1, roads, areas: ar, names, hoods };
const s = JSON.stringify(out);
writeFileSync(OUT, s);
console.log('citymap.json', Math.round(s.length / 1024), 'KB ·', roads.map((r) => r.length).join('/'), 'líneas ·', names.length, 'nombres de calle ·', hoods.length, 'barrios ·',
  Object.entries(ar).map(([k, v]) => k + v.length).join(' '));
