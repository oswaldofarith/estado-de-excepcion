// Prueba rápida: arma la Vía a la Costa del km 10 al peaje de Chongón (costa2.js) con datos reales de data/places.json
// y revisa que no salgan NaN ni grupos vacíos, que cada urbanización tenga muro y entrada, que Holcim, las canteras,
// Puerto Hondo, el peaje y Chongón tengan su modelo y que estén las claves ?en= de lo que sí está. Lo que OSM todavía
// no trae sale en las notas, no como error.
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
const { Costa2 } = await import('../src/costa2.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
let bad = 0;
for (const low of [false, true]) {
  const sites = [], solids = [], segs = [];
  const lm = { info: [], pos: {}, anim: [], lowSpec: low };
  const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg: (m, ...a) => segs.push(a) };
  const north = {
    lm, world, places, lowSpec: low,
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    solid: (ring) => solids.push(ring),
    mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshBasicMaterial()),
  };
  const sign = () => new THREE.Object3D();
  const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  new Costa2(north, { sign, put, ccw: (r) => r });
  const S = places.costa2 || {};
  if (!low && S.notes && S.notes.length) console.log('notas:', S.notes.join(' | '));
  if (!low && S.aprox && S.aprox.length) console.log('aproximado:', S.aprox.join(', '));
  if (!(S.etapas || []).length) { console.error('sin urbanizaciones en la Vía a la Costa'); bad++; }
  for (const e of S.etapas || []) {
    if (e.w.length < 40) { console.error('muro muy corto en', e.n); bad++; }
    if (!(S.gates || []).some((g) => g.key === e.key)) { console.error('sin entrada:', e.n); bad++; }
  }
  const want = [];
  for (const [k, en] of [['holcim', 'holcim'], ['ph', 'puertohondo'], ['peaje', 'peaje'], ['chongon', 'chongon']]) if (S[k]) want.push(en);
  for (const Q of S.quarries || []) want.push(Q.k);
  for (const k of ['terranostra', 'costasol', 'farodelporto', 'viadivento', 'cerroblanco']) want.push(k);
  for (const k of want) if (!lm.pos[k]) { console.error('falta la clave ?en=', k); bad++; }
  const keys = new Set(sites.map((s) => s.key));
  for (const k of ['c2-holcim', 'c2-ph', 'c2-peaje', 'c2-chongon']) if (!keys.has(k)) { console.error('falta el sitio', k); bad++; }
  let tris = 0;
  for (const s of sites) {
    const g = s.make({ ...s });
    let verts = 0, nan = 0, idx = 0;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], v = new THREE.Vector3();
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!o.geometry) return;
      const a = o.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) { v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(o.matrixWorld); for (let k = 0; k < 3; k++) { const c = [v.x, v.y, v.z][k]; if (c < mn[k]) mn[k] = c; if (c > mx[k]) mx[k] = c; } }
      verts += a.length / 3;
      idx += o.geometry.index ? o.geometry.index.count / 3 : a.length / 9;
      for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; }
    });
    tris += idx;
    if (!low && !/^c2-c2-/.test(s.key)) {
      console.log(`${s.key.padEnd(22)} ${String(verts).padStart(7)} vértices ${String(Math.round(idx)).padStart(6)} triángulos  ${(mx[0] - mn[0]).toFixed(0)}×${(mx[1] - mn[1]).toFixed(0)}×${(mx[2] - mn[2]).toFixed(0)} m  y ${mn[1].toFixed(0)}..${mx[1].toFixed(0)}`);
    }
    if (!low && Math.hypot((mn[0] + mx[0]) / 2 - s.x, (mn[2] + mx[2]) / 2 - s.z) > s.r + 40) { console.error('  lejos de su sitio', s.key); bad++; }
    if (!verts || nan) { console.error('  mal:', s.key, !verts ? 'vacío' : 'NaN'); bad++; }
  }
  for (const p of [...solids.flat(), ...segs.flat()]) if (!Number.isFinite(p)) { console.error('sólido con NaN'); bad++; break; }
  for (const [k, p] of Object.entries(lm.pos)) if (!p.every(Number.isFinite)) { console.error('?en= con NaN', k); bad++; }
  console.log(low ? 'celular:' : 'computadora:', 'sitios', sites.length, 'triángulos si se arman todos', Math.round(tris), 'tramos de muro', segs.length, 'sólidos', solids.length, 'lugares', lm.info.length);
  if (!low) console.log('claves ?en=', Object.keys(lm.pos).join(' '));
}
if (bad) process.exit(1);
