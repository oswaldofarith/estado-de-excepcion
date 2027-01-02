// Prueba del manejo con peso, el daño visible y el conductor que se baja (corre en GitHub Actions, con three).
// - derrapes: a baja velocidad el carro no se desliza; a alta velocidad con el volante a fondo, sí; con freno de mano, más.
// - peso: el bus y las camionetas tardan más en girar y frenan en más metros que un sedán; los eléctricos siguen
//   acelerando más rápido que uno a gasolina del mismo tipo.
// - daño: un choque abolla solo ese carro (copia su geometría), no deja NaN, rompe la luz de ese lado y al
//   quitar el carro vuelve la geometría compartida.
// - aguante: los toques leves casi no dañan, un choque a 120 km/h deja el carro sin motor; el carro hecho
//   pedazos se incendia, el fuego crece y explota, empuja y daña lo de al lado.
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
await import('../src/busurbano.js');
const { headMat } = await import('../src/fx.js');
const { Carjack } = await import('../src/carjack.js');
const { Crowd } = await import('../src/crowd.js');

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

for (const t of [sedan, pickup, ev, 'bus_urbano', 'taxi']) {
  const h = handling(CAR_TYPES[t]);
  for (const k of Object.keys(h)) if (!Number.isFinite(h[k]) || h[k] <= 0) fail(`${t}: manejo ${k} = ${h[k]}`);
}
const ys = yawTime(sedan), yp = yawTime(pickup), yb = yawTime('bus_urbano');
console.log(`respuesta del giro (s): sedán ${ys.toFixed(2)} · camioneta ${yp.toFixed(2)} · bus ${yb.toFixed(2)}`);
if (!(yb > ys && yp >= ys)) fail('los pesados deberían tardar más en girar');
const bs = brakeDist(sedan), bp = brakeDist(pickup), bb = brakeDist('bus_urbano');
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
  // con un solo faro, el cono de luz sigue naciendo del frente del carro, no de un costado
  {
    const bm = a.mesh.userData.beam;
    console.log(`luz con un faro roto: corrida ${bm.position.z.toFixed(2)} m de lado, ancho del carro ${a.t.W.toFixed(2)} m`);
    if (Math.abs(bm.position.z) > a.t.W / 2 || bm.position.x > 0 || bm.position.x < -0.7 || Math.abs(bm.position.y) > 0.4) fail('la luz de los faros se despega del carro tras el choque');
  }
  // varios choques fuertes: humo y motor más lento
  for (let k = 0; k < 6; k++) { a.bump(20, a.pos.x - a.t.L / 2, a.pos.z, 1, 0); dmg.update(dt, [a], player); }
  for (let k = 0; k < 120; k++) dmg.update(dt, [a], player);
  const smokeAlive = dmg.smoke.life.some((l) => l > 0);
  console.log(`daño tras 7 choques ${a.damage.toFixed(2)} · humo ${smokeAlive ? 'sí' : 'no'} · carros abollados ${dmg.stats().dented}`);
  if (a.damage < 0.6) fail('el daño no se acumula');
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

// ---------- los faros se hunden con la carrocería (no quedan flotando delante del carro chocado) ----------
{
  const d3 = new Damage(new THREE.Scene(), false);
  const v = car(sedan, 0);
  const pl = { vehicle: v, pos: v.pos };
  for (const [imp, z] of [[20, 0.5], [22, -0.4], [21, 0.1]]) { v.bump(imp, v.pos.x + v.t.L / 2, v.pos.z + z, -1, 0); d3.update(dt, [v], pl); }
  const body = v.mesh.userData.body, lamp = body.children.find((c) => c.isMesh && c.material === headMat);
  const shared = lamp.userData.shared;
  lamp.geometry.computeBoundingBox();
  const lb = lamp.geometry.boundingBox, P = body.geometry.attributes.position.array;
  // la punta de la carrocería a la altura y al costado de los faros
  let front = -1e9;
  for (let i = 0; i < P.length; i += 3) if (P[i + 2] > lb.min.z - 0.1 && P[i + 2] < lb.max.z + 0.1 && P[i + 1] > lb.min.y - 0.4 && P[i + 1] < lb.max.y + 0.4) front = Math.max(front, P[i]);
  const covers = body.userData.covers || [];
  const coverOut = Math.max(0, ...covers.filter((c) => c.userData.which === 'f').map((c) => new THREE.Box3().setFromBufferAttribute(c.geometry.attributes.position).max.x + c.position.x - front));
  console.log(`faros tras 3 choques de frente: salen ${(lb.max.x - front).toFixed(2)} m de la carrocería · tapas ${coverOut.toFixed(2)} m · cono de luz corrido ${v.mesh.userData.beam.position.x.toFixed(2)} m`);
  if (lb.max.x - front > 0.12) fail('los faros quedan flotando delante de la carrocería abollada');
  if (coverOut > 0.15) fail('las tapas de los faros rotos quedan flotando');
  if (!shared || shared === lamp.geometry) fail('los faros del carro chocado no tienen su propia copia');
  d3.release(v);
  if (lamp.geometry !== shared) fail('al quitar el carro, los faros no vuelven a la geometría compartida');
  if (v.mesh.userData.beam.position.x !== 0) fail('al quitar el carro, el cono de luz no vuelve a su lugar');
  releaseCarMesh(v);
}

// ---------- aguante, motor muerto, fuego que crece y explosión ----------
{
  const d2 = new Damage(new THREE.Scene(), false);
  const events = [];
  d2.onEvent = (type) => events.push(type);
  const hitFront = (v, imp) => { v.bump(imp, v.pos.x + v.t.L / 2, v.pos.z, -1, 0); d2.update(dt, [v], { vehicle: v, pos: v.pos }); };
  // diez toques a unos 25 km/h: abollado, pero lejos de dañarse en serio
  const a = car(sedan, 0);
  for (let k = 0; k < 10; k++) hitFront(a, 7);
  // seis choques a 50 km/h: golpeado y sigue andando
  const b = car(sedan, 0);
  for (let k = 0; k < 6; k++) hitFront(b, 14);
  // tres choques a 80 km/h: muy golpeado, todavía anda
  const b2 = car(sedan, 0);
  for (let k = 0; k < 3; k++) hitFront(b2, 22);
  // un choque a 120 km/h de un carro que no se incendia: queda muerto, sin fuego
  const c2 = car(sedan, 0);
  c2.willBurn = false;
  hitFront(c2, 33);
  for (let k = 0; k < 600; k++) d2.update(dt, [c2], { vehicle: c2, pos: c2.pos });
  // otro choque igual, este de un carro que se incendia
  const c = car(sedan, 0);
  c.willBurn = true;
  hitFront(c, 33);
  console.log(`daño: 10 toques a 25 km/h ${a.damage.toFixed(2)} · 6 choques a 50 km/h ${b.damage.toFixed(2)} · 3 choques a 80 km/h ${b2.damage.toFixed(2)} · 1 choque a 120 km/h ${c.damage.toFixed(2)}`);
  if (a.damage > 0.15 || a.dead) fail('los toques leves dañan demasiado');
  if (b.damage > 0.4 || b.dead || b.fire) fail('seis choques a 50 km/h dejan el carro inservible');
  if (b2.dead || b2.fire) fail('tres choques a 80 km/h dejan el carro inservible');
  if (!c2.dead || c2.fire) fail('el carro destrozado que no se incendia igual prendió');
  // de cada cien carros destrozados, cerca de veinte se incendian
  let burned = 0;
  for (let k = 0; k < 400; k++) { const v = { damage: 0, t: sedan }; d2.hurt(v, 1); if (v.fire) burned++; d2.burning.delete(v); }
  console.log(`carros destrozados que se incendian: ${(burned / 4).toFixed(0)} de cada 100`);
  if (burned < 50 || burned > 110) fail('no se incendia cerca de uno de cada cinco carros destrozados');
  if (!c.dead || !events.includes('dead')) fail('un choque a 120 km/h no deja el carro destrozado');
  // destrozado: no arranca
  c.vel.x = c.vel.z = 0;
  for (let k = 0; k < 120; k++) c.drive(dt, 1, 0, false);
  console.log(`carro destrozado con el acelerador a fondo 2 s: ${c.absSpeed.toFixed(2)} m/s`);
  if (c.absSpeed > 0.3) fail('el carro destrozado sigue andando');
  if (!c.fire) fail('el carro hecho pedazos no se incendia');
  // el fuego crece y al final explota, empujando y dañando al carro de al lado
  const n = new Vehicle(world, sedan, 0, 4, 0); n.driver = null;
  const g0 = c.mesh.userData.body.material;
  let boomT = null, early = 0, late = 0;
  const far = { vehicle: null, pos: { x: 40, z: 0 } };
  for (let t = 0; t < 60; t += dt) {
    d2.update(dt, [c, n], far);
    const alive = d2.flames.life.reduce((s, l) => s + (l > 0), 0);
    if (c.fire.t > 2 && c.fire.t < 4) early = Math.max(early, alive);
    if (!c.fire.boomed && c.fire.t > 18 && c.fire.t < 20) late = Math.max(late, alive);
    if (boomT === null && c.fire.boomed) boomT = t;
  }
  console.log(`llamas: ${early} al prender, ${late} a los 20 s · explota a los ${boomT === null ? '—' : boomT.toFixed(0)} s · carro vecino daño ${n.damage.toFixed(2)}, empujado a ${Math.hypot(n.vel.x, n.vel.z).toFixed(1)} m/s`);
  if (!events.includes('fire')) fail('no avisó que el carro prendió');
  if (!(late > early * 1.8)) fail('el fuego no crece con el tiempo');
  if (boomT === null || boomT < 25 || boomT > 50) fail('el carro en llamas no explota a su tiempo');
  if (!events.includes('boom')) fail('no avisó la explosión');
  if (n.damage < 0.15 || Math.hypot(n.vel.x, n.vel.z) < 1) fail('la explosión no empuja ni daña lo que está cerca');
  if (c.mesh.userData.body.material === g0) fail('la carcasa no quedó quemada');
  for (const arr of [d2.flames.pos, d2.flames.size, d2.smoke.pos]) if (arr.some((x) => !Number.isFinite(x))) fail('partículas del fuego con NaN');
  d2.release(c);
  if (c.mesh.userData.body.material !== g0) fail('al quitar el carro quemado no vuelve su material');
  for (const v of [a, b, b2, c, c2, n]) { d2.release(v); releaseCarMesh(v); }
}

// ---------- conductor que se baja ----------
function runCarjack(withPolice, seed) {
  let r = seed;
  const rnd = Math.random;
  Math.random = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const crimes = [];
  const police = { level: 0, posts: withPolice ? [{ obj: {}, b: { x: 60, z: 0 } }] : [], cars: [], crime(n, msg) { crimes.push(msg); this.level += n; } };
  const sc = new THREE.Scene();
  const crowd = new Crowd(sc, 8);
  const cj = new Carjack(sc, world, { vehicles: [], peds: [], crowd }, police);
  const v = car(sedan, 0); v.driver = 'ai';
  const player = { vehicle: null, pos: { x: 0, z: 3 } };
  const p = cj.eject(v, player);
  const mood = p.mood;
  v.driver = 'player'; player.vehicle = v; player.pos = v.pos;
  const seen = new Set();
  for (let t = 0; t < 45; t += dt) {
    // el jugador se va despacio hacia el oeste
    if (t > 2) v.drive(dt, 0.25, 0, false);
    cj.update(dt, player, { position: { y: 90 } }); crowd.flush(dt);
    if (crowd.n !== cj.list.length) { fail('el conductor y su figura no coinciden: ' + crowd.n + ' / ' + cj.list.length); return null; }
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
