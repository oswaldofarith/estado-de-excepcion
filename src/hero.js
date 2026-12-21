// El protagonista, hecho a partir del hombre de la portada: complexión gruesa, guayabera crema con
// bolsillo y alforzas, barba tupida oscura, pelo corto con los lados rebajados, piel trigueña.
// Es una sola malla con esqueleto (SkinnedMesh, una llamada de dibujo). Se mueve con animaciones de
// captura de movimiento de personas reales (heroanim-data.js): parado, caminar, trotar, correr, saltar,
// sentarse y pararse, mezcladas según la velocidad, sin sumar costo en el celular.
// Mira hacia +x (como el resto de personas del juego); los pies apoyan en y = 0.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { matActor } from './actors.js';
import { HERO_ANIMS } from './heroanim-data.js';
import { qmul, qconj, qrot, qaxis, twoBone } from './pisada.js';

export const HERO_COLORS = {
  skin: '#b27a52', skinDark: '#9a6644',
  shirt: '#f1e5c1', shirtShade: '#dccb9b', button: '#bfae84',
  pants: '#2a3246', shoes: '#33251c', sole: '#191512',
  hair: '#1c1511', fade: '#4b3a2f', beard: '#221813', teeth: '#f3eee4', eyes: '#17110d',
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
const TORSO = [
  [0.892, 0.115, 0.1, 0.155, 'shirtShade'], // borde interior del ruedo
  [0.885, 0.185, 0.165, 0.232, 'shirtShade'],
  [0.9, 0.188, 0.166, 0.232, 'shirt'],
  [0.96, 0.195, 0.16, 0.226, 'shirt'],
  [1.03, 0.214, 0.155, 0.216, 'shirt'],
  [1.11, 0.232, 0.15, 0.212, 'shirt'], // barriga
  [1.19, 0.233, 0.15, 0.211, 'shirt'],
  [1.27, 0.212, 0.152, 0.214, 'shirt'],
  [1.35, 0.19, 0.157, 0.221, 'shirt'], // pecho
  [1.42, 0.17, 0.152, 0.222, 'shirt'],
  [1.47, 0.145, 0.135, 0.21, 'shirt'],
  [1.51, 0.12, 0.114, 0.2, 'shirt'], // hombros
  [1.54, 0.095, 0.09, 0.14, 'shirt'],
  [1.56, 0.078, 0.076, 0.085, 'shirt'],
];
const PELVIS = [
  [0.79, 0.06, 0.06, 0.06, 'pants'], [0.83, 0.12, 0.12, 0.15, 'pants'], [0.9, 0.135, 0.14, 0.19, 'pants'],
  [0.98, 0.14, 0.145, 0.198, 'pants'], [1.03, 0.12, 0.13, 0.17, 'pants'],
];
const NECK = [
  [1.53, 0.078, 0.078, 0.082, 'shirt'], [1.575, 0.074, 0.074, 0.078, 'shirt'], // cuello de la camisa por detrás
  [1.578, 0.057, 0.057, 0.06, 'skin'], [1.63, 0.056, 0.058, 0.058, 'skin'], [1.69, 0.05, 0.055, 0.055, 'skin'],
];
// brazo: manga corta suelta, antebrazo que se afina hacia la muñeca
const ARM = [
  [1.535, 0.028, 0.028, 0.028, 'shirt'], [1.52, 0.055, 0.058, 0.056, 'shirt'], [1.49, 0.068, 0.07, 0.068, 'shirt'],
  [1.42, 0.07, 0.072, 0.069, 'shirt'], [1.34, 0.069, 0.07, 0.068, 'shirt'], [1.315, 0.07, 0.071, 0.069, 'shirtShade'],
  [1.305, 0.07, 0.071, 0.069, 'shirtShade'], [1.3, 0.05, 0.05, 0.049, 'skin'], [1.25, 0.049, 0.05, 0.048, 'skin'],
  [1.2, 0.047, 0.05, 0.046, 'skin'], [1.13, 0.049, 0.046, 0.045, 'skin'], [1.05, 0.042, 0.038, 0.038, 'skin'],
  [0.97, 0.034, 0.03, 0.031, 'skin'], [0.94, 0.03, 0.026, 0.026, 'skin'],
];
// pierna: pantalón de tela, algo suelto, con el ruedo sobre el zapato
const LEG = [
  [1.0, 0.1, 0.1, 0.098, 'pants'], [0.9, 0.1, 0.1, 0.097, 'pants'], [0.8, 0.095, 0.094, 0.091, 'pants'],
  [0.7, 0.087, 0.084, 0.083, 'pants'], [0.6, 0.078, 0.074, 0.074, 'pants'], [0.53, 0.075, 0.07, 0.071, 'pants'],
  [0.45, 0.071, 0.072, 0.07, 'pants'], [0.36, 0.068, 0.074, 0.069, 'pants'], [0.25, 0.063, 0.066, 0.064, 'pants'],
  [0.16, 0.061, 0.062, 0.062, 'pants'], [0.11, 0.063, 0.064, 0.063, 'pants'], [0.104, 0.045, 0.045, 0.045, 'pants'],
];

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

  // ---- tronco: guayabera suelta (por fuera del pantalón) sobre una barriga redonda
  loft(PELVIS, 10, 0, 0, () => [B.hips, B.hips, 0]);
  loft(TORSO, 16, 0.0, 0, torsoW);
  loft(NECK, 10, 0.012, 0, limbW(B.chest, B.head, 1.62, 1.58));
  // detalles de la guayabera: alforzas adelante y atrás, tapeta, bolsillo con botón, botones
  for (const s of [-1, 1]) {
    for (const z of [0.085, 0.135]) strip(s * z, 0.9, 1.44, 0.006, 1, C.shirtShade);
    for (const z of [0.07, 0.12]) strip(s * z, 0.9, 1.46, 0.006, -1, C.shirtShade);
  }
  strip(0.004, 0.9, 1.5, 0.014, 1, C.shirtShade);
  strip(-0.115, 1.29, 1.385, 0.045, 1, C.shirtShade, 0.006); // bolsillo, a su izquierda
  strip(-0.115, 1.37, 1.39, 0.047, 1, C.button, 0.009);
  for (const y of [1.45, 1.35, 1.25, 1.15, 1.05, 0.96]) {
    const { x } = torsoX(y, 0.004, 1);
    part(y > 1.26 ? B.chest : y > 1.05 ? B.spine : B.hips, ico, M(x + 0.012, y, 0.004, 0.012, 0.018, 0.018), C.button);
  }
  part(B.chest, sph, M(0.117, 1.512, 0, 0.012, 0.075, 0.055), C.skin); // escote abierto
  for (const s of [-1, 1]) part(B.chest, ico, M(0.088, 1.545, s * 0.052, 0.09, 0.022, 0.065, -s * 0.55, 0, -0.55), C.shirt); // cuello de la camisa

  // ---- cabeza: proporción de adulto, barba tupida, pelo corto rebajado a los lados
  const hy = 1.785;
  part(B.head, round, M(0.0, hy, 0, 0.23, 0.265, 0.2), C.skin);
  part(B.head, round, M(-0.03, hy + 0.0, 0, 0.222, 0.2, 0.208), C.fade); // lados y nuca rebajados
  part(B.head, PRIM.hemi, M(-0.012, hy + 0.012, 0, 0.25, 0.29, 0.218, 0, 0, 0.5), C.hair); // arriba, más tupido
  part(B.head, round, M(0.0, hy - 0.04, 0, 0.165, 0.13, 0.208), C.beard); // patillas y barba a los lados
  part(B.head, round, M(0.04, hy - 0.1, 0, 0.19, 0.15, 0.18), C.beard); // mentón y quijada
  part(B.head, sph, M(0.112, hy - 0.058, 0, 0.032, 0.024, 0.088), C.beard); // bigote
  part(B.head, box, M(0.129, hy - 0.072, 0, 0.008, 0.01, 0.045), C.teeth); // la sonrisa
  part(B.head, sph, M(0.112, hy - 0.022, 0, 0.05, 0.062, 0.04), C.skinDark); // nariz
  for (const s of [-1, 1]) {
    part(B.head, ico, M(0.0, hy - 0.005, s * 0.1, 0.035, 0.06, 0.024), C.skinDark); // orejas
    part(B.head, ico, M(0.104, hy + 0.005, s * 0.04, 0.018, 0.016, 0.024), C.eyes);
    part(B.head, box, M(0.106, hy + 0.028, s * 0.042, 0.014, 0.012, 0.05), C.hair); // cejas
  }

  // ---- brazos y manos
  for (const [arm, fore, s] of [[B.armL, B.foreL, -1], [B.armR, B.foreR, 1]]) {
    loft(ARM, 10, 0, s * 0.247, limbW(arm, fore, 1.27, 1.15));
    const z = s * 0.252;
    part(fore, sph, M(0.008, 0.875, z, 0.09, 0.16, 0.05, 0, 0, 0.12), C.skin); // mano con el pulgar, la palma hacia el cuerpo
  }
  // ---- piernas y zapatos
  for (const [th, sh, ft, s] of [[B.thighL, B.shinL, B.footL, -1], [B.thighR, B.shinR, B.footR, 1]]) {
    loft(LEG, 10, 0, s * 0.12, limbW(th, sh, 0.62, 0.45));
    const z = s * 0.12;
    part(ft, sph, M(0.058, 0.07, z, 0.3, 0.14, 0.112, 0, 0, 0.06), C.shoes); // zapato redondeado, con el empeine más alto
    part(ft, PRIM.cyl12, M(0.058, 0.014, z, 0.305, 0.028, 0.118), C.sole);
  }

  round.dispose();
  const geo = b.build();
  const n = b.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = wA[i]; si[i * 4 + 1] = wB[i]; sw[i * 4] = 1 - wT[i]; sw[i * 4 + 1] = wT[i]; }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return geo;
}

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
  const mesh = new THREE.SkinnedMesh(heroGeo, matActor);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.frustumCulled = false; // siempre está en pantalla; evita recalcular la esfera con los huesos
  const g = new THREE.Group();
  g.add(mesh);
  const rest = bones.map((bn) => bn.position.clone());
  g.userData = { hero: true, mesh, bones, rest, phase: 0, move: 0, run: 0, lean: 0, look: 0, t: 0, it: 0,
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
// tiempo que le queda a la animación de una sola vez (0 si no hay)
export function heroActionLeft(g) {
  const u = g.userData;
  return u.act ? Math.max(0, (CLIP[u.act].dur - u.at) / u.arate) : 0;
}

const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion();
const _ax = new THREE.Vector3(1, 0, 0), _ay = new THREE.Vector3(0, 1, 0);

// speed: m/s (como Player.speed); turn: rad/s del rumbo (para inclinarse en las curvas)
// ground(x, z, ref): altura del piso en el mundo (suelo.js); con ella cada pie pisa lo que tiene debajo
export function animateHero(g, speed, dt, turn = 0, ground = null) {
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
  const mv = u.move;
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
  const lw = 1 - aw;
  for (let i = 0; i < 3; i++) addClip(LOCO[i], u.phase * LOCO[i].n, lw * mv * w[i]);
  addClip(CLIP.idle, (u.it / CLIP.idle.dur) * CLIP.idle.n, lw * (1 - mv));
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    const l = Math.hypot(accQ[o], accQ[o + 1], accQ[o + 2], accQ[o + 3]) || 1;
    bn[j].quaternion.set(accQ[o] / l, accQ[o + 1] / l, accQ[o + 2] / l, accQ[o + 3] / l);
  }
  const hips = bn[B.hips], r0 = u.rest[B.hips];
  hips.position.set(r0.x + accH[0], r0.y + accH[1], r0.z + accH[2]);

  // inclinarse hacia adentro en las curvas, más corriendo; la cabeza se queda más derecha
  const leanWant = Math.max(-0.15, Math.min(0.15, turn * speed * 0.016)) * lw;
  u.lean += (leanWant - u.lean) * Math.min(1, dt * 6);
  hips.quaternion.premultiply(_q.setFromAxisAngle(_ax, u.lean));
  bn[B.head].quaternion.multiply(_q.setFromAxisAngle(_ax, -u.lean * 0.5));
  // al doblar, la cabeza mira primero hacia donde va y el pecho la sigue un poco
  const lookWant = Math.max(-0.45, Math.min(0.45, -turn * 0.12)) * (0.4 + 0.6 * mv) * lw;
  u.look += (lookWant - u.look) * Math.min(1, dt * 8);
  bn[B.head].quaternion.multiply(_q.setFromAxisAngle(_ay, u.look));
  bn[B.chest].quaternion.multiply(_qa.setFromAxisAngle(_ay, u.look * 0.3));

  // pies en el suelo: parado y caminando el pie de apoyo pisa justo; trotando, corriendo y saltando
  // la cadera sigue la captura (con su instante en el aire), y ningún pie se hunde
  const low = Math.min(soleY(bn, B.thighL, B.shinL, B.footL), soleY(bn, B.thighR, B.shinR, B.footR));
  let corr = -low * lw * (1 - u.run * mv);
  if (low + corr < 0) corr = -low;
  hips.position.y += corr;

  // cada pie sobre su piso (vereda, calle, escalón, rampa) y sin resbalar mientras apoya
  if (ground) footIK(g, u, bn, ground, dt, u.act === 'jump' ? 1 : lw, mv);
}

// ---------- pisada: los pies se apoyan en lo que tienen debajo ----------
// Por cada pie: la altura del piso bajo el talón y la punta (en el modelo, respecto a los pies del
// cuerpo) sube o baja ese tobillo; la cadera baja lo que haga falta para que la pierna del lado más bajo
// llegue; la rodilla se dobla en su mismo plano (pisada.js). En una rampa el pie se inclina con ella.
// Mientras el pie apoya andando, se queda donde pisó (hasta 10 cm), así no patina al doblar ni al frenar.
const LEGS = [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]];
const qa = (q) => [q.x, q.y, q.z, q.w];
const va = (v) => [v.x, v.y, v.z];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const setQ = (bone, q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; bone.quaternion.set(q[0] / l, q[1] / l, q[2] / l, q[3] / l); };
function footIK(g, u, bn, ground, dt, w, mv) {
  const ik = u.ik || (u.ik = { dy: [0, 0], pel: 0, lock: [null, null], off: [[0, 0], [0, 0]], seen: false });
  if (w < 1e-3) { ik.seen = false; ik.lock[0] = ik.lock[1] = null; return; }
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
    if (c < 0.9) {
      const [ax, az] = W([toe[0] + (toe[0] - heel[0]) * 0.6, toe[1], toe[2] + (toe[2] - heel[2]) * 0.6]);
      want = Math.max(want, (ground(ax, az, ref) - rootY) / s);
    }
    want = Math.max(-0.5, Math.min(0.5, want));
    ik.dy[i] = first ? want : ik.dy[i] + (want - ik.dy[i]) * Math.min(1, dt * (want > ik.dy[i] ? (c < 0.5 ? 40 : 24) : 14));
    // rampa: inclinación entre talón y punta (un escalón o un bordillo no inclinan el pie)
    const dd = gt - gh, fx = toe[0] - heel[0], fz = toe[2] - heel[2], fl = Math.hypot(fx, fz) || 1;
    const tilt = Math.abs(dd) < 0.09 ? Math.atan2(dd, fl) * c : 0;
    // pie que apoya andando: se queda donde pisó
    const [wx, wz] = W(A);
    if (mv > 0.3 && c > 0.97) { if (!ik.lock[i]) ik.lock[i] = [wx, wz]; } else if (c < 0.6 || mv < 0.2) ik.lock[i] = null;
    const off = ik.off[i];
    if (ik.lock[i]) {
      const dX = ik.lock[i][0] - wx, dZ = ik.lock[i][1] - wz;
      let ox = (m[0] * dX + m[2] * dZ) / (s * s), oz = (m[8] * dX + m[10] * dZ) / (s * s);
      const l = Math.hypot(ox, oz);
      if (l > 0.22) { ik.lock[i] = null; ox = oz = 0; } else if (l > 0.1) { ox *= 0.1 / l; oz *= 0.1 / l; }
      if (ik.lock[i]) { off[0] = ox; off[1] = oz; }
    }
    if (!ik.lock[i]) { const k = 1 - Math.min(1, dt * 10); off[0] *= k; off[1] *= k; }
    // parado: el pie que la captura deja apenas levantado (talón al aire) se apoya del todo
    const plant = Math.min(heel[1], toe[1]) * c * (1 - mv);
    return { ti, si, fi, Gt, Gs, Gf, H, K, A, tilt, plant, ax: [-fz / fl, 0, fx / fl] };
  });
  // la cadera baja (o sube un poco) para que la pierna del pie más bajo llegue a su piso
  const pelWant = Math.max(-0.35, Math.min(0.2, Math.min(ik.dy[0], ik.dy[1])));
  ik.pel = first ? pelWant : ik.pel + (pelWant - ik.pel) * Math.min(1, dt * 12);
  const shift = ik.pel * w;
  hips.position.y += shift;
  legs.forEach((L, i) => {
    const up = [0, shift, 0];
    const T = vadd(L.A, [ik.off[i][0] * w, (ik.dy[i] - L.plant) * w, ik.off[i][1] * w]);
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
