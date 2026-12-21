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
  ['armL', 2, 0, 1.49, -0.31], ['foreL', 4, 0, 1.22, -0.315],
  ['armR', 2, 0, 1.49, 0.31], ['foreR', 6, 0, 1.22, 0.315],
  ['thighL', 0, 0, 0.93, -0.12], ['shinL', 8, 0, 0.52, -0.12], ['footL', 9, 0, 0.1, -0.12],
  ['thighR', 0, 0, 0.93, 0.12], ['shinR', 11, 0, 0.52, 0.12], ['footR', 12, 0, 0.1, 0.12],
];
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

function buildGeometry() {
  const C = HERO_COLORS;
  const b = new Builder();
  const boneOf = []; // hueso de cada vértice
  const part = (bone, geo, m, color) => {
    const n0 = b.count;
    b.addGeometry(geo, m, color);
    for (let i = n0; i < b.count; i++) boneOf[i] = bone;
  };
  const box = PRIM.box, sph = PRIM.sphere, cyl = PRIM.cyl8;
  const round = new THREE.IcosahedronGeometry(0.5, 2); // cabeza y barba más redondas

  // ---- cadera: pantalón y el ruedo de la guayabera (se usa por fuera)
  part(B.hips, box, M(0, 0.97, 0, 0.3, 0.16, 0.42), C.pants);
  part(B.hips, box, M(0.01, 1.0, 0, 0.37, 0.15, 0.5), C.shirt);
  for (const z of [-0.2, 0.2]) part(B.hips, box, M(0.01, 0.97, z, 0.375, 0.03, 0.04), C.shirtShade); // aberturas del ruedo
  // ---- barriga (complexión gruesa)
  part(B.spine, box, M(0.02, 1.16, 0, 0.37, 0.24, 0.5), C.shirt);
  part(B.spine, sph, M(0.035, 1.15, 0, 0.33, 0.28, 0.46), C.shirt);
  // ---- pecho, hombros, cuello y detalles de la guayabera
  part(B.chest, box, M(0, 1.4, 0, 0.36, 0.3, 0.54), C.shirt);
  for (const s of [-1, 1]) part(B.chest, sph, M(0, 1.48, s * 0.27, 0.32, 0.2, 0.22), C.shirt); // hombros redondeados
  part(B.chest, cyl, M(0.01, 1.585, 0, 0.17, 0.1, 0.17), C.skin); // cuello
  part(B.chest, box, M(0.177, 1.505, 0, 0.012, 0.09, 0.07), C.skin); // escote abierto
  for (const s of [-1, 1]) {
    part(B.chest, box, M(0.15, 1.55, s * 0.07, 0.07, 0.045, 0.12, -s * 0.5, 0, -0.25), C.shirt); // cuello de la camisa
    part(B.chest, box, M(0.182, 1.32, s * 0.15, 0.008, 0.36, 0.014), C.shirtShade); // alforzas
    part(B.chest, box, M(0.182, 1.32, s * 0.2, 0.008, 0.36, 0.014), C.shirtShade);
    part(B.chest, box, M(-0.182, 1.33, s * 0.13, 0.008, 0.36, 0.014), C.shirtShade); // alforzas de la espalda
    part(B.spine, box, M(0.2, 1.15, s * 0.15, 0.03, 0.2, 0.014), C.shirtShade);
    part(B.spine, box, M(0.19, 1.15, s * 0.2, 0.03, 0.2, 0.014), C.shirtShade);
  }
  part(B.chest, box, M(0.183, 1.36, -0.15, 0.012, 0.1, 0.11), C.shirtShade); // bolsillo (a su izquierda)
  part(B.chest, box, M(0.186, 1.405, -0.15, 0.01, 0.025, 0.115), C.button);
  part(B.chest, box, M(0.183, 1.32, 0.005, 0.008, 0.36, 0.025), C.shirtShade); // tapeta de botones
  part(B.spine, box, M(0.205, 1.15, 0.005, 0.02, 0.22, 0.025), C.shirtShade);
  for (const y of [1.44, 1.32, 1.2]) part(y > 1.25 ? B.chest : B.spine, box, M(y > 1.25 ? 0.188 : 0.216, y, 0.005, 0.012, 0.022, 0.022), C.button);

  // ---- cabeza: redonda, barba tupida, pelo corto rebajado a los lados
  part(B.head, round, M(0.01, 1.79, 0, 0.29, 0.33, 0.28), C.skin);
  part(B.head, round, M(-0.035, 1.835, 0, 0.26, 0.21, 0.294), C.fade); // lados y nuca rebajados
  part(B.head, PRIM.hemi, M(-0.005, 1.845, 0, 0.305, 0.25, 0.29), C.hair); // arriba, más tupido
  part(B.head, box, M(0.115, 1.88, 0, 0.06, 0.05, 0.2, 0, 0, -0.5), C.hair); // entrada del pelo
  for (const s of [-1, 1]) part(B.head, box, M(0.0, 1.78, s * 0.148, 0.06, 0.085, 0.03), C.skinDark); // orejas
  part(B.head, round, M(0.045, 1.695, 0, 0.22, 0.23, 0.3), C.beard); // barba
  part(B.head, box, M(0.15, 1.752, 0, 0.035, 0.026, 0.12), C.beard); // bigote
  part(B.head, box, M(0.157, 1.727, 0, 0.012, 0.018, 0.075), C.teeth); // la sonrisa
  part(B.head, box, M(0.165, 1.785, 0, 0.05, 0.06, 0.045), C.skinDark); // nariz
  for (const s of [-1, 1]) {
    part(B.head, box, M(0.148, 1.81, s * 0.056, 0.02, 0.013, 0.026), C.eyes);
    part(B.head, box, M(0.146, 1.848, s * 0.057, 0.02, 0.014, 0.06), C.hair); // cejas
  }

  // ---- brazos: manga corta de guayabera, antebrazo y mano
  for (const [arm, fore, s] of [[B.armL, B.foreL, -1], [B.armR, B.foreR, 1]]) {
    const z = s * 0.31;
    part(arm, cyl, M(0, 1.36, z, 0.19, 0.27, 0.19), C.shirt);
    part(arm, cyl, M(0, 1.245, z, 0.2, 0.04, 0.2), C.shirtShade); // borde de la manga
    part(fore, sph, M(0, 1.22, z * 1.015, 0.13, 0.13, 0.13), C.skin); // codo
    part(fore, cyl, M(0, 1.09, z * 1.015, 0.13, 0.26, 0.13), C.skin);
    part(fore, box, M(0.01, 0.91, z * 1.015, 0.1, 0.13, 0.075), C.skin); // mano
  }
  // ---- piernas: pantalón oscuro y zapatos
  for (const [th, sh, ft, s] of [[B.thighL, B.shinL, B.footL, -1], [B.thighR, B.shinR, B.footR, 1]]) {
    const z = s * 0.12;
    part(th, cyl, M(0, 0.73, z, 0.21, 0.42, 0.21), C.pants);
    part(sh, sph, M(0, 0.52, z, 0.18, 0.18, 0.18), C.pants); // rodilla
    part(sh, cyl, M(0, 0.32, z, 0.17, 0.42, 0.17), C.pants);
    part(ft, box, M(0.06, 0.065, z, 0.3, 0.1, 0.14), C.shoes);
    part(ft, box, M(0.065, 0.012, z, 0.31, 0.03, 0.15), C.sole);
  }

  round.dispose();
  const geo = b.build();
  const n = b.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = boneOf[i]; sw[i * 4] = 1; }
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
  g.userData = { hero: true, mesh, bones, rest, phase: 0, move: 0, run: 0, lean: 0, t: 0 };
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
  const abd = mix(0.13, 0.08, rn * mv);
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
