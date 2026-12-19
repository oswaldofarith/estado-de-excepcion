// Prueba rápida de penas.js (corre en GitHub Actions, con three instalado): arma La Perla, el faro, el Sagrado Corazón y
// los nueve lugares de Las Peñas y Puerto Santa Ana, en modo computadora y celular. Revisa que no salgan NaN, que cada uno
// tenga su ?en=, que el punto de partida no caiga dentro de un sólido ni en el agua, que los edificios genéricos de su lugar
// queden tapados y que no queden casas de relleno metidas dentro de los modelos nuevos.
import fs from 'node:fs';
import zlib from 'node:zlib';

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
const P = await import('../src/penas.js');

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };

// dónde están La Perla, el faro y el Sagrado Corazón: igual que landmarks.js (puntos de interés de OSM o el respaldo)
const src = fs.readFileSync('src/landmarks.js', 'utf8');
const lit = (name) => new Function('return ' + src.slice(src.indexOf(`const ${name} = {`) + `const ${name} = `.length, src.indexOf('};', src.indexOf(`const ${name} = {`)) + 1))();
const FALLBACK = lit('FALLBACK'), FIND = lit('FIND');
const pois = JSON.parse(fs.readFileSync('public/data/pois.json', 'utf8'));
const base = {};
for (const k of ['perla', 'faro', 'sagrado']) { const p = pois.find((q) => FIND[k].test(q.n)); base[k] = p ? [p.x, p.z] : FALLBACK[k]; }

// edificios de los chunks (los genéricos que se dibujan si nadie los tapa)
const buildings = [];
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f));
  for (const ch of Object.values(d)) for (const b of ch.buildings || []) {
    let cx = 0, cz = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    buildings.push({ cx: cx / n, cz: cz / n, p: b.p, n: b.n, g: b.g });
  }
}

const FORT = [858.1, -1144.7, 861.5, -1158.5, 892.6, -1156.6, 882.8, -1141.2]; // la huella de OSM del museo naval
const KEYS = ['faro', 'sagrado', 'perla', 'fortin', 'planchada', 'numapompilio', 'maac', 'espolpenas', 'thepoint', 'maxximus', 'yoo', 'thehills'];
for (const low of [false, true]) {
  const tag = low ? 'celular' : 'computadora';
  const solids = [];
  const world = { exclusions: [{ x: base.perla[0], z: base.perla[1], r: 32 }, { x: base.faro[0], z: base.faro[1], r: 22 }, { x: base.sagrado[0], z: base.sagrado[1], r: 14 }], treeClear: [], waterSegs: new Map(), addSeg(m, ...s) { if (s.some((v) => !Number.isFinite(v))) fail('segmento con NaN'); } };
  const pointInFlat = inside;
  world.isExcluded = (x, z) => world.exclusions.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || pointInFlat(x, z, e.p)));
  const lm = { anim: [], info: KEYS.slice(0, 3).map((key) => ({ key, x: 0, z: 0 })), pos: { ...base }, lowSpec: low,
    mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })), glow: (b) => new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial()) };
  // los modelos rehechos que landmarks.js pone en su punto
  const models = { perla: P.perlaModel(lm), faro: P.faroModel(lm), sagrado: P.sagradoModel(lm) };
  const north = {
    lm, world, lowSpec: low, sites: [],
    site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
    solid(ring) { if (ring.length % 2 || ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
    mesh: lm.mesh,
  };
  const h = {
    sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
    put: (o, x, y, z, nx, nz) => { for (const v of [x, y, z, nx, nz]) if (!Number.isFinite(v)) fail('letrero con NaN'); o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
    ccw: (p) => p,
  };
  new P.Penas(north, h);
  // los ?en=
  for (const k of KEYS) {
    if (!lm.info.some((i) => i.key === k && Number.isFinite(i.x) && Number.isFinite(i.z))) fail(tag, 'falta en el mapa:', k);
    const p = lm.pos[k];
    if (!p || !p.every(Number.isFinite)) { fail(tag, 'falta ?en=' + k); continue; }
    const sx = p[0] + 25, sz = p[1] + 25;
    const inf = lm.info.find((i) => i.key === k);
    if (inf && Math.hypot(sx - inf.x, sz - inf.z) > inf.r) fail(tag, k, 'al llegar con ?en= no sale el aviso del lugar (queda a', Math.hypot(sx - inf.x, sz - inf.z).toFixed(0), 'm, radio', inf.r + ')');
    if (solids.some((r) => inside(sx, sz, r))) fail(tag, k, 'el punto de partida cae dentro de un sólido');
    const hit = buildings.find((b) => !world.isExcluded(b.cx, b.cz) && inside(sx, sz, b.p));
    if (hit) fail(tag, k, 'el punto de partida cae dentro de un edificio', hit.n || '(sin nombre)');
  }
  // edificios que quedan montados sobre un modelo nuevo (sus muros o las plazas del faro, del Sagrado Corazón y de La Perla)
  const circ = (x, z, r) => { const o = []; for (let k = 0; k < 24; k++) o.push(x + Math.cos((k / 24) * Math.PI * 2) * r, z + Math.sin((k / 24) * Math.PI * 2) * r); return o; };
  const areas = [...solids.map((r) => ({ r, what: 'sólido' })), { r: FORT, what: 'Fortín del Cerro' }, { r: circ(base.faro[0], base.faro[1], 17.5), what: 'plaza del faro' }, { r: circ(base.sagrado[0], base.sagrado[1], 12.8), what: 'plaza del Sagrado Corazón' }, { r: circ(base.perla[0], base.perla[1], 18), what: 'La Perla' }];
  const overlaps = (a, b) => { for (let i = 0; i < a.length; i += 2) if (inside(a[i], a[i + 1], b)) return true; for (let i = 0; i < b.length; i += 2) if (inside(b[i], b[i + 1], a)) return true; return false; };
  let stuck = 0;
  for (const b of buildings) {
    if (world.isExcluded(b.cx, b.cz)) continue;
    const sp = b.p.map((v, i) => (i % 2 ? b.cz + (v - b.cz) * 0.95 : b.cx + (v - b.cx) * 0.95)); // un poco hacia adentro: tocar un borde no cuenta
    const a = areas.find((q) => overlaps(sp, q.r));
    if (a) { stuck++; console.log(' ', tag, 'edificio montado sobre', a.what + ':', b.n || '(sin nombre)', b.g ? 'genérico' : 'de OSM', b.cx.toFixed(1), b.cz.toFixed(1)); }
  }
  if (stuck) fail(tag, stuck, 'edificios quedan montados sobre los modelos nuevos');
  // arma cada lugar, lo anima y cuenta
  const count = (g) => { let verts = 0, meshes = 0, nan = 0; g.updateMatrixWorld(true); g.traverse((m) => { if (!m.isMesh || m.userData.text) return; const pa = m.geometry.getAttribute('position'); verts += pa.count * (m.count || 1); meshes++; for (const v of pa.array) if (!Number.isFinite(v)) { nan++; break; } }); return { verts, meshes, nan }; };
  for (const [k, g] of Object.entries(models)) { const c = count(g); if (c.nan) fail(tag, k, 'NaN'); console.log(' ', tag, k, 'vértices', c.verts, 'mallas', c.meshes); }
  for (const s of north.sites) {
    const site = { ...s }; let g;
    try { g = s.make(site); } catch (e) { fail(tag, 'no se arma', s.key, e.stack); continue; }
    if (site.anim) for (const t of [0, 3.7, 40]) site.anim(0.016, t);
    const c = count(g);
    if (c.nan) fail(tag, s.key, 'tiene vértices con NaN');
    console.log(' ', tag, s.key, 'vértices', c.verts, 'mallas', c.meshes, 'suelo', T.heightAt(s.x, s.z).toFixed(1));
    if (c.verts > (low ? 60000 : 120000)) fail(tag, s.key, 'demasiados vértices:', c.verts);
    if (c.meshes > 60) fail(tag, s.key, 'demasiadas mallas:', c.meshes);
  }
  for (const f of lm.anim) f(0.016, 1);
}
console.log(bad ? `${bad} fallas` : 'penas: todo bien');
process.exit(bad ? 1 : 0);
