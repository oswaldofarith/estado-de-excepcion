// Sauces 9 con más detalle (arte propio, formas simplificadas), a partir del croquis de manzanas de Sauces 9 y de
// OpenStreetMap (data/places.json → sauces9, que arma pipeline/sauces9.mjs):
// - el patio delantero de cada casa adosada: piso de cemento, muro bajo con reja encima y su puerta, hacia la
//   peatonal o la calle (los frentes vienen en cada chunk, d.s9);
// - postes de luz bajos a lo largo de las peatonales;
// - los parqueaderos ("P" y "R" del croquis) con sus puestos pintados y carros estacionados;
// - la explanada entre el parque y el mercado, con piso de cemento, bancas y postes;
// - el parque del mercado, con juegos para niños y bancas;
// - la antena de telecomunicaciones que marca el croquis;
// - la casa esquinera de la manzana R7, villa 1, como en la foto (src/casar7.js).
// Los parqueaderos y las peatonales se decoran por chunk (world.chunkHooks); la antena, el parque y la explanada se
// arman al acercarse, como los demás lugares de north.js.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { parkStall } from './parked.js';
import { casaR7 } from './casar7.js';

const FOOT = new Set(['footway', 'pedestrian', 'path']);
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a', '#e8c547', '#b8b8b2'];
const WALLS = ['#e9e2d3', '#d8d2c4', '#f0e8d6', '#cfd6d2', '#e6d6c3'];
const REJA = ['#2f3439', '#3b4a3f', '#5a2e2a', '#2c3b52', '#e8e4da'];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
function pointIn(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  }
  return c;
}
const cen = (p) => { let x = 0, z = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / n, z / n]; };
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a) / 2; };
// caja orientada: centro (x, z), largo L en la dirección (ux, uz), alto H desde y, ancho W
const PATIO = new THREE.Color('#cbc5b8');
const obox = (b, x, y, z, L, H, W, ux, uz, col) => b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -Math.atan2(uz, ux)), col);

export class Sauces9 {
  constructor(north, h) {
    const S = north.places && north.places.sauces9;
    if (!S) return;
    this.north = north; this.h = h; this.S = S;
    const w = north.world, lm = north.lm;
    this.world = w;
    // el recuadro del sector, para descartar rápido los chunks de afuera
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < S.ring.length; i += 2) { x0 = Math.min(x0, S.ring[i]); x1 = Math.max(x1, S.ring[i]); z0 = Math.min(z0, S.ring[i + 1]); z1 = Math.max(z1, S.ring[i + 1]); }
    this.box = { x0, z0, x1, z1 };
    this.explC = S.explC;
    w.chunkHooks.push((d, group, box) => this.chunk(d, group, box));

    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // la casa esquinera de la manzana R7, villa 1 (la de la foto de Oswaldo), cerca de la UPC: src/casar7.js
    casaR7(north, h);
    // la antena del croquis
    if (S.ant) {
      const [ax, az] = S.ant;
      w.exclusions.push({ x: ax, z: az, r: 5 });
      if (w.treeClear) w.treeClear.push({ x: ax, z: az, r: 6 });
      const base = []; for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; base.push(ax + Math.cos(a) * 3.2, az + Math.sin(a) * 3.2); }
      north.solid(h.ccw(base));
      north.site('antena-sauces9', ax, az, 70, () => this.antenna(ax, az));
    }
    // el parque del mercado y la explanada
    if (S.park && S.parkC) {
      const [px, pz] = S.parkC;
      info('parquesauces9', 'Parque del Mercado de Sauces 9', 'Juegos para niños, bancas y la explanada, entre las peatonales y el mercado.', px, pz, 45, { short: 'Parque Sauces 9' });
      north.site('parque-sauces9', px, pz, 80, () => this.park(S.park));
    }
    if (S.expl && S.explC) {
      const [ex, ez] = S.explC;
      north.site('explanada-sauces9', ex, ez, 80, () => this.explanada(S.expl));
      // ?en=parquesauces9 y ?en=mercadosauces9: en la explanada, al lado de cada uno
      // (main.js suma 25 m en x y en z a cada punto de lm.pos)
      const toward = (c, t) => [ex + (c[0] - ex) * t - 25, ez + (c[1] - ez) * t - 25];
      if (S.parkC) lm.pos.parquesauces9 = toward(S.parkC, 0.3);
      // hacia el mercado, sin salir de la explanada
      let tm = 0.3;
      while (S.marketC && tm > 0 && !pointIn(...toward(S.marketC, tm).map((v) => v + 25), S.expl)) tm -= 0.05;
      lm.pos.mercadosauces9 = S.marketC ? toward(S.marketC, Math.max(0, tm)) : [ex - 25, ez - 25];
      lm.pos.explanadasauces9 = [ex - 25, ez - 25];
    }
  }

  inside(x, z) { return pointIn(x, z, this.S.ring); }

  // ---------- por chunk: patios con reja, postes de las peatonales y parqueaderos ----------
  chunk(d, group, box) {
    if (!box.flat) return;
    const B = this.box;
    if (box.x1 < B.x0 || box.x0 > B.x1 || box.z1 < B.z0 || box.z0 > B.z1) return;
    const flat = box.flat, bulbs = box.bulbs, hfn = box.hfn, free = box.isFree || (() => true);
    const Y = (x, z) => (hfn ? hfn(x, z) : 0);
    const q = this.world.facadeQ ?? 1;
    const R = rng(hash(box.key || `${box.x0}_${box.z0}`));
    // patios delanteros
    const s9 = d.s9 || [];
    for (let i = 0; i + 4 < s9.length; i += 5) {
      const ax = s9[i], az = s9[i + 1], bx = s9[i + 2], bz = s9[i + 3], pd = s9[i + 4];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 2) continue;
      const ux = dx / L, uz = dz / L, nx = -uz, nz = ux; // n: hacia la casa
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (!free(mx + nx * pd, mz + nz * pd)) continue;
      const y = Y(mx, mz), wall = WALLS[Math.floor(R() * WALLS.length)], reja = REJA[Math.floor(R() * REJA.length)];
      // piso de cemento del patio: un solo cuadro mirando arriba
      {
        const yy = y + 0.1, c = PATIO, q0 = [ax, az], q1 = [bx, bz], q2 = [bx + nx * pd, bz + nz * pd], q3 = [ax + nx * pd, az + nz * pd];
        const v = [q0, q1, q2, q3].map(([x, z]) => flat.vert(x, yy, z, 0, 1, 0, c));
        // (a→b con la casa a la izquierda: vistos desde arriba, q0 q1 q2 q3 van en contra del reloj en x, z)
        if (ux * nz - uz * nx > 0) flat.quad(v[0], v[3], v[2], v[1]); else flat.quad(v[0], v[1], v[2], v[3]);
      }
      // muro bajo del frente, con el hueco de la puerta, y la reja encima (pasamanos y parantes)
      const gate = 1.1, gc = L / 2 + (R() - 0.5) * (L - 3);
      for (const [s0, s1] of [[0, gc - gate / 2], [gc + gate / 2, L]]) {
        if (s1 - s0 < 0.2) continue;
        const sm = (s0 + s1) / 2, px = ax + ux * sm, pz = az + uz * sm;
        obox(flat, px, y, pz, s1 - s0, 0.7, 0.2, ux, uz, wall);
        if (q < 1) continue;
        obox(flat, px, y + 1.9, pz, s1 - s0, 0.08, 0.08, ux, uz, reja);
        const n = Math.max(1, Math.round((s1 - s0) / 1.4));
        for (let k = 0; k <= n; k++) { const t = s0 + ((s1 - s0) * k) / n; flat.addGeometry(PRIM.box, M(ax + ux * t, y + 1.3, az + uz * t, 0.07, 1.2, 0.07), reja); }
      }
      // la puerta de la reja
      obox(flat, ax + ux * gc, y + 0.05, az + uz * gc, gate, 1.9, 0.06, ux, uz, reja);
      // el muro que separa del vecino
      obox(flat, bx - ux * 0.08 + nx * pd / 2, y, bz - uz * 0.08 + nz * pd / 2, 0.15, 1.1, pd, ux, uz, wall);
    }
    // postes bajos a lo largo de las peatonales
    let acc = 0;
    for (const r of d.roads || []) {
      if (!FOOT.has(r.t)) continue;
      const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const sx = p[i], sz = p[i + 1], ex = p[i + 2], ez = p[i + 3], l = Math.hypot(ex - sx, ez - sz);
        if (l < 0.5 || !this.inside(sx, sz)) continue;
        const ux = (ex - sx) / l, uz = (ez - sz) / l;
        for (let s = (24 - acc % 24) % 24; s < l; s += 24) {
          const sd = (Math.floor((acc + s) / 24) % 2) ? 1 : -1, o = r.w / 2 + 0.15;
          const x = sx + ux * s - uz * o * sd, z = sz + uz * s + ux * o * sd;
          if (!free(x, z)) continue;
          const y = Y(x, z), H = 4.6;
          flat.addGeometry(PRIM.cyl6, M(x, y + H / 2, z, 0.14, H, 0.14), '#5e6670');
          flat.addGeometry(PRIM.box, M(x + uz * 0.4 * sd, y + H, z - ux * 0.4 * sd, 0.9, 0.1, 0.12, -Math.atan2(-ux, uz)), '#5e6670');
          if (bulbs) bulbs.addGeometry(PRIM.box, M(x + uz * 0.8 * sd, y + H - 0.12, z - ux * 0.8 * sd, 0.42, 0.14, 0.42), '#fff2c8');
        }
        acc += l;
      }
    }
    // parqueaderos: puestos pintados y carros
    for (const a of d.areas || []) {
      if (a.k !== 'parking' || !a.m) continue;
      const [cx, cz] = cen(a.p);
      if (!this.inside(cx, cz)) continue;
      if (this.explC && Math.hypot(cx - this.explC[0], cz - this.explC[1]) < 2) continue; // la explanada no es parqueadero
      const ar = area(a.p);
      if (ar < 60 || ar > 8000) continue;
      this.parking(a.p, flat, Y, R, free);
    }
  }

  // puestos a lo largo del lado más largo del parqueadero: filas de 5 m con pasillo de 6 m entre cada par
  parking(p, b, Y, R, free) {
    let best = 0, ux = 1, uz = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const l = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]);
      if (l > best) { best = l; ux = (p[i] - p[j]) / l; uz = (p[i + 1] - p[j + 1]) / l; }
    }
    const vx = -uz, vz = ux;
    const [cx, cz] = cen(p);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const dx = p[i] - cx, dz = p[i + 1] - cz, u = dx * ux + dz * uz, v = dx * vx + dz * vz;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const P = (u, v) => [cx + ux * u + vx * v, cz + uz * u + vz * v];
    const inn = (u, v) => { const [x, z] = P(u, v); return pointIn(x, z, p); };
    const SW = 2.6, SD = 5;
    // filas: [inicio de la fila, hacia dónde apunta el carro]
    const rows = [];
    for (let v = v0 + 0.6; v + SD <= v1 - 0.4; ) {
      rows.push([v, 1]);
      if (v + SD + 6 + SD <= v1 - 0.4) { rows.push([v + SD + 6, -1]); v += SD * 2 + 6 + 0.6; } else break;
    }
    let cars = 0;
    for (const [rv, dir] of rows) {
      for (let u = u0 + 1; u + SW <= u1 - 1; u += SW) {
        const um = u + SW / 2, vm = rv + SD / 2;
        if (!inn(u + 0.2, rv + 0.2) || !inn(u + SW - 0.2, rv + 0.2) || !inn(u + 0.2, rv + SD - 0.2) || !inn(u + SW - 0.2, rv + SD - 0.2)) continue;
        const [x, z] = P(um, vm);
        const y = Y(x, z);
        // líneas blancas a los lados del puesto
        for (const s of [u, u + SW]) { const [lx, lz] = P(s, vm); b.addGeometry(PRIM.box, M(lx, y + 0.07, lz, 0.12, 0.02, SD, -Math.atan2(vz, vx) + Math.PI / 2), '#f2f0ea'); }
        if (R() < 0.55 && free(x, z) && cars < 80) {
          R(); // (antes, el color del carro de mentira: se deja para que los demás puestos no cambien)
          // un carro de verdad, que se puede tomar y manejar (parked.js)
          parkStall(b, x, y, z, Math.atan2(vz * dir, vx * dir));
          cars++;
        }
      }
    }
  }

  // ---------- la antena: torre de celosía roja y blanca con su luz arriba ----------
  antenna(x, z) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(x, z), H = 34, base = 2.6, top = 0.5, seg = 8;
    const at = (t) => base + (top - base) * t;
    for (let k = 0; k < seg; k++) {
      const t0 = k / seg, t1 = (k + 1) / seg, y0 = y + H * t0, y1 = y + H * t1;
      const col = k % 2 ? '#f3f1ea' : '#c8322b';
      const r0 = at(t0), r1 = at(t1);
      for (let c = 0; c < 4; c++) {
        const a = (c / 4) * Math.PI * 2 + Math.PI / 4;
        const ax = Math.cos(a), az = Math.sin(a);
        // patas (un tramo por segmento, un poco inclinadas)
        b.addGeometry(PRIM.box, M(x + ax * (r0 + r1) / 2, (y0 + y1) / 2, z + az * (r0 + r1) / 2, 0.16, H / seg, 0.16), col);
        // travesaños del anillo
        const bx = Math.cos(a + Math.PI / 2), bz = Math.sin(a + Math.PI / 2);
        const ex = (ax + bx) / 2, ez = (az + bz) / 2;
        const len = r1 * Math.SQRT2;
        b.addGeometry(PRIM.box, M(x + ex * r1, y1, z + ez * r1, len, 0.08, 0.08, -Math.atan2(bz - az, bx - ax)), col);
        // diagonal
        const dl = Math.hypot(len, H / seg);
        b.addGeometry(PRIM.box, M(x + ex * (r0 + r1) / 2, (y0 + y1) / 2, z + ez * (r0 + r1) / 2, dl, 0.06, 0.06, -Math.atan2(bz - az, bx - ax), 0, Math.atan2(H / seg, len)), col);
      }
    }
    // antenas de panel y platos
    for (let c = 0; c < 3; c++) {
      const a = (c / 3) * Math.PI * 2;
      b.addGeometry(PRIM.box, M(x + Math.cos(a) * 0.9, y + H - 1.6, z + Math.sin(a) * 0.9, 0.3, 2.2, 0.5, -a), '#e9e9e4');
    }
    b.addGeometry(PRIM.cyl6, M(x + 1.1, y + H * 0.7, z, 1.2, 0.2, 1.2, 0, 0, Math.PI / 2), '#dcdcd6');
    b.addGeometry(PRIM.cyl6, M(x, y + H + 1.5, z, 0.12, 3, 0.12), '#c8322b');
    gl.addGeometry(PRIM.sphere, M(x, y + H + 3.1, z, 0.45, 0.45, 0.45), '#ff3b2f');
    // caseta y cerramiento
    b.addGeometry(PRIM.box, M(x + 3.6, y + 1.3, z + 0.8, 2.4, 2.6, 2, 0.4), '#d9d4c8');
    const fr = 5.2;
    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2;
      const fx = x + Math.cos(a) * fr * 0.7071, fz = z + Math.sin(a) * fr * 0.7071;
      b.addGeometry(PRIM.box, M(fx, y + 1.1, fz, 0.05, 2.2, fr * 1.414, -a), '#8a9198');
    }
    b.addGeometry(PRIM.box, M(x, y + 0.06, z, 7.2, 0.12, 7.2), '#b9b4a8');
    g.add(this.north.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- el parque: juegos, bancas y postes ----------
  park(ring) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const [cx, cz] = cen(ring), R = rng(54493);
    const w = this.world;
    const clear = (x, z, r) => pointIn(x, z, ring) && !(w.blocked && w.blocked(x, z, r));
    // los juegos: columpios, resbaladera y sube y baja, cerca del centro
    const y = heightAt(cx, cz);
    const sw = (x, z) => {
      for (const s of [-1, 1]) for (const t of [-1, 1]) b.addGeometry(PRIM.box, M(x + s * 2, y + 1.2, z + t * 0.6, 0.12, 2.6, 0.12, 0, t * 0.2), '#d8452b');
      b.addGeometry(PRIM.box, M(x, y + 2.45, z, 4.3, 0.14, 0.14), '#d8452b');
      for (const s of [-1, 1]) { b.addGeometry(PRIM.box, M(x + s * 0.8, y + 1.5, z, 0.03, 1.9, 0.03), '#555'); b.addGeometry(PRIM.box, M(x + s * 0.8, y + 0.55, z, 0.6, 0.06, 0.3), '#2f6db5'); }
    };
    const slide = (x, z) => {
      b.addGeometry(PRIM.box, M(x - 1.4, y + 1, z, 1.2, 2, 1.2), '#f2c230');
      b.addGeometry(PRIM.box, M(x + 0.5, y + 1, z, 3.2, 0.12, 0.8, 0, 0, -0.55), '#2f9e5a');
      for (let k = 0; k < 4; k++) b.addGeometry(PRIM.box, M(x - 2.2, y + 0.4 + k * 0.45, z, 0.4, 0.06, 0.8), '#555');
    };
    const seesaw = (x, z) => { b.addGeometry(PRIM.box, M(x, y + 0.3, z, 0.3, 0.6, 0.3), '#555'); b.addGeometry(PRIM.box, M(x, y + 0.62, z, 3.6, 0.08, 0.3, 0, 0, 0.12), '#2f6db5'); };
    if (clear(cx, cz, 3)) sw(cx, cz);
    if (clear(cx + 6, cz + 2, 2)) slide(cx + 6, cz + 2);
    if (clear(cx - 6, cz - 2, 2)) seesaw(cx - 6, cz - 2);
    // arena bajo los juegos
    b.addGeometry(PRIM.box, M(cx, y + 0.05, cz, 16, 0.06, 9), '#d9c79b');
    // bancas y postes por el borde, mirando al centro
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length, ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1], l = Math.hypot(bx - ax, bz - az);
      for (let s = 6; s < l - 4; s += 14) {
        const t = s / l, x0 = ax + (bx - ax) * t, z0 = az + (bz - az) * t;
        const ix = cx - x0, iz = cz - z0, il = Math.hypot(ix, iz) || 1;
        const x = x0 + (ix / il) * 3, z = z0 + (iz / il) * 3;
        if (!clear(x, z, 1)) continue;
        const yy = heightAt(x, z), a = Math.atan2(iz, ix);
        if (R() < 0.6) {
          b.addGeometry(PRIM.box, M(x, yy + 0.42, z, 0.5, 0.08, 1.8, -a), '#8a6a4a');
          b.addGeometry(PRIM.box, M(x, yy + 0.2, z, 0.4, 0.4, 1.6, -a), '#9a9ea2');
        } else {
          b.addGeometry(PRIM.cyl6, M(x, yy + 2.2, z, 0.14, 4.4, 0.14), '#2f3438');
          gl.addGeometry(PRIM.sphere, M(x, yy + 4.6, z, 0.5, 0.5, 0.5), '#fff1c8');
        }
      }
    }
    g.add(this.north.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- la explanada: piso de cemento con juntas, bancas y postes ----------
  explanada(ring) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const [cx, cz] = cen(ring), y = heightAt(cx, cz);
    // el piso: abanico desde el centro (la explanada es casi un rectángulo), con la cara hacia arriba
    const col = new THREE.Color('#d4cec2'), c0 = b.vert(cx, y + 0.07, cz, 0, 1, 0, col);
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      const a = b.vert(ring[i], y + 0.07, ring[i + 1], 0, 1, 0, col), d = b.vert(ring[j], y + 0.07, ring[j + 1], 0, 1, 0, col);
      // normal (a-c)×(d-c): su y es (az-cz)(dx-cx) - (ax-cx)(dz-cz); hacia arriba si es positiva
      const ny = (ring[i + 1] - cz) * (ring[j] - cx) - (ring[i] - cx) * (ring[j + 1] - cz);
      if (ny > 0) b.tri(c0, a, d); else b.tri(c0, d, a);
    }
    // juntas del piso cada 4 m (líneas oscuras, en la dirección del lado más largo)
    let best = 0, ux = 1, uz = 0;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const l = Math.hypot(ring[i] - ring[j], ring[i + 1] - ring[j + 1]);
      if (l > best) { best = l; ux = (ring[i] - ring[j]) / l; uz = (ring[i + 1] - ring[j + 1]) / l; }
    }
    const vx = -uz, vz = ux;
    for (let k = -30; k <= 30; k++) for (const [ax, az, bx, bz] of [[ux, uz, vx, vz], [vx, vz, ux, uz]]) {
      // una línea larga partida en tramos de 4 m que quedan dentro
      for (let s = -60; s < 60; s += 4) {
        const x = cx + ax * k * 4 + bx * (s + 2), z = cz + az * k * 4 + bz * (s + 2);
        if (!pointIn(x, z, ring) || !pointIn(x + bx * 2, z + bz * 2, ring) || !pointIn(x - bx * 2, z - bz * 2, ring)) continue;
        b.addGeometry(PRIM.box, M(x, y + 0.085, z, 4, 0.01, 0.06, -Math.atan2(bz, bx)), '#b2ab9e');
      }
    }
    // postes y bancas a lo largo del borde
    let n = 0;
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length, ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1], l = Math.hypot(bx - ax, bz - az);
      for (let s = 5; s < l - 3; s += 12) {
        const t = s / l, x0 = ax + (bx - ax) * t, z0 = az + (bz - az) * t;
        const ix = cx - x0, iz = cz - z0, il = Math.hypot(ix, iz) || 1;
        const x = x0 + (ix / il) * 1.5, z = z0 + (iz / il) * 1.5;
        if (!pointIn(x, z, ring)) continue;
        const a = Math.atan2(iz, ix);
        if (n++ % 2) {
          b.addGeometry(PRIM.cyl6, M(x, y + 3, z, 0.16, 6, 0.16), '#4c535a');
          gl.addGeometry(PRIM.box, M(x, y + 6.05, z, 0.6, 0.18, 0.6), '#fff1c8');
        } else {
          b.addGeometry(PRIM.box, M(x, y + 0.42, z, 0.5, 0.08, 1.8, -a), '#8a6a4a');
          b.addGeometry(PRIM.box, M(x, y + 0.2, z, 0.4, 0.4, 1.6, -a), '#9a9ea2');
        }
      }
    }
    g.add(this.north.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
}
