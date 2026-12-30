// El protagonista, como en su hoja de personaje: hombre maduro y fornido, chaqueta de cuero negra abierta,
// camisa oscura estampada, cadena y pulsera de oro, jean oscuro recto con correa café y botas de cuero; pelo
// oscuro peinado hacia atrás con degradado a los lados y barba tupida.
// La malla es el modelo de Tripo H3.1 (Higgsfield) hecho desde la hoja, aligerado y con una sola textura
// (pipeline/protagonista, ver su README): ojos color miel, la trama del jean suavizada y las orejas un poco
// más chicas. Es una sola malla con esqueleto de 27 huesos (SkinnedMesh, una llamada de dibujo): los 14 de
// siempre (los que mueven las animaciones y la pelea) más cuello, clavículas, manos, dedos, pulgares y puntas
// de los pies, que siguen a los de siempre. En reposo tiene los brazos rectos y un poco abiertos (la chaqueta
// es ancha) y las piernas rectas.
// Se mueve con animaciones de captura de movimiento de personas reales (heroanim-data.js): parado, caminar,
// trotar, correr, saltar, sentarse y pararse, mezcladas según la velocidad.
// Mira hacia +x (como el resto de personas del juego); los pies apoyan en y = 0.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { HERO_BODY } from './herobody-data.js';
import { acomoda, cuerpoCubre, narizDe, PUNO_HEROE } from './cubrirse.js';
import { HERO_ANIMS, paradaHeroe, pasosHeroe } from './parado.js';
import { qmul, qconj, qrot, qaxis, twoBone } from './pisada.js';
import { FightLayer, LOWER, FIGHT } from './fightanim.js';
import { GestoHeroe } from './gestos3d.js';
import { reloj } from './reloj.js';
import { cojea, pasoCorto, vaiven } from './cojera.js';

// huesos: nombre, padre, posición de la articulación (en el modelo, de pie). Los 14 primeros son los de
// las animaciones (mismo orden que heroanim-data.js y fightanim.js).
const BONES = HERO_BODY.bones;
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const ANB = 14; // huesos con animación
const FIST = [1.3, 1.45, 0.4, 1.3, 1.3]; // puño cerrado (radianes): nudillo, segunda falange, pulgar hacia la palma, hacia abajo, cruzado
const _tq = new THREE.Quaternion(), _tq2 = new THREE.Quaternion();

const b64 = (s) => {
  if (typeof atob === 'function') { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; }
  const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
// D: el cuerpo con la chaqueta de cuero (herobody-data.js) o uno de los conjuntos de public/ropa (vestuario.js), con las mismas partes
function buildGeometry(D = HERO_BODY) {
  const n = D.n;
  const geo = new THREE.BufferGeometry();
  const pos = new Int16Array(b64(D.pos)), nrm = new Int8Array(b64(D.nrm)), uv = new Uint16Array(b64(D.uv));
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  for (let i = 0; i < n * 3; i++) { P[i] = pos[i] / D.pq; N[i] = nrm[i] / 127; }
  for (let i = 0; i < n * 2; i++) U[i] = uv[i] / 65535;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(new Uint8Array(b64(D.si))), 4));
  geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(new Uint8Array(b64(D.sw)), 4, true));
  geo.setIndex(new THREE.Uint16BufferAttribute(new Uint16Array(b64(D.idx)), 1));
  geo.computeBoundingSphere();
  return geo;
}
// la textura: el cuerpo arriba y la cara (con más detalle) abajo a la izquierda; las coordenadas cuentan desde arriba
const heroTex = new THREE.Texture();
heroTex.colorSpace = THREE.SRGBColorSpace;
heroTex.anisotropy = 4;
heroTex.flipY = false;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => { heroTex.image = im; heroTex.needsUpdate = true; };
  im.src = HERO_BODY.tex;
}
// un poco de luz propia (como la luz de personaje de los juegos): de noche y a contraluz se le ve la cara
const materialDe = (tex) => new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.16 });
const matHero = materialDe(heroTex);

let heroGeo = null;
// las medidas de su cuerpo para cubrirse: dónde tiene la nariz, los hombros y los puños
let HERO_CUBRE = null;
function cuerpoHeroe() {
  heroGeo ??= buildGeometry();
  const pos = heroGeo.attributes.position.array, si = heroGeo.attributes.skinIndex.array, sw = heroGeo.attributes.skinWeight.array, due = new Uint8Array(pos.length / 3);
  for (let i = 0; i < due.length; i++) { let k = 0; for (let t = 1; t < 4; t++) if (sw[i * 4 + t] > sw[i * 4 + k]) k = t; due[i] = si[i * 4 + k]; }
  const off = BONES.slice(0, ANB).map(([, p, ...r]) => (p < 0 ? r : r.map((v, k) => v - BONES[p][2 + k])));
  return cuerpoCubre(off, PUNO_HEROE, narizDe(pos, due, BONES[B.head].slice(2)));
}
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
  const hora = reloj(0.0475, 0.035); bones[B.foreL].add(hora);
  const rest = bones.map((bn) => bn.position.clone());
  g.userData = { hero: true, mesh, bones, rest, hora, phase: 0, move: 0, run: 0, lean: 0, look: 0, gy: 0, gp: 0, ex: 0, bp: 0, t: 0, it: 0,
    w: [1, 0, 0], act: null, at: 0, arate: 1, aw: 0, ahold: false };
  regPerson(g, (opts.scale || 1.05) * UP); // mismo tamaño que el resto de personas
  return g;
}

// Otra ropa (vestuario.js): cambia la malla y la textura, con los mismos huesos y las mismas animaciones.
// ropa: lo que devuelve cortaRopa, o null para volver a la chaqueta de cuero.
export function cortaRopa(D, tex) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.flipY = false; tex.needsUpdate = true;
  return { geo: buildGeometry(D), mat: materialDe(tex), dispose() { this.geo.dispose(); this.mat.map.dispose(); this.mat.dispose(); } };
}
export function visteHeroe(g, ropa) {
  const u = g.userData;
  u.mesh.geometry = ropa ? ropa.geo : heroGeo; u.mesh.material = ropa ? ropa.mat : matHero;
  u.ropa = ropa ? ropa.id || null : null; // ratos.js: sin chaqueta no se la acomoda
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// Animaciones: cuaterniones locales de los 14 huesos de siempre y desplazamiento de la cadera, cuadro por cuadro.
// Las vueltas de caminar, trotar y correr empiezan con el pie izquierdo adelante, así se mezclan
// en la misma fase del paso.
const NB = ANB;
// (retarget.py pasó las capturas al largo de las piernas del modelo anterior; legk las lleva a las de este)
const LEGK = HERO_BODY.legk || 1;
const CLIP = {}, MEDIDAS = BONES.slice(0, NB).map((b) => b.slice(2)), PARADO = paradaHeroe(MEDIDAS); // se para con las piernas separadas (en sus propios largos: sin LEGK)
for (const [k, c] of Object.entries({ ...HERO_ANIMS, ...pasosHeroe(MEDIDAS, LEGK), idle: { ...PARADO, h: PARADO.h.map((v) => v / LEGK) } })) {
  CLIP[k] = { dur: c.dur, stride: c.stride * LEGK, n: c.n, loop: ['walk', 'jog', 'run', 'idle'].includes(k),
    q: Float32Array.from(c.q, (v) => v / 1000), h: Float32Array.from(c.h, (v) => (v / 1000) * LEGK) };
}
const LOCO = [CLIP.walk, CLIP.jog, CLIP.run];
// velocidad natural de cada una (en largos del modelo por segundo): ~1,7 caminar, ~3,2 trotar, ~4,3 correr
// (sin LEGK: el cambio de caminar a trotar queda a la misma velocidad del juego que antes; con las piernas del
// modelo nuevo, 6 % más cortas, al volver de correr quedaba trotando a paso normal)
const NAT = LOCO.map((c) => c.stride / LEGK / c.dur);
// salto de carrera: despega de un pie siguiendo la zancada, en el aire va con las piernas abiertas (la fase de la
// carrera donde más se separan: izquierda adelante en 0,14, derecha en 0,64), cae sobre el pie de adelante y sigue
// corriendo; air y land en segundos, h: altura de la cadera (largos del modelo)
const RJ = { split: [0.14, 0.64], air: 0.6, land: 0.16, h: 0.3 };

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
  u.act = name; u.at = 0; u.arate = rate; u.ahold = hold; u.jr = 0;
  if (now) u.aw = 1;
  // saltar corriendo: no hace el salto de parado (se agacha y junta los pies) sino un salto de carrera, con la
  // misma zancada (ver RJ más abajo)
  if (name === 'jump' && u.run * u.move > 0.5) {
    u.jr = 1; u.jp0 = u.phase; u.jrate = 0;
    const a = RJ.split.map((f) => ((f - u.phase) % 1 + 1) % 1).map((d) => (d < 0.04 ? d + 0.5 : d));
    u.jd = Math.min(...a); u.jf = (u.phase + u.jd) % 1 < 0.5 ? 0 : 1; // pierna de adelante: 0 izq., 1 der.
    u.arate = c.dur / (RJ.air + RJ.land);
  }
  return c.dur / u.arate;
}
// corta la animación de una sola vez (por ejemplo, si el juego mueve al jugador a otro lado)
export function heroStop(g) { const u = g.userData; if (u) { u.act = null; u.aw = 0; } }
// La capa de pelea (fightanim.js): puñetes, patadas, guardia, golpes recibidos y caídas van encima de todo lo
// demás. heroFight(g) la devuelve (se crea al pedirla): .play('punchR'), .stop(), .cut()
export function heroFight(g) { const u = g.userData; return u.fl || (u.fl = new FightLayer(HERO_FIGHT)); }
// golpes de boxeadores reales (retarget.py, fight_*): reemplazan los de poses clave solo en el protagonista.
// Van un poco más rápidos que la captura (el juego pide golpes vivos); el momento del golpe, desde cuándo se
// encadena y por dónde entra encadenado se escalan con la duración
const FSPD = 1.25;
// el golpe de captura pega cuando pega el boxeador; lo que se puede encadenar va igual de lejos detrás del golpe que en
// la animación de poses clave, y la entrada encadenada se adelanta en la misma proporción
function fightTimes(base, hit, r) {
  return { hit, cancel: Math.min(base.dur * r, hit + (base.cancel - base.hit) * r), skip: Math.min(hit * 0.5, (base.skip || 0) * (hit / base.hit)) };
}
const HERO_FIGHT = {};
for (const [k, c] of Object.entries(HERO_ANIMS)) {
  if (!k.startsWith('fight_')) continue;
  const name = k.slice(6), base = FIGHT[name];
  if (!base) continue;
  // la guardia es una vuelta: sampleFight espera el primer cuadro repetido al final
  const cq = base.loop ? [...c.q, ...c.q.slice(0, 56)] : c.q, ch = base.loop ? [...c.h, ...c.h.slice(0, 3)] : c.h;
  const dur = base.loop ? c.dur : c.dur / FSPD, r = dur / base.dur;
  HERO_FIGHT[name] = { ...base, name, dur, n: cq.length / 56, q: Float32Array.from(cq, (v) => v / 1000), h: Float32Array.from(ch, (v) => v / 1000),
    ...(c.hit != null ? fightTimes(base, c.hit / FSPD, r) : {}) };
}
// Los golpes que muestra solo (g.userData.gesto = 'combo' o 'patada'), sin pelear con nadie: se pone en guardia, los suelta encadenados
// como en una pelea, vuelve a la guardia, se para un rato y otra vez. Va en su propia capa: si pelea de verdad, camina o salta, la suelta
export const SERIE = { combo: [['ready', 0.5], ['punchR'], ['punchL'], ['hookR'], ['ready', 0.9], [null, 1.1]], patada: [['ready', 0.6], ['kickHigh'], ['ready', 0.9], [null, 1.1]] };
function muestra(u, dt, quieto) {
  const S = quieto && !u.board && SERIE[u.gesto], m = u.mu;
  if (!S || (m && m.id !== u.gesto)) { if (m) { m.fl.stop(); m.id = null; if (!m.fl.c) u.mu = null; } return m ? m.fl : null; }
  if (m && m.id) m.t += dt; else if (!m) u.mu = { fl: new FightLayer(HERO_FIGHT), id: u.gesto, i: -1, t: 0 }; else { m.id = u.gesto; m.i = -1; }
  const o = u.mu, cuanto = o.i < 0 ? 0 : S[o.i][1], c = o.fl.c;
  if (o.i < 0 || o.t >= (cuanto ?? c.cancel - o.desde)) { // el que sigue: encadenado, entra ya empezado
    const suelto = o.i >= 0 && !cuanto; o.i = (o.i + 1) % S.length; o.t = 0; const n = S[o.i][0];
    if (!n) o.fl.stop(); else { o.desde = suelto && !S[o.i][1] ? o.fl.clip(n).skip || 0 : 0; o.fl.play(n, { from: o.desde, fade: S[o.i][1] ? 0.22 : 0.1 }); }
  }
  return o.fl;
}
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
  if (u.cojo) u.gesto = null; // (cojeando no hace gestos)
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
  u.prate = Math.max(v, NAT[0] * 0.55 * mv) * vaiven(u.cojo || 0, u.phase) / (stride * pasoCorto(u.cojo || 0)); // vueltas de paso por segundo
  u.phase = (u.phase + u.prate * dt) % 1;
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

  // salto de carrera: la carrera sigue (sin la animación de salto encima) y lo que cambia es la fase: llega rápido
  // a las piernas abiertas, se queda ahí en el aire y al final avanza hasta apoyar el pie de adelante
  let jAir = 0, jHold = 0, jy = 0;
  if (u.act === 'jump' && u.jr) {
    u.aw = 0; aw = 0; ac = null;
    const t = u.at / u.arate, sa = t / RJ.air;
    if (sa < 1) {
      // sigue el paso al ritmo que traía y frena de a poco justo al llegar a las piernas abiertas (sin tirones)
      const r0 = Math.max(1.2, u.jrate || (u.jrate = u.prate)), tr = Math.min(0.75 * RJ.air, (2 * u.jd) / r0);
      const tl = 0.8 * RJ.air, x = Math.min(1, t / tr);
      let d = u.jd * (1 - (1 - x) * (1 - x));
      if (t > tr) d += 0.03 * Math.min(1, (t - tr) / Math.max(0.01, tl - tr));
      if (t > tl) d += 0.1 * (t - tl) / (RJ.air - tl);
      u.phase = (u.jp0 + d) % 1;
      jAir = 1; jy = RJ.h * 4 * sa * (1 - sa);
      jHold = smooth(x) * (1 - smooth((sa - 0.72) / 0.18));
    }
    u.jlp = u.phase;
  } else if (u.jr) u.jr = 0;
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
  if (jHold > 1e-3) {
    // en el aire las piernas se abren más que corriendo: la de adelante con la rodilla arriba, la de atrás estirada
    const [tf, sf, tb] = u.jf ? [B.thighR, B.shinR, B.thighL] : [B.thighL, B.shinL, B.thighR];
    rotModel(bn, tf, _az, 0.32 * jHold); rotModel(bn, sf, _az, -0.3 * jHold);
    rotModel(bn, tb, _az, -0.18 * jHold);
  }

  // pelea: el golpe (o la guardia, o la caída) manda sobre lo anterior; en guardia y caminando, las piernas
  // siguen el paso y solo el tronco y los brazos pelean
  // (u.board: la pose de subir o bajar de un vehículo, que pone player.js, va por el mismo camino)
  const fl = u.board || (u.fl && u.fl.c ? u.fl : muestra(u, dt, mv < 0.1 && !u.act));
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
      // cubierto, los puños delante de su cara (cubrirse.js); en los demás golpes no se toca nada
      const cu = (u.cu ??= { q: new Float64Array(NB * 4), w: 0 });
      cu.w += ((/^(guard|cubre|blockHit)/.test(c.name) ? 1 : 0) - cu.w) * Math.min(1, dt * 25);
      if (!u.board && cu.w > 0.01) {
        for (let j = 0; j < NB; j++) bn[j].quaternion.toArray(cu.q, j * 4);
        acomoda(cu.q, HERO_CUBRE ??= cuerpoHeroe(), fw * cu.w);
        for (const j of [B.armL, B.foreL, B.armR, B.foreR]) bn[j].quaternion.fromArray(cu.q, j * 4);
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
    gpw = Math.max(-0.35, Math.min(0.3, Math.atan2(gaze.y - (m[13] + 1.75 * Math.sqrt(s2)), Math.hypot(dx, dz)))) * k;
  }
  const gw = lw * (1 - 0.75 * u.run * mv);
  u.gy += (gyw * gw - u.gy) * Math.min(1, dt * 3.5);
  u.gp += (gpw * gw - u.gp) * Math.min(1, dt * 3.5);
  // parado: la captura de reposo mira mucho a los lados por su cuenta; la cabeza vuelve al frente, así lo que mira lo decide lo que pasa cerca (mirada.js)
  const iw = lw * (1 - mv);
  if (iw > 1e-3) {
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
  // los brazos vienen abiertos 10° en la malla (para que la manga no se meta en la chaqueta ancha) y las capturas
  // los abren algo más: parado y andando bajan junto al cuerpo, el brazo apenas y el antebrazo más (el codo queda
  // fuera de la chaqueta y la mano junto al jean); más parado, donde la captura los lleva más abiertos
  const ain = lw * (1 - (u.fist || 0)), rn = u.run * mv;
  const aIn = (0.035 + 0.015 * (1 - mv)) * ain * (1 - rn), fIn = (0.21 + 0.03 * (1 - mv)) * ain * (1 - rn); // corriendo no: con el codo doblado eso torcía la mano (parado.js ya los pone en su sitio)
  rotModel(bn, B.armL, _ax, -aIn); rotModel(bn, B.armR, _ax, aIn);
  rotModel(bn, B.foreL, _ax, -fIn); rotModel(bn, B.foreR, _ax, fIn);
  // después de un choque fuerte cojea (cojera.js; player.js dice cuánto)
  if (u.cojo) cojea(bn, SOLE, u.cojo * lw, mv, u.phase);

  // un gesto (poses.js: g.userData.gesto = 'saluda', 'taxi'… o null) manda sobre lo anterior; si se mueve, pelea o salta, lo suelta
  if (u.gesto && !u.ge) u.ge = new GestoHeroe(g, heroGeo, BONES, bn);
  const ge = u.ge && u.ge.avanza(u.gesto, dt, mv < 0.1 && !u.act && !(fl && fl.c));
  if (ge) { u.ge.aplicaHeroe(1 - mv); hips.position.x += u.ge.po.dx; }

  // huesos de ayuda: el cuello acompaña a la cabeza, las clavículas un poco a los brazos; los dedos van
  // algo cerrados y en la pelea hacen puño
  for (const [h, src, f] of HELP) bn[h].quaternion.identity().slerp(bn[src].quaternion, f);
  u.fist = (u.fist || 0) + ((fl && fl.c ? fl.fist ?? 1 : 0) - (u.fist || 0)) * Math.min(1, dt * 12);
  // corriendo, las manos se cierran a medias (no van con los dedos abiertos)
  const rc = 0.65 * u.run * mv * (1 - u.fist);
  // dos articulaciones por dedo: nudillo y segunda falange (la malla ya trae los dedos algo doblados)
  const fa = 0.06 + FIST[0] * u.fist + rc, fb = 0.04 + FIST[1] * u.fist + 0.8 * rc, ta = 0.08 + FIST[2] * u.fist + 0.5 * rc;
  bn[B.fingL].quaternion.setFromAxisAngle(_ax, -fa); bn[B.fingR].quaternion.setFromAxisAngle(_ax, fa);
  bn[B.fing2L].quaternion.setFromAxisAngle(_ax, -fb); bn[B.fing2R].quaternion.setFromAxisAngle(_ax, fb);
  // el pulgar se dobla hacia abajo y se cruza delante de los dedos (si solo gira hacia la palma queda tieso afuera)
  const tz = 0.24 + (FIST[3] - 0.24) * u.fist, ty = 0.24 + (FIST[4] - 0.24) * u.fist; // (algo plegado también en reposo: abierto se veía tieso)
  bn[B.thumbL].quaternion.setFromAxisAngle(_ay, -ty).multiply(_tq.setFromAxisAngle(_az, -tz)).multiply(_tq2.setFromAxisAngle(_ax, -ta));
  bn[B.thumbR].quaternion.setFromAxisAngle(_ay, ty).multiply(_tq.setFromAxisAngle(_az, -tz)).multiply(_tq2.setFromAxisAngle(_ax, ta));

  // pies en el suelo: parado y caminando el pie de apoyo pisa justo; trotando, corriendo y saltando
  // la cadera sigue la captura (con su instante en el aire), y ningún pie se hunde
  hips.position.y += jy;
  const low = Math.min(soleY(bn, B.thighL, B.shinL, B.footL), soleY(bn, B.thighR, B.shinR, B.footR));
  // (los golpes que muestra solo no se despegan del piso: la guardia de la captura da saltitos)
  let corr = -low * lw0 * (1 - (u.mu && fl === u.mu.fl ? 0 : fwLow)) * (1 - u.run * mv) * (1 - jAir);
  if (low + corr < 0 && !fAir) corr = -low;
  hips.position.y += corr;

  // cada pie sobre su piso (vereda, calle, escalón, rampa); en el aire o en el suelo tendido, no
  if (ground) footIK(g, u, bn, ground, dt, fAir ? 1 - fw : u.act === 'jump' ? 1 : Math.max(lw0, fw), mv);

  // las muñecas van un poco detrás del antebrazo al bracear (sueltas, no tiesas)
  const wr = u.wr || (u.wr = [null, null]);
  [[B.foreL, B.handL, 0], [B.foreR, B.handR, 1]].forEach(([fo, ha, i]) => {
    modelQ(bn, fo, _P2); _v1.set(0, -1, 0).applyQuaternion(_P2);
    const a = Math.atan2(_v1.x, -_v1.y);
    if (wr[i] === null || dt > 0.2) wr[i] = a;
    wr[i] += (a - wr[i]) * Math.min(1, dt * 9);
    const lag = Math.max(-0.3, Math.min(0.3, (wr[i] - a) * 0.45)) * (1 - u.fist);
    bn[ha].quaternion.identity();
    rotModel(bn, ha, _az, lag);
  });
  if (u.ge) u.ge.manos(hips.position.toArray());
  // el reloj va en la muñeca izquierda: gira con la mano (también con la de los gestos)
  const mi = u.ge && u.ge.po && u.ge.po.w > 0 && u.ge.po.manos[0].on ? u.ge.po.manos[0] : null;
  modelQ(bn, B.foreL, _P2).invert();
  if (mi) u.hora.quaternion.copy(_P2).multiply(_q.fromArray(mi.q)); else u.hora.quaternion.copy(bn[B.handL].quaternion).multiply(MANO_L);
  u.hora.position.copy(u.rest[B.handL]).add(_v1.set(0, -HORA, 0).applyQuaternion(u.hora.quaternion));
  // la punta del pie se dobla al despegar: el talón sube y los dedos siguen en el piso
  const toe = u.toe || (u.toe = [0, 0]);
  [[B.thighL, B.shinL, B.footL, B.toeL, 0], [B.thighR, B.shinR, B.footR, B.toeR, 1]].forEach(([th, sh, ft, to, i]) => {
    modelQ(bn, ft, _P2); _v1.set(1, 0, 0).applyQuaternion(_P2);
    const pitch = Math.asin(Math.max(-1, Math.min(1, _v1.y)));
    hips.updateMatrix(); bn[th].updateMatrix(); bn[sh].updateMatrix(); bn[ft].updateMatrix();
    _m.multiplyMatrices(hips.matrix, bn[th].matrix).multiply(bn[sh].matrix).multiply(bn[ft].matrix);
    const ty = _p.copy(bn[to].position).applyMatrix4(_m).y;
    const gy = u.ik && u.ik.seen ? u.ik.dy[i] : 0;
    const c = 1 - smooth((ty - gy - 0.06) / 0.06);
    const want = pitch < 0 ? Math.min(0.75, -pitch) * c : 0;
    toe[i] += (want - toe[i]) * Math.min(1, dt * 20);
    bn[to].quaternion.setFromAxisAngle(_az, toe[i]);
  });
}


// cómo cuelga la mano izquierda en la malla, y a cuánto de la muñeca va el reloj
const MANO_L = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...BONES[B.handL].slice(2).map((v, k) => v - BONES[B.foreL][2 + k])).normalize()), HORA = 0.016;
const HELP = [[B.neck, B.head, 0.4], [B.clavL, B.armL, 0.12], [B.clavR, B.armR, 0.12]];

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
    const air = mv > 0.15 && Math.min(heel[1], toe[1]) > 0.012; // ya despegó (caminando, la punta apenas se levanta)
    if (air) {
      // el pie sube de a poco (sin tirón): mira hasta pie y medio adelante para empezar a tiempo
      for (const f of [0.5, 1.0, 1.3]) {
        const [ax, az] = W([toe[0] + (toe[0] - heel[0]) * f, toe[1], toe[2] + (toe[2] - heel[2]) * f]);
        want = Math.max(want, (ground(ax, az, ref) - rootY) / s);
      }
    }
    want = Math.max(-0.5, Math.min(0.5, want));
    let step = (want - ik.dy[i]) * Math.min(1, dt * (want > ik.dy[i] ? (air ? 32 : 45) : 14));
    if (air && step > 0) step = Math.min(step, 2.6 * dt); // en el aire sube parejo: la rodilla no da tirones
    ik.dy[i] = first ? want : ik.dy[i] + step;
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
const SOLE = HERO_BODY.sole;
function soleY(bn, th, sh, ft) {
  const hips = bn[B.hips];
  hips.updateMatrix(); bn[th].updateMatrix(); bn[sh].updateMatrix(); bn[ft].updateMatrix();
  _m.multiplyMatrices(hips.matrix, bn[th].matrix).multiply(bn[sh].matrix).multiply(bn[ft].matrix);
  let y = Infinity;
  for (const q of SOLE) y = Math.min(y, _p.set(q[0], q[1], q[2]).applyMatrix4(_m).y);
  return y;
}
