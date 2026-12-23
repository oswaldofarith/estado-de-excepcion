// Red de calles de toda la ciudad para calcular la ruta al destino (src/ruta.js).
// Uso: node pipeline/build-routes.mjs   (después de build-chunks; lee public/data/regions)
// Salida: public/data/rutas.json. También corre antes de cada «npm run build» (prebuild), para que la red
// nunca quede vieja respecto a las calles del juego.
//
// El juego solo tiene en memoria las calles cerca del jugador, y el mapa grande (citymap.json) guarda líneas
// simplificadas que ya no se tocan en los cruces. Aquí se arma la red completa: los tramos de los chunks se unen
// por sus puntos compartidos y cada cadena entre dos cruces queda como una sola arista con su forma simplificada.
//
// Formato: { v, n, g: { "<clase + 8 si es de una vía>": [x0, z0, n, dx, dz, ...] } }
//   · coordenadas enteras en metros; el primer punto de cada arista va como diferencia con el primer punto de la
//     arista anterior del mismo grupo, luego cuántos puntos más tiene y las diferencias de cada uno;
//   · clases: 0 avenidas grandes, 1 avenidas medianas, 2 calles, 3 vías de servicio, 4 solo a pie;
//   · una arista de una vía se recorre en el orden en que están sus puntos.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const DATA = new URL('../public/data/', import.meta.url);
const OUT = new URL('./rutas.json', DATA);

const CLS = {
  motorway: 0, trunk: 0, primary: 0, motorway_link: 0, trunk_link: 0, primary_link: 0,
  secondary: 1, tertiary: 1, secondary_link: 1, tertiary_link: 1,
  residential: 2, living_street: 2, unclassified: 2, road: 2,
  service: 3,
  footway: 4, cycleway: 4, pedestrian: 4, steps: 4, path: 4, track: 4,
};
const TOL = [1.6, 1.4, 1.2, 1.2, 1.2]; // simplificación de la forma (m)

// ---------- tramos de todos los chunks ----------
const nodeId = new Map(); // "x,z" -> id
const nx = [], nz = [];
const idOf = (x, z) => {
  const k = x + ',' + z;
  let i = nodeId.get(k);
  if (i === undefined) { i = nx.length; nodeId.set(k, i); nx.push(x); nz.push(z); }
  return i;
};
const segKey = new Map(); // "a,b" (a<b) -> índice del tramo
const sa = [], sb = [], sf = []; // extremos y marcas (clase + 8 de una vía); de una vía: de a hacia b
const dir = new URL('./regions/', DATA);
for (const f of readdirSync(dir)) {
  const reg = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  for (const c of Object.values(reg)) {
    for (const r of c.roads) {
      const cl = CLS[r.t];
      if (cl === undefined) continue;
      const ow = r.o && cl < 4 ? 8 : 0;
      for (let i = 0; i < r.p.length - 2; i += 2) {
        const a = idOf(r.p[i], r.p[i + 1]), b = idOf(r.p[i + 2], r.p[i + 3]);
        if (a === b) continue;
        const k = a < b ? a + ',' + b : b + ',' + a;
        const j = segKey.get(k);
        if (j === undefined) { segKey.set(k, sa.length); sa.push(a); sb.push(b); sf.push(cl | ow); continue;}
        // el mismo tramo dos veces (dos chunks o dos vías encimadas): queda la mejor clase; si una es de doble vía, doble vía
        const cur = sf[j], sameDir = sa[j] === a;
        const cl2 = Math.min(cur & 7, cl);
        const ow2 = (cur & 8) && ow && sameDir ? 8 : 0;
        sf[j] = cl2 | ow2;
      }
    }
  }
}

// ---------- cadenas entre cruces ----------
const N = nx.length, S = sa.length;
const deg = new Uint32Array(N);
for (let i = 0; i < S; i++) { deg[sa[i]]++; deg[sb[i]]++; }
const start = new Uint32Array(N + 1);
for (let i = 0; i < N; i++) start[i + 1] = start[i] + deg[i];
const fill = start.slice(0, N), adj = new Uint32Array(S * 2);
for (let i = 0; i < S; i++) { adj[fill[sa[i]]++] = i; adj[fill[sb[i]]++] = i; }
// un punto es de paso (no es cruce) si lo tocan exactamente dos tramos de la misma clase y sentido
const pass = new Uint8Array(N);
for (let n = 0; n < N; n++) {
  if (deg[n] !== 2) continue;
  const s1 = adj[start[n]], s2 = adj[start[n] + 1];
  if (sf[s1] !== sf[s2]) continue;
  if (sf[s1] & 8) { // de una vía: uno llega y el otro sale
    const in1 = sb[s1] === n, in2 = sb[s2] === n;
    if (in1 === in2) continue;
  }
  pass[n] = 1;
}
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = L > 0.01 ? Math.abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L : Math.hypot(pts[i][0] - ax, pts[i][1] - az);
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const used = new Uint8Array(S);
const edges = []; // {f, n:[ids de nodo en orden]}
const walk = (s0, from) => {
  // sigue desde el tramo s0, saliendo del nodo «from», hasta un cruce
  const ids = [from];
  let s = s0, n = from;
  for (;;) {
    used[s] = 1;
    n = sa[s] === n ? sb[s] : sa[s];
    ids.push(n);
    if (!pass[n] || n === from) break;
    const t = adj[start[n]] === s ? adj[start[n] + 1] : adj[start[n]];
    if (used[t]) break;
    s = t;
  }
  return ids;
};
for (let n = 0; n < N; n++) {
  if (pass[n]) continue;
  for (let k = start[n]; k < start[n + 1]; k++) {
    const s = adj[k];
    if (used[s]) continue;
    const f = sf[s];
    const ids = walk(s, n);
    // de una vía: los puntos van en el sentido de circulación
    if ((f & 8) && sa[s] !== n) ids.reverse();
    edges.push({ f, ids });
  }
}
// vueltas cerradas sin ningún cruce (una rotonda suelta)
for (let s = 0; s < S; s++) {
  if (used[s]) continue;
  const f = sf[s];
  const ids = walk(s, sa[s]);
  edges.push({ f, ids });
}

// ---------- coordenadas enteras: dos cruces distintos no pueden caer en el mismo metro ----------
const isEnd = new Uint8Array(N);
for (const e of edges) { isEnd[e.ids[0]] = 1; isEnd[e.ids[e.ids.length - 1]] = 1; }
const rx = new Int32Array(N), rz = new Int32Array(N);
const taken = new Set();
let moved = 0;
for (let n = 0; n < N; n++) {
  rx[n] = Math.round(nx[n]); rz[n] = Math.round(nz[n]);
  if (!isEnd[n]) continue;
  if (taken.has(rx[n] + ',' + rz[n])) {
    moved++;
    search: for (let r = 1; r < 4; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (!taken.has((rx[n] + i) + ',' + (rz[n] + j))) { rx[n] += i; rz[n] += j; break search; }
    }
  }
  taken.add(rx[n] + ',' + rz[n]);
}

// ---------- salida ----------
const groups = {};
let pts = 0, km = 0;
const list = edges.map((e) => {
  const raw = e.ids.map((i) => [nx[i], nz[i]]);
  for (let i = 1; i < raw.length; i++) km += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]) / 1000;
  // se simplifica la forma real y luego se redondea; los extremos usan la coordenada única de su cruce
  const keep = dp(raw.map((p, i) => [p[0], p[1], e.ids[i]]), TOL[e.f & 7]);
  const p = [];
  keep.forEach((q, i) => {
    const end = i === 0 || i === keep.length - 1;
    const x = end ? rx[q[2]] : Math.round(q[0]), z = end ? rz[q[2]] : Math.round(q[1]);
    if (!end && p.length && p[p.length - 2] === x && p[p.length - 1] === z) return;
    p.push(x, z);
  });
  // un punto intermedio que cayó sobre el cruce final se quita
  while (p.length > 4 && p[p.length - 4] === p[p.length - 2] && p[p.length - 3] === p[p.length - 1]) p.splice(p.length - 4, 2);
  return { f: e.f, p };
}).filter((e) => e.p.length >= 4 && !(e.p.length === 4 && e.p[0] === e.p[2] && e.p[1] === e.p[3]));
// orden por celdas de 500 m, para que las diferencias entre aristas vecinas sean chicas
list.sort((a, b) => (Math.floor(a.p[0] / 500) - Math.floor(b.p[0] / 500)) || (Math.floor(a.p[1] / 500) - Math.floor(b.p[1] / 500)) || a.p[0] - b.p[0] || a.p[1] - b.p[1]);
for (const e of list) {
  const g = groups[e.f] || (groups[e.f] = { o: [], x: 0, z: 0 });
  g.o.push(e.p[0] - g.x, e.p[1] - g.z, e.p.length / 2 - 1);
  g.x = e.p[0]; g.z = e.p[1];
  for (let i = 2; i < e.p.length; i += 2) g.o.push(e.p[i] - e.p[i - 2], e.p[i + 1] - e.p[i - 1]);
  pts += e.p.length / 2;
}
const out = { v: 1, n: list.length, g: Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.o])) };
const s = JSON.stringify(out);
writeFileSync(OUT, s);
console.log('rutas.json', Math.round(s.length / 1024), 'KB ·', list.length, 'aristas ·', pts, 'puntos ·', Math.round(km), 'km ·', S, 'tramos de', N, 'puntos ·', moved, 'cruces corridos');
