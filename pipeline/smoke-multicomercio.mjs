// Prueba rápida de multicomercio.js (corre en GitHub Actions, con three instalado): arma el Edificio Multicomercio
// en Cuenca y Eloy Alfaro, revisa que no salgan NaN, que todo quede dentro de la cerca, que la cerca no pise las calles
// ni las veredas por donde caminan los peatones, que tenga su ?en= y que los edificios de relleno de la manzana se quiten.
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
const { Multicomercio, MC, mcXZ } = await import('../src/multicomercio.js');
const { NIGHT } = await import('../src/fx.js');
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const solids = [];
const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg() {} };
const north = {
  lm: { pos: {}, info: [] }, world, places: {}, sites: [],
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
new Multicomercio(north, h);
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const [f0, f1, g0, g1] = MC.fence;
const fence = [mcXZ(f0, g0), mcXZ(f1, g0), mcXZ(f1, g1), mcXZ(f0, g1)].flat();
// un poco más grande, para lo que queda pegado a la cerca por afuera (conos, caballetes, letreros)
const pad = 1.4;
const outer = [mcXZ(f0 - pad, g0 - pad), mcXZ(f1 + pad, g0 - pad), mcXZ(f1 + pad, g1 + pad), mcXZ(f0 - pad, g1 + pad)].flat();
if (solids.length !== 1) fail('se esperaba un sólido (la cerca), hay', solids.length);

// las calles de la manzana y sus veredas: el peatón va a w/2 + 1.5 m del eje; la cerca no debe pisar esa línea
const regions = {};
const roadsNear = [];
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) regions[k] = c;
}
const [cx, cz] = mcXZ(...MC.center);
const near = (x, z, r) => Math.hypot(x - cx, z - cz) < r;
for (const c of Object.values(regions)) for (const r of c.roads || []) {
  if (!['Cuenca', 'Chile', 'Brasil', 'Eloy Alfaro Delgado'].includes(r.n)) continue;
  if (!r.p.some((v, i) => i % 2 === 0 && near(v, r.p[i + 1], 140))) continue;
  roadsNear.push(r);
}
if (roadsNear.length < 4) fail('no se encontraron las calles de la manzana:', roadsNear.length);
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
let walkHits = 0, roadHits = 0;
for (const r of roadsNear) for (let i = 0; i + 3 < r.p.length; i += 2) {
  const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s <= L; s += 1) {
    const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L, nx = -(bz - az) / L, nz = (bx - ax) / L;
    if (inside(x, z, fence)) roadHits++;
    for (const sd of [-1, 1]) {
      const px = x + nx * sd * (r.w / 2 + 1.5), pz = z + nz * sd * (r.w / 2 + 1.5);
      if (inside(px, pz, fence)) walkHits++;
    }
  }
}
if (roadHits) fail('la cerca encierra', roadHits, 'metros de calzada');
if (walkHits) fail('la cerca encierra', walkHits, 'metros de la línea de los peatones');

// los edificios de relleno que caen dentro de la cerca quedan quitados; los de afuera, no
let hidden = 0, kept = 0;
for (const c of Object.values(regions)) for (const b of c.buildings || []) {
  let x = 0, z = 0; const n = b.p.length / 2;
  for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
  x /= n; z /= n;
  if (!near(x, z, 120)) continue;
  const ex = world.exclusions.some((e) => Math.hypot(e.x - x, e.z - z) < e.r);
  if (inside(x, z, fence)) { if (ex) hidden++; else fail('edificio sin quitar en', x.toFixed(1), z.toFixed(1)); } else if (ex) kept++;
}
console.log('edificios quitados en la manzana', hidden, '· de afuera tapados por error', kept);
if (kept > 0) fail(kept, 'edificios de afuera de la cerca quedan tapados');

// ?en=
for (const k of ['multicomercio', 'zonadedesastre']) {
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (inside(sx, sz, fence)) fail(k, 'el punto de partida cae dentro de la cerca');
  if (Math.hypot(sx - cx, sz - cz) > 80) fail(k, 'el punto de partida queda lejos');
}
if (!north.lm.info.some((i) => i.key === 'multicomercio')) fail('falta en el mapa');

const s = north.sites.find((q) => q.key === 'multicomercio');
if (!s) fail('no se arma el Multicomercio');
else {
  const site = { ...s };
  const g = s.make(site);
  g.updateMatrixWorld(true);
  let verts = 0, meshes = 0, out = 0, nan = 0, top = 0;
  const v = new THREE.Vector3();
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes++;
    const p = m.geometry.getAttribute('position');
    if (!m.userData.text) verts += p.count;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) { nan++; continue; }
      top = Math.max(top, v.y - g.position.y);
      if (!inside(v.x, v.z, outer)) { out++; if (process.env.DEBUG && out < 30) { const dx = v.x + 150.5, dz = v.z - 1269.2; console.log('fuera', (dx * 0.9667 + dz * 0.2559).toFixed(1), (-dx * 0.2559 + dz * 0.9667).toFixed(1), (v.y - g.position.y).toFixed(1)); } }
    }
  });
  if (nan) fail(nan, 'vértices con NaN');
  if (out) fail(out, 'vértices fuera de la cerca');
  // las torres sanas llegan a unos 45 m
  if (top < 44 || top > 52) fail('altura rara:', top.toFixed(1));
  console.log('multicomercio: vértices', verts, 'mallas', meshes, 'altura', top.toFixed(1), 'm');
  if (verts > 60000) fail('demasiados vértices para el celular:', verts);
  if (meshes > 20) fail('demasiadas mallas:', meshes);
  // los focos parpadean (más de noche)
  if (!site.anim) fail('sin animación de los focos');
  else {
    const seen = new Set();
    let lampMat = null;
    g.traverse((m) => { if (m.isMesh && m.material && m.material.emissive && m.material.color.getHexString() === 'ffb31a') lampMat = m.material; });
    if (!lampMat) fail('no están los focos ámbar');
    else {
      NIGHT.value = 1;
      for (const t of [0, 0.3, 0.7, 1.0, 1.3]) { site.anim(0.016, t); seen.add(lampMat.emissiveIntensity.toFixed(2)); }
      NIGHT.value = 0;
      if (seen.size < 2) fail('los focos no parpadean');
    }
  }
  // de noche, nada del edificio brilla (está vacío)
  g.traverse((m) => { if (m.isMesh && m.material && m.material.emissive && m.material.color.getHexString() !== 'ffb31a' && m.material.emissive.getHex() !== 0 && m.material.emissiveIntensity > 0) fail('algo del edificio brilla'); });
}
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('multicomercio: todo bien');
