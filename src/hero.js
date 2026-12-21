// El protagonista, hecho a partir del hombre de la portada: complexión gruesa, guayabera crema con
// bolsillo y alforzas, barba tupida oscura, pelo corto con los lados rebajados, piel trigueña.
// Es una sola malla con esqueleto (SkinnedMesh, una llamada de dibujo) para que caminar y correr
// muevan cadera, torso, brazos con codo, rodillas y pies sin sumar costo en el celular.
// Mira hacia +x (como el resto de personas del juego); los pies apoyan en y = 0.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { matActor } from './actors.js';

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
  part(B.chest, ico, M(0.118, 1.505, 0, 0.018, 0.09, 0.07), C.skin); // escote abierto
  for (const s of [-1, 1]) part(B.chest, ico, M(0.088, 1.545, s * 0.052, 0.09, 0.022, 0.065, -s * 0.55, 0, -0.55), C.shirt); // cuello de la camisa

  // ---- cabeza: proporción de adulto, barba tupida, pelo corto rebajado a los lados
  const hy = 1.785;
  part(B.head, round, M(0.0, hy, 0, 0.23, 0.265, 0.2), C.skin);
  part(B.head, round, M(-0.03, hy + 0.025, 0, 0.222, 0.205, 0.208), C.fade); // lados y nuca rebajados
  part(B.head, PRIM.hemi, M(-0.012, hy + 0.012, 0, 0.246, 0.27, 0.214, 0, 0, 0.5), C.hair); // arriba, más tupido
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
  g.userData = { hero: true, mesh, bones, rest, phase: 0, move: 0, run: 0, lean: 0, look: 0, t: 0 };
  regPerson(g, (opts.scale || 1.05) * UP); // mismo tamaño que el resto de personas
  return g;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => a + (b - a) * t;
const pos = (v) => (v > 0 ? v : 0);
const leg = { th: 0, kn: 0, ft: 0 };
const arm = { ua: 0, fa: 0 };

// pierna en su fase q (q = π/2: talón adelante; q = 3π/2: empuja atrás). w = caminar→correr
function legPose(q, w) {
  const s = Math.sin(q), c = Math.cos(q);
  // caminar
  const wTh = 0.4 * s;
  const wKn = -(0.06 + 0.62 * Math.pow(pos(Math.cos(q - 0.35)), 2) + 0.08 * pos(-c) * pos(s));
  const wFt = -(wTh + wKn) + 0.24 * Math.pow(pos(s), 2) * pos(c + 0.3) - 0.32 * Math.pow(pos(-s), 3) * pos(c + 0.2);
  // correr
  const rTh = 0.66 * s + 0.1;
  const rKn = -(0.22 + 1.4 * Math.pow(pos(Math.cos(q - 0.3)), 1.5) + 0.5 * c * c * (c < 0)); // la rodilla amortigua al pisar
  const rFt = -(rTh + rKn) * 0.55 + 0.15 * s - 0.18;
  leg.th = mix(wTh, rTh, w); leg.kn = mix(wKn, rKn, w); leg.ft = mix(wFt, rFt, w);
  return leg;
}
// brazo: a = +1 adelante, -1 atrás (opuesto a la pierna del mismo lado)
function armPose(a, w) {
  arm.ua = mix(0.36 * a + 0.02, 0.85 * a - 0.12, w);
  arm.fa = mix(0.22 + 0.22 * pos(a), 1.3 + 0.3 * a, w);
  return arm;
}

// speed: m/s (como Player.speed); turn: rad/s del rumbo (para inclinarse en las curvas)
export function animateHero(g, speed, dt, turn = 0) {
  const u = g.userData, bn = u.bones;
  if (!u.hero) return;
  u.t += dt;
  // mezclas suaves: quieto → caminar → correr
  u.move += (smooth(speed / 2.6) - u.move) * Math.min(1, dt * 7);
  u.run += (smooth((speed - 5) / 3) - u.run) * Math.min(1, dt * 4);
  const mv = u.move, rn = u.run;
  // la fase avanza con lo recorrido: el paso se alarga al correr y la cadencia sube con la velocidad
  const stride = mix(4.2, 6.1, rn);
  u.phase = (u.phase + (Math.PI * 2 * speed / stride) * dt) % (Math.PI * 2);
  const p = u.phase, t = u.t;
  // al detenerse, las piernas vuelven juntas sin saltar (la mezcla con "quieto" hace el resto)
  const L = legPose(p, rn), thL = L.th, knL = L.kn, ftL = L.ft;
  const R = legPose(p + Math.PI, rn), thR = R.th, knR = R.kn, ftR = R.ft;
  const breath = Math.sin(t * 1.7);
  // quieto: peso apenas sobre una pierna, respiración
  const iTh = 0.03, iKn = -0.05, iFt = 0.02;
  bn[B.thighL].rotation.z = mix(iTh + 0.02, thL, mv);
  bn[B.shinL].rotation.z = mix(iKn - 0.03, knL, mv);
  bn[B.footL].rotation.z = mix(iFt, ftL, mv);
  bn[B.thighR].rotation.z = mix(iTh - 0.01, thR, mv);
  bn[B.shinR].rotation.z = mix(iKn, knR, mv);
  bn[B.footR].rotation.z = mix(iFt + 0.01, ftR, mv);
  // piernas un poco abiertas al estar quieto
  bn[B.thighL].rotation.x = mix(0.04, 0.0, mv); bn[B.thighR].rotation.x = mix(-0.04, 0.0, mv);

  const aL = armPose(-Math.sin(p), rn), uaL = aL.ua, faL = aL.fa;
  const aR = armPose(Math.sin(p), rn), uaR = aR.ua, faR = aR.fa;
  const iUa = 0.04 + breath * 0.01, iFa = 0.14;
  bn[B.armL].rotation.z = mix(iUa, uaL, mv); bn[B.foreL].rotation.z = mix(iFa, faL, mv);
  bn[B.armR].rotation.z = mix(iUa, uaR, mv); bn[B.foreR].rotation.z = mix(iFa, faR, mv);
  // brazos separados del cuerpo (la barriga), un poco más pegados al correr
  const abd = mix(0.1, 0.075, rn * mv);
  bn[B.armL].rotation.x = abd; bn[B.armR].rotation.x = -abd;
  bn[B.foreL].rotation.x = 0.04; bn[B.foreR].rotation.x = -0.04;

  // cadera: sube y baja, se mece hacia la pierna de apoyo, gira con el paso
  const bobW = 0.022 * Math.cos(2 * p) - 0.008;
  const bobR = -0.045 * Math.cos(2 * p) - 0.07;
  const hips = bn[B.hips], r0 = u.rest[B.hips];
  hips.position.set(r0.x + mix(0, 0.02, rn) * mv, r0.y + mix(0.002 * breath, mix(bobW, bobR, rn), mv), r0.z + mix(0.008 * Math.sin(t * 0.45), mix(0.024, 0.012, rn) * Math.cos(p), mv));
  hips.rotation.y = -mix(0.13, 0.17, rn) * Math.sin(p) * mv;
  // inclinarse hacia adentro en las curvas, más corriendo
  const leanWant = Math.max(-0.15, Math.min(0.15, turn * speed * 0.016));
  u.lean += (leanWant - u.lean) * Math.min(1, dt * 6);
  hips.rotation.x = u.lean + mix(0, 0.03 * Math.cos(p), mv) * (1 - rn);
  // torso: se inclina hacia adelante al correr y contrarresta el giro de la cadera
  const sp = bn[B.spine], ch = bn[B.chest], hd = bn[B.head];
  sp.rotation.z = mv * mix(-0.04, -0.2, rn);
  sp.rotation.y = mix(0.12, 0.14, rn) * Math.sin(p) * mv;
  ch.rotation.y = mix(0.1, 0.16, rn) * Math.sin(p) * mv;
  ch.rotation.z = 0.012 * breath * (1 - mv) + mv * mix(-0.01, -0.06, rn) + mv * 0.015 * Math.cos(2 * p) * rn;
  ch.rotation.x = -u.lean * 0.4;
  // la cabeza mira al frente: compensa la inclinación y el giro
  hd.rotation.z = -(sp.rotation.z + ch.rotation.z) * 0.7 + 0.01 * Math.sin(t * 0.6) * (1 - mv);
  hd.rotation.y = -(hips.rotation.y + sp.rotation.y + ch.rotation.y) * 0.8;
  hd.rotation.x = -u.lean * 0.5;
  // al doblar, la cabeza mira primero hacia donde va y el pecho la sigue un poco
  const lookWant = Math.max(-0.45, Math.min(0.45, -turn * 0.12)) * (0.4 + 0.6 * mv);
  u.look += (lookWant - u.look) * Math.min(1, dt * 8);
  hd.rotation.y += u.look;
  ch.rotation.y += u.look * 0.3;

  // pies en el suelo. Caminando (y quieto) la cadera baja o sube para que el pie de apoyo pise justo.
  // Corriendo, la altura sigue el ciclo: baja al pisar, sube en el instante en el aire, y nunca deja
  // que un pie se hunda.
  const low = Math.min(soleY(bn, B.thighL, B.shinL, B.footL), soleY(bn, B.thighR, B.shinR, B.footR));
  const runD = -cycleLow(rn) - 0.025 * Math.cos(2 * p) - hips.position.y;
  hips.position.y += mix(-low, Math.max(runD, -low), rn * mv);
}

// punto más bajo de los pies en todo el ciclo de carrera (cálculo plano, guardado por mezcla)
const lowCache = new Map();
function cycleLow(w) {
  const k = Math.round(w * 50);
  let v = lowCache.get(k);
  if (v === undefined) {
    v = Infinity;
    for (let i = 0; i < 48; i++) v = Math.min(v, planarLow((i / 48) * Math.PI * 2, k / 50));
    lowCache.set(k, v);
  }
  return v;
}
function planarLow(q, w) {
  const { th, kn, ft } = legPose(q, w);
  const a2 = th + kn, a3 = a2 + ft;
  const ky = -0.02 - 0.41 * Math.cos(th), ay = ky - 0.42 * Math.cos(a2);
  let y = Infinity;
  for (const [px, py] of SOLE) y = Math.min(y, ay + px * Math.sin(a3) + py * Math.cos(a3));
  return y;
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
