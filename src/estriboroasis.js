// El Parque Oasis de Estribor (arte original, formas simplificadas). Todo sale de la foto
// aérea que mandó Oswaldo, ajustada al mapa en pipeline/estribor-oasis.json (places.celeste.estribor.parque):
//  - el parque: el césped entre el parterre de los ficus y el malecón, los senderos, las jardineras redondas, la
//    glorieta de techo oscuro, los juegos para niños, las palmas reales, los olivos negros, los guayacanes (los más
//    florecidos de amarillo) y los ficus grandes del parterre de enfrente, con los carros parqueados en la calle.
// La casa de al lado está en casaestribor.js.
import * as THREE from 'three';
import { Builder, PRIM, M, addFlatPolygon } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, obx, bench, lamp, parkedCar } from './oeste.js';
import { face } from './celestemuros.js';

const TAU = Math.PI * 2;
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f'];
const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const pointIn = (x, z, f) => {
  let c = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

// ---------- los árboles ----------
// palma real: tronco gris claro, liso y alto, con la panza abajo, el capitel verde y las hojas largas
export function royalPalm(b, x, y, z, s = 1, r = Math.random) {
  const H = 13 * s;
  b.addGeometry(PRIM.cyl8, M(x, y + H * 0.2, z, 0.62 * s, H * 0.4, 0.62 * s), '#c3bdb0');
  b.addGeometry(PRIM.cyl8, M(x, y + H * 0.65, z, 0.46 * s, H * 0.7, 0.46 * s), '#cbc6ba');
  b.addGeometry(PRIM.cyl8, M(x, y + H + 1.2 * s, z, 0.5 * s, 2.4 * s, 0.5 * s), '#6f9a4a');
  const top = y + H + 2.4 * s, n = 10;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + r() * 0.3, t = k % 3 === 0 ? 0.25 : -0.35 - r() * 0.3;
    b.addGeometry(PRIM.box, M(x + Math.cos(a) * 2.0 * s, top + Math.sin(t) * 2 * s, z + Math.sin(a) * 2.0 * s, 4.4 * s, 0.12, 0.85 * s, -a, 0, t), k % 2 ? '#4f8a3a' : '#5d9842');
  }
}
// olivo negro: tronco corto y la copa en pisos planos, verde oscuro
export function olivoNegro(b, x, y, z, s = 1) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.3 * s, z, 0.4 * s, 2.6 * s, 0.4 * s), '#4a3d33');
  const tiers = [[2.6, 8.4, '#2f5a2c'], [3.5, 7.6, '#335f2e'], [4.4, 6.4, '#3a6a33'], [5.2, 4.6, '#3f7036']];
  for (const [h, w, c] of tiers) b.addGeometry(PRIM.ico, M(x, y + h * s, z, w * s, 0.55 * s, w * s, x * 0.37), c);
  b.addGeometry(PRIM.box, M(x, y + 3.3 * s, z, 0.16 * s, 1.6 * s, 3.2 * s, x), '#4a3d33');
}
// guayacán: tronco torcido gris y la copa redonda; florecido, toda amarilla y con la alfombra de flores abajo
export function guayacan(b, x, y, z, s = 1, flor = true) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.6 * s, z, 0.32 * s, 3.2 * s, 0.32 * s, 0, 0.08, 0.06), '#7d7468');
  const c1 = flor ? '#f2c81e' : '#5f8f3a', c2 = flor ? '#e6b512' : '#527f33';
  b.addGeometry(PRIM.ico, M(x, y + 4.6 * s, z, 5.4 * s, 3.4 * s, 5.4 * s, x), c1);
  b.addGeometry(PRIM.ico, M(x + 1.2 * s, y + 5.4 * s, z - 0.8 * s, 3.4 * s, 2.4 * s, 3.4 * s, z), c2);
  if (flor) b.addGeometry(PRIM.cyl16, M(x, y + 0.03, z, 6.5 * s, 0.03, 6.5 * s), '#e9c43a');
}
// ficus grande: tronco grueso y una copa ancha, muy tupida y oscura
export function ficusGrande(b, x, y, z, s = 1) {
  b.addGeometry(PRIM.cyl8, M(x, y + 1.5 * s, z, 1.0 * s, 3 * s, 1.0 * s), '#6e6457');
  b.addGeometry(PRIM.ico, M(x, y + 5.8 * s, z, 10.5 * s, 6.4 * s, 10.5 * s, x), '#2c5a2a');
  b.addGeometry(PRIM.ico, M(x + 1.5 * s, y + 7.4 * s, z + 1 * s, 7.4 * s, 4.6 * s, 7.4 * s, z), '#356b30');
}

// ---------- el Parque Oasis ----------
export function estParque(ce, Pq) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = ce.north.lowSpec, r = rng(2080);
  const H = (x, z) => heightAt(x, z);
  // los senderos (el de tierra que baja hacia el malecón, de color más oscuro)
  Pq.sen.forEach((f, si) => {
    const P = pairs(f), col = si === 1 ? '#b8a27f' : '#ddd3bf', wd = si === 1 ? 1.6 : 2.0;
    for (let i = 0; i + 1 < P.length; i++) {
      const [x1, z1] = P[i], [x2, z2] = P[i + 1], l = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      obx(b, mx, H(mx, mz) - 0.02, mz, l + wd * 0.6, 0.07, wd, a, col);
      // bancas y faroles a los lados
      const nx = -Math.sin(a), nz = Math.cos(a);
      for (let t = 4; t < l - 2; t += low ? 18 : 11) {
        const s = (i + Math.round(t)) % 2 ? 1 : -1, x = x1 + ((x2 - x1) * t) / l + nx * s * (wd / 2 + 0.8), z = z1 + ((z2 - z1) * t) / l + nz * s * (wd / 2 + 0.8);
        if (!pointIn(x, z, Pq.p)) continue;
        if ((i + si) % 2) bench(b, x, H(x, z), z, a); else lamp(b, gl, x, H(x, z), z, 4.2);
      }
    }
  });
  // las jardineras redondas con su bordillo
  for (const [x, z] of pairs(Pq.jard)) {
    const y = H(x, z);
    b.addGeometry(PRIM.cyl16, M(x, y + 0.2, z, 3.6, 0.4, 3.6), '#e3dccd');
    b.addGeometry(PRIM.cyl16, M(x, y + 0.25, z, 3.1, 0.42, 3.1), '#4f8a3a');
    b.addGeometry(PRIM.sphere, M(x, y + 0.9, z, 1.6, 1.1, 1.6), '#3e7a35');
  }
  // la glorieta: losa, columnas, techo oscuro a cuatro aguas y las mesas de adentro
  {
    const [cx, cz, ga, L, D] = Pq.glo, ca = Math.cos(ga), sa = Math.sin(ga), y = H(cx, cz);
    const P = (u, v, yy) => [cx + u * ca - v * sa, yy, cz + u * sa + v * ca], X = (u, v) => cx + u * ca - v * sa, Z = (u, v) => cz + u * sa + v * ca;
    obx(b, cx, y - 0.1, cz, L + 1, 0.3, D + 1, ga, '#d4cbb8');
    for (const u of [-L / 2 + 0.5, 0, L / 2 - 0.5]) for (const v of [-D / 2 + 0.5, D / 2 - 0.5]) obx(b, X(u, v), y + 0.2, Z(u, v), 0.45, 3.2, 0.45, ga, '#efe9dc');
    obx(b, cx, y + 3.4, cz, L + 0.4, 0.35, D + 0.4, ga, '#6d5a47');
    const ye = y + 3.75, rise = 2.2, e = 1.0, u0 = -L / 2 - e, u1 = L / 2 + e, v0 = -D / 2 - e, v1 = D / 2 + e, d = (v1 - v0) / 2;
    face(b, [P(u0, v0, ye), P(u1, v0, ye), P(u1 - d, 0, ye + rise), P(u0 + d, 0, ye + rise)], '#4a4d50');
    face(b, [P(u0, v1, ye), P(u1, v1, ye), P(u1 - d, 0, ye + rise), P(u0 + d, 0, ye + rise)], '#4a4d50');
    face(b, [P(u0, v0, ye), P(u0, v1, ye), P(u0 + d, 0, ye + rise)], '#55585b');
    face(b, [P(u1, v0, ye), P(u1, v1, ye), P(u1 - d, 0, ye + rise)], '#55585b');
    for (const u of [-3.5, 0, 3.5]) {
      obx(b, X(u, 0), y + 0.8, Z(u, 0), 2.2, 0.08, 1.0, ga, '#8a6a4a');
      obx(b, X(u, 0), y + 0.2, Z(u, 0), 0.2, 0.6, 0.2, ga, '#5a5d60');
      for (const v of [-1, 1]) obx(b, X(u, v), y + 0.2, Z(u, v), 2.2, 0.28, 0.35, ga, '#8a6a4a');
    }
    gl.addGeometry(PRIM.sphere, M(cx, y + 3.2, cz, 0.4, 0.4, 0.4), '#fff1c8');
  }
  // los juegos para niños: piso de caucho, la torre con su resbaladera, los columpios y el sube y baja
  {
    const [jx, jz] = Pq.juegos, y = H(jx, jz);
    b.addGeometry(PRIM.cyl16, M(jx, y + 0.03, jz, 13, 0.06, 11), '#b5553a');
    obx(b, jx - 2, y, jz, 1.8, 1.6, 1.8, 0, '#2f74b5');
    obx(b, jx - 2, y + 1.6, jz, 2.0, 0.12, 2.0, 0, '#f2c230');
    b.addGeometry(PRIM.cone4, M(jx - 2, y + 3.3, jz, 2.6, 1.2, 2.6, Math.PI / 4), '#d0342c');
    for (const dx of [-0.85, 0.85]) for (const dz of [-0.85, 0.85]) obx(b, jx - 2 + dx, y + 1.6, jz + dz, 0.12, 1.2, 0.12, 0, '#2f74b5');
    b.addGeometry(PRIM.box, M(jx - 2, y + 0.85, jz + 2.4, 0.8, 0.08, 3.2, 0, -0.5), '#f2c230');
    // columpios
    for (const dz of [-1.4, 1.4]) { b.addGeometry(PRIM.box, M(jx + 2.4, y + 1.2, jz + dz, 0.1, 2.6, 0.1, 0, 0, 0.25), '#c9302c'); b.addGeometry(PRIM.box, M(jx + 3.6, y + 1.2, jz + dz, 0.1, 2.6, 0.1, 0, 0, -0.25), '#c9302c'); }
    obx(b, jx + 3, y + 2.4, jz, 0.12, 0.12, 3.2, 0, '#c9302c');
    for (const dz of [-0.6, 0.6]) { obx(b, jx + 3, y + 0.55, jz + dz, 0.5, 0.06, 0.3, 0, '#222'); obx(b, jx + 3, y + 0.6, jz + dz, 0.03, 1.8, 0.03, 0, '#777'); }
    obx(b, jx + 0.5, y + 0.3, jz - 3.2, 3.4, 0.1, 0.3, 0, '#3f9a4a');
    obx(b, jx + 0.5, y, jz - 3.2, 0.3, 0.35, 0.3, 0, '#f2c230');
  }
  // los árboles: palmas reales, olivos negros, guayacanes y los ficus del parterre
  for (const [x, z] of pairs(Pq.palmas)) royalPalm(b, x, H(x, z), z, 0.9 + r() * 0.3, r);
  for (const [x, z] of pairs(Pq.olivos)) olivoNegro(b, x, H(x, z), z, 0.85 + r() * 0.3);
  for (let i = 0; i + 2 < Pq.guay.length; i += 3) { const x = Pq.guay[i], z = Pq.guay[i + 1]; guayacan(b, x, H(x, z), z, 0.85 + r() * 0.3, !!Pq.guay[i + 2]); }
  // el parterre de enfrente: césped de bordillo a bordillo (tapa la acera de la isla) y los ficus encima, con su sombra de hojas
  if (Pq.parterre) addFlatPolygon(b, Pq.parterre, 0.19, '#5e9a43', H);
  for (const [x, z] of pairs(Pq.ficus)) {
    b.addGeometry(PRIM.cyl16, M(x, H(x, z) + 0.2, z, 3.4, 0.02, 3.4), '#4c8236');
    ficusGrande(b, x, H(x, z) + 0.19, z, 0.8 + r() * 0.2);
  }
  // los carros parqueados en la calle del lado del parque (en paralelo)
  {
    const P = pairs(Pq.parq), [ax, az] = P[0], [bx, bz] = P[P.length - 1], a = Math.atan2(bz - az, bx - ax);
    P.forEach(([x, z], i) => { if (i === 1 || (low && i % 2)) return; parkedCar(b, x, H(x, z), z, a, CARS[i % CARS.length]); });
  }
  // el letrero del parque, mirando hacia la calle
  {
    const P = pairs(Pq.sen[1]), [x, z] = P[0], [x2, z2] = P[1], l = Math.hypot(x - x2, z - z2), nx = (x - x2) / l, nz = (z - z2) / l;
    const sx = x - nz * 3.2, sz = z + nx * 3.2, sy = H(sx, sz), a = Math.atan2(nz, nx) + Math.PI / 2;
    obx(b, sx, sy, sz, 4.6, 1.1, 0.5, a, '#e8e3d8');
    g.add(ce.h.put(ce.h.sign('PARQUE OASIS', 4.2, 0.8, { bg: '#2f6b45', fg: '#ffffff', sub: 'ESTRIBOR' }), sx + nx * 0.27, sy + 0.6, sz + nz * 0.27, nx, nz));
  }
  if (b.idx.length) g.add(ce.mesh(b));
  if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
  return g;
}

// ---------- la casa junto al Parque Oasis ----------
// Rehecha según las siete imágenes que mandó Oswaldo (fachada frontal, esquina, lateral, ingreso, las dos de atrás y la
// toma nocturna), sin carros en el garaje. Las superficies llevan texturas dibujadas aquí mismo (piedra laja, lamas de
// madera, cobogó de greca, adoquín con juntas de césped, microcemento y vidrio con reflejo de árboles) y las plantas son
// hojas con su forma recortada. De noche no hay luces reales: cada vértice guarda cuánta luz le llega de los focos de la
// lista (bañadores al pie de las aletas, apliques de la piedra, focos de los aleros, estacas del jardín y la tira bajo el
// zócalo) y brilla con su propio color teñido de ámbar, como en la toma nocturna.
