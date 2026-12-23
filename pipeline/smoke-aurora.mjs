// Prueba rápida: arma las etapas de Villa Italia y La Rioja (aurora.js) con datos reales de data/places.json y
// revisa que estén todas, que no salgan NaN ni grupos vacíos, que cada etapa tenga muro y entrada, y que estén
// todas las claves ?en=.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const THREE = await import('three');
const { Aurora } = await import('../src/aurora.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
const sites = [], solids = [], segs = [];
const lm = { info: [], pos: {} };
const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg: (m, ...a) => segs.push(a) };
const north = {
  lm, world, places,
  site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
  solid: (ring) => solids.push(ring),
  mesh: (b) => new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial()),
};
const sign = () => new THREE.Object3D();
const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
new Aurora(north, { sign, put, ccw: (r) => r });

let bad = 0;
const S = places.aurora || {};
if (S.notes && S.notes.length) console.log('notas:', S.notes.join(' | '));
const ET = ['florencia', 'bari', 'genova', 'toscana', 'verona', 'napoles', 'padova', 'palermo', 'perugia', 'baypark',
  'asturias', 'bolonia', 'almeria', 'toreno', 'canaria', 'lamancha', 'lapalma', 'marbella', 'portil', 'salamanca'];
if ((S.etapas || []).length !== ET.length) { console.error('etapas:', (S.etapas || []).length, 'de', ET.length); bad++; }
for (const k of [...ET, 'villaitalia', 'larioja', 'aurora', 'redondellarioja', 'garitabolonia', 'clubbolonia', 'canchabolonia', 'casabolonia']) if (!lm.pos[k]) { console.error('falta la clave ?en=', k); bad++; }
for (const e of S.etapas || []) {
  if (e.w.length < 40) { console.error('muro muy corto en', e.n); bad++; }
  if (!(S.gates || []).some((g) => g.key === e.key)) { console.error('sin entrada:', e.n); bad++; }
}
const R = S.rioja || {};
const nb = ((R.bolonia && R.bolonia.lots) || []).length / 6, nf = (R.fach || []).length / 8;
console.log('Bolonia:', nb, 'solares con casa;', nf, 'casas con fachada de La Rioja');
if (nb < 350) { console.error('Bolonia con pocos solares:', nb); bad++; }
if (nf < 1500 || (R.fach || []).length % 8) { console.error('fachadas de La Rioja:', nf); bad++; }
for (const v of R.fach || []) if (!Number.isFinite(v)) { console.error('fachada con NaN'); bad++; break; }
let tris = 0;
for (const s of sites) {
  const g = s.make();
  let verts = 0, nan = 0, idx = 0;
  g.traverse((o) => {
    if (!o.geometry) return;
    const a = o.geometry.attributes.position.array;
    verts += a.length / 3;
    idx += o.geometry.index ? o.geometry.index.count / 3 : a.length / 9;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; }
  });
  tris += idx;
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  console.log(`${s.key.padEnd(14)} ${String(verts).padStart(7)} vértices ${String(Math.round(idx)).padStart(6)} triángulos  ${size.x.toFixed(0)}×${size.y.toFixed(0)}×${size.z.toFixed(0)} m`);
  if (!verts || nan) { console.error('  mal:', !verts ? 'vacío' : 'NaN'); bad++; }
  if (Math.hypot((box.min.x + box.max.x) / 2 - s.x, (box.min.z + box.max.z) / 2 - s.z) > s.r + 20) { console.error('  lejos de su sitio'); bad++; }
}
for (const p of [...solids.flat(), ...segs.flat()]) if (!Number.isFinite(p)) { console.error('sólido con NaN'); bad++; break; }
console.log('sitios', sites.length, 'triángulos si se arman todos', Math.round(tris), 'tramos de muro', segs.length, 'sólidos', solids.length);
console.log('claves ?en=', Object.keys(lm.pos).join(' '));
if (bad) process.exit(1);
