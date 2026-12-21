// Prueba rápida: arma la Isla Santay y el sur de Durán (santay.js) con datos reales de data/places.json y revisa que no
// salgan NaN ni grupos vacíos, que estén la isla con la Eco Aldea, la cocodrilera, el mirador, el muelle, los dos puentes,
// los letreros de los barrios, el hospital, el Club Difare, la UMO y el Imperio, que la isla sea tierra (no agua), que los
// puentes peatonales tengan baranda (pb) y abertura en las dos orillas, que haya manglar en la isla y fábricas en la vía
// Durán–Tambo, que estén las claves ?en=, que al llegar no se caiga dentro de un edificio y que lo que ya estaba siga en
// los datos. Cuenta también los edificios de la zona, para cuidar el peso en el teléfono.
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
const { Santay } = await import('../src/santay.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
let bad = 0;
// lo que ya estaba: ningún lugar de los que publica el juego se pierde al rehacer los datos
for (const k of ['terminal', 'stadiumBuilding', 'villaclub', 'aurora', 'lajoya', 'duran', 'viadaule', 'peri', 'airport', 'metro', 'mocoli', 'costa2', 'noroeste'])
  if (!places[k]) { console.error('falta en places.json:', k); bad++; }
const S = places.santay;
if (!S) { console.error('falta places.santay'); process.exit(1); }
if (S.notes && S.notes.length) { console.error('notas:', S.notes.join(' | ')); bad++; }
console.log('aproximados:', (S.aprox || []).join(', ') || 'ninguno');
for (const k of ['isla', 'ecoaldea', 'cocodrilera', 'mirador', 'muelle', 'hospital', 'difare', 'umo', 'imperio'])
  if (!S[k]) { console.error('sin', k, 'en los datos'); bad++; }
if ((S.barrios || []).length < 5) { console.error('faltan barrios:', (S.barrios || []).length); bad++; }
if ((S.puentes || []).length < 2) { console.error('faltan puentes:', (S.puentes || []).length); bad++; }
if ((S.casas || []).length < 5) { console.error('pocas casas en la isla:', (S.casas || []).length); bad++; }
// la isla es tierra: el centro de la isla no está en el agua
const water = read('public/data/water.json');
const wl = Array.isArray(water) ? water : water.water || water.polys || [];
const pip0 = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c; } return c; };
// (sin contar las pozas chicas, como la de la cocodrilera)
for (const k of ['ecoaldea', 'mirador', 'museo']) if (S[k] && wl.some((w) => w.p && w.p.length > 200 && pip0(S[k][0], S[k][1], w.p))) { console.error('la isla sigue siendo agua en', k); bad++; }
if (!S.poza) console.log('sin la poza de la cocodrilera en OSM: el corral lleva poza propia');
// las aberturas de la orilla donde llegan los puentes (cuatro: dos por puente)
{
  let near = 0;
  for (const w of wl) {
    if (!w.g || !w.p) continue;
    const n = w.p.length / 2;
    for (let i = 0; i < w.g.length; i += 3) {
      const e = w.g[i], t = (w.g[i + 1] + w.g[i + 2]) / 2, j = (e + 1) % n;
      const x = w.p[e * 2] + (w.p[j * 2] - w.p[e * 2]) * t, z = w.p[e * 2 + 1] + (w.p[j * 2 + 1] - w.p[e * 2 + 1]) * t;
      if (S.puentes.some((B) => Math.hypot(x - B.a[0], z - B.a[1]) < 120 || Math.hypot(x - B.b[0], z - B.b[1]) < 120)) near++;
    }
  }
  console.log('aberturas junto a los puentes:', near);
  if (near < 4) { console.error('faltan aberturas en la orilla para los puentes:', near); bad++; }
}

const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c; } return c; };
// edificios de los chunks en la zona y las casas de relleno por chunk (el peso que ve el teléfono)
const buildings = [], porChunk = [];
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const B of [...S.barrios, { c: S.isla.c, r: S.isla.r }]) { x0 = Math.min(x0, B.c[0] - B.r); x1 = Math.max(x1, B.c[0] + B.r); z0 = Math.min(z0, B.c[1] - B.r); z1 = Math.max(z1, B.c[1] + B.r); }
let pb = 0, mg = 0;
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f));
  for (const [key, ch] of Object.entries(d)) {
    let n = 0;
    for (const r of ch.roads || []) if (r.pb) pb++;
    // manglar en los chunks de la isla
    const [ci, cj] = key.split('_').map(Number);
    if (ch.mg && ch.mg.length && Math.hypot((ci + 0.5) * 200 - S.isla.c[0], (cj + 0.5) * 200 - S.isla.c[1]) < S.isla.r) mg++;
    for (const b of ch.buildings || []) {
      let cx = 0, cz = 0; const m = b.p.length / 2;
      for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
      cx /= m; cz /= m;
      if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
      buildings.push({ cx, cz, p: b.p, n: b.n }); n++;
    }
    if (n) porChunk.push(n);
  }
}
porChunk.sort((a, b) => b - a);
console.log('tramos de puente peatonal con baranda:', pb, '· chunks con manglar en la isla:', mg);
if (mg < 20) { console.error('poco manglar en la isla:', mg); bad++; }
if (pb < 3) { console.error('los puentes peatonales no llegan marcados (pb)'); bad++; }
// las fábricas de la vía Durán–Tambo (perimetral.js)
const dur = (places.peri && places.peri.ind || []).filter((o) => o.z === 'duran');
console.log('lotes industriales del sur de Durán:', dur.length, 'galpones', dur.reduce((a, o) => a + (o.sh || []).length, 0));
if (dur.length < 20) { console.error('pocas industrias en la vía Durán–Tambo:', dur.length); bad++; }
console.log('edificios en la zona', buildings.length, 'chunks', porChunk.length, 'el más lleno', porChunk[0], 'mediana', porChunk[porChunk.length >> 1]);
if (porChunk[0] > 260) { console.error('un chunk con demasiados edificios:', porChunk[0]); bad++; }

for (const low of [false, true]) {
  const sites = [], solids = [], segs = [];
  const lm = { info: [], pos: {}, anim: [], lowSpec: low };
  const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg: (m, ...a) => segs.push(a) };
  world.isExcluded = (x, z) => world.exclusions.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || pip(x, z, e.p)));
  const north = {
    lm, world, places, lowSpec: low,
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    solid: (ring) => solids.push(ring),
    mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshBasicMaterial()),
  };
  const sign = () => new THREE.Object3D();
  const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const h = { sign, put, ccw: (r) => r };
  const antes = sites.length, antesPos = new Set(Object.keys(lm.pos));
  new Santay(north, h);
  const mios = sites.slice(antes);
  for (const k of ['sa-aldea', 'sa-croc', 'sa-mir', 'sa-muelle', 'sa-bas', 'sa-port-basculante', 'sa-port-duran', 'sd-hosp', 'sd-difare', 'sd-umo', 'sd-imp'])
    if (!mios.some((s) => s.key === k)) { console.error('sin modelo:', k); bad++; }
  const letreros = mios.filter((s) => s.key.startsWith('sd-s-')).length;
  if (letreros < 5) { console.error('pocos letreros de barrio:', letreros); bad++; }
  const want = ['islasantay', 'santay', 'ecoaldea', 'cocodrilera', 'miradorsantay', 'muellesantay', 'puentebasculante', 'puentebasculantemedio',
    'puenteduransantay', 'puentesantaymedio', 'loshelechos', 'elbosque', 'brisasdesantay', 'panorama', 'ladelia', 'hospitalortegamoreira',
    'clubdifare', 'umo', 'umoz8', 'imperio'];
  for (const k of want) if (!lm.pos[k]) { console.error('falta la clave ?en=', k); bad++; }
  const nuevas = Object.keys(lm.pos).filter((k) => !antesPos.has(k));
  // al llegar con ?en= no se cae dentro de un edificio ni de un sólido
  let dentro = 0;
  for (const k of nuevas) {
    const p = lm.pos[k], sx = p[0] + 25, sz = p[1] + 25;
    const hit = buildings.find((b) => Math.abs(b.cx - sx) < 60 && Math.abs(b.cz - sz) < 60 && !world.isExcluded(b.cx, b.cz) && pip(sx, sz, b.p));
    const sol = solids.some((r) => pip(sx, sz, r));
    if (hit || sol) { if (!low) console.error('  ?en=' + k, hit ? 'dentro de un edificio ' + (hit.n || '(casa)') : 'dentro de un sólido'); dentro++; }
  }
  if (dentro) { console.error(dentro, 'puntos de llegada mal puestos'); bad++; }
  let tris = 0;
  for (const s of mios) {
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
    if (!low && !s.key.startsWith('sd-s-')) console.log(`${s.key.padEnd(14)} ${String(verts).padStart(7)} vértices ${String(Math.round(idx)).padStart(6)} triángulos  ${(mx[0] - mn[0]).toFixed(0)}×${(mx[1] - mn[1]).toFixed(0)}×${(mx[2] - mn[2]).toFixed(0)} m`);
    if (verts && Math.hypot((mn[0] + mx[0]) / 2 - s.x, (mn[2] + mx[2]) / 2 - s.z) > s.r + 60) { console.error('  lejos de su sitio:', s.key); bad++; }
    if (!verts || nan) { console.error('  mal:', s.key, !verts ? 'vacío' : 'NaN'); bad++; }
    if (mx[1] - mn[1] > 70) { console.error('  muy alto:', s.key, (mx[1] - mn[1]).toFixed(0)); bad++; }
    if (idx > 60000) { console.error('  muy pesado:', s.key, Math.round(idx)); bad++; }
  }
  for (const p of [...solids.flat(), ...segs.flat()]) if (!Number.isFinite(p)) { console.error('sólido con NaN'); bad++; break; }
  for (const [k, p] of Object.entries(lm.pos)) if (!p.every(Number.isFinite)) { console.error('?en= con NaN', k); bad++; }
  console.log(low ? 'celular:' : 'computadora:', 'sitios', mios.length, 'triángulos si se arman todos', Math.round(tris), 'tramos de muro', segs.length, 'sólidos', solids.length);
  if (!low) console.log('claves ?en= nuevas', nuevas.length + ':', nuevas.join(' '));
  if (!low && process.env.POS) console.log(JSON.stringify(Object.fromEntries(nuevas.map((k) => [k, lm.pos[k].map((v) => Math.round(v + 25))]))));
}
if (bad) process.exit(1);
