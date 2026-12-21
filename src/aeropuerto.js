// La terminal del aeropuerto José Joaquín de Olmedo (arte original, formas simplificadas, sin fotos como
// texturas): la fachada de vidrio en retícula con su banda azul y el nombre, el gran alero blanco curvo que vuela
// sobre la acera, el nivel de llegadas con columnas redondas, el viaducto de salidas con taxis, el muro de piedra
// con letras azules y su jardín con estanque, el bloque de oficinas de vidrio verde y piedra, y el parqueo grande
// con palmeras, casetas de pago y carros de verdad (parked.js: se suben y se manejan).
// north.js arma el resto (torre de control, mangas, aviones y el avión que despega).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { heightAt } from './terrain.js';
import { edgesNear, distToEdge } from './graph.js';
import { parkStall } from './parked.js';
import { frame, palm } from './oeste.js';

const NAVY = '#13294b', GLASS = '#5f8fa6', MULL = '#e6edf1', STONE = '#ddd2bb', WHITE = '#f4f5f6';
const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// distancia a la orilla de la calle más cercana (Infinity si no hay ninguna)
function roadGap(x, z) {
  let best = Infinity;
  for (const e of edgesNear(x, z, 40)) best = Math.min(best, distToEdge(e, x, z).d - (e.w || 6) / 2);
  return best;
}
const clear = (x, z, m) => { const g = roadGap(x, z); return !isFinite(g) || g > m; };

// marco de la terminal: u a lo largo de la fachada, v hacia el lado tierra (v = 44.6 es la fachada de vidrio)
export function terminalFrame(A, land) { return frame(A.terminal, land); }
// el bloque de oficinas junto a la terminal (también lo usa north.js para que sea sólido)
export const OFFICE = [-92, -58, 8, 38];
const FACADE = 44.6, HALL = [-34, 130];
// ¿(x, z) está bajo el alero o el viaducto, fuera del edificio? (para esconderlos con la cámara de arriba)
export function underCover(f, x, z) {
  const dx = x - f.cx, dz = z - f.cz, u = dx * f.tx + dz * f.tz, v = dx * f.nx + dz * f.nz;
  return u > HALL[0] - 9 && u < HALL[1] + 9 && v > FACADE - 2 && v < 77;
}

// lámina curva de dos caras (el alero): perfil y(v) entre u0 y u1
function sheet(b, f, u0, u1, prof, top, bot) {
  for (let i = 0; i + 1 < prof.length; i++) {
    const [v0, y0] = prof[i], [v1, y1] = prof[i + 1];
    const [ax, az] = f.F(u0, v0), [bx, bz] = f.F(u1, v0), [cx, cz] = f.F(u1, v1), [dx, dz] = f.F(u0, v1);
    // normal de la cara de arriba
    const sv = Math.hypot(v1 - v0, y1 - y0) || 1, ny = (v1 - v0) / sv, nn = -(y1 - y0) / sv;
    const nx = f.nx * nn, nz = f.nz * nn;
    // la cara de abajo mira hacia abajo pero se ilumina como la de arriba: en las fotos el cielo raso del alero es
    // blanco (le rebota la luz del piso), y con su normal real el juego lo pintaba café por la luz del suelo
    for (const [dy, s, col] of [[0.3, 1, top], [-0.3, -1, bot]]) {
      const k = C(col), i0 = b.vert(ax, y0 + dy, az, nx, ny, nz, k), i1 = b.vert(bx, y0 + dy, bz, nx, ny, nz, k);
      const i2 = b.vert(cx, y1 + dy, cz, nx, ny, nz, k), i3 = b.vert(dx, y1 + dy, dz, nx, ny, nz, k);
      // el orden de los triángulos depende de hacia dónde mira la cara
      const ux = bx - ax, uz = bz - az, wx = dx - ax, wy = y1 - y0, wz = dz - az;
      const cxp = 0 * wz - uz * wy, cyp = uz * wx - ux * wz, czp = ux * wy - 0 * wx;
      if ((cxp * nx + cyp * ny + czp * nz) * s > 0) b.idx.push(i0, i1, i2, i0, i2, i3); else b.idx.push(i0, i2, i1, i0, i3, i2);
    }
  }
}
// carro de adorno (los del viaducto, que no se puede manejar): carrocería, cabina y luces
function toyCar(b, x, y, z, a, col, taxi) {
  const ry = -a;
  b.addGeometry(PRIM.box, M(x, y + 0.6, z, 4.3, 0.75, 1.8, ry), col);
  b.addGeometry(PRIM.box, M(x - Math.cos(a) * 0.2, y + 1.25, z - Math.sin(a) * 0.2, 2.3, 0.6, 1.62, ry), '#26313b');
  b.addGeometry(PRIM.box, M(x - Math.cos(a) * 0.2, y + 1.57, z - Math.sin(a) * 0.2, 2.1, 0.06, 1.5, ry), col);
  if (taxi) b.addGeometry(PRIM.box, M(x - Math.cos(a) * 0.2, y + 1.72, z - Math.sin(a) * 0.2, 0.3, 0.25, 0.9, ry), '#1b1b1b');
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x + Math.cos(a) * 1.35 * s - Math.sin(a) * 0.82 * e, y + 0.34, z + Math.sin(a) * 1.35 * s + Math.cos(a) * 0.82 * e, 0.66, 0.24, 0.66, ry, Math.PI / 2), '#1d1f22');
}

// arma la terminal en los builders de north.js; devuelve el alto del techo
// cover: el alero y el viaducto van aparte, para que north.js los esconda cuando el jugador pasa por debajo (con la
// cámara de arriba no se vería ni el carro ni la gente de la acera)
export function olmedo({ g, b, gl, A, f, y, sign, put, ccw, cover = b }) {
  const R = rng(4242), [h0, h1] = HALL;
  // ---------- el cuerpo: vidrio claro abajo, techo bajo el alero ----------
  const ring = ccw(A.terminal);
  addPrism(b, ring, y, y + 17, '#7fa9c2', '#cfd4d8', { windows: false });
  addPrism(b, ring, y, y + 0.6, '#9aa0a6', '#9aa0a6', { windows: false });
  // ---------- fachada de vidrio en retícula (nivel de salidas, arriba) ----------
  const L = h1 - h0, um = (h0 + h1) / 2, vf = FACADE + 0.08;
  f.box(b, um, vf, y + 7.6, L, 9.2, 0.12, GLASS);
  for (let u = h0 + 0.4; u <= h1; u += 3.2) f.box(b, u, vf + 0.12, y + 7.6, 0.2, 9.2, 0.14, MULL);
  for (let yy = 7.6; yy <= 16.9; yy += 2.3) f.box(b, um, vf + 0.12, y + yy, L, 0.16, 0.14, MULL);
  for (const yy of [9.6, 12.9]) f.box(gl, um, vf + 0.02, y + yy, L - 2, 0.12, 0.05, '#fff6dc');
  // banda azul con el nombre en letras blancas (rotulado propio)
  f.box(b, 62, vf + 0.45, y + 13.6, 116, 2.1, 0.5, NAVY);
  { const [x, z] = f.F(62, vf + 0.75); g.add(put(sign('Aeropuerto de Guayaquil José Joaquín de Olmedo', 104, 1.7, { bg: '', fg: '#ffffff' }), x, y + 14.65, z, f.nx, f.nz)); }
  // ---------- la losa oscura del nivel de salidas y el nivel de llegadas con columnas redondas ----------
  f.box(b, um, FACADE + 2.2, y + 6.6, L, 0.9, 4.4, '#2e3439');
  f.box(b, um, vf, y + 0.6, L, 5.6, 0.1, '#6f97ad');
  for (let u = h0 + 2; u <= h1; u += 4.5) f.box(b, u, vf + 0.1, y + 0.6, 0.16, 5.6, 0.1, '#dfe3e5');
  for (let u = h0 + 4; u <= h1 - 2; u += 11) {
    const [x, z] = f.F(u, FACADE + 3.6);
    b.addGeometry(PRIM.cyl12, M(x, y + 3.3, z, 1.1, 6.6, 1.1), '#d2c8b6');
    f.box(b, u + 5.5, FACADE + 0.25, y + 0.6, 2.6, 2.8, 0.3, '#5d6770');
  }
  // ---------- el gran alero blanco curvo ----------
  const prof = [];
  for (let v = -47; v <= 74; v += 4.25) prof.push([v, y + 17.3 + (v > 18 ? 5.2 * ((v - 18) / 56) ** 1.7 : 0)]);
  sheet(cover, f, h0 - 6, h1 + 6, prof, WHITE, '#dfe2e5');
  const [lv, ly] = prof[prof.length - 1];
  { const [x0, z0] = f.F(h0 - 6, lv), [x1, z1] = f.F(h1 + 6, lv), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; cover.addGeometry(PRIM.cyl12, M(mx, ly, mz, 1.3, L + 12, 1.3, -f.a, 0, Math.PI / 2), WHITE); }
  for (const s of [h0 - 6, h1 + 6]) for (let i = 0; i + 1 < prof.length; i++) { const [v0, y0] = prof[i], [v1, y1] = prof[i + 1]; f.box(cover, s, (v0 + v1) / 2, (y0 + y1) / 2 - 0.35, 0.2, 0.7, v1 - v0 + 0.1, '#eceef0'); }
  // columnas esbeltas del alero, en la acera (no en la calle)
  const yAt = (v) => y + 17.3 + (v > 18 ? 5.2 * ((v - 18) / 56) ** 1.7 : 0);
  for (let u = h0 + 6; u <= h1 - 2; u += 22) { const [x, z] = f.F(u, 56.3); if (clear(x, z, 0.5)) { const hh = yAt(56.3) - 0.3 - y; b.addGeometry(PRIM.cyl8, M(x, y + hh / 2, z, 0.9, hh, 0.9), '#eef0f2'); } }
  // ---------- viaducto de salidas sobre la acera de llegadas, con taxis ----------
  const DV0 = 57.8, DV1 = 69.2, DY = 7.2, du0 = h0 - 6, du1 = h1 + 5, DL = du1 - du0, dm = (du0 + du1) / 2;
  f.box(cover, dm, (DV0 + DV1) / 2, y + DY - 1.3, DL, 1.3, DV1 - DV0, '#bdbab2');
  f.box(cover, dm, (DV0 + DV1) / 2, y + DY - 0.02, DL, 0.04, DV1 - DV0 - 1.6, '#4a4d52');
  for (const v of [DV0 + 0.3, DV1 - 0.3]) { f.box(cover, dm, v, y + DY, DL, 1.05, 0.4, '#e8e6e1'); f.box(cover, dm, v, y + DY + 1.05, DL, 0.08, 0.5, '#a9b4bd'); }
  for (let u = du0 + 2; u < du1; u += 6) f.box(cover, u, (DV0 + DV1) / 2 + 0.6, y + DY + 0.02, 3, 0.03, 0.15, '#f4f4f0');
  for (const s of [du0, du1]) f.box(cover, s, (DV0 + DV1) / 2, y + DY - 1.3, 0.6, 2.4, DV1 - DV0, '#bdbab2');
  for (let u = du0 + 3; u <= du1 - 2; u += 14) for (const v of [58.4, 69]) {
    const [x, z] = f.F(u, v); if (!clear(x, z, 0.35)) continue;
    const hy = heightAt(x, z); b.addGeometry(PRIM.cyl12, M(x, (hy + y + DY - 1.3) / 2, z, 1, y + DY - 1.3 - hy, 1), '#cfcbc2');
  }
  for (let u = du0 + 8; u < du1 - 4; u += 25) { const [x, z] = f.F(u, DV1 - 0.4); cover.addGeometry(PRIM.cyl6, M(x, y + DY + 3, z, 0.18, 6, 0.18), '#5b636a'); cover.addGeometry(PRIM.sphere, M(x - f.nx * 0.8, y + DY + 6, z - f.nz * 0.8, 0.6, 0.35, 0.6), '#fff1c8'); }
  // taxis amarillos y algún carro particular dejando pasajeros
  for (let u = du0 + 7; u < du1 - 5; u += 7 + R() * 9) {
    const lane = R() < 0.6 ? 60.6 : 64.6, [x, z] = f.F(u, lane), taxi = R() < 0.72;
    toyCar(cover, x, y + DY, z, f.a + (R() < 0.5 ? 0 : Math.PI), taxi ? '#f2c40f' : ['#e8e8e8', '#1f2a36', '#8a929a', '#9b2c2c'][Math.floor(R() * 4)], taxi);
  }
  // pasarelas cubiertas del viaducto a la terminal
  for (const u of [8, 52, 96]) {
    f.box(cover, u, (FACADE + DV0) / 2, y + DY - 0.5, 8, 0.5, DV0 - FACADE, '#bdbab2');
    for (const s of [-1, 1]) f.box(cover, u + s * 3.9, (FACADE + DV0) / 2, y + DY, 0.12, 2.6, DV0 - FACADE, '#9fc0d2');
    f.box(cover, u, (FACADE + DV0) / 2, y + DY + 2.6, 8.2, 0.3, DV0 - FACADE, WHITE);
  }
  // ---------- muro de piedra con letras azules, en el costado, con su jardín y estanque ----------
  const sw = h0 - 0.15, sv0 = 2, sv1 = 44.2, sm = (sv0 + sv1) / 2;
  f.box(b, sw, sm, y + 0.6, 0.4, 11, sv1 - sv0, STONE);
  for (let yy = 1.5; yy < 11.5; yy += 0.95) f.box(b, sw - 0.21, sm, y + yy, 0.04, 0.05, sv1 - sv0, '#c4b89e');
  for (let k = 0; k < 18; k++) { const v = sv0 + 1 + k * 2.4, yy = 1.6 + (k % 2) * 0.95; f.box(b, sw - 0.21, v, y + yy, 0.04, 0.95, 0.05, '#c4b89e'); }
  f.box(b, sw - 0.1, sm, y + 11.6, 0.2, 5.4, sv1 - sv0, '#5f93ad');
  for (let v = sv0; v <= sv1; v += 3) f.box(b, sw - 0.22, v, y + 11.6, 0.06, 5.4, 0.14, MULL);
  { const [x, z] = f.F(sw - 0.3, sm + 2); g.add(put(sign('Aeropuerto José Joaquín de Olmedo', 30, 2, { bg: '', fg: '#1d5fae' }), x, y + 9.4, z, -f.tx, -f.tz)); }
  // jardín con palmeras (lejos del muro, para que no tapen las letras), plantas rojas y moradas, y un estanque con piedras
  const gu0 = OFFICE[1] + 3, gu1 = h0 - 2;
  for (let u = gu0; u < gu1; u += 3) for (let v = 6; v < 46; v += 3) { const [x, z] = f.F(u, v); if (clear(x, z, 2.2)) f.box(b, u, v, heightAt(x, z) + 0.02, 3.05, 0.06, 3.05, R() < 0.5 ? '#5a9442' : '#4f8a3b'); }
  { const pu = (gu0 + gu1) / 2 + 2, pv = 26, [x, z] = f.F(pu, pv), yy = heightAt(x, z);
    b.addGeometry(PRIM.cyl16, M(x, yy + 0.2, z, 13, 0.4, 20, -f.a), '#b9b2a2');
    b.addGeometry(PRIM.cyl16, M(x, yy + 0.38, z, 12, 0.1, 19, -f.a), '#3e6f7c');
    for (let k = 0; k < 7; k++) { const [rx, rz] = f.F(pu - 4 + R() * 8, pv - 7 + R() * 14); b.addGeometry(PRIM.sphere, M(rx, yy + 0.45, rz, 0.9 + R() * 0.8, 0.6, 0.9 + R() * 0.6), '#8f8b82'); } }
  for (let k = 0; k < 9; k++) { const u = gu0 + 1 + R() * (gu1 - gu0 - 2), v = 6 + R() * 38, [x, z] = f.F(u, v); if (u < gu1 - 7 && clear(x, z, 2) && (Math.abs(u - (gu0 + gu1) / 2 - 2) > 7 || Math.abs(v - 26) > 10.5)) palm(b, x, heightAt(x, z), z, 0.9 + R() * 0.3); }
  for (let k = 0; k < 40; k++) { const u = gu0 + R() * (gu1 - gu0), v = 5 + R() * 40, [x, z] = f.F(u, v); if (!clear(x, z, 1) || (Math.abs(u - (gu0 + gu1) / 2 - 2) < 7 && Math.abs(v - 26) < 10.5)) continue; b.addGeometry(PRIM.sphere, M(x, heightAt(x, z) + 0.45, z, 1.6, 0.9, 1.6), ['#c62a4b', '#7d2f6e', '#3f7a35', '#d2502e'][k % 4]); }
  // ---------- bloque de oficinas: vidrio verde entre pilares de piedra beige ----------
  const [o0, o1, ov0, ov1] = OFFICE, oy = heightAt(...f.F((o0 + o1) / 2, (ov0 + ov1) / 2)), OH = 18;
  addPrism(b, ccw(f.rect(o0, o1, ov0, ov1)), oy, oy + OH, STONE, '#c9c4b8', { windows: false });
  for (const [side, u, v, len, along] of [[1, (o0 + o1) / 2, ov1, o1 - o0 - 8, 'u'], [-1, (o0 + o1) / 2, ov0, o1 - o0 - 8, 'u'], [-1, o0, (ov0 + ov1) / 2, ov1 - ov0 - 8, 'v'], [1, o1, (ov0 + ov1) / 2, ov1 - ov0 - 8, 'v']]) {
    if (along === 'u') {
      f.box(b, u, v + side * 0.1, oy + 1.2, len, OH - 3.4, 0.14, '#3e8a6d');
      for (let t = -len / 2; t <= len / 2; t += 2.4) f.box(b, u + t, v + side * 0.2, oy + 1.2, 0.14, OH - 3.4, 0.08, '#cfe0d8');
      for (let yy = 1.2; yy < OH - 2; yy += 3.4) f.box(b, u, v + side * 0.2, oy + yy, len, 0.25, 0.08, '#cfe0d8');
    } else {
      f.box(b, u + side * 0.1, v, oy + 1.2, 0.14, OH - 3.4, len, '#3e8a6d');
      for (let t = -len / 2; t <= len / 2; t += 2.4) f.box(b, u + side * 0.2, v + t, oy + 1.2, 0.08, OH - 3.4, 0.14, '#cfe0d8');
      for (let yy = 1.2; yy < OH - 2; yy += 3.4) f.box(b, u + side * 0.2, v, oy + yy, 0.08, 0.25, len, '#cfe0d8');
    }
  }
  f.box(b, (o0 + o1) / 2, (ov0 + ov1) / 2, oy + OH, o1 - o0 + 0.8, 0.8, ov1 - ov0 + 0.8, '#e4dccb');
  // ---------- el parqueo grande: puestos con carros de verdad, palmeras y casetas de pago ----------
  const AISLES = [3.9, 22.1, 38.7, 55.7, 72.7, 93.5, 110.4, 126.8];
  const top = (u) => 181.6 + 0.159 * (u + 4.7) - 5;
  let n = 0;
  for (const au of AISLES) for (const s of [-1, 1]) {
    const u = au + s * 5.2;
    for (let v = 92.5; v < top(u); v += 2.7) {
      const [x, z] = f.F(u, v);
      if (R() > 0.78 || !clear(x, z, 1.3)) continue;
      // la nariz hacia el pasillo
      const a = Math.atan2(-s * f.tz, -s * f.tx);
      if (parkStall(b, x, heightAt(x, z), z, a)) n++;
    }
  }
  // franjas de palmeras al borde del parqueo y entre los pasillos
  for (let u = -2; u <= 134; u += 8.5) { const [x, z] = f.F(u, 88.6); if (clear(x, z, 1.2)) palm(b, x, heightAt(x, z), z, 0.9 + R() * 0.25); }
  for (const au of AISLES) for (const v of [100, 128, 156]) { const [x, z] = f.F(au + (au < 100 ? 8.5 : -8.5), v); if (clear(x, z, 1.4)) { palm(b, x, heightAt(x, z), z, 0.85); } }
  for (const [u, v] of [[139.5, 101], [139.5, 109], [-1.5, 92]]) {
    const [x, z] = f.F(u, v); if (!clear(x, z, 1.4)) continue;
    const yy = heightAt(x, z);
    f.box(b, u, v, yy, 2.4, 2.6, 2.2, '#eef0f2'); f.box(b, u, v, yy + 2.6, 3, 0.3, 2.8, '#1e8a4c');
    f.box(gl, u + 1.22, v, yy + 1.1, 0.04, 1, 1.6, '#cfe6f2');
    const [bx, bz] = f.F(u + 2, v - 1.6); b.addGeometry(PRIM.box, M(bx, yy + 1.05, bz, 0.12, 0.12, 3.6, -f.a, 0.5), '#e22');
  }
  return n;
}
