// Las casas de La Rioja (La Aurora): cuatro fachadas tomadas de las fotos de casas de la urbanización que mandó
// Oswaldo (arte original, formas simplificadas). La casa misma es el edificio del chunk, pintada con los colores de
// La Rioja; aquí va lo que la vuelve una casa de La Rioja: el frontón curvo de estilo holandés con su remate, el
// techo de teja, las ventanas en arco con su ceja, la pérgola de madera, el balcón con baranda, la marquesina de
// teja sobre la puerta y el zócalo gris.
//   0 · amarilla: el cuerpo izquierdo sale al frente con el frontón curvo y la ventana en arco, pérgola abajo
//   1 · crema: el cuerpo derecho con frontón curvo y ventanas en arco, balcón entrado a la izquierda sobre el porche
//   2 · dos frontones en punta hacia la calle, la puerta entrada en arco y la ventanita arriba
//   3 · teja a cuatro aguas, ventanas en arco con ceja en los dos pisos, marquesina de teja y balcón al medio
//   4 · la casa de la foto que mandó Oswaldo (una sola, frente al club de Bolonia): verde salvia, el cuerpo alto con
//       el frontón colonial curvo y su ojo de buey en cruz, la ventana con su alero de teja festoneado, la pérgola de
//       madera, la puerta doble negra con vitral dorado y su farol, la puerta lateral con su panel, el aire
//       acondicionado, el murito del frente con el medidor y el caminito de grama sintética
// También el parque de Bolonia (casa club, piscina y canchita), el jardín y el murito del frente de sus casas, y la
// garita de La Rioja (la torre con el frontón curvo y el pórtico de teja con los carriles Visitante y Residente).
import { obx, palm, tree, bench, lamp, twoSided } from './oeste.js';
import { PRIM, M } from './geom.js';
import { face } from './celestemuros.js';
import { heightAt, hillsNear } from './terrain.js';
import { patioFrente, planta, lejosDeCalle } from './patios.js';

export const RIOJA_N = 4;
// la casa de la foto de Oswaldo frente al club de Bolonia (modelo 4): verde salvia
export const RIOJA_SALVIA = '#c8c49f';
const SALVIA2 = '#aba67f', NEGRO = '#1d1d1f', DORADO = '#c8a04c', ADOQ = '#b8b1a3', GRAMA = '#55ae42';
export const RIOJA_WALLS = ['#e8c66a', '#efe3c4', '#e6d3ad', '#e7b98f', '#eadbb8', '#f0e6cc', '#dfc79a', '#ebcf8a'];
const TILE = '#a4513a', TILE2 = '#8e4430', TRIM = '#f7f2e6', GRAYB = '#8d8a84', GLASS = '#3f4b55', FRAMEC = '#f3efe4';
const WOOD = '#7a5236', WOODD = '#4e3424', RAIL = '#2e2e2e', DOOR = '#5b3a26', GRASS = '#5f8f3e', HEDGE = '#3f6e2e';

function topOf(x, z, h) {
  const cx = Math.floor(x / 200) * 200, cz = Math.floor(z / 200) * 200;
  return hillsNear(cx, cz, cx + 200, cz + 200) ? heightAt(x, z) + h : h;
}

// un marco local: u a lo largo del frente (A→B), v hacia adentro, y desde el piso del frente
function frame(b, ax, az, bx, bz, nx, nz, y) {
  const W = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / W, uz = (bz - az) / W, a = Math.atan2(uz, ux);
  const X = (u, v) => ax + ux * u + nx * v, Z = (u, v) => az + uz * u + nz * v;
  const P = (u, v, yy) => [X(u, v), y + yy, Z(u, v)];
  const box = (u0, u1, v0, v1, y0, y1, col) => obx(b, X((u0 + u1) / 2, (v0 + v1) / 2), y + y0, Z((u0 + u1) / 2, (v0 + v1) / 2), u1 - u0, y1 - y0, v1 - v0, a, col);
  // techo a cuatro aguas
  const hip = (u0, u1, v0, v1, ye, rise, col, col2 = col) => {
    const yt = ye + rise;
    if (u1 - u0 >= v1 - v0) {
      const d = (v1 - v0) / 2, vm = (v0 + v1) / 2, r0 = Math.min(u0 + d, (u0 + u1) / 2), r1 = Math.max(u1 - d, (u0 + u1) / 2);
      face(b, [P(u0, v0, ye), P(u1, v0, ye), P(r1, vm, yt), P(r0, vm, yt)], col);
      face(b, [P(u0, v1, ye), P(r0, vm, yt), P(r1, vm, yt), P(u1, v1, ye)], col);
      face(b, [P(u0, v0, ye), P(r0, vm, yt), P(u0, v1, ye)], col2);
      face(b, [P(u1, v0, ye), P(u1, v1, ye), P(r1, vm, yt)], col2);
    } else {
      const d = (u1 - u0) / 2, um = (u0 + u1) / 2, r0 = Math.min(v0 + d, (v0 + v1) / 2), r1 = Math.max(v1 - d, (v0 + v1) / 2);
      face(b, [P(u0, v0, ye), P(um, r0, yt), P(um, r1, yt), P(u0, v1, ye)], col);
      face(b, [P(u1, v0, ye), P(u1, v1, ye), P(um, r1, yt), P(um, r0, yt)], col);
      face(b, [P(u0, v0, ye), P(u1, v0, ye), P(um, r0, yt)], col2);
      face(b, [P(u0, v1, ye), P(um, r1, yt), P(u1, v1, ye)], col2);
    }
  };
  // dos aguas con la cumbrera hacia adentro: el frontón (en punta) mira a la calle, del color de la casa
  const gable = (u0, u1, v0, v1, ye, rise, col, wall) => {
    const um = (u0 + u1) / 2, yt = ye + rise;
    face(b, [P(u0, v0, ye), P(um, v0, yt), P(um, v1, yt), P(u0, v1, ye)], col);
    face(b, [P(u1, v0, ye), P(u1, v1, ye), P(um, v1, yt), P(um, v0, yt)], col);
    const e = 0.3;
    face(b, [P(u0 + e, v0 + 0.25, ye), P(u1 - e, v0 + 0.25, ye), P(um, v0 + 0.25, yt - e * 0.8)], wall);
  };
  // frontón curvo (holandés): hombros, la curva cóncava y el remate redondo, con su moldura y el medallón
  const dutch = (u0, u1, v, ye, rise, wall) => {
    const n = 12, w = u1 - u0;
    const f = (t) => {
      const s = Math.abs(t - 0.5) * 2;
      if (s > 0.82) return 0.22;
      if (s > 0.42) { const k = (0.82 - s) / 0.4; return 0.22 + 0.43 * k * k; }
      return 0.65 + 0.35 * Math.cos((s / 0.42) * Math.PI / 2);
    };
    for (let k = 0; k < n; k++) {
      const ta = k / n, tb = (k + 1) / n, ua = u0 + w * ta, ub = u0 + w * tb;
      face(b, [P(ua, v, ye), P(ub, v, ye), P(ub, v, ye + rise * f(tb)), P(ua, v, ye + rise * f(ta))], wall);
      // la moldura blanca sobre el borde
      const ya = ye + rise * f(ta), yb = ye + rise * f(tb);
      face(b, [P(ua, v - 0.06, ya - 0.12), P(ub, v - 0.06, yb - 0.12), P(ub, v - 0.06, yb + 0.06), P(ua, v - 0.06, ya + 0.06)], TRIM);
    }
    // el lomo de la moldura y el medallón redondo
    box(u0 - 0.1, u1 + 0.1, v - 0.12, v + 0.05, ye - 0.18, ye, TRIM);
    const um = (u0 + u1) / 2, r = Math.min(0.35, w * 0.06);
    box(um - r, um + r, v - 0.1, v, ye + rise * 0.55 - r, ye + rise * 0.55 + r, TRIM);
    box(um - r * 0.6, um + r * 0.6, v - 0.13, v - 0.1, ye + rise * 0.55 - r * 0.6, ye + rise * 0.55 + r * 0.6, '#c9b48a');
  };
  // ventana con el arco arriba (escalonado) y su marco claro; ceja: la moldura en arco por encima
  const arch = (u0, u1, y0, y1, v = 0, ceja = false, low = false) => {
    const w = u1 - u0, r = w / 2, um = (u0 + u1) / 2;
    box(u0 - 0.1, u1 + 0.1, v - 0.08, v, y0 - 0.12, y1, FRAMEC);
    box(u0, u1, v - 0.12, v - 0.08, y0, y1, GLASS);
    if (low) return;
    const st = [[0.95, 0.32], [0.78, 0.6], [0.5, 0.85]];
    for (const [k, hh] of st) {
      box(um - r * k - 0.08, um + r * k + 0.08, v - 0.08, v, y1, y1 + r * hh + 0.08, FRAMEC);
      box(um - r * k, um + r * k, v - 0.12, v - 0.08, y1, y1 + r * hh, GLASS);
    }
    if (w > 1.2) box(um - 0.04, um + 0.04, v - 0.16, v - 0.12, y0, y1 + r * 0.8, FRAMEC);
    if (ceja) for (const [k, hh] of [[1.12, 0.35], [0.95, 0.72], [0.62, 1.0]]) box(um - r * k - 0.1, um + r * k + 0.1, v - 0.16, v - 0.06, y1 + r * hh + 0.05, y1 + r * hh + 0.2, TRIM);
  };
  const win = (u0, u1, y0, y1, v = 0) => {
    box(u0 - 0.1, u1 + 0.1, v - 0.08, v, y0 - 0.1, y1 + 0.1, FRAMEC);
    box(u0, u1, v - 0.12, v - 0.08, y0, y1, GLASS);
  };
  const rail = (u0, u1, v, y0) => {
    for (const yy of [0.15, 0.95]) box(u0, u1, v - 0.04, v + 0.04, y0 + yy - 0.03, y0 + yy + 0.03, RAIL);
    for (let u = u0; u <= u1 + 0.01; u += 0.25) box(u - 0.02, u + 0.02, v - 0.02, v + 0.02, y0, y0 + 0.95, RAIL);
  };
  // pérgola de madera: postes, vigas y listones
  const pergola = (u0, u1, v0, v1, yt, low) => {
    for (const u of [u0, u1]) box(u - 0.09, u + 0.09, v0 - 0.09, v0 + 0.09, 0, yt, WOOD);
    for (const v of [v0, v1]) box(u0 - 0.25, u1 + 0.25, v - 0.08, v + 0.08, yt - 0.22, yt, WOODD);
    if (low) return;
    for (let u = u0 + 0.3; u < u1; u += 0.45) box(u - 0.05, u + 0.05, v0 - 0.3, v1, yt, yt + 0.12, WOOD);
  };
  // marquesina de teja sobre la puerta (inclinada)
  const awning = (u0, u1, v, y0, d = 0.9) => {
    face(b, [P(u0, v - d, y0), P(u1, v - d, y0), P(u1, v, y0 + 0.45), P(u0, v, y0 + 0.45)], TILE);
    box(u0, u1, v - d - 0.05, v - d + 0.05, y0 - 0.12, y0, TILE2);
  };
  return { W, X, Z, P, box, hip, gable, dutch, arch, win, rail, pergola, awning };
}

// ax, az → bx, bz: el frente (la calle queda del lado de v < 0); nx, nz: hacia adentro; D fondo, h alto, fm modelo
export function riojaFachada(b, ax, az, bx, bz, nx, nz, D, h, fm, col, low) {
  const y = heightAt((ax + bx) / 2, (az + bz) / 2);
  const F = frame(b, ax, az, bx, bz, nx, nz, y), { W, box, hip, gable, dutch, arch, win, rail, pergola, awning } = F;
  const top = topOf(ax + nx * D / 2, az + nz * D / 2, h), H = top - y, two = H > 5.5, fr = 3.2, eave = 0.5;
  // el zócalo gris
  box(-0.02, W + 0.02, -0.06, 0, 0, 0.45, GRAYB);
  if (fm === 0) {
    const c = W * 0.46;
    hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.26, TILE, TILE2);
    box(0, c, -0.7, 0, 0, H, col);
    box(0, c, -0.76, -0.7, 0, 0.45, GRAYB);
    if (two) dutch(0, c, -0.7, H, 2.2, col);
    if (two) arch(c * 0.3, c * 0.7, fr + 0.6, H - 1.2, -0.7, false, low);
    win(c * 0.25, c * 0.75, 0.9, 2.3, -0.7);
    pergola(0.15, c - 0.15, -2.8, -0.8, 2.6, low);
    box(c + 0.6, c + 1.6, -0.1, 0, 0, 2.3, DOOR);
    awning(c + 0.3, c + 1.9, 0, 2.5);
    if (!low) { win(c + 2.2, W - 0.4, 1.0, 2.3); if (two) { win(c + 0.5, c + 1.7, fr + 0.7, H - 0.8); win(c + 2.2, W - 0.4, fr + 0.7, H - 0.8); } }
  } else if (fm === 1) {
    const c = W * 0.5;
    hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.26, TILE, TILE2);
    box(c, W, -0.6, 0, 0, H, col);
    box(c, W, -0.66, -0.6, 0, 0.45, GRAYB);
    if (two) { dutch(c, W, -0.6, H, 2.0, col); arch(c + (W - c) * 0.3, W - (W - c) * 0.3, fr + 0.6, H - 1.1, -0.6, true, low); }
    arch(c + (W - c) * 0.22, W - (W - c) * 0.22, 0.7, 2.0, -0.6, false, low);
    pergola(c + 0.2, W - 0.2, -2.6, -0.7, 2.5, low);
    // el porche en arco y el balcón entrado encima
    box(c * 0.18, c * 0.82, -0.05, 0, 0, 2.2, '#4d4138');
    if (!low) for (const [k, hh] of [[0.9, 0.25], [0.7, 0.45], [0.4, 0.6]]) box(c * 0.5 - c * 0.32 * k, c * 0.5 + c * 0.32 * k, -0.05, 0, 2.2, 2.2 + hh, '#4d4138');
    box(c * 0.4, c * 0.6, -0.12, -0.05, 0, 2.1, DOOR);
    if (two) {
      box(0.2, c - 0.2, -0.04, 0, fr + 0.2, H - 0.5, '#5a4d42');
      box(0.1, c - 0.1, -0.9, 0, fr, fr + 0.15, TRIM);
      rail(0.15, c - 0.15, -0.85, fr + 0.15);
    }
  } else if (fm === 2) {
    const c = W * 0.5;
    if (two) { gable(-0.3, c, -0.4, D + eave, H, c * 0.55, TILE, col); gable(c, W + 0.3, -0.4, D + eave, H, (W - c) * 0.5, TILE2, col); }
    else hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.26, TILE, TILE2);
    // la puerta entrada bajo el arco
    box(c * 0.25, c * 0.75, -0.04, 0, 0, 2.5, '#6f6253');
    if (!low) for (const [k, hh] of [[0.85, 0.25], [0.6, 0.42]]) box(c * 0.5 - c * 0.25 * k, c * 0.5 + c * 0.25 * k, -0.04, 0, 2.5, 2.5 + hh, '#6f6253');
    box(c * 0.37, c * 0.63, -0.08, -0.04, 0, 2.2, DOOR);
    if (two) win(c * 0.38, c * 0.62, fr + 0.9, fr + 1.9);
    arch(c + (W - c) * 0.22, W - (W - c) * 0.22, 0.8, 2.1, 0, true, low);
    if (two) arch(c + (W - c) * 0.28, W - (W - c) * 0.28, fr + 0.6, fr + 1.9, 0, false, low);
    awning(c + 0.2, W - 0.2, 0, 2.75, 0.6);
  } else if (fm === 4) {
    casaFoto(b, F, ax, az, bx, bz, nx, nz, D, H, fr, eave, low);
  } else {
    hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.28, TILE, TILE2);
    const n = W > 8.5 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const u0 = (W / n) * k + W / n * 0.25, u1 = (W / n) * (k + 1) - W / n * 0.25;
      if (k === 0) { box(u0 + 0.1, u1 - 0.1, -0.1, 0, 0, 2.3, DOOR); awning(u0 - 0.2, u1 + 0.2, 0, 2.55); }
      else arch(u0, u1, 0.8, 2.0, 0, true, low);
      if (two) arch(u0, u1, fr + 0.6, H - 1.2, 0, true, low);
    }
    if (two && n === 3) { box(W / 3 + 0.1, (W * 2) / 3 - 0.1, -0.8, 0, fr - 0.15, fr, TRIM); rail(W / 3 + 0.15, (W * 2) / 3 - 0.15, -0.75, fr); }
  }
}

// la casa de la foto, dibujada de izquierda a derecha como se ve desde la calle (p: metros desde el borde izquierdo)
function casaFoto(b, F, ax, az, bx, bz, nx, nz, D, H, fr, eave, low) {
  const { W, box, hip, dutch, pergola } = F;
  const ux = (bx - ax) / W, uz = (bz - az) / W, der = ux * -nz + uz * nx > 0; // ¿u crece hacia la derecha del que mira?
  const U = (p0, p1) => (der ? [p0, p1] : [W - p1, W - p0]);
  const bx2 = (p0, p1, v0, v1, y0, y1, col) => { const [u0, u1] = U(p0, p1); box(u0, u1, v0, v1, y0, y1, col); };
  const S = (p) => (p / 6.6) * W; // la foto medida sobre un frente de 6,6 m
  // vidrio negro con la reja dorada en cuadrícula
  const vitral = (p0, p1, y0, y1, v) => {
    bx2(p0, p1, v - 0.06, v, y0, y1, NEGRO);
    if (low) { bx2(p0 + 0.12, p1 - 0.12, v - 0.08, v - 0.06, y0 + 0.2, y1 - 0.2, '#6b5a35'); return; }
    for (let p = p0 + 0.15; p <= p1 - 0.14; p += 0.22) bx2(p - 0.015, p + 0.015, v - 0.09, v - 0.06, y0 + 0.2, y1 - 0.2, DORADO);
    for (let y = y0 + 0.2; y <= y1 - 0.19; y += 0.26) bx2(p0 + 0.15, p1 - 0.15, v - 0.09, v - 0.06, y - 0.015, y + 0.015, DORADO);
  };
  // el techo de teja y la casa toda en salvia (el cuerpo es el edificio del chunk)
  hip(-eave, W + eave, -eave + 0.2, D + eave, H, Math.min(W, D) * 0.24, TILE, TILE2);
  const g0 = S(0.15), g1 = S(3.45), gm = (g0 + g1) / 2, vg = -0.6, top = H + 0.5;
  // el cuerpo alto de la izquierda que sale al frente, con su frontón curvo y el ojo de buey en cruz
  bx2(g0, g1, vg, 0, 0, top, RIOJA_SALVIA);
  bx2(g0 - 0.05, g1 + 0.05, vg - 0.05, vg, 0, 0.35, SALVIA2);
  { const [u0, u1] = U(g0, g1); dutch(u0, u1, vg, top, 2.1, RIOJA_SALVIA); }
  const oy = top + 1.05, r = 0.42;
  bx2(gm - r - 0.1, gm + r + 0.1, vg - 0.12, vg - 0.06, oy - r - 0.1, oy + r + 0.1, TRIM);
  for (const [k, hh] of [[0.55, 1], [0.85, 0.78], [1, 0.45]]) bx2(gm - r * k, gm + r * k, vg - 0.15, vg - 0.12, oy - r * hh, oy + r * hh, GLASS);
  bx2(gm - 0.035, gm + 0.035, vg - 0.19, vg - 0.15, oy - r, oy + r, TRIM);
  bx2(gm - r, gm + r, vg - 0.19, vg - 0.15, oy - 0.035, oy + 0.035, TRIM);
  // la ventana de arriba (marco oscuro, cuatro vidrios), su repisa y el alero de teja festoneado
  const w0 = gm - S(0.85), w1 = gm + S(0.85), wy0 = fr + 0.5, wy1 = fr + 1.95;
  bx2(w0 - 0.08, w1 + 0.08, vg - 0.08, vg, wy0 - 0.08, wy1 + 0.08, '#2b2b2b');
  bx2(w0, w1, vg - 0.1, vg - 0.08, wy0, wy1, GLASS);
  bx2(gm - 0.03, gm + 0.03, vg - 0.13, vg - 0.1, wy0, wy1, '#2b2b2b');
  bx2(w0, w1, vg - 0.13, vg - 0.1, (wy0 + wy1) / 2 - 0.03, (wy0 + wy1) / 2 + 0.03, '#2b2b2b');
  bx2(w0 - 0.2, w1 + 0.2, vg - 0.22, vg, wy0 - 0.18, wy0 - 0.08, TRIM);
  {
    const ay = wy1 + 0.25, [u0, u1] = U(w0 - 0.3, w1 + 0.3), P = F.P;
    face(b, [P(u0, vg - 0.75, ay), P(u1, vg - 0.75, ay), P(u1, vg, ay + 0.4), P(u0, vg, ay + 0.4)], TILE);
    if (!low) for (let p = w0 - 0.25; p < w1 + 0.25; p += 0.3) { // el festón: las tejas redondas colgando
      bx2(p, p + 0.26, vg - 0.79, vg - 0.71, ay - 0.1, ay, TILE2);
      bx2(p + 0.05, p + 0.21, vg - 0.79, vg - 0.71, ay - 0.17, ay - 0.1, TILE2);
    }
  }
  // abajo: el portal entrado, la puerta doble negra con vitral dorado y el farol encima
  bx2(g0 + 0.35, g1 - 0.35, vg - 0.02, vg, 0, 2.75, '#b5b18f');
  vitral(gm - S(0.72), gm - 0.02, 0, 2.35, vg - 0.02);
  vitral(gm + 0.02, gm + S(0.72), 0, 2.35, vg - 0.02);
  bx2(gm - S(0.8), gm + S(0.8), vg - 0.1, vg - 0.02, 2.35, 2.45, NEGRO);
  bx2(gm - 0.1, gm + 0.1, vg - 0.25, vg - 0.02, 2.6, 2.95, NEGRO);
  if (!low) bx2(gm - 0.06, gm + 0.06, vg - 0.24, vg - 0.2, 2.65, 2.88, '#f2d27a');
  // la pérgola de madera delante del cuerpo alto
  { const [u0, u1] = U(g0 - 0.1, g1 + 0.25); pergola(u0, u1, -3.0, vg, 2.95, low); }
  // el cuerpo de la derecha: la puerta negra con su panel lateral, la ventana de arriba y el aire acondicionado
  const d0 = S(3.95), d1 = S(4.9);
  vitral(d0, d1, 0, 2.3, 0);
  vitral(d1 + 0.1, d1 + 0.5, 0, 2.3, 0);
  bx2(d0 - 0.08, d1 + 0.58, -0.1, 0, 2.3, 2.4, NEGRO);
  bx2(S(4.3), S(5.95), -0.08, 0, fr + 0.55, H - 0.9, '#2b2b2b');
  bx2(S(4.3) + 0.08, S(5.95) - 0.08, -0.1, -0.08, fr + 0.63, H - 0.98, GLASS);
  bx2(S(4.15), S(6.1), -0.2, 0, fr + 0.4, fr + 0.5, TRIM);
  if (!low) { bx2(S(5.95) + 0.1, S(6.5), -0.35, 0, fr + 0.7, fr + 1.25, '#e6e6e2'); bx2(S(5.95) + 0.15, S(6.45), -0.36, -0.35, fr + 0.75, fr + 1.2, '#9a9a96'); }
  bx2(g1, W, -0.04, 0, 0, 0.3, SALVIA2);
  // el frente: adoquín, el caminito de grama sintética a la puerta lateral y el murito salvia con el medidor
  const sf = 3.1;
  bx2(0.05, W - 0.05, -sf, vg, 0, 0.05, ADOQ);
  for (let v = -sf + 0.15; v < -0.3; v += 0.7) bx2(d0 - 0.2, d1 + 0.6, v, v + 0.3, 0, 0.07, GRAMA);
  bx2(0, S(3.75), -sf, -sf + 0.18, 0, 0.95, RIOJA_SALVIA);
  bx2(-0.03, S(3.75) + 0.03, -sf - 0.02, -sf + 0.2, 0.95, 1.02, SALVIA2);
  bx2(S(0.5), S(0.5) + 0.36, -sf - 0.08, -sf, 0.35, 0.7, '#7c7d7a');
  if (!low) bx2(S(0.5) + 0.07, S(0.5) + 0.29, -sf - 0.1, -sf - 0.08, 0.42, 0.63, '#d8dcd6');
}

// las casas: [A (x, z), B (x, z), fondo con signo, alto, modelo, color] de ocho en ocho
// los huecos del patio de cada modelo (la cochera con su pérgola y la puerta), en fracciones del ancho
const RIOJA_HUECOS = [[[0, 0.47], [0.5, 0.62]], [[0.16, 0.34], [0.5, 1]], [[0.16, 0.34], [0.55, 0.97]], [[0.16, 0.34], [0.55, 0.97]]];
// conPatio(ax, az, bx, bz, nx, nz): si esa casa lleva las plantas del patio (en Bolonia ya las trae su solar)
export function riojaFachadas(b, F, low, conPatio = null) {
  for (let i = 0; i + 7 < F.length; i += 8) {
    const ax = F[i], az = F[i + 1], bx = F[i + 2], bz = F[i + 3], Ds = F[i + 4], h = F[i + 5], fm = F[i + 6], ci = F[i + 7];
    const W = Math.hypot(bx - ax, bz - az), sg = Ds < 0 ? -1 : 1, nx = (-(bz - az) / W) * sg, nz = ((bx - ax) / W) * sg;
    riojaFachada(b, ax, az, bx, bz, nx, nz, Math.abs(Ds), h, fm, fm === 4 ? RIOJA_SALVIA : RIOJA_WALLS[ci] || RIOJA_WALLS[0], low);
    // las plantas del patio de adelante (la casa de la foto ya trae su grama y su muro)
    if (fm !== 4 && (!conPatio || conPatio(ax, az, bx, bz, nx, nz))) {
      const hu = (RIOJA_HUECOS[fm] || RIOJA_HUECOS[2]).map(([a, c]) => [a * W, c * W]);
      patioFrente(b, ax, az, bx, bz, nx, nz, { huecos: hu, v0: -1.9, v1: -0.3 }, low);
    }
  }
}

// el frente de los solares de Bolonia: el césped del retiro, la entrada del carro, el murito con su seto
export function riojaJardines(b, L, low) {
  for (let i = 0; i + 5 < L.length; i += 6) {
    const ax = L[i], az = L[i + 1], bx = L[i + 2], bz = L[i + 3], Ds = L[i + 4], sf = L[i + 5];
    if (sf < 0) continue; // la casa de la foto trae su propio frente
    const W = Math.hypot(bx - ax, bz - az), sg = Ds < 0 ? -1 : 1, nx = (-(bz - az) / W) * sg, nz = ((bx - ax) / W) * sg;
    const y = heightAt((ax + bx) / 2, (az + bz) / 2);
    const { box } = frame(b, ax, az, bx, bz, nx, nz, y);
    const d0 = W * 0.52, d1 = Math.min(W - 0.4, d0 + 3); // la entrada del carro
    box(0.15, d0, 0.3, sf, 0, 0.07, GRASS);
    box(d0, d1, 0.3, sf, 0, 0.06, '#bdb6aa');
    if (d1 < W - 0.6) box(d1, W - 0.15, 0.3, sf, 0, 0.07, GRASS);
    box(0.1, d0 - 1.1, 0.05, 0.3, 0, 0.8, '#e9e2d2');
    if (!low) box(0.15, d0 - 1.15, 0.35, 0.85, 0.07, 0.75, HEDGE);
    // las plantas del jardín: arbustos, palmitas, cicas, veraneras y flores en el césped (no en la entrada del carro)
    if (sf > 2.2) {
      let k = Math.floor(Math.abs(Math.sin(ax * 3.1 + az * 1.7)) * 1000);
      const r = () => ((k = (k * 16807 + 11) % 2147483647) / 2147483647);
      for (const [u0, u1] of [[0.6, d0 - 0.5], [d1 + 0.5, W - 0.5]]) {
        for (let u = u0; u < u1; u += low ? 2.6 : 1.4) {
          const v = 1.3 + r() * Math.max(0.1, sf - 2.1), x = ax + ((bx - ax) / W) * u + nx * v, z = az + ((bz - az) / W) * u + nz * v;
          planta(b, x, heightAt(x, z) + 0.07, z, Math.floor(r() * 5), r, low);
        }
      }
    }
  }
}

// ---------- el club social de Bolonia (de la foto satelital que mandó Oswaldo) ----------
// La reja alrededor (la única entrada es el pasillo de la casa club, desde la calle de arriba), la casa club de teja,
// la piscina de grandes en L con sus carriles, la de niños, las sombrillas, la cancha múltiple y la de fútbol
// sintética con sus mallas; abajo, afuera de la reja, el parquecito de olivos negros y suches con su caminito.
const cenOf = (p) => p.reduce((a, [x, z]) => [a[0] + x / p.length, a[1] + z / p.length], [0, 0]);
// un cuadrilátero [A, B, C, D] como marco: u de A a B, v hacia D (perpendicular), fondo D
function quadFrame(b, Q, y) {
  const [A, Bq, , Dq] = Q, W = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ux = (Bq[0] - A[0]) / W, uz = (Bq[1] - A[1]) / W;
  let nx = -uz, nz = ux;
  if ((Dq[0] - A[0]) * nx + (Dq[1] - A[1]) * nz < 0) { nx = -nx; nz = -nz; }
  const D = (Dq[0] - A[0]) * nx + (Dq[1] - A[1]) * nz;
  return { ...frame(b, A[0], A[1], Bq[0], Bq[1], nx, nz, y), W, D, ux, uz, nx, nz };
}
// la casa club: dos alas con el pasillo de entrada al medio (de la calle al club)
const CLUB_H = 4.2, CLUB_PW = 1.5;
function clubWings(F) { const m = F.W / 2; return [[0, m - CLUB_PW], [m + CLUB_PW, F.W]]; }
// la reja: cada lado del contorno metido 0,4 m; arriba se corta en la casa club (sus esquinas del frente)
function rejaTramos(B) {
  const R = B.reja, n = R.length, [cx, cz] = cenOf(R), ins = (p) => { const dx = cx - p[0], dz = cz - p[1], l = Math.hypot(dx, dz); return [p[0] + (dx / l) * 0.55, p[1] + (dz / l) * 0.55]; };
  const Q = R.map(ins), out = [];
  const A = B.club[0], Bc = B.club[1];
  // el lado de arriba es el más cercano a la casa club
  let top = 0, best = Infinity;
  for (let i = 0; i < n; i++) { const a = Q[i], c = Q[(i + 1) % n], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], cc = cenOf(B.club), d = Math.hypot(m[0] - cc[0], m[1] - cc[1]); if (d < best) { best = d; top = i; } }
  for (let i = 0; i < n; i++) {
    const a = Q[i], c = Q[(i + 1) % n];
    if (i !== top) { out.push([a, c]); continue; }
    // de la esquina a la casa club y de la casa club a la otra esquina (A queda del lado de a si está más cerca)
    const [p, q] = Math.hypot(A[0] - a[0], A[1] - a[1]) < Math.hypot(Bc[0] - a[0], Bc[1] - a[1]) ? [A, Bc] : [Bc, A];
    out.push([a, p], [q, c]);
  }
  return out;
}
// los tramos que no se atraviesan: la reja y las paredes de las dos alas de la casa club
export function boloniaSolidos(B) {
  const segs = rejaTramos(B).map(([a, c]) => [a[0], a[1], c[0], c[1]]);
  const F = quadFrame(null, B.club, 0), X = F.X, Z = F.Z;
  for (const [u0, u1] of clubWings(F)) {
    const C = [[u0, 0], [u1, 0], [u1, F.D], [u0, F.D]];
    for (let k = 0; k < 4; k++) { const [ua, va] = C[k], [ub, vb] = C[(k + 1) % 4]; segs.push([X(ua, va), Z(ua, va), X(ub, vb), Z(ub, vb)]); }
  }
  return segs;
}
// la malla alrededor de una cancha: postes, tres tubos y los alambres
function malla(b, Q, y, h, low) {
  for (let i = 0; i < Q.length; i++) {
    const a = Q[i], c = Q[(i + 1) % Q.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const at = (t) => [a[0] + ((c[0] - a[0]) * t) / L, a[1] + ((c[1] - a[1]) * t) / L];
    for (let t = 0; t < L; t += 3) { const [x, z] = at(t); b.addGeometry(PRIM.box, M(x, y + h / 2, z, 0.1, h, 0.1), '#5d6660'); }
    for (const yy of [0.1, h * 0.5, h - 0.05]) { const [x, z] = at(L / 2); obx(b, x, y + yy - 0.04, z, L, 0.08, 0.08, ang, '#5d6660'); }
    if (!low) for (let t = 0.5; t < L; t += 0.5) { const [x, z] = at(t); b.addGeometry(PRIM.box, M(x, y + h / 2, z, 0.02, h, 0.02), '#7c857f'); }
  }
}
// olivo negro: tronco oscuro y la copa en pisos, tupida y verde oscuro
function olivo(b, x, y, z, s, k) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.6 * s, z, 0.32 * s, 3.2 * s, 0.32 * s), '#4a3d33');
  const cols = ['#2b4a25', '#33572b', '#2f5028'];
  for (const [hh, r, sy] of [[2.8, 2.0, 0.9], [3.8, 1.6, 0.8], [4.7, 1.05, 0.7]]) b.addGeometry(PRIM.ico, M(x, y + hh * s, z, r * 2 * s, sy * s, r * 2 * s, x + hh), cols[(k + hh * 2) % 3 | 0]);
}
// suche: tronco gris grueso que se abre en ramas, hojas en las puntas y flores blancas y rosadas
function suche(b, x, y, z, s, k, low) {
  b.addGeometry(PRIM.cyl6, M(x, y + 0.8 * s, z, 0.36 * s, 1.6 * s, 0.36 * s), '#8e8a82');
  const n = 4, flor = k % 2 ? '#f7f1e3' : '#ef93b6';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + k, bx = x + Math.cos(a) * 0.7 * s, bz = z + Math.sin(a) * 0.7 * s;
    b.addGeometry(PRIM.cyl6, M((x + bx) / 2, y + 2.0 * s, (z + bz) / 2, 0.18 * s, 1.5 * s, 0.18 * s, -a, 0, 0.45), '#8e8a82');
    b.addGeometry(PRIM.ico, M(bx, y + 2.9 * s, bz, 1.5 * s, 0.8 * s, 1.5 * s, bx), '#3f7a35');
    if (!low) for (const [dx, dz] of [[0.35, 0], [-0.3, 0.25], [0, -0.35]]) b.addGeometry(PRIM.sphere, M(bx + dx * s, y + 3.3 * s, bz + dz * s, 0.32 * s, 0.22 * s, 0.32 * s), flor);
  }
}
// sombrilla con su mesa y dos sillas
function sombrilla(b, x, y, z, k) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.25, z, 0.06, 2.5, 0.06), '#d8d8d4');
  b.addGeometry(PRIM.cone8, M(x, y + 2.55, z, 2.6, 0.6, 2.6, k), k % 2 ? '#f4f2ec' : '#2f6f9e');
  b.addGeometry(PRIM.cyl12, M(x, y + 0.72, z, 0.9, 0.05, 0.9), '#f1f1ee');
  b.addGeometry(PRIM.cyl6, M(x, y + 0.36, z, 0.08, 0.72, 0.08), '#bdbdb8');
  for (const s of [-1, 1]) obx(b, x + s * 0.85, y, z, 0.45, 0.45, 0.45, k, '#f1f1ee');
}

export function boloniaParque(b, gl, B, low) {
  const cen = cenOf;
  const R = B.reja, yC = heightAt(...cen(R));
  // el piso del club (baldosa rojiza, como en la foto)
  face(b, R.map(([x, z]) => [x, yC + 0.05, z]), '#b4876d');
  // ---- la casa club ----
  {
    const F = quadFrame(b, B.club, yC), { W, D, box, hip, arch, win } = F, m = W / 2, CREMA = '#efe3c4';
    for (const [u0, u1] of clubWings(F)) {
      box(u0, u1, 0, D, 0, CLUB_H, CREMA);
      box(u0 - 0.03, u1 + 0.03, -0.05, D + 0.05, 0, 0.5, GRAYB);
      if (!low) for (let u = u0 + 1.2; u + 1.4 < u1 - 0.6; u += 2.6) { arch(u, u + 1.3, 0.9, 2.4, 0, true); arch(u, u + 1.3, 0.9, 2.4, D + 0.13, true); }
    }
    // el pasillo de entrada: piso, cielo raso y el pórtico con su arco al frente y atrás
    box(m - CLUB_PW, m + CLUB_PW, -2.2, D + 1.2, 0, 0.06, '#d9cfbd');
    box(m - CLUB_PW, m + CLUB_PW, 0, D, CLUB_H - 0.7, CLUB_H, CREMA);
    for (const v of [-0.35, D]) {
      box(m - CLUB_PW - 0.4, m - CLUB_PW + 0.05, v, v + 0.35, 0, CLUB_H, TRIM);
      box(m + CLUB_PW - 0.05, m + CLUB_PW + 0.4, v, v + 0.35, 0, CLUB_H, TRIM);
      if (!low) for (const [k, hh] of [[0.95, 0.35], [0.7, 0.6]]) { const r = CLUB_PW * k; box(m - CLUB_PW, m - r, v, v + 0.35, CLUB_H - 0.7 - hh, CLUB_H - 0.7, TRIM); box(m + r, m + CLUB_PW, v, v + 0.35, CLUB_H - 0.7 - hh, CLUB_H - 0.7, TRIM); }
    }
    // el frontón curvo sobre la entrada y el techo de teja
    F.dutch(m - CLUB_PW - 1.2, m + CLUB_PW + 1.2, -0.4, CLUB_H, 1.8, CREMA);
    hip(-0.7, W + 0.7, -0.7, D + 0.7, CLUB_H, Math.min(W, D) * 0.28, TILE, TILE2);
    // las puertas de vidrio de las alas al pasillo y el farol
    box(m - CLUB_PW - 0.02, m - CLUB_PW, D * 0.3, D * 0.7, 0, 2.4, GLASS);
    box(m + CLUB_PW, m + CLUB_PW + 0.02, D * 0.3, D * 0.7, 0, 2.4, GLASS);
    gl.addGeometry(PRIM.box, M(F.X(m, D / 2), yC + CLUB_H - 0.78, F.Z(m, D / 2), 0.6, 0.08, 0.6), '#fff1c8');
    if (!low) { win(0.8, 2.2, 1.0, 2.4, D + 0.13); win(W - 2.2, W - 0.8, 1.0, 2.4, D + 0.13); }
  }
  // ---- la reja: murito, postes y barrotes negros ----
  for (const [a, c] of rejaTramos(B)) {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const at = (t) => [a[0] + ((c[0] - a[0]) * t) / L, a[1] + ((c[1] - a[1]) * t) / L], [mx, mz] = at(L / 2);
    obx(b, mx, yC, mz, L, 0.45, 0.25, ang, '#e9e2d2');
    obx(b, mx, yC + 2.15, mz, L, 0.06, 0.06, ang, '#1f1f1f');
    obx(b, mx, yC + 0.6, mz, L, 0.06, 0.06, ang, '#1f1f1f');
    for (let t = 0; t <= L; t += 2.5) { const [x, z] = at(t); b.addGeometry(PRIM.box, M(x, yC + 1.2, z, 0.12, 2.4, 0.12), '#1f1f1f'); }
    if (!low) for (let t = 0.18; t < L; t += 0.18) { const [x, z] = at(t); b.addGeometry(PRIM.box, M(x, yC + 1.3, z, 0.025, 1.7, 0.025), '#1f1f1f'); }
  }
  // el seto por dentro del lado oeste (junto a la calle de la izquierda)
  {
    const r = R, n = r.length; let w = 0;
    for (let i = 0; i < n; i++) if ((r[i][0] + r[(i + 1) % n][0]) < (r[w][0] + r[(w + 1) % n][0])) w = i;
    const a = r[w], c = r[(w + 1) % n], [cx, cz] = cen(R), L = Math.hypot(c[0] - a[0], c[1] - a[1]), ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, l = Math.hypot(cx - mx, cz - mz);
    obx(b, mx + ((cx - mx) / l) * 1.3, yC, mz + ((cz - mz) / l) * 1.3, L - 8, 1.3, 0.9, ang, HEDGE);
  }
  // ---- las piscinas: el borde claro y el agua; los carriles en la grande ----
  const deck = (p, d) => { const [cx, cz] = cen(p); return p.map(([x, z]) => { const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1; return [x + (dx / l) * d, z + (dz / l) * d]; }); };
  for (const [p, col] of [[B.pool, '#3aa6d8'], [B.pool3 || [], '#3aa6d8'], [B.pool2, '#8fd3ec']]) {
    if (p.length < 3) continue;
    face(b, deck(p, 2.0).map(([x, z]) => [x, yC + 0.08, z]), '#ece6d8');
    face(b, deck(p, 0.45).map(([x, z]) => [x, yC + 0.1, z]), '#f7f4ec');
    face(b, p.map(([x, z]) => [x, yC + 0.12, z]), col);
  }
  {
    const F = quadFrame(b, B.pool, yC + 0.12), { W, D, box } = F;
    for (let k = 1; k < 4; k++) { const u = (W * k) / 4; box(u - 0.1, u + 0.1, 1.2, D - 1.2, 0, 0.015, '#1f5f9a'); }
    if (!low) for (const v of [0.4, D - 0.4]) for (let k = 0; k <= 4; k++) { const u = (W * k) / 4; box(u - 0.04, u + 0.04, v - 0.05, v + 0.05, 0.03, 0.06, '#e23b3b'); }
  }
  for (const [i, [x, z]] of (B.sombrillas || []).entries()) sombrilla(b, x, yC + 0.05, z, i);
  for (const [i, [x, z]] of (B.arboles || []).entries()) tree(b, x, yC, z, 0.95, i % 2 ? '#3f7a35' : '#4a8a3c');
  // ---- la cancha múltiple: el borde rojizo, el piso azul, las líneas, los aros y los arcos ----
  {
    const Q = B.court, F = quadFrame(b, Q, yC + 0.07), { W, D, box } = F;
    face(b, Q.map(([x, z]) => [x, yC + 0.07, z]), '#9a4d45');
    const i0 = 2.4;
    box(i0, W - i0, i0, D - i0, 0, 0.02, '#2d5e8e');
    const L = (u0, u1, v0, v1) => box(u0, u1, v0, v1, 0.02, 0.035, '#f4f4f4');
    L(i0, W - i0, i0, i0 + 0.1); L(i0, W - i0, D - i0 - 0.1, D - i0); L(i0, i0 + 0.1, i0, D - i0); L(W - i0 - 0.1, W - i0, i0, D - i0); L(i0, W - i0, D / 2 - 0.05, D / 2 + 0.05);
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2, u = W / 2 + Math.cos(a) * 1.8, v = D / 2 + Math.sin(a) * 1.8; L(u - 0.12, u + 0.12, v - 0.12, v + 0.12); }
    for (const [v, s] of [[i0 + 0.2, 1], [D - i0 - 0.2, -1]]) {
      // el arco de fútbol sala
      box(W / 2 - 1.5, W / 2 + 1.5, v - 0.05, v + 0.05, 1.95, 2.05, '#f4f4f4');
      for (const u of [W / 2 - 1.5, W / 2 + 1.5]) box(u - 0.05, u + 0.05, v - 0.05, v + 0.05, 0, 2.05, '#f4f4f4');
      // el aro de básquet: poste afuera de la línea, tablero y aro
      const vp = v - s * 1.1;
      box(W / 2 - 0.1, W / 2 + 0.1, vp - 0.1, vp + 0.1, 0, 3.4, '#3a3f44');
      box(W / 2 - 0.9, W / 2 + 0.9, vp + s * 0.2 - 0.04, vp + s * 0.2 + 0.04, 2.9, 3.95, '#f2f2f2');
      box(W / 2 - 0.25, W / 2 + 0.25, vp + s * 0.45 - 0.2, vp + s * 0.45 + 0.2, 3.04, 3.07, '#e2631f');
    }
    malla(b, Q, yC + 0.07, 4, low);
  }
  // ---- la cancha de fútbol sintética: el césped a franjas, las líneas, las áreas y los arcos ----
  {
    const Q = B.futbol, F = quadFrame(b, Q, yC + 0.07), { W, D, box } = F;
    face(b, Q.map(([x, z]) => [x, yC + 0.07, z]), '#2f7a3e');
    if (!low) for (let v = 1.2, k = 0; v + 2 < D - 1.2; v += 2, k++) if (k % 2) box(0.6, W - 0.6, v, v + 2, 0, 0.012, '#37894a');
    const L = (u0, u1, v0, v1) => box(u0, u1, v0, v1, 0.012, 0.03, '#f4f4f4'), e = 0.8;
    L(e, W - e, e, e + 0.1); L(e, W - e, D - e - 0.1, D - e); L(e, e + 0.1, e, D - e); L(W - e - 0.1, W - e, e, D - e); L(e, W - e, D / 2 - 0.05, D / 2 + 0.05);
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, u = W / 2 + Math.cos(a) * 2.2, v = D / 2 + Math.sin(a) * 2.2; L(u - 0.12, u + 0.12, v - 0.12, v + 0.12); }
    for (const [v0, s] of [[e, 1], [D - e, -1]]) {
      const v1 = v0 + s * 3.2, va = Math.min(v0, v1), vb = Math.max(v0, v1);
      L(W / 2 - 3.5, W / 2 - 3.4, va, vb); L(W / 2 + 3.4, W / 2 + 3.5, va, vb); L(W / 2 - 3.5, W / 2 + 3.5, v1 - 0.05, v1 + 0.05);
      box(W / 2 - 1.6, W / 2 + 1.6, v0 - 0.05, v0 + 0.05, 1.95, 2.05, '#f4f4f4');
      for (const u of [W / 2 - 1.6, W / 2 + 1.6]) box(u - 0.05, u + 0.05, v0 - 0.05, v0 + 0.05, 0, 2.05, '#f4f4f4');
      if (!low) box(W / 2 - 1.6, W / 2 + 1.6, v0 - s * 0.9 - 0.02, v0 - s * 0.9 + 0.02, 0, 2.0, '#dcdcdc');
    }
    malla(b, Q, yC + 0.07, 5, low);
  }
  // los faroles del club
  for (const p of R) { const [cx, cz] = cen(R), l = Math.hypot(cx - p[0], cz - p[1]); lamp(b, gl, p[0] + ((cx - p[0]) / l) * 3, yC, p[1] + ((cz - p[1]) / l) * 3, 6); }
  // ---- el parquecito de abajo, afuera de la reja: olivos negros, suches, el caminito y las bancas ----
  {
    const P = B.parquecito || [], inP = (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const edgeD = (x, z) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return d; };
    if (P.length > 2) {
      // el caminito: del medio de la reja de abajo a la punta
      const a = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], c = [(P[3][0] + P[4][0]) / 2, (P[3][1] + P[4][1]) / 2];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, ang = Math.atan2(uz, ux);
      const yP = heightAt(...cen(P));
      // el caminito en tramos (sin pisar la calle si el parque la toca)
      for (let t = 1; t < L - 1; t += 2) { const x = a[0] + ux * (t + 1), z = a[1] + uz * (t + 1); if (inP(x, z) && lejosDeCalle(x, z, 1.2)) obx(b, x, yP + 0.02, z, 2.05, 0.05, 1.8, ang, '#cdc3ad'); }
      const pathD = (x, z) => Math.abs((x - a[0]) * -uz + (z - a[1]) * ux);
      let k = 0;
      const [x0, z0, x1, z1] = P.reduce((r, [x, z]) => [Math.min(r[0], x), Math.min(r[1], z), Math.max(r[2], x), Math.max(r[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
      for (let z = z0 + 2; z < z1; z += 4.6) for (let x = x0 + 1.5 + ((Math.round(z) % 2) ? 2.3 : 0); x < x1; x += 4.6) {
        if (!inP(x, z) || edgeD(x, z) < 1.3 || pathD(x, z) < 2.2 || !lejosDeCalle(x, z, 2.6)) continue;
        const y = heightAt(x, z), h = Math.abs(Math.sin(x * 12.99 + z * 78.23)) * 43758.5 % 1;
        if (h < 0.6) olivo(b, x, y, z, 0.9 + h * 0.3, k); else suche(b, x, y, z, 0.95, k, low);
        k++;
      }
      for (let t = 6; t < L - 4; t += 9) {
        for (const s of [-1, 1]) { const x = a[0] + ux * t + -uz * s * 1.6, z = a[1] + uz * t + ux * s * 1.6; if (inP(x, z) && lejosDeCalle(x, z, 1.2)) bench(b, x, heightAt(x, z), z, ang); }
        if (!low && Math.floor(t / 9) % 2 === 0) { const x = a[0] + ux * t + uz * 1.6, z = a[1] + uz * t - ux * 1.6; if (lejosDeCalle(x, z, 1.2)) lamp(b, gl, x, heightAt(x, z), z, 4.5); }
      }
    }
  }
  if (low) return;
  // la franja verde: árboles en fila y bancas
  {
    const S = B.strip, [a, c] = [[(S[0][0] + S[3][0]) / 2, (S[0][1] + S[3][1]) / 2], [(S[1][0] + S[2][0]) / 2, (S[1][1] + S[2][1]) / 2]];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    for (let t = 6, i = 0; t < L - 4; t += 11, i++) {
      const x = a[0] + ((c[0] - a[0]) * t) / L, z = a[1] + ((c[1] - a[1]) * t) / L, y = heightAt(x, z);
      if (i % 2) tree(b, x, y, z, 0.85, '#4a8636'); else bench(b, x, y, z, ang);
    }
  }
}

// la garita de La Rioja: la torre con el frontón curvo, la oficina, y el pórtico de teja sobre los dos carriles
// (Visitante y Residente) con sus plumas. G: el cruce con la calle (ox, oz hacia afuera, w el ancho).
export function riojaGarita(g, h, b, gl, G, e, low) {
  const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2, y = heightAt(G.x, G.z);
  // el marco del pórtico: u a lo ancho (de +t a −t, como se ve desde afuera de izquierda a derecha), v hacia adentro
  const ax = G.x + tx * half, az = G.z + tz * half, bx = G.x - tx * half, bz = G.z - tz * half;
  const F = frame(b, ax, az, bx, bz, -G.ox, -G.oz, y), { box, hip, dutch, arch } = F, W = half * 2;
  const BEIGE = '#d9c39d', BEIGE2 = '#cdb48b', DARKS = '#2b2622';
  // columnas (a los lados y en la isla del medio) con la base de piedra
  for (const u of [0, W / 2, W]) { box(u - 0.45, u + 0.45, -0.45, 0.45, 0, 4.6, BEIGE); box(u - 0.55, u + 0.55, -0.55, 0.55, 0, 0.7, '#8a7a66'); }
  // la viga con los arcos y el techo de teja
  box(-0.6, W + 0.6, -0.8, 0.8, 4.6, 5.6, BEIGE);
  if (!low) for (const c of [W / 4, (W * 3) / 4]) for (const [k, hh] of [[0.92, 0.6], [0.72, 0.3]]) { const r = (W / 4 - 0.45) * k; box(c + r, c + W / 4 - 0.45, -0.6, 0.6, 4.6 - hh, 4.6, BEIGE2); box(c - W / 4 + 0.45, c - r, -0.6, 0.6, 4.6 - hh, 4.6, BEIGE2); }
  hip(-1.2, W + 1.2, -1.6, 1.6, 5.6, 1.4, '#b23a2c', '#9c3126');
  // los letreros de los carriles, negros con letras blancas
  for (const [u, txt] of [[W * 0.25, 'VISITANTE'], [W * 0.75, 'RESIDENTE']]) {
    const x = F.X(u, -0.8), z = F.Z(u, -0.8);
    twoSided(g, h, txt, Math.min(W * 0.4, 4.2), 0.75, { bg: DARKS, fg: '#ffffff' }, x, y + 4.75, z, G.ox, G.oz, 0.08);
  }
  // la isla con las plumas (blanco y rojo) de los dos carriles
  if (G.i !== 0) box(W / 2 - 0.5, W / 2 + 0.5, -2.5, 6, 0, 0.22, '#c9c4b8');
  if (G.i !== 0) for (const s of [-1, 1]) {
    const v = s < 0 ? -1.8 : 3.5, u0 = W / 2 + s * 0.6;
    box(u0 - 0.25, u0 + 0.25, v - 0.25, v + 0.25, 0, 1.1, '#e9e6df');
    const L = W / 2 - 1.2;
    for (let k = 0; k < 5; k++) { const ua = W / 2 + s * (0.85 + (k * L) / 5), ub = W / 2 + s * (0.85 + ((k + 1) * L) / 5); box(Math.min(ua, ub), Math.max(ua, ub), v - 0.05, v + 0.05, 1.0, 1.1, k % 2 ? '#d0342c' : '#ffffff'); }
  }
  // la oficina y la torre, a la izquierda (del lado +t), un poco adentro
  const T0 = -6.2, T1 = -1.6; // u de la torre (fuera del ancho de la calle)
  box(T0, T1, 0.6, 5.2, 0, 8.8, BEIGE);
  box(T0 - 0.05, T1 + 0.05, 0.55, 5.25, 0, 0.6, '#8a7a66');
  dutch(T0, T1, 0.6, 8.8, 2.4, BEIGE);
  dutch(T0, T1, 5.2, 8.8, 2.4, BEIGE);
  // la teja de los lados de la torre y entre los frontones
  box(T0 - 0.35, T1 + 0.35, 0.3, 5.5, 8.6, 8.85, '#b23a2c');
  face(b, [F.P(T0, 0.6, 8.85), F.P(T1, 0.6, 8.85), F.P(T1, 5.2, 8.85), F.P(T0, 5.2, 8.85)], '#b23a2c');
  // las persianas de madera arriba y el nombre de la etapa
  if (!low) for (const v of [0.6, 5.2]) { box(T0 + 0.8, T1 - 0.8, v - 0.1, v, 5.6, 8.0, '#6b3e24'); for (let yy = 5.75; yy < 8; yy += 0.22) box(T0 + 0.8, T1 - 0.8, v - 0.14, v - 0.1, yy, yy + 0.06, '#4e2b17'); box(T0 + 0.6, T1 - 0.6, v - 0.2, v, 5.45, 5.6, BEIGE2); }
  twoSided(g, h, e.n.toUpperCase(), (T1 - T0) * 0.95, 0.7, { bg: BEIGE, fg: '#3b2f25', sub: 'LA RIOJA' }, F.X((T0 + T1) / 2, 0.6), y + 4.2, F.Z((T0 + T1) / 2, 0.6), G.ox, G.oz, 0.12);
  // la oficina baja junto a la torre, con su ventana en arco y la marquesina
  box(T1, -0.5, 0.9, 5.0, 0, 3.4, BEIGE);
  hip(T1 - 0.2, -0.3, 0.6, 5.3, 3.4, 0.9, '#b23a2c', '#9c3126');
  arch(T1 + 0.25, -0.75, 1.0, 2.3, 0.9, false, low);
  face(b, [F.P(T0 - 0.3, -0.6, 3.1), F.P(T1, -0.6, 3.1), F.P(T1, 0.6, 3.7), F.P(T0 - 0.3, 0.6, 3.7)], '#b23a2c');
  box(T0 + 0.8, T0 + 1.8, 0.5, 0.6, 0, 2.2, '#3b3631');
  gl.addGeometry(PRIM.box, M(F.X((T0 + T1) / 2, 0.3), y + 3.05, F.Z((T0 + T1) / 2, 0.3), 0.8, 0.1, 0.4), '#fff1c8');
  // rejas oscuras y setos del otro lado (−t)
  if (!low && !(G.sin && G.sin.has('reja'))) { box(W + 0.6, W + 7, 0.3, 0.38, 0, 1.9, '#2a2a2a'); box(W + 0.6, W + 7, -1.2, 0.2, 0, 0.9, HEDGE); }
  // las líneas amarillas del piso antes de la pluma
  if (!low) for (let k = 0; k < 6; k++) { const u = 0.8 + k * (W - 1.6) / 5; box(u - 0.5, u + 0.5, -4.2, -3.9, 0, 0.03, '#e6c229'); }
}
