// Prueba rápida (GitHub Actions, con three instalado): arma el detalle de las calles (streets.js) en
// chunks reales del centro, del norte y del sur, y revisa que no salgan NaN, que haya aceras, líneas,
// semáforos, paradas y basureros, que ninguna parada quede junto a una estación de la Metrovía y
// cuánto tarda cada chunk.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const { Color } = await import('three');
const { Builder } = await import('../src/geom.js');
const { addStreetDetail, addStreetLamps, markMaterial, semMesh } = await import('../src/streets.js');

const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
const places = read('public/data/places.json');
const metro = places.metro || [];
const regions = ['0_-1', '-1_-1', '0_-2', '-5_-19', '-1_-3'].filter((r) => fs.existsSync(`public/data/regions/${r}.json`));
let bad = 0, chunks = 0, ms = 0, maxMs = 0;
const tot = { flat: 0, marks: 0, sem: 0, bulbs: 0, pools: 0 };
const stops = [];
// los contenedores de basura van en la acera: si pisan la calzada, los carros los atraviesan
const TACHO = ['#2e5f3a', '#3d4c5c'].map((c) => new Color(c));
let contenedores = 0, pisan = 0, conFarol = 0;
const alBorde = (x, z, roads) => {
  let m = Infinity;
  for (const r of roads) for (let i = 0; i < r.p.length - 2; i += 2) {
    const ax = r.p[i], az = r.p[i + 1], dx = r.p[i + 2] - ax, dz = r.p[i + 3] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z) - r.w / 2);
  }
  return m;
};
const nanIn = (b) => b.pos.some((v) => !Number.isFinite(v)) || b.uv.some((v) => !Number.isFinite(v));
for (const reg of regions) {
  const data = read(`public/data/regions/${reg}.json`);
  for (const [key, d] of Object.entries(data)) {
    const [ci, cj] = key.split('_').map(Number);
    const x0 = ci * 200, z0 = cj * 200, x1 = x0 + 200, z1 = z0 + 200;
    const ground = d.roads.filter((r) => !r.u && !r.e);
    const b = { flat: new Builder(), marks: new Builder(), sem: new Builder(), bulbs: new Builder(), pools: new Builder() };
    // relieve falso en la mitad de los chunks, para probar el camino con alturas
    const hfn = chunks % 2 ? (x, z) => Math.sin(x * 0.01) * 3 + Math.cos(z * 0.013) * 2 : null;
    const t0 = performance.now();
    addStreetLamps(ground, b.flat, b.bulbs, b.pools, hfn, x0, z0, x1, z1);
    const before = b.bulbs.count, faroles = b.flat.count;
    addStreetDetail(ground, { ...b, hfn, box: { x0, z0, x1, z1 }, tier: 1, metro, isFree: () => true });
    const dt = performance.now() - t0;
    ms += dt; maxMs = Math.max(maxMs, dt); chunks++;
    const calles = ground.filter((r) => r.t === 'residential' && !r.b), P = b.flat.pos, K = b.flat.col;
    for (let i = faroles; i < b.flat.count; i++) {
      if (!TACHO.some((c) => Math.abs(K[i * 3] - c.r) + Math.abs(K[i * 3 + 1] - c.g) + Math.abs(K[i * 3 + 2] - c.b) < 1e-6)) continue;
      let x = 0, z = 0, borde = Infinity; // el cuerpo es una caja: 24 vértices
      for (let k = i; k < i + 24; k++) { x += P[k * 3] / 24; z += P[k * 3 + 2] / 24; borde = Math.min(borde, alBorde(P[k * 3], P[k * 3 + 2], calles)); }
      contenedores++;
      if (borde < -0.15) pisan++;
      for (let k = 0; k < faroles; k++) if (Math.hypot(P[k * 3] - x, P[k * 3 + 2] - z) < 0.6 && P[k * 3 + 1] - P[i * 3 + 1] < 1) { conFarol++; break; }
      i += 23;
    }
    // cada parada deja un aviso iluminado (24 vértices) en bulbs
    for (let i = before; i < b.bulbs.count; i += 24) {
      let x = 0, z = 0;
      for (let k = 0; k < 24; k++) { x += b.bulbs.pos[(i + k) * 3]; z += b.bulbs.pos[(i + k) * 3 + 2]; }
      stops.push([x / 24, z / 24]);
    }
    for (const [k, bb] of Object.entries(b)) {
      tot[k] += bb.count;
      if (nanIn(bb)) { console.error('NaN en', k, key); bad++; }
      if (bb.count > 65535 * 4) { console.error('demasiados vértices en', k, key, bb.count); bad++; }
    }
    if (!b.sem.empty) { const m = semMesh(b.sem); if (!m.geometry.getAttribute('aSem')) { console.error('semáforo sin aSem'); bad++; } }
  }
}
markMaterial();
const sigHeads = tot.sem;
console.log(`chunks ${chunks} (regiones ${regions.join(' ')}), ${(ms / chunks).toFixed(1)} ms promedio, ${maxMs.toFixed(1)} ms el peor`);
console.log('vértices', JSON.stringify(tot), 'paradas', stops.length);
for (const [x, z] of stops) {
  const near = metro.find((s) => Math.hypot(s.x - x, s.z - z) < 90);
  if (near) { console.error('parada junto a la estación', near.n, x.toFixed(0), z.toFixed(0)); bad++; }
}
console.log('contenedores', contenedores, 'en la calzada', pisan, 'encima de un farol', conFarol);
if (!contenedores) { console.error('sin contenedores'); bad++; }
if (pisan) { console.error('contenedores en la calzada', pisan); bad++; }
if (conFarol > contenedores * 0.02) { console.error('contenedores encima de un farol', conFarol); bad++; }
if (!tot.marks) { console.error('sin líneas pintadas'); bad++; }
if (!sigHeads) { console.error('sin semáforos'); bad++; }
if (!stops.length) { console.error('sin paradas'); bad++; }
if (maxMs > 400) { console.error('un chunk tarda demasiado'); bad++; }
if (bad) process.exit(1);
console.log('bien');
