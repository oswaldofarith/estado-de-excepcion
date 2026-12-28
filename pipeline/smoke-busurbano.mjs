// Prueba en Node del bus urbano (src/busurbano.js): el modelo se abre y mide lo que dice, con cuatro ruedas en su sitio
// y las luces en las puntas; los dos dibujos están; es el único bus de la calle, no queda ninguno de
// modelo simple; anda por el Centro sin quedarse trabado; las demás troncales llevan el mismo modelo; y en las paradas de la Troncal 4 la
// vereda queda del lado de sus puertas de vereda. Uso: node pipeline/smoke-busurbano.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url);

const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode } = await import('../src/car3d.js');
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
const { Traffic } = await import('../src/traffic.js');
const j = JSON.parse(fs.readFileSync(pub('carros3d/bus_urbano.json'), 'utf8')), d = decode(j);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.pos.length; i++) { a[i % 3] = Math.min(a[i % 3], p.pos[i]); b[i % 3] = Math.max(b[i % 3], p.pos[i]); } return [a, b]; };
const [a, b] = caja(d.parts.body), T = CAR_TYPES.metro2_T4, C = CAR_TYPES.bus_urbano;
check('mide lo que dice su tipo (los espejos sobresalen un poco)', Math.abs(b[0] - a[0] - T.L) < 0.35 && Math.abs(b[1] - T.H) < 0.12 && a[1] > -0.02, JSON.stringify([a, b].map((q) => q.map((v) => +v.toFixed(2)))));
check('liviano', d.parts.body.idx.length / 3 < 12000 && d.parts.far.idx.length / 3 < 1800, `${d.parts.body.idx.length / 3} triángulos de cerca, ${d.parts.far.idx.length / 3} de lejos`);
check('cuatro ruedas: dos adelante y dos atrás', j.wheel.pos.length === 4 && j.wheel.pos[0][0] > 0 && j.wheel.pos[1][0] > 0 && j.wheel.pos[2][0] < 0 && j.wheel.pos[3][0] < 0 && j.wheel.pos[0][2] > 0 && j.wheel.pos[1][2] < 0);
check('faros adelante y luces rojas atrás', caja(d.parts.head)[0][0] > 6 && caja(d.parts.tail)[1][0] < -6);
for (const f of ['t4', 'calle', 'm']) check(`dibujo ${f}`, fs.statSync(pub(`carros3d/bus_urbano-${f}.webp`)).size > 5000);
check('los dos tipos comparten el modelo con otro dibujo', T.dibujo === 't4' && C.dibujo === 'calle' && T.make === C.make && C.big);

// ---------- en las calles del Centro ----------
const THREE = await import('three');
const { addRoads } = await import('../src/graph.js');
const M = JSON.parse(fs.readFileSync(pub('data/metroroutes.json'), 'utf8')), S = M.stations;
const R = 900, CH = 200, cx = -200, cz = 200, keys = new Set();
for (let x = Math.floor((cx - R) / CH); x <= (cx + R) / CH; x++) for (let z = Math.floor((cz - R) / CH); z <= (cz + R) / CH; z++) keys.add(x + '_' + z);
for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(JSON.parse(fs.readFileSync(pub('data/regions/' + f), 'utf8')))) if (keys.has(k)) addRoads(k, ch.roads || []);
const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
const traffic = new Traffic(new THREE.Scene(), world, { cars: 26, peds: 0, park: 0, metroBuses: 3, lowSpec: true, daynight: { hour: 10 }, metro: S, metroRoutes: M.routes });
const player = { pos: { x: cx, z: cz }, vehicle: null }, vistos = { bus_urbano: new Map() }, otros = new Set();
let t4 = 0;
for (let k = 0; k < 30 * 240; k++) {
  player.pos.x = cx + Math.cos(k / 2400) * 120; player.pos.z = cz + Math.sin(k / 2400) * 120;
  traffic.update(1 / 30, player);
  for (const v of traffic.vehicles) {
    if (v.type === 'metro2_T4') t4++;
    if (/bus/i.test(v.type) && v.type !== 'bus_urbano') otros.add(v.type);
    const m = vistos[v.type];
    if (!m) continue;
    const q = m.get(v) || { x: v.pos.x, z: v.pos.z, d: 0, n: 0, quieto: 0 };
    q.d += Math.hypot(v.pos.x - q.x, v.pos.z - q.z); q.x = v.pos.x; q.z = v.pos.z; q.n++;
    if (v.absSpeed < 0.3) q.quieto++;
    m.set(v, q);
    if (!Number.isFinite(q.d)) { check('sin números raros', false); process.exit(1); }
  }
}
const res = Object.fromEntries(Object.entries(vistos).map(([t, m]) => { const l = [...m.values()].filter((q) => q.n > 90), n = l.reduce((s, q) => s + q.n, 0) || 1; return [t, { cuantos: m.size, vel: +(l.reduce((s, q) => s + q.d, 0) / (n / 30)).toFixed(1), quieto: +(l.reduce((s, q) => s + q.quieto, 0) / n).toFixed(2) }]; }));
check('por la calle solo pasa el bus urbano', res.bus_urbano.cuantos > 0 && !otros.size, JSON.stringify({ ...res, otros: [...otros] }));
check('no quedan buses de modelo simple', !Object.keys(CAR_TYPES).some((k) => k === 'bus' || /^(bus_p|bus_urb\d|metro_p)/.test(k)));
for (const ref of ['T1', 'T2', 'T3', 'EX', 'S8']) check(`la troncal ${ref} lleva el mismo modelo, sin el letrero de la 4`, CAR_TYPES['metro2_' + ref].dibujo === 'calle' && CAR_TYPES['metro2_' + ref].L === C.L);
check('el urbano anda por las calles', res.bus_urbano.vel > 2 && res.bus_urbano.quieto < 0.6);
console.log('cuadros con buses de la Troncal 4 a la vista:', t4);

// ---------- de qué lado queda cada parada ----------
let vereda = 0, mal = [];
for (const r of M.routes.filter((q) => q.ref === 'T4')) for (const i of r.st) {
  const s = S[i];
  if (s.k !== 'p' && s.k !== 't') continue; // en las elevadas el andén puede quedar a los dos lados: el bus tiene puertas en ambos
  let bd = 9e9, dir = 0;
  for (let k = 0; k + 3 < r.p.length; k += 2) {
    const ax = r.p[k], az = r.p[k + 1], ex = r.p[k + 2] - ax, ez = r.p[k + 3] - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((s.x - ax) * ex + (s.z - az) * ez) / l2)), q = Math.hypot(ax + ex * t - s.x, az + ez * t - s.z);
    if (q < bd) { bd = q; dir = Math.sign(ex * Math.cos(s.a) + ez * Math.sin(s.a)); }
  }
  // el bus para del lado sd del andén mirando hacia dir: la vereda le queda a la derecha si sd·dir < 0
  const sd = s.d & 1 ? 1 : -1;
  vereda++; if (sd * dir > 0) mal.push(s.n);
}
// las pocas que los datos ponen a la izquierda tampoco quedan sin puerta: de ese lado van las dos dobles del andén
check('en casi todas las paradas de la vereda el bus arrima el lado derecho (ENTRADA)', vereda > 20 && mal.length <= vereda * 0.12, `${vereda} paradas${mal.length ? ', por la izquierda: ' + mal.join(', ') : ''}`);
void Vehicle;
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
