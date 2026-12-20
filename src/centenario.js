// El Parque Centenario, en la Av. 9 de Octubre entre Lorenzo de Garaycoa y Pedro Moncayo, en el centro (diseño
// propio y simplificado). En el medio, la Columna de los Próceres del 9 de Octubre (1918): la base escalonada de
// granito, el pedestal de mármol rosa con los cuatro próceres en bronce (Olmedo al este, Villamil al norte, Antepara
// al oeste y Febres Cordero al sur), las cuatro alegorías en los ángulos (la Historia, la Justicia, el Patriotismo y el
// Heroísmo), los bajorrelieves de la gesta de octubre y los ocho medallones; el fuste de bronce con el Acta y las
// figuras que suben en espiral, el capitel de mármol blanco con la joven arrodillada e Ícaro, y en la cima la Libertad
// con la antorcha y el cóndor que levanta el vuelo. En los accesos, las estatuas de bronce: los Aurigas (dos caballos con
// sus aurigas) en la entrada de Lorenzo de Garaycoa, Cronos con la serpiente de los deseos contra la piedra bruta en la
// de Pedro Moncayo, Hermes con su sombrero alado en la de Víctor Manuel Rendón y las Artes Aplicadas (la ninfa de la
// rueda de la industria y el ovillo de las hilanderas) en la de José Vélez. También la plaza redonda, el paseo de la
// 9 de Octubre y el de la 6 de Marzo, los faroles, las bancas, los parterres de flores y la Fuente de los Leones.
// El anillo de la plaza, los caminos, la fuente y el lugar de cada estatua salen de OpenStreetMap (los nodos de las
// estatuas; en el mapa, Cronos figura como «Poséidon» con la descripción de Cronos). Como en north.js, se arma al
// acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addDisc, addRibbon, addFlatPolygon } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';
import { Sculpt } from './monumentos.js';

const TAU = Math.PI * 2;
// ---------- marco del parque ----------
// el centro del anillo de la plaza (camino de OSM alrededor de la columna); u a lo largo de la 9 de Octubre (al este)
// y v al norte (hacia Víctor Manuel Rendón)
export const C = [-473.2, -204.8];
export const E = [0.95675, 0.29092];
export const N = [E[1], -E[0]];
export const P = (u, v) => [C[0] + u * E[0] + v * N[0], C[1] + u * E[1] + v * N[1]];
// dirección (du, dv) del marco → vector del mundo
const D = (du, dv) => [du * E[0] + dv * N[0], du * E[1] + dv * N[1]];
// el lugar de cada estatua (nodos de OSM, en u, v) y hacia dónde mira (hacia afuera del parque, a su calle)
// m: hacia qué lado del pedestal queda el paseo (en la v de la escultura, que mira al este y tiene +v al sur)
export const SITES = {
  // nodes 4955195668 y 4955195967 «Los Aurigas»: a los dos lados de la entrada por Lorenzo de Garaycoa (en OSM
  // quedan a 16 y 6 m del eje del paseo; aquí se ponen parejos, a unos 10,5 m)
  aurigaN: { u: 77.5, v: 14.6, face: [1, 0], m: 1 },
  aurigaS: { u: 79.0, v: -6.4, face: [1, 0], m: -1 },
  // node 4955191062 (en OSM «Poséidon», con la descripción de Cronos), hacia la 9 de Octubre y Pedro Moncayo
  cronos: { u: -58.4, v: 13.0, face: [-1, 0] },
  // node 4955201703 «Hermes», hacia Víctor Manuel Rendón y la 6 de Marzo
  hermes: { u: -17.5, v: 73.1, face: [-0.1, 1] },
  // node 4955199581 «Estatua de Las Artes Aplicadas (Oficios)», hacia José Vélez y la 6 de Marzo
  aplicadas: { u: 29.8, v: -99.2, face: [0.15, -1] },
};
// la Fuente de los Leones (agua de OSM), en el cuadrante suroeste
export const FUENTE = { u: -28.5, v: -75.1, r: 9.6 };
// el paseo de la 9 de Octubre (este y oeste) y el camino de la 6 de Marzo (norte y sur), en u, v
export const PATHS = {
  este: { pts: [[20, 1.0], [87.5, 4.6]], w: 12 },
  oeste: { pts: [[-20, 0.6], [-60.6, 4.6]], w: 12 },
  norte: { pts: [[-1.2, 20], [-10.1, 84.2]], w: 8 },
  sur: { pts: [[2.4, -20], [15.4, -90.9], [21.3, -97.8], [22.2, -101.2]], w: 8 },
};
export const PLAZA_R = 27;
const ring = (u, v, r, n = 16, a0 = 0) => { const o = []; for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU; o.push(...P(u + Math.cos(a) * r, v + Math.sin(a) * r)); } return o; };
const rectF = (u, v, lu, lv, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot), o = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const du = (a * lu) / 2, dv = (b * lv) / 2; o.push(...P(u + du * c - dv * s, v + du * s + dv * c)); }
  return o;
};
// el tamaño del pedestal de cada estatua (a lo largo de hacia dónde mira, de costado)
const PED = { aurigaN: [5.0, 2.6], aurigaS: [5.0, 2.6], cronos: [2.8, 2.8], hermes: [2.4, 2.4], aplicadas: [2.4, 2.4] };
const faceRot = (f) => Math.atan2(f[1], f[0]);

const COL = {
  pav: '#d8ceb9', pav2: '#c4b69c', pav3: '#a99a80', granito: '#a39d92', granito2: '#8c867b', rosa: '#c49c90', rosa2: '#b48a7e',
  blanco: '#ece6da', bronce: '#5e4b30', bronce2: '#4b3c26', bronce3: '#6d5a3b', fuste: '#5f5238', hierro: '#24282b',
  cesped: '#5b8c43', flor1: '#d23c3c', flor2: '#f0c419', flor3: '#f3f0ea', madera: '#7a5332', agua: '#3f7fa3', piedra: '#cfc6b4',
};

const SPH = new THREE.IcosahedronGeometry(0.5, 2);

export class Centenario {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    // árboles: la plaza, los paseos, las estatuas y la fuente quedan libres
    w.treeClear.push({ x: C[0], z: C[1], r: PLAZA_R + 3 });
    for (const p of Object.values(PATHS)) for (let i = 0; i + 1 < p.pts.length; i++) {
      const [a, b] = [p.pts[i], p.pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s <= L; s += 5) { const t = s / L; const [x, z] = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); w.treeClear.push({ x, z, r: p.w / 2 + 2.5 }); }
    }
    for (const s of Object.values(SITES)) { const [x, z] = P(s.u, s.v); w.treeClear.push({ x, z, r: 6 }); }
    { const [x, z] = P(FUENTE.u, FUENTE.v); w.treeClear.push({ x, z, r: FUENTE.r + 3 }); }
    // lo que no se atraviesa: la base de la columna, los pedestales y la fuente
    north.solid(h.ccw(rectF(0, 0, 13.2, 13.2)));
    for (const [k, s] of Object.entries(SITES)) north.solid(h.ccw(rectF(s.u, s.v, PED[k][0], PED[k][1], faceRot(s.face))));
    north.solid(h.ccw(ring(FUENTE.u, FUENTE.v, FUENTE.r + 0.3, 16)));
    const info = (key, name, desc, u, v, r, extra = {}) => { const [x, z] = P(u, v); lm.info.push({ key, name, desc, r, x, z, ...extra }); };
    info('centenario', 'Parque Centenario', 'El parque de la Av. 9 de Octubre entre Lorenzo de Garaycoa y Pedro Moncayo: la plaza redonda con la Columna de los Próceres, el paseo de la 9 de Octubre, los faroles, la Fuente de los Leones y las estatuas de bronce en los accesos.', 0, 0, 110, { short: 'Parque Centenario', big: true });
    info('aurigas', 'Los Aurigas', 'Dos caballos briosos con sus aurigas, a los lados de la entrada por la 9 de Octubre y Lorenzo de Garaycoa: las pasiones que el espíritu humano debe dominar (Juan Rovira).', 78, 4, 16, { short: 'Los Aurigas' });
    info('cronos', 'Cronos', 'En la entrada de la 9 de Octubre y Pedro Moncayo: agita en sus manos la serpiente de los deseos contra la piedra bruta de su destino (Juan Rovira).', SITES.cronos.u, SITES.cronos.v, 10, { short: 'Cronos' });
    info('hermes', 'Hermes', 'En la entrada de Víctor Manuel Rendón: el dios de la inteligencia, con las dos alas sobre la cabeza que simbolizan el vuelo del pensamiento (José Homs).', SITES.hermes.u, SITES.hermes.v, 10, { short: 'Hermes' });
    info('artesaplicadas', 'Las Artes Aplicadas', 'En la entrada de José Vélez: la ninfa de las artes menores, una mujer semidesnuda con la rueda de la industria y el ovillo de las hilanderas (Juan Rovira).', SITES.aplicadas.u, SITES.aplicadas.v, 10, { short: 'Artes Aplicadas' });
    north.site('centenario', C[0], C[1], 120, () => this.build());
    // ?en=: main.js le suma 25 m en x y z; los puntos caen en los paseos, lejos de las calles (no se mueven a la calzada)
    const start = (u, v) => { const [x, z] = P(u, v); return [x - 25, z - 25]; };
    lm.pos.centenario = lm.pos.parquecentenario = lm.pos.proceres = lm.pos.columna = lm.pos.columnadelosproceres = start(44, 2);
    lm.pos.aurigas = lm.pos.losaurigas = start(66, 3.6);
    lm.pos.cronos = start(-44, 2.4);
    lm.pos.hermes = start(-6.5, 56);
    lm.pos.artesaplicadas = lm.pos.aplicadas = start(13, -78);
    lm.pos.fuenteleones = lm.pos.fuentedelosleones = start(-12, -60);
  }

  build() {
    const low = this.north.lowSpec;
    const y0 = heightAt(C[0], C[1]);
    const g = new THREE.Group();
    g.position.y = y0;
    const b = new Builder(), gl = new Builder();
    this.G = low ? PRIM.ico : PRIM.sphere;
    this.lamps = [];
    this.pavement(b);
    this.beds(b);
    this.column(g, b, gl);
    this.aurigas(g, b, gl, 'aurigaN'); this.aurigas(g, b, gl, 'aurigaS');
    this.cronos(g, b, gl); this.hermes(g, b, gl); this.aplicadas(g, b, gl);
    this.fuente(b, gl);
    this.furniture(b, gl);
    if (b.idx.length) g.add(this.north.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    // charcos de luz de los faroles (de noche); pools() ya suma la altura del suelo
    const pl = this.north.lm.pools && this.north.lm.pools(this.lamps.map(([x, z]) => [x, z, 9]));
    if (pl) { const q = new THREE.Group(); q.position.y = -y0; q.add(pl); g.add(q); }
    return g;
  }

  // ---------- piso: la plaza redonda, los paseos y los caminos ----------
  pavement(b) {
    // el disco de la plaza, con su borde y un anillo más oscuro
    const disc = (r, y, col, n = 48) => addFlatPolygon(b, ring(0, 0, r, n), y, col);
    disc(PLAZA_R, 0.1, COL.pav3);
    disc(PLAZA_R - 0.9, 0.105, COL.pav);
    const band = (r0, r1, y, col, n = 48) => {
      const c = new THREE.Color(col), base = b.count;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * TAU;
        for (const r of [r0, r1]) { const [x, z] = P(Math.cos(a) * r, Math.sin(a) * r); b.vert(x, y, z, 0, 1, 0, c); }
      }
      for (let k = 0; k < n; k++) { const i = base + k * 2; b.idx.push(i, i + 1, i + 3, i, i + 3, i + 2); b.idx.push(i, i + 3, i + 1, i, i + 2, i + 3); }
    };
    band(17.6, 18.8, 0.11, COL.pav3);
    band(15.0, 15.6, 0.11, COL.pav2);
    // rayos de adoquín oscuro entre el anillo y el borde
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU + TAU / 48, ca = Math.cos(a), sa = Math.sin(a);
      addRibbon(b, [...P(ca * 18.8, sa * 18.8), ...P(ca * (PLAZA_R - 1), sa * (PLAZA_R - 1))], 0.45, 0.112, COL.pav2, { caps: false });
    }
    // los paseos, con su borde
    for (const p of Object.values(PATHS)) {
      const flat = p.pts.flatMap(([u, v]) => P(u, v));
      addRibbon(b, flat, p.w + 0.8, 0.095, COL.pav3, { caps: false });
      addRibbon(b, flat, p.w, 0.1, COL.pav, { caps: false });
      // franja central de adoquín más oscuro en el paseo de la 9 de Octubre
      if (p.w > 10) addRibbon(b, flat, 2.2, 0.106, COL.pav2, { caps: false });
    }
    // el alrededor de cada estatua
    for (const [k, s] of Object.entries(SITES)) addFlatPolygon(b, rectF(s.u, s.v, PED[k][0] + 3.0, PED[k][1] + 3.0, faceRot(s.face)), 0.1, COL.pav);
    // el alrededor de la fuente
    addFlatPolygon(b, ring(FUENTE.u, FUENTE.v, FUENTE.r + 3.2, 24), 0.1, COL.pav);
    // y el camino que va de la fuente a la plaza
    addRibbon(b, [...P(FUENTE.u + 7, FUENTE.v + 9), ...P(-12, -21)], 3.2, 0.1, COL.pav, { caps: false });
  }

  // ---------- parterres de flores alrededor del monumento ----------
  beds(b) {
    // aberturas donde llegan los caminos (en grados del marco)
    const gaps = [2.6, 97.8, 178, 278].map((d) => (d * Math.PI) / 180);
    const inGap = (a) => gaps.some((q) => Math.abs(((a - q + Math.PI * 3) % TAU) - Math.PI) < 0.2);
    const r0 = 11.2, r1 = 14.4, n = 72, c1 = new THREE.Color(COL.granito), c2 = new THREE.Color(COL.cesped);
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU, am = (a0 + a1) / 2;
      if (inGap(am)) continue;
      // tierra con césped, un poco levantada, con su bordillo de granito
      const q = [[r0, a0], [r1, a0], [r1, a1], [r0, a1]].flatMap(([r, a]) => P(Math.cos(a) * r, Math.sin(a) * r));
      addFlatPolygon(b, q, 0.32, c2);
      for (const r of [r0, r1]) {
        const [x, z] = P(Math.cos(am) * r, Math.sin(am) * r), len = r * (a1 - a0) + 0.05;
        const [tx, tz] = D(-Math.sin(am), Math.cos(am));
        b.addGeometry(PRIM.box, M(x, 0.2, z, len, 0.4, 0.22, Math.atan2(-tz, tx)), c1);
      }
      // flores en dos hileras
      if (k % 2 === 0) for (const [r, col] of [[r0 + 0.9, k % 4 ? COL.flor1 : COL.flor2], [r1 - 0.9, k % 4 ? COL.flor3 : COL.flor1]]) {
        const [x, z] = P(Math.cos(am) * r, Math.sin(am) * r);
        b.addGeometry(PRIM.ico, M(x, 0.52, z, 0.75, 0.42, 0.75), col);
      }
    }
  }

  // ---------- figura humana: plantilla de 1.8 m que mira hacia u (v > 0 es la derecha), escalada k veces ----------
  // o.arms: { l: [codo, muñeca], r: [codo, muñeca] }; o.legs (opcional): { l: [rodilla, tobillo], r: [...] }
  figure(S, base, k, o) {
    const G = this.G;
    const [u0, y0, v0] = base, T = (u, y, v) => [u0 + u * k, y0 + y * k, v0 + v * k];
    const BR = o.col || COL.bronce, BR2 = o.col2 || COL.bronce2;
    const E2 = (c, s, col = BR, rot, geo = G) => S.ell(T(...c), s.map((q) => q * k), col, rot, geo);
    const ch = (pts, r0, r1, col) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const r = r0 + (r1 - r0) * (i / Math.max(1, pts.length - 2));
        S.seg(T(...pts[i]), T(...pts[i + 1]), r * k, col, PRIM.cyl8);
        if (i + 2 < pts.length) S.ell(T(...pts[i + 1]), [2 * r * k, 2 * r * k, 2 * r * k], col, [0, 0, 0], G);
      }
    };
    const lean = o.lean || 0; // el torso se inclina hacia adelante (+) o atrás (-)
    const L = (u, y, v) => [u + (y - 0.95) * lean, y, v];
    for (const s of [-1, 1]) {
      const key = s < 0 ? 'l' : 'r';
      if (o.legs && o.legs[key]) {
        const [kn, an] = o.legs[key];
        ch([[0, 0.95, s * 0.11], kn, an], 0.075, 0.055, BR);
        E2([an[0] + 0.07, an[1] - 0.04, an[2]], [0.28, 0.09, 0.11], BR2);
      } else {
        const st = (o.stride || 0) * s;
        ch([[st * 0.5, 0.95, s * 0.11], [st + 0.02, 0.5, s * 0.12], [st, 0.09, s * 0.12]], 0.075, 0.055, BR);
        E2([st + 0.07, 0.045, s * 0.12], [0.28, 0.09, 0.11], BR2);
      }
    }
    if (o.skirt) E2([0.01, o.skirtY || 0.62, 0], [o.skirtW || 0.44, o.skirtH || 1.1, o.skirtD || 0.52], o.skirt);
    if (o.coat) S.seg(T(...L(-0.01, 1.45, 0)), T(0.0, 0.52, 0), 0.215 * k, o.coat, PRIM.cyl12);
    E2([0, 1.0, 0], [0.27, 0.24, 0.37]);
    if (o.loin) E2([0.04, 0.9, 0], [0.3, 0.24, 0.39], o.loin);
    E2(L(0, 1.27, 0), [0.27, 0.48, 0.4]);
    E2(L(0.02, 1.43, 0), [0.3, 0.3, 0.46]);
    if (o.bust) for (const s of [-1, 1]) E2(L(0.12, 1.34, s * 0.1), [0.14, 0.15, 0.15]);
    S.seg(T(...L(0, 1.52, 0)), T(...L(0.01, 1.66, 0)), 0.065 * k, BR, PRIM.cyl8);
    const hd = L(0.02 + (o.headU || 0), 1.73 + (o.headY || 0), o.headV || 0);
    E2(hd, [0.22, 0.26, 0.2]);
    if (o.hair) E2([hd[0] - 0.05, hd[1] + 0.04, hd[2]], [0.22, 0.24, 0.22], o.hair);
    if (o.beard) E2([hd[0] + 0.07, hd[1] - 0.1, hd[2]], [0.13, 0.17, 0.15], o.beard);
    for (const [s, key] of [[-1, 'l'], [1, 'r']]) {
      const [el, wr] = o.arms[key];
      ch([L(0, 1.47, s * 0.21), el, wr], 0.06, 0.045, BR);
      E2([wr[0], wr[1] - 0.04, wr[2]], [0.1, 0.12, 0.07], BR2);
    }
    if (o.extra) o.extra(T, E2, ch);
  }

  // placa con el nombre en la cara de un pedestal: a la distancia u del centro, hacia afuera
  plaque(g, S, text, sub, u, y, w = 2.2, both = false) {
    for (const s of both ? [1, -1] : [1]) {
      const p = S.p(u * s, y, 0);
      g.add(this.h.put(this.h.sign(text, w, 0.5, { bg: '#2f3a44', fg: '#efe6cf', sub }), p.x, y, p.z, S.fx * s, S.fz * s));
    }
  }
  spots(S, gl, r, n, y = 0.3) {
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU + 0.4; const was = S.b; S.b = gl; S.ell([Math.cos(a) * r, y, Math.sin(a) * r], [0.5, 0.25, 0.5], '#fff2c8', [0, 0, 0], PRIM.ico); S.b = was; }
  }
  // un pedestal clásico de dos piedras: zócalo, dado y cornisa (lu a lo largo de u)
  pedestal(S, lu, lv, h, col = COL.granito, col2 = COL.granito2) {
    S.ell([0, 0.2, 0], [lu + 0.6, 0.4, lv + 0.6], col2, [0, 0, 0], PRIM.box);
    S.ell([0, 0.55, 0], [lu + 0.25, 0.3, lv + 0.25], col, [0, 0, 0], PRIM.box);
    S.ell([0, 0.7 + (h - 1.05) / 2, 0], [lu, h - 1.05, lv], COL.rosa, [0, 0, 0], PRIM.box);
    S.ell([0, h - 0.2, 0], [lu + 0.35, 0.4, lv + 0.35], col, [0, 0, 0], PRIM.box);
  }

  // ---------- la Columna de los Próceres ----------
  column(g, b, gl) {
    const G = this.G, low = this.north.lowSpec;
    // Sculpt mira al este: u = este, v = sur (la derecha mirando al este)
    const S = new Sculpt(b, C[0], C[1], E, 1918);
    const bx = (c, s, col) => S.ell(c, s, col, [0, 0, 0], PRIM.box);
    // gradas de granito
    bx([0, 0.175, 0], [17, 0.35, 17], COL.granito2);
    bx([0, 0.525, 0], [15, 0.35, 15], COL.granito);
    bx([0, 0.875, 0], [13, 0.35, 13], COL.granito2);
    // zócalo y pedestal de mármol rosa con sus pilastras en las esquinas
    bx([0, 1.35, 0], [8.0, 0.6, 8.0], COL.granito);
    bx([0, 4.45, 0], [7.0, 5.6, 7.0], COL.rosa);
    for (const su of [-1, 1]) for (const sv of [-1, 1]) bx([su * 3.35, 4.45, sv * 3.35], [0.7, 5.6, 0.7], COL.rosa2);
    bx([0, 7.5, 0], [7.7, 0.5, 7.7], COL.granito);
    bx([0, 7.85, 0], [7.2, 0.2, 7.2], COL.blanco);
    // dado superior con los ocho medallones y el remate
    bx([0, 9.0, 0], [5.0, 2.1, 5.0], COL.rosa);
    bx([0, 10.25, 0], [5.6, 0.4, 5.6], COL.granito);
    bx([0, 10.6, 0], [4.4, 0.3, 4.4], COL.blanco);
    // las cuatro caras: u, v del centro de la cara, normal (nu, nv) y su lateral (tu, tv)
    const faces = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    const PROCERES = [
      // Olmedo (este): con la levita, sostiene el pergamino del Acta en la izquierda y la derecha al pecho
      { name: 'OLMEDO', arms: { l: [[0.12, 1.15, -0.32], [0.36, 1.22, -0.2]], r: [[0.16, 1.2, 0.3], [0.24, 1.36, 0.08]] }, scroll: true },
      // Villamil (norte): marino, la mano en la empuñadura del sable
      { name: 'VILLAMIL', arms: { l: [[0.02, 1.15, -0.3], [0.12, 0.98, -0.24]], r: [[0.06, 1.16, 0.3], [0.1, 0.92, 0.3]] }, sword: true },
      // Antepara (oeste): señala hacia adelante con la derecha
      { name: 'ANTEPARA', arms: { l: [[0.04, 1.14, -0.3], [0.1, 0.9, -0.28]], r: [[0.26, 1.4, 0.3], [0.52, 1.52, 0.32]] } },
      // Febres Cordero (sur): militar, apoyado en el sable
      { name: 'FEBRES CORDERO', arms: { l: [[0.1, 1.12, -0.3], [0.3, 0.98, -0.18]], r: [[0.06, 1.16, 0.3], [0.12, 0.94, 0.28]] }, sword: true, cape: true },
    ];
    faces.forEach(([fu, fv], i) => {
      const tu = -fv, tv = fu;
      // podio de cada prócer, adelantado sobre las gradas
      bx([fu * 4.3, 1.5, fv * 4.3], [fu ? 1.8 : 3.0, 1.2, fv ? 1.8 : 3.0], COL.granito);
      bx([fu * 4.3, 2.18, fv * 4.3], [fu ? 2.0 : 3.2, 0.16, fv ? 2.0 : 3.2], COL.blanco);
      // bajorrelieve de la gesta de octubre arriba del prócer
      const rel = (du, y, dv, s, col) => bx([fu * 3.56 + tu * du, y, fv * 3.56 + tv * du], fu ? [0.14 * s[2], s[1], s[0]] : [s[0], s[1], 0.14 * s[2]], col);
      rel(0, 6.05, 0, [4.6, 1.5, 1], COL.bronce2);
      rel(0, 6.05, 0, [4.9, 1.75, 0.6], COL.granito);
      for (let q = -2; q <= 2; q++) {
        const [x, z] = [fu * 3.66 + tu * q * 0.85, fv * 3.66 + tv * q * 0.85];
        S.ell([x, 5.95 + (q % 2) * 0.05, z], [0.32, 1.05, 0.32], COL.bronce3, [0, 0, 0], G);
        S.ell([x, 6.55, z], [0.22, 0.24, 0.22], COL.bronce3, [0, 0, 0], G);
      }
      // dos medallones de bronce por cara en el dado superior
      for (const s of [-1, 1]) {
        const [x, z] = [fu * 2.55 + tu * s * 1.2, fv * 2.55 + tv * s * 1.2];
        S.seg([x - fu * 0.08, 9.05, z - fv * 0.08], [x + fu * 0.1, 9.05, z + fv * 0.1], 0.45, COL.bronce, PRIM.cyl12);
        S.ell([x + fu * 0.12, 9.05, z + fv * 0.12], [0.3, 0.38, 0.3], COL.bronce3, [0, 0, 0], G);
      }
      // el prócer de bronce (2,8 m) mirando hacia afuera
      const pr = PROCERES[i], [wx, wz] = (() => { const p = S.p(fu * 4.2, 0, fv * 4.2); return [p.x, p.z]; })();
      const SF = new Sculpt(b, wx, wz, (() => { const d = S.d(fu, 0, fv); return [d.x, d.z]; })(), 1820 + i);
      this.figure(SF, [0, 2.26, 0], 1.55, {
        coat: COL.bronce3, stride: 0.06, arms: pr.arms,
        extra: (T, E2) => {
          E2([-0.12, 1.05, 0], [0.14, 0.9, 0.52], COL.bronce2);
          E2([0.0, 1.46, 0], [0.33, 0.1, 0.52], COL.bronce2);
          if (pr.scroll) SF.seg(T(0.36, 1.12, -0.28), T(0.36, 1.34, -0.1), 0.04 * 1.55, COL.bronce3, PRIM.cyl8);
          if (pr.sword) SF.seg(T(0.12, 0.92, 0.32), T(0.02, 0.15, 0.36), 0.025 * 1.55, COL.bronce2, PRIM.cyl6);
          if (pr.cape) E2([-0.16, 1.15, 0], [0.12, 1.0, 0.62], COL.bronce2, [0, 0.06, 0]);
        },
      });
      // la placa con el nombre en el podio
      const p = S.p(fu * 5.22, 1.5, fv * 5.22), d = S.d(fu, 0, fv);
      g.add(this.h.put(this.h.sign(pr.name, fu ? 1.6 : 2.4, 0.42, { bg: '#5a4a32', fg: '#efe2bf' }), p.x, 1.55, p.z, d.x, d.z));
    });
    // las cuatro alegorías en los ángulos, sobre su plinto
    const ALEG = [
      // la Historia: libro cerrado contra el pecho
      { su: 1, sv: -1, o: { arms: { l: [[0.12, 1.2, -0.3], [0.3, 1.32, -0.08]], r: [[0.12, 1.2, 0.3], [0.3, 1.3, 0.1]] }, book: 'cerrado' } },
      // la Justicia: el libro abierto en la izquierda y la espada en la derecha
      { su: -1, sv: -1, o: { arms: { l: [[0.16, 1.2, -0.3], [0.42, 1.3, -0.18]], r: [[0.08, 1.22, 0.32], [0.22, 1.1, 0.36]] }, book: 'abierto', sword: true } },
      // el Patriotismo: envuelto en la bandera
      { su: -1, sv: 1, o: { arms: { l: [[0.14, 1.25, -0.3], [0.3, 1.45, -0.14]], r: [[0.1, 1.2, 0.3], [0.22, 1.04, 0.28]] }, flag: true } },
      // el Heroísmo: el joven que levanta una pequeña estatua de la libertad
      { su: 1, sv: 1, o: { arms: { l: [[0.06, 1.15, -0.3], [0.12, 0.95, -0.28]], r: [[0.1, 1.75, 0.3], [0.12, 2.05, 0.26]] }, male: true } },
    ];
    for (const a of ALEG) {
      const cu = a.su * 5.3, cv = a.sv * 5.3;
      bx([cu, 1.6, cv], [2.2, 1.5, 2.2], COL.rosa);
      bx([cu, 2.45, cv], [2.5, 0.2, 2.5], COL.granito);
      const p = S.p(cu, 0, cv), d = S.d(a.su, 0, a.sv);
      const SF = new Sculpt(b, p.x, p.z, [d.x, d.z], 33 + cu);
      const o = a.o, K = 1.35;
      this.figure(SF, [0, 2.55, 0], K, {
        col: COL.bronce, col2: COL.bronce2, arms: o.arms,
        skirt: o.male ? null : COL.bronce3, skirtY: 0.55, skirtH: 1.12, loin: o.male ? COL.bronce2 : null, bust: !o.male,
        hair: o.male ? null : COL.bronce2,
        extra: (T, E2) => {
          if (o.book === 'cerrado') E2([0.32, 1.36, 0.01], [0.1, 0.34, 0.26], COL.bronce2, [0, 0, 0], PRIM.box);
          if (o.book === 'abierto') { E2([0.46, 1.36, -0.2], [0.3, 0.04, 0.42], COL.bronce3, [0, 0, 0.3], PRIM.box); }
          if (o.sword) SF.seg(T(0.22, 1.08, 0.36), T(0.3, 0.1, 0.4), 0.03 * K, COL.bronce2, PRIM.cyl6);
          if (o.flag) { E2([-0.05, 1.05, 0.02], [0.5, 1.4, 0.62], COL.bronce2, [0, 0, 0.05]); E2([0.05, 1.6, -0.18], [0.34, 0.5, 0.3], COL.bronce2); }
          if (o.male) {
            // la estatuilla en lo alto de la mano
            E2([0.12, 2.15, 0.26], [0.12, 0.28, 0.12], COL.bronce3);
            E2([0.12, 2.33, 0.26], [0.09, 0.09, 0.09], COL.bronce3);
            SF.seg(T(0.12, 2.3, 0.3), T(0.12, 2.5, 0.32), 0.015 * K, COL.bronce3, PRIM.cyl6);
          }
        },
      });
    }
    // el fuste de bronce (10,8 m) sobre su basa, con el Acta y las figuras que suben en espiral
    S.ell([0, 11.0, 0], [3.2, 0.5, 3.2], COL.blanco, [0, 0, 0], PRIM.cyl16);
    S.ell([0, 11.4, 0], [2.7, 0.35, 2.7], COL.fuste, [0, 0, 0], PRIM.cyl16);
    const y1 = 11.55, y2 = 22.35, r0 = 1.08, r1 = 0.95;
    S.seg([0, y1, 0], [0, y2, 0], r0, COL.fuste, PRIM.cyl16);
    // franjas del Acta (más claras), a lo largo del fuste
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.26, ca = Math.cos(a), sa = Math.sin(a);
      S.ell([ca * (r0 - 0.02), (y1 + y2) / 2, sa * (r0 - 0.02)], [0.12, y2 - y1 - 0.6, 0.42], COL.bronce3, [-a, 0, 0], PRIM.box);
    }
    // las figuras femeninas que ascienden alrededor del fuste
    const nF = low ? 18 : 30, turns = 2.6;
    for (let k = 0; k < nF; k++) {
      const t = k / (nF - 1), a = t * turns * TAU, y = y1 + 0.7 + t * (y2 - y1 - 1.6), r = r0 + (r1 - r0) * t;
      const ca = Math.cos(a), sa = Math.sin(a);
      // cuerpo inclinado a lo largo de la espiral
      S.ell([ca * (r + 0.14), y, sa * (r + 0.14)], [0.26, 0.95, 0.3], COL.bronce3, [-a, 0, 0.45], PRIM.ico);
      S.ell([ca * (r + 0.16), y + 0.56, sa * (r + 0.16)], [0.2, 0.2, 0.2], COL.bronce3, [0, 0, 0], PRIM.ico);
    }
    // guirnalda en espiral
    const nG = low ? 40 : 70;
    for (let k = 0; k < nG; k++) {
      const t0 = k / nG, t1 = (k + 1) / nG;
      const pt = (t) => { const a = t * turns * TAU + 0.5, r = r0 + (r1 - r0) * t + 0.03; return [Math.cos(a) * r, y1 + 0.2 + t * (y2 - y1 - 0.6), Math.sin(a) * r]; };
      S.seg(pt(t0), pt(t1), 0.07, COL.bronce2, PRIM.cyl6);
    }
    // el capitel de mármol blanco y el ábaco
    S.ell([0, y2 + 0.05, 0], [2.3, 0.3, 2.3], COL.blanco, [0, 0, 0], PRIM.cyl16);
    { const cg = new THREE.CylinderGeometry(0.5, 0.33, 1, 16); S.ell([0, y2 + 0.7, 0], [3.4, 1.0, 3.4], COL.blanco, [0, 0, 0], cg); cg.dispose(); }
    bx([0, y2 + 1.42, 0], [3.5, 0.45, 3.5], COL.blanco);
    // la joven arrodillada y el Ícaro en el capitel
    for (const s of [-1, 1]) {
      const p = S.p(0, 0, s * 1.8), d = S.d(0, 0, s);
      const SF = new Sculpt(b, p.x, p.z, [d.x, d.z], 7 + s);
      if (s < 0) {
        // la joven arrodillada
        SF.ell([0.05, y2 + 0.72, 0], [0.42, 0.5, 0.5], COL.bronce3, [0, 0, 0], G);
        SF.ell([0.12, y2 + 1.1, 0], [0.3, 0.5, 0.36], COL.bronce3, [0, 0, 0], G);
        SF.ell([0.18, y2 + 1.42, 0], [0.18, 0.2, 0.17], COL.bronce3, [0, 0, 0], G);
      } else {
        // Ícaro con las alas abiertas
        SF.ell([0.1, y2 + 1.05, 0], [0.3, 0.7, 0.32], COL.bronce3, [0, 0, 0], G);
        SF.ell([0.14, y2 + 1.46, 0], [0.17, 0.19, 0.17], COL.bronce3, [0, 0, 0], G);
        for (const w of [-1, 1]) SF.ell([-0.1, y2 + 1.25, w * 0.55], [0.12, 0.55, 0.9], COL.bronce2, [0, 0, w * 0.5], G);
      }
    }
    // la Libertad con la antorcha y el cóndor, en la cima
    const yT = y2 + 1.65;
    S.ell([0, yT + 0.3, 0], [1.7, 0.6, 1.7], COL.bronce2, [0, 0, 0], PRIM.cyl12);
    const K = 1.6;
    this.figure(S, [0.05, yT + 0.6, 0], K, {
      col: COL.bronce, col2: COL.bronce2, skirt: COL.bronce3, skirtY: 0.6, skirtH: 1.25, skirtW: 0.5, skirtD: 0.58, bust: true, hair: COL.bronce2,
      arms: { l: [[0.1, 1.2, -0.32], [0.26, 1.05, -0.34]], r: [[0.06, 1.78, 0.3], [0.06, 2.12, 0.26]] },
      extra: (T, E2) => {
        // el manto que cae por la espalda
        E2([-0.12, 1.0, 0], [0.18, 1.5, 0.6], COL.bronce2);
        // la antorcha y su llama
        S.seg(T(0.06, 2.0, 0.26), T(0.06, 2.42, 0.26), 0.05 * K, COL.bronce2, PRIM.cyl8);
        S.ell(T(0.06, 2.45, 0.26), [0.22 * K, 0.12 * K, 0.22 * K], COL.bronce3, [0, 0, 0], PRIM.cyl8);
        const was = S.b; S.b = gl; S.ell(T(0.06, 2.62, 0.26), [0.22 * K, 0.4 * K, 0.22 * K], '#ffb347', [0, 0, 0], PRIM.cone8); S.b = was;
      },
    });
    // el cóndor que levanta el vuelo, a los pies de la Libertad, mirando al este
    const cy = yT + 1.0;
    S.ell([0.7, cy + 0.35, -0.55], [0.95, 0.55, 0.55], COL.bronce2, [0, 0.4, 0], G);
    S.ell([1.15, cy + 0.72, -0.55], [0.32, 0.28, 0.28], COL.bronce3, [0, 0, 0], G);
    S.ell([1.3, cy + 0.68, -0.55], [0.22, 0.08, 0.1], COL.bronce3, [0, -0.3, 0], G);
    S.ell([1.0, cy + 0.58, -0.55], [0.36, 0.18, 0.4], '#9b8f78', [0, 0, 0], G);
    for (const w of [-1, 1]) {
      S.ell([0.5, cy + 0.95, -0.55 + w * 0.95], [0.75, 0.12, 1.5], COL.bronce2, [0, 0.3, w * 0.6], G);
      S.ell([0.25, cy + 1.45, -0.55 + w * 1.6], [0.5, 0.1, 0.8], COL.bronce2, [0, 0.4, w * 0.9], G);
    }
    // luces del monumento: reflectores en las gradas
    this.spots(S, gl, 7.6, 8, 0.38);
    // placas
    const pE = S.p(3.56, 3.6, 0), pW = S.p(-3.56, 3.6, 0);
    g.add(this.h.put(this.h.sign('A LOS PRÓCERES DE LA INDEPENDENCIA', 3.6, 0.62, { bg: '#5a4a32', fg: '#efe2bf', sub: '9 DE OCTUBRE DE 1820' }), pE.x + E[0] * 0.08, 3.6, pE.z + E[1] * 0.08, E[0], E[1]));
    g.add(this.h.put(this.h.sign('GUAYAQUIL A SUS PRÓCERES', 3.6, 0.62, { bg: '#5a4a32', fg: '#efe2bf', sub: '1820 · 1918' }), pW.x - E[0] * 0.08, 3.6, pW.z - E[1] * 0.08, -E[0], -E[1]));
  }

  // ---------- caballo: plantilla de un caballo real (1,6 m a la cruz) que mira hacia u, escalada k veces ----------
  // rear: ángulo con que se levanta sobre las patas de atrás
  horse(S, base, k, rear, col = COL.bronce, col2 = COL.bronce2) {
    const G = this.G, [u0, y0, v0] = base, c = Math.cos(rear), s = Math.sin(rear), pu = -0.95;
    // gira alrededor de las patas de atrás y escala
    const H = (u, y, v) => { const du = u - pu; return [u0 + (pu + du * c - y * s) * k, y0 + (du * s + y * c) * k, v0 + v * k]; };
    const E2 = (p, sz, cc = col, rot = [0, 0, 0]) => S.ell(H(...p), sz.map((q) => q * k), cc, [rot[0], rot[1] + rear, rot[2]], G);
    const leg = (pts, r0, r1) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const r = (r0 + (r1 - r0) * (i / Math.max(1, pts.length - 2))) * k;
        S.seg(pts[i], pts[i + 1], r, col, PRIM.cyl8);
        if (i + 2 < pts.length) S.ell(pts[i + 1], [2 * r, 2 * r, 2 * r], col, [0, 0, 0], G);
      }
      const h = pts[pts.length - 1];
      S.ell(h, [0.2 * k, 0.16 * k, 0.2 * k], col2, [0, 0, 0], G);
    };
    // cuerpo: grupa, barriga y pecho
    E2([-0.75, 1.3, 0], [0.95, 0.78, 0.72]);
    E2([0, 1.25, 0], [1.6, 0.72, 0.66]);
    E2([0.72, 1.32, 0], [0.82, 0.8, 0.64]);
    // cuello, cabeza y crin
    E2([1.08, 1.78, 0], [0.5, 0.95, 0.42], col, [0, 0.75, 0]);
    E2([1.42, 2.22, 0], [0.62, 0.3, 0.3], col, [0, -0.5, 0]);
    E2([1.66, 2.04, 0], [0.24, 0.2, 0.22], col2);
    for (const w of [-1, 1]) E2([1.26, 2.42, w * 0.08], [0.06, 0.16, 0.06], col2);
    E2([0.95, 1.98, 0], [0.24, 0.85, 0.16], col2, [0, 0.75, 0]);
    // cola
    const t0 = H(-1.18, 1.5, 0), t1 = H(-1.45, 1.1, 0), t2 = [t1[0] - 0.15 * k, y0 + 0.5 * k, t1[2]];
    S.seg(t0, t1, 0.1 * k, col2, PRIM.cyl8); S.seg(t1, t2, 0.09 * k, col2, PRIM.cyl8);
    // patas de atrás: firmes en el suelo
    for (const w of [-1, 1]) {
      const hip = H(-0.85, 1.15, w * 0.24), hock = [u0 + (pu - 0.25) * k, y0 + 0.55 * k, v0 + w * 0.24 * k], hoof = [u0 + (pu + 0.05) * k, y0 + 0.08 * k, v0 + w * 0.24 * k];
      leg([hip, hock, hoof], 0.13, 0.08);
    }
    // patas de adelante: dobladas en el aire
    for (const w of [-1, 1]) {
      const sh = H(0.72, 1.05, w * 0.22), kn = H(1.05 + (w > 0 ? 0.08 : 0), 0.72, w * 0.22), hf = H(0.85 + (w > 0 ? 0.12 : 0), 0.3, w * 0.22);
      leg([sh, kn, hf], 0.11, 0.07);
    }
    return H;
  }

  // ---------- los Aurigas ----------
  aurigas(g, b, gl, key) {
    const s = SITES[key], [x, z] = P(s.u, s.v), f = D(...s.face), m = s.m;
    const S = new Sculpt(b, x, z, f, key === 'aurigaN' ? 5 : 6);
    const [lu, lv] = PED[key], hP = 2.1;
    this.pedestal(S, lu, lv, hP);
    // el caballo encabritado y el auriga que lo sujeta, del lado del paseo (m: hacia dónde queda el paseo en v)
    const K = 1.25;
    const H = this.horse(S, [-0.2, hP, -m * 0.25], K, 0.42);
    const head = H(1.6, 2.05, 0);
    const k2 = 1.3, ub = 0.95, vb = m * 0.75;
    this.figure(S, [ub, hP, vb], k2, {
      lean: -0.18, loin: COL.bronce2,
      legs: { l: [[-0.12, 0.52, -0.13], [-0.32, 0.09, -0.15]], r: [[0.2, 0.55, 0.12], [0.3, 0.09, 0.13]] },
      arms: { l: [[0.2, 1.62, -m * 0.3 - 0.0], [0.42, 1.86, -m * 0.34]], r: [[0.24, 1.6, m * 0.0 + 0.3], [0.46, 1.84, 0.3]] },
      extra: (T, E2) => {
        // las riendas hasta la cabeza del caballo
        for (const w of [-1, 1]) S.seg(T(0.44, 1.84, w * 0.32), head, 0.022, COL.bronce2, PRIM.cyl6);
      },
    });
    this.spots(S, gl, 3.4, 4, 0.3);
    this.plaque(g, S, 'LOS AURIGAS', 'JUAN ROVIRA', lu / 2 + 0.03, 1.25, 1.9);
  }

  // ---------- Cronos ----------
  cronos(g, b, gl) {
    const s = SITES.cronos, [x, z] = P(s.u, s.v), f = D(...s.face);
    const S = new Sculpt(b, x, z, f, 77);
    const [lu, lv] = PED.cronos, hP = 2.2;
    this.pedestal(S, lu, lv, hP);
    // la piedra bruta de su destino, adelante
    S.ell([0.55, hP + 0.5, 0.15], [1.2, 1.0, 1.15], '#6a5b42', [0.4, 0.1, 0.2], PRIM.ico);
    S.ell([0.3, hP + 0.25, -0.35], [0.8, 0.5, 0.7], '#5e5039', [1.0, 0, 0], PRIM.ico);
    const K = 1.45;
    // el viejo barbado, inclinado sobre la piedra, con la serpiente levantada en las dos manos
    this.figure(S, [-0.45, hP, 0], K, {
      lean: 0.22, loin: COL.bronce2, beard: COL.bronce2, hair: COL.bronce2, headU: 0.06,
      legs: { l: [[0.32, 0.88, -0.12], [0.48, 0.62, -0.13]], r: [[-0.06, 0.5, 0.12], [-0.22, 0.09, 0.13]] },
      arms: { l: [[0.12, 1.78, -0.34], [0.3, 2.12, -0.24]], r: [[0.12, 1.78, 0.34], [0.3, 2.12, 0.24]] },
      extra: (T, E2, ch) => {
        // la serpiente: se enrosca entre las manos y cae hacia la piedra
        const pts = [[0.3, 2.14, -0.42], [0.42, 2.3, -0.18], [0.36, 2.2, 0.08], [0.3, 2.12, 0.26], [0.5, 1.9, 0.36], [0.72, 1.55, 0.3], [0.86, 1.25, 0.18]];
        ch(pts, 0.045, 0.03, COL.bronce3);
        E2([0.92, 1.18, 0.16], [0.12, 0.08, 0.09], COL.bronce3);
        E2([0.24, 2.18, -0.5], [0.06, 0.06, 0.08], COL.bronce3);
      },
    });
    this.spots(S, gl, 2.3, 3, 0.3);
    this.plaque(g, S, 'CRONOS', 'JUAN ROVIRA', lu / 2 + 0.03, 1.3, 1.6);
  }

  // ---------- Hermes ----------
  hermes(g, b, gl) {
    const s = SITES.hermes, [x, z] = P(s.u, s.v), f = D(...s.face);
    const S = new Sculpt(b, x, z, f, 88);
    const [lu, lv] = PED.hermes, hP = 2.3;
    this.pedestal(S, lu, lv, hP);
    const K = 1.45;
    this.figure(S, [0, hP, 0], K, {
      stride: 0.1, loin: COL.bronce2,
      arms: { l: [[0.06, 1.14, -0.3], [0.2, 0.96, -0.3]], r: [[0.22, 1.5, 0.32], [0.4, 1.74, 0.3]] },
      extra: (T, E2) => {
        // el petaso con las dos alas sobre la cabeza
        E2([0.01, 1.86, 0], [0.34, 0.08, 0.34], COL.bronce2, [0, 0, 0], PRIM.cyl12);
        E2([0.01, 1.9, 0], [0.22, 0.12, 0.22], COL.bronce2);
        for (const w of [-1, 1]) {
          E2([-0.05, 1.98, w * 0.17], [0.26, 0.2, 0.05], COL.bronce3, [0, 0.5, w * 0.35]);
          E2([-0.12, 2.06, w * 0.2], [0.18, 0.16, 0.04], COL.bronce3, [0, 0.8, w * 0.5]);
        }
        // el caduceo en la izquierda: vara, dos serpientes y alas en la punta
        S.seg(T(0.2, 0.55, -0.3), T(0.2, 1.65, -0.3), 0.018 * K, COL.bronce3, PRIM.cyl6);
        for (let q = 0; q < 6; q++) {
          const t = q / 6;
          for (const w of [-1, 1]) E2([0.2 + Math.cos(t * 9 + (w > 0 ? Math.PI : 0)) * 0.04, 1.1 + t * 0.45, -0.3 + Math.sin(t * 9 + (w > 0 ? Math.PI : 0)) * 0.04], [0.035, 0.08, 0.035], COL.bronce2);
        }
        for (const w of [-1, 1]) E2([0.2, 1.68, -0.3 + w * 0.06], [0.03, 0.08, 0.12], COL.bronce3, [0, 0, w * 0.6]);
        // la capa (clámide) sobre el hombro izquierdo
        E2([-0.08, 1.3, -0.2], [0.12, 0.7, 0.3], COL.bronce2, [0, 0.1, 0]);
        // alas en los talones
        for (const w of [-1, 1]) E2([-0.05, 0.12, w * 0.2], [0.12, 0.08, 0.04], COL.bronce3, [0, 0.4, w * 0.3]);
      },
    });
    this.spots(S, gl, 2.1, 3, 0.3);
    this.plaque(g, S, 'HERMES', 'JOSÉ HOMS', lu / 2 + 0.03, 1.35, 1.6);
  }

  // ---------- las Artes Aplicadas ----------
  aplicadas(g, b, gl) {
    const s = SITES.aplicadas, [x, z] = P(s.u, s.v), f = D(...s.face);
    const S = new Sculpt(b, x, z, f, 99);
    const [lu, lv] = PED.aplicadas, hP = 2.3;
    this.pedestal(S, lu, lv, hP);
    const K = 1.4;
    this.figure(S, [0, hP, 0], K, {
      stride: 0.05, bust: true, hair: COL.bronce2,
      // semidesnuda: el paño desde la cadera
      skirt: COL.bronce3, skirtY: 0.55, skirtH: 0.95, skirtW: 0.46, skirtD: 0.5,
      arms: { l: [[0.06, 1.15, -0.3], [0.1, 0.95, -0.42]], r: [[0.16, 1.22, 0.3], [0.34, 1.32, 0.22]] },
      extra: (T, E2) => {
        // la rueda de la industria, apoyada a su izquierda: aro, rayos y dientes
        const rc = [0.0, 0.52, -0.62], R = 0.42;
        E2(rc, [2 * R, 0.08, 2 * R], COL.bronce2, [0, 0, Math.PI / 2], PRIM.cyl12);
        for (let q = 0; q < 12; q++) {
          const a = (q / 12) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          E2([rc[0] + ca * R, rc[1] + sa * R, rc[2]], [0.1, 0.1, 0.1], COL.bronce3, [0, 0, 0], PRIM.box);
        }
        E2(rc, [0.16, 0.16, 0.14], COL.bronce3);
        // el ovillo de las hilanderas en la derecha, con el hilo que cae
        E2([0.38, 1.34, 0.22], [0.2, 0.2, 0.2], COL.bronce3);
        S.seg(T(0.38, 1.26, 0.22), T(0.42, 0.85, 0.3), 0.01 * K, COL.bronce3, PRIM.cyl6);
      },
    });
    this.spots(S, gl, 2.1, 3, 0.3);
    this.plaque(g, S, 'ARTES APLICADAS', 'JUAN ROVIRA', lu / 2 + 0.03, 1.35, 2.0);
  }

  // ---------- la Fuente de los Leones ----------
  fuente(b, gl) {
    const [x, z] = P(FUENTE.u, FUENTE.v), G = this.G;
    const S = new Sculpt(b, x, z, E, 1922);
    const R = FUENTE.r;
    S.ell([0, 0.35, 0], [2 * R + 0.6, 0.7, 2 * R + 0.6], COL.piedra, [0, 0, 0], PRIM.cyl16);
    S.ell([0, 0.45, 0], [2 * R - 0.4, 0.62, 2 * R - 0.4], COL.agua, [0, 0, 0], PRIM.cyl16);
    // el pie del centro, la taza y el remate
    S.ell([0, 1.2, 0], [2.2, 1.6, 2.2], COL.piedra, [0, 0, 0], PRIM.cyl12);
    { const cg = new THREE.CylinderGeometry(0.5, 0.28, 1, 16); S.ell([0, 2.25, 0], [5.0, 0.6, 5.0], COL.piedra, [0, 0, 0], cg); cg.dispose(); }
    S.ell([0, 2.52, 0], [4.4, 0.08, 4.4], COL.agua, [0, 0, 0], PRIM.cyl12);
    S.ell([0, 3.0, 0], [0.7, 1.1, 0.7], COL.piedra, [0, 0, 0], PRIM.cyl8);
    S.ell([0, 3.7, 0], [1.4, 0.35, 1.4], COL.piedra, [0, 0, 0], PRIM.cyl12);
    S.ell([0, 4.05, 0], [0.5, 0.5, 0.5], COL.piedra, [0, 0, 0], G);
    // los cuatro leones echados al pie, mirando hacia afuera, con el chorro de agua
    for (let q = 0; q < 4; q++) {
      const a = (q / 4) * TAU + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a), r = 1.9;
      const L = (d, y, w) => [ca * (r + d) - sa * w, y, sa * (r + d) + ca * w];
      S.ell(L(0, 0.95, 0), [1.6, 0.7, 0.8], '#b9ad95', [-a, 0, 0], G);
      S.ell(L(0.75, 1.3, 0), [0.75, 0.8, 0.8], '#a89b81', [-a, 0, 0], G);
      S.ell(L(1.05, 1.22, 0), [0.35, 0.35, 0.4], '#b9ad95', [-a, 0, 0], G);
      for (const w of [-1, 1]) S.ell(L(0.75, 0.75, w * 0.25), [0.55, 0.22, 0.2], '#b9ad95', [-a, 0, 0], G);
      // chorro
      const was = S.b; S.b = gl;
      S.seg(L(1.25, 1.2, 0), L(2.4, 0.9, 0), 0.06, '#d8eefc', PRIM.cyl6);
      S.seg(L(2.4, 0.9, 0), L(3.0, 0.5, 0), 0.06, '#d8eefc', PRIM.cyl6);
      S.b = was;
    }
  }

  // ---------- faroles y bancas ----------
  furniture(b, gl) {
    const low = this.north.lowSpec, IRON = COL.hierro;
    const lamp = (u, v) => {
      const [x, z] = P(u, v);
      b.addGeometry(PRIM.cyl8, M(x, 0.4, z, 0.55, 0.8, 0.55), IRON);
      b.addGeometry(PRIM.cyl6, M(x, 2.4, z, 0.2, 3.4, 0.2), IRON);
      b.addGeometry(PRIM.box, M(x, 4.05, z, 1.4, 0.1, 0.1, Math.atan2(-E[1], E[0])), IRON);
      b.addGeometry(PRIM.box, M(x, 4.05, z, 0.1, 0.1, 1.4, Math.atan2(-E[1], E[0])), IRON);
      // cuatro globos y uno arriba
      for (const [du, dv] of [[0.65, 0], [-0.65, 0], [0, 0.65], [0, -0.65], [0, 0]]) {
        const [gx, gz] = P(u + du, v + dv);
        gl.addGeometry(PRIM.ico, M(gx, du || dv ? 4.38 : 4.75, gz, 0.48, 0.55, 0.48), '#fff3c4');
      }
      this.lamps.push([x, z]);
    };
    const bench = (u, v, a) => {
      const [x, z] = P(u, v), ry = Math.atan2(-E[1], E[0]) - a;
      const [nx, nz] = D(Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2));
      b.addGeometry(PRIM.box, M(x, 0.45, z, 1.9, 0.08, 0.5, ry), COL.madera);
      b.addGeometry(PRIM.box, M(x - nx * 0.25, 0.8, z - nz * 0.25, 1.9, 0.5, 0.06, ry), COL.madera);
      for (const s of [-0.8, 0.8]) { const [ox, oz] = D(Math.cos(a) * s, Math.sin(a) * s); b.addGeometry(PRIM.box, M(x + ox, 0.22, z + oz, 0.08, 0.44, 0.5, ry), IRON); }
    };
    // alrededor de la plaza, de dos en dos entre los caminos
    for (let q = 0; q < 4; q++) for (const d of [24, 66]) {
      const a = ((q * 90 + d) * Math.PI) / 180;
      lamp(Math.cos(a) * (PLAZA_R - 2), Math.sin(a) * (PLAZA_R - 2));
      if (!low || d === 24) { const ab = a + 0.2; bench(Math.cos(ab) * (PLAZA_R - 2.4), Math.sin(ab) * (PLAZA_R - 2.4), ab + Math.PI / 2); }
    }
    // bancas alrededor del monumento, mirando la columna
    for (let q = 0; q < 8; q++) {
      const a = ((q * 45 + 22.5) * Math.PI) / 180;
      bench(Math.cos(a) * 16.6, Math.sin(a) * 16.6, a - Math.PI / 2);
    }
    // a lo largo de los paseos, a los dos lados
    for (const [name, p] of Object.entries(PATHS)) {
      const step = name === 'este' || name === 'oeste' ? 20 : 22;
      for (let i = 0; i + 1 < p.pts.length; i++) {
        const [a, c] = [p.pts[i], p.pts[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), du = (c[0] - a[0]) / L, dv = (c[1] - a[1]) / L;
        if (L < 8) continue;
        for (let s = 7; s < L - 4; s += step) {
          for (const sd of [-1, 1]) {
            const off = p.w / 2 + 0.6, u = a[0] + du * s - dv * off * sd, v = a[1] + dv * s + du * off * sd;
            // nada encima de las estatuas ni de la fuente
            if (Object.values(SITES).some((q) => Math.hypot(q.u - u, q.v - v) < 4.5) || Math.hypot(FUENTE.u - u, FUENTE.v - v) < FUENTE.r + 2) continue;
            lamp(u, v);
            if (!low) { const s2 = s + step / 2; if (s2 < L - 4) bench(a[0] + du * s2 - dv * (p.w / 2 - 0.5) * sd, a[1] + dv * s2 + du * (p.w / 2 - 0.5) * sd, Math.atan2(dv, du)); }
          }
        }
      }
    }
  }
}
