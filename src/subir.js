// Subir y bajar de los vehículos: por dónde camina hasta la puerta del conductor (rodeando el vehículo, sin
// atravesarlo) y la pose de cada momento: abre con la mano en la manija, mete la pierna, se agacha, se sienta
// adentro, recoge la otra pierna y cierra. Nada de esto toca three.js (se prueba solo, pipeline/smoke-subir.mjs):
// player.js mueve al personaje con esto y hero.js pone la pose encima de la animación de caminar.
//
// Espacio del carro: x adelante, y arriba, z a la derecha. La puerta del conductor queda en z negativo; todo se
// calcula para ese lado y, si toca entrar por el otro (el del conductor está tapado), se refleja (mirror).
import { HERO_BODY } from './herobody-data.js';
import { qmul, qconj, qrot, qaxis } from './pisada.js';

const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
export const angDiff = (a, b) => { let d = b - a; while (d > PI) d -= PI * 2; while (d < -PI) d += PI * 2; return d; };

// ---------- el esqueleto (medidas de la malla del protagonista) ----------
const BN = HERO_BODY.bones.slice(0, 14);
const NB = 14;
const I = Object.fromEntries(HERO_BODY.bones.map((b, i) => [b[0], i]));
const P0 = HERO_BODY.bones.map((b) => [b[2], b[3], b[4]]);
const off = (j) => { const p = P0[HERO_BODY.bones[j][1]]; return [P0[j][0] - p[0], P0[j][1] - p[1], P0[j][2] - p[2]]; };
const OFF = HERO_BODY.bones.map((b, j) => (b[1] < 0 ? P0[j] : off(j)));
export const HIP_Y = P0[0][1]; // altura de la cadera parado
const ANKLE = P0[I.footL][1];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const vmix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const LEG = vlen(OFF[I.shinL]) + vlen(OFF[I.footL]);
const qX = (a) => qaxis([1, 0, 0], a), qY = (a) => qaxis([0, 1, 0], a), qZ = (a) => qaxis([0, 0, 1], a);

// giro que lleva la base (u0, h0) a (u, h): u el hueso, h el eje de la rodilla o del codo
function qBase(u0, h0, u, h) {
  const w0 = cross(u0, h0), w = cross(u, h);
  // matriz R = u·u0ᵀ + h·h0ᵀ + w·w0ᵀ
  const m = (i, j) => u[i] * u0[j] + h[i] * h0[j] + w[i] * w0[j];
  const a = m(0, 0), b = m(1, 1), c = m(2, 2), t = a + b + c;
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m(2, 1) - m(1, 2)) / s, (m(0, 2) - m(2, 0)) / s, (m(1, 0) - m(0, 1)) / s, s / 4]; }
  else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; q = [s / 4, (m(0, 1) + m(1, 0)) / s, (m(0, 2) + m(2, 0)) / s, (m(2, 1) - m(1, 2)) / s]; }
  else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; q = [(m(0, 1) + m(1, 0)) / s, s / 4, (m(1, 2) + m(2, 1)) / s, (m(0, 2) - m(2, 0)) / s]; }
  else { const s = Math.sqrt(1 + c - a - b) * 2; q = [(m(0, 2) + m(2, 0)) / s, (m(1, 2) + m(2, 1)) / s, s / 4, (m(1, 0) - m(0, 1)) / s]; }
  const l = Math.hypot(...q); return q.map((v) => v / l);
}
// Dos huesos que nacen en S y llegan a T, con la rodilla (o el codo) hacia pole. e1, e2: los huesos en reposo;
// p0: hacia dónde dobla en reposo. Devuelve las rotaciones globales y adónde llegó.
function limb(S, T, pole, e1, e2, p0) {
  const l1 = vlen(e1), l2 = vlen(e2), v = vsub(T, S);
  const d = clamp(vlen(v), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998), u = norm(v);
  let h = cross(u, pole); if (vlen(h) < 1e-3) h = cross(u, vadd(pole, [0.01, 0.02, 0.013]));
  h = norm(h);
  const f = cross(h, u); // hacia donde dobla, perpendicular a la línea
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c);
  const d1 = vadd(vmul(u, c), vmul(f, s)), K = vadd(S, vmul(d1, l1)), E = vadd(S, vmul(u, d)), d2 = norm(vsub(E, K));
  const base = (e) => { const a = norm(e), b = norm(cross(a, p0)); return [a, b]; };
  const [a1, b1] = base(e1), [a2, b2] = base(e2);
  return { g1: qBase(a1, b1, d1, h), g2: qBase(a2, b2, d2, h), K, E };
}

// ---------- curvas ----------
// pasa por todos los puntos sin pasarse (Fritsch–Carlson): keys = [[t, v], …]
export function curve(...keys) {
  const n = keys.length, m = new Array(n).fill(0), d = [];
  for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], k = (t - keys[i][0]) / h, k2 = k * k, k3 = k2 * k;
    return keys[i][1] * (2 * k3 - 3 * k2 + 1) + m[i] * h * (k3 - 2 * k2 + k) + keys[i + 1][1] * (3 * k2 - 2 * k3) + m[i + 1] * h * (k3 - k2);
  };
}
// Un pie: donde empieza y los pasos que da. Cada punto: { x, d, y } (d: hacia afuera del centro del carro; y null:
// en el suelo) y yaw hacia dónde apunta. Entre pasos no se mueve ni un centímetro.
function foot(from, ...steps) {
  return (t) => {
    let a = from, out = { x: a.x, d: a.d, y: a.y ?? null, y2: null, k: 0, yaw: a.yaw, up: 0, pitch: 0, on: 1 };
    for (const s of steps) {
      if (t <= s.t0) break;
      const k = clamp((t - s.t0) / (s.t1 - s.t0), 0, 1), e = smooth(k), b = s.to, hump = Math.sin(PI * k);
      const m = s.via ? smooth(k) : 0;
      out = { x: lerp(a.x, b.x, e), d: lerp(a.d, b.d, e), y: a.y ?? null, y2: b.y ?? null, k: smooth(Math.min(1, k * (s.early ?? 1.5))), yaw: a.yaw + (b.yaw - a.yaw) * e, up: hump * (s.lift ?? 0.12), pitch: -(s.toe ?? 0.45) * hump * (1 - k * 0.8), on: k <= 0 || k >= 1 ? 1 : 0 };
      if (s.via) { const w = Math.sin(PI * m); out.x += (s.via.x - lerp(a.x, b.x, 0.5)) * w; out.d += (s.via.d - lerp(a.d, b.d, 0.5)) * w; }
      if (k >= 1) out.k = 1;
      a = b;
    }
    return out;
  };
}

// ---------- medidas de cada vehículo ----------
// v.t: { L, W, H }. real: la puerta suelta del modelo detallado (car3d.js), si la trae: { hx, len, y0, y1, d }.
// t.cabina: { piso, x, y, d } para el camión cuya cabina no es como las demás (piso y asiento, en metros).
// fila: lo que se sabe de la cabina (puerta.js la busca en la carrocería): { hx, len, y0, y1, d }.
export function boardSpec(t, real = null, cab = null) {
  const { L, W, H = 1.5 } = t, id = t.group || '';
  if (id === 'moto' || (W < 1 && L < 2.6)) return { kind: 'moto', hx: 0.42, len: 0.6, d: 0.18, seat: { x: -0.16, d: 0, y: 0.86 }, floor: 0.32, grip: { x: 0.24, y: 1.03, d: 0.28 }, estribo: { x: 0.04, d: 0.2, y: 0.3 }, suelo: { x: 0, d: 0.3 }, W2: W / 2, ...t.moto }; // grip: las muñecas; el manubrio queda 5 cm delante (propcars.js)
  // la mototaxi (mototaxi.js): sin puertas y con techo; se entra por el lado abierto, entre el respaldo y el tablero
  if (id === 'mototaxi') return { kind: 'open', tri: true, hx: 0.65, len: 1, d: W / 2, seat: { x: 0.14, d: 0, y: 0.81 }, floor: 0.32, grip: { x: 0.455, y: 1.045, d: 0.27 }, agarre: { x: 0.503, y: 1.03, d: 0.27 }, roof: 1.6, W2: W / 2 };
  // los descapotados sin puertas (abierto.js): piso alto, asiento suelto y volante de verdad. Sus medidas vienen en la ficha (carmodels.js)
  if (t.abierto) return { kind: 'open', alto: true, hx: 0.42, len: 1, d: W / 2, W2: W / 2, ...t.abierto };
  if (id === 'chocon' || (L < 2.6 && W < 1.8)) return { kind: 'open', hx: 0.65, len: 1, d: W / 2, seat: { x: -0.3, d: 0.02, y: 0.62 }, floor: 0.34, sill: 0.62, W2: W / 2 };
  const big = L > 6.6 || H > 3;
  const van = !big && H > 2.15;
  const b = real || cab || {};
  const hx = b.hx ?? (big ? L / 2 - 0.6 : clamp(L * 0.21, 0.65, 1.25)), len = clamp(b.len ?? (big ? 0.95 : 1.05), 0.75, 1.25);
  const cb = t.cabina || {}, floor = cb.piso ?? (big ? 1.02 : van ? 0.62 : clamp(0.3 + (H - 1.45) * 0.45, 0.27, 0.52));
  const y0 = b.y0 ?? (big ? 0.6 : 0.36), y1 = b.y1 ?? (big ? 2.5 : H * 0.93);
  const d = b.d ?? W / 2;
  const hip = big ? 0.56 : van ? 0.46 : clamp(0.25 + (H - 1.45) * 0.3, 0.23, 0.38); // cadera sobre el piso de la cabina
  return { kind: big || van ? 'climb' : 'car', big, hx, len, y0, y1, d, W2: W / 2, floor, step: cb.piso ? cb.piso * 0.55 : big ? 0.52 : 0.36,
    seat: { x: cb.x ?? hx - 0.78 * len, d: cb.d ?? Math.max(0.3, d - (big ? 0.62 : 0.52)), y: cb.y ?? floor + hip }, roof: H - 0.07, handle: real ? clamp((y0 + y1) / 2 + 0.06, 0.7, 1.15) : big ? 1.35 : clamp(H * 0.6, 0.75, 1.1) };
}
// dónde se para para abrir, en el carro: detrás de la manija, sin estorbar a la puerta. s: tamaño del cuerpo
export function standPoint(S, s) {
  if (S.tri) return { x: S.seat.x + 0.1, d: S.d + 0.44 + 0.12 * s, yaw: 0.95 };
  if (S.alto) return { x: S.paso.x + 0.02, d: S.d + 0.34 + 0.1 * s, yaw: 1.1 };
  if (S.kind === 'moto') return { x: S.seat.x - 0.02, d: 0.42 + 0.08 * s, yaw: 0.5 };
  if (S.kind === 'open') return { x: S.seat.x + 0.05, d: S.d + 0.3 + 0.08 * s, yaw: 1.0 };
  return { x: S.hx - S.len - 0.12 - 0.05 * s, d: S.d + 0.26 + 0.14 * s, yaw: 1.2 };
}
// adónde queda parado al bajar (d hacia afuera): al lado de la puerta
export function exitPoint(S) {
  const x = S.alto ? S.paso.x : S.kind === 'moto' || S.kind === 'open' ? S.seat.x : S.hx - 0.62 * S.len;
  return { x, d: Math.max(S.d, S.W2) + (S.kind === 'moto' ? 0.75 : 1.0) };
}
// tamaño del cuerpo ya sentado, para que quepa bajo el techo
export function seatScale(S, s) {
  if (S.tri) return Math.min(s, 0.86);
  if (S.alto) return Math.min(s, S.talla || 1);
  if (S.kind === 'moto' || S.kind === 'open') return Math.min(s, 1);
  return Math.min(s, 1, S.kind === 'climb' ? 1 : Math.max(0.8, (S.roof - S.seat.y) / 0.97));
}
export const doorScale = (S, s) => Math.min(s, S.tri ? 1 : S.kind === 'climb' && S.big ? 1.3 : 1.18);

// ---------- las coreografías ----------
// Cada una devuelve { T, open, close, pose(t) }: cuánto dura, cuándo abre y cierra la puerta, y la pose en el carro:
// hip {x, d}, sit 0 parado … 1 sentado (o up: altura del suelo de apoyo), yaw del cuerpo, lean adelante, tilt hacia
// el carro, cabeza, pies y manos. th: ángulo de la puerta en ese cuadro.
const gnd = (x, d, yaw) => ({ x, d, yaw, y: null });
function feetAt(p, s, yaw) {
  // pies debajo de la cadera, a su ancho
  const w = 0.115 * s, c = Math.cos(yaw), q = Math.sin(yaw);
  // izquierda del cuerpo (en el carro: z = −d): dirección (sin, −cos) en (x, z) → en d: +cos
  return { L: gnd(p.x + q * w, p.d + c * w, yaw - 0.12), R: gnd(p.x - q * w, p.d - c * w, yaw + 0.12) };
}
function planCar(S, s0, s1) {
  const p = standPoint(S, s0), f = feetAt(p, s0, p.yaw), { hx, len, seat, floor, d } = S;
  const mx = hx - 0.64 * len, md = d + 0.24 + 0.1 * s0;
  const T = 1.66, open = 0.16, close = 1.28;
  const hipX = curve([0, p.x], [0.24, p.x - 0.03], [0.62, mx], [0.92, lerp(mx, seat.x, 0.5)], [1.2, seat.x], [T, seat.x]);
  const hipD = curve([0, p.d], [0.24, p.d + 0.03], [0.62, md], [0.76, md - 0.07], [0.94, d - 0.04], [1.18, seat.d + 0.03], [1.3, seat.d], [T, seat.d]);
  const sit = curve([0, 0], [0.56, 0.05], [0.72, 0.3], [0.86, 0.64], [1.04, 1.08], [1.16, 1.08], [1.36, 1], [T, 1]);
  const yaw = curve([0, p.yaw], [0.24, p.yaw - 0.05], [0.62, 0.72], [0.9, 0.42], [1.2, 0.1], [1.4, 0], [T, 0]);
  const lean = curve([0, 0.08], [0.18, 0.3], [0.42, 0.14], [0.62, 0.36], [0.82, 0.82], [0.96, 0.58], [1.12, 0.2], [1.36, -0.08], [T, -0.16]);
  const tilt = curve([0, 0], [0.7, 0], [0.9, 0.12], [1.08, 0.12], [1.32, 0], [T, 0]);
  const head = curve([0, 0.25], [0.2, 0.42], [0.5, 0.2], [0.72, 0.42], [0.92, 0.6], [1.12, 0.46], [1.4, 0.06], [T, 0]);
  const headYaw = curve([0, 0], [0.6, 0.1], [1.0, 0], [1.24, -0.4], [1.42, -0.35], [T, 0]);
  const L = foot(f.L, { t0: 0.3, t1: 0.56, to: gnd(hx - 0.7 * len, d + 0.34 + 0.08 * s0, 0.6), lift: 0.08 },
    { t0: 0.98, t1: 1.32, to: { x: hx - 0.2, d: seat.d + 0.14, y: floor, yaw: -0.06 }, lift: 0.17, early: 2 });
  const R = foot(f.R, { t0: 0.48, t1: 0.86, to: { x: hx - 0.2, d: seat.d - 0.12, y: floor, yaw: 0.05 }, lift: 0.17, early: 2.1 });
  const wheel = (dz) => ({ x: Math.min(hx - 0.34 * len, seat.x + 0.46), y: seat.y + 0.34, d: seat.d + dz });
  const gripW = curve([0, 0], [0.15, 1], [0.44, 1], [0.6, 0], [1.12, 0], [1.27, 1], [1.4, 1], [1.56, 0], [T, 0]);
  const wheelL = curve([0, 0], [0.62, 0], [0.86, 0.8], [1.06, 0.8], [1.2, 0], [1.4, 0], [1.6, 0.9], [T, 0.9]);
  const wheelR = curve([0, 0], [0.6, 0], [0.84, 1], [T, 1]);
  const r = len - 0.13;
  return { T, open, close, s1, pose(t, th) {
    const hy = t < 0.9 ? S.handle : S.handle - 0.12, rr = t < 0.9 ? r : r * 0.72, inn = t < 0.9 ? 0.02 : -0.15;
    const grip = { x: hx - rr * Math.cos(th) + inn * Math.sin(th), y: hy, d: d + rr * Math.sin(th) + inn * Math.cos(th) };
    return { hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), yaw: yaw(t), lean: lean(t), tilt: tilt(t), head: head(t), headYaw: headYaw(t), L: L(t), R: R(t),
      handL: [[grip, gripW(t)], [wheel(0.15), wheelL(t)]], handR: [[wheel(-0.15), wheelR(t)]], fistL: Math.max(gripW(t), wheelL(t)), fistR: wheelR(t) };
  } };
}
// cabinas altas (buses, camiones, furgones): el pie izquierdo en el estribo, se impulsa agarrado del marco y entra
function planClimb(S, s0, s1) {
  const p = standPoint(S, s0), f = feetAt(p, s0, p.yaw), { hx, len, seat, floor, d, step, big } = S;
  const mx = hx - 0.55 * len, md = d + 0.3 + 0.08 * s0, k = big ? 1 : 0.88;
  const T = 1.95 * k, open = 0.16, close = 1.56 * k;
  const K = (...a) => curve(...a.map(([t, v]) => [t * k, v]));
  const hipX = K([0, p.x], [0.22, p.x - 0.03], [0.6, mx - 0.05], [1.05, mx], [1.55, seat.x], [1.95, seat.x]);
  const hipD = K([0, p.d], [0.22, p.d + 0.03], [0.6, md], [0.82, d + 0.2], [1.12, d + 0.02], [1.42, seat.d], [1.95, seat.d]);
  const sit = big ? K([0, 0], [1.3, 0], [1.75, 1], [1.95, 1]) : K([0, 0], [0.62, 0], [0.9, 0.22], [1.15, 0.6], [1.5, 1], [1.95, 1]);
  const up = K([0, 0], [0.6, 0], [0.98, step], [1.36, floor], [1.95, floor]);
  const yaw = K([0, p.yaw], [0.6, 1.45], [1.1, 1.35], [1.5, 0.4], [1.75, 0], [1.95, 0]);
  const lean = big ? K([0, 0.08], [0.18, 0.2], [0.5, 0.08], [0.85, 0.34], [1.2, 0.36], [1.5, 0.2], [1.95, -0.05]) : K([0, 0.08], [0.18, 0.2], [0.5, 0.12], [0.8, 0.6], [1.2, 0.6], [1.5, 0.15], [1.95, -0.05]);
  const head = K([0, 0], [0.6, -0.12], [1.05, 0.12], [1.4, 0.25], [1.95, 0]);
  const L = foot(f.L, { t0: 0.34 * k, t1: 0.68 * k, to: { x: mx + 0.1, d: d + 0.06, y: step, yaw: 1.4 }, lift: 0.14, early: 1.8 },
    { t0: 1.16 * k, t1: 1.5 * k, to: { x: hx - 0.2, d: seat.d + 0.12, y: floor, yaw: 0.2 }, lift: 0.14, early: 1.8 });
  const R = foot(f.R, { t0: 0.26 * k, t1: 0.42 * k, to: gnd(mx - 0.14, d + 0.42 + 0.06 * s0, 1.35), lift: 0.06 },
    { t0: 0.78 * k, t1: 1.18 * k, to: { x: mx - 0.05, d: d - 0.3, y: floor, yaw: 1.1 }, lift: 0.16, early: 1.6 });
  const gripW = K([0, 0], [0.15, 1], [0.38, 1], [0.52, 0], [1.36, 0], [1.55, 1], [1.68, 1], [1.84, 0], [1.95, 0]);
  const barL = K([0, 0], [0.42, 0], [0.62, 1], [1.22, 1], [1.42, 0], [1.95, 0]);
  const barR = K([0, 0], [0.4, 0], [0.62, 1], [1.12, 1], [1.4, 0], [1.95, 0]);
  const wheelR = K([0, 0], [1.3, 0], [1.55, 1], [1.95, 1]);
  const r = len - 0.13, by = Math.min(S.y1 - 0.25, floor + (big ? 0.95 : 0.75));
  return { T, open, close, s1, pose(t, th) {
    const inn = t < 1 ? 0.02 : -0.15, rr = t < 1 ? r : r * 0.7;
    const grip = { x: hx - rr * Math.cos(th) + inn * Math.sin(th), y: S.handle + (t < 1 ? 0 : 0.25), d: d + rr * Math.sin(th) + inn * Math.cos(th) };
    return { hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), up: up(t), yaw: yaw(t), lean: lean(t), tilt: 0, head: head(t), headYaw: 0, L: L(t), R: R(t),
      handL: [[grip, gripW(t)], [{ x: hx - 0.14, y: by, d: d - 0.04 }, barL(t)]],
      handR: [[{ x: hx - len + 0.04, y: by - 0.1, d: d + 0.01 }, barR(t)], [{ x: seat.x + 0.45, y: seat.y + 0.3, d: seat.d - 0.15 }, wheelR(t)]],
      fistL: Math.max(gripW(t), barL(t)), fistR: Math.max(barR(t), wheelR(t)) };
  } };
}
// moto: manos al manubrio y la pierna derecha por encima, por atrás. Termina como va parado en ella (enmoto.js)
export const TRONCO_MOTO = 0.2; // lo que se inclina hacia el manubrio
function planMoto(S, s0, s1) {
  const p = standPoint(S, s0), f = feetAt(p, s0, p.yaw), { seat, grip } = S;
  const T = 1.2;
  const hipX = curve([0, p.x], [0.4, seat.x + 0.02], [T, seat.x]);
  const hipD = curve([0, p.d], [0.35, 0.36], [0.85, 0.05], [1.05, 0], [T, 0]);
  const sit = curve([0, 0], [0.3, 0.06], [0.72, 0.2], [1.02, 1], [T, 1]);
  const yaw = curve([0, p.yaw], [0.4, 0.1], [0.8, -0.06], [T, 0]);
  const lean = curve([0, 0.1], [0.3, 0.42], [0.7, 0.5], [1.05, 0.24], [T, TRONCO_MOTO]);
  const tilt = curve([0, 0], [0.3, 0.02], [0.6, -0.2], [0.95, -0.02], [T, 0]);
  const head = curve([0, 0.3], [0.5, 0.2], [T, 0]);
  const L = foot(f.L, { t0: 0.1, t1: 0.32, to: gnd(S.suelo.x, S.suelo.d, 0.02), lift: 0.05 });
  const R = foot(f.R, { t0: 0.3, t1: 0.92, to: { x: S.estribo.x, d: -S.estribo.d, y: S.estribo.y, yaw: -0.05 }, via: { x: seat.x - 0.62, d: 0.02 }, lift: 0.78, early: 1.1, toe: 0.7 });
  const g = curve([0, 0], [0.24, 1], [T, 1]), gR = curve([0, 0], [0.34, 1], [T, 1]);
  return { T, open: null, close: null, s1, pose: (t) => ({ hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), yaw: yaw(t), lean: lean(t), tilt: tilt(t), head: head(t), headYaw: 0, L: L(t), R: R(t),
    handL: [[{ x: grip.x, y: grip.y, d: grip.d }, g(t)]], handR: [[{ x: grip.x, y: grip.y, d: -grip.d }, gR(t)]], fistL: g(t), fistR: gR(t) }) };
}
// carro chocón: sin puertas, pasa una pierna y la otra por encima del borde
function planOpen(S, s0, s1) {
  const p = standPoint(S, s0), f = feetAt(p, s0, p.yaw), { seat, floor, d } = S;
  const T = 1.4;
  const hipX = curve([0, p.x], [T * 0.8, seat.x], [T, seat.x]);
  const hipD = curve([0, p.d], [0.3, d + 0.22], [0.85, seat.d + 0.12], [1.1, seat.d], [T, seat.d]);
  const sit = curve([0, 0], [0.55, 0.05], [0.8, 0.3], [1.16, 1], [T, 1]);
  const yaw = curve([0, p.yaw], [0.4, 0.7], [0.9, 0.2], [1.2, 0], [T, 0]);
  const lean = curve([0, 0.08], [0.4, 0.3], [0.8, 0.45], [1.2, 0.05], [T, 0]);
  const tilt = curve([0, 0], [0.5, 0.18], [0.9, 0.05], [T, 0]);
  const head = curve([0, 0.2], [0.7, 0.45], [T, 0]);
  const L = foot(f.L, { t0: 0.66, t1: 1.08, to: { x: seat.x + 0.62, d: seat.d + 0.14, y: floor, yaw: 0 }, lift: 0.4, early: 1.8 });
  const R = foot(f.R, { t0: 0.12, t1: 0.56, to: { x: seat.x + 0.55, d: seat.d - 0.1, y: floor, yaw: 0.1 }, lift: 0.4, early: 1.8 });
  const w = curve([0, 0], [0.5, 0], [0.85, 1], [T, 1]);
  const wheel = (dz) => ({ x: seat.x + 0.5, y: seat.y + 0.34, d: seat.d + dz });
  return { T, open: null, close: null, s1, pose: (t) => ({ hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), yaw: yaw(t), lean: lean(t), tilt: tilt(t), head: head(t), headYaw: 0, L: L(t), R: R(t),
    handL: [[wheel(0.15), w(t)]], handR: [[wheel(-0.15), w(t)]], fistL: w(t), fistR: w(t) }) };
}
// mototaxi: agacha la cabeza bajo el techo, mete la pierna derecha, se sienta, recoge la izquierda y toma el manubrio
function planTri(S, s0, s1) {
  const p = standPoint(S, s0), f = feetAt(p, s0, p.yaw), { seat, floor, d, grip } = S;
  const T = 1.55;
  const hipX = curve([0, p.x], [0.5, seat.x - 0.02], [0.95, seat.x], [T, seat.x]);
  const hipD = curve([0, p.d], [0.26, p.d + 0.02], [0.62, d + 0.2], [0.86, 0.42], [1.08, 0.08], [1.22, seat.d], [T, seat.d]);
  const sit = curve([0, 0], [0.34, 0.06], [0.58, 0.5], [0.78, 0.95], [1.05, 1], [T, 1]);
  const yaw = curve([0, p.yaw], [0.45, 0.6], [0.85, 0.25], [1.15, 0], [T, 0]);
  const lean = curve([0, 0.08], [0.22, 0.5], [0.45, 0.95], [0.74, 0.92], [1.05, 0.36], [1.3, 0.14], [T, 0.12]);
  const tilt = curve([0, 0], [0.45, 0.2], [0.75, 0.26], [1.05, 0.05], [1.25, 0], [T, 0]);
  const head = curve([0, 0.25], [0.42, 0.75], [0.8, 0.7], [1.15, 0.16], [T, 0.04]);
  const L = foot(f.L, { t0: 0.86, t1: 1.24, to: { x: seat.x + 0.3, d: seat.d + 0.15, y: floor, yaw: -0.05 }, lift: 0.16, early: 2 });
  const R = foot(f.R, { t0: 0.3, t1: 0.7, to: { x: seat.x + 0.3, d: seat.d - 0.13, y: floor, yaw: 0.05 }, lift: 0.16, early: 2 });
  const gR = curve([0, 0], [0.62, 0], [0.95, 1], [T, 1]), gL = curve([0, 0], [1.0, 0], [1.34, 1], [T, 1]);
  return { T, open: null, close: null, s1, pose: (t) => ({ hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), yaw: yaw(t), lean: lean(t), tilt: tilt(t), head: head(t), headYaw: 0, L: L(t), R: R(t),
    handL: [[{ ...grip }, gL(t)]], handR: [[{ ...grip, d: -grip.d }, gR(t)]], fistL: gL(t), fistR: gR(t) }) };
}
// descapotado alto y sin puertas (Jeep): se agarra del marco del parabrisas, sube la pierna derecha al piso, pasa la cadera por encima del
// umbral hasta el asiento, recoge la izquierda y toma el volante
function planAlto(S, s0, s1) {
  const p = standPoint(S, s0), f = feetAt(p, s0, p.yaw), { seat, floor, d, paso, pies, marco } = S;
  const T = 1.75;
  const hipX = curve([0, p.x], [0.5, paso.x], [0.86, paso.x - 0.02], [1.2, seat.x], [T, seat.x]);
  const hipD = curve([0, p.d], [0.24, p.d + 0.02], [0.6, d + 0.2], [0.86, d - 0.1], [1.16, seat.d + 0.02], [1.3, seat.d], [T, seat.d]);
  const sit = curve([0, 0], [0.5, 0.05], [0.72, 0.6], [0.92, 1.25], [1.1, 1.2], [1.32, 1], [T, 1]);
  const yaw = curve([0, p.yaw], [0.4, 0.8], [0.8, 0.45], [1.25, 0], [T, 0]);
  const lean = curve([0, 0.08], [0.3, 0.2], [0.6, 0.42], [0.9, 0.4], [1.2, 0.1], [T, S.tronco]);
  const tilt = curve([0, 0], [0.5, 0.12], [0.8, 0.14], [1.15, 0], [T, 0]);
  const head = curve([0, 0.2], [0.5, 0.4], [0.9, 0.35], [1.25, 0.1], [T, 0]);
  const L = foot(f.L, { t0: 0.9, t1: 1.38, to: { x: pies.L.x, d: seat.d + pies.L.d, y: floor, yaw: -0.05 }, via: { x: paso.x + 0.16, d: d - 0.02 }, lift: 0.22, early: 2.1 });
  const R = foot(f.R, { t0: 0.26, t1: 0.74, to: { x: pies.R.x, d: seat.d - pies.R.d, y: floor, yaw: 0.05 }, via: { x: paso.x + 0.14, d: d - 0.05 }, lift: 0.26, early: 2 });
  const mL = curve([0, 0], [0.3, 1], [0.95, 1], [1.16, 0], [T, 0]), gL = curve([0, 0], [1.1, 0], [1.46, 1], [T, 1]), gR = curve([0, 0], [0.46, 0], [0.8, 1], [T, 1]);
  const [HL, HR] = manosVolante(S, 0);
  return { T, open: null, close: null, s1, pose: (t) => ({ hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), yaw: yaw(t), lean: lean(t), tilt: tilt(t), head: head(t), headYaw: 0, L: L(t), R: R(t),
    handL: [[marco, mL(t)], [HL, gL(t)]], handR: [[HR, gR(t)]], fistL: Math.max(mL(t), gL(t)), fistR: gR(t) }) };
}
// Dónde van las muñecas en el volante girado (rad, + a la derecha): [izquierda, derecha], en { x, y, d }. volante: { c, eje, r } (eje: hacia
// adelante y abajo); toma: { alto: a cuántos radianes sobre el medio va la mano, atras y fuera: de la muñeca al aro }.
export function puntoVolante(S, lado, vuelta, atras = 0, fuera = 0) {
  const { c, eje: e, r } = S.volante, q = (lado > 0 ? S.toma.alto : PI - S.toma.alto) - vuelta, R = r + fuera, u = Math.cos(q) * R, w = Math.sin(q) * R;
  return [c[0] - e[1] * w - e[0] * atras, c[1] + e[0] * w - e[1] * atras, c[2] + u]; // el plano del aro: z y la perpendicular al eje
}
export function manosVolante(S, vuelta) {
  return [-1, 1].map((l) => { const q = puntoVolante(S, l, vuelta, S.toma.atras, S.toma.fuera); return { x: q[0], y: q[1] - S.toma.baja, d: -q[2] }; });
}
export function planBoard(S, s0) {
  const s1 = seatScale(S, s0);
  return S.tri ? planTri(S, s0, s1) : S.alto ? planAlto(S, s0, s1) : S.kind === 'moto' ? planMoto(S, s0, s1) : S.kind === 'open' ? planOpen(S, s0, s1) : S.kind === 'climb' ? planClimb(S, s0, s1) : planCar(S, s0, s1);
}
// Bajar: del asiento a quedar parado al lado, de espaldas al carro. La pierna izquierda sale primero, se empuja
// hacia afuera, se endereza y da un paso para alejarse de la puerta.
export function planExit(S, s0) {
  const e = exitPoint(S), s1 = seatScale(S, s0), { seat, floor, d } = S, out = -PI / 2;
  const hx = S.hx, high = S.kind === 'climb', moto = S.kind === 'moto';
  const T = high ? 1.25 : 1.0, ls = moto ? 0 : S.tri || S.alto ? 0.14 : S.kind === 'open' ? 0.4 : 0.14;
  const K = (...a) => curve(...a.map(([t, v]) => [t * T, v]));
  const x0 = S.alto ? S.paso.x : moto || S.kind === 'open' ? seat.x : hx - 0.6 * S.len;
  const hipX = K([0, seat.x], [0.35, lerp(seat.x, x0, 0.8)], [0.6, x0], [1, e.x]);
  const hipD = K([0, seat.d], [0.12, seat.d + 0.04], [0.42, Math.max(d, 0.3) + 0.08], [0.62, Math.max(d, 0.3) + 0.4], [1, e.d]);
  const sit = K([0, 1], [0.12, 0.97], [0.4, 0.45], [0.66, 0.04], [1, 0]);
  const up = high ? K([0, floor], [0.2, floor], [0.45, S.step], [0.68, 0], [1, 0]) : null;
  const yaw = moto ? K([0, 0], [0.5, -0.2], [1, out]) : K([0, 0], [0.3, -0.55], [0.6, -1.05], [1, out]);
  const lean = K([0, moto ? TRONCO_MOTO : 0], [0.22, 0.42], [0.45, 0.5], [0.75, 0.12], [1, 0.02]);
  const tilt = K([0, 0], [0.25, -0.12], [0.5, -0.06], [0.8, 0], [1, 0]);
  const head = K([0, moto ? 0 : 0.1], [0.3, 0.45], [0.6, 0.2], [1, 0]);
  const fe = feetAt(e, s0, out);
  const lf = { x: moto ? S.suelo.x : hx - 0.2, d: seat.d + (moto ? S.suelo.d : 0.14), y: moto ? null : floor, yaw: 0 };
  const rf = { x: moto ? S.estribo.x : hx - 0.2, d: seat.d - (moto ? S.estribo.d : 0.12), y: moto ? S.estribo.y : floor, yaw: 0 };
  const lg = gnd(x0 + 0.12, Math.max(d, 0.3) + 0.36, -0.9);
  const L = high
    ? foot(lf, { t0: 0.04 * T, t1: 0.36 * T, to: { x: x0 + 0.05, d: d + 0.06, y: S.step, yaw: -0.8 }, lift: 0.1 }, { t0: 0.46 * T, t1: 0.92 * T, to: fe.L, lift: 0.06 })
    : foot(lf, { t0: 0.04 * T, t1: 0.36 * T, to: lg, lift: ls }, { t0: 0.64 * T, t1: 0.94 * T, to: fe.L, lift: 0.07 });
  const R = foot(rf, { t0: (moto ? 0.12 : 0.34) * T, t1: 0.68 * T, to: fe.R, via: moto ? { x: seat.x - 0.6, d: 0.1 } : S.alto ? { x: S.paso.x + 0.08, d: d - 0.02 } : undefined, lift: moto ? 0.7 : high ? 0.12 : ls + 0.04, early: 1.4 });
  const push = moto ? K([0, 1], [0.4, 1], [0.6, 0], [1, 0]) : K([0, 0], [0.14, 1], [0.4, 1], [0.6, 0], [1, 0]);
  const suelta = moto ? K([0, 1], [0.12, 1], [0.38, 0], [1, 0]) : null; // en la moto la derecha suelta primero
  const pt = moto ? { x: S.grip.x, y: S.grip.y, d: S.grip.d } : S.alto ? S.marco : { x: hx - S.len * 0.95, y: seat.y + 0.42, d: d - 0.03 };
  return { T, s1, pose: (t) => ({ hip: { x: hipX(t), d: hipD(t) }, sit: sit(t), up: up ? up(t) : 0, yaw: yaw(t), lean: lean(t), tilt: tilt(t), head: head(t), headYaw: 0, L: L(t), R: R(t),
    handL: [[pt, push(t) * (moto ? 1 : 0)]], handR: [[moto ? { ...pt, d: -pt.d } : pt, moto ? suelta(t) : push(t) * 0.8]], fistL: moto ? push(t) : 0.3, fistR: push(t) }) };
}

// ---------- la pose: de lo que pide la coreografía a los giros de los 14 huesos ----------
// root: el grupo del personaje en el espacio del carro { x, z, yaw, y (altura de sus pies), s (tamaño) };
// floorY(x, z): altura del suelo en el carro. out: { q: Float32Array(56), h: Float32Array(3) }.
const RELAX = { L: [0.06, -0.5, -0.1], R: [0.06, -0.5, 0.1] };
export function solvePose(P, root, seatY, floorY, out) {
  const s = root.s, c = Math.cos(root.yaw), q = Math.sin(root.yaw);
  const M = (x, y, z) => { const dx = x - root.x, dz = z - root.z; return [(dx * c + dz * q) / s, (y - root.y) / s, (-dx * q + dz * c) / s]; };
  const a = angDiff(root.yaw, P.yaw), Y = qY(-a);
  // los pies
  const feet = ['L', 'R'].map((k) => {
    const f = P[k], z = -f.d, g = floorY(f.x, z);
    const y0 = f.y ?? g, y1 = f.y2 ?? g, y = f.k > 0 ? lerp(y0, y1, f.k) : y0;
    return { T: M(f.x, y + ANKLE * s + f.up, z), q: qmul(qY(-angDiff(root.yaw, f.yaw)), qZ(f.pitch)), on: f.on, yaw: f.yaw, abre: f.abre ?? 0.1 };
  });
  const hipsG = qmul(Y, qmul(qX(P.tilt * 0.45), qZ(-P.lean * (0.45 - 0.2 * P.sit) + 0.12 * P.sit)));
  const spineG = qmul(Y, qmul(qX(P.tilt * 0.75), qZ(-P.lean * 0.75))), chestG = qmul(Y, qmul(qX(P.tilt), qZ(-P.lean)));
  const headG = qmul(qmul(qY(-P.headYaw), Y), qmul(qX(P.headTilt ?? P.tilt * 0.35), qZ(-P.head)));
  const base = floorY(P.hip.x, -P.hip.d) + (P.up || 0);
  const H = M(P.hip.x, lerp(base + (HIP_Y - 0.012) * s, seatY, P.sit), -P.hip.d);
  // si un pie apoyado queda lejos, la cadera baja lo justo (la pierna nunca se estira de más)
  for (const [i, th] of [[0, I.thighL], [1, I.thighR]]) {
    const j = vadd(H, qrot(hipsG, OFF[th])), F = feet[i].T, hz = Math.hypot(j[0] - F[0], j[2] - F[2]), R = LEG * 0.988;
    const my = F[1] + Math.sqrt(Math.max(0.01, R * R - hz * hz));
    if (feet[i].on && j[1] > my) H[1] -= j[1] - my;
  }
  const G = new Array(NB);
  G[0] = hipsG; G[1] = spineG; G[2] = chestG; G[3] = headG;
  const spineP = vadd(H, qrot(hipsG, OFF[1])), chestP = vadd(spineP, qrot(spineG, OFF[2]));
  // brazos: sueltos al costado o adonde pide la mano
  for (const [k, ar, fo, ha, w] of [['handL', I.armL, I.foreL, I.handL, -1], ['handR', I.armR, I.foreR, I.handR, 1]]) {
    const S = vadd(chestP, qrot(chestG, OFF[ar]));
    const rl = RELAX[w < 0 ? 'L' : 'R'];
    let T = vadd(S, qrot(Y, [rl[0] + 0.12 * P.lean, rl[1], rl[2]]));
    for (const [p, wt] of P[k]) if (wt > 0) T = vmix(T, M(p.x, p.y, -p.d), smooth(wt));
    const r = limb(S, T, qrot(Y, [-0.75, -0.55, 0.45 * w]), OFF[fo], OFF[ha], [-1, 0, 0]);
    G[ar] = r.g1; G[fo] = r.g2;
    (out.hand || (out.hand = {}))[k] = r.E;
  }
  // piernas: la rodilla apunta entre el cuerpo y la punta del pie, un poco hacia afuera (abre)
  [[I.thighL, I.shinL, I.footL, -1], [I.thighR, I.shinR, I.footR, 1]].forEach(([th, sh, ft, w], i) => {
    const S = vadd(H, qrot(hipsG, OFF[th])), F = feet[i], ky = a + 0.5 * angDiff(P.yaw, F.yaw) + w * F.abre;
    const r = limb(S, F.T, [Math.cos(ky), 0.25, Math.sin(ky)], OFF[sh], OFF[ft], [1, 0, 0]);
    G[th] = r.g1; G[sh] = r.g2; G[ft] = F.q;
    (out.foot || (out.foot = []))[i] = r.E;
  });
  for (let j = 0; j < NB; j++) {
    const p = BN[j][1], l = p < 0 ? G[j] : qmul(qconj(G[p]), G[j]);
    for (let i = 0; i < 4; i++) out.q[j * 4 + i] = l[i];
  }
  for (let i = 0; i < 3; i++) out.h[i] = H[i] - P0[0][i];
  return out;
}
// la misma pose del otro lado: izquierda y derecha cambiadas
const SWAP = Array.from({ length: NB }, (_, j) => { const n = BN[j][0]; return I[n.endsWith('L') ? n.slice(0, -1) + 'R' : n.endsWith('R') ? n.slice(0, -1) + 'L' : n]; });
export function mirrorPose(o) {
  const q = Float32Array.from(o.q);
  for (let j = 0; j < NB; j++) { const k = SWAP[j] * 4; o.q[j * 4] = -q[k]; o.q[j * 4 + 1] = -q[k + 1]; o.q[j * 4 + 2] = q[k + 2]; o.q[j * 4 + 3] = q[k + 3]; }
  o.h[2] = -o.h[2];
  const f = o.fistL; o.fistL = o.fistR; o.fistR = f;
}

// ---------- el camino hasta la puerta ----------
const segHits = (a, b, hx, hz) => { // ¿el tramo a→b cruza el rectángulo |x|<hx, |z|<hz?
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[a.x, b.x - a.x, hx], [a.z, b.z - a.z, hz]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= h) return false; continue; }
    let u = (-h - p) / d, w = (h - p) / d; if (u > w) [u, w] = [w, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, w);
    if (t0 >= t1) return false;
  }
  return true;
};
export const pathLen = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return l; };
// a: dónde está; b: adónde va (en el carro). hx, hz: medio largo y medio ancho del vehículo. cost(p): estorbo en
// un punto (0 libre). back: cuánto más largo es por atrás (bus articulado). Rodea por el lado más corto y libre.
export function walkPath(a, b, hx, hz, cost = null, back = 0) {
  const c = 0.42, X = hx + c, Z = hz + c, ix = hx + 0.12, iz = Math.min(hz + 0.12, Math.abs(b.z) - 0.02);
  // si ya está pegado (o encima del borde), primero sale en línea recta hacia el costado más cercano
  const st = { ...a }, pre = [a];
  if (Math.abs(a.x) < ix && Math.abs(a.z) < iz) {
    if (ix - Math.abs(a.x) < iz - Math.abs(a.z)) st.x = Math.sign(a.x || 1) * (ix + 0.02); else st.z = Math.sign(a.z || 1) * (iz + 0.02);
    pre.push(st);
  }
  if (!segHits(st, b, ix, iz)) return [...pre, b];
  const sb = Math.sign(b.z) || -1;
  let best = null, bc = Infinity;
  for (const f of [1, -1]) {
    const ex = f > 0 ? X : -(X + back);
    for (const w of [[], [{ x: ex, z: sb * Z }], [{ x: ex, z: -sb * Z }, { x: ex, z: sb * Z }], [{ x: ex, z: -sb * Z }]]) {
      const p = [st, ...w, b];
      let bad = 0;
      for (let i = 1; i < p.length; i++) if (segHits(p[i - 1], p[i], ix, iz)) bad++;
      if (bad) continue;
      let l = pathLen(p);
      if (cost) for (let i = 1; i < p.length; i++) { const n = Math.ceil(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) / 0.45); for (let k = 1; k <= n; k++) l += cost({ x: lerp(p[i - 1].x, p[i].x, k / n), z: lerp(p[i - 1].z, p[i].z, k / n) }) * 1.6; }
      if (l < bc) { bc = l; best = p; }
    }
  }
  return [...pre.slice(0, -1), ...(best || [st, b])];
}
// esquinas redondeadas, para que doble sin quebrarse
export function roundPath(p, r = 0.4) {
  const o = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], l1 = Math.hypot(a.x - b.x, a.z - b.z), l2 = Math.hypot(c.x - b.x, c.z - b.z);
    const k1 = Math.min(r, l1 * 0.45) / (l1 || 1), k2 = Math.min(r, l2 * 0.45) / (l2 || 1);
    const A = { x: b.x + (a.x - b.x) * k1, z: b.z + (a.z - b.z) * k1 }, C = { x: b.x + (c.x - b.x) * k2, z: b.z + (c.z - b.z) * k2 };
    for (let k = 0; k <= 4; k++) { const t = k / 4, u = 1 - t; o.push({ x: u * u * A.x + 2 * u * t * b.x + t * t * C.x, z: u * u * A.z + 2 * u * t * b.z + t * t * C.z }); }
  }
  o.push(p[p.length - 1]);
  return o;
}
export function pathAt(p, q) {
  for (let i = 1; i < p.length; i++) {
    const dx = p[i].x - p[i - 1].x, dz = p[i].z - p[i - 1].z, l = Math.hypot(dx, dz);
    if (q <= l || i === p.length - 1) { const k = l > 1e-6 ? clamp(q / l, 0, 1) : 1; return { x: p[i - 1].x + dx * k, z: p[i - 1].z + dz * k, yaw: Math.atan2(dz, dx), l }; }
    q -= l;
  }
  return { x: p[0].x, z: p[0].z, yaw: 0, l: 0 };
}
