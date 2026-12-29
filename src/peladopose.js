// La pose de Pelado Sambo, sin three ni DOM (así pipeline/smoke-pelado.mjs y los dibujos de prueba la usan en Node).
// La multitud (crowd.js) calcula cada cuadro la pose de siempre: andar, conversar, golpes, caída… Aquí esa misma pose se
// pasa al esqueleto de su modelo 3D: mismos giros de cada hueso, con sus propios largos de brazo y de pierna, y la cadera a
// la altura justa para que las suelas (o la espalda, cuando cae) toquen el piso.
import { qmul, qconj, qrot, qaxis } from './pisada.js';
import { acomoda, cuerpoCubre } from './cubrirse.js';
import { tronco as troncoG, brazos as brazosG, arma, brazosLocales } from './poses.js';

export const HU = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
export const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];
export const NB = 14;
const B = Object.fromEntries(HU.map((k, i) => [k, i]));
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
export const ABRE = 0.15; // los pies de Pelado miran 16° hacia afuera; se cierran a la mitad

const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const norma = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const PUNO = 0.055, TEND = 0.035; // medio puño; y tendido, de canto
const MIRA = 0.24; // rad: lo más que voltea la cabeza sin pelear
// d: { off, suela, pierna, puno, cuerpo: [[hueso, x, y, z]…] } · Q: 14 cuaterniones seguidos · h: lo que se mueve la cadera
// pelea: 0..1, cuánto manda la capa de golpes. Devuelve { q: [[x,y,z,w]…], p: [x,y,z] } (p: la cadera)
// ge, M: el gesto que hace (poses.js) y las medidas de su cuerpo, o null
export function posePelado(d, Q, h, pelea = 0, ge = null, M = null) {
  const q = [];
  for (let j = 0; j < NB; j++) q[j] = norma([Q[j * 4], Q[j * 4 + 1], Q[j * 4 + 2], Q[j * 4 + 3]]);
  // fuera de la pelea, los brazos un poco abiertos: la camisa es más ancha que el cuerpo de la multitud
  const suelto = 1 - pelea;
  if (suelto > 0.01) for (const [a, f, s] of [['armL', 'foreL', -1], ['armR', 'foreR', 1]]) { q[B[a]] = qmul(qaxis(X, -s * 0.13 * suelto), q[B[a]]); q[B[f]] = qmul(q[B[f]], qaxis(Z, 0.1 * suelto)); }
  if (ge) { const f = q.flat(); troncoG(f, ge, M); for (let j = 0; j < NB; j++) q[j] = f.slice(j * 4, j * 4 + 4); }
  // peleando, los puños que van junto a la cara, delante de la suya y no dentro (cubrirse.js)
  if (pelea > 0 && d.nariz) { const f = q.flat(); acomoda(f, d.cubre ??= cuerpoCubre(d.off, d.puno, d.nariz), pelea); for (let j = B.armL; j <= B.foreR; j++) q[j] = f.slice(j * 4, j * 4 + 4); }
  // tendido, la cabeza descansa hacia atrás
  const tronco = qmul(qmul(q[0], q[1]), q[2]), echado = 1 - ss(0.1, 0.55, qrot(tronco, Y)[1]);
  if (echado > 0) q[3] = qmul(q[3], qaxis(Z, 0.34 * echado));
  // de pie, la captura de reposo voltea la cabeza hasta 65° a cada lado; él mira casi al frente y derecho, con un vaivén corto
  const quieto = suelto * (1 - echado) * (ge ? 1 - ge.cab : 1);
  if (quieto > 0.01) {
    const R3 = qmul(tronco, q[3]), f = qrot(R3, X), giro = Math.atan2(f[2], f[0]);
    if (Math.hypot(f[0], f[2]) > 0.2) {
      const g = MIRA * Math.tanh(giro / MIRA), r = qmul(qaxis(Y, giro - g), R3), recta = qaxis(Y, -g), sg = r[0] * recta[0] + r[1] * recta[1] + r[2] * recta[2] + r[3] * recta[3] < 0 ? -1 : 1;
      // y la mitad de lo ladeada y agachada
      const m = norma(r.map((v, k) => v * 0.5 + recta[k] * sg * 0.5)), s0 = R3[0] * m[0] + R3[1] * m[1] + R3[2] * m[2] + R3[3] * m[3] < 0 ? -1 : 1;
      q[3] = norma(qmul(qconj(tronco), norma(R3.map((v, k) => v * (1 - quieto) + m[k] * s0 * quieto))));
    }
  }
  if (ge) { const f = Float64Array.from(q.flat()), Rg = new Float64Array(56), Tg = new Float64Array(42); arma(f, M, Rg, Tg); brazosG(Rg, Tg, ge, M); brazosLocales(Rg, f); for (let j = B.armL; j <= B.foreR; j++) q[j] = [...f.subarray(j * 4, j * 4 + 4)]; }
  // dónde queda cada hueso, con la cadera en el origen
  const R = [], T = [];
  for (let j = 0; j < NB; j++) { const p = PARENT[j]; if (p < 0) { R[j] = q[j]; T[j] = [0, 0, 0]; } else { R[j] = qmul(R[p], q[j]); T[j] = suma(T[p], qrot(R[p], d.off[j])); } }
  // la cadera, a la altura en que lo que quede más abajo (la suela o, cuando cae, la espalda) toca el piso
  let bajo = Infinity;
  for (const s of ['L', 'R']) { const f = B['foot' + s]; for (const v of d.suela) bajo = Math.min(bajo, T[f][1] + qrot(R[f], [v[0], v[1], s === 'L' ? -v[2] : v[2]])[1]); }
  for (const c of d.cuerpo) bajo = Math.min(bajo, T[c[0]][1] + qrot(R[c[0]], [c[1], c[2], c[3]])[1]);
  // y si un puño quedaría bajo el piso (al caer, o al apoyarse para levantarse), el brazo se abre desde el hombro
  if (!ge) for (const [a, f] of [[B.armL, B.foreL], [B.armR, B.foreR]]) {
    const v = suma(qrot(R[a], d.off[f]), qrot(R[f], d.puno)), n = Math.hypot(v[0], v[2]), falta = bajo + PUNO + TEND * echado - T[a][1];
    if (v[1] >= falta || n < 1e-3) continue;
    const l = Math.hypot(n, v[1]), giro = Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, falta / l))) - Math.asin(v[1] / l));
    q[a] = norma(qmul(qmul(qconj(R[PARENT[a]]), qmul(qaxis([-v[2] / n, 0, v[0] / n], giro), R[PARENT[a]])), q[a]));
  }
  return { q, p: [h[0] * d.pierna + d.off[0][0] + (ge ? ge.dx : 0), -bajo, h[2] * d.pierna] };
}

// puntos del contorno, para saber qué toca el piso: de cada hueso, los más salidos en varias direcciones.
// pos: x,y,z de cada vértice · due: su hueso principal · aHueso(j, p): el punto visto desde ese hueso
export function contorno(pos, due, aHueso) {
  const out = [], dir = [];
  for (let a = 0; a < 8; a++) for (const y of [-0.7, 0, 0.7]) dir.push([Math.cos(a * Math.PI / 4), y, Math.sin(a * Math.PI / 4)]);
  dir.push([0, 1, 0], [0, -1, 0]);
  for (let j = 0; j < NB; j++) {
    if (/foot|arm|fore/.test(HU[j])) continue; // los pies ya van con su suela, y los brazos se acomodan aparte
    const mejor = dir.map(() => -Infinity), quien = dir.map(() => -1);
    for (let i = 0; i < due.length; i++) if (due[i] === j) for (let k = 0; k < dir.length; k++) { const v = pos[i * 3] * dir[k][0] + pos[i * 3 + 1] * dir[k][1] + pos[i * 3 + 2] * dir[k][2]; if (v > mejor[k]) { mejor[k] = v; quien[k] = i; } }
    for (const i of new Set(quien)) if (i >= 0) out.push([j, ...aHueso(j, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]])]);
  }
  return out;
}

// El puño: cuánto se mueve cada vértice de las manos al cerrarlas (el modelo las trae abiertas y no tiene huesos en los
// dedos). Los cuatro dedos giran en los nudillos y otra vez en la falange, y el pulgar cruza por delante.
// Devuelve { dp, dn }: lo que se suma a la posición y a la normal con el puño cerrado del todo
// mano: cómo es la mano derecha de cada modelo, en sus medidas. nud y fal: nudillos y falange [altura, lado]; giros: cuánto
// se dobla cada uno; pulgar: { x, lado, alto: dónde empieza, giro, eje: [frente, altura] }; desde: lo que queda más adentro no es mano
export const MANO = { nud: [0.838, 0.311], fal: [0.797, 0.303], giros: [1.32, 1.72], desde: 0.225, pulgar: { x: 0.045, lado: 0.274, alto: 0.7995, giro: -1.05, eje: [0.078, 0.872], pega: 0.004 }, centro: [0.045, 0.85, 0.3] };
export function puno(pos, nor, mano = MANO) {
  const { nud: NUD, fal: FAL, giros: [G1, G2], pulgar: T } = mano;
  const n = pos.length / 3, dp = new Float32Array(n * 3), dn = new Float32Array(n * 3);
  const gx = (v, a, c) => { const s = Math.sin(a), k = Math.cos(a), y = v[1] - c[0], z = v[2] - c[1]; return [v[0], c[0] + y * k - z * s, c[1] + y * s + z * k]; };
  const gz = (v, a, c) => { const s = Math.sin(a), k = Math.cos(a), x = v[0] - c[0], y = v[1] - c[1]; return [c[0] + x * k - y * s, c[1] + x * s + y * k, v[2]]; };
  for (let i = 0; i < n; i++) {
    const lado = pos[i * 3 + 2] < 0 ? -1 : 1, v = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2] * lado];
    if (v[2] < mano.desde || v[1] > 0.9 || v[1] < 0.6) continue;
    let p = v, m = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2] * lado];
    if (v[0] > T.x && v[2] < T.lado && v[1] > T.alto && !(v[2] > T.lado - 0.006 && v[1] < T.alto + 0.0005)) {
      // pulgar: gira hacia los dedos y se pega por fuera
      const w = 1 - ss(T.eje[1] - 0.014, T.eje[1] + 0.016, v[1]);
      if (w <= 0) continue;
      p = gz(v, T.giro * w, T.eje); p[2] -= T.pega * w; p[1] -= 0.004 * w;
      m = gz(m, T.giro * w, [0, 0]);
    } else {
      // dedos: a lo largo de cada uno, primero la falange y luego el nudillo
      const w1 = 1 - ss(NUD[0] - 0.012, NUD[0] + 0.012, v[1] + (v[2] - NUD[1]) * 0.2), e = [FAL[0] - NUD[0], FAL[1] - NUD[1]], l = Math.hypot(...e), t = ((v[1] - FAL[0]) * e[0] + (v[2] - FAL[1]) * e[1]) / l;
      const w2 = ss(-0.012, 0.012, t);
      if (w1 <= 0) continue;
      p = gx(gx(v, G2 * w2, FAL), G1 * w1, NUD);
      m = gx(gx(m, G2 * w2, [0, 0]), G1 * w1, [0, 0]);
    }
    for (let k = 0; k < 3; k++) { const s = k === 2 ? lado : 1; dp[i * 3 + k] = p[k] * s - pos[i * 3 + k]; dn[i * 3 + k] = m[k] * s - nor[i * 3 + k]; }
  }
  return { dp, dn };
}
