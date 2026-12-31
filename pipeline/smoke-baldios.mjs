// Pruebas de los terrenos baldíos (src/baldios.js, data/baldios.json) con todo el mapa. node pipeline/smoke-baldios.mjs
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { Builder } from '../src/geom.js';
import { Baldios, sueloBaldio, tupido, monte } from '../src/baldios.js';
import { codifica, decodifica } from '../src/baldiosmask.js';
import { addRoads, removeRoads } from '../src/graph.js';

let mal = 0, avisos = 0;
const ok = (c, t) => { if (!c) { mal++; if (mal < 30) console.error('MAL', t); } };
// la escritura de la máscara va y vuelve
for (let k = 0; k < 200; k++) { const m = new Uint8Array(1600).map(() => (Math.random() < k / 200 ? 1 : 0)); ok(String(decodifica(codifica(m), 1600)) === String(m), 'máscara'); }

const D = JSON.parse(readFileSync(new URL('../public/data/baldios.json', import.meta.url)));
const dentro = (x, z, p) => { let d = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) d = !d; return d; };
const dseg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const MF = JSON.parse(readFileSync(new URL('../public/data/manifest.json', import.meta.url)));
const B = new Baldios(null); B.usa(D);

// ningún punto de la máscara cae en una casa, una calle o un área cuidada de su cuadro
const regs = {}, dir = new URL('../public/data/regions/', import.meta.url);
for (const f of readdirSync(dir)) Object.assign(regs, JSON.parse(readFileSync(new URL(f, dir))));
let pts = 0, cuadros = 0, tris = 0, maxT = 0, tm = 0;
const color = new THREE.Color('#cdc6b4');
for (const [key, t] of Object.entries(D.chunks)) {
  const [i, j] = key.split('_').map(Number), d = regs[key] || (key in MF.chunks ? null : { areas: [], roads: [], buildings: [] }), m = decodifica(t, 1600), x0 = i * 200, z0 = j * 200;
  ok(!!d, 'cuadro sin datos ' + key);
  if (!d) continue;
  cuadros++;
  const casas = (d.buildings || []).filter((b) => b.p).map((b) => { let a = 1e9, c = -1e9, e = 1e9, g = -1e9; for (let k = 0; k < b.p.length; k += 2) { a = Math.min(a, b.p[k]); c = Math.max(c, b.p[k]); e = Math.min(e, b.p[k + 1]); g = Math.max(g, b.p[k + 1]); } return [a, c, e, g, b.p]; });
  const areas = B.areas(d.areas || []).filter((a) => a.k !== 'pier');
  for (let q = 0; q < 1600; q++) {
    if (!m[q]) continue;
    pts++;
    const x = x0 + (q % 40) * 5, z = z0 + Math.floor(q / 40) * 5;
    for (const [a, c, e, g, p] of casas) if (x > a && x < c && z > e && z < g) ok(!dentro(x, z, p), `casa ${x},${z}`);
    for (const a of areas) ok(!dentro(x, z, a.p), `área ${a.k} ${a.n || ''} ${x},${z}`);
    if (q % 7 === 0) for (const r of d.roads || []) { if (r.u || r.e) continue; for (let k = 0; k + 3 < r.p.length; k += 2) if (dseg(x, z, r.p[k], r.p[k + 1], r.p[k + 2], r.p[k + 3]) < r.w / 2 + 0.5) { ok(false, `calle ${r.t} ${x},${z}`); break; } }
  }
  // el piso: números buenos, mirando arriba y tapando el cuadro entero
  const cual = B.puntos(i, j, () => false);
  if (!cual) continue;
  const b = new Builder(), t0 = performance.now(), n = sueloBaldio(b, x0, z0, cual, color);
  tm += performance.now() - t0; tris += n; maxT = Math.max(maxT, n);
  let area = 0;
  for (let k = 0; k < b.idx.length; k += 3) { const [a, c, e] = [b.idx[k] * 3, b.idx[k + 1] * 3, b.idx[k + 2] * 3], P = b.pos, ny = (P[c + 2] - P[a + 2]) * (P[e] - P[a]) - (P[c] - P[a]) * (P[e + 2] - P[a + 2]); ok(ny > 0, 'mira abajo ' + key); area += ny / 2; }
  ok(Math.abs(area - 40000) < 1, `cuadro ${key} con hueco: ${area}`);
  ok(b.uv.every(Number.isFinite), 'uv ' + key);
}
// cuánto verde y cuánta tierra
let v = 0, n = 0;
for (let k = 0; k < 40000; k++) { v += tupido((k * 37.7) % 9000, (k * 91.3) % 7000); n++; }
console.log(`${cuadros} cuadros, ${pts} puntos; piso ${Math.round(tris / cuadros)} triángulos por cuadro (máx ${maxT}), ${(tm / cuadros).toFixed(2)} ms; maleza ${Math.round((v / n) * 100)} % del lote`);
ok(v / n > 0.35 && v / n < 0.75, 'ni pelado ni cerrado');

// las matas, en varios barrios: ninguna en calle, casa ni fuera de lo baldío; y cuántas son
const scene = new THREE.Scene(), viento = { uni: { uTreeT: { value: 0 }, uTreeWind: { value: new THREE.Vector3(1, 0, 1) } } };
for (const [nom, x, z] of [['Suburbio', -6356, 3265], ['Durán', 8667, -2045], ['Terreno baldío', -678, -1711], ['norte', -6307, -11062], ['Flor de Bastión', -9588, -7913], ['Perimetral', -7000, -1500], ['Monte Sinaí', -13000, -7000]]) for (const q of [0, 1, 2]) {
  const w = { chunks: new Map(), exclusions: [], facadeQ: q, isExcluded: () => false };
  const ci = Math.floor(x / 200), cj = Math.floor(z / 200), key = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const k = `${ci + i}_${cj + j}`, d = regs[k]; if (!d) continue;
    addRoads(k, d.roads); key.push(k);
    const solid = (d.buildings || []).filter((b) => b.p).map((b) => { let a = 1e9, c = -1e9, e = 1e9, g = -1e9; for (let h = 0; h < b.p.length; h += 2) { a = Math.min(a, b.p[h]); c = Math.max(c, b.p[h]); e = Math.min(e, b.p[h + 1]); g = Math.max(g, b.p[h + 1]); } return { p: b.p, x0: a, x1: c, z0: e, z1: g }; });
    w.chunks.set(k, { key: k, i: ci + i, j: cj + j, state: 'built', solid });
  }
  const M = new Baldios(scene, { shared: viento }); M.usa(D);
  let peor = 0, cuadrosN = 0, T = performance.now();
  do { const t0 = performance.now(); M.update(w, x, z); peor = Math.max(peor, performance.now() - t0); cuadrosN++; } while (M.falta && cuadrosN < 200);
  T = performance.now() - T;
  ok(!M.falta, 'no termina de sembrar');
  let tot = 0;
  for (const c of M.celdas.values()) for (let k = 0; k < c.n; k++) {
    const px = c.xz[k * 2], pz = c.xz[k * 2 + 1]; tot++;
    ok(M.en(px, pz) >= 0.45, 'mata fuera del lote');
    for (const ch of w.chunks.values()) { for (const b of ch.solid) ok(!dentro(px, pz, b.p), `mata en casa ${px},${pz}`); for (const r of regs[ch.key].roads) if (!r.u && !r.e) for (let h = 0; h + 3 < r.p.length; h += 2) ok(dseg(px, pz, r.p[h], r.p[h + 1], r.p[h + 2], r.p[h + 3]) > r.w / 2 + 0.85, `mata en calle ${r.t} ${px},${pz}`); }
    ok([...c.m.subarray(k * 16, k * 16 + 16)].every(Number.isFinite), 'matriz');
  }
  const s = M.stats();
  console.log(`${nom} ${['baja', 'media', 'alta'][q]}: ${tot} matas, ${s.tris} triángulos, ${s.llamadas} llamadas; siembra ${cuadrosN} cuadros, ${T.toFixed(0)} ms, el peor ${peor.toFixed(1)}`);
  ok(s.tris < [9000, 45000, 220000][q], 'demasiados triángulos');
  M.olvida(w.chunks.get(`${ci}_${cj}`));
  for (const k of key) removeRoads(k);
}
console.log('modelos (triángulos):', new Baldios(scene, { shared: viento }).stats().modelos.join(', '));
process.exit(mal ? 1 : 0);
