// Prueba rápida de seminario.js (corre en GitHub Actions, con three instalado): arma la Catedral Metropolitana, el
// Parque Seminario con el monumento a Bolívar y el Unipark Hotel, y revisa que no salgan NaN, que nada pise la calzada
// ni la línea por donde caminan los peatones, que los sólidos dejen libres los senderos del parque, que se quiten solo
// los edificios de relleno junto a la nave (y no la catedral, el Unipark ni The Park Hotel), que tenga sus ?en= y que no
// se pase del presupuesto del celular.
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
const { Seminario, SEM } = await import('../src/seminario.js');
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const solids = [];
const world = { exclusions: [], treeClear: [], nameHooks: [], areaHooks: [], waterSegs: new Map(), addSeg() {} };
const north = {
  lm: { pos: { seminario: [39.4, 336.1], bolivar: [33.8, 328.9] }, info: [{ key: 'catedral', name: 'x', desc: 'x', r: 35, x: -52.7, z: 319.7 }, { key: 'seminario', name: 'x', desc: 'x', r: 55, x: 39.4, z: 336.1 }] },
  world, places: {}, sites: [], lowSpec: process.env.LOW === '1',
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
new Seminario(north, h);
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
if (solids.length < 4) fail('faltan sólidos:', solids.length);
const excluded = (x, z) => world.exclusions.some((e) => Math.hypot(e.x - x, e.z - z) < e.r && (!e.p || inside(x, z, e.p)));

const regions = {};
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) regions[k] = c;
}
const [cx, cz] = SEM.center;
const near = (x, z, r) => Math.hypot(x - cx, z - cz) < r;
const roads = [], seen = new Set();
for (const c of Object.values(regions)) for (const r of c.roads || []) {
  if (!r.p.some((v, i) => i % 2 === 0 && near(v, r.p[i + 1], 140))) continue;
  const k = r.p.join(','); if (seen.has(k)) continue; seen.add(k); roads.push(r);
}
const drive = roads.filter((r) => r.w >= 5 && !/Ciclov/i.test(r.n || ''));
const foot = roads.filter((r) => r.w < 5 && !r.n);
const names = new Set(roads.map((r) => r.n));
for (const n of ['Chimborazo', 'Chile', 'Ballén', 'Agosto']) if (![...names].some((s) => s && s.includes(n))) fail('no se encontró la calle', n);
let walkHits = 0, roadHits = 0, footHits = 0;
const each = (r, fn) => { for (let i = 0; i + 3 < r.p.length; i += 2) { const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 1e-6) continue; for (let s = 0; s <= L; s += 1) fn(ax + ((bx - ax) * s) / L, az + ((bz - az) * s) / L, -(bz - az) / L, (bx - ax) / L); } };
for (const r of drive) each(r, (x, z, nx, nz) => {
  for (const ring of solids) {
    if (inside(x, z, ring)) roadHits++;
    for (const sd of [-1, 1]) for (const d of [r.w / 2, r.w / 2 + 1.5]) if (inside(x + nx * sd * d, z + nz * sd * d, ring)) { walkHits++; if (process.env.DEBUG) console.log('pisa', r.n, (x + nx * sd * d).toFixed(1), (z + nz * sd * d).toFixed(1)); }
  }
});
for (const r of foot) each(r, (x, z) => { if (near(x, z, 100)) for (const ring of solids) if (inside(x, z, ring)) { footHits++; if (process.env.DEBUG) console.log('sendero', x.toFixed(1), z.toFixed(1)); } });
if (roadHits) fail('los sólidos encierran', roadHits, 'metros de calzada');
if (walkHits) fail('los sólidos pisan', walkHits, 'metros del borde de la calle o de la línea de los peatones');
if (footHits) fail('los sólidos tapan', footHits, 'metros de los senderos del parque');

// edificios: se quitan los de relleno junto a la nave; la catedral (su planta queda como sólido), el Unipark y The Park
// Hotel se quedan; El Sagrario se oculta con su gancho
let hidden = 0;
const mustHide = [[-40.9, 293.7], [-52.0, 342.7]];
const mustKeep = [[-70.1, 311.8], [56.4, 274.5], [73.3, 271.3], [-52.7, 319.6], [15.6, 262.6], [28.2, 263.8], [-111.1, 302.1]];
for (const c of Object.values(regions)) for (const b of c.buildings || []) {
  let x = 0, z = 0; const n = b.p.length / 2;
  for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
  x /= n; z /= n;
  if (!near(x, z, 160)) continue;
  const ex = excluded(x, z);
  if (ex) hidden++;
  if (mustHide.some(([a, q]) => Math.hypot(a - x, q - z) < 2) && !ex) fail('edificio sin quitar en', x.toFixed(1), z.toFixed(1));
  if (mustKeep.some(([a, q]) => Math.hypot(a - x, q - z) < 2) && ex) fail('se quitó por error el edificio de', x.toFixed(1), z.toFixed(1), b.n || '');
}
console.log('edificios quitados:', hidden);
if (hidden !== 2) fail('se quitaron', hidden, 'edificios (deberían ser 2)');
if (!world.nameHooks.some((k) => k.re.test('Unipark'))) fail('el Unipark de OSM sigue con su edificio genérico');
// el gancho de la catedral en landmarks.js ya no arma el modelo viejo
const lmSrc = fs.readFileSync('src/landmarks.js', 'utf8');
if (/cathedral\(b\)|seminarioPark|equestrian\(\)/.test(lmSrc)) fail('landmarks.js todavía arma la catedral, el parque o el Bolívar viejos');

// ?en=
for (const k of ['catedral', 'catedralmetropolitana', 'parqueseminario', 'parquedelasiguanas', 'iguanas', 'estatuabolivar', 'monumentobolivar', 'unipark', 'uniparkhotel', 'unicentro', 'seminario', 'bolivar']) {
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (solids.some((r) => inside(sx, sz, r))) fail(k, 'el punto de partida cae dentro de algo sólido');
  if (excluded(sx, sz)) fail(k, 'el punto de partida cae en la manzana de la catedral');
  if (Math.hypot(sx - cx, sz - cz) > 110) fail(k, 'el punto de partida queda lejos');
}
for (const k of ['catedral', 'seminario', 'bolivar', 'unipark']) { const i = north.lm.info.find((q) => q.key === k); if (!i || !Number.isFinite(i.x + i.z)) fail('falta en el mapa', k); }
if (north.lm.pos.seminario[0] !== 39.4) fail('se movió lm.pos.seminario (de ahí salen las iguanas)');

const s = north.sites.find((q) => q.key === 'seminario');
if (!s) fail('no se arma el Seminario');
else {
  const g = s.make({ ...s });
  g.updateMatrixWorld(true);
  let verts = 0, tris = 0, meshes = 0, nan = 0, top = 0, onRoad = 0, uniTop = 0;
  const v = new THREE.Vector3();
  const segs = [];
  for (const r of drive) for (let i = 0; i + 3 < r.p.length; i += 2) segs.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.w / 2 - 0.3, r.n]);
  const dseg = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const uni = [56.4, 274.5];
  g.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh) return;
    meshes++;
    const p = m.geometry.getAttribute('position');
    if (!m.userData.text) { verts += p.count; tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) { nan++; continue; }
      const y = v.y - g.position.y;
      top = Math.max(top, y);
      if (Math.hypot(v.x - uni[0], v.z - uni[1]) < 25) uniTop = Math.max(uniTop, y);
      for (const sg of segs) if (dseg(v.x, v.z, sg) < sg[4]) { onRoad++; if (process.env.DEBUG && onRoad < 20) console.log('en la calzada', sg[5], v.x.toFixed(1), v.z.toFixed(1), y.toFixed(1)); break; }
    }
  });
  if (nan) fail(nan, 'vértices con NaN');
  if (onRoad) fail(onRoad, 'vértices sobre la calzada');
  // la catedral llega con la cruz de las agujas a unos 51 m; el Unipark a unos 45 m con su letrero
  if (top < 48 || top > 55) fail('altura rara de la catedral:', top.toFixed(1));
  if (uniTop < 40 || uniTop > 52) fail('altura rara del Unipark:', uniTop.toFixed(1));
  console.log('seminario: vértices', verts, 'triángulos', Math.round(tris), 'mallas', meshes, 'altura', top.toFixed(1), 'm, Unipark', uniTop.toFixed(1), 'm, letreros', signs.join(' | '));
  if (tris > 60000) fail('demasiados triángulos para el celular:', Math.round(tris));
  if (meshes > 10) fail('demasiadas mallas:', meshes);
  for (const t of ['UNIPARK', 'UNICENTRO', 'UNIPARK HOTEL']) if (!signs.includes(t)) fail('falta el letrero', t);
}
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('seminario: todo bien');
