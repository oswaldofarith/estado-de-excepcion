// Prueba en Node de las vías de los tráileres (src/traileres.js y trailers.json): solo las vías permitidas y los
// enlaces indispensables, una sola red, y el tráfico de verdad cerca de cada vía y en otras calles grandes: ningún
// tráiler fuera, en todas se ven, ninguno desaparece a la vista, y el camión con cajón sigue saliendo.
// Uso: node pipeline/smoke-traileres.mjs
import fs from 'node:fs';
import { buildTrailers, readRoads, viaOf, VIAS } from './build-trailers.mjs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, appendChild() {}, addEventListener() {} }), addEventListener() {}, querySelector: () => null, body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} } }, getElementById: () => null };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.fetch = async () => ({ ok: false, status: 404 });
// siempre la misma suerte, para que la prueba no dependa del día
let S = 20261229; Math.random = () => { S = (S + 0x6d2b79f5) | 0; let t = Math.imul(S ^ (S >>> 15), 1 | S); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const data = new URL('../public/data/', import.meta.url);

// ---------- la red ----------
const roads = readRoads(), built = buildTrailers(roads), d = JSON.parse(fs.readFileSync(new URL('trailers.json', data), 'utf8'));
check('trailers.json está al día con las calles (si no: node pipeline/build-trailers.mjs)', JSON.stringify(built.data) === JSON.stringify(d));
const km = VIAS.map(() => 0), otros = new Set();
for (const e of built.edges) { km[e.via] += Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z) / 1000; if (!e.via && e.r.n && !/Jaramillo/.test(e.r.n) && !(/Narcisa/.test(e.r.n) && Math.hypot(e.a.x + 4020, e.a.z + 12970) < 200)) otros.add(e.r.n); }
check('están todas las vías', km.slice(1).every((k) => k > 4), VIAS.map((v, i) => `${v} ${km[i].toFixed(1)} km`).join(', '));
check('los enlaces no pasan por otra calle con nombre', otros.size === 0, [...otros].join(', '));
check('la León Febres Cordero, solo en La Aurora', built.edges.filter((e) => e.via === 3).every((e) => e.a.x < 1300 && e.a.z < -14400));
check('la 25 de Julio, solo de la Perimetral al puerto', built.edges.filter((e) => e.via === 2).every((e) => (e.a.z + e.b.z) / 2 > 5200));
check('la Francisco de Orellana, solo del puente al intercambiador de la Perimetral', built.edges.filter((e) => e.via === 6).every((e) => e.a.z < -12780));
check('la vía a la Costa, solo hasta el intercambiador de la Perimetral', built.edges.filter((e) => e.via === 7).every((e) => e.a.x < -7700));
check('la vía a Daule, solo hasta el intercambiador de la Perimetral', built.edges.filter((e) => e.via === 8).every((e) => e.a.z < -11780));
{
  const g = (n) => d.goals.findIndex((q) => q.n === n), cerca = (x, z) => { let b = 0, bd = Infinity; for (let i = 0; i < d.nodes.length; i += 2) { const q = Math.hypot(d.nodes[i] - x, d.nodes[i + 1] - z); if (q < bd) { bd = q; b = i / 2; } } return b; };
  const va = (de, a) => d.f[g(a)][typeof de === 'string' ? d.goals[g(de)].i : cerca(...de)] > 0;
  check('se va y se vuelve de La Aurora, Daule y la Costa al puerto por la Perimetral', ['La Aurora', 'Vía a Daule', 'Vía a la Costa'].every((n) => va(n, 'Puerto Marítimo') && va('Puerto Marítimo', n)));
  check('los que entran por las puntas del mapa llegan al puerto', va([-9338.3, -21204.3], 'Puerto Marítimo') && va([-23679.7, 4063.7], 'Puerto Marítimo'));
}
{
  const n = d.nodes.length / 2, out = Array.from({ length: n }, () => []);
  for (let i = 0; i < d.edges.length; i += 3) out[d.edges[i]].push(d.edges[i + 1]);
  let mal = 0, solos = 0;
  for (let i = 0; i < n; i++) {
    d.goals.forEach((g, k) => { if (d.f[k][i] > 0 && !out[i].some((j) => d.f[k][j] >= 0 && d.f[k][j] < d.f[k][i])) mal++; });
    if (!d.goals.some((g, k) => d.f[k][i] >= 0)) solos++;
  }
  check('desde cualquier punto se llega a un destino sin salirse', mal === 0 && solos === 0, `${mal} sin bajada, ${solos} sin destino`);
  check('en cada destino con retorno se puede seguir a otro', d.goals.every((g, k) => g.out || d.goals.some((h, m) => m !== k && d.f[m][g.i] > 0)));
}

// ---------- el tráfico ----------
const { loadTerrain } = await import('../src/terrain.js').catch(() => ({}));
if (loadTerrain) {
  globalThis.fetch = async (u) => { const p = new URL(String(u).replace(/^\.?\/?data\//, ''), data); if (!fs.existsSync(p)) return { ok: false }; const b = fs.readFileSync(p); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  await loadTerrain('./data/');
  globalThis.fetch = async () => ({ ok: false, status: 404 });
}
const THREE = await import('three');
const { graph, addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const { setTrailerRoads, trailerVia } = await import('../src/traileres.js');
setTrailerRoads(d);
const chunks = new Map();
for (const f of fs.readdirSync(new URL('regions/', data))) for (const [k, c] of Object.entries(JSON.parse(fs.readFileSync(new URL('regions/' + f, data), 'utf8')))) if (c.roads && c.roads.length) chunks.set(k, c.roads);
const seen = VIAS.map(() => 0);
let camiones = 0, vistos = 0;
// [lugar, x, z, vía donde se tienen que ver (0: no se ve ninguno)]
const SPOTS = [
  ['Perimetral, Bastión', -7168, -10093, 1], ['Perimetral, por la vía a la Costa', -8064, 1389, 1], ['Perimetral, sur', -4600, 5198, 1], ['la intersección con la 25 de Julio', -1403, 5506, 2],
  ['25 de Julio', -1165, 7208, 2], ['Puerto Marítimo', -2530, 9242, 2], ['La Aurora', -1580, -15459, 3], ['Vía a Salitre', 1602, -17300, 4], ['Salitre, punta del mapa', 1834, -19100, 4],
  ['Vía Samborondón', 4075, -16820, 5], ['Samborondón, punta del mapa', 6600, -17260, 5],
  ['el puente Vicente Rocafuerte', -4680, -14250, 6], ['Francisco de Orellana, antes de la Perimetral', -4496, -13530, 6],
  ['Vía a la Costa, Puerto Azul', -10908, -895, 7], ['Vía a la Costa, camino a Chongón', -14482, -565, 7], ['Vía a la Costa, punta del mapa', -23229, 3579, 7],
  ['Vía a Daule', -7230, -17100, 8], ['Vía a Daule, El Pantanal', -9166, -20895, 8],
  // por donde antes sí pasaban
  ['Vía a Daule, pasada la Perimetral', -5572.4, -6543.1, 0], ['Autopista Narcisa de Jesús', -2682, -13944, 0], ['Vía a la Costa, pasada la Perimetral', -7000, -560, 0], ['Francisco de Orellana, pasada la Perimetral', -2850, -9400, 0], ['Portete', -3500, 1140, 0], ['Túnel San Eduardo', -4850, -2500, 0], ['José de Antepara', -1700, 2600, 0],
  ['León Febres Cordero en Ciudad Celeste', 6300, -13095, 0], ['Plaza Dañín', 200, -2328, 0], ['Durán', 5670, -1990, 0],
];
for (const [name, px, pz, via] of SPOTS) {
  graph.nodes.clear(); graph.cells.clear();
  for (const [k, rs] of chunks) { const [i, j] = k.split('_').map(Number); if (Math.hypot(i * 200 + 100 - px, j * 200 + 100 - pz) < 700) addRoads(k + name, rs); }
  const fuera = new Set(), ids = new Set(), cam = new Set(), cerca = [];
  let enVia = 0;
  // en una vía permitida, si en tres minutos no pasó ninguno se mira otro rato (hasta cuatro veces): los carros salen al azar
  for (let vez = 0; vez < (via > 0 ? 4 : 1) && !enVia; vez++) {
    const world = { elev: null, blocked: () => false, collide: () => null, chunks: new Map(), metroStops: [] };
    const tr = new Traffic(new THREE.Scene(), world, { cars: 30, peds: 0, park: 0, metroBuses: 0, lowSpec: false, metro: null, metroRoutes: null });
    tr.life.spawnAny = () => {};
    const player = { pos: { x: px, z: pz }, vehicle: { pos: { x: px, z: pz }, vel: { x: 0, z: 0 }, t: { L: 4, W: 2 }, y: -99 } }; // (sin estorbar en la calle)
    const rm = tr.removeVehicle.bind(tr);
    tr.removeVehicle = (v) => { if (v.cargo && v.cargo.via) { const r = Math.hypot(v.pos.x - px, v.pos.z - pz); if (r < 125) cerca.push(Math.round(r)); } rm(v); };
    for (let t = 0; t < 180; t += 1 / 20) {
      tr.update(1 / 20, player);
      for (const v of tr.vehicles) {
        if (v.driver !== 'ai') continue;
        if (v.type === 'camion') cam.add(v);
        if (!v.t.trailer) continue;
        ids.add(v);
        const e = v.ai.edge, q = trailerVia(v.ai.from, v.ai.to);
        if (q < 0) fuera.add(e.name || e.t); else { if (viaOf({ n: e.name, t: e.t }, (e.a.z + e.b.z) / 2, (e.a.x + e.b.x) / 2) !== q) fuera.add('vía cambiada: ' + e.name); seen[q]++; if (q === via) enVia++; }
      }
    }
  }
  camiones += cam.size; vistos += ids.size;
  check(name, !fuera.size && !cerca.length && (via > 0 ? enVia > 0 : via < 0 || ids.size === 0), `${ids.size} tráileres${fuera.size ? ', fuera: ' + [...fuera].join(', ') : ''}${cerca.length ? ', desaparecen a ' + cerca.join(', ') + ' m' : ''}, ${cam.size} camiones`);
}
check('hay tráileres en todas las vías', seen.slice(1).every((n) => n > 100), seen.join(', '));
check('el camión con cajón sigue saliendo', camiones > 20, `${camiones}`);
setTrailerRoads(null);
check('sin trailers.json no sale ninguno', trailerVia({ x: d.nodes[0], z: d.nodes[1] }, { x: d.nodes[2], z: d.nodes[3] }) === -1);
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
