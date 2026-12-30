// Prueba en Node de subir y bajar de los vehículos (src/subir.js, src/puerta.js y player.js): desde cualquier lado,
// el protagonista camina hasta la puerta del conductor sin atravesar el vehículo, abre, entra y queda manejando en
// poco tiempo; no se sienta antes de estar en el asiento; nada salta de un cuadro a otro; con esa puerta tapada usa
// la otra; y al bajar sale por su puerta y vuelve a su tamaño.
// Uso: node pipeline/smoke-subir.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), addEventListener() {}, getElementById: () => null, querySelector: () => null, body: { classList: { add() {}, remove() {}, toggle() {} } } };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
await import('../src/carmodels.js'); await import('../src/propcars.js'); await import('../src/trailer.js'); await import('../src/garbage.js'); await import('../src/busurbano.js'); await import('../src/mototaxi.js');
const { Player } = await import('../src/player.js');
const { setGenteK } = await import('../src/gente.js');
const { doorAngle } = await import('../src/puerta.js');
const { input } = await import('../src/input.js');
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const DT = 1 / 30;
// las puertas van con el reloj: aquí el reloj avanza con los cuadros de la prueba
let reloj = 1000;
performance.now = () => reloj;
const world = { wall: null, blocked(x, z) { return !!(this.wall && this.wall(x, z)); }, collide(p, r, out) { if (out) out.hit = false; return out; }, elev: null };
const traffic = { vehicles: [] };
const scene = { add() {}, remove() {} };
const loc = (v, x, z) => { const c = Math.cos(v.heading), s = Math.sin(v.heading), dx = x - v.pos.x, dz = z - v.pos.z; return [dx * c + dz * s, dz * c - dx * s]; };
const at = (v, a, b) => { const c = Math.cos(v.heading), s = Math.sin(v.heading); return [v.pos.x + a * c - b * s, v.pos.z + a * s + b * c]; };
const tick = () => { reloj += DT * 1000; P.update(DT); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const P = new Player(scene, world, traffic, 0, 0);

// sube de principio a fin y mide
function ride(v, a, b) {
  const [x, z] = at(v, a, b);
  Object.assign(P, { vehicle: null, entering: null, leaving: null, speed: 0, busyT: 0, heading: Math.atan2(v.pos.z - z, v.pos.x - x) });
  P.pos.x = x; P.pos.z = z;
  tick();
  const r = { st: P.toggleCar(true), T: 0, inside: 0, jump: 0, turn: 0, scale: 0, nan: false, side: 0, open: 0, early: 0 };
  let px = P.pos.x, pz = P.pos.z, ph = P.heading, ps = P.mesh.scale.x;
  const L2 = v.t.L / 2, W2 = v.t.W / 2;
  while (P.entering && r.T < 15) {
    const e = P.entering, ph0 = e.phase;
    tick(); v.sync && v.sync(); r.T += DT;
    if (!P.entering) break;
    const [lx, lz] = loc(v, P.pos.x, P.pos.z);
    if (ph0 === 'walk') { r.wt = r.T; if (Math.abs(lx) < L2 - 0.02 && Math.abs(lz) < W2 - 0.02) r.inside++; }
    else if (!r.side) r.side = Math.sign(lz);
    r.jump = Math.max(r.jump, Math.hypot(P.pos.x - px, P.pos.z - pz) / DT);
    r.turn = Math.max(r.turn, Math.abs(wrap(P.heading - ph)) / DT);
    r.scale = Math.max(r.scale, Math.abs(P.mesh.scale.x - ps) / DT);
    if (![P.pos.x, P.pos.z, P.heading, P.mesh.scale.x].every(Number.isFinite)) r.nan = true;
    const o = P.mesh.userData.board;
    if (o) {
      for (const q of o.q) if (!Number.isFinite(q)) r.nan = true;
      for (const q of o.h) if (!Number.isFinite(q)) r.nan = true;
      // la cadera no baja a sentarse mientras el cuerpo está fuera del vehículo
      if (Math.abs(lz) > W2 + 0.12 && o.h[1] < -0.42) r.early = Math.min(r.early, o.h[1]);
    }
    r.open = Math.max(r.open, doorAngle(v, e.side));
    px = P.pos.x; pz = P.pos.z; ph = P.heading; ps = P.mesh.scale.x;
  }
  r.ok = P.vehicle === v && !P.mesh.visible && !v.boarding && !P.mesh.userData.board && v.driver === 'player';
  return r;
}
function getOff(v) {
  const r = { T: 0, jump: 0, nan: false };
  P.toggleCar();
  const [, lz] = loc(v, P.pos.x, P.pos.z);
  r.side = Math.sign(lz); r.vis = P.mesh.visible; r.d = Math.abs(lz) - v.t.W / 2;
  const x0 = P.pos.x, z0 = P.pos.z;
  while (r.T < 3 && (P.leaving || r.T < 0.2)) { tick(); v.sync && v.sync(); r.T += DT; const o = P.mesh.userData.board; if (o) for (const q of o.q) if (!Number.isFinite(q)) r.nan = true; }
  r.moved = Math.hypot(P.pos.x - x0, P.pos.z - z0);
  r.ok = !P.leaving && !P.mesh.userData.board && Math.abs(P.mesh.scale.x - P.mesh.userData.baseScale * (globalThis.__k || 1)) < 0.03;
  return r;
}

const TYPES = ['propio', 'm_chevrolet_spark', 'm_toyota_hilux', 'm_ceibo_chongon', 'taxi', 'bus_urbano', 'camion', 'basura', 'metro', 'mototaxi', ...['moto_', 'chocon_', 'volqueta_', 'mixer_', 'circo_semi_'].map((p) => Object.keys(CAR_TYPES).find((k) => k.startsWith(p))).filter(Boolean)];
for (const k of [1, 0.64]) {
  globalThis.__k = k; setGenteK(k);
  console.log(k === 1 ? '— vista de arriba' : '— vista baja');
  for (const id of TYPES) {
    if (!CAR_TYPES[id]) { check(id + ' existe', false); continue; }
    const v = new Vehicle(world, id, 40, -25, 0.7);
    v.driver = null; traffic.vehicles = [v];
    const L2 = v.t.L / 2, W2 = v.t.W / 2;
    let w = { T: 0, inside: 0, jump: 0, turn: 0, scale: 0, open: 0, early: 0 }, bad = [], ex = null;
    for (const [n, a, b] of [['izq', 0.2, -W2 - 1.2], ['der', 0.2, W2 + 1.2], ['atrás', -L2 - 1, 0.3], ['adelante', L2 + 1, 0.2], ['atrás der', -L2 - 0.6, W2 + 0.8], ['adel izq', L2 * 0.7, -W2 - 1.5], ['pegado der', 0.3, W2 + 0.45]]) {
      const r = ride(v, a, b);
      if (r.st === 'none') { continue; } // más lejos de lo que alcanza el botón
      if (!r.ok || r.nan || r.side !== -1) bad.push(`${n}: ${r.st} ok=${r.ok} nan=${r.nan} lado=${r.side}`);
      for (const q of ['T', 'inside', 'jump', 'turn', 'scale', 'open']) w[q] = Math.max(w[q], r[q]);
      w.early = Math.min(w.early, r.early);
      const o = getOff(v);
      if (!o.ok || o.side !== -1 || !o.vis || o.nan || o.moved > 0.4) bad.push(`${n} al bajar: ${JSON.stringify(o)}`);
      ex = o; v.driver = null;
    }
    const s = `T=${w.T.toFixed(2)} vel=${w.jump.toFixed(1)} giro=${w.turn.toFixed(1)} escala=${w.scale.toFixed(2)} puerta=${w.open.toFixed(2)} bajar=${ex ? ex.T.toFixed(2) : '-'}`;
    check(`${id}: siempre por la puerta del conductor, y baja por ella`, !bad.length, bad.join(' | '));
    check(`${id}: no atraviesa el vehículo, no se sienta afuera, sin saltos y sin demorar`, !w.inside && w.early === 0 && w.jump < 13 && w.turn < 14 && (/moto|chocon/.test(id) || w.open > 0.7) && w.T < (v.t.L > 8 ? 5.2 : 4.4), `${s} dentro=${w.inside} antes=${w.early.toFixed(2)}`);
  }
}
// la puerta del conductor tapada por una pared: sube por la otra, y baja por la que se puede
{
  const v = new Vehicle(world, 'propio', 0, 0, 0); v.driver = null; traffic.vehicles = [v];
  world.wall = (x, z) => z < -v.t.W / 2 - 0.3;
  const r = ride(v, 0, v.t.W / 2 + 1);
  check('con una pared pegada a su puerta, entra por la otra', r.ok && r.side === 1 && !r.nan && !r.inside, JSON.stringify(r));
  const o = getOff(v);
  check('y baja por la libre', o.ok && o.side === 1, JSON.stringify(o));
  // otro carro pegado
  world.wall = null; v.driver = null;
  const v2 = new Vehicle(world, 'propio', 0, -v.t.W - 0.3, 0); traffic.vehicles = [v, v2];
  const r2 = ride(v, 0, v.t.W / 2 + 1);
  check('con otro carro pegado, también', r2.ok && r2.side === 1, JSON.stringify(r2));
  getOff(v); traffic.vehicles = [v]; v.driver = null;
}
// el juego lo saca a media maniobra (viaje, misión): queda normal y el carro libre
{
  const v = traffic.vehicles[0], S0 = P.mesh.scale.x;
  for (const n of [5, 25, 45, 60]) {
    Object.assign(P, { vehicle: null, entering: null }); P.pos.x = 0; P.pos.z = 3; tick(); P.toggleCar(true);
    for (let i = 0; i < n && P.entering; i++) tick();
    P.pos.x = 200; P.pos.z = 200; tick(); tick();
    check(`viaje a los ${n} cuadros: queda de pie, de su tamaño`, !P.vehicle && !P.entering && !P.mesh.userData.board && P.mesh.visible && !v.boarding && v.driver === null && Math.abs(P.mesh.scale.x - S0) < 0.01);
    P.pos.x = 0; P.pos.z = 3; tick(); P.toggleCar(true);
    for (let i = 0; i < n && P.entering; i++) tick();
    P.entering = null; v.driver = null; tick();
    check(`   y si otro sistema lo corta`, !P.mesh.userData.board && !v.boarding && Math.abs(P.mesh.scale.x - S0) < 0.01);
    P.vehicle = null; P.mesh.visible = true;
  }
}
// apretando el acelerador mientras entra, no se cancela y va un poco más rápido
{
  const v = traffic.vehicles[0]; v.driver = null;
  const a = ride(v, 0, -v.t.W / 2 - 1.2); getOff(v); v.driver = null; input.throttle = 1;
  const b = ride(v, 0, -v.t.W / 2 - 1.2); input.throttle = 0;
  check('acelerando, entra antes', a.ok && b.ok && b.T < a.T, `${a.T.toFixed(2)} → ${b.T.toFixed(2)} s`);
}
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
