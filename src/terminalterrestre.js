// Terminal Terrestre Dr. Jaime Roldós Aguilera (Av. Benjamín Rosales, junto al aeropuerto y al puente de la Unidad Nacional).
//
// Modelado a mano con las fotos de referencia y las vistas aéreas, sobre su huella de OpenStreetMap:
// - El edificio de 201 × 89 m: portal de columnas inclinadas, losa blanca, franja celeste con el nombre, franja azul,
//   ventanas y celosías oscuras, y los tres techos largos: dos alas blancas en voladizo con tornapuntas y, al centro, la
//   bóveda clara con costillas. La cara este es blanca, con los triángulos azules y celestes.
// - Adelante, los andenes de los buses urbanos: dos cubiertas celestes en semicírculo, una dentro de otra, con sus
//   carriles, bordillos y gente esperando; en medio, el jardín con la pileta. Los buses que entran, paran y salen de
//   día están en terminalbuses.js.
// - Al noreste, la isla y la fila de los taxis amarillos.
// - Atrás, los andenes numerados y el patio de los buses interprovinciales e intercantonales que llegan por los puentes.
//
// Antes este lugar era una pirámide genérica (monumentos.js) sobre una caja (north.js). Las casas de relleno que caían en
// el lote se quitan (world.exclusions). Los letreros son de texto propio y genérico (sin logotipos ni marcas).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat, NIGHT } from './fx.js';
import { heightAt } from './terrain.js';
import { CAR_TYPES } from './actors.js';
import { TAXI } from './carmodels.js';
import { palm, tree, lamp, bench, figure } from './oeste.js';
import { parkSlot } from './parked.js';
import { tickTerminalBuses } from './terminalbuses.js';

// ---------- el marco del edificio: s a lo largo (este), t hacia atrás (sur); la avenida queda en t negativo ----------
const O = [442.4, -5366.9];
const ANG = -0.3763, CA = Math.cos(ANG), SA = Math.sin(ANG), TAU = Math.PI * 2;
const X = (s, t) => O[0] + s * CA - t * SA, Z = (s, t) => O[1] + s * SA + t * CA;
// ---------- los andenes: centro de los arcos y radios de las cubiertas; el ángulo se mide en el mapa (0 este, 90° sur) ----------
const CC = [447.5, -5536.5], D = Math.PI / 180;
const OUTER = { r0: 68.6, r1: 78.6, a0: 35 * D, a1: 178 * D }, INNER = { r0: 49.2, r1: 59.4, a0: 41 * D, a1: 176 * D };
// la avenida: e a lo largo (al este) y n hacia el terminal; el centro de los arcos queda a 3,6 m de su eje
const AE = [0.9407, 0.3389], AN = [-0.3389, 0.9407], AV = 3.57;
const ax = (u, v) => CC[0] + AE[0] * u + AN[0] * v, az = (u, v) => CC[1] + AE[1] * u + AN[1] * v;
export const TERMINAL = { O, ANG, X, Z, CC };

const HS = 100.5, HT = 44.5; // media huella
const WHITE = '#eef1f3', WHITE2 = '#dfe4e7', ROOF = '#f2f4f5', ROOF2 = '#d9dfe2', CELESTE = '#35a7e8', CELESTE2 = '#5bbcf0', AZUL = '#1b57b4', NAVY = '#143a78';
const DARK = '#23292f', DARK2 = '#39424a', GLASS = '#2b3b49', GREY = '#a9b0b5', CONC = '#bfc3c4', CONC2 = '#a4a9ab', STEEL = '#d3d8db';
const PAVE = '#c9c2b4', PAVE2 = '#b7b0a2', ASPH = '#55585b', CURB = '#d6d3ca', GRASS = '#5f9d4b', HEDGE = '#3f7a3a', WATER = '#5fc3cf', LINE = '#e9e9e4';

const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const flatOf = (R) => { const f = []; for (const [s, t] of R) f.push(X(s, t), Z(s, t)); return f; };
const rectR = (s0, s1, t0, t1) => [[s0, t0], [s1, t0], [s1, t1], [s0, t1]];
const isLow = (north) => !!north.lowSpec || (north.world.facadeQ ?? 1) < 1;

// los taxis de la parada: los mismos modelos de taxi del tráfico, en amarillo, como clase de puesto propia (parked.js)
for (const [i, id] of ['m_kia_soluto', 'm_chevrolet_sail', 'm_chevrolet_aveo', 'm_nissan_versa', 'm_kia_rio'].entries()) {
  const t = CAR_TYPES[id + '_tx'] || CAR_TYPES[id];
  if (t) CAR_TYPES['taxi_p' + i] = { ...t, paint: TAXI, group: 'taxi_p' };
}

// el patio grande de atrás, entre sus vías: filas de puestos [x0, z0, x1, z1, cuántos, rumbo]
const LOTS = [
  [449.7, -5227.6, 426.6, -5186.3, 12, 0.512], [467.5, -5217.6, 444.4, -5176.3, 12, -2.63], [492.2, -5215.6, 464.8, -5166.9, 14, 0.513],
  [450.5, -5141.6, 439.9, -5122.9, 6, 0.516], [538.5, -5201.1, 503.4, -5141.9, 17, 0.535], [556, -5190.7, 521, -5131.5, 17, -2.606],
  [489.4, -5119.7, 477.3, -5101.9, 6, 0.594], [506.3, -5108.3, 503.9, -5104.8, 2, -2.547], [413.3, -5162.9, 402.6, -5144.3, 6, 0.522],
  [431, -5152.7, 420.3, -5134.1, 6, -2.62], [562.6, -5221.1, 586.8, -5230, 7, 1.22],
];

export function terminalTerrestre(north, h) {
  const w = north.world, lm = north.lm;
  const site = north.sites.find((s) => s.key === 'terminal');
  if (!site) return;
  // fuera las casas de relleno y los techos sueltos que aquí van modelados
  const zone = (R) => {
    let r = 0; const p = flatOf(R), n = p.length / 2; let x = 0, z = 0;
    for (let i = 0; i < p.length; i += 2) { x += p[i] / n; z += p[i + 1] / n; }
    for (let i = 0; i < p.length; i += 2) r = Math.max(r, Math.hypot(p[i] - x, p[i + 1] - z));
    w.exclusions.push({ x, z, r: r + 1, p });
  };
  zone(rectR(-100.5, 100.5, -44.5, 46)); // el edificio
  zone(rectR(-104, 104, -90, -44)); zone(rectR(100.5, 141, -64, 46)); zone(rectR(-140, -100.5, -62, -20));
  zone(rectR(-130, 140, 46, 76)); zone(rectR(-80, 70, 76, 103));
  const arc = [];
  for (let i = 0; i <= 32; i++) { const u = -96 + 6 * i, v = Math.sqrt(Math.max(0, 96 * 96 - u * u)); if (v > 2.5) arc.push(ax(u, v), az(u, v)); }
  arc.push(ax(95, 2.5), az(95, 2.5), ax(-95, 2.5), az(-95, 2.5));
  w.exclusions.push({ x: CC[0], z: CC[1], r: 97, p: arc });
  for (const [s, t, r] of [[0, -62, 44], [-60, -62, 40], [60, -62, 40], [-50, 0, 60], [50, 0, 60], [128, -8, 34], [-45, 70, 38], [10, 70, 38], [60, 70, 34]]) w.treeClear.push({ x: X(s, t), z: Z(s, t), r });
  w.treeClear.push({ x: ax(0, 44), z: az(0, 44), r: 50 }, { x: ax(-48, 34), z: az(-48, 34), r: 42 }, { x: ax(48, 34), z: az(48, 34), r: 42 });

  // sólidos: el núcleo de la planta baja, los paños de la cara este, los vestíbulos de la entrada y la pileta
  const ring = (R) => north.solid(h.ccw(flatOf(R)));
  ring(rectR(-84, 91.5, -28.5, 40.5));
  ring(rectR(99.8, 101.2, -49, -9)); ring(rectR(99.8, 101.2, 9, 40));
  ring(rectR(-6, 28, -61, -45));
  const pool = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; pool.push(ax(Math.cos(a) * 15.6, 19 + Math.sin(a) * 6.6), az(Math.cos(a) * 15.6, 19 + Math.sin(a) * 6.6)); }
  north.solid(h.ccw(pool));

  // el sitio es el mismo de siempre (misma clave, mismo orden): cambian su centro, su radio y su modelo
  site.x = X(15, -30); site.z = Z(15, -30); site.r = 170;
  site.make = (st) => build(north, h, st);

  // ?en=terminal: se parte a pie en la plaza, entre los taxis y los andenes, con el carro arrimado al lado (fuera de la
  // calzada, para no taparles el paso a los buses). main.js le suma 25 m a pos
  const at = { x: X(107, -52), z: Z(107, -52), face: { x: X(40, -60), z: Z(40, -60) }, car: { x: X(110.4, -47), z: Z(110.4, -47), h: ANG - Math.PI / 2 } };
  lm.exact ||= {};
  for (const k of ['terminal', 'terminalterrestre', 'jaimeroldos', 'terminalterrestreguayaquil']) { lm.exact[k] = at; lm.pos[k] = [at.x - 25, at.z - 25]; }
  const i = lm.info.find((q) => q.key === 'terminal');
  if (i) {
    i.name = 'Terminal Terrestre Jaime Roldós Aguilera'; i.x = X(0, 0); i.z = Z(0, 0); i.r = 150;
    i.desc = 'La puerta de Guayaquil por tierra: el edificio de tres techos largos y franja celeste, con los andenes en semicírculo de los buses urbanos adelante, la parada de taxis a un lado y, atrás, el patio de los interprovinciales e intercantonales que llegan por los puentes de la Unidad Nacional y Narcisa de Jesús.';
  }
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

// la franja, las cubiertas y los murales llevan un poco de luz propia, cada uno de su color: de día por el lado de sombra
// (como en las fotos, se ven celestes también desde abajo) y de noche iluminados
const DIA = 0.22;
function build(north, h, site) {
  const g = new THREE.Group(), b = new Builder(), bt = new Builder(), gl = new Builder();
  const low = isLow(north), rnd = rng(20261224), signs = [];
  const y0 = Math.max(heightAt(X(0, 0), Z(0, 0)), heightAt(CC[0], CC[1] + 60), heightAt(X(0, 60), Z(0, 60)));
  const P = (s, t, y) => [X(s, t), y0 + y, Z(s, t)];
  const H = (hs, hy, ht) => [hs * CA - ht * SA, hy, hs * SA + ht * CA];
  const UP = [0, 1, 0], DOWN = [0, -1, 0], EAST = H(1, 0, 0), WEST = H(-1, 0, 0), NORTH = H(0, 0, -1), SOUTH = H(0, 0, 1);
  const bx = (bb, s0, s1, t0, t1, ya, yb, col) => bb.addGeometry(PRIM.box, M(X((s0 + s1) / 2, (t0 + t1) / 2), y0 + (ya + yb) / 2, Z((s0 + s1) / 2, (t0 + t1) / 2), s1 - s0, yb - ya, t1 - t0, -ANG), col);
  const cy = (bb, s, t, ya, yb, r, col, prim = PRIM.cyl8) => bb.addGeometry(prim, M(X(s, t), y0 + (ya + yb) / 2, Z(s, t), r * 2, yb - ya, r * 2), col);
  const flat = (bb, s0, s1, t0, t1, y, col, up = true) => poly(bb, [P(s0, t0, y), P(s1, t0, y), P(s1, t1, y), P(s0, t1, y)], C(col), up ? UP : DOWN);
  const bar = (bb, a, c, r, col) => strut(bb, P(...a), P(...c), r, C(col));
  // cuerpo de perfil convexo [(t, y)…] estirado a lo largo de s; col puede ser [cara, arriba]
  const prof = (bb, s0, s1, Q, col, top = col, caps = true) => {
    let ct = 0, cyy = 0; for (const [t, y] of Q) { ct += t / Q.length; cyy += y / Q.length; }
    for (let i = 0; i < Q.length; i++) {
      const [ta, ya] = Q[i], [tc, yc] = Q[(i + 1) % Q.length], mt = (ta + tc) / 2 - ct, my = (ya + yc) / 2 - cyy;
      // la normal de la arista, hacia afuera del centro
      let nt = yc - ya, ny = -(tc - ta); if (nt * mt + ny * my < 0) { nt = -nt; ny = -ny; }
      const l = Math.hypot(nt, ny) || 1;
      poly(bb, [P(s0, ta, ya), P(s1, ta, ya), P(s1, tc, yc), P(s0, tc, yc)], C(ny / l > 0.6 ? top : col), H(0, ny / l, nt / l));
    }
    if (caps) { poly(bb, Q.map(([t, y]) => P(s0, t, y)), C(col), WEST); poly(bb, Q.map(([t, y]) => P(s1, t, y)), C(col), EAST); }
  };
  // letrero del marco del edificio: mira hacia n
  const sign = (text, wd, ht, s, t, y, n, o = {}) => signs.push(h.put(h.sign(text, wd, ht, o), X(s, t), y0 + y, Z(s, t), n[0], n[2]));

  // =====================================================================================================
  // la planta baja: el núcleo de locales y boleterías, y el portal de columnas inclinadas
  // =====================================================================================================
  const F = 6.2, TOP = 16.5; // piso alto y coronación del cuerpo
  prof(b, -84, 91.5, [[-28.5, -0.3], [40.5, -0.3], [40.5, F], [-28.5, F]], CONC2, CONC2);
  // locales al frente y al este (de noche iluminados), con sus letreros genéricos
  const SHOPS = ['BOLETERÍA', 'COMIDAS', 'FARMACIA', 'ENCOMIENDAS', 'CAFETERÍA', 'INFORMACIÓN', 'REVISTAS', 'ROPA', 'PANADERÍA', 'JUGOS', 'CELULARES', 'REGALOS', 'BOLETERÍA', 'HELADOS'];
  const shopC = ['#cfe2ee', '#f1dfb6', '#d9eedd', '#e9d5cd', '#efe6d2'];
  for (let i = 0; i < 14; i++) {
    const a = -84 + i * 12.5, c = a + 12.5;
    poly(bt, [P(a + 0.6, -28.56, 0.3), P(c - 0.6, -28.56, 0.3), P(c - 0.6, -28.56, 3.7), P(a + 0.6, -28.56, 3.7)], C(shopC[i % 5]), NORTH);
    for (let k = 1; k < (low ? 2 : 4); k++) { const q = a + (k * 12.5) / (low ? 2 : 4); bx(b, q - 0.06, q + 0.06, -28.68, -28.5, 0, 3.7, DARK2); }
    bx(b, a - 0.5, a + 0.5, -29.2, -28.5, 0, F, WHITE2);
    if (!low || i % 3 === 0) sign(SHOPS[i], 6.4, 0.95, (a + c) / 2, -28.66, 4.45, NORTH, { bg: i % 2 ? '#1b57b4' : '#f2f5f7', fg: i % 2 ? '#ffffff' : '#1b3f78' });
  }
  for (let i = 0; i < 5; i++) { const a = -26 + i * 13; poly(bt, [P(91.56, a + 0.6, 0.3), P(91.56, a + 12.4, 0.3), P(91.56, a + 12.4, 3.7), P(91.56, a + 0.6, 3.7)], C(shopC[(i + 2) % 5]), EAST); }
  // el cielo raso del portal, con sus tiras de luz
  flat(b, -HS, HS, -HT, HT, F, '#8d959a', false);
  for (let s = -94; s < 99; s += low ? 25 : 12.5) { bx(gl, s + 1.5, s + 7.5, -39.4, -39.1, F - 0.09, F - 0.02, '#f3f8ff'); if (!low) bx(gl, s + 1.5, s + 7.5, 47.4, 47.7, F - 0.2, F - 0.13, '#f3f8ff'); }
  // las columnas inclinadas del frente: abiertas abajo, como en las fotos; entre ellas, paños azules a trechos
  for (let i = 0; i <= 16; i++) {
    const s = -100 + i * 12.5;
    if (s > 98) continue;
    if (s > -9 && s < 31) { prof(b, s - 0.7, s + 0.7, [[-45.4, 0], [-43.6, 0], [-43.6, F], [-45.2, F]], CONC); continue; }
    prof(b, s - 0.7, s + 0.7, [[-48.6, 0], [-46.2, 0], [-43.4, F], [-45.4, F]], CONC);
    if (!low && s < 92) prof(b, s + 1.2, s + 2.6, [[-47.6, 0.2], [-47.1, 0.2], [-44.6, F], [-45.1, F]], i % 2 ? AZUL : CELESTE);
  }
  // atrás: los contrafuertes de los andenes, entre bus y bus
  for (let i = 0; i <= 16; i++) {
    const s = -100 + i * 12.5;
    if (s < -62) { cy(b, s, 41.4, 0, F, 0.5, CONC); continue; }
    prof(b, s - 0.55, s + 0.55, [[49.4, 0], [51.8, 0], [48.6, F + 5], [47.4, F + 5]], CONC);
    prof(b, s - 0.55, s + 0.55, [[44.4, F + 3.6], [48.4, F + 3.6], [47.8, F + 5], [44.4, F + 5]], CONC);
  }

  // =====================================================================================================
  // el cuerpo alto
  // =====================================================================================================
  prof(b, -HS, 99.8, [[-HT, F], [HT, F], [HT, TOP], [-HT, TOP]], GREY, ROOF2);
  // ---- el frente: losa blanca, franja celeste con el nombre, franja azul, ventanas, faja gris y celosía ----
  prof(b, -HS, 99.8, [[-46.4, F], [-HT, F], [-HT, 7.4], [-46.4, 7.4]], WHITE);
  prof(bt, -HS, 99.8, [[-45.9, 7.4], [-HT, 7.4], [-HT, 11], [-45.6, 11]], CELESTE);
  prof(bt, -HS, 99.8, [[-45.7, 11], [-HT, 11], [-HT, 11.8], [-45.6, 11.8]], AZUL);
  poly(bt, [P(-HS, -44.62, 11.8), P(99.8, -44.62, 11.8), P(99.8, -44.62, 14.7), P(-HS, -44.62, 14.7)], C(GLASS), NORTH);
  const fs = low ? 6.25 : 3.125;
  for (let s = -HS + fs; s < 99; s += fs) prof(b, s - 0.14, s + 0.14, [[-45.5, 11.8], [-44.6, 11.8], [-44.6, 14.7], [-45.9, 14.7]], WHITE2);
  prof(b, -HS, 99.8, [[-46, 14.7], [-HT, 14.7], [-HT, 15.9], [-46.2, 15.9]], WHITE2);
  // la celosía alta, metida bajo el techo
  prof(b, -97, 97.5, [[-42.6, TOP], [42.6, TOP], [42.6, 20.2], [-42.6, 20.2]], DARK);
  for (let k = 0; k < (low ? 2 : 4); k++) { const y = 16.2 + (k * 3.8) / (low ? 2 : 4); prof(b, -97, 97.5, [[-43.3, y], [-42.6, y + 0.1], [-42.6, y + 0.4], [-43.3, y + 0.3]], '#59646d'); prof(b, -97, 97.5, [[43.3, y], [42.6, y + 0.1], [42.6, y + 0.4], [43.3, y + 0.3]], '#59646d'); }
  // el nombre sobre la franja celeste: de este a oeste, como se lee desde la avenida
  sign('TERMINAL TERRESTRE DE GUAYAQUIL', 50, 2.7, 46, -45.98, 9.2, NORTH, { bg: '', fg: '#143a78' });
  sign('“DR. JAIME ROLDÓS AGUILERA”', 42, 2.7, -7, -45.98, 9.2, NORTH, { bg: '', fg: '#143a78' });

  // ---- atrás: faja blanca, celosía y ventanas ----
  prof(b, -HS, 99.8, [[HT, F], [45.6, F], [45.6, 7.6], [HT, 7.6]], WHITE);
  poly(bt, [P(-HS, 44.62, 8.2), P(99.8, 44.62, 8.2), P(99.8, 44.62, 11.2), P(-HS, 44.62, 11.2)], C(GLASS), SOUTH);
  for (let k = 0; k < (low ? 2 : 5); k++) { const y = 11.9 + (k * 4) / (low ? 2 : 5); bx(b, -HS, 99.8, 44.5, 45.1, y, y + 0.32, DARK2); }
  prof(bt, -HS, 99.8, [[HT, 15.6], [45.4, 15.6], [45.4, TOP + 0.3], [HT, TOP + 0.3]], CELESTE);
  for (let s = -HS + 6.25; s < 99; s += low ? 25 : 6.25) bx(b, s - 0.15, s + 0.15, 44.5, 45.2, 7.6, 15.6, WHITE2);

  // ---- la cara oeste: gris clara, con su franja y ventanas corridas ----
  for (const [ya, yb, col, bb] of [[7.4, 11, CELESTE, bt], [11, 11.8, AZUL, bt], [12.4, 14.4, GLASS, bt]]) poly(bb, [P(-HS - 0.06, -HT, ya), P(-HS - 0.06, HT, ya), P(-HS - 0.06, HT, yb), P(-HS - 0.06, -HT, yb)], C(col), WEST);
  sign('TERMINAL TERRESTRE', 26, 2.5, -HS - 0.16, 0, 9.2, WEST, { bg: '', fg: '#ffffff' });

  // =====================================================================================================
  // la cara este: el muro blanco que baja hasta el suelo, con los triángulos azules y celestes
  // =====================================================================================================
  const ET = 19.3, EA = -50, EB = -45.2, EC = 45; // alto, pie y cabeza del borde inclinado de adelante, borde de atrás
  const eEdge = (y) => EA + ((EB - EA) * y) / ET;
  // con el vano de la puerta de los taxis (t de −9 a 9, hasta 5,2 m)
  prof(b, 99.8, 101.2, [[EA, 0], [-9, 0], [-9, 5.2], [eEdge(5.2), 5.2]], WHITE);
  prof(b, 99.8, 101.2, [[9, 0], [40, 0], [40, 5.2], [9, 5.2]], WHITE);
  prof(b, 99.8, 101.2, [[eEdge(5.2), 5.2], [EC, 5.2], [EC, ET], [EB, ET]], WHITE, ROOF2);
  const ev = (R, col, d = 0) => poly(bt, R.map(([t, y]) => P(101.26 + d, t, y)), C(col), EAST);
  // la equis: el cruce a 14 m del borde de adelante; arriba azul, a la derecha celeste, abajo azul
  ev([[-41.5, ET], [-25, ET], [-34.5, 9.8]], AZUL);
  ev([[EB + 0.1, ET - 1.4], [eEdge(1.2) + 0.1, 1.2], [-37, 9]], CELESTE);
  ev([[-45.5, 0.05], [-27, 0.05], [-34.8, 7.6]], AZUL);
  ev([[-21.5, ET], [-13.5, ET], [-27.5, 5.6], [-31, 9.4]], CELESTE);
  ev([[-28.6, 4.6], [-24.5, 0.05], [-17, 0.05], [-26.6, 7]], CELESTE2, 0.01);
  // las franjas en diagonal que corren hacia atrás
  ev([[-12, 12.2], [43, 12.2], [40.4, 15.4], [-9.4, 15.4]], AZUL);
  ev([[-15.4, 7.2], [44.8, 7.2], [44.8, 10.6], [-13, 10.6]], CELESTE);
  for (const [ya, yb] of [[13.1, 14.5], [8.2, 9.6]]) ev([[2, ya], [41, ya], [41, yb], [2, yb]], GLASS, 0.02);
  sign('TERMINAL TERRESTRE', 20, 1.9, 101.34, -2.5 + 14, 16.9, EAST, { bg: '', fg: '#1b57b4' });
  // la marquesina de la puerta de los taxis
  prof(b, 101.2, 111.4, [[-11, 5.2], [11, 5.2], [11, 5.65], [-11, 5.65]], CELESTE, ROOF);
  for (const t of [-9.6, 0, 9.6]) cy(b, 110.2, t, 0, 5.2, 0.2, WHITE2);
  flat(gl, 103, 109.6, -0.2, 0.2, 5.16, '#f3f8ff', false);
  sign('TAXIS', 5.4, 1.15, 111.48, 0, 6.35, EAST, { bg: '#f6c90e', fg: '#1c1c1c' });
  sign('SALIDA A TAXIS', 7, 0.9, 101.32, 0, 4.5, EAST, { bg: '#1b57b4', fg: '#ffffff' });

  // =====================================================================================================
  // los techos: dos alas en voladizo y la bóveda del centro
  // =====================================================================================================
  for (const q of [-1, 1]) {
    prof(b, -99, 97.5, [[q * 54, 19.4], [q * 16, 21.6], [q * 16, 22.15], [q * 54, 19.95]], WHITE2, ROOF);
    // nervaduras del techo y tornapuntas del voladizo
    for (let s = -98.8; s <= 97.6; s += low ? 32.7 : 16.35) prof(b, s - 0.16, s + 0.16, [[q * 53.8, 19.95], [q * 16.2, 22.13], [q * 16.2, 22.36], [q * 53.8, 20.18]], ROOF2, '#cfd6da', false);
    for (let s = -92.75; s < 89; s += low ? 25 : 12.5) {
      const tb = q * 45.8, yb = q < 0 ? 15.8 : 16.6;
      bar(b, [s, tb, yb], [s, q * 52.4, 19.45], 0.13, STEEL);
      if (!low) { bar(b, [s, tb, yb], [s - 4.4, q * 50, 19.55], 0.09, STEEL); bar(b, [s, tb, yb], [s + 4.4, q * 50, 19.55], 0.09, STEEL); }
    }
    bx(b, -99, 97.5, q < 0 ? -52.6 : 52.3, q < 0 ? -52.3 : 52.6, 19.2, 19.5, STEEL);
  }
  // la bóveda: 16 m de luz a cada lado del eje no, 15; con costillas y los tímpanos de vidrio
  prof(b, -90, 78, [[-15.8, 20.2], [15.8, 20.2], [15.8, 21.4], [-15.8, 21.4]], WHITE2, ROOF2);
  const NV = low ? 8 : 12, vt = (k) => { const a = Math.PI * (k / NV); return [-Math.cos(a) * 14.6, 21.4 + Math.sin(a) * 4.4]; };
  const vault = (bb, s0, s1, lift, col, col2 = col) => {
    for (let k = 0; k < NV; k++) {
      const [ta, ya] = vt(k), [tc, yc] = vt(k + 1), nt = (ta + tc) / 2, ny = (ya + yc) / 2 - 18;
      poly(bb, [P(s0, ta, ya + lift), P(s1, ta, ya + lift), P(s1, tc, yc + lift), P(s0, tc, yc + lift)], C(k % 2 ? col : col2), H(0, ny, nt));
    }
  };
  vault(b, -88, 76, 0, '#e6edf1', '#eef3f6');
  for (let s = -88; s <= 76.1; s += low ? 20.5 : 10.25) vault(b, s - 0.35, s + 0.35, 0.22, '#c3ccd1');
  for (const [s, n] of [[-88, WEST], [76, EAST]]) { const Q = []; for (let k = 0; k <= NV; k++) { const [t, y] = vt(k); Q.push(P(s, t, y)); } poly(bt, Q, C(GLASS), n); }
  // al este de la bóveda, los equipos de aire detrás de su antepecho
  bx(b, 97, 97.4, -15.8, 15.8, 20.2, 21.8, WHITE);
  for (const [s, t] of [[82, -11], [84, -2], [90, 3], [82, 8]]) { bx(b, s, s + 3.4, t, t + 5, 20.2, 22.2, STEEL); if (!low) cy(b, s + 1.7, t + 2.5, 22.2, 22.6, 1, DARK2); }
  if (!low) for (let s = -70; s < 75; s += 29) for (const q of [-1, 1]) bx(b, s, s + 3, q * 18.4 - 1.2, q * 18.4 + 1.2, 21.8, 23.3, STEEL);

  // =====================================================================================================
  // las entradas del frente: el vestíbulo de vidrio y las dos marquesinas
  // =====================================================================================================
  prof(bt, -6, 28, [[-61, 0], [-46.6, 0], [-46.6, 6.6], [-61, 5.2]], GLASS);
  for (let s = -6; s <= 28.1; s += low ? 8.5 : 4.25) bx(b, s - 0.1, s + 0.1, -61.18, -60.95, 0, 5.3, STEEL);
  for (const s of [-6, 28]) for (let t = -61; t < -46; t += 4.8) bx(b, s - 0.12, s + 0.12, t, t + 0.18, 0, 5.4, STEEL);
  poly(bt, [P(6, -61.1, 0.1), P(16, -61.1, 0.1), P(16, -61.1, 3.1), P(6, -61.1, 3.1)], C('#dfeaf0'), NORTH);
  prof(b, -10, 32, [[-66, 5.4], [-46.4, 7.1], [-46.4, 7.5], [-66, 5.9]], '#c4ccd1', '#dde3e6');
  sign('ENTRADA PRINCIPAL', 11, 1.1, 11, -61.3, 4.2, NORTH, { bg: '#1b57b4', fg: '#ffffff' });
  const marq = (s0, s1, label) => {
    prof(b, s0, s1, [[-60, 5], [-46.4, 5.9], [-46.4, 6.3], [-60, 5.45]], '#c4ccd1', '#dde3e6');
    for (let s = s0 + 2; s < s1; s += (s1 - s0 - 4) / 3 - 0.001) cy(b, s, -57.6, 0, 5.1, 0.2, WHITE2);
    flat(gl, s0 + 3, s1 - 3, -53.3, -53, 5.36, '#f3f8ff', false);
    sign(label, 8, 1.05, (s0 + s1) / 2, -60.1, 6.0, NORTH, { bg: '#1b57b4', fg: '#ffffff' });
  };
  marq(50, 82, 'LLEGADAS'); marq(-68, -38, 'SALIDAS');

  // =====================================================================================================
  // el suelo: la plaza de adelante y sus juntas
  // =====================================================================================================
  flat(b, -100, 116, -66, -28.6, 0.056, PAVE);
  flat(b, 0, 104, -84, -66, 0.055, PAVE);
  flat(b, -100, 108, 40.5, 46, 0.056, CONC2);
  flat(b, 91.5, 116, -28.6, 40.5, 0.056, PAVE);
  const AR = (r, a, y) => [CC[0] + Math.cos(a) * r, y0 + y, CC[1] + Math.sin(a) * r];
  // sector de corona entre dos radios y dos ángulos
  const sector = (bb, r0, r1, a0, a1, ya, yb, col, N, up = true) => {
    for (let k = 0; k < N; k++) { const a = a0 + ((a1 - a0) * k) / N, c = a0 + ((a1 - a0) * (k + 1)) / N; poly(bb, [AR(r0, a, ya), AR(r1, a, yb), AR(r1, c, yb), AR(r0, c, ya)], C(Array.isArray(col) ? col[k % col.length] : col), up ? UP : DOWN); }
  };
  // canto vertical de un arco: mira hacia afuera (o = 1) o hacia el centro (−1)
  const rim = (bb, r, a0, a1, ya, yb, col, N, o) => {
    for (let k = 0; k < N; k++) { const a = a0 + ((a1 - a0) * k) / N, c = a0 + ((a1 - a0) * (k + 1)) / N, m = (a + c) / 2; poly(bb, [AR(r, a, ya), AR(r, c, ya), AR(r, c, yb), AR(r, a, yb)], C(col), [Math.cos(m) * o, 0, Math.sin(m) * o]); }
  };
  const NA = low ? 18 : 36;
  sector(b, 78, 93, 30 * D, 180 * D, 0.058, 0.058, [PAVE, PAVE, PAVE2], NA);
  if (!low) {
    for (let s = -93.75; s < 100; s += 12.5) flat(b, s - 0.2, s + 0.2, -66, -49, 0.075, PAVE2);
    for (const t of [-52, -60]) flat(b, -100, 100, t - 0.2, t + 0.2, 0.08, PAVE2);
  }

  // =====================================================================================================
  // los andenes de los buses urbanos: dos cubiertas celestes en semicírculo
  // =====================================================================================================
  sector(b, 57.6, 69.5, 33 * D, 180 * D, 0.088, 0.088, ASPH, NA); sector(b, 41.2, 49.6, 27 * D, 178 * D, 0.088, 0.088, ASPH, NA);
  // la plataforma de espera con su bordillo amarillo
  const plat = (r0, r1, a0, a1) => {
    sector(b, r0, r1, a0, a1, 0.2, 0.2, CURB, NA);
    rim(b, r0, a0, a1, 0, 0.2, '#e2b93a', NA, -1); rim(b, r1, a0, a1, 0, 0.2, '#e2b93a', NA, 1);
    for (const [a, o] of [[a0, -1], [a1, 1]]) poly(b, [AR(r0, a, 0), AR(r1, a, 0), AR(r1, a, 0.2), AR(r0, a, 0.2)], C('#e2b93a'), [-Math.sin(a) * o, 0, Math.cos(a) * o]);
    sector(b, r0 + 0.55, r0 + 0.95, a0, a1, 0.215, 0.215, '#e8c33a', NA);
  };
  plat(69.5, 78, 36 * D, 177 * D); plat(49.8, 57.4, 42 * D, 175 * D);
  // la cubierta: paños celestes escalonados, más altos hacia afuera, con su canto azul y la estructura blanca
  const canopy = (K, n, label) => {
    const da = (K.a1 - K.a0) / n, rc = (K.r0 + K.r1) / 2;
    for (let i = 0; i < n; i++) {
      const a = K.a0 + i * da + 0.0016, c = K.a0 + (i + 1) * da - 0.0016, st = i % 2 ? 0.14 : 0, m = (a + c) / 2, ya = 4.75 + st, yb = 5.75 + st;
      const top = [AR(K.r0, a, ya), AR(K.r1, a, yb), AR(K.r1, c, yb), AR(K.r0, c, ya)];
      poly(bt, top, C(i % 2 ? CELESTE2 : CELESTE), UP);
      poly(bt, top.map(([x, y, z]) => [x, y - 0.24, z]), C('#d5ecfa'), DOWN);
      const side = (p, q, n3, col) => poly(bt, [[p[0], p[1] - 0.3, p[2]], [q[0], q[1] - 0.3, q[2]], [q[0], q[1] + 0.06, q[2]], [p[0], p[1] + 0.06, p[2]]], C(col), n3);
      side(top[0], top[3], [-Math.cos(m), 0, -Math.sin(m)], AZUL); side(top[1], top[2], [Math.cos(m), 0, Math.sin(m)], AZUL);
      side(top[0], top[1], [Math.sin(a), 0, -Math.cos(a)], AZUL); side(top[3], top[2], [-Math.sin(c), 0, Math.cos(c)], AZUL);
      // las nervaduras de los paños
      if (!low) for (const f of [1 / 3, 2 / 3]) { const q = a + (c - a) * f; strut(b, AR(K.r0 + 0.1, q, ya + 0.05), AR(K.r1 - 0.1, q, yb + 0.05), 0.05, C('#2b8fd0')); }
      if (low && i % 2) continue;
      // columna central con brazos
      const cb = AR(rc, m, 0.2), ct = AR(rc, m, 4.2);
      strut(b, cb, ct, 0.17, C(WHITE));
      strut(b, ct, AR(K.r0 + 0.9, m, ya - 0.2), 0.1, C(WHITE)); strut(b, ct, AR(K.r1 - 0.9, m, yb - 0.38), 0.1, C(WHITE));
      // la luz bajo la cubierta
      const lx = AR(rc - 1.6, m - da * 0.32, 4.72), lz = AR(rc - 1.6, m + da * 0.32, 4.72); strut(gl, lx, lz, 0.07, C('#f3f8ff'));
      if (!low && i % 3 === 1) { const [x, , z] = AR(rc + 1.4, m, 0); bench(b, x, y0 + 0.2, z, m + Math.PI / 2); }
    }
    // los letreros de las paradas, en las puntas y al medio
    for (const [f, t] of label) {
      const a = K.a0 + (K.a1 - K.a0) * f, [x, y, z] = AR(K.r0 - 0.12, a, 4.62), nn = [-Math.cos(a), 0, -Math.sin(a)];
      signs.push(h.put(h.sign(t, 6.2, 0.85, { bg: '#1b57b4', fg: '#ffffff' }), x, y, z, nn[0], nn[2]));
    }
  };
  canopy(OUTER, low ? 20 : 30, low ? [[0.5, 'BUSES URBANOS']] : [[0.12, 'ANDÉN 1'], [0.31, 'ANDÉN 2'], [0.5, 'BUSES URBANOS'], [0.69, 'ANDÉN 3'], [0.88, 'ANDÉN 4']]);
  canopy(INNER, low ? 14 : 22, low ? [[0.5, 'BUSES URBANOS']] : [[0.18, 'ANDÉN 5'], [0.5, 'BUSES URBANOS'], [0.82, 'ANDÉN 6']]);
  // la gente que espera
  const CLOTH = ['#c0392b', '#2f6fb0', '#e8e3d6', '#3c7d4f', '#d08b2c', '#5b4a86', '#2c3e50', '#b9517a'], SKIN = ['#a8744f', '#8d5b3c', '#c08a63'];
  const wait = (rA, rB, a0, a1, n) => { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * ((i + 0.2 + rnd() * 0.6) / n), [x, , z] = AR(rA + (rB - rA) * rnd(), a, 0); figure(b, x, y0 + 0.2, z, a + Math.PI + (rnd() - 0.5) * 1.6, 0.92 + rnd() * 0.12, CLOTH[Math.floor(rnd() * 8)], SKIN[Math.floor(rnd() * 3)]); } };
  wait(70.8, 77, 40 * D, 172 * D, low ? 14 : 44); wait(50.6, 56.4, 46 * D, 170 * D, low ? 8 : 26);
  // los pasos cebra de las puntas de los carriles
  for (const [r0, r1, a] of [[58.4, 68.8, 34.5], [58.4, 68.8, 179], [42, 49, 31], [42, 49, 172]]) for (let r = r0; r < r1; r += 1.5) {
    const p = a * D, q = p + 3.2 / r; poly(b, [AR(r, p, 0.135), AR(r + 0.75, p, 0.135), AR(r + 0.75, q, 0.135), AR(r, q, 0.135)], C(LINE), UP);
  }

  // los corredores cubiertos: de la marquesina este al andén y, al oeste, hacia el parqueo
  const cover = (s0, s1, t0, t1, y) => {
    prof(b, s0, s1, [[t0, y], [t1, y], [t1, y + 0.32], [t0, y + 0.32]], '#c4ccd1', '#dfe5e8');
    const al = t1 - t0 > s1 - s0, n = Math.max(2, Math.round((al ? t1 - t0 : s1 - s0) / 7));
    for (let i = 0; i <= n; i++) for (const q of [0, 1]) { const s = al ? (q ? s1 - 0.6 : s0 + 0.6) : s0 + 0.8 + ((s1 - s0 - 1.6) * i) / n, t = al ? t0 + 0.8 + ((t1 - t0 - 1.6) * i) / n : (q ? t1 - 0.6 : t0 + 0.6); cy(b, s, t, 0, y, 0.12, WHITE2, PRIM.cyl6); }
    if (al) flat(gl, (s0 + s1) / 2 - 0.12, (s0 + s1) / 2 + 0.12, t0 + 2, t1 - 2, y - 0.02, '#f3f8ff', false); else flat(gl, s0 + 2, s1 - 2, (t0 + t1) / 2 - 0.12, (t0 + t1) / 2 + 0.12, y - 0.02, '#f3f8ff', false);
  };
  cover(63.5, 70.5, -78.5, -60.2, 4.3); cover(-104, -66, -65.5, -60.5, 4.3);

  // =====================================================================================================
  // el jardín del medio con la pileta y el busto
  // =====================================================================================================
  const AP = (u, v, y) => [ax(u, v), y0 + y, az(u, v)];
  const G0 = 11, GR = 40.8, NG = low ? 14 : 26;
  {
    const seg = (R, v0, y, col) => { const m = Math.sqrt(R * R - v0 * v0), a0 = Math.atan2(v0, m), Q = [AP(m, v0, y)]; for (let k = 0; k <= NG; k++) { const a = a0 + ((Math.PI - 2 * a0) * k) / NG; Q.push(AP(Math.cos(a) * R, Math.sin(a) * R, y)); } Q.push(AP(-m, v0, y)); Q.shift(); poly(b, Q, C(col), UP); };
    seg(GR, G0, 0.1, GRASS); seg(29.5, G0, 0.125, PAVE); seg(24.5, G0 + 1.4, 0.15, PAVE2);
    // el seto en arco y las flores
    for (let k = 0; k < NG; k++) { const a = Math.PI * (0.09 + (0.82 * (k + 0.5)) / NG), r = 31.2; const [x, y, z] = AP(Math.cos(a) * r, Math.sin(a) * r, 0.55); b.addGeometry(PRIM.box, M(x, y, z, 1.3, 0.9, (Math.PI * 0.82 * r) / NG, -(a + Math.atan2(AE[1], AE[0]))), k % 5 === 2 ? '#c8527a' : HEDGE); }
    // la pileta: borde, agua y chorros
    const N = 18, el = (f, y) => { const Q = []; for (let i = 0; i < N; i++) { const a = (i / N) * TAU; Q.push(AP(Math.cos(a) * 15 * f, 19 + Math.sin(a) * 6 * f, y)); } return Q; };
    const e0 = el(1.05, 0), e1 = el(1.05, 0.55), e2 = el(1, 0.55), e3 = el(1, 0.36);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = ((i + 0.5) / N) * TAU, o = [AE[0] * Math.cos(a) + AN[0] * Math.sin(a), 0, AE[1] * Math.cos(a) + AN[1] * Math.sin(a)]; poly(b, [e0[i], e0[j], e1[j], e1[i]], C(WHITE2), o); poly(b, [e1[i], e1[j], e2[j], e2[i]], C(WHITE), UP); poly(b, [e2[i], e2[j], e3[j], e3[i]], C(WHITE2), o.map((q) => -q)); }
    poly(bt, e3, C(WATER), UP);
    for (let i = 0; i < (low ? 7 : 15); i++) { const u = -11.6 + (23.2 * i) / (low ? 6 : 14), hh = 2.2 + 1.5 * Math.cos((u / 12) * 1.4), [x, y, z] = AP(u, 19 + (i % 2 ? 1.6 : -1.6), 0.36); bt.addGeometry(PRIM.cone8, M(x, y + hh / 2, z, 0.5, hh, 0.5), '#e4f5fa'); }
    // el pedestal con el busto
    { const [x, y, z] = AP(0, 28.4, 0); b.addGeometry(PRIM.box, M(x, y + 1.1, z, 1.5, 2.2, 1.5, -Math.atan2(AE[1], AE[0])), WHITE2); b.addGeometry(PRIM.box, M(x, y + 2.55, z, 0.9, 0.7, 0.5, -Math.atan2(AE[1], AE[0])), '#6b5a3c'); b.addGeometry(PRIM.sphere, M(x, y + 3.2, z, 0.55, 0.7, 0.55), '#6b5a3c'); }
    // las palmeras en arco
    for (let k = 0; k < (low ? 8 : 15); k++) { const a = Math.PI * (0.11 + (0.78 * k) / (low ? 7 : 14)), r = 36 + (k % 2 ? 1.6 : -1.2), [x, , z] = AP(Math.cos(a) * r, Math.sin(a) * r, 0); palm(b, x, y0 + 0.1, z, 0.95 + rnd() * 0.25); }
    for (const u of [-22, 22]) { const [x, , z] = AP(u, 15, 0); lamp(b, gl, x, y0 + 0.12, z, 5); }
  }

  // =====================================================================================================
  // los taxis: la isla con los carros de frente y la fila junto a la acera
  // =====================================================================================================
  const aE = Math.atan2(SA, CA), aN = Math.atan2(-CA, SA); // rumbos: hacia el este y hacia el frente
  flat(b, 111.5, 146, -50, 46, 0.05, ASPH);
  flat(b, 121.6, 134.4, -35, 30.5, 0.085, '#5d6063');
  for (const [t0, t1] of [[-41.5, -34.4], [30.4, 38]]) { flat(b, 122.4, 132.6, t0, t1, 0.16, GRASS); for (const t of [t0, t1]) bx(b, 122.4, 132.6, t - 0.12, t + 0.12, 0, 0.2, CURB); for (const s of [122.4, 132.6]) bx(b, s - 0.12, s + 0.12, t0, t1, 0, 0.2, CURB); }
  for (const [s, t] of [[127.5, -38], [127.5, 34.2]]) palm(b, X(s, t), y0 + 0.12, Z(s, t), 0.95);
  for (let i = 0; i < 21; i++) {
    const t = -32 + i * 2.9;
    flat(b, 125.2, 130.8, t - 1.51, t - 1.39, 0.115, LINE);
    if (rnd() < (low ? 0.6 : 0.82)) parkSlot(X(128, t), Z(128, t), aE, { owner: b, type: 'taxi_p' });
  }
  for (let i = 0; i < 9; i++) { const t = -30 + i * 6.2; if (Math.abs(t) > 4 || i % 2) parkSlot(X(114, t), Z(114, t), aN, { owner: b, type: 'taxi_p' }); }
  for (const t of [-24, 18]) lamp(b, gl, X(120.4 + 11.5, t), y0, Z(120.4 + 11.5, t), 6);

  // =====================================================================================================
  // atrás: los andenes numerados y el patio de los interprovinciales e intercantonales
  // =====================================================================================================
  flat(b, -76, 98, 46, 103, 0.052, ASPH);
  prof(b, -62.5, 87.5, [[48.8, 5.3], [50.4, 5.3], [50.4, 6.4], [48.8, 6.4]], CELESTE, ROOF2); // la viga de los números
  let nb = 1;
  for (let i = 3; i < 15; i++) {
    const c = -93.75 + i * 12.5;
    if (!low || i % 2) sign(String(nb).padStart(2, '0') + ' · ' + String(nb + 1).padStart(2, '0'), 4.6, 1.0, c, 50.5, 5.85, SOUTH, { bg: '#f08a24', fg: '#ffffff' });
    nb += 2;
    if (c > 72 || c < -60) continue;
    for (const o of [-4.3, 0, 4.3]) flat(b, c + o - 0.07, c + o + 0.07, 50.6, 62.6, 0.11, LINE);
    bx(b, c - 5.4, c + 5.4, 47.9, 49.3, 0, 0.35, CURB); // el andén de abordaje
    for (const o of [-2.15, 2.15]) if (rnd() < 0.72) parkSlot(X(c + o, 56.6), Z(c + o, 56.6), aN, { owner: b, type: 'bus' });
  }
  sign('BUSES INTERPROVINCIALES E INTERCANTONALES', 46, 1.9, 12, 45.75, 6.95 + 7, SOUTH, { bg: '#1b57b4', fg: '#ffffff' });
  // la segunda fila y el patio grande
  for (let s = -58; s <= 60; s += 4.3) {
    flat(b, s - 2.22, s - 2.08, 82.4, 94.6, 0.11, LINE);
    if (rnd() < (low ? 0.4 : 0.62)) parkSlot(X(s, 88.5), Z(s, 88.5), aN, { owner: b, type: 'bus' });
  }
  for (const [xa, za, xb, zb, n, a] of LOTS) {
    const dx = (xb - xa) / (n - 1), dz = (zb - za) / (n - 1), ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i <= n; i++) {
      const x = xa + dx * i, z = za + dz * i, lx = x - dx / 2, lz = z - dz / 2, y = y0 + 0.1;
      poly(b, [[lx - ca * 6 - sa * 0.07, y, lz - sa * 6 + ca * 0.07], [lx + ca * 6 - sa * 0.07, y, lz + sa * 6 + ca * 0.07], [lx + ca * 6 + sa * 0.07, y, lz + sa * 6 - ca * 0.07], [lx - ca * 6 + sa * 0.07, y, lz - sa * 6 - ca * 0.07]], C(LINE), UP);
      if (i < n && rnd() < (low ? 0.4 : 0.66)) parkSlot(x, z, a, { owner: b, type: 'bus' });
    }
  }
  // los viajeros en los andenes de atrás
  for (let i = 0; i < (low ? 8 : 26); i++) { const s = -58 + rnd() * 128; figure(b, X(s, 48.6), y0 + 0.35, Z(s, 48.6), Math.atan2(CA, -SA) + (rnd() - 0.5) * 2, 0.92 + rnd() * 0.12, CLOTH[Math.floor(rnd() * 8)], SKIN[Math.floor(rnd() * 3)]); }

  // =====================================================================================================
  // faroles y árboles de la plaza
  // =====================================================================================================
  for (let s = -88; s < 100; s += low ? 38 : 19) if (s < -12 || s > 34) lamp(b, gl, X(s, -63.5), y0 + 0.05, Z(s, -63.5), 6);
  for (const s of [-40, 0, 40, 80]) lamp(b, gl, X(s, 71), y0 + 0.05, Z(s, 71), 9);
  for (const [s, t] of [[-90, -56], [-76, -56], [-30, -58], [-20, -58], [38, -58], [90, -56], [104, -40], [106, -26]]) { bx(b, s - 1.3, s + 1.3, t - 1.3, t + 1.3, 0, 0.5, CURB); tree(b, X(s, t), y0 + 0.4, Z(s, t), 1.05 + rnd() * 0.25, rnd() < 0.5 ? '#4f8a3f' : '#5b9646'); }
  for (const s of [-84, 45]) if (!low) for (const o of [-6, 6]) bench(b, X(s + o, -53), y0 + 0.06, Z(s + o, -53), aE);

  // ---------- las mallas ----------
  g.add(north.mesh(b));
  const wash = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#ffffff'), emissiveIntensity: DIA });
  wash.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); };
  const tm = north.mesh(bt, wash); tm.userData.own = true; g.add(tm);
  if (!gl.empty) g.add(new THREE.Mesh(gl.build(), glowMat));
  for (const s of signs) g.add(s);
  site.anim = (dt) => {
    const k = Math.max(0, Math.min(1, (NIGHT.value - 0.25) / 0.5));
    wash.emissiveIntensity = DIA + 0.3 * k * k * (3 - 2 * k);
    tickTerminalBuses(dt); // los buses urbanos de los andenes solo existen con el terminal armado
  };
  return g;
}
