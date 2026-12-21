// Prueba rápida: arma la Isla Mocolí y las urbanizaciones de la vía a Samborondón (mocoli.js) con datos reales de
// data/places.json y revisa que no salgan NaN ni grupos vacíos, que cada contorno tenga muro y casi todos entrada,
// que el golf, el redondel, la feria y la subestación tengan su modelo, que estén las claves ?en=, que la isla sea
// tierra y no agua (el agujero en el polígono del Babahoyo) y que lo que ya estaba siga en los datos (el Terminal
// Terrestre, el Estadio Modelo y los demás lugares). Lo que OSM todavía no trae sale en las notas, no como error.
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
const { Mocoli } = await import('../src/mocoli.js');

const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
const places = read('public/data/places.json');
const water = read('public/data/water.json');
const manifest = read('public/data/manifest.json');
let bad = 0;
// lo que ya estaba: ningún lugar de los que publica el juego se pierde al rehacer los datos
for (const k of ['terminal', 'stadiumBuilding', 'villaclub', 'aurora', 'lajoya', 'sambo', 'celeste', 'duran', 'viadaule', 'peri', 'airport', 'metro'])
  if (!places[k]) { console.error('falta en places.json:', k); bad++; }
// la isla es tierra: su centro, el golf y las urbanizaciones de adentro no caen en el agua
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c; } return c; };
const wet = (x, z) => water.some((w) => pip(x, z, w.p));
const S = places.mocoli || {};
const rio = water.find((w) => w.n === 'Río Babahoyo');
if (!rio || !rio.k || rio.k.length !== 2) { console.error('el Babahoyo no tiene el corte de la isla'); bad++; }
let mojadas = 0;
for (const e of (S.etapas || []).filter((q) => q.u === 'isla')) if (wet(e.c[0], e.c[1])) { console.error('en el agua:', e.n); mojadas++; }
if (mojadas) bad++;
if (S.golf && wet(S.golf.c[0], S.golf.c[1])) { console.error('el golf está en el agua'); bad++; }
// y el brazo del río entre La Puntilla y la isla sigue siendo agua (debajo del puente)
if (S.puente) { const P = S.puente, mx = (P.a[0] + P.b[0]) / 2, mz = (P.a[1] + P.b[1]) / 2; if (!wet(mx, mz)) { console.error('debajo del puente no hay agua'); bad++; } }
// edificios de los chunks en la zona (los genéricos que se dibujan si nadie los tapa)
const buildings = [];
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f));
  for (const ch of Object.values(d)) for (const b of ch.buildings || []) {
    let cx = 0, cz = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    cx /= n; cz /= n;
    if (cx < -200 || cx > 4500 || cz < -12500 || cz > -2500) continue;
    buildings.push({ cx, cz, p: b.p, n: b.n });
  }
}
console.log('chunks', manifest.chunks ? (manifest.chunks.length || Object.keys(manifest.chunks).length) : '?');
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
  new Mocoli(north, { sign, put, ccw: (r) => r });
  if (!low && S.notes && S.notes.length) console.log('notas:', S.notes.join(' | '));
  if (!(S.etapas || []).length) { console.error('sin urbanizaciones de Mocolí'); bad++; }
  let sinEntrada = 0;
  for (const e of S.etapas || []) {
    // las etapas de adentro de otra urbanización (La Gran Vittoria - Etapa Carlota) quedan detrás del muro de afuera y
    // las separan calles internas: el muro de la etapa puede ser corto o no tener
    const etapaDe = (S.etapas || []).some((o) => o !== e && e.n.startsWith(o.n + ' -'));
    if (e.w.length < 12 && !etapaDe) { console.error('muro muy corto en', e.n); bad++; }
    if (!(S.gates || []).some((g) => g.key === e.key)) sinEntrada++;
  }
  if (!low) console.log('urbanizaciones', (S.etapas || []).length, 'en la isla', S.isla, 'sin entrada', sinEntrada);
  if (sinEntrada > (S.etapas || []).length * 0.15) { console.error('demasiadas sin entrada:', sinEntrada); bad++; }
  const want = ['islamocoli', 'mocoli', 'puentemocoli'];
  for (const [k, en] of [['golf', 'golfmocoli'], ['redondel', 'redondelmocoli'], ['feria', 'feriamocoli'], ['sub', 'subestacionmocoli']]) if (S[k]) want.push(en);
  for (const e of S.etapas || []) { const k = e.n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); want.push(k.endsWith('mocoli') ? k : k + (e.u === 'isla' ? 'mocoli' : e.u === 'salitre' ? 'salitre' : 'samborondon')); }
  for (const k of want) if (!lm.pos[k]) { console.error('falta la clave ?en=', k); bad++; }
  // al llegar con ?en= no se cae dentro de un edificio, de un sólido ni en el agua
  let dentro = 0;
  for (const [k, p] of Object.entries(lm.pos)) {
    const sx = p[0] + 25, sz = p[1] + 25;
    const hit = buildings.find((b) => Math.abs(b.cx - sx) < 60 && Math.abs(b.cz - sz) < 60 && !world.isExcluded(b.cx, b.cz) && pip(sx, sz, b.p));
    const sol = solids.some((r) => pip(sx, sz, r));
    if (hit || sol || wet(sx, sz)) { if (!low) console.error('  ?en=' + k, hit ? 'dentro de un edificio ' + (hit.n || '(casa)') : sol ? 'dentro de un sólido' : 'en el agua'); dentro++; }
  }
  if (dentro) { console.error(dentro, 'puntos de llegada mal puestos'); bad++; }
  for (const k of ['mo-golf', 'mo-redondel', 'mo-feria', 'mo-sub']) if (S[k.slice(3)] && !sites.some((s) => s.key === k)) { console.error('sin modelo:', k); bad++; }
  let tris = 0;
  for (const s of sites) {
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
    if (!low && (!s.key.startsWith('mo-') || s.key.endsWith('-comun') || ['mo-golf', 'mo-redondel', 'mo-feria', 'mo-sub'].includes(s.key))) {
      console.log(`${s.key.padEnd(26)} ${String(verts).padStart(7)} vértices ${String(Math.round(idx)).padStart(6)} triángulos  ${(mx[0] - mn[0]).toFixed(0)}×${(mx[1] - mn[1]).toFixed(0)}×${(mx[2] - mn[2]).toFixed(0)} m`);
    }
    if (!low && verts && Math.hypot((mn[0] + mx[0]) / 2 - s.x, (mn[2] + mx[2]) / 2 - s.z) > s.r + 40) { console.error('  lejos de su sitio:', s.key); bad++; }
    if (!verts || nan) { console.error('  mal:', s.key, !verts ? 'vacío' : 'NaN'); bad++; }
    if (mx[1] - mn[1] > 60) { console.error('  muy alto:', s.key, (mx[1] - mn[1]).toFixed(0)); bad++; }
  }
  for (const p of [...solids.flat(), ...segs.flat()]) if (!Number.isFinite(p)) { console.error('sólido con NaN'); bad++; break; }
  for (const [k, p] of Object.entries(lm.pos)) if (!p.every(Number.isFinite)) { console.error('?en= con NaN', k); bad++; }
  console.log(low ? 'celular:' : 'computadora:', 'sitios', sites.length, 'triángulos si se arman todos', Math.round(tris), 'tramos de muro', segs.length, 'sólidos', solids.length);
  if (!low) console.log('claves ?en=', Object.keys(lm.pos).length + ':', Object.keys(lm.pos).join(' '));
}
if (bad) process.exit(1);
