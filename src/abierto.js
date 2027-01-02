// Los carros sin techo ni puertas (el Jeep CJ-5): quien maneja va a la vista, sentado en su asiento y con las manos en el volante, que gira.
// Sirve para cualquier modelo que traiga sus medidas en `abierto` (carmodels.js): asiento, piso, pedales, volante y de dónde se agarra
// para subir (subir.js). Los conductores del tráfico son una malla quieta con esa pose, calculada una sola vez por persona (abiertopose.js);
// el jugador se posa en cada cuadro y sus manos siguen al aro.
import * as THREE from 'three';
import { CAR_TYPES } from './actors.js';
import { horneaChofer } from './mototaxi.js';
import { cargaPeaton } from './peatones3d.js';
import { boardSpec, planBoard, solvePose, seatScale, manosVolante } from './subir.js';
import { posaAbierto } from './abiertopose.js';
import { animateHero } from './hero.js';
import { gente, setPersonK } from './gente.js';

// gente que ya está en el juego
const CHOFERES = ['hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'hincha-barcelona'];
const GIRA = 0.9, GIRA_IA = 0.12; // cuánto gira el volante (rad); el de los que manejan solos, apenas: su chofer no mueve los brazos
const DE_CERCA = 24; // a esta distancia el chofer lleva su malla completa
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const SPECS = new Map(); // las medidas de cada modelo y la pose final de subirse
function medidas(t) {
  let m = SPECS.get(t.abierto);
  if (!m) { const S = boardSpec(t), plan = planBoard(S, S.talla); SPECS.set(t.abierto, (m = { S, fin: plan.pose(plan.T), choferes: new Map() })); }
  return m;
}
// con el cuerpo de cajas (mientras baja su modelo) iría metido en una cabina cerrada: no se lo dibuja
const conModelo = (body) => !!(body.geometry && body.geometry.attributes && body.geometry.attributes.uv);

// ---------- el chofer de los que andan solos ----------
let mejora = null; // lo que main.js les agrega a los materiales (nubes)
const ropa = new Map(); // id → su material, uno para todos los modelos
function chofer(t, id) {
  const M = medidas(t), ya = M.choferes.get(id);
  if (ya) return ya;
  const m = cargaPeaton(id);
  if (!m) return null;
  let mat = ropa.get(id);
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({ map: m.tex || null, emissive: '#ffffff', emissiveMap: m.tex || null, emissiveIntensity: 0.14 });
    if (mejora) mejora(mat);
    ropa.set(id, mat);
  }
  const c = { geos: horneaChofer(m, posaAbierto(m.d, M.S)), mat };
  M.choferes.set(id, c);
  return c;
}
function sienta(v, body, cerca) {
  const ud = body.userData;
  if (ud.quien === undefined) ud.quien = CHOFERES[Math.floor(Math.random() * CHOFERES.length)];
  const c = chofer(v.t, ud.quien);
  if (!c) return;
  if (!ud.chofer) { ud.chofer = new THREE.Mesh(c.geos[1], c.mat); ud.chofer.visible = false; ud.chofer.layers.mask = body.layers.mask; body.add(ud.chofer); }
  ud.chofer.geometry = c.geos[cerca ? 0 : 1];
  ud.chofer.castShadow = cerca;
}
function muestra(v, body) {
  const c = body.userData.chofer;
  if (c) c.visible = v.driver !== null && v.driver !== 'player' && !v.boarding && !v.burnt && conModelo(body);
}
// unas veces por segundo (traffic.js)
export function updateAbiertos(vehicles, px, pz, alCrear) {
  if (alCrear && !mejora) mejora = alCrear;
  for (const v of vehicles) {
    if (!v.t.abierto || !v.mesh) continue;
    const body = v.mesh.userData.body, d = Math.hypot(v.pos.x - px, v.pos.z - pz);
    if (v.driver === 'ai') sienta(v, body, d < DE_CERCA);
    muestra(v, body);
  }
}

// ---------- en cada cuadro ----------
export function alMover(v) {
  const body = v.mesh.userData.body, ud = body.userData;
  muestra(v, body);
  ud.vuelta = clamp(v.steerVis || 0, -1, 1) * (v.driver === 'player' ? GIRA : GIRA_IA);
  if (ud.volante) ud.volante.rotation.z = ud.vuelta; // su eje (car3d.js, attachSueltas)
}
for (const t of Object.values(CAR_TYPES)) if (t.abierto) t.onSync = alMover;

// ---------- el jugador al volante ----------
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const pose = { c: { air: true }, q: new Float32Array(56), h: new Float32Array(3), w: 1, fist: 0.8, update() { return this.w; } };
let sentado = null, tira = 0; // el carro en el que se lo está dibujando, y cuánto lo echan adelante la frenada y el arranque
// en los túneles el carro se dibuja en otra capa (elevated.js): el jugador, en la misma
const capas = (m, mask) => { if (m.userData.capaMoto !== mask) { m.userData.capaMoto = mask; m.traverse((o) => { o.layers.mask = mask; }); } };
// la pose de manejar con el volante girado (rad); s: el tamaño del cuerpo; echa: el tronco, de más hacia adelante (rad)
export function poseAbierto(t, vuelta, s, out, echa = 0) {
  const { S, fin } = medidas(t), [L, R] = manosVolante(S, vuelta);
  return solvePose({ ...fin, lean: fin.lean + echa, headYaw: 0.3 * vuelta, handL: [[L, 1]], handR: [[R, 1]] }, { x: S.seat.x, z: -S.seat.d, yaw: 0, y: 0, s }, S.seat.y, () => 0, out);
}
// main.js, en cada cuadro, después de sientaJugador (mototaxi.js) y sientaEnMoto (enmoto.js): los dos sueltan al jugador antes de que esto lo siente
export function sientaEnAbierto(player, dt, suelo) {
  const v = player.vehicle, m = player.mesh;
  if (!v || !v.t || !v.t.abierto || !v.mesh || !m) {
    if (!sentado) return;
    sentado = null;
    if (!m || m.userData.board !== pose) return; // pasó directo a una moto o a una mototaxi: ya lo sentaron ellas
    capas(m, 1);
    m.rotation.set(0, -player.heading, 0);
    m.userData.board = null;
    if (v) m.visible = false; // pasó directo a un carro cerrado
    if (!player.maneuver) setPersonK(m, 1);
    return;
  }
  if (sentado !== v) { sentado = v; tira = 0; }
  const body = v.mesh.userData.body, { S } = medidas(v.t), base = m.userData.baseScale * gente.k, sc = seatScale(S, base);
  tira += (clamp(-(v.accel || 0) / 90, -0.05, 0.09) - tira) * (1 - Math.exp(-6 * dt));
  setPersonK(m, sc / base);
  v.mesh.updateMatrixWorld(true);
  _m.makeTranslation(S.seat.x, 0, -S.seat.d).premultiply(body.matrixWorld).decompose(_p, _q, _s);
  m.position.copy(_p); m.quaternion.copy(_q);
  m.visible = conModelo(body);
  capas(m, body.layers.mask);
  poseAbierto(v.t, body.userData.vuelta || 0, sc, pose, tira);
  m.userData.board = pose;
  animateHero(m, 0, dt, 0, suelo);
}
