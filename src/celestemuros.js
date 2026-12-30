// Las etapas de Ciudad Celeste: el muro perimetral de cada una y su portada con la garita del guardia (arte
// original, formas simplificadas). Las portadas siguen los tres modelos de las fotos que mandó Oswaldo:
//  - madera: Babor y Estribor; una nave central sobre la calle con frontón de madera oscura, techo gris y una
//    torrecita en la cumbrera, y dos naves bajas a los lados con vigas de madera (en una, la garita).
//  - torre: techos de lámina verde a cuatro aguas sobre pilares crema con base de ladrillo y una torre con
//    puerta en arco y mirador con su techito verde, que es la garita.
//  - arcos: La Costanera; un muro crema con el arco grande sobre la calle, arcos chicos a los lados, techos de
//    teja, la torrecita con su ventana y el nombre en letras sobre el arco.
// Todas llevan el letrero azul con el nombre de la etapa sobre una base baja, las plumas y los conos.
// Los muros, las entradas y los puntos de partida vienen de pipeline/celeste.mjs y aurora() (places.celeste:
// etapas, egates, espots). Los muros son sólidos desde el inicio; lo demás se arma al acercarse.
import * as THREE from 'three';
import { PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { obx, palm, lamp, twoSided } from './oeste.js';
import { colocada, sitios } from './garitas.js';

const CREAM = '#efe6d3', CREAM2 = '#e6dcc6', WOOD = '#5b3d2a', WOOD2 = '#3f2a1d', GRAYR = '#5e5a55';
const BRICK = '#9a4f3a', GREEN = '#3f7a55', TILE = '#b5583a', BLUE = '#1f5aa6', STONE = '#8c8172', GLASS = '#7fa3bd';
const _c = new THREE.Color();

// un polígono plano (convexo) con sus dos caras
export function face(b, P, col) {
  const [a, p1, p2] = P;
  const ux = p1[0] - a[0], uy = p1[1] - a[1], uz = p1[2] - a[2], vx = p2[0] - a[0], vy = p2[1] - a[1], vz = p2[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const c = _c.set(col);
  for (const s of [1, -1]) {
    const i0 = b.count;
    for (const p of P) b.vert(p[0], p[1], p[2], nx * s, ny * s, nz * s, c);
    for (let k = 1; k + 1 < P.length; k++) if (s > 0) b.tri(i0, i0 + k, i0 + k + 1); else b.tri(i0, i0 + k + 1, i0 + k);
  }
}

export const MUROS_DESC = 'Etapa de Ciudad Celeste: calles cerradas con casas de dos pisos, su muro perimetral y la portada con la garita en la entrada. (El muro sigue el contorno de OpenStreetMap y es aproximado; el modelo de la portada sigue las fotos de las garitas de Ciudad Celeste.)';

// el muro de una etapa: crema con remate y franja baja de piedra
export function drawWall(b, e, low = false) {
  const W = e.w;
  for (let i = 0; i + 3 < W.length; i += 4) {
    const x1 = W[i], z1 = W[i + 1], x2 = W[i + 2], z2 = W[i + 3];
    const L = Math.hypot(x2 - x1, z2 - z1);
    if (L < 0.3) continue;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, a = Math.atan2(z2 - z1, x2 - x1);
    const y = Math.min(heightAt(x1, z1), heightAt(x2, z2), heightAt(mx, mz)) - 0.3;
    obx(b, mx, y, mz, L + 0.25, 3.0, 0.25, a, CREAM);
    obx(b, mx, y + 3.0, mz, L + 0.3, 0.14, 0.38, a, '#c9bba2');
    if (low) continue;
    obx(b, mx, y, mz, L + 0.28, 0.75, 0.3, a, '#cfc3ad');
    // un pilar cada tramo
    obx(b, x1, y, z1, 0.5, 3.2, 0.5, a, CREAM2);
  }
}

// la portada de una etapa: G = entrada (x, z, ox, oz hacia afuera, w ancho de la calle), e = etapa, g = grupo para letreros
// (dónde va cada pieza sale de src/garitas.js, lo mismo que los sólidos, para que ninguna quede sobre un carril)
export function drawGate(b, gl, g, h, G0, e) {
  const gm = e.gm || 'torre', name = e.n, G = colocada(G0), S = sitios(gm, G), sin = G.sin;
  const tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), hw = G.w / 2;
  const y = heightAt(G.x, G.z) - 0.05;
  const X = (u, v) => G.x + tx * u + G.ox * v, Z = (u, v) => G.z + tz * u + G.oz * v;
  const P = (u, yy, v) => [X(u, v), yy, Z(u, v)];
  // caja: centro (u, v), base yy, largos lu (a lo ancho de la calle), ly, lv (a lo largo)
  const box = (u, v, yy, lu, ly, lv, col) => obx(b, X(u, v), yy, Z(u, v), lu, ly, lv, a, col);
  const bulb = (u, v, yy, r = 0.5) => gl.addGeometry(PRIM.sphere, M(X(u, v), yy, Z(u, v), r, r, r), '#fff1c8');
  // un pasaje entre dos etapas: solo dos pilares
  if (G.via) {
    for (const s of [-1, 1]) { box(s * (hw + 1.2), 0, y, 1.4, 3.6, 1.4, CREAM2); box(s * (hw + 1.2), 0, y + 3.6, 1.7, 0.3, 1.7, STONE); bulb(s * (hw + 1.2), 0, y + 4.2, 0.4); }
    return;
  }
  // techo a dos aguas con la cumbrera a lo largo de v (el frontón mira hacia afuera): de u0 a u1, de v0 a v1
  const gableV = (u0, u1, v0, v1, ye, rise, col, gableCol) => {
    const um = (u0 + u1) / 2, yr = ye + rise, o = 0.5;
    face(b, [P(u0 - o, ye - o * rise / ((u1 - u0) / 2), v0), P(um, yr, v0), P(um, yr, v1), P(u0 - o, ye - o * rise / ((u1 - u0) / 2), v1)], col);
    face(b, [P(u1 + o, ye - o * rise / ((u1 - u0) / 2), v0), P(um, yr, v0), P(um, yr, v1), P(u1 + o, ye - o * rise / ((u1 - u0) / 2), v1)], col);
    if (gableCol) for (const v of [v0 + 0.25, v1 - 0.25]) {
      face(b, [P(u0, ye, v), P(u1, ye, v), P(um, yr - 0.15, v)], gableCol);
      // las tablas verticales del frontón
      const n = Math.max(4, Math.round((u1 - u0) / 0.9));
      for (let k = 1; k < n; k++) {
        const u = u0 + ((u1 - u0) * k) / n, hgt = (rise - 0.15) * (1 - Math.abs(u - um) / ((u1 - u0) / 2));
        if (hgt > 0.2) box(u, v + (v > 0 ? 0.04 : -0.04), ye, 0.06, hgt, 0.05, WOOD2);
      }
    }
  };
  // techo a cuatro aguas con la cumbrera a lo largo de u
  const hipU = (u0, u1, v0, v1, ye, rise, col) => {
    const d = (v1 - v0) / 2, vm = (v0 + v1) / 2, yr = ye + rise;
    const r0 = Math.min(u0 + d, (u0 + u1) / 2), r1 = Math.max(u1 - d, (u0 + u1) / 2);
    face(b, [P(u0, ye, v0), P(u1, ye, v0), P(r1, yr, vm), P(r0, yr, vm)], col);
    face(b, [P(u0, ye, v1), P(u1, ye, v1), P(r1, yr, vm), P(r0, yr, vm)], col);
    face(b, [P(u0, ye, v0), P(u0, ye, v1), P(r0, yr, vm)], col);
    face(b, [P(u1, ye, v0), P(u1, ye, v1), P(r1, yr, vm)], col);
  };
  // techito de pirámide
  const pyramid = (u, v, yy, s, rise, col) => {
    const c = P(u, yy + rise, v), q = [P(u - s, yy, v - s), P(u + s, yy, v - s), P(u + s, yy, v + s), P(u - s, yy, v + s)];
    for (let k = 0; k < 4; k++) face(b, [q[k], q[(k + 1) % 4], c], col);
  };
  const window_ = (u, v, yy, lu, ly) => box(u, v, yy, lu, ly, 0.06, GLASS);
  if (gm === 'madera') {
    // la nave central sobre la calle: muros crema a los lados, el dintel y el frontón de madera
    const ui = hw + 1.2, uo = hw + 2.4, H = 5.0;
    for (const s of [-1, 1]) {
      box(s * (ui + uo) / 2, 0, y, uo - ui, H, 3.0, CREAM);
      box(s * (ui + uo) / 2, 0, y, uo - ui + 0.06, 0.6, 3.06, STONE);
      // las vigas de madera en diagonal bajo el dintel (en escalera)
      for (let k = 0; k < 3; k++) box(s * (ui - 0.3 - k * 0.35), 0, y + H - 1.2 + k * 0.38, 0.4, 0.3, 0.35, WOOD);
    }
    box(0, 0, y + H, 2 * uo, 1.1, 3.0, CREAM);
    for (const v of [-1, 0, 1]) box(0, v, y + H - 0.25, 2 * ui, 0.25, 0.25, WOOD);
    const alto = Math.min(3.6, uo * 0.55); // el frontón no crece más aunque la portada cubra dos calzadas
    gableV(-uo, uo, -1.7, 1.7, y + H + 1.1, alto, GRAYR, WOOD);
    // la torrecita en la cumbrera
    const yt = y + H + 1.1 + alto - 0.3;
    box(0, 0, yt, 1.4, 1.1, 1.4, CREAM);
    window_(0, 0.72, yt + 0.3, 0.8, 0.5);
    pyramid(0, 0, yt + 1.1, 1.0, 0.7, GRAYR);
    // las naves de los lados, más bajas: pilar crema al final, techo gris y vigas de madera
    for (const s of [-1, 1]) {
      const up = hw + (s < 0 ? S.al : S.ar), u0 = s * uo, u1 = s * (up + 0.6), um = (u0 + u1) / 2, L = Math.abs(u1 - u0);
      box(s * up, 0, y, 1.2, 3.8, 2.6, CREAM);
      box(s * up, 0, y, 1.26, 0.5, 2.66, STONE);
      box(um, 0, y + 3.8, L, 0.45, 3.2, CREAM);
      for (let k = 0; k < 5; k++) box(u0 + (s * L * (k + 0.5)) / 5, 0, y + 3.5, 0.22, 0.3, 3.0, WOOD);
      gableV(Math.min(u0, u1), Math.max(u0, u1), -1.9, 1.9, y + 4.25, 0.9, GRAYR, null);
      bulb(s * up, 1.35, y + 3.2, 0.3);
    }
    // la garita bajo la nave de un lado (o en medio de las dos calzadas), con ventanas a la calle y la puerta
    const [gu, gv, gL = 3.4] = S.g, gs = gu < 0 ? -1 : 1, solo = Math.abs(gu) + gL / 2 > hw + (gu < 0 ? S.al : S.ar) - 0.5 || Math.abs(gv) > 2;
    box(gu, gv, y, gL, 2.9, 2.4, CREAM);
    box(gu, gv, y, gL + 0.06, 0.5, 2.46, STONE);
    window_(gu - gs * gL * 0.12, gv + 1.2, y + 1.1, gL * 0.47, 1.1);
    for (const s of gL < 3 ? [-1, 1] : [-gs]) box(gu + s * (gL / 2 + 0.02), gv, y + 1.1, 0.06, 1.1, 1.6, GLASS);
    box(gu + gs * gL * 0.32, gv + 1.2, y, 0.8, 2.1, 0.06, WOOD2);
    gl.addGeometry(PRIM.box, M(X(gu, gv), y + 2.8, Z(gu, gv), 1, 0.12, 1), '#fff1c8');
    if (solo) gableV(gu - gL / 2 - 0.1, gu + gL / 2 + 0.1, gv - 1.7, gv + 1.7, y + 2.9, 0.8, GRAYR, WOOD);
    // la puerta peatonal de reja del otro lado
    if (!sin.has('reja')) {
      for (let k = 0; k < 8; k++) box(-(hw + 3.4 + k * 0.6), 0.6, y, 0.06, 2.0, 0.06, '#2c2f33');
      box(-(hw + 5.5), 0.6, y + 1.9, 4.6, 0.1, 0.08, '#2c2f33');
    }
  } else if (gm === 'arcos') {
    // el muro crema con el arco grande, dos arcos chicos y los pilares de los extremos
    const D = 1.6, H = 6.4, R = hw + 0.6, sp = 4.0, uo = hw + 10.2;
    const span = (u0, u1, yy0, yy1) => box((u0 + u1) / 2, 0, yy0, Math.abs(u1 - u0), yy1 - yy0, D, CREAM);
    const arch = (uc, r, spring, top) => {
      // el arco: rebanadas verticales entre la curva y el dintel
      const n = 10;
      for (let k = 0; k < n; k++) {
        const ua = uc - r + (2 * r * k) / n, ub = uc - r + (2 * r * (k + 1)) / n, um = (ua + ub) / 2 - uc;
        const yc = spring + Math.sqrt(Math.max(0, r * r - um * um));
        if (yc < top) span(ua, ub, yc, top);
      }
      // la moldura oscura del arco
      for (let k = 0; k <= 12; k++) {
        const t = (Math.PI * k) / 12;
        if (spring + Math.sin(t) * (r + 0.12) > top) continue; // un arco más ancho que alto se corta en el dintel
        box(uc + Math.cos(t) * (r + 0.12), -D / 2 - 0.03, spring + Math.sin(t) * (r + 0.12) - 0.1, 0.32, 0.2, 0.06, '#d8ccb4');
        box(uc + Math.cos(t) * (r + 0.12), D / 2 + 0.03, spring + Math.sin(t) * (r + 0.12) - 0.1, 0.32, 0.2, 0.06, '#d8ccb4');
      }
    };
    const sc = hw + 1.8 + 1.6, sr = 1.6; // los arcos chicos, a cada lado
    // pilares entre arcos
    for (const s of [-1, 1]) {
      span(s * R, s * (R + 1.2), y, y + H);
      span(s * (sc + sr), s * (sc + sr + 1.6), y, y + H - 0.8);
      span(s * (uo - 1.6), s * uo, y, y + H - 0.8);
      arch(s * sc, sr, y + 2.6, y + H - 0.8);
      // la zona entre el arco chico y el extremo: muro con ventana
      span(s * (sc + sr + 1.6), s * (uo - 1.6), y, y + H - 0.8);
      window_(s * (uo - 3.6), D / 2 + 0.04, y + 1.2, 1.0, 1.6);
      window_(s * (uo - 3.6), -D / 2 - 0.04, y + 1.2, 1.0, 1.6);
      // techo de teja de los lados, a dos aguas hacia afuera y adentro
      for (const sv of [-1, 1]) face(b, [P(s * (R + 1.2), y + H - 0.8, sv * (D / 2 + 0.9)), P(s * uo, y + H - 0.8, sv * (D / 2 + 0.9)), P(s * uo, y + H - 0.1, 0), P(s * (R + 1.2), y + H - 0.1, 0)], TILE);
      box(s * (R + 1.2 + uo) / 2, 0, y, uo - R - 1.2 + 0.06, 0.6, D + 0.06, '#6f5a48');
      bulb(s * (R + 0.6), D / 2 + 0.4, y + 3.6, 0.3);
    }
    // el arco grande sobre la calle y la parte alta del centro con el nombre
    arch(0, R, y + 4.4, y + H);
    span(-(R + 1.2), R + 1.2, y + H, y + H + 1.2);
    box(0, 0, y + H + 1.2, 2 * (R + 1.2) + 0.4, 0.25, D + 0.4, '#d8ccb4');
    for (const s of [-1, 1]) box(s * (R + 1.0), 0, y + H + 1.45, 0.4, 0.6, 0.4, '#d8ccb4');
    // la torrecita del centro con su ventana y su techo de teja
    box(0, 0, y + H + 1.2, 3.2, 3.0, D + 0.4, CREAM);
    for (const sv of [-1, 1]) box(0, sv * (D / 2 + 0.24), y + H + 2.0, 0.9, 1.5, 0.06, '#2a2a2a');
    box(0, 0, y + H + 4.2, 3.8, 0.3, D + 1.0, '#6f5a48');
    pyramid(0, 0, y + H + 4.5, 2.0, 1.1, TILE);
    twoSided(g, h, name, Math.min(2 * R - 1, 9), 0.9, { bg: CREAM, fg: '#3a2c22' }, X(0, 0), y + H + 0.6, Z(0, 0), G.ox, G.oz, D / 2 + 0.06);
    // la garita: dentro del arco chico del lado de la entrada, con su ventana y su luz
    box(sc, -1.6, y, 2.8, 2.7, 2.2, CREAM2);
    window_(sc, -0.48, y + 1.1, 1.8, 1.0);
    gl.addGeometry(PRIM.box, M(X(sc, -1.6), y + 2.6, Z(sc, -1.6), 1, 0.12, 1), '#fff1c8');
  } else {
    // torre: pilares crema con base de ladrillo y techos verdes a cuatro aguas; la torre de la garita a un lado
    const [tu, tv] = S.g, H = 3.8, junto = Math.abs(tv) < 2; // la torre en la línea de la portada, o adentro, detrás del pilar
    const pillar = (u, v) => { box(u, v, y, 0.9, 0.9, 0.9, BRICK); box(u, v, y + 0.9, 0.8, H - 0.9, 0.8, CREAM); bulb(u, v, y + H - 0.3, 0.25); };
    for (const s of [-1, 1]) for (const v of [-1.6, 1.6]) { pillar(s * (hw + 1.2), v); pillar(s * (hw + (s < 0 ? S.al : S.ar)), v); }
    // las vigas y los techos verdes: sobre la calle y hacia los dos lados
    const ua = -(hw + S.al), ub = hw + S.ar;
    box((ua + ub) / 2, 0, y + H, ub - ua + 0.8, 0.45, 3.8, CREAM2);
    if (junto && tu > ua && tu < ub) {
      hipU(ua - 1, tu - 1.9, -2.5, 2.5, y + H + 0.45, 1.3, GREEN);
      hipU(tu + 1.9, Math.max(ub + 1, tu + 2.4), -2.5, 2.5, y + H + 0.45, 1.3, GREEN);
    } else hipU(ua - 1, ub + 1, -2.5, 2.5, y + H + 0.45, 1.3, GREEN);
    // la torre: puerta en arco, ventanita, el mirador con pilares y su techito verde
    box(tu, tv, y, 3.6, 0.9, 3.6, BRICK);
    box(tu, tv, y + 0.9, 3.4, 5.6, 3.4, CREAM);
    for (const sv of [-1, 1]) {
      box(tu, tv + sv * 1.72, y + 0.2, 1.4, 2.4, 0.06, WOOD2);
      face(b, [P(tu - 0.7, y + 2.6, tv + sv * 1.75), P(tu + 0.7, y + 2.6, tv + sv * 1.75), P(tu, y + 3.2, tv + sv * 1.75)], WOOD2);
      box(tu, tv + sv * 1.72, y + 4.2, 0.7, 0.7, 0.06, '#2a2a2a');
    }
    box(tu, tv, y + 6.5, 3.8, 0.25, 3.8, CREAM2);
    for (const du of [-1.5, 1.5]) for (const dv of [-1.5, 1.5]) box(tu + du, tv + dv, y + 6.75, 0.35, 1.6, 0.35, CREAM);
    box(tu, tv, y + 6.75, 2.6, 0.9, 2.6, '#3a3a3a');
    box(tu, tv, y + 8.35, 4.0, 0.2, 4.0, CREAM2);
    pyramid(tu, tv, y + 8.55, 2.3, 1.4, GREEN);
    gl.addGeometry(PRIM.box, M(X(tu, tv), y + 7.2, Z(tu, tv), 1.2, 0.12, 1.2), '#fff1c8');
    // las puertas de reja abiertas a los lados de la calle
    for (const s of [-1, 1]) if (!sin.has(s < 0 ? 'reja-' : 'reja+')) for (let k = 0; k < 7; k++) box(s * (hw + 0.7), 2.2 + k * 0.6, y, 0.06, 2.2, 0.06, '#2c2f33');
  }

  // las plumas de entrada y salida, con los conos en la raya del medio
  for (const s of [-1, 1]) {
    const v = -s * 2.5;
    if (sin.has(s < 0 ? 'b-' : 'b+')) continue;
    box(s * (hw - 0.2), v, y, 0.5, 1.1, 0.5, '#f2f2ee');
    box(s * (hw - 0.2), v, y + 1.1, 0.56, 0.12, 0.56, '#d0342c');
    for (let k = 0; k < 4; k++) box(s * (hw - 0.65 - k * 0.9), v, y + 1.0, 0.9, 0.12, 0.12, k % 2 ? '#ffffff' : '#d0342c');
  }
  if (!sin.has('conos')) for (let k = 0; k < 6; k++) {
    const v = 4 + k * 1.6, xx = X(0, v), zz = Z(0, v);
    b.addGeometry(PRIM.cone8, M(xx, y + 0.36, zz, 0.36, 0.7, 0.36), '#ef6a1f');
    b.addGeometry(PRIM.cyl8, M(xx, y + 0.45, zz, 0.27, 0.08, 0.27), '#ffffff');
    b.addGeometry(PRIM.box, M(xx, y + 0.02, zz, 0.5, 0.04, 0.5), '#2a2a2a');
  }

  // el letrero azul con el nombre de la etapa, sobre su base baja, del lado de afuera
  if (S.s) {
    const [su, sv] = S.s;
    box(su, sv, y, 5.4, 0.5, 1.5, CREAM2);
    box(su - 2.7, sv, y, 0.8, 1.6, 1.0, CREAM);
    box(su, sv, y + 0.5, 4.6, 2.0, 0.55, CREAM);
    box(su, sv, y + 0.8, 4.2, 1.5, 0.6, BLUE);
    box(su, sv, y + 0.6, 4.2, 0.2, 0.6, '#f2c230');
    twoSided(g, h, name.toUpperCase(), 3.9, 0.85, { bg: BLUE, fg: '#ffffff', sub: 'CIUDAD CELESTE' }, X(su, sv), y + 1.55, Z(su, sv), G.ox, G.oz, 0.32);
    // la jardinera con flores rojas y las palmeras de afuera
    if (!sin.has('flores')) box(su, sv + 1.4, y, 6, 0.35, 1.4, '#3f7a3a');
    if (!sin.has('flores')) for (let k = 0; k < 7; k++) b.addGeometry(PRIM.sphere, M(X(su - 2.6 + k * 0.85, sv + 1.4), y + 0.5, Z(su - 2.6 + k * 0.85, sv + 1.4), 0.35, 0.3, 0.35), k % 2 ? '#c8322b' : '#2f6a33');
    // el asta con la bandera de Samborondón (verde y amarilla) junto al letrero
    if (!sin.has('asta')) {
      const u = su - 3.6, v = sv - 1, xx = X(u, v), zz = Z(u, v);
      b.addGeometry(PRIM.cyl6, M(xx, y + 4.5, zz, 0.12, 9, 0.12), '#d9d9d9');
      obx(b, X(u + 0.95, v), y + 8.0, Z(u + 0.95, v), 1.8, 0.55, 0.04, a, '#f2c230');
      obx(b, X(u + 0.95, v), y + 7.45, Z(u + 0.95, v), 1.8, 0.55, 0.04, a, '#2f8a3a');
    }
  }
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const u = s * (hw + 4 + k * 6), v = 4.5;
    if ((s < 0 && k === 1) || sin.has(`palma${k + 1}${s < 0 ? '-' : '+'}`)) continue;
    palm(b, X(u, v), heightAt(X(u, v), Z(u, v)), Z(u, v), 0.9);
  }
  if (!sin.has('farol')) lamp(b, gl, X(hw + 3, 6), heightAt(X(hw + 3, 6), Z(hw + 3, 6)), Z(hw + 3, 6), 6);
}
