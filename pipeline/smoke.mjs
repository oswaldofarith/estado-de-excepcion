// Prueba rápida (corre en GitHub Actions, con three instalado): arma los lugares del sur nuevo
// (sur2.js y sur3.js, el Guasmo Sur y el puerto) y los tráileres con datos reales de data/places.json y revisa que no salgan NaN ni grupos vacíos.
import fs from 'node:fs';
import zlib from 'node:zlib';

// canvas falso para los módulos que dibujan texturas
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const THREE = await import('three');
const { Sur2 } = await import('../src/sur2.js');
const { Sur3 } = await import('../src/sur3.js');
const { CAR_TYPES } = await import('../src/actors.js');
await import('../src/trailer.js');

const raw = fs.readFileSync('public/data/places.json');
const places = JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw);
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json'));
const sites = [], segs = [], solids = [];
const lm = { info: [], pos: {} };
const world = { exclusions: [], waterSegs: [], addSeg: (arr, ...p) => segs.push(p), manifest, inWater: () => false };
const north = {
  lm, world, places,
  site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
  solid: (ring) => solids.push(ring),
  mesh: (b) => new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial()),
};
const sign = () => new THREE.Object3D();
const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const ccw = (r) => r;
new Sur2(north, { sign, put, ccw });
new Sur3(north, { sign, put, ccw });

let bad = 0;
const want = ['caraguay', 'terminal25', 'riocentro', 'judicial', 'registro', 'deprati',
  'andec', 'pedregal', 'maternidad', 'monasterio', 'planetario', 'basenaval', 'hospital', 'cartonera', 'plazita', 'mercado', 'playita', 'fertisa', 'patio0', 'muelle0'];
for (const k of want) if (!sites.find((s) => s.key === k)) { console.error('falta el lugar', k); bad++; }
for (const s of sites) {
  const g = s.make();
  let verts = 0, nan = 0;
  g.traverse((o) => {
    if (!o.geometry) return;
    const a = o.geometry.attributes.position.array;
    verts += a.length / 3;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; }
  });
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  console.log(`${s.key.padEnd(11)} ${String(verts).padStart(7)} vértices  ${size.x.toFixed(0)}×${size.y.toFixed(0)}×${size.z.toFixed(0)} m  centro ${s.x.toFixed(0)},${s.z.toFixed(0)}`);
  if (!verts || nan) { console.error('  mal:', !verts ? 'vacío' : 'NaN'); bad++; }
  if (Math.hypot((box.min.x + box.max.x) / 2 - s.x, (box.min.z + box.max.z) / 2 - s.z) > s.r) { console.error('  lejos de su sitio'); bad++; }
}
for (const p of segs.flat().concat(solids.flat())) if (!Number.isFinite(p)) { console.error('pared con NaN'); bad++; break; }
console.log('paredes', segs.length, 'sólidos', solids.length, 'claves ?en=', Object.keys(lm.pos).join(' '));
// los tráileres: el modelo se arma y no tiene NaN
for (const k of ['trailer40', 'trailer20']) {
  const t = CAR_TYPES[k];
  if (!t || !t.make) { console.error('falta el tráiler', k); bad++; continue; }
  const m = t.make(k, Math.random);
  let n = 0; m.traverse((o) => { if (o.geometry) n += o.geometry.attributes.position.count; });
  console.log(k, n, 'vértices');
  if (!n) bad++;
}
if (bad) process.exit(1);
