// Los animales gigantes de cerámica de Guayaquil y la orquídea de hierro (diseño propio, formas
// simplificadas): el Guacamayo (el Papagayo de Guayaquil) en el redondel de la Av. Benjamín Carrión
// frente al City Mall, el Mono Machín en el parterre de la Av. Pedro Menéndez Gilbert a la salida de
// los túneles de los cerros del Carmen y Santa Ana, la Iguana frente al C.C. Aventura Plaza en Las
// Monjas (Urdesa) y la estructura de orquídeas junto a la Av. Francisco de Orellana, camino al
// Jardín Botánico en Las Orquídeas. Cada uno va en el punto que le da OpenStreetMap (ver LUGARES).
// Como en north.js, cada uno se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, palm } from './kennedy.js';

const TAU = Math.PI * 2;
// nodos de OpenStreetMap: lat, lon, hacia dónde mira (vector aproximado en x, z del juego) y el punto
// de partida de ?en= (u hacia adelante, v al costado, en metros desde el monumento)
const LUGARES = {
  // node 418168372 «El Papagayo de Guayaquil», en la isla del redondel; mira hacia el City Mall
  guacamayo: { lat: -2.1402197, lon: -79.9085097, face: [-80, 114], start: [12, 3] },
  // node 4309882776 «El Mono Machín»; el parterre corre de norte a sur y el mono mira al norte
  mono: { lat: -2.1781796, lon: -79.8785554, face: [0.12, -1], start: [11, -1.5] },
  // node 1813848174 «Trilogía Animal | La Iguana»; el cuerpo a lo largo de la Av. Las Monjas
  iguana: { lat: -2.1725084, lon: -79.9133306, face: [-85, 52], start: [2, 10] },
  // node 14156477869 «Orquideas» (estructura de hierro); mira a la Av. Francisco de Orellana
  orquidea: { lat: -2.082769, lon: -79.9146665, face: [-1, 0.25], start: [-11, 1] },
};

// ---------- utilidades de escultura ----------
const _m = new THREE.Matrix4(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color();
const SPH = new THREE.IcosahedronGeometry(0.5, 2);
const SPH1 = PRIM.sphere;

// mosaico de cerámica: azulejos irregulares con junta clara; se multiplica por el color de cada pieza
let mosaicMat = null;
function getMosaicMat() {
  if (mosaicMat) return mosaicMat;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d'), R = rng(23);
  x.fillStyle = '#c9c4b8'; x.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) for (let k = 0; k < 16; k++) {
    const v = 200 + Math.floor(R() * 55), j = () => (R() - 0.5) * 3;
    x.fillStyle = `rgb(${v},${v},${v})`;
    x.beginPath();
    const px = k * 16 + (r % 2) * 8, py = r * 16;
    x.moveTo(px + 1.5 + j(), py + 1.5 + j()); x.lineTo(px + 14.5 + j(), py + 1.5 + j());
    x.lineTo(px + 14.5 + j(), py + 14.5 + j()); x.lineTo(px + 1.5 + j(), py + 14.5 + j());
    x.closePath(); x.fill();
    if (px > 240) { x.save(); x.translate(-256, 0); x.fill(); x.restore(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  mosaicMat = new THREE.MeshLambertMaterial({ map: t, vertexColors: true });
  return mosaicMat;
}

// marco local de un monumento: u hacia donde mira, v al costado, y hacia arriba
class Sculpt {
  constructor(b, x, z, face, seed = 1) {
    const L = Math.hypot(face[0], face[1]) || 1;
    this.b = b; this.x = x; this.z = z;
    this.fx = face[0] / L; this.fz = face[1] / L; this.tx = -this.fz; this.tz = this.fx;
    this.R = rng(seed);
  }
  // punto y dirección locales → mundo
  p(u, y, v) { return new THREE.Vector3(this.x + u * this.fx + v * this.tx, y, this.z + u * this.fz + v * this.tz); }
  d(u, y, v) { return new THREE.Vector3(u * this.fx + v * this.tx, y, u * this.fz + v * this.tz); }
  // color con una variación leve, como piezas de cerámica de distinta tanda
  tint(col, amt = 0.06) {
    _c.set(col);
    const k = 1 + (this.R() - 0.5) * 2 * amt;
    return new THREE.Color(Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k));
  }
  // elipsoide centrado en c (local), de tamaño [su, sy, sv], girado (yaw sobre y, pitch levanta la punta u, roll sobre u)
  ell(c, s, col, rot = [0, 0, 0], geo = SPH) {
    _e.set(rot[2], rot[0], rot[1], 'YZX');
    const U = new THREE.Vector3(1, 0, 0).applyEuler(_e), Y = new THREE.Vector3(0, 1, 0).applyEuler(_e), V = new THREE.Vector3(0, 0, 1).applyEuler(_e);
    _X.copy(this.d(U.x, U.y, U.z)).multiplyScalar(s[0]);
    _Y.copy(this.d(Y.x, Y.y, Y.z)).multiplyScalar(s[1]);
    _Z.copy(this.d(V.x, V.y, V.z)).multiplyScalar(s[2]);
    _m.makeBasis(_X, _Y, _Z).setPosition(this.p(...c));
    this.b.addGeometry(geo, _m, this.tint(col), true);
  }
  // pieza alargada entre dos puntos locales (cilindro o elipsoide), de radio r
  seg(a, z, r, col, geo = PRIM.cyl8, flat = 1) {
    const A = this.p(...a), B = this.p(...z), D = B.clone().sub(A), len = D.length();
    if (len < 1e-4) return;
    _Y.copy(D).divideScalar(len);
    const hint = Math.abs(_Y.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    _X.crossVectors(_Y, hint).normalize(); _Z.crossVectors(_X, _Y);
    _X.multiplyScalar(2 * r); _Z.multiplyScalar(2 * r * flat); _Y.multiplyScalar(geo === PRIM.cyl8 || geo === PRIM.cyl6 || geo === PRIM.cyl12 ? len : len * 1.15);
    _m.makeBasis(_X, _Y, _Z).setPosition(A.add(B).multiplyScalar(0.5));
    this.b.addGeometry(geo, _m, this.tint(col), true);
  }
  // cadena de piezas por una lista de puntos, con radios que van de r0 a r1 y una bola en cada unión
  chain(pts, r0, r1, col, geo = PRIM.cyl8) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const r = r0 + (r1 - r0) * (i / Math.max(1, n - 1));
      const c = typeof col === 'function' ? col(i, n) : col;
      this.seg(pts[i], pts[i + 1], r, c, geo);
      if (i < n - 1) this.ell(pts[i + 1], [2 * r, 2 * r, 2 * r], c, [0, 0, 0], SPH1);
    }
  }
}

export class Monumentos {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, o = w.manifest && w.manifest.origin;
    if (!o) return;
    const KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
    this.at = {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [key, L] of Object.entries(LUGARES)) {
      const [x, z] = ll(L.lat, L.lon), f = Math.hypot(...L.face), fx = L.face[0] / f, fz = L.face[1] / f;
      this.at[key] = { x, z, face: L.face };
      // punto de partida (main.js le suma 25 m en x y z)
      const [su, sv] = L.start;
      lm.pos[key] = [x + su * fx - sv * fz - 25, z + su * fz + sv * fx - 25];
    }
    const G = this.at.guacamayo, Mo = this.at.mono, I = this.at.iguana, O = this.at.orquidea;
    // Guacamayo: la isla del redondel queda libre de árboles del mapa
    w.treeClear.push({ x: G.x, z: G.z, r: 13 });
    w.exclusions.push({ x: G.x, z: G.z, r: 8 });
    this.post('guacamayo', G.x, G.z, 6.4);
    info('guacamayo', 'El Guacamayo', 'El Papagayo de Guayaquil: un guacamayo gigante cubierto de piezas de cerámica, en el redondel de la Av. Benjamín Carrión frente al City Mall.', G.x, G.z, 45, { short: 'El Guacamayo' });
    north.site('guacamayo', G.x, G.z, 14, () => this.guacamayo(G));
    lm.pos.papagayo = lm.pos.guacamayo;
    // Mono Machín: en el parterre angosto, la base es pequeña
    w.treeClear.push({ x: Mo.x, z: Mo.z, r: 5 });
    w.exclusions.push({ x: Mo.x, z: Mo.z, r: 4 });
    this.post('mono', Mo.x, Mo.z, 4.2);
    info('mono', 'El Mono Machín', 'Un mono machín (capuchino de cara blanca) de cerámica sentado en su tronco, a la salida de los túneles de los cerros del Carmen y Santa Ana.', Mo.x, Mo.z, 40, { short: 'El Mono' });
    north.site('mono', Mo.x, Mo.z, 8, () => this.mono(Mo));
    lm.pos.monomachin = lm.pos.mono;
    // Iguana: frente al centro comercial, entre el parqueo y la avenida
    w.treeClear.push({ x: I.x, z: I.z, r: 8 });
    w.exclusions.push({ x: I.x, z: I.z, r: 6 });
    this.post('iguana', I.x, I.z, 6);
    info('iguana', 'La Iguana', 'Una iguana gigante de cerámica sobre su roca, afuera del centro comercial Aventura Plaza, en la Av. Las Monjas de Urdesa.', I.x, I.z, 40, { short: 'La Iguana' });
    north.site('iguana', I.x, I.z, 9, () => this.iguana(I));
    // Orquídea: la estructura de hierro junto a la Av. Francisco de Orellana
    w.treeClear.push({ x: O.x, z: O.z, r: 6 });
    w.exclusions.push({ x: O.x, z: O.z, r: 4 });
    this.post('orquidea', O.x, O.z, 3.6);
    info('orquidea', 'La Orquídea', 'Una estructura de hierro con orquídeas gigantes junto a la Av. Francisco de Orellana, en el camino al Jardín Botánico de Las Orquídeas.', O.x, O.z, 35, { short: 'La Orquídea' });
    north.site('orquidea', O.x, O.z, 8, () => this.orquidea(O));
  }

  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  group(x, z) { const g = new THREE.Group(); g.position.y = heightAt(x, z); return g; }
  // concreto, cerámica y lo que brilla de noche
  pack(g, b, bm, gl) {
    if (b && b.idx.length) g.add(this.north.mesh(b));
    if (bm && bm.idx.length) g.add(this.north.mesh(bm, getMosaicMat()));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  // letrero bajo, de dos caras, al frente y atrás del pedestal
  plaque(g, S, text, sub, u, y, w = 3.2) {
    for (const s of [1, -1]) {
      const p = S.p(u * s, y, 0);
      g.add(this.h.put(this.h.sign(text, w, 0.7, { bg: '#2f3a44', fg: '#f4efe3', sub }), p.x, y, p.z, S.fx * s, S.fz * s));
    }
  }
  // focos en el piso que alumbran el monumento de noche
  spots(S, gl, r, n, y = 0.35) {
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU + 0.3; S.b = gl; S.ell([Math.cos(a) * r, y, Math.sin(a) * r], [0.5, 0.3, 0.5], '#fff2c8', [0, 0, 0], SPH1); }
  }

  // ---------- El Guacamayo (el Papagayo de Guayaquil) ----------
  guacamayo(P) {
    const g = this.group(P.x, P.z), b = new Builder(), bm = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 41);
    // jardín de la isla: borde de piedra, flores y cuatro palmeras
    S.b = b;
    S.ell([0, 0.25, 0], [20, 0.5, 20], '#bdb6a8', [0, 0, 0], PRIM.cyl16);
    S.ell([0, 0.52, 0], [18.8, 0.06, 18.8], '#5e9a47', [0, 0, 0], PRIM.cyl16);
    for (let k = 0; k < 28; k++) { const a = (k / 28) * TAU; S.ell([Math.cos(a) * 7.4, 0.75, Math.sin(a) * 7.4], [1.4, 0.8, 1.4], ['#e0457b', '#f2c81e', '#ff7a2f', '#ffffff'][k % 4], [a, 0, 0], PRIM.ico); }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4, q = S.p(Math.cos(a) * 8.2, 0, Math.sin(a) * 8.2); palm(b, q.x, q.z, 0.95); }
    // pedestal redondo de cerámica azul y su borde
    S.ell([0, 0.9, 0], [7.4, 0.8, 7.4], '#d9d2c3', [0, 0, 0], PRIM.cyl16);
    S.b = bm;
    S.ell([0, 2.3, 0], [5.6, 2.2, 5.6], '#2f74b5', [0, 0, 0], PRIM.cyl16);
    S.ell([0, 3.45, 0], [6, 0.2, 6], '#f2c81e', [0, 0, 0], PRIM.cyl16);
    // tronco con su rama, de cerámica café y verde
    const BR = (i) => (i % 2 ? '#7a5534' : '#8a6a3c');
    S.chain([[0, 3.4, 0], [-0.2, 5.6, 0.2], [0.1, 7.6, -0.1], [0.4, 9.1, 0]], 1.05, 0.7, BR);
    S.chain([[0.1, 7.0, 0], [-1.2, 8.3, 1.0], [-2.4, 9.0, 1.9]], 0.45, 0.25, '#7a5534');
    S.ell([-2.6, 9.3, 2.1], [1.8, 0.9, 1.4], '#3f8f3a', [0.4, 0.3, 0], PRIM.ico);
    S.ell([-2.0, 9.6, 1.4], [1.4, 0.7, 1.2], '#55a845', [1.1, 0.2, 0.3], PRIM.ico);
    // la rama donde se para, a lo ancho
    S.seg([0.4, 9.2, -2.2], [0.4, 9.2, 2.2], 0.5, '#7a5534');
    // patas agarradas a la rama
    for (const s of [-1, 1]) {
      S.seg([0.5, 10.4, s * 0.8], [0.7, 9.6, s * 0.85], 0.28, '#3b3b3f');
      for (const du of [-0.5, 0.5]) S.seg([0.7, 9.6, s * 0.85], [0.7 + du, 9.35, s * 0.85], 0.15, '#2a2a2e');
    }
    // cuerpo erguido, rojo
    S.ell([0.15, 12.2, 0], [3.2, 5.4, 3.0], '#d42a22', [0, -0.12, 0]);
    S.ell([0.85, 12.4, 0], [1.6, 3.8, 2.4], '#e8372c', [0, -0.1, 0]);
    // cuello y cabeza
    S.ell([0.55, 14.6, 0], [2.2, 2.0, 2.2], '#d42a22');
    S.ell([0.9, 15.8, 0], [2.5, 2.4, 2.3], '#de3127');
    // cara blanca con sus rayitas, ojo negro con aro amarillo
    for (const s of [-1, 1]) {
      S.ell([1.55, 15.6, s * 0.78], [1.3, 1.2, 0.55], '#f6f2ea', [0, 0, s * 0.2]);
      for (const dy of [-0.3, 0, 0.3]) S.ell([1.7, 15.6 + dy, s * 1.0], [0.55, 0.07, 0.1], '#d9b9a8', [0, 0, 0], SPH1);
      S.ell([1.65, 16.05, s * 1.06], [0.42, 0.42, 0.18], '#f5c518', [0, 0, 0], SPH1);
      S.ell([1.72, 16.05, s * 1.13], [0.24, 0.24, 0.12], '#111111', [0, 0, 0], SPH1);
    }
    // pico curvo: arriba color hueso, abajo negro
    S.chain([[1.9, 16.1, 0], [2.6, 15.9, 0], [2.95, 15.35, 0], [2.75, 14.85, 0]], 0.5, 0.2, '#efe6d2');
    S.ell([2.1, 15.2, 0], [1.0, 0.7, 0.75], '#1e1e22');
    // alas medio abiertas: hombro rojo, cobijas amarillas, una franja verde y plumas azules
    for (const s of [-1, 1]) {
      const v = s * 1.55;
      S.ell([0.1, 13.5, v], [1.9, 1.6, 0.8], '#d42a22', [0, -0.2, s * 0.35]);
      S.ell([-0.3, 12.4, s * 1.95], [2.2, 1.6, 0.7], '#f2c81e', [0, -0.35, s * 0.45]);
      S.ell([-0.6, 11.5, s * 2.3], [2.2, 1.2, 0.6], '#3aa04a', [0, -0.5, s * 0.5]);
      for (let k = 0; k < 6; k++) {
        const t = k / 5, du = -0.4 - t * 1.6, top = [du, 11.4 - t * 0.2, s * (2.35 + t * 0.25)], end = [du - 1.3 - t * 0.9, 7.9 + t * 0.6, s * (2.9 + t * 0.9)];
        S.seg(top, end, 0.42, k % 2 ? '#1f5fbf' : '#2a7ad1', SPH, 0.45);
      }
    }
    // cola larga, roja con las puntas azules, colgando detrás del tronco
    for (const [dv, len, col] of [[0, 1, '#c9221b'], [0.55, 0.88, '#d42a22'], [-0.55, 0.88, '#d42a22'], [1.05, 0.7, '#1f5fbf'], [-1.05, 0.7, '#1f5fbf']]) {
      const a = [-1.2, 10.4, dv * 0.4], m = [-2.4, 10.4 - 4.2 * len, dv * 0.9], e = [-3.1, 10.4 - 7.6 * len, dv * 1.2];
      S.seg(a, m, 0.38, col, SPH, 0.5);
      S.seg(m, e, 0.3, len > 0.9 ? '#2a6fca' : col, SPH, 0.5);
    }
    // letrero y focos
    S.b = gl; this.spots(S, gl, 4.2, 6, 1.4);
    this.plaque(g, S, 'EL GUACAMAYO', 'PAPAGAYO DE GUAYAQUIL', 2.85, 2.3, 3.4);
    return this.pack(g, b, bm, gl);
  }

  // ---------- El Mono Machín ----------
  mono(P) {
    const g = this.group(P.x, P.z), b = new Builder(), bm = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 57);
    // base pequeña: el parterre es angosto
    S.b = b;
    S.ell([0, 0.3, 0], [4.2, 0.6, 4.2], '#c9c3b5', [0, 0, 0], PRIM.cyl12);
    S.ell([0, 0.62, 0], [3.8, 0.05, 3.8], '#5e9a47', [0, 0, 0], PRIM.cyl12);
    S.b = bm;
    // tronco cortado con hojas al pie
    S.chain([[0, 0.5, 0], [-0.15, 2.6, 0.1], [-0.25, 4.6, 0]], 1.25, 1.05, (i) => (i % 2 ? '#6b4a2e' : '#7c5735'));
    S.ell([-0.25, 4.65, 0], [2.4, 0.5, 2.3], '#9a7448', [0, 0, 0], PRIM.cyl12);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU, r = 1.35;
      S.ell([Math.cos(a) * r, 0.9 + (k % 3) * 0.25, Math.sin(a) * r], [1.4, 0.35, 0.8], k % 2 ? '#3f8f3a' : '#56a944', [a, 0.5, 0]);
    }
    S.chain([[-0.4, 3.0, -0.6], [-1.2, 3.8, -1.3], [-1.6, 4.2, -1.6]], 0.22, 0.15, '#6b4a2e');
    S.ell([-1.8, 4.4, -1.8], [1.6, 0.4, 0.9], '#4c9a3e', [0.6, 0.3, 0]);
    const DARK = '#2b231e', CREAM = '#efe1c4', SKIN = '#e5bf9c';
    // muslos y patas, sentado en el tronco
    for (const s of [-1, 1]) {
      S.chain([[0.1, 5.6, s * 0.75], [1.35, 6.0, s * 1.0], [1.25, 4.95, s * 0.95]], 0.5, 0.42, DARK);
      S.ell([1.55, 4.85, s * 0.95], [1.0, 0.35, 0.55], '#3a2e26');
    }
    // cuerpo: espalda negra, hombros y pecho color crema
    S.ell([0.0, 6.75, 0], [2.5, 3.5, 2.5], DARK, [0, -0.1, 0]);
    S.ell([0.45, 8.0, 0], [1.6, 1.8, 2.4], CREAM, [0, -0.15, 0]);
    S.ell([0.25, 8.55, 0], [1.9, 1.0, 2.9], CREAM);
    // cola larga que cuelga del tronco y se enrosca
    S.chain([[-1.0, 5.7, 0], [-1.6, 4.7, 0.3], [-1.85, 3.4, 0.6], [-1.75, 2.2, 0.95], [-1.25, 1.55, 1.2], [-0.75, 1.75, 1.35], [-0.7, 2.35, 1.3]], 0.36, 0.22, DARK);
    // brazos: uno sostiene una fruta cerca de la boca, el otro apoyado en la rodilla
    S.chain([[0.25, 8.4, 1.25], [1.0, 7.3, 1.45], [1.75, 8.3, 0.7]], 0.36, 0.3, DARK);
    S.ell([1.9, 8.5, 0.55], [0.6, 0.55, 0.6], '#3a2e26');
    S.ell([2.15, 8.85, 0.25], [0.95, 1.2, 0.9], '#f2c12e', [0, 0.3, 0]);
    S.ell([2.2, 9.5, 0.25], [0.15, 0.4, 0.15], '#4f8a2e');
    S.chain([[0.25, 8.4, -1.25], [0.85, 7.1, -1.4], [1.55, 6.3, -1.05]], 0.36, 0.3, DARK);
    S.ell([1.65, 6.2, -1.0], [0.6, 0.45, 0.55], '#3a2e26');
    // cabeza: gorrito negro arriba, cara y garganta blancas, hocico rosado
    S.ell([0.3, 10.1, 0], [2.1, 2.1, 2.1], CREAM);
    S.ell([0.15, 10.9, 0], [1.9, 0.9, 1.95], DARK, [0, 0.15, 0]);
    S.ell([1.0, 9.95, 0], [0.9, 1.4, 1.5], SKIN);
    S.ell([1.4, 9.6, 0], [0.7, 0.65, 0.95], '#d9a989');
    S.ell([1.72, 9.45, 0], [0.12, 0.08, 0.5], '#5a3b30', [0, 0, 0], SPH1);
    for (const s of [-1, 1]) {
      S.ell([1.4, 10.2, s * 0.36], [0.3, 0.3, 0.3], '#1a1310', [0, 0, 0], SPH1);
      S.ell([1.48, 10.25, s * 0.38], [0.1, 0.1, 0.1], '#ffffff', [0, 0, 0], SPH1);
      S.ell([0.3, 10.15, s * 1.05], [0.5, 0.65, 0.22], SKIN, [0, 0, 0], SPH1);
    }
    S.b = gl; this.spots(S, gl, 1.9, 4, 0.75);
    this.plaque(g, S, 'MONO MACHÍN', '', 2.12, 0.62, 2.4);
    return this.pack(g, b, bm, gl);
  }

  // ---------- La Iguana ----------
  iguana(P) {
    const g = this.group(P.x, P.z), b = new Builder(), bm = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 73);
    // jardinera ovalada
    S.b = b;
    S.ell([0, 0.25, 0], [12, 0.5, 6.4], '#c9c3b5', [0, 0, 0], PRIM.cyl16);
    S.ell([0, 0.52, 0], [11.2, 0.05, 5.6], '#5e9a47', [0, 0, 0], PRIM.cyl16);
    S.b = bm;
    // la roca donde se asolea
    S.ell([0, 1.5, 0], [7.2, 3.0, 4.2], '#8f8576', [0, 0, 0], PRIM.ico);
    S.ell([-1.8, 1.1, 0.9], [3.4, 2.0, 2.6], '#a2988a', [0.5, 0, 0], PRIM.ico);
    const GR = '#5c9f3c', GR2 = '#73b347', BAND = '#3c4f2a';
    // cuerpo sobre la roca
    S.ell([-0.4, 3.55, 0], [5.0, 1.7, 2.2], GR, [0, 0.04, 0]);
    S.ell([-0.2, 3.1, 0], [4.2, 0.9, 2.0], '#a7c45a');
    // cuello y cabeza levantada, mirando hacia la avenida
    S.ell([2.3, 4.15, -0.15], [1.9, 1.4, 1.5], GR, [-0.15, 0.25, 0]);
    S.ell([3.55, 4.75, -0.5], [2.3, 1.15, 1.2], GR2, [-0.3, 0.18, 0]);
    S.ell([4.5, 4.7, -0.8], [0.9, 0.7, 0.8], GR2, [-0.3, 0.1, 0]);
    // papada naranja, escama redonda de la mejilla y ojos
    S.ell([3.05, 3.85, -0.35], [1.4, 1.2, 0.22], '#e08a2f', [-0.3, 0, 0]);
    for (const s of [-1, 1]) {
      S.ell([3.0, 4.55, -0.35 + s * 0.6], [0.65, 0.65, 0.18], '#dfe6c8', [-0.3, 0, 0], SPH1);
      S.ell([3.85, 5.05, -0.55 + s * 0.52], [0.3, 0.3, 0.2], '#c98a1b', [0, 0, 0], SPH1);
      S.ell([3.92, 5.07, -0.55 + s * 0.6], [0.15, 0.15, 0.1], '#111111', [0, 0, 0], SPH1);
    }
    // cresta de púas del cuello a la cola
    for (let k = 0; k < 16; k++) {
      const t = k / 15, u = 3.4 - t * 6.6, hgt = 0.95 - t * 0.6;
      const top = u > 1.6 ? 5.15 - (u - 1.6) * 0.1 : 4.4 - Math.max(0, -u - 2) * 0.35, v = u > 1.6 ? -0.3 : 0;
      S.ell([u, top + hgt / 2 - 0.2, v], [0.35, hgt, 0.2], k % 2 ? '#e6a23c' : '#9fc554', [0, 0, 0], PRIM.cone4);
    }
    // patas abiertas agarradas a la roca
    for (const s of [-1, 1]) {
      S.chain([[1.5, 3.4, s * 0.9], [1.9, 2.95, s * 1.85], [2.4, 2.2, s * 2.05]], 0.34, 0.26, GR);
      S.chain([[-2.3, 3.2, s * 0.9], [-2.4, 2.6, s * 1.9], [-1.9, 1.7, s * 2.3]], 0.4, 0.3, GR);
      for (const [pu, pv] of [[2.4, 2.05], [-1.9, 2.3]]) for (const k of [-1, 0, 1]) S.seg([pu, pv === 2.05 ? 2.15 : 1.65, s * pv], [pu + 0.6, pv === 2.05 ? 1.95 : 1.45, s * (pv + k * 0.35 + 0.15)], 0.1, '#4b7f30');
    }
    // cola larga con anillos oscuros, que baja de la roca y rodea la jardinera
    const tail = [[-2.8, 3.5, 0], [-4.2, 3.0, 0.5], [-5.3, 2.1, 1.2], [-5.8, 1.1, 2.1], [-5.3, 0.65, 2.75], [-4.0, 0.55, 3.0], [-2.5, 0.55, 2.95], [-1.1, 0.55, 2.75], [0.1, 0.55, 2.6]];
    S.chain(tail, 0.75, 0.14, (i) => (i % 2 ? BAND : GR));
    S.b = gl; this.spots(S, gl, 3.6, 5, 0.65);
    this.plaque(g, S, 'LA IGUANA', '', 5.25, 0.55, 2.2);
    return this.pack(g, b, bm, gl);
  }

  // ---------- La Orquídea (estructura de hierro) ----------
  orquidea(P) {
    const g = this.group(P.x, P.z), b = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 91);
    S.ell([0, 0.25, 0], [3.4, 0.5, 3.4], '#c9c3b5', [0, 0, 0], PRIM.cyl12);
    S.ell([0, 0.52, 0], [3.0, 0.05, 3.0], '#5e9a47', [0, 0, 0], PRIM.cyl12);
    const IRON = '#2f4a2c';
    // hojas largas de hierro al pie
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a);
      S.seg([c * 0.3, 0.6, s * 0.3], [c * 2.2, 2.4, s * 2.2], 0.32, '#3f6b33', SPH, 0.25);
    }
    // tres varas que se arquean hacia afuera, con una flor en cada punta y botones
    const STEMS = [
      { a: 0, h: 7.6, r: 1.7, col: '#c04fcf', lip: '#6d1f7a' },
      { a: 2.25, h: 6.1, r: 1.5, col: '#f1e3f6', lip: '#9b2d8f' },
      { a: -2.2, h: 5.2, r: 1.45, col: '#d77fd9', lip: '#5c1a6b' },
    ];
    for (const st of STEMS) {
      const ca = Math.cos(st.a), sa = Math.sin(st.a), H = st.h;
      const pts = [[0, 0.5, 0], [ca * 0.2, H * 0.35, sa * 0.2], [ca * 0.7, H * 0.7, sa * 0.7], [ca * 1.5, H * 0.95, sa * 1.5], [ca * 2.2, H, sa * 2.2]];
      S.chain(pts, 0.13, 0.1, IRON);
      for (const t of [0.55, 0.75]) S.ell([ca * (0.3 + t * 1.2), H * t + 0.2, sa * (0.3 + t * 1.2)], [0.45, 0.6, 0.45], st.col, [0, 0, 0], SPH1);
      // la flor mira hacia afuera y un poco hacia abajo
      const c = pts[4], n = S.d(ca, -0.25, sa).normalize();
      this.flower(S, c, n, st.r, st.col, st.lip);
    }
    S.b = gl; this.spots(S, gl, 1.4, 3, 0.62);
    // letrero en el pie
    this.plaque(g, S, 'ORQUÍDEAS', '', 1.72, 0.5, 1.8);
    return this.pack(g, b, null, gl);
  }
  // una orquídea abierta en c (local), mirando hacia n (mundo): tres sépalos, dos pétalos anchos y el labio
  flower(S, c, n, r, col, lip) {
    const C = S.p(...c), up = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const e1 = new THREE.Vector3().crossVectors(up, n).normalize(), e2 = new THREE.Vector3().crossVectors(n, e1).normalize();
    const b = S.b;
    const petal = (ang, len, wid, color, push = 0) => {
      const dir = e1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(e2, Math.sin(ang));
      const cen = C.clone().addScaledVector(dir, len * 0.5).addScaledVector(n, push);
      // X a lo ancho, Y a lo largo, Z grosor (hacia n)
      _Y.copy(dir).multiplyScalar(len); _Z.copy(n).multiplyScalar(0.12); _X.crossVectors(_Y.clone().normalize(), n).normalize().multiplyScalar(wid);
      if (_X.clone().cross(_Y).dot(_Z) < 0) _X.negate();
      _m.makeBasis(_X, _Y, _Z).setPosition(cen);
      b.addGeometry(SPH, _m, S.tint(color, 0.03));
    };
    // sépalos: arriba y a los lados de abajo
    petal(Math.PI / 2, r * 1.05, r * 0.42, col);
    petal(Math.PI * 1.5 - 0.75, r, r * 0.38, col);
    petal(Math.PI * 1.5 + 0.75, r, r * 0.38, col);
    // pétalos anchos a los costados
    petal(0.25, r * 0.95, r * 0.75, col, 0.05);
    petal(Math.PI - 0.25, r * 0.95, r * 0.75, col, 0.05);
    // labio hacia abajo, más oscuro, con la garganta amarilla y la columna blanca
    petal(Math.PI * 1.5, r * 0.75, r * 0.55, lip, 0.18);
    const throat = C.clone().addScaledVector(n, 0.25).addScaledVector(e2, -0.1);
    _m.makeBasis(_X.set(0.38, 0, 0), _Y.set(0, 0.38, 0), _Z.set(0, 0, 0.38)).setPosition(throat);
    b.addGeometry(SPH1, _m, S.tint('#f2c94c', 0.02));
    const col2 = C.clone().addScaledVector(n, 0.32).addScaledVector(e2, 0.22);
    _m.makeBasis(_X.set(0.28, 0, 0), _Y.set(0, 0.28, 0), _Z.set(0, 0, 0.28)).setPosition(col2);
    b.addGeometry(SPH1, _m, S.tint('#ffffff', 0.02));
  }
}
