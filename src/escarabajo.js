// El VW Escarabajo mientras se baja su modelo detallado y en los parqueos vistos de lejos. La carrocería de los demás carros
// (carbody.js) tiene capó, cabina y maletero en escalón, y así se vería como un sedán: este es una sola curva de punta a
// punta, con sus cuatro guardafangos sueltos, los estribos y los parachoques de tubo. Medidas de la lámina: 4,07 × 1,54 × 1,50 m.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

const VIDRIO = '#1c2833', VIDRIO_A = '#30475a', NEGRO = '#17181a', CROMO = '#b4b9be', LLANTA = '#131313', BANDA = '#e9e7e0', PLACA = '#e7e6df', FARO = '#e4eaee';
export const EJES = { del: 1.2, atr: -1.2, r: 0.32, z: 0.655 };
// la silueta de costado: de la tapa del motor al parachoques de adelante
const LOMO = [[-1.86, 0.46], [-1.82, 0.62], [-1.7, 0.83], [-1.5, 1.02], [-1.22, 1.2], [-0.9, 1.35], [-0.5, 1.46], [-0.1, 1.5], [0.2, 1.48], [0.42, 1.42], [0.6, 1.22], [0.79, 1.0],
  [1.0, 0.97], [1.25, 0.9], [1.46, 0.79], [1.62, 0.64], [1.7, 0.46]];
// medio ancho del casco, sin los guardafangos
const ANCHO = [[-1.86, 0.3], [-1.7, 0.42], [-1.4, 0.53], [-1, 0.6], [-0.4, 0.635], [0.4, 0.63], [0.8, 0.57], [1.2, 0.46], [1.5, 0.34], [1.7, 0.2]];
const en = (T, x) => {
  if (x <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + ((x - a) / (b - a)) * (q - p); }
  return T[T.length - 1][1];
};
const CINT = 0.95; // la cintura: de ahí para arriba van los vidrios

// una malla de N × K puntos con normales suaves; col(i, k) es el color de cada cuadro
function malla(b, P, col) {
  const n = P.length, k = P[0].length, u = new THREE.Vector3(), v = new THREE.Vector3(), N = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const a = P[Math.max(0, i - 1)][j], c = P[Math.min(n - 1, i + 1)][j], d = P[i][Math.max(0, j - 1)], e = P[i][Math.min(k - 1, j + 1)];
    u.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); v.set(e[0] - d[0], e[1] - d[1], e[2] - d[2]);
    const w = new THREE.Vector3().crossVectors(u, v);
    N.push(w.lengthSq() > 1e-12 ? w.normalize() : w.set(0, 1, 0));
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < k; j++) {
    const c = new THREE.Color(col(i, j)), q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, d]) => { const p = P[a][d], m = N[a * k + d]; return b.vert(p[0], p[1], p[2], m.x, m.y, m.z, c); });
    b.tri(q[0], q[2], q[1]); b.tri(q[0], q[3], q[2]);
  }
}

export function escarabajo(pintura, lejos) {
  const b = new Builder();
  // casco y cabina, de un costado al otro pasando por arriba
  const xs = lejos ? [-1.86, -1.7, -1.4, -0.95, -0.3, 0.36, 0.79, 1.25, 1.55, 1.7]
    : [-1.86, -1.82, -1.7, -1.5, -1.3, -1.12, -0.95, -0.72, -0.62, -0.3, 0, 0.2, 0.34, 0.42, 0.6, 0.79, 1.0, 1.25, 1.46, 1.62, 1.7];
  const arcos = lejos ? [0, 0.75, 1.2, Math.PI / 2] : [0, 0.3, 0.6, 0.85, 1.15, Math.PI / 2];
  const P = xs.map((x) => {
    const w = en(ANCHO, x), y = en(LOMO, x), c = Math.min(CINT, y - 0.14), lado = [[w * 0.96, Math.min(0.3, c - 0.05)], [w, (0.3 + c) / 2 + 0.04]];
    // arriba de la cintura se cierra como un huevo
    for (const a of arcos) lado.push([w * Math.cos(a) ** 0.72, c + (y - c) * Math.sin(a) ** (y > 1.1 ? 0.9 : 1)]);
    lado[lado.length - 1][0] = 0;
    return [...lado.map(([z, h]) => [x, h, z]), ...lado.slice(0, -1).reverse().map(([z, h]) => [x, h, -z])];
  });
  const K = P[0].length - 1;
  malla(b, P, (i, k) => {
    const x = (xs[i] + xs[i + 1]) / 2, j = Math.min(k, K - 1 - k) - 2, a = j >= 0 ? arcos[j] : -1; // j: a qué altura de la curva va
    if (x > 0.36 && x < 0.79) return j >= (lejos ? 0 : 1) ? VIDRIO_A : pintura; // parabrisas
    if (j >= 0 && a < 0.7 && a >= (lejos ? 0 : 0.2) && x > -1.0 && x < 0.36) return !lejos && x < -0.62 && x > -0.72 ? pintura : VIDRIO; // ventanas
    if (!lejos && x < -1.12 && x > -1.5 && a > 1) return VIDRIO_A; // la luneta, chica
    return pintura;
  });
  // piso, y las puntas cerradas
  const tapa = new THREE.PlaneGeometry(1, 1);
  if (!lejos) b.addGeometry(PRIM.box, M(-0.05, 0.27, 0, 3.3, 0.08, 1.0), NEGRO);
  for (const [x, d] of [[1.7, 0.4], [-1.86, 0.6]]) b.addGeometry(tapa, M(x, 0.38, 0, d, 0.16, 1, Math.sign(x) * Math.PI / 2), pintura);
  const dos = (f) => { f(1); f(-1); }, R = EJES.r, disco = new THREE.CircleGeometry(1, lejos ? 8 : 12);
  // guardafangos: medio huevo sobre cada rueda
  const huevo = new THREE.SphereGeometry(0.5, lejos ? 6 : 12, lejos ? 3 : 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
  dos((s) => {
    b.addGeometry(huevo, M(1.22, 0.36, s * 0.54, 1.06, 0.72, 0.4), pintura);
    b.addGeometry(huevo, M(-1.24, 0.36, s * 0.545, 1.08, 0.76, 0.4), pintura);
    if (!lejos) b.addGeometry(PRIM.box, M(0, 0.3, s * 0.68, 1.5, 0.05, 0.16), NEGRO); // estribo
    if (!lejos) b.addGeometry(PRIM.cyl12, M(1.58, 0.66, s * 0.545, 0.2, 0.12, 0.2, 0, 0, Math.PI / 2), CROMO); // aro del faro
    else b.addGeometry(disco, M(1.64, 0.66, s * 0.545, 0.1, 0.1, 1, Math.PI / 2), FARO);
  });
  if (lejos) b.addGeometry(PRIM.box, M(0, 0.3, 0, 1.5, 0.05, 1.5), NEGRO); // los dos estribos, de una sola pieza
  huevo.dispose();
  // parachoques de tubo
  for (const x of [2.0, -2.0]) {
    b.addGeometry(PRIM.box, M(x, 0.42, 0, 0.06, 0.08, 1.3), CROMO);
    if (lejos) continue;
    b.addGeometry(PRIM.box, M(x, 0.55, 0, 0.04, 0.035, 0.96), CROMO);
    dos((s) => { b.addGeometry(PRIM.box, M(x, 0.48, s * 0.42, 0.07, 0.2, 0.05), CROMO); b.addGeometry(PRIM.box, M(x * 0.93, 0.42, s * 0.62, 0.26, 0.07, 0.05), CROMO); });
  }
  b.addGeometry(tapa, M(-1.865, 0.66, 0, 0.36, 0.13, 1, -Math.PI / 2), PLACA);
  if (!lejos) {
    b.addGeometry(PRIM.box, M(2.04, 0.44, 0, 0.02, 0.12, 0.36), PLACA);
    dos((s) => b.addGeometry(PRIM.cyl8, M(-1.95, 0.3, s * 0.24, 0.05, 0.2, 0.05, 0, 0, Math.PI / 2), CROMO)); // los dos escapes
    dos((s) => { // la junta de la puerta y la manija
      for (const x of [0.6, -0.42]) b.addGeometry(PRIM.box, M(x, 0.66, s * (en(ANCHO, x) - 0.004), 0.014, 0.56, 0.02), NEGRO);
      b.addGeometry(PRIM.box, M(-0.28, 0.86, s * 0.645, 0.14, 0.03, 0.03), CROMO);
    });
  }
  // ruedas: angostas y altas, con su banda blanca y el tapacubo
  const aro = new THREE.CylinderGeometry(0.5, 0.5, 1, lejos ? 8 : 12, 1, true);
  for (const x of [EJES.del, EJES.atr]) dos((s) => {
    const cara = (z, k, c) => b.addGeometry(disco, M(x, R, s * z, R * k, R * k, 1, s > 0 ? 0 : Math.PI), c);
    b.addGeometry(aro, M(x, R, s * EJES.z, R * 2, 0.16, R * 2, 0, Math.PI / 2), LLANTA);
    cara(0.735, 1, LLANTA); cara(0.745, 0.8, BANDA); cara(0.755, 0.6, pintura); if (!lejos) cara(0.765, 0.34, CROMO);
  });
  for (const q of [disco, aro, tapa]) q.dispose();
  return b;
}

export function lucesEscarabajo() {
  const f = new Builder(), t = new Builder();
  for (const s of [1, -1]) {
    f.addGeometry(PRIM.cyl16, M(1.635, 0.66, s * 0.545, 0.165, 0.04, 0.165, 0, 0, Math.PI / 2), '#ffffff');
    t.addGeometry(PRIM.cyl12, M(-1.72, 0.62, s * 0.57, 0.17, 0.05, 0.11, 0, 0, Math.PI / 2), '#ffffff');
  }
  return { f: f.build(), b: t.build() };
}
