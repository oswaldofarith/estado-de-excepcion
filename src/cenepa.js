// Monumento a los Héroes del Cenepa, en el redondel de Sauces (Av. José María Egas con Av. Antonio Parra Velasco).
// Arte propio, formas simplificadas, armado a partir de las fotos y la vista aérea que mandó Oswaldo:
// - La torre de hormigón gris al oeste de la isla, mirando a la plaza: el fuste con sus dos pilastras, el sello
//   redondo arriba (un medallón liso) y, hacia atrás, las aletas escalonadas que bajan a cada lado hasta la cuña blanca.
// - Arriba, el grupo de bronce: la mujer de vestido largo que levanta la antorcha, el soldado que sostiene el asta
//   inclinada con las dos manos y la bandera tricolor (con un medallón liso en vez del escudo).
// - Detrás, el muro curvo con las letras FUERZAS ARMADAS en relieve azul y tres medallones lisos, la jardinera
//   blanca con sus arbustos, las astas vacías y los faroles.
// - La plataforma en medio círculo con sus tres gradas anchas, el medio círculo de la plaza baja, la franja clara
//   y el abanico de adoquín gris al este. Las palmeras y el árbol grande en las cuñas de césped.
// El piso (plataforma, gradas, adoquín) va en el suelo del chunk (world.chunkHooks) para que se pise; lo demás se
// arma al acercarse y se libera al alejarse, como los otros lugares del norte.
// El centro del redondel y el nodo del monumento vienen de OpenStreetMap (data/places.json → north2.cenepa).
import * as THREE from 'three';
import { Builder, PRIM, M, triangulateFlat } from './geom.js';
import { glowMat } from './fx.js';
import { floodlight } from './noche.js';
import { heightAt } from './terrain.js';
import { palm } from './oeste.js';
import { Sculpt } from './monumentos.js';
import { cortaPaso, sumaCorte } from './reja.js';

const D = Math.PI / 180;
// medidas (m)
const YP = 0.45; // alto de la plataforma: tres gradas de 15 cm
const STEP = 1.1; // huella de cada grada
const R_WALL = 21.6, T_WALL = 0.45, H_WALL = 3.1; // muro curvo (eje, grueso y alto sobre la plataforma)
const R_PL = 19.6; // frente de la jardinera
const R_EDGE = 21.85; // borde de la plataforma
const R_FACE = 14.9; // del centro del arco al frente de la torre
const H_T = 12.6; // alto de la torre
const TH0 = 13.6 * D, TH1 = 86 * D; // el muro a cada lado de la torre (ángulo desde el eje de atrás)
const R_Z1 = 23.5, R_Z2 = 32.2; // medio círculo de la plaza baja y franja clara
const R_ISLA = 39.2; // hasta donde llega el adoquín (desde el centro del redondel)

const GRIS = '#b7b4ac', GRIS2 = '#aeaba3', BLANCO = '#dedbd2', MURO = '#a9aaa6';
const BRONCE = '#6e5437', BRONCE2 = '#54402b';
const AZUL = '#2b3f8c';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4();
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// marco del lugar: A es el centro del arco del muro; u mira de la torre hacia la plaza y v queda a su derecha (al sur)
function frame(C) {
  const dx = C.x + 629.6, dz = C.z + 6573.2; // por si el mapa se vuelve a generar y el redondel se corre
  const A = [-646.5 + dx, -6575.5 + dz];
  const node = C.m || [-661.2 + dx, -6577.9 + dz];
  let fx = A[0] - node[0], fz = A[1] - node[1];
  const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L;
  const tx = -fz, tz = fx;
  const P = (u, v) => [A[0] + u * fx + v * tx, A[1] + u * fz + v * tz];
  const Q = (r, th) => P(-r * Math.cos(th), r * Math.sin(th)); // th = 0 detrás de la torre, positivo hacia el sur
  return { A, C: [C.x, C.z], dx, dz, fx, fz, tx, tz, P, Q, UT: -(R_FACE + 1.85), rot: Math.atan2(fz, fx) };
}

// ---------- geometría suelta ----------
// cara plana (3 o 4 puntos [x, y, z]) que mira hacia `want`
function face(b, pts, cols, want) {
  _a.set(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]);
  _b.set(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]);
  _n.crossVectors(_a, _b).normalize();
  const flip = _n.x * want[0] + _n.y * want[1] + _n.z * want[2] < 0;
  if (flip) _n.negate();
  const i = pts.map((p, k) => b.vert(p[0], p[1], p[2], _n.x, _n.y, _n.z, cols[k] || cols[0]));
  for (let k = 1; k < i.length - 1; k++) { if (flip) b.tri(i[0], i[k + 1], i[k]); else b.tri(i[0], i[k], i[k + 1]); }
}
// cuerpo de seis caras: B y T son las cuatro esquinas de abajo y de arriba, en el mismo orden (sin cara de abajo)
function hexa(b, B, T, cBot, cTop) {
  const c = [0, 0, 0];
  for (const p of [...B, ...T]) { c[0] += p[0] / 8; c[1] += p[1] / 8; c[2] += p[2] / 8; }
  const out = (p, q) => [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1], (p[2] + q[2]) / 2 - c[2]];
  face(b, T, [cTop], [0, 1, 0]);
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(b, [B[k], B[j], T[j], T[k]], [cBot, cBot, cTop, cTop], out(B[k], T[j])); }
}
// caja en el marco del lugar (u0..u1, v0..v1), un poco más oscura abajo
function boxUV(b, F, u0, u1, v0, v1, y0, y1, c, k = 0.9) {
  const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => F.P(u, v));
  hexa(b, q.map(([x, z]) => [x, y0, z]), q.map(([x, z]) => [x, y1, z]), col(c, k), col(c));
}
// prisma sobre un anillo plano [x, z, …] (puede ser cóncavo: los tramos de muro en arco)
function prism(b, ring, y0, y1, c, cTop = c, k = 0.9) {
  const n = ring.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]; }
  const s = area >= 0 ? 1 : -1, c0 = col(c, k), c1 = col(c);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.02) continue;
    face(b, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [c0, c0, c1, c1], [(s * dz) / len, 0, (-s * dx) / len]);
  }
  const { pts, tris } = triangulateFlat(ring), ct = col(cTop), base = b.count;
  for (const p of pts) b.vert(p.x, y1, p.y, 0, 1, 0, ct);
  for (const t of tris) b.tri(base + t[0], base + t[1], base + t[2]);
}
// anillo de un tramo de arco (radios r0..r1, ángulos t0..t1 desde el eje de atrás)
function arcRing(F, r0, r1, t0, t1, n) {
  const o = [];
  for (let i = 0; i <= n; i++) o.push(...F.Q(r1, t0 + ((t1 - t0) * i) / n));
  for (let i = n; i >= 0; i--) o.push(...F.Q(r0, t0 + ((t1 - t0) * i) / n));
  return o;
}
// vectores de una cara del muro en el ángulo th: R (hacia donde se lee), N (hacia la plaza)
function wallBasis(F, th) {
  const s = Math.sin(th), c = Math.cos(th);
  return { R: [-(s * F.fx + c * F.tx), -(s * F.fz + c * F.tz)], N: [c * F.fx - s * F.tx, c * F.fz - s * F.tz] };
}
// barra de una letra en relieve, del punto (x0, y0) al (x1, y1) del plano de la letra
function stroke(b, O, R, N, x0, y0, x1, y1, th, depth, c) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ca = dx / len, sa = dy / len, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  _X.set(R[0] * ca, sa, R[1] * ca).multiplyScalar(len + th);
  _Y.set(-R[0] * sa, ca, -R[1] * sa).multiplyScalar(th);
  _Z.set(N[0], 0, N[1]).multiplyScalar(depth);
  _m.makeBasis(_X, _Y, _Z).setPosition(O[0] + R[0] * cx + N[0] * depth * 0.5, O[1] + cy, O[2] + R[1] * cx + N[1] * depth * 0.5);
  b.addGeometry(PRIM.box, _m, c);
}
// disco pegado a una pared (medallón liso): centro O, radio r, grueso t
function disc(b, O, R, N, r, t, c, geo = PRIM.cyl16) {
  _X.set(R[0], 0, R[1]).multiplyScalar(2 * r);
  _Y.set(N[0], 0, N[1]).multiplyScalar(t);
  _Z.set(0, -2 * r, 0);
  _m.makeBasis(_X, _Y, _Z).setPosition(O[0] + N[0] * t * 0.5, O[1], O[2] + N[1] * t * 0.5);
  b.addGeometry(geo, _m, c);
}
// letras de palo en una cuadrícula de 4 × 6
const FONT = {
  F: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3, 3]],
  U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]],
  E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3, 3], [0, 0, 4, 0]],
  R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.6, 3, 4, 0]],
  Z: [[0, 6, 4, 6], [4, 6, 0, 0], [0, 0, 4, 0]],
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [1, 2.4, 3, 2.4]],
  S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]],
  M: [[0, 0, 0, 6], [0, 6, 2, 3], [2, 3, 4, 6], [4, 6, 4, 0]],
  D: [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 1], [4, 1, 3, 0], [3, 0, 0, 0]],
};

// ---------- el piso que se pisa (va en el suelo del chunk) ----------
// ángulo (desde A) donde el círculo de radio r corta la recta Ea–Eb, entre lo y hi
function angOnLine(A, r, Ea, Eb, lo, hi) {
  const f = (a) => (Eb[0] - Ea[0]) * (A[1] + r * Math.sin(a) - Ea[1]) - (Eb[1] - Ea[1]) * (A[0] + r * Math.cos(a) - Ea[0]);
  let a = lo, b = hi; const fa = f(a);
  if (fa * f(b) > 0) return (lo + hi) / 2;
  for (let i = 0; i < 28; i++) { const m = (a + b) / 2; if (f(m) * fa > 0) a = m; else b = m; }
  return (a + b) / 2;
}
// los peatones de la calle caminan a ras del suelo del mapa: los senderos que cruzan la plataforma quedan fuera de sus
// caminos (world.walkCut), así pasean por la plaza baja y no quedan hundidos en las gradas
function pasoCortado(F) {
  const r = R_EDGE + 0.4, u1 = 2 * STEP + 0.4, ring = [F.P(u1, r)];
  for (let i = 0; i <= 14; i++) ring.push(F.Q(r, Math.PI / 2 - (Math.PI * i) / 14));
  ring.push(F.P(u1, -r));
  const corta = cortaPaso(ring.map((p, i) => [...p, ...ring[(i + 1) % ring.length]]));
  const dentro = (x, z) => { const dx = x - F.A[0], dz = z - F.A[1], u = dx * F.fx + dz * F.fz; return u < u1 && Math.hypot(u > 0 ? 0 : u, dx * F.tx + dz * F.tz) < r; };
  return (ax, az, bx, bz) => dentro(ax, az) || corta(ax, az, bx, bz);
}
function floorTris(F) {
  const out = []; // [ax, az, bx, bz, cx, cz, y, color]
  const poly = (ring, y, c) => {
    const { pts, tris } = triangulateFlat(ring), cc = col(c);
    for (const t of tris) out.push([pts[t[0]].x, pts[t[0]].y, pts[t[1]].x, pts[t[1]].y, pts[t[2]].x, pts[t[2]].y, y, cc]);
  };
  const rect = (u0, u1, v0, v1, y, c) => poly([...F.P(u0, v0), ...F.P(u1, v0), ...F.P(u1, v1), ...F.P(u0, v1)], y, c);
  // plataforma en medio círculo
  { const r = []; for (let i = 0; i <= 28; i++) r.push(...F.Q(R_EDGE, -Math.PI / 2 + (Math.PI * i) / 28)); poly(r, YP, '#a5a39d'); }
  // gradas
  rect(0, STEP, -R_EDGE, R_EDGE, YP - 0.15, '#afada6');
  rect(STEP, 2 * STEP, -R_EDGE, R_EDGE, YP - 0.3, '#a9a7a1');
  // medio círculo de la plaza baja (por encima de los senderos del mapa, que van a 8 cm)
  {
    const u0 = 2 * STEP, a0 = Math.acos(u0 / R_Z1), r = [];
    for (let i = 0; i <= 24; i++) { const a = -a0 + (2 * a0 * i) / 24; r.push(...F.P(R_Z1 * Math.cos(a), R_Z1 * Math.sin(a))); }
    poly(r, 0.1, '#93918b');
  }
  // franja clara entre el medio círculo y el abanico (entre las dos cuñas de césped)
  {
    const a0 = -46 * D - F.rot, a1 = 57.5 * D - F.rot, n = 18, r = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; r.push(...F.P(R_Z2 * Math.cos(a), R_Z2 * Math.sin(a))); }
    for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; r.push(...F.P((R_Z1 + 0.12) * Math.cos(a), (R_Z1 + 0.12) * Math.sin(a))); }
    poly(r, 0.1, '#b49c90');
    const q = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; q.push(...F.P((R_Z1 + 0.3) * Math.cos(a), (R_Z1 + 0.3) * Math.sin(a))); }
    for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; q.push(...F.P(R_Z1 * Math.cos(a), R_Z1 * Math.sin(a))); }
    poly(q, 0.125, '#d9d5cb'); // el bordillo claro
  }
  // abanico de adoquín: losas grises con su junta, entre los bordes de las dos cuñas de césped (rectas del mapa)
  {
    const A = F.A, R = rng(1995), g = 0.07;
    const E1 = [[-614.8 + F.dx, -6582.9 + F.dz], [-596.8 + F.dx, -6594.6 + F.dz]], E2 = [[-617.3 + F.dx, -6561.4 + F.dz], [-600.9 + F.dx, -6547.2 + F.dz]];
    const aMin = (r) => angOnLine(A, r, E1[0], E1[1], -40 * D, 5 * D) + 0.3 / r, aMax = (r) => angOnLine(A, r, E2[0], E2[1], 5 * D, 50 * D) - 0.3 / r;
    // hasta dónde llega el piso en la dirección a (círculo de la isla)
    const rOut = (a) => {
      const ox = A[0] - F.C[0], oz = A[1] - F.C[1], bq = ox * Math.cos(a) + oz * Math.sin(a), cq = ox * ox + oz * oz - R_ISLA * R_ISLA;
      return -bq + Math.sqrt(Math.max(0, bq * bq - cq));
    };
    const pt = (r, a) => { const rr = Math.min(r, rOut(a) - g); return [A[0] + rr * Math.cos(a), A[1] + rr * Math.sin(a)]; };
    for (let r0 = R_Z2 + 0.12; r0 < 56; r0 += 3.4) {
      const r1 = r0 + 3.4, rm = (r0 + r1) / 2, n = Math.max(1, Math.round(((aMax(rm) - aMin(rm)) * rm) / 3.3));
      for (let i = 0; i < n; i++) {
        const al = (r) => aMin(r) + ((aMax(r) - aMin(r)) * i) / n + g / r, ar = (r) => aMin(r) + ((aMax(r) - aMin(r)) * (i + 1)) / n - g / r;
        if (r0 + g + 0.4 > Math.min(rOut(al(r0)), rOut(ar(r0)))) continue;
        const k = 0.94 + R() * 0.12;
        poly([...pt(r0 + g, al(r0)), ...pt(r0 + g, ar(r0)), ...pt(r1 - g, ar(r1)), ...pt(r1 - g, al(r1))], 0.105, col('#7d7974', k));
      }
    }
  }
  return out;
}
// recorta un polígono convexo [x, z, …] a un rectángulo
function clipRect(p, x0, z0, x1, z1) {
  const cut = (pts, inside, cross) => {
    const o = [];
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length, a = [pts[i], pts[i + 1]], b = [pts[j], pts[j + 1]], ia = inside(a), ib = inside(b);
      if (ia) o.push(a[0], a[1]);
      if (ia !== ib) o.push(...cross(a, b));
    }
    return o;
  };
  const cx = (X) => (a, b) => { const t = (X - a[0]) / (b[0] - a[0]); return [X, a[1] + (b[1] - a[1]) * t]; };
  const cz = (Z) => (a, b) => { const t = (Z - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, Z]; };
  let q = cut(p, (a) => a[0] >= x0, cx(x0));
  if (q.length >= 6) q = cut(q, (a) => a[0] <= x1, cx(x1));
  if (q.length >= 6) q = cut(q, (a) => a[1] >= z0, cz(z0));
  if (q.length >= 6) q = cut(q, (a) => a[1] <= z1, cz(z1));
  return q.length >= 6 ? q : null;
}

// ---------- registro ----------
export function cenepa(north, h, C) {
  const lm = north.lm, w = north.world, F = frame(C);
  w.exclusions.push({ x: C.x, z: C.z, r: R_ISLA + 1 });
  if (w.treeClear) w.treeClear.push({ x: C.x, z: C.z, r: R_ISLA + 2 });
  lm.info.push({
    key: 'cenepa', name: 'Monumento a los Héroes del Cenepa', r: 45, x: C.x, z: C.z, short: 'Cenepa',
    desc: 'En el redondel de Sauces: la torre de hormigón con el grupo de bronce que levanta la bandera, y detrás el muro de las Fuerzas Armadas. Homenaje a los soldados de la guerra del Cenepa de 1995.',
  });
  // ?en=cenepa: en la plaza baja, frente a la torre (el carro queda en el redondel, al este)
  lm.pos.cenepa = [C.x + C.r + 3 - 25, C.z - 25];
  lm.exact = lm.exact || {};
  { const [x, z] = F.P(17, 0), [fx, fz] = F.P(F.UT, 0); lm.exact.cenepa = { x, z, face: { x: fx, z: fz } }; }
  // lo que no se atraviesa: la torre con sus aletas, el muro con su jardinera y los dos remates de las gradas
  const T = (s, v) => F.P(F.UT + s, v);
  const tower = [[1.85, -2.1], [1.85, 2.1], [0.6, 2.8], [-0.9, 3.5], [-2.3, 4.2], [-3.3, 4.9], [-7.6, 4.9], [-7.6, -4.9], [-3.3, -4.9], [-2.3, -4.2], [-0.9, -3.5], [0.6, -2.8]];
  north.solid(h.ccw(tower.flatMap(([s, v]) => T(s, v))));
  for (const sg of [1, -1]) {
    north.solid(h.ccw(arcRing(F, R_PL, R_EDGE, sg * TH0, sg * TH1, 8)));
    north.solid(h.ccw([...F.P(-1.9, sg * 19.4), ...F.P(2.4, sg * 19.4), ...F.P(2.4, sg * 22.4), ...F.P(-1.9, sg * 22.4)]));
  }
  sumaCorte(w, pasoCortado(F));
  // alto de este piso sobre el suelo del mapa, para que los visitantes lo pisen (citylife.js y traffic.js)
  const pisoAntes = w.pisoY;
  w.pisoY = (x, z) => {
    const dx = x - F.A[0], dz = z - F.A[1];
    if (Math.abs(dx) < 60 && Math.abs(dz) < 45) {
      const u = dx * F.fx + dz * F.fz, r = Math.hypot(dx, dz), v = Math.abs(dx * F.tx + dz * F.tz);
      if (u <= 0 && r < R_EDGE) return YP;
      if (u > 0 && u <= 2 * STEP && v < R_EDGE) return YP - (u <= STEP ? 0.15 : 0.3);
      if (u > 0 && r < R_Z1) return 0.1;
    }
    return pisoAntes ? pisoAntes(x, z) : 0;
  };
  // el piso, en el suelo de cada chunk que toca
  if (w.chunkHooks) {
    let tris = null;
    w.chunkHooks.push((d, group, box) => {
      if (!box.flat || box.x1 < C.x - 45 || box.x0 > C.x + 45 || box.z1 < C.z - 45 || box.z0 > C.z + 45) return;
      tris = tris || floorTris(F);
      const b = box.flat, Y = (x, z) => (box.hfn ? box.hfn(x, z) : 0);
      for (const t of tris) {
        if (Math.max(t[0], t[2], t[4]) < box.x0 || Math.min(t[0], t[2], t[4]) > box.x1 || Math.max(t[1], t[3], t[5]) < box.z0 || Math.min(t[1], t[3], t[5]) > box.z1) continue;
        const q = clipRect(t.slice(0, 6), box.x0, box.z0, box.x1, box.z1);
        if (!q) continue;
        const i = [];
        for (let k = 0; k < q.length; k += 2) i.push(b.vert(q[k], Y(q[k], q[k + 1]) + t[6], q[k + 1], 0, 1, 0, t[7]));
        for (let k = 1; k < i.length - 1; k++) b.tri(i[0], i[k], i[k + 1]);
      }
    });
  }
  north.site('cenepa', C.x, C.z, R_ISLA + 2, (site) => build(north, h, F, site));
}

// ---------- el grupo de bronce ----------
// figura de pie en el marco de la escultura: base (pies), escala k y giro (positivo: hacia el norte)
function figura(S, base, k, yaw) {
  const [u0, y0, v0] = base, ca = Math.cos(yaw), sa = Math.sin(yaw);
  const T = (u, y, v) => [u0 + (u * ca + v * sa) * k, y0 + y * k, v0 + (-u * sa + v * ca) * k];
  const inv = (p) => { const du = (p[0] - u0) / k, dv = (p[2] - v0) / k; return [du * ca - dv * sa, (p[1] - y0) / k, du * sa + dv * ca]; };
  const E = (c, s, c1 = BRONCE, rot = [0, 0, 0], geo) => S.ell(T(...c), s.map((q) => q * k), c1, [rot[0] + yaw, rot[1], rot[2]], geo);
  const G = (a, z, r, c1 = BRONCE, geo) => S.seg(T(...a), T(...z), r * k, c1, geo);
  const Ch = (pts, r0, r1, c1 = BRONCE) => S.chain(pts.map((p) => T(...p)), r0 * k, r1 * k, c1);
  // el cuerpo, inclinado hacia adelante (lean: cuánto avanza por cada metro de alto)
  const torso = (lean = 0) => {
    const l = (y) => (y - 1.02) * lean;
    E([l(1.02), 1.02, 0], [0.31, 0.28, 0.38]);
    E([l(1.27), 1.27, 0], [0.28, 0.5, 0.38], BRONCE, [0, 0, -lean * 0.8]);
    E([l(1.43) + 0.02, 1.43, 0], [0.31, 0.29, 0.47]);
    G([l(1.52), 1.52, 0], [l(1.67) + 0.03, 1.67, 0], 0.062);
    E([l(1.75) + 0.04, 1.75, 0], [0.22, 0.26, 0.2]);
    return l;
  };
  const arm = (side, u, elbow, wrist) => {
    Ch([[u, 1.46, side * 0.22], elbow, wrist], 0.068, 0.05);
    E([wrist[0], wrist[1] + 0.02, wrist[2]], [0.12, 0.13, 0.1], BRONCE2);
  };
  return { T, inv, E, G, Ch, torso, arm };
}
// Como en la foto de cerca: los dos avanzan con una rodilla al frente. Ella, con el vestido largo que cae hacia atrás,
// levanta una antorcha; él, a su lado, sostiene el asta con las dos manos. Una caja en la esquina del frente.
function bronzeGroup(S, yt) {
  const y = yt + 0.16;
  S.ell([0.05, yt + 0.08, 0], [3.2, 0.16, 3.7], BRONCE2, [0, 0, 0], PRIM.box);
  // --- la mujer (el piso queda en y = 0.2 de su medida: las rodillas dobladas la bajan) ---
  const kW = 1.98, W = figura(S, [0.32, y - 0.2 * kW, 0.78], kW, 0.06);
  const lw = W.torso(0.32);
  W.Ch([[0.02, 0.98, 0.1], [0.5, 0.88, 0.12], [0.44, 0.28, 0.12]], 0.15, 0.1); // la pierna que avanza, bajo la tela
  W.E([0.52, 0.24, 0.12], [0.3, 0.1, 0.13], BRONCE2);
  W.Ch([[0, 0.98, -0.08], [-0.42, 0.62, -0.08], [-0.86, 0.3, -0.06]], 0.2, 0.15); // la de atrás
  W.E([-0.28, 0.52, 0], [0.86, 0.66, 0.46]);
  W.E([0.16, 0.6, 0.02], [0.62, 0.74, 0.42]);
  W.E([-0.5, 0.33, 0], [0.98, 0.3, 0.56]);
  // pliegues del vestido, de la cadera al ruedo
  for (const [hu, hv, eu, ev] of [[-0.06, 0.17, -0.98, 0.26], [-0.02, 0.19, -0.66, 0.3], [0.03, 0.2, -0.34, 0.31], [0.1, 0.19, 0, 0.3], [0.26, 0.2, 0.26, 0.28], [-0.06, -0.17, -0.98, -0.24], [-0.02, -0.19, -0.6, -0.3], [0.05, -0.19, -0.16, -0.28], [0.12, -0.14, 0.2, -0.2]]) W.G([hu, 0.94, hv], [eu, 0.24, ev], 0.075, BRONCE2);
  W.E([lw(1.12), 1.12, 0], [0.34, 0.08, 0.4], BRONCE2); // la cinta
  W.E([lw(1.77), 1.79, 0], [0.27, 0.27, 0.25], BRONCE2); // el cabello
  W.E([lw(1.62) - 0.12, 1.62, 0], [0.2, 0.42, 0.26], BRONCE2);
  W.E([lw(1.8) + 0.07, 1.86, 0], [0.18, 0.07, 0.22], BRONCE);
  W.arm(1, lw(1.46) + 0.02, [0.48, 1.57, 0.27], [0.85, 1.78, 0.25]);
  W.arm(-1, lw(1.46) + 0.02, [0.32, 1.2, -0.31], [0.56, 1.02, -0.14]);
  // la antorcha
  W.G([0.83, 1.62, 0.25], [0.9, 2.04, 0.25], 0.032, BRONCE2);
  W.E([0.905, 2.08, 0.25], [0.17, 0.1, 0.17], BRONCE2);
  W.E([0.91, 2.19, 0.25], [0.15, 0.24, 0.15], '#7d6340');
  // --- el asta: entre los dos, inclinada hacia la plaza y hacia el sur ---
  const B0 = [0.95, y, -0.5], LEN = 6.4, dl = Math.hypot(0.13, 1, 0.19), dir = [0.13 / dl, 1 / dl, 0.19 / dl];
  const at = (t) => [B0[0] + dir[0] * t, B0[1] + dir[1] * t, B0[2] + dir[2] * t];
  S.seg(B0, at(LEN), 0.045, '#3a3733', PRIM.cyl8);
  S.ell(at(LEN + 0.06), [0.16, 0.16, 0.16], '#8a7a4a', [0, 0, 0], PRIM.sphere);
  // --- el soldado: pelo corto, la mochila al hombro y las dos manos en el asta ---
  const kS = 1.86, So = figura(S, [0.02, y - 0.2 * kS, -0.72], kS, 0.12);
  const ls = So.torso(0.12);
  So.Ch([[0.02, 0.96, -0.12], [0.46, 0.92, -0.16], [0.4, 0.28, -0.16]], 0.1, 0.072);
  So.E([0.47, 0.25, -0.16], [0.32, 0.11, 0.14], BRONCE2);
  So.Ch([[-0.02, 0.96, 0.1], [-0.2, 0.58, 0.12], [-0.6, 0.32, 0.12]], 0.1, 0.07);
  So.E([-0.62, 0.27, 0.12], [0.2, 0.15, 0.13], BRONCE2);
  So.E([ls(1.8) + 0.02, 1.81, 0], [0.23, 0.19, 0.215], BRONCE2);
  So.E([0, 1.04, 0], [0.33, 0.08, 0.4], BRONCE2); // el cinturón
  So.E([-0.17, 1.4, -0.12], [0.2, 0.36, 0.34], BRONCE2, [0, 0, 0], PRIM.box);
  So.E([-0.1, 1.62, -0.2], [0.2, 0.16, 0.3], BRONCE);
  for (const [side, hy] of [[-1, 2.42], [1, 1.86]]) {
    const hp = So.inv(at(hy)), u0 = ls(1.46) + 0.02;
    So.arm(side, u0, [(u0 + hp[0]) / 2 + 0.02, Math.min(1.46, hp[1]) - 0.12, (side * 0.22 + hp[2]) / 2 + side * 0.09], hp);
  }
  // la caja, en la esquina del frente
  S.ell([1.18, y + 0.3, -1.35], [0.62, 0.6, 0.66], BRONCE2, [0.25, 0, 0.08], PRIM.box);
  S.ell([1.1, y + 0.63, -1.38], [0.6, 0.2, 0.55], BRONCE, [0.25, 0, 0]);
  return { at, LEN, dir };
}
// la bandera: amarillo, azul y rojo con un medallón liso al centro; ondea
function makeFlag(S, pole) {
  const NX = 10, HO = 1.75, FLY = 2.7;
  const top = S.p(...pole.at(pole.LEN - 0.1)), down = S.d(...pole.dir).multiplyScalar(-1);
  const fly = S.d(0.45, 0, -0.9).normalize(), side = new THREE.Vector3().crossVectors(fly, new THREE.Vector3(0, 1, 0)).normalize();
  const ROWS = [[0, '#f2c81e'], [0.5, '#f2c81e'], [0.5, '#1f4fa0'], [0.75, '#1f4fa0'], [0.75, '#d0342c'], [1, '#d0342c']];
  const uv = [], cols = [], idx = [], off = [];
  for (const [q, c] of ROWS) { const cc = new THREE.Color(c); for (let i = 0; i <= NX; i++) { uv.push(i / NX, q); cols.push(cc.r, cc.g, cc.b); off.push(0); } }
  for (let r = 0; r < 6; r += 2) for (let i = 0; i < NX; i++) { const a = r * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // medallón: un octágono a cada lado de la tela
  for (const sd of [1, -1]) for (const [rr, c] of [[0.36, '#b98a2e'], [0.2, '#8fb7d9']]) {
    const base = uv.length / 2, cc = new THREE.Color(c), o = sd * (rr > 0.3 ? 0.012 : 0.02);
    uv.push(0.5, 0.5); cols.push(cc.r, cc.g, cc.b); off.push(o);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; uv.push(0.5 + (Math.cos(a) * rr) / FLY, 0.5 + (Math.sin(a) * rr) / HO); cols.push(cc.r, cc.g, cc.b); off.push(o); }
    for (let k = 0; k < 8; k++) idx.push(base, base + 1 + k, base + 1 + ((k + 1) % 8));
  }
  const n = uv.length / 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { nor[i * 3] = side.x; nor[i * 3 + 1] = side.y; nor[i * 3 + 2] = side.z; }
  const set = (time) => {
    for (let i = 0; i < n; i++) {
      const f = uv[i * 2], q = uv[i * 2 + 1];
      const wv = f * (Math.sin(f * 5.2 - time * 3.1) * 0.2 + Math.sin(f * 9 - time * 4.7 + q * 2) * 0.05) + off[i], drop = 0.32 * Math.pow(f, 1.5);
      pos[i * 3] = top.x + down.x * HO * q + fly.x * FLY * f + side.x * wv;
      pos[i * 3 + 1] = top.y + down.y * HO * q - drop;
      pos[i * 3 + 2] = top.z + down.z * HO * q + fly.z * FLY * f + side.z * wv;
    }
  };
  set(0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols), 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.userData.own = true;
  mesh.frustumCulled = false;
  return { mesh, anim: (dt, time) => { set(time); g.attributes.position.needsUpdate = true; } };
}

// ---------- el lugar ----------
// lo que se ilumina de noche va en coordenadas locales: a 6 km del origen la tarjeta de video redondea al milímetro y la
// capa de luz (noche.js) se pelea con la pared
function local(mesh, F) {
  mesh.geometry.translate(-F.A[0], 0, -F.A[1]);
  mesh.position.set(F.A[0], 0, F.A[1]);
  return mesh;
}
// esa capa, con la misma cuenta que la pared (modelViewMatrix): cae justo encima, sin adelantarla tanto que se vea a
// través de lo que tiene delante
function overlay(g, set) {
  const seen = new Set();
  g.traverse((o) => {
    const m = o.material;
    if (!m || !m.uniforms || !m.uniforms.uTint) return;
    o.matrix.decompose(o.position, o.quaternion, o.scale); // north.js rehace la matriz al colocarla: que conserve la de su pared
    if (seen.has(m)) return;
    seen.add(m); m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4;
    m.vertexShader = m.vertexShader.replace('projectionMatrix * viewMatrix * wp', 'projectionMatrix * modelViewMatrix * vec4(position, 1.0)');
    set(m.uniforms);
  });
}
function build(north, h, F, site) {
  const low = north.lowSpec || (north.world.facadeQ ?? 1) < 1;
  const g = new THREE.Group(), mon = new THREE.Group();
  const b = new Builder(), bz = new Builder(), bd = new Builder(), gl = new Builder();
  const gy = heightAt(F.A[0], F.A[1]), yb = gy + YP, yt = yb + H_T, UT = F.UT;
  const R = rng(712);

  // ===== la torre =====
  const tb = (s0, s1, v0, v1, y0, y1, c, k) => boxUV(b, F, UT + s0, UT + s1, v0, v1, y0, y1, c, k);
  const TP = (s, y, v) => { const [x, z] = F.P(UT + s, v); return [x, y, z]; };
  // fuste: derecho abajo y con la espalda inclinada arriba
  tb(-4.0, 1.7, -2.1, 2.1, gy, yb + 7.6, GRIS, 0.84);
  hexa(b, [TP(-4.0, yb + 7.6, -2.1), TP(1.7, yb + 7.6, -2.1), TP(1.7, yb + 7.6, 2.1), TP(-4.0, yb + 7.6, 2.1)],
    [TP(-1.85, yt, -2.1), TP(1.7, yt, -2.1), TP(1.7, yt, 2.1), TP(-1.85, yt, 2.1)], col(GRIS, 0.97), col(GRIS));
  // pilastras, dintel y zócalo del frente
  for (const sg of [-1, 1]) tb(1.7, 1.85, sg * 1.68, sg * 2.1, yb, yt, '#c2bfb7', 0.86);
  tb(1.7, 1.85, -1.68, 1.68, yt - 0.34, yt, '#c2bfb7', 1);
  tb(1.7, 1.85, -1.68, 1.68, yb, yb + 0.5, '#bdbab2', 0.9);
  // aletas escalonadas a cada lado y la cuña blanca del fondo
  for (const sg of [-1, 1]) {
    const vv = (a, c) => (sg > 0 ? [a, c] : [-c, -a]);
    tb(-4.2, 0.6, ...vv(2.1, 2.8), gy, yb + 8.6, GRIS, 0.86);
    tb(-5.3, -0.9, ...vv(2.8, 3.5), gy, yb + 6.6, GRIS2, 0.86);
    tb(-6.2, -2.3, ...vv(3.5, 4.2), gy, yb + 4.9, GRIS, 0.86);
    tb(-4.3, -3.3, ...vv(4.2, 4.9), gy, yb + 4.3, BLANCO, 0.9);
    const [v0, v1] = vv(4.2, 4.9);
    hexa(b, [TP(-7.6, gy, v0), TP(-4.3, gy, v0), TP(-4.3, gy, v1), TP(-7.6, gy, v1)],
      [TP(-7.6, yb + 0.5, v0), TP(-4.3, yb + 4.3, v0), TP(-4.3, yb + 4.3, v1), TP(-7.6, yb + 0.5, v1)], col(BLANCO, 0.88), col(BLANCO));
    // ventanita de la cuña
    tb(-4.15, -3.6, ...(sg > 0 ? [4.9, 4.94] : [-4.94, -4.9]), yb + 3.0, yb + 3.5, '#3a3d42', 1);
  }
  // el sello del frente: un medallón liso
  {
    const N = [F.fx, F.fz], Rr = [-F.tx, -F.tz], O = TP(1.7, yb + 9.9, 0);
    disc(b, O, Rr, N, 0.92, 0.08, '#e9e6de');
    disc(b, O, Rr, N, 0.68, 0.11, '#3d5c9a');
    disc(b, O, Rr, N, 0.6, 0.13, '#e9e6de');
    disc(b, O, Rr, N, 0.34, 0.16, '#c9a43c', PRIM.cyl8);
  }
  // el recuadro de la base con su placa
  tb(1.7, 1.75, -0.95, 0.95, yb + 1.7, yb + 3.2, '#9f9c95', 0.96);
  {
    const [x, z] = F.P(UT + 1.77, 0);
    const s = h.sign('HÉROES DEL CENEPA', 1.5, 0.52, { bg: '#5d4526', fg: '#f0d68c', sub: '1995' });
    g.add(h.put(s, x, yb + 2.5, z, F.fx, F.fz));
  }

  // ===== el grupo de bronce y la bandera =====
  const [tx, tz] = F.P(UT, 0);
  const S = new Sculpt(bz, tx, tz, [F.fx, F.fz], 1995);
  const pole = bronzeGroup(S, yt);
  const flag = makeFlag(S, pole);
  g.add(flag.mesh);
  if (site) site.anim = flag.anim;

  // ===== el muro curvo, la jardinera, las letras y los medallones =====
  const yw = yb + H_WALL, wall = { 1: new Builder(), '-1': new Builder() }; // cada tramo aparte, para iluminarlo de noche
  for (const sg of [1, -1]) {
    const t0 = sg * TH0, t1 = sg * TH1;
    prism(wall[sg], arcRing(F, R_WALL - T_WALL / 2, R_WALL + T_WALL / 2, t0, t1, low ? 10 : 16), gy, yw, MURO, '#b9bab6', 0.88);
    prism(wall[sg], arcRing(F, R_WALL - T_WALL / 2 - 0.05, R_WALL + T_WALL / 2 + 0.05, t0, t1, low ? 10 : 16), yw, yw + 0.12, '#b9bab6');
    // jardinera blanca con su tierra y los arbustos
    const p0 = sg * 14.6 * D;
    prism(bd, arcRing(F, R_PL, R_WALL - T_WALL / 2, p0, t1, low ? 10 : 16), yb, yb + 0.6, '#e4e1d8', '#e4e1d8', 0.93);
    prism(bd, arcRing(F, R_PL + 0.2, R_WALL - T_WALL / 2, p0, t1, low ? 10 : 16), yb + 0.6, yb + 0.63, '#4d3f33');
    for (let a = 17 * D; a < 84 * D; a += (low ? 5.2 : 2.6) * D) {
      const [x, z] = F.Q(R_PL + 0.95 + (R() - 0.5) * 0.3, sg * a), s = 0.85 + R() * 0.35, purple = R() < 0.55;
      bd.addGeometry(PRIM.ico, M(x, yb + 0.62 + 0.28 * s, z, 1.1 * s, 0.75 * s, 1.1 * s, R() * 3), purple ? '#5c2f4b' : '#3f7d37');
    }
    // astas vacías, dentro de la jardinera
    for (let a = 24; a <= 84; a += low ? 20 : 10) {
      const [x, z] = F.Q(R_PL + 0.55, sg * a * D);
      bd.addGeometry(PRIM.cyl6, M(x, yb + 0.6 + 3.2, z, 0.11, 6.4, 0.11), '#e9e9e5');
      bd.addGeometry(PRIM.sphere, M(x, yb + 0.6 + 6.45, z, 0.2, 0.2, 0.2), '#d8d2b8');
    }
    // remate a cada punta de las gradas
    boxUV(bd, F, -1.9, 2.4, ...(sg > 0 ? [19.4, 22.4] : [-22.4, -19.4]), gy, yb + 0.55, '#a9a7a0', 0.9);
  }
  // FUERZAS ARMADAS en relieve azul, en el tramo sur del muro (se lee desde la plaza)
  {
    const TXT = 'FUERZAS ARMADAS', Rin = R_WALL - T_WALL / 2, hL = 1.15, wL = 0.78, sc = hL / 6;
    const pitch = 1.45 / Rin, th0 = 50.75 * D + (pitch * (TXT.length - 1)) / 2;
    for (let i = 0; i < TXT.length; i++) {
      const L = FONT[TXT[i]];
      if (!L) continue;
      const th = th0 - i * pitch, { R: Rr, N } = wallBasis(F, th), [x, z] = F.Q(Rin, th);
      const O = [x, yb + 1.62, z]; // por encima de los arbustos
      for (const [x0, y0, x1, y1] of L) stroke(bd, O, Rr, N, (x0 - 2) * (wL / 4), y0 * sc, (x1 - 2) * (wL / 4), y1 * sc, 0.16, 0.07, AZUL);
    }
  }
  // tres medallones lisos en el tramo norte
  for (const [a, c1, c2] of [[-30, '#3d5c9a', '#c9a43c'], [-50, '#6d8fc0', '#e9e6de'], [-70, '#27406e', '#b9bcc0']]) {
    const th = a * D, { R: Rr, N } = wallBasis(F, th), [x, z] = F.Q(R_WALL - T_WALL / 2, th), O = [x, yb + 2.0, z];
    disc(wall[-1], O, Rr, N, 0.82, 0.06, '#e9e6de');
    disc(wall[-1], O, Rr, N, 0.62, 0.09, c1);
    disc(wall[-1], O, Rr, N, 0.3, 0.12, c2, PRIM.cyl8);
  }

  // ===== las contrahuellas de las gradas =====
  for (let k = 0; k < 3; k++) {
    const u = k * STEP, y1 = yb - k * 0.15, y0 = y1 - 0.15 - (k === 2 ? 0.02 : 0);
    const [ax, az] = F.P(u, -R_EDGE), [bx, bz] = F.P(u, R_EDGE), c = col('#8b5140');
    face(bd, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [c], [F.fx, 0, F.fz]);
  }

  // ===== faroles =====
  // de dos brazos con globos, a cada lado de la torre y en los remates de las gradas
  const globe = (x, z, y0, hh, ax, az) => {
    bd.addGeometry(PRIM.cyl6, M(x, y0 + hh / 2, z, 0.16, hh, 0.16), '#2f3438');
    bd.addGeometry(PRIM.box, M(x, y0 + hh - 0.25, z, 2.3, 0.08, 0.08, -Math.atan2(az, ax)), '#2f3438');
    for (const s of [-1, 1]) gl.addGeometry(PRIM.sphere, M(x + ax * 1.15 * s, y0 + hh - 0.02, z + az * 1.15 * s, 0.5, 0.5, 0.5), '#fff1c8');
    gl.addGeometry(PRIM.sphere, M(x, y0 + hh + 0.22, z, 0.42, 0.42, 0.42), '#fff1c8');
  };
  for (const sg of [1, -1]) {
    const th = sg * 19 * D, { R: Rr } = wallBasis(F, th), [x, z] = F.Q(R_PL + 0.9, th);
    globe(x, z, yb + 0.6, 5.8, Rr[0], Rr[1]);
    const [px, pz] = F.P(0.25, sg * 20.9);
    globe(px, pz, yb + 0.55, 4.6, F.tx, F.tz);
    // poste alto detrás del muro, con el foco hacia la plaza
    for (const a of low ? [34] : [34, 66]) {
      const t2 = sg * a * D, { N } = wallBasis(F, t2), [mx, mz] = F.Q(R_WALL + 1.3, t2);
      bd.addGeometry(PRIM.cyl6, M(mx, gy + 5.2, mz, 0.2, 10.4, 0.2), '#3a3f44');
      bd.addGeometry(PRIM.box, M(mx + N[0] * 0.8, gy + 10.3, mz + N[1] * 0.8, 1.7, 0.1, 0.12, -Math.atan2(N[1], N[0])), '#3a3f44');
      gl.addGeometry(PRIM.box, M(mx + N[0] * 1.6, gy + 10.2, mz + N[1] * 1.6, 0.8, 0.14, 0.36, -Math.atan2(N[1], N[0])), '#fff2c8');
    }
  }
  // reflectores al pie de la torre
  for (const v of [-1.3, 1.3]) { const [x, z] = F.P(UT + 3.4, v); gl.addGeometry(PRIM.box, M(x, yb + 0.12, z, 0.5, 0.24, 0.5), '#fff2c8'); }

  // ===== palmeras y el árbol grande, en las cuñas de césped =====
  const palms = [
    [-629.6, -6606, 1.05], [-620.2, -6602.5, 0.95], [-612.6, -6596, 1.1], [-605.5, -6592.6, 0.9], [-616, -6590.2, 1.0], // noreste
    [-616.7, -6555.6, 1.0], [-609.7, -6547.5, 1.1], [-615, -6542.8, 0.92], [-637.8, -6549.5, 1.0], // sureste
    [-657, -6549.5, 1.05], [-661.5, -6555, 0.95], [-651.5, -6602.5, 1.0], [-660.5, -6595.8, 1.08], // puntas del oeste
  ];
  for (const [x, z, s] of palms) palm(bd, x + F.dx, gy, z + F.dz, s);
  for (const a of low ? [-40, 40] : [-58, -40, -22, 22, 40, 58]) { const [x, z] = F.Q(23.3, a * D); palm(bd, x, gy, z, 0.92 + R() * 0.2); }
  {
    const x = -626.5 + F.dx, z = -6544.5 + F.dz;
    bd.addGeometry(PRIM.cyl8, M(x, gy + 2.6, z, 0.9, 5.2, 0.9), '#5f4c39');
    for (const [ox, oy, oz, s] of [[0, 7.2, 0, 9.5], [2.6, 6.2, 1.4, 6.5], [-2.4, 6.4, -1.6, 6.8], [0.6, 6, -2.8, 6], [-1, 8.6, 1.2, 6]]) bd.addGeometry(PRIM.ico, M(x + ox, gy + oy, z + oz, s, s * 0.72, s, ox), R() < 0.5 ? '#3f7a35' : '#4a8a3e');
  }

  mon.add(local(north.mesh(b), F), local(north.mesh(bz), F));
  g.add(mon);
  floodlight(mon); // de noche los reflectores suben por la torre y el bronce (noche.js)
  overlay(mon, () => {});
  // y otros, desde la jardinera, bañan el muro: el centro de la luz va detrás del tramo, para que alumbre la cara de la plaza
  for (const sg of [1, -1]) {
    const gw = new THREE.Group(), [cx, cz] = F.Q(R_WALL + 26, sg * 50 * D);
    gw.add(local(north.mesh(wall[sg]), F));
    g.add(gw);
    floodlight(gw);
    overlay(gw, (u) => { u.uC.value.set(cx, yb, cz); u.uH.value = 4.2; u.uR.value = 110; u.uTint.value.multiplyScalar(0.8); });
  }
  g.add(north.mesh(bd));
  g.add(new THREE.Mesh(gl.build(), glowMat));
  return g;
}
