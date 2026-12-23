// Los Arcos Plaza y Los Arcos Plaza 2 (calle Monseñor Enrique Julhes y Av. Los Arcos, La Puntilla, Samborondón):
// los dos edificios de oficinas y consultorios que quedan al sur del Del Portal, cruzando la calle.
//
// Modelados a mano con las fotos de referencia y la vista aérea:
// - Los Arcos Plaza (el del sur, sobre la Av. Los Arcos): bloque largo de vidrio celeste con líneas blancas en cada
//   piso, marco blanco arriba y en el canto oeste, esquinas redondas hacia la calle, planta baja alta con columnas
//   blancas y vitrinas, el segundo piso retirado con su losa ancha, el núcleo blanco de ventanas verticales al norte
//   y la azotea con su franja verde.
// - Los Arcos Plaza 2 (el del norte): planta en L con la punta sur redonda; en cada piso una faja blanca gruesa que
//   da la vuelta en curva y vuela sobre el vidrio azul, el último piso retirado con su terraza, paneles solares en
//   el techo y la marquesina gris de la entrada. Al oeste, entre los dos, el cuerpo bajo con su terraza redonda.
// - Alrededor: la explanada, el parqueo del frente con carros de verdad, palmeras, setos y postes.
//
// En los datos de OpenStreetMap esa manzana venía como un solo bloque genérico y otro más al sur, y el juego ponía
// encima una torre de hotel y un edificio de locales inventados (samborondon.js, «Arcos Plaza»): eso ya no se arma.
// Los bloques se quitan (world.exclusions), junto con las casas de relleno que caían en el parqueo, y los edificios
// se arman al acercarse. Las medidas salen de las fotos; los letreros son de texto propio (sin logotipos).
import * as THREE from 'three';
import { Builder, PRIM, M, triangulateFlat } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { palm, lamp, parkedCar } from './oeste.js';

// ---------- el marco de la manzana: s hacia la calle Julhes (este), t hacia la Av. Los Arcos (sur) ----------
const O = [1976, -5690];
const ANG = (2.2 * Math.PI) / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
const X = (s, t) => O[0] + s * CA - t * SA, Z = (s, t) => O[1] + s * SA + t * CA;
export const LOSARCOS = { O, ANG, X, Z };

// la manzana (hasta la vereda de las tres calles y el redondel de la esquina)
const LOT = [[-34, -57.6], [50.2, -57.6], [50.2, 50.5], [41.5, 59.4], [-41.2, 59.4], [-40.6, 41.4], [-37.5, -53]];

// ---------- Los Arcos Plaza (sur) ----------
const A1 = { s0: -37, s1: 33, t0: 16, t1: 52, G: 6.0, L2: 3.9, F: 3.6, NF: 5 };
A1.Y2 = A1.G + A1.L2; A1.YT = A1.Y2 + A1.NF * A1.F; // 9,9 m y 27,9 m
const CORE1 = [18.5, 31.5, 9.6, 18]; // el núcleo blanco del lado norte [s0, s1, t0, t1]
// ---------- Los Arcos Plaza 2 (norte) ----------
const A2 = { G: 5.8, F: 3.7, NF: 5 };
A2.YT = A2.G + A2.NF * A2.F; A2.YR = A2.YT + 3.6; // la terraza a 24,3 m; el techo del último piso a 27,9 m
const ANNEX = [-33, -7, -24.8, 10.5, 5.2]; // el cuerpo bajo [s0, s1, t0, t1, alto]

const WHITE = '#f2f2ee', WHITE2 = '#dddeda', PAVE = '#cbc6ba', ASPH = '#4f5256', STEEL = '#b9bdc2', GRASS = '#5f9d4b', HEDGE = '#4a8440';
const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };
const mixC = (a, b, f) => new THREE.Color().copy(C(a)).lerp(C(b), f);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- contornos en el plano (s, t) ----------
// polígono de esquinas redondeadas: [[s, t, radio], …]
function rounded(cs, step = 1.3) {
  const out = [], n = cs.length;
  const add = (s, t) => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - s, l[1] - t) > 0.03) out.push([s, t]); };
  for (let i = 0; i < n; i++) {
    const [ps, pt] = cs[(i + n - 1) % n], [s, t, r = 0] = cs[i], [ns, nt] = cs[(i + 1) % n];
    let as = s - ps, at = t - pt, bs = ns - s, bt = nt - t;
    const la = Math.hypot(as, at), lb = Math.hypot(bs, bt); as /= la; at /= la; bs /= lb; bt /= lb;
    const turn = Math.atan2(as * bt - at * bs, as * bs + at * bt);
    if (r < 0.05 || Math.abs(turn) < 0.02) { add(s, t); continue; }
    const d = r * Math.abs(Math.tan(turn / 2)), sg = Math.sign(turn);
    const qs = s - as * d, qt = t - at * d, ms = qs - at * sg * r, mt = qt + as * sg * r; // donde empieza el arco y su centro
    const a0 = Math.atan2(qt - mt, qs - ms), k = Math.max(2, Math.ceil((Math.abs(turn) * r) / step));
    for (let j = 0; j <= k; j++) { const a = a0 + (turn * j) / k; add(ms + Math.cos(a) * r, mt + Math.sin(a) * r); }
  }
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.03) out.pop();
  return out;
}
const area = (R) => { let a = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
// parte los lados largos (para poder curvarlos después)
function densify(R, max) {
  const out = [];
  for (let i = 0; i < R.length; i++) {
    const p = R[i], q = R[(i + 1) % R.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / max));
    for (let k = 0; k < n; k++) out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  }
  return out;
}
// el mismo contorno corrido d metros hacia afuera (o hacia adentro, con d negativo); conserva el número de puntos
function offset(R, d) {
  const n = R.length, A = area(R) > 0 ? 1 : -1, out = [];
  for (let i = 0; i < n; i++) {
    const p = R[(i + n - 1) % n], c = R[i], q = R[(i + 1) % n];
    const l1 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, l2 = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1;
    const n1s = (A * (c[1] - p[1])) / l1, n1t = (-A * (c[0] - p[0])) / l1, n2s = (A * (q[1] - c[1])) / l2, n2t = (-A * (q[0] - c[0])) / l2;
    let ms = n1s + n2s, mt = n1t + n2t; const ml = Math.hypot(ms, mt) || 1; ms /= ml; mt /= ml;
    const k = d / Math.max(0.5, ms * n1s + mt * n1t);
    out.push([c[0] + ms * k, c[1] + mt * k]);
  }
  return out;
}
const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// el vidrio de los pisos de oficinas de cada edificio
function outline1() {
  const R = densify(rounded([[-35.2, A1.t0], [A1.s1, A1.t0, 6], [A1.s1, A1.t1, 8], [-35.2, A1.t1]], 1.2), 3);
  // el frente este sale en una curva suave
  for (const p of R) p[0] += 1.6 * Math.sin(Math.PI * Math.max(0, Math.min(1, (p[1] - A1.t0) / (A1.t1 - A1.t0)))) * smooth(18, 30, p[0]);
  return R;
}
function outline2() {
  const R = densify(rounded([[-33, -55, 3.6], [36, -55, 5], [36, 5, 20], [4, 5, 10], [4, -25, 6], [-33, -25, 3.6]], 1.3), 3);
  for (const p of R) p[0] += 2.6 * Math.sin(Math.PI * Math.max(0, Math.min(1, (p[1] + 55) / 60))) * smooth(20, 31, p[0]);
  return R;
}
const flatOf = (R) => { const f = []; for (const [s, t] of R) f.push(X(s, t), Z(s, t)); return f; };
// puntos repartidos cada «gap» metros a lo largo de un contorno (para columnas y macetas)
function along(R, gap, from = 0) {
  const out = []; let need = from;
  for (let i = 0; i < R.length; i++) {
    const p = R[i], q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    while (need <= l) { out.push([p[0] + ((q[0] - p[0]) * need) / l, p[1] + ((q[1] - p[1]) * need) / l]); need += gap; }
    need -= l;
  }
  return out;
}

export function losArcos(north, h) {
  const w = north.world, lm = north.lm;
  // fuera el bloque genérico de la manzana, el del sur y las casas de relleno del parqueo
  w.exclusions.push({ x: X(4, 1), z: Z(4, 1), r: 82, p: flatOf(LOT) });
  // sólidos: el vidrio de la planta baja de cada edificio (se camina bajo los pisos que vuelan), los núcleos, el
  // cuerpo bajo, las columnas y los setos
  const ring = (R) => north.solid(h.ccw(flatOf(R)));
  const rect = (s0, s1, t0, t1) => ring([[s0, t0], [s1, t0], [s1, t1], [s0, t1]]);
  const R1 = outline1(), R2 = outline2();
  ring(offset(R1, -2.6)); rect(A1.s0, -35.2, A1.t0 - 0.4, A1.t1 + 0.4); rect(...CORE1);
  ring(offset(R2, -2.2)); rect(ANNEX[0], ANNEX[1], ANNEX[2], ANNEX[3]);
  for (const [s, t] of cols1(R1)) rect(s - 0.4, s + 0.4, t - 0.4, t + 0.4);
  for (const [s, t] of cols2(R2)) rect(s - 0.4, s + 0.4, t - 0.4, t + 0.4);
  for (const [s0, s1, t0, t1] of HEDGES) rect(s0, s1, t0, t1);
  for (const [s, t] of CANOPY2) rect(s - 0.2, s + 0.2, t - 0.2, t + 0.2);

  north.site('los-arcos-plaza', X(-2, 36), Z(-2, 36), 48, () => build1(north, h, R1));
  north.site('los-arcos-plaza-2', X(2, -24), Z(2, -24), 52, () => build2(north, h, R2));
  // ?en=losarcosplaza y ?en=losarcosplaza2: main.js suma 25 m al este y al sur y arranca en la calle más cercana
  const st1 = [X(56, 40) - 25, Z(56, 40) - 25], st2 = [X(56, -22) - 25, Z(56, -22) - 25];
  for (const k of ['losarcosplaza', 'losarcos', 'arcosplaza', 'losarcosplaza1']) lm.pos[k] = st1;
  for (const k of ['losarcosplaza2', 'losarcos2', 'arcosplaza2']) lm.pos[k] = st2;
  lm.info.push({ key: 'losarcosplaza', name: 'Los Arcos Plaza', short: 'Los Arcos Plaza', r: 46, x: X(-2, 36), z: Z(-2, 36),
    desc: 'Edificio de oficinas, consultorios y locales de La Puntilla, en la esquina de la Av. Los Arcos y la calle Monseñor Enrique Julhes: siete plantas de vidrio celeste con líneas blancas, esquinas redondas hacia la calle y planta baja de columnas con vitrinas. (Modelado a mano con fotos; el interior y las medidas exactas son aproximados.)' });
  lm.info.push({ key: 'losarcosplaza2', name: 'Los Arcos Plaza 2', short: 'Los Arcos Plaza 2', r: 50, x: X(6, -28), z: Z(6, -28),
    desc: 'El segundo edificio del conjunto Los Arcos Plaza, entre el primero y el Edificio Del Portal: planta en L de punta redonda, con una faja blanca que da la vuelta en curva en cada piso y terraza en el último. (Modelado a mano con fotos; el interior y las medidas exactas son aproximados.)' });
}

// columnas de la planta baja: por el sur y el este en Los Arcos Plaza; por todo el contorno en el 2
function cols1(R) { return along(offset(R, -0.75), 7.2, 3).filter(([s, t]) => !(t < A1.t0 + 3 && s < CORE1[1] + 2) && s > -33); }
function cols2(R) { return along(offset(R, -0.55), 7.4, 2); }
// setos [s0, s1, t0, t1]: delante de Los Arcos Plaza y entre el parqueo del frente y la vereda
const HEDGES = [[-30, -8, 53.0, 53.9], [0, 22, 53.0, 53.9], [49.0, 49.8, -52, -30], [49.0, 49.8, -18, 4], [49.0, 49.8, 14, 44]];
const CANOPY2 = [[44.2, -23], [44.2, -11]]; // las dos columnas de la marquesina del 2

function poly(b, P, cols, hint) {
  const a = P[0], p1 = P[1], p2 = P[2];
  const ux = p1[0] - a[0], uy = p1[1] - a[1], uz = p1[2] - a[2], vx = p2[0] - a[0], vy = p2[1] - a[1], vz = p2[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const i0 = b.count, arr = Array.isArray(cols);
  for (let i = 0; i < P.length; i++) b.vert(P[i][0], P[i][1], P[i][2], nx, ny, nz, arr ? cols[i] : cols);
  for (let k = 1; k + 1 < P.length; k++) if (flip) b.tri(i0, i0 + k + 1, i0 + k); else b.tri(i0, i0 + k, i0 + k + 1);
}

// las herramientas de dibujo sobre el marco, a partir de la altura del suelo
function kit(y0) {
  const P = (s, t, y) => [X(s, t), y0 + y, Z(s, t)];
  const H = (hs, hy, ht) => [hs * CA - ht * SA, hy, hs * SA + ht * CA];
  const UP = [0, 1, 0], DOWN = [0, -1, 0];
  const bx = (bb, s0, s1, t0, t1, ya, yb, col) => bb.addGeometry(PRIM.box, M(X((s0 + s1) / 2, (t0 + t1) / 2), y0 + (ya + yb) / 2, Z((s0 + s1) / 2, (t0 + t1) / 2), s1 - s0, yb - ya, t1 - t0, -ANG), col);
  const cy = (bb, s, t, ya, yb, r, col, prim = PRIM.cyl8) => bb.addGeometry(prim, M(X(s, t), y0 + (ya + yb) / 2, Z(s, t), r * 2, yb - ya, r * 2), col);
  const wall = (bb, s0, t0, s1, t1, ya, yb, ca, cb, hint) => poly(bb, [P(s0, t0, ya), P(s1, t1, ya), P(s1, t1, yb), P(s0, t0, yb)], [C(ca), C(ca), C(cb), C(cb)], hint);
  // tapa plana de un contorno cualquiera (hacia arriba o hacia abajo)
  const cap = (bb, R, y, col, up = true) => {
    const { pts, tris } = triangulateFlat(flatOf(R)), c = C(col), base = bb.count;
    for (const p of pts) bb.vert(p.x, y0 + y, p.y, 0, up ? 1 : -1, 0, c);
    for (const t of tris) if (up) bb.tri(base + t[0], base + t[1], base + t[2]); else bb.tri(base + t[0], base + t[2], base + t[1]);
  };
  // la normal hacia afuera de cada lado
  const outN = (R, i, A) => { const p = R[i], q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return H((A * (q[1] - p[1])) / l, 0, (-A * (q[0] - p[0])) / l); };
  // pared lisa a lo largo de un contorno
  const ringWall = (bb, R, ya, yb, ca, cb = ca, inward = false) => { const A = (area(R) > 0 ? 1 : -1) * (inward ? -1 : 1); for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; wall(bb, p[0], p[1], q[0], q[1], ya, yb, ca, cb, outN(R, i, A)); } };
  // franja plana entre dos contornos de igual número de puntos
  const strip = (bb, Ri, Ro, y, col, up = true) => { const c = C(col); for (let i = 0; i < Ri.length; i++) { const j = (i + 1) % Ri.length; poly(bb, [P(Ri[i][0], Ri[i][1], y), P(Ro[i][0], Ro[i][1], y), P(Ro[j][0], Ro[j][1], y), P(Ri[j][0], Ri[j][1], y)], c, up ? UP : DOWN); } };
  // faja: canto de afuera, tapa y fondo entre el contorno de adentro y el de afuera
  const band = (bb, Ri, Ro, ya, yb, top = WHITE, side = WHITE, bottom = WHITE2) => { strip(bb, Ri, Ro, yb, top, true); strip(bb, Ri, Ro, ya, bottom, false); ringWall(bb, Ro, ya, yb, side); };
  // vidrio por paneles a lo largo de un contorno: antepecho, paño con degradado y algunas oficinas con la luz prendida
  const glass = (bb, gl, R, ya, yb, o) => {
    const A = area(R) > 0 ? 1 : -1, pw = o.panel || 1.5, sill = o.sill ?? 0.85; let k = 0;
    for (let i = 0; i < R.length; i++) {
      const p = R[i], q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / pw)), hn = outN(R, i, A);
      if (o.skip && o.skip((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) continue;
      for (let j = 0; j < n; j++, k++) {
        const a = [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n], c = [p[0] + ((q[0] - p[0]) * (j + 1)) / n, p[1] + ((q[1] - p[1]) * (j + 1)) / n];
        const dark = k % 2 ? 0.07 : 0, c1 = mixC(o.c1, '#000000', dark), c2 = mixC(o.c2, '#000000', dark);
        if (sill > 0) { const cs = o.lou && o.rnd() < o.lou ? '#59666b' : o.c0; wall(bb, a[0], a[1], c[0], c[1], ya, ya + sill, cs, cs, hn); }
        poly(bb, [P(a[0], a[1], ya + sill), P(c[0], c[1], ya + sill), P(c[0], c[1], yb), P(a[0], a[1], yb)], [c1, c1, c2, c2], hn);
        if (gl && o.rnd() < (o.lit ?? 0.2)) {
          const e = 0.05, Q = (pt, y) => { const v = P(pt[0], pt[1], y); return [v[0] + hn[0] * e, v[1], v[2] + hn[2] * e]; };
          poly(gl, [Q(a, ya + sill + 0.1), Q(c, ya + sill + 0.1), Q(c, yb - 0.35), Q(a, yb - 0.35)], [c1, c1, c2, c2], hn);
        }
      }
    }
  };
  return { P, H, UP, DOWN, bx, cy, wall, cap, ringWall, strip, band, glass, y0 };
}
const baseY = (pts) => { let y = -Infinity; for (const [s, t] of pts) y = Math.max(y, heightAt(X(s, t), Z(s, t))); return y; };
const isLow = (north) => !!north.lowSpec || (north.world.facadeQ ?? 1) < 1;
function finish(north, g, b, gl, glassB) {
  g.add(north.mesh(b));
  if (!gl.empty) g.add(new THREE.Mesh(gl.build(), glowMat));
  if (glassB && !glassB.empty) {
    const gm = new THREE.Mesh(glassB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.36, depthWrite: false }));
    gm.userData.own = true; gm.renderOrder = 2;
    g.add(gm);
  }
  return g;
}
// equipo de aire en un techo
function ac(K, b, s, t, y) { K.bx(b, s, s + 1.7, t, t + 1.1, y, y + 1.0, '#d5d7d9'); K.cy(b, s + 0.85, t + 0.55, y + 1.0, y + 1.06, 0.42, '#5b6064'); }
// puestos de parqueo pintados: una fila de n puestos de ancho pw a lo largo de s (dir 's') o de t (dir 't')
function stalls(K, b, s, t, n, dir, depth = 5.0, pw = 2.6) {
  for (let i = 0; i <= n; i++) {
    if (dir === 't') K.bx(b, s - depth / 2, s + depth / 2, t + i * pw - 0.06, t + i * pw + 0.06, 0.05, 0.085, '#eeeeea');
    else K.bx(b, s + i * pw - 0.06, s + i * pw + 0.06, t - depth / 2, t + depth / 2, 0.05, 0.085, '#eeeeea');
  }
}

// ======================= Los Arcos Plaza (el del sur) =======================
function build1(north, h, R) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), gb = new Builder();
  const low = isLow(north), K = kit(baseY([[0, 36], [-36, 20], [30, 50], [45, 40], [-20, 58]]));
  const { P, H, UP, bx, cy, wall, cap, ringWall, strip, band, glass, y0 } = K;
  const { G, Y2, YT, F, NF, s0, t0, t1 } = A1;
  const rnd = rng(1601), NORTH = H(0, 0, -1), SOUTH = H(0, 0, 1), EAST = H(1, 0, 0), WEST = H(-1, 0, 0);
  const pw = low ? 3 : 1.5;

  // ---- la explanada del sur de la manzana: adoquín claro, el parqueo del frente y el de la Av. Los Arcos ----
  cap(b, [[-41.0, 10.5], [50.2, 10.5], [50.2, 50.5], [41.5, 59.4], [-41.2, 59.4]], 0.05, PAVE);
  ringWall(b, [[-41.0, 10.5], [50.2, 10.5], [50.2, 50.5], [41.5, 59.4], [-41.2, 59.4]], -0.6, 0.05, PAVE);
  bx(b, 38.5, 49.0, 10.5, 47, 0.05, 0.075, ASPH);
  bx(b, -34, 30, 54.1, 59.2, 0.05, 0.075, ASPH);
  stalls(K, b, 46.4, 14.2, 11, 't');
  stalls(K, b, -29.5, 56.7, 22, 's');
  const toW = Math.atan2(-SA, -CA), toS = Math.atan2(CA, -SA);
  for (const i of [0, 1, 3, 4, 6, 8, 9]) parkedCar(b, X(46.4, 14.2 + (i + 0.5) * 2.6), y0 + 0.05, Z(46.4, 14.2 + (i + 0.5) * 2.6), toW);
  for (const i of [0, 2, 3, 5, 6, 9, 11, 12, 14, 16, 17, 20]) parkedCar(b, X(-29.5 + (i + 0.5) * 2.6, 56.7), y0 + 0.05, Z(-29.5 + (i + 0.5) * 2.6, 56.7), toS);
  for (const [a, c, d, e] of HEDGES) if (d > 10.5) { bx(b, a, c, d, e, 0, 0.35, WHITE2); bx(b, a + 0.05, c - 0.05, d + 0.05, e - 0.05, 0.35, 1.0, HEDGE); }
  // palmeras: las del frente y las de la esquina del redondel
  for (const [s, t, k] of [[-24, 53.4, 0.95], [-12, 53.4, 0.85], [4, 53.4, 1.0], [16, 53.4, 0.9], [27, 53.6, 0.95], [38.5, 51.5, 1.05], [43, 47.5, 0.9]]) {
    bx(b, s - 0.9, s + 0.9, t - 0.9, t + 0.9, 0.05, 0.3, WHITE2); bx(b, s - 0.75, s + 0.75, t - 0.75, t + 0.75, 0.3, 0.36, '#6b5a43');
    palm(b, X(s, t), y0 + 0.3, Z(s, t), k);
  }
  for (const [s, t] of [[37.6, 20], [37.6, 42], [-33, 55.6], [32, 55.6]]) lamp(b, gl, X(s, t), y0 + 0.05, Z(s, t), 5.5);

  // ---- los cinco pisos de oficinas: vidrio celeste con una línea blanca en cada entrepiso ----
  for (let k = 0; k < NF; k++) {
    const ya = Y2 + k * F;
    glass(b, gl, R, ya, ya + F, { c0: '#6aaab6', c1: '#86c2cb', c2: '#d0ecee', panel: pw, rnd, lit: 0.17, lou: 0.14, skip: (s) => s < -35 });
    if (k > 0) band(b, R, offset(R, 0.3), ya - 0.25, ya + 0.25);
  }
  // el marco blanco: la cornisa de arriba y el canto oeste, de piso a techo, con su tira de ventanas
  band(b, offset(R, -0.35), offset(R, 0.45), YT - 0.1, YT + 1.25, WHITE, WHITE, WHITE);
  ringWall(b, offset(R, -0.35), YT, YT + 1.25, WHITE2, WHITE2, true);
  bx(b, s0, -35.2, t0 - 0.45, t1 + 0.45, 0, YT + 1.25, WHITE);
  for (let k = 0; k <= NF; k++) {
    const ya = (k ? Y2 + (k - 1) * F : G) + 0.9;
    for (const t of [21, 39]) {
      wall(b, s0 - 0.03, t, s0 - 0.03, t + 8, ya, ya + 1.9, '#4a7f90', '#9ccbd4', WEST);
      if (rnd() < 0.3) wall(gl, s0 - 0.07, t + 0.2, s0 - 0.07, t + 7.8, ya + 0.1, ya + 1.8, '#86c2cb', '#c9e6ea', WEST);
    }
  }
  // ---- el segundo piso, retirado: vidrio más oscuro, la losa ancha con su baranda de vidrio y el alero de arriba ----
  const R2i = offset(R, -1.7), deck = offset(R, 1.5);
  glass(b, gl, R2i, G, Y2, { c0: '#4f8d9c', c1: '#62a3b1', c2: '#a9d6dc', panel: pw, sill: 0.5, rnd, lit: 0.3, skip: (s) => s < -33.5 });
  band(b, R2i, deck, G - 0.42, G + 0.06, '#d2d0c8');
  band(b, R2i, offset(R, 0.5), Y2 - 0.4, Y2 + 0.12);
  if (!low) {
    const rail = offset(R, 1.38), A = area(rail) > 0 ? 1 : -1;
    for (let i = 0; i < rail.length; i++) {
      const p = rail[i], q = rail[(i + 1) % rail.length]; if (p[0] < -34 || q[0] < -34) continue;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, hn = H((A * (q[1] - p[1])) / l, 0, (-A * (q[0] - p[0])) / l);
      wall(gb, p[0], p[1], q[0], q[1], G + 0.1, G + 1.1, '#bfe6ea', '#e6f7f8', hn);
      wall(gb, q[0], q[1], p[0], p[1], G + 0.1, G + 1.1, '#bfe6ea', '#e6f7f8', [-hn[0], 0, -hn[2]]);
    }
    band(b, offset(rail, -0.04), offset(rail, 0.04), G + 1.08, G + 1.13, STEEL, STEEL, STEEL);
  }
  // ---- la planta baja: vitrinas retiradas, iluminadas de noche, y las columnas redondas ----
  const R0 = offset(R, -2.6);
  glass(b, null, R0, 0.05, G - 0.42, { c0: '#3b3f44', c1: '#5a93a2', c2: '#a9d4da', panel: low ? 4.4 : 2.2, sill: 0.35, rnd, skip: (s) => s < -32 });
  { // la luz de los locales y la franja de rótulos
    const A = area(R0) > 0 ? 1 : -1, e = 0.06;
    for (let i = 0; i < R0.length; i++) {
      const p = R0[i], q = R0[(i + 1) % R0.length]; if ((p[0] + q[0]) / 2 < -32) continue;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ns = (A * (q[1] - p[1])) / l, nt = (-A * (q[0] - p[0])) / l;
      wall(gl, p[0] + ns * e, p[1] + nt * e, q[0] + ns * e, q[1] + nt * e, 0.5, G - 1.6, '#a3c9cc', '#dcebe2', H(ns, 0, nt));
    }
  }
  for (const [s, t] of cols1(R)) cy(b, s, t, 0.05, G - 0.42, 0.4, WHITE, low ? PRIM.cyl8 : PRIM.cyl12);
  bx(b, s0, -32, t0 - 0.2, t1 + 0.2, 0, G, WHITE); // el fondo oeste de la planta baja, cerrado
  // la entrada, al centro del frente sur: dintel blanco, puertas y letrero
  bx(b, -6.5, 2.5, t1 - 2.75, t1 - 2.45, 0.05, 3.6, '#2b4c59');
  bx(b, -6.8, 2.8, t1 - 2.8, t1 - 2.3, 3.6, 4.0, WHITE);
  for (const s of [-6.8, -2.15, 2.5]) bx(b, s, s + 0.3, t1 - 2.8, t1 - 2.3, 0.05, 3.6, WHITE);
  bx(gl, -6.3, 2.3, t1 - 2.44, t1 - 2.4, 0.4, 3.3, '#d9e8dc');
  const signAt = (text, wd, ht, s, t, y, hn, o) => { const [x, , z] = P(s, t, 0); g.add(h.put(h.sign(text, wd, ht, o), x, y0 + y, z, hn[0], hn[2])); };
  signAt('LOS ARCOS PLAZA', 9.5, 1.05, -2, t1 + 1.55, G - 0.16, SOUTH, { bg: '#f2f2ee', fg: '#2e5d7a' });
  const eastS = Math.max(...R.map((p) => p[0]));
  signAt('LOS ARCOS PLAZA', 8, 0.9, eastS + 1.55, 34, G - 0.16, EAST, { bg: '#f2f2ee', fg: '#2e5d7a' });
  // rótulos de los locales, genéricos
  [['FARMACIA', -24, '#1f7a4d'], ['CAFETERÍA', -13, '#6b4a2f'], ['ÓPTICA', 9, '#2e5d7a'], ['LABORATORIO', 20, '#8a2f3d']].forEach(([text, s, bg]) => signAt(text, 5.2, 0.7, s, t1 - 2.5, 3.85, SOUTH, { bg, fg: '#ffffff' }));

  // ---- el núcleo blanco del norte, con sus ventanas verticales; sube sobre la azotea ----
  const [c0, c1, d0, d1] = CORE1, YC = YT + 4.2;
  bx(b, c0, c1, d0, d1, 0, YC, WHITE);
  bx(b, c0 - 0.3, c1 + 0.3, d0 - 0.3, d1 + 0.3, YC, YC + 0.3, WHITE2);
  for (let k = 0; k <= NF; k++) {
    const ya = (k ? Y2 + (k - 1) * F : G) + 0.8;
    for (const s of [c0 + 1.6, c0 + 4.6, c0 + 7.6, c0 + 10.3]) {
      wall(b, s, d0 - 0.03, s + 1.1, d0 - 0.03, ya, ya + 2.1, '#2a4452', '#5f8496', NORTH);
      if (rnd() < 0.25) wall(gl, s + 0.08, d0 - 0.07, s + 1.02, d0 - 0.07, ya + 0.1, ya + 2.0, '#5f8496', '#9cc0cc', NORTH);
    }
    for (const t of [d0 + 1.0, d0 + 3.4, d0 + 5.7]) wall(b, c1 + 0.03, t, c1 + 0.03, t + 1.1, ya, ya + 2.1, '#2a4452', '#5f8496', EAST);
  }
  wall(b, c0 + 4, d0 - 0.03, c0 + 9, d0 - 0.03, 0.05, 3.2, '#22282c', '#3a4248', NORTH); // la puerta de servicio

  // ---- la azotea: losa clara, franja verde por el borde, el cuarto de máquinas y los equipos ----
  cap(b, offset(R, -0.35), YT + 0.02, '#c9c8c0');
  strip(b, offset(R, -4.6), offset(R, -1.4), YT + 0.06, GRASS);
  bx(b, -24, 10, 26, 43, YT, YT + 3.1, '#e7e6e0'); bx(b, -24.4, 10.4, 25.6, 43.4, YT + 3.1, YT + 3.35, '#bfc0bb');
  bx(b, -14, 2, 29, 40, YT + 3.35, YT + 4.6, '#dcdbd5');
  for (const [s, t] of [[-21, 27.5], [-17, 27.5], [-8, 41], [0, 41.2], [5, 28]]) ac(K, b, s, t, YT + 3.35);
  for (const [s, t] of [[14, 24], [17, 24.3], [14, 44], [-30, 26], [-30, 30], [-30, 40]]) ac(K, b, s, t, YT + 0.02);
  return finish(north, g, b, gl, gb);
}

// ======================= Los Arcos Plaza 2 (el del norte) y el cuerpo bajo =======================
function build2(north, h, R) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), gb = new Builder();
  const low = isLow(north), K = kit(baseY([[0, -30], [-30, -50], [36, -40], [45, 0], [-20, 0]]));
  const { P, H, UP, bx, cy, wall, cap, ringWall, strip, band, glass, y0 } = K;
  const { G, F, NF, YT, YR } = A2;
  const rnd = rng(1602), NORTH = H(0, 0, -1), SOUTH = H(0, 0, 1), EAST = H(1, 0, 0), WEST = H(-1, 0, 0);
  const pw = low ? 3.2 : 1.6;

  // ---- la explanada del norte de la manzana, el parqueo del frente y el pasaje entre los dos edificios ----
  const north_lot = [[-34, -57.6], [50.2, -57.6], [50.2, 10.5], [-41.0, 10.5], [-37.5, -53]];
  cap(b, north_lot, 0.05, PAVE); ringWall(b, north_lot, -0.6, 0.05, PAVE);
  bx(b, 40.5, 49.0, -55, 10.5, 0.05, 0.075, ASPH);
  bx(b, -5, 40.5, 6.2, 10.5, 0.05, 0.075, ASPH); // la entrada de carros entre los dos edificios
  stalls(K, b, 46.4, -52, 8, 't'); stalls(K, b, 46.4, -8.4, 4, 't');
  const toW = Math.atan2(-SA, -CA);
  for (const i of [0, 2, 3, 5, 7]) parkedCar(b, X(46.4, -52 + (i + 0.5) * 2.6), y0 + 0.05, Z(46.4, -52 + (i + 0.5) * 2.6), toW);
  for (const i of [0, 1, 3]) parkedCar(b, X(46.4, -8.4 + (i + 0.5) * 2.6), y0 + 0.05, Z(46.4, -8.4 + (i + 0.5) * 2.6), toW);
  for (const [a, c, d, e] of HEDGES) if (d < 10.5) { bx(b, a, c, d, e, 0, 0.35, WHITE2); bx(b, a + 0.05, c - 0.05, d + 0.05, e - 0.05, 0.35, 1.0, HEDGE); }
  for (const [s, t, k] of [[41.5, -55.2, 0.9], [41.5, -27.5, 0.95], [42, 7.6, 0.85], [-2, 9, 0.8]]) {
    bx(b, s - 0.9, s + 0.9, t - 0.9, t + 0.9, 0.05, 0.3, WHITE2); bx(b, s - 0.75, s + 0.75, t - 0.75, t + 0.75, 0.3, 0.36, '#6b5a43');
    palm(b, X(s, t), y0 + 0.3, Z(s, t), k);
  }
  for (const [s, t] of [[40.2, -42], [40.2, 1]]) lamp(b, gl, X(s, t), y0 + 0.05, Z(s, t), 5.5);

  // ---- cinco pisos: el vidrio azul y, en cada entrepiso, la faja blanca gruesa que vuela y da la vuelta ----
  const Ro = offset(R, 1.2);
  for (let k = 0; k < NF; k++) glass(b, gl, R, G + k * F, G + (k + 1) * F, { c0: '#3d7590', c1: '#4f8ba6', c2: '#a6d3e1', panel: pw, sill: 0.75, rnd, lit: 0.18 });
  for (let j = 0; j <= NF; j++) {
    const y = G + j * F, ya = y - (j ? 0.5 : 0.45), yb = y + (j ? 0.8 : 0.3);
    band(b, R, j ? Ro : offset(R, 1.45), ya, yb);
    if (!low && j) { // las líneas finas de la faja
      const Rl = offset(R, 1.215);
      for (const dy of [0.3, 0.62, 0.94]) ringWall(b, Rl, ya + dy, ya + dy + 0.05, '#b7bcc0');
    }
  }
  // ---- la terraza y el último piso, retirado, con su losa volada ----
  cap(b, R, YT + 0.03, '#bdbab2');
  const RT = offset(R, -3.3), RTo = offset(RT, 1.25);
  glass(b, gl, RT, YT, YR, { c0: '#3d7590', c1: '#5390a8', c2: '#abd6e2', panel: pw, sill: 0.4, rnd, lit: 0.3 });
  band(b, offset(RT, -0.3), RTo, YR, YR + 0.4);
  cap(b, RTo, YR + 0.4, '#d6d5cf');
  if (!low) { // baranda de vidrio sobre la faja de la terraza
    const rail = offset(R, 1.05), A = area(rail) > 0 ? 1 : -1;
    for (let i = 0; i < rail.length; i++) {
      const p = rail[i], q = rail[(i + 1) % rail.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, hn = H((A * (q[1] - p[1])) / l, 0, (-A * (q[0] - p[0])) / l);
      wall(gb, p[0], p[1], q[0], q[1], YT + 0.8, YT + 1.35, '#bfe6ea', '#e6f7f8', hn);
      wall(gb, q[0], q[1], p[0], p[1], YT + 0.8, YT + 1.35, '#bfe6ea', '#e6f7f8', [-hn[0], 0, -hn[2]]);
    }
  }
  // macetas con verde y mesas con sombrilla en la terraza del ala
  for (const [s, t] of along(offset(R, -1.4), 9.5, 4)) { bx(b, s - 0.55, s + 0.55, t - 0.55, t + 0.55, YT, YT + 0.6, WHITE); b.addGeometry(PRIM.ico, M(X(s, t), y0 + YT + 1.05, Z(s, t), 1.3, 1.0, 1.3, s), rnd() < 0.5 ? '#4f8a3f' : '#5d9a48'); }
  // ---- el techo: el núcleo con su losa, paneles solares y equipos ----
  const YC = YR + 0.4;
  bx(b, 8, 22, -49, -37.5, YC, YC + 3.2, WHITE); bx(b, 6.2, 23.8, -50.6, -35.9, YC + 3.2, YC + 3.5, WHITE2);
  bx(b, 12, 26, -20, -8, YC, YC + 2.4, '#e9e8e2'); bx(b, 11.4, 26.6, -20.6, -7.4, YC + 2.4, YC + 2.65, WHITE2);
  for (let t = -48; t <= -33.5; t += 2.9) b.addGeometry(PRIM.box, M(X(-13, t), y0 + YC + 0.55, Z(-13, t), 30, 0.08, 1.9, -ANG, 0.21), '#1f3a63');
  for (const [s, t] of [[-27, -30.5], [-22, -30.3], [-10, -30.5], [3, -31], [27, -47], [27, -42], [18, -28], [22, -3], [14, -2]]) ac(K, b, s, t, YC);

  // ---- la planta baja: vitrinas retiradas, columnas, la marquesina gris de la entrada y los letreros ----
  const R0 = offset(R, -2.2);
  glass(b, null, R0, 0.05, G - 0.45, { c0: '#3b3f44', c1: '#4f88a0', c2: '#a0cfdb', panel: low ? 4.6 : 2.3, sill: 0.35, rnd });
  { const A = area(R0) > 0 ? 1 : -1, e = 0.06;
    for (let i = 0; i < R0.length; i++) {
      const p = R0[i], q = R0[(i + 1) % R0.length]; if ((p[1] + q[1]) / 2 < -50 || (p[0] + q[0]) / 2 < -28) continue; // el fondo (norte y oeste) queda apagado
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ns = (A * (q[1] - p[1])) / l, nt = (-A * (q[0] - p[0])) / l;
      wall(gl, p[0] + ns * e, p[1] + nt * e, q[0] + ns * e, q[1] + nt * e, 0.5, G - 1.6, '#a3c9cc', '#dcebe2', H(ns, 0, nt));
    }
  }
  for (const [s, t] of cols2(R)) cy(b, s, t, 0.05, G - 0.45, 0.38, WHITE, low ? PRIM.cyl8 : PRIM.cyl12);
  bx(b, 36.5, 45, -24.5, -9.5, 3.75, 4.0, '#8d9296'); bx(b, 36.5, 45, -24.5, -9.5, 3.6, 3.75, '#6d7276');
  for (const [s, t] of CANOPY2) cy(b, s, t, 0.05, 3.6, 0.16, '#8d9296', PRIM.cyl8);
  for (const t of [-21, -17, -13]) bx(gl, 40, 40.4, t - 0.2, t + 0.2, 3.54, 3.6, '#fff3d0');
  bx(b, 36.9, 37.2, -19.5, -14.5, 0.05, 3.5, '#2b4c59'); // las puertas
  const signAt = (text, wd, ht, s, t, y, hn, o) => { const [x, , z] = P(s, t, 0); g.add(h.put(h.sign(text, wd, ht, o), x, y0 + y, z, hn[0], hn[2])); };
  signAt('LOS ARCOS PLAZA 2', 9, 0.8, 45.06, -17, 3.86, EAST, { bg: '#8d9296', fg: '#ffffff' });
  signAt('LOS ARCOS PLAZA 2', 9.5, 0.62, 19.5, 6.52, G - 0.08, SOUTH, { bg: '#f2f2ee', fg: '#2e5d7a' });

  // ---- el cuerpo bajo del oeste: locales con vitrina hacia el pasaje, terraza redonda, césped y tragaluz ----
  const [a0, a1, e0, e1, AH] = ANNEX;
  bx(b, a0, a1, e0, e1, 0, AH, '#ecece7');
  { const Ra = [[a0 - 0.2, e0], [a1 + 0.35, e0], [a1 + 0.35, e1 + 0.35], [a0 - 0.2, e1 + 0.35]]; band(b, offset(Ra, -0.35), Ra, AH - 0.35, AH + 0.75, WHITE, WHITE, WHITE); ringWall(b, offset(Ra, -0.35), AH, AH + 0.75, WHITE2, WHITE2, true); }
  for (let t = -22; t < e1 - 2; t += 3.6) { wall(b, a1 + 0.03, t, a1 + 0.03, t + 3.0, 0.3, 3.7, '#33667b', '#86bccb', EAST); wall(gl, a1 + 0.07, t + 0.1, a1 + 0.07, t + 2.9, 0.5, 3.3, '#a3c9cc', '#dcebe2', EAST); }
  for (let s = a0 + 1.5; s < a1 - 3; s += 3.6) { wall(b, s, e1 + 0.03, s + 3.0, e1 + 0.03, 0.3, 3.7, '#33667b', '#86bccb', SOUTH); wall(gl, s + 0.1, e1 + 0.07, s + 2.9, e1 + 0.07, 0.5, 3.3, '#a3c9cc', '#dcebe2', SOUTH); }
  for (let t = -22; t < e1 - 2; t += 4.5) wall(b, a0 - 0.03, t, a0 - 0.03, t + 2.2, 1.6, 3.4, '#2a4452', '#5f8496', WEST);
  bx(b, a0 + 0.3, a1 - 0.3, e0 + 0.3, e1 - 0.3, AH, AH + 0.12, '#b9b6ad');
  bx(b, a0 + 1, -21, -12, 9.5, AH + 0.12, AH + 0.2, GRASS); bx(b, -14, a1 - 1, -23, -15, AH + 0.12, AH + 0.2, GRASS);
  cy(b, -24, 2.5, AH + 0.12, AH + 0.42, 5.0, '#a8794f', PRIM.cyl16); cy(b, -24, 2.5, AH + 0.42, AH + 0.46, 3.4, '#c9c4b8', PRIM.cyl16);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, s = -24 + Math.cos(a) * 3.9, t = 2.5 + Math.sin(a) * 3.9; cy(b, s, t, AH + 0.42, AH + 1.15, 0.5, '#e9e6de', PRIM.cyl8); }
  bx(b, -19, -11, -9, -1, AH + 0.12, AH + 0.5, WHITE); b.addGeometry(PRIM.cone4, M(X(-15, -5), y0 + AH + 1.3, Z(-15, -5), 10.4, 1.6, 10.4, -ANG + Math.PI / 4), '#8fc0d2'); // el tragaluz
  for (const [s, t] of [[-30, -22], [-26, -22], [-11, 6]]) ac(K, b, s, t, AH + 0.12);
  return finish(north, g, b, gl, gb);
}
