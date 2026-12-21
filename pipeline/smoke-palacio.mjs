// Prueba rápida del Palacio Municipal (municipio.js), el Yacht Club Naval y el BAE Guayas (guayas.js) y los lechuguines
// del río (water.js): arma cada modelo con su huella de OpenStreetMap, revisa que no salgan NaN, cuenta los triángulos
// (para cuidar el teléfono), que estén las claves ?en= y que caigan en un lugar que se pueda pisar, que el buque quede
// en el agua y junto al muelle, y que las dos capas de lechuguines aparezcan alrededor del Malecón.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');

const THREE = await import('three');
const T = await import('../src/terrain.js');
await T.loadTerrain('public/data/');
const { buildPalacio, palacioFrame } = await import('../src/municipio.js');
const { buildGuayas, buildYachtClub, shipFrame } = await import('../src/guayas.js');
const { Downtown, DOWNTOWN_INFO } = await import('../src/downtown.js');
const { WaterFX } = await import('../src/water.js');

// cuenta triángulos por línea de municipio.js y avisa de vértices lejos del centro (para afinar)
const { Builder } = await import('../src/geom.js');
const tally = new Map(), far = new Map();
const _v3 = new THREE.Vector3();
for (const fn of ['addGeometry', 'addColored']) {
  const orig = Builder.prototype[fn];
  Builder.prototype[fn] = function (geo, matrix, ...r) {
    const st = new Error().stack.split('\n').find((l) => /municipio\.js/.test(l));
    if (st) {
      const k = st.match(/municipio\.js:(\d+)/)[1];
      const t = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      tally.set(k, (tally.get(k) || 0) + t);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { _v3.fromBufferAttribute(p, i).applyMatrix4(matrix); if (Math.hypot(_v3.x, _v3.z) > 70 || Math.abs(_v3.y) > 60) { far.set(k, [_v3.x.toFixed(1), _v3.y.toFixed(1), _v3.z.toFixed(1)]); break; } }
    }
    return orig.call(this, geo, matrix, ...r);
  };
}
let bad = 0;
const fail = (...m) => { console.error('FALLA:', ...m); bad++; };
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c; } return c; };

const reg = JSON.parse(fs.readFileSync('public/data/regions/0_0.json'));
const all = (k) => Object.values(reg).flatMap((c) => c[k] || []);
const palacio = all('buildings').find((b) => b.n === 'Palacio Municipal de Guayaquil');
const club = all('buildings').find((b) => b.n === 'Yacht Club Naval');
const piers = all('areas').filter((a) => a.k === 'pier');
if (!palacio || !club) { console.error('faltan las huellas en los datos'); process.exit(1); }
const water = JSON.parse(fs.readFileSync('public/data/water.json'));

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const stats = (g) => {
  let tris = 0, nan = 0, meshes = 0, lines = 0;
  g.traverse((m) => {
    if (m.isLineSegments) { lines += m.geometry.attributes.position.count / 2; return; }
    if (!m.isMesh) return;
    meshes++;
    const p = m.geometry.attributes.position.array;
    for (const v of p) if (!Number.isFinite(v)) nan++;
    tris += (m.geometry.index ? m.geometry.index.count : p.length / 3) / 3;
  });
  return { meshes, tris: Math.round(tris), nan, lines };
};
for (const low of [false, true]) {
  const lm = { lowSpec: low, mesh: (b, m = mat) => new THREE.Mesh(b.build(), m) };
  const P = buildPalacio(lm, palacio), G = buildGuayas(lm, low), Y = buildYachtClub(lm, club);
  const sp = stats(P), sg = stats(G), sy = stats(Y);
  console.log(low ? 'celular' : 'compu', { palacio: sp, guayas: sg, club: sy });
  for (const [n, s, max] of [['palacio', sp, low ? 45000 : 70000], ['guayas', sg, low ? 18000 : 26000], ['club', sy, 6000]]) {
    if (s.nan) fail(n, 'NaN en la geometría', s.nan);
    if (!s.meshes) fail(n, 'sale vacío');
    if (s.tris > max) fail(n, 'demasiados triángulos', s.tris);
  }
  if (!low) {
    console.log('triángulos por línea de municipio.js', [...tally].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, t]) => k + ':' + t).join(' '));
    if (far.size) console.log('vértices lejos del centro', [...far]);
    P.updateMatrixWorld(true);
    P.children.forEach((o, i) => { const bx = new THREE.Box3().setFromObject(o, false); console.log('hijo', i, o.type, o.userData, bx.min.toArray().map((v) => v.toFixed(0)), bx.max.toArray().map((v) => v.toFixed(0))); });
  }
  tally.clear(); far.clear();
  // el palacio queda dentro de su huella (salvo cornisas, columnas y cúpulas que asoman unos metros)
  const box = new THREE.Box3().setFromObject(P), c = box.getCenter(new THREE.Vector3());
  if (!inside(palacio.p, c.x, c.z)) fail('el palacio no está sobre su huella', c.x.toFixed(1), c.z.toFixed(1));
  if (box.max.y - box.min.y < 28 || box.max.y - box.min.y > 40) fail('altura rara del palacio', (box.max.y - box.min.y).toFixed(1));
  let txt = 0; P.traverse((m) => { if (m.userData.text) txt++; });
  if (!txt) fail('falta «HONOR Y PATRIA»');
  // el buque: largo de punta a punta, a flote y fuera del muelle
  const bb = new THREE.Box3().setFromObject(G);
  const S = shipFrame();
  const len = Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
  console.log('buque', { centro: [S.cx.toFixed(1), S.cz.toFixed(1)], alto: bb.max.y.toFixed(1), fondo: bb.min.y.toFixed(1), diagonal: len.toFixed(1) });
  if (bb.max.y < 34 || bb.max.y > 42) fail('altura de los palos rara', bb.max.y.toFixed(1));
  const river = water.filter((w) => inside(w.p, S.cx, S.cz));
  if (!river.length) fail('el buque no está en el agua');
  if (piers.some((a) => inside(a.p, S.cx, S.cz))) fail('el buque está encima del muelle');
  for (const [x, z] of [[-25, 0], [0, 0], [25, 0]].map(([x, z]) => S.P(x, z))) if (piers.some((a) => inside(a.p, x, z))) fail('el casco pisa el muelle en', x.toFixed(1), z.toFixed(1));
}
const F = palacioFrame(palacio.p);
console.log('palacio', { hx: F.hx.toFixed(1), hz: F.hz.toFixed(1), ry: F.ry.toFixed(3) });

// claves ?en= y lugares del mapa
const segs = [];
const world = { nameHooks: [], areaHooks: [], chunkHooks: [], noCampus: [], waterSegs: new Map(), addSeg: (m, ...s) => segs.push(s) };
const lm = { world, scene: new THREE.Scene(), pos: {}, lowSpec: false, mesh: (b, m = mat) => new THREE.Mesh(b.build(), m) };
new Downtown(lm);
for (const k of ['palaciomunicipal', 'municipio', 'baeguayas', 'buqueescuela', 'yachtclubnaval']) if (!lm.exact || !lm.exact[k] || !lm.pos[k]) fail('falta ?en=' + k);
for (const k of ['municipio', 'yachtclubnaval', 'baeguayas']) if (!DOWNTOWN_INFO.find((i) => i.key === k)) fail('falta en el mapa', k);
if (!world.nameHooks.some((h) => h.re.test('Yacht Club Naval'))) fail('falta el gancho del Yacht Club Naval');
if (segs.length < 10) fail('el casco del buque no es sólido');
const notIn = (k, p) => { const e = lm.exact[k]; if (e && inside(p, e.x, e.z)) fail(`?en=${k} cae dentro del edificio`); };
notIn('palaciomunicipal', palacio.p); notIn('yachtclubnaval', club.p);
for (const k of ['baeguayas']) { const e = lm.exact[k]; if (e && !piers.some((a) => inside(a.p, e.x, e.z))) fail(`?en=${k} no cae en el muelle`); }
for (const k of ['yachtclubnaval']) { const e = lm.exact[k]; if (e && !piers.some((a) => inside(a.p, e.x, e.z))) console.log(`aviso: ?en=${k} no cae sobre el área del muelle`, e.x, e.z); }
console.log('?en=', Object.fromEntries(['palaciomunicipal', 'baeguayas', 'yachtclubnaval'].map((k) => [k, [lm.exact[k].x.toFixed(1), lm.exact[k].z.toFixed(1)]])));

// lechuguines: las dos capas aparecen y flotan frente al Malecón
{
  const muddy = water.filter((w) => /Guayas|Daule|Babahoyo/.test(w.n || ''));
  const scene = new THREE.Scene();
  const fxw = { mat: { tree: mat }, facadeQ: 2 };
  const W = new WaterFX(fxw, scene);
  W.addDrift(muddy.map((w) => ({ p: w.p })));
  if (!W.drift || !W.drift2) fail('faltan las capas de lechuguines');
  else {
    for (let i = 0; i < 60; i++) { W.drift.update(0.1, 420, 300, i * 0.1, 2); W.drift2.update(0.1, 420, 300, i * 0.1, 2); }
    const on1 = W.drift.items.filter((it) => it.on).length, on2 = W.drift2.items.filter((it) => it.on).length;
    console.log('lechuguines frente al Malecón', { balsas: on1, matas: on2 });
    if (on1 < 20) fail('pocas balsas', on1);
    if (on2 < 150) fail('pocas matas sueltas', on2);
    for (const it of W.drift2.items) if (it.on && !Number.isFinite(it.x + it.z)) { fail('lechuguín con NaN'); break; }
  }
}
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('todo bien');
