// Las Peñas, los cerros Santa Ana y del Carmen y las torres de Puerto Santa Ana, modelados a mano
// (formas simplificadas, sin logos). Cada lugar va donde lo pone OpenStreetMap:
// - La Perla (noria del Malecón), el faro del Cerro Santa Ana y el Sagrado Corazón de Jesús del Cerro del
//   Carmen: rehacen los modelos de landmarks.js en el mismo punto (perlaModel, faroModel, sagradoModel).
// - El Fortín del Cerro (museo naval, en la cima del Santa Ana) y el Fortín La Planchada (al pie, donde
//   empieza la calle Numa Pompilio Llona), con sus cañones mirando al río.
// - La calle Numa Pompilio Llona con su piso de piedra.
// - El MAAC, el campus Las Peñas de la ESPOL, The Point (la torre retorcida), Maxximus (la más alta de
//   Guayaquil, frente a The Point), Yoo Guayaquil y las seis torres curvas de The Hills.
// Lo que no se pudo confirmar (formas del MAAC, de Maxximus y de los edificios de la ESPOL, colores) es
// diseño propio. Como en north.js, cada lugar nuevo se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, box, cyl, addPrism, addRibbon, addFlatPolygon } from './geom.js';
import { glowMat, lighthouseMat, NIGHT } from './fx.js';
import { heightAt } from './terrain.js';

const TAU = Math.PI * 2;
const plainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const SPH = new THREE.IcosahedronGeometry(0.5, 2);

// ---------- huellas (coordenadas del juego, de los datos del mapa) ----------
const RING = {
  // OSM way 431946020 «The Point» (torre de 137 m, 36 pisos)
  point: [806.9, -1495.5, 809.5, -1497, 812.5, -1497.8, 815.1, -1498.1, 817.2, -1497.9, 818.6, -1497.2, 820.3, -1495.8, 822.2, -1493.6, 829.1, -1483.4, 829.7, -1481.7, 830, -1479.8, 829.8, -1478, 829.6, -1475.8, 829.2, -1474.1, 828.2, -1472.3, 827.1, -1470.8, 812.8, -1461.1, 811.6, -1460.6, 810.1, -1460.3, 808.7, -1460.2, 806.8, -1460.5, 805, -1461.3, 803.6, -1462.5, 802, -1464.4, 797.4, -1463, 786.1, -1490.2, 790.6, -1494.4, 792, -1494.1, 794.1, -1493.1, 795.9, -1492.6, 798.4, -1492.9],
  // OSM way 1532788329 «Maxximus Guayaquil City Center» (en construcción)
  maxximus: [864.5, -1418.9, 814.6, -1395.4, 800.1, -1368.2, 764.6, -1384.1, 775.1, -1409.8, 782.9, -1428.1, 794.9, -1431.6, 845.7, -1452.9],
  // OSM way 1055019879 «MAAC»
  maac: [884.5, -792.6, 891.3, -791.3, 899.5, -788.6, 905.1, -784.5, 909.2, -779.9, 911.4, -775.4, 912.7, -766.1, 911.4, -758.1, 908.1, -751.3, 902.2, -746.9, 903.5, -742.4, 877, -733.7, 862.3, -786.4],
  // el edificio del museo naval en la cima del Cerro Santa Ana (OSM node 891132575 «Museo Naval El Fortín»)
  fortin: [858.1, -1144.7, 861.5, -1158.5, 892.6, -1156.6, 882.8, -1141.2],
  // plazoleta semicircular de La Planchada (OSM node 4979514442 «Fortín La Planchada»)
  planchada: [841, -867.6, 847, -863.6, 855.5, -862.9, 864.3, -864.1, 864.2, -862.7, 863.8, -860.5, 862, -857.9, 859, -856, 855.2, -854.4, 850.9, -853.9, 847.1, -855, 844.8, -857.3, 843, -859.4, 841.7, -863.1],
  // terrenos de OSM (landuse): way 1456366563 «Yoo Gye» y way 1456366562 «The Hills»
  yoo: [652.1, -1671, 750.3, -1707.5, 770.5, -1654, 733, -1642.1, 727.3, -1646.2, 718.6, -1647.4, 705, -1644, 697.7, -1640.9, 697.5, -1633.3, 698.7, -1629.2, 697.3, -1626.1, 670.2, -1615.6],
  hills: [627.7, -1903.7, 665.2, -1810.6, 758.1, -1841.2, 779.7, -1885.8, 776.3, -1935.2, 764.9, -1957.3],
};
// edificios del campus Las Peñas de la ESPOL (OSM way 1055883563) sin nombre: [huella, altura]
const ESPOL = [
  [[666.6, -748.9, 679, -743.5, 664.9, -705.1, 651.1, -710.6], 20.2],
  [[648.9, -710, 578.6, -737.2, 594, -776.4, 634.2, -760.6, 658, -751, 664.2, -749.1], 13.8],
  [[663.1, -899.3, 668.5, -895.6, 663.5, -887.4, 647.7, -895.8, 656.7, -916.7], 10.6],
  [[728.2, -903.2, 720.5, -882.3, 701.4, -877.2, 668.5, -895.6, 663.1, -899.3, 656.7, -916.7, 666.2, -934], 7.4],
  [[629.8, -834.1, 654.9, -823, 637.9, -785.1, 612.8, -796.2], 29.8],
  [[653.8, -824.8, 657.8, -833, 688.2, -818.1, 684.1, -810], 17],
  [[642.1, -855.9, 658.1, -848, 650.2, -832, 634.1, -839.9], 10.6],
];
// calle Numa Pompilio Llona (OSM ways 35037023 y 380630553, este con piso de piedra)
const PLAN_C = [852.8, -864.5]; // centro del semicírculo de La Planchada
const NUMA = [841.6, -870.5, 847.7, -865.8, 855.1, -864.5, 861.7, -865.6, 864, -866.7, 868, -868.4, 884.6, -875.9, 895.4, -882.4, 909.5, -895.3, 926.5, -911.8, 929.7, -916.6, 930.3, -919.6, 931.9, -935.7, 932.7, -939.3, 935.1, -944.5, 937.7, -950.7, 942.1, -958, 946.6, -964, 949.7, -966.9, 971.2, -983.3, 992.5, -998, 1011.9, -1017.9, 1029.1, -1048.8, 1030.5, -1051.2, 1032.2, -1052, 1035.3, -1051.9, 1044, -1047];

// ---------- utilidades ----------
function signedArea(p) {
  let a = 0; const n = p.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  return a / 2;
}
// anillo con área positiva (como lo esperan las paredes de addPrism)
function pos(p) {
  if (signedArea(p) >= 0) return p;
  const o = [];
  for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]);
  return o;
}
function centroid(p) { let x = 0, z = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / n, z / n]; }
// puntos locales (u, v) girados a (en sentido antihorario visto desde arriba, como rotation.y) y movidos a (cx, cz)
function place(pts, cx, cz, a) {
  const c = Math.cos(a), s = Math.sin(a), o = [];
  for (const [u, v] of pts) o.push(cx + u * c + v * s, cz - u * s + v * c);
  return pos(o);
}
// rectángulo de esquinas redondeadas (seg = 1 da esquinas ochavadas)
function rrect(cx, cz, L, W, r, a = 0, seg = 3) {
  const hx = L / 2 - r, hz = W / 2 - r, pts = [];
  for (const [ox, oz, a0] of [[hx, hz, 0], [-hx, hz, Math.PI / 2], [-hx, -hz, Math.PI], [hx, -hz, 1.5 * Math.PI]]) {
    for (let k = 0; k <= seg; k++) { const t = a0 + (k / seg) * (Math.PI / 2); pts.push([ox + Math.cos(t) * r, oz + Math.sin(t) * r]); }
  }
  return place(pts, cx, cz, a);
}
function scaleRing(p, cx, cz, k) { const o = []; for (let i = 0; i < p.length; i += 2) o.push(cx + (p[i] - cx) * k, cz + (p[i + 1] - cz) * k); return o; }
// sector de corona circular (torres curvas de The Hills): centro C, radios r0 < r1, ángulos t0..t1
function arcRing(cx, cz, r0, r1, t0, t1, n = 8) {
  const o = [];
  for (let k = 0; k <= n; k++) { const t = t0 + ((t1 - t0) * k) / n; o.push(cx + Math.cos(t) * r1, cz + Math.sin(t) * r1); }
  for (let k = n; k >= 0; k--) { const t = t0 + ((t1 - t0) * k) / n; o.push(cx + Math.cos(t) * r0, cz + Math.sin(t) * r0); }
  return pos(o);
}
// pieza alargada de a a z (cilindro de radio r0 en a y r1 en z)
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _m = new THREE.Matrix4();
const _cyl = new Map();
function limb(b, a, z, r0, r1, col, seg = 10, open = false) {
  _d.set(z[0] - a[0], z[1] - a[1], z[2] - a[2]);
  const len = _d.length();
  if (len < 1e-4) return;
  const key = (r1 / r0).toFixed(2) + ':' + seg + (open ? 'o' : '');
  let g = _cyl.get(key);
  if (!g) { g = new THREE.CylinderGeometry(r1 / r0, 1, 1, seg, 1, open); _cyl.set(key, g); }
  _q.setFromUnitVectors(_up, _d.divideScalar(len));
  _m.compose(new THREE.Vector3((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, (a[2] + z[2]) / 2), _q, new THREE.Vector3(r0, len, r0));
  b.addGeometry(g, _m, col);
}
// elipsoide de diámetros sx, sy, sz
function ell(b, x, y, z, sx, sy, sz, col, ry = 0, rx = 0) { b.addGeometry(SPH, M(x, y, z, sx, sy, sz, ry, rx), col); }
// lado de un anillo cuya normal exterior mira más en contra de (rx, rz)
function gateEdge(ring, rx, rz) {
  const n = ring.length / 2;
  let best = 0, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = ring[j * 2] - ring[i * 2], dz = ring[j * 2 + 1] - ring[i * 2 + 1], L = Math.hypot(dx, dz) || 1;
    const d = ((dz / L) * rx - (dx / L) * rz) / Math.hypot(rx, rz);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
// caja entre dos puntos del piso (muros), de grosor t y alto h desde y0
function wall(b, ax, az, bx, bz, y0, h, t, col) {
  const len = Math.hypot(bx - ax, bz - az);
  b.addGeometry(PRIM.box, M((ax + bx) / 2, y0 + h / 2, (az + bz) / 2, len, h, t, -Math.atan2(bz - az, bx - ax)), col);
}

// muro cortina: 4 paños de 3,6 m por 4 pisos de 3,2 m (la escala que usa addPrism con windows); la
// esquina de abajo a la izquierda es lisa para las partes sin ventanas. De noche se prenden algunas ventanas.
let _towerMat = null, _cobbleMat = null;
function towerMat() {
  if (_towerMat) return _towerMat;
  const mk = (lit) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = lit ? '#000000' : '#e6e8ea'; g.fillRect(0, 0, 128, 128);
    let s = 7;
    const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
      const x = k * 32 + 2, y = r * 32 + 2, on = R() < 0.32;
      if (lit) { if (on) { g.fillStyle = R() < 0.5 ? '#ffe3a8' : '#fff4dc'; g.fillRect(x + 1, y + 1, 28, 23); } continue; }
      const grd = g.createLinearGradient(x, y, x + 30, y + 26);
      grd.addColorStop(0, '#d7e6ee'); grd.addColorStop(0.55, '#a9c2cf'); grd.addColorStop(1, '#c4d6df');
      g.fillStyle = grd; g.fillRect(x, y, 29, 25);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  _towerMat = new THREE.MeshLambertMaterial({ map: mk(false), vertexColors: true, emissive: '#ffdca0', emissiveMap: mk(true), emissiveIntensity: 0 });
  return _towerMat;
}
// adoquines (piedra) para la Numa Pompilio Llona: 16 filas de 16 piedras en 8 x 8 m
function cobbleMat() {
  if (_cobbleMat) return _cobbleMat;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6d655b'; g.fillRect(0, 0, 256, 256);
  let s = 11;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let r = 0; r < 16; r++) for (let k = -1; k < 16; k++) {
    const x = k * 16 + (r % 2) * 8, y = r * 16, v = 120 + Math.floor(R() * 60);
    g.fillStyle = `rgb(${v + 12},${v + 4},${v - 8})`;
    g.beginPath();
    g.roundRect ? g.roundRect(x + 1.5, y + 1.5, 13, 13, 4) : g.rect(x + 1.5, y + 1.5, 13, 13);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _cobbleMat = new THREE.MeshLambertMaterial({ map: t, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return _cobbleMat;
}
// luces led de La Perla: más vivas de noche
const ledMat = new THREE.MeshBasicMaterial({ vertexColors: true });

// cañón de hierro sobre cureña de madera, apuntando hacia (dx, dz)
function cannon(b, x, y, z, dx, dz, k = 1) {
  const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  const ry = Math.atan2(dx, dz), tx = dz, tz = -dx; // tx,tz: al costado
  const wood = '#6b4a2e', iron = '#2b2b2b';
  b.addGeometry(PRIM.box, M(x, y + 0.42 * k, z, 1.0 * k, 0.5 * k, 2.1 * k, ry), wood);
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(x + tx * s * 0.42 * k, y + 0.75 * k, z, 0.14 * k, 0.6 * k, 1.7 * k, ry), wood);
    for (const f of [0.55, -0.6]) b.addGeometry(PRIM.cyl12, M(x + (tx * s * 0.62 + dx * f) * k, y + 0.38 * k, z + (tz * s * 0.62 + dz * f) * k, 0.76 * k, 0.16 * k, 0.76 * k, ry, 0, Math.PI / 2), wood);
  }
  const y0 = y + 1.02 * k;
  limb(b, [x - dx * 1.05 * k, y0 - 0.05 * k, z - dz * 1.05 * k], [x + dx * 1.75 * k, y0 + 0.14 * k, z + dz * 1.75 * k], 0.3 * k, 0.2 * k, iron, 10);
  ell(b, x - dx * 1.15 * k, y0 - 0.06 * k, z - dz * 1.15 * k, 0.34 * k, 0.34 * k, 0.34 * k, iron);
  limb(b, [x + dx * 1.6 * k, y0 + 0.13 * k, z + dz * 1.6 * k], [x + dx * 1.82 * k, y0 + 0.15 * k, z + dz * 1.82 * k], 0.26 * k, 0.26 * k, iron, 10);
}

// ======================= modelos que reemplazan a los de landmarks.js =======================

// ---------- La Perla: 57,5 m de alto, 36 cabinas, una vuelta cada 8 minutos, más de 1.400 luces led ----------
// el plano de la rueda (el eje x del modelo) va hacia (0.17, 0.985): casi de norte a sur, como el muelle
export const PERLA_RY = Math.atan2(-0.985, 0.17);
export function perlaModel(lm) {
  const g = new THREE.Group();
  const b = new Builder(), gl = new Builder();
  const steel = '#eef1f3', base = '#d4ccbb';
  const HUB = 31.2, R = 26; // el aro llega a ~57 m; las cabinas cuelgan por dentro del aro
  // plataforma de embarque, boletería y rampas
  box(b, 0, 0, 0, 36, 0.9, 16, base);
  box(b, 0, 0.9, 6, 12, 3.2, 3.6, '#f4f4f0');
  box(b, 0, 4.1, 6, 12.8, 0.35, 4.4, '#2f6fa8');
  box(b, 0, 0.9, -1.2, 9, 1.2, 4.4, '#e1dacb');
  for (const sx of [-1, 1]) box(b, sx * 9, 0.9, -1.2, 9, 0.5, 4.4, '#e1dacb');
  // patas en A a cada lado del eje, con riostras
  const footX = 14, footZ = 6.4, topZ = 2.7;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      limb(b, [sx * footX, 0.9, sz * footZ], [0, HUB, sz * topZ], 0.62, 0.48, steel, 10);
      box(b, sx * footX, 0, sz * footZ, 2.2, 1.6, 2.2, '#c9c1b0');
    }
    for (const t of [0.3, 0.58]) {
      const x = footX * (1 - t), y = 0.9 + (HUB - 0.9) * t, zz = sz * (footZ + (topZ - footZ) * t);
      limb(b, [-x, y, zz], [x, y, zz], 0.22, 0.22, steel, 8);
    }
  }
  for (const sx of [-1, 1]) limb(b, [sx * footX, 0.9, -footZ], [sx * footX * 0.62, 12, footZ * 0.8], 0.16, 0.16, steel, 6);
  g.add(lm.mesh(b));
  // la rueda: dos aros con celosía, rayos de cable, cubo y luces led de colores
  const wb = new Builder(), led = new Builder();
  limb(wb, [0, 0, -3.2], [0, 0, 3.2], 1.5, 1.5, '#d8dde1', 16);
  for (const zz of [-3.4, 3.4]) wb.addGeometry(PRIM.cyl16, M(0, 0, zz, 2.6, 0.5, 2.6, 0, Math.PI / 2), steel);
  const seg = 48, ringZ = 1.7, Ri = R - 1.6;
  const pt = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  const col = new THREE.Color();
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, a2 = ((i + 1) / seg) * TAU, am = (a + a2) / 2;
    for (const zz of [-ringZ, ringZ]) {
      limb(wb, pt(a, R, zz), pt(a2, R, zz), 0.32, 0.32, steel, 6, true);
      limb(wb, pt(a, Ri, zz), pt(a2, Ri, zz), 0.2, 0.2, steel, 6, true);
      limb(wb, pt(a, R, zz), pt(am, Ri, zz), 0.1, 0.1, steel, 4, true);
      // led en el aro exterior (arcoíris que da la vuelta)
      col.setHSL(i / seg, 0.85, 0.6);
      limb(led, pt(a, R + 0.34, zz), pt(a2, R + 0.34, zz), 0.09, 0.09, col.clone(), 4, true);
    }
    limb(wb, pt(a, R, -ringZ), pt(a, R, ringZ), 0.14, 0.14, steel, 4, true);
    limb(wb, pt(a, R, -ringZ), pt(am, R, ringZ), 0.08, 0.08, steel, 4, true);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    for (const zz of [-ringZ, ringZ]) {
      limb(wb, pt(a, 2.2, zz * 1.8), pt(a, Ri, zz), 0.07, 0.07, '#cfd5da', 4, true);
      col.setHSL(((i / 36) * 3) % 1, 0.9, 0.62);
      limb(led, pt(a, 2.6, zz * 1.8), pt(a, Ri - 0.4, zz), 0.06, 0.06, col.clone(), 4, true);
    }
  }
  const wheel = new THREE.Group();
  wheel.position.y = HUB;
  wheel.add(lm.mesh(wb));
  const ledMesh = new THREE.Mesh(led.build(), ledMat);
  wheel.add(ledMesh);
  g.add(wheel);
  // cabinas (siempre derechas): cápsula blanca con vidrio, colgada de un soporte
  const cb = new Builder();
  cb.addGeometry(PRIM.box, M(0, -0.55, 0, 0.14, 1.1, 0.14), '#9aa3aa');
  limb(cb, [0, -1.15, -1.0], [0, -1.15, 1.0], 0.12, 0.12, '#9aa3aa', 6);
  cb.addGeometry(PRIM.cyl16, M(0, -2.55, 0, 2.3, 2.2, 2.3), '#f7f8f8');
  cb.addGeometry(PRIM.cyl16, M(0, -2.45, 0, 2.36, 1.2, 2.36), '#4d7a99');
  cb.addGeometry(PRIM.hemi, M(0, -1.45, 0, 2.3, 1.0, 2.3), '#f7f8f8');
  cb.addGeometry(PRIM.hemi, M(0, -3.65, 0, 2.3, 0.9, 2.3, 0, Math.PI), '#e2e6e8');
  const N = 36;
  const gond = new THREE.InstancedMesh(cb.build(), plainMat, N);
  g.add(gond);
  // focos de la plataforma
  for (const sx of [-1, 1]) gl.addGeometry(PRIM.box, M(sx * 5, 3.8, 7.85, 2.6, 1.2, 0.1), '#ffe2a0');
  g.add(lm.glow(gl));
  let ang = 0;
  const tmp = new THREE.Matrix4();
  lm.anim.push((dt) => {
    ang += dt * (TAU / 480); // 8 minutos por vuelta
    wheel.rotation.z = ang;
    for (let i = 0; i < N; i++) {
      const a = ang + (i / N) * TAU;
      tmp.makeTranslation(Math.cos(a) * (Ri - 0.2), HUB + Math.sin(a) * (Ri - 0.2), 0);
      gond.setMatrixAt(i, tmp);
    }
    gond.instanceMatrix.needsUpdate = true;
    const k = 0.32 + 0.68 * NIGHT.value;
    ledMat.color.setRGB(k, k, k);
  });
  return g;
}

// ---------- Faro del Cerro Santa Ana: 18,75 m, franjas celestes y blancas, mirador arriba ----------
export function faroModel(lm) {
  const b = new Builder(), gl = new Builder();
  const cel = '#58a7dd', wht = '#f7f7f2', stone = '#cdbf9f';
  // explanada: piso de piedra con borde, bancas y jardineras (la cima queda plana en el relieve)
  b.addGeometry(PRIM.cyl16, M(0, 0.2, 0, 34, 0.4, 34), '#d9cfba');
  b.addGeometry(PRIM.cyl16, M(0, 0.25, 0, 14, 0.42, 14), '#c8b99a');
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU, a2 = ((k + 1) / 16) * TAU;
    if (k === 4 || k === 12) continue; // entradas
    wall(b, Math.cos(a) * 17, Math.sin(a) * 17, Math.cos(a2) * 17, Math.sin(a2) * 17, 0.3, 0.9, 0.45, stone);
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.26;
    box(b, Math.cos(a) * 11, 0.4, Math.sin(a) * 11, 2.4, 0.45, 0.6, '#8a6a48', -a + Math.PI / 2);
    cyl(b, Math.cos(a + 0.5) * 12.5, 0.4, Math.sin(a + 0.5) * 12.5, 1.1, 0.6, stone, 10);
    b.addGeometry(PRIM.ico, M(Math.cos(a + 0.5) * 12.5, 1.5, Math.sin(a + 0.5) * 12.5, 1.6, 1.4, 1.6), '#4f7d3c');
  }
  // basamento con puerta
  box(b, 0, 0.4, 0, 5.6, 1.4, 5.6, stone);
  box(b, 0, 1.8, 0, 4.8, 0.3, 4.8, '#e3d9c3');
  // torre: 7 franjas, apenas cónica
  const r0 = 2.05, r1 = 1.62, y0 = 2.1, y1 = 15.3, nb = 7;
  for (let i = 0; i < nb; i++) {
    const ya = y0 + ((y1 - y0) * i) / nb, yb = y0 + ((y1 - y0) * (i + 1)) / nb;
    const ra = r0 + ((r1 - r0) * i) / nb, rb = r0 + ((r1 - r0) * (i + 1)) / nb;
    cyl(b, 0, ya, 0, ra, yb - ya, i % 2 ? cel : wht, 16, rb);
  }
  // puerta y ventanitas en espiral (la escalera va por dentro)
  box(b, 0, 2.1, r0 - 0.05, 1.1, 2.1, 0.2, '#3b3b3b');
  for (let k = 0; k < 5; k++) {
    const a = 1.2 + k * 1.3, y = 4.5 + k * 2.1, r = r0 - ((r1 - r0) * (y - y0)) / (y0 - y1) + 0.03;
    b.addGeometry(PRIM.box, M(Math.sin(a) * r, y, Math.cos(a) * r, 0.5, 0.8, 0.1, a), '#2e3a44');
  }
  // mirador: balcón con baranda
  cyl(b, 0, 15.3, 0, 2.85, 0.3, wht, 16);
  for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; cyl(b, Math.cos(a) * 2.7, 15.6, Math.sin(a) * 2.7, 0.04, 1.0, '#333333', 4); }
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * TAU, a2 = ((k + 1) / 20) * TAU;
    limb(b, [Math.cos(a) * 2.7, 16.6, Math.sin(a) * 2.7], [Math.cos(a2) * 2.7, 16.6, Math.sin(a2) * 2.7], 0.05, 0.05, '#333333', 4);
  }
  // linterna con montantes, techo rojo y veleta
  cyl(b, 0, 15.6, 0, 1.4, 0.5, wht, 16);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; cyl(b, Math.cos(a) * 1.25, 16.1, Math.sin(a) * 1.25, 0.06, 1.7, '#2a2a2a', 4); }
  cyl(b, 0, 17.8, 0, 1.55, 0.18, '#b33a2b', 16);
  b.addGeometry(PRIM.cone8, M(0, 18.35, 0, 3.0, 0.9, 3.0), '#b33a2b');
  b.addGeometry(PRIM.sphere, M(0, 18.85, 0, 0.32, 0.32, 0.32), '#b33a2b');
  b.addGeometry(PRIM.box, M(0, 18.95, 0, 0.05, 0.25, 0.7), '#222222');
  // asta con la bandera de Guayaquil (franjas celeste y blanco con estrellas)
  cyl(b, 10, 0.4, -8, 0.12, 12, '#d0d0d0', 6);
  for (let i = 0; i < 5; i++) box(b, 11.6, 10 + i * 0.36, -8, 3, 0.36, 0.05, i % 2 ? '#ffffff' : '#5aa9e6');
  for (const sx of [-0.8, 0, 0.8]) box(b, 11.6 + sx, 10.78, -8, 0.24, 0.24, 0.07, '#ffffff');
  const o = lm.mesh(b);
  gl.addGeometry(PRIM.cyl16, M(0, 16.95, 0, 2.3, 1.6, 2.3), '#fff6c8');
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.26; gl.addGeometry(PRIM.box, M(Math.cos(a) * 16.5, 1.5, Math.sin(a) * 16.5, 0.35, 0.35, 0.35), '#fff2c8'); }
  o.add(lm.glow(gl));
  const beam = new THREE.Group();
  beam.position.y = 16.95;
  for (const s of [0, Math.PI]) {
    const pg = new THREE.PlaneGeometry(26, 120);
    pg.rotateX(-Math.PI / 2);
    pg.translate(0, 0, -62);
    const m = new THREE.Mesh(pg, lighthouseMat);
    m.rotation.y = s;
    m.renderOrder = 3;
    beam.add(m);
  }
  o.add(beam);
  lm.anim.push((dt) => { beam.rotation.y += dt * 0.9; });
  return o;
}

// ---------- Sagrado Corazón de Jesús (Cerro del Carmen): 27,2 m, estatua de 15,6 m sobre 11,6 m ----------
// mira hacia el centro de la ciudad (el modelo mira a +z; landmarks.js lo gira con SAGRADO_RY)
export const SAGRADO_RY = Math.atan2(327, 1270);
export function sagradoModel(lm) {
  const b = new Builder(), gl = new Builder();
  const wht = '#f2f0ea', shade = '#e2ded4', stone = '#d7d0c0';
  // plazoleta con balaustrada (la cima queda plana en el relieve)
  b.addGeometry(PRIM.cyl16, M(0, 0.25, 0, 25, 0.5, 25), stone);
  for (let k = 0; k < 24; k++) {
    if (k === 6) continue; // la subida
    const a = (k / 24) * TAU, a2 = ((k + 1) / 24) * TAU;
    wall(b, Math.cos(a) * 12.1, Math.sin(a) * 12.1, Math.cos(a2) * 12.1, Math.sin(a2) * 12.1, 0.5, 0.18, 0.4, '#ece8de');
    wall(b, Math.cos(a) * 12.1, Math.sin(a) * 12.1, Math.cos(a2) * 12.1, Math.sin(a2) * 12.1, 1.35, 0.15, 0.45, '#ece8de');
    for (let j = 0; j < 4; j++) { const t = a + ((a2 - a) * (j + 0.5)) / 4; cyl(b, Math.cos(t) * 12.1, 0.68, Math.sin(t) * 12.1, 0.12, 0.67, '#ece8de', 6, 0.08); }
  }
  // pedestal de 11,6 m: gradas, fuste con cornisa y plinto
  box(b, 0, 0.5, 0, 8.4, 0.6, 8.4, shade);
  box(b, 0, 1.1, 0, 7.2, 0.6, 7.2, shade);
  box(b, 0, 1.7, 0, 6.0, 1.2, 6.0, '#e8e3d8');
  box(b, 0, 2.9, 0, 4.4, 6.9, 4.4, wht);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) box(b, sx * 2.2, 2.9, sz * 2.2, 0.5, 6.9, 0.5, shade);
  box(b, 0, 9.8, 0, 5.2, 0.7, 5.2, shade);
  box(b, 0, 10.5, 0, 3.8, 1.1, 3.8, wht);
  // placa al frente
  box(b, 0, 5.2, 2.22, 2.4, 1.3, 0.08, '#8c7a55');
  // estatua (15,6 m): túnica, manto, brazos abiertos hacia abajo, cabeza y corazón
  const B0 = 11.6;
  limb(b, [0, B0, 0], [0, B0 + 8.2, 0], 2.35, 1.6, wht, 16); // túnica
  ell(b, 0, B0 + 0.4, 1.4, 1.5, 0.8, 1.1, shade); // pies bajo la túnica
  limb(b, [0, B0 + 7.6, -0.15], [0, B0 + 11.4, -0.1], 1.62, 1.55, wht, 16); // pecho
  ell(b, 0, B0 + 11.4, -0.05, 4.4, 1.5, 2.6, wht); // hombros
  // manto: cae por la espalda y se abre a los lados
  limb(b, [0, B0 + 0.6, -0.9], [0, B0 + 11.2, -0.75], 1.9, 1.5, shade, 12);
  for (const s of [-1, 1]) limb(b, [s * 1.6, B0 + 11.0, 0.2], [s * 1.9, B0 + 3.2, 0.9], 0.45, 0.75, shade, 8);
  // cuello, cabeza, cabello y barba
  limb(b, [0, B0 + 11.8, 0], [0, B0 + 12.6, 0], 0.55, 0.5, wht, 10);
  ell(b, 0, B0 + 13.55, 0.05, 1.45, 1.85, 1.6, wht);
  ell(b, 0, B0 + 13.6, -0.35, 1.65, 2.05, 1.4, shade); // cabello largo
  ell(b, 0, B0 + 12.85, 0.45, 0.95, 0.9, 0.8, shade); // barba
  ell(b, 0, B0 + 14.35, 0.02, 1.55, 0.6, 1.55, shade);
  // brazos abiertos, un poco hacia adelante, con mangas anchas y manos con las palmas al frente
  for (const s of [-1, 1]) {
    const sh = [s * 2.0, B0 + 11.25, 0], el = [s * 3.9, B0 + 9.9, 0.6], wr = [s * 5.6, B0 + 8.7, 1.25];
    limb(b, sh, el, 0.72, 0.62, wht, 10);
    ell(b, el[0], el[1], el[2], 1.2, 1.2, 1.2, wht);
    limb(b, el, wr, 0.62, 0.95, shade, 10); // manga que se abre
    ell(b, wr[0] + s * 0.55, wr[1] - 0.3, wr[2] + 0.15, 0.45, 1.25, 0.95, wht, 0, 0);
  }
  // Sagrado Corazón (rojo) y su resplandor
  ell(b, 0, B0 + 10.35, 1.5, 0.9, 0.95, 0.55, '#b9322c');
  gl.addGeometry(PRIM.cone8, M(0, B0 + 11.05, 1.5, 0.35, 0.6, 0.35), '#ffcf7a');
  // focos al pie del pedestal
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; gl.addGeometry(PRIM.box, M(Math.cos(a) * 6.2, 0.7, Math.sin(a) * 6.2, 0.6, 0.35, 0.6), '#fff2c8'); }
  // de noche los focos la iluminan: el monumento se ve claro sobre el cerro
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#fff1d6', emissiveIntensity: 0 });
  lm.anim.push(() => { lit.emissiveIntensity = NIGHT.value * 0.4; });
  const o = lm.mesh(b, lit);
  o.add(lm.glow(gl));
  return o;
}

// ======================= lugares nuevos =======================
export class Penas {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    this.lm = lm; this.w = w;
    const info = (key, name, desc, x, z, r, extra = {}) => {
      const i = lm.info.find((q) => q.key === key);
      if (i) Object.assign(i, { name, desc, x, z, r, ...extra });
      else lm.info.push({ key, name, desc, r, x, z, ...extra });
    };
    // punto de partida de ?en= (main.js le suma 25 m en x y z)
    const start = (keys, x, z) => { for (const k of keys) lm.pos[k] = [x - 25, z - 25]; };
    // las ventanas de las torres se prenden de noche
    const tm = towerMat();
    lm.anim.push(() => { tm.emissiveIntensity = NIGHT.value * 0.85; });
    const hide = (x, z) => w.exclusions.push({ x, z, r: 1.6 }); // centro exacto del edificio genérico que se reemplaza

    // ---------- los tres que ya estaban (modelos nuevos en landmarks.js) ----------
    const F = lm.pos.faro, S = lm.pos.sagrado, P = lm.pos.perla;
    info('faro', 'Faro del Cerro Santa Ana', 'El faro mirador de 18,75 m, con franjas celestes y blancas, en la cima de Las Peñas: al final de la escalinata de 444 escalones, junto a la capilla y al Fortín del Cerro.', F[0], F[1], 45);
    start(['faro', 'cerrosantaana', 'santaana'], F[0] - 10, F[1] + 9);
    info('sagrado', 'Sagrado Corazón de Jesús', 'El monumento al Sagrado Corazón de Jesús, de 27 m, en la cima del Cerro del Carmen: la estatua de brazos abiertos mira hacia el centro de la ciudad.', S[0], S[1], 60, { short: 'Sagrado Corazón' });
    start(['sagrado', 'sagradocorazon', 'cerrodelcarmen'], S[0] + Math.sin(SAGRADO_RY) * 9, S[1] + Math.cos(SAGRADO_RY) * 9);
    info('perla', 'La Perla', 'La noria del Malecón 2000 junto al río Guayas: 57,5 m de alto, 36 cabinas y más de 1.400 luces led. Una vuelta dura unos 8 minutos.', P[0], P[1], 50);
    start(['perla', 'noria'], P[0] - 6, P[1] + 22);

    // ---------- Fortín del Cerro (museo naval, cima del Santa Ana) ----------
    const FR = pos(RING.fortin), [fx, fz] = centroid(FR);
    hide(873.75, -1150.25);
    hide(887.42, -1141.53); // una casa de relleno montada sobre la esquina de la muralla
    w.treeClear.push({ x: fx, z: fz, r: 20 });
    this.fortGate = gateEdge(FR, 1022 - fx, -1284 - fz); // la puerta, en el lado contrario al río
    this.wallsSolid(FR, this.fortGate);
    info('fortin', 'Fortín del Cerro', 'El fuerte de la cima del Cerro Santa Ana, hoy museo naval: murallas de piedra y cañones que apuntaban al río Guayas contra los piratas.', fx, fz, 35, { short: 'Fortín' });
    start(['fortin', 'fortindelcerro'], 880, -1172);
    north.site('fortin', fx, fz, 24, () => this.fortin(FR));

    // ---------- Fortín La Planchada ----------
    const PL = pos(RING.planchada);
    w.treeClear.push({ x: 852.8, z: -858, r: 12 });
    const arc = this.planchadaArc();
    for (let i = 0; i + 1 < arc.length; i++) w.addSeg(w.waterSegs, arc[i][0], arc[i][1], arc[i + 1][0], arc[i + 1][1]);
    info('planchada', 'Fortín La Planchada', 'La batería semicircular de cañones al pie del Cerro Santa Ana, donde empieza la calle Numa Pompilio Llona; defendía la ciudad desde el río.', 852.8, -858, 35, { short: 'La Planchada' });
    start(['planchada', 'laplanchada'], 862, -868);
    north.site('planchada', 852.8, -858, 16, () => this.planchada(PL, arc));

    // ---------- calle Numa Pompilio Llona (piso de piedra) ----------
    info('numapompilio', 'Calle Numa Pompilio Llona', 'La calle de piedra de Las Peñas, entre casas coloniales de colores, galerías de arte y placas de los vecinos ilustres.', 931, -930, 60);
    start(['numapompilio', 'numa', 'calledepiedra'], 931, -932);
    north.site('numapompilio', 943, -961, 125, () => this.numa());

    // ---------- MAAC ----------
    const MA = pos(RING.maac), [mx, mz] = centroid(MA);
    hide(898.32, -769.02);
    hide(869.98, -729.13); // un edificio de relleno que se mete en la esquina del museo
    north.solid(MA);
    info('maac', 'MAAC', 'El Museo Antropológico y de Arte Contemporáneo, en el extremo norte del Malecón 2000, junto a Las Peñas.', mx, mz, 55);
    start(['maac', 'museo'], 852, -770);
    north.site('maac', mx, mz, 34, () => this.maac(MA));

    // ---------- ESPOL, campus Las Peñas ----------
    for (const [ring] of ESPOL) { const [cx, cz] = centroid(ring); hide(cx, cz); north.solid(pos(ring)); }
    const gate = { x: 795.1, z: -815.7, ux: -0.48, uz: 0.88 }; // la entrada desde el Malecón; u hacia adentro
    info('espolpenas', 'ESPOL Las Peñas', 'El campus histórico de la Escuela Superior Politécnica del Litoral, al pie del Cerro Santa Ana, junto al Malecón.', 700, -805, 125, { short: 'ESPOL Las Peñas' });
    start(['espolpenas', 'espolpeñas', 'espolmalecon'], gate.x + 14, gate.z - 10);
    north.site('espolpenas', 690, -810, 120, () => this.espol(gate));

    // ---------- The Point (137 m, 36 pisos que giran 6° cada uno) ----------
    hide(811.94, -1480.65);
    north.solid(pos(RING.point));
    info('thepoint', 'The Point', 'La torre retorcida de Puerto Santa Ana: 137 m y 36 pisos de vidrio, cada uno girado 6° respecto al de abajo.', 815, -1479, 50, { short: 'The Point', big: true });
    start(['thepoint', 'point'], 800, -1440);
    north.site('thepoint', 815, -1479, 30, () => this.thePoint());

    // ---------- Maxximus (unos 184 m y 50 pisos, frente a The Point) ----------
    hide(805.3, -1411.13);
    north.solid(pos(RING.maxximus));
    info('maxximus', 'Maxximus', 'La torre más alta de Guayaquil y del Ecuador, frente a The Point: unos 184 m y 50 pisos, con oficinas abajo y departamentos arriba.', 814, -1412, 55, { short: 'Maxximus', big: true });
    start(['maxximus', 'maximus'], 800, -1440);
    north.site('maxximus', 814, -1412, 55, () => this.maxximus());

    // ---------- Yoo Guayaquil (176 m, 46 pisos) ----------
    const YO = pos(RING.yoo), [yx, yz] = centroid(YO);
    w.exclusions.push({ x: yx, z: yz, r: 140, p: YO });
    w.treeClear.push({ x: yx, z: yz, r: 50 });
    this.yooAt = { x: 712, z: -1666, a: Math.atan2(36.5, 98.2) }; // centro del área (el promedio de vértices se corre al sur)
    const Y = this.yooAt;
    north.solid(rrect(Y.x, Y.z, 86, 44, 10, Y.a, 3));
    info('yoo', 'Yoo Guayaquil', 'La torre de 176 m y 46 pisos diseñada con Philippe Starck: pisos que se van angostando con curvas suaves, arcos de medio punto y mucha vegetación.', Y.x, Y.z, 75, { short: 'Yoo', big: true });
    start(['yoo', 'yooguayaquil'], 690, -1608);
    north.site('yoo', Y.x, Y.z, 60, () => this.yoo());

    // ---------- The Hills (seis torres curvas, la más alta de 40 pisos) ----------
    const HI = pos(RING.hills), [hx, hz] = centroid(HI);
    w.exclusions.push({ x: hx, z: hz, r: 160, p: HI });
    w.treeClear.push({ x: hx, z: hz, r: 70 });
    this.hillsV = [715, -1885];
    this.hillsT = [[670, -1840, 143], [652, -1885, 128], [685, -1905, 115], [716, -1845, 101], [725, -1922, 88], [757, -1930, 74]].map(([x, z, hh]) => this.curvedTower(x, z, hh));
    for (const t of this.hillsT) north.solid(t.ring);
    info('thehills', 'The Hills', 'Seis torres residenciales curvas diseñadas por MVRDV, de distintas alturas (la más alta de 40 pisos), unidas por un valle verde en terrazas que baja hacia el río.', hx, hz, 135, { short: 'The Hills', big: true });
    start(['thehills', 'hills'], 640, -1800);
    north.site('thehills', hx, hz, 80, () => this.theHills());
  }

  group() { return new THREE.Group(); }
  glass(b) { return this.north.mesh(b, towerMat()); }
  // muros sólidos a lo largo de un anillo, con una entrada en el lado gate
  wallsSolid(ring, gate) {
    const n = ring.length / 2, w = this.w;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1];
      if (i !== gate) { w.addSeg(w.waterSegs, ax, az, bx, bz); continue; }
      const L = Math.hypot(bx - ax, bz - az), t = 1.8 / L;
      w.addSeg(w.waterSegs, ax, az, ax + (bx - ax) * (0.5 - t), az + (bz - az) * (0.5 - t));
      w.addSeg(w.waterSegs, ax + (bx - ax) * (0.5 + t), az + (bz - az) * (0.5 + t), bx, bz);
    }
  }

  // ---------- Fortín del Cerro ----------
  fortin(ring) {
    const g = this.group(), b = new Builder(), gl = new Builder();
    const stone = '#b9ab8e', dark = '#9c8f75', n = ring.length / 2, [cx, cz] = centroid(ring);
    const rx = 1022 - cx, rz = -1284 - cz, rl = Math.hypot(rx, rz); // hacia el río
    const gy = heightAt(cx, cz);
    // patio empedrado
    addFlatPolygon(b, scaleRing(ring, cx, cz, 0.97), 0.18, '#a89b80', heightAt);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L; // hacia afuera
      const y = Math.min(heightAt(ax, az), heightAt(bx, bz)) - 1.2, top = gy + 2.2;
      const river = (nx * rx + nz * rz) / rl;
      const pieces = i === this.fortGate ? [[0, 0.5 - 1.8 / L], [0.5 + 1.8 / L, 1]] : [[0, 1]];
      for (const [t0, t1] of pieces) {
        const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        wall(b, x0, z0, x1, z1, y, top - y, 1.2, stone);
        wall(b, x0 - nx * 0.05, z0 - nz * 0.05, x1 - nx * 0.05, z1 - nz * 0.05, top, 0.25, 1.4, dark);
        // almenas, con troneras donde van los cañones
        const m = Math.floor(((t1 - t0) * L) / 2.4);
        for (let k = 0; k < m; k++) {
          const t = t0 + ((t1 - t0) * (k + 0.5)) / m;
          if (river > 0.3 && k % 2 === 1) continue;
          box(b, ax + (bx - ax) * t + nx * 0.2, top + 0.25, az + (bz - az) * t + nz * 0.2, 1.2, 0.75, 0.8, stone, -Math.atan2(bz - az, bx - ax));
        }
      }
      if (i === this.fortGate) {
        // portón de madera abierto y su arco
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, ux = (bx - ax) / L, uz = (bz - az) / L;
        for (const s of [-1, 1]) cyl(b, mx + ux * s * 2.0, y, mz + uz * s * 2.0, 0.55, top + 0.9 - y, stone, 8);
        wall(b, mx - ux * 2.3, mz - uz * 2.3, mx + ux * 2.3, mz + uz * 2.3, top + 0.9, 0.7, 1.3, dark);
      }
      // cañones en los muros que dan al río
      if (river > 0.3) {
        const m = Math.max(1, Math.floor(L / 6));
        for (let k = 0; k < m; k++) {
          const t = (k + 0.5) / m, px = ax + (bx - ax) * t - nx * 2.3, pz = az + (bz - az) * t - nz * 2.3;
          cannon(b, px, heightAt(px, pz) + 1.3, pz, nx, nz, 1);
          box(b, px, heightAt(px, pz) + 0.1, pz, 2.4, 1.2, 3.2, dark, -Math.atan2(bz - az, bx - ax));
        }
      }
    }
    // garita en la esquina que más mira al río
    let best = 0, bd = -Infinity;
    for (let i = 0; i < n; i++) { const d = ((ring[i * 2] - cx) * rx + (ring[i * 2 + 1] - cz) * rz) / rl; if (d > bd) { bd = d; best = i; } }
    const gx = ring[best * 2], gz = ring[best * 2 + 1], gyy = gy + 2.2;
    cyl(b, gx, gyy - 3, gz, 1.3, 3.25, stone, 12);
    cyl(b, gx, gyy + 0.25, gz, 1.05, 2.2, '#e8dfca', 12);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; b.addGeometry(PRIM.box, M(gx + Math.cos(a) * 1.04, gyy + 1.4, gz + Math.sin(a) * 1.04, 0.1, 0.8, 0.35, -a), '#2c2c2c'); }
    b.addGeometry(PRIM.cone8, M(gx, gyy + 3.0, gz, 2.6, 1.6, 2.6), '#b5653a');
    // asta con la bandera del Ecuador
    const fpx = cx - rx / rl * 5, fpz = cz - rz / rl * 5, fy = heightAt(fpx, fpz);
    cyl(b, fpx, fy, fpz, 0.1, 10, '#d0d0d0', 6);
    box(b, fpx + 1.4, fy + 8.9, fpz, 2.6, 0.5, 0.05, '#f7d117');
    box(b, fpx + 1.4, fy + 8.6, fpz, 2.6, 0.26, 0.05, '#1f4fa0');
    box(b, fpx + 1.4, fy + 8.34, fpz, 2.6, 0.26, 0.05, '#cf2a2a');
    // focos en el patio
    for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4, px = cx + Math.cos(t * TAU) * 6, pz = cz + Math.sin(t * TAU) * 3; gl.addGeometry(PRIM.box, M(px, heightAt(px, pz) + 0.45, pz, 0.35, 0.35, 0.35), '#fff2c8'); }
    g.add(this.north.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    // letrero junto a la puerta
    const gi = this.fortGate, gj = (gi + 1) % n;
    const ax = ring[gi * 2], az = ring[gi * 2 + 1], bx = ring[gj * 2], bz = ring[gj * 2 + 1], L = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / L, nz = -(bx - ax) / L, mx = (ax + bx) / 2 + nx * 0.75, mz = (az + bz) / 2 + nz * 0.75;
    g.add(this.h.put(this.h.sign('Fortín del Cerro', 4.2, 0.9, { bg: '#3a2e22', fg: '#f4efe3', sub: 'Museo Naval · Cerro Santa Ana' }), mx, heightAt(mx, mz) + 2.4, mz, nx, nz));
    return g;
  }

  // ---------- Fortín La Planchada: parapeto semicircular de piedra con cañones ----------
  // el semicírculo se abre hacia el sur (z positivo); los extremos quedan fuera de la calzada
  planchadaArc() {
    const C = PLAN_C, R = 10.3, o = [];
    for (let k = 0; k <= 12; k++) { const t = 0.45 + (2.25 * k) / 12; o.push([C[0] + Math.cos(t) * R, C[1] + Math.sin(t) * R]); }
    return o;
  }
  planchada(ring, arc) {
    const g = this.group(), b = new Builder(), stone = '#b4a586', C = PLAN_C;
    const floor = [];
    for (const [x, z] of arc) floor.push(x, z);
    addFlatPolygon(b, pos(floor), 0.2, '#b8ab90', heightAt);
    for (let i = 0; i + 1 < arc.length; i++) {
      const [ax, az] = arc[i], [bx, bz] = arc[i + 1], y = Math.min(heightAt(ax, az), heightAt(bx, bz));
      wall(b, ax, az, bx, bz, y - 0.8, 2.1, 0.9, stone);
      wall(b, ax, az, bx, bz, y + 1.3, 0.2, 1.1, '#9b8d70');
    }
    // talud de piedra hacia afuera y cañones por encima del parapeto
    for (const t of [0.7, 1.15, 1.6, 2.05, 2.45]) {
      const dx = Math.cos(t), dz = Math.sin(t), px = C[0] + dx * 7.7, pz = C[1] + dz * 7.7;
      box(b, px, heightAt(px, pz) + 0.2, pz, 2.6, 0.75, 3.4, '#a3967b', Math.atan2(dx, dz));
      cannon(b, px, heightAt(px, pz) + 0.95, pz, dx, dz, 0.95);
    }
    // pilas de balas de cañón
    for (const [px, pz] of [[848.5, -858.4], [857.2, -858.4]]) for (const [ox, oy, oz] of [[0, 0, 0], [0.32, 0, 0], [0.16, 0, 0.28], [0.16, 0.26, 0.1]]) ell(b, px + ox, heightAt(px, pz) + 0.42 + oy, pz + oz, 0.3, 0.3, 0.3, '#2a2a2a');
    g.add(this.north.mesh(b));
    // placa en un murete, de cara a la calle
    const y = heightAt(C[0], -859.6);
    const post = new Builder();
    box(post, C[0], y, -859.6, 2.4, 1.1, 0.5, '#9b8d70');
    g.add(this.north.mesh(post));
    g.add(this.h.put(this.h.sign('Fortín La Planchada', 2.3, 0.55, { bg: '#3a2e22', fg: '#f4efe3', sub: 'Las Peñas' }), C[0], y + 0.68, -859.87, 0, -1));
    return g;
  }

  // ---------- Numa Pompilio Llona: cinta de adoquines sobre la calle ----------
  numa() {
    const g = this.group(), b = new Builder();
    addRibbon(b, NUMA, 8.4, 0.2, '#ffffff', { hfn: heightAt, vScale: 8, step: 3, caps: true });
    const m = new THREE.Mesh(b.build(), cobbleMat());
    m.receiveShadow = !this.north.lowSpec;
    m.renderOrder = 1;
    g.add(m);
    // placa con el nombre de la calle al empezar
    const sx = 869, sz = -873.2, y = heightAt(sx, sz);
    g.add(this.h.put(this.h.sign('Numa Pompilio Llona', 2.6, 0.5, { bg: '#1f3b5c', fg: '#ffffff', sub: 'Las Peñas' }), sx, y + 2.6, sz, 0.41, 0.91));
    return g;
  }

  // ---------- MAAC ----------
  maac(ring) {
    const g = this.group(), b = new Builder(), gb = new Builder(), gl = new Builder();
    const [cx, cz] = centroid(ring), n = ring.length / 2;
    const cream = '#ece4d4', ochre = '#b8753f';
    addPrism(gb, ring, 0, 5, '#5f7f8e', '#5f7f8e', { windows: true });
    addPrism(b, ring, 5, 15.6, cream, cream, { windows: false });
    addPrism(b, scaleRing(ring, cx, cz, 1.012), 15.6, 17, ochre, '#d9d2c2', { windows: false });
    addPrism(b, scaleRing(ring, cx, cz, 1.01), 9.6, 10.2, ochre, ochre, { windows: false });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L, ry = -Math.atan2(bz - az, bx - ax);
      if (L < 20) {
        // extremo redondeado: aletas verticales de concreto
        b.addGeometry(PRIM.box, M(ax + nx * 0.5, 10.3, az + nz * 0.5, 0.35, 10.6, 1.0, ry), '#f6f1e6');
        continue;
      }
      // fachadas largas: friso de grecas escalonadas (diseño propio, motivo precolombino) y ventanas altas
      const m = Math.floor(L / 3);
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m, px = ax + (bx - ax) * t + nx * 0.12, pz = az + (bz - az) * t + nz * 0.12;
        const step = k % 4;
        b.addGeometry(PRIM.box, M(px, 12.2 + (step < 2 ? step : 3 - step) * 0.55, pz, 1.4, 0.55, 0.25, ry), '#9a5b2e');
        b.addGeometry(PRIM.box, M(px, 13.9, pz, 1.8, 0.35, 0.2, ry), ochre);
        if (k % 3 === 1) gl.addGeometry(PRIM.box, M(px + nx * 0.03, 7.4, pz + nz * 0.03, 1.3, 2.4, 0.12, ry), '#f1e0b4');
      }
    }
    // cartel grande en la fachada larga que da al Malecón (lado de x menor)
    let bi = 0, bl = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, L = Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]);
      if ((ring[i * 2] + ring[j * 2]) / 2 < cx && L > bl) { bl = L; bi = i; }
    }
    const j = (bi + 1) % n, ax = ring[bi * 2], az = ring[bi * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1], L = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / L, nz = -(bx - ax) / L;
    g.add(this.north.mesh(b));
    g.add(this.glass(gb));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    g.add(this.h.put(this.h.sign('MAAC', 12, 2.6, { bg: '#6e3519', fg: '#f6efe2', sub: 'Museo Antropológico y de Arte Contemporáneo' }), (ax + bx) / 2 + nx * 0.4, 6.9, (az + bz) / 2 + nz * 0.4, nx, nz));
    return g;
  }

  // ---------- ESPOL, campus Las Peñas: bloques modernos de concreto con quiebrasoles ----------
  espol(gate) {
    const g = this.group(), b = new Builder(), gb = new Builder(), lowSpec = this.north.lowSpec;
    for (const [raw, hh] of ESPOL) {
      const ring = pos(raw), [cx, cz] = centroid(ring), fl = Math.max(2, Math.round(hh / 3.6));
      addPrism(gb, ring, 0, hh, '#dfe5e8', '#d9d9d4', { windows: true });
      const sl = scaleRing(ring, cx, cz, 1.025);
      for (let k = 1; k <= fl; k += lowSpec ? 2 : 1) addPrism(b, sl, (k * hh) / fl - 0.55, (k * hh) / fl, '#f2f1ec', '#d9d9d4', { windows: false });
      addPrism(b, scaleRing(ring, cx, cz, 1.03), hh, hh + 0.9, '#13427a', '#d9d9d4', { windows: false });
      addPrism(b, scaleRing(ring, cx, cz, 1.03), 0, 0.6, '#b9b7b0', '#b9b7b0', { windows: false });
    }
    // portada: dos pilares azules y una viga con el nombre
    const { x, z, ux, uz } = gate, tx = uz, tz = -ux, y = heightAt(x, z);
    for (const s of [-1, 1]) box(b, x + tx * s * 5, y, z + tz * s * 5, 1.2, 5.6, 1.2, '#13427a');
    b.addGeometry(PRIM.box, M(x, y + 6.0, z, 11.6, 0.9, 1.0, -Math.atan2(tz, tx)), '#f2f1ec');
    // asta con la bandera del Ecuador
    cyl(b, x + tx * 7.5 + ux * 3, y, z + tz * 7.5 + uz * 3, 0.1, 9, '#d0d0d0', 6);
    box(b, x + tx * 7.5 + ux * 3 + 1.3, y + 7.9, z + tz * 7.5 + uz * 3, 2.4, 0.45, 0.05, '#f7d117');
    box(b, x + tx * 7.5 + ux * 3 + 1.3, y + 7.66, z + tz * 7.5 + uz * 3, 2.4, 0.24, 0.05, '#1f4fa0');
    box(b, x + tx * 7.5 + ux * 3 + 1.3, y + 7.42, z + tz * 7.5 + uz * 3, 2.4, 0.24, 0.05, '#cf2a2a');
    g.add(this.north.mesh(b));
    g.add(this.glass(gb));
    g.add(this.h.put(this.h.sign('ESPOL', 6.6, 0.85, { bg: '#13427a', fg: '#ffffff', sub: 'Campus Las Peñas' }), x - ux * 0.52, y + 6.0, z - uz * 0.52, -ux, -uz));
    return g;
  }

  // ---------- The Point: 36 losas de vidrio, cada una girada 6° en sentido antihorario ----------
  thePoint() {
    const g = this.group(), b = new Builder(), gb = new Builder(), gl = new Builder();
    const cx = 815, cz = -1479, a0 = 0.55, N = 36, H = 137, fh = H / N;
    // vestíbulo de doble altura
    addPrism(gb, rrect(cx, cz, 30, 22, 6, a0, 3), 0, fh * 1.6, '#55707f', '#55707f', { windows: true });
    for (let k = 1; k < N; k++) {
      const a = a0 + (k * 6 * Math.PI) / 180, ring = rrect(cx, cz, 32, 24, 7, a, 3);
      addPrism(gb, ring, k * fh, (k + 1) * fh - 0.42, '#8fbcd0', '#8fbcd0', { windows: true });
      addPrism(b, rrect(cx, cz, 33.2, 25.2, 7.4, a, 3), (k + 1) * fh - 0.42, (k + 1) * fh, '#f1f4f6', '#d6dadd', { windows: false });
    }
    const aT = a0 + (N * 6 * Math.PI) / 180, top = rrect(cx, cz, 33.2, 25.2, 7.4, aT - 0.1, 3);
    addPrism(b, top, H, H + 1.2, '#e9edf0', '#bfc5c9', { windows: false });
    addPrism(gl, scaleRing(top, cx, cz, 1.01), H + 1.2, H + 1.5, '#cfe8ff', '#cfe8ff', { windows: false });
    g.add(this.north.mesh(b));
    g.add(this.glass(gb));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- Maxximus: podio de parqueos, oficinas, departamentos y corona con aletas ----------
  maxximus() {
    const g = this.group(), b = new Builder(), gb = new Builder(), gl = new Builder(), lowSpec = this.north.lowSpec;
    const pod = pos(RING.maxximus), [pcx, pcz] = centroid(pod);
    // podio: planta baja de vidrio y pisos de parqueo con celosía
    addPrism(gb, pod, 0, 6, '#4f6a78', '#4f6a78', { windows: true });
    for (let k = 0; k < 5; k++) {
      const y = 6 + k * 3.6;
      addPrism(b, pod, y, y + 1.1, '#e3e5e6', '#e3e5e6', { windows: false });
      addPrism(b, scaleRing(pod, pcx, pcz, 0.985), y + 1.1, y + 3.6, '#3d4448', '#3d4448', { windows: false });
    }
    addPrism(b, pod, 24, 25, '#e3e5e6', '#9fae8e', { windows: false });
    // torre (ochavada), girada con el terreno
    const cx = 818, cz = -1420, a = 0.336;
    const off = rrect(cx, cz, 42, 30, 4, a, 1), res = rrect(cx, cz, 39, 28, 4, a, 1);
    addPrism(gb, off, 25, 102, '#6e9ec2', '#6e9ec2', { windows: true }); // 20 pisos de oficinas
    addPrism(b, scaleRing(off, cx, cz, 1.015), 102, 105, '#2f3a42', '#2f3a42', { windows: false }); // piso técnico
    addPrism(gb, res, 105, 176, '#9cc2d4', '#9cc2d4', { windows: true }); // 30 pisos de departamentos
    const balcon = scaleRing(res, cx, cz, 1.05);
    for (let y = 108.2; y < 176; y += lowSpec ? 6.4 : 3.2) addPrism(b, balcon, y - 0.3, y, '#f3f4f4', '#e7e9ea', { windows: false });
    // franjas verticales en las esquinas ochavadas
    for (let i = 0; i < off.length / 2; i += 2) {
      const x = off[i * 2], z = off[i * 2 + 1], dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz);
      b.addGeometry(PRIM.box, M(x + (dx / l) * 0.3, 63.5, z + (dz / l) * 0.3, 0.8, 77, 0.8), '#eef0f1');
    }
    addPrism(b, res, 176, 177.2, '#eef0f1', '#c3c9cc', { windows: false });
    // corona: aletas que suben 7 m y se iluminan de noche
    const crown = scaleRing(res, cx, cz, 0.98), nc = crown.length / 2;
    for (let i = 0; i < nc; i++) {
      const j = (i + 1) % nc, ax = crown[i * 2], az = crown[i * 2 + 1], bx = crown[j * 2], bz = crown[j * 2 + 1], L = Math.hypot(bx - ax, bz - az);
      const m = Math.max(1, Math.round(L / 2.6));
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m;
        b.addGeometry(PRIM.box, M(ax + (bx - ax) * t, 180.6, az + (bz - az) * t, 0.35, 6.8, 0.9, -Math.atan2(bz - az, bx - ax)), '#e6e9eb');
      }
    }
    addPrism(gl, scaleRing(res, cx, cz, 0.9), 182.6, 183.2, '#d8ecff', '#d8ecff', { windows: false });
    cyl(b, cx, 177.2, cz, 0.35, 6.8, '#c9ced1', 6);
    gl.addGeometry(PRIM.sphere, M(cx, 184.2, cz, 0.7, 0.7, 0.7), '#ff5a4a'); // luz de balizaje
    g.add(this.north.mesh(b));
    g.add(this.glass(gb));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- Yoo Guayaquil: podio verde con arcos y torre que se angosta con curvas suaves ----------
  yoo() {
    const g = this.group(), b = new Builder(), gb = new Builder(), lowSpec = this.north.lowSpec;
    const { x, z, a } = this.yooAt, lime = '#e8dcc4', green = '#5c8a46';
    const ux = Math.cos(a), uz = -Math.sin(a);
    // podio de 16 pisos: 4 de locales, 10 de parqueos y 2 de áreas sociales, con jardineras colgantes
    const pod = rrect(x, z, 86, 44, 10, a, 3);
    addPrism(gb, scaleRing(pod, x, z, 0.985), 0, 56, '#c9d2c8', '#c9d2c8', { windows: true });
    for (let y = 7; y <= 56; y += lowSpec ? 14 : 7) {
      addPrism(b, pod, y - 0.8, y, lime, lime, { windows: false });
      addPrism(b, scaleRing(pod, x, z, 1.012), y, y + 0.7, green, green, { windows: false });
    }
    addPrism(b, pod, 56, 57, lime, '#7aa35e', { windows: false });
    // arcos de medio punto en la planta baja, a lo largo de las fachadas largas
    const arch = new THREE.TorusGeometry(2.4, 0.38, 6, 10, Math.PI);
    for (const s of [-1, 1]) for (let k = -4; k <= 4; k++) {
      const px = x + ux * k * 8.2 + Math.sin(a) * s * 22.2, pz = z + uz * k * 8.2 + Math.cos(a) * s * 22.2;
      b.addGeometry(arch, M(px, 4.6, pz, 1, 1, 1, a), lime);
      b.addGeometry(PRIM.box, M(px + ux * 2.4, 2.3, pz + uz * 2.4, 0.76, 4.6, 0.76, a), lime);
      b.addGeometry(PRIM.box, M(px - ux * 2.4, 2.3, pz - uz * 2.4, 0.76, 4.6, 0.76, a), lime);
    }
    // torre: 30 pisos sobre el podio, de 4 en 4, con losas de piedra caliza
    const tx = x + ux * 14, tz = z + uz * 14, segs = 15, y0 = 57, y1 = 170;
    const sc = (t) => 1 + 0.12 * Math.sin(Math.PI * t) - 0.3 * t * t;
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs, t1 = (k + 1) / segs, ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1;
      const s = sc((t0 + t1) / 2), ring = rrect(tx, tz, 44 * s, 30 * s, 12 * s, a, 4);
      addPrism(gb, ring, ya, yb - 0.7, '#a8c1c9', '#a8c1c9', { windows: true });
      addPrism(b, scaleRing(ring, tx, tz, 1.045), yb - 0.7, yb, lime, lime, { windows: false });
      if (k % 3 === 1) addPrism(b, scaleRing(ring, tx, tz, 1.06), yb, yb + 0.5, green, green, { windows: false });
    }
    // corona de arcos de medio punto
    const sT = sc(1), big = new THREE.TorusGeometry(5.2, 0.55, 6, 12, Math.PI);
    for (const s of [-1, 1]) {
      for (const o of [-7.5, 7.5]) {
        const px = tx + ux * o * sT + Math.sin(a) * s * 15 * sT, pz = tz + uz * o * sT + Math.cos(a) * s * 15 * sT;
        b.addGeometry(big, M(px, y1, pz, sT, sT, 1, a), lime);
      }
      const px = tx + ux * s * 22 * sT, pz = tz + uz * s * 22 * sT;
      b.addGeometry(big, M(px, y1, pz, sT * 0.9, sT, 1, a + Math.PI / 2), lime);
    }
    addPrism(b, rrect(tx, tz, 40 * sT, 26 * sT, 11 * sT, a, 4), y1, y1 + 0.8, lime, '#7aa35e', { windows: false });
    arch.dispose(); big.dispose();
    g.add(this.north.mesh(b));
    g.add(this.glass(gb));
    return g;
  }

  // ---------- The Hills ----------
  curvedTower(x, z, hh) {
    const [vx, vz] = this.hillsV, dl = Math.hypot(vx - x, vz - z), dx = (vx - x) / dl, dz = (vz - z) / dl;
    const Rc = 40, cxx = x + dx * Rc, czz = z + dz * Rc, th = Math.atan2(z - czz, x - cxx), span = 34 / Rc;
    return { x, z, hh, cx: cxx, cz: czz, th, span, Rc, ring: arcRing(cxx, czz, Rc - 7, Rc + 7, th - span / 2, th + span / 2) };
  }
  theHills() {
    const g = this.group(), b = new Builder(), gb = new Builder(), lowSpec = this.north.lowSpec;
    const [vx, vz] = this.hillsV, ring = pos(RING.hills);
    // valle verde en terrazas que baja hacia el río, con piscinas, cancha y anfiteatro
    addFlatPolygon(b, ring, 0.3, '#78a35a');
    const terr = [[44, 0.5, '#6f9a52'], [33, 1.0, '#7eaa60'], [22, 1.5, '#6f9a52']];
    for (const [r, y, c] of terr) {
      const cx = vx - 22, cz = vz;
      cyl(b, cx, 0, cz, r, y, '#d8d0bf', 16);
      b.addGeometry(PRIM.cyl16, M(cx, y + 0.02, cz, r * 2 - 0.6, 0.04, r * 2 - 0.6), c);
    }
    b.addGeometry(PRIM.cyl16, M(vx - 20, 1.56, vz + 2, 22, 0.06, 12), '#3fa7c9'); // piscina de arriba
    b.addGeometry(PRIM.box, M(vx - 4, 1.06, vz - 20, 20, 0.06, 5, 0.6), '#3fa7c9'); // piscina de carriles
    box(b, vx + 30, 0.3, vz + 30, 24, 0.12, 13, '#5f8f74'); // cancha
    for (const o of [-6, 0, 6]) box(b, vx + 30 + o, 0.42, vz + 30, 0.12, 0.02, 13, '#ffffff');
    // anfiteatro de gradas mirando al río
    for (let k = 0; k < 5; k++) {
      const r = 7 + k * 1.6;
      for (let i = 0; i < 8; i++) {
        const t0 = Math.PI / 2 + (i / 8) * Math.PI, t1 = Math.PI / 2 + ((i + 1) / 8) * Math.PI;
        wall(b, vx + 40 + Math.cos(t0) * r, vz + Math.sin(t0) * r, vx + 40 + Math.cos(t1) * r, vz + Math.sin(t1) * r, 0.3, 0.4 + k * 0.4, 1.6, '#e4ddcf');
      }
    }
    // seis torres curvas con balcones corridos (cada piso de unos 3,6 m)
    for (const t of this.hillsT) {
      const fl = Math.round(t.hh / 3.575), fh = t.hh / fl;
      addPrism(gb, t.ring, 0, t.hh, '#8bb3c2', '#e9e8e3', { windows: true });
      const slab = arcRing(t.cx, t.cz, t.Rc - 9.2, t.Rc + 8.4, t.th - t.span / 2 - 0.015, t.th + t.span / 2 + 0.015);
      for (let k = 1; k <= fl; k += lowSpec ? 2 : 1) addPrism(b, slab, k * fh - 0.32, k * fh, '#f3f2ee', '#f3f2ee', { windows: false });
      addPrism(b, slab, t.hh, t.hh + 1.4, '#f3f2ee', '#9fbf86', { windows: false }); // azotea verde
    }
    g.add(this.north.mesh(b));
    g.add(this.glass(gb));
    return g;
  }
}
