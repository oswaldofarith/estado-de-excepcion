// Las fachadas de Ciudad Celeste: seis modelos tomados de las fotos de casas de la urbanización que mandó Oswaldo
// (arte original, formas simplificadas). La casa misma es el edificio del chunk (sus muros y sus ventanas); aquí va
// lo que la vuelve una casa de Ciudad Celeste: el techo de teja o la losa con antepecho, el frontón de madera, la
// piedra, el porche, el balcón con baranda, las ventanas grandes de marco oscuro y la puerta de madera.
//   0 · teja a cuatro aguas con frontón de madera, la entrada enmarcada en piedra y el balcón
//   1 · moderna de losa: cubos blancos, el marco gris con las ventanas grandes y la entrada de piedra
//   2 · teja con frontón de madera y el porche sobre una columna de piedra, franjas de piedra abajo
//   3 · teja a cuatro aguas, el bloque bajo forrado de piedra con ventanas altas y tres ventanitas arriba
//   4 · dos aguas oscuro con el frontón de madera hacia la calle, la base de ladrillo y el balcón
//   5 · dos aguas de teja hacia la calle con lamas en el frontón y el mirador que sale arriba
import { obx } from './oeste.js';
import { face } from './celestemuros.js';
import { heightAt, hillsNear } from './terrain.js';
import { patioFrente } from './patios.js';

export const FACH_N = 6;
const TILE = '#9a4a32', TILE2 = '#84402c', DARK = '#4a423c', WOOD = '#6b4630', WOODD = '#4a2c1e', STONE = '#6e5d4e', STONE2 = '#5a4b3f';
const GLASS = '#46535c', FRAMEC = '#2a2623', WHITE = '#f6f4ee', GRAYF = '#8a8580', BEIGE = '#ddd3c1', BRICK = '#7a4636', RAIL = '#2b2b2b';

// la altura del techo del edificio del chunk (world.js: en terreno con lomas, el piso del centro más el alto)
function topOf(x, z, h) {
  const cx = Math.floor(x / 200) * 200, cz = Math.floor(z / 200) * 200;
  return hillsNear(cx, cz, cx + 200, cz + 200) ? heightAt(x, z) + h : h;
}

// ax, az → bx, bz: el frente (la calle queda del lado de v < 0); nx, nz: hacia adentro; W ancho, D fondo, h alto
export function fachada(b, ax, az, bx, bz, nx, nz, D, h, fm, low) {
  const W = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / W, uz = (bz - az) / W, a = Math.atan2(uz, ux);
  const X = (u, v) => ax + ux * u + nx * v, Z = (u, v) => az + uz * u + nz * v;
  const [cx, cz] = [X(W / 2, D / 2), Z(W / 2, D / 2)];
  const y = heightAt(X(W / 2, 0), Z(W / 2, 0)), top = topOf(cx, cz, h), H = top - y, two = h > 6;
  const P = (u, v, yy) => [X(u, v), yy, Z(u, v)];
  const box = (u0, u1, v0, v1, y0, y1, col) => obx(b, X((u0 + u1) / 2, (v0 + v1) / 2), y + y0, Z((u0 + u1) / 2, (v0 + v1) / 2), u1 - u0, y1 - y0, v1 - v0, a, col);
  // techo a cuatro aguas sobre el rectángulo (cumbrera a lo largo del lado más largo)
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
  // techo a dos aguas con la cumbrera hacia el fondo: el frontón mira a la calle, con lamas de madera
  const gable = (u0, u1, v0, v1, ye, rise, col, slats = WOOD) => {
    const um = (u0 + u1) / 2, yt = ye + rise;
    face(b, [P(u0, v0, ye), P(um, v0, yt), P(um, v1, yt), P(u0, v1, ye)], col);
    face(b, [P(u1, v0, ye), P(u1, v1, ye), P(um, v1, yt), P(um, v0, yt)], col);
    const e = 0.35, f0 = v0 + e;
    face(b, [P(u0 + e * 1.4, f0, ye), P(u1 - e * 1.4, f0, ye), P(um, f0, yt - e)], '#3b2a20');
    face(b, [P(u0 + e * 1.4, v1 - 0.2, ye), P(u1 - e * 1.4, v1 - 0.2, ye), P(um, v1 - 0.2, yt - e)], BEIGE);
    if (!low) {
      const n = Math.max(3, Math.round(rise / 0.38));
      for (let k = 1; k < n; k++) {
        const t = k / n, hw = ((u1 - u0) / 2 - e * 1.4) * (1 - t) - 0.1;
        if (hw > 0.2) box(um - hw, um + hw, f0 - 0.08, f0 - 0.02, ye + rise * t - 0.06, ye + rise * t + 0.06, slats);
      }
      for (const s of [-1, 1]) box(um + s * (u1 - u0) * 0.2 - 0.06, um + s * (u1 - u0) * 0.2 + 0.06, f0 - 0.1, f0, ye, ye + rise * 0.55, slats);
    }
  };
  const win = (u0, u1, y0, y1, v = 0) => {
    box(u0 - 0.08, u1 + 0.08, v - 0.1, v, y0 - 0.08, y1 + 0.08, FRAMEC);
    box(u0, u1, v - 0.14, v - 0.1, y0, y1, GLASS);
    if (!low && u1 - u0 > 1.6) box((u0 + u1) / 2 - 0.04, (u0 + u1) / 2 + 0.04, v - 0.18, v - 0.12, y0, y1, FRAMEC);
  };
  const rail = (u0, u1, v, y0) => {
    if (low) return;
    for (const yy of [0.35, 0.65, 0.95]) box(u0, u1, v - 0.04, v + 0.04, y0 + yy - 0.03, y0 + yy + 0.03, RAIL);
    for (const u of [u0, u1]) box(u - 0.04, u + 0.04, v - 0.04, v + 0.04, y0, y0 + 1.0, RAIL);
  };
  const door = (u0, w, col = WOODD, v = 0) => { box(u0, u0 + w, v - 0.1, v, 0, 2.5, col); if (!low) box(u0 + w * 0.7, u0 + w * 0.73, v - 0.18, v - 0.1, 0.8, 1.7, '#c9c2b3'); };
  const stone = (u0, u1, v0, v1, y0, y1) => {
    box(u0, u1, v0, v1, y0, y1, STONE);
    if (!low) for (let yy = y0 + 0.3; yy < y1 - 0.1; yy += 0.45) box(u0 - 0.02, u1 + 0.02, v0 - 0.02, v0 + 0.02, yy, yy + 0.08, STONE2);
  };
  const fr = 3.3; // el piso de arriba
  const eave = 0.6;
  if (fm === 0) {
    hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.27, TILE, TILE2);
    if (two && W > 7) gable(W * 0.5, W + 0.3, -0.9, Math.min(D * 0.45, 7), H - 0.1, W * 0.24, TILE);
    stone(W * 0.04, W * 0.04 + 0.9, -1.5, -0.3, 0, 3.6);
    stone(W * 0.04, W * 0.48, -1.5, 0, 3.0, 3.6);
    door(W * 0.2, 1.1);
    if (!low) {
      if (two) { win(W * 0.57, W * 0.93, fr + 0.6, H - 0.7); rail(W * 0.57, W * 0.93, -0.3, fr + 0.4); box(W * 0.57, W * 0.93, -0.5, 0, fr + 0.3, fr + 0.42, BEIGE); }
      win(W * 0.58, W * 0.92, 0.9, 2.6);
    }
  } else if (fm === 1) {
    for (const [u0, u1, v0, v1] of [[0, W, -0.1, 0.12], [0, W, D - 0.12, D + 0.1], [-0.1, 0.12, 0, D], [W - 0.12, W + 0.1, 0, D]]) box(u0, u1, v0, v1, H - 0.1, H + 0.55, WHITE);
    if (two) box(W * 0.04, W * 0.5, 0.25, D * 0.55, H, H + 1.5, '#f9f8f4');
    const g0 = W * 0.55, g1 = W * 0.97, gt = H + (two ? 0.9 : 0.4);
    box(g0, g0 + 0.3, -0.55, 0, 0, gt, GRAYF); box(g1 - 0.3, g1, -0.55, 0, 0, gt, GRAYF); box(g0, g1, -0.55, 0, gt - 0.35, gt, GRAYF);
    box(g0 + 0.3, g1 - 0.3, -0.12, 0, 0, gt - 0.35, '#9c968f');
    if (!low) {
      win(g0 + 0.6, g1 - 0.6, 0.7, 2.8, -0.12);
      if (two) { win(g0 + 0.6, g1 - 0.6, fr + 0.5, gt - 0.7, -0.12); rail(g0 + 0.5, g1 - 0.5, -0.45, fr + 0.3); }
      box(W * 0.1, W * 0.27, -0.06, 0, 0, 2.8, WOOD);
    }
    stone(W * 0.27, W * 0.55, -1.3, 0, 0, 3.5);
    door(W * 0.31, 1.2, WOOD, -1.3);
  } else if (fm === 2) {
    hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.27, TILE, TILE2);
    if (two && W > 7) gable(W * 0.44, W + 0.3, -0.9, Math.min(D * 0.45, 7), H - 0.1, W * 0.27, TILE);
    box(-0.2, W * 0.44, -2.1, 0, 2.95, 3.3, BEIGE);
    stone(W * 0.03, W * 0.03 + 0.7, -2.1, -1.4, 0, 2.95);
    door(W * 0.2, 1.3);
    if (!low) {
      if (two) { win(W * 0.5, W * 0.94, fr + 0.6, H - 0.7); rail(W * 0.5, W * 0.94, -0.3, fr + 0.45); box(W * 0.5, W * 0.94, -0.45, 0, fr + 0.35, fr + 0.47, BEIGE); }
      for (const t of [0.52, 0.7, 0.88]) stone(W * t, W * t + 0.55, -0.12, 0, 0, 2.2);
      for (const t of [0.61, 0.79]) win(W * t, W * t + 0.8, 0.5, 2.6);
    }
  } else if (fm === 3) {
    hip(-eave, W + eave, -eave, D + eave, H, Math.min(W, D) * 0.3, TILE2, TILE);
    stone(0, W * 0.45, -0.4, 0, 0, Math.min(3.5, H));
    if (!low) for (const t of [0.07, 0.19, 0.31]) win(W * t, W * t + 0.6, 0.7, 2.9, -0.4);
    if (two && !low) for (const t of [0.1, 0.22, 0.34]) { box(W * t - 0.1, W * t + 0.7, -0.12, 0, fr + 1.0, fr + 1.8, '#5a3b2b'); box(W * t, W * t + 0.6, -0.16, -0.12, fr + 1.1, fr + 1.7, GLASS); }
    box(W * 0.5, W * 0.86, -1.5, 0, 2.9, 3.2, BEIGE);
    door(W * 0.6, 1.2);
    stone(W * 0.9, W, -0.4, 0, 0, Math.min(H - 0.6, two ? 6.3 : 3.4));
    if (two && !low) { win(W * 0.5, W * 0.88, fr + 0.7, H - 0.8); box(W * 0.48, W * 0.9, -0.45, 0, fr + 0.4, fr + 0.55, BEIGE); }
  } else if (fm === 4) {
    gable(-eave, W + eave, -0.9, D + eave, H, W * 0.3, DARK, WOOD);
    box(0, W * 0.42, -0.35, 0, 0, Math.min(3.3, H), BRICK);
    if (!low) {
      for (let yy = 0.4; yy < 3.2; yy += 0.5) box(-0.02, W * 0.42 + 0.02, -0.37, -0.33, yy, yy + 0.05, '#6a3b2d');
      win(W * 0.08, W * 0.36, 0.8, 2.6, -0.35);
      if (two) { box(W * 0.3, W * 0.78, -1.1, 0, fr, fr + 0.2, BEIGE); rail(W * 0.3, W * 0.78, -1.05, fr + 0.2); win(W * 0.36, W * 0.72, fr + 0.4, H - 0.6); }
    }
    door(W * 0.55, 1.2);
  } else {
    gable(-0.8, W + 0.8, -1.2, D + 0.8, H, W * 0.38, TILE, WOOD);
    stone(W * 0.04, W * 0.34, -0.35, 0, 0, Math.min(2.9, H));
    door(W * 0.42, 1.7, WOOD);
    if (two) {
      box(W * 0.46, W * 0.96, -1.0, 0, fr, fr + 0.25, BEIGE);
      box(W * 0.46, W * 0.96, -1.0, -0.8, fr + 0.25, Math.min(H - 0.4, fr + 2.9), BEIGE);
      if (!low) { win(W * 0.5, W * 0.92, fr + 0.5, Math.min(H - 0.7, fr + 2.6), -1.0); win(W * 0.06, W * 0.4, fr + 0.6, H - 0.8); }
    }
  }
}

// las casas de relleno de las etapas: [A (x, z), B (x, z), fondo con signo, alto, modelo] de siete en siete
export function fachadas(b, F, low) {
  for (let i = 0; i + 6 < F.length; i += 7) {
    const ax = F[i], az = F[i + 1], bx = F[i + 2], bz = F[i + 3], Ds = F[i + 4], h = F[i + 5], fm = F[i + 6];
    const W = Math.hypot(bx - ax, bz - az), sg = Ds < 0 ? -1 : 1;
    const nx = (-(bz - az) / W) * sg, nz = ((bx - ax) / W) * sg;
    fachada(b, ax, az, bx, bz, nx, nz, Math.abs(Ds), h, fm, low);
    // las plantas del patio de adelante (Oswaldo: en Ciudad Celeste las casas suelen tenerlas)
    patioFrente(b, ax, az, bx, bz, nx, nz, { huecos: [[W * 0.3, W * 0.5]], v0: -1.9, v1: -0.3, maceta: false }, low);
  }
}
