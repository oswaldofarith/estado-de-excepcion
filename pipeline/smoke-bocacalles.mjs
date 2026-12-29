// Prueba de las bocacalles (src/bocacalle.js), con las calles de verdad de la ciudad y el tráfico de verdad: en el km 17 de
// la vía a Daule, con varias suertes, y en bocacalles de todo tipo repartidas por el mapa, cuenta cuánto tiempo pasan los
// carros detenidos, si quedan esperándose en ronda, cuántas veces se golpean, cuánto se salen de la calzada en la esquina,
// cuántos logran pasar y cuánto trabaja el tráfico por cuadro.
// node pipeline/smoke-bocacalles.mjs [sitios por tipo] [suertes del km 17] [parte] [partes]
// SRC=<otra copia del juego> mide esa copia (por ejemplo main, para comparar); con SRC solo informa, no exige.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const OTRA = process.env.SRC, RAIZ = OTRA ? pathToFileURL(OTRA.replace(/\/?$/, '/')) : new URL('../', import.meta.url);
const [N, SUERTES, PARTE, PARTES] = [+(process.argv[2] ?? 5), +(process.argv[3] ?? 6), +(process.argv[4] ?? 0), +(process.argv[5] ?? 1)];
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, appendChild() {}, addEventListener() {} }), addEventListener() {}, querySelector: () => null, getElementById: () => null, body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} } } };
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
console.error = () => {}; // (los modelos de los tráileres piden imágenes que en Node no existen)
let S = 1;
const suerte = (n) => { S = n | 0; };
Math.random = () => { S = (S + 0x6d2b79f5) | 0; let t = Math.imul(S ^ (S >>> 15), 1 | S); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DATA = new URL('public/data/', RAIZ), leer = (f) => JSON.parse(fs.readFileSync(new URL(f, DATA), 'utf8'));
globalThis.fetch = async (u) => { const p = new URL(String(u).replace(/^\.?\/?data\//, ''), DATA); if (!fs.existsSync(p)) return { ok: false, status: 404 }; const b = fs.readFileSync(p); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const mod = (f) => import(new URL('src/' + f, RAIZ));
await (await mod('terrain.js')).loadTerrain('./data/');
globalThis.fetch = async () => ({ ok: false, status: 404 });
const THREE = await import('three');
const { graph, addRoads } = await mod('graph.js'), { Traffic } = await mod('traffic.js'), { Vehicle } = await mod('actors.js');
(await mod('traileres.js')).setTrailerRoads(leer('trailers.json'));
const chunks = new Map();
for (const f of fs.readdirSync(new URL('regions/', DATA))) for (const [k, c] of Object.entries(leer('regions/' + f))) if (c.roads && c.roads.length) chunks.set(k, c.roads);

// ---------- los sitios: los mismos en cualquier copia ----------
for (const [k, r] of chunks) addRoads('todo' + k, r);
const cand = [];
for (const n of graph.nodes.values()) {
  const D = n.edges.filter((e) => e.drive && !e.steps && e.t !== 'service'), u = D.filter((e) => e.oneway).length;
  if (D.length > 2) cand.push({ x: n.x, z: n.z, tipo: (D.some((e) => e.major) ? 'avenida' : 'barrio') + (u === 0 ? ' doble' : u === D.length ? ' una vía' : ' mixta') });
}
suerte(99);
let casos = [];
for (const t of [...new Set(cand.map((c) => c.tipo))].sort()) {
  const L = cand.filter((c) => c.tipo === t);
  for (let q = 0, k = 0; q < 5000 && k < N; q++) { const c = L[Math.floor(Math.random() * L.length)]; if (casos.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 250)) continue; casos.push({ ...c, seg: 150 }); k++; }
}
casos.forEach((c, i) => { c.suerte = 1000 + i; });
for (let i = 0; i < SUERTES; i++) casos.push({ x: -7223, z: -17079, tipo: 'km 17 vía a Daule', seg: 300, suerte: 1 + i });
casos = casos.filter((c, i) => i % PARTES === PARTE);

const ronda = (v) => { const s = []; let o = v; while (o && o.ai && !s.includes(o)) { s.push(o); o = o.ai.blk; } return o && o.ai ? s.slice(s.indexOf(o)) : null; };
let nn = 0, ids = 0;
function corre(c) {
  graph.nodes.clear(); graph.cells.clear(); nn++;
  for (const [k, r] of chunks) { const [i, j] = k.split('_').map(Number); if (Math.hypot(i * 200 + 100 - c.x, j * 200 + 100 - c.z) < 700) addRoads(k + '#' + nn, r); }
  const calles = [...new Set([...graph.nodes.values()].flatMap((n) => n.edges))].filter((e) => e.drive && !e.steps && Math.hypot((e.a.x + e.b.x) / 2 - c.x, (e.a.z + e.b.z) / 2 - c.z) < 100 + Math.hypot(e.a.x - e.b.x, e.a.z - e.b.z) / 2);
  const fuera = (x, z) => { let m = 1e9; for (const e of calles) { const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, u = Math.max(0, Math.min(1, ((x - e.a.x) * dx + (z - e.a.z) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(e.a.x + dx * u - x, e.a.z + dz * u - z) - e.w / 2); } return m; };
  suerte(c.suerte);
  const world = { elev: null, blocked: () => false, collide: (p, q, o) => { if (o) { o.x = o.z = 0; o.hit = false; } return o || null; }, chunks: new Map(), metroStops: [], closures: [] };
  const tr = new Traffic(new THREE.Scene(), world, { cars: 30, peds: 0, park: 0, metroBuses: 0, lowSpec: false, metro: null, metroRoutes: null });
  tr.life.spawnAny = () => {};
  const p = { x: c.x, z: c.z }, player = { pos: p, vehicle: { pos: p, vel: { x: 0, z: 0 }, t: { L: 4, W: 2 }, y: -99 } };
  const r = { quietos: 0, total: 0, fila: 0, golpes: 0, fuertes: 0, pasaron: 0, esquinas: 0, salidos: 0, peor: 0, ms: 0, n: 0, mal: 0 }, M = new Map(), dt = 1 / 30, bump = Vehicle.prototype.bump;
  Vehicle.prototype.bump = function (imp, ...a) { if (Math.hypot(this.pos.x - c.x, this.pos.z - c.z) < 120) { if (imp > 1) r.golpes += 0.5; if (imp > 3) r.fuertes += 0.5; } return bump.call(this, imp, ...a); };
  for (let k = 0; k * dt < c.seg; k++) {
    const t0 = performance.now(); tr.update(dt, player); r.ms += performance.now() - t0; r.n++;
    if (k % 6) continue;
    let q = 0;
    for (const v of tr.vehicles) if (v.driver === 'ai' && v.ai) {
      const d = Math.hypot(v.pos.x - c.x, v.pos.z - c.z);
      if (!Number.isFinite(d + v.heading)) r.mal++;
      if (d < 8 && !v._ya) v._ya = 1; else if (d > 20 && v._ya === 1) { v._ya = 2; r.pasaron++; }
      if (d > 120) continue;
      r.total++;
      if (v.ai.stuck > 5) { q++; r.quietos++; }
      if (!v.t.trailer && d < 60) { // las cuatro puntas del carro, contra la calzada
        const cx = Math.cos(v.heading), cz = Math.sin(v.heading); let f = -1e9;
        for (const a of [-1, 1]) for (const b of [-1, 1]) f = Math.max(f, fuera(v.pos.x + cx * a * v.t.L / 2 - cz * b * v.t.W / 2, v.pos.z + cz * a * v.t.L / 2 + cx * b * v.t.W / 2));
        r.esquinas++; if (f > 0.5) r.salidos++; r.peor = Math.max(r.peor, f);
      }
      if (v.ai.stuck > 4) { const y = ronda(v); if (y && y.length > 1) { const id = y.map((o) => (o._n ??= ++ids)).sort().join(); M.set(id, (M.get(id) || 0) + 0.2 / y.length); } }
    }
    r.fila = Math.max(r.fila, q);
  }
  Vehicle.prototype.bump = bump;
  r.trabados = [...M.values()].filter((s) => s > 8).length;
  return r;
}
const T = {};
for (const c of casos) {
  const r = corre(c), t = (T[c.tipo] ??= { sitios: 0, conFila: 0 });
  t.sitios++; if (r.fila > 6) t.conFila++;
  for (const k in r) t[k] = k === 'peor' || k === 'fila' ? Math.max(t[k] || 0, r[k]) : (t[k] || 0) + r[k];
}
if (process.env.JSON_A) fs.writeFileSync(process.env.JSON_A, JSON.stringify(T));
const fallas = [];
for (const [k, t] of Object.entries(T)) {
  const q = (100 * t.quietos) / t.total;
  console.log(`${k} (${t.sitios}): detenidos ${q.toFixed(1)}% del tiempo, fila de hasta ${t.fila}, esperándose en ronda ${t.trabados}, golpes ${t.golpes} (fuertes ${t.fuertes}), pasaron ${t.pasaron}, con una punta fuera de la calzada ${((100 * t.salidos) / t.esquinas).toFixed(1)}% (hasta ${t.peor.toFixed(1)} m), ${(t.ms / t.n).toFixed(3)} ms por cuadro`);
  if (t.mal) fallas.push(`${k}: posiciones inválidas`);
  if (q > 5) fallas.push(`${k}: pasan detenidos el ${q.toFixed(1)}% del tiempo`);
  if (t.trabados > 1) fallas.push(`${k}: ${t.trabados} veces quedaron esperándose en ronda más de 8 segundos`);
  if (!t.pasaron) fallas.push(`${k}: no pasó ningún carro`);
}
if (OTRA) process.exit(0);
if (fallas.length) { console.log('MAL:\n' + fallas.join('\n')); process.exit(1); }
console.log('bien');
