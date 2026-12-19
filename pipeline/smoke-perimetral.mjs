// Prueba rápida de perimetral.js (corre con three instalado): arma la Perimetral norte (Mall El Fortín, Hospital
// Universitario, Entrada de la 8 y las plantas de la zona industrial de la vía a Daule y Pascuales) en modo computadora
// y celular. Revisa que no salgan NaN, que cada lugar tenga su aviso y su ?en=, que el punto de partida no caiga dentro
// de un sólido ni de un edificio, que no queden edificios montados sobre los galpones nuevos y que cada planta no pase de
// un tope de vértices. Si los datos aún no traen el mall, el hospital o la Entrada de la 8 (falta bajar OSM), los arma
// con un lote de prueba en su lugar aproximado para probar el modelo igual; con --estricto eso cuenta como falla.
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
const { Perimetral } = await import('../src/perimetral.js');

const STRICT = process.argv.includes('--estricto');
let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const P = (lat, lon) => [(lon + 79.8835) * 111239, (-2.1917 - lat) * 110574];
const rect = (cx, cz, L, W) => [cx - L / 2, cz - W / 2, cx + L / 2, cz - W / 2, cx + L / 2, cz + W / 2, cx - L / 2, cz + W / 2];

const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));
const S = places.peri;
if (!S) { console.error('FALLA places.json no tiene peri: corre npm run data:build'); process.exit(1); }
console.log('peri:', Object.keys(S).join(','), '| aprox', (S.aprox || []).join(',') || '-', '| notas', (S.notes || []).join(' · ') || '-');
console.log('plantas', (S.ind || []).length, '| con nombre', (S.ind || []).filter((o) => o.n).length, '| galpones', (S.ind || []).reduce((a, o) => a + o.sh.length, 0));
// lo que falta en los datos se arma de prueba (y se avisa)
const fake = [];
S.lots ||= {}; S.front ||= {};
if (!S.mall) { const [x, z] = P(-2.1095, -79.9490); S.mall = rect(x, z, 110, 64); S.lots.mall = rect(x, z + 10, 150, 110); S.front.mall = [0, 1]; fake.push('mall'); }
if (!S.hosp) { const [x, z] = P(-2.0930, -79.9445); S.hosp = rect(x, z, 96, 46); S.lots.hosp = rect(x, z + 10, 140, 100); S.front.hosp = [0, 1]; S.amb ||= {}; S.amb.hosp = { x, z: z + 30, h: 1.57 }; fake.push('hosp'); }
if (!S.ocho) { const [x, z] = P(-2.1198, -79.9497); S.ocho = { x, z, dx: -0.7, dz: 0.7, w: 12 }; fake.push('ocho'); }
if (fake.length) (STRICT ? fail : console.log)('los datos no traen ' + fake.join(', ') + ': se prueban con lotes de prueba');

const lo = Math.min(...[S.mall, S.hosp].map((r) => Math.min(...r.filter((_, i) => i % 2 === 0)))) - 3000;
const buildings = [];
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f));
  for (const ch of Object.values(d)) for (const b of ch.buildings || []) {
    let cx = 0, cz = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    cx /= n; cz /= n;
    if (cx < lo || cx > -3000 || cz < -17000 || cz > -5000) continue;
    buildings.push({ cx, cz, p: b.p, n: b.n, g: b.g });
  }
}
console.log('edificios en la zona', buildings.length);

const KEYS = { mall: ['mallelfortin'], hosp: ['hospitaluniversitario'], ocho: ['entradadela8', 'casuarina'] };
for (const low of [false, true]) {
  const tag = low ? 'celular' : 'computadora';
  const solids = [];
  const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg(m, ...s) { if (s.some((v) => !Number.isFinite(v))) fail('segmento con NaN'); }, inWater: () => false };
  world.isExcluded = (x, z) => world.exclusions.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || inside(x, z, e.p)));
  const lm = { anim: [], info: [], pos: {}, lowSpec: low,
    mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })), glow: (b) => new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial()) };
  const north = {
    lm, world, lowSpec: low, sites: [], places,
    site(key, x, z, r, make) { if (![x, z, r].every(Number.isFinite)) fail('sitio con NaN', key); this.sites.push({ key, x, z, r, make }); },
    solid(ring) { if (ring.length % 2 || ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
    mesh: lm.mesh,
  };
  const h = {
    sign: (text, w, ht) => { if (!(w > 0 && ht > 0)) fail('letrero sin tamaño', text); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
    put: (o, x, y, z, nx, nz) => { for (const v of [x, y, z, nx, nz]) if (!Number.isFinite(v)) fail('letrero con NaN'); o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
    ccw: (p) => p,
  };
  new Perimetral(north, h);
  for (const i of lm.info) if (![i.x, i.z, i.r].every(Number.isFinite)) fail(tag, 'aviso con NaN', i.key);
  const keys = new Set([...Object.values(KEYS).flat(), ...Object.keys(S.spots || {}), ...Object.keys(lm.pos).filter((k) => /pronaca|acesco|terminalpascuales|centralenriquegarcia|agripac/.test(k))]);
  for (const k of keys) {
    const p = lm.pos[k];
    if (!p) { fail(tag, 'falta ?en=' + k); continue; }
    if (!p.every(Number.isFinite)) { fail(tag, '?en=' + k, 'con NaN'); continue; }
    const sx = p[0] + 25, sz = p[1] + 25;
    const near = lm.info.filter((i) => Math.hypot(sx - i.x, sz - i.z) <= i.r).map((i) => i.key);
    if (solids.some((r) => inside(sx, sz, r))) fail(tag, k, 'el punto de partida cae dentro de un sólido');
    const hit = buildings.find((b) => !world.isExcluded(b.cx, b.cz) && inside(sx, sz, b.p));
    if (hit) fail(tag, k, 'el punto de partida cae dentro de un edificio', hit.n || '(sin nombre)');
    if (!low) console.log(' ', '?en=' + k, Math.round(sx), Math.round(sz), 'aviso:', near.slice(0, 3).join(',') || '-');
  }
  const overlaps = (a, b) => { for (let i = 0; i < a.length; i += 2) if (inside(a[i], a[i + 1], b)) return true; for (let i = 0; i < b.length; i += 2) if (inside(b[i], b[i + 1], a)) return true; return false; };
  let stuck = 0;
  for (const b of buildings) {
    if (world.isExcluded(b.cx, b.cz)) continue;
    const sp = b.p.map((v, i) => (i % 2 ? b.cz + (v - b.cz) * 0.95 : b.cx + (v - b.cx) * 0.95));
    if (solids.some((r) => r.length > 16 && Math.abs(r[0] - b.cx) < 400 && Math.abs(r[1] - b.cz) < 400 && overlaps(sp, r))) { stuck++; if (stuck < 6) console.log(' ', tag, 'edificio montado sobre un modelo:', b.n || '(sin nombre)', b.g ? 'genérico' : 'de OSM', b.cx.toFixed(1), b.cz.toFixed(1)); }
  }
  if (stuck) fail(tag, stuck, 'edificios quedan montados sobre los modelos nuevos');
  const count = (g) => { let verts = 0, meshes = 0, nan = 0; g.updateMatrixWorld(true); g.traverse((m) => { if (!m.isMesh || m.userData.text) return; const pa = m.geometry.getAttribute('position'); verts += pa.count * (m.count || 1); meshes++; for (const v of pa.array) if (!Number.isFinite(v)) { nan++; break; } }); return { verts, meshes, nan }; };
  let total = 0, max = ['', 0];
  for (const s of north.sites) {
    const site = { ...s }; let g;
    try { g = s.make(site); } catch (e) { fail(tag, 'no se arma', s.key, e.stack); continue; }
    if (site.anim) for (const t of [0, 3.7, 40]) site.anim(0.016, t);
    const c = count(g);
    total += c.verts;
    if (c.verts > max[1]) max = [s.key, c.verts];
    if (c.nan) fail(tag, s.key, 'tiene vértices con NaN');
    if (/pe-(mall|hosp|ocho)$/.test(s.key)) console.log(' ', tag, s.key, 'vértices', c.verts, 'mallas', c.meshes);
    if (c.verts > (low ? 60000 : 120000)) fail(tag, s.key, 'demasiados vértices:', c.verts);
    if (c.meshes > 60) fail(tag, s.key, 'demasiadas mallas:', c.meshes);
  }
  console.log(' ', tag, 'lugares', north.sites.length, '| vértices de todos', total, '| el más pesado', max.join(' '), '| avisos', lm.info.length, '| sólidos', solids.length);
  for (const f of lm.anim) f(0.016, 1);
}
console.log(bad ? `${bad} fallas` : 'perimetral: todo bien');
process.exit(bad ? 1 : 0);
