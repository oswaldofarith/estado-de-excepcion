// El circo y la feria de la explanada de la Av. Joaquín Orrantia y la Av. de las Américas (arte, nombre y rótulos
// propios): la carpa a rayas del "Gran Circo Hermanos del Salado" con sus camiones y casas rodantes, y la feria
// de juegos mecánicos "Feria Alegría": rueda moscovita, carrusel, sillas voladoras, barco pirata, el pulpo, carros chocones,
// una montaña rusa pequeña y un inflable, con kioscos de comida, guirnaldas de focos y el parqueo junto a la avenida.
// Los juegos se mueven (como en north.js, el lugar se arma al acercarse y se libera al alejarse).
// El terreno viene de OpenStreetMap (data/places.json → circo).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { ringCentroid, pointIn, obx, frame, parkedCar, twoSided } from './kennedy.js';

const TAU = Math.PI * 2;
const _c = new THREE.Color();
const STRIPES = ['#d0342c', '#f4f1e8'];
const CAR_COLS = ['#c0392b', '#2f6db5', '#e2e2e2', '#3b3f44', '#9aa3ab', '#1f6f5a', '#f2c230', '#7d2f8f'];

// triángulo con su normal, de una sola cara (hacia "out")
function tri(b, p, q, r, col, out) {
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  _c.set(col);
  const a = b.vert(p[0], p[1], p[2], nx, ny, nz, _c), c = b.vert(q[0], q[1], q[2], nx, ny, nz, _c), d = b.vert(r[0], r[1], r[2], nx, ny, nz, _c);
  if (flip) b.tri(a, d, c); else b.tri(a, c, d);
}
// polígono plano hacia arriba
function flatPoly(b, pts, y, col) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; area += x1 * z2 - x2 * z1; }
  _c.set(col);
  const ids = pts.map(([x, z]) => b.vert(x, y, z, 0, 1, 0, _c));
  for (let i = 1; i < ids.length - 1; i++) { if (area < 0) b.tri(ids[0], ids[i], ids[i + 1]); else b.tri(ids[0], ids[i + 1], ids[i]); }
}
// techo cónico a rayas: anillo de radio r0 a altura y0 hasta r1 a y1 (r1 = 0 es la punta)
function stripedCone(b, cx, cz, r0, y0, r1, y1, n, cols, rot = 0) {
  for (let i = 0; i < n; i++) {
    const t0 = rot + (i / n) * TAU, t1 = rot + ((i + 1) / n) * TAU, col = cols[i % cols.length];
    const a = [cx + Math.cos(t0) * r0, y0, cz + Math.sin(t0) * r0], c = [cx + Math.cos(t1) * r0, y0, cz + Math.sin(t1) * r0];
    const tm = (t0 + t1) / 2, out = [Math.cos(tm), 1, Math.sin(tm)];
    if (r1 <= 0.01) tri(b, a, c, [cx, y1, cz], col, out);
    else {
      const d = [cx + Math.cos(t0) * r1, y1, cz + Math.sin(t0) * r1], e = [cx + Math.cos(t1) * r1, y1, cz + Math.sin(t1) * r1];
      tri(b, a, c, e, col, out); tri(b, a, e, d, col, out);
    }
  }
}
// pared cilíndrica a rayas
function stripedWall(b, cx, cz, r, y0, y1, n, cols) {
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * TAU, t1 = ((i + 1) / n) * TAU, tm = (t0 + t1) / 2, col = cols[i % cols.length];
    const p = [cx + Math.cos(t0) * r, y0, cz + Math.sin(t0) * r], q = [cx + Math.cos(t1) * r, y0, cz + Math.sin(t1) * r];
    const out = [Math.cos(tm), 0, Math.sin(tm)];
    tri(b, p, q, [q[0], y1, q[2]], col, out); tri(b, p, [q[0], y1, q[2]], [p[0], y1, p[2]], col, out);
  }
}
// viga entre dos puntos 3D
function beam(b, p, q, t, col) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], L = Math.hypot(dx, dy, dz);
  if (L < 0.01) return;
  const ry = -Math.atan2(dz, dx), rz = Math.atan2(dy, Math.hypot(dx, dz));
  b.addGeometry(PRIM.box, M((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, L, t, t, ry, 0, rz), col);
}
// persona sencilla de cajas (pies en y)
function person(b, x, y, z, a, s, top, legs) {
  const ca = Math.cos(a), sa = Math.sin(a);
  for (const e of [-0.13, 0.13]) b.addGeometry(PRIM.box, M(x - sa * e * s, y + 0.42 * s, z + ca * e * s, 0.2 * s, 0.84 * s, 0.2 * s, -a), legs);
  b.addGeometry(PRIM.box, M(x, y + 1.2 * s, z, 0.3 * s, 0.72 * s, 0.52 * s, -a), top);
  b.addGeometry(PRIM.box, M(x, y + 1.75 * s, z, 0.26 * s, 0.3 * s, 0.24 * s, -a), '#a8744f');
}
function moving(o) { o.userData.moves = true; o.matrixAutoUpdate = true; return o; }

export class Circo {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, C = (north.places && north.places.circo) || {};
    this.C = C; this.w = w;
    if (!C.lot) return;
    const before = new Set(Object.keys(lm.pos));
    // los edificios de relleno que había en la explanada (y cualquiera que caiga dentro con otra descarga)
    for (const [x, z] of C.hide || []) w.exclusions.push({ x, z, r: 3 });
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < C.lot.length; i += 2) { x0 = Math.min(x0, C.lot[i]); x1 = Math.max(x1, C.lot[i]); z0 = Math.min(z0, C.lot[i + 1]); z1 = Math.max(z1, C.lot[i + 1]); }
    for (let x = x0 + 7; x < x1; x += 14) for (let z = z0 + 7; z < z1; z += 14) if (pointIn(x, z, C.lot)) w.exclusions.push({ x, z, r: 10 });
    // la entrada mira a la esquina de las dos avenidas
    const [cx, cz] = ringCentroid(C.lot);
    let fr;
    if (C.corner) { const dx = C.corner[0] - cx, dz = C.corner[1] - cz, L = Math.hypot(dx, dz) || 1; fr = [dx / L, dz / L]; }
    const f = (this.f = frame(C.lot, fr));
    this.layout();
    const S = this.S;
    // sólidos: la carpa, los juegos, los camiones, los kioscos y la boletería
    this.solid('carpa', this.poly(S.tent.u, S.tent.v, S.tent.r + 0.3, 14));
    this.solid('carrusel', this.poly(S.carousel.u, S.carousel.v, 8.2, 10));
    this.solid('sillas', this.poly(S.swing.u, S.swing.v, 2.2, 8));
    for (const s of [-1, 1]) this.solid('rueda' + s, this.rect(S.wheel.u, S.wheel.v + s * 3.2, 7, 1.6));
    this.solid('barco', this.rect(S.ship.u, S.ship.v, 18, 7));
    this.solid('pulpo', this.poly(S.octo.u, S.octo.v, 2, 8));
    this.solid('inflable', this.rect(S.castle.u, S.castle.v, 9, 9));
    for (const [i, t] of S.trucks.entries()) this.solid('camion' + i, this.rect(t.u, t.v, t.L + 0.4, t.W + 0.4, t.a));
    this.solid('kioscos', this.rect(S.stalls.u, S.stalls.v0 + (S.stalls.n * 4.6) / 2 - 2.3, 3.4, S.stalls.n * 4.6));
    this.solid('boleteria', this.rect(S.gate.u + 8.5, S.gate.v - 3, 3, 2.6));
    this.solid('estacion', this.rect(S.coaster.u, S.coaster.v + S.coaster.B + 4.5, 10, 4));
    w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
    const [tx, tz] = f.F(S.tent.u, S.tent.v);
    lm.info.push({ key: 'circo', name: 'Gran Circo Hermanos del Salado y Feria Alegría', desc: 'Circo con carpa a rayas y feria de juegos mecánicos en la explanada de la Av. Joaquín Orrantia y la Av. de las Américas: rueda moscovita, carrusel, sillas voladoras, barco pirata, pulpo, carros chocones, montaña rusa e inflable.', r: 110, x: f.cx, z: f.cz, short: 'Circo', big: true });
    north.site('circo', f.cx, f.cz, 140, (site) => this.build(site));
    // ?en=circo deja al jugador en la entrada, mirando la feria
    lm.pos.circo = lm.pos.feria = lm.pos.juegosmecanicos = lm.pos.carpa = f.F(S.gate.u, S.gate.v - 8);
    lm.pos.ruedamoscovita = f.F(S.wheel.u + 16, S.wheel.v + 4);
    this.tentXZ = [tx, tz];
    // main.js aparece en lm.pos + 25 m: se resta aquí para que ?en= deje al jugador en el punto calculado
    for (const k of Object.keys(lm.pos)) if (!before.has(k)) lm.pos[k] = [lm.pos[k][0] - 25, lm.pos[k][1] - 25];
  }

  // ---------- dónde va cada cosa (u a lo largo de la Av. de las Américas, v hacia ella) ----------
  layout() {
    const f = this.f, D = f.D, L = f.L;
    // el frente (v = D/2) es la Av. de las Américas; el lado u = L/2, la Joaquín Orrantia. La esquina queda libre
    // para el ramal de giro que la cruza.
    const fv = D / 2, eu = L / 2;
    this.S = {
      gate: { u: 18, v: fv - 3 },
      walk: { u: 18, v0: -6, v1: fv - 3 },
      tent: { u: eu - 34, v: 26, r: 22 },
      wheel: { u: -50, v: fv - 56 },
      carousel: { u: -14, v: fv - 38 },
      swing: { u: -18, v: 38 },
      ship: { u: -52, v: 22 },
      bumper: { u: 0, v: 2 },
      octo: { u: -36, v: -4 },
      castle: { u: 6, v: -40 },
      coaster: { u: eu - 52, v: -44, A: 17, B: 8 },
      stalls: { u: 27, v0: fv - 54, n: 5 },
      park: { v: fv - 9, u0: -L / 2 + 8, u1: 10 },
      trucks: [
        { u: eu - 8, v: -12, L: 13, W: 2.6, a: Math.PI / 2, kind: 'semi', col: '#2f6db5' },
        { u: eu - 8, v: -28, L: 13, W: 2.6, a: Math.PI / 2, kind: 'semi', col: '#d0342c' },
        { u: eu - 8, v: -44, L: 13, W: 2.6, a: Math.PI / 2, kind: 'semi', col: '#f2c230' },
        { u: eu - 15, v: -20, L: 8, W: 2.5, a: -Math.PI / 2, kind: 'casa', col: '#f4f1e8' },
        { u: eu - 15, v: -37, L: 8, W: 2.5, a: -Math.PI / 2, kind: 'casa', col: '#e8e2cf' },
      ],
    };
  }
  P(u, v) { return this.f.F(u, v); }
  // contornos en coordenadas del mundo
  poly(u, v, r, n) { const o = []; for (let k = 0; k < n; k++) { const t = (k / n) * TAU; o.push(...this.P(u + Math.cos(t) * r, v + Math.sin(t) * r)); } return o; }
  rect(u, v, Lu, Lv, a = 0) {
    const ca = Math.cos(a), sa = Math.sin(a), o = [];
    for (const [du, dv] of [[-Lu / 2, -Lv / 2], [Lu / 2, -Lv / 2], [Lu / 2, Lv / 2], [-Lu / 2, Lv / 2]]) o.push(...this.P(u + du * ca - dv * sa, v + du * sa + dv * ca));
    return o;
  }
  solid(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  mesh(b) { return this.north.mesh(b); }
  // grupo cuyo eje x local va a lo largo de u y el z local hacia -v
  local(u, v, y) {
    const g = new THREE.Group(), [x, z] = this.P(u, v);
    g.position.set(x, y, z); g.rotation.y = -this.f.a;
    return g;
  }

  // ---------- el lugar completo ----------
  build(site) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h, f = this.f, S = this.S, C = this.C;
    const y = heightAt(f.cx, f.cz);
    const F = (u, v) => this.P(u, v);
    const fb = (u, v, yy, L, H, W, col, rot = 0) => { const [x, z] = F(u, v); obx(b, x, yy, z, L, H, W, f.a + rot, col); };
    const fg = (u, v, yy, L, H, W, col, rot = 0) => { const [x, z] = F(u, v); obx(gl, x, yy, z, L, H, W, f.a + rot, col); };
    const anims = [];

    // suelo de tierra apisonada, el camino de la entrada y el parqueo
    const lot = []; for (let i = 0; i < C.lot.length; i += 2) lot.push([C.lot[i], C.lot[i + 1]]);
    flatPoly(b, lot, y + 0.05, '#c4b28c');
    const W = S.walk;
    fb(W.u, (W.v0 + W.v1) / 2, y + 0.06, 7, 0.04, W.v1 - W.v0, '#8f8a80');
    fb(W.u - 26, S.bumper.v + 11, y + 0.06, 52, 0.04, 6, '#8f8a80');
    fb((S.park.u0 + S.park.u1) / 2, S.park.v, y + 0.06, S.park.u1 - S.park.u0, 0.04, 12, '#6f6c68');
    for (let u = S.park.u0 + 2; u < S.park.u1 - 2; u += 3) fb(u, S.park.v + 3, y + 0.09, 0.12, 0.02, 5, '#f4f4f0');
    let ci = 0;
    for (let u = S.park.u0 + 3.5; u < S.park.u1 - 3; u += 3) {
      if ((u * 7.3) % 10 < 3.5) continue;
      const [x, z] = F(u, S.park.v + 3.2), n0 = b.pos.length;
      parkedCar(b, x, z, f.a + Math.PI / 2, CAR_COLS[ci++ % CAR_COLS.length]);
      for (let i = n0 + 1; i < b.pos.length; i += 3) b.pos[i] += y;
    }
    // cerco bajo a lo largo de la Av. de las Américas y de la Joaquín Orrantia, con la puerta
    const fv = f.D / 2, eu = f.L / 2;
    for (let u = -f.L / 2 + 6; u < 40; u += 4) {
      if (Math.abs(u - S.gate.u) < 6) continue;
      fb(u + 2, fv - 3, y, 4, 1.2, 0.08, '#2f6db5');
      fb(u, fv - 3, y, 0.15, 1.3, 0.15, '#f2c230');
    }
    for (let v = -48; v < fv - 58; v += 4) { fb(eu - 5, v + 2, y, 0.08, 1.2, 4, '#2f6db5'); fb(eu - 5, v, y, 0.15, 1.3, 0.15, '#f2c230'); }

    // ---------- la puerta de la feria y la boletería ----------
    const G = S.gate;
    for (const s of [-1, 1]) {
      fb(G.u + s * 5.5, G.v, y, 0.9, 8, 0.9, '#f2c230');
      fb(G.u + s * 5.5, G.v, y + 8, 1.3, 1.2, 1.3, '#d0342c');
      const [x, z] = F(G.u + s * 5.5, G.v);
      b.addGeometry(PRIM.cone8, M(x, y + 10.2, z, 1.4, 2, 1.4), '#2f6db5');
    }
    fb(G.u, G.v, y + 6.2, 11.6, 0.5, 0.6, '#d0342c');
    for (let k = 0; k < 12; k++) fg(G.u - 5 + k * (10 / 11), G.v + 0.35, y + 6.1, 0.25, 0.25, 0.12, k % 2 ? '#ffd65a' : '#ff6b4a');
    twoSided(g, h, 'FERIA ALEGRÍA', 10, 1.6, { bg: '#d0342c', fg: '#ffffff', sub: 'JUEGOS MECÁNICOS · CIRCO' }, ...F(G.u, G.v), y + 7.6, f.nx, f.nz, 0.36);
    fb(G.u + 8.5, G.v - 3, y, 2.6, 2.4, 2.2, '#f4f1e8');
    fb(G.u + 8.5, G.v - 3, y + 2.4, 3.2, 0.25, 2.8, '#d0342c');
    fb(G.u + 8.5, G.v - 1.85, y + 1.0, 1.4, 0.8, 0.06, '#2b3640');
    g.add(h.put(h.sign('BOLETERÍA', 2.4, 0.5, { bg: '#2f6db5' }), ...((p) => [p[0], y + 2.05, p[1]])(F(G.u + 8.5, G.v - 1.83)), f.nx, f.nz));

    // ---------- guirnaldas de focos sobre el camino ----------
    const poles = [];
    for (let v = W.v0 + 4; v < W.v1 - 4; v += 12) for (const s of [-1, 1]) poles.push([W.u + s * 4.2, v]);
    for (const [u, v] of poles) fb(u, v, y, 0.22, 6, 0.22, '#5d6870');
    for (let i = 0; i + 2 < poles.length; i += 2) for (const s of [0, 1]) {
      const [u0, v0] = poles[i + s], [u1, v1] = poles[i + 2 + s];
      for (let k = 0; k <= 6; k++) { const t = k / 6, sag = Math.sin(t * Math.PI) * 0.8; fg(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y + 5.6 - sag, 0.22, 0.22, 0.22, ['#ffd65a', '#ff6b4a', '#7fd0ff', '#9cff8a'][k % 4]); }
    }

    // ---------- la carpa ----------
    const T = S.tent, [tx, tz] = F(T.u, T.v);
    stripedWall(b, tx, tz, T.r, y, y + 5, 28, ['#d0342c', '#f2c230']);
    stripedCone(b, tx, tz, T.r + 1.2, y + 5, T.r * 0.42, y + 12, 28, STRIPES, f.a);
    stripedCone(b, tx, tz, T.r * 0.42, y + 12, 0, y + 17.5, 14, ['#2f6db5', '#f4f1e8'], f.a);
    // flecos del borde y focos
    for (let k = 0; k < 28; k++) {
      const t = f.a + ((k + 0.5) / 28) * TAU, x = tx + Math.cos(t) * (T.r + 1.15), z = tz + Math.sin(t) * (T.r + 1.15);
      b.addGeometry(PRIM.cone4, M(x, y + 4.6, z, 1.4, -0.9, 0.3, -t + Math.PI / 2), k % 2 ? '#f2c230' : '#2f6db5');
      gl.addGeometry(PRIM.box, M(x, y + 5.05, z, 0.25, 0.25, 0.25), k % 3 ? '#ffd65a' : '#ff6b4a');
    }
    for (let k = 0; k < 8; k++) {
      const t = f.a + (k / 8) * TAU;
      for (let j = 1; j <= 5; j++) {
        const rr = T.r * 0.42 * (1 - j / 6), x = tx + Math.cos(t) * rr, z = tz + Math.sin(t) * rr;
        gl.addGeometry(PRIM.box, M(x, y + 12 + (5.5 * j) / 6 + 0.15, z, 0.3, 0.3, 0.3), '#ffd65a');
      }
    }
    // mástiles con banderines y vientos
    for (const s of [-1, 1]) {
      const [mx, mz] = F(T.u + s * 3.5, T.v);
      b.addGeometry(PRIM.cyl6, M(mx, y + 11, mz, 0.5, 22, 0.5), '#d9dcdf');
      obx(b, mx + 0.9, y + 20.6, mz, 1.8, 1.0, 0.06, 0, s > 0 ? '#d0342c' : '#f2c230');
    }
    for (let k = 0; k < 8; k++) {
      const t = f.a + ((k + 0.5) / 8) * TAU, p = [tx + Math.cos(t) * (T.r + 1.2), y + 5, tz + Math.sin(t) * (T.r + 1.2)], q = [tx + Math.cos(t) * (T.r + 6), y + 0.1, tz + Math.sin(t) * (T.r + 6)];
      beam(b, p, q, 0.06, '#e8e8e8');
      b.addGeometry(PRIM.box, M(q[0], y + 0.2, q[2], 0.4, 0.4, 0.4), '#6b5641');
    }
    // la entrada de la carpa, que mira al camino
    const eu0 = T.u - T.r - 1.5;
    fb(eu0 + 1, T.v, y, 5, 3.6, 6, '#d0342c');
    fb(eu0 + 1, T.v, y + 3.6, 5.4, 0.4, 6.4, '#f2c230');
    fb(eu0 - 1.52, T.v, y, 0.05, 3.0, 3.2, '#3a1d1d');
    {
      const [px, pz] = F(eu0 - 1.3, T.v);
      twoSided(g, h, 'GRAN CIRCO HERMANOS DEL SALADO', 15, 1.8, { bg: '#2f6db5', fg: '#ffd65a', sub: 'FUNCIONES 16:00 · 19:30' }, px, y + 6.2, pz, -f.tx, -f.tz, 0.1);
      for (const s of [-1, 1]) { const [qx, qz] = F(eu0 - 1.3, T.v + s * 6.8); b.addGeometry(PRIM.cyl6, M(qx, y + 3.5, qz, 0.3, 7, 0.3), '#5d6870'); }
    }
    // cartel grande hacia la Av. de las Américas
    {
      const bu = 36, bv = fv - 20, [px, pz] = F(bu, bv);
      for (const s of [-1, 1]) { const [qx, qz] = F(bu + s * 6, bv); b.addGeometry(PRIM.cyl6, M(qx, y + 4, qz, 0.4, 8, 0.4), '#5d6870'); }
      twoSided(g, h, '¡LLEGÓ EL CIRCO!', 14, 3.2, { bg: '#f2c230', fg: '#b02a22', sub: 'GRAN CIRCO HERMANOS DEL SALADO' }, px, y + 8.6, pz, f.nx, f.nz, 0.12);
    }

    // ---------- camiones y casas rodantes del circo ----------
    for (const t of S.trucks) {
      const ca = Math.cos(t.a), sa = Math.sin(t.a), at = (du, dv) => [t.u + du * ca - dv * sa, t.v + du * sa + dv * ca];
      if (t.kind === 'semi') {
        fb(...at(-1.5, 0), y + 1.1, t.L - 3, 3.0, t.W, t.col, t.a);
        fb(...at(-1.5, 0), y + 2.2, t.L - 2.9, 0.5, t.W + 0.04, '#f4f1e8', t.a);
        fb(...at(t.L / 2 - 1.3, 0), y + 0.5, 2.6, 2.6, t.W - 0.1, '#e8e8e8', t.a);
        fb(...at(t.L / 2 - 0.3, 0), y + 1.8, 0.6, 0.9, t.W - 0.4, '#2b3640', t.a);
        for (const du of [-t.L / 2 + 1.5, -t.L / 2 + 3, t.L / 2 - 1.3]) for (const s of [-1, 1]) fb(...at(du, s * (t.W / 2 - 0.15)), y, 1.0, 1.0, 0.35, '#1d1f22', t.a);
      } else {
        fb(...at(0, 0), y + 0.45, t.L, 2.4, t.W, t.col, t.a);
        fb(...at(0, 0), y + 1.4, t.L + 0.02, 0.3, t.W + 0.02, '#2f6db5', t.a);
        for (const du of [-2.2, 0.5, 2.6]) fb(...at(du, t.W / 2), y + 1.7, 1.1, 0.7, 0.05, '#7fb8d8', t.a);
        fb(...at(0.3, t.W / 2 + 1.2), y + 2.6, t.L * 0.6, 0.08, 2.4, '#d0342c', t.a);
        for (const s of [-1, 1]) fb(...at(s * 1.4, 0), y, 0.9, 0.9, t.W + 0.1, '#1d1f22', t.a);
      }
    }

    // ---------- kioscos de comida a lo largo del camino ----------
    const K = S.stalls, foods = [['CANGUIL', '#f2c230'], ['ALGODÓN DE AZÚCAR', '#e87aa8'], ['SALCHIPAPAS', '#d0342c'], ['HELADOS', '#7fc6e8'], ['JUGOS', '#5fae4f']];
    for (let i = 0; i < K.n; i++) {
      const v = K.v0 + i * 4.6, [food, col] = foods[i % foods.length];
      fb(K.u + 0.4, v, y, 2.6, 2.4, 3.8, '#f4f1e8');
      fb(K.u - 1.0, v, y, 0.5, 1.05, 3.6, col);
      for (let k = 0; k < 4; k++) fb(K.u - 1.5, v - 1.5 + k, y + 2.6, 1.6, 0.18, 1.0, k % 2 ? col : '#f4f1e8', 0);
      fb(K.u + 0.4, v, y + 2.4, 2.8, 0.2, 4.0, col);
      const [px, pz] = F(K.u - 1.32, v);
      g.add(h.put(h.sign(food, 3.4, 0.6, { bg: col, fg: '#1d1f22' }), px, y + 3.25, pz, -f.tx, -f.tz));
    }
    // mesas con sombrilla frente a los kioscos
    for (let i = 0; i < 3; i++) {
      const [x, z] = F(K.u - 8, K.v0 + 3 + i * 7);
      b.addGeometry(PRIM.cyl8, M(x, y + 0.38, z, 1.3, 0.08, 1.3), '#f4f4f0');
      b.addGeometry(PRIM.cyl6, M(x, y + 1.25, z, 0.1, 2.5, 0.1), '#6b7379');
      b.addGeometry(PRIM.cone8, M(x, y + 2.7, z, 3, 0.8, 3), i % 2 ? '#d0342c' : '#2f6db5');
    }

    // ---------- carros chocones ----------
    const Bm = S.bumper, BL = 22, BW = 14;
    fb(Bm.u, Bm.v, y, BL, 0.25, BW, '#4a4f55');
    for (const [du, dv, l, w2] of [[0, -BW / 2, BL, 0.4], [0, BW / 2, BL, 0.4], [-BL / 2, 0, 0.4, BW], [BL / 2, 0, 0.4, BW]]) fb(Bm.u + du, Bm.v + dv, y + 0.25, l, 0.5, w2, '#f2c230');
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) fb(Bm.u + su * (BL / 2 - 0.3), Bm.v + sv * (BW / 2 - 0.3), y, 0.35, 4.6, 0.35, '#5d6870');
    fb(Bm.u, Bm.v, y + 4.6, BL + 1, 0.3, BW + 1, '#f4f1e8');
    for (let k = 0; k < 8; k++) fb(Bm.u - BL / 2 + (k + 0.5) * (BL / 8), Bm.v, y + 4.9, BL / 8, 0.6, BW + 1.02, k % 2 ? '#d0342c' : '#2f6db5');
    for (let k = 0; k < 10; k++) fg(Bm.u - BL / 2 + 1 + k * ((BL - 2) / 9), Bm.v + BW / 2 + 0.52, y + 4.55, 0.25, 0.25, 0.1, k % 2 ? '#ffd65a' : '#7fd0ff');
    twoSided(g, h, 'CARROS CHOCONES', 9, 1.2, { bg: '#2f6db5', fg: '#ffd65a' }, ...F(Bm.u, Bm.v - BW / 2 - 0.55), y + 5.4, -f.nx, -f.nz, 0.05);
    {
      const grp = this.local(Bm.u, Bm.v, y + 0.25), cols = ['#d0342c', '#2f6db5', '#f2c230', '#5fae4f', '#e87aa8', '#f08a24'], cars = [];
      for (let i = 0; i < 6; i++) {
        const cb = new Builder();
        cb.addGeometry(PRIM.box, M(0, 0.3, 0, 2.1, 0.45, 1.4), cols[i]);
        cb.addGeometry(PRIM.box, M(0, 0.12, 0, 2.3, 0.22, 1.6), '#1d1f22');
        cb.addGeometry(PRIM.box, M(-0.35, 0.75, 0, 0.6, 0.5, 0.9), cols[i]);
        cb.addGeometry(PRIM.cyl6, M(-0.6, 2.2, 0, 0.06, 2.8, 0.06), '#8f979e');
        cb.addGeometry(PRIM.ico, M(0.15, 0.85, 0, 0.42, 0.5, 0.42), '#5a3d2b');
        const m = moving(this.mesh(cb)); grp.add(m); cars.push(m);
      }
      g.add(grp);
      anims.push((t) => {
        for (let i = 0; i < cars.length; i++) {
          const p = i * 1.7, w1 = 0.37 + i * 0.05, w2 = 0.53 - i * 0.04;
          const x = Math.sin(t * w1 + p) * (BL / 2 - 2.2), z = Math.sin(t * w2 + p * 1.3) * (BW / 2 - 1.8);
          const vx = Math.cos(t * w1 + p) * w1 * (BL / 2 - 2.2), vz = Math.cos(t * w2 + p * 1.3) * w2 * (BW / 2 - 1.8);
          cars[i].position.set(x, 0, z); cars[i].rotation.y = -Math.atan2(vz, vx);
        }
      });
    }

    // ---------- rueda moscovita ----------
    {
      const Wh = S.wheel, R = 13, hub = 15.5, grp = this.local(Wh.u, Wh.v, y), sb = new Builder();
      for (const s of [-1, 1]) {
        beam(sb, [-6, 0, s * 3.2], [0, hub, s * 2.1], 0.5, '#d9dcdf');
        beam(sb, [6, 0, s * 3.2], [0, hub, s * 2.1], 0.5, '#d9dcdf');
        sb.addGeometry(PRIM.box, M(0, 0.3, s * 3.2, 13, 0.6, 1.2), '#8f979e');
      }
      sb.addGeometry(PRIM.cyl8, M(0, hub, 0, 1.2, 4.6, 1.2, 0, Math.PI / 2), '#5d6870');
      sb.addGeometry(PRIM.box, M(0, 1.3, -7.2, 4, 2.6, 2.6), '#2f6db5');
      sb.addGeometry(PRIM.box, M(0, 2.65, -7.2, 4.4, 0.2, 3), '#d0342c');
      sb.addGeometry(PRIM.box, M(0, 0.4, 0, 6, 0.8, 4), '#8f979e');
      grp.add(this.mesh(sb));
      const wb = new Builder(), wg = new Builder(), N = 24;
      for (const s of [-1, 1]) for (let k = 0; k < N; k++) {
        const t0 = (k / N) * TAU, t1 = ((k + 1) / N) * TAU;
        beam(wb, [Math.cos(t0) * R, Math.sin(t0) * R, s * 1.8], [Math.cos(t1) * R, Math.sin(t1) * R, s * 1.8], 0.35, '#e8e8e8');
        if (k % 2 === 0) beam(wb, [0, 0, s * 1.0], [Math.cos(t0) * R, Math.sin(t0) * R, s * 1.8], 0.16, '#d9dcdf');
        const c0 = Math.cos(t0) * (R + 0.25), c1 = Math.sin(t0) * (R + 0.25);
        wg.addGeometry(PRIM.box, M(c0, c1, s * 1.9, 0.34, 0.34, 0.2), ['#ffd65a', '#ff6b4a', '#7fd0ff', '#9cff8a'][k % 4]);
      }
      for (let k = 0; k < 12; k++) { const t = (k / 12) * TAU; beam(wb, [Math.cos(t) * R, Math.sin(t) * R, -1.8], [Math.cos(t) * R, Math.sin(t) * R, 1.8], 0.2, '#d9dcdf'); }
      wb.addGeometry(PRIM.cyl12, M(0, 0, 0, 3, 2.4, 3, 0, Math.PI / 2), '#d0342c');
      const wheel = new THREE.Group(); wheel.position.set(0, hub, 0);
      wheel.add(moving(this.mesh(wb)), moving(new THREE.Mesh(wg.build(), glowMat)));
      moving(wheel); grp.add(wheel);
      const gond = [], gc = ['#d0342c', '#2f6db5', '#f2c230', '#5fae4f', '#e87aa8', '#f08a24'];
      for (let k = 0; k < 12; k++) {
        const cb = new Builder();
        cb.addGeometry(PRIM.box, M(0, -1.3, 0, 1.8, 1.0, 2.6), gc[k % gc.length]);
        cb.addGeometry(PRIM.box, M(0, -0.25, 0, 2.0, 0.15, 2.8), gc[(k + 2) % gc.length]);
        cb.addGeometry(PRIM.cyl6, M(0, -0.1, 0, 0.1, 0.4, 0.1), '#5d6870');
        const m = moving(this.mesh(cb)); grp.add(m); gond.push(m);
      }
      g.add(grp);
      g.add(h.put(h.sign('RUEDA MOSCOVITA', 6, 0.9, { bg: '#2f6db5', fg: '#ffd65a' }), ...((p) => [p[0], y + 3.3, p[1]])(F(Wh.u, Wh.v + 8.53)), f.nx, f.nz));
      anims.push((t) => {
        const a = t * 0.22;
        wheel.rotation.z = a;
        for (let k = 0; k < gond.length; k++) { const th = a + (k / 12) * TAU; gond[k].position.set(Math.cos(th) * R, hub + Math.sin(th) * R, 0); }
      });
    }

    // ---------- carrusel ----------
    {
      const Cr = S.carousel, grp = this.local(Cr.u, Cr.v, y), sb = new Builder(), mb = new Builder();
      sb.addGeometry(PRIM.cyl16, M(0, 0.25, 0, 16, 0.5, 16), '#8a6a4a');
      sb.addGeometry(PRIM.cyl8, M(0, 3.5, 0, 1.6, 7, 1.6), '#f2c230');
      grp.add(this.mesh(sb));
      mb.addGeometry(PRIM.cyl16, M(0, 0.55, 0, 15, 0.12, 15), '#e8d8b0');
      stripedCone(mb, 0, 0, 8.2, 5.2, 0, 8.4, 16, ['#d0342c', '#f4f1e8', '#2f6db5', '#f4f1e8']);
      stripedWall(mb, 0, 0, 8.2, 4.4, 5.2, 16, ['#f2c230', '#d0342c']);
      const hc = ['#f4f1e8', '#5a3d2b', '#1d1f22', '#c9a26a'];
      for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 8; k++) {
        const t = (k / 8) * TAU + ring * 0.39, r = ring ? 6 : 4.2, x = Math.cos(t) * r, z = Math.sin(t) * r, a = -t + Math.PI / 2 * 0 - Math.PI / 2;
        mb.addGeometry(PRIM.cyl6, M(x, 2.6, z, 0.09, 4.2, 0.09), '#e8c547');
        const hy = 1.4 + ((k + ring) % 2) * 0.45, ca = Math.cos(-a), sa = Math.sin(-a);
        mb.addGeometry(PRIM.box, M(x, hy, z, 1.5, 0.55, 0.45, a), hc[(k + ring) % 4]);
        mb.addGeometry(PRIM.box, M(x + ca * 0.75, hy + 0.45, z + sa * 0.75, 0.35, 0.8, 0.35, a), hc[(k + ring) % 4]);
        for (const e of [-0.55, 0.55]) mb.addGeometry(PRIM.box, M(x + ca * e, hy - 0.5, z + sa * e, 0.18, 0.7, 0.18, a), hc[(k + ring) % 4]);
      }
      const gb = new Builder();
      for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU; gb.addGeometry(PRIM.box, M(Math.cos(t) * 8.3, 4.8, Math.sin(t) * 8.3, 0.3, 0.3, 0.3), k % 2 ? '#ffd65a' : '#ff6b4a'); }
      const rot = new THREE.Group(); rot.add(moving(this.mesh(mb)), moving(new THREE.Mesh(gb.build(), glowMat))); moving(rot); grp.add(rot);
      g.add(grp);
      g.add(h.put(h.sign('CARRUSEL', 3.6, 0.8, { bg: '#d0342c' }), ...((p) => [p[0], y + 2.4, p[1]])(F(Cr.u, Cr.v + 9.2)), f.nx, f.nz));
      { const [px, pz] = F(Cr.u, Cr.v + 9.2); for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(px + f.tx * s * 1.9, y + 1.4, pz + f.tz * s * 1.9, 0.12, 2.8, 0.12), '#5d6870'); }
      anims.push((t) => { rot.rotation.y = t * 0.45; });
    }

    // ---------- sillas voladoras ----------
    {
      const Sw = S.swing, grp = this.local(Sw.u, Sw.v, y), sb = new Builder(), mb = new Builder();
      sb.addGeometry(PRIM.cyl8, M(0, 0.2, 0, 5, 0.4, 5), '#8f979e');
      sb.addGeometry(PRIM.cyl8, M(0, 6, 0, 1.1, 12, 1.1), '#2f6db5');
      grp.add(this.mesh(sb));
      stripedCone(mb, 0, 0, 3.8, 11.2, 0, 13.6, 12, ['#f2c230', '#d0342c']);
      mb.addGeometry(PRIM.cyl12, M(0, 11, 0, 7.8, 0.4, 7.8), '#d0342c');
      const sc = ['#d0342c', '#2f6db5', '#f2c230', '#5fae4f'];
      for (let k = 0; k < 12; k++) {
        const t = (k / 12) * TAU, top = [Math.cos(t) * 3.6, 11, Math.sin(t) * 3.6], seat = [Math.cos(t) * 7.6, 5.2, Math.sin(t) * 7.6];
        beam(mb, top, seat, 0.06, '#d9dcdf');
        mb.addGeometry(PRIM.box, M(seat[0], seat[1] - 0.2, seat[2], 0.8, 0.12, 0.8, -t), sc[k % 4]);
        mb.addGeometry(PRIM.box, M(seat[0] + Math.cos(t) * 0.35, seat[1] + 0.2, seat[2] + Math.sin(t) * 0.35, 0.1, 0.7, 0.8, -t), sc[k % 4]);
      }
      const gb = new Builder();
      for (let k = 0; k < 12; k++) { const t = (k / 12) * TAU + 0.26; gb.addGeometry(PRIM.box, M(Math.cos(t) * 3.9, 11.15, Math.sin(t) * 3.9, 0.3, 0.3, 0.3), k % 2 ? '#ffd65a' : '#7fd0ff'); }
      const rot = new THREE.Group(); rot.add(moving(this.mesh(mb)), moving(new THREE.Mesh(gb.build(), glowMat))); moving(rot); grp.add(rot);
      g.add(grp);
      // baranda redonda
      for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU; fb(Sw.u + Math.cos(t) * 11, Sw.v + Math.sin(t) * 11, y, 0.12, 1.1, 0.12, '#f2c230'); }
      anims.push((t) => { rot.rotation.y = -t * 0.9; });
    }

    // ---------- barco pirata ----------
    {
      const Sh = S.ship, piv = 10.5, grp = this.local(Sh.u, Sh.v, y), sb = new Builder(), mb = new Builder();
      for (const s of [-1, 1]) {
        beam(sb, [-5, 0, s * 3.2], [0, piv, s * 2.6], 0.45, '#5d6870');
        beam(sb, [5, 0, s * 3.2], [0, piv, s * 2.6], 0.45, '#5d6870');
      }
      sb.addGeometry(PRIM.cyl8, M(0, piv, 0, 0.6, 5.6, 0.6, 0, Math.PI / 2), '#5d6870');
      sb.addGeometry(PRIM.box, M(0, 0.25, 0, 18, 0.5, 6.5), '#8f979e');
      grp.add(this.mesh(sb));
      // casco (en coordenadas del pivote: cuelga a 8 m)
      const hy = -8;
      mb.addGeometry(PRIM.box, M(0, hy - 0.6, 0, 11, 1.6, 3.4), '#7a4a2a');
      for (const e of [-1, 1]) {
        mb.addGeometry(PRIM.box, M(e * 6.3, hy + 0.1, 0, 2.4, 2.2, 3.0, 0, 0, e * 0.35), '#7a4a2a');
        mb.addGeometry(PRIM.box, M(e * 7.6, hy + 1.3, 0, 1.0, 1.0, 1.6, 0, 0, e * 0.35), '#f2c230');
      }
      mb.addGeometry(PRIM.box, M(0, hy + 0.3, 0, 11.6, 0.3, 3.6), '#f2c230');
      for (let k = -4; k <= 4; k += 2) mb.addGeometry(PRIM.box, M(k, hy + 0.5, 0, 1.2, 0.2, 2.6), '#2f6db5');
      for (const s of [-1, 1]) { beam(mb, [-2.5, hy + 0.3, s * 1.2], [0, 0, s * 1.2], 0.28, '#d9dcdf'); beam(mb, [2.5, hy + 0.3, s * 1.2], [0, 0, s * 1.2], 0.28, '#d9dcdf'); }
      mb.addGeometry(PRIM.cyl6, M(0, hy + 3.4, 0, 0.25, 6, 0.25), '#6b5641');
      mb.addGeometry(PRIM.box, M(0, hy + 4.3, 0, 0.08, 2.6, 2.6), '#f4f1e8');
      mb.addGeometry(PRIM.box, M(0, hy + 4.3, 0, 0.1, 0.6, 2.62), '#d0342c');
      mb.addGeometry(PRIM.box, M(0.7, hy + 6.1, 0, 1.4, 0.7, 0.06), '#2f6db5');
      const swing = new THREE.Group(); swing.position.set(0, piv, 0); swing.add(moving(this.mesh(mb))); moving(swing); grp.add(swing);
      g.add(grp);
      g.add(h.put(h.sign('BARCO PIRATA', 4.4, 0.8, { bg: '#7a4a2a', fg: '#ffd65a' }), ...((p) => [p[0], y + 2.2, p[1]])(F(Sh.u, Sh.v + 3.6)), f.nx, f.nz));
      anims.push((t) => { swing.rotation.z = Math.sin(t * 0.8) * 0.75; });
    }

    // ---------- montaña rusa pequeña ----------
    {
      const Co = S.coaster, A = Co.A, B = Co.B, n = 40;
      const path = (s) => [Co.u + Math.cos(s) * A, Co.v + Math.sin(s) * B, 1.2 + 3.2 * (0.5 + 0.5 * Math.sin(2 * s + 0.6)) + 1.6 * (0.5 + 0.5 * Math.cos(s))];
      const pts = [];
      for (let k = 0; k < n; k++) pts.push(path((k / n) * TAU));
      for (let k = 0; k < n; k++) {
        const [u0, v0, h0] = pts[k], [u1, v1, h1] = pts[(k + 1) % n];
        const du = u1 - u0, dv = v1 - v0, L = Math.hypot(du, dv) || 1, ou = -dv / L * 0.6, ov = du / L * 0.6;
        for (const e of [-1, 1]) { const [xa, za] = F(u0 + ou * e, v0 + ov * e), [xb, zb] = F(u1 + ou * e, v1 + ov * e); beam(b, [xa, y + h0, za], [xb, y + h1, zb], 0.16, '#d0342c'); }
        const [xa, za] = F(u0, v0), [xb, zb] = F(u1, v1);
        beam(b, [xa, y + h0 - 0.25, za], [xb, y + h1 - 0.25, zb], 0.3, '#f2c230');
        if (k % 3 === 0) b.addGeometry(PRIM.box, M(xa, y + (h0 - 0.4) / 2, za, 0.3, h0 - 0.4, 0.3), '#2f6db5');
      }
      // estación con techo
      fb(Co.u, Co.v + B + 4.5, y, 10, 1.0, 4, '#8f979e');
      for (const s of [-1, 1]) fb(Co.u + s * 4.6, Co.v + B + 4.5, y + 1, 0.25, 2.8, 0.25, '#5d6870');
      fb(Co.u, Co.v + B + 4.5, y + 3.8, 10.6, 0.25, 4.6, '#2f6db5');
      twoSided(g, h, 'MONTAÑA RUSA', 6, 0.9, { bg: '#d0342c', fg: '#ffffff' }, ...F(Co.u, Co.v + B + 6.85), y + 4.6, f.nx, f.nz, 0.05);
      const train = [], tc = ['#2f6db5', '#f2c230', '#d0342c'];
      for (let k = 0; k < 3; k++) {
        const cb = new Builder();
        cb.addGeometry(PRIM.box, M(0, 0.45, 0, 1.9, 0.7, 1.3), tc[k]);
        cb.addGeometry(PRIM.box, M(0.7, 0.85, 0, 0.3, 0.4, 1.3), tc[k]);
        cb.addGeometry(PRIM.ico, M(-0.2, 1.05, -0.3, 0.4, 0.45, 0.4), '#5a3d2b');
        cb.addGeometry(PRIM.ico, M(-0.2, 1.05, 0.3, 0.4, 0.45, 0.4), '#c9a26a');
        const m = moving(this.mesh(cb)); g.add(m); train.push(m);
      }
      anims.push((t) => {
        for (let k = 0; k < train.length; k++) {
          const s = t * 0.55 - k * 0.12, [u0, v0, h0] = path(s), [u1, v1, h1] = path(s + 0.02);
          const [x0, z0] = F(u0, v0), [x1, z1] = F(u1, v1), dx = x1 - x0, dz = z1 - z0;
          train[k].position.set(x0, y + h0 - 0.1, z0);
          train[k].rotation.set(0, -Math.atan2(dz, dx), Math.atan2(h1 - h0, Math.hypot(dx, dz)), 'YXZ');
        }
      });
    }

    // ---------- el pulpo ----------
    {
      const Oc = S.octo, grp = this.local(Oc.u, Oc.v, y), sb = new Builder(), mb = new Builder();
      sb.addGeometry(PRIM.cyl8, M(0, 0.2, 0, 17, 0.4, 17), '#8f979e');
      sb.addGeometry(PRIM.cyl8, M(0, 2.2, 0, 2.4, 4.4, 2.4), '#7d2f8f');
      grp.add(this.mesh(sb));
      mb.addGeometry(PRIM.cyl8, M(0, 4.6, 0, 3, 1.2, 3), '#f2c230');
      mb.addGeometry(PRIM.cone8, M(0, 5.8, 0, 3, 1.4, 3), '#d0342c');
      const oc = ['#d0342c', '#2f6db5', '#f2c230', '#5fae4f', '#e87aa8', '#f08a24'];
      for (let k = 0; k < 6; k++) {
        const t = (k / 6) * TAU, ex = Math.cos(t) * 7, ez = Math.sin(t) * 7;
        beam(mb, [Math.cos(t) * 1.2, 4.6, Math.sin(t) * 1.2], [ex, 2.6, ez], 0.35, '#7d2f8f');
        beam(mb, [ex, 2.6, ez], [ex, 1.6, ez], 0.2, '#5d6870');
        mb.addGeometry(PRIM.cyl8, M(ex, 1.2, ez, 2.4, 0.9, 2.4), oc[k]);
        mb.addGeometry(PRIM.cyl8, M(ex, 1.75, ez, 2.5, 0.2, 2.5), '#f4f1e8');
      }
      const rot = new THREE.Group(); rot.position.y = 0; rot.add(moving(this.mesh(mb))); moving(rot); grp.add(rot);
      g.add(grp);
      g.add(h.put(h.sign('EL PULPO', 3.4, 0.8, { bg: '#7d2f8f', fg: '#ffd65a' }), ...((p) => [p[0], y + 2.2, p[1]])(F(Oc.u, Oc.v + 9.2)), f.nx, f.nz));
      { const [px, pz] = F(Oc.u, Oc.v + 9.2); for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(px + f.tx * s * 1.8, y + 1.3, pz + f.tz * s * 1.8, 0.12, 2.6, 0.12), '#5d6870'); }
      anims.push((t) => { rot.rotation.y = t * 0.7; rot.rotation.x = Math.sin(t * 0.9) * 0.12; rot.rotation.z = Math.cos(t * 0.7) * 0.1; });
    }

    // ---------- inflable para los niños ----------
    {
      const Ca = S.castle;
      fb(Ca.u, Ca.v, y, 8, 1.0, 8, '#2f6db5');
      fb(Ca.u, Ca.v, y + 1.0, 8, 0.3, 8, '#f2c230');
      for (const [du, dv, l, w2] of [[0, -3.7, 8, 0.6], [0, 3.7, 8, 0.6], [-3.7, 0, 0.6, 8], [3.7, 0, 0.6, 8]]) fb(Ca.u + du, Ca.v + dv, y + 1.0, l, 2.2, w2, du ? '#d0342c' : '#5fae4f');
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, z] = F(Ca.u + su * 3.7, Ca.v + sv * 3.7);
        b.addGeometry(PRIM.cyl8, M(x, y + 2.3, z, 1.5, 4.6, 1.5), '#f2c230');
        b.addGeometry(PRIM.cone8, M(x, y + 5.3, z, 1.8, 1.4, 1.8), '#d0342c');
      }
      fb(Ca.u, Ca.v + 4.8, y, 3, 0.5, 2.4, '#5fae4f');
      fb(Ca.u, Ca.v - 3.7, y + 3.2, 3.5, 1.6, 0.6, '#d0342c');
      const [x, z] = F(Ca.u - 1, Ca.v + 0.5);
      person(b, x, y + 1.3, z, f.a, 0.65, '#f2c230', '#2f6db5');
    }

    // ---------- gente paseando por la feria ----------
    const cloth = ['#d0342c', '#2f6db5', '#f4f1e8', '#5fae4f', '#f2c230', '#7d2f8f', '#1d1f22', '#e87aa8'];
    const spots = [[W.u - 1.5, 14], [W.u + 1.2, 22], [W.u - 0.5, 34], [W.u + 1.8, 47], [W.u - 1.2, 58], [W.u + 0.6, 70], [W.u - 2, 82], [K.u - 3, K.v0 + 2], [K.u - 3, K.v0 + 11],
      [S.carousel.u + 10, S.carousel.v - 2], [S.wheel.u + 6, S.wheel.v + 9], [S.swing.u + 12, S.swing.v - 3], [S.bumper.u, S.bumper.v + 9], [T.u - T.r - 6, T.v + 2], [T.u - T.r - 7, T.v - 3], [S.ship.u + 9, S.ship.v + 5]];
    for (const [i, [u, v]] of spots.entries()) {
      const [x, z] = F(u, v);
      person(b, x, y, z, f.a + i * 1.3, i % 5 === 0 ? 0.7 : 1, cloth[i % cloth.length], cloth[(i + 3) % cloth.length]);
    }

    g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    site.anim = (dt, time) => { for (const fn of anims) fn(time); };
    site.anim(0, 0);
    return g;
  }
}
