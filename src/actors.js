// Personajes y vehículos: modelos sencillos y física arcade.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { spinWheels, animDoors } from './car3d.js';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { groundY, pisoListo } from './suelo.js';
import { headMat, tailMat, beamMat } from './fx.js';
import { prefs } from './options.js';

const matActor = new THREE.MeshLambertMaterial({ vertexColors: true });
export { matActor };

// ---------------- personas ----------------
const SKIN = ['#8d5a3b', '#a26b47', '#c08a63', '#6e4630', '#d4a27c', '#b47a52'];
const SHIRT = ['#f4f1e8', '#2d7dd2', '#f2c14e', '#e15554', '#3bb273', '#7768ae', '#ff9f1c', '#ffffff', '#1d3557', '#e84a8a', '#5bc0eb', '#9bc53d'];
const PANTS = ['#2b2d42', '#3d405b', '#5c4b3a', '#1f4e79', '#6c757d', '#22223b', '#e9e4d8'];
const HAIR = ['#1b1b1b', '#2e1f14', '#3b2a1a', '#555555', '#140d08'];

const legGeoCache = new Map();
function legGeo(color) {
  if (legGeoCache.has(color)) return legGeoCache.get(color);
  const b = new Builder();
  b.addGeometry(PRIM.box, M(0, -0.42, 0, 0.2, 0.84, 0.2), color);
  b.addGeometry(PRIM.box, M(0.05, -0.86, 0, 0.3, 0.1, 0.22), '#222222');
  const g = b.build();
  legGeoCache.set(color, g);
  return g;
}
export function makePerson(rnd = Math.random, opts = {}) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const skin = opts.skin || pick(SKIN), shirt = opts.shirt || pick(SHIRT), pants = opts.pants || pick(PANTS), hair = opts.hair || pick(HAIR);
  const b = new Builder();
  b.addGeometry(PRIM.box, M(0, 1.22, 0, 0.32, 0.62, 0.52), shirt); // torso
  b.addGeometry(PRIM.box, M(0, 0.95, 0, 0.3, 0.16, 0.48), pants); // cadera
  b.addGeometry(PRIM.box, M(0, 1.72, 0, 0.28, 0.3, 0.27), skin); // cabeza
  b.addGeometry(PRIM.box, M(-0.02, 1.88, 0, 0.32, 0.08, 0.3), hair); // pelo
  b.addGeometry(PRIM.box, M(0.14, 1.75, 0, 0.04, 0.06, 0.18), '#2a2a2a'); // ojos (miran a +x)
  if (!opts.hail) b.addGeometry(PRIM.box, M(0, 1.2, 0.33, 0.18, 0.6, 0.14), shirt); // brazos (con opts.hail, el derecho va en alto)
  b.addGeometry(PRIM.box, M(0, 1.2, -0.33, 0.18, 0.6, 0.14), shirt);
  if (!opts.hail) b.addGeometry(PRIM.box, M(0, 0.85, 0.33, 0.14, 0.14, 0.12), skin);
  b.addGeometry(PRIM.box, M(0, 0.85, -0.33, 0.14, 0.14, 0.12), skin);
  const g = new THREE.Group();
  const body = new THREE.Mesh(b.build(), matActor);
  body.castShadow = true;
  g.add(body);
  const legL = new THREE.Mesh(legGeo(pants), matActor);
  const legR = new THREE.Mesh(legGeo(pants), matActor);
  legL.position.set(0, 0.9, 0.12); legR.position.set(0, 0.9, -0.12);
  g.add(legL, legR);
  g.userData = { body, legL, legR, phase: rnd() * 6 };
  if (opts.hail) {
    // brazo levantado, con el giro en el hombro (jobs.js lo mueve para saludar)
    const ab = new Builder();
    ab.addGeometry(PRIM.box, M(0, 0.3, 0, 0.16, 0.6, 0.14), shirt);
    ab.addGeometry(PRIM.box, M(0, 0.66, 0, 0.14, 0.14, 0.12), skin);
    const arm = new THREE.Mesh(ab.build(), matActor);
    arm.position.set(0, 1.46, 0.36);
    arm.castShadow = true;
    g.add(arm);
    g.userData.arm = arm;
  }
  const s = opts.scale || 0.95 + rnd() * 0.12;
  regPerson(g, s * UP); // un poco más grandes para que se lean desde arriba (en la vista baja, tamaño real)
  return g;
}
export function animatePerson(g, speed, dt) {
  const u = g.userData;
  u.phase += dt * (2 + speed * 2.4);
  const a = Math.sin(u.phase) * Math.min(0.8, speed * 0.18);
  u.legL.rotation.z = a; u.legR.rotation.z = -a;
  u.body.position.y = Math.abs(Math.cos(u.phase)) * Math.min(0.06, speed * 0.01);
}

// ---------------- vehículos ----------------
export const CAR_TYPES = {
  sedan: { L: 4.4, W: 1.85, H: 1.45, max: 36, acc: 14, grip: 9, turn: 2.3, mass: 1 },
  taxi: { L: 4.4, W: 1.85, H: 1.45, max: 34, acc: 13, grip: 9, turn: 2.3, mass: 1 },
  pickup: { L: 5.2, W: 2.0, H: 1.75, max: 31, acc: 12, grip: 8, turn: 2.0, mass: 1.4 },
  compact: { L: 3.7, W: 1.7, H: 1.4, max: 32, acc: 15, grip: 10, turn: 2.6, mass: 0.8 },
  bus: { L: 11, W: 2.6, H: 3.1, max: 24, acc: 6, grip: 7, turn: 1.15, mass: 4 },
};
const CAR_COLORS = ['#c0392b', '#ecf0f1', '#2c3e50', '#7f8c8d', '#2980b9', '#bdc3c7', '#16a085', '#8e44ad', '#d35400', '#1e272e', '#f5f6fa', '#273c75', '#44bd32'];
const BUS_COLORS = ['#e67e22', '#27ae60', '#2980b9', '#c0392b', '#f1c40f'];
export function randomCarType(rnd = Math.random) {
  const r = rnd();
  if (r < 0.3) return 'taxi'; // los taxis amarillos son parte del paisaje guayaquileño
  if (r < 0.62) return 'sedan';
  if (r < 0.8) return 'compact';
  if (r < 0.93) return 'pickup';
  return 'bus';
}
// La geometría de cada tipo y color se arma una sola vez y se comparte: antes cada carro nuevo
// armaba la suya y nunca se liberaba, y en un recorrido largo la memoria del celular iba creciendo.
const bodyCache = new Map(), lightCache = new Map(), shadowCache = new Map();
function carBodyGeo(type, color) {
  const key = type + color;
  let g = bodyCache.get(key);
  if (!g) bodyCache.set(key, (g = buildCarBody(type, color)));
  return g;
}
export function makeCarMesh(type, rnd = Math.random) {
  const t = CAR_TYPES[type];
  const color = type === 'taxi' ? '#f6c90e' : type === 'bus' ? BUS_COLORS[Math.floor(rnd() * BUS_COLORS.length)] : CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)];
  const { L, W } = t;
  const mesh = new THREE.Mesh(carBodyGeo(type, color), matActor);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  // sombra falsa
  let shg = shadowCache.get(type);
  if (!shg) shadowCache.set(type, (shg = new THREE.PlaneGeometry(L * 1.05, W * 1.1)));
  const sh = new THREE.Mesh(shg, shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.16;
  g.add(sh);
  g.userData.body = mesh;
  // faros y luces traseras aparte, con su propio material, para que brillen de noche
  let lg = lightCache.get(type);
  if (!lg) {
    const hy = type === 'bus' ? 0.8 : 0.75;
    const fb = new Builder(), tb = new Builder();
    for (const s of [-1, 1]) {
      fb.addGeometry(PRIM.box, M(L / 2, hy, s * (W / 2 - 0.3), 0.08, 0.18, 0.36), '#ffffff');
      tb.addGeometry(PRIM.box, M(-L / 2, hy + 0.03, s * (W / 2 - 0.25), 0.08, 0.16, 0.32), '#ffffff');
    }
    lightCache.set(type, (lg = { f: fb.build(), b: tb.build() }));
  }
  const front = new THREE.Mesh(lg.f, headMat), back = new THREE.Mesh(lg.b, tailMat);
  mesh.add(front, back);
  // cono de luz de los faros sobre la calle (solo se ve de noche)
  const beam = new THREE.Mesh(beamGeo(L), beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  mesh.add(beam);
  g.userData.beam = beam;
  return g;
}
// los buses parqueados en los andenes de los terminales (parked.js): cada uno con su color fijo, para que el de lejos
// y el de cerca sean el mismo
for (const [i, c] of BUS_COLORS.entries()) {
  CAR_TYPES['bus_p' + i] = {
    ...CAR_TYPES.bus, paint: c, circles: [-3.8, -1.3, 1.3, 3.8], big: true, snd: { p: 0.7, rough: 0.6 },
    make: () => makeCarMesh('bus', () => (i + 0.5) / BUS_COLORS.length), parkGeo: () => [carBodyGeo('bus', c), matActor],
  };
}
function buildCarBody(type, color) {
  const t = CAR_TYPES[type];
  const b = new Builder();
  const glass = '#22313f';
  const { L, W, H } = t;
  if (type === 'bus') {
    b.addGeometry(PRIM.box, M(0, 0.45 + (H - 0.45) / 2, 0, L, H - 0.45, W), color);
    b.addGeometry(PRIM.box, M(0, H, 0, L - 0.4, 0.1, W - 0.3), '#ecf0f1');
    b.addGeometry(PRIM.box, M(0.3, 1.9, 0, L - 1.2, 0.9, W + 0.02), glass);
    b.addGeometry(PRIM.box, M(L / 2 - 0.05, 1.8, 0, 0.12, 1.2, W - 0.3), glass);
    b.addGeometry(PRIM.box, M(0, 1.1, 0, L + 0.02, 0.18, W + 0.02), '#ffffff');
  } else if (type === 'pickup') {
    b.addGeometry(PRIM.box, M(0, 0.85, 0, L, 0.75, W), color);
    b.addGeometry(PRIM.box, M(0.55, 1.55, 0, 1.9, 0.7, W - 0.15), color);
    b.addGeometry(PRIM.box, M(0.6, 1.55, 0, 1.95, 0.5, W - 0.1), glass);
    b.addGeometry(PRIM.box, M(-1.45, 1.25, 0, 2.1, 0.06, W - 0.25), '#3a3a3a');
  } else {
    const cabL = L * 0.5;
    b.addGeometry(PRIM.box, M(0, 0.72, 0, L, 0.62, W), color);
    b.addGeometry(PRIM.box, M(-0.15, 1.27, 0, cabL, 0.5, W - 0.18), color);
    b.addGeometry(PRIM.box, M(-0.15, 1.25, 0, cabL + 0.05, 0.36, W - 0.12), glass);
    b.addGeometry(PRIM.box, M(-0.15, 1.53, 0, cabL - 0.3, 0.04, W - 0.3), color);
    if (type === 'taxi') {
      b.addGeometry(PRIM.box, M(-0.15, 1.65, 0, 0.5, 0.2, 0.9), '#ffffff');
      b.addGeometry(PRIM.box, M(0, 0.75, W / 2 + 0.01, 1.6, 0.12, 0.02), '#1e272e');
      b.addGeometry(PRIM.box, M(0, 0.75, -W / 2 - 0.01, 1.6, 0.12, 0.02), '#1e272e');
    }
  }
  // ruedas
  const wx = type === 'bus' ? [L / 2 - 1.8, -L / 2 + 2.2] : [L / 2 - 0.85, -L / 2 + 0.85];
  for (const x of wx) for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x, 0.36, s * (W / 2 - 0.05), 0.72, 0.28, 0.72, 0, Math.PI / 2), '#1a1a1a');
  return b.build();
}
const beamCache = new Map();
function beamGeo(L) {
  if (beamCache.has(L)) return beamCache.get(L);
  const x0 = L / 2 + 0.2, x1 = x0 + 22, hw = 6.5, y = 0.22;
  const g = new THREE.BufferGeometry();
  // atrás, el reflejo rojo de las luces de freno en la calle mojada (u de 2 a 3; fx.js lo dibuja solo si llovió)
  const r0 = -L / 2 - 0.15, r1 = r0 - 8, rw = 1.5;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw, r0, y, -rw, r0, y, rw, r1, y, rw, r1, y, -rw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0, 2, 0, 2, 1, 3, 1, 3, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  g.computeVertexNormals();
  beamCache.set(L, g);
  return g;
}
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });

// Manejo con peso (solo el carro del jugador): cada tipo tiene su inercia de giro, su agarre lateral
// máximo (pasado ese límite el carro se desliza y derrapa), su frenado y su balanceo. Los pesados
// (camionetas, SUV grandes, buses) giran y frenan más lento y se inclinan más; los eléctricos llevan
// la batería abajo y se agarran un poco mejor. Se calcula una vez por tipo.
const HANDLING = new Map();
export function handling(t) {
  let h = HANDLING.get(t);
  if (h) return h;
  const m = t.mass || 1;
  const sil = t.model ? t.model.sil : null;
  const tall = sil === 'p' || sil === 'x' ? 1.45 : sil === 'u' ? 1.2 : t.H > 2.4 ? 1.9 : t.H > 1.7 ? 1.35 : 1;
  h = {
    yawK: 11 / (0.55 + 0.45 * m), // qué tan rápido responde el giro (inercia)
    steerK: 1 / Math.sqrt(0.6 + 0.4 * m), // qué tan rápido gira el volante
    lat: t.grip * 2.05 * (t.ev ? 1.06 : 1) / Math.pow(tall, 0.35) / Math.pow(m, 0.12), // agarre lateral máximo (m/s²)
    brakeK: 0.72 / (0.6 + 0.4 * m), // frenos: un sedán frena a ~20 m/s², un bus a menos de la mitad
    roll: tall, // cuánto se inclina en las curvas
    scrub: m > 2 ? 0.6 : 0.74, // impulso que conserva al alinearse mientras derrapa
  };
  HANDLING.set(t, h);
  return h;
}

// la sombra va 16 cm sobre el terreno, para que la calle dibujada no la tape; con el carro ya subido a esa calle queda a
// ras de ella, y no a media llanta
export function bajaSombra(m, sube) {
  let l = m.userData.sombras;
  if (!l) {
    l = m.userData.sombras = [];
    const rear = m.userData.rear;
    for (const g of rear ? [m, rear] : [m]) for (const c of g.children) if (c.isMesh && c.position.y === 0.16 && c.material && c.material.depthWrite === false) l.push(c);
  }
  const y = Math.max(0.03, 0.16 - sube * 1.35);
  for (const c of l) c.position.y = y;
}

const _push = { x: 0, z: 0, hit: false };
export class Vehicle {
  constructor(world, type, x, z, heading, rnd = Math.random) {
    this.world = world;
    this.type = type;
    this.t = CAR_TYPES[type];
    this.mesh = (this.t.make || makeCarMesh)(type, rnd);
    this.pos = { x, z };
    this.y = heightAt(x, z);
    this.heading = heading; // adelante = (cos, sin) en (x,z)
    this.vel = { x: 0, z: 0 };
    this.steerVis = 0;
    this.steerIn = 0;
    this.pitchVis = 0;
    this.grip = this.t.grip;
    this.slip = 0;
    this.accel = 0;
    this.throttle = 0;
    this.braking = false;
    this.ai = null;
    this.driver = null; // 'player' | 'ai' | null
    this.impact = 0;
    this.yawRate = 0; // giro con inercia (rad/s)
    this.sliding = false; // derrapando: se pasó del agarre lateral
    this.rollVis = 0;
    this.damage = 0; // 0 sano .. 1 destrozado (lo lleva damage.js)
    this.dead = false; // sin motor: quedó destrozado (damage.js)
    this.fire = null; // en llamas: { t, i, boomAt, boomed } (damage.js)
    this.pull = 0; // tiro del volante por una rueda golpeada
    this.hit = null; // último golpe: { imp, x, z, nx, nz } (lo consume damage.js)
    this.el = null; // paso a desnivel o túnel en el que va (lo maneja elevated.js)
    this.lift = 0; // altura sobre (o bajo) el suelo
    const L = this.t.L;
    this.circles = this.t.circles || (type === 'bus' ? [-3.8, -1.3, 1.3, 3.8] : [-L * 0.28, L * 0.28]);
    this.r = this.t.W / 2 + 0.05;
    this.apoyo = { k: 1, y: 0, p: 0, r: 0 }; // sobre la calle dibujada (apoya)
    this.sync();
  }
  get speed() { return this.vel.x * Math.cos(this.heading) + this.vel.z * Math.sin(this.heading); }
  get absSpeed() { return Math.hypot(this.vel.x, this.vel.z); }

  // controles: throttle [-1..1], steer [-1..1], brake bool (freno de mano)
  drive(dt, throttle, steer, brake) {
    const t = this.t;
    // el carro del jugador maneja con peso; los patrulleros y los carros sueltos siguen con el modelo simple
    const real = this.driver === 'player';
    const hv = real ? handling(t) : null;
    // un motor golpeado rinde menos
    const sick = real ? Math.min(1, Math.max(0, this.damage - 0.5) / 0.38) : 0;
    // destrozado: el motor ya no arranca (se puede seguir girando y frenando mientras rueda);
    // muy golpeado: falla y se corta a ratos
    this.wantThrottle = throttle;
    // sin gasolina o sin batería (fuel.js): el motor no empuja, salvo con el gasto apagado (options.js)
    // (S todavía frena mientras rueda hacia adelante, pero no arranca en reversa)
    if (this.dead) throttle = 0;
    else if (real && prefs.gasto && this.fuel !== undefined && this.fuel <= 0 && (throttle > 0 || this.speed < 0.5)) throttle = 0;
    else if (real && this.damage > 0.72) {
      this.misT = (this.misT || 0) - dt;
      if (this.misT <= 0) { this.misT = 0.12 + Math.random() * 0.45; this.mis = Math.random() < (this.damage - 0.62) * 1.6; }
      if (this.mis && throttle > 0) throttle *= 0.12;
    } else this.mis = false;
    const max = t.max * (1 - 0.3 * sick), acc = t.acc * (1 - 0.25 * sick);
    // el volante no salta: gira rápido hacia donde se pide y vuelve al centro todavía más rápido
    const back = Math.abs(steer) < Math.abs(this.steerIn) || Math.sign(steer) !== Math.sign(this.steerIn);
    const rate = (back ? 9 : 5.5) * dt * (real ? hv.steerK : 1);
    this.steerIn += Math.max(-rate, Math.min(rate, steer - this.steerIn));
    const steps = Math.max(1, Math.ceil((this.absSpeed * dt) / 0.45));
    const h = dt / steps;
    this.impact = 0;
    let accel = 0;
    for (let s = 0; s < steps; s++) {
      let fx = Math.cos(this.heading), fz = Math.sin(this.heading);
      let vf = this.vel.x * fx + this.vel.z * fz;
      let vl = this.vel.x * -fz + this.vel.z * fx;
      const vf0 = vf;
      let stopping = false;
      // aceleración y frenos
      if (throttle > 0) {
        if (vf < -0.5) vf += 30 * h * throttle; // frena yendo en reversa
        else {
          // los eléctricos empujan casi igual desde cero hasta cerca de su máxima
          const fr = Math.max(0, vf) / max;
          vf += acc * throttle * h * (t.ev ? 1 - fr * fr * fr : 1 - fr) * (vf < 4 && !t.ev ? 1.25 : 1);
        }
      } else if (throttle < 0) {
        if (vf > 0.5) { vf -= 28 * h * -throttle * (real ? hv.brakeK : 1); stopping = vf > 6 && throttle < -0.5; }
        else vf -= t.acc * 0.6 * -throttle * h * (1 + Math.min(0, vf) / 9);
      } else vf -= vf * 0.75 * h + Math.sign(vf) * Math.min(Math.abs(vf), 0.6 * h); // rodadura y freno de motor
      if (brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 13 * h);
      vf -= vf * Math.abs(vf) * 0.0011 * h; // aire
      if (real && vf > max) vf -= (vf - max) * Math.min(1, h * 2); // motor dañado: no pasa de su nueva máxima
      if (dt > 0) accel += (vf - vf0) / dt; // (dos cuadros con la misma hora: sin esto da 0/0 y la cámara se pierde)
      this.vel.x = fx * vf - fz * vl;
      this.vel.z = fz * vf + fx * vl;
      // giro: menos sensible a alta velocidad para que no culebree
      const sp = Math.abs(vf);
      const turnK = Math.min(1, sp / 4) / (1 + sp / 26);
      const dir = vf >= 0 ? 1 : -1;
      const hand = brake && sp > 7;
      let yawWant = (this.steerIn + (real ? this.pull * Math.min(1, sp / 12) : 0)) * t.turn * turnK * dir * (hand ? 1.55 : 1);
      if (real) {
        // las llantas no dan para girar más cerrado de lo que aguanta su agarre: a alta velocidad el carro
        // se abre un poco (y si se pasa apenas, la cola se suelta); sin freno de mano, derrapando tiende a
        // enderezarse hacia donde va
        if (!hand && sp > 3) {
          // despacio el carro se abre (subviraje) y no se desliza; rápido la cola se suelta un poco
          const k = 0.9 + 0.3 * Math.max(0, Math.min(1, (sp - 18) / 10));
          const ym = (hv.lat * (this.sliding ? 0.84 : 1) * k) / sp;
          yawWant = Math.max(-ym, Math.min(ym, yawWant));
          if (this.sliding) yawWant += 2.2 * Math.atan2(vl, Math.max(1, sp));
        }
        // inercia: el carro tarda en empezar (y en dejar) de girar, más cuanto más pesa; derrapando,
        // la trompa sigue girando un poco por su cuenta hasta que se contravolantea
        this.yawRate += (yawWant - this.yawRate) * Math.min(1, h * hv.yawK * (this.sliding ? 0.55 : 1));
        this.heading += this.yawRate * h;
      } else this.heading += yawWant * h;
      // agarre: la velocidad se alinea con la trompa conservando casi todo el impulso;
      // con freno de mano el agarre cae y el carro derrapa (y se puede contravolantear)
      const gripTarget = hand ? 1.3 : t.grip;
      this.grip += (gripTarget - this.grip) * Math.min(1, h * (gripTarget > this.grip ? 2.2 : 14));
      fx = Math.cos(this.heading); fz = Math.sin(this.heading);
      vf = this.vel.x * fx + this.vel.z * fz;
      vl = this.vel.x * -fz + this.vel.z * fx;
      let lost = vl * (1 - Math.exp(-this.grip * h));
      let keep = 0.82;
      if (real) {
        // las llantas aguantan hasta cierto empuje lateral: pasado ese límite el carro se desliza.
        // Frenando fuerte el peso se va adelante y atrás se suelta más fácil.
        const lim = hv.lat * (hand ? 0.38 : 1) * (this.sliding ? 0.84 : 1) * (stopping ? 0.78 : 1) * h;
        if (Math.abs(lost) > lim) { lost = Math.sign(lost) * lim; this.sliding = true; keep = hv.scrub; }
        else if (Math.abs(vl) < 1.2) this.sliding = false;
      }
      const before = real ? Math.hypot(vf, vl) : 0;
      vl -= lost;
      if (Math.abs(vf) > 0.5) vf += Math.sign(vf) * Math.abs(lost) * keep;
      // girar no le da velocidad al carro: el impulso que se conserva nunca supera el que traía
      if (real && Math.hypot(vf, vl) > before) vf = Math.sign(vf) * Math.sqrt(Math.max(0, before * before - vl * vl));
      this.vel.x = fx * vf - fz * vl;
      this.vel.z = fz * vf + fx * vl;
      this.slip = Math.abs(vl);
      this.integrate(h);
    }
    this.accel = accel / steps;
    this.throttle = throttle;
    this.braking = brake || (throttle < 0 && this.speed > 0.5);
    this.steerVis += (this.steerIn - this.steerVis) * Math.min(1, dt * 8);
    this.pitchVis += (Math.max(-0.05, Math.min(0.05, this.accel * 0.004 * (real ? hv.roll : 1))) - this.pitchVis) * Math.min(1, dt * 6);
    // balanceo por la fuerza lateral en la curva (los altos y pesados se inclinan más)
    const latA = real ? this.yawRate * this.speed : 0;
    this.rollVis += (Math.max(-0.1, Math.min(0.1, latA * 0.0042 * (real ? hv.roll : 1))) - this.rollVis) * Math.min(1, dt * 5);
    this.sync();
  }
  // registra un golpe (lo usan los choques contra paredes, carros y barandas)
  bump(imp, x, z, nx, nz) {
    this.impact = Math.max(this.impact || 0, imp);
    if (!this.hit || imp > this.hit.imp) this.hit = { imp, x, z, nx, nz };
  }
  integrate(h) {
    this.pos.x += this.vel.x * h;
    this.pos.z += this.vel.z * h;
    // pendiente: los cerros (y las rampas de los pasos a desnivel) frenan al subir
    const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
    const elev = this.world.elev;
    if (elev) this.y = elev.surface(this);
    const ramp = elev ? elev.slope(this) : null;
    const slope = ramp != null ? ramp * 2 : heightAt(this.pos.x + fx, this.pos.z + fz) - heightAt(this.pos.x - fx, this.pos.z - fz);
    this.vel.x -= fx * slope * 2.2 * h;
    this.vel.z -= fz * slope * 2.2 * h;
    // en un puente o dentro de un túnel mandan las barandas, no los edificios
    if (!(elev && elev.constrain(this))) this.collideWorld();
  }
  collideWorld() {
    const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
    for (const o of this.circles) {
      const p = { x: this.pos.x + fx * o, z: this.pos.z + fz * o };
      this.world.collide(p, this.r, _push);
      if (_push.hit) {
        this.pos.x += _push.x; this.pos.z += _push.z;
        const l = Math.hypot(_push.x, _push.z) || 1;
        const nx = _push.x / l, nz = _push.z / l;
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) {
          this.vel.x -= nx * vn * 1.3; this.vel.z -= nz * vn * 1.3;
          this.vel.x *= 0.85; this.vel.z *= 0.85;
          this.bump(-vn, p.x - nx * this.r, p.z - nz * this.r, nx, nz);
          // gira un poco al chocar con la esquina
          const side = Math.sign(o) * (fx * nz - fz * nx);
          this.heading += side * Math.min(0.25, -vn * 0.012);
        }
      }
    }
  }
  // La calle se dibuja unos centímetros encima del terreno, y la vereda más: Rapier lleva las llantas sobre lo dibujado, y
  // todos los demás carros (parqueados, del tráfico, el que dejaste) se apoyan aquí. Sin esto se les hundían 10 cm las llantas.
  // apoyo: { k (0..1, cuánto vale), y (altura sobre el terreno), p (cabeceo), r (ladeo) }
  // Quieto, en las cuatro llantas; andando, en los dos ejes y de a poco. Devuelve null si la inclinación la da el terreno o la vía.
  asienta(rs) {
    const a = this.apoyo;
    if (!a) return null;
    // en un paso a desnivel la calzada también se dibuja un poco encima de su altura (lo mismo que en manejo.js)
    let via = 0;
    if (this.el) via = Math.min(this.el.kind === 't' ? 0.1 : 0.14, Math.abs(this.lift) * 0.3);
    if (this.el && (this.lift < 0 || this.lift > 0.3)) { a.y = via; a.en = null; return null; }
    const x = this.pos.x, z = this.pos.z, h = this.heading;
    if ((this.driver === null || this.boarding) && rs == null) {
      // quieto en el mismo sitio: ya está hecha la cuenta
      if (a.en && a.en.x === x && a.en.z === z && a.en.h === h) return a;
      if (!pisoListo(x, z)) { a.en = null; return a.y > 0 && a.p != null ? a : null; }
      this.apoya();
      a.en = { x, z, h };
      return a;
    }
    a.en = null;
    if (!pisoListo(x, z)) return null; // de una cuadra a otra que no está lista, sigue a la altura que traía
    const l = this.t.L * 0.31, fx = Math.cos(h) * l, fz = Math.sin(h) * l, ref = this.y + a.y;
    const f = groundY(x + fx, z + fz, ref), b = groundY(x - fx, z - fz, ref), k = this.driver === null || !a.ya ? 1 : 0.3; // que un bordillo no lo haga brincar
    a.y += (Math.max(via, Math.min(0.4, (f + b) / 2 - this.y)) - a.y) * k;
    a.p = (a.p || 0) + (Math.atan2(f - b, 2 * l) - (a.p || 0)) * k;
    a.r = (a.r || 0) * (1 - k); a.ya = true;
    return rs == null ? a : null;
  }
  apoya() {
    const a = this.apoyo, fx = Math.cos(this.heading), fz = Math.sin(this.heading), L = Math.max(0.5, this.t.L * 0.31), W = Math.max(0.2, this.t.W * 0.43);
    const h = (l, w) => groundY(this.pos.x + fx * l - fz * w, this.pos.z + fz * l + fx * w, this.y + (a.y || 0));
    const fr = h(L, W), fl = h(L, -W), br = h(-L, W), bl = h(-L, -W);
    a.y = Math.max(0, Math.min(0.4, (fr + fl + br + bl) / 4 - this.y));
    a.p = Math.atan2(fr + fl - br - bl, 4 * L); a.r = this.t.W < 1 ? 0 : Math.atan2(fr + br - fl - bl, 4 * W);
    return a;
  }
  sync() {
    this.y = this.world.elev ? this.world.elev.surface(this) : heightAt(this.pos.x, this.pos.z);
    const m = this.mesh;
    m.position.set(this.pos.x, this.y, this.pos.z);
    m.rotation.set(0, -this.heading, 0);
    // inclinación con la pendiente
    const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
    const L = this.t.L / 2;
    const rs = this.world.elev ? this.world.elev.slope(this) : null;
    const pitch = rs != null ? Math.atan(rs) : Math.atan2(heightAt(this.pos.x + fx * L, this.pos.z + fz * L) - heightAt(this.pos.x - fx * L, this.pos.z - fz * L), L * 2);
    const body = m.userData.body;
    const ap = this.asienta(rs), sube = this.apoyo ? this.apoyo.y * this.apoyo.k : 0;
    m.position.y += sube;
    bajaSombra(m, sube);
    body.rotation.z = (ap ? pitch + (ap.p - pitch) * ap.k : pitch) + this.pitchVis;
    // los faros proyectan luz solo si alguien maneja
    m.userData.beam.visible = this.driver !== null && !this.lightsOut;
    // balanceo al girar
    const sp = this.speed;
    body.rotation.x = (this.driver === 'player' ? -this.rollVis : -this.steerVis * Math.min(1, Math.abs(sp) / 20) * 0.06) - (ap ? ap.r * ap.k : 0);
    if (body.userData.wheels) spinWheels(this, body); // ruedas sueltas del modelo detallado (car3d.js)
    if (body.userData.doors || this.doorSwing) animDoors(this, body); // puertas que se abren al subir y bajar
    if (this.t.onSync) this.t.onSync(this); // p. ej. el cuerpo trasero del bus articulado
  }
}
