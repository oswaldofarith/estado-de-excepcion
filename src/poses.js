// Los gestos que hace la gente en la calle y que se escogen en el panel de administración: cruzarse de brazos, parar un taxi,
// saludar, peinarse… Sin three ni DOM, para poder probarlos en Node. Todos los personajes comparten el esqueleto de 14
// huesos de crowd.js (adelante +x, arriba +y, la derecha en +z; brazos y piernas cuelgan hacia −y), así que cada gesto se
// escribe una sola vez: adónde va la palma (un punto de ESE cuerpo: su frente, su boca, su cintura), hacia dónde miran los
// dedos y la palma, y por dónde sale el codo. Los ángulos del brazo salen de ahí, con los largos de cada quien.
// Los modelos traen los dedos pegados: mientras dura el gesto su mano se cambia por la de manosgeo.js, que manos.js dibuja.
import { manos, F } from './manosgeo.js';
import { esBaile, cuadro, ronda, entra, BPM } from './baile.js';

export const POSES = [
  { id: 'brazos', nombre: 'Cruzar los brazos' }, { id: 'taxi', nombre: 'Parar un taxi' }, { id: 'saluda', nombre: 'Saludar' },
  { id: 'cintura', nombre: 'Mano en la cintura' }, { id: 'corre', nombre: 'Correr' }, { id: 'cubre', nombre: 'Cubrirse la cara' },
  { id: 'peina', nombre: 'Peinarse con la mano' },
  { id: 'zapatos', nombre: 'Mirarse los zapatos' }, { id: 'pasadores', nombre: 'Amarrarse los pasadores' }, { id: 'beso', nombre: 'Lanzar un beso' },
  { id: 'cabeza', nombre: 'Rascarse la cabeza' }, { id: 'celular', nombre: 'Revisar el celular' }, { id: 'reloj', nombre: 'Mirar el reloj' },
  { id: 'cielo', nombre: 'Mirar al cielo' },
];
// y las que solo hace el protagonista: los golpes son animaciones de pelea (hero.js); las otras dos van aquí, como las de todos
export const POSES_HEROE = [
  { id: 'combo', nombre: 'Combo de puños' }, { id: 'patada', nombre: 'Patada alta' },
  { id: 'barba', nombre: 'Peinarse la barba' }, { id: 'chaqueta', nombre: 'Acomodarse la chaqueta' },
];
const IDS = new Set([...POSES.map((p) => p.id), 'barba', 'chaqueta']);
export const esPose = (id) => (IDS.has(id) && id !== 'corre') || esBaile(id); // correr es andar más rápido: lo hace la captura de siempre

const NB = 14, B = { hips: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, armR: 6, foreR: 7, thighL: 8, shinL: 9, footL: 10, thighR: 11, shinR: 12, footR: 13 };
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];
const PI = Math.PI, G = PI / 180;
const ss = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };
const lim = (v, a, b) => (v < a ? a : v > b ? b : v), mez = (a, b, t) => a + (b - a) * t;

// ---------- cuentas (a, desde ao) ----------
const mul = (a, ao, b, bo, o, oo) => {
  const ax = a[ao], ay = a[ao + 1], az = a[ao + 2], aw = a[ao + 3], bx = b[bo], by = b[bo + 1], bz = b[bo + 2], bw = b[bo + 3];
  o[oo] = aw * bx + ax * bw + ay * bz - az * by; o[oo + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oo + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oo + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const rot = (q, qo, x, y, z, o, oo = 0) => {
  const qx = q[qo], qy = q[qo + 1], qz = q[qo + 2], qw = q[qo + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oo] = x + qw * tx + qy * tz - qz * ty; o[oo + 1] = y + qw * ty + qz * tx - qx * tz; o[oo + 2] = z + qw * tz + qx * ty - qy * tx;
};
const inv = (q, qo, o) => { o[0] = -q[qo]; o[1] = -q[qo + 1]; o[2] = -q[qo + 2]; o[3] = q[qo + 3]; return o; };
const eje = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
const nrm = (q, o = 0) => { const l = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1; q[o] /= l; q[o + 1] /= l; q[o + 2] /= l; q[o + 3] /= l; };
const haciaQ = (a, ao, b, bo, t) => { // a se acerca a b
  const d = a[ao] * b[bo] + a[ao + 1] * b[bo + 1] + a[ao + 2] * b[bo + 2] + a[ao + 3] * b[bo + 3] < 0 ? -1 : 1;
  for (let k = 0; k < 4; k++) a[ao + k] += (b[bo + k] * d - a[ao + k]) * t; nrm(a, ao);
};
// el giro cuyos ejes x, y, z son estas tres direcciones (perpendiculares y unitarias)
const deEjes = (x, y, z, o, oo = 0) => {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], tr = m00 + m11 + m22; let s;
  if (tr > 0) { s = Math.sqrt(tr + 1) * 2; o[oo + 3] = s / 4; o[oo] = (m21 - m12) / s; o[oo + 1] = (m02 - m20) / s; o[oo + 2] = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; o[oo + 3] = (m21 - m12) / s; o[oo] = s / 4; o[oo + 1] = (m01 + m10) / s; o[oo + 2] = (m02 + m20) / s; }
  else if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; o[oo + 3] = (m02 - m20) / s; o[oo] = (m01 + m10) / s; o[oo + 1] = s / 4; o[oo + 2] = (m12 + m21) / s; }
  else { s = Math.sqrt(1 + m22 - m00 - m11) * 2; o[oo + 3] = (m10 - m01) / s; o[oo] = (m02 + m20) / s; o[oo + 1] = (m12 + m21) / s; o[oo + 2] = s / 4; }
  nrm(o, oo);
};
const uni = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b, o) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; };
const V = () => new Float64Array(3), Qn = () => new Float64Array(4);
const _a = Qn(), _b = Qn(), _c = Qn(), _v = V(), _w = V(), _x = V(), _y = V(), _z = V();

// ---------- las medidas de un cuerpo ----------
// Lo que un gesto necesita saber de él, sacado de sus propios vértices (en reposo): el contorno de la cabeza (con su pelo),
// dónde están la nariz y la boca, el frente del torso a cada altura, el ancho de la cintura, el grueso del antebrazo y el
// largo de la mano. pos: vértices · due: de qué hueso es cada uno · J: las 14 articulaciones [x, y, z] · muneca: la derecha
const AZ = 13, EL = 12, el0 = -75, elP = 15; // contorno de la cabeza: cada 15° de frente a nuca, y cada 15° de abajo a arriba
const TY = 26, TZ = 11; // el torso: cada 4 cm de alto desde la cadera menos 20 cm, y cada 4 cm de ancho
export function medir(pos, due, J, muneca, est = {}) {
  const n = pos.length / 3, C = J[B.head];
  const M = { cab: new Float32Array(AZ * EL), frente: new Float32Array(TY * TZ), lado: new Float32Array(TY), y0: J[0][1] - 0.2, ...est };
  // la cabeza: el centro, a la altura de los ojos y a media cabeza de fondo
  let alto = -9; for (let i = 0; i < n; i++) if (due[i] === B.head) alto = Math.max(alto, pos[i * 3 + 1]);
  let nx = -9, ny = 0; const tope = alto - (est.gorra ? 0.15 : 0.17), piso = Math.max(C[1] + 0.02, alto - 0.36); // la nariz: lo que más sale al frente, por debajo de la visera
  for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1]; if (due[i] === B.head && Math.abs(pos[i * 3 + 2]) < 0.022 && y < tope && y > piso && pos[i * 3] > nx) { nx = pos[i * 3]; ny = y; } }
  if (est.nariz) { nx = C[0] + est.nariz[0]; ny = C[1] + est.nariz[1]; } // (desde el cuello)
  M.nariz = [nx - C[0], ny - C[1]]; M.alto = alto - C[1];
  const cx = nx - 0.125, cy = ny + 0.045; M.cen = [cx - C[0], cy - C[1], 0];
  M.cab.fill(-1);
  for (let i = 0; i < n; i++) {
    if (due[i] !== B.head) continue;
    const x = pos[i * 3] - cx, y = pos[i * 3 + 1] - cy, z = Math.abs(pos[i * 3 + 2]), r = Math.hypot(x, y, z); if (r < 0.03) continue;
    const a = (Math.atan2(z, x) / PI) * (AZ - 1), e = (Math.asin(y / r) / G - el0) / elP; if (e < -0.6) continue;
    for (let p = Math.max(0, Math.floor(a - 0.35)); p <= Math.min(AZ - 1, Math.ceil(a + 0.35)); p++) for (let q = Math.max(0, Math.floor(e - 0.35)); q <= Math.min(EL - 1, Math.ceil(e + 0.35)); q++) if (Math.abs(p - a) < 0.75 && Math.abs(q - e) < 0.75) M.cab[p * EL + q] = Math.max(M.cab[p * EL + q], r);
  }
  for (let v = 0; v < 6; v++) { const t = M.cab.slice(); for (let p = 0; p < AZ; p++) for (let q = 0; q < EL; q++) if (t[p * EL + q] < 0) { let s = 0, k = 0; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const w = p + i, u = q + j; if (w >= 0 && w < AZ && u >= 0 && u < EL && t[w * EL + u] > 0) { s += t[w * EL + u]; k++; } } if (k) M.cab[p * EL + q] = s / k; } }
  for (let i = 0; i < M.cab.length; i++) if (!(M.cab[i] > 0)) M.cab[i] = 0.12;
  // el torso (con su falda): el frente y el costado
  M.frente.fill(-9); M.lado.fill(-9);
  for (let i = 0; i < n; i++) {
    const j = due[i]; if (j === B.head || (j >= B.armL && j <= B.foreR) || j === B.shinL || j === B.shinR || j === B.footL || j === B.footR) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = (y - M.y0) / 0.04, b = z / 0.04 + (TZ - 1) / 2;
    for (let p = Math.max(0, Math.floor(a)); p <= Math.min(TY - 1, Math.ceil(a)); p++) {
      if (Math.abs(x) < 0.09) M.lado[p] = Math.max(M.lado[p], Math.abs(z));
      for (let q = Math.max(0, Math.floor(b)); q <= Math.min(TZ - 1, Math.ceil(b)); q++) M.frente[p * TZ + q] = Math.max(M.frente[p * TZ + q], x);
    }
  }
  for (let p = 0; p < TY; p++) for (let q = 0; q < TZ; q++) if (M.frente[p * TZ + q] < -1) M.frente[p * TZ + q] = -0.02;
  for (let p = 0; p < TY; p++) if (M.lado[p] < 0) M.lado[p] = p ? M.lado[p - 1] : 0.17;
  // el brazo
  const E = J[B.foreR], W = muneca, d = uni([W[0] - E[0], W[1] - E[1], W[2] - E[2]]), l2 = Math.hypot(W[0] - E[0], W[1] - E[1], W[2] - E[2]), rs = [], mx = [], mz = []; let punta = 0;
  for (let i = 0; i < n; i++) {
    if (due[i] !== B.foreR) continue;
    const x = pos[i * 3] - E[0], y = pos[i * 3 + 1] - E[1], z = pos[i * 3 + 2] - E[2], t = x * d[0] + y * d[1] + z * d[2], r = Math.hypot(x - t * d[0], y - t * d[1], z - t * d[2]);
    if (t > l2 * 0.35 && t < l2 * 0.8) rs.push(r); else if (Math.abs(t - l2) < 0.022) { mx.push(Math.abs(x - t * d[0])); mz.push(Math.abs(z - t * d[2])); }
    punta = Math.max(punta, t);
  }
  const lb = Math.hypot(E[0] - J[B.armR][0], E[1] - J[B.armR][1], E[2] - J[B.armR][2]), bs = []; { const d = uni([E[0] - J[B.armR][0], E[1] - J[B.armR][1], E[2] - J[B.armR][2]]); for (let i = 0; i < n; i++) if (due[i] === B.armR) { const v = [0, 1, 2].map((k) => pos[i * 3 + k] - J[B.armR][k]), t = punto(v, d); if (t > lb * 0.55 && t < lb * 0.85) bs.push(Math.hypot(...v.map((c, k) => c - t * d[k]))); } }
  const med = (v, k, si) => (v.length ? v.sort((a, b) => a - b)[Math.floor((v.length - 1) * k)] : si);
  M.la = Math.hypot(E[0] - J[B.armR][0], E[1] - J[B.armR][1], E[2] - J[B.armR][2]); M.lf = l2;
  M.brazo = lim(med(bs, 0.7, 0.05), 0.03, 0.09); M.grueso = est.grueso || med(rs, 0.7, 0.04); M.mano = est.mano || lim((punta - l2) * 1.06, 0.165, 0.2);
  M.ancho = [lim(med(mx, 0.85, 0.035), 0.026, 0.042) / (0.1424 * M.mano), lim(med(mz, 0.85, 0.028), 0.02, 0.036) / (0.0948 * M.mano)]; // cuánto más gruesa que la mano de manosgeo.js es su muñeca, a lo ancho y a lo hondo
  M.muslo = Math.hypot(...J[B.shinR].map((v, k) => v - J[B.thighR][k])); M.canilla = Math.hypot(...J[B.footR].map((v, k) => v - J[B.shinR][k])); M.tobillo = J[B.footR][1];
  M.J = J.map((p) => p.slice()); // (para pasar un punto del reposo a su hueso)
  return M;
}
// un punto de la cabeza en su marco (desde la articulación): az 0° al frente, 90° al lado s, 180° la nuca; el: alto; fuera: cuánto más afuera
function enCabeza(M, az, el, s, fuera, o) {
  const a = lim((az / 180) * (AZ - 1), 0, AZ - 1.001), e = lim((el - el0) / elP, 0, EL - 1.001), p = Math.floor(a), q = Math.floor(e), u = a - p, v = e - q, g = M.cab;
  const r = mez(mez(g[p * EL + q], g[(p + 1) * EL + q], u), mez(g[p * EL + q + 1], g[(p + 1) * EL + q + 1], u), v) + fuera, c = Math.cos(el * G);
  o[0] = M.cen[0] + r * c * Math.cos(az * G); o[1] = M.cen[1] + r * Math.sin(el * G); o[2] = s * r * c * Math.sin(az * G); return o;
}
// lo que más sale el frente del torso a esa altura (y desde el suelo, en reposo) y a ese lado
function frente(M, y, z) {
  const a = lim((y - M.y0) / 0.04, 0, TY - 1.001), b = lim(z / 0.04 + (TZ - 1) / 2, 0, TZ - 1.001), p = Math.floor(a), q = Math.floor(b), u = a - p, v = b - q, g = M.frente;
  return mez(mez(g[p * TZ + q], g[(p + 1) * TZ + q], u), mez(g[p * TZ + q + 1], g[(p + 1) * TZ + q + 1], u), v);
}
const costado = (M, y) => { const a = lim((y - M.y0) / 0.04, 0, TY - 1.001), p = Math.floor(a); return mez(M.lado[p], M.lado[p + 1], a - p); };

// ---------- el gesto de una persona ----------
const vaciaM = () => ({ on: false, w: 0, P: V(), q: Qn(), a: 0, b: 0, m: 0, l: 0.18 });
// lado: con qué mano lo hace (1 derecha, −1 izquierda) · libre: qué manos tiene libres [izquierda, derecha]
export const nuevoGesto = () => ({ id: null, w: 0, t: 0, lado: 1, libre: [true, true], semilla: Math.random() * 10, manos: [vaciaM(), vaciaM()], dx: 0, dy: 0, dz: 0, pie: 0, pulso: 0, compas: null, viejo: null, mz: 1, cu: null, otroS: V(), otroE: V() });
const ENTRA = { pasadores: 1.6, zapatos: 0.7, brazos: 0.75, cintura: 0.65, cubre: 0.66, beso: 0.55, taxi: 0.88, saluda: 0.6, peina: 0.75, cabeza: 0.7, reloj: 0.6, celular: 0.7, cielo: 0.8, barba: 0.65, chaqueta: 0.55 };
const LADO = { reloj: -1 }; // el reloj va en la izquierda
// lo que manda la escena: qué gesto (o null) hace ahora. Entra y sale suave; si cambia de uno a otro, primero baja el que tenía
export function avanza(g, id, dt, sube = 1, baja = 1) {
  let quiere = id && esPose(id) ? id : null;
  // bailando: el pulso es el de la música de todas (g.compas) o el suyo; de un paso a otro se pasa al terminar la ronda, sin bajar los brazos
  if (esBaile(g.id) && g.w > 0) {
    const antes = g.pulso, cada = Math.max(ronda(g.id), esBaile(quiere) ? ronda(quiere) : 1); g.pulso = g.compas ?? antes + (dt * BPM) / 60;
    if (g.mz < 1) g.mz = Math.min(1, g.mz + Math.abs(g.pulso - antes));
    const cierra = Math.floor(g.pulso / cada + 1e-9) !== Math.floor(antes / cada + 1e-9);
    const vira = g.w >= 1 && g.cu && g.cu.vuelta; // a media vuelta no se suelta: la termina
    if (esBaile(quiere) && quiere !== g.id && g.compas == null) { if (vira) quiere = g.id; } // escogido a mano (Admin): suelta este y entra al otro, sin esperar la ronda
    else if (esBaile(quiere) && quiere !== g.id) { if (cierra && g.w >= 1) { g.viejo = g.id; g.mz = 0; g.id = quiere; } else quiere = g.id; }
    else if (!quiere && baja <= 1 && vira) quiere = g.id;
  } else if (esBaile(quiere)) { if (!entra(quiere, g.compas ?? 0)) quiere = null; g.pulso = g.compas ?? 0; g.viejo = null; g.mz = 1; g.cu = null; }
  if (g.id !== quiere && g.w <= 0) { g.id = quiere; g.t = 0; }
  if (LADO[g.id] && g.libre[LADO[g.id] > 0 ? 1 : 0]) g.lado = LADO[g.id];
  const dur = ENTRA[g.id] || (esBaile(g.id) ? 0.7 : 0.5);
  if (g.id && g.id === quiere) { g.w = Math.min(1, g.w + (dt * sube) / dur); g.t += dt; }
  else if (g.id) { g.w = Math.max(0, g.w - (dt * baja) / (dur * 0.85)); if (g.w <= 0) { g.id = quiere; g.t = 0; } }
  return g.w > 0;
}
const suave = (g) => ss(0, 1, g.w);

// ---------- el tronco y la cabeza ----------
// [inclina hacia adelante, gira hacia el lado s, ladea hacia el lado s] de espalda, pecho y cabeza; cad: la cadera (se corre y se ladea)
// la barba: la mano baja del labio a la punta, la suelta y vuelve arriba por fuera · la chaqueta: un jalón, afloja, y otro más firme
const barba = (t) => { const u = (t % 1.7) / 1.7; return { baja: ss(0.05, 0.58, u) * (1 - ss(0.66, 0.98, u)), fuera: Math.sin(PI * ss(0.55, 1, u)) }; };
const jalon = (t) => { const u = t % 2.6; return Math.sin(PI * ss(0.45, 0.95, u)) * 0.6 + Math.sin(PI * ss(1.05, 1.7, u)); };
const T0 = { esp: [0, 0, 0], pecho: [0, 0, 0], cab: [0, 0, 0], cad: 0 };
const TRONCO = {
  brazos: (t) => ({ esp: [-0.02, 0, 0], pecho: [0.02 - 0.008 * Math.sin(t * 1.6), 0, 0], cab: [0.02 * Math.sin(t * 0.9), 0.30 * Math.sin(t * 0.55), 0.02], cad: 0.6 }),
  taxi: (t) => ({ esp: [0.02, 0, -0.07], pecho: [0.02, 0.06, -0.08], cab: [-0.03, 0.38 + 0.12 * Math.sin(t * 1.3), 0.02], cad: 0 }),
  saluda: (t) => ({ esp: [0, 0, -0.03], pecho: [0, 0, -0.03], cab: [-0.03 + 0.05 * Math.sin(t * 2.4), 0.05, 0.07], cad: 0 }),
  cintura: (t) => ({ esp: [0, 0, 0.05], pecho: [-0.02, 0, 0.05], cab: [0.02, 0.35 * Math.sin(t * 0.5), -0.05], cad: 1 }),
  cubre: (t) => ({ esp: [0.12, 0, 0], pecho: [0.12, 0, 0], cab: [0.22 + 0.02 * Math.sin(t * 5), 0, 0], cad: 0 }),
  peina: (t) => ({ esp: [-0.01, 0, 0], pecho: [-0.03, 0, 0.02], cab: [0.03, -0.1, -0.1 + 0.05 * Math.sin((t / 1.9) * PI * 2)], cad: 0.5 }),
  zapatos: (t) => ({ esp: [0.10, 0, 0], pecho: [0.14, 0.04, 0], cab: [0.60, 0.10 + 0.10 * Math.sin(t * 0.9), 0], cad: 0 }),
  pasadores: (t) => ({ esp: [0, 0, 0], pecho: [0, 0, 0], cab: [0.28, 0.12, 0], cad: 0 }), // (la espalda, en agacha)
  beso: (t) => { const f = beso(t); return { esp: [0.05 * f.ida, 0, 0], pecho: [0.07 * f.ida, 0, 0], cab: [0.04 - 0.10 * f.ida, 0, 0.06], cad: 0.4 }; },
  reloj: (t) => ({ esp: [0.02, 0, 0], pecho: [0.03, 0.05, 0], cab: [0.40 + 0.02 * Math.sin(t * 1.7), 0.12, 0.04], cad: 0 }),
  celular: (t) => ({ esp: [0.02, 0, 0], pecho: [0.06, 0.03, 0], cab: [0.42 + 0.02 * Math.sin(t * 1.1), 0.10 + 0.02 * Math.sin(t * 0.7), 0.03], cad: 0.5 }),
  cielo: (t) => ({ esp: [-0.06, 0, 0], pecho: [-0.10, 0.02, 0], cab: [-0.46 + 0.03 * Math.sin(t * 0.8), 0.22 * Math.sin(t * 0.5), 0.04 * Math.sin(t * 0.37)], cad: 0.4 }),
  barba: (t) => ({ esp: [-0.01, 0, 0], pecho: [-0.02, 0, 0.02], cab: [-0.06 + 0.05 * barba(t).baja, 0.10 * Math.sin(t * 0.7), -0.05], cad: 0 }),
  chaqueta: (t) => { const k = jalon(t); return { esp: [-0.02 - 0.02 * k, 0, 0], pecho: [-0.03 - 0.05 * k, 0, 0], cab: [0.02 - 0.03 * k, 0.10 * Math.sin(t * 1.21), 0.05 * Math.sin(t * 2.4)], cad: 0 }; },
  cabeza: (t) => ({ esp: [0.01, 0, 0], pecho: [0.01, 0, 0.02], cab: [0.10, -0.12, -0.10], cad: 0.4 }),
};
// el beso: los dedos en los labios, el beso, la mano que se va y se queda un momento abierta
const beso = (t) => { const u = (t % 2.8) / 2.8; return { ida: ss(0.30, 0.50, u) * (1 - ss(0.80, 1, u)), u }; };
// gira el hueso j de q (giros locales) en el marco de su padre: adelante, hacia s, ladeado hacia s
function tuerce(q, j, v, s, w) {
  const o = j * 4;
  if (v[0]) { eje(_a, 0, 0, 1, -v[0] * w); mul(_a, 0, q, o, q, o); }
  if (v[1]) { eje(_a, 0, 1, 0, -v[1] * s * w); mul(_a, 0, q, o, q, o); }
  if (v[2]) { eje(_a, 1, 0, 0, v[2] * s * w); mul(_a, 0, q, o, q, o); }
}
// q: los 14 giros locales. Deja puestos el tronco, la cabeza y las piernas; los brazos van después (brazos)
export function tronco(q, g, M, quieta = 1) {
  g.dx = 0; g.dy = 0; g.dz = 0; g.cab = 0;
  if (g.w > 0 && esBaile(g.id)) return baila(q, g, M, suave(g));
  if (!(g.w > 0) || !TRONCO[g.id]) return;
  const w = suave(g), s = g.lado, t = g.t, T = TRONCO[g.id](t + 0);
  g.cab = w; // la cabeza la lleva el gesto (peatonpose.js no la endereza)
  // la cabeza parte del frente, no de donde la tenga la captura
  if (g.id !== 'cintura') { for (let k = 0; k < 4; k++) _b[k] = k === 3 ? 1 : 0; haciaQ(q, 12, _b, 0, w * 0.8); }
  tuerce(q, B.spine, T.esp, s, w); tuerce(q, B.chest, T.pecho, s, w); tuerce(q, B.head, T.cab, s, w);
  if (T.cad && quieta > 0.01) cadera(q, T.cad * w * quieta, s);
  if (g.id === 'zapatos' && quieta > 0.01) pieAdelante(q, g, M, w * quieta);
  if (g.id === 'pasadores') agacha(q, g, M, w * quieta);
}
// el peso en la pierna del lado −s: la cadera se ladea y la otra rodilla se afloja (la espalda queda derecha)
function cadera(q, k, s) {
  const a = 0.055 * k * s; eje(_a, 1, 0, 0, -a); mul(q, 0, _a, 0, q, 0);
  eje(_a, 1, 0, 0, a); mul(_a, 0, q, 4, q, 4); mul(_a, 0, q, B.thighL * 4, q, B.thighL * 4); mul(_a, 0, q, B.thighR * 4, q, B.thighR * 4);
}

// ---------- las piernas ----------
// dónde está el tobillo del lado i (0 izquierda, 1 derecha) visto desde la cadera, y cómo está girado su pie
const MU = [B.thighL, B.thighR];
function pie(q, M, i, P, R) {
  const m = MU[i], L = M.J[m], H = M.J[0];
  mul(q, 0, q, m * 4, _a, 0); mul(_a, 0, q, (m + 1) * 4, _b, 0); mul(_b, 0, q, (m + 2) * 4, R, 0);
  rot(q, 0, L[0] - H[0], L[1] - H[1], L[2] - H[2], P); rot(_a, 0, 0, -M.muslo, 0, _v); P[0] += _v[0]; P[1] += _v[1]; P[2] += _v[2]; rot(_b, 0, 0, -M.canilla, 0, _v); P[0] += _v[0]; P[1] += _v[1]; P[2] += _v[2];
}
// lleva ese tobillo a P (desde la cadera) con el pie girado R; la rodilla, hacia adelante y un poco hacia afuera
const _h = V(), _k = V(), _u = V();
function pierna(q, M, i, P, R, fuera, w) {
  const m = MU[i], L = M.J[m], H = M.J[0], s = i ? 1 : -1, l1 = M.muslo, l2 = M.canilla;
  rot(q, 0, L[0] - H[0], L[1] - H[1], L[2] - H[2], _h);
  _u[0] = P[0] - _h[0]; _u[1] = P[1] - _h[1]; _u[2] = P[2] - _h[2]; const D0 = Math.hypot(..._u), D = lim(D0, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985); uni(_u);
  const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), al = l1 * c, h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
  _k[0] = 1; _k[1] = 0.12; _k[2] = s * fuera; const p = punto(_k, _u); for (let k = 0; k < 3; k++) _k[k] -= p * _u[k]; uni(_k);
  // el muslo: −y hacia la rodilla; la rodilla dobla hacia atrás (giro negativo en z)
  for (let k = 0; k < 3; k++) { _y[k] = -(_u[k] * al + _k[k] * h) / l1; _x[k] = _u[k] * D - (_u[k] * al + _k[k] * h); }
  const ca = -punto(_x, _y) / l2, sa = Math.sqrt(Math.max(1e-8, 1 - ca * ca)); // canilla = −sa·x − ca·y del muslo
  cruz(_u, _k, _z); for (let k = 0; k < 3; k++) _z[k] = -_z[k]; // eje z del muslo: hacia +z con la rodilla al frente
  uni(_z); if (_z[2] < 0) for (let k = 0; k < 3; k++) _z[k] = -_z[k]; uni(_y); cruz(_y, _z, _x);
  deEjes(_x, _y, _z, _a); inv(q, 0, _b); mul(_b, 0, _a, 0, _c, 0); haciaQ(q, m * 4, _c, 0, w);
  eje(_c, 0, 0, 1, -Math.atan2(sa, ca)); haciaQ(q, (m + 1) * 4, _c, 0, w);
  mul(q, 0, q, m * 4, _a, 0); mul(_a, 0, q, (m + 1) * 4, _b, 0); inv(_b, 0, _b); mul(_b, 0, R, 0, _c, 0); haciaQ(q, (m + 2) * 4, _c, 0, w);
}
const _P0 = V(), _P1 = V(), _R0 = Qn(), _R1 = Qn();
// mirarse los zapatos: el pie del lado s se adelanta y se muestra, apoyado en el talón
function pieAdelante(q, g, M, w) {
  const i = g.lado > 0 ? 1 : 0, s = g.lado, mece = Math.sin(g.t * 1.6);
  pie(q, M, i, _P0, _R0);
  _P0[0] += 0.17 * w; _P0[1] += (0.012 + 0.03 * Math.sin(PI * w)) * w; _P0[2] += s * 0.035 * w;
  eje(_a, 0, 1, 0, -s * (0.16 + 0.22 * mece) * w); mul(_a, 0, _R0, 0, _R0, 0); eje(_a, 0, 0, 1, 0.14 * w); mul(_R0, 0, _a, 0, _R0, 0);
  pierna(q, M, i, _P0, _R0, 0.15, 1);
}
// agacharse a amarrarse el zapato del lado s. Con pantalón: la otra pierna va atrás y apoya la rodilla. Con falda larga, o si es una
// persona mayor (M.dobla): se queda de pie, dobla las rodillas lo que puede y la espalda hace el resto
function agacha(q, g, M, w) {
  const s = g.lado, i = s > 0 ? 1 : 0, o = 1 - i, H = M.J[B.thighR][1], K = (M.muslo + M.canilla) / 0.83;
  pie(q, M, i, _P0, _R0); pie(q, M, o, _P1, _R1);
  const y0 = Math.min(_P0[1], _P1[1]);
  if (M.dobla) {
    const baja = ss(0, 1, w), dy = 0.27 * K * baja, dx = -0.25 * K * baja;
    eje(_a, 0, 0, 1, -0.62 * baja); mul(q, 0, _a, 0, q, 0); tuerce(q, B.spine, [0.56, 0, 0], s, baja); tuerce(q, B.chest, [0.46, 0, 0], s, baja);
    _P0[0] += 0.10 * baja; _P0[1] += 0.05 * Math.sin(PI * baja);
    for (const [P, R, k] of [[_P0, _R0, i], [_P1, _R1, o]]) { P[0] -= dx; P[1] += dy; eje(_a, 0, 0, 1, 0); pierna(q, M, k, P, R, 0.06, 1); }
    g.dx = dx; g.dy = -dy; return;
  }
  const atras = ss(0, 0.5, w), baja = ss(0.22, 1, w), dy = (H - 0.375 * K) * baja, dx = -0.30 * K * baja;
  eje(_a, 0, 0, 1, -0.42 * baja); mul(q, 0, _a, 0, q, 0); tuerce(q, B.spine, [0.42, 0, 0], s, baja); tuerce(q, B.chest, [0.40, -0.06, 0], s, baja);
  // el de adelante no se mueve; el de atrás da un paso y queda en la punta
  _P0[0] -= dx; _P0[1] += dy; _P0[2] += s * 0.03 * baja; pierna(q, M, i, _P0, _R0, 0.22, 1);
  // (el de atrás, donde su rodilla quede justo en el suelo)
  const mo = MU[o]; rot(q, 0, M.J[mo][0] - M.J[0][0], M.J[mo][1] - M.J[0][1], M.J[mo][2] - M.J[0][2], _h);
  const ro = 0.062 * K, kx = _h[0] + Math.sqrt(Math.max(0.0025, M.muslo ** 2 - (_h[1] + M.J[0][1] - dy - ro) ** 2)), sx = Math.sqrt(Math.max(0.0025, M.canilla ** 2 - (M.tobillo + 0.135 - ro) ** 2));
  _P1[0] = mez(_P1[0] - 0.43 * K * atras, kx - sx, baja); _P1[1] += dy + 0.06 * Math.sin(PI * atras) + mez(0.05 * atras, 0.135, baja); _P1[2] += -s * 0.015 * atras;
  eje(_a, 0, 0, 1, -mez(0.45 * atras, 1.12, baja)); mul(_R1, 0, _a, 0, _R1, 0); pierna(q, M, o, _P1, _R1, 0.05, 1);
  g.dx = dx; g.dy = -dy;
}

// ---------- bailar ----------
// El paso viene de baile.js; aquí se pone en este cuerpo. Los pies van donde pisan, vistos desde el suelo y no desde la cadera, así no
// resbalan aunque la cadera vaya de un lado a otro; la cadera va tan alta como den las piernas, casi estiradas, y carga hacia la que apoya.
const _Pb = [V(), V()], _Rb = [Qn(), Qn()], _Pd = V(), _Rd = Qn(), _qd = Qn(), _g = Qn();
const mezV = (a, b, t) => a.map((v, i) => mez(v, b[i], t));
function cuadroDe(g) {
  const c = cuadro(g.id, g.pulso); if (g.mz >= 1 || !g.viejo) return c;
  const a = cuadro(g.viejo, 0), t = ss(0, 1, g.mz); // el paso que se deja, quieto en su última pose
  return { ...c, w: mez(a.w, c.w, t), cad: mez(a.cad, c.cad, t), giro: mez(a.giro, c.giro, t), pecho: mezV(a.pecho, c.pecho, t), cab: mezV(a.cab, c.cab, t), bota: mez(a.bota, c.bota, t), antes: a, t };
}
function baila(q, g, M, w) {
  const c = (g.cu = cuadroDe(g)), K = (M.muslo + M.canilla) / 0.83, z0 = g.z0 || 0, su = M.suela || [[-0.05, -M.tobillo, 0], [0.1, -M.tobillo, 0]], punta = su[1];
  g.cab = w;
  for (let i = 0; i < 2; i++) pie(q, M, i, _Pb[i], _Rb[i]);
  const hb = M.tobillo - Math.min(_Pb[0][1], _Pb[1][1]); // a qué altura tiene la cadera antes de bailar
  // cada pie: de donde estaba a donde pisa el paso (al entrar y al salir, primero uno y después el otro, levantándolo)
  const D = [0, 1].map((i) => {
    const s = i ? 1 : -1, f = c.pies[i], ang = Math.atan2(Math.sin(f.g - c.vuelta), Math.cos(f.g - c.vuelta)), hx = M.J[B.footR][0] - M.J[0][0], hz = M.J[MU[1]][2] * 0.92;
    const X = hx + f.x * K, Z = s * (hz + f.z * K), co = Math.cos(ang), si = Math.sin(ang); // +ang gira hacia la izquierda
    const e = i ? ss(0, 0.6, g.w) : ss(0.4, 1, g.w), libre = lim(0.5 - 0.5 * s * c.w, 0, 1), alza = f.sube * f.alto * K, pt = 0.07 * libre + 0.12 * f.sube; // sin peso, el talón se levanta
    eje(_g, 0, 1, 0, ang - s * f.abre); eje(_a, 0, 0, 1, -pt); mul(_g, 0, _a, 0, _Rd, 0);
    // gira sobre la punta del zapato: la punta se queda en su sitio y el tobillo sube
    rot(_g, 0, punta[0], punta[1], 0, _v); rot(_Rd, 0, punta[0], punta[1], 0, _w);
    _Pd[0] = co * X + si * Z + _v[0] - _w[0]; _Pd[1] = M.tobillo + _v[1] - _w[1] + alza; _Pd[2] = -si * X + co * Z + _v[2] - _w[2];
    const b = _Pb[i], bz = b[2] + z0, lejos = Math.hypot(_Pd[0] - b[0], _Pd[2] - bz);
    const o = [mez(b[0], _Pd[0], e), mez(b[1] + hb, _Pd[1], e) + Math.sin(PI * e) * Math.min(0.05, 0.4 * lejos), mez(bz, _Pd[2], e)];
    haciaQ(_Rb[i], 0, _Rd, 0, e); return o;
  });
  // la cadera: entre los dos pies, cargada hacia el que apoya; de ese lado sube
  const wx = 0.5 + 0.5 * c.w, cx = (D[0][0] + (D[1][0] - D[0][0]) * mez(0.5, wx, 0.6)) - (M.J[B.footR][0] - M.J[0][0]) * 1, cz = D[0][2] + (D[1][2] - D[0][2]) * mez(0.5, wx, 0.62);
  eje(_g, 0, 1, 0, -c.giro); eje(_a, 1, 0, 0, -0.08 * c.cad * c.w); mul(_g, 0, _a, 0, _qd, 0); haciaQ(q, 0, _qd, 0, w);
  for (const j of [B.spine, B.chest, B.head]) { _b[0] = _b[1] = _b[2] = 0; _b[3] = 1; haciaQ(q, j * 4, _b, 0, w); }
  const r = 0.08 * c.cad * c.w, y = c.giro; // la espalda deshace el ladeo y parte del giro: el pecho queda derecho
  tuerce(q, B.spine, [c.pecho[0] * 0.5, (c.pecho[1] - y) * 0.5, r * 0.75 + c.pecho[2] * 0.5], 1, w); tuerce(q, B.chest, [c.pecho[0] * 0.5, (c.pecho[1] - y) * 0.5, r * 0.65 + c.pecho[2] * 0.5], 1, w);
  tuerce(q, B.head, [c.cab[0], c.cab[1] - c.pecho[1] * 0.8, c.cab[2] - r * 0.4 - c.pecho[2]], 1, w);
  const X = mez(0, cx, w), Z = mez(z0, cz, w); let alto = 0, kk = 0;
  const lar = (M.muslo + M.canilla) * 0.9935;
  for (let i = 0; i < 2; i++) { // cuánto puede subir con cada pierna; manda la que menos (sin saltos cuando cambia)
    const L = M.J[MU[i]], H = M.J[0]; rot(q, 0, L[0] - H[0], L[1] - H[1], L[2] - H[2], _h);
    const dx = D[i][0] - X - _h[0], dz = D[i][2] - Z - _h[2], h = D[i][1] + Math.sqrt(Math.max(0.01, lar * lar - dx * dx - dz * dz)) - _h[1], e = Math.exp(-(h - 1) * 90); alto += h * e; kk += e;
  }
  const Y = mez(hb, alto / kk - c.bota * K, w);
  for (let i = 0; i < 2; i++) { _P0[0] = D[i][0] - X; _P0[1] = D[i][1] - Y; _P0[2] = D[i][2] - Z; pierna(q, M, i, _P0, _Rb[i], 0.12, 1); }
  // la vuelta: todo lo anterior, girado alrededor de su sitio
  const v = c.vuelta > PI ? c.vuelta - (w < 1 ? 2 * PI : 0) : c.vuelta, a = v * (w < 1 ? w : 1), co = Math.cos(a), si = Math.sin(a);
  if (a) { eje(_a, 0, 1, 0, a); mul(_a, 0, q, 0, q, 0); }
  g.dx = co * X + si * Z; g.dz = -si * X + co * Z - z0; g.dy = Y;
}
// la mano de un paso, en el marco del pecho: dónde va la muñeca, hacia dónde los dedos y la palma, y el codo
const _m = { P: V(), f: V(), n: V(), codo: V(), forma: 0 }, _m2 = { P: V(), f: V(), n: V(), codo: V(), forma: 0 };
const _i = Qn(), _t = V();
function manoDe(h, s, M, g, R, T, o) {
  const S = M.J[B.armR], C = M.J[B.chest], l = (M.la + M.lf) / 0.49;
  if (!h.cintura) { pon(o.P, S[0] - C[0] + h.P[0] * l, S[1] - C[1] + h.P[1] * l, s * (h.centro != null ? h.centro : S[2] + h.P[2] * l)); pon(o.f, h.f[0], h.f[1], s * h.f[2]); pon(o.n, h.n[0], h.n[1], s * h.n[2]); pon(o.codo, h.codo[0], h.codo[1], s * h.codo[2]); uni(o.f); uni(o.n); uni(o.codo); o.forma = F[h.forma]; return; }
  // en la cintura: la palma se apoya en la cadera, y de ahí sale la muñeca
  MANO.cintura(_o, 0, s, M); uni(_o.f); const pp = punto(_o.n, _o.f); for (let k = 0; k < 3; k++) _o.n[k] -= pp * _o.f[k]; uni(_o.n);
  const L = M.mano, ap = apoyo(F.cadera, _o.c) * M.ancho[1] * 0.75; for (let k = 0; k < 3; k++) _t[k] = _o.P[k] - _o.f[k] * _o.c * L - _o.n[k] * ap * L;
  inv(R, B.chest * 4, _i); rot(R, 0, _t[0], _t[1], _t[2], _t); for (let k = 0; k < 3; k++) _t[k] += T[k] - T[B.chest * 3 + k]; rot(_i, 0, _t[0], _t[1], _t[2], o.P);
  for (const [de, a] of [[_o.f, o.f], [_o.n, o.n], [_o.codo, o.codo]]) { rot(R, 0, de[0], de[1], de[2], _t); rot(_i, 0, _t[0], _t[1], _t[2], a); uni(a); } o.forma = F.cadera;
}
function manoBaile(o, s, M, g, R, T) {
  const i = s > 0 ? 1 : 0, c = g.cu; manoDe(c.manos[i], s, M, g, R, T, _m); o.a = o.b = _m.forma;
  if (c.antes) { manoDe(c.antes.manos[i], s, M, g, R, T, _m2); for (const k of ['P', 'f', 'n', 'codo']) for (let e = 0; e < 3; e++) _m[k][e] = mez(_m2[k][e], _m[k][e], c.t); _m.P[0] += 0.06 * Math.sin(PI * c.t); o.a = _m2.forma; o.m = c.t; }
  o.marco = B.chest; o.muneca = true; for (const k of ['P', 'f', 'n', 'codo']) for (let e = 0; e < 3; e++) o[k][e] = _m[k][e]; pon(o.via, 0.10, 0, s * 0.09);
}

// ---------- los brazos ----------
// lo que devuelve cada gesto para una mano: P, la palma toca ahí (o W, la muñeca va ahí) · f: hacia dónde van los dedos · n: hacia dónde mira
// la palma · c: qué parte de la mano toca (0 muñeca, 1 punta) · codo: por dónde sale · marco: hueso en que está escrito
const _o = { P: V(), f: V(), n: V(), codo: V(), c: 0.5, g: 0.09, marco: 2, a: 0, b: 0, m: 0, via: V(), muneca: false };
const pon = (v, x, y, z) => { v[0] = x; v[1] = y; v[2] = z; };
const _p1 = V(), _p2 = V();
// Los brazos cruzados de un cuerpo (se busca una sola vez, en el marco del pecho y con el de encima a la derecha): dónde van las dos muñecas y
// los dos codos para que cada antebrazo descanse en el torso sin meterse en él ni en el otro, con una mano sobre el otro brazo y la otra debajo
const segs = (a, b, c, d) => { // la distancia entre dos tramos
  let m = 9; for (let i = 0; i <= 6; i++) { const u = i / 6, p = [0, 1, 2].map((k) => mez(a[k], b[k], u)), v = [0, 1, 2].map((k) => d[k] - c[k]), t = lim(((p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1] + (p[2] - c[2]) * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2), 0, 1); m = Math.min(m, Math.hypot(...p.map((q, k) => q - c[k] - v[k] * t))); } return m; };
export function cruce(M) {
  const S = M.J[B.armR], C = M.J[B.chest], So = [S[0] - C[0], S[1] - C[1], S[2]], Si = [So[0], So[1], -So[2]], r = M.grueso, rb = M.brazo, y0 = S[1] - 0.74 * M.la - C[1];
  const sale = (p, q) => { const y = p[1] + C[1]; return Math.min(frente(M, y, p[2]) + q - p[0] - C[0], costado(M, y) + q - Math.abs(p[2])); }; // cuánto se mete en el torso
  const codo = (A, W, giro, s) => { // giro: 0 el codo abajo; hacia afuera y adelante según crece
    const d = Math.hypot(W[0] - A[0], W[1] - A[1], W[2] - A[2]), D = lim(d, 0.08, (M.la + M.lf) * 0.99), u = uni([W[0] - A[0], W[1] - A[1], W[2] - A[2]]), c = (M.la ** 2 + D * D - M.lf ** 2) / (2 * M.la * D), h = M.la * Math.sqrt(Math.max(0, 1 - c * c));
    const k = [giro[0], -1, s * giro[1]], p = punto(k, u); for (let i = 0; i < 3; i++) k[i] -= p * u[i]; uni(k); return { E: A.map((v, i) => v + u[i] * M.la * c + k[i] * h), falta: Math.max(0, d - D) };
  };
  const q2 = (v, a, b) => { const e = v < a ? a - v : v > b ? v - b : 0; return e * e; }, L = M.mano * 0.95;
  // x: muñeca de adentro (3), su codo (2), sus dedos (2); muñeca de encima (3), su codo (2)
  const arma2 = (x) => {
    const Wi = [x[0], x[1], x[2]], Wo = [x[7], x[8], x[9]], i = codo(Si, Wi, [x[3], x[4]], -1), o = codo(So, Wo, [x[10], x[11]], 1), fi = [-Math.cos(x[6]) * Math.cos(x[5]), Math.sin(x[6]), Math.cos(x[6]) * Math.sin(x[5])];
    const eje1 = uni([0, 1, 2].map((k) => i.E[k] - Si[k])), n = [-0.70, -0.05, 0.71], p = punto(n, eje1); for (let k = 0; k < 3; k++) n[k] -= p * eje1[k]; uni(n);
    const P = [0, 1, 2].map((k) => mez(Si[k], i.E[k], 0.70) - n[k] * (rb * 0.94 + 0.004)); return { Wi, Wo, i, o, fi, n, P, punta: Wi.map((v, k) => v + fi[k] * L), palma: Wi.map((v, k) => v + fi[k] * L * 0.5) };
  };
  const costo = (x) => {
    const { Wi, Wo, i, o, fi, n, P, punta, palma } = arma2(x); let c = 400 * (i.falta + o.falta) ** 2 + 0.02 * [3, 4, 10, 11].reduce((a, k) => a + q2(x[k], -0.5, 1.5), 0);
    for (const [E, W] of [[i.E, Wi], [o.E, Wo]]) for (const u of [0.35, 0.6, 0.8, 1]) { const m = sale([0, 1, 2].map((k) => mez(E[k], W[k], u)), r * (1 - 0.25 * u)); c += m > 0 ? 260 * m * m : 0; }
    for (const u of [0.5, 0.8, 1]) { const m = sale([0, 1, 2].map((k) => mez(i.E[k], Wi[k], u)), r * (1 - 0.25 * u)); c += 25 * m * m; } // el de adentro, apoyado
    c += 500 * q2(segs(i.E, Wi, o.E, Wo), r * 1.55, r * 1.9); // el uno sobre el otro
    for (const u of [0.5, 0.9]) { const a = [0, 1, 2].map((k) => mez(i.E[k], Wi[k], u)); c += 60 * q2(o.E[0] + (Wo[0] - o.E[0]) * lim((o.E[2] - a[2]) / Math.max(0.05, o.E[2] - Wo[2]), 0, 1) - a[0], r * 1.1, 9); } // y el de encima, por delante
    // la mano de adentro, por dentro del otro brazo
    c += 420 * (q2(segs(Wi, punta, So, o.E), rb * 0.85, 9) + q2(segs(palma, punta, o.E, Wo), r * 0.85, 9));
    for (const p of [palma, punta]) { const u = lim((p[1] - So[1]) / (o.E[1] - So[1]), 0, 1), a = [0, 1, 2].map((k) => mez(So[k], o.E[k], u)); c += 160 * q2(0.72 * (a[0] - p[0]) + 0.69 * (a[2] - p[2]), rb * 0.8, 9); const m = sale(p, 0.006); c += m > 0 ? 60 * m * m : 0; }
    // la de encima llega con la palma a su sitio
    const v = [0, 1, 2].map((k) => P[k] - Wo[k]), l = Math.hypot(...v); c += 90 * (l - M.mano * 0.55) ** 2 + 1.2 * Math.max(0, Math.abs(punto(v, n)) / l - 0.45) ** 2;
    const dob = (E, W, f) => { const d = uni([0, 1, 2].map((k) => W[k] - E[k])); return Math.max(0, Math.acos(lim(punto(d, f), -1, 1)) - 0.45) ** 2; }; c += 0.5 * (dob(i.E, Wi, fi) + dob(o.E, Wo, uni(v)));
    // lo que se ve natural: los codos abajo, un poco afuera; las muñecas algo más arriba que los codos; a la altura de debajo del pecho
    c += 12 * (q2(i.E[2], -So[2] - 0.07, -So[2] + 0.005) + q2(o.E[2], So[2] - 0.005, So[2] + 0.07)) + 90 * (q2(Wi[1] - i.E[1], 0.015, 0.06) + q2(Wo[1] - o.E[1], 0.02, 0.08)) + 0.4 * q2(x[6], 0.02, 0.35) + 0.4 * q2(x[5], 0.6, 1.2) + 4 * ((Wi[1] - y0) ** 2 + (Wo[1] - y0) ** 2) + 70 * (q2(i.E[1] - Si[1], -9, -0.84 * M.la) + q2(o.E[1] - So[1], -9, -0.82 * M.la)) + 20 * (q2(i.E[0] - Si[0], 0.02, 0.13) + q2(o.E[0] - So[0], 0.02, 0.15));
    return c;
  };
  const X = frente(M, y0 + C[1], 0) - C[0]; 
  const paso = [0.03, 0.03, 0.03, 0.3, 0.3, 0.3, 0.2, 0.03, 0.03, 0.03, 0.3, 0.3];
  let x = null, c = Infinity; // desde tres arranques, el mejor
  for (const [ya, ea, eo] of [[0, 0.5, 0.8], [0.02, 1, 1], [-0.02, 0.2, 0.4]]) { let q = [X + r * 0.9, y0 + ya, 0.06, 0.6, ea, 0.8, 0.12, X + r * 2.3, y0 + ya + 0.01, -0.10, 0.8, eo], cq = costo(q); baja(); if (cq < c) { x = q; c = cq; }
  function baja() { for (let e = 1, v = 0; v < 160 && e > 0.02; v++) { let mejor = false; for (let k = 0; k < 12; k++) for (const d of [1, -1]) { const y = q.slice(); y[k] += d * paso[k] * e; const cy = costo(y); if (cy < cq) { q = y; cq = cy; mejor = true; } } if (!mejor) e *= 0.5; } }
  }
  const { Wi, Wo, i, o, fi, n, P } = arma2(x);
  return Object.assign([{ W: Wi, E: i.E, f: fi, n: [-0.62, 0, -0.78] }, { W: Wo, E: o.E, f: uni([0, 1, 2].map((k) => P[k] - Wo[k])), n }], { costo: c, x });
}
// s: el lado de esta mano; una: es la única que tiene libre
const MANO = {
  brazos(o, t, s, M, g, principal, una) {
    // los antebrazos en equis, pegados al cuerpo: uno por dentro, con la mano metida bajo el otro brazo; el otro por encima, con la mano en ese brazo
    const S = M.J[B.armR], Cx = M.J[B.chest], res = 0.003 * Math.sin(t * 1.6); o.marco = B.chest;
    if (!una) {
      const c = (M.cruce ??= cruce(M))[principal ? 1 : 0], z = principal ? s : -s; o.muneca = true;
      pon(o.P, c.W[0] + res, c.W[1], z * c.W[2]); pon(o.f, c.f[0], c.f[1], z * c.f[2]); pon(o.n, c.n[0], c.n[1], z * c.n[2]);
      pon(o.codo, (c.E[0] - (S[0] - Cx[0] + c.W[0]) / 2) / 2, (c.E[1] - (S[1] - Cx[1] + c.W[1]) / 2) / 2, z * (c.E[2] - ((principal ? 1 : -1) * S[2] + c.W[2]) / 2) / 2);
      o.a = o.b = principal ? F.brazo : F.plana; pon(o.via, principal ? 0.16 : 0.12, 0, s * 0.05); return;
    }
    // con una sola mano libre: se agarra el otro brazo, que cuelga donde lo tenga
    const A = g.otroS, E = g.otroE, k = 0.72, y = S[1] - 0.80 * M.la; uni2(_p1, E, A);
    pon(o.n, -0.66, -0.05, s * 0.75); const p = punto(o.n, _p1); for (let c = 0; c < 3; c++) o.n[c] -= p * _p1[c]; uni(o.n);
    for (let c = 0; c < 3; c++) o.P[c] = mez(A[c], E[c], k) - o.n[c] * (M.brazo * 0.94 + 0.002); o.P[0] += res;
    pon(o.f, Math.max(frente(M, y, 0), frente(M, y, -s * 0.08)) + M.grueso - Cx[0], y - Cx[1], -s * 0.075); uni2(o.f, o.P, o.f);
    o.c = 0.55; pon(o.codo, 0.25, -1, s * 0.6); o.a = o.b = F.brazo; pon(o.via, 0.16, 0, s * 0.05);
  },
  taxi(o, t, s, M, g) {
    const S = M.J[B.armR], Cx = M.J[B.chest], k = Math.sin(t * 3.4) * 0.5 + 0.5, l = (M.la + M.lf) * 0.985, d = uni(pon3(0.42 + 0.10 * k, 0.82, s * (0.30 - 0.05 * k)));
    o.marco = B.chest; o.muneca = true; pon(o.P, S[0] - Cx[0] + d[0] * l, S[1] - Cx[1] + d[1] * l, s * S[2] + d[2] * l);
    pon(o.f, 0.36 + 0.42 * k, 0.9, s * 0.05); pon(o.n, 0.9, -0.36 - 0.4 * k, -s * 0.1); pon(o.codo, 0.2, -0.3, s); o.a = o.b = F.abierta; pon(o.via, 0.22, 0, s * 0.10);
  },
  saluda(o, t, s, M) {
    const S = M.J[B.armR], Cx = M.J[B.chest], k = Math.sin(t * 9.2), l = M.lf;
    o.marco = B.chest; o.muneca = true; pon(o.P, S[0] - Cx[0] + 0.17, S[1] - Cx[1] + 0.13, s * (S[2] + 0.17 + 0.055 * k));
    pon(o.f, 0.02, 1, s * (0.10 + 0.34 * k)); pon(o.n, 1, 0, 0); pon(o.codo, -0.25, -1, s * 0.55); o.a = o.b = F.abierta; pon(o.via, 0.16, 0, s * 0.10);
  },
  cintura(o, t, s, M) {
    const H = M.J[0], y = H[1] + 0.045, z = Math.max(costado(M, y), costado(M, y - 0.05), costado(M, y + 0.03));
    o.marco = B.hips; pon(o.P, 0.035 - H[0], y - H[1], s * (z + 0.004)); pon(o.f, 0.80, -0.42, -s * 0.30); pon(o.n, -0.28, -0.12, -s * 0.95); o.c = 0.46; pon(o.codo, -0.42, 0.1, s); o.a = o.b = F.cadera; pon(o.via, -0.02, 0, s * 0.13);
  },
  cubre(o, t, s, M, g, principal, una) {
    // cada palma en su mejilla y los dedos sobre los ojos, juntas al centro
    o.marco = B.head; const x = M.nariz[0], y = M.nariz[1]; pon(o.P, x - (una ? 0.006 : 0.030), y + (M.gorra || g.gorra ? -0.045 : 0.020), s * (una ? 0.006 : 0.038)); pon(o.f, -0.14, 1, -s * (una ? 0.30 : 0.20)); pon(o.n, -1, -0.12, -s * (una ? 0.1 : 0.42)); o.c = 0.52;
    pon(o.codo, 0.35, -1, s * 0.22); o.a = o.b = F.plana; pon(o.via, 0.16, 0, 0);
  },
  peina(o, t, s, M, g) {
    // desde el filo del pelo hacia la nuca, y vuelve por fuera
    const T = 1.9, u = (t / T) % 1, pasa = ss(0.04, 0.62, u), vuelve = ss(0.66, 1, u), r = pasa * (1 - vuelve), sep = Math.sin(PI * ss(0.62, 1, u)) * 0.055;
    const lleva = M.gorra || g.gorra ? 1 : 0, az = lleva ? mez(98, 158, r) : mez(42, 138, r), el = lleva ? mez(-16, -24, r) : mez(46, 24, r) + 14 * Math.sin(PI * r);
    o.marco = B.head; enCabeza(M, az, el, s, -0.014 - 0.012 * r + sep, o.P); enCabeza(M, Math.min(178, az + 14), el - (lleva ? 3 : 7) - 10 * r, s, -0.016 - 0.012 * r + sep, _p1);
    pon(o.f, _p1[0] - o.P[0], _p1[1] - o.P[1], _p1[2] - o.P[2]); uni(o.f); o.f[1] += lleva ? 0.35 : mez(0.55, 0.25, r); o.f[2] -= s * (lleva ? 0 : 0.25); pon(o.n, M.cen[0] - o.P[0], M.cen[1] - o.P[1], -o.P[2]); o.c = 0.72;
    pon(o.codo, 0.45, -0.05, s); o.a = o.b = F.garra; pon(o.via, 0.16, 0, s * 0.10);
  },
  zapatos(o, t, s, M) { // las manos sueltas, algo hacia atrás
    const S = M.J[B.armR], Cx = M.J[B.chest]; o.marco = B.chest; o.muneca = true;
    pon(o.P, S[0] - Cx[0] + 0.02, S[1] - Cx[1] - (M.la + M.lf) * 0.955, s * (Math.max(S[2] + 0.07, costado(M, S[1] - M.la - M.lf) + 0.06))); pon(o.f, 0.1, -1, -s * 0.05); pon(o.n, -0.15, 0, -s); pon(o.codo, -1, 0, s * 0.35); o.a = o.b = F.suelta; pon(o.via, 0, 0, 0);
  },
  pasadores(o, t, s, M, g, principal, una) {
    // sobre el empeine, una mano a cada lado: jalan el lazo hacia afuera y lo aprietan
    const i = g.lado > 0 ? B.footR : B.footL, J = M.J[i], k = Math.sin(t * 5.2) * 0.5 + 0.5, a = una ? 0 : 0.018 + 0.030 * k, otra = principal ? 1 : -1;
    o.marco = i; pon(o.P, 0.085, -J[1] + 0.092 + 0.020 * k, s * a); pon(o.f, 0.30, -0.80, -s * 0.52); pon(o.n, -0.55, -0.35, -s * 0.76); o.c = 0.80; o.g = -0.26; pon(o.codo, -0.3, 0.35, s); o.a = o.b = F.pinza; pon(o.via, 0.10, 0, s * 0.12);
  },
  beso(o, t, s, M) {
    const f = beso(t), S = M.J[B.armR], Cx = M.J[B.chest], C = M.J[B.head], u = f.ida; o.marco = B.chest;
    const bx = C[0] + M.nariz[0] - 0.018 - Cx[0], by = C[1] + M.nariz[1] - 0.040 - Cx[1], fx = S[0] - Cx[0] + 0.50, fy = S[1] - Cx[1] - 0.02, arco = 0.05 * Math.sin(PI * u);
    pon(o.P, mez(bx, fx, u), mez(by, fy, u) + arco, s * mez(0.010, S[2] - 0.03, u)); pon(o.f, mez(-0.42, 0.86, u), mez(0.80, 0.34, u) + 0.3 * Math.sin(PI * u), s * mez(-0.42, 0.10, u)); pon(o.n, mez(-0.80, -0.10, u), mez(-0.45, 0.95, u), s * mez(-0.1, -0.12, u));
    o.c = mez(0.86, 0.5, u); pon(o.codo, 0.1, -1, s * 0.6); o.a = F.curva; o.b = F.plana; o.m = ss(0.1, 0.8, u); pon(o.via, 0.15, 0, s * 0.03);
  },
  cabeza(o, t, s, M, g) {
    const u = (t % 2.6) / 2.6, rasca = ss(0, 0.08, u) * (1 - ss(0.66, 0.74, u)), k = Math.sin(t * 27) * rasca;
    o.marco = B.head; const lleva = M.gorra || g.gorra, az = lleva ? 140 : 112, el = (lleva ? -20 : 40) + 5 * k; enCabeza(M, az, el, s, -0.020, o.P);
    pon(o.n, M.cen[0] - o.P[0], M.cen[1] - o.P[1], -o.P[2]); pon(o.f, -0.34, lleva ? 0.35 : 0.80, -s * 0.44); o.c = 0.84 + 0.05 * k; pon(o.codo, 0.35, 0.0, s); o.a = o.b = F.garra; pon(o.via, 0.14, 0, s * 0.12);
  },
  reloj(o, t, s, M) {
    // el antebrazo cruzado delante del pecho y el dorso de la muñeca hacia los ojos
    const S = M.J[B.armR], Cx = M.J[B.chest], y = S[1] - 0.20; o.marco = B.chest; o.muneca = true;
    pon(o.P, frente(M, y, 0) + 0.20 - Cx[0], y - Cx[1] + 0.006 * Math.sin(t * 1.9), s * 0.035); pon(o.f, 0.12, 0.10, -s); pon(o.n, 0.55, -0.83, 0); pon(o.codo, 0.1, -0.75, s); o.a = o.b = M.reloj ? F.curva : F.reloj; pon(o.via, 0.12, 0, s * 0.04); // (el protagonista trae el suyo)
  },
  celular(o, t, s, M) {
    // el celular en la mano, a la altura del pecho y de cara a los ojos; el pulgar pasa la pantalla de rato en rato
    const S = M.J[B.armR], Cx = M.J[B.chest], y = S[1] - 0.10, u = (t % 2.3) / 2.3; o.marco = B.chest; o.muneca = true;
    pon(o.P, Math.max(frente(M, y, 0.08), frente(M, y - 0.08, 0.08)) + 0.20 - Cx[0], y - 0.07 - Cx[1] + 0.004 * Math.sin(t * 1.7), s * 0.085); pon(o.f, 0.26, 0.74, -s * 0.62); pon(o.n, -0.80, 0.58, -s * 0.12); pon(o.codo, -0.15, -1, s * 0.42);
    o.a = F.celular; o.b = F.celular2; o.m = Math.sin(PI * ss(0.10, 0.42, u)) + 0.7 * Math.sin(PI * ss(0.50, 0.80, u)); pon(o.via, 0.10, 0, s * 0.05);
  },
  barba(o, t, s, M) {
    // el pulgar en una mejilla y los dedos en la otra, y bajan hasta la punta de la barba
    const b = barba(t), x = M.nariz[0], y = M.nariz[1]; o.marco = B.head;
    pon(o.P, x - 0.020 - 0.004 * b.baja + 0.045 * b.fuera, y - 0.120 - 0.030 * b.baja, s * 0.004); pon(o.f, -0.42, 0.50, -s * 0.76); pon(o.n, -0.88, 0.12, s * 0.30); o.c = 0.44; o.g = -0.20; pon(o.codo, 0.1, -1, s * 0.5); o.a = F.menton; o.b = F.pinza; o.m = 0.5 * b.baja; pon(o.via, 0.14, 0, s * 0.05);
  },
  chaqueta(o, t, s, M) {
    // cada mano agarra su solapa y la jala hacia adelante y abajo
    const S = M.J[B.armR], Cx = M.J[B.chest], y = S[1] - 0.15, z = 0.075, k = jalon(t); o.marco = B.chest;
    pon(o.P, frente(M, y, z) - Cx[0] + 0.012 + 0.028 * k, y - Cx[1] - 0.030 * k, s * (z + 0.012 * k)); pon(o.f, -0.10, 0.22, -s * 0.95); pon(o.n, -0.97, -0.05, s * 0.1); o.c = 0.52; pon(o.codo, 0.05, -0.8, s); o.a = o.b = F.agarra; pon(o.via, 0.12, 0, s * 0.04);
  },
};
const uni2 = (o, a, b) => { for (let k = 0; k < 3; k++) o[k] = a[k] - b[k]; return uni(o); };
const pon3 = (x, y, z) => { pon(_p2, x, y, z); return _p2; };
const DOS = new Set(['brazos', 'cubre', 'pasadores', 'zapatos', 'chaqueta']); // los que se hacen con las dos manos

// codo y antebrazo para que la muñeca del brazo a llegue a W, con el codo hacia C (un punto). Deja los giros en Ra, Rf y el codo en _e
const _e = V(), _d = V();
function resuelve(S, W, C, M, Ra, Rf) {
  const l1 = M.la, l2 = M.lf; _u[0] = W[0] - S[0]; _u[1] = W[1] - S[1]; _u[2] = W[2] - S[2];
  const D0 = Math.hypot(..._u), D = lim(D0, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.998); uni(_u);
  const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), al = l1 * c, h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
  for (let k = 0; k < 3; k++) _k[k] = C[k] - S[k]; let p = punto(_k, _u); for (let k = 0; k < 3; k++) _k[k] -= p * _u[k];
  if (Math.hypot(..._k) < 1e-5) { pon(_k, -1, -0.2, 0); p = punto(_k, _u); for (let k = 0; k < 3; k++) _k[k] -= p * _u[k]; } uni(_k);
  for (let k = 0; k < 3; k++) { _d[k] = _u[k] * al + _k[k] * h; _e[k] = S[k] + _d[k]; }
  // el codo solo dobla hacia adelante: x del brazo mira hacia donde va el antebrazo
  for (let k = 0; k < 3; k++) { _y[k] = -_d[k] / l1; _x[k] = (_u[k] * D - _d[k]) / l2; }
  const cy = punto(_x, _y); for (let k = 0; k < 3; k++) _z[k] = _x[k]; for (let k = 0; k < 3; k++) _x[k] -= cy * _y[k];
  if (Math.hypot(..._x) < 1e-4) for (let k = 0; k < 3; k++) _x[k] = -_k[k]; uni(_x);
  const yf = V2; for (let k = 0; k < 3; k++) yf[k] = -_z[k]; // y del antebrazo
  cruz(_x, _y, _z); uni(_z); deEjes(_x, _y, _z, Ra); uni(yf); cruz(yf, _z, _x); uni(_x); deEjes(_x, yf, _z, Rf);
}
// cuánto sobresale la palma de esa forma donde toca (en largos de mano)
const apoyo = (a, c) => { const f = manos().fondo[a], u = lim(c * 10, 0, 10.99), i = Math.floor(u); return mez(f[i], f[i + 1], u - i); };
const LIMITE = 1.0, DOBLA = Math.cos(LIMITE), _Pg = V();
const V2 = V(), _S = V(), _Wb = V(), _Wg = V(), _Cb = V(), _Cg = V(), _W = V(), _C = V(), _Ra = Qn(), _Rf = Qn(), _qb = Qn(), _qm = Qn(), _ff = V(), _nn = V();
// R, T: giros y lugares de los 14 huesos en el espacio del cuerpo (con el tronco del gesto ya puesto). Mueve los brazos y deja en
// g.manos dónde va cada mano con dedos: lugar de la muñeca, giro, y de qué forma a qué forma (a, b, cuánto)
export function brazos(R, T, g, M) {
  g.manos[0].on = g.manos[1].on = false;
  const bai = esBaile(g.id); if (!(g.w > 0) || !(MANO[g.id] || (bai && g.cu))) return;
  const w = suave(g), una = !(g.libre[0] && g.libre[1]), dos = bai || DOS.has(g.id);
  const otro = (E) => { inv(R, B.chest * 4, _b); for (const [P, o] of [[_S, g.otroS], [E, g.otroE]]) rot(_b, 0, P[0] - T[B.chest * 3], P[1] - T[B.chest * 3 + 1], P[2] - T[B.chest * 3 + 2], o); };
  if (g.id === 'brazos' && una) { const a = g.libre[0] ? B.armR : B.armL; for (let k = 0; k < 3; k++) { _S[k] = T[a * 3 + k]; _e[k] = T[a * 3 + 3 + k]; } otro(_e); }
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, principal = s === g.lado; if (!g.libre[i] || (!principal && !dos)) continue;
    const a = i ? B.armR : B.armL, f = a + 1, o = _o; o.c = 0.5; o.g = 0; o.m = 0; o.muneca = false;
    if (bai) manoBaile(o, s, M, g, R, T); else MANO[g.id](o, g.t, s, M, g, principal, una);
    if (!o.muneca) o.g += mez(apoyo(o.a, o.c), apoyo(o.b, o.c), o.m) * M.ancho[1] * 0.75;
    const m = o.marco * 4, mt = o.marco * 3, L = M.mano;
    for (let k = 0; k < 3; k++) _S[k] = T[a * 3 + k];
    // la mano: ejes desde los dedos y la palma
    rot(R, m, o.f[0], o.f[1], o.f[2], _ff); uni(_ff); rot(R, m, o.n[0], o.n[1], o.n[2], _nn); const p = punto(_nn, _ff); for (let k = 0; k < 3; k++) _nn[k] -= p * _ff[k]; uni(_nn);
    for (let k = 0; k < 3; k++) { _y[k] = -_ff[k]; _z[k] = -s * _nn[k]; } cruz(_y, _z, _x); deEjes(_x, _y, _z, _qm);
    rot(R, m, o.P[0], o.P[1], o.P[2], _Wg); for (let k = 0; k < 3; k++) _Wg[k] += T[mt + k];
    for (let k = 0; k < 3; k++) _Pg[k] = _Wg[k];
    rot(R, m, o.codo[0], o.codo[1], o.codo[2], _Cg); for (let k = 0; k < 3; k++) _Cg[k] = _Cg[k] * 2 + (_S[k] + _Wg[k]) / 2;
    // la palma toca su punto; si la muñeca quedaría más doblada de lo que dobla una muñeca, la mano gira hacia el antebrazo y el brazo se acomoda
    for (let v = 0; v < 5; v++) {
      if (!o.muneca) { rot(_qm, 0, 0, -o.c * L, -s * o.g * L, _v); for (let k = 0; k < 3; k++) _Wg[k] = _Pg[k] - _v[k]; }
      resuelve(_S, _Wg, _Cg, M, _Ra, _Rf); rot(_qm, 0, 0, -1, 0, _v); rot(_Rf, 0, 0, -1, 0, _w); const c = punto(_v, _w);
      if (c >= DOBLA - 0.01 || v === 4) break;
      const an = Math.acos(lim(c, -1, 1)); cruz(_v, _w, _x); uni(_x); eje(_a, _x[0], _x[1], _x[2], an - LIMITE); mul(_a, 0, _qm, 0, _qm, 0);
    }
    // dónde está ahora ese brazo, y adónde va: por fuera del cuerpo, no a través de él
    for (let k = 0; k < 3; k++) _Cb[k] = T[f * 3 + k]; rot(R, f * 4, 0, -M.lf, 0, _Wb); for (let k = 0; k < 3; k++) _Wb[k] += T[f * 3 + k];
    if (w < 1) { for (let k = 0; k < 3; k++) _Cg[k] = _e[k]; }
    const u = Math.sin(PI * w); rot(R, B.chest * 4, o.via[0], o.via[1], o.via[2], _v);
    for (let k = 0; k < 3; k++) { _W[k] = mez(_Wb[k], _Wg[k], w) + _v[k] * u; _C[k] = mez(_Cb[k], _Cg[k], w) + (k === 2 ? 0.02 * s * u : 0); }
    for (let k = 0; k < 4; k++) _qb[k] = R[f * 4 + k];
    resuelve(_S, _W, _C, M, _Ra, _Rf);
    const e = Math.min(1, w * 4); haciaQ(R, a * 4, _Ra, 0, e); haciaQ(R, f * 4, _Rf, 0, e);
    rot(R, a * 4, 0, -M.la, 0, _v); for (let k = 0; k < 3; k++) T[f * 3 + k] = _S[k] + _v[k];
    const H = g.manos[i]; H.on = true; H.w = w; H.l = L; rot(R, f * 4, 0, -M.lf, 0, _v); for (let k = 0; k < 3; k++) H.P[k] = T[f * 3 + k] + _v[k];
    for (let k = 0; k < 4; k++) H.q[k] = R[f * 4 + k]; haciaQ(H.q, 0, _qm, 0, w);
    const fm = ss(0.1, 0.85, w); if (fm < 1) { H.a = F.suelta; H.b = o.m > 0.5 ? o.b : o.a; H.m = fm; } else { H.a = o.a; H.b = o.b; H.m = o.m; }
  }
}
// giros y lugares de los 14 huesos (la cadera en el origen) desde sus giros locales
export function arma(q, M, R, T) {
  for (let j = 0; j < NB; j++) {
    const p = PARENT[j]; if (p < 0) { for (let k = 0; k < 4; k++) R[k] = q[k]; T[0] = T[1] = T[2] = 0; continue; }
    const a = M.J[j], b = M.J[p], cod = j === B.foreL || j === B.foreR, rod = j === B.shinL || j === B.shinR, tob = j === B.footL || j === B.footR;
    if (cod) rot(R, p * 4, 0, -M.la, 0, _v); else if (rod) rot(R, p * 4, 0, -M.muslo, 0, _v); else if (tob) rot(R, p * 4, 0, -M.canilla, 0, _v); else rot(R, p * 4, a[0] - b[0], a[1] - b[1], a[2] - b[2], _v);
    mul(R, p * 4, q, j * 4, R, j * 4); for (let k = 0; k < 3; k++) T[j * 3 + k] = T[p * 3 + k] + _v[k];
  }
}
// y de vuelta: los giros locales de los brazos
export function brazosLocales(R, q) { for (const j of [B.armL, B.foreL, B.armR, B.foreR]) { inv(R, PARENT[j] * 4, _b); mul(_b, 0, R, j * 4, _c, 0); for (let k = 0; k < 4; k++) q[j * 4 + k] = _c[k]; } }
