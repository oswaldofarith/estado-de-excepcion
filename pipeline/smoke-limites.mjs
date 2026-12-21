// Prueba rápida de los límites del mapa: arma el norte de Samborondón (sambonorte.js) y las urbanizaciones de la vía
// a Salitre (mocoli.js) con datos reales de data/places.json y revisa que no salgan NaN ni grupos vacíos, que estén los
// dos peajes, el redondel, el PAN, la ECOTEC y Plaza Málaga con sus claves ?en=, que Málaga 1 y 2 tengan muro y
// entrada, que debajo del PAN haya agua y que los límites de antes (peaje de Chongón, El Pantanal) sigan en los datos.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');

const THREE = await import('three');
const T = await import('../src/terrain.js');
await T.loadTerrain('public/data/');
const { Mocoli } = await import('../src/mocoli.js');
const { SamboNorte } = await import('../src/sambonorte.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
const water = read('public/data/water.json');
let bad = 0;
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c; } return c; };
const wet = (x, z) => water.some((w) => pip(x, z, w.p));
for (const k of ['terminal', 'stadiumBuilding', 'villaclub', 'aurora', 'mocoli', 'sambonorte', 'duran', 'viadaule']) if (!places[k]) { console.error('falta en places.json:', k); bad++; }
const S = places.sambonorte || {};
console.log('norte de Samborondón: peajes', (S.peajes || []).map((p) => `${p.key} ${p.lanes ? p.lanes.length : '?'} carriles`).join(', '),
  '| redondel', !!S.redondel, '| PAN', S.pan ? Math.round(S.pan.L) + ' m' : 'no', '| ECOTEC', !!S.ecotec, '| Plaza Málaga', !!S.malaga,
  '| parqueaderos', (S.parking || []).length, '| lugares', Object.keys(S.lugares || {}).length);
if (S.notes && S.notes.length) console.log('notas:', S.notes.join(' | '));
if (S.aprox && S.aprox.length) console.log('aproximado:', S.aprox.join(' | '));
for (const k of ['peajesamborondon', 'peajepan']) if (!(S.peajes || []).some((p) => p.key === k)) { console.error('falta el peaje', k); bad++; }
for (const k of ['redondel', 'pan', 'ecotec', 'malaga']) if (!S[k]) { console.error('falta', k); bad++; }
if (S.pan) { const P = S.pan, mx = (P.a[0] + P.b[0]) / 2, mz = (P.a[1] + P.b[1]) / 2; if (!wet(mx, mz)) { console.error('debajo del PAN no hay agua'); bad++; } }
// Málaga 1 y 2 en la vía a Salitre, con muro y entrada
const M = places.mocoli || {};
for (const n of ['Málaga 1', 'Málaga 2']) {
  const e = (M.etapas || []).find((q) => q.n.toLowerCase() === n.toLowerCase());
  if (!e) { console.error('falta la urbanización', n); bad++; continue; }
  if (e.u !== 'salitre') { console.error(n, 'no está en la vía a Salitre'); bad++; }
  if (e.w.length < 12) { console.error(n, 'sin muro'); bad++; }
  if (!(M.gates || []).some((g) => g.key === e.key)) { console.error(n, 'sin entrada'); bad++; }
}
const salitre = (M.etapas || []).filter((q) => q.u === 'salitre');
console.log('urbanizaciones de la vía a Salitre', salitre.length + ':', salitre.map((q) => q.n).join(', '));

for (const low of [false, true]) {
  const sites = [], solids = [], segs = [];
  const lm = { info: [], pos: {}, anim: [], lowSpec: low };
  const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg: (m, ...a) => segs.push(a) };
  world.isExcluded = (x, z) => world.exclusions.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || pip(x, z, e.p)));
  const north = {
    lm, world, places, lowSpec: low,
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    solid: (ring) => solids.push(ring),
    mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshBasicMaterial()),
  };
  const h = { sign: () => new THREE.Object3D(), put: (o, x, y, z) => { o.position.set(x, y, z); return o; }, ccw: (r) => r };
  new Mocoli(north, h);
  new SamboNorte(north, h);
  const want = ['peajesamborondon', 'peajepan', 'redondelsamborondon', 'pan', 'puentealternonorte', 'ecotecsamborondon', 'plazamalaga', 'malaga', 'viaasalitre', 'barranca', 'viaalpan', 'malaga1salitre', 'malaga2salitre', 'malaga1', 'malaga2'];
  for (const k of want) if (!lm.pos[k]) { console.error('falta la clave ?en=', k); bad++; }
  let tris = 0;
  for (const s of sites.filter((q) => q.key.startsWith('sn-') || salitre.some((e) => q.key.startsWith(e.key)))) {
    const g = s.make({ ...s });
    let verts = 0, nan = 0;
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!o.geometry) return;
      const a = o.geometry.attributes.position.array;
      verts += a.length / 3; tris += o.geometry.index ? o.geometry.index.count / 3 : a.length / 9;
      for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; }
    });
    if (!low && s.key.startsWith('sn-') && !s.key.startsWith('sn-pk')) console.log(`${s.key.padEnd(26)} ${String(verts).padStart(7)} vértices`);
    if ((!verts && !s.key.startsWith('sn-pk')) || nan) { console.error('  mal:', s.key, !verts ? 'vacío' : 'NaN'); bad++; }
  }
  for (const p of [...solids.flat(), ...segs.flat()]) if (!Number.isFinite(p)) { console.error('sólido con NaN'); bad++; break; }
  for (const [k, p] of Object.entries(lm.pos)) if (!p.every(Number.isFinite)) { console.error('?en= con NaN', k); bad++; }
  console.log(low ? 'celular:' : 'computadora:', 'sitios', sites.length, 'triángulos (norte y Salitre)', Math.round(tris));
  if (!low) {
    const nuevas = lm.info.filter((i) => i.key.startsWith('sn-') || salitre.some((e) => i.key === e.key));
    console.log('lugares nuevos', nuevas.length);
  }
}
if (bad) process.exit(1);
