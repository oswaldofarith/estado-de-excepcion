// Prueba rápida del bosque de los cerros protegidos (src/bosque.js + public/data/bosque.json), en Node:
// - los modelos (cuatro especies con detalle, el medio y el lejano) sin NaN y con sus triángulos;
// - la máscara: hectáreas por cerro y que ninguna celda caiga sobre una calle o una casa del juego;
// - planta los cuadros alrededor de varios puntos de cada cerro, como el juego en compu y en celular, y cuenta
//   árboles, triángulos y llamadas de dibujo; falla si pasa del presupuesto.
// - los árboles sueltos de las laderas (trees.js) no se repiten dentro del bosque.
// Uso: node pipeline/smoke-bosque.mjs
import fs from 'node:fs';

const DATA = new URL('../public/data/', import.meta.url);
// fetch de archivos locales para terrain.js
globalThis.fetch = async (u) => {
  const p = new URL(String(u).replace(/^\.\/data\//, ''), DATA);
  if (!fs.existsSync(p)) return { ok: false, json: async () => null, arrayBuffer: async () => null };
  const b = fs.readFileSync(p);
  return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
const THREE = await import('three');
const { loadTerrain, heightAt } = await import('../src/terrain.js');
await loadTerrain('./data/');
const { Bosque, SPECIES } = await import('../src/bosque.js');
const { Forest } = await import('../src/trees.js');

let bad = 0;
const fail = (...m) => { console.error('FALLA', ...m); bad++; };
const data = JSON.parse(fs.readFileSync(new URL('bosque.json', DATA)));
const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', DATA)));

// 1. modelos
const shared = new Forest(new THREE.Scene(), { lowSpec: false });
const probe = new Bosque(new THREE.Scene(), { lowSpec: false, shared });
const geos = [...probe.geo.near.map((g, k) => [SPECIES[k].key, g]), ['medio', probe.geo.mid], ['lejos', probe.geo.far]];
for (const [k, g] of geos) {
  const p = g.attributes.position.array;
  let nan = 0, top = 0;
  for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) nan++;
  for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
  if (nan || !p.length || g.attributes.aSway.count * 3 !== p.length) fail('modelo roto', k, nan);
  console.log(`${k.padEnd(9)} alto ${top.toFixed(1)} m · ${g.index.count / 3} triángulos`);
}

// 2. la máscara
const per = {};
let cells = 0;
for (const [k, [zn]] of Object.entries(data.chunks)) {
  probe.data = data;
  const b = probe.bits(k);
  let n = 0;
  for (const v of b) n += v;
  per[data.zones[zn]] = (per[data.zones[zn]] || 0) + n;
  cells += n;
}
console.log('máscara:', Object.keys(data.chunks).length, 'cuadros,', Math.round(cells / 100), 'ha:', Object.entries(per).map(([z, n]) => `${z} ${Math.round(n / 100)} ha`).join(', '));
for (const z of data.zones) if (!per[z] || per[z] < 5000) fail('poco bosque en', z, per[z]);
// ninguna celda sobre una calle de carros o dentro de una casa
const regionsDir = new URL('regions/', DATA);
const RG = manifest.region || 4;
const regionOf = new Map();
const region = (i, j) => {
  const k = `${Math.floor(i / RG)}_${Math.floor(j / RG)}`;
  if (!regionOf.has(k)) { const f = new URL(k + '.json', regionsDir); regionOf.set(k, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}); }
  return regionOf.get(k);
};
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service']);
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const pip = (p, x, z) => { let s = false; for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) if (p[a + 1] > z !== p[b + 1] > z && x < ((p[b] - p[a]) * (z - p[a + 1])) / (p[b + 1] - p[a + 1]) + p[a]) s = !s; return s; };
let onRoad = 0, inHouse = 0, checked = 0;
for (const k of Object.keys(data.chunks)) {
  const [i, j] = k.split('_').map(Number), d = region(i, j)[k];
  if (!d) continue;
  const b = probe.bits(k);
  for (let c = 0; c < 400; c++) {
    if (!b[c]) continue;
    const x = i * 200 + ((c % 20) + 0.5) * 10, z = j * 200 + (Math.floor(c / 20) + 0.5) * 10;
    checked++;
    for (const r of d.roads) {
      if (r.u || !DRIVE.has(r.t)) continue;
      for (let q = 0; q + 3 < r.p.length; q += 2) if (segD(x, z, r.p[q], r.p[q + 1], r.p[q + 2], r.p[q + 3]) < r.w / 2 + 2) { onRoad++; q = 1e9; }
    }
    for (const bl of d.buildings) if (pip(bl.p, x, z)) inHouse++;
  }
}
console.log(`celdas revisadas ${checked}: sobre calle ${onRoad}, dentro de casa ${inHouse}`);
if (onRoad > checked * 0.001 || inHouse > 0) fail('bosque sobre calles o casas');

// 3. plantar como el juego
const world = (lowSpec) => ({ exclusions: [], treeClear: [], isExcluded: () => false, inWater: () => false });
const KX = 111320 * Math.cos((-2.1917 * Math.PI) / 180), proj = (lat, lon) => [(lon + 79.8835) * KX, (-2.1917 - lat) * 110574];
const SPOTS = {
  'Cerro Blanco (cima)': proj(-2.155, -80.02), 'Cerro Blanco (sobre la cementera)': proj(-2.166, -80.045), 'Cerro Azul (antenas)': proj(-2.165, -79.968),
  'San Eduardo': proj(-2.176, -79.936), 'Cerro Paraíso': proj(-2.179, -79.917), 'Cerro Colorado': proj(-2.076, -79.906),
};
const BUDGET = { false: 320000, true: 170000 };
for (const lowSpec of [false, true]) {
  const radius = lowSpec ? 300 : 400;
  for (const [name, [px, pz]] of Object.entries(SPOTS)) {
    const scene = new THREE.Scene(), w = world(lowSpec);
    const bq = new Bosque(scene, { lowSpec, shared });
    bq.data = data;
    w.bosque = bq;
    const t0 = performance.now();
    for (let i = Math.floor((px - radius) / 200); i <= Math.floor((px + radius) / 200); i++) for (let j = Math.floor((pz - radius) / 200); j <= Math.floor((pz + radius) / 200); j++) {
      if (Math.hypot((i + 0.5) * 200 - px, (j + 0.5) * 200 - pz) < radius + 142) bq.plant(w, { key: `${i}_${j}`, i, j });
    }
    const t1 = performance.now();
    bq.update(px, pz);
    const t2 = performance.now();
    bq.update(px + 40, pz + 40);
    const t3 = performance.now();
    const s = bq.stats();
    console.log(`${lowSpec ? 'celular' : 'compu  '} ${name.padEnd(34)} árboles ${String(s.total).padStart(5)} · cerca ${String(s.near).padStart(4)} · medio ${String(s.mid).padStart(5)} · lejos ${String(s.far).padStart(5)} · ${Math.round(s.tris / 1000)} mil triángulos · ${s.draws} llamadas · plantar ${(t1 - t0).toFixed(0)} ms, repartir ${(t2 - t1).toFixed(1)} / ${(t3 - t2).toFixed(1)} ms`);
    if (s.total < 500) fail('casi sin árboles en', name);
    if (s.tris > BUDGET[lowSpec]) fail('demasiados triángulos en', name, s.tris);
    if (s.draws > 6) fail('demasiadas llamadas de dibujo', s.draws);
    // ningún árbol flotando o enterrado
    for (const e of bq.chunks.values()) for (let i = 0; i < e.n; i++) {
      const x = e.xz[i * 2], z = e.xz[i * 2 + 1], y = e.m[i * 16 + 13];
      if (Math.abs(y - (heightAt(x, z) - 0.15)) > 0.01) { fail('árbol fuera del suelo', name, x, z); break; }
    }
  }
}

// 4. los árboles sueltos de las laderas no se repiten dentro del bosque
const f = new Forest(new THREE.Scene(), { lowSpec: false });
const wb = { exclusions: [], treeClear: [], isExcluded: () => false, inWater: () => false, bosque: probe };
const key = Object.keys(data.chunks).find((k) => { const b = probe.bits(k); return b.reduce((s, v) => s + v, 0) > 300; });
const [ki, kj] = key.split('_').map(Number);
const trees = [];
for (let n = 0; n < 200; n++) trees.push(ki * 200 + (n % 14) * 14 + 3, kj * 200 + Math.floor(n / 14) * 14 + 3);
f.plant(wb, { key }, { roads: [], buildings: [], areas: [], trees, bare: 1 }, { x0: ki * 200, z0: kj * 200, x1: ki * 200 + 200, z1: kj * 200 + 200 }, [], []);
const left = f.chunks.get(key) ? f.chunks.get(key).n : 0;
let outside = 0;
for (let n = 0; n < trees.length; n += 2) if (!probe.has(trees[n], trees[n + 1])) outside++;
console.log(`árboles sueltos en el cuadro ${key}: quedan ${left} de ${trees.length / 2} (fuera del bosque: ${outside})`);
if (left !== outside) fail('los árboles sueltos se repiten dentro del bosque');

if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('bosque: todo bien');
