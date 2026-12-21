// Prueba rápida: arma el noroeste (noroeste.js: Flor de Bastión, Paraíso de la Flor, Socio Vivienda, Sergio Toral y
// Monte Sinaí) con datos reales de data/places.json y revisa que no salgan NaN ni grupos vacíos, que estén el hospital, los
// bloques de Socio Vivienda, la escuela réplica, el TIA, el cementerio, la subestación, el cuartel, la cantera y los
// letreros de los barrios, que estén las claves ?en=, que al llegar no se caiga dentro de un edificio y que lo que ya
// estaba siga en los datos. Cuenta también las casas de relleno de la zona, para cuidar el peso en el teléfono.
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
const { Noroeste } = await import('../src/noroeste.js');
const { Costa2 } = await import('../src/costa2.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
let bad = 0;
// lo que ya estaba: ningún lugar de los que publica el juego se pierde al rehacer los datos
for (const k of ['terminal', 'stadiumBuilding', 'villaclub', 'aurora', 'lajoya', 'duran', 'viadaule', 'peri', 'airport', 'metro', 'mocoli', 'costa2'])
  if (!places[k]) { console.error('falta en places.json:', k); bad++; }
const S = places.noroeste;
if (!S) { console.error('falta places.noroeste'); process.exit(1); }
if (S.notes && S.notes.length) console.log('notas:', S.notes.join(' | '));
console.log('aproximados:', (S.aprox || []).join(', ') || 'ninguno');
for (const k of ['hospital', 'salud', 'replica', 'tia', 'cementerio', 'subestacion', 'militar', 'cantera'])
  if (!S[k]) { console.error('sin', k, 'en los datos'); bad++; }
if ((S.barrios || []).length < 14) { console.error('faltan barrios:', (S.barrios || []).length); bad++; }
if ((S.bloques || []).length < 8) { console.error('pocos bloques de Socio Vivienda:', (S.bloques || []).length); bad++; }

const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c; } return c; };
// edificios de los chunks en la zona y las casas de relleno por chunk (el peso que ve el teléfono)
const buildings = [], porChunk = [];
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const B of S.barrios) { x0 = Math.min(x0, B.c[0] - B.r); x1 = Math.max(x1, B.c[0] + B.r); z0 = Math.min(z0, B.c[1] - B.r); z1 = Math.max(z1, B.c[1] + B.r); }
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f));
  for (const ch of Object.values(d)) {
    let n = 0;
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
  north.costa2 = new Costa2(north, h);
  const antes = sites.length, antesPos = new Set(Object.keys(lm.pos));
  new Noroeste(north, h);
  const mios = sites.slice(antes);
  for (const k of ['nw-hosp', 'nw-bloques', 'nw-salud', 'nw-replica', 'nw-tia', 'nw-cem', 'nw-sub', 'nw-mil', 'nw-q'])
    if (!mios.some((s) => s.key === k)) { console.error('sin modelo:', k); bad++; }
  const letreros = mios.filter((s) => s.key.startsWith('nw-s-')).length;
  if (letreros < 12) { console.error('pocos letreros de barrio:', letreros); bad++; }
  const want = ['flordebastion', 'paraisodelaflor', 'paraisodeloflor', 'sociovivienda', 'sergiotoral', 'montesinai', 'hospitalmontesinai',
    'bloquessociovivienda', 'centrodesaludsociovivienda', 'replicavicenterocafuerte', 'tiamontesinai', 'cementeriomontesinai',
    'subestacionnuevaprosperina', 'cuartelsinai', 'canterasinai', 'polifuncionalsergiotoral', 'complejomontesinai', 'laspiscinas',
    'nuevaprosperina', 'janethtoral', 'valerioestacio', 'hogardecristo', 'valleesperanza', 'suenoguayaquileno'];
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
    if (!low && !s.key.startsWith('nw-s-')) console.log(`${s.key.padEnd(14)} ${String(verts).padStart(7)} vértices ${String(Math.round(idx)).padStart(6)} triángulos  ${(mx[0] - mn[0]).toFixed(0)}×${(mx[1] - mn[1]).toFixed(0)}×${(mx[2] - mn[2]).toFixed(0)} m`);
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
