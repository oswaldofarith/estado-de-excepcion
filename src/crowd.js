// Multitud de peatones dibujada con instancias. Cada pieza del cuerpo (torso, cadera, cabeza, brazos,
// antebrazos, muslos, canillas) y cada prenda o accesorio (pelo corto o largo, gorra, sombrero de paja,
// falda, cartera, mochila, celular, paraguas) es una sola malla con una instancia por persona: lo que
// alguien no lleva queda con escala cero. Así cien peatones distintos cuestan una veintena de llamadas
// de dibujo y no se crea geometría nueva cada vez que aparece alguien.
// Cada persona tiene su ropa, su edad, su contextura y sus gestos: mueve los brazos al caminar, mira
// el celular o habla por él, se cubre del sol con un paraguas, conversa moviendo las manos, mira la
// hora o voltea a ver si viene el bus. Los adultos mayores caminan un poco encorvados y más despacio.
import { gente } from './gente.js';
import { adminPrefs } from './adminprefs.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

const SKIN = ['#8d5a3b', '#a26b47', '#c08a63', '#6e4630', '#d4a27c', '#b47a52', '#9a6240', '#7a4b31', '#c79873'];
const HAIR = ['#1b1b1b', '#2e1f14', '#3b2a1a', '#140d08', '#1b1b1b', '#4a2f1c'];
const GRAY = ['#9a9a96', '#c9c7c0', '#e4e2dc', '#6f6f6c'];
// camisas de hombre: guayaberas blancas y crema, polos, camisetas, y las de Barcelona (amarilla) y Emelec (azul)
const MAN_TOP = ['#f4f1e8', '#ffffff', '#efe6cf', '#9fc3e6', '#2d7dd2', '#1d3557', '#e15554', '#3bb273', '#f2c14e', '#f5c400', '#1e4fa3', '#444b55', '#7a8b99', '#c5d6e8', '#8a3b3b'];
const WOMAN_TOP = ['#e84a8a', '#f4a6c0', '#ffffff', '#f2c14e', '#5bc0eb', '#7768ae', '#ff9f1c', '#3bb273', '#e15554', '#f6e7d8', '#2a9d8f', '#c9184a', '#b5e48c', '#ffd6a5'];
const DRESS = ['#e84a8a', '#5bc0eb', '#f2c14e', '#ff6b6b', '#7768ae', '#2a9d8f', '#ffffff', '#f4a261', '#9bc53d', '#e9c46a', '#c9184a'];
const SKIRT = ['#1d3557', '#2b2d42', '#6c757d', '#e9e4d8', '#3d405b', '#8a3b3b', '#264653'];
const PANTS = ['#2b2d42', '#3d405b', '#1f4e79', '#38506b', '#22223b', '#5c4b3a', '#6c757d', '#c8b99a', '#e9e4d8', '#1f4e79'];
const SHORTS = ['#1f4e79', '#38506b', '#c8b99a', '#6c757d', '#2b2d42', '#5c7d4a', '#9c6b3e'];
const TEEN_TOP = ['#f5c400', '#1e4fa3', '#e15554', '#111111', '#ffffff', '#3bb273', '#ff9f1c', '#5bc0eb', '#e84a8a', '#7768ae'];
const OLD_TOP = ['#f4f1e8', '#efe6cf', '#ffffff', '#c5d6e8', '#d8cfc0', '#a3b18a', '#b08968'];
const KID = ['#ff9f1c', '#e84a8a', '#5bc0eb', '#9bc53d', '#f5c400', '#e15554', '#ffffff', '#7768ae'];
const BAG = ['#3a2a20', '#7a4b2a', '#111111', '#a0522d', '#c9a27c', '#8a1c2c', '#2b2d42', '#d4a373'];
const PACK = ['#1d3557', '#111111', '#e15554', '#3bb273', '#7768ae', '#ff9f1c', '#2b2d42', '#5bc0eb'];
const UMB = ['#111111', '#1d3557', '#e84a8a', '#7768ae', '#2a9d8f', '#c9184a', '#f2c14e', '#5c4b3a'];
const CAP = ['#111111', '#1e4fa3', '#f5c400', '#ffffff', '#e15554', '#2b2d42', '#3bb273'];
const PHONE = ['#111111', '#1c1c1e', '#2b2d42', '#e84a8a', '#5bc0eb', '#c9b79c'];
const STRAW = ['#d9c48f', '#e2cf9e', '#cdb67c'];

const colCache = new Map();
const col = (hex) => { let c = colCache.get(hex); if (!c) colCache.set(hex, (c = new THREE.Color(hex))); return c; };
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

// tipos de persona y qué parte de la gente es de cada uno
export const KINDS = [['man', 0.35], ['woman', 0.35], ['teen', 0.13], ['old', 0.12], ['kid', 0.05]];
// kind: man, woman, teen, old (adulto mayor) o kid; opts puede fijar kind, kid, colores o scale
export function randomLook(rnd = Math.random, opts = {}) {
  // los tipos apagados en el panel de administración (admin.js) no salen a la calle; un tipo pedido a propósito, sí
  let kind = opts.kind || (opts.kid && !adminPrefs.isOff('ped:kid') ? 'kid' : null);
  if (!kind) {
    const on = KINDS.filter(([k]) => !adminPrefs.isOff('ped:' + k)), list = on.length ? on : KINDS;
    let r = rnd() * list.reduce((a, k) => a + k[1], 0);
    kind = list[list.length - 1][0];
    for (const [k, w] of list) if ((r -= w) < 0) { kind = k; break; }
  }
  const fem = kind === 'woman' || (kind !== 'man' && rnd() < 0.5);
  const L = {
    kind, fem, seed: rnd(), skin: pick(SKIN, rnd), hair: pick(HAIR, rnd), hairStyle: fem ? 'long' : 'short',
    shirt: '#ffffff', pants: '#2b2d42', shin: null, skirt: null, hat: null, hatCol: '#111111',
    acc: null, accCol: '#111111', phone: false, phoneCol: pick(PHONE, rnd), height: 1, wide: 1, stoop: 0, pace: 1,
  };
  const ch = (p) => rnd() < p;
  // parte de abajo: pantalón, bermuda, falda o vestido
  const lower = (pShorts, pSkirt, pDress) => {
    const r = rnd();
    if (r < pDress) { L.skirt = L.shirt = L.pants = pick(DRESS, rnd); L.shin = L.skin; }
    else if (r < pDress + pSkirt) { L.skirt = L.pants = pick(SKIRT, rnd); L.shin = L.skin; }
    else if (r < pDress + pSkirt + pShorts) { L.pants = pick(SHORTS, rnd); L.shin = L.skin; }
    else L.pants = pick(PANTS, rnd);
  };
  if (kind === 'man') {
    L.shirt = pick(MAN_TOP, rnd); lower(0.3, 0, 0);
    if (ch(0.22)) { L.hat = 'cap'; L.hatCol = pick(CAP, rnd); }
    L.acc = ch(0.15) ? 'bag' : ch(0.1) ? 'backpack' : ch(0.07) ? 'umbrella' : null;
    L.phone = ch(0.55); L.height = 0.98 + rnd() * 0.12; L.wide = 0.95 + rnd() * 0.3;
  } else if (kind === 'woman') {
    L.shirt = pick(WOMAN_TOP, rnd); lower(0.1, 0.2, 0.25);
    if (ch(0.2)) L.hairStyle = 'short';
    L.acc = ch(0.38) ? 'bag' : ch(0.1) ? 'backpack' : ch(0.16) ? 'umbrella' : null;
    L.phone = ch(0.6); L.height = 0.92 + rnd() * 0.1; L.wide = 0.86 + rnd() * 0.26;
  } else if (kind === 'teen') {
    L.shirt = pick(TEEN_TOP, rnd);
    if (fem) lower(0.3, 0.15, 0.1); else lower(0.5, 0, 0);
    if (!fem && ch(0.4)) { L.hat = 'cap'; L.hatCol = pick(CAP, rnd); }
    L.acc = ch(0.38) ? 'backpack' : null;
    L.phone = ch(0.75); L.height = 0.9 + rnd() * 0.1; L.wide = 0.84 + rnd() * 0.14;
  } else if (kind === 'old') {
    L.hair = pick(GRAY, rnd);
    if (fem) { L.shirt = pick(WOMAN_TOP.concat(OLD_TOP), rnd); lower(0, 0.3, 0.4); L.hairStyle = ch(0.5) ? 'short' : 'long'; L.acc = ch(0.3) ? 'umbrella' : ch(0.3) ? 'bag' : null; }
    else { L.shirt = pick(OLD_TOP, rnd); lower(0.15, 0, 0); if (ch(0.45)) { L.hat = 'straw'; L.hatCol = pick(STRAW, rnd); } else if (ch(0.25)) L.hairStyle = 'none'; }
    L.phone = ch(0.15); L.height = 0.9 + rnd() * 0.08; L.wide = 0.95 + rnd() * 0.2;
    L.stoop = 0.1 + rnd() * 0.12; L.pace = 0.68 + rnd() * 0.12;
  } else {
    // niños: muchos con uniforme de escuela (camisa blanca, pantalón o falda azul marino) y mochila
    if (ch(0.4)) { L.shirt = '#f7f7f2'; if (fem) { L.skirt = L.pants = '#1d3557'; L.shin = '#f2f2f2'; } else L.pants = '#1d3557'; }
    else { L.shirt = pick(KID, rnd); if (fem) lower(0.3, 0.2, 0.2); else lower(0.6, 0, 0); }
    L.acc = ch(0.5) ? 'backpack' : null;
    L.height = 0.62 + rnd() * 0.12; L.wide = 0.85 + rnd() * 0.1; L.pace = 1.15;
  }
  if (L.acc === 'bag') L.accCol = pick(BAG, rnd);
  else if (L.acc === 'backpack') L.accCol = pick(PACK, rnd);
  else if (L.acc === 'umbrella') L.accCol = pick(UMB, rnd);
  if (!L.shin) L.shin = L.pants;
  // gestos cuando está parado (cambian cada pocos segundos)
  L.idles = ['rest', 'look'];
  if (L.phone) L.idles.push('phone', 'phone', 'call');
  if (kind === 'man' || kind === 'old') L.idles.push('watch');
  L.walkText = L.phone && kind !== 'old' && ch(0.25); // camina mirando el celular
  L.holdStrap = L.acc === 'bag' && ch(0.6);
  // colores fijos pedidos por quien la crea
  for (const k of ['shirt', 'skin', 'hair']) if (opts[k]) L[k] = opts[k];
  if (opts.pants) { L.pants = opts.pants; L.skirt = null; L.shin = opts.pants; }
  // un poco más grandes que en la vida real para que se lean desde la cámara alta (como en actors.js)
  L.scale = (opts.scale || L.height) * 1.45;
  for (const k of ['shirt', 'pants', 'shin', 'skin', 'hair', 'hatCol', 'accCol', 'phoneCol']) L[k] = col(L[k]);
  if (L.skirt) L.skirt = col(L.skirt);
  return L;
}

// piezas en blanco: el color de cada persona llega por instancia y se multiplica con el del vértice.
// Cada pieza tiene su origen en su articulación (hombro, codo, cadera, rodilla, cuello o mano).
function part(fn) { const b = new Builder(); fn(b); return b.build(); }
const W = '#ffffff', DK = '#2a2a2a';
const SHOULDER = 1.45, HIPJ = 0.9, NECK = 1.53;
const GEO = {
  torso: part((b) => {
    b.addGeometry(PRIM.box, M(0, 1.22, 0, 0.32, 0.6, 0.46), W);
    b.addGeometry(PRIM.box, M(0, 1.5, 0, 0.28, 0.06, 0.4), W); // hombros
  }),
  hip: part((b) => b.addGeometry(PRIM.box, M(0, 0.96, 0, 0.3, 0.18, 0.42), W)),
  head: part((b) => {
    b.addGeometry(PRIM.box, M(0, 0.04, 0, 0.12, 0.1, 0.12), W); // cuello
    b.addGeometry(PRIM.box, M(0, 0.2, 0, 0.27, 0.3, 0.26), W);
    b.addGeometry(PRIM.box, M(0.145, 0.165, 0, 0.03, 0.06, 0.05), W); // nariz
    for (const s of [1, -1]) {
      b.addGeometry(PRIM.box, M(0.136, 0.225, s * 0.06, 0.012, 0.04, 0.05), '#1c1c1c'); // ojos (miran a +x)
      b.addGeometry(PRIM.box, M(0.0, 0.2, s * 0.135, 0.06, 0.08, 0.02), W); // orejas
    }
  }),
  hairS: part((b) => {
    b.addGeometry(PRIM.box, M(-0.015, 0.365, 0, 0.3, 0.07, 0.29), W);
    b.addGeometry(PRIM.box, M(-0.12, 0.27, 0, 0.06, 0.2, 0.28), W);
    for (const s of [1, -1]) b.addGeometry(PRIM.box, M(-0.05, 0.3, s * 0.135, 0.17, 0.12, 0.02), W);
  }),
  hairL: part((b) => {
    b.addGeometry(PRIM.box, M(-0.015, 0.365, 0, 0.3, 0.07, 0.29), W);
    b.addGeometry(PRIM.box, M(-0.125, 0.12, 0, 0.07, 0.5, 0.3), W);
    for (const s of [1, -1]) b.addGeometry(PRIM.box, M(-0.06, 0.2, s * 0.14, 0.17, 0.3, 0.025), W);
  }),
  cap: part((b) => {
    b.addGeometry(PRIM.box, M(-0.01, 0.37, 0, 0.31, 0.1, 0.3), W);
    b.addGeometry(PRIM.box, M(0.19, 0.345, 0, 0.16, 0.025, 0.25), W); // visera
  }),
  hat: part((b) => {
    b.addGeometry(PRIM.cyl12, M(0, 0.355, 0, 0.62, 0.025, 0.62), W); // ala del sombrero de paja toquilla
    b.addGeometry(PRIM.cyl12, M(0, 0.43, 0, 0.32, 0.14, 0.32), W);
    b.addGeometry(PRIM.cyl12, M(0, 0.385, 0, 0.33, 0.035, 0.33), DK); // cinta
  }),
  upper: part((b) => b.addGeometry(PRIM.box, M(0, -0.15, 0, 0.16, 0.32, 0.15), W)), // manga
  fore: part((b) => {
    b.addGeometry(PRIM.box, M(0, -0.14, 0, 0.12, 0.3, 0.12), W);
    b.addGeometry(PRIM.box, M(0.01, -0.33, 0, 0.12, 0.12, 0.1), W); // mano
  }),
  thigh: part((b) => b.addGeometry(PRIM.box, M(0, -0.22, 0, 0.2, 0.46, 0.2), W)),
  shin: part((b) => {
    b.addGeometry(PRIM.box, M(0, -0.21, 0, 0.17, 0.42, 0.17), W);
    b.addGeometry(PRIM.box, M(0.05, -0.425, 0, 0.29, 0.09, 0.21), '#333333'); // zapato
  }),
  skirt: part((b) => b.addGeometry(new THREE.CylinderGeometry(0.19, 0.27, 0.48, 8), M(0, 0.76, 0), W)),
  bag: part((b) => {
    b.addGeometry(PRIM.box, M(0.02, 0.98, 0.29, 0.28, 0.22, 0.08), W); // cartera al costado
    b.addGeometry(PRIM.box, M(0.175, 1.24, 0.04, 0.02, 0.78, 0.04, 0, -0.72), W); // tira cruzada
  }),
  pack: part((b) => {
    b.addGeometry(PRIM.box, M(-0.26, 1.22, 0, 0.2, 0.44, 0.36), W);
    b.addGeometry(PRIM.box, M(-0.31, 1.12, 0, 0.08, 0.18, 0.28), W);
    for (const s of [1, -1]) b.addGeometry(PRIM.box, M(0.165, 1.33, s * 0.12, 0.02, 0.32, 0.05), DK); // tirantes
  }),
  phone: part((b) => b.addGeometry(PRIM.box, M(0, 0, 0, 0.03, 0.15, 0.075), W)),
  umb: part((b) => {
    b.addGeometry(PRIM.box, M(0, 0.5, 0, 0.025, 1.0, 0.025), DK); // bastón
    b.addGeometry(PRIM.cone8, M(0, 1.1, 0, 1.35, 0.3, 1.35), W); // tela
    b.addGeometry(PRIM.box, M(0, 1.28, 0, 0.03, 0.08, 0.03), DK);
  }),
};

// las piezas que proyectan sombra (las chicas no se notan y costarían otra pasada)
const SHADOW = new Set(['shirt', 'hip', 'head', 'thighR', 'thighL', 'shinR', 'shinL', 'skirt', 'hat', 'umb']);
const PARTS = [
  ['shirt', 'torso'], ['hip', 'hip'], ['head', 'head'], ['hairS', 'hairS'], ['hairL', 'hairL'], ['cap', 'cap'], ['hat', 'hat'],
  ['upperR', 'upper'], ['upperL', 'upper'], ['foreR', 'fore'], ['foreL', 'fore'],
  ['thighR', 'thigh'], ['thighL', 'thigh'], ['shinR', 'shin'], ['shinL', 'shin'],
  ['skirt', 'skirt'], ['bag', 'bag'], ['pack', 'pack'], ['phone', 'phone'], ['umb', 'umb'],
];

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _base = new THREE.Matrix4(), _low = new THREE.Matrix4(), _up = new THREE.Matrix4(), _hd = new THREE.Matrix4();
const _a = new THREE.Matrix4(), _f = new THREE.Matrix4(), _o = new THREE.Matrix4(), _t = new THREE.Matrix4(), _r = new THREE.Matrix4(), _r2 = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const FALL = -Math.PI / 2 + 0.1;
const pos = (x) => (x > 0 ? x : 0);

export class Crowd {
  constructor(scene, cap = 128, shadows = false) {
    this.cap = cap;
    this.n = 0;
    this.owners = new Array(cap).fill(null);
    this.colorsDirty = false;
    this.day = true; // de día los paraguas se abren para el sol (traffic.js lo cambia según la hora)
    this.t = 0;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mk = (name, geo) => {
      const m = new THREE.InstancedMesh(geo, this.mat, cap);
      m.count = 0;
      m.frustumCulled = false; // se mueven todo el tiempo y siempre están cerca del jugador
      m.castShadow = shadows && SHADOW.has(name);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, col(W));
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    this.parts = {};
    for (const [name, g] of PARTS) this.parts[name] = mk(name, GEO[g]);
    this.list = Object.values(this.parts);
  }

  get full() { return this.n >= this.cap; }

  // agrega una persona; devuelve su asa (o null si ya no cabe nadie)
  // act: gesto fijo ('talk' en un grupo que conversa, 'look' esperando el bus); seatY: altura de la banca
  add(look) {
    if (this.n >= this.cap) return null;
    const h = { i: this.n++, look, act: null, seatY: null };
    this.owners[h.i] = h;
    this.paint(h.i, look);
    return h;
  }

  paint(i, L) {
    const P = this.parts;
    P.shirt.setColorAt(i, L.shirt); P.upperR.setColorAt(i, L.shirt); P.upperL.setColorAt(i, L.shirt);
    P.hip.setColorAt(i, L.skirt || L.pants);
    // con falda o vestido se ven las piernas; con pantalón o bermuda, los muslos son del pantalón
    const thigh = L.skirt ? L.skin : L.pants;
    P.thighR.setColorAt(i, thigh); P.thighL.setColorAt(i, thigh);
    P.shinR.setColorAt(i, L.shin); P.shinL.setColorAt(i, L.shin);
    P.head.setColorAt(i, L.skin); P.foreR.setColorAt(i, L.skin); P.foreL.setColorAt(i, L.skin);
    P.hairS.setColorAt(i, L.hair); P.hairL.setColorAt(i, L.hair);
    P.cap.setColorAt(i, L.hatCol); P.hat.setColorAt(i, L.hatCol);
    P.skirt.setColorAt(i, L.skirt || L.pants);
    P.bag.setColorAt(i, L.accCol); P.pack.setColorAt(i, L.accCol); P.umb.setColorAt(i, L.accCol);
    P.phone.setColorAt(i, L.phoneCol);
    this.colorsDirty = true;
  }

  // quita a una persona: la última ocupa su lugar (así las instancias quedan seguidas)
  remove(h) {
    if (!h || h.i < 0) return;
    const last = --this.n;
    if (h.i !== last) {
      const o = this.owners[last];
      this.owners[h.i] = o;
      o.i = h.i;
      this.paint(o.i, o.look);
      for (const m of this.list) m.instanceMatrix.array.copyWithin(o.i * 16, last * 16, last * 16 + 16);
    }
    this.owners[last] = null;
    h.i = -1;
  }

  // qué está haciendo con las manos
  gesture(h, moving, fall, sit) {
    const L = h.look;
    if (fall > 0.01) return 'limp';
    if (sit > 0.01) return h.act === 'talk' ? 'talk' : L.phone && L.seed > 0.5 ? 'phone' : 'lap';
    if (L.acc === 'umbrella' && this.day) return 'umbrella';
    if (moving) return L.walkText ? 'text' : 'swing';
    if (h.act) return h.act;
    const k = Math.floor(this.t / 7 + L.seed * 11);
    return L.idles[(k * 7 + Math.floor(L.seed * 97)) % L.idles.length];
  }

  // pone a la persona en (x, y, z) mirando hacia heading (adelante = cos, sin en x, z).
  // swing: vaivén de las piernas; bob: rebote al caminar; fall: 0..1 tendido en el suelo;
  // sit: 0..1 sentado en el suelo, o en una banca si su asa tiene seatY (la altura del asiento)
  pose(h, x, y, z, heading, swing = 0, bob = 0, fall = 0, sit = 0) {
    if (!h || h.i < 0) return;
    const i = h.i, L = h.look, s = L.scale * gente.k, P = this.parts, t = this.t + L.seed * 20;
    const lp = h.lp || (h.lp = new Float32Array(8));
    lp[0] = x; lp[1] = y; lp[2] = z; lp[3] = heading; lp[4] = swing; lp[5] = bob; lp[6] = fall; lp[7] = sit; h.posed = true;
    const bench = sit > 0.01 && h.seatY != null;
    const moving = Math.abs(swing) > 0.01 || bob > 0.001;
    _e.set(0, -heading, fall * FALL, 'YXZ');
    _q.setFromEuler(_e);
    const by = bench ? h.seatY - 0.79 * s : y + fall * 0.3;
    _base.compose(_p.set(x, by, z), _q, _s.set(s, s, s));
    const drop = bench ? 0 : -sit * 0.82;
    _low.multiplyMatrices(_base, _t.makeTranslation(0, bob + drop, 0));
    // la parte de arriba se inclina desde la cadera: los mayores encorvados, todos un poco al caminar
    const lean = (L.stoop + (moving ? 0.05 : 0)) * (1 - fall);
    _up.copy(_low).multiply(_t.makeTranslation(0, 0.95, 0)).multiply(_r.makeRotationZ(-lean)).multiply(_r2.makeTranslation(0, -0.95, 0));
    const wide = L.wide, sh = 0.23 * wide + 0.075;
    P.shirt.setMatrixAt(i, _o.copy(_up).multiply(_t.makeScale(1, 1, wide)));
    P.hip.setMatrixAt(i, _o.copy(_low).multiply(_t.makeScale(1, 1, 0.9 + wide * 0.1)));

    const act = this.gesture(h, moving, fall, sit);
    // cabeza: mira al celular o a la hora, o voltea a ver la calle
    let yaw = 0, pitch = 0;
    if (act === 'phone' || act === 'text') pitch = -0.38;
    else if (act === 'watch') { pitch = -0.3; yaw = -0.3; }
    else if (act === 'look') yaw = 0.75 * Math.sin(t * 0.45);
    else if (act === 'talk') { pitch = 0.08 * Math.sin(t * 3.1); yaw = 0.15 * Math.sin(t * 0.7); }
    else if (act === 'call') yaw = 0.25 * Math.sin(t * 0.6);
    pitch += L.stoop * 0.6; // encorvado, levanta la mirada
    _hd.copy(_up).multiply(_t.makeTranslation(0, NECK, 0)).multiply(_r.makeRotationY(yaw)).multiply(_r2.makeRotationZ(pitch));
    P.head.setMatrixAt(i, _hd);
    P.hairS.setMatrixAt(i, L.hairStyle === 'short' && L.hat !== 'straw' ? _hd : ZERO);
    P.hairL.setMatrixAt(i, L.hairStyle === 'long' ? _hd : ZERO);
    P.cap.setMatrixAt(i, L.hat === 'cap' ? _hd : ZERO);
    P.hat.setMatrixAt(i, L.hat === 'straw' ? _hd : ZERO);

    // brazos: u = hacia adelante desde el hombro, a = hacia afuera, e = codo doblado (R: derecho, +z)
    let rU = 0.03, rA = 0.06, rE = 0.14, lU = 0.03, lA = 0.06, lE = 0.14;
    const sw = (1 - sit) * swing * 0.8, ew = 0.22 + Math.abs(swing) * 0.3;
    const swingArms = () => { rU = -sw; rE = ew; lU = sw; lE = ew; };
    let phoneOn = false, umbOn = false;
    switch (act) {
      case 'swing': swingArms(); break;
      case 'text': case 'phone': rU = 0.38; rA = -0.2; rE = 1.25; lU = 0.36; lA = -0.22; lE = 1.2; phoneOn = true; break;
      case 'call': if (moving) swingArms(); rU = 0.2; rA = 0.38; rE = 2.45; phoneOn = true; break;
      case 'watch': lU = 0.5; lA = -0.38; lE = 1.45; break;
      case 'talk':
        rU = 0.28 + 0.2 * Math.sin(t * 2.1); rA = 0.12; rE = 0.7 + 0.7 * pos(Math.sin(t * 2.7));
        lU = 0.15 + 0.15 * Math.sin(t * 1.7 + 1); lA = 0.1; lE = 0.45 + 0.5 * pos(Math.sin(t * 1.9 + 2));
        break;
      case 'umbrella': if (moving) swingArms(); rU = 0.75; rA = 0.08; rE = 1.05; umbOn = true; break;
      case 'lap': rU = lU = 0.55; rA = lA = 0.05; rE = lE = 0.7; break;
      case 'limp': rU = 0.3; rA = 1.1; rE = 0.2; lU = -0.2; lA = 1.0; lE = 0.3; break;
      default: rE += 0.04 * Math.sin(t * 0.9); lE += 0.04 * Math.sin(t * 0.8 + 1);
    }
    // con cartera, una mano va en la tira
    if (L.holdStrap && (act === 'swing' || act === 'rest' || act === 'look' || act === 'umbrella')) { lU = 0.12; lA = -0.05; lE = 1.05; }
    const arm = (side, u, a, e, mesh, fmesh) => {
      _a.copy(_up).multiply(_t.makeTranslation(0, SHOULDER, side * sh)).multiply(_r.makeRotationX(-side * a)).multiply(_r2.makeRotationZ(u));
      mesh.setMatrixAt(i, _a);
      _f.copy(_a).multiply(_t.makeTranslation(0, -0.3, 0)).multiply(_r.makeRotationZ(e));
      fmesh.setMatrixAt(i, _f);
    };
    arm(-1, lU, lA, lE, P.upperL, P.foreL);
    arm(1, rU, rA, rE, P.upperR, P.foreR);
    // celular en la mano derecha (_f sigue siendo el antebrazo derecho)
    P.phone.setMatrixAt(i, phoneOn ? _o.copy(_f).multiply(_t.makeTranslation(0.07, -0.34, 0)) : ZERO);
    // paraguas: derecho, en la mano, aunque el brazo se mueva
    if (umbOn) {
      const fe = rU + rE;
      const hx = Math.sin(rU) * 0.3 + Math.sin(fe) * 0.32, hy = SHOULDER - Math.cos(rU) * 0.3 - Math.cos(fe) * 0.32;
      P.umb.setMatrixAt(i, _o.copy(_up).multiply(_t.makeTranslation(hx, hy, sh + Math.sin(rA) * 0.6)));
    } else P.umb.setMatrixAt(i, ZERO);
    P.bag.setMatrixAt(i, L.acc === 'bag' ? _up : ZERO);
    P.pack.setMatrixAt(i, L.acc === 'backpack' ? _up : ZERO);
    P.skirt.setMatrixAt(i, L.skirt ? _o.copy(_low).multiply(_t.makeScale(1, 1, 0.92 + wide * 0.08)) : ZERO);

    // piernas: muslo desde la cadera y canilla desde la rodilla
    const leg = (side, a, knee, tm, sm) => {
      _a.copy(_low).multiply(_t.makeTranslation(0, HIPJ, side * 0.12 * wide)).multiply(_r.makeRotationZ(a));
      tm.setMatrixAt(i, _a);
      _f.copy(_a).multiply(_t.makeTranslation(0, -0.44, 0)).multiply(_r.makeRotationZ(knee));
      sm.setMatrixAt(i, _f);
    };
    if (bench) {
      // sentado en la banca: muslos adelante, canillas colgando
      leg(1, Math.PI / 2, -Math.PI / 2 + 0.08, P.thighR, P.shinR);
      leg(-1, Math.PI / 2 - 0.05, -Math.PI / 2 + 0.2, P.thighL, P.shinL);
    } else {
      const sa = sit * (Math.PI / 2);
      const aR = sa + (1 - sit) * swing, aL = sa - (1 - sit) * swing;
      const kn = (a) => -(pos(-a) * 0.9 + (moving ? 0.08 : 0.02)) * (1 - sit);
      leg(1, aR, kn(aR), P.thighR, P.shinR);
      leg(-1, aL, kn(aL), P.thighL, P.shinL);
    }
  }

  // vuelve a posar a todos con su última postura (al cambiar el tamaño de la gente)
  repose() {
    for (let i = 0; i < this.n; i++) {
      const h = this.owners[i];
      if (h && h.posed) { const p = h.lp; this.pose(h, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]); }
    }
  }

  // una vez por cuadro, después de mover a todos
  flush(dt = 1 / 60) {
    this.t += Math.min(dt, 0.1);
    for (const m of this.list) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      if (this.colorsDirty) m.instanceColor.needsUpdate = true;
    }
    this.colorsDirty = false;
  }
}

// paso de caminata (mismo ritmo que animatePerson en actors.js)
export function stepWalk(p, speed, dt) {
  p.phase = (p.phase || 0) + dt * (2 + speed * 2.4);
  p.swing = Math.sin(p.phase) * Math.min(0.8, speed * 0.18);
  p.bob = Math.abs(Math.cos(p.phase)) * Math.min(0.06, speed * 0.01);
}
