// La gente apoyada en el piso que se ve (sin three.js, para probarlo solo: pipeline/smoke-piso.mjs).
// La vereda se dibuja 17 cm por encima del terreno; quien se pone a la altura del terreno queda hundido.
// Aquí están las tres cuentas que usa crowd.js para que nadie se hunda ni flote:
//  · piernas: cada pie sobre su propio piso (uno en la vereda y otro en la calle), doblando la rodilla
//  · acostar: el cuerpo tendido descansa como una tabla sobre lo que tenga debajo (vereda, bordillo, rampa)
//  · contacto: a qué altura queda lo más bajo del cuerpo cuando está tendido o sentado en el piso
import { qmul, qconj, qrot, qaxis, twoBone } from './pisada.js';

const ss = (v) => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };

// Cómo descansa un cuerpo de largo [s0, s1] (sobre el eje u, que pasa por (cx, cz); m: la mitad de su ancho).
// piso(x, z) da la altura dibujada. Devuelve [y, gx, gz]: la altura del plano en (cx, cz) y cuánto sube por
// metro en x y en z. El plano nunca queda por debajo de lo que toca: apoya en lo más alto a cada lado del centro.
const ANCHO = [-1, 0, 1], N = 9;
const _f = new Float32Array(N * 3), _h = new Float32Array(N), _s = new Float32Array(N);
export function acostar(piso, cx, cz, ux, uz, s0, s1, m, out = [0, 0, 0]) {
  s0 = Math.min(s0, -0.1); s1 = Math.max(s1, 0.1);
  let lado = 0;
  for (let i = 0; i < N; i++) {
    const s = _s[i] = s0 + ((s1 - s0) * i) / (N - 1);
    for (let k = 0; k < 3; k++) _f[i * 3 + k] = piso(cx + ux * s - uz * m * ANCHO[k], cz + uz * s + ux * m * ANCHO[k]);
    lado += (_f[i * 3 + 2] - _f[i * 3]) / (2 * m) / N;
  }
  lado = Math.max(-0.4, Math.min(0.4, lado)); // de lado se recuesta hasta unos 20°
  // recostado, a medias o plano: como quede más abajo (atravesado en un bordillo, recostarse lo levantaría)
  let y = Infinity, a = 0, l = 0;
  for (let c = lado ? 2 : 0; c >= 0; c--) {
    const lc = (lado * c) / 2;
    for (let i = 0; i < N; i++) _h[i] = Math.max(_f[i * 3] + lc * m, _f[i * 3 + 1], _f[i * 3 + 2] - lc * m);
    // a lo largo: la cuerda más alta sobre el centro entre un apoyo de cada lado
    let yc = -Infinity, ac = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      if (_s[i] > 0 || _s[j] < 0) continue;
      const d = _s[j] - _s[i], p = d > 1e-6 ? (_h[j] - _h[i]) / d : 0, v = d > 1e-6 ? _h[i] - p * _s[i] : _h[i];
      if (v > yc + 1e-6 || (v > yc - 1e-6 && Math.abs(p) < Math.abs(ac))) { yc = v; ac = p; }
    }
    ac = Math.max(-0.6, Math.min(0.6, ac));
    for (let i = 0; i < N; i++) yc = Math.max(yc, _h[i] - ac * _s[i]);
    if (yc < y - 0.004) { y = yc; a = ac; l = lc; }
  }
  out[0] = y; out[1] = a * ux - l * uz; out[2] = a * uz + l * ux;
  return out;
}

// el giro que lleva «hacia arriba» a la perpendicular de un piso que sube gx y gz por metro
export function inclinar(gx, gz) {
  const l = Math.hypot(gx, 1, gz), w = Math.sqrt((1 + 1 / l) / 2), k = 1 / (2 * w * l);
  return [-gz * k, 0, gx * k, w];
}

// Q: los cuaterniones locales de la pose, seguidos · O: dónde nace cada hueso en su padre · P: el padre de cada uno
const de = (Q, j) => [Q[j * 4], Q[j * 4 + 1], Q[j * 4 + 2], Q[j * 4 + 3]];
const pon = (Q, j, q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; for (let k = 0; k < 4; k++) Q[j * 4 + k] = q[k] / l; };
const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// sube (o baja) el tobillo de una pierna dy, doblando la rodilla; el pie queda con la misma inclinación
export function pierna(Q, O, H0, muslo, canilla, pie, dy) {
  const Qh = de(Q, 0), Gt = qmul(Qh, de(Q, muslo)), Gs = qmul(Gt, de(Q, canilla)), Gf = qmul(Gs, de(Q, pie));
  const H = suma(H0, qrot(Qh, O[muslo])), K = suma(H, qrot(Gt, O[canilla])), A = suma(K, qrot(Gs, O[pie]));
  const r = twoBone(H, K, A, [A[0], A[1] + dy, A[2]], qrot(Gt, [0, 0, 1]));
  const t = qmul(r.t, Gt), s = qmul(r.s, Gs);
  pon(Q, muslo, qmul(qconj(Qh), t)); pon(Q, canilla, qmul(qconj(t), s)); pon(Q, pie, qmul(qconj(s), Gf));
}

// cuánto manda el piso sobre un pie que está a esa altura (una patada alta no se entera del bordillo)
export const pisando = (alto) => 1 - ss((alto - 0.3) / 0.3);

// Puntos del contorno de cada hueso (los más salidos en varias direcciones), para saber qué toca el piso.
// pos: x, y, z de cada vértice de pie · due(i): su hueso · reposo: dónde está cada hueso de pie · brazos: los que no cuentan
export function contorno(pos, due, reposo, brazos) {
  const dir = [[0, 1, 0], [0, -1, 0]], out = [];
  for (let a = 0; a < 8; a++) for (const y of [-0.8, 0, 0.8]) dir.push([Math.cos((a * Math.PI) / 4), y, Math.sin((a * Math.PI) / 4)]);
  for (let j = 0; j < reposo.length; j++) {
    if (brazos.has(j)) continue;
    const mejor = dir.map(() => -Infinity), quien = dir.map(() => -1);
    for (let i = 0; i < pos.length / 3; i++) if (due(i) === j) for (let k = 0; k < dir.length; k++) {
      const v = pos[i * 3] * dir[k][0] + pos[i * 3 + 1] * dir[k][1] + pos[i * 3 + 2] * dir[k][2];
      if (v > mejor[k]) { mejor[k] = v; quien[k] = i; }
    }
    for (const i of new Set(quien)) if (i >= 0) out.push([j, pos[i * 3] - reposo[j][0], pos[i * 3 + 1] - reposo[j][1], pos[i * 3 + 2] - reposo[j][2]]);
  }
  return out;
}

// Tendido o sentado en el piso: devuelve cuánto queda lo más bajo del cuerpo respecto a su origen, y abre los brazos
// desde el hombro si una mano quedaría bajo el piso. q0: la caída del cuerpo entero · H0: dónde está la cadera ·
// manos: [brazo, antebrazo, [x, y, z] de la mano vista desde el antebrazo] · pies: si se da ([izquierdo, derecho]), no
// cuentan (sentado, manda la cadera) y ahí se anota cuánto les falta subir para no quedar bajo el piso
export function contacto(Q, O, P, H0, q0, puntos, manos, huesoPie = [], pies = null, gordo = 0.045) {
  const R = [], T = [];
  for (let j = 0; j < P.length; j++) {
    const p = P[j];
    if (p < 0) { R[j] = qmul(q0, de(Q, j)); T[j] = qrot(q0, H0); } else { R[j] = qmul(R[p], de(Q, j)); T[j] = suma(T[p], qrot(R[p], O[j])); }
  }
  let bajo = Infinity;
  if (pies) pies[0] = pies[1] = Infinity;
  for (const c of puntos) {
    const y = T[c[0]][1] + qrot(R[c[0]], [c[1], c[2], c[3]])[1], k = pies ? huesoPie.indexOf(c[0]) : -1;
    if (k >= 0) { if (y < pies[k]) pies[k] = y; } else if (y < bajo) bajo = y;
  }
  if (pies) for (let k = 0; k < 2; k++) pies[k] = Math.max(0, bajo - pies[k]);
  for (const [a, f, mano] of manos) {
    // primero el codo y luego la mano
    for (const hasta of [O[f], null]) {
      const v = hasta ? qrot(R[a], hasta) : suma(qrot(R[a], O[f]), qrot(R[f], mano));
      const n = Math.hypot(v[0], v[2]), falta = bajo + gordo - T[a][1];
      if (v[1] >= falta || n < 1e-3) continue;
      const l = Math.hypot(n, v[1]), c = (x) => Math.asin(x < -1 ? -1 : x > 1 ? 1 : x);
      const g = qaxis([-v[2] / n, 0, v[0] / n], Math.min(1.5, c(falta / l) - c(v[1] / l)));
      R[a] = qmul(g, R[a]); R[f] = qmul(g, R[f]);
      pon(Q, a, qmul(qconj(R[P[a]]), R[a]));
    }
  }
  return bajo;
}
