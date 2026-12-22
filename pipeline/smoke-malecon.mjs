// Prueba rápida del Malecón 2000 (malecon2000.js), La Previsora (previsora.js), la Universidad de las Artes (uartes.js) y
// La Perla: que la reja salga sin NaN, que tenga sus ocho entradas y sea sólida en todo lo demás, que world.walkCut
// corte una vereda que la atraviesa fuera de las entradas y deje pasar por ellas, que el piso cubra la franja entre la
// reja y el río (sin los jardines), que los edificios se armen sin NaN y con su huella, y cuenta los triángulos.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');

const THREE = await import('three');
const T = await import('../src/terrain.js');
await T.loadTerrain('public/data/');
const { Malecon2000, PIECES, walkCut, floorRows } = await import('../src/malecon2000.js');
const { GATES, LINE } = await import('../src/malecon2000-data.js');
const { buildPrevisora } = await import('../src/previsora.js');
const { buildUArtes } = await import('../src/uartes.js');
const { PERLA_RY } = await import('../src/penas.js');

let bad = 0;
const fail = (...m) => { console.error('FALLA:', ...m); bad++; };
const stats = (g) => {
  let tris = 0, nan = 0, meshes = 0;
  g.updateMatrixWorld(true);
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes++;
    const p = m.geometry.attributes.position.array;
    for (const v of p) if (!Number.isFinite(v)) nan++;
    tris += (m.geometry.index ? m.geometry.index.count : p.length / 3) / 3;
  });
  return { tris: Math.round(tris), nan, meshes };
};
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

// ---------- la reja y el piso ----------
for (const low of [false, true]) {
  const sites = [], segs = [];
  const north = {
    lm: { info: [], pos: {}, anim: [], lowSpec: low }, lowSpec: low,
    world: { waterSegs: new Map(), chunkHooks: [], addSeg: (m, x1, z1, x2, z2) => segs.push([x1, z1, x2, z2]) },
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    mesh: (b, m = mat) => new THREE.Mesh(b.build(), m),
  };
  new Malecon2000(north);
  const w = north.world;
  let tr = 0, fenceT = 0, floorT = 0;
  for (const s of sites) {
    const g = s.make(s), st = stats(g);
    if (st.nan) fail('NaN en', s.key, st.nan);
    if (!st.meshes) fail('sale vacío', s.key);
    tr = Math.max(tr, st.tris);
    if (s.key.includes('reja')) fenceT += st.tris; else floorT += st.tris;
  }
  // los caminos de los jardines (Jardines del Malecón, chunk 3_-3)
  const RJ = JSON.parse(fs.readFileSync('public/data/regions/0_-1.json')), cd = RJ['3_-3'], grp = new THREE.Group();
  if (w.chunkHooks.length !== 1) fail('falta el gancho de los caminos');
  else w.chunkHooks[0](cd, grp, { x0: 600, z0: -600, x1: 800, z1: -400 });
  const pst = stats(grp);
  if (pst.nan) fail('NaN en los caminos');
  if (!pst.tris) fail('no hay caminos de adoquín en los jardines');
  console.log(low ? 'celular' : 'compu', { caminos: pst.tris, lugares: sites.length, maxTris: tr, reja: fenceT, piso: floorT, tramos: segs.length });
  if (tr > (low ? 40000 : 60000)) fail('un tramo con demasiados triángulos', tr);
  if (!w.walkCut) fail('falta world.walkCut');
  if (segs.length < 40) fail('la reja casi no es sólida', segs.length);
  for (const k of ['malecon2000', 'maleconplazaolmedo', 'malecon9deoctubre', 'maleconloja', 'malecontomasmartinez', 'maleconccmalecon', 'maleconaguirre', 'maleconolmedo1', 'maleconolmedo2'])
    if (!north.lm.pos[k]) fail('falta ?en=' + k);
  if (!north.lm.info.find((i) => i.key === 'malecon2000')) fail('falta el lugar en el mapa');
}
if (GATES.length !== 8) fail('no son ocho entradas', GATES.length);
// en cada entrada no hay reja; a 25 m de cada una, sí
const along = (s, d) => {
  for (let i = 0; i < LINE.length - 1; i++) {
    const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1];
    if (s <= sb) { const t = (s - sa) / (sb - sa), L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; return [ax + (bx - ax) * t, az + (bz - az) * t, dx, dz]; }
  }
};
const through = (s) => { const [x, z, dx, dz] = along(s); return walkCut(x + dz * 4, z - dx * 4, x - dz * 4, z + dx * 4); };
for (const g of GATES) {
  if (g.s > 0.5 && through(g.s)) fail('la entrada está cerrada', g.name);
  const s2 = g.s + g.w / 2 + 12;
  if (!GATES.some((q) => Math.abs(s2 - q.s) < q.w / 2 + 1) && s2 < LINE[LINE.length - 1][2] - 2 && !through(s2)) fail('no hay reja al lado de', g.name);
}
// la vereda de la Junín que entra al Malecón queda cortada; la de la 9 de Octubre no
if (!walkCut(500, -145, 524, -138)) fail('la vereda de la Junín atraviesa la reja');
if (walkCut(426, 82, 452, 90)) fail('la entrada de la 9 de Octubre no deja pasar');
if (walkCut(200, 0, 300, 50)) fail('corta lejos de la reja');
// el piso: cubre la orilla frente a la Torre Morisca, no el jardín de las Areas verdes ni la avenida
const rows = floorRows(-800, 1100, 2);
const covered = (x, z) => rows.some((r) => z >= r[0] && z < r[1] && x >= Math.min(r[2], r[4]) - 0.5 && x <= Math.max(r[3], r[5]) + 0.5);
let area = 0;
for (const r of rows) area += ((r[3] - r[2] + r[5] - r[4]) / 2) * (r[1] - r[0]);
console.log('piso', Math.round(area), 'm²', rows.length, 'franjas');
if (area < 50000) fail('el piso es muy chico', Math.round(area));
let lawnArea = 0;
for (const r of floorRows(-800, 1100, 2, true)) lawnArea += ((r[3] - r[2] + r[5] - r[4]) / 2) * (r[1] - r[0]);
console.log('césped', Math.round(lawnArea), 'm²');
if (lawnArea < 10000) fail('los jardines no tienen césped', Math.round(lawnArea));
if (!covered(860, -700)) fail('no hay piso junto al MAAC');
if (!covered(372, 300)) fail('no hay piso junto al Yacht Club');
if (covered(545, -130)) fail('hay adoquines sobre las Areas verdes');
if (covered(426, 82)) fail('hay adoquines sobre la avenida');

// ---------- La Perla ----------
const px = Math.cos(PERLA_RY), pz = -Math.sin(PERLA_RY); // a dónde va el plano de la rueda
if (Math.abs(pz) < 0.9) fail('La Perla no está alineada con su muelle', px.toFixed(2), pz.toFixed(2));

// ---------- La Previsora y la UArtes ----------
const R = JSON.parse(fs.readFileSync('public/data/regions/0_0.json'));
const find = (re) => { for (const c of Object.values(R)) for (const b of c.buildings || []) if (b.n && re.test(b.n)) return b; };
for (const low of [false, true]) {
  const lm = { lowSpec: low, anim: [], mesh: (b, m = mat) => new THREE.Mesh(b.build(), m) };
  for (const [name, re, fn, max, hmin] of [['La Previsora', /^La Previsora$/, buildPrevisora, 30000, 125], ['UArtes', /antigua Gobernaci[oó]n/, buildUArtes, 90000, 18]]) {
    const bd = find(re);
    if (!bd) { fail('no está en los datos', name); continue; }
    const g = fn(lm, bd), st = stats(g);
    const box = new THREE.Box3().setFromObject(g);
    let cx = 0, cz = 0; const n = bd.p.length / 2;
    for (let i = 0; i < n; i++) { cx += bd.p[i * 2] / n; cz += bd.p[i * 2 + 1] / n; }
    const ctr = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    console.log(name, low ? 'celular' : 'compu', st, 'alto', size.y.toFixed(1), 'centro', ctr.x.toFixed(1), ctr.z.toFixed(1), 'huella', cx.toFixed(1), cz.toFixed(1));
    if (st.nan) fail('NaN en', name);
    if (st.tris > max) fail('demasiados triángulos en', name, st.tris);
    if (size.y < hmin) fail(name, 'muy bajo', size.y);
    if (Math.hypot(ctr.x - cx, ctr.z - cz) > 6) fail(name, 'se corrió de su huella');
  }
}
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('todo bien');
