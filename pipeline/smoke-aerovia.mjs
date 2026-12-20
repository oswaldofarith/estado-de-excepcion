// Prueba rápida de la Aerovía (aerovia.js y aeroride.js) con los datos reales de data/aerovia.json y data/water.json:
// que estén las tres estaciones a donde se viaja (Av. Quito y 9 de Octubre, Los 4 Mosqueteros y Durán) con su
// sala, su torre en tierra y el punto de llegada fuera del agua; que el modelo de cada estación no tenga NaN; que el
// menú abra junto a cada estación, cobre el pasaje y mande al personaje a la estación escogida, con minutos que crecen
// con la distancia; y las claves ?en=.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const els = {};
const elem = (id) => (els[id] ||= { id, innerHTML: '', classList: { s: new Set(['hidden']), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); }, toggle() {} }, addEventListener() {} });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), getElementById: elem, body: { classList: { contains: () => false } } };
globalThis.addEventListener = () => {};
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');

const THREE = await import('three');
const T = await import('../src/terrain.js');
await T.loadTerrain('public/data/');
const { aeroFrames, buildAeroStation, AERO_STOPS } = await import('../src/aerovia.js');
const { AeroRide, AERO_FARE } = await import('../src/aeroride.js');
const { Builder } = await import('../src/geom.js');

const data = JSON.parse(fs.readFileSync('public/data/aerovia.json'));
const water = JSON.parse(fs.readFileSync('public/data/water.json'));
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const big = water.filter((w) => w.p && w.p.length > 6);
const world = { inWater: (x, z) => big.some((w) => pip(x, z, w.p)) };
let bad = 0;
const fail = (...m) => { console.error(...m); bad++; };

const frames = aeroFrames(data, world);
console.log('estaciones con sala:', frames.map((f) => `${f.n}${f.stop ? ' → ' + f.stop.name : ''}`).join(' | '));
for (const s of AERO_STOPS) if (!frames.some((f) => f.stop && f.stop.key === s.key)) fail('falta la estación', s.name);
for (const f of frames) {
  if (![f.x, f.z, f.ux, f.uz, f.L, f.W, f.tower.x, f.tower.z, f.foot.x, f.foot.z].every(Number.isFinite)) fail('NaN en', f.n);
  if (world.inWater(f.foot.x, f.foot.z)) fail('se llega al agua en', f.n, f.foot);
  if (world.inWater(f.tower.x, f.tower.z)) fail('la torre cae en el agua en', f.n);
  const d = Math.hypot(f.node.x - f.x, f.node.z - f.z);
  if (d > f.L / 2 + 2) fail('el cable no pasa por la sala en', f.n, d.toFixed(1));
  const b = new Builder(), gl = new Builder();
  const r = buildAeroStation(b, gl, f, { booth: f.stop?.key !== 'duran' });
  const g = b.build();
  const a = g.attributes.position.array;
  let nan = 0, ymax = 0;
  for (let i = 0; i < a.length; i += 3) { if (!Number.isFinite(a[i]) || !Number.isFinite(a[i + 1]) || !Number.isFinite(a[i + 2])) nan++; ymax = Math.max(ymax, a[i + 1] - T.heightAt(f.x, f.z)); }
  if (nan || !a.length) fail('geometría mala en', f.n, nan, a.length);
  if (!r.signs.length) fail('sin letreros en', f.n);
  console.log(`  ${f.n}: ${f.L.toFixed(0)}×${f.W.toFixed(0)} m, ${a.length / 3} vértices, techo a ${ymax.toFixed(1)} m, ${r.signs.length} letreros; torre (${f.tower.x.toFixed(0)}, ${f.tower.z.toFixed(0)}), se llega a (${f.foot.x.toFixed(1)}, ${f.foot.z.toFixed(1)})`);
}

// el viaje
const toasts = [], rides = [];
const wallet = { money: 5, spend(a) { if (this.money < a) return false; this.money = Math.round((this.money - a) * 100) / 100; return true; } };
const hud = { toast: (t) => toasts.push(t), flash: (t) => toasts.push(t) };
const ride = new AeroRide(frames, { wallet, daynight: {}, onRide: (f, info) => rides.push({ f, info }), canRide: () => null });
ride.setHUD(hud);
if (ride.stops.length !== 3) fail('el menú no tiene tres estaciones', ride.stops.length);
const order = ride.stops.map((f) => f.stop.key).join(',');
if (order !== 'centro,mosqueteros,duran') fail('orden raro', order);
for (const [i, f] of ride.stops.entries()) {
  const at = ride.stationAt(f.foot.x, f.foot.z);
  if (at !== i) fail('al pie de la torre de', f.stop.name, 'no se ve la estación', at);
  if (ride.stationAt(f.x, f.z) !== i) fail('bajo la sala de', f.stop.name, 'no se ve la estación');
  if (ride.stationAt(f.x + 200, f.z + 200) != null) fail('lejos de', f.stop.name, 'igual se ve una estación');
  const player = { pos: { x: f.foot.x, z: f.foot.z }, vehicle: null };
  ride.update(1, player);
  if (!ride.action()) fail('B no abre el menú en', f.stop.name);
  if (!ride.isOpen || !/Escoge en qué estación/.test(els.aero.innerHTML)) fail('el menú no se pintó en', f.stop.name);
  const to = (i + 1) % 3;
  const m0 = wallet.money;
  ride.choose(to);
  const last = rides[rides.length - 1];
  if (!last || last.f !== ride.stops[to]) fail('no viajó de', f.stop.name, 'a', ride.stops[to].stop.name);
  if (Math.abs(m0 - wallet.money - AERO_FARE) > 1e-6) fail('no cobró el pasaje');
  console.log(`  ${f.stop.name} → ${ride.stops[to].stop.name}: ${last.info.text}`);
}
const m = [ride.minutes(0, 1), ride.minutes(1, 2), ride.minutes(0, 2)];
if (!(m[2] > m[0] && m[2] > m[1] && m[2] <= 19)) fail('minutos raros', m);
wallet.money = 0.2;
ride.open(0); ride.choose(2);
if (!toasts.some((t) => /No te alcanza/.test(t))) fail('viajó sin plata');
// las claves ?en= (landmarks.js las arma con los mismos marcos)
const src = fs.readFileSync('src/landmarks.js', 'utf8');
for (const k of ['aeroviacentro', 'aeroviaquito', 'aeroviamosqueteros', 'aeroviadurantorre']) if (!src.includes(`'${k}'`)) fail('falta la clave ?en=', k);
// las imágenes del viaje
for (const f of ['viaje-horizontal.webp', 'viaje-horizontal.jpg', 'viaje-vertical.webp', 'viaje-vertical.jpg']) {
  const p = 'public/aerovia/' + f;
  if (!fs.existsSync(p)) fail('falta la imagen', p); else if (fs.statSync(p).size > 400000) fail('imagen muy pesada', p);
}
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
