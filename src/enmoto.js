// El jugador manejando una moto (propcars.js): va a la vista, sentado, con las manos en el manubrio y los pies en los
// estribos. Detenido apoya el izquierdo en el suelo. En las curvas mete el cuerpo hacia adentro y mira hacia donde
// dobla; al frenar se va hacia adelante, al acelerar hacia atrás, rápido se agacha y un choque lo sacude.
// La moto (y con ella el jugador) se acuesta en manejo.js. Subir y bajar: planMoto y planExit, en subir.js, que
// terminan y empiezan en la pose de detenido de aquí.
import * as THREE from 'three';
import { boardSpec, solvePose, seatScale, TRONCO_MOTO } from './subir.js';
import { gente, setPersonK } from './gente.js';
import { animateHero } from './hero.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (v) => v * v * (3 - 2 * v);
export const SPEC = boardSpec({ L: 2, W: 0.8, H: 1.2, group: 'moto' });
export const esMoto = (t) => t.group === 'moto' || !!t.moto; // moto: las medidas propias de un modelo (motopolicia.js)
const SPECS = new Map();
export const specDeMoto = (t) => { if (!t.moto) return SPEC; let S = SPECS.get(t); if (!S) SPECS.set(t, (S = boardSpec(t))); return S; };

// Cómo va: pie (1: el izquierdo en el suelo, 0: los dos en los estribos), lat (la curva: + a la derecha, en radianes de
// inclinación), acc (m/s², − frenando), vel (0 a 1, qué tan rápido va), golpe (sacudida de un choque), atras (0 a 1:
// retrocediendo, mira por encima del hombro), mL y mR (cuánto corrió un choque cada lado del manubrio)
export const quieto = () => ({ pie: 1, lat: 0, acc: 0, vel: 0, golpe: 0, gv: 0, atras: 0, vuelta: 0, mL: [0, 0, 0], mR: [0, 0, 0] });
export function avanza(e, v, dt) {
  const k = (r) => 1 - Math.exp(-r * dt), sp = v.speed || 0, ab = Math.abs(sp);
  const lat = ab > 1 ? clamp(Math.atan(((v.yawRate || 0) * sp) / 9.81), -0.6, 0.6) : 0;
  e.lat += (lat - e.lat) * k(7);
  e.acc += (clamp(v.accel || 0, -14, 10) - e.acc) * k(6);
  e.vel += (clamp((sp - 8) / 18, 0, 1) - e.vel) * k(2);
  // el pie baja al detenerse y sube apenas arranca
  e.pie = clamp(e.pie + (ab < 0.9 && !((v.throttle || 0) > 0.1 && !v.dead) ? 1 : -1) * dt * 3.6, 0, 1);
  e.atras += ((sp < -0.6 ? 1 : 0) - e.atras) * k(5);
  if (v.impact > 2) e.gv = Math.max(e.gv, Math.min(5, v.impact * 0.35));
  for (let r = Math.min(dt, 0.05); r > 0; r -= 1 / 120) { const h = Math.min(r, 1 / 120); e.gv += (-150 * e.golpe - 15 * e.gv) * h; e.golpe += e.gv * h; }
  return e;
}
// la muñeca de cada lado (1: la izquierda); en las motos con manubrio que gira (dir: su eje y un punto de él) va con él
const _g = new THREE.Vector3(), _o = new THREE.Vector3(), _e = new THREE.Vector3();
const muneca = (S, lado, m, vuelta) => {
  _g.set(S.grip.x, S.grip.y, -lado * S.grip.d);
  if (vuelta && S.dir) { _o.set(...S.dir.piv); _g.sub(_o).applyAxisAngle(_e.set(...S.dir.eje), vuelta).add(_o); }
  return [[{ x: _g.x + m[0], y: _g.y + m[1], d: -_g.z - m[2] }, 1]];
};
// lo que pide la pose de manejar, en el espacio de la moto (S: sus medidas)
export function pideEnMoto(e, S = SPEC) {
  const { seat, estribo: E, suelo: G } = S;
  const { lat, acc } = e, p = smooth(e.pie), frena = clamp(-acc / 10, 0, 1), sale = clamp(acc / 9, 0, 1);
  const pie = (lado, k) => ({ x: lerp(E.x, G.x, k), d: lado * lerp(E.d, G.d, k), y: lerp(E.y, G.y || 0, k), y2: null, k: 0, yaw: 0, up: 0.03 * Math.sin(Math.PI * k), pitch: (G.pitch || 0) * k, on: 1 });
  return {
    hip: { x: seat.x - 0.03 * e.vel, d: -0.09 * lat + (G.cadera || 0) * p }, sit: 1, yaw: 0,
    lean: clamp((S.tronco ?? TRONCO_MOTO) + 0.2 * e.vel + 0.17 * frena - 0.12 * sale + e.golpe, -0.05, 0.75),
    tilt: 0.3 * lat, headTilt: -0.4 * lat, head: 0.04 * e.vel + 0.12 * frena + 0.7 * e.golpe, headYaw: 0.55 * lat - 0.7 * e.atras,
    L: pie(1, p), R: pie(-1, 0), handL: muneca(S, 1, e.mL, e.vuelta), handR: muneca(S, -1, e.mR, e.vuelta),
  };
}
// la pose de manejar en el espacio de la moto; s: tamaño del cuerpo
export const poseEnMoto = (e, s, out, S = SPEC) => solvePose(pideEnMoto(e, S), { x: S.seat.x, z: 0, yaw: 0, y: 0, s }, S.seat.y, () => 0, out);

// un choque dobla la moto (damage.js) y con ella el manubrio: las manos van con él
export function sigueManubrio(e, ud, dt) {
  if (ud && ud.vuelta !== undefined) { // su manubrio es una pieza aparte: gira y, abollada, se corre entero (motopolicia.js)
    const c = ud.manos || [0, 0, 0], k = 1 - Math.exp(-14 * dt);
    e.vuelta = ud.vuelta;
    for (let j = 0; j < 3; j++) { e.mL[j] += (c[j] - e.mL[j]) * k; e.mR[j] += (c[j] - e.mR[j]) * k; }
    return;
  }
  const g = ud && ud.dentGeo, P = g && g.attributes.position;
  if (P && (!ud.manubrio || ud.manubrio.g !== g || ud.manubrio.v !== P.version)) {
    const O = ud.orig, m = (ud.manubrio = { g, v: P.version, L: [0, 0, 0], R: [0, 0, 0] }), n = { L: 0, R: 0 };
    for (let i = 0; i < O.length; i += 3) if (O[i + 1] > 0.95 && Math.abs(O[i + 2]) > 0.3) { const q = O[i + 2] < 0 ? 'L' : 'R'; n[q]++; for (let j = 0; j < 3; j++) m[q][j] += P.array[i + j] - O[i + j]; }
    for (const q of ['L', 'R']) for (let j = 0; j < 3; j++) m[q][j] /= n[q] || 1;
  }
  const k = 1 - Math.exp(-14 * dt), a = P ? ud.manubrio : null;
  for (let j = 0; j < 3; j++) { e.mL[j] += ((a ? a.L[j] : 0) - e.mL[j]) * k; e.mR[j] += ((a ? a.R[j] : 0) - e.mR[j]) * k; }
}

const pose = { c: { air: true }, q: new Float32Array(56), h: new Float32Array(3), w: 1, fist: 0.8, update() { return this.w; } };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
let sentado = null, est = quieto(); // la moto en la que se lo está dibujando, y cómo va
// en los túneles la moto se dibuja en otra capa (elevated.js): el jugador, en la misma, o quedaría la moto sola
const capas = (m, mask) => { if (m.userData.capaMoto !== mask) { m.userData.capaMoto = mask; m.traverse((o) => { o.layers.mask = mask; }); } };
// main.js, en cada cuadro, después de sientaJugador (mototaxi.js)
export function sientaEnMoto(player, dt, suelo) {
  const v = player.vehicle, m = player.mesh;
  if (!v || !v.t || !esMoto(v.t) || !v.mesh || !m) {
    if (!sentado) return;
    sentado = null;
    if (m) capas(m, 1);
    if (!m || (v && v.t && v.t.group === 'mototaxi')) return; // pasó directo a una mototaxi: ya lo sentó ella
    m.rotation.set(0, -player.heading, 0);
    if (m.userData.board === pose) m.userData.board = null;
    if (v) m.visible = false; // pasó directo a un carro
    if (!player.maneuver) setPersonK(m, 1);
    return;
  }
  if (sentado !== v) { sentado = v; est = quieto(); if (v.absSpeed > 2) est.pie = 0; }
  avanza(est, v, dt);
  sigueManubrio(est, v.mesh.userData.body.userData, dt);
  const base = m.userData.baseScale * gente.k, S = specDeMoto(v.t), sc = seatScale(S, base);
  setPersonK(m, sc / base);
  v.mesh.updateMatrixWorld(true);
  _m.makeTranslation(S.seat.x, 0, 0).premultiply(v.mesh.userData.body.matrixWorld).decompose(_p, _q, _s);
  m.position.copy(_p); m.quaternion.copy(_q);
  m.visible = true;
  capas(m, v.mesh.userData.body.layers.mask);
  poseEnMoto(est, sc, pose, S);
  m.userData.board = pose;
  animateHero(m, 0, dt, 0, suelo);
}
