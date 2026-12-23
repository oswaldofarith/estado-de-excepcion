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

// las cabinas que pasan por los cables (aeroloop.js): el circuito con los marcos reales y cables a altura fija
{
  const { buildCabin, CABIN_FLOOR, DECK, CABLE_H } = await import('../src/aerovia.js');
  const L = await import('../src/aeroloop.js');
  const cb = new Builder(), cw = new Builder();
  buildCabin(cb, cw);
  for (const [name, g] of [['cuerpo', cb.build()], ['ventanas', cw.build()]]) {
    const a = g.attributes.position.array;
    let nan = 0, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < a.length; i += 3) { if (![a[i], a[i + 1], a[i + 2]].every(Number.isFinite)) nan++; y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); }
    if (nan || !a.length) fail('geometría mala en la cabina:', name);
    if (y0 < CABIN_FLOOR - 0.01) fail('la cabina baja más que su piso', name, y0);
    console.log(`  cabina (${name}): ${g.index.count / 3} triángulos, de ${y0.toFixed(2)} a ${y1.toFixed(2)} m respecto al cable`);
  }
  // dentro de la sala el piso de la cabina pasa por encima de la losa
  if (CABLE_H - 0.5 + CABIN_FLOOR < DECK + 0.1) fail('la cabina roza el piso de la sala', CABLE_H - 0.5 + CABIN_FLOOR, DECK);
  const line = data.lines[0].p, pts = [];
  for (let i = 0; i < line.length; i += 2) pts.push([line[i], line[i + 1]]);
  const inHall = (p) => L.hallDistance(p[0], p[1], frames) < 4;
  const cable = (off) => pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - (dz / l) * off, inHall(p) ? 13.5 : 30, p[1] + (dx / l) * off];
  });
  const cables = [cable(L.CABIN_GAUGE), cable(-L.CABIN_GAUGE)];
  const r = L.cabinRoute(cables, frames);
  if (!r) fail('no se armó el circuito de las cabinas');
  else {
    let lineLen = 0;
    for (let i = 1; i < pts.length; i++) lineLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (!(r.length > lineLen * 2 && r.length < lineLen * 2 + 400)) fail('largo raro del circuito', r.length, lineLen);
    let step = 0, nan = 0;
    for (let i = 0; i < r.S; i++) { const p = i * 4, q = ((i + 1) % r.S) * 4; const d = Math.hypot(r.tab[q] - r.tab[p], r.tab[q + 1] - r.tab[p + 1], r.tab[q + 2] - r.tab[p + 2]); if (!Number.isFinite(d)) nan++; step = Math.max(step, d); }
    if (nan) fail('NaN en la tabla de las cabinas', nan);
    if (step > L.CABIN_LINE_SPEED * r.h * 1.2 + 0.1) fail('la tabla de las cabinas da saltos', step);
    for (const N of [Math.round(r.T / 9), Math.round(r.T / 12)]) {
      const a = new Float32Array(N * 16), b = new Float32Array(N * 16);
      L.placeCabins(r, 500, N, a); L.placeCabins(r, 501, N, b);
      let go = 0, come = 0, backwards = 0, still = 0, wild = 0, inHalls = 0, close = 0;
      for (let i = 0; i < N; i++) {
        const o = i * 16, dx = b[o + 12] - a[o + 12], dz = b[o + 14] - a[o + 14], d = Math.hypot(dx, dz);
        if (a[o] > 0.3) go++; else if (a[o] < -0.3) come++;
        if (dx * a[o] + dz * a[o + 2] < -0.05) backwards++; // el frente de la cabina es (m[0], m[2])
        if (d < 0.3) still++;
        if (d > L.CABIN_LINE_SPEED * 1.05) wild++;
        if (L.hallDistance(a[o + 12], a[o + 14], frames) === 0) inHalls++;
        const j = ((i + 1) % N) * 16;
        if (Math.hypot(a[j + 12] - a[o + 12], a[j + 14] - a[o + 14]) < 4) close++;
      }
      if (Math.abs(go - come) > 3 || go < N * 0.3) fail('los dos sentidos no llevan las mismas cabinas', go, come);
      if (backwards) fail('cabinas que van hacia atrás', backwards);
      if (still) fail('cabinas quietas', still);
      if (wild) fail('cabinas que saltan', wild);
      if (close) fail('cabinas encimadas', close);
      if (!inHalls) fail('ninguna cabina dentro de las estaciones');
      console.log(`  ${N} cabinas: ${go} hacia Durán, ${come} hacia el centro, ${inHalls} dentro de las estaciones; una cada ${(r.T / N).toFixed(1)} s (${(L.CABIN_LINE_SPEED * r.T / N).toFixed(0)} m entre una y otra en la línea)`);
    }
    console.log(`  circuito de ${r.length.toFixed(0)} m; la vuelta completa dura ${(r.T / 60).toFixed(1)} min`);
  }
  // landmarks.js las dibuja con la esfera de todo el circuito (si no, three deja de dibujarlas al mover la cámara)
  if (!/im\.boundingSphere = sphere/.test(src)) fail('landmarks.js no fija la esfera de recorte de las cabinas');
}
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
