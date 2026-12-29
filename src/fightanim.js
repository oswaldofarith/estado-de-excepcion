// Golpes del protagonista y de la gente (pelea a mano limpia): puñetes, patadas, patada con salto, la guardia,
// el encajar un golpe, la caída y el levantarse. No hay captura de movimiento de pelea, así que cada golpe se
// escribe aquí como unas pocas poses clave (dónde van los puños y los pies, cuánto giran la cadera y el pecho)
// y este módulo las convierte, al cargar, en animaciones del mismo formato que las de heroanim-data.js
// (14 huesos, cuaterniones locales cuadro a cuadro y desplazamiento de la cadera): brazos y piernas llegan a
// su sitio con cinemática inversa de dos huesos, con el codo y la rodilla hacia donde diga la pose.
// Sin three.js, para poder probarlo solo (pipeline/smoke-pelea.mjs).
//
// El cuerpo mira hacia +x, la altura es y, y +z es su derecha. Guardia diestra: pie izquierdo adelante.
// Ángulos del tronco [giro, inclinación, ladeo]: giro + a su izquierda, inclinación + hacia adelante,
// ladeo + hacia su derecha.

import { NARIZ } from './cubrirse.js';

// huesos (iguales a hero.js y pedbody.js): nombre, padre, articulación de pie
const BONES = [
  ['hips', -1, 0, 0.95, 0], ['spine', 0, 0, 1.05, 0], ['chest', 1, 0, 1.27, 0], ['head', 2, 0, 1.6, 0],
  ['armL', 2, 0, 1.47, -0.245], ['foreL', 4, 0, 1.2, -0.25], ['armR', 2, 0, 1.47, 0.245], ['foreR', 6, 0, 1.2, 0.25],
  ['thighL', 0, 0, 0.93, -0.12], ['shinL', 8, 0, 0.52, -0.12], ['footL', 9, 0, 0.1, -0.12],
  ['thighR', 0, 0, 0.93, 0.12], ['shinR', 11, 0, 0.52, 0.12], ['footR', 12, 0, 0.1, 0.12],
];
const NB = BONES.length;
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const REST = BONES.map((b) => [b[2], b[3], b[4]]);
const PARENT = BONES.map((b) => b[1]);
const HAND_Y = 0.872; // centro del puño, de pie
const SOLE = [[-0.095, -0.103, 0], [0.215, -0.103, 0]]; // talón y punta respecto al tobillo
export const FPS = 60;

// ---- cuaterniones [x, y, z, w] y vectores
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qconj = (a) => [-a[0], -a[1], -a[2], a[3]];
function qrot(q, v) {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
const qY = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const qZ = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const qX = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const qnorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
function qnlerp(a, b, f) {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return qnorm([a[0] + (b[0] * s - a[0]) * f, a[1] + (b[1] * s - a[1]) * f, a[2] + (b[2] * s - a[2]) * f, a[3] + (b[3] * s - a[3]) * f]);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// giro que lleva la base ortonormal (e1, e2) a la (a, h)
function qBasis(e1, e2, a, h) {
  const e3 = cross(e1, e2), c = cross(a, h);
  // R = a·e1ᵀ + h·e2ᵀ + c·e3ᵀ
  const m = (i, j) => a[i] * e1[j] + h[i] * e2[j] + c[i] * e3[j];
  const m00 = m(0, 0), m11 = m(1, 1), m22 = m(2, 2), tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m(2, 1) - m(1, 2)) / s, (m(0, 2) - m(2, 0)) / s, (m(1, 0) - m(0, 1)) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m(0, 1) + m(1, 0)) / s, (m(0, 2) + m(2, 0)) / s, (m(2, 1) - m(1, 2)) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m(0, 1) + m(1, 0)) / s, s / 4, (m(1, 2) + m(2, 1)) / s, (m(0, 2) - m(2, 0)) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m(0, 2) + m(2, 0)) / s, (m(1, 2) + m(2, 1)) / s, s / 4, (m(1, 0) - m(0, 1)) / s]; }
  return qnorm(q);
}
const euler = (e) => qmul(qY(e[0]), qmul(qZ(-e[1]), qX(e[2])));

// ---- dos huesos (brazo o pierna): S raíz, T destino, pole hacia dónde apunta el codo o la rodilla
// rest1, rest2: los huesos en reposo; hingeSign: +1 brazo (el antebrazo se dobla hacia adelante), −1 pierna
function limb(S, T, pole, l1, l2, e1a, e1b, hingeZ, pole2 = null) {
  let st = sub(T, S), d = len(st);
  const dmax = (l1 + l2) * 0.999, dmin = Math.abs(l1 - l2) + 0.02;
  if (d > dmax) { st = mul(st, dmax / d); d = dmax; }
  if (d < dmin) { st = d > 1e-5 ? mul(st, dmin / d) : [0, -dmin, 0]; d = dmin; }
  const u = mul(st, 1 / d);
  // el polo, sin su parte a lo largo de u
  pole = norm(pole);
  let p = sub(pole, mul(u, dot(pole, u)));
  // con el polo casi en línea con el brazo (la mano justo encima del hombro, el codo «abajo») el codo podría
  // caer a cualquier lado: ahí entra de a poco el segundo polo (codo hacia afuera y atrás)
  const pl = len(p);
  if (pole2 && pl < 0.6) { const p2 = sub(pole2, mul(u, dot(pole2, u))); if (len(p2) > 1e-4) p = add(p, mul(norm(p2), (1 - pl / 0.6) * 0.6)); }
  if (len(p) < 1e-4) { p = cross(u, [0, 0, 1]); if (len(p) < 1e-4) p = cross(u, [1, 0, 0]); }
  p = norm(p);
  const d1 = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - d1 * d1));
  const E = add(S, add(mul(u, d1), mul(p, hh)));
  const a = norm(sub(E, S)), f = norm(sub(add(S, st), E)), h = norm(cross(p, u));
  const hz = [0, 0, hingeZ];
  // bases de reposo: el eje del hueso y la bisagra (ortogonalizada)
  const b1 = norm(e1a), h1 = norm(sub(hz, mul(b1, dot(hz, b1))));
  const b2 = norm(e1b), h2 = norm(sub(hz, mul(b2, dot(hz, b2))));
  return { q1: qBasis(b1, h1, a, h), q2: qBasis(b2, h2, f, h), E, T: add(S, st) };
}

const OFFV = (j) => sub(REST[j], REST[PARENT[j]]);
const ARM = { L: [B.armL, B.foreL], R: [B.armR, B.foreR] };
const LEG = { L: [B.thighL, B.shinL, B.footL], R: [B.thighR, B.shinR, B.footR] };

// Una pose: { hip [dx, dy, dz], hr, sp, ch, hd [giro, inclinación, ladeo], hL/hR puño [x, y, z], eL/eR polo del
// codo, fL/fR tobillo [x, y, z], kL/kR polo de la rodilla, tL/tR pie [a, giro, punta abajo, respecto a la canilla] }
// pie: a = 0 plano según su giro y cuánto baja la punta; a = 1 respecto a la canilla (patadas, piernas en el aire)
// Devuelve los 14 cuaterniones locales, el desplazamiento de la cadera y dónde quedó cada articulación.
export function solve(p) {
  const W = new Array(NB), P = new Array(NB);
  W[B.hips] = euler(p.hr); P[B.hips] = add(REST[B.hips], p.hip);
  const chain = (j, e) => { const pa = PARENT[j]; W[j] = qmul(W[pa], euler(e)); P[j] = add(P[pa], qrot(W[pa], OFFV(j))); };
  chain(B.spine, p.sp); chain(B.chest, p.ch); chain(B.head, p.hd);
  const pts = {};
  for (const s of ['L', 'R']) {
    const [ja, jf] = ARM[s];
    P[ja] = add(P[B.chest], qrot(W[B.chest], OFFV(ja)));
    const r = limb(P[ja], p['h' + s], p['e' + s], len(OFFV(jf)), REST[jf][1] - HAND_Y, OFFV(jf), [0, -1, 0], 1, [-0.45, -0.1, s === 'L' ? -1 : 1]);
    W[ja] = r.q1; W[jf] = r.q2; P[jf] = r.E; pts['hand' + s] = r.T;
    const [jt, js, jo] = LEG[s];
    P[jt] = add(P[B.hips], qrot(W[B.hips], OFFV(jt)));
    const g = limb(P[jt], p['f' + s], p['k' + s], len(OFFV(js)), len(OFFV(jo)), OFFV(js), OFFV(jo), -1, [0.9, 0.3, s === 'L' ? -0.3 : 0.3]);
    W[jt] = g.q1; W[js] = g.q2; P[js] = g.E; P[jo] = g.T;
    const t = p['t' + s];
    const flat = qmul(qY(t[1]), qZ(-t[2])), rel = qmul(g.q2, qZ(-t[3]));
    W[jo] = t[0] <= 0 ? flat : t[0] >= 1 ? rel : qnlerp(flat, rel, t[0]);
    pts['heel' + s] = add(P[jo], qrot(W[jo], SOLE[0])); pts['toe' + s] = add(P[jo], qrot(W[jo], SOLE[1]));
  }
  pts.head = add(P[B.head], qrot(W[B.head], [0.02, 0.18, 0]));
  const q = new Array(NB);
  for (let j = 0; j < NB; j++) q[j] = PARENT[j] < 0 ? W[j] : qnorm(qmul(qconj(W[PARENT[j]]), W[j]));
  return { q, h: p.hip.slice(), P, W, pts };
}

// tobillo y pie de un pie apoyado: (x, z) de la planta, giro del pie y cuánto levanta el talón (rad)
const plant = (x, z, yaw = 0, heel = 0) => ({
  f: [x, 0.215 * Math.sin(heel) + 0.103 * Math.cos(heel) + (heel > 0 ? 0 : 0), z], t: [0, yaw, heel, 0],
});
function pose(base, o) {
  const p = {};
  for (const k in base) p[k] = base[k].slice();
  for (const k in o) {
    if (k === 'pL' || k === 'pR') { const s = k[1], pl = plant(...o[k]); p['f' + s] = pl.f; p['t' + s] = pl.t; } else p[k] = o[k].slice();
  }
  return p;
}
// Entre dos poses clave todo va en línea recta, menos las manos (y los pies que van en el aire en las dos):
// esas giran alrededor de su hombro (o de su cadera), como un brazo de verdad. En línea recta, una mano que
// va de adelante hacia atrás pasaría por dentro del hombro y el brazo daría un latigazo.
function frames(p) {
  const Wh = euler(p.hr), Ph = add(REST[B.hips], p.hip);
  const Ws = qmul(Wh, euler(p.sp)), Ps = add(Ph, qrot(Wh, OFFV(B.spine)));
  const Wc = qmul(Ws, euler(p.ch)), Pc = add(Ps, qrot(Ws, OFFV(B.chest)));
  return { Wh, Wc, sL: add(Pc, qrot(Wc, OFFV(ARM.L[0]))), sR: add(Pc, qrot(Wc, OFFV(ARM.R[0]))), jL: add(Ph, qrot(Wh, OFFV(LEG.L[0]))), jR: add(Ph, qrot(Wh, OFFV(LEG.R[0]))) };
}
const _loc = new WeakMap();
function locals(p) {
  let L = _loc.get(p);
  if (!L) {
    const F = frames(p), ic = qconj(F.Wc), ih = qconj(F.Wh);
    L = { hL: qrot(ic, sub(p.hL, F.sL)), hR: qrot(ic, sub(p.hR, F.sR)), fL: qrot(ih, sub(p.fL, F.jL)), fR: qrot(ih, sub(p.fR, F.jR)) };
    _loc.set(p, L);
  }
  return L;
}
function slerpV(a, b, f) {
  const la = len(a), lb = len(b);
  if (la < 1e-4 || lb < 1e-4) return a.map((v, i) => v + (b[i] - v) * f);
  const ua = mul(a, 1 / la), ub = mul(b, 1 / lb), c = Math.max(-1, Math.min(1, dot(ua, ub)));
  if (c > 0.9995 || c < -0.9995) return a.map((v, i) => v + (b[i] - v) * f);
  const th = Math.acos(c), sn = Math.sin(th), wa = Math.sin((1 - f) * th) / sn, wb = Math.sin(f * th) / sn;
  return mul(add(mul(ua, wa), mul(ub, wb)), la + (lb - la) * f);
}
function lerpPose(a, b, f) {
  const p = {};
  for (const k in a) { const x = a[k], y = b[k]; p[k] = x.map((v, i) => v + (y[i] - v) * f); }
  const A = locals(a), Bl = locals(b), F = frames(p);
  p.hL = add(F.sL, qrot(F.Wc, slerpV(A.hL, Bl.hL, f)));
  p.hR = add(F.sR, qrot(F.Wc, slerpV(A.hR, Bl.hR, f)));
  if (a.tL[0] > 0.5 && b.tL[0] > 0.5) p.fL = add(F.jL, qrot(F.Wh, slerpV(A.fL, Bl.fL, f)));
  if (a.tR[0] > 0.5 && b.tR[0] > 0.5) p.fR = add(F.jR, qrot(F.Wh, slerpV(A.fR, Bl.fR, f)));
  return p;
}
const EASE = {
  lin: (f) => f,
  s: (f) => f * f * (3 - 2 * f),
  in: (f) => f * f * (1.6 - 0.6 * f), // arranca lento y llega con fuerza (el golpe)
  out: (f) => 1 - (1 - f) * (1 - f) * (1.6 - 0.6 * (1 - f)), // sale rápido y se asienta
  ss: (f) => f * f * f * (f * (f * 6 - 15) + 10),
};

// ---- las poses
// de pie, suelto (para entrar y salir de la guardia; el juego la mezcla con su propia pose de parado)
const STAND = {
  hip: [0, 0, 0], hr: [0, 0, 0], sp: [0, 0, 0], ch: [0, 0, 0], hd: [0, 0, 0],
  hL: [0.03, 0.9, -0.27], eL: [-1, 0, -0.3], hR: [0.03, 0.9, 0.27], eR: [-1, 0, 0.3],
  fL: [0, 0.103, -0.12], kL: [1, 0, 0], tL: [0, 0, 0, 0], fR: [0, 0.103, 0.12], kR: [1, 0, 0], tR: [0, 0, 0, 0],
};
// en guardia: de medio lado, pie izquierdo adelante, puños arriba
const READY = pose(STAND, {
  hip: [0.0, -0.085, 0.0], hr: [-0.42, 0.05, 0], sp: [-0.08, 0.07, 0], ch: [-0.08, 0.08, 0], hd: [0.5, 0.07, 0],
  hL: [0.36, 1.46, -0.1], eL: [-0.15, -1, -0.5], hR: [0.2, 1.44, 0.15], eR: [-0.3, -1, 0.55],
  pL: [0.2, -0.15, -0.08, 0], kL: [1, 0, -0.1], pR: [-0.25, 0.17, -0.72, 0.22], kR: [0.75, 0, 0.66],
});
// pone los dos puños delante de la cara: L y R, desde la punta de la nariz [adelante, arriba, a su derecha], con la
// cabeza donde la deje el tronco (así, por más que se agache, la cara nunca se mete en las manos)
function enCara(p, L, R) {
  const Wh = euler(p.hr), Ws = qmul(Wh, euler(p.sp)), Wc = qmul(Ws, euler(p.ch)), W = qmul(Wc, euler(p.hd));
  const P = add(add(add(add(REST[B.hips], p.hip), qrot(Wh, OFFV(B.spine))), qrot(Ws, OFFV(B.chest))), qrot(Wc, OFFV(B.head)));
  const en = (d) => add(P, qrot(W, [NARIZ[0] + d[0], NARIZ[1] + d[1], d[2]]));
  return pose(p, { hL: en(L), hR: en(R) });
}
// cubriéndose: antebrazos delante de la cara, los puños a la altura de las cejas, mentón abajo, más agachado
const PUNO_L = [0.1, 0.085, -0.095], PUNO_R = [0.088, 0.07, 0.092];
const GUARD = enCara(pose(READY, {
  hip: [-0.02, -0.12, 0.0], hr: [-0.3, 0.1, 0], sp: [-0.05, 0.12, 0], ch: [-0.05, 0.14, 0], hd: [0.38, 0.2, 0],
  eL: [0.25, -1, -0.28], eR: [0.2, -1, 0.3],
}), PUNO_L, PUNO_R);

// dónde queda la mano de una pose si se mantiene, respecto al pecho, igual que en «ref» (la mano de la
// guardia que acompaña el giro del tronco)
function stick(p, s, ref = READY) {
  const F = frames(p);
  return add(F['s' + s], qrot(F.Wc, locals(ref)['h' + s]));
}
// claves: [t, pose, suavizado hasta llegar a ella]
function clip(name, dur, keys, meta = {}) { return { name, dur, keys, ...meta }; }

const K = {};
// ---- puñete de derecha (el recto de la mano de atrás): gira la cadera, pivota el pie de atrás, sale el brazo
{
  const load = pose(READY, { hr: [-0.5, 0.05, 0], hR: [0.16, 1.42, 0.17], hip: [-0.02, -0.09, 0.01] });
  const drive = pose(READY, {
    hip: [0.05, -0.095, -0.01], hr: [-0.05, 0.07, 0], sp: [0.02, 0.07, 0], ch: [0.04, 0.08, 0], hd: [0.06, 0.08, 0],
    hR: [0.4, 1.5, 0.14], eR: [-0.1, -0.8, 0.9], hL: [0.24, 1.5, -0.13],
    pR: [-0.25, 0.17, -0.4, 0.5], kR: [0.9, 0, 0.4],
  });
  const hit = pose(READY, {
    hip: [0.1, -0.105, -0.02], hr: [0.3, 0.09, 0], sp: [0.12, 0.08, 0], ch: [0.17, 0.07, 0], hd: [-0.52, 0.08, 0],
    hR: [0.84, 1.57, 0.03], eR: [0, -0.55, 1], hL: [0.17, 1.52, -0.15], eL: [-0.2, -1, -0.4],
    pL: [0.2, -0.15, 0.0, 0], pR: [-0.24, 0.17, -0.12, 0.72], kR: [1, 0, 0.15],
  });
  const over = pose(hit, { hR: [0.8, 1.56, 0.04], hip: [0.105, -0.11, -0.02] });
  const back = pose(READY, { hR: [0.3, 1.47, 0.13], hr: [-0.2, 0.06, 0], hip: [0.03, -0.09, 0] });
  for (const q of [load, drive, hit, over, back]) q.hL = stick(q, 'L'); // la izquierda no suelta el mentón
  K.punchR = clip('punchR', 0.44, [[0, READY], [0.05, load, 's'], [0.1, drive, 'in'], [0.155, hit, 'lin'], [0.21, over, 'out'], [0.31, back, 's'], [0.44, READY, 's']],
    { hit: 0.15, reach: 1.02, height: 1.57, dmg: 1, push: 0.25, cancel: 0.2, skip: 0.04, who: 'hi' });
}
// ---- puñete de izquierda (la mano de adelante, de vuelta): la cadera gira al otro lado
{
  const load = pose(READY, { hr: [-0.3, 0.05, 0], hL: [0.3, 1.46, -0.14], hip: [0.0, -0.09, 0.0] });
  const hit = pose(READY, {
    hip: [0.08, -0.1, 0.02], hr: [-0.72, 0.08, 0], sp: [-0.14, 0.07, 0], ch: [-0.16, 0.07, 0], hd: [0.98, 0.08, 0],
    hL: [0.86, 1.56, 0.0], eL: [0, -0.6, -1], hR: [0.16, 1.5, 0.14],
    pL: [0.24, -0.15, -0.2, 0], pR: [-0.25, 0.17, -0.8, 0.3],
  });
  const over = pose(hit, { hL: [0.82, 1.55, 0.0] });
  const back = pose(READY, { hL: [0.45, 1.48, -0.08], hr: [-0.5, 0.06, 0] });
  for (const q of [load, hit, over, back]) q.hR = stick(q, 'R'); // la derecha no suelta el mentón
  K.punchL = clip('punchL', 0.4, [[0, READY], [0.04, load, 's'], [0.125, hit, 'in'], [0.18, over, 'out'], [0.28, back, 's'], [0.4, READY, 's']],
    { hit: 0.12, reach: 1.04, height: 1.56, dmg: 1, push: 0.2, cancel: 0.17, skip: 0.03, who: 'hi' });
}
// ---- gancho de derecha: se agacha, baja la mano y sube con las piernas hasta el mentón
{
  const dip = pose(READY, {
    hip: [0.02, -0.21, 0.02], hr: [-0.62, 0.16, 0.06], sp: [-0.1, 0.14, 0.05], ch: [-0.1, 0.12, 0.04], hd: [0.75, -0.08, 0],
    hR: [0.22, 1.05, 0.24], eR: [-1, -0.2, 0.5], hL: [0.3, 1.5, -0.1],
    pR: [-0.25, 0.17, -0.72, 0.3], kR: [0.8, 0, 0.6],
  });
  const rise = pose(READY, {
    hip: [0.08, -0.1, -0.01], hr: [0.0, 0.05, 0], sp: [0.04, 0.02, 0], ch: [0.06, 0.0, 0], hd: [-0.05, 0.0, 0],
    hR: [0.5, 1.38, 0.12], eR: [-0.3, -1, 0.5], hL: [0.2, 1.52, -0.14],
    pR: [-0.24, 0.17, -0.3, 0.6], kR: [1, 0, 0.3],
  });
  const hit = pose(READY, {
    hip: [0.12, -0.03, -0.02], hr: [0.34, -0.02, -0.04], sp: [0.1, -0.04, -0.03], ch: [0.14, -0.06, -0.03], hd: [-0.5, 0.12, 0],
    hR: [0.62, 1.7, 0.02], eR: [0.1, -1, 0.45], hL: [0.16, 1.5, -0.16],
    pL: [0.2, -0.15, 0.0, 0.12], pR: [-0.22, 0.17, -0.1, 0.85], kR: [1, 0, 0.1],
  });
  const through = pose(hit, { hR: [0.47, 1.8, -0.03], hip: [0.12, -0.02, -0.02], ch: [0.2, -0.1, -0.03], hr: [0.42, -0.02, -0.04] });
  const back = pose(READY, { hR: [0.3, 1.6, 0.1], hr: [-0.1, 0.03, 0], hip: [0.05, -0.07, 0] });
  // la izquierda se queda pegada al mentón: gira con el tronco, igual que en la guardia
  for (const q of [dip, rise, hit, through, back]) q.hL = stick(q, 'L');
  K.hookR = clip('hookR', 0.64, [[0, READY], [0.13, dip, 's'], [0.2, rise, 'in'], [0.255, hit, 'lin'], [0.33, through, 'out'], [0.46, back, 's'], [0.64, READY, 's']],
    { hit: 0.25, reach: 0.95, height: 1.68, dmg: 2, push: 0.5, cancel: 0.36, skip: 0.05, who: 'hi', lift: true });
}
// ---- patada baja de derecha (circular, al muslo): pivota el pie de apoyo y entra la canilla
{
  const cham = pose(READY, {
    hip: [0.05, -0.07, -0.07], hr: [-0.15, 0.0, -0.06], sp: [-0.12, 0.03, 0.04], ch: [-0.12, 0.04, 0.03], hd: [0.4, 0.05, 0],
    pL: [0.2, -0.15, 0.45, 0.1], kL: [1, 0, -0.5],
    fR: [-0.02, 0.46, 0.36], kR: [0.9, 0.1, 0.6], tR: [1, 0, 0, 0.5],
    hR: [0.2, 1.3, 0.3], eR: [-0.6, -0.6, 0.6], hL: [0.32, 1.5, -0.08],
  });
  const hit = pose(READY, {
    hip: [0.08, -0.06, -0.08], hr: [0.62, -0.06, -0.16], sp: [-0.22, 0.02, 0.08], ch: [-0.25, 0.04, 0.06], hd: [-0.1, 0.06, 0.05],
    pL: [0.2, -0.15, 0.95, 0.16], kL: [0.6, 0, -0.8],
    fR: [0.74, 0.5, -0.1], kR: [0.35, 0.3, 0.9], tR: [1, 0, 0, 0.75],
    hR: [-0.02, 1.08, 0.42], eR: [-0.8, -0.3, 0.6], hL: [0.3, 1.52, -0.02], eL: [-0.1, -1, -0.5],
  });
  const through = pose(hit, { fR: [0.72, 0.5, -0.2], hr: [0.7, -0.06, -0.16] });
  const ret = pose(READY, {
    hip: [0.04, -0.07, -0.05], hr: [0.15, 0.0, -0.06], sp: [-0.1, 0.03, 0.03], ch: [-0.1, 0.04, 0.02], hd: [0.2, 0.05, 0],
    pL: [0.2, -0.15, 0.5, 0.08], kL: [1, 0, -0.5],
    fR: [0.2, 0.42, 0.26], kR: [1, 0.2, 0.45], tR: [1, 0, 0, 0.4],
    hR: [0.14, 1.3, 0.3], eR: [-0.6, -0.6, 0.6],
  });
  K.kickLow = clip('kickLow', 0.62, [[0, READY], [0.13, cham, 's'], [0.235, hit, 'in'], [0.29, through, 'out'], [0.42, ret, 's'], [0.62, READY, 's']],
    { hit: 0.23, reach: 1.08, height: 0.5, dmg: 1, push: 0.3, cancel: 0.33, skip: 0.05, who: 'lo' });
}
// ---- patada frontal de izquierda (la pierna de adelante, de empuje, a la barriga)
{
  const cham = pose(READY, {
    hip: [-0.07, -0.06, 0.06], hr: [-0.3, -0.04, 0.05], sp: [-0.06, 0.06, -0.03], ch: [-0.06, 0.06, -0.02], hd: [0.4, 0.06, 0],
    fL: [0.26, 0.66, -0.13], kL: [1, 0.5, -0.05], tL: [1, 0, 0, -0.15],
    pR: [-0.25, 0.17, -0.75, 0.05], kR: [0.75, 0, 0.66],
    hL: [0.28, 1.36, -0.22], eL: [-0.5, -1, -0.5], hR: [0.22, 1.47, 0.14],
  });
  const hit = pose(READY, {
    hip: [-0.01, -0.045, 0.05], hr: [-0.22, -0.2, 0.05], sp: [-0.05, -0.02, -0.03], ch: [-0.05, 0.04, -0.02], hd: [0.3, 0.14, 0],
    fL: [0.83, 1.02, -0.1], kL: [0.3, 1, -0.05], tL: [1, 0, 0, -0.25],
    pR: [-0.25, 0.17, -0.75, 0.0], kR: [0.75, 0, 0.66],
    hL: [0.12, 1.16, -0.34], eL: [-1, -0.4, -0.5], hR: [0.24, 1.46, 0.16],
  });
  const through = pose(hit, { fL: [0.8, 1.0, -0.1] });
  const ret = pose(cham, { fL: [0.3, 0.6, -0.13], hip: [-0.05, -0.06, 0.05] });
  K.kickFront = clip('kickFront', 0.62, [[0, READY], [0.13, cham, 's'], [0.235, hit, 'in'], [0.29, through, 'out'], [0.42, ret, 's'], [0.62, READY, 's']],
    { hit: 0.23, reach: 1.18, height: 1.02, dmg: 1, push: 0.75, cancel: 0.34, skip: 0.05, who: 'mid' });
}
// ---- patada alta de derecha (circular, a la cabeza): el tronco se echa al otro lado para que la pierna suba
{
  const cham = pose(READY, {
    hip: [0.04, -0.05, -0.09], hr: [-0.05, 0.0, -0.18], sp: [-0.1, 0.02, 0.1], ch: [-0.1, 0.03, 0.08], hd: [0.3, 0.04, 0.05],
    pL: [0.2, -0.15, 0.6, 0.18], kL: [0.9, 0, -0.5],
    fR: [-0.04, 0.82, 0.44], kR: [0.75, 0.55, 0.5], tR: [1, 0, 0, 0.6],
    hR: [0.18, 1.25, 0.34], eR: [-0.6, -0.6, 0.6], hL: [0.3, 1.5, -0.06],
  });
  const hit = pose(READY, {
    hip: [0.05, -0.02, -0.1], hr: [0.95, -0.1, -0.44], sp: [-0.22, 0.0, 0.12], ch: [-0.26, 0.02, 0.1], hd: [-0.42, 0.04, 0.2],
    pL: [0.2, -0.15, 1.45, 0.3], kL: [0.3, 0, -1],
    fR: [0.56, 1.63, -0.1], kR: [0.3, 0.2, -0.9], tR: [1, 0, 0, 0.8],
    hR: [-0.1, 1.0, 0.36], eR: [-0.8, -0.2, 0.6], hL: [0.3, 1.42, 0.02], eL: [-0.1, -1, -0.5],
  });
  const through = pose(hit, { fR: [0.5, 1.6, -0.26], hr: [1.05, -0.1, -0.44] });
  const ret = pose(READY, {
    hip: [0.04, -0.05, -0.07], hr: [0.3, 0.0, -0.14], sp: [-0.1, 0.02, 0.06], ch: [-0.1, 0.03, 0.05], hd: [0.05, 0.04, 0.03],
    pL: [0.2, -0.15, 0.7, 0.12], kL: [0.9, 0, -0.5],
    fR: [0.18, 0.7, 0.3], kR: [1, 0.35, 0.45], tR: [1, 0, 0, 0.5],
    hR: [0.14, 1.26, 0.32], eR: [-0.6, -0.6, 0.6],
  });
  // de vuelta: primero recoge la pierna (rodilla arriba, talón atrás) y recién ahí la baja
  const fold = pose(cham, { hr: [0.5, -0.04, -0.3], hip: [0.05, -0.04, -0.09], hd: [-0.1, 0.04, 0.1], fR: [0.04, 0.95, 0.4], kR: [0.8, 0.5, 0.5], pL: [0.2, -0.15, 1.0, 0.2] });
  K.kickHigh = clip('kickHigh', 0.8, [[0, READY], [0.15, cham, 's'], [0.29, hit, 'in'], [0.35, through, 'out'], [0.46, fold, 's'], [0.6, ret, 's'], [0.8, READY, 's']],
    { hit: 0.28, reach: 1.0, height: 1.63, dmg: 2, push: 0.6, cancel: 0.44, skip: 0.06, who: 'hi' });
}
// ---- patada con salto (voladora de derecha): se agacha, salta, recoge la izquierda y estira la derecha en el aire
{
  const crouch = pose(READY, {
    hip: [0.02, -0.27, 0], hr: [-0.2, 0.3, 0], sp: [-0.04, 0.16, 0], ch: [-0.04, 0.12, 0], hd: [0.25, -0.3, 0],
    pL: [0.2, -0.15, -0.05, 0], pR: [-0.2, 0.17, -0.4, 0.3], kR: [1, 0, 0.4],
    hL: [-0.12, 1.0, -0.34], eL: [-1, 0.2, -0.4], hR: [-0.14, 0.98, 0.36], eR: [-1, 0.2, 0.4],
  });
  const takeoff = pose(READY, {
    hip: [0.1, 0.02, 0], hr: [-0.1, 0.08, 0], sp: [0, 0.0, 0], ch: [0, -0.04, 0], hd: [0.1, 0.0, 0],
    fL: [0.14, 0.2, -0.14], kL: [1, 0, -0.1], tL: [0, 0, 0.75, 0],
    fR: [0.2, 0.42, 0.14], kR: [1, 0.2, 0.2], tR: [1, 0, 0, 0.4],
    hL: [0.3, 1.5, -0.3], eL: [-0.3, -1, -0.6], hR: [0.26, 1.42, 0.32], eR: [-0.3, -1, 0.6],
  });
  const tuck = pose(READY, {
    hip: [0.12, 0.0, 0], hr: [0.1, -0.08, 0], sp: [0.02, 0.04, 0], ch: [0.03, 0.06, 0], hd: [-0.15, 0.08, 0],
    fL: [0.02, 0.52, -0.16], kL: [1, 0.3, -0.3], tL: [1, 0, 0, 0.5],
    fR: [0.34, 0.74, 0.1], kR: [1, 0.8, 0.15], tR: [1, 0, 0, 0.2],
    hL: [0.26, 1.46, -0.26], eL: [-0.3, -1, -0.6], hR: [0.16, 1.36, 0.34], eR: [-0.5, -1, 0.6],
  });
  const hit = pose(READY, {
    hip: [0.14, 0.0, 0], hr: [0.25, -0.3, -0.08], sp: [0.03, 0.06, 0.02], ch: [0.04, 0.1, 0.02], hd: [-0.32, 0.14, 0.04],
    fL: [-0.12, 0.6, -0.2], kL: [1, 0.2, -0.5], tL: [1, 0, 0, 0.7],
    fR: [0.95, 0.98, 0.04], kR: [0.2, 1, 0.2], tR: [1, 0, 0, -0.1],
    hL: [0.3, 1.36, -0.36], eL: [-0.3, -1, -0.6], hR: [-0.06, 1.12, 0.44], eR: [-0.8, -0.4, 0.6],
  });
  const through = pose(hit, { fR: [0.92, 0.96, 0.04] });
  const fold = pose(READY, {
    hip: [0.14, 0.0, 0], hr: [0.0, -0.05, 0], sp: [0, 0.06, 0], ch: [0, 0.08, 0], hd: [0.0, 0.05, 0],
    fL: [0.02, 0.22, -0.16], kL: [1, 0.1, -0.2], tL: [1, 0, 0, 0.3],
    fR: [0.4, 0.4, 0.14], kR: [1, 0.4, 0.2], tR: [1, 0, 0, 0.2],
    hL: [0.26, 1.3, -0.34], eL: [-0.4, -1, -0.6], hR: [0.2, 1.26, 0.36], eR: [-0.4, -1, 0.6],
  });
  const land = pose(READY, {
    hip: [0.08, -0.25, 0], hr: [-0.2, 0.26, 0], sp: [-0.04, 0.14, 0], ch: [-0.04, 0.1, 0], hd: [0.28, -0.25, 0],
    pL: [0.12, -0.16, -0.05, 0], pR: [0.3, 0.16, -0.25, 0], kR: [1, 0, 0.2], kL: [1, 0, -0.2],
    hL: [0.44, 0.96, -0.3], eL: [-0.6, -0.8, -0.6], hR: [0.44, 0.94, 0.32], eR: [-0.6, -0.8, 0.6],
  });
  K.jumpKick = clip('jumpKick', 1.0, [[0, READY], [0.12, crouch, 's'], [0.2, takeoff, 'in'], [0.32, tuck, 's'], [0.42, hit, 'in'], [0.48, through, 'out'], [0.6, fold, 's'], [0.7, land, 'in'], [1.0, READY, 's']],
    { hit: 0.41, reach: 1.25, height: 1.45, dmg: 3, push: 1.1, cancel: 0.8, skip: 0.04, who: 'hi', arc: [0.19, 0.66, 0.52], travel: [0.16, 0.68, 1.5], air: true });
}
// ---- ganchos laterales (tras la evasión a un costado): el codo sube a la altura del hombro y el puño entra de lado,
// en arco. Al ir a su derecha sale el de derecha; a su izquierda, el de izquierda
{
  const load = pose(READY, {
    hip: [0.0, -0.17, 0.1], hr: [-0.72, 0.08, 0.08], sp: [-0.14, 0.08, 0.05], ch: [-0.16, 0.08, 0.03], hd: [1.0, 0.0, -0.08],
    hR: [0.08, 1.38, 0.46], eR: [-0.7, -0.1, 1], pL: [0.2, -0.18, -0.15, 0.12], pR: [-0.2, 0.3, -0.7, 0.05], kR: [0.8, 0, 0.6],
  });
  const swing = pose(READY, {
    hip: [0.06, -0.13, 0.05], hr: [-0.05, 0.08, 0], sp: [0.04, 0.06, 0], ch: [0.08, 0.05, 0], hd: [-0.05, 0.05, 0],
    hR: [0.5, 1.5, 0.5], eR: [-0.4, 0.15, 1], pL: [0.2, -0.17, 0.0, 0], pR: [-0.2, 0.28, -0.35, 0.45], kR: [0.95, 0, 0.35],
  });
  const hit = pose(READY, {
    hip: [0.1, -0.12, 0.0], hr: [0.5, 0.08, -0.04], sp: [0.16, 0.05, -0.02], ch: [0.2, 0.04, -0.02], hd: [-0.8, 0.08, 0.04],
    hR: [0.72, 1.57, 0.06], eR: [0.15, 0.25, 1], pL: [0.2, -0.16, 0.15, 0], pR: [-0.18, 0.26, 0.0, 0.8], kR: [1, 0, 0.1],
  });
  const through = pose(hit, { hr: [0.72, 0.08, -0.04], ch: [0.26, 0.04, -0.02], hd: [-1.05, 0.08, 0.04], hR: [0.56, 1.55, -0.24], pR: [-0.18, 0.26, 0.15, 0.9] });
  const back = pose(READY, { hip: [0.04, -0.1, 0], hr: [0.05, 0.06, 0], hd: [0.05, 0.07, 0], hR: [0.34, 1.46, 0.08] });
  for (const q of [load, swing, hit, through, back]) q.hL = stick(q, 'L'); // la izquierda no suelta el mentón
  K.hookSideR = clip('hookSideR', 0.6, [[0, READY], [0.12, load, 's'], [0.19, swing, 'in'], [0.245, hit, 'lin'], [0.32, through, 'out'], [0.45, back, 's'], [0.6, READY, 's']],
    { hit: 0.24, reach: 0.98, height: 1.57, dmg: 2, push: 0.45, cancel: 0.36, skip: 0.05, who: 'hi' });
}
{
  const load = pose(READY, {
    hip: [0.0, -0.17, -0.08], hr: [0.08, 0.08, -0.08], sp: [0.06, 0.08, -0.05], ch: [0.1, 0.08, -0.03], hd: [-0.22, 0.0, 0.08],
    hL: [0.2, 1.38, -0.44], eL: [-0.6, -0.1, -1], pL: [0.18, -0.26, 0.1, 0.05], kL: [1, 0, -0.35], pR: [-0.24, 0.17, -0.5, 0.3],
  });
  const swing = pose(READY, {
    hip: [0.05, -0.13, -0.04], hr: [-0.45, 0.08, 0], sp: [-0.06, 0.06, 0], ch: [-0.08, 0.05, 0], hd: [0.6, 0.05, 0],
    hL: [0.52, 1.5, -0.42], eL: [-0.4, 0.15, -1], pL: [0.2, -0.24, -0.2, 0.25], pR: [-0.25, 0.17, -0.7, 0.25],
  });
  const hit = pose(READY, {
    hip: [0.09, -0.12, 0.0], hr: [-0.95, 0.08, 0.04], sp: [-0.18, 0.05, 0.02], ch: [-0.22, 0.04, 0.02], hd: [1.3, 0.08, -0.04],
    hL: [0.74, 1.57, -0.02], eL: [0.15, 0.25, -1], pL: [0.21, -0.22, -0.6, 0.55], kL: [1, 0, 0.35], pR: [-0.25, 0.17, -0.95, 0.15],
  });
  const through = pose(hit, { hr: [-1.12, 0.08, 0.04], ch: [-0.28, 0.04, 0.02], hd: [1.5, 0.08, -0.04], hL: [0.56, 1.55, 0.26] });
  const back = pose(READY, { hip: [0.04, -0.1, 0], hr: [-0.65, 0.06, 0], hd: [0.75, 0.07, 0], hL: [0.42, 1.47, -0.06] });
  for (const q of [load, swing, hit, through, back]) q.hR = stick(q, 'R');
  K.hookSideL = clip('hookSideL', 0.58, [[0, READY], [0.11, load, 's'], [0.18, swing, 'in'], [0.235, hit, 'lin'], [0.31, through, 'out'], [0.44, back, 's'], [0.58, READY, 's']],
    { hit: 0.23, reach: 0.98, height: 1.57, dmg: 2, push: 0.45, cancel: 0.35, skip: 0.05, who: 'hi' });
}
// ---- puñete volador: se impulsa, salta hacia adelante y cae con la derecha estirada y el cuerpo detrás
{
  const crouch = pose(READY, {
    hip: [0.04, -0.24, 0], hr: [-0.45, 0.28, 0], sp: [-0.08, 0.14, 0], ch: [-0.08, 0.1, 0], hd: [0.55, -0.28, 0],
    hR: [0.02, 1.2, 0.34], eR: [-1, -0.2, 0.6], hL: [0.36, 1.32, -0.16], pL: [0.22, -0.15, -0.05, 0.1], pR: [-0.22, 0.17, -0.5, 0.4], kR: [1, 0, 0.4],
  });
  const takeoff = pose(READY, {
    hip: [0.12, 0.02, 0], hr: [-0.55, 0.14, 0], sp: [-0.12, 0.02, 0], ch: [-0.14, -0.02, 0], hd: [0.8, 0.0, 0],
    fL: [0.3, 0.42, -0.14], kL: [1, 0.3, -0.1], tL: [1, 0, 0, 0.3], fR: [-0.14, 0.2, 0.16], kR: [1, 0, 0.3], tR: [0, -0.3, 0.8, 0],
    hR: [-0.02, 1.52, 0.42], eR: [-0.9, 0.1, 0.8], hL: [0.46, 1.5, -0.16], eL: [-0.1, -1, -0.5],
  });
  const hit = pose(READY, {
    hip: [0.18, 0.0, -0.02], hr: [0.35, 0.3, 0], sp: [0.14, 0.12, 0], ch: [0.2, 0.08, 0], hd: [-0.62, -0.22, 0],
    fL: [0.26, 0.5, -0.16], kL: [1, 0.2, -0.2], tL: [1, 0, 0, 0.35], fR: [-0.5, 0.52, 0.16], kR: [0.8, -0.4, 0.3], tR: [1, 0, 0, 0.75],
    hR: [1.0, 1.62, 0.02], eR: [0, -0.3, 1], hL: [0.3, 1.46, -0.28], eL: [-0.5, -0.8, -0.7],
  });
  const through = pose(hit, { hR: [0.96, 1.5, 0.0], hip: [0.2, -0.01, -0.02] });
  const land = pose(READY, {
    hip: [0.14, -0.24, 0], hr: [-0.05, 0.3, 0], sp: [0.0, 0.14, 0], ch: [0.0, 0.1, 0], hd: [0.05, -0.28, 0],
    pL: [0.34, -0.16, -0.05, 0], pR: [-0.16, 0.18, -0.4, 0.45], kR: [1, 0, 0.3], hR: [0.5, 1.12, 0.14], eR: [-0.4, -1, 0.7], hL: [0.36, 1.3, -0.2],
  });
  K.jumpPunch = clip('jumpPunch', 0.86, [[0, READY], [0.1, crouch, 's'], [0.18, takeoff, 'in'], [0.33, hit, 'in'], [0.4, through, 'out'], [0.55, land, 'in'], [0.86, READY, 's']],
    { hit: 0.32, reach: 1.2, height: 1.45, dmg: 2, push: 0.95, cancel: 0.68, skip: 0.04, who: 'hi', arc: [0.17, 0.53, 0.34], travel: [0.14, 0.55, 1.4], air: true });
}
// ---- evasiones: paso largo a un costado (el cuerpo se agacha y se quita de la línea del golpe), salto atrás y
// entrada rápida. El cuerpo lo mueve fight.js; aquí, las piernas y el tronco
{
  const lado = (s) => { // s: +1 a su derecha, −1 a su izquierda. Primero abre la pierna de ese lado, después cierra la otra
    const abre = pose(READY, {
      hip: [0.0, -0.2, 0.06 * s], hr: [-0.42, 0.1, 0.26 * s], sp: [-0.08, 0.1, 0.12 * s], ch: [-0.08, 0.1, 0.1 * s], hd: [0.5, 0.04, -0.22 * s],
      ...(s > 0 ? { fR: [-0.18, 0.2, 0.52], kR: [0.8, 0.1, 0.7], tR: [0.4, -0.6, 0.1, 0.1], pL: [0.16, -0.3, -0.15, 0.55] }
        : { fL: [0.2, 0.2, -0.5], kL: [0.9, 0.1, -0.5], tL: [0.4, 0.2, 0.1, 0.1], pR: [-0.22, 0.34, -0.6, 0.55] }),
      hL: [0.3, 1.38, -0.12], hR: [0.18, 1.36, 0.16],
    });
    const hunde = pose(READY, {
      hip: [0.0, -0.3, 0.02 * s], hr: [-0.42, 0.16, 0.2 * s], sp: [-0.08, 0.14, 0.16 * s], ch: [-0.08, 0.12, 0.12 * s], hd: [0.5, 0.02, -0.3 * s],
      ...(s > 0 ? { pR: [-0.2, 0.4, -0.75, 0], kR: [0.8, 0, 0.7], fL: [0.14, 0.17, -0.34], tL: [0, -0.1, 0.35, 0] }
        : { pL: [0.2, -0.38, 0.1, 0], kL: [0.9, 0, -0.6], fR: [-0.24, 0.17, 0.4], tR: [0, -0.7, 0.35, 0] }),
    });
    const cierra = pose(READY, { hip: [0, -0.16, 0], hr: [-0.42, 0.08, 0.05 * s], ...(s > 0 ? { pL: [0.18, -0.12, -0.08, 0.15] } : { pR: [-0.25, 0.13, -0.72, 0.3] }) });
    for (const q of [hunde, cierra]) { q.hL = stick(q, 'L'); q.hR = stick(q, 'R'); }
    return [abre, hunde, cierra];
  };
  for (const [name, s] of [['dodgeR', 1], ['dodgeL', -1]]) {
    const [abre, hunde, cierra] = lado(s);
    K[name] = clip(name, 0.46, [[0, READY], [0.08, abre, 'out'], [0.2, hunde, 's'], [0.33, cierra, 's'], [0.46, READY, 's']], { skip: 0 });
  }
  const echa = pose(READY, {
    hip: [-0.12, -0.14, 0.0], hr: [-0.42, -0.2, 0], sp: [-0.08, -0.08, 0], ch: [-0.08, -0.06, 0], hd: [0.5, 0.26, 0],
    fL: [0.24, 0.22, -0.16], kL: [1, 0.2, -0.2], tL: [0.6, 0, 0, -0.1], pR: [-0.3, 0.18, -0.72, 0.5],
    hL: [0.24, 1.5, -0.12], hR: [0.1, 1.48, 0.14],
  });
  const aire = pose(echa, { hip: [-0.1, -0.07, 0.0], hr: [-0.42, -0.12, 0], fL: [0.12, 0.24, -0.15], fR: [-0.24, 0.26, 0.17], kR: [0.8, 0.1, 0.6], tR: [0.5, -0.5, 0.2, 0.2] });
  const cae = pose(READY, { hip: [-0.06, -0.19, 0], hr: [-0.42, 0.1, 0], pL: [0.16, -0.15, -0.08, 0.05], pR: [-0.3, 0.17, -0.72, 0.12] });
  for (const q of [cae]) { q.hL = stick(q, 'L'); q.hR = stick(q, 'R'); }
  K.dodgeB = clip('dodgeB', 0.48, [[0, READY], [0.08, echa, 'out'], [0.19, aire, 's'], [0.32, cae, 's'], [0.48, READY, 's']], {});
  const lanza = pose(READY, {
    hip: [0.14, -0.18, 0], hr: [-0.34, 0.3, 0], sp: [-0.06, 0.14, 0], ch: [-0.06, 0.1, 0], hd: [0.42, -0.26, 0],
    fL: [0.46, 0.2, -0.15], kL: [1, 0.2, -0.1], tL: [0.5, 0, 0, -0.1], pR: [-0.36, 0.17, -0.5, 0.75], kR: [1, 0, 0.4],
  });
  const pisa = pose(READY, {
    hip: [0.12, -0.17, 0], hr: [-0.38, 0.18, 0], sp: [-0.08, 0.1, 0], ch: [-0.08, 0.1, 0], hd: [0.46, -0.12, 0],
    pL: [0.36, -0.15, -0.05, 0], fR: [0.0, 0.2, 0.17], kR: [1, 0, 0.4], tR: [0.3, -0.5, 0.3, 0.2],
  });
  for (const q of [lanza, pisa]) { q.hL = stick(q, 'L'); q.hR = stick(q, 'R'); }
  K.dashF = clip('dashF', 0.44, [[0, READY], [0.1, lanza, 'out'], [0.24, pisa, 's'], [0.44, READY, 's']], {});
}
// ---- pasos en guardia, sin dejar de mirar al rival: a los lados, atrás y en diagonal (adelante camina normal).
// Una vuelta avanza PASO largos del modelo; cada pie apoyado retrocede justo lo que avanza el cuerpo, así no patina.
// Nombres: paso + dirección (R derecha, L izquierda, B atrás, FR, FL, BR, BL); con la guardia cerrada, «cubre» + dirección
export const PASO = 0.56;
{
  const apoyo = 0.62, N = 12, q = Math.SQRT1_2;
  const DIR = { R: [0, 1], L: [0, -1], B: [-1, 0], FR: [q, q], FL: [q, -q], BR: [-q, q], BL: [-q, -q] };
  // dónde va un pie en la fase f: apoyado va contra el avance; en el aire vuelve adelante, levantado
  const pie = (f, dx, dz) => {
    f = ((f % 1) + 1) % 1;
    const a = PASO * apoyo;
    if (f < apoyo) return [a * (0.5 - f / apoyo), 0];
    const s = (f - apoyo) / (1 - apoyo), e = s * s * (3 - 2 * s);
    return [a * (e - 0.5), Math.sin(Math.PI * s)];
  };
  for (const [pre, base] of [['paso', READY], ['cubre', GUARD]]) for (const [d, [dx, dz]] of Object.entries(DIR)) {
    const keys = [];
    // primero sale el pie del lado hacia donde va
    const fL = dz > 0.1 || (dx < 0 && dz === 0) ? 0.5 : 0, fR = 0.5 - fL;
    for (let i = 0; i <= N; i++) {
      const f = i / N, [sL, yL] = pie(f + fL + apoyo, dx, dz), [sR, yR] = pie(f + fR + apoyo, dx, dz);
      const L = plant(0.2 + sL * dx, -0.15 + sL * dz, -0.08, yL * 0.25), R = plant(-0.25 + sR * dx, 0.17 + sR * dz, -0.72, 0.22 + yR * 0.2);
      L.f[1] += yL * 0.05; R.f[1] += yR * 0.05;
      const b = Math.cos(f * Math.PI * 4) * 0.012;
      const p = pose(base, {
        hip: [base.hip[0] + dx * 0.02, base.hip[1] - 0.03 + b, base.hip[2] + dz * 0.03], hr: [base.hr[0], base.hr[1] + dx * 0.05, base.hr[2] + dz * 0.05],
        fL: L.f, tL: L.t, fR: R.f, tR: R.t,
        hL: [base.hL[0], base.hL[1] - 0.02 + b, base.hL[2] + dz * 0.02], hR: [base.hR[0], base.hR[1] - 0.02 + b, base.hR[2] + dz * 0.02],
      });
      keys.push([f, base === GUARD ? enCara(p, [PUNO_L[0], PUNO_L[1] + b * 0.5, PUNO_L[2]], [PUNO_R[0], PUNO_R[1] - b * 0.5, PUNO_R[2]]) : p, 'lin']);
    }
    K[pre + d] = clip(pre + d, 1, keys, { loop: true });
  }
}
// ---- en guardia (lista para pelear) y cubrirse: poses que respiran
{
  const a = READY, b = pose(READY, { hip: [0.0, -0.1, 0.0], hL: [0.355, 1.445, -0.1], hR: [0.2, 1.425, 0.15], ch: [-0.08, 0.095, 0] });
  K.ready = clip('ready', 1.2, [[0, a], [0.6, b, 's'], [1.2, a, 's']], { loop: true, legsFree: true });
  const g2 = enCara(pose(GUARD, { hip: [-0.02, -0.132, 0.0] }), [PUNO_L[0] - 0.006, PUNO_L[1] - 0.004, PUNO_L[2]], [PUNO_R[0] - 0.006, PUNO_R[1] - 0.004, PUNO_R[2]]);
  K.guard = clip('guard', 1.0, [[0, GUARD], [0.5, g2, 's'], [1.0, GUARD, 's']], { loop: true, legsFree: true });
  // un golpe que se para con los brazos: retrocede un poco y vuelve
  const rec = enCara(pose(GUARD, {
    hip: [-0.1, -0.15, 0.0], hr: [-0.3, 0.02, 0], sp: [-0.05, 0.06, 0], ch: [-0.05, 0.08, 0], hd: [0.38, 0.26, 0],
  }), [0.08, 0.075, -0.085], [0.072, 0.062, 0.082]); // los puños ceden hacia la cara, sin llegar a tocarla
  K.blockHit = clip('blockHit', 0.32, [[0, GUARD], [0.06, rec, 'out'], [0.32, GUARD, 's']], { legsFree: true });
}
// ---- encajar un golpe: arriba (la cabeza se va atrás) y al medio (se dobla)
{
  const snap = pose(READY, {
    hip: [-0.1, -0.07, 0.03], hr: [-0.55, -0.16, 0.06], sp: [-0.08, -0.1, 0.04], ch: [-0.1, -0.12, 0.04], hd: [0.2, -0.38, 0.18],
    hL: [0.26, 1.3, -0.26], eL: [-0.4, -1, -0.8], hR: [0.1, 1.22, 0.32], eR: [-0.5, -1, 0.8],
    pL: [0.16, -0.15, -0.08, 0], pR: [-0.3, 0.18, -0.72, 0.0],
  });
  const sway = pose(READY, {
    hip: [-0.12, -0.1, 0.02], hr: [-0.5, 0.02, 0.03], sp: [-0.08, 0.04, 0.02], ch: [-0.08, 0.04, 0.02], hd: [0.45, 0.12, 0.06],
    hL: [0.28, 1.34, -0.2], hR: [0.14, 1.3, 0.24], pL: [0.14, -0.15, -0.08, 0], pR: [-0.32, 0.18, -0.72, 0.0],
  });
  K.hitHigh = clip('hitHigh', 0.5, [[0, READY], [0.07, snap, 'out'], [0.24, sway, 's'], [0.5, READY, 's']], {});
  const fold = pose(READY, {
    hip: [-0.16, -0.16, 0.0], hr: [-0.3, 0.42, 0], sp: [-0.04, 0.3, 0], ch: [-0.04, 0.22, 0], hd: [0.3, 0.1, 0],
    hL: [0.2, 1.02, -0.1], eL: [-1, -0.3, -0.45], hR: [0.16, 1.0, 0.12], eR: [-1, -0.3, 0.45],
    pL: [0.14, -0.15, -0.08, 0], pR: [-0.32, 0.18, -0.72, 0.1],
  });
  const up = pose(READY, { hip: [-0.14, -0.11, 0.0], hr: [-0.38, 0.2, 0], sp: [-0.06, 0.16, 0], hL: [0.26, 1.2, -0.12], hR: [0.18, 1.18, 0.14], pL: [0.14, -0.15, -0.08, 0], pR: [-0.32, 0.18, -0.72, 0.1] });
  K.hitMid = clip('hitMid', 0.56, [[0, READY], [0.08, fold, 'out'], [0.3, up, 's'], [0.56, READY, 's']], {});
}
// ---- caer de espaldas y levantarse
{
  const reel = pose(READY, {
    hip: [-0.18, -0.1, 0.02], hr: [-0.3, -0.3, 0.05], sp: [-0.05, -0.14, 0], ch: [-0.05, -0.14, 0], hd: [0.2, -0.3, 0.1],
    hL: [0.2, 1.5, -0.5], eL: [-0.4, -0.6, -1], hR: [0.0, 1.46, 0.55], eR: [-0.5, -0.6, 1],
    pL: [0.12, -0.14, 0, 0], pR: [-0.2, 0.16, -0.3, 0.2],
  });
  const sit = pose(STAND, {
    hip: [-0.52, -0.62, 0.0], hr: [0, -0.5, 0], sp: [0, -0.02, 0], ch: [0, 0.1, 0], hd: [0, 0.25, 0],
    hL: [-0.3, 0.9, -0.5], eL: [-1, 0.3, -0.6], hR: [-0.34, 0.9, 0.5], eR: [-1, 0.3, 0.6],
    fL: [0.14, 0.24, -0.16], kL: [0.3, 1, -0.15], tL: [1, 0, 0, 0.1], fR: [0.04, 0.16, 0.18], kR: [0.3, 1, 0.15], tR: [1, 0, 0, 0.1],
  });
  const down = pose(STAND, {
    hip: [-0.78, -0.8, 0.0], hr: [0, -1.5, 0], sp: [0, 0.02, 0], ch: [0, 0.03, 0], hd: [0.12, 0.0, 0.1],
    hL: [-1.2, 0.1, -0.62], eL: [-0.2, -0.3, -1], hR: [-1.05, 0.1, 0.66], eR: [-0.2, -0.3, 1],
    fL: [0.0, 0.12, -0.2], kL: [0.2, 1, -0.3], tL: [1, 0, 0, 0.3], fR: [-0.02, 0.24, 0.17], kR: [0.1, 1, 0.25], tR: [1, 0, 0, 0.5],
  });
  const settle = pose(down, { fR: [0.0, 0.14, 0.2], kR: [0.2, 1, 0.5], hd: [0.2, -0.04, 0.12], fL: [0.02, 0.11, -0.22] });
  K.fall = clip('fall', 0.95, [[0, READY], [0.14, reel, 'out'], [0.42, sit, 'in'], [0.62, down, 'lin'], [0.95, settle, 'out']], { hold: true, air: true });
  const prop = pose(STAND, {
    hip: [-0.6, -0.66, 0.0], hr: [0, -0.62, 0], sp: [0, 0.1, 0], ch: [0, 0.16, 0], hd: [0, 0.2, 0],
    hL: [-0.92, 0.1, -0.36], eL: [-1, 0.5, -0.6], hR: [-0.9, 0.1, 0.4], eR: [-1, 0.5, 0.6],
    fL: [0.1, 0.2, -0.18], kL: [0.3, 1, -0.2], tL: [1, 0, 0, 0.1], fR: [0.0, 0.14, 0.2], kR: [0.3, 1, 0.2], tR: [1, 0, 0, 0.1],
  });
  const squat = pose(STAND, {
    hip: [-0.16, -0.5, 0.0], hr: [0, 0.62, 0], sp: [0, 0.2, 0], ch: [0, 0.12, 0], hd: [0, -0.5, 0],
    hL: [0.26, 0.42, -0.3], eL: [-0.6, 0.2, -1], hR: [0.26, 0.6, 0.3], eR: [-0.6, 0.2, 1],
    pL: [0.04, -0.17, 0.1, 0.25], kL: [1, 0, -0.35], pR: [-0.06, 0.18, -0.15, 0.3], kR: [1, 0, 0.35],
  });
  const rise = pose(STAND, {
    hip: [-0.04, -0.2, 0.0], hr: [0, 0.34, 0], sp: [0, 0.14, 0], ch: [0, 0.08, 0], hd: [0, -0.3, 0],
    hL: [0.16, 0.86, -0.28], eL: [-1, 0, -0.5], hR: [0.14, 0.9, 0.28], eR: [-1, 0, 0.5],
    pL: [0.02, -0.15, 0.05, 0], pR: [-0.03, 0.15, -0.08, 0],
  });
  K.getUp = clip('getUp', 1.5, [[0, settle], [0.4, prop, 's'], [0.82, squat, 's'], [1.2, rise, 's'], [1.5, STAND, 's']], { air: true });
}

// ---- de las claves a los cuadros
function poseAt(c, t) {
  const ks = c.keys;
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) {
      const a = ks[i - 1], b = ks[i], f = (t - a[0]) / (b[0] - a[0]);
      return lerpPose(a[1], b[1], EASE[b[2] || 's'](f));
    }
  }
  return ks[ks.length - 1][1];
}
// salto: la parábola que sube la cadera y los pies entre t0 y t1
const arcY = (c, t) => { if (!c.arc) return 0; const [t0, t1, H] = c.arc, s = (t - t0) / (t1 - t0); return s <= 0 || s >= 1 ? 0 : 4 * H * s * (1 - s); };
export function solveAt(c, t) {
  let p = poseAt(c, t);
  const y = arcY(c, t);
  if (y > 0) { p = pose(p, {}); p.hip[1] += y; p.fL[1] += y; p.fR[1] += y; }
  return solve(p);
}
function bake(c) {
  const n = Math.round(c.dur * (/^(paso|cubre)/.test(c.name) ? 24 : FPS)) + 1; // (los pasos: una vuelta en 24 cuadros)
  const q = new Float32Array(n * NB * 4), h = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = solveAt(c, (i / (n - 1)) * c.dur);
    for (let j = 0; j < NB; j++) {
      let v = r.q[j];
      if (i > 0) { const o = ((i - 1) * NB + j) * 4; if (q[o] * v[0] + q[o + 1] * v[1] + q[o + 2] * v[2] + q[o + 3] * v[3] < 0) v = [-v[0], -v[1], -v[2], -v[3]]; }
      q.set(v, (i * NB + j) * 4);
    }
    h.set(r.h, i * 3);
  }
  c.n = n; c.q = q; c.h = h;
  return c;
}
// Animaciones listas: { name, dur, n, q, h, loop } más lo que el juego necesita de cada golpe:
// hit (s en que pega), reach (alcance, en largos del modelo), height, dmg (1 suave, 2 fuerte, 3 tumba),
// push, cancel (desde cuándo se puede encadenar el siguiente), skip (por dónde entra si viene encadenado),
// arc y travel (el salto: [desde, hasta, alto o avance])
export const FIGHT = {};
for (const k in K) FIGHT[k] = bake(K[k]);
export const FIGHT_KEYS = K;

// cuadro (con fracción) de una animación en el tiempo t → cuaterniones en outQ (NB·4) y cadera en outH (3)
export function sampleFight(c, t, outQ, outH) {
  let x = (t / c.dur) * (c.n - 1), i0, i1, f;
  if (c.loop) { const m = c.n - 1; x = ((x % m) + m) % m; i0 = Math.floor(x); i1 = i0 + 1; f = x - i0; }
  else { x = Math.max(0, Math.min(c.n - 1, x)); i0 = Math.min(c.n - 2, Math.floor(x)); i1 = i0 + 1; f = x - i0; }
  const q = c.q, a = i0 * NB * 4, b = i1 * NB * 4;
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    const ax = q[a + o], ay = q[a + o + 1], az = q[a + o + 2], aw = q[a + o + 3];
    let bx = q[b + o], by = q[b + o + 1], bz = q[b + o + 2], bw = q[b + o + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    const x2 = ax + (bx - ax) * f, y2 = ay + (by - ay) * f, z2 = az + (bz - az) * f, w2 = aw + (bw - aw) * f;
    const l = Math.hypot(x2, y2, z2, w2) || 1;
    outQ[o] = x2 / l; outQ[o + 1] = y2 / l; outQ[o + 2] = z2 / l; outQ[o + 3] = w2 / l;
  }
  const h = c.h, ha = i0 * 3, hb = i1 * 3;
  for (let k = 0; k < 3; k++) outH[k] = h[ha + k] + (h[hb + k] - h[ha + k]) * f;
}

// Los combos: P puñete, K patada. Cada golpe depende de los anteriores de la cadena (hasta tres).
//   P P P  derecha, izquierda, gancho de derecha        P K K  derecha, patada baja, patada alta
//   P P K  derecha, izquierda, patada alta              P K P  derecha, patada baja, gancho
//   K K K  patada baja, frontal, alta                   K K P  patada baja, frontal, gancho
//   K P P  patada baja, derecha, gancho                 K P K  patada baja, derecha, patada alta
export function comboMove(chain, key) {
  const n = chain.length;
  if (n === 0) return key === 'P' ? 'punchR' : 'kickLow';
  if (n === 1) {
    if (chain === 'P') return key === 'P' ? 'punchL' : 'kickLow';
    return key === 'P' ? 'punchR' : 'kickFront';
  }
  return key === 'P' ? 'hookR' : 'kickHigh';
}
export const FIGHT_BONES = BONES;

// Una capa de pelea sobre la pose normal de alguien (el protagonista o una persona de la multitud): lleva la
// animación en curso, cuánto pesa (entra y sale de a poco) y, al cambiar de golpe, funde desde la pose en que
// estaba para que un golpe salga del anterior sin saltos.
const sm = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
export class FightLayer {
  // over: animaciones propias de quien pelea (el protagonista trae golpes de captura de movimiento), con los
  // mismos nombres y datos de juego que FIGHT; lo que no traiga sale de FIGHT
  constructor(over = null) {
    this.over = over;
    this.c = null; this.t = 0; this.rate = 1; this.w = 0; this.on = false;
    this.b = 0; this.bd = 0.08;
    this.q = new Float32Array(NB * 4); this.h = new Float32Array(3);
    this.sq = new Float32Array(NB * 4); this.sh = new Float32Array(3);
  }
  // from: por dónde entra (s); fade: cuánto tarda en fundir desde la pose anterior
  clip(name) { return (this.over && this.over[name]) || FIGHT[name]; }
  play(name, { from = 0, fade = 0.08, rate = 1 } = {}) {
    const c = typeof name === 'string' ? this.clip(name) : name;
    if (!c) return 0;
    if (this.c && this.w > 0.05) { this.sq.set(this.q); this.sh.set(this.h); this.b = 1; this.bd = Math.max(0.01, fade); } else this.b = 0;
    this.c = c; this.t = from; this.rate = rate; this.on = true;
    return (c.dur - from) / rate;
  }
  stop() { this.on = false; }
  cut() { this.c = null; this.w = 0; this.on = false; this.b = 0; }
  get name() { return this.c ? this.c.name : null; }
  get done() { return !this.c || (!this.c.loop && this.t >= this.c.dur); }
  // avanza y deja la pose en q y h; devuelve cuánto pesa (0 = no hay)
  update(dt) {
    const c = this.c;
    if (!c) return 0;
    this.t += dt * this.rate;
    this.w += ((this.on ? 1 : 0) - this.w) * Math.min(1, dt * (this.on ? 18 : 6.5));
    if (!this.on && this.w < 0.01) { this.cut(); return 0; }
    sampleFight(c, this.t, this.q, this.h);
    if (this.b > 0) {
      this.b = Math.max(0, this.b - dt / this.bd);
      const f = sm(this.b), q = this.q, s = this.sq;
      for (let j = 0; j < NB; j++) {
        const o = j * 4;
        const d = q[o] * s[o] + q[o + 1] * s[o + 1] + q[o + 2] * s[o + 2] + q[o + 3] * s[o + 3] < 0 ? -1 : 1;
        const x = q[o] + (s[o] * d - q[o]) * f, y = q[o + 1] + (s[o + 1] * d - q[o + 1]) * f, z = q[o + 2] + (s[o + 2] * d - q[o + 2]) * f, w = q[o + 3] + (s[o + 3] * d - q[o + 3]) * f;
        const l = Math.hypot(x, y, z, w) || 1;
        q[o] = x / l; q[o + 1] = y / l; q[o + 2] = z / l; q[o + 3] = w / l;
      }
      for (let k = 0; k < 3; k++) this.h[k] += (this.sh[k] - this.h[k]) * f;
    }
    return this.w;
  }
}
// huesos de la cintura para abajo: al caminar en guardia siguen el paso normal
export const LOWER = BONES.map((b) => /^(hips|thigh|shin|foot)/.test(b[0]));
