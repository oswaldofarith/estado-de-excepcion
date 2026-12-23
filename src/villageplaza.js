// Village Plaza (Av. Samborondón y Av. Los Arcos, La Puntilla, Samborondón): el centro comercial de la esquina, con la
// calle Monseñor Enrique Julhes a su espalda.
//
// Modelado a mano con las fotos de referencia y la vista aérea, sobre su huella de OpenStreetMap:
// - La torre principal de la esquina sureste: fuste color arena con un arco alto de vidrio en cada cara a la calle,
//   balcón con balaustres, el mirador de ocho lados con tres arquitos por cara y el techo de teja de alero ancho.
// - La segunda torre, más baja, sobre la fachada de la Av. Samborondón, con el portal de la entrada (arco y óculo).
// - La fachada sur de tres pisos: ventanas rectas, el cuerpo de tres ventanas de arco con su techo de teja sobre
//   canes, los aleros de teja entre pisos y los dos pabellones de restaurantes con techo de teja y toldos.
// - Al oeste, el bloque alto del cine con su torrecita, el paño ciego del supermercado con los dos arcos del parqueo
//   y el pabellón de teja de la esquina; atrás, las naves de techo gris, la cúpula de vidrio del patio y la antena.
// - Alrededor: las aceras, la plazoleta de adoquín de la esquina con el muro curvo del nombre, araucarias, palmeras,
//   árboles, setos, faroles y carros de verdad parqueados.
//
// Antes este lugar era una caja genérica (samborondon.js, «village»): ya no se arma allá. Las casas de relleno que
// caían en el lote y en sus retiros se quitan (world.exclusions) y el edificio se arma al acercarse. Las medidas salen
// de las fotos; los letreros son de texto propio y genérico (sin logotipos ni marcas): solo el nombre del centro
// comercial va tal cual, en letras simples.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat, NIGHT } from './fx.js';
import { heightAt } from './terrain.js';
import { palm, tree, lamp, parkedCar } from './oeste.js';

// ---------- el marco del lote: s hacia la Av. Samborondón (este), t hacia la Av. Los Arcos (sur) ----------
const O = [2114, -5715];
const ANG = (3.8 * Math.PI) / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
const X = (s, t) => O[0] + s * CA - t * SA, Z = (s, t) => O[1] + s * SA + t * CA;
export const VILLAGE = { O, ANG, X, Z };

// alturas: tres pisos altos de 6,5 m
const F1 = 6.5, F2 = 13, F3 = 19.5, PAR = 1.1, HS = 17.5;
// la torre principal [s0, s1, t0, t1] y la segunda torre
const TW = [42.5, 57.5, 59, 74], TW2 = [43, 57.5, 31.5, 44.5];
const TWH = 27.6, BEL0 = 28.0, BEL1 = 32.6, APEX = 37.6; // fuste, mirador y cumbrera de la torre principal
const DOME = [28.75, 38, 9.4]; // la cúpula de vidrio [s, t, radio]

// lo que ocupa el edificio (para lo sólido): contorno en (s, t)
const BODY = [[-51.5, -79.3], [9.4, -79.3], [9.4, -45], [22, -45], [22, -37], [32.9, -37], [32.9, -9], [33, -2], [56, -2], [56, 31.5],
  [57.5, 31.5], [57.5, 44.5], [56, 44.5], [56, 59], [57.5, 59], [57.5, 74], [42.5, 74], [42.5, 72], [11, 72], [11, 70.5], [-2, 70.5], [-2, 68],
  [-36, 68], [-36, 66], [-51.5, 66]];
// de dónde se quitan las casas de relleno: el lote y sus retiros hasta las tres calles (sin tocar a los vecinos del norte)
const CLEAR = [[-58, -82], [12, -82], [12, -48], [35, -48], [35, 3], [88, 3], [88, 100], [-58, 100]];

const CREAM = '#efe4cc', CREAM2 = '#e3d6bb', TRIM = '#f7f0df', TAUPE = '#cbb193', TAUPE2 = '#b99e80', PANEL = '#ebe0c9';
const TILE_A = '#b9552f', TILE_B = '#dc8052', SOFFIT = '#d9ccb2', GLASS = '#27323c', GLASS2 = '#3f505d', MULL = '#5d6a73';
const ROOF = '#a2a7aa', ROOF2 = '#8d9397', WOOD = '#4c3a2e', AWN = '#742a2c', AWN_O = '#d87a2c';
const PAVE = '#cfc3ad', BRICK = '#b56b4d', ASPH = '#56585b', GRASS = '#5f9d4b', HEDGE = '#3f7a3a', STEEL = '#b9bdc2';

const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };
const mixC = (a, b, f) => new THREE.Color().copy(C(a)).lerp(C(b), Math.max(0, Math.min(1, f)));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const flatOf = (R) => { const f = []; for (const [s, t] of R) f.push(X(s, t), Z(s, t)); return f; };
const isLow = (north) => !!north.lowSpec || (north.world.facadeQ ?? 1) < 1;

export function villagePlaza(north, h) {
  const w = north.world, lm = north.lm;
  // fuera las casas de relleno del lote, de la franja del parqueo y de la plazoleta
  w.exclusions.push({ x: X(15, 9), z: Z(15, 9), r: 126, p: flatOf(CLEAR) });
  for (const [s, t, r] of [[-22, -40, 52], [-10, 30, 56], [30, 30, 50], [40, 80, 40], [-25, 80, 36]]) w.treeClear.push({ x: X(s, t), z: Z(s, t), r });
  // sólidos: el edificio, los dos pabellones de restaurantes, el muro curvo de la esquina y la base de la antena
  const ring = (R) => north.solid(h.ccw(flatOf(R)));
  const rect = (s0, s1, t0, t1) => ring([[s0, t0], [s1, t0], [s1, t1], [s0, t1]]);
  ring(BODY);
  rect(0.5, 20, 70.5, 79.4); rect(29, 42.5, 72, 79.4);
  rect(73.6, 80, 87, 93);

  const cx = X(8, 4), cz = Z(8, 4);
  north.site('village-plaza', cx, cz, 118, (site) => build(north, h, site));
  // ?en=villageplaza: main.js suma 25 m al este y al sur y arranca en la calle más cercana (la Av. Los Arcos, al sur)
  const st = [X(47, 92) - 25, Z(47, 92) - 25];
  for (const k of ['villageplaza', 'village', 'ccvillageplaza', 'villageplazasamborondon']) lm.pos[k] = st;
  lm.info.push({ key: 'villageplaza', name: 'Village Plaza', short: 'Village Plaza', big: true, r: 130, x: cx, z: cz,
    desc: 'El centro comercial de la esquina de la Av. Samborondón y la Av. Los Arcos, en La Puntilla: la torre de la esquina con su arco de vidrio y su mirador de teja, la segunda torre sobre la avenida, los restaurantes de la planta baja, el supermercado, los cines y la cúpula de vidrio del patio. (Modelado a mano con fotos; el interior y las medidas exactas son aproximados, y los letreros de los locales son genéricos.)' });
}

// polígono plano convexo con su normal hacia «hint»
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
// barra de sección cuadrada entre dos puntos
function strut(b, a, c, r, col) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
  let ux = -dz, uz = dx; const ul = Math.hypot(ux, uz);
  if (ul < 1e-6) { ux = r; uz = 0; } else { ux = (ux / ul) * r; uz = (uz / ul) * r; }
  const vx = (dy * uz) / L, vy = (dz * ux - dx * uz) / L, vz = (-dy * ux) / L;
  const off = [[ux + vx, vy, uz + vz], [vx - ux, vy, vz - uz], [-ux - vx, -vy, -uz - vz], [ux - vx, -vy, uz - vz]];
  for (let i = 0; i < 4; i++) {
    const p = off[i], q = off[(i + 1) % 4];
    poly(b, [[a[0] + p[0], a[1] + p[1], a[2] + p[2]], [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [c[0] + q[0], c[1] + q[1], c[2] + q[2]], [c[0] + p[0], c[1] + p[1], c[2] + p[2]]], col, [p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
  }
}
const baseY = () => { let y = -Infinity; for (const [s, t] of [[0, 0], [-45, -70], [-45, 60], [50, 66], [50, 5], [5, -70], [20, 74], [70, 85]]) y = Math.max(y, heightAt(X(s, t), Z(s, t))); return y; };

function build(north, h, site) {
  const g = new THREE.Group(), b = new Builder(), bt = new Builder(), gl = new Builder();
  const low = isLow(north), rnd = rng(20261223);
  const y0 = baseY();
  const P = (s, t, y) => [X(s, t), y0 + y, Z(s, t)];
  const H = (hs, hy, ht) => [hs * CA - ht * SA, hy, hs * SA + ht * CA];
  const UP = [0, 1, 0], DOWN = [0, -1, 0], EAST = H(1, 0, 0), WEST = H(-1, 0, 0), NORTH = H(0, 0, -1), SOUTH = H(0, 0, 1);
  const bx = (bb, s0, s1, t0, t1, ya, yb, col) => bb.addGeometry(PRIM.box, M(X((s0 + s1) / 2, (t0 + t1) / 2), y0 + (ya + yb) / 2, Z((s0 + s1) / 2, (t0 + t1) / 2), s1 - s0, yb - ya, t1 - t0, -ANG), col);
  const cy = (bb, s, t, ya, yb, r, col, prim = PRIM.cyl8) => bb.addGeometry(prim, M(X(s, t), y0 + (ya + yb) / 2, Z(s, t), r * 2, yb - ya, r * 2), col);
  const wall = (bb, s0, t0, s1, t1, ya, yb, ca, cb, hint) => poly(bb, [P(s0, t0, ya), P(s1, t1, ya), P(s1, t1, yb), P(s0, t0, yb)], [C(ca), C(ca), C(cb), C(cb)], hint);
  const flat = (bb, s0, s1, t0, t1, y, col, up = true) => poly(bb, [P(s0, t0, y), P(s1, t0, y), P(s1, t1, y), P(s0, t1, y)], C(col), up ? UP : DOWN);
  const bar = (bb, a, c, r, col) => strut(bb, P(...a), P(...c), r, C(col));

  // un cuerpo: cuatro paredes con degradado, la losa del techo y su antepecho
  const block = (s0, s1, t0, t1, top, o = {}) => {
    const ca = o.c0 || CREAM2, cb = o.c1 || CREAM, bb = o.b || b, yb = o.y0 ?? -0.6;
    wall(bb, s0, t0, s1, t0, yb, top, ca, cb, NORTH); wall(bb, s0, t1, s1, t1, yb, top, ca, cb, SOUTH);
    wall(bb, s0, t0, s0, t1, yb, top, ca, cb, WEST); wall(bb, s1, t0, s1, t1, yb, top, ca, cb, EAST);
    flat(o.rb || bb, s0, s1, t0, t1, top, o.roof || ROOF);
    if (o.par) { const p = o.par, th = 0.35, c = o.pc || cb; bx(bb, s0, s1, t0, t0 + th, top, top + p, c); bx(bb, s0, s1, t1 - th, t1, top, top + p, c); bx(bb, s0, s0 + th, t0, t1, top, top + p, c); bx(bb, s1 - th, s1, t0, t1, top, top + p, c); }
  };
  // cornisa que da la vuelta a un rectángulo (o solo por los lados pedidos)
  const band = (bb, s0, s1, t0, t1, ya, yb, out, col, sides = 'nsew') => {
    if (sides.includes('n')) bx(bb, s0 - out, s1 + out, t0 - out, t0, ya, yb, col);
    if (sides.includes('s')) bx(bb, s0 - out, s1 + out, t1, t1 + out, ya, yb, col);
    if (sides.includes('w')) bx(bb, s0 - out, s0, t0, t1, ya, yb, col);
    if (sides.includes('e')) bx(bb, s1, s1 + out, t0, t1, ya, yb, col);
  };
  // techo de teja a cuatro aguas sobre un rectángulo, con alero
  const hip = (bb, s0, s1, t0, t1, ye, ya, over) => {
    const a0 = s0 - over, a1 = s1 + over, c0 = t0 - over, c1 = t1 + over, ww = a1 - a0, dd = c1 - c0, cs = (a0 + a1) / 2, ct = (c0 + c1) / 2;
    const hl = Math.max(0, (ww - dd) / 2), hd = Math.max(0, (dd - ww) / 2), r0 = [cs - hl, ct - hd], r1 = [cs + hl, ct + hd];
    const NW = r0, SE = r1, NE = ww >= dd ? r1 : r0, SW = ww >= dd ? r0 : r1, E = C(TILE_A), A = C(TILE_B);
    const q = (pts, hint) => poly(bb, pts.map(([s, t, y]) => P(s, t, y)), pts.map((p) => (p[2] === ye ? E : A)), hint);
    q([[a0, c0, ye], [a1, c0, ye], [...NE, ya], [...NW, ya]], H(0, 1, -1));
    q([[a1, c1, ye], [a0, c1, ye], [...SW, ya], [...SE, ya]], H(0, 1, 1));
    q([[a0, c1, ye], [a0, c0, ye], [...NW, ya], [...SW, ya]], H(-1, 1, 0));
    q([[a1, c0, ye], [a1, c1, ye], [...SE, ya], [...NE, ya]], H(1, 1, 0));
    flat(bb, a0, a1, c0, c1, ye - 0.03, SOFFIT, false);
    wall(bb, a0, c0, a1, c0, ye - 0.28, ye, TILE_A, TILE_A, NORTH); wall(bb, a0, c1, a1, c1, ye - 0.28, ye, TILE_A, TILE_A, SOUTH);
    wall(bb, a0, c0, a0, c1, ye - 0.28, ye, TILE_A, TILE_A, WEST); wall(bb, a1, c0, a1, c1, ye - 0.28, ye, TILE_A, TILE_A, EAST);
  };

  // una cara de fachada, de izquierda a derecha vista desde afuera: u a lo largo, d hacia afuera
  const face = (s0, t0, s1, t1) => {
    const L = Math.hypot(s1 - s0, t1 - t0), ts = (s1 - s0) / L, tt = (t1 - t0) / L, ns = -tt, nt = ts, n = H(ns, 0, nt);
    const st = (u, d = 0) => [s0 + ts * u + ns * d, t0 + tt * u + nt * d];
    const pt = (u, y, d = 0) => { const q = st(u, d); return P(q[0], q[1], y); };
    const f = { L, n, st, pt };
    f.rect = (bb, u0, u1, ya, yb, d, ca, cb = ca) => poly(bb, [pt(u0, ya, d), pt(u1, ya, d), pt(u1, yb, d), pt(u0, yb, d)], [C(ca), C(ca), C(cb), C(cb)], n);
    f.box = (bb, u0, u1, ya, yb, d0, d1, col) => { const a = st(u0, d0), c = st(u1, d1); bx(bb, Math.min(a[0], c[0]), Math.max(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[1], c[1]), ya, yb, col); };
    // arco de medio punto: ancho w, arranque en ys
    f.arch = (bb, uc, ya, ww, ys, d, ca, cb = ca, N = 8) => {
      const r = ww / 2, top = ys + r, pts = [pt(uc - r, ya, d), pt(uc + r, ya, d)], cols = [C(ca), C(ca)];
      for (let k = 0; k <= N; k++) { const a = (Math.PI * k) / N, y = ys + Math.sin(a) * r; pts.push(pt(uc + Math.cos(a) * r, y, d)); cols.push(mixC(ca, cb, (y - ya) / (top - ya))); }
      poly(bb, pts, cols, n);
    };
    // la moldura alrededor de un arco
    f.archBand = (bb, uc, ya, ww, ys, th, d, col, N = 8) => {
      const r = ww / 2;
      f.rect(bb, uc - r - th, uc - r, ya, ys, d, col); f.rect(bb, uc + r, uc + r + th, ya, ys, d, col);
      for (let k = 0; k < N; k++) {
        const a = (Math.PI * k) / N, c = (Math.PI * (k + 1)) / N;
        poly(bb, [pt(uc + Math.cos(a) * r, ys + Math.sin(a) * r, d), pt(uc + Math.cos(a) * (r + th), ys + Math.sin(a) * (r + th), d), pt(uc + Math.cos(c) * (r + th), ys + Math.sin(c) * (r + th), d), pt(uc + Math.cos(c) * r, ys + Math.sin(c) * r, d)], C(col), n);
      }
    };
    f.disc = (bb, uc, yc, r, d, col, N = 14) => { const pts = []; for (let k = 0; k < N; k++) { const a = (2 * Math.PI * k) / N; pts.push(pt(uc + Math.cos(a) * r, yc + Math.sin(a) * r, d)); } poly(bb, pts, C(col), n); };
    // faldón que sale de la pared (alero de teja o toldo): arriba en yt junto a la pared, abajo en yb a «dep» metros
    f.shed = (bb, u0, u1, yt, yb, dep, ca, cb = ca, d0 = 0) => {
      const sl = [n[0] * 0.5, 1, n[2] * 0.5];
      poly(bb, [pt(u0, yt, d0), pt(u1, yt, d0), pt(u1, yb, d0 + dep), pt(u0, yb, d0 + dep)], [C(ca), C(ca), C(cb), C(cb)], sl);
      poly(bb, [pt(u0, yt - 0.16, d0), pt(u1, yt - 0.16, d0), pt(u1, yb - 0.16, d0 + dep), pt(u0, yb - 0.16, d0 + dep)], C(SOFFIT), DOWN);
      f.rect(bb, u0, u1, yb - 0.16, yb, d0 + dep, cb);
      const tx = [st(1)[0] - st(0)[0], st(1)[1] - st(0)[1]], th = H(tx[0], 0, tx[1]);
      poly(bb, [pt(u0, yt, d0), pt(u0, yb, d0 + dep), pt(u0, yb - 0.16, d0 + dep), pt(u0, yt - 0.16, d0)], C(cb), [-th[0], 0, -th[2]]);
      poly(bb, [pt(u1, yt, d0), pt(u1, yb, d0 + dep), pt(u1, yb - 0.16, d0 + dep), pt(u1, yt - 0.16, d0)], C(cb), th);
    };
    return f;
  };
  // ventana: marco claro y vidrio oscuro; algunas quedan con la luz prendida de noche
  let FR = b; // adónde van los marcos: a la malla que se ilumina de noche en las fachadas a la calle
  const win = (f, uc, ya, ww, hh, o = {}) => {
    const fr = o.fr ?? 0.2, lit = rnd() < (o.lit ?? 0.4), bb = lit ? gl : b;
    if (o.arch) {
      f.archBand(FR, uc, ya, ww, ya + hh, fr, 0.07, TRIM); f.rect(FR, uc - ww / 2 - fr, uc + ww / 2 + fr, ya - fr, ya, 0.07, TRIM);
      f.arch(bb, uc, ya, ww, ya + hh, 0.13, GLASS, GLASS2, low ? 5 : 8);
    } else {
      f.rect(FR, uc - ww / 2 - fr, uc + ww / 2 + fr, ya - fr, ya + hh + fr, 0.07, TRIM);
      f.rect(bb, uc - ww / 2, uc + ww / 2, ya, ya + hh, 0.13, GLASS, GLASS2);
    }
    if (!low && !o.plain) { f.rect(b, uc - 0.04, uc + 0.04, ya, ya + hh, 0.17, MULL); f.rect(b, uc - ww / 2, uc + ww / 2, ya + hh * 0.62, ya + hh * 0.62 + 0.07, 0.17, MULL); }
  };
  const signs = [];
  const sg = (f, text, ww, hh, uc, yc, o, d = 0.22) => { const q = f.st(uc, d); signs.push(h.put(h.sign(text, ww, hh, o), X(q[0], q[1]), y0 + yc, Z(q[0], q[1]), f.n[0], f.n[2])); };

  // =====================================================================================================
  // los cuerpos
  // =====================================================================================================
  block(-51.5, 0, -79.3, 19, HS, { par: 0.8 }); // la nave del supermercado
  block(0, 9.4, -79.3, -45, 9, { par: 0.5 }); // el andén de carga
  block(0, 22, -45, -9, HS, { par: 0.8 });
  block(22, 32.9, -37, -9, F2, { par: 0.6 });
  block(0, 33, -9, 19, 21.5, { par: 0.8 }); block(33, 52, -2, 19, 21.5, { par: 0.8 }); // las salas de cine
  block(52, 56, -2, 19, F3, { par: PAR, b: bt, rb: b });
  block(-36, 56, 19, 68, F3, { par: PAR, roof: '#b4b3ab', b: bt, rb: b }); // el cuerpo del centro comercial
  block(11, 56, 68, 72, F3, { par: PAR, roof: '#b4b3ab', b: bt, rb: b });
  block(-2, 11, 58, 70.5, 22.5, { par: 0.7, b: bt, rb: b }); // el bloque alto del cine
  block(-51.5, -36, 19, 66, HS, { par: 0.8 }); // el ala del parqueo
  // techos grises de lámina con sus cumbreras y equipos
  if (!low) {
    for (let s = -45; s < -3; s += 8.4) bx(b, s, s + 0.5, -77.5, 17.5, HS, HS + 0.28, ROOF2);
    for (let t = -4; t < 17; t += 5.2) bx(b, 2, 50, t, t + 0.4, 21.5, 21.75, ROOF2);
    for (const [s, t, ws, wt, hh] of [[-30, -60, 3.2, 2.2, 1.5], [-24, -60, 3.2, 2.2, 1.5], [-18, -20, 2.6, 2.6, 1.8], [6, -30, 3, 2, 1.4], [14, -20, 3, 2, 1.4], [-20, 40, 3.4, 2.4, 1.6], [-12, 40, 3.4, 2.4, 1.6], [-28, 52, 2.6, 2.6, 1.8], [4, 28, 3, 2, 1.5], [44, 10, 3.4, 2.2, 1.5]]) {
      const yr = t < 19 ? (s < 0 || t < -9 ? HS : 21.5) : F3;
      bx(b, s, s + ws, t, t + wt, yr, yr + hh, STEEL); bx(b, s + 0.3, s + ws - 0.3, t + 0.3, t + wt - 0.3, yr + hh, yr + hh + 0.12, '#70767b');
    }
  }
  // cornisas de remate
  band(b, -51.5, 0, -79.3, 19, HS - 0.9, HS - 0.4, 0.3, TRIM, 'nw');
  band(b, -51.5, -36, 19, 66, HS - 0.9, HS - 0.4, 0.3, TRIM, 'ws');
  band(bt, -36, 56, 19, 68, F3 + 0.15, F3 + 0.6, 0.35, TRIM, 'w');
  band(bt, -2, 11, 58, 70.5, 21.6, 22.2, 0.35, TRIM, 'nsew');
  band(b, 0, 52, -9, 19, 20.5, 21.0, 0.3, TRIM, 'e');

  // ---------- el pabellón de teja de la esquina suroeste y la torrecita del cine ----------
  block(-51.5, -38, 45, 58.5, 22.5, { y0: HS - 0.2 });
  band(b, -51.5, -38, 45, 58.5, 21.4, 21.9, 0.3, TRIM);
  hip(b, -51.5, -38, 45, 58.5, 22.5, 25.9, 1.2);
  block(-1, 7, 55, 63, 26, { y0: 22 });
  band(b, -1, 7, 55, 63, 22.9, 23.3, 0.25, TRIM); band(b, -1, 7, 55, 63, 25.5, 25.9, 0.3, TRIM);
  hip(b, -1, 7, 55, 63, 26, 28.9, 1.0);
  for (const f of [face(-1, 63, 7, 63), face(7, 63, 7, 55), face(7, 55, -1, 55), face(-1, 55, -1, 63)]) for (const u of [2, 4, 6]) f.arch(gl, u, 23.6, 0.9, 24.6, 0.06, '#2c2a28', '#3a3632', 5);

  // =====================================================================================================
  // fachada sur
  // =====================================================================================================
  FR = bt;
  // ---- el tramo de tres pisos, entre el bloque del cine y la torre ----
  const fs = face(11, 72, 42.5, 72);
  fs.box(bt, 0, 31.5, F1 - 0.25, F1 + 0.25, 0, 0.32, TRIM);
  fs.box(bt, 0, 19.3, F2 - 0.2, F2 + 0.2, 0, 0.25, TRIM);
  fs.box(bt, 0, 31.5, F3 + 0.15, F3 + 0.6, 0, 0.38, TRIM);
  for (let i = 0; i < 9; i++) win(fs, 1.75 + i * 3.5, 8.0, 1.5, 3.3);
  // el cuerpo de las tres ventanas de arco, con su techo de teja sobre canes y la linterna
  for (const u of [5.5, 10.5, 15.5]) win(fs, u, 14.5, 1.7, 2.9, { arch: true, lit: 0.7 });
  block(13, 30, 63, 72, 20.6, { y0: F3 - 0.2, b: bt, rb: b });
  hip(b, 13, 30, 63, 72, 20.6, 23.3, 1.5);
  for (const u of low ? [2.4, 10.5, 18.6] : [2.4, 6.4, 10.5, 14.6, 18.6]) bar(b, [11 + u, 72.05, 18.7], [11 + u, 73.35, 20.4], 0.11, WOOD);
  bx(b, 20.4, 22.6, 66.4, 68.6, 22.3, 23.9, CREAM); hip(b, 20.4, 22.6, 66.4, 68.6, 23.9, 24.8, 0.45);
  // a la derecha, el paño liso con su alero de teja y el letrero del almacén
  fs.shed(b, 19.6, 31.5, F2 + 0.95, F2 + 0.1, 1.5, TILE_B, TILE_A);
  sg(fs, 'ALMACÉN', 8.6, 2.0, 25.4, 16.4, { bg: '#17181a', fg: '#f4f1ea' });

  // ---- el bloque alto del cine ----
  const fb = face(-2, 70.5, 11, 70.5);
  fb.box(bt, 0, 13, F1 - 0.25, F1 + 0.25, 0, 0.32, TRIM);
  fb.shed(b, 0, 13, F2 + 0.95, F2 + 0.1, 1.5, TILE_B, TILE_A);
  for (const u of [3.4, 9.6]) win(fb, u, 8.0, 1.5, 3.3);
  sg(fb, 'CINES', 6.4, 1.9, 6.5, 16.2, { bg: '', fg: '#2769b0' });
  if (!low) sg(fb, 'BOLICHE', 6.4, 1.5, 6.5, 19.6, { bg: '', fg: '#c23a2c' });

  // ---- el paño ciego del supermercado, con el arco del parqueo ----
  const fw = face(-36, 68, -2, 68);
  fw.box(bt, 11.5, 34, F1 - 0.25, F1 + 0.25, 0, 0.3, TRIM);
  fw.box(bt, 0, 34, 0, 0.9, 0, 0.12, CREAM2);
  fw.archBand(bt, 6.5, 0, 7, 3.6, 0.55, 0.09, TRIM, 10); fw.arch(b, 6.5, 0, 7, 3.6, 0.13, '#1f2226', '#2c3035', 10);
  for (const u of [0.6, 33.4]) fw.box(bt, u - 0.6, u + 0.6, 0, F3 + 0.15, 0, 0.22, CREAM2);
  sg(fw, 'SUPERMERCADO', 18, 2.9, 21, 12.2, { bg: '', fg: '#c8332a' });
  // el ala del parqueo: el otro arco
  const fp = face(-51.5, 66, -36, 66);
  fp.archBand(b, 7.75, 0, 7, 3.6, 0.55, 0.09, TRIM, 10); fp.arch(b, 7.75, 0, 7, 3.6, 0.13, '#1f2226', '#2c3035', 10);
  fp.box(b, 0, 15.5, 0, 0.9, 0, 0.12, CREAM2);
  if (!low) for (const [f, u] of [[fw, 6.5], [fp, 7.75]]) { f.rect(gl, u - 2.6, u + 2.6, 2.6, 2.8, 0.16, '#ffe9b8'); f.box(b, u - 3.2, u + 3.2, 0, 0.14, 0.2, 1.4, '#e8c33a'); }

  // ---- los pabellones de restaurantes de la planta baja, con techo de teja y toldos ----
  const pavilion = (s0, s1, tw, names) => {
    const tf = 79.2, f = face(s0, tf, s1, tf), L = s1 - s0, nb = Math.max(2, Math.round(L / 4.8)), bw = L / nb;
    block(s0, s1, tw, tf - 0.5, 3.7, { c0: '#3a3330', c1: '#4a423d', roof: SOFFIT });
    f.box(b, 0, L, 3.4, 4.0, -0.55, 0.12, CREAM);
    for (let i = 0; i <= nb; i++) f.box(b, i * bw - 0.32, i * bw + 0.32, 0, 3.4, -0.55, 0.1, CREAM);
    for (let i = 0; i < nb; i++) {
      f.rect(rnd() < 0.8 ? gl : b, i * bw + 0.5, (i + 1) * bw - 0.5, 0.35, 2.9, -0.45, '#2b3138', '#46525c');
      f.shed(b, i * bw + 0.45, (i + 1) * bw - 0.45, 3.35, 2.75, 1.25, AWN, '#5d2022', 0.12);
    }
    // el techo de teja baja desde la pared hasta el frente
    const fr = face(s0 - 0.5, tw, s1 + 0.5, tw);
    fr.shed(b, 0, L + 1, 6.1, 4.15, tf + 0.9 - tw, TILE_B, TILE_A);
    names.forEach(([text, i, bg, fg], k) => { if (!low || k === 0) sg(f, text, Math.min(bw - 1, 3.8), 0.62, (i + 0.5) * bw, 3.7, { bg, fg }, 0.16); });
    if (!low) for (let i = 0; i < nb; i++) f.box(gl, (i + 0.5) * bw - 0.12, (i + 0.5) * bw + 0.12, 3.05, 3.25, 0.1, 0.3, '#ffe2a6');
  };
  pavilion(0.5, 20, 70.5, [['PARRILLA', 0, '#7a1f1f', '#ffe9c4'], ['CAFÉ', 2, '#2f4a35', '#f3ead6'], ['PIZZERÍA', 3, '#3a2a22', '#f6d9a0']]);
  pavilion(29, 42.5, 72, [['HELADERÍA', 0, '#2c5f73', '#ffffff'], ['PANADERÍA', 2, '#5a3a22', '#f6e7c6']]);
  // entre los dos, la marquesina de la entrada sur
  fs.rect(gl, 9.6, 17.4, 0.2, 3.7, 0.1, '#2d3740', '#51626e');
  if (!low) for (const u of [11.5, 13.5, 15.5]) fs.rect(b, u - 0.05, u + 0.05, 0.2, 3.7, 0.14, MULL);
  bx(b, 20, 29, 72, 79.8, 3.95, 4.2, '#e4e7e2'); bx(b, 20, 29, 79.6, 79.9, 3.7, 4.35, '#8b8f8c');
  for (const s of [20.4, 28.6]) cy(b, s, 79.4, 0, 3.95, 0.14, '#8b8f8c');
  sg(face(20, 79.9, 29, 79.9), 'VILLAGE PLAZA', 6.4, 0.6, 4.5, 4.03, { bg: '#8b8f8c', fg: '#ffffff' }, 0.04);

  // =====================================================================================================
  // fachada este (Av. Samborondón)
  // =====================================================================================================
  // ---- entre las dos torres ----
  const fe1 = face(56, 59, 56, 44.5);
  fe1.box(bt, 0, 14.5, F2 - 0.2, F2 + 0.2, 0, 0.25, TRIM); fe1.box(bt, 0, 14.5, F3 + 0.15, F3 + 0.6, 0, 0.38, TRIM);
  fe1.shed(b, 0, 14.5, F1 + 0.6, F1 - 0.3, 1.5, TILE_B, TILE_A);
  for (const u of [2.4, 5.6, 8.9, 12.1]) win(fe1, u, 8.0, 1.4, 3.2);
  for (const u of [3.7, 10.8]) fe1.rect(rnd() < 0.7 ? gl : b, u - 2.6, u + 2.6, 0.4, 4.2, 0.1, '#2b3138', '#46525c');
  sg(fe1, 'ALMACÉN', 8, 1.9, 7.25, 16.4, { bg: '#17181a', fg: '#f4f1ea' });
  // ---- el ala norte: locales con toldos naranja, ventanas rectas y ventanitas cuadradas arriba ----
  const fe2 = face(56, 31.5, 56, -2);
  fe2.box(bt, 0, 33.5, F1 - 0.25, F1 + 0.25, 0, 0.3, TRIM); fe2.box(bt, 0, 33.5, F2 - 0.2, F2 + 0.2, 0, 0.25, TRIM); fe2.box(bt, 0, 33.5, F3 + 0.15, F3 + 0.6, 0, 0.38, TRIM);
  const SHOPS = [['BANCO', '#1f4f7a'], ['FARMACIA', '#2f7a4a'], ['ÓPTICA', '#5a3d7a'], ['LIBRERÍA', '#7a4a1f'], ['VIAJES', '#1f6f7a'], ['CAFETERÍA', '#6a2f2a']];
  for (let i = 0; i < 6; i++) {
    const u = 3.2 + i * 5.4;
    fe2.rect(rnd() < 0.75 ? gl : b, u - 2.0, u + 2.0, 0.4, 3.7, 0.1, '#2b3138', '#46525c');
    fe2.shed(b, u - 2.2, u + 2.2, 4.05, 3.3, 1.3, AWN_O, '#b9601c', 0.05);
    if (!low || i % 2 === 0) sg(fe2, SHOPS[i][0], 3.6, 0.7, u, 5.1, { bg: SHOPS[i][1], fg: '#ffffff' }, 0.12);
    win(fe2, u, 8.2, 1.4, 3.0);
    win(fe2, u, 15.4, 1.15, 1.15, { plain: true, lit: 0.3 });
  }
  // el ala corta del norte (da al parqueo del vecino)
  const fn2 = face(56, -2, 33, -2);
  for (const u of [4, 9, 14, 19]) win(fn2, u, 15.4, 1.15, 1.15, { plain: true, lit: 0.2 });
  // la pérgola oscura de la azotea
  { const s0 = 45, s1 = 55.4, t0 = -1.2, t1 = 12, ya = F3, yb = F3 + 3.5;
    for (const s of [s0, s1]) for (const t of [t0, (t0 + t1) / 2, t1]) cy(b, s, t, ya, yb, 0.13, WOOD, PRIM.cyl6);
    for (const t of [t0, t1]) bx(b, s0 - 0.3, s1 + 0.3, t - 0.1, t + 0.1, yb, yb + 0.22, WOOD);
    for (let s = s0; s <= s1 + 0.01; s += low ? 2.6 : 1.3) bx(b, s - 0.06, s + 0.06, t0 - 0.4, t1 + 0.4, yb + 0.22, yb + 0.36, WOOD); }

  // =====================================================================================================
  // la segunda torre y el portal de la entrada este
  // =====================================================================================================
  {
    const [s0, s1, t0, t1] = TW2, top = 26.5;
    block(s0, s1, t0, t1, top, { b: bt, c0: TAUPE2, c1: TAUPE, roof: TAUPE });
    band(bt, s0, s1, t0, t1, F3 + 0.1, F3 + 0.6, 0.3, TRIM); band(bt, s0, s1, t0, t1, 25.5, 26.0, 0.4, TRIM);
    hip(b, s0, s1, t0, t1, top, 30.9, 1.5);
    const fE = face(s1, t1, s1, t0), fS = face(s0, t1, s1, t1), fN = face(s1, t0, s0, t0), fW = face(s0, t0, s0, t1);
    for (const f of [fE, fS, fN, fW]) for (const k of [-1, 0, 1]) win(f, f.L / 2 + k * 3.1, 20.9, 1.5, 2.3, { arch: true, lit: 0.85, plain: true });
    // el portal: cuerpo claro que sale, con el arco de la puerta, el óculo y su alero de teja
    fE.box(bt, 2, 11, -0.6, 13.6, 0, 0.9, PANEL);
    fE.box(bt, 1.7, 11.3, 13.6, 14.0, 0, 1.15, TRIM);
    fE.shed(b, 1.5, 11.5, 15.1, 14.0, 1.9, TILE_B, TILE_A);
    fE.archBand(bt, 6.5, 0, 4.2, 4.6, 0.5, 0.97, TRIM, 10); fE.arch(gl, 6.5, 0.15, 4.2, 4.6, 1.02, '#2d3740', '#566874', 10);
    if (!low) { fE.rect(b, 6.45, 6.55, 0.15, 6.6, 1.06, MULL); fE.rect(b, 4.4, 8.6, 4.55, 4.65, 1.06, MULL); }
    fE.disc(bt, 6.5, 10.3, 1.75, 0.97, TRIM); fE.disc(gl, 6.5, 10.3, 1.3, 1.03, '#2d3740');
    if (!low) { fE.rect(b, 6.46, 6.54, 9.0, 11.6, 1.07, MULL); fE.rect(b, 5.2, 7.8, 10.26, 10.34, 1.07, MULL); }
    for (const u of [2.5, 10.5]) fE.box(bt, u - 0.45, u + 0.45, 0, 13.6, 0.9, 1.1, TRIM);
    sg(fE, 'VILLAGE PLAZA', 6.2, 0.9, 6.5, 7.6, { bg: '', fg: '#7b4a2a' }, 1.0);
  }

  // =====================================================================================================
  // la torre principal de la esquina
  // =====================================================================================================
  {
    const [s0, s1, t0, t1] = TW, cs = (s0 + s1) / 2, ct = (t0 + t1) / 2;
    block(s0, s1, t0, t1, TWH, { b: bt, c0: TAUPE2, c1: TAUPE, roof: TAUPE });
    band(bt, s0, s1, t0, t1, 25.6, 26.3, 0.42, TRIM); band(bt, s0, s1, t0, t1, 27.0, TWH, 0.25, TRIM);
    const fS = face(s0, t1, s1, t1), fE = face(s1, t1, s1, t0), fN = face(s1, t0, s0, t0), fW = face(s0, t0, s0, t1);
    for (const f of [fS, fE]) {
      // el zócalo de la planta baja, su cornisa y el balcón de balaustres
      f.box(bt, -0.8, 15.8, -0.6, F1, 0, 0.8, TAUPE2);
      f.box(bt, -1.0, 16.0, F1, F1 + 0.4, 0, 1.05, TRIM);
      f.arch(gl, 7.5, 0.1, 3.6, 3.3, 0.86, '#2d3740', '#566874', 8); f.archBand(bt, 7.5, 0, 3.6, 3.3, 0.4, 0.83, TRIM, 8);
      for (const u of [2.8, 12.2]) { f.rect(bt, u - 1.35, u + 1.35, 0.7, 4.5, 0.83, TRIM); f.rect(rnd() < 0.6 ? gl : b, u - 1.15, u + 1.15, 0.9, 4.3, 0.87, GLASS, GLASS2); }
      f.box(bt, -0.9, 15.9, F1 + 1.3, F1 + 1.5, 0.85, 1.02, TRIM);
      if (!low) for (let u = -0.6; u < 15.7; u += 0.62) f.box(bt, u - 0.09, u + 0.09, F1 + 0.4, F1 + 1.3, 0.87, 1.0, TRIM);
      else f.rect(b, -0.9, 15.9, F1 + 0.4, F1 + 1.3, 0.94, '#e4dccb');
      // pilastras de las esquinas con su capitel
      for (const u of [1.1, 13.9]) { f.box(bt, u - 1.1, u + 1.1, F1, 25.6, 0, 0.22, TAUPE2); f.box(bt, u - 1.25, u + 1.25, 23.9, 24.5, 0, 0.42, TRIM); }
      // el nicho claro y el arco alto de vidrio
      f.arch(bt, 7.5, F1 + 0.4, 8.8, 20.3, 0.06, PANEL, '#f2e9d6', 12);
      f.archBand(bt, 7.5, F1 + 0.4, 6.0, 19.8, 0.5, 0.13, TRIM, 12);
      f.arch(gl, 7.5, F1 + 0.6, 6.0, 19.8, 0.2, '#1f2a34', '#3b4d5b', 12);
      f.box(bt, 7.5 - 0.35, 7.5 + 0.35, 23.25, 24.1, 0.1, 0.4, TRIM); // la clave del arco
      if (!low) {
        for (const u of [6.5, 8.5]) f.rect(b, u - 0.05, u + 0.05, F1 + 0.6, 22.6, 0.25, MULL);
        for (let y = 9.4; y < 20; y += 2.6) f.rect(b, 4.5, 10.5, y - 0.05, y + 0.05, 0.25, MULL);
        f.rect(b, 4.5, 10.5, 19.75, 19.87, 0.25, MULL);
      }
    }
    // las caras de atrás, lisas con una ventana de arco arriba
    for (const f of [fN, fW]) win(f, 7.5, 21.4, 1.8, 2.4, { arch: true, lit: 0.9, plain: true });
    // el mirador de ocho lados
    const m = 0.5, c = 3.5, a0 = s0 + m, a1 = s1 - m, c0 = t0 + m, c1 = t1 - m;
    const OCT = [[a0 + c, c0], [a1 - c, c0], [a1, c0 + c], [a1, c1 - c], [a1 - c, c1], [a0 + c, c1], [a0, c1 - c], [a0, c0 + c]];
    const grow = (R, d) => R.map(([s, t]) => { const ds = s - cs, dt = t - ct, k = Math.max(Math.abs(ds), Math.abs(dt)), f = (k + d) / k; return [cs + ds * f, ct + dt * f]; });
    const ringWall = (bb, R, ya, yb, ca, cb = ca) => { for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; wall(bb, p[0], p[1], q[0], q[1], ya, yb, ca, cb, H((p[0] + q[0]) / 2 - cs, 0, (p[1] + q[1]) / 2 - ct)); } };
    const cap = (bb, R, y, col, up = true) => poly(bb, R.map(([s, t]) => P(s, t, y)), C(col), up ? UP : DOWN);
    const octBand = (R, ya, yb, out, col) => { const Ro = grow(R, out); ringWall(bt, Ro, ya, yb, col); cap(bt, Ro, yb, col); cap(bt, Ro, ya, col, false); };
    // del cuadrado al octógono: los cuatro chaflanes
    cap(bt, [[s0, t0], [s1, t0], [s1, t1], [s0, t1]], TWH, TAUPE);
    ringWall(bt, OCT, TWH, BEL1, TAUPE, '#d6bea2');
    octBand(OCT, BEL0, BEL0 + 0.45, 0.3, TRIM); octBand(OCT, BEL1 - 0.5, BEL1, 0.35, TRIM);
    const main = [face(a0 + c, c1, a1 - c, c1), face(a1, c1 - c, a1, c0 + c), face(a1 - c, c0, a0 + c, c0), face(a0, c0 + c, a0, c1 - c)];
    for (const f of main) for (const k of [-1, 0, 1]) {
      const u = f.L / 2 + k * 2.15;
      f.archBand(bt, u, 29.15, 1.3, 30.75, 0.16, 0.05, TRIM, 6); f.arch(gl, u, 29.15, 1.3, 30.75, 0.08, '#2e2a26', '#4a4038', 6);
    }
    // el techo de teja, con el alero ancho, y el remate
    const EAVE = grow(OCT, 2.0), ye = BEL1 + 0.05, apex = P(cs, ct, APEX), E = C(TILE_A), A = C(TILE_B);
    for (let i = 0; i < 8; i++) { const p = EAVE[i], q = EAVE[(i + 1) % 8]; poly(b, [P(p[0], p[1], ye), P(q[0], q[1], ye), apex], [E, E, A], H((p[0] + q[0]) / 2 - cs, 3, (p[1] + q[1]) / 2 - ct)); }
    cap(b, EAVE, ye - 0.04, SOFFIT, false); ringWall(b, EAVE, ye - 0.3, ye, TILE_A);
    cy(b, cs, ct, APEX - 0.3, APEX + 1.3, 0.09, '#5a4a3a', PRIM.cyl6);
    b.addGeometry(PRIM.sphere, M(X(cs, ct), y0 + APEX + 0.25, Z(cs, ct), 0.55, 0.55, 0.55), '#7a5a3a');
  }

  FR = b;
  // =====================================================================================================
  // lados oeste y norte: paños ciegos, pilastras, puertas de servicio y andenes
  // =====================================================================================================
  {
    const fW = face(-51.5, -79.3, -51.5, 66), fN = face(9.4, -79.3, -51.5, -79.3);
    for (const [f, step] of [[fW, 12.1], [fN, 12.18]]) {
      for (let u = 0.6; u < f.L; u += step) f.box(b, u - 0.6, u + 0.6, 0, HS - 0.9, 0, 0.2, CREAM2);
      f.box(b, 0, f.L, 0, 0.9, 0, 0.12, CREAM2);
    }
    for (const u of low ? [30, 90] : [18, 42, 66, 90, 114, 138]) { fW.rect(b, u - 1.6, u + 1.6, 0, 3.4, 0.08, '#6f747a', '#8d9399'); }
    sg(fW, 'SUPERMERCADO', 20, 3, 60, 11.5, { bg: '', fg: '#c8332a' });
    if (!low) sg(fW, 'VILLAGE PLAZA', 15, 2.1, 118, 11.5, { bg: '', fg: '#7b4a2a' });
    for (const u of [16, 26, 36, 46]) fN.rect(b, u - 2, u + 2, 0.9, 4.6, 0.08, '#6f747a', '#9ba0a5');
    // el andén de carga del noreste
    const fD = face(9.4, -45, 9.4, -79.3);
    for (const u of [5, 12, 19, 26]) fD.rect(b, u - 2.2, u + 2.2, 1.1, 4.8, 0.08, '#6f747a', '#9ba0a5');
    fD.box(b, 1.5, 30, 0, 1.1, 0, 2.2, '#8f9296');
  }

  // =====================================================================================================
  // la cúpula de vidrio del patio y la cupulita
  // =====================================================================================================
  {
    const [ds, dt, R] = DOME, N = low ? 10 : 16, K = low ? 3 : 5, Hd = 5.6, yb = F3 + 1.1;
    cy(b, ds, dt, F3, F3 + 0.8, R + 2.4, CREAM, PRIM.cyl16); cy(b, ds, dt, F3 + 0.8, yb, R + 0.5, TRIM, PRIM.cyl16);
    const pt = (i, k) => { const a = (2 * Math.PI * i) / N, f = (Math.PI / 2) * (k / K), r = R * Math.cos(f); return P(ds + Math.cos(a) * r, dt + Math.sin(a) * r, yb + Hd * Math.sin(f)); };
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
      const a = (2 * Math.PI * (i + 0.5)) / N, c1 = mixC('#6f97ad', '#c4dbe6', k / K + (i % 2 ? 0.08 : 0)), c2 = mixC('#6f97ad', '#c4dbe6', (k + 1) / K + (i % 2 ? 0.08 : 0));
      const q = k === K - 1 ? [pt(i, k), pt(i + 1, k), pt(i, K)] : [pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1)];
      poly(gl, q, k === K - 1 ? [c1, c1, c2] : [c1, c1, c2, c2], H(Math.cos(a), 0.6 + k, Math.sin(a)));
    }
    if (!low) for (let i = 0; i < N; i += 2) for (let k = 0; k < K; k++) strut(b, pt(i, k), pt(i, k + 1), 0.07, C('#eef2f3'));
    cy(b, ds, dt, yb + Hd - 0.1, yb + Hd + 0.9, 0.12, '#eef2f3', PRIM.cyl6);
    // la cupulita de la azotea, junto a la segunda torre
    const qs = 38.5, qt = 27;
    bx(b, qs - 1.4, qs + 1.4, qt - 1.4, qt + 1.4, F3, F3 + 3.6, TAUPE); band(b, qs - 1.4, qs + 1.4, qt - 1.4, qt + 1.4, F3 + 3.3, F3 + 3.6, 0.2, TRIM);
    for (const f of [face(qs - 1.4, qt + 1.4, qs + 1.4, qt + 1.4), face(qs + 1.4, qt + 1.4, qs + 1.4, qt - 1.4)]) f.arch(gl, 1.4, F3 + 1.2, 1.0, F3 + 2.3, 0.05, '#2e2a26', '#4a4038', 5);
    b.addGeometry(PRIM.hemi, M(X(qs, qt), y0 + F3 + 3.6, Z(qs, qt), 3.0, 3.2, 3.0), '#8a6a52');
    cy(b, qs, qt, F3 + 5.1, F3 + 5.9, 0.06, '#5a4a3a', PRIM.cyl6);
  }

  // =====================================================================================================
  // la antena de celosía, roja y blanca, detrás del centro comercial
  // =====================================================================================================
  {
    const as = 27.5, at = -23, yb = F2 + 0.6, top = 64, hw0 = 2.3, hw1 = 0.45, NB = low ? 7 : 10;
    bx(b, as - 2.9, as + 2.9, at - 2.9, at + 2.9, F2, yb, '#9a9d9f');
    const hw = (y) => hw0 + ((hw1 - hw0) * (y - yb)) / (top - yb), RED = '#d5412f', WHT = '#f0f0ec';
    for (let k = 0; k < NB; k++) {
      const ya = yb + ((top - yb) * k) / NB, yc = yb + ((top - yb) * (k + 1)) / NB, wa = hw(ya), wc = hw(yc), col = k % 2 ? WHT : RED;
      const cor = (wv, y) => [[as - wv, at - wv, y], [as + wv, at - wv, y], [as + wv, at + wv, y], [as - wv, at + wv, y]];
      const A = cor(wa, ya), Cc = cor(wc, yc);
      for (let i = 0; i < 4; i++) {
        bar(b, A[i], Cc[i], 0.11, col);
        bar(b, Cc[i], Cc[(i + 1) % 4], 0.06, col);
        if (!low || i % 2 === 0) bar(b, A[i], Cc[(i + 1) % 4], 0.05, col);
      }
    }
    cy(b, as, at, top, top + 4.5, 0.08, WHT, PRIM.cyl6);
    gl.addGeometry(PRIM.sphere, M(X(as, at), y0 + top + 4.7, Z(as, at), 0.6, 0.6, 0.6), '#ff5a3c');
    for (const [y, a, r] of [[44, 0.6, 1.0], [47.5, 2.6, 0.8], [51, 4.4, 0.9], [40.5, 3.6, 0.7]]) {
      const wv = hw(y) + 0.5;
      b.addGeometry(PRIM.cyl12, M(X(as + Math.cos(a) * wv, at + Math.sin(a) * wv), y0 + y, Z(as + Math.cos(a) * wv, at + Math.sin(a) * wv), r * 2, 0.5, r * 2, -a - ANG, 0, Math.PI / 2), '#e9eaea');
    }
    for (const [y, a] of [[54, 0.8], [54, 2.9], [54, 5.0], [57.5, 1.8], [57.5, 3.9], [57.5, 6.0]]) { const wv = hw(y) + 0.3; bx(b, as + Math.cos(a) * wv - 0.18, as + Math.cos(a) * wv + 0.18, at + Math.sin(a) * wv - 0.18, at + Math.sin(a) * wv + 0.18, y - 1.1, y + 1.1, '#e9eaea'); }
  }

  // =====================================================================================================
  // el suelo: aceras, el patio de autos del parqueo, la franja verde, el parqueo del este y la plazoleta
  // =====================================================================================================
  const gr = (s0, s1, t0, t1, col, y = 0.05) => bx(b, s0, s1, t0, t1, -0.5, y, col);
  gr(-2, 55, 68, 81.0, PAVE); gr(55, 58, 72, 79.6, PAVE); gr(58, 59.7, 72, 77.8, PAVE); gr(56, 60.9, -2, 76, PAVE);
  gr(-50, -2, 66, 81.2, ASPH, 0.04); gr(-47.5, 19, 81.2, 86.5, ASPH, 0.04); // el patio de autos frente a los arcos
  gr(-44, 56.5, 87.3, 96.3, GRASS, 0.07); // la franja verde hacia la Av. Los Arcos
  gr(66.9, 74.2, 9.5, 75.5, ASPH, 0.04); gr(74.2, 83.6, 9.5, 75.5, PAVE); // el parqueo y la acera del este
  gr(66.9, 83.8, 75.5, 97.4, BRICK); gr(63.2, 66.9, 84.8, 97.4, BRICK); gr(56.5, 63.2, 87.3, 97.4, BRICK); // la plazoleta de adoquín
  if (!low) { for (let s = 68; s < 83; s += 3) bx(b, s, s + 0.08, 76, 97, 0.05, 0.06, '#9c5a40'); for (let t = 78; t < 97; t += 3) bx(b, 67, 83.6, t, t + 0.08, 0.05, 0.06, '#9c5a40'); }
  // setos: frente a los restaurantes y a lo largo de la franja verde
  for (const [s0, s1, t0, t1] of [[1, 19.4, 80.2, 80.9], [29.6, 41.8, 80.2, 80.9], [-42, 16, 87.5, 88.3], [22, 55, 87.5, 88.3]]) bx(b, s0, s1, t0, t1, 0, 0.85, HEDGE);
  // el muro curvo de la esquina, con el nombre
  {
    const qs = 86, qt = 99, R = 13.2, a0 = (207 * Math.PI) / 180, a1 = (243 * Math.PI) / 180, N = low ? 5 : 8;
    for (let i = 0; i < N; i++) {
      const a = a0 + ((a1 - a0) * i) / N, c = a0 + ((a1 - a0) * (i + 1)) / N;
      const pa = [qs + Math.cos(a) * R, qt + Math.sin(a) * R], pc = [qs + Math.cos(c) * R, qt + Math.sin(c) * R], pa2 = [qs + Math.cos(a) * (R + 0.6), qt + Math.sin(a) * (R + 0.6)], pc2 = [qs + Math.cos(c) * (R + 0.6), qt + Math.sin(c) * (R + 0.6)];
      const out = H(-Math.cos((a + c) / 2), 0, -Math.sin((a + c) / 2)), inn = [-out[0], 0, -out[2]];
      const edge = i === 0 || i === N - 1 ? 2.3 : 1.7; // los dos pilares de las puntas son más altos
      wall(b, pa[0], pa[1], pc[0], pc[1], -0.3, edge, CREAM2, CREAM, out); wall(b, pa2[0], pa2[1], pc2[0], pc2[1], -0.3, edge, CREAM2, CREAM, inn);
      poly(b, [P(pa[0], pa[1], edge), P(pc[0], pc[1], edge), P(pc2[0], pc2[1], edge), P(pa2[0], pa2[1], edge)], C(TRIM), UP);
      if (i === 0) wall(b, pa[0], pa[1], pa2[0], pa2[1], -0.3, edge, CREAM2, CREAM, H(Math.sin(a), 0, -Math.cos(a)));
      if (i === N - 1) wall(b, pc[0], pc[1], pc2[0], pc2[1], -0.3, edge, CREAM2, CREAM, H(-Math.sin(c), 0, Math.cos(c)));
    }
    const am = (a0 + a1) / 2, ms = qs + Math.cos(am) * (R - 0.08), mt = qt + Math.sin(am) * (R - 0.08), nn = H(-Math.cos(am), 0, -Math.sin(am));
    signs.push(h.put(h.sign('VILLAGE PLAZA', 5.6, 0.95, { bg: '', fg: '#7b3a2a' }), X(ms, mt), y0 + 1.0, Z(ms, mt), nn[0], nn[2]));
    // la jardinera delante del muro, con flores
    for (let i = 0; i < 6; i++) { const a = a0 + ((a1 - a0) * (i + 0.5)) / 6, r = R - 1.3; b.addGeometry(PRIM.ico, M(X(qs + Math.cos(a) * r, qt + Math.sin(a) * r), y0 + 0.35, Z(qs + Math.cos(a) * r, qt + Math.sin(a) * r), 1.5, 0.8, 1.2, a), i % 2 ? '#d8573f' : HEDGE); }
    for (const a of [a0 - 0.02, a1 + 0.02]) gl.addGeometry(PRIM.sphere, M(X(qs + Math.cos(a) * (R + 0.3), qt + Math.sin(a) * (R + 0.3)), y0 + 2.55, Z(qs + Math.cos(a) * (R + 0.3), qt + Math.sin(a) * (R + 0.3)), 0.5, 0.5, 0.5), '#fff1c8');
  }

  // =====================================================================================================
  // árboles, palmeras, faroles y carros
  // =====================================================================================================
  const araucaria = (s, t, hh) => {
    const x = X(s, t), z = Z(s, t);
    b.addGeometry(PRIM.cyl6, M(x, y0 + hh * 0.5, z, 0.42, hh, 0.42), '#5d4a3a');
    const T = low ? 5 : 8;
    for (let k = 0; k < T; k++) { const f = k / (T - 1), y = hh * (0.22 + 0.74 * f), r = (1 - f) * 2.9 + 0.55; b.addGeometry(PRIM.cone8, M(x, y0 + y, z, r * 2, hh * 0.17, r * 2, k * 0.5), k % 2 ? '#2f6b3d' : '#3b7a45'); }
  };
  araucaria(40.2, 77.2, 18); araucaria(59.6, 56.6, 16.5);
  const gy = (s, t) => y0 + 0.05;
  for (const [s, t, sc] of [[58.9, 76.3, 0.95], [24.5, 80.4, 0.8], [-6, 78.5, 0.95], [-20, 78.5, 0.9], [78, 84, 1.0], [70.5, 92.5, 0.9]]) palm(b, X(s, t), gy(s, t), Z(s, t), sc);
  for (let s = -38; s < 55; s += low ? 18 : 9.2) tree(b, X(s, 92.2), gy(s, 92.2), Z(s, 92.2), 1.25 + rnd() * 0.3, rnd() < 0.5 ? '#4f8a3f' : '#5b9646');
  for (let t = 14; t < 74; t += low ? 20 : 10) tree(b, X(79.2, t), gy(79.2, t), Z(79.2, t), 1.3 + rnd() * 0.3, '#4f8a3f');
  for (const [s, t] of [[3, 80.6], [26, 80.6], [44.5, 80.3], [60.3, 66], [60.3, 50], [60.3, 36], [60.3, 20], [60.3, 4], [-30, 80.6], [75.5, 30], [75.5, 58]]) lamp(b, gl, X(s, t), gy(s, t), Z(s, t), 5);
  // apliques en la fachada sur y este
  if (!low) {
    for (let u = 13; u < 34; u += 5.2) fw.box(gl, u - 0.15, u + 0.15, 4.4, 4.9, 0.02, 0.24, '#ffe2a6');
  }
  // carros de verdad: el parqueo del este y el patio frente a los arcos
  const toW = Math.atan2(-SA, -CA), toN = Math.atan2(-CA, SA);
  for (const i of [0, 1, 3, 4, 6, 7, 9, 11, 12, 14, 15, 17, 19, 20]) { const t = 12 + (i + 0.5) * 2.7; if (t > 73) break; parkedCar(b, X(70.5, t), y0 + 0.05, Z(70.5, t), toW); }
  for (const i of [0, 1, 3, 5, 6, 8]) { const s = -20 + (i + 0.5) * 2.7; parkedCar(b, X(s, 73.4), y0 + 0.05, Z(s, 73.4), toN); }

  // ---------- las mallas ----------
  g.add(north.mesh(b));
  const wash = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#ff9648'), emissiveIntensity: 0 });
  const tm = north.mesh(bt, wash); tm.userData.own = true; g.add(tm);
  if (!gl.empty) g.add(new THREE.Mesh(gl.build(), glowMat));
  for (const s of signs) g.add(s);
  // de noche las torres y las fachadas a la calle quedan bañadas de luz cálida
  site.anim = () => { const k = Math.max(0, Math.min(1, (NIGHT.value - 0.25) / 0.5)); wash.emissiveIntensity = 0.28 * k * k * (3 - 2 * k); };
  return g;
}
