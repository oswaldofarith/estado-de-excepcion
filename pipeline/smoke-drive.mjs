// Prueba del manejo con peso, el daño visible y el conductor que se baja (corre en GitHub Actions, con three).
// - derrapes: a baja velocidad el carro no se desliza; a alta velocidad con el volante a fondo, sí; con freno de mano, más.
// - peso: el bus y las camionetas tardan más en girar y frenan en más metros que un sedán; los eléctricos siguen
//   acelerando más rápido que uno a gasolina del mismo tipo.
// - daño: un choque abolla solo ese carro (copia su geometría), no deja NaN, rompe la luz de ese lado y al
//   quitar el carro vuelve la geometría compartida.
// - conductor: sale, protesta o huye; si hay policía cerca y corre a avisar, sube la alerta una sola vez.
// node pipeline/smoke-drive.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { Vehicle, CAR_TYPES, handling } = await import('../src/actors.js');
const { MODELS, releaseCarMesh } = await import('../src/carmodels.js');
const { Damage } = await import('../src/damage.js');
const { Carjack } = await import('../src/carjack.js');

let bad = 0;
const fail = (m) => { console.error('MAL:', m); bad++; };
const world = { blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
const finite = (v) => [v.pos.x, v.pos.z, v.vel.x, v.vel.z, v.heading, v.yawRate].every(Number.isFinite);
const dt = 1 / 60;
// acelerador que mantiene la velocidad pedida (para medir curvas a velocidad constante)
const hold = (v, target) => (v.speed < target - 0.3 ? 0.8 : v.speed > target + 0.3 ? -0.15 : 0.12);

function car(type, speed = 0) {
  const v = new Vehicle(world, type, 0, 0, 0);
  v.driver = 'player';
  v.vel.x = speed;
  return v;
}
// derrape: velocidad lateral máxima en 2 s de curva con el volante a fondo
function maxSlip(type, speed, hand = false) {
  const v = car(type, speed);
  let m = 0, sl = false;
  for (let i = 0; i < 120; i++) {
    v.drive(dt, hand ? 0 : hold(v, speed), 1, hand);
    m = Math.max(m, v.slip); sl = sl || v.sliding;
    if (!finite(v)) { fail(type + ' NaN en curva'); break; }
  }
  releaseCarMesh(v);
  return { m, sl };
}
// tiempo hasta llegar al 80 % del giro final, a 12 m/s constantes
function yawTime(type) {
  const v = car(type, 12);
  let ref = 0;
  for (let i = 0; i < 300; i++) { v.drive(dt, hold(v, 12), 1, false); if (i > 200) ref = Math.max(ref, Math.abs(v.yawRate)); }
  const v2 = car(type, 12);
  let t = 0;
  for (; t < 4; t += dt) { v2.drive(dt, hold(v2, 12), 1, false); if (Math.abs(v2.yawRate) > ref * 0.8) break; }
  releaseCarMesh(v); releaseCarMesh(v2);
  return t;
}
// metros para frenar de 25 m/s a 0
function brakeDist(type) {
  const v = car(type, 25);
  let x0 = v.pos.x;
  for (let i = 0; i < 1200 && v.absSpeed > 0.3; i++) v.drive(dt, -1, 0, false);
  const d = v.pos.x - x0;
  releaseCarMesh(v);
  return d;
}
function zeroTo100(type) {
  const v = car(type, 0);
  let t = 0;
  while (v.absSpeed < 27.8 && t < 30) { v.drive(dt, 1, 0, false); t += dt; }
  releaseCarMesh(v);
  return t;
}

const sedan = MODELS.find((m) => m.name === 'Chevrolet Aveo').id;
const pickup = MODELS.find((m) => m.name === 'Toyota Hilux').id;
const ev = MODELS.find((m) => m.name === 'BYD Seal').id;
const gasF = MODELS.find((m) => m.name === 'Mazda 3').id;

const slow = maxSlip(sedan, 7), fast = maxSlip(sedan, 30), hand = maxSlip(sedan, 18, true);
console.log(`derrape sedán: a 25 km/h ${slow.m.toFixed(2)} m/s · a 108 km/h ${fast.m.toFixed(2)} m/s · freno de mano a 65 km/h ${hand.m.toFixed(2)} m/s`);
if (slow.sl) fail('el sedán derrapa a 25 km/h');
if (!fast.sl || fast.m < 2) fail('el sedán no derrapa a 108 km/h con el volante a fondo');
if (!hand.sl || hand.m < 3) fail('el freno de mano no hace derrapar');

for (const t of [sedan, pickup, ev, 'bus', 'taxi']) {
  const h = handling(CAR_TYPES[t]);
  for (const k of Object.keys(h)) if (!Number.isFinite(h[k]) || h[k] <= 0) fail(`${t}: manejo ${k} = ${h[k]}`);
}
const ys = yawTime(sedan), yp = yawTime(pickup), yb = yawTime('bus');
console.log(`respuesta del giro (s): sedán ${ys.toFixed(2)} · camioneta ${yp.toFixed(2)} · bus ${yb.toFixed(2)}`);
if (!(yb > ys && yp >= ys)) fail('los pesados deberían tardar más en girar');
const bs = brakeDist(sedan), bp = brakeDist(pickup), bb = brakeDist('bus');
console.log(`frenado de 90 km/h a 0 (m): sedán ${bs.toFixed(1)} · camioneta ${bp.toFixed(1)} · bus ${bb.toFixed(1)}`);
if (!(bb > bs && bp > bs)) fail('los pesados deberían frenar en más metros');
if (bs < 12 || bs > 40) fail('frenado del sedán fuera de lo razonable');
const te = zeroTo100(ev), tg = zeroTo100(gasF);
console.log(`0 a 100 km/h: eléctrico ${te.toFixed(1)} s · gasolina ${tg.toFixed(1)} s`);
if (te >= tg) fail('el eléctrico ya no acelera más rápido');
// los patrulleros y los carros sueltos no cambian (modelo simple)
{
  const v = new Vehicle(world, sedan, 0, 0, 0);
  v.vel.x = 30;
  for (let i = 0; i < 60; i++) v.drive(dt, 0.5, 1, false);
  if (v.sliding) fail('un carro sin jugador usa el modelo con derrapes');
  releaseCarMesh(v);
}

// ---------- daño ----------
const scene = new THREE.Scene();
const dmg = new Damage(scene, false);
{
  const a = car(sedan, 0), b = new Vehicle(world, sedan, 20, 0, 0);
  const shared = b.mesh.userData.body.geometry; // misma geometría (mismo modelo y color si coincide) o no: no debe cambiar
  const g0 = a.mesh.userData.body.geometry;
  // golpe de frente por la izquierda a 50 km/h
  a.bump(14, a.pos.x + a.t.L / 2, a.pos.z + 0.6, -1, 0);
  const player = { vehicle: a, pos: a.pos };
  dmg.update(dt, [a, b], player);
  const g1 = a.mesh.userData.body.geometry;
  if (g1 === g0) fail('el choque no copió la geometría del carro');
  if (shared !== b.mesh.userData.body.geometry) fail('el choque cambió otro carro');
  const P = g1.attributes.position.array, O = a.mesh.userData.body.userData.orig;
  let moved = 0, maxd = 0;
  for (let i = 0; i < P.length; i += 3) {
    if (!Number.isFinite(P[i] + P[i + 1] + P[i + 2])) { fail('abolladura con NaN'); break; }
    const d = Math.hypot(P[i] - O[i], P[i + 1] - O[i + 1], P[i + 2] - O[i + 2]);
    if (d > 0.01) moved++;
    maxd = Math.max(maxd, d);
  }
  console.log(`abolladura: ${moved} vértices movidos, hundimiento máx ${maxd.toFixed(2)} m · daño ${a.damage.toFixed(2)}`);
  if (moved < 4) fail('la abolladura no se ve');
  if (maxd > 0.56) fail('la carrocería se hunde demasiado');
  const br = a.mesh.userData.body.userData.broken;
  if (!br || !br.f[1]) fail('no se rompió el faro del lado del golpe');
  // varios choques fuertes: humo y motor más lento
  for (let k = 0; k < 6; k++) { a.bump(18, a.pos.x - a.t.L / 2, a.pos.z, 1, 0); dmg.update(dt, [a], player); }
  for (let k = 0; k < 120; k++) dmg.update(dt, [a], player);
  const smokeAlive = dmg.smoke.life.some((l) => l > 0);
  console.log(`daño tras 7 choques ${a.damage.toFixed(2)} · humo ${smokeAlive ? 'sí' : 'no'} · carros abollados ${dmg.stats().dented}`);
  if (a.damage < 0.8) fail('el daño no se acumula');
  if (!smokeAlive) fail('el carro muy golpeado no echa humo');
  for (const arr of [dmg.smoke.pos, dmg.sparks.pos, dmg.smoke.size]) if (arr.some((x) => !Number.isFinite(x))) fail('partículas con NaN');
  const top = car(sedan, 0); top.damage = a.damage;
  const ta = zeroTo100(sedan), tDam = (() => { let t = 0; while (top.absSpeed < 27.8 && t < 30) { top.drive(dt, 1, 0, false); t += dt; } return t; })();
  console.log(`0 a 100 km/h sano ${ta.toFixed(1)} s · muy golpeado ${tDam.toFixed(1)} s`);
  if (tDam <= ta) fail('el motor golpeado no rinde menos');
  // al quitarlo vuelve la geometría compartida
  dmg.release(a);
  if (a.mesh.userData.body.geometry !== g0) fail('al quitar el carro no vuelve su geometría compartida');
  if (dmg.stats().dented !== 0) fail('quedan carros abollados en la lista');
  releaseCarMesh(a); releaseCarMesh(b); releaseCarMesh(top);
  // límite de abollados de la IA lejos del jugador
  const many = [];
  for (let i = 0; i < 30; i++) { const v = new Vehicle(world, sedan, i * 3, 5, 0); v.bump(12, v.pos.x + 2, v.pos.z, -1, 0); many.push(v); }
  dmg.update(dt, many, { vehicle: null, pos: { x: 0, z: 0 } });
  console.log('carros de la IA abollados a la vez (máx 12):', dmg.stats().dented);
  if (dmg.stats().dented > 12) fail('demasiadas copias de geometría');
  for (const v of many) { dmg.release(v); releaseCarMesh(v); }
}

// ---------- conductor que se baja ----------
function runCarjack(withPolice, seed) {
  let r = seed;
  const rnd = Math.random;
  Math.random = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const crimes = [];
  const police = { level: 0, posts: withPolice ? [{ obj: {}, b: { x: 60, z: 0 } }] : [], cars: [], crime(n, msg) { crimes.push(msg); this.level += n; } };
  const sc = new THREE.Scene();
  const cj = new Carjack(sc, world, { vehicles: [] }, police);
  const v = car(sedan, 0); v.driver = 'ai';
  const player = { vehicle: null, pos: { x: 0, z: 3 } };
  const p = cj.eject(v, player);
  const mood = p.mood;
  v.driver = 'player'; player.vehicle = v; player.pos = v.pos;
  const seen = new Set();
  for (let t = 0; t < 45; t += dt) {
    // el jugador se va despacio hacia el oeste
    if (t > 2) v.drive(dt, 0.25, 0, false);
    cj.update(dt, player, { position: { y: 90 } });
    for (const q of cj.list) {
      seen.add(q.st);
      if (![q.pos.x, q.pos.z, q.heading].every(Number.isFinite)) { fail('conductor con NaN'); return null; }
    }
  }
  Math.random = rnd;
  releaseCarMesh(v);
  return { mood, states: [...seen], crimes, left: cj.list.length };
}
let reports = 0, protests = 0, flees = 0, crimeTotal = 0;
for (let s = 1; s <= 24; s++) {
  const res = runCarjack(s % 2 === 0, s * 7919);
  if (!res) break;
  if (res.mood === 'report') { reports++; if (res.crimes.length !== 1) fail('el que corre a la policía debería subir la alerta una vez: ' + res.crimes.length); }
  else if (res.crimes.length) fail('subió la alerta sin ir a la policía');
  if (res.mood === 'protest') { protests++; if (!res.states.includes('protest')) fail('el que protesta no protestó'); }
  if (res.mood === 'flee') flees++;
  if (!res.states.includes('exit')) fail('el conductor no salió por la puerta');
  if (s % 2 === 1 && res.mood === 'report') fail('corrió a la policía sin policía cerca');
  if (res.left) fail('el conductor no se fue de la escena');
  crimeTotal += res.crimes.length;
}
console.log(`conductores: ${protests} protestan, ${flees} huyen, ${reports} van a la policía (alertas: ${crimeTotal})`);
if (!protests || !flees) fail('falta variedad en lo que hace el conductor');

console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
