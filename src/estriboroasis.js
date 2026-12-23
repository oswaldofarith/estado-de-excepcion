// El Parque Oasis de Estribor y la casa de al lado (arte original, formas simplificadas). Todo sale de la foto
// aérea que mandó Oswaldo, ajustada al mapa en pipeline/estribor-oasis.json (places.celeste.estribor.parque y .casa):
//  - el parque: el césped entre el parterre de los ficus y el malecón, los senderos, las jardineras redondas, la
//    glorieta de techo oscuro, los juegos para niños, las palmas reales, los olivos negros, los guayacanes (los más
//    florecidos de amarillo) y los ficus grandes del parterre de enfrente, con los carros parqueados en la calle.
//  - la casa: la de los renders (frente, lateral, posterior y esquina), sin carros en el garaje: losas grises con
//    vuelos grandes, lamas de madera, el pilar de piedra, el vidrio de marcos negros, las enredaderas que cuelgan
//    de la losa del medio, el muro de cobogó hacia el parque y la terraza de madera del fondo con su hamaca.
import * as THREE from 'three';
import { Builder, PRIM, M, addFlatPolygon } from './geom.js';
import { glowMat, NIGHT, poolMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, obx, bench, lamp, parkedCar, palm } from './oeste.js';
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

// ---------- la luz de noche de la casa (como la toma nocturna que mandó Oswaldo) ----------
// Luz falsa, sin luces reales: las superficies que la foto muestra iluminadas brillan de noche con su propio color
// teñido de ámbar, más fuerte abajo (los bañadores que suben por las lamas y la piedra) y parejo en los aleros. El uv
// de cada vértice dice cuánto: x = fuerza, y = altura dentro de la pieza (0 abajo, 1 arriba); y = 2 es la luz de
// adentro que se ve por el vidrio y por los huecos del cobogó.
let WASH = null;
function washMat() {
  if (WASH) return WASH;
  WASH = new THREE.MeshLambertMaterial({ vertexColors: true });
  WASH.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.vertexShader = 'varying vec2 vWash;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWash = uv;');
    sh.fragmentShader = 'uniform float uNight;\nvarying vec2 vWash;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 washC = vWash.y > 1.5 ? vec3(0.95, 0.62, 0.3) : vColor.rgb * vec3(1.6, 1.2, 0.85) * mix(1.8, 0.3, clamp(vWash.y, 0.0, 1.0));
  totalEmissiveRadiance += washC * vWash.x * uNight;`);
  };
  WASH.customProgramCacheKey = () => 'gye-casaoasis-luz-1';
  return WASH;
}
// mata de plátano: el tallo y las hojas largas, anchas y caídas
function banana(b, x, y, z, s = 1, r = Math.random) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.1 * s, z, 0.22 * s, 2.2 * s, 0.22 * s), '#7d8a4a');
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + r() * 0.5, t = -0.25 - r() * 0.45, L = 2.4 * s;
    b.addGeometry(PRIM.box, M(x + Math.cos(a) * L * 0.45, y + 2.3 * s + Math.sin(t) * L * 0.4, z + Math.sin(a) * L * 0.45, L, 0.05, 0.7 * s, -a, 0, t), k % 2 ? '#6fa83a' : '#5e9832');
  }
}

// ---------- la casa junto al Parque Oasis ----------
// marco: o = el filo del frente del techo, u a lo largo del frente hacia el garaje (este), v hacia el fondo (sur).
// Desde la calle se ve el garaje a la izquierda y el lado del parque, con el cobogó, a la derecha.
export const CASA_CUERPO = [-5.5, 5.5, 0.6, 27]; // u0, u1, v0, v1 del cuerpo (para el sólido)
export function estCasa(ce, C) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), w = new Builder(), pl = new Builder(), low = ce.north.lowSpec, r = rng(3377);
  const [ox, oz] = C.o, [ux, uz] = C.u, vx = -uz, vz = ux, a = Math.atan2(uz, ux);
  const X = (u, v) => ox + ux * u + vx * v, Z = (u, v) => oz + uz * u + vz * v;
  const y = Math.min(...[[-6, -6], [6, -6], [6, 28], [-6, 28], [0, 12]].map(([u, v]) => heightAt(X(u, v), Z(u, v)))) + 0.05;
  // caja: de u0 a u1, de v0 a v1, de y0 a y1 (alturas desde el piso de la casa)
  const boxIn = (B, u0, u1, v0, v1, y0, y1, col) => obx(B, X((u0 + u1) / 2, (v0 + v1) / 2), y + y0, Z((u0 + u1) / 2, (v0 + v1) / 2), u1 - u0, y1 - y0, v1 - v0, a, col);
  const box = (u0, u1, v0, v1, y0, y1, col) => boxIn(b, u0, u1, v0, v1, y0, y1, col);
  // lo que de noche se ve iluminado va a w: k es la fuerza; grad, que la luz sube desde abajo (de ya0 a ya1 sobre el piso)
  const lit = (k, grad, ya0, ya1, fn) => {
    const i0 = w.count; fn(w);
    for (let i = i0; i < w.count; i++) { w.uv[i * 2] = k; w.uv[i * 2 + 1] = grad === 2 ? 2 : grad ? Math.max(0, (w.pos[i * 3 + 1] - y - ya0) / (ya1 - ya0)) : 0; }
  };
  const wbox = (k, grad, u0, u1, v0, v1, y0, y1, col) => lit(k, grad, y0, y1, (B) => boxIn(B, u0, u1, v0, v1, y0, y1, col));
  const inside = (k, u0, u1, v0, v1, y0, y1, col) => wbox(k, 2, u0, u1, v0, v1, y0, y1, col);
  // focos: el foco que brilla (gl) y el charco de luz que deja en el piso (pl, con poolMat)
  const bulb = (u, v, h, s = 0.14) => gl.addGeometry(PRIM.box, M(X(u, v), y + h, Z(u, v), s, s * 0.5, s, -a), '#fff1c8');
  const pool = (u, v, h, rr) => {
    const px = X(u, v), pz = Z(u, v), py = y + h, i = pl.count, c = new THREE.Color('#ffd9a0');
    pl.vert(px - rr, py, pz - rr, 0, 1, 0, c, 0, 0); pl.vert(px + rr, py, pz - rr, 0, 1, 0, c, 1, 0);
    pl.vert(px + rr, py, pz + rr, 0, 1, 0, c, 1, 1); pl.vert(px - rr, py, pz + rr, 0, 1, 0, c, 0, 1);
    pl.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  };
  const GRAY = '#8e8a84', GRAY2 = '#77736d', SLAB = '#9a968f', WOODC = '#9a5b32', WOODD = '#7a4526', STONEC = '#9b8b78', STONED = '#7f705f';
  const GL = '#4c5d66', FRAME = '#1e1f21', CEIL = '#b3aea6';
  const vines = (u0, u1, v0, v1, y0, n) => {
    for (let k = 0; k < n; k++) {
      const t = (k + r() * 0.8) / n, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t, L = 0.6 + r() * 1.8;
      wbox(0.12, 0, u - 0.35, u + 0.35, v - 0.2, v + 0.2, y0 - L, y0, k % 3 ? '#4f7f2f' : '#6a9a3a');
    }
  };
  // el piso: la losa del fondo, las gradas y el jardín de adelante
  box(-6.2, 6.2, -0.4, 28.2, -0.3, 0.35, '#c8c2b6');
  // el garaje abierto (dos puestos, sin carros): adoquín con juntas de césped, fondo con la puerta oscura
  box(0.4, 5.5, -7, 0.6, -0.3, 0.06, '#d6d0c4');
  for (let k = 0; k < 8; k++) box(0.4, 5.5, -7 + k, -6.94 + k, -0.3, 0.08, '#6f9a4a');
  box(0.4, 5.5, 7.6, 8.0, 0, 3.3, GRAY);
  box(2.6, 3.5, 7.5, 7.56, 0, 2.4, '#2b2b2b');
  wbox(0.8, 1, 5.2, 5.5, 0.6, 7.6, 0, 3.3, STONEC);
  // los pilares de piedra del frente: uno junto al garaje (el alto, del lado del parque) y el de la esquina
  wbox(0.9, 1, -0.5, 0.6, 0.0, 1.4, 0, 3.5, STONEC);
  box(-0.5, 0.6, 0.0, 1.4, 3.5, 3.55, STONED);
  wbox(0.9, 1, 4.9, 5.6, 0.2, 1.2, 0, 3.3, STONEC);
  // la planta baja: muro gris, la puerta de lamas, el vidrio grande hacia el parque y el muro de piedra de la esquina
  wbox(0.22, 1, -5.5, 0.4, 3, 27, 0, 3.3, GRAY);
  box(0.4, 5.5, 8, 27, 0, 3.3, GRAY);
  wbox(0.9, 1, -5.56, -5.5, 1.0, 5.5, 0, 3.3, STONEC); // la esquina de piedra del lado del parque
  inside(0.8, -4.6, -1.0, 2.98, 3.0, 0, 3.3, WOODC); // lamas del frente, con la luz de adentro entre ellas
  for (let k = 0; k < 18; k++) wbox(1, 1, -4.6 + k * 0.2, -4.54 + k * 0.2, 2.88, 2.94, 0, 3.3, WOODD);
  // el lado del parque (u = -5.5): lamas, vidrio de piso a techo con marco negro y otra vez lamas
  inside(0.7, -5.62, -5.56, 5.5, 11, 0, 3.3, WOODC);
  for (let k = 0; k < 27; k++) wbox(1, 1, -5.68, -5.62, 5.5 + k * 0.2, 5.56 + k * 0.2, 0, 3.3, WOODD);
  inside(0.85, -5.6, -5.54, 11, 19, 0.1, 3.2, GL);
  for (const v of [11, 13.7, 16.3, 19]) box(-5.64, -5.56, v - 0.05, v + 0.05, 0.1, 3.2, FRAME);
  wbox(0.9, 1, -5.62, -5.56, 19, 22, 0, 3.3, WOODC);
  // el cobogó: el muro calado hacia el parque, con su jardinera de piedra adelante
  const cu = -7.0;
  for (let k = 0; k < (low ? 9 : 18); k++) {
    const v0 = 15 + k * (12 / (low ? 9 : 18)), v1 = v0 + 12 / (low ? 9 : 18) - 0.05;
    wbox(0.35, 1, cu - 0.12, cu + 0.12, v0, v1, 0.4, 2.6, '#c9c4ba');
    if (!low) for (let j = 0; j < 4; j++) inside(0.55, cu - 0.14, cu + 0.14, v0 + 0.12, v1 - 0.12, 0.6 + j * 0.5, 0.85 + j * 0.5, '#6d6a64');
  }
  box(cu - 0.3, cu + 0.3, 14.8, 27.2, 0, 0.4, '#b8b2a7');
  box(-8.2, -6.6, 7.5, 9.2, 0, 1.0, '#9e978c'); // la jardinera de concreto junto a la entrada
  b.addGeometry(PRIM.sphere, M(X(-7.4, 8.3), y + 1.4, Z(-7.4, 8.3), 1.6, 1.2, 1.6), '#4f8a3a');
  // la losa del medio: gris, con vuelo hacia adelante y hacia el parque, y las enredaderas que cuelgan
  box(-6.6, 6.0, -1.6, 27.6, 3.3, 3.75, SLAB);
  wbox(0.35, 0, -6.6, 6.0, -1.6, 27.6, 3.25, 3.3, CEIL); // el alero del medio, con su luz de los focos
  vines(-6.4, 5.8, -1.55, -1.55, 3.3, low ? 8 : 20);
  vines(-6.55, -6.55, -1.4, 27.4, 3.3, low ? 10 : 26);
  gl.addGeometry(PRIM.box, M(X(3, 3.5), y + 3.2, Z(3, 3.5), 1.4, 0.06, 0.3, -a), '#fff1c8');
  // la planta alta: el volumen grande (garaje abajo) con vidrio y aletas de madera, gris del lado de atrás
  const U0 = -2.2, U1 = 5.5, V0 = 1.2, V1 = 26;
  box(U0, U1, V0 + 0.3, V1, 3.75, 6.9, GRAY2);
  inside(0.7, U0 + 0.4, U1 - 0.4, V0 + 0.24, V0 + 0.3, 4.0, 6.7, GL);
  for (let k = 0; k <= 6; k++) { const u = U0 + 0.4 + ((U1 - U0 - 0.8) * k) / 6; box(u - 0.04, u + 0.04, V0 + 0.2, V0 + 0.26, 4.0, 6.7, FRAME); }
  for (let k = 0; k < 7; k++) { const u = U0 + 0.7 + ((U1 - U0 - 1.4) * k) / 6; wbox(0.85, 1, u - 0.2, u + 0.2, V0 - 0.35, V0 + 0.15, 3.75, 6.9, WOODC); }
  // del lado del parque, arriba: aletas de madera escalonadas, el muro gris y la ventana grande del fondo
  for (let k = 0; k < (low ? 8 : 16); k++) {
    const v = V0 + 1 + k * ((14) / (low ? 8 : 16)), h2 = 6.9 - Math.max(0, 7 - k) * 0.18;
    wbox(0.75, 1, U0 - 0.25, U0 - 0.05, v, v + 0.45, 3.75, h2, WOODC);
  }
  inside(0.65, U0 - 0.06, U0, 18, 24.5, 4.1, 6.6, GL);
  box(U0 - 0.1, U0 - 0.04, 21.2, 21.3, 4.1, 6.6, FRAME);
  // el volumen bajo de la planta alta, del lado del parque, más atrás y con su losa más baja
  box(-5.5, U0, 4.5, 15, 3.75, 6.3, GRAY);
  for (let k = 0; k < 5; k++) wbox(0.75, 1, -5.3 + k * 0.7, -5.0 + k * 0.7, 4.2, 4.5, 3.75, 6.3, WOODC);
  // los techos: losas grises planas con vuelos grandes
  box(U0 - 1.4, U1 + 0.9, V0 - 2.2, V1 + 1.6, 6.9, 7.4, SLAB);
  wbox(0.3, 0, U0 - 1.4, U1 + 0.9, V0 - 2.2, V1 + 1.6, 6.85, 6.9, CEIL); // el alero del techo
  box(-6.6, U0 - 1.4, 2.4, 16.4, 6.3, 6.75, SLAB);
  // el fondo: terraza de madera con gradas, el comedor, la hamaca y el muro del jardín
  box(-5.5, 5.5, 27, 31.5, 0, 0.35, '#a8784f');
  for (let k = 0; k < 11; k++) box(-5.5 + k, -5.46 + k, 27, 31.5, 0.35, 0.37, '#8a5f3d');
  box(-5.5, 5.5, 31.5, 32.4, 0, 0.18, '#a8784f');
  box(-1.6, 1.6, 28.4, 29.6, 0.75, 0.82, '#6a4a32');
  for (const u of [-1.3, 1.3]) box(u - 0.08, u + 0.08, 28.9, 29.1, 0.35, 0.75, '#2b2b2b');
  for (const u of [-1, 0, 1]) for (const v of [27.9, 30.1]) box(u - 0.22, u + 0.22, v - 0.22, v + 0.22, 0.35, 0.8, '#3a3a3a');
  // la hamaca entre dos postes
  for (const u of [2.8, 5.2]) box(u - 0.07, u + 0.07, 30.6, 30.74, 0.35, 2.2, '#4a3a2c');
  b.addGeometry(PRIM.box, M(X(4, 30.67), y + 1.25, Z(4, 30.67), 2.0, 0.08, 0.7, -a, 0, 0), '#d9c9a3');
  box(-6.2, 6.2, 34.6, 34.9, 0, 2.2, '#b9b3a8');
  // el jardín del frente y de los lados: matas de plátano, plantas grandes y flores amarillas
  // de noche cada mata tiene su foco de estaca abajo y la hoja se ve encendida desde abajo
  for (const [u, v, s] of [[-6.2, -0.6, 1.1], [-2.2, -1.4, 0.95], [6.2, -1.2, 1.0], [-7.6, 4.2, 1.05], [-7.8, 12.5, 0.95], [-7.9, 20.5, 1.0]]) {
    lit(0.32, 1, 0, 3.2 * s, (B) => banana(B, X(u, v), y, Z(u, v), s, r));
    bulb(u + 0.5, v - 0.5, 0.12, 0.12); pool(u, v, 0.4, 2.2);
  }
  for (let k = 0; k < (low ? 6 : 14); k++) {
    const u = -6.4 + r() * 6.2, v = -2 + r() * 2.6;
    lit(0.25, 1, 0, 1.1, (B) => B.addGeometry(PRIM.sphere, M(X(u, v), y + 0.4, Z(u, v), 0.9, 0.7, 0.9), k % 4 ? '#3f7a35' : '#e2b62a'));
  }
  // el número de la casa y una luz junto a la puerta
  gl.addGeometry(PRIM.box, M(X(-0.8, 2.85), y + 2.2, Z(-0.8, 2.85), 0.08, 0.3, 0.08, -a), '#fff1c8');
  // ---------- los focos de la noche ----------
  // los bañadores del piso: al pie de cada pilar de piedra, de las lamas y de las aletas de arriba
  for (const [u, v] of [[0.05, -0.15], [5.25, 0.05], [-5.75, 1.6], [-5.75, 4.2]]) { bulb(u, v, 0.4, 0.16); pool(u, v - 0.6, 0.4, 1.8); }
  for (let k = 0; k < 4; k++) { const u = -4.3 + k * 1.05; bulb(u, 2.6, 0.4); pool(u, 2.2, 0.4, 1.5); }
  for (let k = 0; k < 5; k++) { const v = 6 + k * 1.2; bulb(-5.95, v, 0.4); pool(-6.3, v, 0.4, 1.5); }
  for (let k = 0; k < 7; k++) { const u = U0 + 0.7 + ((U1 - U0 - 1.4) * k) / 6; bulb(u, V0 - 0.5, 3.8, 0.12); }
  // los focos empotrados en los aleros: el del medio deja charcos en el piso y en el garaje
  for (let k = 0; k < 7; k++) { const u = -5.8 + k * 1.9; bulb(u, -1.1, 3.22, 0.2); pool(u, -1.1, 0.4, 1.9); }
  for (let k = 0; k < 8; k++) { const v = 1 + k * 3.4; bulb(-6.2, v, 3.22, 0.2); pool(-6.4, v, 0.4, 1.9); }
  for (const [u, v] of [[1.6, 2.4], [4.0, 2.4], [1.6, 5.6], [4.0, 5.6]]) { bulb(u, v, 3.22, 0.22); pool(u, v, 0.1, 2.1); }
  for (let k = 0; k < 6; k++) bulb(U0 - 0.6 + k * ((U1 - U0 + 1.6) / 5), V0 - 1.7, 6.82, 0.2);
  // las luces redondas del piso, a lo largo del borde del césped y del cobogó
  for (let k = 0; k < (low ? 5 : 10); k++) { const u = -8.2 + k * 0.85; gl.addGeometry(PRIM.cyl8, M(X(u, -2.6), y + 0.42, Z(u, -2.6), 0.22, 0.05, 0.22), '#fff1c8'); pool(u, -2.6, 0.43, 0.7); }
  for (let k = 0; k < (low ? 4 : 8); k++) { const v = 15.5 + k * 1.5; bulb(cu + 0.4, v, 0.45, 0.12); pool(cu - 0.6, v, 0.4, 1.0); }
  if (b.idx.length) g.add(ce.mesh(b));
  if (w.idx.length) { const m = new THREE.Mesh(w.build(), washMat()); if (!low) { m.castShadow = true; m.receiveShadow = true; } g.add(m); }
  if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
  if (pl.idx.length) { const m = new THREE.Mesh(pl.build(), poolMat); m.renderOrder = 2; g.add(m); }
  return g;
}
