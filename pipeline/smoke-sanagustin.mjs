// Prueba rápida de sanagustin.js (corre en GitHub Actions, con three instalado): arma la Iglesia y la Unidad Educativa
// San Agustín, en Pedro Moncayo entre Urdaneta y Padre Solano, y revisa que no salgan NaN, que nada pise las calles ni
// la línea por donde caminan los peatones, que se quiten la iglesia de OSM y los edificios de relleno de la manzana (y
// nada más, ni la estación de la Metrovía), que tenga sus ?en= y que no se pase del presupuesto del celular.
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
const { SanAgustin, SA, F0, F2, wpt } = await import('../src/sanagustin.js');
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const solids = [];
const world = { exclusions: [], treeClear: [], noCampus: [], waterSegs: new Map(), addSeg() {} };
const north = {
  lm: { pos: {}, info: [] }, world, places: {}, sites: [], lowSpec: process.env.LOW === '1',
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
  solid(ring) { if (ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
  mesh(b, m) { return new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } if (a >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const signs = [];
const h = {
  sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; signs.push(text); return m; },
  put: (o, x, y, z, nx, nz) => { for (const v of [x, y, z, nx, nz]) if (!Number.isFinite(v)) fail('letrero con NaN'); o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
  ccw,
};
new SanAgustin(north, h);
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
if (solids.length < 6) fail('faltan sólidos:', solids.length);
const excluded = (x, z) => world.exclusions.some((e) => Math.hypot(e.x - x, e.z - z) < e.r && (!e.p || inside(x, z, e.p)));

// calles de alrededor: ni los sólidos ni la geometría pisan la calzada, y los sólidos dejan libre la línea de los peatones
const regions = {};
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) regions[k] = c;
}
const [cx, cz] = SA.center;
const near = (x, z, r) => Math.hypot(x - cx, z - cz) < r;
const roads = [];
for (const c of Object.values(regions)) for (const r of c.roads || []) if (r.p.some((v, i) => i % 2 === 0 && near(v, r.p[i + 1], 130))) roads.push(r);
const names = new Set(roads.map((r) => r.n));
// el campus de OSM del colegio no pone su cerco genérico (cruzaría el patio)
const camp = [];
for (const c of Object.values(regions)) for (const a of c.areas || []) if (a.k === 'campus' && a.n && a.p.some((v, i) => i % 2 === 0 && near(v, a.p[i + 1], 60))) camp.push(a.n);
if (!camp.length) fail('no encuentro el campus de OSM del colegio');
for (const n of camp) if (!world.noCampus.some((re) => re.test(n))) fail('el campus sigue con su cerco genérico:', n);
for (const n of ['Urdaneta', 'Moncayo', 'Solano']) if (![...names].some((s) => s && s.includes(n))) fail('no se encontró la calle', n);
let walkHits = 0, roadHits = 0;
for (const r of roads) for (let i = 0; i + 3 < r.p.length; i += 2) {
  const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s <= L; s += 1) {
    const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L, nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (const ring of solids) {
      if (inside(x, z, ring)) roadHits++;
      for (const sd of [-1, 1]) for (const d of [r.w / 2, r.w / 2 + 1.5]) if (inside(x + nx * sd * d, z + nz * sd * d, ring)) { walkHits++; if (process.env.DEBUG) console.log('pisa', r.n, r.w, (x + nx * sd * d).toFixed(1), (z + nz * sd * d).toFixed(1)); }
    }
  }
}
if (roadHits) fail('los sólidos encierran', roadHits, 'metros de calzada');
if (walkHits) fail('los sólidos pisan', walkHits, 'metros del borde de la calle o de la línea de los peatones');

// se quitan la iglesia de OSM y los rellenos de la manzana; la estación de la Metrovía y lo de afuera se quedan
let hidden = 0;
const hideNear = [[-431.7, -480.8], [-425.0, -457.0], [-452.4, -459.6], [-397.6, -456.0], [-419.4, -532.4], [-407.5, -527.1], [-391.3, -518.9]];
const keepNear = [[-461.3, -483.9], [-464, -531.4], [-475.9, -536.1], [-417.7, -422.6], [-404.9, -558.8]];
for (const c of Object.values(regions)) for (const b of c.buildings || []) {
  let x = 0, z = 0; const n = b.p.length / 2;
  for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
  x /= n; z /= n;
  if (!near(x, z, 140)) continue;
  const ex = excluded(x, z);
  if (ex) hidden++;
  if (hideNear.some(([a, q]) => Math.hypot(a - x, q - z) < 2) && !ex) fail('edificio sin quitar en', x.toFixed(1), z.toFixed(1));
  if (keepNear.some(([a, q]) => Math.hypot(a - x, q - z) < 2) && ex) fail('se quitó por error el edificio de', x.toFixed(1), z.toFixed(1), b.k);
  // lo que se quita tiene que caer donde ahora hay algo nuestro
  if (ex && !inside(x, z, SA.exclusion)) fail('exclusión fuera de la manzana', x.toFixed(1), z.toFixed(1));
}
console.log('edificios quitados en la manzana:', hidden);
if (hidden < 6) fail('se quitaron muy pocos edificios:', hidden);

// ?en=
for (const k of ['sanagustin', 'iglesiasanagustin', 'colegiosanagustin']) {
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (solids.some((r) => inside(sx, sz, r))) fail(k, 'el punto de partida cae dentro de un edificio');
  if (excluded(sx, sz)) fail(k, 'el punto de partida cae dentro de la manzana');
  if (Math.hypot(sx - cx, sz - cz) > 90) fail(k, 'el punto de partida queda lejos');
}
for (const k of ['sanagustin', 'colegiosanagustin']) if (!north.lm.info.some((i) => i.key === k)) fail('falta en el mapa', k);

const s = north.sites.find((q) => q.key === 'sanagustin');
if (!s) fail('no se arma San Agustín');
else {
  const g = s.make({ ...s });
  g.updateMatrixWorld(true);
  let verts = 0, tris = 0, meshes = 0, out = 0, nan = 0, top = 0, onRoad = 0;
  const v = new THREE.Vector3();
  // la geometría puede asomar un poco sobre la vereda (molduras, gradas, bolardos), pero no llegar a la calzada
  const pad = [wpt(F0, -21, -3.2), wpt(F0, 14, -3.2), [SA.exclusion[2] + 1, SA.exclusion[3] + 1.5], [SA.exclusion[4] + 1.5, SA.exclusion[5] - 1.5], wpt(F2, -2.2, 51.5), wpt(F2, -2.2, -1), wpt(F0, -21, 39)].flat();
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes++;
    const p = m.geometry.getAttribute('position');
    if (!m.userData.text) { verts += p.count; tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) { nan++; continue; }
      top = Math.max(top, v.y - g.position.y);
      if (!inside(v.x, v.z, pad)) { out++; if (process.env.DEBUG && out < 20) console.log('fuera', v.x.toFixed(1), v.z.toFixed(1), (v.y - g.position.y).toFixed(1)); }
    }
  });
  if (nan) fail(nan, 'vértices con NaN');
  if (out) fail(out, 'vértices fuera de la manzana');
  // la torre del oeste con su templete y su cruz llega a unos 38 m
  if (top < 34 || top > 42) fail('altura rara:', top.toFixed(1));
  console.log('san agustín: vértices', verts, 'triángulos', Math.round(tris), 'mallas', meshes, 'altura', top.toFixed(1), 'm', 'letreros', signs.join(' | '));
  if (tris > 60000) fail('demasiados triángulos para el celular:', tris);
  if (meshes > 10) fail('demasiadas mallas:', meshes);
  for (const t of ['UNIDAD EDUCATIVA', 'SAN AGUSTÍN']) if (!signs.includes(t)) fail('falta el letrero', t);
}
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('san agustín: todo bien');
