// Cómo se paran, avanzan y caen los policías de la UMO en 3D (umo3d.js), sin three ni DOM para poder probarlo en Node. No usan los pasos de la multitud
// (crowd.js): cada parte se resuelve hacia donde tiene que llegar (los pies al piso, la mano izquierda al mango del escudo, la derecha al tolete), con
// los largos del propio modelo. Lo que sale es lo mismo que en peatonpose.js, así que matrices() sirve igual; el escudo, el tolete y el visor van
// después, como tres huesos más. Medidas del cuerpo: 1,86 de alto, mira a +x y su derecha es +z.
import { NB } from './peatonpose.js';

export const EXTRA = { escudo: NB, tolete: NB + 1, visor: NB + 2 }, HUESOS = NB + 3;
// el escudo: ancho y alto, a escala del cuerpo (0,55 × 1,10 m de verdad), y el mango en que va la mano izquierda, visto desde su centro
export const ESCUDO = { an: 0.585, al: 1.17, curva: 0.80, mango: [-0.078, 0, 0.160] };
// el visor gira sobre los dos pernos del casco (x, y) y levantado queda así (rad)
export const VISOR = { x: 0.0067, y: 1.7298, alza: 0.80 };
const TOLETE = { p: [0.03, 1.010, -0.262], q: 0.05 }; // colgado del cinturón, a la izquierda: dónde queda su empuñadura
const [HIPS, SPINE, CHEST, HEAD, ARML, , ARMR, , THIL, , , THIR] = Array.from({ length: NB }, (_, i) => i);
const v3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const uni = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (v) => v * v * (3 - 2 * v);
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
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
// dos huesos desde A hasta C, con el codo o la rodilla hacia donde apunta polo
function dobla(A, C, l1, l2, polo) {
  let u = menos(C, A); const D0 = Math.hypot(...u) || 1, D = lim(D0, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995); u = u.map((v) => v / D0);
  const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), h = l1 * Math.sqrt(Math.max(0, 1 - c * c)), p = uni(v3(polo, u, -dot(polo, u)));
  return { M: v3(v3(A, u, l1 * c), p, h), F: v3(A, u, D) };
}

// las posturas. pies: [adelante, a la derecha, cuánto se abre] · escudo: su centro (visto desde los pies), hacia dónde gira (rad) y cuánto se echa ·
// der / izq: la palma y hacia dónde va el pulgar (la izquierda, si hay escudo, va a su mango o a su borde) · codos: hacia dónde quedan
const SUELTA = { der: [0.05, 0.865, 0.375], izq: [0.05, 0.865, -0.385] }, CODOS = [[-1, -0.2, -0.25], [-1, -0.2, 0.25]];
export const POSTURAS = {
  // firme en la formación, con el tolete al cinto y sin escudo, como en su lámina
  firme: { pies: [[0, -0.15, 0.18], [0, 0.15, 0.18]], ...SUELTA, codos: CODOS, quieta: 0.5 },
  // en descanso, con el escudo parado en el piso y la mano sobre su borde
  descanso: { pies: [[-0.02, -0.19, 0.2], [0, 0.19, 0.24]], escudo: { p: [0.33, 0.592, -0.33], y: 0.10, e: 0.05, borde: true }, der: SUELTA.der, codos: [[-0.5, -0.3, -0.9], [-1, -0.2, 0.25]] },
  // de guardia: el escudo en el brazo, delante del cuerpo
  guardia: { pies: [[0.09, -0.19, 0.12], [-0.08, 0.19, 0.3]], escudo: { p: [0.375, 0.98, -0.19], y: 0.16, e: 0.02 }, der: SUELTA.der, codos: [[-0.1, -0.75, -1], [-1, -0.2, 0.25]] },
  // en el cordón: escudo al frente, visor abajo y tolete en la mano
  alerta: { pies: [[0.17, -0.18, 0.05], [-0.18, 0.20, 0.42]], escudo: { p: [0.42, 1.04, -0.10], y: 0.0, e: 0.07 }, der: [0.17, 1.235, 0.43], pulgar: [-0.22, 0.94, 0.12], codos: [[-0.1, -0.75, -1], [-0.75, -0.75, 0.35]], baja: 0.05, inclina: 0.07, visor: 0, tolete: true },
  // tumbado de espaldas (quien lo pone acuesta el cuerpo entero): el escudo le queda al lado
  caido: { pies: [[0, -0.22, 0.3], [0, 0.25, 0.5]], escudo: { p: [-0.15, 0.72, -0.76], y: 0, e: 0 }, der: [0.0, 1.02, 0.60], izq: [0.0, 1.10, -0.60], codos: [[-0.2, -0.6, -1], [-0.2, -0.6, 1]], suelto: true, quieta: 0.2 },
};

// un número suave que va y viene sin repetirse pronto, entre -1 y 1
const vaiven = (t, k) => Math.sin(t * 0.61 + k * 2.1) * 0.6 + Math.sin(t * 0.37 + k * 5.3) * 0.4;
// hacia dónde mira: se queda un rato en cada lado y luego voltea
function vigila(t, k) {
  const T = 3.6, n = Math.floor(t / T), f = t / T - n, r = (i) => { const s = Math.sin((i + k * 17.13) * 12.9898) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return r(n) + (r(n + 1) - r(n)) * ss(lim((f - 0.72) / 0.28, 0, 1));
}
export const ZANCADA = 0.26; // lo que va cada pie adelante y atrás al avanzar
// cuánto avanza la fase del paso (rad) por metro caminado, para que los pies no resbalen (con la escala del cuerpo)
export const pasoPorMetro = (escala) => Math.PI / (2 * ZANCADA * escala);

// E: cuerpoVacio() · d: esqueleto() · o: { pose, t (s), k (cuál es: cambia su ritmo), anda (0 a 1), fase (rad), mira (rad, hacia su derecha) }
// Devuelve dónde quedan el escudo, el tolete y el visor en su cuerpo: { escudo: { p, q } | null, tolete: { p, q }, visor: { p, q } }
export function posarUmo(E, d, o) {
  const P = POSTURAS[o.pose] || POSTURAS.guardia, O = (j) => [d.off[j * 3], d.off[j * 3 + 1], d.off[j * 3 + 2]], t = o.t || 0, k = o.k || 0, R = new Array(NB), T = new Array(NB);
  const anda = lim(o.anda || 0, 0, 1), fa = o.fase || 0, vivo = P.quieta ?? 1, aire = Math.sin(t * 1.45 + k) * (0.4 + 0.6 * vivo), peso = vaiven(t * 0.55, k) * vivo * (1 - anda);
  // ---------- los pies: apoyado, el pie va hacia atrás con el piso; en el aire vuelve adelante ----------
  const talon = -Math.min(...d.suela.map((s) => s[1])), l1 = Math.hypot(...O(THIR + 1)), l2 = Math.hypot(...O(THIR + 2));
  const pies = P.pies.map(([x, z], i) => {
    const f = (((fa + i * Math.PI) / (2 * Math.PI)) % 1 + 1) % 1, apoya = f < 0.5, u = apoya ? f * 2 : f * 2 - 1, px = apoya ? ZANCADA * (1 - 2 * u) : -ZANCADA * Math.cos(u * Math.PI);
    return { p: [x * (1 - anda) + px * anda, talon + (apoya ? 0 : Math.sin(u * Math.PI) * 0.11) * anda, z], punta: (apoya ? 0 : -Math.sin(u * Math.PI * 2) * 0.35 * (u < 0.5 ? 1 : 0.5)) * anda };
  });
  const caderas = [O(THIL), O(THIR)], cx = 0.010 * peso, cz = 0.018 * peso + 0.02 * anda * Math.sin(fa); let h = Infinity;
  for (let i = 0; i < 2; i++) { const p = pies[i].p, dx = p[0] - cx - caderas[i][0], dz = p[2] - cz - caderas[i][2]; h = Math.min(h, p[1] + Math.sqrt(((l1 + l2) * 0.996) ** 2 - dx * dx - dz * dz) - caderas[i][1]); }
  // andando, la cadera sube un poco al pasar sobre el pie apoyado y baja con el paso abierto
  if (anda > 0) { const dz = Math.abs(P.pies[1][1]) - Math.abs(caderas[1][2]); h = h * (1 - anda) + anda * (talon + Math.sqrt(((l1 + l2) * 0.996) ** 2 - (ZANCADA + 0.015) ** 2 - dz * dz) - caderas[0][1] + 0.038 * Math.sin(fa) ** 2); }
  h -= P.baja ? P.baja * (1 - 0.6 * anda) : 0;
  T[HIPS] = [cx, h, cz]; R[HIPS] = giro(1, 0, 0, -0.02 * peso);
  // ---------- el tronco y la cabeza ----------
  const cuelga = (j, p, q) => { R[j] = mul(R[p], q); T[j] = v3(T[p], rot(R[p], O(j))); }, inc = P.inclina || 0;
  cuelga(SPINE, HIPS, giro(0, 0, 1, -inc * 0.5)); cuelga(CHEST, SPINE, mul(giro(1, 0, 0, 0.02 * peso), giro(0, 0, 1, -inc * 0.5 - 0.02 - 0.007 * aire)));
  const mira = o.mira ?? vigila(t, k) * 0.6 * vivo;
  cuelga(HEAD, CHEST, mul(giro(0, 1, 0, -mira), giro(0, 0, 1, inc * 0.8 + 0.01 - 0.03 * Math.abs(mira))));
  // ---------- las piernas ----------
  for (let i = 0; i < 2; i++) {
    const a = i ? THIR : THIL, s = i ? 1 : -1, A = v3(T[HIPS], rot(R[HIPS], O(a))), g = P.pies[i][2] * s * (1 - 0.7 * anda);
    const polo = [Math.cos(g * 0.8), 0, Math.sin(g * 0.8)], { M, F } = dobla(A, pies[i].p, l1, l2, polo);
    const Z = uni(cruz(polo, [0, 1, 0])), hueso = (D, H) => { const Y = uni(menos(D, H)), z = uni(v3(Z, Y, -dot(Z, Y))); return marco(cruz(Y, z), Y, z); };
    T[a] = A; T[a + 1] = M; T[a + 2] = F; R[a] = hueso(A, M); R[a + 1] = hueso(M, F); R[a + 2] = mul(giro(0, 1, 0, -g), giro(0, 0, 1, pies[i].punta));
  }
  // ---------- el escudo: con el pulso de la respiración y, andando, el del paso ----------
  let escudo = null;
  if (P.escudo) {
    const e = P.escudo, q = mul(giro(0, 1, 0, -e.y), giro(0, 0, 1, e.e + (e.borde ? 0 : 0.008 * aire))), p = [...e.p];
    if (!e.borde && !P.suelto) { p[0] += cx; p[1] += (h - d.J[HIPS * 3 + 1]) * 0.6 + 0.004 * aire - 0.010 * anda * Math.cos(2 * fa); p[2] += cz; }
    escudo = { p, q };
  }
  // ---------- los brazos ----------
  const pl = Math.hypot(...d.palma); let tolete = null;
  for (let i = 0; i < 2; i++) {
    const a = i ? ARMR : ARML, s = i ? 1 : -1, A = v3(T[CHEST], rot(R[CHEST], O(a))), pm = [d.palma[0], d.palma[1], d.palma[2] * s]; let meta, pulgar = [1, 0, 0];
    if (!i && escudo && !P.suelto) {
      const e = P.escudo.borde; meta = v3(escudo.p, rot(escudo.q, e ? [-0.015, ESCUDO.al / 2 + 0.028, 0] : ESCUDO.mango)); pulgar = rot(escudo.q, e ? [0.55, 0, 0.83] : [0, 1, 0]);
    } else { meta = i ? [...P.der] : [...P.izq]; if (!P.suelto) { meta[0] += cx + (P.tolete ? 0 : (i ? 1 : -1) * 0.14 * anda * Math.cos(fa)); meta[1] += (h - d.J[HIPS * 3 + 1]) * 0.8 + 0.004 * aire; meta[2] += cz; } if (i && P.pulgar) pulgar = uni(P.pulgar); }
    const { M, F } = dobla(A, meta, Math.hypot(...O(a + 1)), pl, rot(R[CHEST], P.codos[i]));
    T[a] = A; T[a + 1] = M;
    const Y = uni(menos(A, M)), dd = uni(menos(F, M)), n = uni(cruz(v3(dd, Y, -dot(dd, Y)), Y)); // el plano del codo
    // el antebrazo: la palma en su sitio, y girado sobre sí mismo hasta que el pulgar mira hacia donde debe
    let q = entre(pm, dd); const x = rot(q, [1, 0, 0]), en = (v) => uni(v3(v, dd, -dot(v, dd))), x1 = en(x), x2 = en(pulgar), an = Math.atan2(dot(cruz(x1, x2), dd), dot(x1, x2)); q = mul(giro(...dd, an), q);
    R[a + 1] = q;
    // el brazo se tuerce con él la mitad: así la manga no se estrangula en el codo
    const base = marco(cruz(Y, n), Y, n), z = rot(q, [0, 0, 1]), z1 = uni(v3(z, Y, -dot(z, Y))), tw = Math.atan2(dot(cruz(n, z1), Y), dot(n, z1)); R[a] = mul(giro(...Y, lim(tw, -1.4, 1.4) * 0.45), base);
    if (i && P.tolete) { const eje = uni(pulgar), la = uni(v3([0, 0, -1], eje, dot([0, 0, 1], eje))), Yt = eje.map((v) => -v), Zt = la.map((v) => -v); tolete = { p: F, q: marco(cruz(Yt, Zt), Yt, Zt) }; } // la caña sale por el lado del pulgar
  }
  // al cinto, sigue a la cadera
  if (!tolete) { const J = [d.J[HIPS * 3], d.J[HIPS * 3 + 1], d.J[HIPS * 3 + 2]]; tolete = { p: v3(T[HIPS], rot(R[HIPS], menos(TOLETE.p, J))), q: mul(R[HIPS], giro(1, 0, 0, TOLETE.q)) }; }
  const Jc = [d.J[HEAD * 3], d.J[HEAD * 3 + 1], d.J[HEAD * 3 + 2]], visor = { p: v3(T[HEAD], rot(R[HEAD], menos([VISOR.x, VISOR.y, 0], Jc))), q: mul(R[HEAD], giro(0, 0, 1, o.visor ?? P.visor ?? VISOR.alza)) };
  for (let j = 0; j < NB; j++) { E.R.set(R[j], j * 4); E.T.set(T[j], j * 3); }
  return { escudo, tolete, visor };
}
// pone a la persona en el mundo: pies en (x, y, z), girada a (rad, hacia +z), con escala s; q: giro completo si está inclinada
export function lugar(E, x, y, z, a, s, q = null) { const g = q || giro(0, 1, 0, -a); for (let i = 0; i < 4; i++) E.q0[i] = g[i]; E.p[0] = x; E.p[1] = y; E.p[2] = z; E.s = s; }
// las tres filas de una pieza en el mundo, como un hueso más (F null: no la lleva)
export function matrizPieza(E, F, out, o) {
  if (!F) { for (let i = 0; i < 12; i++) out[o + i] = 0; for (let i = 0; i < 3; i++) out[o + i * 4 + 3] = E.p[i]; return; }
  const q = mul([...E.q0], F.q), p = rot([...E.q0], F.p), X = rot(q, [1, 0, 0]), Y = rot(q, [0, 1, 0]), Z = rot(q, [0, 0, 1]), s = E.s;
  for (let i = 0; i < 3; i++) { out[o + i * 4] = X[i] * s; out[o + i * 4 + 1] = Y[i] * s; out[o + i * 4 + 2] = Z[i] * s; out[o + i * 4 + 3] = E.p[i] + p[i] * s; }
}
