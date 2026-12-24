// El protagonista, como en su hoja de personaje: complexión atlética, chaqueta de cuero negra abierta
// (cuello, puños y ruedo de punto), camisa negra estampada, cadena de oro, reloj de oro en la muñeca
// izquierda y pulsera en la derecha, jean oscuro con correa café, botas de cuero; pelo corto rebajado a
// los lados y barba tupida recortada, piel trigueña.
// Es una sola malla con esqueleto (SkinnedMesh, una llamada de dibujo). Se mueve con animaciones de
// captura de movimiento de personas reales (heroanim-data.js): parado, caminar, trotar, correr, saltar,
// sentarse y pararse, mezcladas según la velocidad, sin sumar costo en el celular.
// Mira hacia +x (como el resto de personas del juego); los pies apoyan en y = 0.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { HERO_ANIMS } from './heroanim-data.js';
import { qmul, qconj, qrot, qaxis, twoBone } from './pisada.js';
import { FightLayer, LOWER } from './fightanim.js';

export const HERO_COLORS = {
  skin: '#c48d63', skinDark: '#a8714b', lips: '#7a4437', white: '#ece4d6', eyes: '#1d140f',
  shirt: '#24222a', shirtShade: '#18171c', button: '#3a383e', // camisa negra estampada
  jacket: '#1e1c1c', rib: '#151414', zip: '#55534f', // chaqueta de cuero tipo bomber, abierta
  pants: '#2b3652', belt: '#5b3b22', buckle: '#a3a29c', // jean oscuro y correa café
  boots: '#3d2b1f', sole: '#1b1612', lace: '#24180f', // botas de cuero café con cordones
  gold: '#c9a03c', // cadena, reloj y pulsera
  hair: '#1c1511', fade: '#7a5f4d', beard: '#2a1d16',
};

// huesos: nombre, padre, posición de la articulación (en el modelo, de pie)
const BONES = [
  ['hips', -1, 0, 0.95, 0],
  ['spine', 0, 0, 1.05, 0],
  ['chest', 1, 0, 1.27, 0],
  ['head', 2, 0, 1.6, 0],
  ['armL', 2, 0, 1.47, -0.245], ['foreL', 4, 0, 1.2, -0.25],
  ['armR', 2, 0, 1.47, 0.245], ['foreR', 6, 0, 1.2, 0.25],
  ['thighL', 0, 0, 0.93, -0.12], ['shinL', 8, 0, 0.52, -0.12], ['footL', 9, 0, 0.1, -0.12],
  ['thighR', 0, 0, 0.93, 0.12], ['shinR', 11, 0, 0.52, 0.12], ['footR', 12, 0, 0.1, 0.12],
];
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

// El cuerpo, los brazos, las piernas y el cuello son superficies continuas (anillos que se van
// uniendo), y cada vértice se reparte entre dos huesos cerca de las articulaciones: así hombro, codo,
// cadera y rodilla se doblan como piel y tela, sin las juntas de bloques de antes.
const smoothW = (y, top, bottom) => { // 0 arriba de top, 1 abajo de bottom
  let t = (top - y) / (top - bottom); t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};
// tronco: cadera abajo, columna en la barriga, pecho arriba
const torsoW = (y) => (y > 1.26 ? [B.spine, B.chest, 1 - smoothW(y, 1.34, 1.2)] : [B.hips, B.spine, 1 - smoothW(y, 1.11, 0.99)]);
const limbW = (a, b, top, bottom) => (y) => [a, b, smoothW(y, top, bottom)];

// anillo: [y, radio adelante (x+), radio atrás (x−), radio a los lados (z), color]
const TORSO = [ // camisa metida en el pantalón: pecho y espalda llenos, cintura fina
  [0.955, 0.12, 0.11, 0.15, 'shirt'],
  [0.96, 0.16, 0.152, 0.19, 'shirt'],
  [1.03, 0.172, 0.156, 0.196, 'shirt'], // cintura
  [1.11, 0.184, 0.16, 0.198, 'shirt'],
  [1.19, 0.2, 0.164, 0.202, 'shirt'],
  [1.27, 0.21, 0.168, 0.21, 'shirt'],
  [1.35, 0.213, 0.172, 0.224, 'shirt'], // pecho
  [1.42, 0.2, 0.17, 0.228, 'shirt'],
  [1.47, 0.178, 0.158, 0.222, 'shirt'],
  [1.51, 0.14, 0.13, 0.205, 'shirt'], // hombros
  [1.545, 0.1, 0.095, 0.15, 'shirt'],
  [1.565, 0.08, 0.078, 0.09, 'shirt'],
];
// chaqueta bomber sobre la camisa, abierta adelante; el ruedo de punto la recoge en la cintura
export const JACKET = [
  [0.935, 0.172, 0.166, 0.198, 'rib'], [0.99, 0.174, 0.168, 0.2, 'rib'],
  [0.994, 0.184, 0.176, 0.206, 'jacket'], [1.05, 0.186, 0.176, 0.208, 'jacket'], [1.11, 0.194, 0.176, 0.21, 'jacket'],
  [1.19, 0.206, 0.18, 0.214, 'jacket'], [1.27, 0.218, 0.186, 0.222, 'jacket'], [1.35, 0.222, 0.19, 0.236, 'jacket'],
  [1.42, 0.21, 0.188, 0.24, 'jacket'], [1.47, 0.186, 0.176, 0.236, 'jacket'], [1.51, 0.152, 0.148, 0.22, 'jacket'],
  [1.545, 0.115, 0.11, 0.165, 'jacket'], [1.565, 0.097, 0.094, 0.112, 'jacket'],
];
const COLLAR = [[1.54, 0.104, 0.1, 0.114, 'rib'], [1.605, 0.098, 0.095, 0.106, 'rib']];
const PELVIS = [ // jean, con la pretina por encima del ruedo de la camisa
  [0.79, 0.07, 0.07, 0.07, 'pants'], [0.83, 0.13, 0.13, 0.17, 'pants'], [0.9, 0.145, 0.15, 0.212, 'pants'],
  [0.96, 0.158, 0.158, 0.206, 'pants'], [1.0, 0.162, 0.16, 0.204, 'pants'], [1.004, 0.11, 0.1, 0.13, 'pants'],
];
const BELT = [[0.95, 0.166, 0.165, 0.21, 'belt'], [0.99, 0.168, 0.166, 0.21, 'belt']];
const NECK = [ // cuello ancho, de espalda trabajada
  [1.53, 0.088, 0.088, 0.092, 'shirt'], [1.575, 0.084, 0.084, 0.088, 'shirt'], // cuello de la camisa por detrás
  [1.578, 0.066, 0.068, 0.07, 'skin'], [1.63, 0.064, 0.068, 0.068, 'skin'], [1.69, 0.056, 0.062, 0.062, 'skin'],
];
// brazo: manga larga de cuero hasta el puño de punto; la muñeca asoma
const ARM = [
  [1.525, 0.035, 0.035, 0.035, 'jacket'], [1.515, 0.064, 0.066, 0.062, 'jacket'], [1.48, 0.084, 0.086, 0.08, 'jacket'],
  [1.42, 0.088, 0.09, 0.084, 'jacket'], [1.34, 0.088, 0.09, 0.085, 'jacket'], [1.26, 0.082, 0.084, 0.08, 'jacket'],
  [1.2, 0.077, 0.079, 0.075, 'jacket'], [1.13, 0.076, 0.074, 0.072, 'jacket'], [1.06, 0.068, 0.064, 0.064, 'jacket'],
  [1.012, 0.062, 0.058, 0.058, 'jacket'], [1.008, 0.058, 0.055, 0.055, 'rib'], [0.978, 0.052, 0.05, 0.05, 'rib'],
  [0.975, 0.037, 0.034, 0.035, 'skin'], [0.93, 0.034, 0.03, 0.03, 'skin'],
];
// pierna: jean recto que cae sobre la caña de la bota
const LEG = [
  [1.0, 0.125, 0.13, 0.118, 'pants'], [0.9, 0.128, 0.132, 0.12, 'pants'], [0.8, 0.12, 0.122, 0.114, 'pants'],
  [0.7, 0.108, 0.106, 0.104, 'pants'], [0.6, 0.094, 0.09, 0.093, 'pants'], [0.53, 0.088, 0.084, 0.084, 'pants'],
  [0.45, 0.084, 0.09, 0.084, 'pants'], [0.36, 0.08, 0.09, 0.082, 'pants'], [0.25, 0.076, 0.08, 0.077, 'pants'],
  [0.19, 0.075, 0.076, 0.075, 'pants'], [0.172, 0.078, 0.078, 0.078, 'pants'], [0.166, 0.055, 0.055, 0.055, 'pants'],
];
const BOOT = [[0.2, 0.066, 0.068, 0.066, 'boots'], [0.14, 0.069, 0.071, 0.068, 'boots'], [0.1, 0.067, 0.069, 0.065, 'boots'], [0.08, 0.05, 0.05, 0.05, 'boots']];

// frente (side 1) o espalda (side −1) del tronco en (y, z): para coser alforzas, bolsillo y botones encima
function torsoX(y, z, side) {
  let i = 1;
  while (i < TORSO.length - 1 && TORSO[i + 1][0] < y) i++;
  const a = TORSO[i], c = TORSO[Math.min(i + 1, TORSO.length - 1)];
  const t = c[0] === a[0] ? 0 : Math.max(0, Math.min(1, (y - a[0]) / (c[0] - a[0])));
  const r = (side > 0 ? a[1] + (c[1] - a[1]) * t : a[2] + (c[2] - a[2]) * t), rz = a[3] + (c[3] - a[3]) * t;
  const k = Math.max(0, 1 - (z / rz) ** 2);
  return { x: side * r * Math.sqrt(k), r, rz };
}

function buildGeometry() {
  const C = HERO_COLORS;
  const b = new Builder();
  const wA = [], wB = [], wT = []; // dos huesos por vértice y el peso del segundo
  const setW = (n0, fn) => { for (let i = n0; i < b.count; i++) { const [p, q, t] = fn(b.pos[i * 3 + 1]); wA[i] = p; wB[i] = q; wT[i] = t; } };
  const part = (bone, geo, m, color) => { const n0 = b.count; b.addGeometry(geo, m, color); setW(n0, () => [bone, bone, 0]); };
  const sph = PRIM.sphere, box = PRIM.box, ico = PRIM.ico; // sph: esfera mediana, ico: la más simple
  const round = new THREE.IcosahedronGeometry(0.5, 2);
  const col = new THREE.Color(), I4 = new THREE.Matrix4();

  // superficie de anillos alrededor de (x0, z0); tapa abajo y arriba
  const loft = (rings, seg, x0, z0, wfn) => {
    const P = [], Cc = [], idx = [];
    const ring0 = 2; // 0 y 1 son los centros de las tapas
    const f = rings[0], l = rings[rings.length - 1];
    const dn = f[0] > l[0]; // los anillos van de arriba hacia abajo (brazos, piernas)
    P.push(x0, f[0] + (dn ? 0.006 : -0.006), z0, x0, l[0] + (dn ? -0.006 : 0.006), z0);
    col.set(C[f[4]]); Cc.push(col.r, col.g, col.b); col.set(C[l[4]]); Cc.push(col.r, col.g, col.b);
    for (const [y, rf, rb, rz, c] of rings) {
      col.set(C[c]);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2, ca = Math.cos(a);
        P.push(x0 + (ca >= 0 ? rf : rb) * ca, y, z0 + rz * Math.sin(a));
        Cc.push(col.r, col.g, col.b);
      }
    }
    for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < seg; j++) {
      const a = ring0 + r * seg + j, b2 = ring0 + r * seg + ((j + 1) % seg), c = a + seg, d = b2 + seg;
      if (rings[r][0] <= rings[r + 1][0]) idx.push(a, c, b2, b2, c, d); // sube: caras hacia afuera
      else idx.push(a, b2, c, b2, d, c); // baja
    }
    const lastR = ring0 + (rings.length - 1) * seg;
    for (let j = 0; j < seg; j++) {
      const jn = (j + 1) % seg;
      // tapas: la del extremo de arriba mira hacia arriba, la de abajo hacia abajo
      if (dn) { idx.push(0, ring0 + jn, ring0 + j); idx.push(1, lastR + j, lastR + jn); }
      else { idx.push(0, ring0 + j, ring0 + jn); idx.push(1, lastR + jn, lastR + j); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n0 = b.count;
    b.addColored(g, I4);
    g.dispose();
    setW(n0, wfn);
  };
  // superficie de anillos abierta adelante (la chaqueta): de gap a 2π−gap, sin tapas; los bordes llevan
  // una tira del cierre, un poco afuera
  const shell = (rings, seg, gap, wfn) => {
    const P = [], Cc = [], idx = [], cols = seg + 1;
    const ang = (j) => gap + ((Math.PI * 2 - 2 * gap) * j) / seg;
    const at = (rg, a, off = 0) => { const ca = Math.cos(a); return [((ca >= 0 ? rg[1] : rg[2]) + off) * ca, rg[0], (rg[3] + off) * Math.sin(a)]; };
    for (const rg of rings) { col.set(C[rg[4]]); for (let j = 0; j < cols; j++) { P.push(...at(rg, ang(j))); Cc.push(col.r, col.g, col.b); } }
    for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < seg; j++) {
      const a = r * cols + j, b2 = a + 1, c = a + cols, d = b2 + cols;
      idx.push(a, c, b2, b2, c, d);
    }
    // cierre: tira angosta en cada borde
    col.set(C.zip);
    const z0 = P.length / 3;
    for (const [side, a0, a1] of [[0, gap - 0.004, gap + 0.035], [1, Math.PI * 2 - gap - 0.035, Math.PI * 2 - gap + 0.004]]) {
      const base = P.length / 3;
      for (const rg of rings) { if (rg[4] !== 'jacket') continue; P.push(...at(rg, a0, 0.003), ...at(rg, a1, 0.003)); Cc.push(col.r, col.g, col.b, col.r, col.g, col.b); }
      const n = (P.length / 3 - base) / 2;
      for (let r = 0; r < n - 1; r++) { const a = base + r * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    void z0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n0 = b.count;
    b.addColored(g, I4);
    g.dispose();
    setW(n0, wfn);
  };
  // tira delgada pegada al frente o a la espalda de la camisa (alforzas, tapeta, bolsillo)
  const strip = (z, y0, y1, hw, side, color, off = 0.004) => {
    col.set(color);
    const steps = Math.max(2, Math.round((y1 - y0) / 0.035));
    const n0 = b.count;
    for (let s = 0; s <= steps; s++) {
      const y = y0 + ((y1 - y0) * s) / steps;
      for (const dz of [-hw, hw]) {
        const zz = z + dz, { x, r, rz } = torsoX(y, zz, side);
        const nx = x / (r * r), nz = zz / (rz * rz), nl = Math.hypot(nx, nz) || 1;
        b.vert(x + (nx / nl) * off, y, zz + (nz / nl) * off, nx / nl, 0, nz / nl, col);
      }
    }
    for (let s = 0; s < steps; s++) {
      const a = n0 + s * 2;
      if (side > 0) b.quad(a, a + 2, a + 3, a + 1); else b.quad(a, a + 1, a + 3, a + 2);
    }
    setW(n0, torsoW);
  };

  // ---- tronco: camisa negra metida en el jean, correa, chaqueta de cuero abierta encima
  loft(PELVIS, 10, 0, 0, () => [B.hips, B.hips, 0]);
  loft(BELT, 16, 0, 0, () => [B.hips, B.hips, 0]);
  part(B.hips, box, M(0.168, 0.97, 0, 0.012, 0.042, 0.055), C.buckle); // hebilla
  loft(TORSO, 16, 0.0, 0, torsoW);
  loft(NECK, 10, 0.012, 0, limbW(B.chest, B.head, 1.62, 1.58));
  strip(0.004, 0.97, 1.5, 0.011, 1, C.shirtShade); // tapeta de los botones
  for (const y of [1.42, 1.31, 1.2, 1.09]) {
    const { x } = torsoX(y, 0.004, 1);
    part(y > 1.26 ? B.chest : y > 1.05 ? B.spine : B.hips, ico, M(x + 0.008, y, 0.004, 0.01, 0.014, 0.014), C.button);
  }
  part(B.chest, sph, M(torsoX(1.505, 0, 1).x + 0.001, 1.505, 0, 0.012, 0.085, 0.07), C.skin); // escote abierto
  for (const s of [-1, 1]) part(B.chest, ico, M(0.1, 1.548, s * 0.058, 0.095, 0.022, 0.07, -s * 0.55, 0, -0.55), C.shirtShade); // cuello de la camisa
  // cadena de oro: da la vuelta al cuello y cae sobre el pecho, por encima de la camisa
  {
    const pts = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, c = Math.cos(a), fr = Math.max(c, 0);
      const y = 1.572 - 0.088 * fr ** 1.6, z = 0.096 * Math.sin(a);
      let x = 0.012 + 0.094 * c;
      if (c > 0) x = Math.max(x, torsoX(y, z, 1).x + 0.008);
      pts.push(new THREE.Vector3(x, y, z));
    }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 24, 0.0045, 3, true);
    tube.deleteAttribute('uv');
    col.set(C.gold);
    const cc = new Float32Array(tube.attributes.position.count * 3);
    for (let i = 0; i < cc.length; i += 3) { cc[i] = col.r; cc[i + 1] = col.g; cc[i + 2] = col.b; }
    tube.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const n0 = b.count;
    b.addColored(tube, I4);
    tube.dispose();
    setW(n0, () => [B.chest, B.chest, 0]);
  }
  // chaqueta: cuerpo abierto, cuello de punto, bolsillos de ojal a los lados
  shell(JACKET, 18, 0.36, torsoW);
  shell(COLLAR, 12, 0.55, () => [B.chest, B.chest, 0]);
  for (const s of [-1, 1]) part(B.spine, box, M(0.163, 1.1, s * 0.15, 0.008, 0.085, 0.012, 0, s * 0.3, 0), C.rib);

  // ---- cabeza: proporción de adulto, barba tupida recortada, pelo corto con los lados bien rebajados
  const hy = 1.785;
  part(B.head, round, M(0.0, hy, 0, 0.236, 0.27, 0.218), C.skin);
  part(B.head, round, M(-0.032, hy + 0.004, 0, 0.226, 0.2, 0.224), C.fade); // lados y nuca rebajados
  part(B.head, round, M(-0.022, hy + 0.05, 0, 0.244, 0.19, 0.206, 0, 0, 0.26), C.hair); // arriba, peinado hacia atrás
  for (const s of [-1, 1]) part(B.head, ico, M(-0.006, hy - 0.012, s * 0.1, 0.05, 0.085, 0.03), C.beard); // patillas
  part(B.head, round, M(0.014, hy - 0.07, 0, 0.206, 0.145, 0.224), C.beard); // barba: quijada y mejillas, recortada
  part(B.head, sph, M(0.06, hy - 0.118, 0, 0.15, 0.12, 0.13), C.beard); // mentón
  part(B.head, sph, M(0.121, hy - 0.046, 0, 0.032, 0.022, 0.09), C.beard); // bigote
  part(B.head, sph, M(0.124, hy - 0.072, 0, 0.014, 0.01, 0.052), C.lips); // labios cerrados
  part(B.head, sph, M(0.114, hy - 0.004, 0, 0.03, 0.062, 0.036), C.skinDark); // tabique de la nariz
  part(B.head, sph, M(0.13, hy - 0.026, 0, 0.036, 0.03, 0.05), C.skinDark); // punta de la nariz
  for (const s of [-1, 1]) {
    part(B.head, ico, M(0.0, hy - 0.006, s * 0.108, 0.038, 0.064, 0.026), C.skin); // orejas
    part(B.head, ico, M(0.107, hy + 0.016, s * 0.043, 0.012, 0.016, 0.032), C.white); // ojos
    part(B.head, ico, M(0.112, hy + 0.016, s * 0.043, 0.01, 0.015, 0.017), C.eyes);
    part(B.head, box, M(0.106, hy + 0.026, s * 0.043, 0.016, 0.005, 0.036), C.skinDark); // párpado de arriba
    part(B.head, box, M(0.104, hy + 0.043, s * 0.045, 0.011, 0.008, 0.048, 0, -s * 0.06, 0), C.beard); // cejas tupidas
  }

  // ---- brazos, manos, reloj y pulsera
  for (const [arm, fore, s] of [[B.armL, B.foreL, -1], [B.armR, B.foreR, 1]]) {
    loft(ARM, 10, 0, s * 0.247, limbW(arm, fore, 1.27, 1.15));
    const z = s * 0.252;
    part(fore, sph, M(0.008, 0.872, z, 0.1, 0.17, 0.056, 0, 0, 0.12), C.skin); // mano con el pulgar, la palma hacia el cuerpo
    if (s < 0) { // reloj de oro en la muñeca izquierda
      part(fore, PRIM.cyl12, M(0.0, 0.96, s * 0.247, 0.086, 0.024, 0.082), C.gold);
      part(fore, box, M(0.0, 0.96, s * 0.292, 0.036, 0.034, 0.008), C.gold);
    } else part(fore, PRIM.cyl12, M(0.0, 0.958, s * 0.247, 0.08, 0.012, 0.076), C.gold); // pulsera
  }
  // ---- piernas y botas
  for (const [th, sh, ft, s] of [[B.thighL, B.shinL, B.footL, -1], [B.thighR, B.shinR, B.footR, 1]]) {
    loft(LEG, 10, 0, s * 0.12, limbW(th, sh, 0.62, 0.45));
    const z = s * 0.12;
    loft(BOOT, 10, 0, z, limbW(sh, ft, 0.17, 0.11)); // caña de la bota bajo el jean
    part(ft, sph, M(0.058, 0.072, z, 0.31, 0.15, 0.13, 0, 0, 0.05), C.boots); // bota de punta redonda (del largo de la pisada)
    part(ft, PRIM.cyl12, M(0.058, 0.016, z, 0.315, 0.032, 0.134), C.sole);
    part(ft, box, M(0.1, 0.13, z, 0.13, 0.01, 0.046, 0, 0, -0.38), C.lace); // cordones
  }

  round.dispose();
  const geo = b.build();
  const n = b.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = wA[i]; si[i * 4 + 1] = wB[i]; sw[i * 4] = 1 - wT[i]; sw[i * 4 + 1] = wT[i]; }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // qué tela es cada vértice (por su color): 0 piel, 1 camisa, 2 jean, 3 pelo, 4 barba, 5 cuero café (botas,
  // correa), 6 cuero de la chaqueta, 7 tejido de punto, 8 metal (oro, cierre, hebilla)
  const KIND = [['shirt', 1], ['shirtShade', 1], ['button', 1], ['pants', 2], ['hair', 3], ['fade', 3], ['beard', 4],
    ['boots', 5], ['sole', 5], ['lace', 5], ['belt', 5], ['jacket', 6], ['rib', 7], ['gold', 8], ['zip', 6], ['buckle', 8]]
    .map(([k, v]) => [new THREE.Color(C[k]), v]);
  const ca = geo.attributes.color, cloth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = ca.getX(i), gg = ca.getY(i), bb = ca.getZ(i);
    for (const [c, v] of KIND) if (Math.abs(c.r - r) + Math.abs(c.g - gg) + Math.abs(c.b - bb) < 0.004) { cloth[i] = v; break; }
  }
  geo.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 1));
  return geo;
}

// Textura de la ropa y el pelo, hecha en el sombreador sobre la posición de reposo de cada vértice (así se
// queda pegada a la tela al moverse): lino con hebras y las alforzas de la guayabera, sarga del pantalón,
// mechones del pelo, barba tupida, cuero de los zapatos. De lejos se apaga sola para no titilar.
const CLOTH_GLSL = /* glsl */ `
varying vec3 vRest;
varying float vCloth;
float hN(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  #define H(c) fract(sin(dot(i + c, vec3(127.1, 311.7, 74.7))) * 43758.5453)
  return mix(mix(mix(H(o.xxx), H(o.yxx), f.x), mix(H(o.xyx), H(o.yyx), f.x), f.y),
             mix(mix(H(o.xxy), H(o.yxy), f.x), mix(H(o.xyy), H(o.yyy), f.x), f.y), f.z);
  #undef H
}
// cuánto se ve un detalle de esa frecuencia a este tamaño en pantalla
float hAA(float f) { return 1.0 - smoothstep(0.25, 0.6, f * length(fwidth(vRest))); }
`;
const CLOTH_APPLY = /* glsl */ `
{
  vec3 p = vRest;
  float k = vCloth, m = 1.0;
  if (k > 0.5 && k < 1.5) {
    // camisa negra con estampado de arabescos, en tono sobre tono
    float sw = sin(dot(p.zy, vec2(70.0, 46.0)) + hN(p * 14.0) * 6.0) * sin(dot(p.zy, vec2(-38.0, 64.0)) + hN(p * 9.0) * 5.0);
    m += smoothstep(0.2, 0.7, sw) * 0.55 * hAA(70.0);
    m += (hN(p * 6.0) - 0.5) * 0.1;
  } else if (k > 1.5 && k < 2.5) {
    // jean: sarga en diagonal, más gastado al frente de los muslos y con arrugas detrás de la rodilla
    m += sin((p.y + 0.6 * (p.x + p.z)) * 300.0) * 0.06 * hAA(50.0);
    m += (hN(p * vec3(30.0, 6.0, 30.0)) - 0.5) * 0.14;
    m += smoothstep(0.03, 0.09, p.x) * smoothstep(0.45, 0.62, p.y) * (1.0 - smoothstep(0.85, 0.95, p.y)) * 0.28;
  } else if (k > 2.5 && k < 3.5) {
    // pelo: mechones peinados hacia atrás, más claros arriba
    m += (hN(p * vec3(30.0, 90.0, 150.0)) - 0.5) * 0.34 * hAA(150.0);
    m += (hN(p * 160.0) - 0.5) * 0.2 * hAA(160.0);
    m += smoothstep(1.86, 1.95, p.y) * 0.12;
  } else if (k > 3.5 && k < 4.5) {
    // barba tupida: puntos de pelo
    m += (hN(p * 210.0) - 0.5) * 0.42 * hAA(210.0);
    m += (hN(p * 40.0) - 0.5) * 0.12;
  } else if (k > 4.5 && k < 5.5) {
    // cuero café: poro y raspones
    m += (hN(p * 70.0) - 0.5) * 0.14 * hAA(70.0) + (hN(p * 9.0) - 0.5) * 0.14;
  } else if (k > 5.5 && k < 6.5) {
    // cuero de la chaqueta: arrugas largas que se aclaran en los dobleces, poro fino
    float cr = hN(p * vec3(16.0, 34.0, 16.0));
    m += smoothstep(0.55, 0.8, cr) * 0.5 - 0.06;
    m += (hN(p * 90.0) - 0.5) * 0.12 * hAA(90.0);
  } else if (k > 6.5 && k < 7.5) {
    // tejido de punto: canales finos
    m += sin((p.x * 0.7 + p.z) * 420.0) * 0.18 * hAA(420.0);
  } else if (k > 7.5) {
    // metal: un poco de brillo irregular
    m += (hN(p * 120.0) - 0.5) * 0.25;
  } else {
    // piel: apenas más rosada en mejillas y nudillos, sin manchas
    m += (hN(p * 6.0) - 0.5) * 0.05;
  }
  diffuseColor.rgb *= m;
}
`;
// brillo de borde: el cuero y el oro reflejan algo de luz al mirarlos de canto
const SHEEN_APPLY = /* glsl */ `
{
  float fr = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5);
  if (vCloth > 5.5 && vCloth < 6.5) outgoingLight += vec3(0.1, 0.1, 0.11) * fr + vec3(0.012);
  else if (vCloth > 4.5 && vCloth < 5.5) outgoingLight += vec3(0.05, 0.04, 0.03) * fr;
  else if (vCloth > 7.5) outgoingLight += diffuseColor.rgb * (0.3 + 0.8 * fr);
}
`;
const matHero = new THREE.MeshLambertMaterial({ vertexColors: true });
matHero.onBeforeCompile = (sh) => {
  sh.vertexShader = 'attribute float cloth;\nvarying vec3 vRest;\nvarying float vCloth;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvCloth = cloth;');
  sh.fragmentShader = CLOTH_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + CLOTH_APPLY)
    .replace('#include <opaque_fragment>', SHEEN_APPLY + '#include <opaque_fragment>');
};
matHero.customProgramCacheKey = () => 'gye-hero-cloth-2';

let heroGeo = null;
export function makeHero(opts = {}) {
  heroGeo ??= buildGeometry();
  const bones = BONES.map(([name, parent, x, y, z]) => {
    const bone = new THREE.Bone();
    bone.name = name;
    if (parent < 0) bone.position.set(x, y, z);
    else { const p = BONES[parent]; bone.position.set(x - p[2], y - p[3], z - p[4]); }
    return bone;
  });
  BONES.forEach(([, parent], i) => { if (parent >= 0) bones[parent].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(heroGeo, matHero);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.frustumCulled = false; // siempre está en pantalla; evita recalcular la esfera con los huesos
  const g = new THREE.Group();
  g.add(mesh);
  const rest = bones.map((bn) => bn.position.clone());
  g.userData = { hero: true, mesh, bones, rest, phase: 0, move: 0, run: 0, lean: 0, look: 0, gy: 0, gp: 0, ex: 0, bp: 0, t: 0, it: 0,
    w: [1, 0, 0], act: null, at: 0, arate: 1, aw: 0, ahold: false };
  regPerson(g, (opts.scale || 1.05) * UP); // mismo tamaño que el resto de personas
  return g;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// Animaciones: cuaterniones locales de los 14 huesos y desplazamiento de la cadera, cuadro por cuadro.
// Las vueltas de caminar, trotar y correr empiezan con el pie izquierdo adelante, así se mezclan
// en la misma fase del paso.
const NB = BONES.length;
const CLIP = {};
for (const [k, c] of Object.entries(HERO_ANIMS)) {
  CLIP[k] = { dur: c.dur, stride: c.stride, n: c.n, loop: ['walk', 'jog', 'run', 'idle'].includes(k),
    q: Float32Array.from(c.q, (v) => v / 1000), h: Float32Array.from(c.h, (v) => v / 1000) };
}
const LOCO = [CLIP.walk, CLIP.jog, CLIP.run];
// velocidad natural de cada una (en largos del modelo por segundo): ~1,7 caminar, ~3,2 trotar, ~4,3 correr
const NAT = LOCO.map((c) => c.stride / c.dur);

const accQ = new Float32Array(NB * 4), accH = new Float32Array(3);
let accN = 0;
function addClip(c, x, w) {
  if (w < 1e-4) return;
  // x: cuadro (con fracción); las vueltas dan la vuelta, los tramos se quedan en el último cuadro
  let i0, i1, f;
  if (c.loop) { x = ((x % c.n) + c.n) % c.n; i0 = Math.floor(x); i1 = (i0 + 1) % c.n; f = x - i0; }
  else { x = Math.max(0, Math.min(c.n - 1, x)); i0 = Math.min(c.n - 2, Math.floor(x)); i1 = i0 + 1; f = x - i0; }
  const q = c.q, a = i0 * NB * 4, b = i1 * NB * 4;
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    let ax = q[a + o], ay = q[a + o + 1], az = q[a + o + 2], aw = q[a + o + 3];
    let bx = q[b + o], by = q[b + o + 1], bz = q[b + o + 2], bw = q[b + o + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let x2 = ax + (bx - ax) * f, y2 = ay + (by - ay) * f, z2 = az + (bz - az) * f, w2 = aw + (bw - aw) * f;
    // mismo hemisferio que lo ya sumado
    if (accN && accQ[o] * x2 + accQ[o + 1] * y2 + accQ[o + 2] * z2 + accQ[o + 3] * w2 < 0) { x2 = -x2; y2 = -y2; z2 = -z2; w2 = -w2; }
    accQ[o] += x2 * w; accQ[o + 1] += y2 * w; accQ[o + 2] += z2 * w; accQ[o + 3] += w2 * w;
  }
  const h = c.h, ha = i0 * 3, hb = i1 * 3;
  for (let k = 0; k < 3; k++) accH[k] += (h[ha + k] + (h[hb + k] - h[ha + k]) * f) * w;
  accN++;
}

// Empieza una animación de una sola vez: 'jump' (saltar), 'sit' (sentarse para entrar al carro),
// 'stand' (pararse al bajar). rate: más rápido que la captura; hold: se queda en el último cuadro;
// now: sin mezclar desde la pose anterior. Devuelve cuánto dura (s).
export function heroAction(g, name, { rate = 1, hold = false, now = false } = {}) {
  const u = g.userData, c = CLIP[name];
  if (!u || !c) return 0;
  u.act = name; u.at = 0; u.arate = rate; u.ahold = hold;
  if (now) u.aw = 1;
  return c.dur / rate;
}
// corta la animación de una sola vez (por ejemplo, si el juego mueve al jugador a otro lado)
export function heroStop(g) { const u = g.userData; if (u) { u.act = null; u.aw = 0; } }
// La capa de pelea (fightanim.js): puñetes, patadas, guardia, golpes recibidos y caídas van encima de todo lo
// demás. heroFight(g) la devuelve (se crea al pedirla): .play('punchR'), .stop(), .cut()
export function heroFight(g) { const u = g.userData; return u.fl || (u.fl = new FightLayer()); }
// ¿está saltando (la animación de una sola vez es el salto)?
export function heroJumping(g) { const u = g.userData; return u.act === 'jump' && u.at < CLIP.jump.dur * 0.8; }
// tiempo que le queda a la animación de una sola vez (0 si no hay)
export function heroActionLeft(g) {
  const u = g.userData;
  return u.act ? Math.max(0, (CLIP[u.act].dur - u.at) / u.arate) : 0;
}

const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion();
const _ax = new THREE.Vector3(1, 0, 0), _ay = new THREE.Vector3(0, 1, 0), _az = new THREE.Vector3(0, 0, 1);

// speed: m/s (como Player.speed); turn: rad/s del rumbo (para inclinarse en las curvas)
// ground(x, z, ref): altura del piso en el mundo (suelo.js); con ella cada pie pisa lo que tiene debajo
// gaze: punto del mundo que mira (mirada.js) o null
export function animateHero(g, speed, dt, turn = 0, ground = null, gaze = null) {
  const u = g.userData, bn = u.bones;
  if (!u.hero) return;
  u.t += dt;
  // velocidad respecto al cuerpo: el mismo paso se ve igual de cerca (vista baja) o de lejos
  const v = speed / (g.scale.x || 1);
  // cuánto de cada andar: caminar → trotar → correr
  let tw = 1, tj = 0, tr = 0;
  if (v > NAT[2]) { tw = 0; tr = 1; }
  else if (v > NAT[1]) { tr = (v - NAT[1]) / (NAT[2] - NAT[1]); tj = 1 - tr; tw = 0; }
  else if (v > NAT[0]) { tj = (v - NAT[0]) / (NAT[1] - NAT[0]); tw = 1 - tj; }
  const k = Math.min(1, dt * 5), w = u.w;
  w[0] += (tw - w[0]) * k; w[1] += (tj - w[1]) * k; w[2] += (tr - w[2]) * k;
  const ws = w[0] + w[1] + w[2]; w[0] /= ws; w[1] /= ws; w[2] /= ws;
  u.move += (smooth((v - 0.05) / 0.9) - u.move) * Math.min(1, dt * 7);
  u.run = w[1] + w[2]; // trotar o correr: hay un instante con los dos pies en el aire
  // girar parado: da pasitos en el sitio en vez de rotar sobre los pies quietos
  const tsw = smooth((Math.abs(turn) - 1.2) / 2.5) * (1 - smooth(v / 1.2)) * (u.act || (u.fl && u.fl.c) ? 0 : 1);
  u.ts = (u.ts || 0) + (tsw - (u.ts || 0)) * Math.min(1, dt * 6);
  const mv = Math.max(u.move, 0.55 * u.ts);
  // la fase avanza con lo recorrido; muy despacio, el paso no se vuelve cámara lenta
  const stride = w[0] * LOCO[0].stride + w[1] * LOCO[1].stride + w[2] * LOCO[2].stride;
  u.phase = (u.phase + (Math.max(v, NAT[0] * 0.55 * mv) / stride) * dt) % 1;
  u.it = (u.it + dt) % CLIP.idle.dur;

  // animación de una sola vez encima (saltar, sentarse, pararse)
  let aw = 0, ac = null;
  if (u.act) {
    ac = CLIP[u.act];
    u.at += dt * u.arate;
    const done = u.at >= ac.dur;
    if (done && !u.ahold) u.aw -= u.aw * Math.min(1, dt * 7);
    else u.aw += (1 - u.aw) * Math.min(1, dt * 14);
    if (done && !u.ahold && u.aw < 0.01) { u.act = null; u.aw = 0; ac = null; }
    aw = u.aw;
  }

  accQ.fill(0); accH.fill(0); accN = 0;
  if (ac) addClip(ac, (u.at / ac.dur) * (ac.n - 1), aw);
  const lw0 = 1 - aw;
  for (let i = 0; i < 3; i++) addClip(LOCO[i], u.phase * LOCO[i].n, lw0 * mv * w[i]);
  addClip(CLIP.idle, (u.it / CLIP.idle.dur) * CLIP.idle.n, lw0 * (1 - mv));
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    const l = Math.hypot(accQ[o], accQ[o + 1], accQ[o + 2], accQ[o + 3]) || 1;
    bn[j].quaternion.set(accQ[o] / l, accQ[o + 1] / l, accQ[o + 2] / l, accQ[o + 3] / l);
  }
  const hips = bn[B.hips], r0 = u.rest[B.hips];
  hips.position.set(r0.x + accH[0], r0.y + accH[1], r0.z + accH[2]);

  // pelea: el golpe (o la guardia, o la caída) manda sobre lo anterior; en guardia y caminando, las piernas
  // siguen el paso y solo el tronco y los brazos pelean
  const fl = u.fl;
  let fw = 0, fwLow = 0, fAir = false;
  if (fl && fl.c) {
    fw = fl.update(dt);
    if (fw > 0) {
      const c = fl.c, fq = fl.q;
      fAir = !!c.air;
      fwLow = fw * (c.legsFree ? 1 - smooth(mv * 1.6) : 1);
      for (let j = 0; j < NB; j++) {
        const wj = LOWER[j] ? fwLow : fw;
        if (wj < 1e-4) continue;
        const o = j * 4, q = bn[j].quaternion;
        const d = q.x * fq[o] + q.y * fq[o + 1] + q.z * fq[o + 2] + q.w * fq[o + 3] < 0 ? -1 : 1;
        q.set(q.x + (fq[o] * d - q.x) * wj, q.y + (fq[o + 1] * d - q.y) * wj, q.z + (fq[o + 2] * d - q.z) * wj, q.w + (fq[o + 3] * d - q.w) * wj).normalize();
      }
      hips.position.x += (r0.x + fl.h[0] - hips.position.x) * fwLow;
      hips.position.y += (r0.y + fl.h[1] - hips.position.y) * fwLow;
      hips.position.z += (r0.z + fl.h[2] - hips.position.z) * fwLow;
    }
  }
  const lw = lw0 * (1 - fw); // cuánto queda de andar o estar parado (para mirar, respirar, inclinarse)

  // inclinarse hacia adentro en las curvas, más corriendo; la cabeza se queda más derecha
  const leanWant = Math.max(-0.15, Math.min(0.15, turn * speed * 0.016)) * lw;
  u.lean += (leanWant - u.lean) * Math.min(1, dt * 6);
  hips.quaternion.premultiply(_q.setFromAxisAngle(_ax, u.lean));
  bn[B.head].quaternion.multiply(_q.setFromAxisAngle(_ax, -u.lean * 0.5));
  // al doblar, la cabeza mira primero hacia donde va y el pecho la sigue un poco
  const lookWant = Math.max(-0.45, Math.min(0.45, -turn * 0.12)) * (0.4 + 0.6 * mv) * lw;
  u.look += (lookWant - u.look) * Math.min(1, dt * 8);
  // mirar lo que pasa cerca (un carro, alguien): la cabeza gira y el pecho la sigue un poco;
  // corriendo casi no, y si queda muy atrás no se tuerce
  let gyw = 0, gpw = 0;
  if (gaze) {
    const m = g.matrix.elements, s2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1;
    const dx = gaze.x - m[12], dz = gaze.z - m[14];
    const lx = (m[0] * dx + m[2] * dz) / s2, lz = (m[8] * dx + m[10] * dz) / s2;
    const a = Math.atan2(-lz, lx);
    const k = 1 - smooth((Math.abs(a) - 1.25) / 0.5);
    gyw = Math.max(-1.15, Math.min(1.15, a)) * k;
    gpw = Math.max(-0.35, Math.min(0.3, Math.atan2(gaze.y - (m[13] + 1.62 * Math.sqrt(s2)), Math.hypot(dx, dz)))) * k;
  }
  const gw = lw * (1 - 0.75 * u.run * mv);
  u.gy += (gyw * gw - u.gy) * Math.min(1, dt * 3.5);
  u.gp += (gpw * gw - u.gp) * Math.min(1, dt * 3.5);
  // parado: la captura de reposo está algo encorvada y mira mucho a los lados por su cuenta; se endereza
  // un poco y la cabeza vuelve al frente, así lo que mira lo decide lo que pasa cerca (mirada.js)
  const iw = lw * (1 - mv);
  if (iw > 1e-3) {
    rotModel(bn, B.spine, _az, 0.11 * iw);
    rotModel(bn, B.chest, _az, 0.07 * iw);
    modelQ(bn, B.chest, _P2); modelQ(bn, B.head, _G2);
    _v1.set(1, 0, 0).applyQuaternion(_P2); _v2.set(1, 0, 0).applyQuaternion(_G2);
    const dyaw = Math.atan2(-_v2.z, _v2.x) - Math.atan2(-_v1.z, _v1.x);
    const d = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    rotModel(bn, B.head, _ay, -0.8 * d * iw);
  }
  // (los giros van en el espacio del cuerpo: girar = alrededor de la vertical, asentir = del eje lateral,
  // sea como sea que la captura tenga orientado cada hueso)
  rotModel(bn, B.spine, _ay, u.gy * 0.1);
  rotModel(bn, B.chest, _ay, u.look * 0.3 + u.gy * 0.22);
  rotModel(bn, B.head, _az, u.gp * 0.8);
  rotModel(bn, B.head, _ay, u.look + u.gy * 0.68);

  // respira: el pecho sube y los hombros se abren un poco; después de correr, más hondo y más rápido
  u.ex += ((u.run * mv > 0.5 ? 1 : 0) - u.ex) * dt * (u.run * mv > 0.5 ? 0.12 : 0.05);
  u.bp = (u.bp + dt * Math.PI * 2 * (0.27 + 0.33 * u.ex)) % (Math.PI * 2);
  const br = Math.sin(u.bp) * (1 + 1.6 * u.ex) * (0.35 + 0.65 * (1 - mv)) * lw;
  rotModel(bn, B.spine, _az, 0.007 * br);
  rotModel(bn, B.chest, _az, 0.016 * br);
  rotModel(bn, B.head, _az, -0.023 * br);
  rotModel(bn, B.armL, _ax, 0.018 * br);
  rotModel(bn, B.armR, _ax, -0.018 * br);

  // pies en el suelo: parado y caminando el pie de apoyo pisa justo; trotando, corriendo y saltando
  // la cadera sigue la captura (con su instante en el aire), y ningún pie se hunde
  const low = Math.min(soleY(bn, B.thighL, B.shinL, B.footL), soleY(bn, B.thighR, B.shinR, B.footR));
  let corr = -low * lw0 * (1 - fwLow) * (1 - u.run * mv);
  if (low + corr < 0 && !fAir) corr = -low;
  hips.position.y += corr;

  // cada pie sobre su piso (vereda, calle, escalón, rampa); en el aire o en el suelo tendido, no
  if (ground) footIK(g, u, bn, ground, dt, fAir ? 1 - fw : u.act === 'jump' ? 1 : Math.max(lw0, fw), mv);
}


// gira un hueso alrededor de un eje del cuerpo (no del hueso): local' = P⁻¹ · R · P · local
const PARENT = BONES.map((b) => b[1]);
const _P = new THREE.Quaternion(), _R = new THREE.Quaternion();
// rotación del hueso en el espacio del cuerpo
const _P2 = new THREE.Quaternion(), _G2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
function modelQ(bn, j, out) {
  out.copy(bn[j].quaternion);
  for (let p = PARENT[j]; p >= 0; p = PARENT[p]) out.premultiply(bn[p].quaternion);
  return out;
}
function rotModel(bn, j, axis, ang) {
  if (Math.abs(ang) < 1e-5) return;
  _P.identity();
  for (let p = PARENT[j]; p >= 0; p = PARENT[p]) _P.premultiply(bn[p].quaternion);
  _R.setFromAxisAngle(axis, ang);
  const q = bn[j].quaternion;
  q.premultiply(_P).premultiply(_R).premultiply(_P.invert()).normalize();
}

// ---------- pisada: los pies se apoyan en lo que tienen debajo ----------
// Por cada pie: la altura del piso bajo el talón y la punta (en el modelo, respecto a los pies del
// cuerpo) sube o baja ese tobillo; la cadera baja lo que haga falta para que la pierna del lado más bajo
// llegue; la rodilla se dobla en su mismo plano (pisada.js). En una rampa el pie se inclina con ella.
// No patina: el paso de la captura va al ritmo de lo que avanza el cuerpo (la fase sigue a la velocidad).
const LEGS = [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]];
const qa = (q) => [q.x, q.y, q.z, q.w];
const va = (v) => [v.x, v.y, v.z];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const setQ = (bone, q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; bone.quaternion.set(q[0] / l, q[1] / l, q[2] / l, q[3] / l); };
function footIK(g, u, bn, ground, dt, w, mv) {
  const ik = u.ik || (u.ik = { dy: [0, 0], pel: 0, seen: false });
  if (w < 1e-3) { ik.seen = false; return; }
  const s = g.scale.x || 1, rootY = g.position.y;
  g.updateMatrix();
  const m = g.matrix.elements;
  const W = (p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  const hips = bn[B.hips], Qh = qa(hips.quaternion);
  const first = !ik.seen;
  ik.seen = true;
  const legs = LEGS.map(([ti, si, fi], i) => {
    const Gt = qmul(Qh, qa(bn[ti].quaternion)), Gs = qmul(Gt, qa(bn[si].quaternion)), Gf = qmul(Gs, qa(bn[fi].quaternion));
    const H = vadd(va(hips.position), qrot(Qh, va(bn[ti].position)));
    const K = vadd(H, qrot(Gt, va(bn[si].position))), A = vadd(K, qrot(Gs, va(bn[fi].position)));
    const heel = vadd(A, qrot(Gf, SOLE[0])), toe = vadd(A, qrot(Gf, SOLE[1]));
    const c = 1 - smooth((Math.min(heel[1], toe[1]) - 0.03) / 0.12); // cuánto está apoyando
    // piso bajo el talón y la punta; en el aire, también un poco más adelante (para no rozar el bordillo)
    const ref = rootY + ik.dy[i] * s;
    const [hx, hz] = W(heel), [tx, tz] = W(toe);
    const gh = (ground(hx, hz, ref) - rootY) / s, gt = (ground(tx, tz, ref) - rootY) / s;
    let want = Math.max(gh, gt);
    if (c < 0.95) {
      // el pie sube de a poco (sin tirón): mira hasta un pie entero adelante para empezar a tiempo
      for (const f of [0.5, 1.0]) {
        const [ax, az] = W([toe[0] + (toe[0] - heel[0]) * f, toe[1], toe[2] + (toe[2] - heel[2]) * f]);
        want = Math.max(want, (ground(ax, az, ref) - rootY) / s);
      }
    }
    want = Math.max(-0.5, Math.min(0.5, want));
    ik.dy[i] = first ? want : ik.dy[i] + (want - ik.dy[i]) * Math.min(1, dt * (want > ik.dy[i] ? (c < 0.95 ? 28 : 45) : 14));
    // rampa: inclinación entre talón y punta (un escalón o un bordillo no inclinan el pie)
    const dd = gt - gh, fx = toe[0] - heel[0], fz = toe[2] - heel[2], fl = Math.hypot(fx, fz) || 1;
    const tilt = Math.abs(dd) < 0.09 ? Math.atan2(dd, fl) * c : 0;
    // parado: el pie que la captura deja apenas levantado (talón al aire) se apoya del todo
    const plant = Math.min(heel[1], toe[1]) * c * (1 - smooth(mv / 0.3)); // solo parado
    return { ti, si, fi, Gt, Gs, Gf, H, K, A, tilt, plant, ax: [-fz / fl, 0, fx / fl] };
  });
  // la cadera baja (o sube un poco) para que la pierna del pie más bajo llegue a su piso
  // la cadera baja con el pie más bajo, sin tirones (si queda alta, la rodilla se estira de a poco)
  const pelWant = Math.max(-0.35, Math.min(0.2, Math.min(ik.dy[0], ik.dy[1])));
  ik.pel = first ? pelWant : ik.pel + (pelWant - ik.pel) * Math.min(1, dt * 10);
  const shift = ik.pel * w;
  hips.position.y += shift;
  legs.forEach((L, i) => {
    const up = [0, shift, 0];
    const T = vadd(L.A, [0, (ik.dy[i] - L.plant) * w, 0]);
    const r = twoBone(vadd(L.H, up), vadd(L.K, up), vadd(L.A, up), T, qrot(L.Gt, [0, 0, 1]));
    const Gt = qmul(r.t, L.Gt), Gs = qmul(r.s, L.Gs);
    const Gf = Math.abs(L.tilt) > 1e-4 ? qmul(qaxis(L.ax, L.tilt * w), L.Gf) : L.Gf;
    setQ(bn[L.ti], qmul(qconj(Qh), Gt));
    setQ(bn[L.si], qmul(qconj(Gt), Gs));
    setQ(bn[L.fi], qmul(qconj(Gs), Gf));
  });
}
// altura (en el modelo) del punto más bajo del zapato: talón o punta
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
const SOLE = [[-0.095, -0.103, 0], [0.215, -0.103, 0]];
function soleY(bn, th, sh, ft) {
  const hips = bn[B.hips];
  hips.updateMatrix(); bn[th].updateMatrix(); bn[sh].updateMatrix(); bn[ft].updateMatrix();
  _m.multiplyMatrices(hips.matrix, bn[th].matrix).multiply(bn[sh].matrix).multiply(bn[ft].matrix);
  let y = Infinity;
  for (const q of SOLE) y = Math.min(y, _p.set(q[0], q[1], q[2]).applyMatrix4(_m).y);
  return y;
}
