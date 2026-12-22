// El Malecón 2000: la reja que lo cierra por el lado de la avenida, sus entradas y el piso de adoquines. Este script
// lee las calles y áreas de los chunks y el río (public/data/water.json) y escribe src/malecon2000-data.js con:
//   line — la línea de la reja, a OFF metros al este del eje del Malecón Simón Bolívar (vía de OSM, un sentido hacia el
//          norte), desde el cruce con la Olmedo hasta la altura del MAAC, con la distancia s por la avenida;
//   gates — las entradas (nombre, s del centro y ancho): donde no hay reja;
//   floor — el polígono del piso: de la reja a la orilla del Río Guayas;
//   holes — los jardines y bosquecitos de OSM dentro del Malecón (ahí sigue el césped, no van adoquines).
// Uso: node pipeline/malecon2000.mjs
import fs from 'node:fs';

const R = 'public/data/regions/';
const roads = [], areas = [], seen = new Set();
for (const f of fs.readdirSync(R)) {
  const [rx, rz] = f.replace('.json', '').split('_').map(Number);
  if (rx < -1 || rx > 3 || rz < -2 || rz > 2) continue;
  const d = JSON.parse(fs.readFileSync(R + f));
  for (const c of Object.values(d)) {
    for (const o of c.roads || []) { const k = 'r' + o.p.join(','); if (!seen.has(k)) { seen.add(k); roads.push(o); } }
    for (const o of c.areas || []) { const k = 'a' + o.p.join(','); if (!seen.has(k)) { seen.add(k); areas.push(o); } }
  }
}
// ---------- el eje del Malecón: se encadenan los tramos de la vía desde el cruce con la Olmedo ----------
const sb = roads.filter((r) => r.n === 'Simón Bolívar Palacios' && r.t === 'primary');
const key = (x, z) => `${x.toFixed(1)},${z.toFixed(1)}`;
const byStart = new Map();
for (const r of sb) byStart.set(key(r.p[0], r.p[1]), r);
let cur = sb.find((r) => Math.hypot(r.p[0] - 122, r.p[1] - 1004) < 3);
const axis = [];
const END = [799, -780];
while (cur) {
  for (let i = axis.length ? 2 : 0; i < cur.p.length; i += 2) axis.push([cur.p[i], cur.p[i + 1]]);
  const [lx, lz] = axis[axis.length - 1];
  if (Math.hypot(lx - END[0], lz - END[1]) < 3) break;
  cur = byStart.get(key(lx, lz));
}
const [ex, ez] = axis[axis.length - 1];
if (Math.hypot(ex - END[0], ez - END[1]) > 3) throw new Error('el eje no llega al MAAC: ' + ex + ',' + ez);
// limpia puntos casi repetidos
const ax = [axis[0]];
for (const p of axis.slice(1)) { const q = ax[ax.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.5) ax.push(p); }

// ---------- la línea de la reja: paralela al eje, del lado del río (a la derecha del sentido norte) ----------
const OFF = 9.6, FLOOR_OFF = 8.8; // la reja, y el borde del piso (pegado a la vereda de la avenida, que llega a 8.7 m)
function offsetLine(off) {
  const o = [];
  let s = 0;
  const nrm = (p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return [-dz / l, dx / l]; };
  for (let i = 0; i < ax.length; i++) {
    // normal de cada tramo vecino y su promedio (inglete), limitado para que no se dispare en las curvas cerradas
    const n1 = i > 0 ? nrm(ax[i - 1], ax[i]) : nrm(ax[0], ax[1]), n2 = i < ax.length - 1 ? nrm(ax[i], ax[i + 1]) : n1;
    let nx = n1[0] + n2[0], nz = n1[1] + n2[1];
    const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    const k = Math.min(1.4, 1 / Math.max(0.5, nx * n1[0] + nz * n1[1]));
    if (i > 0) s += Math.hypot(ax[i][0] - ax[i - 1][0], ax[i][1] - ax[i - 1][1]);
    o.push([+(ax[i][0] + nx * off * k).toFixed(2), +(ax[i][1] + nz * off * k).toFixed(2), +s.toFixed(1)]);
  }
  return [o, s];
}
const [line, total] = offsetLine(OFF);
const floorLine = offsetLine(FLOOR_OFF)[0];


// ---------- las entradas ----------
// s por la avenida de cada una: donde OSM tiene una vereda o un acceso que entra al Malecón desde la avenida
const proj = (x, z) => {
  let best = [Infinity, 0];
  for (let i = 0; i < ax.length - 1; i++) {
    const [x0, z0] = ax[i], [x1, z1] = ax[i + 1], dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L2));
    const d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
    if (d < best[0]) best = [d, line[i][2] + t * Math.sqrt(L2)];
  }
  return best[1];
};
const gates = [
  // la plaza del monumento a Olmedo, al final de la calle Olmedo: el Malecón queda abierto desde ahí hacia el sur
  { key: 'plazaolmedo', name: 'Plaza Olmedo', s: 0, w: 22 },
  { key: 'olmedo1', name: 'Olmedo 1', at: [140, 992], w: 7 },
  { key: 'olmedo2', name: 'Olmedo 2', at: [174, 970], w: 7 },
  { key: 'ccmalecon', name: 'C.C. Malecón', at: [274, 660], w: 8 },
  { key: 'aguirre', name: 'Aguirre', at: [376, 266], w: 26 },
  { key: '9deoctubre', name: '9 de Octubre', at: [428, 76], w: 16 },
  { key: 'tomasmartinez', name: 'Tomás Martínez', at: [633, -457], w: 12 },
  { key: 'loja', name: 'Loja', at: [739, -666], w: 12 },
];
for (const g of gates) { if (g.at) g.s = +proj(g.at[0], g.at[1]).toFixed(1); delete g.at; }

// ---------- el piso: de la reja a la orilla del río ----------
const water = JSON.parse(fs.readFileSync('public/data/water.json'));
const river = water.find((w) => w.n === 'Río Guayas');
const rp = river.p, rn = rp.length / 2;
const nearestV = (x, z) => { let bi = 0, bd = Infinity; for (let i = 0; i < rn; i++) { const d = Math.hypot(rp[i * 2] - x, rp[i * 2 + 1] - z); if (d < bd) { bd = d; bi = i; } } return bi; };
const S0 = floorLine[0], S1 = floorLine[floorLine.length - 1];
const i0 = nearestV(S0[0], S0[1]), i1 = nearestV(S1[0], S1[1]);
// de los dos caminos por la orilla, el más corto es el del Malecón
const walk = (a, b, dir) => { const o = []; for (let i = a; ; i = (i + dir + rn) % rn) { o.push([rp[i * 2], rp[i * 2 + 1]]); if (i === b) break; if (o.length > rn) break; } return o; };
const fw = walk(i1, i0, 1), bw = walk(i1, i0, -1);
const shore = fw.length < bw.length ? fw : bw;
// la orilla tiene muelles y escalinatas que salen al agua: van con el piso
const floor = [];
for (const p of floorLine) floor.push(p[0], p[1]);
for (const p of shore) floor.push(+p[0].toFixed(2), +p[1].toFixed(2));
// ---------- jardines y bosquecitos dentro del Malecón ----------
const inPoly = (p, x, z) => { let ins = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
const holes = [];
for (const a of areas) {
  if (!['park', 'wood', 'garden', 'grass'].includes(a.k)) continue;
  let n = 0, inside = 0;
  for (let i = 0; i < a.p.length; i += 2) { n++; if (inPoly(floor, a.p[i], a.p[i + 1])) inside++; }
  if (inside / n > 0.5) holes.push({ n: a.n || a.k, p: a.p.map((v) => +v.toFixed(1)) });
}
const out = `// Generado por pipeline/malecon2000.mjs (no editar a mano): la reja del Malecón 2000, sus entradas y el piso.
export const OFF = ${OFF};
export const TOTAL = ${total.toFixed(1)};
export const LINE = ${JSON.stringify(line)};
export const GATES = ${JSON.stringify(gates)};
export const FLOOR = ${JSON.stringify(floor)};
export const HOLES = ${JSON.stringify(holes)};
`;
fs.writeFileSync('src/malecon2000-data.js', out);
console.log('eje', ax.length, 'puntos,', total.toFixed(0), 'm; orilla', shore.length, 'puntos; huecos', holes.map((h) => h.n).join(', '));
console.log(gates.map((g) => `${g.name} s=${g.s}`).join('; '));
