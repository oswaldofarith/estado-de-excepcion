// Cómo se paran y se sientan los militares en 3D (militares3d.js), sin three ni DOM para poder probarlo en Node. De guardia, con el fusil cruzado
// al pecho, el cañón hacia el piso y las dos manos en él; sentados en el balde de una camioneta, con el fusil sobre las piernas y el cañón hacia arriba. Respiran, cambian un poco
// el peso y voltean la cabeza como quien vigila. No usan los pasos de la multitud (crowd.js): cada parte se resuelve hacia donde tiene que llegar (los pies
// al piso, las manos al fusil), con los largos del propio modelo. Lo que sale es lo mismo que en peatonpose.js, así que matrices() sirve igual.
// Medidas del cuerpo: 1,86 de alto, mira a +x y su derecha es +z.
import { NB } from './peatonpose.js';
import { AGARRE } from './fusil.js';

const [HIPS, SPINE, CHEST, HEAD, ARML, , ARMR, , THIL, , , THIR] = Array.from({ length: NB }, (_, i) => i);
const v3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const uni = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (v) => v * v * (3 - 2 * v);
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const rot = (q, v) => { const t = cruz(q, v).map((c) => c * 2), w = cruz(q, t); return [v[0] + q[3] * t[0] + w[0], v[1] + q[3] * t[1] + w[1], v[2] + q[3] * t[2] + w[2]]; };
const giro = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const entre = (a, b) => { a = uni(a); b = uni(b); const c = cruz(a, b), q = [c[0], c[1], c[2], 1 + dot(a, b)], l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
// el giro que lleva los ejes x, y, z a X, Y, Z (unitarios y a escuadra)
const marco = (X, Y, Z) => {
  const t = X[0] + Y[1] + Z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
  return q;
};
// dos huesos (a, a + 1) desde A hasta C, con el codo o la rodilla hacia donde apunta polo. Devuelve dónde quedó la articulación
function dobla(A, C, l1, l2, polo) {
  let u = menos(C, A); const D0 = Math.hypot(...u) || 1, D = lim(D0, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995); u = u.map((v) => v / D0);
  const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), h = l1 * Math.sqrt(Math.max(0, 1 - c * c)), p = uni(v3(polo, u, -dot(polo, u)));
  return { M: v3(v3(A, u, l1 * c), p, h), F: v3(A, u, D) };
}

// las posturas. fusil: dónde va la empuñadura (visto desde el pecho), hacia dónde apunta y hacia dónde queda la mira
export const POSTURAS = {
  guardia: { fusil: { p: [0.265, 0.015, 0.095], b: [0.24, -0.62, -0.75], u: [0.12, 0.76, -0.62] }, pies: [[0.05, -0.19, 0.2], [-0.06, 0.19, 0.24]], codos: [[-0.35, -1, -0.5], [-0.75, -0.8, 0.75]] },
  // en el balde andando: más abierto de piernas y las rodillas algo dobladas
  balde: { fusil: { p: [0.265, 0.015, 0.095], b: [0.24, -0.62, -0.75], u: [0.12, 0.76, -0.62] }, pies: [[0.09, -0.25, 0.25], [-0.09, 0.25, 0.3]], codos: [[-0.35, -1, -0.5], [-0.75, -0.8, 0.75]], baja: 0.035 },
  sentado: { fusil: { p: [0.275, -0.075, 0.13], b: [0.26, 0.52, -0.80], u: [0.05, 0.84, 0.54] }, pies: [[0.47, -0.17, 0.12], [0.43, 0.17, 0.16]], codos: [[-0.3, -1, -0.6], [-0.6, -0.9, 0.7]], asiento: 0.46 },
  // la camioneta de Segura EP (seguraep.js): de pie detrás de la cabina, con el fusil por encima de la baranda; y en una banca angosta, con los pies cerca y la mochila libre
  baranda: { fusil: { p: [0.275, 0.0, 0.12], b: [0.36, 0.46, -0.80], u: [0.05, 0.84, 0.54] }, pies: [[0.05, -0.17, 0.22], [-0.05, 0.17, 0.28]], codos: [[-0.3, -1, -0.6], [-0.6, -0.9, 0.7]], baja: 0.03 },
  banca: { fusil: { p: [0.275, -0.06, 0.13], b: [0.22, 0.62, -0.75], u: [0.05, 0.84, 0.54] }, pies: [[0.37, -0.15, 0.10], [0.33, 0.15, 0.14]], codos: [[-0.3, -1, -0.6], [-0.6, -0.9, 0.7]], asiento: 0.41 },
};

// un número suave que va y viene sin repetirse pronto, entre -1 y 1
const vaiven = (t, k) => Math.sin(t * 0.61 + k * 2.1) * 0.6 + Math.sin(t * 0.37 + k * 5.3) * 0.4;
// hacia dónde mira: se queda un rato en cada lado y luego voltea
function vigila(t, k) {
  const T = 3.4, n = Math.floor(t / T), f = t / T - n, r = (i) => { const s = Math.sin((i + k * 17.13) * 12.9898) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return r(n) + (r(n + 1) - r(n)) * ss(lim((f - 0.72) / 0.28, 0, 1));
}

// E: cuerpoVacio() · d: esqueleto() · o: { pose, t (s), k (cuál es: cambia su ritmo), asiento (m, alto del asiento sobre sus pies) }
// Devuelve el lugar y el giro del fusil en su cuerpo: { p, q }
export function posarMilitar(E, d, o) {
  const P = POSTURAS[o.pose] || POSTURAS.guardia, O = (j) => [d.off[j * 3], d.off[j * 3 + 1], d.off[j * 3 + 2]], t = o.t || 0, k = o.k || 0, R = new Array(NB), T = new Array(NB);
  const aire = Math.sin(t * 1.45 + k), peso = vaiven(t * 0.55, k), sienta = P.asiento !== undefined;
  // ---------- la cadera, a la altura que dan las piernas (o la del asiento) ----------
  const Jh = d.J[HIPS * 3 + 1], l1 = Math.hypot(...O(THIR + 1)), l2 = Math.hypot(...O(THIR + 2)), talon = -Math.min(...d.suela.map((s) => s[1])); // tobillo sobre el piso
  const caderas = [O(THIL), O(THIR)], pies = P.pies.map(([x, z]) => [x, talon, z]);
  let h = Jh;
  if (sienta) h = (o.asiento ?? P.asiento) + 0.135;
  else {
    const cx = 0.012 * peso, cz = 0.02 * peso; h = Infinity;
    for (let i = 0; i < 2; i++) { const dx = pies[i][0] - cx - caderas[i][0], dz = pies[i][2] - cz - caderas[i][2]; h = Math.min(h, talon + Math.sqrt(((l1 + l2) * 0.996) ** 2 - dx * dx - dz * dz) - caderas[i][1]); }
    h -= P.baja || 0;
  }
  T[HIPS] = sienta ? [0, h, 0] : [0.012 * peso, h, 0.02 * peso];
  R[HIPS] = sienta ? giro(0, 0, 1, 0.12) : giro(1, 0, 0, -0.02 * peso);
  // ---------- el tronco ----------
  const cuelga = (j, p, q) => { R[j] = mul(R[p], q); T[j] = v3(T[p], rot(R[p], O(j))); };
  cuelga(SPINE, HIPS, sienta ? giro(0, 0, 1, -0.10) : giro(1, 0, 0, 0.02 * peso)); cuelga(CHEST, SPINE, giro(0, 0, 1, (sienta ? -0.1 : -0.03) - 0.008 * aire));
  const mira = (o.mira ?? vigila(t, k) * 0.75) + 0; // rad, hacia su derecha
  cuelga(HEAD, CHEST, mul(giro(0, 1, 0, -mira), giro(0, 0, 1, (sienta ? 0.08 : 0.02) - 0.03 * Math.abs(mira))));
  // ---------- las piernas ----------
  for (let i = 0; i < 2; i++) {
    const a = i ? THIR : THIL, s = i ? 1 : -1, A = v3(T[HIPS], rot(R[HIPS], O(a))), g = P.pies[i][2] * s, pie = v3(pies[i], [0, 0, 0]);
    const polo = [Math.cos(g * 0.8), sienta ? 0.35 : 0, Math.sin(g * 0.8)], { M, F } = dobla(A, pie, l1, l2, polo);
    const Z = uni(cruz([Math.cos(g * 0.8), 0, Math.sin(g * 0.8)], [0, 1, 0])), hueso = (D, H) => { const Y = uni(menos(D, H)), z = uni(v3(Z, Y, -dot(Z, Y))); return marco(cruz(Y, z), Y, z); };
    T[a] = A; T[a + 1] = M; T[a + 2] = F; R[a] = hueso(A, M); R[a + 1] = hueso(M, F); R[a + 2] = giro(0, 1, 0, -g);
  }
  // ---------- el fusil: sigue al pecho, con el pulso de la respiración ----------
  const f = P.fusil, b0 = uni(f.b), z0 = uni(cruz(b0, f.u)), qf0 = marco(b0, cruz(z0, b0), z0), qf = mul(R[CHEST], mul(giro(0, 0, 1, 0.012 * aire), qf0));
  const pf = v3(T[CHEST], rot(R[CHEST], v3(f.p, [0, 0.004 * aire, 0])));
  // ---------- los brazos: la palma al fusil y el pulgar hacia la mira ----------
  const arriba = rot(qf, [0, 1, 0]), pl = Math.hypot(...d.palma);
  for (let i = 0; i < 2; i++) {
    const a = i ? ARMR : ARML, s = i ? 1 : -1, A = v3(T[CHEST], rot(R[CHEST], O(a))), meta = v3(pf, rot(qf, i ? AGARRE.der : AGARRE.izq)), pm = [d.palma[0], d.palma[1], d.palma[2] * s];
    const { M, F } = dobla(A, meta, Math.hypot(...O(a + 1)), pl, rot(R[CHEST], P.codos[i]));
    T[a] = A; T[a + 1] = M;
    const Y = uni(menos(A, M)), dd = uni(menos(F, M)), n = uni(cruz(v3(dd, Y, -dot(dd, Y)), Y)); // el plano del codo
    // el antebrazo: la palma en su sitio, y girado sobre sí mismo hasta que el pulgar mira hacia arriba del fusil
    let q = entre(pm, dd); const x = rot(q, [1, 0, 0]), en = (v) => uni(v3(v, dd, -dot(v, dd))), x1 = en(x), x2 = en(arriba), an = Math.atan2(dot(cruz(x1, x2), dd), dot(x1, x2)); q = mul(giro(...dd, an), q);
    R[a + 1] = q;
    // el brazo se tuerce con él la mitad: así la manga no se estrangula en el codo
    const base = marco(cruz(Y, n), Y, n), z = rot(q, [0, 0, 1]), z1 = uni(v3(z, Y, -dot(z, Y))), tw = Math.atan2(dot(cruz(n, z1), Y), dot(n, z1)); R[a] = mul(giro(...Y, lim(tw, -1.4, 1.4) * 0.45), base);
  }
  for (let j = 0; j < NB; j++) { E.R.set(R[j], j * 4); E.T.set(T[j], j * 3); }
  return { p: pf, q: qf };
}
// pone a la persona en el mundo: pies en (x, y, z), girada a (rad, hacia +z), con escala s; q: giro completo si va en una camioneta inclinada
export function lugar(E, x, y, z, a, s, q = null) { const g = q || giro(0, 1, 0, -a); for (let i = 0; i < 4; i++) E.q0[i] = g[i]; E.p[0] = x; E.p[1] = y; E.p[2] = z; E.s = s; }
// las tres filas del fusil en el mundo, como un hueso más
export function matrizFusil(E, F, out, o) {
  const q = mul([...E.q0], F.q), p = rot([...E.q0], F.p), X = rot(q, [1, 0, 0]), Y = rot(q, [0, 1, 0]), Z = rot(q, [0, 0, 1]), s = E.s;
  for (let i = 0; i < 3; i++) { out[o + i * 4] = X[i] * s; out[o + i * 4 + 1] = Y[i] * s; out[o + i * 4 + 2] = Z[i] * s; out[o + i * 4 + 3] = E.p[i] + p[i] * s; }
}
