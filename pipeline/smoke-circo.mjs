// Prueba rápida de circo.js (corre en GitHub Actions, con three instalado): arma el circo y la feria de la
// Joaquín Orrantia y la Av. de las Américas, mueve los juegos un rato y revisa que no salgan NaN, que tenga su ?en=,
// que todo quede dentro del terreno de OpenStreetMap y que el punto de partida no caiga dentro de un sólido.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };

// el relieve: terrain.js lo lee con fetch
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');
const T = await import('../src/terrain.js');
if (!(await T.loadTerrain('public/data/'))) console.log('sin relieve: se prueba en plano');
const THREE = await import('three');
const { Circo } = await import('../src/circo.js');
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json', 'utf8'));
const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const C = places.circo;
if (!C || !C.lot) { fail('places.json no tiene circo'); process.exit(1); }
const solids = [];
const world = { manifest, exclusions: [], treeClear: [], waterSegs: new Map(), addSeg() {}, buildMat: new THREE.MeshLambertMaterial(), mat: {} };
const north = {
  lm: { pos: {}, info: [] }, world, places, sites: [],
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
  solid(ring) { if (ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
  mesh(b, m) { return new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } if (a >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const h = {
  sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
  put: (o, x, y, z, nx, nz) => { for (const v of [x, y, z, nx, nz]) if (!Number.isFinite(v)) fail('letrero con NaN'); o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
  ccw,
};
new Circo(north, h);
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const s = north.sites.find((q) => q.key === 'circo');
if (!s) fail('no se arma el circo');
if (s && !inside(s.x, s.z, C.lot)) fail('el centro queda fuera del terreno');
if (!north.lm.info.some((i) => i.key === 'circo')) fail('falta en el mapa');
for (const k of ['circo', 'feria', 'juegosmecanicos', 'ruedamoscovita']) {
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (!inside(sx, sz, C.lot)) fail(k, 'el punto de partida queda fuera del terreno');
  if (solids.some((r) => inside(sx, sz, r))) fail(k, 'el punto de partida cae dentro de un sólido');
}
for (const [i, r] of solids.entries()) for (let k = 0; k < r.length; k += 2) if (!inside(r[k], r[k + 1], C.lot)) { fail('sólido', i, 'sale del terreno'); break; }
// los edificios de relleno que caían en la explanada quedan tapados
for (const [x, z] of C.hide || []) if (!world.exclusions.some((e) => Math.hypot(e.x - x, e.z - z) < e.r)) fail('edificio sin quitar en', x, z);
if (s) {
  const site = { ...s };
  const g = s.make(site);
  let verts = 0, meshes = 0, out = 0, nan = 0;
  const check = () => {
    g.updateMatrixWorld(true);
    out = 0;
    const v = new THREE.Vector3();
    g.traverse((m) => {
      if (!m.isMesh || m.userData.text) return;
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i += 7) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (!Number.isFinite(v.x + v.y + v.z)) nan++;
        else if (!inside(v.x, v.z, C.lot)) out++;
      }
    });
  };
  g.traverse((m) => { if (m.isMesh && !m.userData.text) { verts += m.geometry.getAttribute('position').count; meshes++; } });
  for (const t of [0, 3.7, 11.2, 40.5]) { site.anim(0.016, t); check(); if (out > 40) fail('a los', t, 's', out, 'vértices fuera del terreno'); }
  if (nan) fail(nan, 'vértices con NaN');
  console.log('circo: vértices', verts, 'mallas', meshes, 'fuera del terreno (muestra)', out);
  if (verts > 40000) fail('demasiados vértices para el celular:', verts);
  if (meshes > 60) fail('demasiadas mallas:', meshes);
}
console.log('sólidos', solids.length, 'ocultos', world.exclusions.length);
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('circo: todo bien');
