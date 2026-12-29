// Cómo se para la gente. La captura de estar parado (idle, en heroanim-data.js) es de alguien con las rodillas dobladas (27° y 36°), los pies
// casi juntos y el cuerpo echado hacia adelante: con ella todos se veían a medio sentar. De la persona real queda el vaivén; las piernas se
// arman de nuevo: cada pie quieto en su sitio, debajo de su cadera, y la cadera tan alta como den las piernas. Sin three ni DOM.
// De aquí toman las capturas la multitud, Pelado y su amigo, los peatones en 3D, las Cafivas, JJ y el protagonista, que se para a su manera.
import { HERO_ANIMS as CRUDAS } from './heroanim-data.js';
import { qmul, qconj, qrot, qaxis } from './pisada.js';

const NB = 14, B = { hips: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, armR: 6, foreR: 7 };
const PI = Math.PI, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const norma = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const poco = (q, k) => { const s = q[3] < 0 ? -1 : 1; return norma([q[0] * s * k, q[1] * s * k, q[2] * s * k, 1 + (q[3] * s - 1) * k]); }; // una parte de un giro chico
const resta = (a, b) => a.map((v, i) => v - b[i]), suma = (a, b) => a.map((v, i) => v + b[i]), punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// el giro que lleva los ejes y, z del reposo (perpendiculares) a estos dos
const deEjes = (y0, z0, y1, z1) => { const a = ejes(cruz(y0, z0), y0, z0), b = ejes(cruz(y1, z1), y1, z1); return norma(qmul(b, qconj(a))); };
const ejes = (x, y, z) => {
  const t = x[0] + y[1] + z[2]; let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};

// una pierna: del muslo en S al tobillo en p.T, con el pie girado F y la rodilla hacia donde apunta el giro R. Deja sus tres giros locales en Q
function pata(Q, p, S, R, F) {
  const D = resta(p.T, S), d = Math.min(Math.hypot(...D), (p.l1 + p.l2) * 0.9995), u = uni(D), al = (p.l1 * p.l1 - p.l2 * p.l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, p.l1 * p.l1 - al * al));
  let k = qrot(R, X); const c0 = punto(k, u); k = uni(k.map((v, i) => v - u[i] * c0));
  const K = S.map((v, i) => v + u[i] * al + k[i] * hh), A = S.map((v, i) => v + u[i] * d), y1 = uni(resta(S, K)), y2 = uni(resta(K, A)), z = uni(cruz(k, u.map((v) => -v)));
  const base = (h) => { const y = uni(h.map((v) => -v)), n = punto(Z, y); return [y, uni(Z.map((v, i) => v - y[i] * n))]; }, orto = (y) => { const n = punto(z, y); return uni(z.map((v, i) => v - y[i] * n)); };
  const W1 = deEjes(...base(p.d1), y1, orto(y1)), W2 = deEjes(...base(p.d2), y2, orto(y2));
  Q[p.m] = norma(qmul(qconj(Q[0]), W1)); Q[p.m + 1] = norma(qmul(qconj(W1), W2)); Q[p.m + 2] = norma(qmul(qconj(W2), F));
}

// c: la captura (enteros × 1000) · J: las 14 articulaciones en reposo
// o: ancho, de tobillo al centro (m); pies: cuánto adelanta cada uno [izquierdo, derecho]; punta: cuánto abre cada pie (rad); estira: cuánto
// de la pierna usa (1 = rodilla trabada); vaiven: cuánto queda del balanceo; brazos: lo mismo para los brazos
// (en la captura el izquierdo se abre de golpe); torso: cómo van el tronco y la cabeza, y si se quiere los brazos
export function parar(c, J, o) {
  const at = (f, j) => norma([0, 1, 2, 3].map((k) => c.q[(f * NB + j) * 4 + k] / 1000)), q = [], h = [];
  // lo de siempre de la captura (su promedio), para dejar solo cuánto se mueve
  const media = []; for (let j = 0; j < 8; j++) { const s = [0, 0, 0, 0], a = at(0, j); for (let f = 0; f < c.n; f++) { const b = at(f, j), g = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; for (let k = 0; k < 4; k++) s[k] += b[k] * g; } media[j] = norma(s); }
  // los brazos: cuelgan como en la captura aunque el tronco vaya más derecho, y cada uno casi igual que el otro (más como el derecho)
  const de = o.torso[B.armL] ? null : qmul(qconj(qmul(qmul(o.torso[0], o.torso[1]), o.torso[2])), qmul(qmul(media[0], media[1]), media[2])), recto = media.map((q, j) => (de && (j === B.armL || j === B.armR) ? norma(qmul(de, q)) : q));
  const cuelga = recto.map((q, j) => { if (j < 4) return q; const e = recto[j > 5 ? j - 2 : j + 2], m = [-e[0], -e[1], e[2], e[3]], g = punto(m, q) + m[3] * q[3] < 0 ? -1 : 1, w = j > 5 ? 0.15 : 0.8; return norma(q.map((v, i) => v * (1 - w) + m[i] * g * w)); });
  const hm = [0, 0, 0]; for (let f = 0; f < c.n; f++) for (let k = 0; k < 3; k++) hm[k] += c.h[f * 3 + k] / 1000 / c.n;
  for (let f = 0; f < c.n; f++) {
    const Q = []; for (let j = 0; j < 8; j++) Q[j] = o.torso[j] ? norma(qmul(o.torso[j], poco(qmul(qconj(media[j]), at(f, j)), j > 3 ? o.brazos : o.vaiven))) : norma(qmul(cuelga[j], poco(qmul(qconj(media[j]), at(f, j)), o.brazos)));
    const H = [J[0][0] + (c.h[f * 3] / 1000 - hm[0]) * o.vaiven + (o.cadera || 0), 0, J[0][2] + (c.h[f * 3 + 2] / 1000 - hm[2]) * o.vaiven];
    const pie = [8, 11].map((m, i) => {
      const s = i ? 1 : -1, d1 = resta(J[m + 1], J[m]), d2 = resta(J[m + 2], J[m + 1]), raiz = qrot(Q[0], resta(J[m], J[0]));
      return { m, d1, d2, l1: Math.hypot(...d1), l2: Math.hypot(...d2), raiz, T: [J[0][0] + o.pies[i], J[m + 2][1], s * o.ancho], yaw: qaxis(Y, -s * o.punta) };
    });
    let alto = Infinity; // la cadera: hasta donde llegue la pierna más corta de las dos
    for (const p of pie) { const L = (p.l1 + p.l2) * o.estira; alto = Math.min(alto, p.T[1] + Math.sqrt(L * L - (p.T[0] - H[0] - p.raiz[0]) ** 2 - (p.T[2] - H[2] - p.raiz[2]) ** 2) - p.raiz[1]); }
    H[1] = alto;
    for (const p of pie) {
      pata(Q, p, suma(H, p.raiz), p.yaw, p.yaw);
    }
    for (let j = 0; j < NB; j++) q.push(...Q[j].map((v) => v * 1000));
    for (let k = 0; k < 3; k++) h.push((H[k] - J[0][k]) * 1000);
  }
  return { ...c, q, h };
}

// Andar con los dos pies parejos. En las capturas la persona pisa distinto con cada pierna: corriendo, la punta derecha va hacia afuera y la
// izquierda no; caminando, la derecha va hacia adentro. Cada tobillo sigue yendo adelante, atrás y arriba igual que en la captura (así pisa
// donde pisaba y no resbala); lo que se empareja es hacia dónde apunta el pie, la rodilla y cuánto se abre la pierna, con lo de las dos.
// o: vuelta, si es un paso (la otra pierna hace lo mismo media vuelta después); punta y rodilla: cuánto abren el pie y la rodilla (rad); gira y abre: cuánto queda de lo
// que cambian el giro y el ancho durante el paso; ancho: de tobillo al centro (m)
export function parejo(c, J, o) {
  const at = (f, j) => norma([0, 1, 2, 3].map((k) => c.q[(f * NB + j) * 4 + k] / 1000)), n = c.n, cuadros = [], L = [[], []];
  for (let f = 0; f < n; f++) {
    const Q = []; for (let j = 0; j < NB; j++) Q[j] = at(f, j); cuadros.push(Q);
    [8, 11].forEach((m, i) => {
      const s = i ? 1 : -1, d1 = resta(J[m + 1], J[m]), d2 = resta(J[m + 2], J[m + 1]), raiz = qrot(Q[0], resta(J[m], J[0])), W1 = qmul(Q[0], Q[m]), W2 = qmul(W1, Q[m + 1]), F = qmul(W2, Q[m + 2]);
      const T = suma(suma(raiz, qrot(W1, d1)), qrot(W2, d2)), z = qrot(F, Z), zm = qrot(W1, Z), a = Math.atan2(z[0], z[2]), b = -Math.asin(z[1]);
      const cab = qmul(qconj(qmul(qaxis(Y, a), qaxis(X, b))), F); // F = giro · ladeo · cabeceo
      L[i].push({ m, d1, d2, l1: Math.hypot(...d1), l2: Math.hypot(...d2), raiz, T, cab, pie: -s * a, lad: s * b, rod: -s * Math.atan2(zm[0], zm[2]), z: s * T[2] });
    });
  }
  // de las dos, una: lo de esta pierna y lo de la otra media vuelta después
  const par = (k, i, f) => (L[i][f][k] + L[1 - i][o.vuelta ? (f + n / 2) % n : f][k]) / 2, prom = (k) => { let t = 0; for (let i = 0; i < 2; i++) for (let f = 0; f < n; f++) t += L[i][f][k] / (2 * n); return t; };
  const mp = prom('pie'), mr = prom('rod'), mz = prom('z'), q = [];
  for (let f = 0; f < n; f++) {
    const Q = cuadros[f];
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, p = L[i][f], pie = o.punta + (par('pie', i, f) - mp) * o.gira, rod = o.rodilla + (par('rod', i, f) - mr) * o.gira;
      p.T[2] = s * (o.ancho + (par('z', i, f) - mz) * o.abre);
      pata(Q, p, p.raiz, qaxis(Y, -s * rod), norma(qmul(qmul(qaxis(Y, -s * pie), qaxis(X, s * par('lad', i, f) * o.gira)), p.cab)));
    }
    for (let j = 0; j < NB; j++) q.push(...Q[j].map((v) => v * 1000));
  }
  return { ...c, q };
}

// Bracear. En las capturas la persona lleva los codos muy doblados y siempre detrás, los brazos pegados al cuerpo y las palmas hacia el piso,
// como tocando piano. Aquí el vaivén se arma de nuevo: cada brazo va del hombro, adelante y atrás, en el momento en que lo hacía en la captura
// (al revés que la pierna de su lado), con el codo cerca de los 90° y sin torcer el antebrazo, así la palma mira hacia el cuerpo.
// o, en grados: va: [centro, vaivén] del brazo (+ adelante); codo: [medio, más adelante que atrás, más en las puntas que al pasar]; abre: cuánto
// se separa del cuerpo; cierra: [cuánto, y cuánto más adelante] va la mano hacia el centro; palma: cuánto se gira para que mire al cuerpo
export function bracea(c, o) {
  const G = PI / 180, at = (f, j) => norma([0, 1, 2, 3].map((k) => c.q[(f * NB + j) * 4 + k] / 1000)), n = c.n, tronco = (f) => qmul(qmul(at(f, 0), at(f, 1)), at(f, 2));
  // el momento del vaivén (izquierdo y derecho, media vuelta aparte) y cuánto va inclinado el tronco
  let sx = 0, sy = 0, echado = 0;
  for (let f = 0; f < n; f++) {
    const T = tronco(f), y = qrot(T, Y); echado += Math.atan2(y[0], y[1]) / n;
    [B.armL, B.armR].forEach((j, i) => { const d = qrot(qmul(T, at(f, j)), [0, -1, 0]), v = Math.atan2(d[0], -d[1]) * (i ? -1 : 1), t = 2 * PI * f / n; sx += v * Math.cos(t); sy += v * Math.sin(t); });
  }
  const fi = Math.atan2(sy, sx), q = c.q.slice();
  for (let f = 0; f < n; f++) [B.armL, B.armR].forEach((j, i) => {
    const s = i ? 1 : -1, t = 2 * PI * f / n - fi + i * PI, k = Math.cos(t), kc = Math.cos(t - 0.25); // (el codo va un poco detrás del hombro)
    const brazo = qmul(qmul(qaxis(X, -s * (o.abre + (o.fuera || 0) * Math.max(0, -k)) * G), qaxis(Z, (o.va[0] + o.va[1] * k) * G + echado)), qaxis(Y, s * (o.cierra[0] + o.cierra[1] * k) * G));
    const ante = qmul(qaxis(Z, (o.codo[0] + o.codo[1] * kc + o.codo[2] * Math.cos(2 * t - 0.5)) * G), qaxis(Y, -s * (o.palma || 0) * G));
    for (let m = 0; m < 4; m++) { q[(f * NB + j) * 4 + m] = brazo[m] * 1000; q[(f * NB + j + 1) * 4 + m] = ante[m] * 1000; }
  });
  return { ...c, q };
}
const BRAZOS = {
  walk: { va: [-5, 22], codo: [25, 11, 0], abre: 3, cierra: [8, 4] },
  jog: { va: [-11, 27], codo: [84, 6, 7], abre: 9, fuera: 2, cierra: [9, 5], palma: 28 },
  run: { va: [-10, 41], codo: [85, 8, 9], abre: 10, fuera: 3, cierra: [9, 6], palma: 28 },
};
const andar = (k, o, br = {}) => { const c = parejo(CRUDAS[k], J0, o); return BRAZOS[k] ? bracea(c, { ...BRAZOS[k], ...br }) : c; };

// el esqueleto de la multitud (el de fightanim.js y las capturas)
const J0 = [[0, 0.95, 0], [0, 1.05, 0], [0, 1.27, 0], [0, 1.6, 0], [0, 1.47, -0.245], [0, 1.2, -0.25], [0, 1.47, 0.245], [0, 1.2, 0.25], [0, 0.93, -0.12], [0, 0.52, -0.12], [0, 0.1, -0.12], [0, 0.93, 0.12], [0, 0.52, 0.12], [0, 0.1, 0.12]];
// (el tronco va algo adelante porque quien usa esta captura lo endereza por su cuenta)
const PASO = {
  walk: { vuelta: true, punta: 0.10, rodilla: 0.07, gira: 0.4, ancho: 0.085, abre: 0.7 }, jog: { vuelta: true, punta: 0.08, rodilla: 0.055, gira: 0.4, ancho: 0.10, abre: 0.6 },
  run: { vuelta: true, punta: 0.07, rodilla: 0.05, gira: 0.4, ancho: 0.09, abre: 0.6 }, jump: { punta: 0.12, rodilla: 0.08, gira: 0.4, ancho: 0.12, abre: 1 },
};
export const HERO_ANIMS = { ...CRUDAS, ...Object.fromEntries(Object.entries(PASO).map(([k, o]) => [k, andar(k, o)])), idle: parar(CRUDAS.idle, J0, { ancho: 0.105, pies: [0.02, -0.02], punta: 0.12, estira: 0.9991, vaiven: 0.8, brazos: 0.25, torso: { [B.hips]: qaxis(Z, 0), [B.spine]: qaxis(Z, -0.12), [B.chest]: qaxis(Z, -0.09), [B.head]: qaxis(Z, 0) } }) };
// El protagonista. Las botas de su modelo ya vienen abiertas 13,5°: a lo que abre cada pie se le quita eso, para que se vean igual que las de los demás.
// Parado, a su manera: piernas separadas, pecho arriba y hombros atrás. J: sus articulaciones
const BOTA = 0.236;
const MIO = { walk: {}, jog: { abre: 6, cierra: [17, 5], palma: 22 }, run: { va: [-14, 42], abre: 7, cierra: [17, 6], palma: 22 } }; // (sus brazos ya vienen abiertos 10° en el modelo)
export const pasosHeroe = () => Object.fromEntries(Object.entries(PASO).map(([k, o]) => [k, andar(k, { ...o, punta: o.punta - BOTA }, MIO[k])]));
export const paradaHeroe = (J) => parar(CRUDAS.idle, J, { ancho: 0.215, pies: [0.03, -0.03], punta: 0.36 - BOTA, estira: 0.9985, vaiven: 0.6, brazos: 0.18, torso: TORSO });
const TORSO = { [B.hips]: qaxis(Z, 0.02), [B.spine]: qaxis(Z, 0.02), [B.chest]: qaxis(Z, 0.02), [B.head]: qaxis(Z, 0.05), [B.armL]: qmul(qaxis(X, 0.05), qaxis(Z, -0.06)), [B.foreL]: qaxis(Z, 0.24), [B.armR]: qmul(qaxis(X, -0.05), qaxis(Z, -0.06)), [B.foreR]: qaxis(Z, 0.24) };
