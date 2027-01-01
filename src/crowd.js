// Multitud de peatones: todos con el cuerpo del protagonista (pedbody.js), redondeado y con su mismo
// esqueleto, y animados con las mismas capturas de movimiento (caminar, trotar y estar parado), más los gestos
// de la calle: mirar el celular o hablar por él, cubrirse del sol con un paraguas, conversar moviendo las manos,
// mirar la hora, voltear a ver si viene el bus, sentarse en la banca o en el suelo, quedar tendido.
// Se dibujan todos con una sola malla instanciada: la pose de cada uno (14 huesos) y los colores de su ropa
// van en una textura que lee el sombreador; la camisa se pinta en el sombreador con su diseño (camisetas de
// Emelec, Barcelona y la Selección, guayabera, traje, top deportivo…). Lo que se lleva encima (pelo largo,
// gorra, sombrero, gafas, cartera, mochila, celular, paraguas, falda) son mallas instanciadas aparte que
// siguen al hueso que las lleva; lo que alguien no lleva queda con escala cero.
// La ropa depende de dónde aparece cada persona y de la hora (ropa.js): se viste la primera vez que se la pone
// en la calle. Los adultos mayores caminan un poco encorvados y más despacio.
import { gente } from './gente.js';
import { adminPrefs } from './adminprefs.js';
import * as THREE from 'three';
import { pedGeometry, pedAccessories, PED_BONES, PB, HEAD_Y } from './pedbody.js';
import { HERO_ANIMS } from './parado.js';
import { HERO_ANIMS as CRUDAS } from './heroanim-data.js';
import { vestir, zonaRopa } from './ropa.js';
import { LOWER } from './fightanim.js';
import { qrot } from './pisada.js';
import { medir, nuevoGesto, avanza, tronco, arma, brazos, brazosLocales } from './poses.js';
import { Manos } from './manos.js';
import { acostar, inclinar, pierna, pisando, contorno, contacto } from './apoyo.js';

const SKIN = ['#8d5a3b', '#a26b47', '#c08a63', '#6e4630', '#d4a27c', '#b47a52', '#9a6240', '#7a4b31', '#c79873'];
const HAIR = ['#1b1b1b', '#2e1f14', '#3b2a1a', '#140d08', '#1b1b1b', '#4a2f1c'];
const GRAY = ['#9a9a96', '#c9c7c0', '#e4e2dc', '#6f6f6c'];
const BAG = ['#3a2a20', '#7a4b2a', '#111111', '#a0522d', '#c9a27c', '#8a1c2c', '#2b2d42', '#d4a373'];
const PACK = ['#1d3557', '#111111', '#e15554', '#3bb273', '#7768ae', '#ff9f1c', '#2b2d42', '#5bc0eb'];
const UMB = ['#111111', '#1d3557', '#e84a8a', '#7768ae', '#2a9d8f', '#c9184a', '#f2c14e', '#5c4b3a'];
const PHONE = ['#111111', '#1c1c1e', '#2b2d42', '#e84a8a', '#5bc0eb', '#c9b79c'];
const SHADES = ['#111111', '#1c1c1e', '#3b2a1e', '#2b2d42'];

const colCache = new Map();
const col = (hex) => { if (hex && hex.isColor) return hex; let c = colCache.get(hex); if (!c) colCache.set(hex, (c = new THREE.Color(hex))); return c; };
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
// generador repetible a partir de la semilla de cada persona (para vestirla según el lugar)
const seeded = (seed) => { let s = Math.floor(seed * 2147483646) + 1; return () => ((s = (s * 48271) % 2147483647) / 2147483647); };

// tipos de persona y qué parte de la gente es de cada uno
export const KINDS = [['man', 0.35], ['woman', 0.35], ['teen', 0.13], ['old', 0.12], ['kid', 0.05]];
// los tipos de persona con su peso en un sector (sectores.js), según el panel de administración (admin.js):
// los apagados no salen y cada uno sale más o menos según su frecuencia en ese sector (0: nunca ahí)
export function kindWeights(sector = null) {
  const on = KINDS.filter(([k]) => !adminPrefs.isOff('ped:' + k)), list = on.length ? on : KINDS;
  return sector ? list.map(([k, w]) => [k, w * adminPrefs.freq('ped:' + k, sector)]) : list;
}
// kind: man, woman, teen, old (adulto mayor) o kid; opts puede fijar kind, kid, colores o scale, y sector
// (dónde sale: la frecuencia de cada tipo ahí; si todos están en cero, se sortea como siempre)
export function randomLook(rnd = Math.random, opts = {}) {
  // los tipos apagados en el panel de administración (admin.js) no salen a la calle; un tipo pedido a propósito, sí
  let kind = opts.kind || (opts.kid && !adminPrefs.isOff('ped:kid') ? 'kid' : null);
  if (!kind) {
    let list = kindWeights(opts.sector);
    if (!(list.reduce((a, k) => a + k[1], 0) > 0)) list = kindWeights();
    let r = rnd() * list.reduce((a, k) => a + k[1], 0);
    kind = list[list.length - 1][0];
    for (const [k, w] of list) if (w > 0 && (r -= w) < 0) { kind = k; break; }
  }
  const fem = kind === 'woman' || (kind !== 'man' && rnd() < 0.5);
  const L = {
    kind, fem, seed: rnd(), skin: pick(SKIN, rnd), hair: pick(HAIR, rnd), hairStyle: fem ? 'long' : 'short',
    beard: false, belly: 0, acc: null, accCol: '#111111', phone: false, phoneCol: pick(PHONE, rnd), shadeCol: pick(SHADES, rnd),
    height: 1, wide: 1, stoop: 0, pace: 1,
  };
  const ch = (p) => rnd() < p;
  if (kind === 'man') {
    L.beard = ch(0.35); L.belly = Math.floor(rnd() * rnd() * 8);
    L.acc = ch(0.15) ? 'bag' : ch(0.1) ? 'backpack' : ch(0.07) ? 'umbrella' : null;
    L.phone = ch(0.55); L.height = 0.98 + rnd() * 0.12; L.wide = 0.92 + rnd() * 0.14;
    if (ch(0.08)) L.hairStyle = 'none';
  } else if (kind === 'woman') {
    if (ch(0.2)) L.hairStyle = 'short';
    L.acc = ch(0.38) ? 'bag' : ch(0.1) ? 'backpack' : ch(0.16) ? 'umbrella' : null;
    L.phone = ch(0.6); L.height = 0.92 + rnd() * 0.1; L.wide = 0.86 + rnd() * 0.12; L.belly = Math.floor(rnd() * 3);
  } else if (kind === 'teen') {
    L.acc = ch(0.38) ? 'backpack' : null;
    L.phone = ch(0.75); L.height = 0.9 + rnd() * 0.1; L.wide = 0.84 + rnd() * 0.1;
  } else if (kind === 'old') {
    L.hair = pick(GRAY, rnd);
    if (fem) { L.hairStyle = ch(0.5) ? 'short' : 'long'; L.acc = ch(0.3) ? 'umbrella' : ch(0.3) ? 'bag' : null; L.belly = 1 + Math.floor(rnd() * 3); }
    else { L.beard = ch(0.3); L.belly = 2 + Math.floor(rnd() * 6); if (ch(0.3)) L.hairStyle = 'none'; }
    L.phone = ch(0.15); L.height = 0.9 + rnd() * 0.08; L.wide = 0.92 + rnd() * 0.12;
    L.stoop = 0.1 + rnd() * 0.12; L.pace = 0.68 + rnd() * 0.12;
  } else {
    L.acc = ch(0.5) ? 'backpack' : null;
    L.height = 0.62 + rnd() * 0.12; L.wide = 0.86 + rnd() * 0.08; L.pace = 1.15;
  }
  if (L.acc === 'bag') L.accCol = pick(BAG, rnd);
  else if (L.acc === 'backpack') L.accCol = pick(PACK, rnd);
  else if (L.acc === 'umbrella') L.accCol = pick(UMB, rnd);
  // ropa de partida (sin saber el lugar); crowd.js la cambia según dónde aparece
  vestir(L, rnd, { day: true });
  // gestos cuando está parado (cambian cada pocos segundos)
  L.idles = ['rest', 'look'];
  if (L.phone) L.idles.push('phone', 'phone', 'call');
  if (kind === 'man' || kind === 'old') L.idles.push('watch');
  L.walkText = L.phone && kind !== 'old' && ch(0.25); // camina mirando el celular
  L.holdStrap = L.acc === 'bag' && ch(0.6);
  // colores fijos pedidos por quien la crea
  L.fixed = {};
  for (const k of ['shirt', 'skin', 'hair']) if (opts[k]) { L[k] = opts[k]; L.fixed[k] = opts[k]; }
  if (opts.pants) { L.pants = opts.pants; L.skirt = null; L.hem = 0.1; L.fixed.pants = opts.pants; }
  if (opts.shirt) { L.pat = 0; L.sleeve = 1.31; L.crop = 0; }
  // un poco más grandes que en la vida real para que se lean desde la cámara alta (como en actors.js)
  L.scale = (opts.scale || L.height) * 1.45;
  return L;
}

// ---------- esqueleto y capturas de movimiento (las del protagonista) ----------
const NB = PED_BONES.length;
const PARENT = PED_BONES.map((b) => b[1]);
const REST = PED_BONES.map((b) => [b[2], b[3], b[4]]);
const OFF = REST.map((r, j) => (PARENT[j] < 0 ? r.slice() : [r[0] - REST[PARENT[j]][0], r[1] - REST[PARENT[j]][1], r[2] - REST[PARENT[j]][2]]));
const CLIP = {};
for (const [k, c] of [...Object.entries(HERO_ANIMS), ['tendido', CRUDAS.idle]]) { // (tendido: la captura como vino, con los brazos y las piernas sueltos)
  CLIP[k] = { dur: c.dur, stride: c.stride, n: c.n, loop: ['walk', 'jog', 'run', 'idle', 'tendido'].includes(k),
    q: Float32Array.from(c.q, (v) => v / 1000), h: Float32Array.from(c.h, (v) => v / 1000) };
}
const LOCO = [CLIP.walk, CLIP.jog, CLIP.run];
const NAT = LOCO.map((c) => c.stride / c.dur);
const accQ = new Float32Array(NB * 4), accH = new Float32Array(3);
let accN = 0;
function addClip(c, x, w) {
  if (w < 1e-4) return;
  let i0, i1, f;
  if (c.loop) { x = ((x % c.n) + c.n) % c.n; i0 = Math.floor(x); i1 = (i0 + 1) % c.n; f = x - i0; }
  else { x = Math.max(0, Math.min(c.n - 1, x)); i0 = Math.min(c.n - 2, Math.floor(x)); i1 = i0 + 1; f = x - i0; }
  const q = c.q, a = i0 * NB * 4, b = i1 * NB * 4;
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    const ax = q[a + o], ay = q[a + o + 1], az = q[a + o + 2], aw = q[a + o + 3];
    let bx = q[b + o], by = q[b + o + 1], bz = q[b + o + 2], bw = q[b + o + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let x2 = ax + (bx - ax) * f, y2 = ay + (by - ay) * f, z2 = az + (bz - az) * f, w2 = aw + (bw - aw) * f;
    if (accN && accQ[o] * x2 + accQ[o + 1] * y2 + accQ[o + 2] * z2 + accQ[o + 3] * w2 < 0) { x2 = -x2; y2 = -y2; z2 = -z2; w2 = -w2; }
    accQ[o] += x2 * w; accQ[o + 1] += y2 * w; accQ[o + 2] += z2 * w; accQ[o + 3] += w2 * w;
  }
  const h = c.h, ha = i0 * 3, hb = i1 * 3;
  for (let k = 0; k < 3; k++) accH[k] += (h[ha + k] + (h[hb + k] - h[ha + k]) * f) * w;
  accN++;
}

// cuaterniones en arreglos [x, y, z, w]
const Q = new Float32Array(NB * 4); // locales de la pose que se arma
const qmul = (a, ao, b, bo, o, oo) => {
  const ax = a[ao], ay = a[ao + 1], az = a[ao + 2], aw = a[ao + 3], bx = b[bo], by = b[bo + 1], bz = b[bo + 2], bw = b[bo + 3];
  o[oo] = aw * bx + ax * bw + ay * bz - az * by; o[oo + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oo + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oo + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const _P = new Float32Array(4), _R = new Float32Array(4), _T = new Float32Array(4), _G = new Float32Array(4);
const axisQ = (o, ax, ay, az, ang) => { const s = Math.sin(ang / 2); o[0] = ax * s; o[1] = ay * s; o[2] = az * s; o[3] = Math.cos(ang / 2); return o; };
// rotación del hueso j en el espacio del cuerpo
function modelQ(j, out) {
  out[0] = Q[j * 4]; out[1] = Q[j * 4 + 1]; out[2] = Q[j * 4 + 2]; out[3] = Q[j * 4 + 3];
  for (let p = PARENT[j]; p >= 0; p = PARENT[p]) qmul(Q, p * 4, out, 0, out, 0);
  return out;
}
// gira el hueso j alrededor de un eje del cuerpo: local' = P⁻¹ · R · P · local
function rotModel(j, ax, ay, az, ang) {
  if (Math.abs(ang) < 1e-5) return;
  _P[0] = 0; _P[1] = 0; _P[2] = 0; _P[3] = 1;
  for (let p = PARENT[j]; p >= 0; p = PARENT[p]) qmul(Q, p * 4, _P, 0, _P, 0);
  axisQ(_R, ax, ay, az, ang);
  qmul(_P, 0, Q, j * 4, Q, j * 4);
  qmul(_R, 0, Q, j * 4, Q, j * 4);
  _P[0] = -_P[0]; _P[1] = -_P[1]; _P[2] = -_P[2];
  qmul(_P, 0, Q, j * 4, Q, j * 4);
  normQ(j);
}
function normQ(j) { const o = j * 4, l = Math.hypot(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]) || 1; Q[o] /= l; Q[o + 1] /= l; Q[o + 2] /= l; Q[o + 3] /= l; }
// lleva el hueso j hacia t (cuaternión) con peso w
function blendQ(j, t, w) {
  if (w <= 1e-4) return;
  const o = j * 4;
  let tx = t[0], ty = t[1], tz = t[2], tw = t[3];
  if (Q[o] * tx + Q[o + 1] * ty + Q[o + 2] * tz + Q[o + 3] * tw < 0) { tx = -tx; ty = -ty; tz = -tz; tw = -tw; }
  Q[o] += (tx - Q[o]) * w; Q[o + 1] += (ty - Q[o + 1]) * w; Q[o + 2] += (tz - Q[o + 2]) * w; Q[o + 3] += (tw - Q[o + 3]) * w;
  normQ(j);
}
// brazo: u = hacia adelante desde el hombro, a = hacia afuera, e = codo (side: −1 izquierdo, +1 derecho)
function armQ(side, u, a, out) {
  axisQ(_T, 1, 0, 0, -side * a); axisQ(_G, 0, 0, 1, u);
  qmul(_T, 0, _G, 0, out, 0);
  return out;
}

// matrices afines 3×4 por filas: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz]
const MB = new Float32Array(NB * 12); // de cada hueso en el cuerpo
const BASE = new Float32Array(12);
const quatRows = (q, qo, o, oo, sx = 1, sy = 1, sz = 1) => {
  const x = q[qo], y = q[qo + 1], z = q[qo + 2], w = q[qo + 3];
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  o[oo] = (1 - (yy + zz)) * sx; o[oo + 1] = (xy - wz) * sy; o[oo + 2] = (xz + wy) * sz;
  o[oo + 4] = (xy + wz) * sx; o[oo + 5] = (1 - (xx + zz)) * sy; o[oo + 6] = (yz - wx) * sz;
  o[oo + 8] = (xz - wy) * sx; o[oo + 9] = (yz + wx) * sy; o[oo + 10] = (1 - (xx + yy)) * sz;
};
// out = a · b (afines)
const amul = (a, ao, b, bo, o, oo) => {
  for (let r = 0; r < 3; r++) {
    const a0 = a[ao + r * 4], a1 = a[ao + r * 4 + 1], a2 = a[ao + r * 4 + 2], a3 = a[ao + r * 4 + 3];
    const v0 = a0 * b[bo] + a1 * b[bo + 4] + a2 * b[bo + 8], v1 = a0 * b[bo + 1] + a1 * b[bo + 5] + a2 * b[bo + 9];
    const v2 = a0 * b[bo + 2] + a1 * b[bo + 6] + a2 * b[bo + 10], v3 = a0 * b[bo + 3] + a1 * b[bo + 7] + a2 * b[bo + 11] + a3;
    _rowTmp[r * 4] = v0; _rowTmp[r * 4 + 1] = v1; _rowTmp[r * 4 + 2] = v2; _rowTmp[r * 4 + 3] = v3;
  }
  for (let k = 0; k < 12; k++) o[oo + k] = _rowTmp[k];
};
const _rowTmp = new Float32Array(12), _L = new Float32Array(12);

// ---------- el sombreador: cada persona lee sus 14 huesos y su ropa de una textura ----------
const TW = 48; // texeles por persona: 42 de huesos (3 por hueso) y 6 de colores
const PAL = 42;
const VERT_HEAD = /* glsl */ `
uniform highp sampler2D pedTex;
attribute float aZone;
attribute vec2 aBone;
attribute float aBW;
varying vec3 vRest;
varying float vZone;
flat varying int vPid;
mat4 pedBone(int pid, int b) {
  vec4 r0 = texelFetch(pedTex, ivec2(b * 3, pid), 0), r1 = texelFetch(pedTex, ivec2(b * 3 + 1, pid), 0), r2 = texelFetch(pedTex, ivec2(b * 3 + 2, pid), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
float pedBump(float y, float c, float h) { float t = clamp(1.0 - abs(y - c) / h, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// la forma de cada persona: mujer, barriga, licra, sin pelo, sin barba
vec3 pedShape(vec3 p, int pid, int zone) {
  vec4 P0 = texelFetch(pedTex, ivec2(${PAL}, pid), 0), P5 = texelFetch(pedTex, ivec2(${PAL + 5}, pid), 0);
  int fl = int(P5.w + 0.5);
  float fem = P0.w, belly = float((fl >> 5) & 7);
  if (zone == 1) {
    if (p.x > 0.0) p.x += fem * 0.034 * pedBump(p.y, 1.37, 0.12) + belly * 0.011 * pedBump(p.y, 1.1, 0.2);
    p.z *= 1.0 - fem * 0.07 * pedBump(p.y, 1.14, 0.12);
  } else if (zone == 2) {
    p.z *= 1.0 + fem * 0.06;
    if (p.x > 0.0) p.x += belly * 0.006 * pedBump(p.y, 1.0, 0.1);
  } else if (zone == 12 && (fl & 2) != 0 && p.y > 0.14) {
    float sz = p.z > 0.0 ? 0.12 : -0.12;
    p.x *= 0.86; p.z = sz + (p.z - sz) * 0.86;
  } else if (zone == 0 && p.y < 0.96 && (aBone.x == ${PB.foreL}.0 ? (fl & 256) != 0 : aBone.x == ${PB.foreR}.0 && (fl & 512) != 0)) p = vec3(0.004, 0.945, p.z > 0.0 ? 0.251 : -0.251); // su mano la dibuja manos.js
  else if (zone == 3 && (fl & 8) != 0) p = vec3(0.0, 1.74, 0.0);
  else if (zone == 4 && (fl & 1) == 0) p = vec3(0.0, 1.72, 0.0);
  return p;
}
`;
const FRAG_HEAD = /* glsl */ `
uniform highp sampler2D pedTex;
varying vec3 vRest;
varying float vZone;
flat varying int vPid;
vec4 pedPal(int k) { return texelFetch(pedTex, ivec2(${PAL} + k, vPid), 0); }
float pedBand(float v, float a, float b) { return step(a, v) * step(v, b); }
// la parte de arriba con su diseño (p en el cuerpo de pie, mirando a +x; z > 0 a la derecha)
vec3 pedShirt(vec3 p, vec3 c, vec3 t, int pat, bool arm) {
  float az = abs(p.z), front = step(0.0, p.x);
  vec3 W = vec3(0.95);
  if (pat == 1) { // Emelec: azul con la franja gris del pecho, filos blancos, cuello y escudo simplificado blancos
    if (!arm) {
      c = mix(c, t, pedBand(p.y, 1.265, 1.35));
      c = mix(c, W, pedBand(p.y, 1.255, 1.265) + pedBand(p.y, 1.35, 1.36));
      c = mix(c, W, front * step(length(vec2(p.y - 1.425, p.z + 0.085)), 0.03));
      c = mix(c, W, step(1.51, p.y));
    } else c = mix(c, W, pedBand(p.y, 1.31, 1.345));
  } else if (pat == 2) { // Barcelona: amarilla con costados, cuello y puños negros y un filo rojo
    if (!arm) {
      c = mix(c, t, step(0.185, az) * step(p.y, 1.47));
      c = mix(c, vec3(0.8, 0.1, 0.12), pedBand(p.y, 1.325, 1.335) * front);
      c = mix(c, t, step(1.51, p.y));
    } else c = mix(c, t, pedBand(p.y, 1.31, 1.35));
  } else if (pat == 3) { // Selección: amarilla con hombros azules y filo rojo
    if (!arm) {
      c = mix(c, t, step(1.47, p.y));
      c = mix(c, vec3(0.82, 0.1, 0.12), pedBand(p.y, 1.455, 1.47));
    } else { c = mix(c, t, step(1.42, p.y)); c = mix(c, vec3(0.82, 0.1, 0.12), pedBand(p.y, 1.31, 1.33)); c = mix(c, t, pedBand(p.y, 1.33, 1.36)); }
  } else if (pat == 4) { // guayabera: alforzas, bolsillos y botones
    if (!arm) {
      float pl = front * (pedBand(az, 0.073, 0.08) + pedBand(az, 0.097, 0.104)) * step(1.0, p.y);
      pl += (1.0 - front) * (pedBand(az, 0.05, 0.057) + pedBand(az, 0.1, 0.107)) * step(1.05, p.y);
      c *= 1.0 - 0.17 * min(pl, 1.0);
      c *= 1.0 - 0.12 * front * pedBand(az, 0.12, 0.2) * (pedBand(p.y, 1.0, 1.005) + pedBand(p.y, 1.11, 1.115) + pedBand(p.y, 1.3, 1.305) + pedBand(p.y, 1.4, 1.405));
      c *= 1.0 - 0.3 * front * step(az, 0.006) * step(fract(p.y * 11.0), 0.25);
    }
  } else if (pat == 5) { // traje: saco, camisa blanca en V, corbata y solapas
    if (!arm) {
      float v = front * step(az, (p.y - 1.17) * 0.42) * step(1.17, p.y);
      c = mix(c, W, v);
      c = mix(c, t, v * step(az, 0.014 + (p.y - 1.2) * 0.04) * step(1.2, p.y));
      c *= 1.0 - 0.22 * front * pedBand(az, (p.y - 1.17) * 0.42, (p.y - 1.17) * 0.42 + 0.018) * step(1.17, p.y);
      c *= 1.0 - 0.3 * front * step(az, 0.008) * pedBand(p.y, 0.97, 1.17) * step(fract(p.y * 9.0), 0.2);
    } else c = mix(c, W, step(p.y, 1.005));
  } else if (pat == 6) { // top deportivo: hombros descubiertos salvo los tirantes
    if (!arm) {
      float strap = pedBand(az, 0.085, 0.125);
      c = mix(c, vec3(-1.0), step(1.4, p.y) * (1.0 - strap) * step(p.y, 1.52) + step(1.52, p.y) * (1.0 - strap));
      c = mix(c, t, pedBand(p.y, 1.235, 1.26) * step(-0.5, c.r));
    }
  } else if (pat == 7) { // rayas
    c = mix(c, t, step(0.5, fract(p.y * 14.0)));
  } else if (pat == 8) { // bividí: sisas y escote
    if (!arm) {
      float hole = step(1.4, p.y) * step(0.15, az);
      float neck = front * step(1.44, p.y) * step(az, 0.11) + step(1.53, p.y);
      c = mix(c, vec3(-1.0), min(hole + neck, 1.0));
    }
  } else if (pat == 9) { // raglán: mangas de otro color
    if (arm) c = t; else c = mix(c, t, step(1.43, p.y) * step(0.13 + (1.52 - p.y) * 0.8, az));
  } else if (pat == 10) { // polo: cuello y botones
    if (!arm) {
      c = mix(c, t, step(1.515, p.y));
      c *= 1.0 - 0.3 * front * step(az, 0.006) * pedBand(p.y, 1.38, 1.51) * step(fract(p.y * 18.0), 0.3);
    } else c = mix(c, t, pedBand(p.y, 1.31, 1.33));
  } else if (pat == 11) { // cuadros
    float g = step(0.5, fract(p.y * 9.0)) + step(0.5, fract((p.x + p.z) * 9.0));
    c = mix(c, t, 0.35 * (g == 1.0 ? 1.0 : g * 0.5 + 0.3));
  }
  return c;
}
vec3 pedColor(vec3 vc) {
  vec4 P0 = pedPal(0), P1 = pedPal(1), P2 = pedPal(2), P3 = pedPal(3), P4 = pedPal(4), P5 = pedPal(5);
  int zone = int(vZone + 0.5), fl = int(P5.w + 0.5), pat = int(P1.w + 0.5);
  vec3 skin = P0.rgb, hair = P4.rgb, p = vRest;
  vec3 c = skin;
  if (zone == 10) c = skin * 0.86;
  else if (zone == 9) c = vc;
  else if (zone == 8) c = vc;
  else if (zone == 14) c = mix(hair, vec3(0.08), 0.35);
  else if (zone == 3) c = hair;
  else if (zone == 4) c = hair * 0.85;
  else if (zone == 7) c = (fl & 8) != 0 ? skin * 0.93 : mix(hair, skin, 0.22);
  else if (zone == 5) c = P3.rgb;
  else if (zone == 6) c = (fl & 4) != 0 ? vec3(0.93) : P3.rgb * 0.55;
  else if (zone == 2) { c = P2.rgb; if ((fl & 16) != 0) c = mix(c, P5.rgb, step(0.185, abs(p.z)) * step(0.0, p.x) * 0.0); }
  else if (zone == 1 || zone == 11) {
    bool arm = zone == 11;
    float top = arm ? P2.w : 9.0;
    if (arm && p.y < top) c = skin;
    else if (!arm && p.y < P4.w) c = skin;
    else { c = pedShirt(p, P1.rgb, P5.rgb, pat, arm); if (c.r < 0.0) c = skin; }
  } else if (zone == 12) {
    if (p.y > P3.w) {
      c = P2.rgb;
      if ((fl & 16) != 0) c = mix(c, P5.rgb, step(0.07, abs(abs(p.z) - 0.12) + 0.0) * step(abs(p.x), 0.025));
    }
  } else if (zone == 13) {
    if ((pat == 5 || pat == 10 || pat == 1) && p.y < 1.565) c = pat == 5 ? vec3(0.95) : pat == 1 ? vec3(0.95) : P5.rgb;
  }
  return c * (zone == 9 || zone == 8 ? vec3(1.0) : vc);
}
`;

function pedMaterial(tex) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.pedTex = { value: tex };
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        int pid = gl_InstanceID; vPid = pid; vZone = aZone;
        vec3 pr = pedShape(position, pid, int(aZone + 0.5)); vRest = pr;
        mat4 SK = pedBone(pid, int(aBone.x + 0.5));
        if (aBW > 0.001) SK = SK * (1.0 - aBW) + pedBone(pid, int(aBone.y + 0.5)) * aBW;
        vec3 objectNormal = normalize(mat3(SK) * normal);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = (SK * vec4(pr, 1.0)).xyz;');
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = pedColor(vColor.rgb);');
  };
  mat.customProgramCacheKey = () => 'ped-skin-2';
  return mat;
}
function pedDepth(tex) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.pedTex = { value: tex };
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', `
        int pid = gl_InstanceID; vPid = pid; vZone = aZone;
        vec3 pr = pedShape(position, pid, int(aZone + 0.5)); vRest = pr;
        mat4 SK = pedBone(pid, int(aBone.x + 0.5));
        if (aBW > 0.001) SK = SK * (1.0 - aBW) + pedBone(pid, int(aBone.y + 0.5)) * aBW;
        vec3 transformed = (SK * vec4(pr, 1.0)).xyz;`);
  };
  mat.customProgramCacheKey = () => 'ped-depth-2';
  return mat;
}

// lo que se lleva encima: [malla, ¿lo lleva?, color, hueso que lo lleva, ¿sombra?]
const HAT_HAIR = (L) => L.hat !== 'felt' && L.hat !== 'straw';
const ACC = [
  ['hairL', (L) => L.hairStyle === 'long', (L) => L.hair, PB.head, false],
  ['braid', (L) => L.hairStyle === 'braid', (L) => L.hair, PB.chest, false],
  ['cap', (L) => L.hat === 'cap', (L) => L.hatCol, PB.head, true],
  ['hat', (L) => L.hat === 'straw', (L) => L.hatCol, PB.head, true],
  ['felt', (L) => L.hat === 'felt', (L) => L.hatCol, PB.head, true],
  ['glasses', (L) => L.glasses, (L) => L.shadeCol, PB.head, false],
  ['bag', (L) => L.acc === 'bag', (L) => L.accCol, PB.spine, false],
  ['pack', (L) => L.acc === 'backpack', (L) => L.accCol, PB.chest, false],
  ['bolso', (L, h) => h && h.m3 && L.acc === 'bag', (L) => L.accCol, PB.spine, false], // estos dos, solo en los cuerpos 3D
  ['mochila', (L, h) => h && h.m3 && L.acc === 'backpack', (L) => L.accCol, PB.chest, false],
  ['phone', (L, h) => h.phoneOn, (L) => L.phoneCol, PB.foreR, false],
  ['umb', (L, h) => h.umbOn, (L) => L.accCol, -1, true],
  ['skirt', (L) => L.skirt && !L.longSkirt, (L) => L.skirt, PB.hips, true],
  ['longskirt', (L) => L.longSkirt, (L) => L.skirt, PB.hips, true],
  ['shawl', (L) => !!L.shawl, (L) => L.shawl, PB.chest, true],
  ['poncho', (L) => !!L.poncho, (L) => L.poncho, PB.chest, true],
  ['necklace', (L) => !!L.necklace, (L) => L.necklace, PB.chest, false],
];
void HAT_HAIR;

const FALL = -Math.PI / 2 + 0.1;
const PIERNAS = [[PB.thighL, PB.shinL, PB.footL], [PB.thighR, PB.shinR, PB.footR]];
const PIES = [PB.footL, PB.footR], _pies = [0, 0];
// el contorno de la suela, visto desde el tobillo: los lados del talón, los de la punta, los del medio y los dos extremos
const SUELA = [[-0.046, -0.1, -0.041], [-0.046, -0.1, 0.041], [0.162, -0.1, -0.041], [0.162, -0.1, 0.041], [0.058, -0.1, -0.058], [0.058, -0.1, 0.058], [-0.09, -0.1, 0], [0.206, -0.1, 0]], NS = SUELA.length, _sue = [0, 0, 0], _sx = SUELA.map(() => 0), _sz = SUELA.map(() => 0);
const MANOS = [[PB.armL, PB.foreL, [0.01, -0.38, 0]], [PB.armR, PB.foreR, [0.01, -0.38, 0]]];
let _con = null; // contorno del cuerpo (se saca de la malla la primera vez que alguien cae o se sienta)
const cuerpo = () => {
  if (_con) return _con;
  const g = pedGeometry(), b = g.attributes.aBone, w = g.attributes.aBW;
  return (_con = contorno(g.attributes.position.array, (i) => (w.getX(i) > 0.5 ? b.getY(i) : b.getX(i)), REST, new Set([PB.armL, PB.armR, PB.foreL, PB.foreR])));
};
// lo que los gestos (poses.js) necesitan saber de este cuerpo; con el pelo largo encima, la cabeza es algo más ancha
let _med = null;
const medidas = (largo) => {
  if (!_med) {
    const g = pedGeometry(), b = g.attributes.aBone, w = g.attributes.aBW, n = b.count, due = new Uint8Array(n);
    for (let i = 0; i < n; i++) due[i] = w.getX(i) > 0.5 ? b.getY(i) : b.getX(i);
    const M = medir(g.attributes.position.array, due, REST, [0.004, 0.94, 0.251], { nariz: [0.137, 0.163], mano: 0.178, grueso: 0.043 });
    _med = [M, { ...M, cab: M.cab.map((v) => v + 0.016) }];
  }
  return _med[largo ? 1 : 0];
};
const _gR = new Float64Array(56), _gT = new Float64Array(42), MUNECA = [0.004, 0.94 - 1.2, 0.001];
export const VE_MANOS = 34; // m: más lejos no se nota la mano con dedos
const CERCA = 26, LEJOS = 70; // m: hasta dónde se cuida cada pie, y hasta dónde cómo descansa quien está tendido
const _pl = [0, 0, 0], _pie = [0, 0, 0], _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0], _d = [0, 0, 0];
// un punto del cuerpo, con el rumbo y la caída que hay en _P
const enCuerpo = (a, b, c, o) => { const v = qrot(_P, [a, b, c]); o[0] = v[0]; o[1] = v[1]; o[2] = v[2]; };
const pos = (x) => (x > 0 ? x : 0);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const HAND = [0.01, 0.86, 0.252]; // la mano derecha de pie
export const PUSH = [0.8, 0.05, 0.6]; // los dos brazos al frente, en el manubrio de la carretilla

// las matrices de los huesos en el cuerpo, desde el hueso j0
function huesos(j0, hx, hy, hz) {
  for (let j = j0; j < NB; j++) {
    const p = PARENT[j], m = j * 12;
    quatRows(Q, j * 4, _L, 0);
    if (p < 0) { _L[3] = REST[j][0] + hx; _L[7] = REST[j][1] + hy; _L[11] = REST[j][2] + hz; for (let k = 0; k < 12; k++) MB[m + k] = _L[k]; }
    else { _L[3] = OFF[j][0]; _L[7] = OFF[j][1]; _L[11] = OFF[j][2]; amul(MB, p * 12, _L, 0, MB, m); }
  }
}
// el punto v del hueso j, en el cuerpo
const enHueso = (j, v, o) => { const m = j * 12; for (let a = 0; a < 3; a++) o[a] = MB[m + a * 4] * v[0] + MB[m + a * 4 + 1] * v[1] + MB[m + a * 4 + 2] * v[2] + MB[m + a * 4 + 3]; return o; };

// cuánto tiene la mano en la boca quien está comiendo (0 en el plato, 1 en la boca): un bocado cada tanto
const come = (t) => { const f = (t * 0.17) % 1; return f < 0.12 ? f / 0.12 : f < 0.2 ? 1 : f < 0.32 ? 1 - (f - 0.2) / 0.12 : 0; };
export class Crowd {
  constructor(scene, cap = 128, shadows = false) {
    this.cap = cap;
    this.n = 0;
    this.owners = new Array(cap).fill(null);
    this.day = true; // de día los paraguas se abren para el sol y hay más gorras y gafas (traffic.js lo cambia según la hora)
    this.where = null; // (x, z) → nombre del sector, para vestir según el lugar (traffic.js lo pone)
    this.t = 0;
    this.scene = scene; this.sombras = shadows; this.manos = null; this.alCrear = null; // las manos con dedos de los gestos (manos.js): se crean la primera vez que hacen falta
    this.data = new Float32Array(TW * cap * 4);
    this.tex = new THREE.DataTexture(this.data, TW, cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.tex.needsUpdate = true;
    this.mat = pedMaterial(this.tex);
    this.body = new THREE.InstancedMesh(pedGeometry(), this.mat, cap);
    this.body.count = 0;
    this.body.frustumCulled = false; // se mueven todo el tiempo y siempre están cerca del jugador
    this.body.castShadow = shadows;
    if (shadows) this.body.customDepthMaterial = pedDepth(this.tex);
    scene.add(this.body);
    // las piezas: solo se dibujan las de quien las lleva (se llenan en flush)
    this.accMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.parts = {};
    const geos = pedAccessories();
    for (const [name, , , , sh] of ACC) {
      const m = new THREE.InstancedMesh(geos[name], this.accMat, cap);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = shadows && sh;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, col('#ffffff'));
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      this.parts[name] = m;
    }
    this.list = [this.body, ...Object.values(this.parts)];
    for (const m of this.list) m.userData.recibeFaros = true; // look.js: los faros de los carros los alumbran
    // el material de las piezas también se libera con crowd.mat.dispose() (admin.js)
    const d = this.mat.dispose.bind(this.mat);
    this.mat.dispose = () => { d(); this.accMat.dispose(); this.tex.dispose(); if (this.manos) this.manos.dispose(); };
    // las instancias del cuerpo no se mueven: la pose ya trae la posición
    const I = new THREE.Matrix4();
    for (let i = 0; i < cap; i++) this.body.setMatrixAt(i, I);
  }

  get full() { return this.n >= this.cap; }

  // agrega una persona; devuelve su asa (o null si ya no cabe nadie)
  // act: gesto fijo ('talk' en un grupo que conversa, 'look' esperando el bus); seatY: altura de la banca;
  // up: cuánto está en el aire (los que saltan)
  add(look) {
    if (this.n >= this.cap) return null;
    const h = { i: this.n++, look, act: null, seatY: null, nace: this.t };
    this.owners[h.i] = h;
    this.paint(h.i, look);
    return h;
  }

  // los colores y la forma de la persona i, en su fila de la textura
  paint(i, L) {
    const d = this.data, o = (i * TW + PAL) * 4;
    const put = (k, hex, w) => { const c = col(hex || '#808080'); d[o + k * 4] = c.r; d[o + k * 4 + 1] = c.g; d[o + k * 4 + 2] = c.b; d[o + k * 4 + 3] = w; };
    put(0, L.skin, L.fem && L.kind !== 'kid' ? 1 : 0);
    put(1, L.shirt, L.pat || 0);
    put(2, L.pants, L.sleeve ?? 1.31);
    put(3, L.shoe, L.hem ?? 0.1);
    put(4, L.hair, L.crop || 0);
    const fl = (L.beard ? 1 : 0) | (L.slim ? 2 : 0) | (L.sole ? 4 : 0) | (L.hairStyle === 'none' ? 8 : 0) | (L.stripe ? 16 : 0) | ((L.belly | 0) & 7) * 32;
    put(5, L.trim, fl);
    const h = this.owners[i]; if (h) { h.fl = fl; h.tapa = 0; } if (h && h.m3 && h.m3.pinta) h.m3.pinta(); // la misma ropa, en su cuerpo 3D
    this.texDirty = true;
  }

  // quita a una persona: la última ocupa su lugar (así las instancias quedan seguidas)
  remove(h) {
    if (!h || h.i < 0) return;
    const last = --this.n;
    if (h.i !== last) {
      const o = this.owners[last];
      this.owners[h.i] = o;
      o.i = h.i;
      this.data.copyWithin(o.i * TW * 4, last * TW * 4, (last + 1) * TW * 4);
    }
    this.owners[last] = null;
    h.i = -1;
    if (h.m3) { h.m3.quita(); h.m3 = null; }
  }

  // qué está haciendo con las manos
  gesture(h, moving, fall, sit) {
    const L = h.look;
    if (fall > 0.01) return 'limp';
    if (sit > 0.01) return h.act === 'talk' || h.act === 'come' ? h.act : L.phone && L.seed > 0.5 ? 'phone' : 'lap';
    if (h.act === 'push') return 'push'; // empuja su carretilla, ande o esté parado
    if (h.act === 'avisa' || h.act === 'protesta' || h.act === 'bandeja') return h.act; // corre con el brazo en alto, reclama, lleva los platos: también andando
    if (h.leash) return 'leash'; // paseando al perro: la mano derecha con la correa
    if (L.acc === 'umbrella' && this.day) return 'umbrella';
    if (moving) return L.walkText ? 'text' : 'swing';
    if (h.act) return h.act;
    const k = Math.floor(this.t / 7 + L.seed * 11);
    return L.idles[(k * 7 + Math.floor(L.seed * 97)) % L.idles.length];
  }

  // un gesto de poses.js (h.gesto: su nombre, o null; h.gestoLado: con qué mano, si importa). Solo parado y con las manos desocupadas: si camina,
  // cae, se sienta, pelea, empuja su carretilla o lleva al perro, los brazos vuelven a lo suyo. Devuelve el gesto en curso, o null
  gestual(h, dt, moving, fall, sit, act) {
    const g = h.po || (h.po = nuevoGesto()), L = h.look, m = h.m3 && h.m3.cuerpo, ocupada = act === 'push' || act === 'avisa' || act === 'protesta' || act === 'bandeja' || act === 'come' || act === 'leash' || (h.fx && h.fx.w > 1e-3) || fall > 0.01 || sit > 0.01;
    const libre = g.libre;
    // qué manos tiene libres: una puede ir en el paraguas, en la correa del bolso o en la mano de su hijo
    if (g.w <= 0) {
      libre[0] = !(L.holdStrap && !m); libre[1] = !(act === 'umbrella' || (m && m.sinDer));
      if (m && (m.nino || m.de)) libre[(m.nino ? m.lado : -m.de.lado) > 0 ? 1 : 0] = false;
      if (!libre[0] && !libre[1]) return null;
      g.lado = h.gestoLado || ((L.seed * 7) % 1 < 0.72 ? 1 : -1); if (!libre[g.lado > 0 ? 1 : 0]) g.lado = -g.lado;
      g.gorra = m ? m.gorra : L.hat && !h.m3 ? 1 : 0;
    }
    const quiere = ocupada || moving ? null : h.gesto === 'pasadores' && (!libre[0] || !libre[1]) ? null : h.gesto;
    return avanza(g, quiere, dt, 1, ocupada || moving ? 2.6 : 1) ? g : null;
  }

  // la viste según el lugar donde aparece y la hora (la primera vez que se la pone en la calle)
  dress(h, x, z) {
    const L = h.look;
    L.dressed = true;
    let name = null;
    try { name = this.where ? this.where(x, z) : null; } catch { name = null; }
    vestir(L, seeded(L.seed), { ...zonaRopa(x, z, name), day: this.day });
    if (L.fixed) Object.assign(L, L.fixed);
    if (L.fixed && L.fixed.pants) { L.skirt = null; L.longSkirt = false; L.hem = 0.1; }
    if (L.fixed && L.fixed.shirt) { L.pat = 0; L.sleeve = 1.31; L.crop = 0; L.shawl = L.poncho = null; }
    this.paint(h.i, L);
  }

  // pone a la persona en (x, y, z) mirando hacia heading (adelante = cos, sin en x, z).
  // swing, bob: si se mueve (el paso lo pone la captura de movimiento, al ritmo de lo que avanza);
  // fall: 0..1 tendido en el suelo; sit: 0..1 sentado en el suelo, o en una banca si su asa tiene seatY
  // y: la altura del terreno (o del andén, la grada…); si la multitud tiene «piso» (suelo.js), se apoya en lo
  // que está dibujado ahí: la vereda, la calle, el bordillo
  pose(h, x, y, z, heading, swing = 0, bob = 0, fall = 0, sit = 0) {
    if (!h || h.i < 0) return;
    const L = h.look;
    if (!L.dressed) this.dress(h, x, z);
    const i = h.i, s = L.scale * gente.k, t = this.t + L.seed * 20;
    const lp = h.lp || (h.lp = new Float32Array(8));
    lp[0] = x; lp[1] = y; lp[2] = z; lp[3] = heading; lp[4] = swing; lp[5] = bob; lp[6] = fall; lp[7] = sit; h.posed = true;
    const bench = sit > 0.01 && h.seatY != null;
    const moving = (Math.abs(swing) > 0.01 || bob > 0.001) && fall < 0.01 && sit < 0.01;
    // ---- cuánto avanzó desde la última vez (en largos del cuerpo)
    const an = h.an || (h.an = { ph: L.seed, w: [1, 0, 0], mv: moving ? 1 : 0, lx: x, lz: z, lt: this.t, gr: 0, gl: 0, hy: 0, hp: 0, first: true });
    const dt = Math.min(0.1, Math.max(0, this.t - an.lt));
    let d = Math.hypot(x - an.lx, z - an.lz);
    if (d > 4) d = 0;
    an.lx = x; an.lz = z; an.lt = this.t;
    let v = dt > 0 ? d / s / dt : 0;
    if (moving && v < 0.3) v = h.trote || NAT[0] * 0.8 * (L.pace || 1); // camina (o corre) sin avanzar (vista previa)
    if (!moving) v = 0;
    let tw = 1, tj = 0, tr = 0;
    if (v > NAT[2]) { tw = 0; tr = 1; }
    else if (v > NAT[1]) { tr = (v - NAT[1]) / (NAT[2] - NAT[1]); tj = 1 - tr; tw = 0; }
    else if (v > NAT[0] * 1.15) { tj = Math.min(1, (v - NAT[0] * 1.15) / (NAT[1] - NAT[0] * 1.15)); tw = 1 - tj; }
    const w = an.w, k5 = an.first ? 1 : Math.min(1, dt * 5);
    w[0] += (tw - w[0]) * k5; w[1] += (tj - w[1]) * k5; w[2] += (tr - w[2]) * k5;
    const ws = w[0] + w[1] + w[2] || 1; w[0] /= ws; w[1] /= ws; w[2] /= ws;
    an.mv += ((moving ? 1 : 0) - an.mv) * (an.first ? 1 : Math.min(1, dt * 6));
    const mv = an.mv;
    const stride = w[0] * LOCO[0].stride + w[1] * LOCO[1].stride + w[2] * LOCO[2].stride;
    an.ph = (an.ph + (Math.max(v, NAT[0] * 0.55 * mv) / stride) * dt) % 1;

    // ---- la pose de la captura: andar mezclado con estar parado
    accQ.fill(0); accH.fill(0); accN = 0;
    for (let c = 0; c < 3; c++) addClip(LOCO[c], an.ph * LOCO[c].n, mv * w[c]);
    const idle = CLIP.idle;
    const it = (((t * 0.9) % idle.dur) / idle.dur) * idle.n;
    addClip(idle, it, (1 - mv) * (1 - fall)); addClip(CLIP.tendido, it, (1 - mv) * fall);
    for (let j = 0; j < NB; j++) {
      const o = j * 4, l = Math.hypot(accQ[o], accQ[o + 1], accQ[o + 2], accQ[o + 3]) || 1;
      Q[o] = accQ[o] / l; Q[o + 1] = accQ[o + 1] / l; Q[o + 2] = accQ[o + 2] / l; Q[o + 3] = accQ[o + 3] / l;
    }
    let hx = accH[0], hy = accH[1], hz = accH[2];
    // parado: la captura de reposo está algo encorvada; se endereza
    const iw = 1 - mv;
    if (iw > 1e-3) { rotModel(PB.spine, 0, 0, 1, 0.11 * iw); rotModel(PB.chest, 0, 0, 1, 0.07 * iw); }
    // los mayores, encorvados
    if (L.stoop) rotModel(PB.spine, 0, 0, 1, -L.stoop * (1 - fall));

    // ---- sentado
    if (sit > 0.01) {
      hx *= 1 - sit; hz *= 1 - sit; hy = hy * (1 - sit) + (bench ? 0 : -0.8 * sit);
      blendQ(PB.thighL, axisQ(_T, 0, 0, 1, Math.PI / 2 - (bench ? 0.05 : 0)), sit);
      blendQ(PB.thighR, axisQ(_T, 0, 0, 1, Math.PI / 2), sit);
      blendQ(PB.shinL, axisQ(_T, 0, 0, 1, bench ? -Math.PI / 2 + 0.2 : -0.05), sit);
      blendQ(PB.shinR, axisQ(_T, 0, 0, 1, bench ? -Math.PI / 2 + 0.08 : -0.08), sit);
      blendQ(PB.footL, axisQ(_T, 0, 0, 1, 0), sit); blendQ(PB.footR, axisQ(_T, 0, 0, 1, 0), sit);
    }

    // ---- gestos de las manos y la cabeza
    let act = this.gesture(h, moving, fall, sit);
    const ge = h.gesto || (h.po && h.po.w > 0) ? this.gestual(h, dt, moving, fall, sit, act) : null;
    if (ge && act !== 'umbrella') act = 'rest'; // guarda el celular
    let yaw = 0, pitch = 0, boca = 0;
    if (act === 'phone' || act === 'text') pitch = -0.38;
    else if (act === 'watch') { pitch = -0.3; yaw = -0.3; }
    else if (act === 'look') yaw = 0.75 * Math.sin(t * 0.45);
    else if (act === 'talk') { pitch = 0.08 * Math.sin(t * 3.1); yaw = 0.15 * Math.sin(t * 0.7); }
    else if (act === 'call') yaw = 0.25 * Math.sin(t * 0.6);
    else if (act === 'come') { boca = come(t); pitch = -0.32 * (1 - boca) - 0.05; yaw = 0.2 * Math.sin(t * 0.31) * (1 - boca); }
    else if (act === 'cocina') { pitch = -0.3; yaw = 0.2 * Math.sin(t * 0.5); }
    pitch += L.stoop * 0.6;
    // brazos: null = el de la captura
    let R = null, Lf = null;
    let phoneOn = false, umbOn = false;
    switch (act) {
      case 'text': case 'phone': R = [0.38, -0.2, 1.25]; Lf = [0.36, -0.22, 1.2]; phoneOn = true; break;
      case 'call': R = [0.2, 0.38, 2.45]; phoneOn = true; break;
      case 'watch': Lf = [0.5, -0.38, 1.45]; break;
      case 'talk':
        R = [0.28 + 0.2 * Math.sin(t * 2.1), 0.12, 0.7 + 0.7 * pos(Math.sin(t * 2.7))];
        Lf = [0.15 + 0.15 * Math.sin(t * 1.7 + 1), 0.1, 0.45 + 0.5 * pos(Math.sin(t * 1.9 + 2))];
        break;
      case 'umbrella': R = [0.75, 0.08, 1.05]; umbOn = true; break;
      case 'avisa': R = [0.15, 2.5 + 0.25 * Math.sin(t * 10), 0.3]; break; // corre a avisar, con un brazo en alto
      case 'protesta': R = [0.35, 2.15 + 0.4 * Math.sin(t * 9), 0.55]; Lf = [0.35, 2.15 - 0.4 * Math.sin(t * 9), 0.55]; break; // los dos brazos arriba, uno y otro
      case 'come': R = [0.72 - 0.1 * boca, -0.05 - 0.2 * boca, 0.85 + 1.2 * boca]; Lf = [0.68, 0.02, 0.85 + 0.08 * Math.sin(t * 2.3)]; break; // del plato a la boca
      case 'cocina': R = [0.7 + 0.12 * Math.sin(t * 3.1), 0.05 + 0.12 * Math.cos(t * 3.1), 0.75]; Lf = [0.55, 0.05, 0.9]; break;
      case 'bandeja': R = [0.3, 0.02, 1.35]; Lf = [0.3, 0.02, 1.35]; break;
      case 'push': R = PUSH; Lf = PUSH; break;
      case 'leash': R = [0.3, 0.1, 0.55 + 0.06 * Math.sin(t * 2.3)]; break;
      case 'lap': R = [0.55, 0.05, 0.7]; Lf = [0.55, 0.05, 0.7]; break;
      case 'limp': R = [0.3, 1.1, 0.2]; Lf = [-0.2, 1.0, 0.3]; break;
    }
    if (L.holdStrap && (act === 'swing' || act === 'rest' || act === 'look' || act === 'umbrella')) Lf = [0.12, -0.05, 1.05];
    const kg = an.first ? 1 : Math.min(1, dt * 7);
    an.gr += ((R ? 1 : 0) - an.gr) * kg; an.gl += ((Lf ? 1 : 0) - an.gl) * kg;
    if (R) an.R = R; if (Lf) an.L = Lf;
    if (an.gr > 1e-3 && an.R) { blendQ(PB.armR, armQ(1, an.R[0], an.R[1], _T), an.gr); blendQ(PB.foreR, axisQ(_T, 0, 0, 1, an.R[2]), an.gr); }
    if (an.gl > 1e-3 && an.L) { blendQ(PB.armL, armQ(-1, an.L[0], an.L[1], _T), an.gl); blendQ(PB.foreL, axisQ(_T, 0, 0, 1, an.L[2]), an.gl); }
    an.hy += (yaw - an.hy) * kg; an.hp += (pitch - an.hp) * kg;
    rotModel(PB.head, 0, 1, 0, an.hy);
    rotModel(PB.head, 0, 0, 1, an.hp);
    // ---- pelea (fight.js): la capa de golpes de esta persona manda sobre lo anterior; en guardia y
    // caminando, las piernas siguen su paso
    const fx = h.fx;
    let pelea = 0;
    if (fx && fx.c && fx.w > 1e-3) {
      const fw = fx.w, fl = fw * (fx.c.legsFree ? 1 - mv : 1), fq = fx.q;
      for (let j = 0; j < NB; j++) {
        const wj = LOWER[j] ? fl : fw;
        if (wj <= 1e-4) continue;
        const o = j * 4;
        const d = Q[o] * fq[o] + Q[o + 1] * fq[o + 1] + Q[o + 2] * fq[o + 2] + Q[o + 3] * fq[o + 3] < 0 ? -1 : 1;
        Q[o] += (fq[o] * d - Q[o]) * wj; Q[o + 1] += (fq[o + 1] * d - Q[o + 1]) * wj; Q[o + 2] += (fq[o + 2] * d - Q[o + 2]) * wj; Q[o + 3] += (fq[o + 3] * d - Q[o + 3]) * wj;
        normQ(j);
      }
      hx += (fx.h[0] - hx) * fl; hy += (fx.h[1] - hy) * fl; hz += (fx.h[2] - hz) * fl;
      if (fw > 0.3) { phoneOn = false; umbOn = false; }
      pelea = fw;
    }
    h.phoneOn = phoneOn; h.umbOn = umbOn;
    // ---- el gesto, en este cuerpo (los de h.m3 lo hacen con sus propias medidas: peatonpose.js)
    if (ge && !h.m3) {
      const M = medidas(L.hairStyle === 'long' || L.hairStyle === 'braid');
      tronco(Q, ge, M, 1 - mv); arma(Q, M, _gR, _gT); brazos(_gR, _gT, ge, M); brazosLocales(_gR, Q);
      hx += ge.dx; hy += ge.dy;
    }
    const nuevo = an.first;
    an.first = false;

    // ---- matrices: base (lugar, rumbo, caída, tamaño) · hueso en el cuerpo · −reposo
    axisQ(_T, 0, 1, 0, -heading); axisQ(_G, 0, 0, 1, fall * FALL);
    // tendido o sentado en el piso: lo más bajo del cuerpo toca el piso, y las manos no se meten en él
    let by = 0, px = x, pz = z;
    const suelto = fall > 0.01 ? fall : bench || sit <= 0.01 ? 0 : sit;
    if (suelto) {
      const H0 = [REST[0][0] + hx, REST[0][1] + hy, REST[0][2] + hz], pies = fall > 0.01 ? null : _pies;
      by = -contacto(Q, OFF, PARENT, H0, _G, cuerpo(), MANOS, PIES, pies) * s * suelto;
      if (pies) for (let k = 0; k < 2; k++) if (pies[k] > 0.005) pierna(Q, OFF, H0, ...PIERNAS[k], pies[k] * suelto); // sentado: los talones encima del piso
    }
    qmul(_T, 0, _G, 0, _P, 0);
    huesos(0, hx, hy, hz);
    let alza = 0;
    if (bench) by = h.seatY - 0.83 * s;
    else {
      const e = this.apoya(h, an, x, y, z, heading, s, dt, nuevo, mv, fall > 0.01 ? -1 : sit, hx, hy, hz, by);
      px = e[0]; pz = e[2];
      if (suelto) alza = this.piso ? e[1] - an.py - (an.gx * (px - x - (an.ox || 0)) + an.gz * (pz - z - (an.oz || 0))) : by;
      by = e[1] + (h.up || 0);
    }
    // con cuerpo propio (h.m3, un modelo 3D: pelado.js) la pose va a ese modelo y la figura de aquí no se dibuja
    // (alza: lo que el origen va más arriba que el piso que tiene debajo, por estar tendido o sentado en él)
    if (h.m3) {
      h.m3.posa(Q, hx, hy, hz, pelea, _P, px, by, pz, s, alza, an.gx, an.gz, h.po && h.po.w > 0 ? h.po : null);
      if (bench && h.m3.cadera) h.m3.cadera(by + (REST[0][1] + hy) * s);
    }
    const dib = h.m3 ? 0 : s;
    quatRows(_P, 0, BASE, 0, dib, dib, dib * (L.wide || 1));
    if (!h.m3 && (ge || h.tapa)) { // la mano con dedos va donde quedó la muñeca, y la de la figura se recoge
      const cerca = ge && !(this.ojo && Math.hypot(x - this.ojo.x, z - this.ojo.z) > VE_MANOS * gente.k); let tapa = 0;
      if (cerca) { for (let k = 0; k < 2; k++) { const H = ge.manos[k]; if (!H.on) continue; tapa |= 256 << k; MUNECA[2] = k ? 0.001 : -0.001; enHueso(k ? PB.foreR : PB.foreL, MUNECA, H.P); H.P[2] *= L.wide || 1; } if (tapa) { const q = h.gq || (h.gq = [0, 0, 0, 1]), p = h.gp || (h.gp = [0, 0, 0]); for (let k = 0; k < 4; k++) q[k] = _P[k]; p[0] = px; p[1] = by; p[2] = pz; h.gs = s; } }
      if (tapa !== h.tapa) { h.tapa = tapa; this.data[(i * TW + PAL + 5) * 4 + 3] = (h.fl || 0) + tapa; }
    }
    BASE[3] = px; BASE[7] = by; BASE[11] = pz;
    const d4 = this.data, row = i * TW * 4;
    for (let j = 0; j < NB; j++) {
      const m = j * 12;
      // M · T(−reposo)
      const r = REST[j];
      for (let a = 0; a < 3; a++) _L[a * 4 + 3] = MB[m + a * 4 + 3] - (MB[m + a * 4] * r[0] + MB[m + a * 4 + 1] * r[1] + MB[m + a * 4 + 2] * r[2]);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) _L[a * 4 + b] = MB[m + a * 4 + b];
      amul(BASE, 0, _L, 0, d4, row + j * 12);
    }
    // paraguas: derecho, en la mano, aunque el brazo se mueva
    if (umbOn) {
      const o = row + PB.foreR * 12, um = h.umbM || (h.umbM = new THREE.Matrix4());
      if (h.m3 && h.m3.mano) { h.m3.mano(_a); um.makeRotationY(-heading).scale(_sv.set(s, s, s)).setPosition(_a[0], _a[1], _a[2]); this.texDirty = true; return; }
      const px = d4[o] * HAND[0] + d4[o + 1] * HAND[1] + d4[o + 2] * HAND[2] + d4[o + 3];
      const py = d4[o + 4] * HAND[0] + d4[o + 5] * HAND[1] + d4[o + 6] * HAND[2] + d4[o + 7];
      const pz = d4[o + 8] * HAND[0] + d4[o + 9] * HAND[1] + d4[o + 10] * HAND[2] + d4[o + 11];
      um.makeRotationY(-heading).scale(_sv.set(s, s, s)).setPosition(px, py, pz);
    }
    this.texDirty = true;
  }

  // Sobre qué se apoya (this.piso, de suelo.js; sin él, la altura y tal cual). Con la pose ya armada en MB y el rumbo y
  // la caída en _P: de pie, el cuerpo a la altura del pie más bajo y el otro pie en su propio piso (dobla la rodilla);
  // tendido, descansa sobre la vereda, el bordillo o la rampa y se inclina con ellos (cambia _P). alza: lo que sube el
  // cuerpo por estar tendido o sentado. Devuelve dónde queda el origen del cuerpo.
  apoya(h, an, x, y, z, heading, s, dt, nuevo, mv, quieto, hx, hy, hz, alza) { // quieto: −1 cayendo, 0..1 sentado
    const out = an.en || (an.en = [0, 0, 0]);
    out[0] = x; out[1] = y + alza; out[2] = z;
    if (!this.piso) return out;
    const lejos = this.ojo ? Math.hypot(x - this.ojo.x, z - this.ojo.z) : 0;
    const alto = this.terreno ? y - this.terreno(x, z) > 0.02 : undefined;
    const en = (a, b) => { const g = this.piso(a, b, y, alto); return g === g ? g : y; };
    // cuánto está echado: la altura del pecho (sentado en el piso cuenta: la cadera y las piernas van sobre él)
    const c = PB.chest * 12, p1 = 2 * (_P[0] * _P[1] + _P[3] * _P[2]), p2 = 1 - 2 * (_P[0] * _P[0] + _P[2] * _P[2]), p3 = 2 * (_P[1] * _P[2] - _P[3] * _P[0]);
    const pecho = MB[c + 3] * p1 + MB[c + 7] * p2 + MB[c + 11] * p3 + alza / s;
    const sentado = quieto > 0.01, echado = lejos > LEJOS || (quieto < 0 && pecho > 0.42) ? 0 : sentado ? quieto : clamp01((0.95 - pecho) / 0.55);
    let quiere, gx = 0, gz = 0;
    const cerca = lejos < CERCA && quieto >= 0 && !sentado && echado < 0.02;
    if (cerca) {
      // ---- de pie: el piso bajo el talón y la punta de cada pie
      const ch = Math.cos(heading), sh = Math.sin(heading), F = an.pf || (an.pf = [0, 0]), D = an.pd || (an.pd = [0, 0]);
      const seg = nuevo || an.modo !== 1;
      for (let i = 0; i < 2; i++) {
        const f = PIERNAS[i][2], de = i ? 1 : -1, T = h.m3 ? h.m3.tobillo(MB, f, i, hx, hz) : null;
        // el talón y la punta, por los dos lados de la suela
        let bajo = Infinity, ax = 0, az = 0, bx = 0, bz = 0;
        for (let k = 0; k < NS; k++) {
          const v = SUELA[k]; _sue[0] = v[0]; _sue[1] = v[1]; _sue[2] = v[2] * de;
          enHueso(f, _sue, _pie);
          if (_pie[1] < bajo) bajo = _pie[1];
          if (T) { _pie[0] += T[0] - MB[f * 12 + 3]; _pie[2] += T[2] - MB[f * 12 + 11]; }
          const wx = _sx[k] = x + s * (_pie[0] * ch - _pie[2] * sh), wz = _sz[k] = z + s * (_pie[0] * sh + _pie[2] * ch);
          if (k < 2) { ax += wx / 2; az += wz / 2; } else if (k < 4) { bx += wx / 2; bz += wz / 2; }
        }
        // el pie que no se ha movido sigue sobre el mismo piso: no hace falta volver a mirarlo
        const V = an.pv ? an.pv[i] : (an.pv = [[NaN, 0, 0, 0, 0, 0, 0, false, false], [NaN, 0, 0, 0, 0, 0, 0, false, false]])[i];
        const aire = mv > 0.15 && bajo > 0.02, tol = V[8] ? 0.012 : aire ? 0.16 : mv > 0.15 ? 0.05 : 0.012; // (en piso parejo alcanza con mirar cada tanto; junto a un bordillo, en cada paso)
        let g = V[5];
        if (seg || aire !== V[7] || !(Math.abs(ax - V[0]) + Math.abs(az - V[1]) + Math.abs(bx - V[2]) + Math.abs(bz - V[3]) < tol) || Math.abs(y - V[4]) > 0.01 || this.t > V[6]) {
          let lo = Infinity; g = -Infinity;
          const ve = (q) => { if (q > g) g = q; if (q < lo) lo = q; };
          if (aire) { ve(en(bx + (bx - ax) * 0.8, bz + (bz - az) * 0.8)); ve(en(ax, az)); ve(en(_sx[4], _sz[4])); ve(en(_sx[5], _sz[5])); } // va a pisar más adelante: sube a tiempo
          if (!aire || g - lo > 0.04) for (let k = 0; k < NS; k++) ve(en(_sx[k], _sz[k])); // la suela entera, por los dos lados
          V[8] = g - lo > 0.04;
          V[0] = ax; V[7] = aire; V[1] = az; V[2] = bx; V[3] = bz; V[4] = y; V[5] = g; V[6] = this.t + 0.5 + h.look.seed * 0.3;
        }
        F[i] = seg || Math.abs(g - F[i]) > 1 ? g : F[i] + (g - F[i]) * Math.min(1, dt * (g > F[i] ? 34 : 16));
        D[i] = pisando(bajo);
      }
      quiere = Math.min(F[0], F[1]);
      an.modo = 1;
    } else {
      // ---- el piso bajo el cuerpo; de lejos no hace falta mirarlo en cada cuadro
      const mira = lejos < CERCA ? 0.02 : 0.3;
      if (nuevo || an.modo !== 2 || Math.abs(x - an.cx) > mira || Math.abs(z - an.cz) > mira || Math.abs(y - an.cy) > 0.02 || this.t > an.ct) {
        an.cx = x; an.cz = z; an.cy = y; an.ct = this.t + 0.6 + h.look.seed * 0.4; an.cf = en(x, z);
      }
      quiere = an.cf;
      an.modo = 2;
      if (echado > 0.02) {
        // ---- tendido: por dónde se extiende, de los pies a la cabeza
        const w = (j, o) => { const m = j * 12, a = MB[m + 3], b = MB[m + 7], d = MB[m + 11]; enCuerpo(a, b, d, o); return o; };
        const pi = w(PB.footL, _a), pd = w(PB.footR, _b), ca = w(PB.head, _c), ta = w(PB.hips, _d);
        const fx = (pi[0] + pd[0]) / 2, fz = (pi[2] + pd[2]) / 2;
        let ux = ca[0] - fx, uz = ca[2] - fz; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
        const mx = (ca[0] + ta[0] * 2) / 3, mz = (ca[2] + ta[2] * 2) / 3; // el centro, entre la cadera y el pecho
        const s1 = ((ca[0] - mx) * ux + (ca[2] - mz) * uz + 0.2) * s, s0 = ((fx - mx) * ux + (fz - mz) * uz - 0.08) * s;
        const K = an.ek || (an.ek = [NaN, 0, 0, 0, 0, 0, 0]), cx = x + mx * s, cz = z + mz * s;
        if (!(Math.abs(cx - K[0]) + Math.abs(cz - K[1]) + Math.abs(ux - K[2]) + Math.abs(uz - K[3]) + Math.abs(s0 - K[4]) + Math.abs(s1 - K[5]) < 0.03) || this.t > K[6]) {
          acostar(en, cx, cz, ux, uz, s0, s1, 0.26 * s, _pl);
          K[0] = cx; K[1] = cz; K[2] = ux; K[3] = uz; K[4] = s0; K[5] = s1; K[6] = this.t + 0.8;
          an.pl0 = _pl[0]; an.pl1 = _pl[1]; an.pl2 = _pl[2];
        }
        quiere += (an.pl0 - quiere) * echado; gx = an.pl1 * echado; gz = an.pl2 * echado;
        an.ox = mx * s; an.oz = mz * s;
      }
    }
    // el cambio de un piso a otro, suave (y de una si apareció, lo movieron o está lejos)
    const k = nuevo || an.py === undefined || lejos > LEJOS || Math.abs(quiere - an.py) > 1 ? 1 : Math.min(1, dt * 14);
    if (an.py === undefined) { an.py = quiere; an.gx = an.gz = 0; }
    an.py += (quiere - an.py) * k; an.gx += (gx - an.gx) * k; an.gz += (gz - an.gz) * k;
    if (cerca) {
      let dobla = false;
      for (let i = 0; i < 2; i++) {
        const dy = Math.max(-0.12, Math.min(0.5, (an.pf[i] - an.py) / s)) * an.pd[i];
        if (Math.abs(dy) < 0.008) continue;
        const [a, b, f] = PIERNAS[i];
        pierna(Q, OFF, [REST[0][0] + hx, REST[0][1] + hy, REST[0][2] + hz], a, b, f, dy);
        dobla = true;
      }
      if (dobla) huesos(PB.thighL, hx, hy, hz);
    }
    out[1] = an.py + alza;
    if (Math.abs(an.gx) + Math.abs(an.gz) > 1e-3) {
      // gira alrededor del punto del piso bajo su centro
      const q = inclinar(an.gx, an.gz), v = qrot(q, [-an.ox, alza, -an.oz]);
      _T.set(q); qmul(_T, 0, _P, 0, _P, 0);
      out[0] = x + an.ox + v[0]; out[1] = an.py + v[1]; out[2] = z + an.oz + v[2];
    }
    return out;
  }

  // vuelve a posar a todos con su última postura (al cambiar el tamaño de la gente)
  repose() {
    for (let i = 0; i < this.n; i++) {
      const h = this.owners[i];
      if (h && h.posed) { const p = h.lp; this.pose(h, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]); }
    }
  }

  // una vez por cuadro, después de mover a todos: sube las poses y arma las piezas de quien las lleva
  flush(dt = 1 / 60) {
    this.t += Math.min(dt, 0.1);
    this.body.count = this.ordena();
    if (this.texDirty) { this.tex.needsUpdate = true; this.texDirty = false; }
    this.dedos();
    const d = this.data;
    for (const [name, has, color, bone] of ACC) {
      const m = this.parts[name], me = m.instanceMatrix.array, ce = m.instanceColor.array;
      let k = 0;
      for (let i = 0; i < this.n; i++) {
        const h = this.owners[i], L = h.look;
        if (!h.posed || !has(L, h)) continue;
        if (h.m3 && bone >= 0) { if (!h.m3.pieza || !h.m3.pieza(name, bone, me, k * 16)) continue; } // en el lugar que le toca a su cuerpo 3D
        else if (bone < 0) { if (!h.umbM || (h.m3 && !(h.m3.cuerpo && h.m3.cuerpo.visto))) continue; me.set(h.umbM.elements, k * 16); }
        else {
          const o = (i * TW + bone * 3) * 4, e = k * 16;
          me[e] = d[o]; me[e + 1] = d[o + 4]; me[e + 2] = d[o + 8]; me[e + 3] = 0;
          me[e + 4] = d[o + 1]; me[e + 5] = d[o + 5]; me[e + 6] = d[o + 9]; me[e + 7] = 0;
          me[e + 8] = d[o + 2]; me[e + 9] = d[o + 6]; me[e + 10] = d[o + 10]; me[e + 11] = 0;
          me[e + 12] = d[o + 3]; me[e + 13] = d[o + 7]; me[e + 14] = d[o + 11]; me[e + 15] = 1;
        }
        const c = col(color(L) || '#808080');
        ce[k * 3] = c.r; ce[k * 3 + 1] = c.g; ce[k * 3 + 2] = c.b;
        k++;
      }
      m.count = k;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
  }

  // las manos de quienes hacen un gesto cerca
  dedos() {
    const M = this.manos; if (M) M.empieza();
    for (let i = 0; i < this.n; i++) {
      const h = this.owners[i]; if (!h.tapa || h.m3 || !h.po) continue;
      if (!this.manos) { this.manos = new Manos(this.scene, 24, { sombras: this.sombras, alCrear: this.alCrear }); }
      const c = col(h.look.skin), P = medidas(false).ancho; _pi[0] = c.r; _pi[1] = c.g; _pi[2] = c.b;
      for (let k = 0; k < 2; k++) if (h.tapa & (256 << k)) this.manos.pon(h.po.manos[k], k ? 1 : -1, P, _pi, 0, h.gq, h.gp, h.gs);
    }
    if (this.manos) this.manos.termina();
  }

  // los que tienen cuerpo 3D propio van al final de la lista y no se dibujan aquí. Devuelve cuántos quedan por dibujar
  ordena() {
    const own = this.owners, d = this.data, W = TW * 4;
    let a = 0, b = this.n - 1;
    for (;;) {
      while (a <= b && !own[a].m3) a++;
      while (b >= a && own[b].m3) b--;
      if (a >= b) return a;
      _fila.set(d.subarray(a * W, a * W + W)); d.copyWithin(a * W, b * W, b * W + W); d.set(_fila, b * W);
      const h = own[a]; own[a] = own[b]; own[b] = h; own[a].i = a; own[b].i = b;
      this.texDirty = true;
    }
  }

  // dónde está su mano derecha ahora (la correa del perro sale de ahí); out = [x, y, z]
  handR(h, out = [0, 0, 0]) {
    if (!h || h.i < 0 || !h.posed) return null;
    if (h.m3 && h.m3.mano) return h.m3.mano(out);
    const d = this.data, o = (h.i * TW + PB.foreR * 3) * 4;
    for (let a = 0; a < 3; a++) out[a] = d[o + a * 4] * HAND[0] + d[o + a * 4 + 1] * HAND[1] + d[o + a * 4 + 2] * HAND[2] + d[o + a * 4 + 3];
    return out;
  }

  // la matriz del hueso b de la persona i (para revisar desde las pruebas)
  boneMatrix(i, b, out = new THREE.Matrix4()) {
    const d = this.data, o = (i * TW + b * 3) * 4;
    return out.set(d[o], d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], d[o + 7], d[o + 8], d[o + 9], d[o + 10], d[o + 11], 0, 0, 0, 1);
  }
}
const _pi = [0, 0, 0], _sv = new THREE.Vector3(), _fila = new Float32Array(TW * 4);

// paso de caminata (el ritmo que usan quienes mueven a la gente; el cuerpo da el paso con la captura)
export function stepWalk(p, speed, dt) {
  p.phase = (p.phase || 0) + dt * (2 + speed * 2.4);
  p.swing = Math.sin(p.phase) * Math.min(0.8, speed * 0.18);
  p.bob = Math.abs(Math.cos(p.phase)) * Math.min(0.06, speed * 0.01);
}
