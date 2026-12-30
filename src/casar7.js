// La casa esquinera de Sauces 9, manzana R7 villa 1 (la de la foto que mandó Oswaldo), en la esquina de la
// Peatonal 3A NE con la peatonal que baja hacia la UPC de Sauces 9 (el punto de partida, a unos 47 m):
// - el cerramiento crema de 2,6 m con pilastras café, las ventanas angostas en arco con su moldura blanca y su reja,
//   y el techito de teja roja que cubre el portal por los dos lados de la esquina;
// - el portón gris de paneles del garaje, entre dos pilastras más altas, con su dintel y su alero de teja;
// - detrás, la casa de dos pisos en crema con techo de zinc a dos aguas (el frontón mira a la peatonal del garaje),
//   las rejas blancas de diseño en las ventanas de arriba y las pilastras café de la fachada;
// - a la derecha, el cuerpo de la puerta de madera del segundo piso con su marquesina de metal;
// - el poste de luz de cemento en la esquina de enfrente.
// La casa genérica que pone pipeline/sauces9.mjs en ese solar se quita (world.exclusions) y esta se arma al
// acercarse, como los demás lugares de north.js. ?en=casasauces9 empieza en la esquina de enfrente, mirándola.
// Lo aproximado: el largo del lado de la Peatonal 3A (el solar del mapa tiene 6,1 m) y lo que no se ve en la foto.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { face } from './celestemuros.js';

// el marco del solar: A es la esquina de la casa que da a las dos peatonales; s va por la Peatonal 3A (hacia la
// casa vecina), t por la peatonal del garaje (hacia el fondo, rumbo a la UPC). El eje de la Peatonal 3A queda en
// t = -3,3 y el de la otra peatonal en s = -2,7 (las dos de 3 m).
const A = [-1301.3, -6907.6], E1 = [0.63857, 0.76956], E2 = [-E1[1], E1[0]];
export const CASA_R7 = { A, E1, E2 };
const X = (s, t) => A[0] + E1[0] * s + E2[0] * t, Z = (s, t) => A[1] + E1[1] * s + E2[1] * t;
// el ropero (vestuario.js): la marca delante del portón gris, en la peatonal del garaje
export const ROPERO = { x: X(-2.3, 4.75), z: Z(-2.3, 4.75), r: 2.4 };
const ANG = Math.atan2(E1[1], E1[0]);

const CREMA = '#e8dccd', CREMA2 = '#efe6d9', BASE = '#d3c6b5', PILA = '#a38b79', BLANCO = '#f6f4ef';
const TEJA = '#c9786a', TEJA2 = '#b3665a', TEJA3 = '#d88f80', VIDRIO = '#3a3632', REJAW = '#f2f0ea';
const PORTON = '#64686d', PORTON2 = '#80848a', CASA = '#e6d9c8', ZINC = '#c4c6c5', ZINC2 = '#b4b6b5', MADERA = '#9b5a2a';
const CERRAMIENTO_S = -1.0, CERRAMIENTO_T = -1.6, H_MURO = 2.6;

export function casaR7(north, h) {
  const w = north.world, lm = north.lm;
  // la casa genérica del solar (su centro) y el patio con reja que el pipeline le pone por delante
  w.exclusions.push({ x: X(3.05, 5.8), z: Z(3.05, 5.8), r: 3 });
  w.exclusions.push({ x: X(3.05, 0), z: Z(3.05, 0), r: 1.2 });
  // paredes: el cerramiento por los dos lados, el muro del fondo del portal, la casa y el poste
  const rect = (s0, s1, t0, t1) => h.ccw([X(s0, t0), Z(s0, t0), X(s1, t0), Z(s1, t0), X(s1, t1), Z(s1, t1), X(s0, t1), Z(s0, t1)]);
  north.solid(rect(CERRAMIENTO_S, CERRAMIENTO_S + 0.2, CERRAMIENTO_T, 11.6));
  north.solid(rect(CERRAMIENTO_S, 6.1, CERRAMIENTO_T, CERRAMIENTO_T + 0.2));
  north.solid(rect(CERRAMIENTO_S, 1.0, 11.4, 11.6));
  north.solid(rect(1.0, 6.1, 0.6, 11.6));
  north.solid(rect(POSTE[0] - 0.2, POSTE[0] + 0.2, POSTE[1] - 0.2, POSTE[1] + 0.2));
  north.site('casa-r7-sauces9', X(2.5, 5), Z(2.5, 5), 40, () => build(north));
  // ?en=casasauces9: en la esquina de enfrente, entre las casas del otro lado de la Peatonal 3A (main.js suma 25 m)
  lm.pos.casasauces9 = [X(-4.2, -6.4) - 25, Z(-4.2, -6.4) - 25];
  // ?en=ropero: a unos pasos de la marca para cambiarse de ropa
  lm.pos.ropero = [X(-2.5, -0.5) - 25, Z(-2.5, -0.5) - 25];
}
// el poste de luz de la esquina de enfrente (en el pedazo de grama entre las casas)
const POSTE = [-4.3, -5.9];

function build(north) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder();
  const low = !!north.lowSpec || (north.world.facadeQ ?? 1) < 1;
  // el piso: lo más bajo de las esquinas del solar (los muros bajan medio metro por si el terreno se inclina)
  let y = Infinity;
  for (const [s, t] of [[-1, -1.6], [6.1, -1.6], [6.1, 11.6], [-1, 11.6]]) y = Math.min(y, heightAt(X(s, t), Z(s, t)));
  const P = (s, t, yy) => [X(s, t), y + yy, Z(s, t)];
  // caja en el marco (s, t), de y0 a y1 sobre el piso
  const box = (s0, s1, t0, t1, y0, y1, col) => {
    if (s1 < s0) [s0, s1] = [s1, s0];
    if (t1 < t0) [t0, t1] = [t1, t0];
    b.addGeometry(PRIM.box, M(X((s0 + s1) / 2, (t0 + t1) / 2), y + (y0 + y1) / 2, Z((s0 + s1) / 2, (t0 + t1) / 2), s1 - s0, y1 - y0, t1 - t0, -ANG), col);
  };
  // caja girada (rx: en el plano de la fachada que mira a -s; rz: en el plano vertical a lo largo de s)
  const boxR = (s, t, yy, ls, hh, lt, rx, rz, col) => b.addGeometry(PRIM.box, M(X(s, t), y + yy, Z(s, t), ls, hh, lt, -ANG, rx, rz), col);

  // las dos paredes del cerramiento como marcos (a: a lo largo de la pared, d: hacia afuera)
  // derecha (la del garaje): mira a -s, en s = -1; izquierda (la de la Peatonal 3A): mira a -t, en t = -1,6
  const walls = {
    der: { at: (a, d) => [CERRAMIENTO_S - d, a] },
    izq: { at: (a, d) => [a, CERRAMIENTO_T - d] },
  };
  const wbox = (W, a0, a1, d0, d1, y0, y1, col) => { const [s0, t0] = W.at(a0, d0), [s1, t1] = W.at(a1, d1); box(s0, s1, t0, t1, y0, y1, col); };
  const wP = (W, a, d, yy) => { const [s, t] = W.at(a, d); return P(s, t, yy); };
  // ventana angosta en arco: moldura blanca gruesa, el fondo oscuro y tres barrotes
  const arco = (W, a, y0 = 0.62, y1 = 1.95, r = 0.22) => {
    const n = low ? 5 : 9, yc = y1;
    const arc = (rr, d) => { const p = []; for (let k = 0; k <= n; k++) { const th = Math.PI - (k / n) * Math.PI; p.push(wP(W, a + Math.cos(th) * rr, d, yc + Math.sin(th) * rr)); } return p; };
    // el fondo: rectángulo más medio círculo (convexo)
    face(b, [wP(W, a - r, 0.01, y0), wP(W, a + r, 0.01, y0), ...arc(r, 0.01).reverse()], VIDRIO);
    // la moldura: los dos lados, el alféizar y el arco
    const m = 0.11, d = 0.06;
    wbox(W, a - r - m, a - r, -0.02, d, y0 - m, yc, BLANCO);
    wbox(W, a + r, a + r + m, -0.02, d, y0 - m, yc, BLANCO);
    wbox(W, a - r - m - 0.03, a + r + m + 0.03, -0.02, d + 0.03, y0 - m - 0.06, y0, BLANCO);
    const ai = arc(r, d), ao = arc(r + m, d);
    for (let k = 0; k < n; k++) face(b, [ai[k], ai[k + 1], ao[k + 1], ao[k]], BLANCO);
    if (!low) {
      const ai2 = arc(r, -0.02), ao2 = arc(r + m, -0.02);
      for (let k = 0; k < n; k++) { face(b, [ai[k], ai[k + 1], ai2[k + 1], ai2[k]], '#e4e1da'); face(b, [ao[k], ao[k + 1], ao2[k + 1], ao2[k]], '#e4e1da'); }
      for (const f of [-0.5, 0, 0.5]) wbox(W, a + f * r - 0.012, a + f * r + 0.012, 0.01, 0.035, y0, yc + Math.sqrt(1 - f * f) * r - 0.02, '#d9d4c9');
      wbox(W, a - r, a + r, 0.01, 0.035, y0 + 0.65, y0 + 0.68, '#d9d4c9');
    }
  };
  // pilastra café
  const pilastra = (W, a0, a1, y1 = H_MURO + 0.15) => wbox(W, a0, a1, -0.24, 0.09, -0.5, y1, PILA);
  // un tramo de muro: crema, con el zócalo un poco más oscuro y la moldura de arriba
  const muro = (W, a0, a1, y1 = H_MURO) => {
    wbox(W, a0, a1, -0.2, 0, -0.5, y1, CREMA);
    wbox(W, a0, a1, -0.2, 0.012, -0.5, 0.22, BASE);
    wbox(W, a0, a1, -0.24, 0.07, y1 - 0.16, y1 + 0.02, CREMA2);
  };
  // techo de teja inclinado (un cuadrilátero plano: p0→p1 el alero, p2→p3 arriba) con sus canales
  const teja = (q) => {
    face(b, q, TEJA);
    if (low) return;
    const [p0, p1, p2, p3] = q, L = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const lerp = (u, v, k) => u.map((c, i) => c + (v[i] - c) * k);
    const up = (p) => [p[0], p[1] + 0.035, p[2]];
    // canales a lo largo de la caída, de a 0,24 m en el alero (arriba se juntan si el lado es más corto)
    const n = Math.floor(L / 0.24);
    for (let k = 0; k < n; k += 2) {
      const k0 = k / n, k1 = (k + 1) / n;
      const a0 = lerp(p0, p1, k0), a1 = lerp(p0, p1, k1), b0 = lerp(p3, p2, k0), b1 = lerp(p3, p2, k1);
      face(b, [up(a0), up(a1), up(b1), up(b0)], TEJA3);
    }
    // las hiladas (cada 0,4 m de la caída) y el borde del alero
    for (let k = 0.15; k < 1; k += 0.22) face(b, [up(lerp(p0, p3, k)), up(lerp(p1, p2, k)), lerp(p1, p2, k + 0.03), lerp(p0, p3, k + 0.03)], TEJA2);
  };
  // el borde del alero: la fila de tejas que se ve desde la calle (una franja gruesa con las bocas de las tejas)
  const alero = (p0, p1, p2, p3) => {
    const dn = (p, d) => [p[0], p[1] - d, p[2]];
    face(b, [p0, p1, dn(p1, 0.2), dn(p0, 0.2)], TEJA2);
    if (low) return;
    let ox = (p0[0] + p1[0] - p2[0] - p3[0]) / 2, oz = (p0[2] + p1[2] - p2[2] - p3[2]) / 2;
    const ol = Math.hypot(ox, oz) || 1; ox = (ox / ol) * 0.025; oz = (oz / ol) * 0.025;
    const L = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), n = Math.floor(L / 0.24);
    for (let k = 0; k < n; k += 2) {
      const a = p0.map((c, i) => c + (p1[i] - c) * (k / n)), c2 = p0.map((c, i) => c + (p1[i] - c) * ((k + 1) / n));
      const A = [a[0] + ox, a[1] + 0.04, a[2] + oz], B = [c2[0] + ox, c2[1] + 0.04, c2[2] + oz];
      face(b, [A, B, dn(B, 0.22), dn(A, 0.22)], TEJA3);
    }
  };
  const tejaA = (q) => { teja(q); alero(...q); };

  // ---------- el cerramiento ----------
  const D = walls.der, I = walls.izq;
  // lado izquierdo (Peatonal 3A): de la esquina a la casa vecina; ventanas de dos en dos con una pilastra al medio
  // (a se cuenta en s: la esquina en s = -1)
  muro(I, CERRAMIENTO_S, 6.1);
  pilastra(I, CERRAMIENTO_S - 0.1, CERRAMIENTO_S + 0.28);
  pilastra(I, 2.35, 2.7);
  pilastra(I, 5.75, 6.12);
  for (const a of [0.15, 1.35, 3.65, 4.85]) arco(I, a);
  // lado derecho (el del garaje): el tramo de la esquina, el portón y el tramo de la derecha (a se cuenta en t)
  muro(D, CERRAMIENTO_T, 2.7);
  pilastra(D, CERRAMIENTO_T - 0.1, CERRAMIENTO_T + 0.28);
  for (const a of [-0.15, 1.35]) arco(D, a);
  muro(D, 6.8, 11.6);
  for (const a of [7.95, 9.45]) arco(D, a);
  pilastra(D, 10.55, 10.85);
  pilastra(D, 11.3, 11.65);
  // el muro del fondo del portal (cierra contra el cuerpo de la puerta de madera)
  box(CERRAMIENTO_S, 1.6, 11.4, 11.6, -0.5, H_MURO, CREMA);
  // el portón: pilastras altas, el dintel crema, la hoja gris de paneles y el alero de teja
  const g0 = 3.05, g1 = 6.45, gy = 2.5;
  pilastra(D, 2.7, g0, 3.3);
  pilastra(D, g1, 6.8, 3.3);
  wbox(D, 2.7, 6.8, -0.22, 0.06, gy, 3.3, CREMA2);
  wbox(D, 2.6, 6.9, -0.25, 0.1, 3.22, 3.34, BLANCO);
  wbox(D, g0, g1, -0.16, -0.06, 0.04, gy, PORTON2);
  {
    const cols = 3, rows = 6, pw = (g1 - g0 - 0.16) / cols, ph = (gy - 0.16) / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const a0 = g0 + 0.08 + i * pw, y0 = 0.12 + j * ph;
      wbox(D, a0 + 0.04, a0 + pw - 0.04, -0.06, -0.025, y0 + 0.04, y0 + ph - 0.04, PORTON);
    }
    // la manija y el riel de abajo
    wbox(D, (g0 + g1) / 2 + 0.45, (g0 + g1) / 2 + 0.52, -0.03, 0.01, 1.0, 1.3, '#2c2e31');
    wbox(D, g0, g1, -0.2, 0.02, 0, 0.05, '#6f7276');
  }
  {
    // alero del portón: cae hacia la peatonal, con sus tapas crema en punta a los lados
    const s0 = CERRAMIENTO_S - 0.55, s1 = CERRAMIENTO_S + 0.35, y0 = 3.38, y1 = 3.82, t0 = 2.55, t1 = 6.95;
    tejaA([P(s0, t0, y0), P(s0, t1, y0), P(s1, t1, y1), P(s1, t0, y1)]);
    for (const t of [t0 + 0.04, t1 - 0.04]) face(b, [P(s0 + 0.1, t, y0 - 0.12), P(s1, t, y0 - 0.12), P(s1, t, y1 - 0.02)], CREMA2);
  }
  // el techito de teja que cubre el portal: el lado izquierdo y el tramo de la esquina se juntan en la esquina
  // (la limatesa va de la esquina del alero a la esquina de la casa); el tramo de la derecha, aparte
  {
    const ea = 0.32, ye = H_MURO + 0.2, yi = H_MURO + 0.85; // alero afuera (sobre el muro), arriba junto a la casa
    const se = CERRAMIENTO_S - ea, te = CERRAMIENTO_T - ea;
    // izquierdo: del alero (t = te) a la casa (t = 0,6)
    tejaA([P(se, te, ye), P(6.1, te, ye), P(6.1, 0.6, yi), P(1.0, 0.6, yi)]);
    // tramo de la esquina: del alero (s = se) a la casa (s = 1)
    tejaA([P(se, 2.7, ye), P(se, te, ye), P(1.0, 0.6, yi), P(1.0, 2.7, yi)]);
    // tramo de la derecha
    tejaA([P(se, 11.65, ye), P(se, 6.8, ye), P(1.6, 6.8, yi + 0.06), P(1.6, 11.65, yi + 0.06)]);
    // la cornisa crema bajo el alero, apenas por fuera del muro
    wbox(I, CERRAMIENTO_S - 0.14, 6.1, -0.05, 0.14, ye - 0.36, ye - 0.18, CREMA2);
    wbox(D, CERRAMIENTO_T - 0.14, 2.7, -0.05, 0.14, ye - 0.36, ye - 0.18, CREMA2);
    wbox(D, 6.8, 11.65, -0.05, 0.14, ye - 0.36, ye - 0.18, CREMA2);
    // la cumbrera de la limatesa, de la esquina del alero a la esquina de la casa
    if (!low) {
      const a = P(se, te, ye + 0.03), c = P(1.0, 0.6, yi + 0.03), dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], l = Math.hypot(dx, dy, dz);
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(...a), new THREE.Vector3(...c), new THREE.Vector3(0, 1, 0));
      m.setPosition((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 0.05, (a[2] + c[2]) / 2);
      b.addGeometry(PRIM.box, m.multiply(new THREE.Matrix4().makeScale(0.16, 0.12, l)), TEJA2);
    }
  }
  // el piso del portal y del garaje
  box(CERRAMIENTO_S, 6.1, CERRAMIENTO_T, 11.6, -0.4, 0.08, '#bdb7ab');

  // ---------- la casa de atrás ----------
  // cuerpo principal: dos pisos, techo de zinc a dos aguas con el frontón hacia la peatonal del garaje (s = 1)
  const cs0 = 1.0, cs1 = 6.1, ct0 = 0.6, ct1 = 8.8, he = 6.0, rise = 1.45, tm = (ct0 + ct1) / 2;
  box(cs0, cs1, ct0, ct1, -0.5, he, CASA);
  // el frontón, adelante y atrás
  for (const s of [cs0, cs1]) face(b, [P(s, ct0, he), P(s, ct1, he), P(s, tm, he + rise)], CASA);
  // el techo de zinc (con su vuelo) y la cumbrera
  {
    const o = 0.45, sa = cs0 - o, sb = cs1 + 0.3, yo = he - (o * rise) / (tm - ct0);
    for (const [ta, tb] of [[ct0 - o, tm], [ct1 + o, tm]]) {
      face(b, [P(sa, ta, yo), P(sb, ta, yo), P(sb, tb, he + rise + 0.05), P(sa, tb, he + rise + 0.05)], ZINC);
      if (!low) {
        // las ondas del zinc: franjas a lo largo de la caída
        for (let s = sa + 0.1; s < sb - 0.1; s += 0.36) face(b, [P(s, ta, yo + 0.02), P(s + 0.12, ta, yo + 0.02), P(s + 0.12, tb, he + rise + 0.07), P(s, tb, he + rise + 0.07)], ZINC2);
      }
      // la tapa blanca del borde del frontón
      face(b, [P(sa, ta, yo), P(sa, tb, he + rise + 0.05), P(sa, tb, he + rise - 0.12), P(sa, ta, yo - 0.17)], '#dcdcd8');
    }
    box(sa, sb, tm - 0.12, tm + 0.12, he + rise - 0.02, he + rise + 0.12, ZINC2);
    // las correas que asoman bajo el vuelo del frontón
    if (!low) for (const k of [0.2, 0.45, 0.7]) for (const side of [-1, 1]) {
      const t = tm + side * (tm - ct0) * k, yy = he + rise * (1 - k);
      box(sa + 0.05, cs0, t - 0.05, t + 0.05, yy - 0.12, yy - 0.02, '#8f8f8c');
    }
  }
  // pilastras café de la fachada (arriba) y la faja entre pisos
  const fa = (t0, t1, y0, y1, col, d0 = -0.06, d1 = 0) => box(cs0 + d0, cs0 + d1, t0, t1, y0, y1, col);
  for (const t of [5.05, 7.25]) fa(t, t + 0.32, 2.9, he, PILA, -0.08);
  fa(ct0, ct1, 2.95, 3.08, '#efe7da', -0.08);
  // las rejas blancas de diseño: marco, la cuadrícula y un rombo en cada cruce, sobre el vidrio
  const rejaDiseno = (t0, t1, y0, y1, paso = 0.26) => {
    fa(t0 - 0.06, t1 + 0.06, y0 - 0.06, y1 + 0.06, BLANCO, -0.05, 0.005);
    fa(t0, t1, y0, y1, '#4b5157', -0.055, -0.05);
    const nt = Math.max(1, Math.round((t1 - t0) / paso)), ny = Math.max(1, Math.round((y1 - y0) / paso));
    const dt = (t1 - t0) / nt, dy = (y1 - y0) / ny, s = cs0 - 0.08;
    const step = low ? 2 : 1;
    for (let i = 1; i < nt; i += step) fa(t0 + i * dt - 0.018, t0 + i * dt + 0.018, y0, y1, REJAW, -0.09, -0.055);
    for (let j = 1; j < ny; j += step) fa(t0, t1, y0 + j * dy - 0.018, y0 + j * dy + 0.018, REJAW, -0.09, -0.055);
    if (low) return;
    for (let i = 0; i < nt; i++) for (let j = 0; j < ny; j++) {
      // el rombo en el centro de cada cuadro (un cuadrado girado 45° en el plano de la fachada)
      const tc = t0 + (i + 0.5) * dt, yc = y0 + (j + 0.5) * dy, r = Math.min(dt, dy) * 0.34;
      for (const [da, db] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) boxR(s, tc + (da * r) / 2, yc + (db * r) / 2, 0.03, r * 1.42, 0.03, (-da * db * Math.PI) / 4, 0, REJAW);
    }
  };
  rejaDiseno(1.45, 3.65, 3.55, 5.55);
  rejaDiseno(0.75, 1.3, 4.75, 5.4, 0.2);
  rejaDiseno(7.75, 8.5, 3.65, 5.05, 0.22);
  // abajo (casi no se ve tras el cerramiento): la puerta y una ventana
  fa(1.4, 2.35, 0.08, 2.2, '#7a4a2a', -0.05);
  fa(4.2, 5.4, 1.0, 2.1, '#4b5157', -0.04);
  // la parte de atrás y el costado: unas ventanas sencillas
  for (const t of [2.3, 6.2]) box(cs1, cs1 + 0.05, t, t + 1.2, 3.8, 5.1, '#4b5157');

  // cuerpo de la derecha: la puerta de madera del segundo piso, su descanso y la marquesina de metal
  const as0 = 1.6, at0 = ct1, at1 = 11.6, ah = 6.15;
  box(as0, cs1, at0, at1, -0.5, ah, CASA);
  box(as0 - 0.05, cs1, at0 - 0.02, at1, ah, ah + 0.35, CREMA2); // el antepecho del techo plano
  box(as0 - 0.06, as0, 9.55, 10.5, 3.1, 5.35, '#e9e2d6');
  box(as0 - 0.1, as0 - 0.05, 9.65, 10.4, 3.15, 5.25, MADERA);
  if (!low) {
    for (const yy of [3.6, 4.3, 5.0]) box(as0 - 0.12, as0 - 0.1, 9.75, 10.3, yy - 0.25, yy + 0.2, '#86491f');
    box(as0 - 0.16, as0 - 0.1, 10.22, 10.28, 4.1, 4.3, '#d8c27a');
  }
  box(0.2, as0, 9.3, 10.8, 2.95, 3.1, '#bdb7ab'); // el descanso
  {
    // la marquesina: marco oscuro y plancha gris, inclinada hacia afuera, con dos tirantes
    const s0 = as0, s1 = as0 - 1.7, y0 = 5.95, y1 = 5.6, t0 = 8.45, t1 = 11.75;
    face(b, [P(s0, t0, y0), P(s0, t1, y0), P(s1, t1, y1), P(s1, t0, y1)], '#5a6064');
    for (const t of [t0, (t0 + t1) / 2, t1]) b.addGeometry(PRIM.box, M(X((s0 + s1) / 2, t), y + (y0 + y1) / 2 - 0.04, Z((s0 + s1) / 2, t), Math.hypot(s1 - s0, y1 - y0), 0.06, 0.06, -ANG, 0, Math.atan2(y1 - y0, s1 - s0)), '#2f3336');
    box(s1 - 0.03, s1 + 0.03, t0, t1, y1 - 0.1, y1, '#2f3336');
    for (const t of [t0 + 0.2, t1 - 0.2]) b.addGeometry(PRIM.box, M(X(s0 - 0.6, t), y + 5.25, Z(s0 - 0.6, t), 1.4, 0.05, 0.05, -ANG, 0, -0.55), '#2f3336');
    gl.addGeometry(PRIM.box, M(X(as0 - 0.15, 10.95), y + 5.5, Z(as0 - 0.15, 10.95), 0.12, 0.2, 0.2, -ANG), '#fff1c8');
  }

  // ---------- el poste de luz de cemento de la esquina de enfrente ----------
  {
    const [s, t] = POSTE, yy = heightAt(X(s, t), Z(s, t)) - y, H = 10;
    b.addGeometry(PRIM.cyl8, M(X(s, t), y + yy + H / 2, Z(s, t), 0.3, H, 0.3), '#a19e96');
    b.addGeometry(PRIM.box, M(X(s, t), y + yy + H - 0.9, Z(s, t), 1.8, 0.12, 0.12, -ANG - Math.PI / 4), '#8d8a83');
    b.addGeometry(PRIM.box, M(X(s, t), y + yy + 2.6, Z(s, t), 0.32, 0.22, 0.32, -ANG), '#3f4a3f');
    // el tubo de metal de al lado, un poco torcido
    b.addGeometry(PRIM.cyl6, M(X(s + 0.5, t - 0.4), y + yy + 1.6, Z(s + 0.5, t - 0.4), 0.09, 3.2, 0.09, 0, 0.05, 0.04), '#5b4a3c');
    b.addGeometry(PRIM.box, M(X(s, t), y + yy + 0.25, Z(s, t), 1.0, 0.5, 0.8, -ANG + 0.3), '#8c8a80');
  }

  g.add(north.mesh(b));
  if (!gl.empty) g.add(new THREE.Mesh(gl.build(), glowMat));
  return g;
}
