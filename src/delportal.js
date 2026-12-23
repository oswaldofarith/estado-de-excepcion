// Edificio Del Portal (Torres del Portal, calle Monseñor Enrique Julhes 335, La Puntilla, Samborondón) y, en su
// azotea, el restobar y discoteca Sociedad Anónima (S.A.).
//
// Modelado a mano con las fotos de referencia y la vista aérea: el frente de vidrio azul verdoso que ondula (cada
// piso con su curva y su alero blanco, con las «cejas» redondas junto a la torre), la torre blanca de ventanas
// cuadradas al norte, el vidrio oscuro corrido del lado sur, la losa blanca que baja en curva sobre la terraza, la
// marquesina de la entrada sobre su columna, las palmeras y el tótem de la esquina. Detrás va el segundo bloque del
// conjunto, más sencillo. El lote es el de OpenStreetMap («Torres del Portal»); las medidas salen de las fotos.
//
// En la azotea: el salón del restobar con su barra bajo un alero blanco, la pérgola con guirnaldas de focos, mesas de
// madera, árboles en macetas de madera, la barra larga con taburetes pegada a la baranda de vidrio y la franja de
// césped. De noche salen de ahí luces de colores (haces que barren el cielo, un resplandor que cambia de color y
// focos que recorren la pista: todo luz falsa, sin luces reales), suena la música (discoteca.js) y en la entrada
// hay jóvenes vestidos de fiesta. Las luces laten con el bombo, sin destellos bruscos.
//
// No está en los datos: se quitan en el juego las casas de relleno que caían en el lote (world.exclusions) y el
// edificio se arma al acercarse. Los letreros son de texto propio (sin logotipos).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat, NIGHT } from './fx.js';
import { heightAt } from './terrain.js';
import { palm } from './oeste.js';
import { addClub } from './discoteca.js';

// ---------- el marco del lote: s hacia la calle (este), t hacia el sur ----------
const O = [2007.0, -5783.6]; // el punto pedido (-2.13939, -79.86546)
const ANG = (3.5 * Math.PI) / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
const X = (s, t) => O[0] + s * CA - t * SA, Z = (s, t) => O[1] + s * SA + t * CA;
const TAU = Math.PI * 2;
const G = 5.2, F = 3.7, NF = 5, YT = G + NF * F; // planta baja, alto de piso, pisos de oficinas; la terraza queda a 23,7 m
const TN = -4.5, T0 = 1.5, T1 = 23.5; // cara norte de la torre, donde empieza el vidrio, cara sur
const SW = -33, WB = -62, HW = G + 4 * F; // fondo del bloque del frente, fondo del bloque de atrás y su altura
const TOWER_E = 12, LOBBY = 8.5; // cara este de la torre blanca; vidrio del lobby (retirado bajo los pisos)
export const DELPORTAL = { O, ANG, X, Z, YT, G, F };

// el frente de cada piso: una recta que sale hacia el sur, la «ceja» junto a la torre y una onda con otra fase
const NOSE = [3.6, 3.2, 2.8, 1.2, 0.3], WAVE = [0.9, 1.0, 0.8, 1.1, 0.5], PHASE = [0.05, 0.22, 0.4, 0.62, 0.8];
export function front(k, t) {
  const u = Math.max(0, Math.min(1, (t - T0) / (T1 - T0)));
  return 10.5 + 4.5 * u + NOSE[k] * Math.exp(-(((u - 0.16) / 0.13) ** 2)) + WAVE[k] * Math.sin(TAU * (u * 1.1 + PHASE[k])) * Math.min(1, u / 0.3);
}

const WHITE = '#f1f1ec', WHITE2 = '#dcddd8', CONC = '#c8c6bf', STEEL = '#b9bdc2';
const DECK = '#8c9094', WOOD = '#9b6a42', WOOD_D = '#6f4a2c', GRASS = '#5f9d4b', WIN = '#35505f';
const DISCO = ['#ff2d95', '#00e5ff', '#7c4dff', '#39ff14', '#ffb300', '#2979ff', '#ff3d00'].map((c) => new THREE.Color(c));
const GRAY = new THREE.Color('#8a8f96');
const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };
const mixC = (a, b, f) => new THREE.Color().copy(C(a)).lerp(C(b), f);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function delPortal(north, h) {
  const w = north.world, lm = north.lm;
  // las casas de relleno del lote (y lo que caiga dentro con otra descarga de datos)
  for (const [s, t] of [[17.7, -8.2], [17, 2.7], [16.1, 12.7], [14, 20.1], [2.4, 14.5], [-8.7, 16.1], [-20.4, 14.6], [-32.5, 19.5], [-53.7, 17.7]]) w.exclusions.push({ x: X(s, t), z: Z(s, t), r: 3 });
  for (let s = -58; s <= 16; s += 7.4) for (const t of [0, 7.5, 15, 21]) w.exclusions.push({ x: X(s, t), z: Z(s, t), r: 4.6 });
  // sólidos: el bloque del frente hasta el vidrio del lobby, la torre, el bloque de atrás, columnas, jardineras y tótem
  const rect = (s0, s1, t0, t1) => h.ccw([X(s0, t0), Z(s0, t0), X(s1, t0), Z(s1, t0), X(s1, t1), Z(s1, t1), X(s0, t1), Z(s0, t1)]);
  north.solid(rect(SW, LOBBY, TN, T1));
  north.solid(rect(LOBBY, TOWER_E, TN, T0));
  north.solid(rect(WB, SW, -3, T1));
  for (const t of COLS) north.solid(rect(11.15, 11.85, t - 0.35, t + 0.35));
  for (const [s0, s1, t0, t1] of PLANTERS) north.solid(rect(s0, s1, t0, t1));
  north.solid(rect(CANOPY_COL[0] - 0.3, CANOPY_COL[0] + 0.3, CANOPY_COL[1] - 0.3, CANOPY_COL[1] + 0.3));
  north.solid(rect(TOTEM[0] - 0.25, TOTEM[0] + 0.25, TOTEM[1] - 0.9, TOTEM[1] + 0.9));

  // la discoteca: dónde suena y dónde se para la gente de noche (discoteca.js)
  const W2 = (s, t) => [X(s, t), Z(s, t)];
  const toDoor = Math.atan2(-SA, -CA), toStreet = Math.atan2(SA, CA);
  const club = addClub({
    key: 'sociedadanonima', x: X(4, 12), z: Z(4, 12), h: YT, r: 235,
    area: { k: 'plaza', m: 1, p: [...W2(12.6, 10.2), ...W2(23.8, 10.2), ...W2(23.8, 21.2), ...W2(12.6, 21.2)] },
    groups: [[...W2(16.4, 12), 4], [...W2(21.9, 12.4), 3], [...W2(17.3, 20), 3], [...W2(23, 19.4), 2]],
    line: [10.3, 11.5, 12.7, 13.9, 15.1].map((s) => [...W2(s, 16.3), toDoor]),
    guard: [...W2(9.5, 15), toStreet], walk: 2,
  });

  north.site('edificio-del-portal', X(-12, 10), Z(-12, 10), 62, (site) => build(north, h, site, club));
  // ?en=delportal: main.js suma 25 m al este y al sur y arranca en la calle más cercana (Mons. Enrique Julhes, al frente)
  const start = [X(29, 13) - 25, Z(29, 13) - 25];
  for (const k of ['delportal', 'edificiodelportal', 'torresdelportal', 'sociedadanonima', 'sa']) lm.pos[k] = start;
  lm.info.push({ key: 'delportal', name: 'Edificio Del Portal y Sociedad Anónima', r: 60, x: X(-8, 10), z: Z(-8, 10),
    desc: 'Edificio de oficinas y consultorios de La Puntilla, en la calle Monseñor Enrique Julhes: frente de vidrio que ondula, torre blanca y, en la azotea, el restobar y discoteca Sociedad Anónima (S.A.). De noche el rooftop se llena de luces de colores, se oye la música desde la calle y hay jóvenes vestidos de fiesta en la entrada. (Modelado a mano con fotos; el interior y las medidas exactas son aproximados.)' });
}

// planta baja: columnas del frente, jardineras [s0, s1, t0, t1], columna de la marquesina y tótem
const COLS = [4, 9.5, 15, 20.5];
const PLANTERS = [[14, 23.4, 2.4, 9.2], [13.6, 20.4, 21.9, 23.7]];
const CANOPY_COL = [20.8, 17.6], TOTEM = [22.7, 22.9];

// polígono convexo de una sola cara, mirando hacia hint; cols: un color o uno por vértice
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

// barra delgada de sección cuadrada entre dos puntos
function strut(b, a, c, r, col) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
  let ux = -dz, uz = dx; const ul = Math.hypot(ux, uz) || 1; ux = (ux / ul) * r; uz = (uz / ul) * r; // de lado, horizontal
  const vx = ((dy * uz) / L), vy = ((dz * ux - dx * uz) / L), vz = ((-dy * ux) / L); // perpendicular a la barra y al lado
  const off = [[ux + vx, vy, uz + vz], [vx - ux, vy, vz - uz], [-ux - vx, -vy, -uz - vz], [ux - vx, -vy, uz - vz]];
  for (let i = 0; i < 4; i++) {
    const p = off[i], q = off[(i + 1) % 4];
    poly(b, [[a[0] + p[0], a[1] + p[1], a[2] + p[2]], [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [c[0] + q[0], c[1] + q[1], c[2] + q[2]], [c[0] + p[0], c[1] + p[1], c[2] + p[2]]], col, [p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
  }
}

function baseY() {
  let y = -Infinity;
  for (const [s, t] of [[10, 10], [-30, 10], [-60, 10], [20, 0], [20, 22], [-10, -4], [-10, 23]]) y = Math.max(y, heightAt(X(s, t), Z(s, t)));
  return y;
}

function build(north, h, site, club) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder();
  const low = !!north.lowSpec || (north.world.facadeQ ?? 1) < 1;
  const y0 = baseY();
  const P = (s, t, y) => [X(s, t), y0 + y, Z(s, t)];
  const H = (hs, hy, ht) => [hs * CA - ht * SA, hy, hs * SA + ht * CA];
  const UP = [0, 1, 0], DOWN = [0, -1, 0], EAST = H(1, 0, 0), WEST = H(-1, 0, 0), NORTH = H(0, 0, -1), SOUTH = H(0, 0, 1);
  const bx = (bb, s0, s1, t0, t1, ya, yb, col) => bb.addGeometry(PRIM.box, M(X((s0 + s1) / 2, (t0 + t1) / 2), y0 + (ya + yb) / 2, Z((s0 + s1) / 2, (t0 + t1) / 2), s1 - s0, yb - ya, t1 - t0, -ANG), col);
  const cy = (bb, s, t, ya, yb, r, col, prim = PRIM.cyl8) => bb.addGeometry(prim, M(X(s, t), y0 + (ya + yb) / 2, Z(s, t), r * 2, yb - ya, r * 2), col);
  // pared vertical entre dos puntos del plano, con degradado de abajo (ca) hacia arriba (cb)
  const wall = (bb, s0, t0, s1, t1, ya, yb, ca, cb, hint) => poly(bb, [P(s0, t0, ya), P(s1, t1, ya), P(s1, t1, yb), P(s0, t0, yb)], [C(ca), C(ca), C(cb), C(cb)], hint);
  const flat = (bb, pts, y, col, hint = UP) => poly(bb, pts.map(([s, t]) => P(s, t, y)), C(col), hint);
  // losa de planta convexa: tapa, fondo y cantos
  const slab = (bb, pts, ya, yb, top, side = top, bottom = side) => {
    flat(bb, pts, yb, top, UP); flat(bb, pts, ya, bottom, DOWN);
    let cs = 0, ct = 0; for (const p of pts) { cs += p[0]; ct += p[1]; } cs /= pts.length; ct /= pts.length;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; wall(bb, p[0], p[1], q[0], q[1], ya, yb, side, side, H((p[0] + q[0]) / 2 - cs, 0, (p[1] + q[1]) / 2 - ct)); }
  };
  const rnd = rng(335);

  // ================= el frente de vidrio que ondula =================
  const NS = low ? 22 : 44, ts = (i) => T0 + ((T1 - T0) * i) / NS;
  const fr = [];
  for (let k = 0; k < NF; k++) { fr[k] = []; for (let i = 0; i <= NS; i++) fr[k].push(front(k, ts(i))); }
  const panelOf = (t) => Math.floor((t - T0) / 1.47);
  for (let k = 0; k < NF; k++) {
    const yb = G + k * F, lit = new Set();
    for (let p = 0; p < 16; p++) if (rnd() < 0.2) lit.add(p);
    for (let i = 0; i < NS; i++) {
      const tm = (ts(i) + ts(i + 1)) / 2, p = panelOf(tm), tint = p % 2 ? 0.92 : 1;
      const c0 = '#2f7480', c1 = mixC('#4596a1', '#000000', 1 - tint), c2 = mixC('#93d6d8', '#000000', 1 - tint);
      const s0 = fr[k][i], s1 = fr[k][i + 1];
      wall(b, s0, ts(i), s1, ts(i + 1), yb, yb + 0.85, c0, c0, EAST); // antepecho
      poly(b, [P(s0, ts(i), yb + 0.85), P(s1, ts(i + 1), yb + 0.85), P(s1, ts(i + 1), yb + F), P(s0, ts(i), yb + F)], [c1, c1, c2, c2], EAST);
      // oficinas con la luz prendida de noche
      if (lit.has(p)) poly(gl, [P(s0 + 0.05, ts(i), yb + 0.95), P(s1 + 0.05, ts(i + 1), yb + 0.95), P(s1 + 0.05, ts(i + 1), yb + F - 0.35), P(s0 + 0.05, ts(i), yb + F - 0.35)], [c1, c1, c2, c2], EAST);
    }
    // el quiebre del vidrio contra la torre y el canto sur
    wall(b, TOWER_E - 2, T0, fr[k][0], T0, yb, yb + F, '#2d6b76', '#5aa5ab', NORTH);
  }
  let topOut = null; // el borde de la terraza
  // aleros blancos: en cada entrepiso, del frente más metido al más salido, con la ceja ancha junto a la torre
  for (let j = 0; j <= NF; j++) {
    const y = G + j * F, eyebrow = j <= 3 ? 0.95 : 0.25;
    const inn = [], out = [];
    for (let i = 0; i <= NS; i++) {
      const a = j > 0 ? fr[j - 1][i] : Infinity, c = j < NF ? fr[j][i] : Infinity;
      const u = i / NS;
      inn.push(Math.min(a, c) - 0.3);
      out.push(Math.max(j > 0 ? fr[j - 1][i] : -Infinity, j < NF ? fr[j][i] : -Infinity) + 0.75 + eyebrow * Math.exp(-(((u - 0.16) / 0.17) ** 2)));
    }
    for (let i = 0; i < NS; i++) {
      const t0 = ts(i), t1 = ts(i + 1);
      poly(b, [P(inn[i], t0, y + 0.2), P(out[i], t0, y + 0.2), P(out[i + 1], t1, y + 0.2), P(inn[i + 1], t1, y + 0.2)], C(WHITE), UP);
      poly(b, [P(inn[i], t0, y - 0.25), P(out[i], t0, y - 0.25), P(out[i + 1], t1, y - 0.25), P(inn[i + 1], t1, y - 0.25)], C(WHITE2), DOWN);
      wall(b, out[i], t0, out[i + 1], t1, y - 0.25, y + 0.2, WHITE, WHITE, EAST);
    }
    wall(b, inn[NS], T1, out[NS], T1, y - 0.25, y + 0.2, WHITE, WHITE, SOUTH);
    wall(b, inn[0], T0, out[0], T0, y - 0.25, y + 0.2, WHITE, WHITE, NORTH);
    if (j === NF) topOut = out;
  }
  const edge = (t) => { const f = Math.max(0, Math.min(NS, ((t - T0) / (T1 - T0)) * NS)), i = Math.min(NS - 1, Math.floor(f)); return topOut[i] + (topOut[i + 1] - topOut[i]) * (f - i); };

  // ================= lado sur: vidrio oscuro corrido =================
  for (let k = 0; k < NF; k++) {
    const yb = G + k * F, s1 = fr[k][NS], n = Math.ceil((s1 - SW) / 1.5);
    for (let i = 0; i < n; i++) {
      const a = SW + ((s1 - SW) * i) / n, c = SW + ((s1 - SW) * (i + 1)) / n, tint = i % 2 ? 0.9 : 1;
      const c1 = mixC('#1c3948', '#000000', 1 - tint), c2 = mixC('#3a6578', '#000000', 1 - tint);
      wall(b, a, T1, c, T1, yb, yb + F, c1, c2, SOUTH);
      if (rnd() < 0.2) wall(gl, a, T1 + 0.05, c, T1 + 0.05, yb + 0.9, yb + F - 0.4, c1, c2, SOUTH);
    }
    bx(b, SW, s1 + 0.1, T1 - 0.05, T1 + 0.14, yb - 0.2, yb + 0.18, WHITE);
  }
  bx(b, SW, fr[NF - 1][NS] + 0.1, T1 - 0.05, T1 + 0.14, YT - 0.2, YT + 0.18, WHITE);
  // planta baja del lado sur: muro claro con una franja de ventanas
  wall(b, SW, T1, LOBBY, T1, -1, G, '#d9d9d3', WHITE, SOUTH);
  wall(b, SW + 2, T1 + 0.04, LOBBY - 3, T1 + 0.04, 2.2, 3.9, '#1c3948', '#3a6578', SOUTH);

  // ================= torre blanca del norte, con sus ventanas cuadradas =================
  bx(b, SW, TOWER_E, TN, T0, -1, YT, WHITE);
  bx(b, 0, TOWER_E, TN, T0, YT, YT + 5.9, WHITE); // el núcleo de escalera y ascensor sube sobre la terraza
  const win = (bb, s0, t0, s1, t1, ya, yb, hint, on) => {
    wall(bb, s0, t0, s1, t1, ya, yb, '#2a4452', '#56788a', hint);
    if (on) wall(gl, s0 + hint[0] * 0.04, t0, s1 + hint[0] * 0.04, t1, ya + 0.1, yb - 0.1, '#56788a', '#8fb0bd', hint);
  };
  for (let s = -31.2; s < TOWER_E - 2; s += 3.7) {
    for (let k = -1; k <= NF; k++) {
      if (k === NF && s < 0) continue; // la última fila es solo del núcleo
      const ya = k < 0 ? 1.5 : G + k * F + 1.0;
      wall(b, s, TN - 0.03, s + 1.75, TN - 0.03, ya, ya + 1.75, '#2a4452', '#56788a', NORTH);
      if (rnd() < 0.22) wall(gl, s + 0.1, TN - 0.07, s + 1.65, TN - 0.07, ya + 0.1, ya + 1.65, '#56788a', '#8fb0bd', NORTH);
    }
  }
  for (let k = 0; k <= NF; k++) { // cara a la calle: una ventana por piso
    const ya = G + k * F + 1.0;
    wall(b, TOWER_E + 0.03, TN + 1.0, TOWER_E + 0.03, TN + 2.75, ya, ya + 1.75, '#2a4452', '#56788a', EAST);
    if (rnd() < 0.3) wall(gl, TOWER_E + 0.07, TN + 1.1, TOWER_E + 0.07, TN + 2.65, ya + 0.1, ya + 1.65, '#56788a', '#8fb0bd', EAST);
  }
  // la bajada al parqueadero del subsuelo, a los pies de la torre
  wall(b, TOWER_E + 0.03, TN + 0.5, TOWER_E + 0.03, T0 - 0.5, 0, 2.9, '#101214', '#1b1e21', EAST);
  flat(b, [[TOWER_E, TN + 0.5], [24, TN + 0.5], [24, T0 - 0.5], [TOWER_E, T0 - 0.5]], 0.07, '#3d4043');
  bx(b, TOWER_E, 21, TN + 0.15, TN + 0.45, 0, 0.75, WHITE);
  bx(b, TOWER_E, 21, T0 - 0.45, T0 - 0.15, 0, 0.75, WHITE);

  // ================= planta baja: lobby de vidrio, columnas, marquesina, jardín =================
  slab(b, [[LOBBY - 0.4, TN - 1.6], [24, TN - 1.6], [24, T1 + 1.3], [LOBBY - 0.4, T1 + 1.3]], -0.6, 0.06, CONC, CONC); // la explanada
  for (let t = T0; t < T1 - 0.01; t += 2.2) { // vidrio del lobby, iluminado de noche
    const t1 = Math.min(T1, t + 2.2), door = t > 14.5 && t < 17.5;
    wall(b, LOBBY, t, LOBBY, t1, 0.06, G - 0.25, door ? '#2c4a55' : '#3a6772', '#7fb9bd', EAST);
    wall(gl, LOBBY + 0.05, t + 0.08, LOBBY + 0.05, t1 - 0.08, 0.25, G - 0.6, '#9fc9c6', '#d5e6dc', EAST);
  }
  bx(b, LOBBY - 0.05, LOBBY + 0.3, 14.6, 17.6, 2.9, 3.25, WHITE); // dintel de la puerta
  bx(b, LOBBY - 0.05, LOBBY + 0.3, 14.45, 14.7, 0, 3.25, WHITE); bx(b, LOBBY - 0.05, LOBBY + 0.3, 17.5, 17.75, 0, 3.25, WHITE);
  bx(b, LOBBY - 0.02, LOBBY + 0.12, 16.05, 16.15, 0.06, 2.9, STEEL);
  // el cielo raso bajo los pisos que vuelan
  for (let i = 0; i < NS; i++) poly(b, [P(LOBBY - 0.2, ts(i), G - 0.25), P(fr[0][i] - 0.2, ts(i), G - 0.25), P(fr[0][i + 1] - 0.2, ts(i + 1), G - 0.25), P(LOBBY - 0.2, ts(i + 1), G - 0.25)], C(WHITE2), DOWN);
  wall(b, LOBBY, T1, fr[0][NS] - 0.2, T1, G - 0.25, G + 0.2, WHITE, WHITE, SOUTH);
  for (const t of COLS) bx(b, 11.15, 11.85, t - 0.35, t + 0.35, 0, G - 0.25, WHITE);
  // marquesina blanca de la entrada, sobre su columna
  slab(b, [[LOBBY, 12.6], [21.4, 14.2], [22.6, 20.6], [LOBBY, 22.4]], 3.95, 4.25, WHITE, WHITE, WHITE2);
  cy(b, CANOPY_COL[0], CANOPY_COL[1], 0, 3.95, 0.28, WHITE, PRIM.cyl12);
  for (const [ds, dt] of [[-1.5, -1.6], [-1.5, 1.6], [1.1, -1.4], [1.1, 1.4]]) { // los tirantes en V
    const a = P(CANOPY_COL[0], CANOPY_COL[1], 2.5), c = P(CANOPY_COL[0] + ds, CANOPY_COL[1] + dt, 3.95);
    strut(b, a, c, 0.05, C(STEEL));
  }
  for (const [ds, dt] of [[-6, -2.5], [-6, 2.5], [-9.5, 0]]) bx(gl, CANOPY_COL[0] + ds - 0.2, CANOPY_COL[0] + ds + 0.2, CANOPY_COL[1] + dt - 0.2, CANOPY_COL[1] + dt + 0.2, 3.89, 3.95, '#fff3d0'); // focos de la marquesina
  // jardineras con palmeras y arbustos
  for (const [s0, s1, t0, t1] of PLANTERS) {
    bx(b, s0, s1, t0, t1, 0, 0.62, WHITE);
    bx(b, s0 + 0.2, s1 - 0.2, t0 + 0.2, t1 - 0.2, 0.62, 0.7, '#5a8f45');
  }
  for (const [s, t, k] of [[16, 4.2, 0.62], [20.5, 6.4, 0.7], [17.8, 8, 0.5], [15, 22.8, 0.55], [19, 22.8, 0.48]]) palm(b, X(s, t), y0 + 0.66, Z(s, t), k);
  for (const [s, t, r, c] of [[22, 3.6, 0.8, '#4f8a3f'], [14.9, 7, 0.9, '#5d9a48'], [22.3, 8.2, 0.7, '#c2456b'], [19, 4, 0.6, '#d8a13a'], [17, 22.8, 0.55, '#c2456b'], [14.2, 22.8, 0.5, '#4f8a3f']]) b.addGeometry(PRIM.ico, M(X(s, t), y0 + 0.7 + r * 0.45, Z(s, t), r * 2, r * 1.1, r * 2), c);
  // el tótem de la esquina, con el nombre y el número de la calle
  bx(b, TOTEM[0] - 0.22, TOTEM[0] + 0.22, TOTEM[1] - 0.85, TOTEM[1] + 0.85, 0, 3.6, '#e4e5e1');
  for (const sd of [1, -1]) {
    const hn = H(sd, 0, 0), [x, , z] = P(TOTEM[0] + sd * 0.24, TOTEM[1], 0);
    g.add(h.put(h.sign('DEL PORTAL', 1.5, 0.42, { bg: '#e4e5e1', fg: '#3c4347' }), x, y0 + 3.0, z, hn[0], hn[2]));
    g.add(h.put(h.sign('335', 0.8, 0.36, { bg: '#e4e5e1', fg: '#3c4347' }), x, y0 + 2.5, z, hn[0], hn[2]));
  }

  // ================= bloque de atrás (el otro cuerpo del conjunto) =================
  bx(b, WB, SW, -3, T1, -1, HW, '#ecece6');
  wall(b, SW, TN, SW, T1, HW, YT, WHITE, WHITE, WEST); // lo que asoma del bloque del frente sobre el de atrás
  for (let k = 0; k < 4; k++) {
    const yb = G + k * F, n = 19;
    for (let i = 0; i < n; i++) { // sigue el vidrio oscuro del lado sur
      const a = WB + ((SW - WB) * i) / n, c = WB + ((SW - WB) * (i + 1)) / n, tint = i % 2 ? 0.9 : 1;
      wall(b, a, T1 + 0.04, c, T1 + 0.04, yb, yb + F, mixC('#1c3948', '#000000', 1 - tint), mixC('#3a6578', '#000000', 1 - tint), SOUTH);
      if (rnd() < 0.18) wall(gl, a, T1 + 0.08, c, T1 + 0.08, yb + 0.9, yb + F - 0.4, '#3a6578', '#6b95a6', SOUTH);
    }
    bx(b, WB, SW, T1 - 0.02, T1 + 0.16, yb - 0.2, yb + 0.18, WHITE);
    for (let s = WB + 1.6; s < SW - 2; s += 3.6) { // ventanas cuadradas al norte
      wall(b, s, -3.03, s + 1.7, -3.03, yb + 1.0, yb + 2.7, '#2a4452', '#56788a', NORTH);
      if (rnd() < 0.2) wall(gl, s + 0.1, -3.07, s + 1.6, -3.07, yb + 1.1, yb + 2.6, '#56788a', '#8fb0bd', NORTH);
    }
    for (let t = -1.2; t < T1 - 2.5; t += 3.6) wall(b, WB - 0.03, t, WB - 0.03, t + 1.7, yb + 1.0, yb + 2.7, '#2a4452', '#56788a', WEST); // y al fondo
  }
  bx(b, WB, SW, T1 - 0.02, T1 + 0.16, HW - 0.2, HW + 0.18, WHITE);
  // su azotea: losas grises a distintas alturas y equipos
  bx(b, WB + 0.4, WB + 9, -2.6, T1 - 0.4, HW, HW + 0.5, '#b4b1a8');
  bx(b, WB + 9.4, WB + 19, -2.6, 12, HW, HW + 0.9, '#a9a69d');
  bx(b, WB + 9.4, WB + 19, 12.4, T1 - 0.4, HW, HW + 0.35, '#bdbab1');
  bx(b, WB + 19.4, SW - 0.3, -2.6, T1 - 0.4, HW, HW + 0.3, '#9da0a3');
  bx(b, WB + 20, WB + 27, -2.2, 3.5, HW + 0.3, HW + 2.6, '#8fb3c4'); // cuarto de máquinas de techo celeste
  for (const [s, t] of [[WB + 3, 2], [WB + 3, 9], [WB + 6, 16], [WB + 13, 3], [WB + 15, 8], [WB + 22, 9], [WB + 24, 15], [WB + 26, 20]]) { bx(b, s, s + 1.6, t, t + 1.1, HW + 0.5, HW + 1.5, '#d5d7d9'); cy(b, s + 0.8, t + 0.55, HW + 1.5, HW + 1.56, 0.4, '#5b6064'); }

  // ================= la azotea: Sociedad Anónima =================
  terrace({ north, h, g, b, gl, low, y0, P, H, bx, cy, wall, flat, slab, fr, ts, NS, edge, rnd });
  roofSlab({ b, gl, P, H, wall, cy, edge });

  g.add(north.mesh(b));
  if (!gl.empty) g.add(new THREE.Mesh(gl.build(), glowMat));
  const fiesta = disco({ north, h, g, low, y0, P, H, edge, club });
  site.anim = fiesta;
  fiesta(0, 0);
  return g;
}

// la losa blanca que baja en curva sobre el frente de la terraza
const roofY = (t) => { const x = Math.max(0, Math.min(1, (t - 3) / (T1 + 0.8 - 3))); return YT + 5.9 - 3.0 * x * x * (3 - 2 * x); };
const ROOF_W = 5.7; // ancho de la losa: cubre la barra larga y deja las mesas al aire
function roofSlab({ b, gl, P, H, wall, cy, edge }) {
  const roofW = (t) => edge(Math.max(T0, Math.min(T1, t))) - ROOF_W;
  const UP = [0, 1, 0], DOWN = [0, -1, 0], EAST = H(1, 0, 0), WEST = H(-1, 0, 0), SOUTH = H(0, 0, 1);
  const N = 22, t0 = T0 - 0.2, t1 = T1 + 0.8, tt = (i) => t0 + ((t1 - t0) * i) / N;
  const se = (t) => edge(Math.max(T0, Math.min(T1, t))) + 0.55;
  for (let i = 0; i < N; i++) {
    const a = tt(i), c = tt(i + 1), ya = roofY(a), yc = roofY(c);
    poly(b, [P(roofW(a), a, ya), P(se(a), a, ya), P(se(c), c, yc), P(roofW(c), c, yc)], C(WHITE), UP);
    poly(b, [P(roofW(a), a, ya - 0.4), P(se(a), a, ya - 0.4), P(se(c), c, yc - 0.4), P(roofW(c), c, yc - 0.4)], C(WHITE2), DOWN);
    poly(b, [P(se(a), a, ya - 0.4), P(se(c), c, yc - 0.4), P(se(c), c, yc), P(se(a), a, ya)], C(WHITE), EAST);
    poly(b, [P(roofW(a), a, ya - 0.4), P(roofW(c), c, yc - 0.4), P(roofW(c), c, yc), P(roofW(a), a, ya)], C(WHITE2), WEST);
    // focos empotrados
    if (i % 3 === 1) for (const f of [0.3, 0.7]) { const s = roofW(a) + (se(a) - roofW(a)) * f, p = P(s, a, ya - 0.43); gl.addGeometry(PRIM.box, M(p[0], p[1], p[2], 0.3, 0.05, 0.3), '#fff3d0'); }
  }
  wall(b, roofW(t1), t1, se(t1), t1, roofY(t1) - 0.4, roofY(t1), WHITE, WHITE, SOUTH);
  // columnas redondas: junto a la baranda y por dentro
  for (const t of [5.5, 11.5, 17.5, 22.6]) {
    cy(b, edge(t) - 1.0, t, YT, roofY(t) - 0.4, 0.2, WHITE, PRIM.cyl12);
    cy(b, roofW(t) + 0.4, t, YT, roofY(t) - 0.4, 0.2, WHITE, PRIM.cyl12);
  }
}

// la terraza: piso, barandas, salón, barra, pérgola, mesas, macetas, barra larga y césped
function terrace({ north, h, g, b, gl, low, y0, P, H, bx, cy, wall, flat, slab, fr, ts, NS, edge, rnd }) {
  const UP = [0, 1, 0], EAST = H(1, 0, 0), WEST = H(-1, 0, 0), NORTH = H(0, 0, -1), SOUTH = H(0, 0, 1);
  const Y = YT;
  // piso de deck gris (tapa todo el bloque) y sus zonas
  for (let i = 0; i < NS; i++) poly(b, [P(SW, ts(i), Y), P(edge(ts(i)) - 0.05, ts(i), Y), P(edge(ts(i + 1)) - 0.05, ts(i + 1), Y), P(SW, ts(i + 1), Y)], C(DECK), UP);
  bx(b, -2.5, 8.5, 2.2, 18.4, Y, Y + 0.05, WOOD); // deck de madera de las mesas
  for (let s = -2.5; s < 8.4; s += 1.1) bx(b, s, s + 0.04, 2.2, 18.4, Y + 0.05, Y + 0.056, WOOD_D);
  bx(b, -19, -0.6, 18.9, 23.0, Y, Y + 0.06, GRASS); // franja de césped
  // la pista de baile: piso oscuro brillante con un damero apenas marcado
  bx(b, -0.3, 11.2, 17.2, 23.1, Y, Y + 0.05, '#17181d');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) bx(b, -0.3 + i * 1.44, -0.3 + (i + 1) * 1.44, 17.2 + j * 1.475, 17.2 + (j + 1) * 1.475, Y + 0.05, Y + 0.056, '#24262d');
  // antepechos blancos al norte y al oeste; baranda de vidrio al este y al sur
  bx(b, SW, 0, TN, TN + 0.25, Y, Y + 1.15, WHITE);
  bx(b, SW, SW + 0.25, TN, T1, Y, Y + 1.15, WHITE);
  const glass = new Builder();
  const RN = low ? 11 : 22;
  for (let i = 0; i < RN; i++) {
    const a = T0 + ((T1 - T0) * i) / RN, c = T0 + ((T1 - T0) * (i + 1)) / RN;
    wall(glass, edge(a) - 0.12, a, edge(c) - 0.12, c, Y + 0.08, Y + 1.15, '#bfe6ea', '#e6f7f8', EAST);
    wall(glass, edge(c) - 0.12, c, edge(a) - 0.12, a, Y + 0.08, Y + 1.15, '#bfe6ea', '#e6f7f8', WEST);
    poly(b, [P(edge(a) - 0.16, a, Y + 1.15), P(edge(a) - 0.08, a, Y + 1.15), P(edge(c) - 0.08, c, Y + 1.15), P(edge(c) - 0.16, c, Y + 1.15)], C(STEEL), UP);
    if (i % 2 === 0) cy(b, edge(a) - 0.12, a, Y, Y + 1.15, 0.035, STEEL, PRIM.cyl6);
  }
  for (let s = SW + 0.25; s < edge(T1) - 0.3; s += 2.4) {
    const s1 = Math.min(edge(T1) - 0.12, s + 2.4);
    wall(glass, s, T1 - 0.1, s1, T1 - 0.1, Y + 0.08, Y + 1.15, '#bfe6ea', '#e6f7f8', SOUTH);
    wall(glass, s1, T1 - 0.1, s, T1 - 0.1, Y + 0.08, Y + 1.15, '#bfe6ea', '#e6f7f8', NORTH);
    cy(b, s, T1 - 0.1, Y, Y + 1.15, 0.035, STEEL, PRIM.cyl6);
  }
  bx(b, SW + 0.25, edge(T1) - 0.1, T1 - 0.14, T1 - 0.06, Y + 1.13, Y + 1.17, STEEL);
  const gm = new THREE.Mesh(glass.build(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false }));
  gm.userData.own = true; gm.renderOrder = 2;
  g.add(gm);

  // ---- el salón del restobar: caja de vidrio oscuro con marco blanco y techo gris con equipos ----
  const S0 = -21, S1 = -3, A0 = 4, A1 = 16.2, HS = 3.5;
  bx(b, S0, S1, A0, A1, Y, Y + HS, '#2a3a44');
  bx(b, S0 - 0.15, S1 + 0.15, A0 - 0.15, A1 + 0.15, Y + HS, Y + HS + 0.3, '#a9acb0');
  bx(b, S0 - 0.05, S1 + 0.05, A0 - 0.05, A1 + 0.05, Y, Y + 0.35, WHITE);
  for (let s = S0; s <= S1 + 0.01; s += 3) { bx(b, s - 0.1, s + 0.1, A1 - 0.02, A1 + 0.08, Y, Y + HS, WHITE); bx(b, s - 0.1, s + 0.1, A0 - 0.08, A0 + 0.02, Y, Y + HS, WHITE); }
  for (let s = S0 + 0.3; s < S1 - 0.5; s += 3) wall(gl, s, A1 + 0.05, s + 2.4, A1 + 0.05, Y + 0.5, Y + HS - 0.4, '#5b4a3a', '#a8865c', SOUTH); // se ve la luz cálida de adentro
  for (let t = A0 + 0.5; t < A1 - 1; t += 3) wall(gl, S1 + 0.05, t, S1 + 0.05, t + 2.3, Y + 0.5, Y + HS - 0.4, '#5b4a3a', '#a8865c', EAST);
  for (const [s, t] of [[-19, 6], [-15, 6.5], [-10.5, 6], [-18, 11.5], [-13, 12], [-8, 11]]) { bx(b, s, s + 1.7, t, t + 1.1, Y + HS + 0.3, Y + HS + 1.2, '#d5d7d9'); cy(b, s + 0.85, t + 0.55, Y + HS + 1.2, Y + HS + 1.26, 0.42, '#5b6064'); }
  // el letrero del salón, hacia las mesas
  { const [x, , z] = P(S1 + 0.18, 10.1, 0); g.add(h.put(h.sign('SOCIEDAD ANÓNIMA', 5.4, 0.7, { bg: '#16181c', fg: '#f3ead7', sub: 'ROOFTOP · RESTOBAR' }), x, y0 + Y + HS - 0.75, z, EAST[0], EAST[2])); }

  // ---- la barra, bajo su alero blanco ----
  slab(b, [[S1, 4.6], [1.2, 4.6], [1.2, 13.4], [S1, 13.4]], Y + 2.95, Y + 3.15, WHITE, WHITE, WHITE2);
  for (const t of [4.9, 13.1]) cy(b, 0.9, t, Y, Y + 2.95, 0.09, WHITE, PRIM.cyl6);
  bx(b, -1.1, -0.4, 5.6, 12.4, Y, Y + 1.05, WOOD_D); bx(b, -1.25, -0.25, 5.5, 12.5, Y + 1.05, Y + 1.12, '#f4f2ec'); // barra de madera con tapa clara
  bx(b, S1 + 0.02, S1 + 0.4, 5.6, 12.4, Y + 1.0, Y + 2.6, '#3b2a1e'); // repisa de botellas
  for (let t = 5.9; t < 12.3; t += 0.42) { const c = ['#3f7d4a', '#b9792c', '#d9d2c0', '#7a2f2f', '#2f5d7a'][Math.floor(rnd() * 5)]; cy(gl, S1 + 0.55, t, Y + 1.7, Y + 2.05, 0.05, c, PRIM.cyl6); cy(b, S1 + 0.55, t, Y + 1.15, Y + 1.5, 0.05, c, PRIM.cyl6); }
  for (let t = 6.1; t < 12.2; t += 1.0) stool(b, cy, bx, 0.35, t, Y);
  for (const t of [7, 9, 11]) gl.addGeometry(PRIM.box, M(X(-0.7, t), y0 + Y + 2.92, Z(-0.7, t), 0.3, 0.05, 0.3), '#fff3d0');

  // ---- la pérgola de madera con guirnaldas de focos y los sofás ----
  const PG = [-9.5, -0.5, 16.9, 22.6];
  for (const s of [PG[0], (PG[0] + PG[1]) / 2, PG[1]]) for (const t of [PG[2], PG[3]]) bx(b, s - 0.08, s + 0.08, t - 0.08, t + 0.08, Y, Y + 2.7, WOOD_D);
  for (const t of [PG[2], PG[3]]) bx(b, PG[0] - 0.3, PG[1] + 0.3, t - 0.07, t + 0.07, Y + 2.7, Y + 2.88, WOOD_D);
  for (let s = PG[0]; s <= PG[1] + 0.01; s += 0.9) bx(b, s - 0.04, s + 0.04, PG[2] - 0.35, PG[3] + 0.35, Y + 2.88, Y + 3.0, WOOD);
  for (let s = PG[0] + 0.6; s < PG[1]; s += 1.5) for (let t = PG[2] + 0.5; t < PG[3]; t += 0.95) gl.addGeometry(PRIM.ico, M(X(s, t), y0 + Y + 2.55 - 0.12 * Math.sin(((t - PG[2]) / (PG[3] - PG[2])) * Math.PI), Z(s, t), 0.13, 0.13, 0.13), '#ffe2a0');
  for (const [s, t, len, alongS] of [[-8.6, 17.7, 3.2, 1], [-3.9, 17.7, 2.6, 1], [-8.6, 21.6, 3.2, 1], [-3.9, 21.6, 2.6, 1]]) sofa(bx, b, s, t, len, alongS, Y, t < 19 ? 1 : -1);
  for (const s of [-7, -2.6]) { bx(b, s - 0.5, s + 0.5, 19.3, 20.1, Y + 0.3, Y + 0.38, WOOD); bx(b, s - 0.4, s + 0.4, 19.4, 20.0, Y, Y + 0.3, WOOD_D); }

  // ---- mesas de madera con sus sillas ----
  const tables = [[0.4, 15], [3.2, 4.2], [3.4, 7.4], [3.2, 10.6], [3.4, 13.8], [6.2, 5.6], [6.4, 8.8], [6.2, 12], [6.4, 15.2]];
  for (const [s, t] of tables) {
    bx(b, s - 0.42, s + 0.42, t - 0.42, t + 0.42, Y + 0.72, Y + 0.78, WOOD);
    bx(b, s - 0.05, s + 0.05, t - 0.05, t + 0.05, Y + 0.05, Y + 0.72, WOOD_D);
    for (const [ds, dt] of [[0.78, 0], [-0.78, 0], [0, 0.78], [0, -0.78]]) {
      bx(b, s + ds - 0.21, s + ds + 0.21, t + dt - 0.21, t + dt + 0.21, Y + 0.42, Y + 0.47, WOOD);
      bx(b, s + ds - 0.19, s + ds + 0.19, t + dt - 0.19, t + dt + 0.19, Y + 0.05, Y + 0.42, WOOD_D);
      const bs = ds * 1.27, bt = dt * 1.27;
      bx(b, s + bs - (ds ? 0.03 : 0.21), s + bs + (ds ? 0.03 : 0.21), t + bt - (dt ? 0.03 : 0.21), t + bt + (dt ? 0.03 : 0.21), Y + 0.47, Y + 0.9, WOOD);
    }
    gl.addGeometry(PRIM.cyl6, M(X(s, t), y0 + Y + 0.84, Z(s, t), 0.09, 0.12, 0.09), '#ffd98a'); // la velita
  }
  // ---- arbolitos en macetas de madera ----
  for (const [s, t] of [[-1.6, 3], [1.8, 6], [4.8, 3], [10.4, 16.2], [1.8, 12.2], [4.8, 16.3], [-1.8, 14.4], [9.6, 3.2]]) {
    bx(b, s - 0.42, s + 0.42, t - 0.42, t + 0.42, Y, Y + 0.75, WOOD);
    bx(b, s - 0.46, s + 0.46, t - 0.46, t + 0.46, Y + 0.68, Y + 0.78, WOOD_D);
    cy(b, s, t, Y + 0.75, Y + 2.1, 0.06, '#6b5641', PRIM.cyl6);
    b.addGeometry(PRIM.ico, M(X(s, t), y0 + Y + 2.55, Z(s, t), 1.35, 1.25, 1.35, s), rnd() < 0.5 ? '#4f8a3f' : '#5d9a48');
  }
  // ---- la barra larga blanca con taburetes, pegada a la baranda del frente ----
  const CN = low ? 9 : 18;
  for (let i = 0; i < CN; i++) {
    const a = 4.2 + ((22 - 4.2) * i) / CN, c = 4.2 + ((22 - 4.2) * (i + 1)) / CN;
    poly(b, [P(edge(a) - 0.85, a, Y + 1.06), P(edge(a) - 0.3, a, Y + 1.06), P(edge(c) - 0.3, c, Y + 1.06), P(edge(c) - 0.85, c, Y + 1.06)], C('#f6f5f0'), UP);
    wall(b, edge(a) - 0.85, a, edge(c) - 0.85, c, Y + 0.96, Y + 1.06, WHITE2, WHITE2, WEST);
    if (i % 3 === 0) cy(b, edge(a) - 0.55, a + 0.1, Y, Y + 0.98, 0.05, STEEL, PRIM.cyl6);
    stool(b, cy, bx, edge((a + c) / 2) - 1.35, (a + c) / 2, Y);
  }
  // ---- la cabina del DJ, al fondo de la pista, de espaldas a la baranda sur ----
  bx(b, 4.2, 6.6, 21.5, 22.3, Y, Y + 1.0, '#15171b'); bx(b, 4.1, 6.7, 21.4, 22.4, Y + 1.0, Y + 1.06, '#2a2d33');
  for (const s of [4.6, 5.7]) cy(b, s + 0.2, 21.9, Y + 1.06, Y + 1.1, 0.28, '#0c0d0f', PRIM.cyl12);
  bx(gl, 4.3, 6.5, 21.45, 21.5, Y + 0.25, Y + 0.8, '#8fd8ff');
  for (const s of [3.3, 7.5]) { bx(b, s - 0.32, s + 0.32, 21.7, 22.3, Y, Y + 1.6, '#0f1012'); bx(b, s - 0.26, s + 0.26, 21.66, 21.72, Y + 0.2, Y + 1.4, '#2a2d33'); } // parlantes
  // ---- la parte de servicio, al fondo: equipos ----
  for (const [s, t] of [[-31, 4], [-31, 8], [-27.5, 5], [-30.5, 13], [-27, 14.5], [-30.5, 19], [-26, 20]]) { bx(b, s, s + 1.8, t, t + 1.2, Y, Y + 1.1, '#d5d7d9'); cy(b, s + 0.9, t + 0.6, Y + 1.1, Y + 1.16, 0.45, '#5b6064'); }
  bx(b, -24.6, -24.4, 1.5, T1 - 0.3, Y, Y + 1.9, '#e6e6e0'); // el muro que tapa los equipos
  // macetas en la franja de la torre
  for (let s = -22; s < -1; s += 4.2) { bx(b, s, s + 2.6, TN + 0.5, TN + 1.3, Y, Y + 0.6, WHITE); bx(b, s + 0.1, s + 2.5, TN + 0.6, TN + 1.2, Y + 0.6, Y + 0.95, '#5a8f45'); }
}
function stool(b, cy, bx, s, t, Y) {
  cy(b, s, t, Y + 0.72, Y + 0.78, 0.19, '#e9e6de', PRIM.cyl8);
  cy(b, s, t, Y, Y + 0.72, 0.03, '#3a3d42', PRIM.cyl6);
  cy(b, s, t, Y, Y + 0.03, 0.17, '#3a3d42', PRIM.cyl8);
}
function sofa(bx, b, s, t, len, alongS, Y, back) {
  bx(b, s - len / 2, s + len / 2, t - 0.42, t + 0.42, Y + 0.08, Y + 0.42, '#d8d2c4');
  bx(b, s - len / 2, s + len / 2, t - back * 0.42 - 0.1, t - back * 0.42 + 0.1, Y + 0.08, Y + 0.85, '#c9c2b2');
  for (let k = -1; k <= 1; k++) bx(b, s + k * len * 0.3 - 0.2, s + k * len * 0.3 + 0.2, t - back * 0.25 - 0.07, t - back * 0.25 + 0.07, Y + 0.45, Y + 0.75, ['#c2456b', '#2f5d7a', '#d8a13a'][k + 1]);
}

// una persona de fiesta, parada (pies en y, mira hacia el ángulo a): vestido corto o top y falda, o camisa y pantalón
const P_CLOTH = ['#111111', '#c9184a', '#e84a8a', '#d4af37', '#f4f1e8', '#7b2cbf', '#0d9488', '#1d3557', '#e63946', '#ffffff'];
const P_SKIN = ['#8d5a3b', '#a26b47', '#c08a63', '#d4a27c', '#b47a52'];
const P_HAIR = ['#17110d', '#2a1a10', '#4a2f1b', '#6b4423', '#c9a45c'];
function partier(b, x, y, z, a, r, arms, kind) {
  const pk = (l) => l[Math.floor(r() * l.length)];
  const s = 0.95 + r() * 0.1, fem = kind !== 'staff' && r() < 0.52, skin = pk(P_SKIN), cloth = kind === 'staff' ? '#111111' : pk(P_CLOTH);
  const legs = fem ? skin : pk(['#111111', '#16161d', '#1f2430', '#2b2d42', '#e9e4d8']), ca = Math.cos(a), sa = Math.sin(a);
  const at = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
  const part = (u, v, yy, sx, sy, sz, col) => { const [px, pz] = at(u * s, v * s); b.addGeometry(PRIM.box, M(px, y + yy * s, pz, sx * s, sy * s, sz * s, -a), col); };
  for (const v of [-0.1, 0.1]) { part(0, v, 0.43, 0.14, 0.8, 0.14, legs); part(0.04, v, 0.035, 0.24, 0.07, 0.12, fem ? pk(['#111111', '#c9184a', '#d4af37']) : '#111111'); }
  if (fem) part(0, 0, 0.84, 0.25, 0.36, 0.36, cloth); // la falda o la parte de abajo del vestido
  part(0, 0, 1.2, 0.22, 0.5, fem ? 0.33 : 0.4, fem && r() < 0.4 ? pk(P_CLOTH) : cloth);
  const up = arms && r() < 0.6 ? (r() < 0.5 ? -1 : 1) : 0; // un brazo arriba
  for (const v of [-1, 1]) {
    if (v === up) part(0.03, v * 0.27, 1.62, 0.1, 0.6, 0.1, fem ? skin : cloth);
    else part(0.03, v * 0.26, 1.16, 0.1, 0.58, 0.1, fem ? skin : cloth);
  }
  part(0, 0, 1.6, 0.21, 0.24, 0.2, skin);
  const hair = pk(P_HAIR);
  part(-0.02, 0, 1.72, 0.24, 0.1, 0.23, hair);
  if (fem) part(-0.1, 0, 1.5, 0.08, 0.4, 0.24, hair); // pelo largo
}

// ================= las luces de discoteca y la gente de la terraza (solo de noche) =================
function spotTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const addMat = (o = {}) => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, ...o });
const own = (m, moves = false) => { m.userData.own = true; if (moves) m.userData.moves = true; m.frustumCulled = !moves; m.renderOrder = 3; return m; };
const hue = (out, x) => { const n = DISCO.length, f = ((x % n) + n) % n, i = Math.floor(f); return out.copy(DISCO[i]).lerp(DISCO[(i + 1) % n], f - i); };

function disco({ north, h, g, low, y0, P, H, edge, club }) {
  const Y = YT, root = new THREE.Group();
  const roofW = (t) => edge(Math.max(T0, Math.min(T1, t))) - ROOF_W;
  g.add(root);
  const UP = [0, 1, 0], EAST = H(1, 0, 0), SOUTH = H(0, 0, 1);

  // 1) haces que salen de la terraza y barren el cielo: conos que se apagan hacia la punta
  const cone = new THREE.CylinderGeometry(1, 0.05, 1, 10, 1, true);
  cone.translate(0, 0.5, 0);
  { const p = cone.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = 1 - p.getY(i); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v * v; } cone.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const beams = [];
  // cuatro sobre la losa blanca, uno en el techo del salón, uno en el alero de la barra y uno en medio de la pista
  const src = [[edge(4.5) - 2.6, 4.5, roofY(4.5) + 0.1], [edge(16) - 2.6, 16, roofY(16) + 0.1], [edge(10) - 2.6, 10, roofY(10) + 0.1], [edge(21.8) - 2.6, 21.8, roofY(21.8) + 0.1], [-6, 14, Y + 4.0], [-1, 5.2, Y + 3.3], [5, 19.8, Y + 0.3]];
  for (let i = 0; i < (low ? 4 : src.length); i++) {
    const [s, t, y] = src[i], m = own(new THREE.Mesh(cone, addMat({ vertexColors: true })), true);
    const p = P(s, t, y);
    m.position.set(p[0], p[1], p[2]); m.scale.set(3.4, 42, 3.4); m.rotation.order = 'YXZ';
    root.add(m); beams.push(m);
  }

  // 2) el resplandor que sale por el borde de la terraza: una cortina de luz sobre la baranda, por tramos
  const curtain = (pts, hgt) => {
    const pos = [], col = [], idx = [];
    for (let i = 0; i < pts.length; i++) { const [s, t] = pts[i], a = P(s, t, Y + 0.1), c = P(s, t, Y + hgt); pos.push(a[0], a[1], a[2], c[0], c[1], c[2]); col.push(1, 1, 1, 0, 0, 0); if (i) { const k = i * 2; idx.push(k - 2, k, k + 1, k - 2, k + 1, k - 1); } }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = own(new THREE.Mesh(geo, addMat({ vertexColors: true })));
    root.add(m); return m;
  };
  const line = (a, c, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = a + ((c - a) * i) / n; o.push([edge(t) - 0.1, t]); } return o; };
  const glows = [curtain(line(T0, 9, 6), 4.6), curtain(line(9, 16.5, 6), 4.2), curtain(line(16.5, T1, 6), 3.6), curtain([[edge(T1) - 0.1, T1 - 0.08], [4, T1 - 0.08], [-10, T1 - 0.08], [-24, T1 - 0.08]], 3.4)];

  // 3) la losa blanca, bañada de color por debajo, y la tira de luz de su canto
  const wash = (() => {
    const pos = [], col = [], idx = [], N = 14, t0 = T0, t1 = T1 + 0.6;
    for (let i = 0; i <= N; i++) { const t = t0 + ((t1 - t0) * i) / N, e = edge(Math.min(T1, t)) + 0.5, a = P(roofW(t) + 0.1, t, roofY(t) - 0.44), c = P(e, t, roofY(t) - 0.44), d = P(e + 0.04, t, roofY(t) - 0.36), f = P(e + 0.04, t, roofY(t) - 0.04);
      pos.push(...a, ...c, ...d, ...f); col.push(0.5, 0.5, 0.5, 0.75, 0.75, 0.75, 1, 1, 1, 1, 1, 1);
      if (i) { const k = i * 4; idx.push(k - 4, k, k + 1, k - 4, k + 1, k - 3, k - 2, k + 2, k + 3, k - 2, k + 3, k - 1); } }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = own(new THREE.Mesh(geo, addMat({ vertexColors: true })));
    root.add(m); return m;
  })();

  // 4) focos de colores que recorren la pista (se ven desde arriba y desde la terraza)
  const disc = new THREE.CircleGeometry(1, 16); disc.rotateX(-Math.PI / 2);
  const spots = [], dot = spotTex();
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const m = own(new THREE.Mesh(disc, addMat({ map: dot })), true);
    m.scale.setScalar(2.2 + (i % 3) * 0.5);
    root.add(m); spots.push(m);
  }

  // 5) el letrero de neón de la discoteca, hacia la calle, en lo alto de la torre blanca
  const signs = [];
  for (const [txt, w, hh, s, t, y, n] of [['S.A.', 3.4, 1.5, TOWER_E + 0.12, (TN + T0) / 2, Y + 3.9, EAST], ['SOCIEDAD ANÓNIMA', 5.2, 0.55, TOWER_E + 0.12, (TN + T0) / 2, Y + 2.75, EAST]]) {
    const m = h.sign(txt, w, hh, { bg: '', fg: '#ffffff' });
    m.material.fog = false; m.material.depthWrite = false; m.material.color = new THREE.Color('#8a8f96');
    const p = P(s, t, y);
    g.add(h.put(m, p[0], p[1], p[2], n[0], n[2]));
    signs.push(m);
  }

  // 6) la gente de la terraza: bailando en la pista, en la barra y en la barra larga (aparece de noche)
  const r = rng(77);
  const crowd = [];
  // material propio: de noche las luces de la pista les dan un tinte de color que late con la música
  const pm = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#000000'), emissiveIntensity: 1 });
  const pmesh = (bb) => { const m = new THREE.Mesh(bb.build(), pm); m.userData.own = true; return m; };
  const dancers = [[[4.2, 19.4], [5.4, 20.4], [6.4, 19.2], [5, 18.3], [3.4, 20.6]], [[7.2, 20.6], [8.2, 18.6], [6.8, 17.7], [9.4, 19.6], [10, 21.4]], [[2.2, 19], [3, 17.8], [1.2, 20.6], [0.5, 18.6], [1.6, 22]]];
  for (const grp of dancers) {
    const bb = new Builder();
    for (const [s, t] of grp) partier(bb, X(s, t), y0 + Y + 0.06, Z(s, t), r() * TAU, r, 1);
    const m = pmesh(bb); m.userData.moves = true; m.frustumCulled = false;
    root.add(m); crowd.push(m);
  }
  { // los que conversan: en la barra, junto a la barra larga y bajo la pérgola; los meseros detrás de la barra y el DJ
    const bb = new Builder();
    for (const [s, t, a] of [[0.9, 6.8, Math.PI], [0.9, 8.3, Math.PI], [1, 10.6, Math.PI], [1.7, 9.4, 2.4], [4.8, 6.4, 1], [4.9, 9.6, 4], [7.7, 10.4, 2], [-5, 19.7, 0.5], [-4, 20.3, 3.6], [-8, 19.6, 1.2]]) partier(bb, X(s, t), y0 + Y + 0.06, Z(s, t), a + ANG, r, 0);
    for (const t of [6.5, 9.2, 12.4, 15.5]) partier(bb, X(edge(t) - 1.5, t), y0 + Y + 0.06, Z(edge(t) - 1.5, t), ANG + (r() - 0.5), r, 0);
    for (const t of [7.8, 10.4]) partier(bb, X(-1.9, t), y0 + Y + 0.06, Z(-1.9, t), ANG, r, 0, 'staff');
    partier(bb, X(5.4, 22.85), y0 + Y + 0.06, Z(5.4, 22.85), -Math.PI / 2 + ANG, r, 1, 'staff'); // el DJ, con un brazo arriba
    const m = pmesh(bb); root.add(m); crowd.push(m);
  }

  const col = new THREE.Color();
  const c0 = P(5.4, 19.6, Y + 0.09);
  return (dt, time) => {
    const n = NIGHT.value, k = Math.max(0, Math.min(1, (n - 0.3) / 0.45));
    root.visible = k > 0.01;
    for (const m of signs) m.material.color.copy(GRAY).lerp(hue(col, time * 0.12 + 1), k); // de día, letras grises; de noche, neón que cambia de color
    if (!root.visible) return;
    // el pulso del bombo (de la música, si está sonando; si no, a 124 por minuto)
    let pulse = club && club.pulse ? club.pulse() : -1;
    if (pulse < 0) pulse = Math.exp(-((time * 2.067) % 1) * 3.4);
    const slow = time * 0.16;
    for (let i = 0; i < beams.length; i++) {
      const m = beams[i];
      m.rotation.y = time * (0.22 + i * 0.05) * (i % 2 ? -1 : 1) + i * 1.9;
      m.rotation.x = 0.5 + 0.3 * Math.sin(time * 0.31 + i * 2.2);
      hue(m.material.color, slow + i * 1.37);
      m.material.opacity = k * (0.24 + 0.14 * pulse);
    }
    for (let i = 0; i < glows.length; i++) { hue(glows[i].material.color, slow * 1.6 + i * 1.7); glows[i].material.opacity = k * (0.3 + 0.24 * pulse); }
    hue(wash.material.color, slow * 1.6 + 0.8); wash.material.opacity = k * (0.42 + 0.26 * pulse);
    for (let i = 0; i < spots.length; i++) {
      const m = spots[i], a = time * (0.5 + i * 0.11) + i * 2.4, rr = 2.2 + 1.6 * Math.sin(time * 0.37 + i);
      m.position.set(c0[0] + Math.cos(a) * rr * 1.7, c0[1] + i * 0.004, c0[2] + Math.sin(a * 1.3) * rr);
      hue(m.material.color, slow * 3 + i * 1.13);
      m.material.opacity = k * (0.62 + 0.36 * pulse);
    }
    hue(pm.emissive, slow * 3).multiplyScalar(k * (0.035 + 0.035 * pulse));
    // la gente solo está con la fiesta; los de la pista suben y bajan con el bombo
    const party = k > 0.5;
    for (let i = 0; i < crowd.length; i++) { const m = crowd[i]; m.visible = party; if (i < dancers.length) { m.position.y = 0.07 * pulse * (i % 2 ? 0.7 : 1); m.rotation.y = 0; } }
  };
}
