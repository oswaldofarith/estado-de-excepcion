// Memorial escultórico a Jaime Roldós Aguilera y Martha Bucaram de Roldós, en el redondel de La Garzota
// (Av. Presidente Isidro Ayora con Av. Agustín Freire).
//
// Modelado a mano con las fotos de referencia y la vista aérea, sobre el redondel de OpenStreetMap
// («Redondel Jaime Roldós Aguilera», data/places.json → north3.roldos):
// - Un camino de losas de hormigón cruza el círculo de césped de lado a lado, de suroeste a noreste.
// - Al entrar por el suroeste, las dos figuras de bronce caminan hacia la ciudad, de pie sobre el piso: él de terno,
//   ella de falda y chaqueta con su cartera en la mano.
// - Detrás de ellos, cuatro templetes clásicos (pedestal, cuatro columnas toscanas y cornisa); luego una fila de
//   columnas redondas lisas, dos filas de pilares bajos, una de pilares altos y, al fondo, las dos grandes velas de
//   hormigón que se abren hacia afuera: el memorial va de lo clásico a lo moderno.
// - Reflectores negros en el piso, al pie de cada pieza, que de noche lo bañan todo de luz cálida.
// - Alrededor del césped, la explanada de losas en abanico hasta la vereda del redondel.
//
// Antes aquí había un monumento inventado (kennedy.js): ya no se arma. Las medidas salen de las fotos y de la vista
// aérea (son estimadas); las figuras son siluetas de bronce sencillas, sin retrato. Como en north.js, se arma al
// acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat, NIGHT } from './fx.js';
import { heightAt } from './terrain.js';

const TAU = Math.PI * 2;
// el eje del camino (u, hacia las velas, al este-noreste) y su perpendicular (v, a la derecha de quien entra)
const TL = Math.hypot(0.907, 0.421), TX = 0.907 / TL, TZ = -0.421 / TL, NX = -TZ, NZ = TX;
const RY = -Math.atan2(TZ, TX);
// medidas (m)
export const RD = {
  grass: 21.7, plaza: 33.3, path: 2.25, // radio del césped, radio de la explanada y medio ancho del camino
  apronU: -16.8, apronV: 7.3, // la plazoleta de losas del lado suroeste, bajo los templetes: hasta dónde llega y su medio ancho
  sailU: 19.2, sailIn: 3.1, sailTop: 0.8, sailOut: 4.9, sailH: 13, sailT: 0.55,
  tallU: 11.5, tallH: 9.4, midU: 4.2, midH: 4.2, lowU: -3.3, lowH: 3.0, roundU: -11.1, roundH: 6.4, templeU: -19.2, templeH: 4.6,
  statueU: -21.9,
};
const COL = {
  losaA: '#cfcbc1', losaB: '#c3bfb5', losaC: '#d6d2c8', junta: '#aaa69c', camA: '#d4d0c6', camB: '#c9c5bb',
  cesped: '#5f9d4b', cesped2: '#57923f',
  horm: '#d2cfc7', hormBase: '#bcb9b1', hormCanto: '#c6c3bb', piedra: '#cbc7bd', piedra2: '#bfbbb1', piedra3: '#d7d3c9',
  negro: '#1d1f22', lente: '#fff0c8',
  bronce: '#8e5e39', bronce2: '#84542f', bronce3: '#9a6840', bronceOsc: '#6d4527', placa: '#5e4a36',
};
const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };

// polígono plano convexo con su normal hacia «hint»
function poly(b, P, cols, hint) {
  // la normal sale de todos los lados (Newell): con dos esquinas juntas, la de los tres primeros puntos daba cero, y una
  // normal en cero se vuelve NaN en el sombreador y deja vacía toda la pantalla donde hay efectos de imagen (computadora)
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], c = P[(i + 1) % P.length];
    nx += (a[1] - c[1]) * (a[2] + c[2]); ny += (a[2] - c[2]) * (a[0] + c[0]); nz += (a[0] - c[0]) * (a[1] + c[1]);
  }
  const l = Math.hypot(nx, ny, nz);
  if (l < 1e-7) return; // sin área no hay nada que dibujar
  nx /= l; ny /= l; nz /= l;
  const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const i0 = b.count, arr = Array.isArray(cols);
  for (let i = 0; i < P.length; i++) b.vert(P[i][0], P[i][1], P[i][2], nx, ny, nz, arr ? cols[i] : cols);
  for (let k = 1; k + 1 < P.length; k++) if (flip) b.tri(i0, i0 + k + 1, i0 + k); else b.tri(i0, i0 + k, i0 + k + 1);
}
// triángulo que mira hacia donde apuntan las normales de sus vértices
function triOut(b, i, j, k) {
  const p = b.pos, n = b.nor;
  const ax = p[j * 3] - p[i * 3], ay = p[j * 3 + 1] - p[i * 3 + 1], az = p[j * 3 + 2] - p[i * 3 + 2];
  const bx = p[k * 3] - p[i * 3], by = p[k * 3 + 1] - p[i * 3 + 1], bz = p[k * 3 + 2] - p[i * 3 + 2];
  const gx = ay * bz - az * by, gy = az * bx - ax * bz, gz = ax * by - ay * bx;
  const d = gx * (n[i * 3] + n[j * 3] + n[k * 3]) + gy * (n[i * 3 + 1] + n[j * 3 + 1] + n[k * 3 + 1]) + gz * (n[i * 3 + 2] + n[j * 3 + 2] + n[k * 3 + 2]);
  if (d >= 0) b.tri(i, j, k); else b.tri(i, k, j);
}
// cuerpo de secciones elípticas horizontales [lado, alto, frente, radio de lado, radio de frente], unidas de abajo arriba
function loft(b, F, rings, col, seg = 8) {
  const base = b.count, n = rings.length;
  for (let i = 0; i < n; i++) {
    const r = rings[i], c = Array.isArray(col) ? col[Math.min(i, col.length - 1)] : col;
    // la pendiente entre secciones inclina la normal (hombros, cabeza, falda)
    const q = rings[Math.min(n - 1, i + 1)], p = rings[Math.max(0, i - 1)];
    const dy = q[1] - p[1] || 1e-3, dr = (q[3] + q[4] - p[3] - p[4]) / 2;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const pos = F.pt(r[0] + ca * r[3], r[1], r[2] + sa * r[4]);
      let ns = ca * r[4], nf = sa * r[3]; const hl = Math.hypot(ns, nf) || 1; ns /= hl; nf /= hl;
      const nrm = F.dir(ns * dy, -dr, nf * dy);
      // el bronce lleva algo de luz y sombra pintada (más claro arriba y de frente), para que el volumen se lea a toda hora
      const ll = Math.hypot(ns * dy, dr, nf * dy) || 1, lit = 0.76 + 0.17 * (-dr / ll) + 0.2 * Math.max(0, (-0.45 * ns * dy - 0.45 * dr + 0.77 * nf * dy) / ll);
      b.vert(pos[0], pos[1], pos[2], nrm[0], nrm[1], nrm[2], { r: c.r * lit, g: c.g * lit, b: c.b * lit });
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < seg; k++) {
    const a = base + i * seg + k, a2 = base + i * seg + ((k + 1) % seg);
    triOut(b, a, a2, a2 + seg); triOut(b, a, a2 + seg, a + seg);
  }
  // tapas
  for (const [i, up] of [[0, -1], [n - 1, 1]]) {
    const r = rings[i], c0 = Array.isArray(col) ? col[Math.min(i, col.length - 1)] : col, nrm = F.dir(0, up, 0), lit = up > 0 ? 1.0 : 0.62;
    const c = { r: c0.r * lit, g: c0.g * lit, b: c0.b * lit };
    const pc = F.pt(r[0], r[1], r[2]), ic = b.vert(pc[0], pc[1], pc[2], nrm[0], nrm[1], nrm[2], c), first = b.count;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU, pos = F.pt(r[0] + Math.cos(a) * r[3], r[1], r[2] + Math.sin(a) * r[4]);
      b.vert(pos[0], pos[1], pos[2], nrm[0], nrm[1], nrm[2], c);
    }
    for (let k = 0; k < seg; k++) triOut(b, ic, first + k, first + ((k + 1) % seg));
  }
}
// marco de una figura: de pie en (x, y, z), mirando hacia (fx, fz), a escala s
function figFrame(x, y, z, fx, fz, s) {
  const rx = -fz, rz = fx; // su derecha
  const dir = (a, h, f) => { const l = Math.hypot(a, h, f) || 1; return [(a * rx + f * fx) / l, h / l, (a * rz + f * fz) / l]; };
  return { pt: (a, h, f) => [x + (a * rx + f * fx) * s, y + h * s, z + (a * rz + f * fz) * s], dir, s, rx, rz, fx, fz };
}
// caja en el marco de una figura (para la cartera)
function figBox(b, F, a, h, f, sa, sh, sf, col) {
  const p = F.pt(a, h, f);
  b.addGeometry(PRIM.box, M(p[0], p[1], p[2], sa * F.s, sh * F.s, sf * F.s, -Math.atan2(F.rz, F.rx)), col);
}

// Jaime Roldós: de terno, a medio paso, los brazos sueltos a los lados (medidas de una persona de 1,78 m; se escala)
function manFigure(b, F, seg) {
  const J = C(COL.bronce), T = C(COL.bronce2), S = C(COL.bronce3), D = C(COL.bronceOsc);
  // zapatos y piernas: la izquierda adelante
  for (const [a, fa, fk] of [[-0.1, 0.17, 0.09], [0.1, -0.15, -0.04]]) {
    loft(b, F, [[a, 0, fa + 0.045, 0.055, 0.14], [a, 0.075, fa + 0.04, 0.05, 0.125]], D, seg);
    loft(b, F, [[a, 0.07, fa, 0.066, 0.075], [a, 0.5, fk, 0.074, 0.08], [a, 0.9, 0, 0.094, 0.105]], T, seg);
  }
  // el saco: faldón, cintura, pecho y hombros
  loft(b, F, [[0, 0.78, 0, 0.215, 0.142], [0, 1.0, 0, 0.2, 0.132], [0, 1.28, 0.012, 0.228, 0.142], [0, 1.42, 0, 0.238, 0.122], [0, 1.485, 0, 0.115, 0.088]], J, seg);
  // brazos y manos
  for (const s of [-1, 1]) {
    loft(b, F, [[s * 0.275, 0.86, 0.045, 0.043, 0.047], [s * 0.287, 1.12, -0.012, 0.05, 0.055], [s * 0.262, 1.41, 0, 0.056, 0.062]], J, seg);
    loft(b, F, [[s * 0.272, 0.75, 0.07, 0.024, 0.036], [s * 0.275, 0.8, 0.06, 0.032, 0.046], [s * 0.275, 0.865, 0.045, 0.034, 0.04]], S, seg);
  }
  // cuello, cabeza y pelo
  loft(b, F, [[0, 1.47, 0.01, 0.056, 0.062], [0, 1.56, 0.016, 0.05, 0.056]], S, seg);
  loft(b, F, [[0, 1.545, 0.014, 0.046, 0.054], [0, 1.59, 0.016, 0.075, 0.088], [0, 1.66, 0.012, 0.085, 0.1], [0, 1.73, 0.008, 0.079, 0.094], [0, 1.775, 0.004, 0.045, 0.056]], S, seg);
  loft(b, F, [[0, 1.69, -0.016, 0.088, 0.1], [0, 1.745, -0.014, 0.084, 0.098], [0, 1.79, -0.006, 0.05, 0.062]], D, seg);
}
// Martha Bucaram de Roldós: falda a la rodilla, chaqueta entallada y la cartera en la mano derecha (1,65 m; se escala)
function womanFigure(b, F, seg) {
  const J = C(COL.bronce), T = C(COL.bronce2), S = C(COL.bronce3), D = C(COL.bronceOsc);
  for (const [a, fa, fk] of [[0.075, 0.13, 0.07], [-0.075, -0.11, -0.03]]) {
    loft(b, F, [[a, 0, fa + 0.035, 0.04, 0.11], [a, 0.06, fa + 0.03, 0.036, 0.098]], D, seg);
    loft(b, F, [[a, 0.055, fa, 0.04, 0.045], [a, 0.3, (fa + fk) / 2 - 0.012, 0.056, 0.062], [a, 0.54, fk, 0.052, 0.058]], S, seg);
  }
  // la falda y la chaqueta
  loft(b, F, [[0, 0.5, 0.012, 0.192, 0.146], [0, 0.72, 0.004, 0.186, 0.14], [0, 0.9, 0, 0.17, 0.126]], T, seg);
  loft(b, F, [[0, 0.83, 0, 0.202, 0.152], [0, 1.0, 0, 0.152, 0.116], [0, 1.2, 0.02, 0.182, 0.138], [0, 1.325, 0, 0.192, 0.106], [0, 1.385, 0, 0.09, 0.074]], J, seg);
  // brazos: el derecho lleva la cartera
  loft(b, F, [[0.222, 0.86, 0.06, 0.036, 0.04], [0.236, 1.05, 0, 0.042, 0.046], [0.205, 1.31, 0, 0.047, 0.052]], J, seg);
  loft(b, F, [[-0.236, 0.82, 0.03, 0.036, 0.04], [-0.242, 1.05, -0.02, 0.042, 0.046], [-0.205, 1.31, 0, 0.047, 0.052]], J, seg);
  loft(b, F, [[0.22, 0.79, 0.07, 0.026, 0.034], [0.222, 0.865, 0.06, 0.03, 0.036]], S, seg);
  loft(b, F, [[-0.236, 0.72, 0.05, 0.022, 0.032], [-0.236, 0.77, 0.04, 0.03, 0.04], [-0.236, 0.825, 0.03, 0.03, 0.036]], S, seg);
  figBox(b, F, 0.235, 0.68, 0.075, 0.075, 0.17, 0.23, D);
  figBox(b, F, 0.235, 0.775, 0.075, 0.03, 0.05, 0.13, D);
  // cuello, cabeza y peinado
  loft(b, F, [[0, 1.37, 0.01, 0.042, 0.046], [0, 1.44, 0.012, 0.04, 0.044]], S, seg);
  loft(b, F, [[0, 1.428, 0.012, 0.04, 0.046], [0, 1.47, 0.014, 0.068, 0.078], [0, 1.53, 0.012, 0.075, 0.088], [0, 1.59, 0.008, 0.07, 0.082], [0, 1.63, 0.004, 0.04, 0.046]], S, seg);
  loft(b, F, [[0, 1.485, -0.03, 0.09, 0.094], [0, 1.56, -0.024, 0.099, 0.108], [0, 1.63, -0.016, 0.08, 0.09], [0, 1.668, -0.008, 0.036, 0.042]], D, seg);
}

// ---------- la luz de noche ----------
// Luz falsa, sin luces reales (como en estriboroasis.js): de noche el hormigón y el bronce brillan con su propio color
// teñido de luz cálida, más fuerte cerca del piso, donde están los reflectores, y casi nada en las caras que miran
// al cielo. La altura sale de la posición del vértice (la malla no se mueve de su sitio).
let WASH = null;
const WASH_Y = { value: 0 };
function washMat() {
  if (WASH) return WASH;
  WASH = new THREE.MeshLambertMaterial({ vertexColors: true });
  WASH.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.uniforms.uRoldosY = WASH_Y;
    sh.vertexShader = 'varying vec2 vRoldos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRoldos = vec2(position.y, normal.y);');
    sh.fragmentShader = 'uniform float uNight;\nuniform float uRoldosY;\nvarying vec2 vRoldos;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float gyH = max(0.0, vRoldos.x - uRoldosY);
    float gyFall = mix(1.0, 0.36, smoothstep(0.6, 12.5, gyH));
    float gySide = mix(1.0, 0.2, smoothstep(0.35, 0.95, vRoldos.y));
    totalEmissiveRadiance += vColor.rgb * vec3(1.16, 0.99, 0.76) * 0.66 * gyFall * gySide * smoothstep(0.25, 0.75, uNight);
  }`);
  };
  WASH.customProgramCacheKey = () => 'gye-roldos-luz-1';
  return WASH;
}

// el memorial en el redondel R = { x, z, r } (el centro del círculo de césped queda apenas corrido del de la calzada)
export function roldosMemorial(north, h, R) {
  const w = north.world, lm = north.lm;
  const cx = R.x - 0.9, cz = R.z - 0.2, rIn = Math.max(6, R.r - 9);
  const X = (u, v) => cx + u * TX + v * NX, Z = (u, v) => cz + u * TZ + v * NZ;
  w.exclusions.push({ x: R.x, z: R.z, r: rIn });
  w.treeClear.push({ x: R.x, z: R.z, r: rIn });
  // sólidos: cada pieza por separado, para poder caminar entre ellas
  const solid = (u0, u1, v0, v1) => north.solid(h.ccw([X(u0, v0), Z(u0, v0), X(u1, v0), Z(u1, v0), X(u1, v1), Z(u1, v1), X(u0, v1), Z(u0, v1)]));
  const sq = (u, v, d) => solid(u - d / 2, u + d / 2, v - d / 2, v + d / 2);
  for (const p of PIECES()) {
    if (p.t === 'sail') solid(RD.sailU - 0.4, RD.sailU + 0.4, Math.min(p.s * RD.sailIn, p.s * (RD.sailIn + 4.3)), Math.max(p.s * RD.sailIn, p.s * (RD.sailIn + 4.3)));
    else sq(p.u, p.v, p.t === 'temple' ? 1.7 : p.t === 'round' ? 0.85 : 0.75);
  }
  sq(RD.statueU, -0.62, 0.7); sq(RD.statueU, 0.62, 0.62);

  north.site('roldos', cx, cz, rIn, () => build(north, h, cx, cz));
  // ?en=roldos: en la explanada, frente a las dos figuras (main.js: lm.exact dice dónde aparecer y hacia dónde mirar)
  lm.exact = lm.exact || {};
  const at = { x: X(-29.5, 0.4), z: Z(-29.5, 0.4), face: { x: X(0, 0), z: Z(0, 0) } };
  for (const k of ['roldos', 'monumentoroldos', 'memorialroldos', 'redondelroldos', 'roldosgarzota', 'marthabucaram']) { lm.exact[k] = at; lm.pos[k] = [at.x - 25, at.z - 25]; }
  lm.info.push({ key: 'roldos', name: 'Memorial a Jaime Roldós y Martha Bucaram', short: 'Roldós', r: 50, x: cx, z: cz,
    desc: 'En el redondel de La Garzota: las figuras de bronce del presidente Jaime Roldós Aguilera y de Martha Bucaram de Roldós caminan juntas delante de un camino de columnas que va de los templetes clásicos a las dos grandes velas de hormigón.' });
}

// las piezas de hormigón, en el marco (u, v)
function PIECES() {
  const o = [];
  for (const s of [-1, 1]) o.push({ t: 'sail', s, u: RD.sailU, v: s * RD.sailIn });
  for (const v of [-4.2, -1.4, 1.4, 4.2]) o.push({ t: 'pier', u: RD.tallU, v, h: RD.tallH, d: 0.64 });
  for (const v of [-9, -4.9, -1.5, 1.5, 4.9, 9]) o.push({ t: 'pier', u: RD.midU, v, h: RD.midH, d: 0.6 });
  for (const v of [-7.4, -2, 2, 7.4]) o.push({ t: 'pier', u: RD.lowU, v, h: RD.lowH, d: 0.6 });
  for (const v of [-7, -2.3, 2.3, 7]) o.push({ t: 'round', u: RD.roundU, v, h: RD.roundH });
  for (const v of [-5.7, -1.9, 1.9, 5.7]) o.push({ t: 'temple', u: RD.templeU, v });
  return o;
}

function build(north, h, cx, cz) {
  const g = new THREE.Group(), bf = new Builder(), bt = new Builder(), b = new Builder(), gl = new Builder();
  const low = !!north.lowSpec, seg = low ? 6 : 8;
  const X = (u, v) => cx + u * TX + v * NX, Z = (u, v) => cz + u * TZ + v * NZ;
  let y0 = -Infinity;
  for (const [u, v] of [[0, 0], [-20, 0], [20, 0], [0, 20], [0, -20], [-30, 0], [30, 0]]) y0 = Math.max(y0, heightAt(X(u, v), Z(u, v)));
  const P = (u, v, y) => [X(u, v), y0 + y, Z(u, v)];
  const H = (hu, hy, hv) => [hu * TX + hv * NX, hy, hu * TZ + hv * NZ];
  const UP = [0, 1, 0];
  const bx = (bb, u, v, ya, yb, su, sv, col) => bb.addGeometry(PRIM.box, M(X(u, v), y0 + (ya + yb) / 2, Z(u, v), su, yb - ya, sv, RY), C(col));
  const FY = 0.08; // los pisos van apenas sobre el terreno (no son superficie caminable)

  // ---------- la explanada: losas en abanico, en dos anillos ----------
  {
    const n = low ? 40 : 80, rs = [RD.grass, (RD.grass + RD.plaza) / 2 - 0.4, RD.plaza];
    const pt = (r, a) => [cx + Math.cos(a) * r, y0 + FY, cz + Math.sin(a) * r];
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU;
      for (let j = 0; j < 2; j++) {
        const q = (k + j) % 2 ? COL.losaA : (k * 7 + j * 3) % 5 === 0 ? COL.losaC : COL.losaB;
        poly(bf, [pt(rs[j], a0), pt(rs[j + 1], a0), pt(rs[j + 1], a1), pt(rs[j], a1)], C(q), UP);
      }
    }
  }
  // un aro de losa apenas más abajo tapa las rendijas entre el borde de la explanada y lo de adentro
  for (let k = 0, n = low ? 24 : 48; k < n; k++) {
    const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU, q = (r, a) => [cx + Math.cos(a) * r, y0 + FY - 0.03, cz + Math.sin(a) * r];
    poly(bf, [q(RD.grass - 0.5, a0), q(RD.grass + 0.5, a0), q(RD.grass + 0.5, a1), q(RD.grass - 0.5, a1)], C(COL.losaB), UP);
  }
  // ---------- el césped: dos medios círculos, uno a cada lado del camino (sin la plazoleta de los templetes) ----------
  {
    const G1 = C(COL.cesped), G2 = C(COL.cesped2), aCut = Math.acos(RD.apronU / RD.grass);
    const strips = (aA, aB, vMin, n) => {
      for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
        const a0 = aA + ((aB - aA) * k) / n, a1 = aA + ((aB - aA) * (k + 1)) / n;
        const u0 = RD.grass * Math.cos(a0), u1 = RD.grass * Math.cos(a1), v0 = RD.grass * Math.sin(a0), v1 = RD.grass * Math.sin(a1);
        poly(bf, [P(u0, s * vMin, FY), P(u1, s * vMin, FY), P(u1, s * v1, FY), P(u0, s * v0, FY)], [G1, G1, G2, G2], UP);
      }
    };
    strips(Math.asin(RD.path / RD.grass), aCut, RD.path, low ? 12 : 24);
    strips(aCut, Math.PI - Math.asin(RD.apronV / RD.grass), RD.apronV, low ? 3 : 5);
  }
  // ---------- el camino: losas de hormigón de lado a lado, y la plazoleta de losas bajo los templetes ----------
  {
    const U = Math.sqrt(RD.grass * RD.grass - RD.path * RD.path), n = 16, d = (U - RD.apronU) / n;
    for (let k = 0; k < n; k++) {
      const u0 = RD.apronU + k * d, u1 = u0 + d;
      for (const [va, vb, j] of [[-RD.path, 0, 0], [0, RD.path, 1]]) poly(bf, [P(u0, va, FY), P(u1, va, FY), P(u1, vb, FY), P(u0, vb, FY)], C((k + j) % 2 ? COL.camA : COL.camB), UP);
    }
    poly(bf, [P(U, -RD.path, FY), P(RD.grass, 0, FY), P(U, RD.path, FY)], C(COL.camA), UP);
    const m = 6, dv = (2 * RD.apronV) / m, ue = (v) => -Math.sqrt(RD.grass * RD.grass - v * v), um = (RD.apronU - RD.grass) / 2 - 0.6;
    for (let k = 0; k < m; k++) {
      const v0 = -RD.apronV + k * dv, v1 = v0 + dv;
      poly(bf, [P(um, v0, FY), P(RD.apronU, v0, FY), P(RD.apronU, v1, FY), P(um, v1, FY)], C(k % 2 ? COL.camA : COL.camB), UP);
      poly(bf, [P(ue(v0), v0, FY), P(um, v0, FY), P(um, v1, FY), P(ue(v1), v1, FY)], C(k % 2 ? COL.camB : COL.camA), UP);
    }
  }

  // ---------- las piezas ----------
  const HC = C(COL.horm), HB = C(COL.hormBase), HK = C(COL.hormCanto);
  const reflectors = [], pools = [];
  // reflector de piso en (u, v) que apunta a (tu, tv)
  const reflector = (u, v, tu, tv) => reflectors.push([u, v, tu, tv]);
  // pilar de sección cuadrada, más oscuro abajo
  const pier = (u, v, d, hh) => {
    const r = d / 2;
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = [u + du * r - dv * r, v + dv * r - du * r], c = [u + du * r + dv * r, v + dv * r + du * r];
      const sh = du ? HC : HK;
      poly(bt, [P(a[0], a[1], 0), P(c[0], c[1], 0), P(c[0], c[1], hh), P(a[0], a[1], hh)], [HB, HB, sh, sh], H(du, 0, dv));
    }
    poly(bt, [P(u - r, v - r, hh), P(u + r, v - r, hh), P(u + r, v + r, hh), P(u - r, v + r, hh)], HC, UP);
  };
  // vela: aleta plana de hormigón; el canto de adentro sube recto y el de afuera se abre en curva hasta el piso
  const sail = (s) => {
    const K = low ? 8 : 14, u = RD.sailU, t = RD.sailT / 2, Hh = RD.sailH;
    const row = [];
    for (let k = 0; k <= K; k++) {
      const f = Math.pow(k / K, 1.7), y = Hh * f, wd = RD.sailTop + (RD.sailOut - RD.sailTop) * Math.pow(1 - f, 3);
      row.push({ y, yo: k === K ? y - 0.45 : y, vi: s * RD.sailIn, vo: s * (RD.sailIn + wd), c: new THREE.Color().copy(HB).lerp(HC, Math.min(1, f * 2.2)) });
    }
    for (let k = 0; k < K; k++) {
      const a = row[k], c = row[k + 1];
      for (const e of [-1, 1]) poly(bt, [P(u + e * t, a.vi, a.y), P(u + e * t, a.vo, a.yo), P(u + e * t, c.vo, c.yo), P(u + e * t, c.vi, c.y)], [a.c, a.c, c.c, c.c], H(e, 0, 0));
      // el canto curvo de afuera
      const sl = (c.vo - a.vo) * s, ry = c.yo - a.yo;
      poly(bt, [P(u - t, a.vo, a.yo), P(u + t, a.vo, a.yo), P(u + t, c.vo, c.yo), P(u - t, c.vo, c.yo)], [HK, HK, HK, HK], H(0, -sl, s * ry));
    }
    const top = row[K];
    poly(bt, [P(u - t, top.vi, 0), P(u + t, top.vi, 0), P(u + t, top.vi, top.y), P(u - t, top.vi, top.y)], [HB, HB, HK, HK], H(0, 0, -s));
    poly(bt, [P(u - t, top.vi, top.y), P(u + t, top.vi, top.y), P(u + t, top.vo, top.yo), P(u - t, top.vo, top.yo)], HC, UP);
  };
  // templete clásico: pedestal escalonado, cuatro columnas toscanas y cornisa
  const temple = (u, v) => {
    bx(bt, u, v, 0, 0.2, 1.6, 1.6, COL.piedra2);
    bx(bt, u, v, 0.2, 1.08, 1.42, 1.42, COL.piedra);
    bx(bt, u, v, 1.08, 1.24, 1.56, 1.56, COL.piedra3);
    for (const du of [-0.35, 0.35]) for (const dv of [-0.35, 0.35]) {
      const x = X(u + du, v + dv), z = Z(u + du, v + dv);
      bx(bt, u + du, v + dv, 1.24, 1.36, 0.6, 0.6, COL.piedra2);
      bt.addGeometry(PRIM.cyl8, M(x, y0 + 1.36 + 0.06, z, 0.54, 0.12, 0.54), C(COL.piedra3));
      bt.addGeometry(low ? PRIM.cyl8 : PRIM.cyl12, M(x, y0 + 1.48 + 1.17, z, 0.44, 2.34, 0.44), C(COL.piedra));
      bt.addGeometry(PRIM.cyl8, M(x, y0 + 3.82 + 0.06, z, 0.54, 0.12, 0.54), C(COL.piedra3));
      bx(bt, u + du, v + dv, 3.94, 4.06, 0.6, 0.6, COL.piedra3);
    }
    bx(bt, u, v, 4.06, 4.28, 1.4, 1.4, COL.piedra);
    bx(bt, u, v, 4.28, 4.44, 1.72, 1.72, COL.piedra3);
    bx(bt, u, v, 4.44, RD.templeH, 1.54, 1.54, COL.piedra2);
  };
  for (const p of PIECES()) {
    if (p.t === 'sail') {
      sail(p.s);
      for (const dv of [1.0, 3.2]) { reflector(p.u + 2.1, p.s * (RD.sailIn + dv), p.u, p.s * (RD.sailIn + dv * 0.7)); reflector(p.u - 2.1, p.s * (RD.sailIn + dv), p.u, p.s * (RD.sailIn + dv * 0.7)); }
      pools.push([X(p.u, p.s * 5), Z(p.u, p.s * 5), 15]);
    } else if (p.t === 'pier') {
      pier(p.u, p.v, p.d, p.h);
      reflector(p.u + 1.05, p.v + (Math.abs(p.v) < 2.2 ? Math.sign(p.v) * 0.55 : 0), p.u, p.v);
      if (p.h > 6) reflector(p.u - 1.05, p.v + (Math.abs(p.v) < 2.2 ? Math.sign(p.v) * 0.55 : 0), p.u, p.v);
    } else if (p.t === 'round') {
      bt.addGeometry(low ? PRIM.cyl8 : PRIM.cyl16, M(X(p.u, p.v), y0 + p.h / 2, Z(p.u, p.v), 0.7, p.h, 0.7), HC);
      bt.addGeometry(PRIM.cyl8, M(X(p.u, p.v), y0 + 0.04, Z(p.u, p.v), 0.86, 0.08, 0.86), HB);
      reflector(p.u - 1.1, p.v + (Math.abs(p.v) < 3 ? Math.sign(p.v) * 0.5 : 0), p.u, p.v);
    } else {
      temple(p.u, p.v);
      reflector(p.u - 1.3, p.v + Math.sign(p.v) * 0.3, p.u, p.v);
    }
  }
  for (const u of [RD.tallU, RD.midU, RD.lowU, RD.roundU, RD.templeU]) for (const s of [-1, 1]) pools.push([X(u, s * 4.2), Z(u, s * 4.2), u === RD.tallU ? 13 : 11]);
  pools.push([X(RD.statueU - 0.6, 0), Z(RD.statueU - 0.6, 0), 8]);

  // ---------- las dos figuras de bronce, de pie sobre el piso, mirando al suroeste ----------
  manFigure(bt, figFrame(X(RD.statueU, -0.62), y0 + FY, Z(RD.statueU, -0.62), -TX, -TZ, 2.2 / 1.79), seg);
  womanFigure(bt, figFrame(X(RD.statueU + 0.08, 0.62), y0 + FY, Z(RD.statueU + 0.08, 0.62), -TX, -TZ, 2.05 / 1.668), seg);
  reflector(RD.statueU - 1.7, -1.3, RD.statueU, -0.62); reflector(RD.statueU - 1.7, 1.3, RD.statueU, 0.62);
  // la placa de bronce, en el frente del pedestal que queda a la izquierda de él
  bx(bt, RD.templeU - 0.725, -1.9, 0.42, 0.94, 0.04, 1.2, COL.placa);
  const plate = h.put(h.sign('JAIME ROLDÓS AGUILERA', 1.14, 0.46, { bg: COL.placa, fg: '#f0d6a2', sub: 'MARTHA BUCARAM DE ROLDÓS' }), X(RD.templeU - 0.752, -1.9), y0 + 0.68, Z(RD.templeU - 0.752, -1.9), -TX, -TZ);
  g.add(plate);

  // ---------- los reflectores: caja negra inclinada con su lente encendido de noche ----------
  for (const [u, v, tu, tv] of reflectors) {
    let dx = X(tu, tv) - X(u, v), dz = Z(tu, tv) - Z(u, v); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const ry = Math.atan2(dx, dz), tilt = 0.7, st = Math.sin(tilt), ct = Math.cos(tilt);
    const px = X(u, v), pz = Z(u, v);
    b.addGeometry(PRIM.box, M(px, y0 + FY + 0.14, pz, 0.3, 0.11, 0.22, ry, tilt), C(COL.negro));
    b.addGeometry(PRIM.box, M(px, y0 + FY + 0.035, pz, 0.26, 0.07, 0.1, ry), C(COL.negro));
    gl.addGeometry(PRIM.box, M(px + dx * st * 0.06, y0 + FY + 0.14 + ct * 0.06, pz + dz * st * 0.06, 0.25, 0.015, 0.17, ry, tilt), C(COL.lente));
  }

  g.add(north.mesh(bf));
  if (b.idx.length) g.add(north.mesh(b));
  // el hormigón y el bronce reciben de noche la luz cálida de los reflectores
  WASH_Y.value = y0;
  g.add(north.mesh(bt, washMat()));
  if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
  const pl = lmPools(north, pools); if (pl) g.add(pl);
  return g;
}
// charcos de luz en el piso (landmarks.js)
function lmPools(north, list) { return north.lm.pools ? north.lm.pools(list) : null; }
