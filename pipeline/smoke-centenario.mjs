// Prueba rápida de centenario.js (corre en GitHub Actions, con three instalado): arma el Parque Centenario con la
// Columna de los Próceres y las estatuas de los accesos, y revisa que no salgan NaN, que nada pise las calles de
// alrededor ni la línea por donde caminan los peatones, que tenga sus ?en=, que la columna tenga su altura (unos 27 m)
// y que no se pase del presupuesto del celular.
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
const { Centenario, C, P, SITES } = await import('../src/centenario.js');
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const solids = [];
const world = { exclusions: [], treeClear: [], noCampus: [], waterSegs: new Map(), addSeg() {} };
const north = {
  lm: { pos: {}, info: [], pools: (l) => { for (const q of l) if (!q.every(Number.isFinite)) fail('charco con NaN'); return null; } }, world, places: {}, sites: [], lowSpec: process.env.LOW === '1',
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
new Centenario(north, h);
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
if (solids.length < 7) fail('faltan sólidos:', solids.length);

// calles de alrededor (las de autos, no los caminos del parque)
const regions = {};
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) regions[k] = c;
}
const [cx, cz] = C;
const near = (x, z, r) => Math.hypot(x - cx, z - cz) < r;
const roads = [];
for (const c of Object.values(regions)) for (const r of c.roads || []) if (r.w >= 4 && r.p.some((v, i) => i % 2 === 0 && near(v, r.p[i + 1], 170))) roads.push(r);
const names = new Set(roads.map((r) => r.n));
for (const n of ['9 de Octubre', 'Garaycoa', 'Moncayo', 'Rendón', 'Vélez']) if (![...names].some((s) => s && s.includes(n))) fail('no se encontró la calle', n);
let walkHits = 0, roadHits = 0;
const segs = [];
for (const r of roads) for (let i = 0; i + 3 < r.p.length; i += 2) segs.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.w, r.n]);
const roadAt = (x, z, pad = 0) => segs.some(([ax, az, bx, bz, w]) => {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
  return Math.hypot(ax + dx * t - x, az + dz * t - z) < w / 2 + pad;
});
for (const [ax, az, bx, bz, w, n] of segs) {
  const L = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s <= L; s += 1) {
    const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L, nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (const ring of solids) {
      if (inside(x, z, ring)) roadHits++;
      for (const sd of [-1, 1]) for (const d of [w / 2, w / 2 + 1.5]) if (inside(x + nx * sd * d, z + nz * sd * d, ring)) { walkHits++; if (process.env.DEBUG) console.log('pisa', n, w, (x + nx * sd * d).toFixed(1), (z + nz * sd * d).toFixed(1)); }
    }
  }
}
if (roadHits) fail('los sólidos encierran', roadHits, 'metros de calzada');
if (walkHits) fail('los sólidos pisan', walkHits, 'metros del borde de la calle o de la línea de los peatones');

// ?en=
const keys = ['centenario', 'parquecentenario', 'proceres', 'columna', 'columnadelosproceres', 'aurigas', 'cronos', 'hermes', 'artesaplicadas', 'fuenteleones'];
for (const k of keys) {
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (solids.some((r) => inside(sx, sz, r))) fail(k, 'el punto de partida cae dentro de algo sólido');
  if (roadAt(sx, sz, 25)) console.log(k, 'aviso: hay calle a menos de 25 m del punto de partida (main.js lo lleva a la calle)');
  if (!near(sx, sz, 120)) fail(k, 'el punto de partida queda lejos');
  const ex = north.lm.exact && north.lm.exact[k];
  if (!ex || !Number.isFinite(ex.x + ex.z + ex.face.x + ex.face.z)) { fail('falta el punto exacto de ?en=' + k); continue; }
  if (solids.some((r) => inside(ex.x, ex.z, r))) fail(k, 'el punto exacto cae dentro de algo sólido');
  if (roadAt(ex.x, ex.z)) fail(k, 'el punto exacto cae en la calzada');
  if (!near(ex.x, ex.z, 125)) fail(k, 'el punto exacto queda lejos');
}
for (const k of ['centenario', 'aurigas', 'cronos', 'hermes', 'artesaplicadas']) if (!north.lm.info.some((i) => i.key === k)) fail('falta en el mapa', k);
// las estatuas quedan cerca de su nodo de OSM y lejos de la calzada
const osm = { cronos: [-59.4, 13.0], hermes: [-17.5, 73.1], aplicadas: [29.2, -100.1] };
for (const [k, [u, v]] of Object.entries(osm)) { const s = SITES[k]; if (Math.hypot(s.u - u, s.v - v) > 3) fail(k, 'lejos de su nodo de OSM'); }
for (const [k, s] of Object.entries(SITES)) { const [x, z] = P(s.u, s.v); if (roadAt(x, z, 2)) fail(k, 'la estatua cae en la calle'); }

for (const low of [false, true]) {
  north.lowSpec = low; signs.length = 0;
  const s = north.sites.find((q) => q.key === 'centenario');
  if (!s) { fail('no se arma el parque'); break; }
  const g = s.make({ ...s });
  g.updateMatrixWorld(true);
  let verts = 0, tris = 0, meshes = 0, nan = 0, top = 0, onRoad = 0;
  const v = new THREE.Vector3();
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes += m.userData.text ? 0 : 1;
    const p = m.geometry.getAttribute('position');
    if (!m.userData.text) { verts += p.count; tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) { nan++; continue; }
      if (near(v.x, v.z, 12)) top = Math.max(top, v.y - g.position.y);
      if (roadAt(v.x, v.z)) { onRoad++; if (process.env.DEBUG && onRoad < 20) console.log('en la calle', v.x.toFixed(1), v.z.toFixed(1), (v.y - g.position.y).toFixed(1)); }
    }
  });
  if (nan) fail(nan, 'vértices con NaN');
  if (onRoad) fail(onRoad, 'vértices sobre la calzada');
  // la columna mide unos 27 m con la Libertad y su antorcha
  if (top < 26 || top > 31) fail('altura rara de la columna:', top.toFixed(1));
  console.log(low ? 'celular:' : 'compu:', 'vértices', verts, 'triángulos', Math.round(tris), 'mallas', meshes, 'altura', top.toFixed(1), 'm', 'letreros', signs.length);
  if (tris > (low ? 45000 : 70000)) fail('demasiados triángulos:', Math.round(tris));
  if (meshes > 6) fail('demasiadas mallas:', meshes);
  for (const t of ['OLMEDO', 'VILLAMIL', 'ANTEPARA', 'FEBRES CORDERO', 'LOS AURIGAS', 'CRONOS', 'HERMES', 'ARTES APLICADAS']) if (!signs.includes(t)) fail('falta el letrero', t);
}
// en cada banca el espaldar queda detrás: el largo de la banca, a escuadra con el lado al que miran
{
  const BANCAS = (await import('../src/bancas.js')).bancas(); let n = 0, chuecas = 0;
  BANCAS.cerca(C[0], C[1], 160, (s) => { if (s.mira == null) return; n++; if (Math.abs(Math.cos(s.mira - s.a)) > 0.02) chuecas++; });
  if (n < 20 || chuecas) fail('bancas torcidas en el parque:', chuecas, 'de', n);
}
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('parque centenario: todo bien');
