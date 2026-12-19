// Prueba rápida (corre en GitHub Actions, con three instalado): arma los lugares de Las Malvinas, la Isla
// Trinitaria y la Perimetral sur (trinitaria.js) con datos reales de data/places.json y revisa que no salgan NaN,
// grupos vacíos ni lugares lejos de su sitio, y que el manglar de los chunks se pueda leer.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const THREE = await import('three');
const { Trinitaria } = await import('../src/trinitaria.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
const sites = [], solids = [];
const lm = { info: [], pos: {} };
const world = { exclusions: [], treeClear: [], inWater: (x, z) => x < -7000 || z > 6600 };
const north = {
  lm, world, places,
  site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
  solid: (ring) => solids.push(ring),
  mesh: (b) => new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial()),
};
const sign = () => new THREE.Object3D();
const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
new Trinitaria(north, { sign, put, ccw: (r) => r });

let bad = 0;
const S = places.trinitaria || {};
if (S.notes && S.notes.length) console.log('notas:', S.notes.join(' | '));
const wantPos = ['malvinas', 'coviem', 'mosqueteros', 'mercadohuancavilca', 'barriofertisa', 'viernessanto', 'trinitaria',
  'trinipuerto', 'tresbocas', 'puenteperimetral', 'manglar', 'intercambiador'];
for (const k of wantPos) if (!lm.pos[k]) { console.error('falta la clave ?en=', k); bad++; }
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
  console.log(`${s.key.padEnd(14)} ${String(verts).padStart(7)} vértices  ${size.x.toFixed(0)}×${size.y.toFixed(0)}×${size.z.toFixed(0)} m  centro ${s.x.toFixed(0)},${s.z.toFixed(0)}`);
  if (!verts || nan) { console.error('  mal:', !verts ? 'vacío' : 'NaN'); bad++; }
  if (Math.hypot((box.min.x + box.max.x) / 2 - s.x, (box.min.z + box.max.z) / 2 - s.z) > s.r + 20) { console.error('  lejos de su sitio'); bad++; }
}
for (const p of solids.flat()) if (!Number.isFinite(p)) { console.error('sólido con NaN'); bad++; break; }
// manglar: cuántos chunks lo tienen y que la máscara mida 16×16 bits
let mg = 0, cells = 0;
for (const f of fs.readdirSync('public/data/regions')) {
  const reg = read('public/data/regions/' + f);
  for (const c of Object.values(reg.chunks || reg)) {
    if (!c || !c.mg) continue;
    const b = Buffer.from(c.mg, 'base64');
    if (b.length !== 32) { console.error('máscara de manglar mal medida en', f); bad++; break; }
    mg++; for (const v of b) for (let i = 0; i < 8; i++) cells += (v >> i) & 1;
  }
}
console.log('sitios', sites.length, 'sólidos', solids.length, 'chunks con manglar', mg, 'celdas', cells);
console.log('claves ?en=', Object.keys(lm.pos).join(' '));
if (!mg) { console.error('no hay manglar en los chunks'); bad++; }
if (bad) process.exit(1);
