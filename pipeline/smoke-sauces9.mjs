// Prueba rápida de Sauces 9 con más detalle (pipeline/sauces9.mjs → src/sauces9.js; corre en GitHub Actions, con three
// instalado): revisa los datos (casas, bloques en U y frentes con reja dentro del sector, nada encima de la UPC ni de las
// calles), arma la antena, el parque y la explanada, decora cada chunk de Sauces 9 (patios, postes de las peatonales,
// puestos y carros de los parqueaderos) y revisa que no salgan NaN y que existan ?en=parquesauces9 y ?en=mercadosauces9.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');
const T = await import('../src/terrain.js');
if (!(await T.loadTerrain('public/data/'))) console.log('sin relieve: se prueba en plano');
const THREE = await import('three');
const { Builder } = await import('../src/geom.js');
const { Sauces9 } = await import('../src/sauces9.js');
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };

const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));
const S = places.sauces9;
if (!S) { console.error('FALLA places.sauces9 no existe'); process.exit(1); }
console.log('datos:', JSON.stringify(S.stats));
if (!(S.stats.houses > 1500)) fail('muy pocas casas:', S.stats.houses);
if (!(S.stats.blocks >= 15)) fail('muy pocos bloques en U:', S.stats.blocks);
if (!(S.stats.fronts > 1000)) fail('muy pocos frentes con reja:', S.stats.fronts);
for (const k of ['ring', 'ant', 'upc', 'park', 'expl', 'parkC', 'explC', 'marketC']) if (!S[k] || !S[k].every(Number.isFinite)) fail('falta o tiene NaN:', k);

const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const cen = (p) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / (p.length / 2), z / (p.length / 2)]; };

// los chunks de Sauces 9
const chunks = {};
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) {
    const [i, j] = k.split('_').map(Number);
    const x = i * 200 + 100, z = j * 200 + 100;
    if (x > -1800 && x < -400 && z > -7400 && z < -5900) chunks[k] = c;
  }
}
// casas generadas dentro del sector: ninguna cerca de la UPC, ninguna sobre una calle de autos
const [ux, uz] = S.upc;
const segs = [];
for (const c of Object.values(chunks)) for (const r of c.roads || []) if (r.w >= 5 && !['footway', 'pedestrian', 'path', 'steps'].includes(r.t)) for (let i = 0; i + 3 < r.p.length; i += 2) segs.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.w]);
const roadAt = (x, z) => segs.some(([ax, az, bx, bz, w]) => {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
  return Math.hypot(ax + dx * t - x, az + dz * t - z) < w / 2 - 0.5;
});
let gen = 0, nearUpc = 0, onRoad = 0, blocks = 0;
for (const c of Object.values(chunks)) for (const b of c.buildings || []) {
  const [x, z] = cen(b.p);
  if (!inside(x, z, S.ring) || !b.g) continue;
  gen++;
  if (b.u9) blocks++;
  if (b.p.some((v) => !Number.isFinite(v))) fail('casa con NaN');
  if (Math.hypot(x - ux, z - uz) < 14) nearUpc++;
  if (roadAt(x, z)) onRoad++;
}
console.log('casas y bloques generados en el sector:', gen, '· partes de bloques en U:', blocks);
if (nearUpc) fail(nearUpc, 'casas a menos de 14 m de la UPC de Sauces 9');
if (onRoad) fail(onRoad, 'casas encima de una calle');
if (blocks !== S.stats.blocks * 3) fail('cada bloque en U debe tener 3 partes:', blocks, 'para', S.stats.blocks);

// el módulo del juego
const world = { exclusions: [], treeClear: [], chunkHooks: [], facadeQ: 1, waterSegs: new Map(), addSeg() {}, blocked: () => false };
const solids = [];
const north = {
  lm: { pos: {}, info: [] }, world, places, sites: [], lowSpec: false,
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
  solid(ring) { if (ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
  mesh(b) { return new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } if (a >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
new Sauces9(north, { sign: () => new THREE.Object3D(), put: (o) => o, ccw });
const nanIn = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { n++; break; } } }); return n; };
for (const k of ['antena-sauces9', 'parque-sauces9', 'explanada-sauces9']) {
  const s = north.sites.find((q) => q.key === k);
  if (!s) { fail('falta el lugar', k); continue; }
  const o = s.make();
  let tris = 0; o.traverse((m) => { if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  console.log(k, Math.round(tris), 'triángulos');
  if (nanIn(o)) fail(k, 'tiene NaN');
  if (!tris) fail(k, 'sale vacío');
}
for (const k of ['parquesauces9', 'mercadosauces9']) {
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (!inside(sx, sz, S.ring)) fail(k, 'el punto de partida queda fuera de Sauces 9');
  if (!inside(sx, sz, S.expl)) fail(k, 'el punto de partida no está en la explanada');
  if (solids.some((r) => inside(sx, sz, r))) fail(k, 'el punto de partida cae dentro de algo sólido');
  for (const c of Object.values(chunks)) for (const b of c.buildings || []) if (inside(sx, sz, b.p)) fail(k, 'el punto de partida cae dentro de un edificio');
  console.log('?en=' + k, sx.toFixed(1), sz.toFixed(1));
}
if (!north.lm.info.some((i) => i.key === 'parquesauces9')) fail('el parque no está en el mapa');

// decorado por chunk
let parts = 0, glow = 0, used = 0;
for (const [k, d] of Object.entries(chunks)) {
  const [i, j] = k.split('_').map(Number);
  const flat = new Builder(), bulbs = new Builder();
  for (const h of world.chunkHooks) h(d, null, { x0: i * 200, z0: j * 200, x1: i * 200 + 200, z1: j * 200 + 200, flat, bulbs, hfn: null, gen: [], key: k, isFree: () => true });
  if (flat.count) {
    used++;
    const g = flat.build();
    const a = g.attributes.position.array;
    for (let q = 0; q < a.length; q++) if (!Number.isFinite(a[q])) { fail('decorado con NaN en', k); break; }
    parts += a.length / 3;
  }
  if (bulbs.count) glow++;
}
console.log('chunks decorados:', used, '· vértices:', parts, '· con luces:', glow);
if (used < 10) fail('muy pocos chunks decorados');
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
