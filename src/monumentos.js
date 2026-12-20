// Los animales gigantes de cerámica de Guayaquil y la orquídea de hierro (diseño propio, formas
// simplificadas): el Guacamayo (el Papagayo de Guayaquil) en el redondel de la Av. Benjamín Carrión
// frente al City Mall, el Mono Machín en el parterre de la Av. Pedro Menéndez Gilbert a la salida de
// los túneles de los cerros del Carmen y Santa Ana, la Iguana frente al C.C. Aventura Plaza en Las
// Monjas (Urdesa) y la estructura de orquídeas junto a la Av. Francisco de Orellana, camino al
// Jardín Botánico en Las Orquídeas. Cada uno va en el punto que le da OpenStreetMap (ver LUGARES).
// También Guayas y Quil y Eloy Alfaro (la ola de los montoneros) a la entrada por el Puente de la Unidad Nacional, y los modelos nuevos
// de las Manos Entrelazadas (Av. de las Américas) y del Terminal Terrestre como pirámide cuadrangular truncada.
// Como en north.js, cada uno se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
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
  // node 4298787785 «Monumento Guayas y Quil», en el parque bajo el distribuidor del Puente de la Unidad
  // Nacional (Av. Pedro Menéndez Gilbert); la familia mira al puente y al río
  guayasquil: { lat: -2.1548218, lon: -79.8793126, face: [1, -0.24], start: [24, -6] },
  // node 4309839066 «Monumento a Eloy Alfaro», a unos 85 m, en el mismo parque
  alfaro: { lat: -2.1546346, lon: -79.8785677, face: [1, -0.24], start: [16, -4] },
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
export class Sculpt {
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

// tronco de pirámide de base rectangular en el marco cl(u, v): caras planas, normales hacia afuera
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _D = new THREE.Vector3(), _N = new THREE.Vector3(), _O = new THREE.Vector3();
function quadOut(b, A, B, C, D, out, col) {
  _N.subVectors(B, A).cross(_O.subVectors(D, A)).normalize();
  if (_N.dot(out) < 0) { [B, D] = [D, B]; _N.negate(); }
  const c = _c.set(col), i = b.vert(A.x, A.y, A.z, _N.x, _N.y, _N.z, c);
  b.vert(B.x, B.y, B.z, _N.x, _N.y, _N.z, c); b.vert(C.x, C.y, C.z, _N.x, _N.y, _N.z, c); b.vert(D.x, D.y, D.z, _N.x, _N.y, _N.z, c);
  b.quad(i, i + 1, i + 2, i + 3);
}
function frustum(b, cl, y0, y1, l0, w0, l1, w1, col, top = false) {
  const P = (u, v, y, V) => { const [x, z] = cl(u, v); return V.set(x, y, z); };
  const [cx, cz] = cl(0, 0), out = new THREE.Vector3();
  for (const [su, sv, eu, ev] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]]) {
    const A = P(su * l0, sv * w0, y0, _A.clone()), B = P(eu * l0, ev * w0, y0, _B.clone());
    const C = P(eu * l1, ev * w1, y1, _C.clone()), D = P(su * l1, sv * w1, y1, _D.clone());
    out.set((A.x + B.x) / 2 - cx, 0.001, (A.z + B.z) / 2 - cz);
    quadOut(b, A, B, C, D, out, col);
  }
  if (top) quadOut(b, P(l1, -w1, y1, _A.clone()), P(l1, w1, y1, _B.clone()), P(-l1, w1, y1, _C.clone()), P(-l1, -w1, y1, _D.clone()), out.set(0, 1, 0), col);
}
// bus de los andenes (como el de north.js)
function bus(b, x, z, a, col, y = 0) {
  const ca = Math.cos(a), sa = Math.sin(a), bx = (H, h, w, c, yy) => b.addGeometry(PRIM.box, M(x, y + yy + h / 2, z, H, h, w, -a), c);
  bx(12, 3, 2.6, col, 0.4); bx(11.2, 1, 2.66, '#2b3640', 1.9); bx(10, 0.25, 2.2, '#e7e7e7', 3.4);
  for (const u of [-3.8, 3.8]) for (const v of [-1.2, 1.2]) b.addGeometry(PRIM.cyl8, M(x + u * ca - v * sa, y + 0.5, z + u * sa + v * ca, 1, 0.4, 1, -a, Math.PI / 2, 0), '#202020');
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

    // ---------- la entrada por el Puente de la Unidad Nacional ----------
    const GQ = this.at.guayasquil, EA = this.at.alfaro;
    w.treeClear.push({ x: GQ.x, z: GQ.z, r: 16 });
    w.exclusions.push({ x: GQ.x, z: GQ.z, r: 15 });
    this.post('guayasquil', GQ.x, GQ.z, 14);
    info('guayasquil', 'Monumento Guayas y Quil', 'El cacique Guayas abraza a Quil y a su hijo junto a un jaguar, sobre el asiento en U de los caciques manteño-huancavilcas. Recibe a quien entra a Guayaquil por el Puente de la Unidad Nacional.', GQ.x, GQ.z, 60, { short: 'Guayas y Quil', big: true });
    north.site('guayasquil', GQ.x, GQ.z, 22, () => this.guayasquil(GQ));
    lm.pos.guayas = lm.pos.quil = lm.pos.guayasyquil = lm.pos.guayasquil;
    // Eloy Alfaro: el redondel de césped con el anillo de postes y cadenas (el anillo es el sólido)
    w.treeClear.push({ x: EA.x, z: EA.z, r: 15 });
    w.exclusions.push({ x: EA.x, z: EA.z, r: 14 });
    { const R = 9.5, ring = []; for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; ring.push(EA.x + Math.cos(a) * R, EA.z + Math.sin(a) * R); } this.solidOnce('alfaro', ring); }
    info('alfaro', 'Monumento a Eloy Alfaro', 'El Viejo Luchador en bronce, con la espada en alto, sobre una ola de piedra por la que sube el pueblo montonero. En su redondel junto a Guayas y Quil, a la entrada de la ciudad por el Puente de la Unidad Nacional.', EA.x, EA.z, 45, { short: 'Eloy Alfaro' });
    north.site('alfaro', EA.x, EA.z, 16, () => this.alfaro(EA));
    lm.pos.eloyalfaro = lm.pos.viejoluchador = lm.pos.montoneros = lm.pos.alfaro;

    // ---------- Las Manos Entrelazadas: rehace el modelo de kennedy.js en el mismo punto ----------
    const N3 = (north.places && north.places.north3) || {};
    if (N3.manos) {
      const m = N3.manos, face = [m.f[1], -m.f[0]];
      this.at.manos = { x: m.x, z: m.z, face, f: m.f };
      // el punto libre que eligió north3 tenía encima una casa generada
      w.exclusions.push({ x: m.x, z: m.z, r: 8 });
      w.treeClear.push({ x: m.x, z: m.z, r: 7 });
      const i = lm.info.find((q) => q.key === 'manos');
      const d = 'Dos manos gigantes de aluminio entrelazadas sobre un pedestal alto en la Av. de las Américas, frente al Terminal Terrestre: la Hospitalidad o Fraternidad Guayaquileña.';
      if (i) Object.assign(i, { name: 'Las Manos Entrelazadas', desc: d, short: 'Las Manos' });
      else info('manos', 'Las Manos Entrelazadas', d, m.x, m.z, 40, { short: 'Las Manos' });
      if (!this.redo('manos', () => this.manos(this.at.manos))) north.site('manos', m.x, m.z, 10, () => this.manos(this.at.manos));
      // de frente a los pulgares, en el lado del parterre que tiene espacio (el de kennedy.js caía en la calle)
      lm.pos.manos = [m.x + face[0] * 11 - 25, m.z + face[1] * 11 - 25];
      lm.pos.manosentrelazadas = lm.pos.hospitalidad = lm.pos.fraternidad = lm.pos.manos;
    }

    // ---------- Terminal Terrestre Jaime Roldós Aguilera: pirámide cuadrangular truncada ----------
    const fp = north.places && north.places.terminalFp;
    if (fp) {
      this.at.terminal = { x: fp.x, z: fp.z, fp, face: [-Math.sin(fp.a), Math.cos(fp.a)] };
      const i = lm.info.find((q) => q.key === 'terminal');
      if (i) i.desc = 'El Terminal Terrestre Jaime Roldós Aguilera: una pirámide cuadrangular truncada de vidrio y franjas blancas. De aquí salen los buses a todo el país, día y noche.';
      this.redo('terminal', () => this.terminal(fp));
      lm.pos.terminalterrestre = lm.pos.jaimeroldos = lm.pos.terminal;
    }
  }

  // cambia el modelo de un lugar que ya existe (mismo punto, mismo sólido)
  redo(key, make) {
    const s = this.north.sites.find((q) => q.key === key);
    if (!s) return false;
    s.make = make;
    return true;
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

  // ---------- figura humana de bronce: plantilla de 1.8 m que mira hacia u, escalada k veces ----------
  // o.arms: { l: [codo, muñeca], r: [codo, muñeca] } en coordenadas de la plantilla (v > 0 es la derecha)
  person(S, base, k, o) {
    const [u0, y0, v0] = base, T = (u, y, v) => [u0 + u * k, y0 + y * k, v0 + v * k];
    const BR = o.col || '#7a5c3a', BR2 = o.col2 || '#664b2e';
    const E = (c, s, col = BR, rot, geo) => S.ell(T(...c), s.map((q) => q * k), col, rot, geo);
    // piernas
    for (const s of [-1, 1]) {
      const st = (o.stride || 0) * s;
      S.chain([T(st * 0.5, 0.95, s * 0.11), T(st + 0.02, 0.5, s * 0.12), T(st, 0.09, s * 0.12)], 0.075 * k, 0.055 * k, BR);
      E([st + 0.07, 0.045, s * 0.12], [0.28, 0.09, 0.11], BR2);
    }
    if (o.skirt) E([0.01, 0.74, 0], [0.42, 0.62, 0.5], o.skirt);
    if (o.coat) { S.seg(T(-0.01, 1.45, 0), T(0.0, 0.52, 0), 0.215 * k, o.coat, PRIM.cyl12); }
    E([0, 1.0, 0], [0.27, 0.24, 0.37]);
    if (o.loin) E([0.05, 0.9, 0], [0.31, 0.26, 0.39], o.loin);
    E([0, 1.27, 0], [0.27, 0.48, 0.4]);
    E([0.02, 1.43, 0], [0.3, 0.3, 0.46]);
    S.seg(T(0, 1.52, 0), T(0.01, 1.66, 0), 0.065 * k, BR);
    E([0.02, 1.73, 0], [0.22, 0.26, 0.2]);
    // brazos
    for (const [s, key] of [[-1, 'l'], [1, 'r']]) {
      const [el, wr] = o.arms[key];
      S.chain([T(0, 1.47, s * 0.21), T(...el), T(...wr)], 0.06 * k, 0.045 * k, BR);
      E(wr.map((q, i) => q + (i === 1 ? -0.04 : 0)), [0.1, 0.12, 0.07], BR2);
    }
    if (o.extra) o.extra(T, E);
  }

  // ---------- Guayas y Quil ----------
  guayasquil(P) {
    const g = this.group(P.x, P.z), b = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 91);
    const STONE = '#c3bcae', STONE2 = '#a89f90', BR = '#7a5c3a', BR2 = '#5e4429', BR3 = '#8d6c45';
    // espejo de agua octogonal con su borde
    S.ell([0, 0.3, 0], [27, 0.6, 27], STONE, [0, 0, 0], PRIM.cyl8);
    S.ell([0, 0.58, 0], [25.4, 0.06, 25.4], '#3f7fa3', [0, 0, 0], PRIM.cyl8);
    // zócalo escalonado
    S.ell([0, 1.2, 0], [15.6, 1.6, 15.6], STONE2, [0, 0, 0], PRIM.cyl8);
    S.ell([0, 2.6, 0], [13.6, 1.2, 13.6], STONE, [0, 0, 0], PRIM.cyl8);
    // asiento en U de los caciques manteño-huancavilcas: bloque bajo con los dos brazos levantados
    const ST = '#6f5a43', ST2 = '#5c4936';
    S.ell([0, 4.9, 0], [6.4, 3.4, 10.4], ST, [0, 0, 0], PRIM.box);
    for (const s of [-1, 1]) {
      S.seg([0, 6.4, s * 4.4], [0, 9.6, s * 5.0], 1.35, ST2, PRIM.cyl8, 2.2);
      S.ell([0, 9.7, s * 5.05], [3.0, 0.9, 2.2], ST, [0, s * -0.3, 0], PRIM.ico);
    }
    S.ell([0, 6.75, 0], [6.6, 0.5, 8.4], ST2, [0, 0, 0], PRIM.box);
    // relieves de la leyenda al frente y atrás
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) S.ell([s * 3.22, 4.9, -3 + k * 3], [0.2, 2.2, 2.4], k === 1 ? BR3 : BR2, [0, 0, 0], PRIM.box);
    const yS = 7.0, K = 9.2;
    // Guayas: de pie, con la lanza en la izquierda y abrazando a Quil con la derecha
    this.person(S, [0, yS, -0.27 * K], K, {
      col: BR, col2: BR2, loin: BR2, stride: 0.05,
      arms: { l: [[0.14, 1.2, -0.34], [0.3, 1.24, -0.36]], r: [[-0.06, 1.52, 0.42], [0.0, 1.47, 0.74]] },
      extra: (T, E) => {
        // la lanza llega hasta el zócalo
        S.seg(T(0.3, -0.41, -0.36), T(0.3, 2.35, -0.36), 0.028 * K, BR2, PRIM.cyl6);
        S.seg(T(0.3, 2.33, -0.36), T(0.3, 2.62, -0.36), 0.06 * K, BR3, PRIM.cone4);
        E([0.04, 1.5, 0], [0.26, 0.05, 0.36], BR3);
        E([0.0, 1.85, 0], [0.26, 0.14, 0.24], BR3);
        for (const s of [-1, 1]) E([0.02, 1.68, s * 0.115], [0.05, 0.08, 0.02], BR3);
      },
    });
    // Quil: con su anaco, el collar y el hijo en brazos, que mira al río
    this.person(S, [0.05 * K, yS, 0.25 * K], K * 0.93, {
      col: BR3, col2: BR2, skirt: BR2,
      arms: { l: [[0.16, 1.17, -0.17], [0.3, 1.3, 0.06]], r: [[0.16, 1.17, 0.21], [0.3, 1.32, -0.02]] },
      extra: (T, E) => {
        E([-0.09, 1.52, 0], [0.12, 0.38, 0.2], BR2);
        E([0.0, 1.84, 0], [0.25, 0.13, 0.23], BR);
        E([0.05, 1.5, 0], [0.24, 0.05, 0.34], BR);
        E([0.32, 1.33, 0.02], [0.17, 0.34, 0.15], BR, [0, -0.5, 0]);
        E([0.38, 1.54, 0.03], [0.13, 0.14, 0.13], BR);
      },
    });
    // el jaguar echado en el zócalo, a los pies de Guayas, mirando al frente
    const J = (u, y, v) => [u - 0.6, 3.2 + y, v - 3.6];
    S.ell(J(4.5, 1.0, 0), [3.8, 1.6, 1.8], BR, [0, 0.04, 0]);
    S.ell(J(6.4, 1.7, 0), [1.4, 1.3, 1.3], BR);
    S.ell(J(7.0, 1.5, 0), [0.7, 0.6, 0.75], BR2);
    for (const s of [-1, 1]) {
      S.ell(J(6.3, 2.35, s * 0.45), [0.3, 0.4, 0.25], BR2);
      S.chain([J(5.6, 0.8, s * 0.55), J(6.5, 0.25, s * 0.55), J(7.1, 0.2, s * 0.55)], 0.3, 0.25, BR2);
      S.ell(J(3.2, 0.9, s * 0.7), [1.4, 1.2, 0.6], BR);
    }
    S.chain([J(2.7, 0.9, 0), J(2.3, 0.4, 0.8), J(2.7, 0.2, 1.8)], 0.22, 0.15, BR2);
    S.b = gl; this.spots(S, gl, 12.4, 8, 0.75);
    this.plaque(g, S, 'GUAYAS Y QUIL', 'GUAYAQUIL', 7.9, 1.2, 4.4);
    return this.pack(g, b, null, gl);
  }

  // ---------- Eloy Alfaro: el Viejo Luchador sobre la ola del pueblo montonero ----------
  // Como en las fotos: un redondel de césped con un anillo de postes blancos y cadenas; una gran ola curva de
  // piedra oscura con franjas claras que se enroscan en espiral, sobre una base color arena con la placa verde; por
  // la cresta sube el pueblo (montoneros que trepan, un puño en alto, una rama de laurel dorada) y en lo alto Eloy
  // Alfaro de pie, en bronce verdoso, con levita abotonada y barba, la espada en alto y el brazo izquierdo abierto.
  // u hacia el frente, v a su derecha: la ola sube de derecha (v-) a izquierda del que mira (v+) y se enrosca ahí.
  alfaro(P) {
    const g = this.group(P.x, P.z), b = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 95);
    const Y0 = 0.7; // alto del piso del monumento
    // redondel: borde, césped, piso de piedra con su borde y el anillo de postes con cadenas
    S.ell([0, 0.12, 0], [26.6, 0.24, 26.6], '#b9b3a6', [0, 0, 0], PRIM.cyl16);
    S.ell([0, 0.26, 0], [25.8, 0.1, 25.8], '#5f9a46', [0, 0, 0], PRIM.cyl16);
    S.ell([0, 0.4, 0], [19.4, 0.6, 19.4], '#bdb8ad', [0, 0, 0], PRIM.cyl16);
    S.ell([0, Y0 - 0.02, 0], [18.8, 0.06, 18.8], '#d2cdc2', [0, 0, 0], PRIM.cyl16);
    const NP = 22, RP = 9.2;
    for (let k = 0; k < NP; k++) {
      const a = (k / NP) * TAU, a2 = ((k + 1) / NP) * TAU, c = [Math.cos(a) * RP, 0, Math.sin(a) * RP], c2 = [Math.cos(a2) * RP, 0, Math.sin(a2) * RP];
      S.ell([c[0], Y0 + 0.55, c[2]], [0.3, 1.1, 0.3], '#f1efe9', [a, 0, 0], PRIM.box);
      S.ell([c[0], Y0 + 1.19, c[2]], [0.4, 0.18, 0.4], '#f1efe9', [a + Math.PI / 4, 0, 0], PRIM.cone4);
      // cadena que cuelga entre dos postes
      const m = [(c[0] + c2[0]) / 2, Y0 + 0.62, (c[2] + c2[2]) / 2];
      S.seg([c[0], Y0 + 0.92, c[2]], m, 0.025, '#2e2e2e', PRIM.cyl6);
      S.seg(m, [c2[0], Y0 + 0.92, c2[2]], 0.025, '#2e2e2e', PRIM.cyl6);
    }
    // cantero de flores rojas y arbustos al frente, en el césped
    for (let k = 0; k < 19; k++) {
      const a = -0.75 + (k / 18) * 1.5, r = 11.2 + (k % 2) * 0.6;
      S.ell([Math.cos(a) * r, 0.55, Math.sin(a) * r], [1.1, 0.6, 1.1], k % 3 === 1 ? '#3f7d37' : '#c8333b', [a, 0, 0], PRIM.ico);
    }
    for (const a of [1.15, -1.25, 2.6, -2.7]) S.ell([Math.cos(a) * 11.6, 0.9, Math.sin(a) * 11.6], [1.8, 1.4, 1.8], '#4d8a3a', [a, 0, 0], PRIM.ico);

    // ---------- la ola ----------
    // cresta (v ≤ 4.3) y rizo elíptico al frente de la ola (centro E, radios rv y ry)
    const CR = [[-8.6, 0.4], [-8, 0.72], [-7.3, 1.7], [-6, 3.0], [-4.2, 4.6], [-2.2, 6.1], [0.2, 7.4], [2.4, 8.4], [4.3, 9.0], [5.6, 9.2]];
    const yc = (v) => {
      let i = 1; while (i < CR.length - 2 && CR[i + 1][0] < v) i++;
      const [p0, p1, p2, p3] = [CR[i - 1], CR[i], CR[i + 1], CR[Math.min(CR.length - 1, i + 2)]];
      const t = Math.max(0, Math.min(1, (v - p1[0]) / (p2[0] - p1[0]))), t2 = t * t, t3 = t2 * t;
      // Catmull-Rom sobre las alturas (los puntos van casi parejos en v)
      return 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
    };
    const EV = 4.3, EY = 4.6, RV = 2.1, RY = 4.4, VT = -8.0, YB = Y0 - 0.1;
    // media anchura: más delgada arriba y en el rizo
    const hT = (y, v = 0) => 1.15 * (1 - 0.3 * Math.min(1, Math.max(0, y / 9))) * (1 - 0.3 * Math.min(1, Math.max(0, (v - 2.5) / 4.2)));
    const uM = (v) => -0.025 * v * v; // la ola se curva hacia atrás en las puntas
    // columnas: a lo largo de la cresta y luego por el ángulo del rizo
    const cols = [];
    for (let v = VT; v < EV - 0.01; v += 0.35) cols.push({ v, top: yc(v), bot: YB });
    for (let d = 90; d >= 0; d -= 7.5) {
      const th = (d * Math.PI) / 180, v = EV + RV * Math.cos(th), s = Math.sin(th);
      cols.push({ v, top: EY + RY * s, bot: Math.max(YB, EY - RY * s) });
    }
    const NR = 16, KC = 4, RC = 0.32, STONE = new THREE.Color('#4f4b45');
    const pos = [], idx = [], cB = new THREE.Color();
    const W = (u, y, v) => [u * S.fx + v * S.tx, y, u * S.fz + v * S.tz];
    let ring = 0;
    for (const c of cols) {
      const pts = [], mid = uM(c.v);
      for (let j = 0; j <= NR; j++) { const y = c.bot + ((c.top - c.bot) * j) / NR; pts.push([mid + hT(y, c.v), y]); }
      for (let k = 1; k < KC; k++) { const f = (k / KC) * Math.PI; pts.push([mid + hT(c.top, c.v) * Math.cos(f), c.top + RC * Math.sin(f)]); }
      for (let j = NR; j >= 0; j--) { const y = c.bot + ((c.top - c.bot) * j) / NR; pts.push([mid - hT(y, c.v), y]); }
      for (let k = 1; k < KC; k++) { const f = Math.PI + (k / KC) * Math.PI; pts.push([mid + hT(c.bot, c.v) * Math.cos(f), c.bot + RC * Math.sin(f)]); }
      for (const [u, y] of pts) pos.push(...W(u, y, c.v));
      ring = pts.length;
    }
    for (let i = 0; i + 1 < cols.length; i++) for (let k = 0; k < ring; k++) {
      const a = i * ring + k, bb = i * ring + ((k + 1) % ring), c = a + ring, d = bb + ring;
      idx.push(a, c, d, a, d, bb);
    }
    // tapas de los extremos
    for (const [i, flip] of [[0, true], [cols.length - 1, false]]) {
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < ring; k++) { cx += pos[(i * ring + k) * 3]; cy += pos[(i * ring + k) * 3 + 1]; cz += pos[(i * ring + k) * 3 + 2]; }
      const ci = pos.length / 3; pos.push(cx / ring, cy / ring, cz / ring);
      for (let k = 0; k < ring; k++) { const a = i * ring + k, bb = i * ring + ((k + 1) % ring); if (flip) idx.push(ci, bb, a); else idx.push(ci, a, bb); }
    }
    const wave = new THREE.BufferGeometry();
    wave.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wave.setIndex(idx);
    wave.computeVertexNormals();
    b.addGeometry(wave, new THREE.Matrix4().makeTranslation(P.x, 0, P.z), STONE);
    wave.dispose();
    // franjas claras en las dos caras: paralelas a la cresta y en arcos concéntricos alrededor del ojo del rizo
    const LINE = new THREE.Color('#cdb88c'), SAND = new THREE.Color('#d9c28c');
    const face = (s, v, y, off) => { const u = uM(v) + s * (hT(y, v) + off); return S.p(u, y, v); };
    const fnorm = (s, v) => S.d(s, s * 0.05, s * 0.05 * v).normalize();
    const ribbon = (s, line, w, col) => {
      for (let i = 0; i + 1 < line.length; i++) {
        const [v0, y0] = line[i], [v1, y1] = line[i + 1], L = Math.hypot(v1 - v0, y1 - y0) || 1, pv = (-(y1 - y0) / L) * (w / 2), py = ((v1 - v0) / L) * (w / 2);
        const n = fnorm(s, (v0 + v1) / 2), q = [face(s, v0 - pv, y0 - py, 0.035), face(s, v0 + pv, y0 + py, 0.035), face(s, v1 + pv, y1 + py, 0.035), face(s, v1 - pv, y1 - py, 0.035)];
        const i0 = b.vert(q[0].x, q[0].y, q[0].z, n.x, n.y, n.z, col);
        for (let k = 1; k < 4; k++) b.vert(q[k].x, q[k].y, q[k].z, n.x, n.y, n.z, col);
        if (s > 0) b.quad(i0, i0 + 1, i0 + 2, i0 + 3); else b.quad(i0, i0 + 3, i0 + 2, i0 + 1);
      }
    };
    for (const dk of [0.75, 1.5, 2.25, 3.0, 3.65]) {
      const line = [];
      for (let v = VT; v < EV; v += 0.3) { const y = yc(v) - dk; if (y > Y0 + 0.05) line.push([v, y]); }
      const ry = RY - dk, rv = RV * (ry / RY);
      for (let d = 90; d >= -90; d -= 6) { const th = (d * Math.PI) / 180, y = EY + ry * Math.sin(th); if (y < Y0 + 0.05) break; line.push([EV + rv * Math.cos(th), y]); }
      for (const s of [1, -1]) ribbon(s, line, 0.14, LINE);
    }
    // el ojo del rizo: el hueco color arena
    for (const s of [1, -1]) for (let k = 0; k < 6; k++) {
      const f = 1 - k / 6, line = [];
      for (let d = 0; d <= 360; d += 20) { const th = (d * Math.PI) / 180; line.push([EV + 0.5 * f * Math.cos(th), EY + 0.85 * f * Math.sin(th)]); }
      ribbon(s, line, 0.16, SAND);
    }

    // ---------- base color arena con la placa verde ----------
    const BASE = '#dcc690', BASE2 = '#cdb57c';
    S.ell([0.15, Y0 + 1.95, -0.6], [4.4, 3.9, 7.4], BASE, [0, 0, 0], PRIM.box);
    S.ell([0.15, Y0 + 3.95, -0.6], [4.6, 0.14, 7.6], BASE2, [0, 0, 0], PRIM.box);
    // escalón bajo a la derecha y el borde del hueco a la izquierda
    S.ell([0.2, Y0 + 1.0, -5.0], [3.8, 2.0, 1.6], BASE, [0, 0, 0], PRIM.box);
    S.ell([0.1, Y0 + 0.45, -6.3], [3.2, 0.9, 1.4], BASE2, [0, 0, 0], PRIM.box);
    S.ell([0.2, Y0 + 0.6, 3.6], [3.4, 1.2, 1.2], BASE2, [0, 0, 0], PRIM.box);
    // placa de bronce verde al frente, con su letrero (y otra igual atrás)
    for (const s of [1, -1]) {
      S.ell([0.15 + s * 2.2, Y0 + 1.75, -s * 1.85], [0.1, 1.25, 1.6], '#2f6a4d', [0, 0, 0], PRIM.box);
      const p = S.p(0.15 + s * 2.27, Y0 + 1.75, -s * 1.85);
      g.add(this.h.put(this.h.sign('ELOY ALFARO', 1.4, 0.75, { bg: '#2f6a4d', fg: '#e9e2c8', sub: '1842 · 1912' }), p.x, p.y, p.z, S.fx * s, S.fz * s));
    }

    // ---------- el pueblo que sube por la cresta ----------
    const PEO = ['#3f4139', '#47493f', '#383a33', '#4b4c43'], LAUR = '#c9a23a';
    const top = (v) => (v <= EV ? yc(v) : EY + RY * Math.sqrt(Math.max(0, 1 - ((v - EV) / RV) ** 2)));
    // el bulto de cuerpos a lo largo de la cresta
    for (let v = -6.4, i = 0; v < 5.2; v += 0.8, i++) {
      const y = top(v), sc = 0.8 + 0.4 * Math.min(1, Math.max(0, (v + 6) / 9));
      S.ell([uM(v) + (i % 2 ? 0.3 : -0.3), y + 0.05, v], [1.9 * hT(y, v), 0.75 * sc, 1.0 * sc], PEO[i % 4], [0.3 * (i % 3), 0.4, 0.2], SPH1);
    }
    // montoneros: v, corrimiento en u, escala y gesto; trepan hacia v+, de perfil para el que mira de frente
    const FIG = [
      [-5.6, 0.35, 1.3, 'trepa'], [-4.8, -0.4, 1.35, 'trepa'], [-4.0, 0.45, 1.4, 'alcanza'], [-3.2, -0.35, 1.45, 'trepa'],
      [-2.4, 0.5, 1.5, 'alcanza'], [-1.6, -0.45, 1.55, 'trepa'], [-0.8, 0.5, 1.6, 'alcanza'], [0.0, -0.5, 1.6, 'trepa'],
      [0.8, 0.55, 1.65, 'alcanza'], [1.6, -0.5, 1.7, 'trepa'], [2.4, 0.6, 1.75, 'alcanza'], [3.1, -0.55, 1.75, 'mira'],
      [3.6, 0.75, 1.7, 'mira'], [5.0, 0.55, 1.8, 'puño'], [5.75, -0.2, 1.6, 'laurel'],
    ];
    FIG.forEach(([v, du, k, pose], i) => {
      const col = PEO[i % 4], col2 = PEO[(i + 2) % 4], y = top(v) - 0.2 * k, u = uM(v) + du;
      const lean = pose === 'mira' ? -0.1 : pose === 'puño' || pose === 'laurel' ? 0.2 : pose === 'alcanza' ? 0.55 : 0.8;
      const ax = [0, Math.cos(lean), Math.sin(lean)];
      const at = (c, d) => [c[0] + ax[0] * d, c[1] + ax[1] * d, c[2] + ax[2] * d];
      const hip = [u, y + 0.25 * k, v - 0.1 * k];
      S.ell(hip, [0.6 * k, 0.5 * k, 0.6 * k], col2, [0, 0, lean], SPH1);
      const tc = at(hip, 0.45 * k);
      S.ell(tc, [0.6 * k, 0.85 * k, 0.46 * k], col, [0, 0, lean], SPH1);
      const head = at(tc, 0.6 * k);
      const hb = pose === 'mira' ? [head[0], head[1], head[2] - 0.04 * k] : [head[0], head[1], head[2] + 0.06 * k];
      S.ell(hb, [0.32 * k, 0.38 * k, 0.34 * k], col, [0, 0, pose === 'mira' ? -0.4 : lean * 0.5], SPH1);
      for (const s of [-1, 1]) {
        const sh = at([tc[0] + s * 0.27 * k, tc[1], tc[2]], 0.27 * k);
        let el, ha;
        const up = (pose === 'puño' && s > 0) || (pose === 'laurel' && s < 0);
        if (up) { el = [sh[0] + s * 0.06 * k, sh[1] + 0.42 * k, sh[2] + 0.12 * k]; ha = [sh[0] + s * 0.08 * k, sh[1] + 0.84 * k, sh[2] + 0.22 * k]; }
        else if (pose === 'mira') { el = [sh[0] + s * 0.05 * k, sh[1] - 0.25 * k, sh[2] + 0.2 * k]; ha = [sh[0] + s * 0.02 * k, sh[1] - 0.02 * k, sh[2] + 0.42 * k]; }
        else if (pose === 'alcanza' && s > 0) { el = [sh[0], sh[1] + 0.14 * k, sh[2] + 0.34 * k]; ha = [sh[0], sh[1] + 0.36 * k, sh[2] + 0.64 * k]; }
        else { el = [sh[0], sh[1] - 0.12 * k, sh[2] + 0.32 * k]; ha = [sh[0], sh[1] - 0.36 * k, sh[2] + 0.52 * k]; }
        S.seg(sh, el, 0.09 * k, col, PRIM.cyl8);
        S.seg(el, ha, 0.08 * k, col, PRIM.cyl8);
        S.ell(el, [0.18 * k, 0.18 * k, 0.18 * k], col, [0, 0, 0], PRIM.ico);
        S.ell(ha, [0.19 * k, 0.21 * k, 0.17 * k], col2, [0, 0, 0], PRIM.ico);
        // la rama de laurel dorada, en alto
        if (up && pose === 'laurel') {
          const t0 = ha, t1 = [ha[0], ha[1] + 0.85 * k, ha[2] + 0.08 * k];
          S.seg(t0, t1, 0.025 * k, LAUR, PRIM.cyl6);
          for (let q = 1; q <= 5; q++) {
            const f = q / 5.5, c = [t0[0] + (t1[0] - t0[0]) * f, t0[1] + (t1[1] - t0[1]) * f, t0[2] + (t1[2] - t0[2]) * f];
            for (const w of [-1, 1]) S.ell([c[0], c[1] + 0.04 * k, c[2] + w * 0.08 * k], [0.05 * k, 0.07 * k, 0.15 * k], LAUR, [0, 0, w * 0.7], PRIM.ico);
          }
          S.ell([t1[0], t1[1] + 0.05 * k, t1[2]], [0.06 * k, 0.15 * k, 0.06 * k], LAUR, [0, 0, 0], PRIM.ico);
        }
      }
    });
    // el montículo de cuerpos donde se para Alfaro
    for (const [du, dy, dv, s] of [[0, 9.1, 4.3, 1.5], [0.6, 9.3, 3.7, 1.1], [-0.6, 9.25, 4.8, 1.1], [0.2, 9.5, 4.4, 1.0]]) {
      S.ell([uM(4.3) + du, dy, dv], [1.6 * s, 0.9 * s, 1.5 * s], PEO[Math.round(dy * 10) % 4], [dv, 0.2, 0.1], SPH1);
    }

    // ---------- Eloy Alfaro, en bronce verdoso ----------
    const BR = '#7a8343', BR2 = '#5b6331', BR3 = '#9a9f56', K = 1.8, ang = 0.32;
    const fu = S.d(Math.cos(ang), 0, Math.sin(ang)), wp = S.p(uM(4.3) + 0.15, 0, 4.25);
    const SA = new Sculpt(b, wp.x, wp.z, [fu.x, fu.z], 97);
    this.person(SA, [0, 9.75, 0], K, {
      col: BR, col2: BR2, coat: BR, stride: 0.08,
      arms: { l: [[0.06, 1.25, -0.47], [0.16, 1.1, -0.74]], r: [[0.05, 1.78, 0.36], [0.1, 2.12, 0.46]] },
      extra: (T, E) => {
        // faldones de la levita y su vuelo
        E([-0.01, 0.66, 0], [0.44, 0.5, 0.52], BR2);
        E([0.0, 1.47, 0], [0.33, 0.1, 0.5], BR2);
        // botones de la levita
        for (let q = 0; q < 6; q++) E([0.2, 0.95 + q * 0.09, 0.05], [0.05, 0.05, 0.05], BR3);
        // barba, bigote y frente despejada
        E([0.12, 1.63, 0], [0.13, 0.17, 0.17], BR3);
        E([0.19, 1.665, 0], [0.04, 0.035, 0.12], BR3);
        // mano izquierda abierta
        E([0.2, 1.06, -0.82], [0.05, 0.17, 0.13], BR2, [0, 0, -0.6]);
        // la espada en alto, con su guarda
        SA.seg(T(0.1, 2.15, 0.47), T(0.15, 3.05, 0.6), 0.016 * K, '#b5b083', PRIM.cyl6);
        SA.seg(T(0.1, 2.2, 0.38), T(0.1, 2.2, 0.56), 0.02 * K, BR3, PRIM.cyl6);
      },
    });
    S.b = gl; this.spots(S, gl, 7.4, 6, Y0 + 0.15);
    return this.pack(g, b, null, gl);
  }

  // ---------- Las Manos Entrelazadas (Hospitalidad Guayaquileña) ----------
  manos(P) {
    const g = this.group(P.x, P.z), b = new Builder(), gl = new Builder();
    const S = new Sculpt(b, P.x, P.z, P.face, 99);
    const C1 = '#d6d0c4', C2 = '#bdb6a8', AL = '#d5dbe0', AL2 = '#a5aeb6';
    // pedestal alto de concreto, que se angosta hacia arriba
    S.ell([0, 0.35, 0], [7.4, 0.7, 7.4], C2, [0, 0, 0], PRIM.box);
    S.ell([0, 0.95, 0], [6.2, 0.5, 6.2], C1, [0, 0, 0], PRIM.box);
    S.seg([0, 1.2, 0], [0, 8.8, 0], 2.3, C1, PRIM.cyl8, 1);
    S.ell([0, 9.05, 0], [5.4, 0.5, 5.4], C2, [0, 0, 0], PRIM.cyl8);
    const y0 = 9.3, s = 1.6, Q = (u, y, v) => [u * s, y0 + y * s, v * s];
    // antebrazos que suben en V y las dos palmas juntas
    for (const h of [-1, 1]) {
      const col = h < 0 ? AL : AL2;
      S.seg(Q(0, 0.1, h * 1.9), Q(0, 3.4, h * 0.62), 0.78 * s, col, PRIM.cyl12);
      S.ell(Q(0, 4.6, h * 0.5), [3.0 * s, 3.4 * s, 1.05 * s], col);
      // pulgares cruzados por delante
      S.chain([Q(1.25, 3.8, h * 0.7), Q(1.75, 4.6, h * 0.35), Q(1.85, 5.2, -h * 0.25)], 0.32 * s, 0.26 * s, col);
    }
    // dedos entrelazados: cada dedo pasa por encima y abraza el dorso de la otra mano
    const fing = (h, u, col) => S.chain([Q(u, 5.7, h * 0.5), Q(u, 6.55, h * 0.18), Q(u, 6.75, -h * 0.55), Q(u, 6.15, -h * 1.15), Q(u, 4.5, -h * 1.2)], 0.33 * s, 0.25 * s, col);
    [-1.05, -0.35, 0.35, 1.05].forEach((u) => fing(-1, u - 0.17, AL));
    [-1.05, -0.35, 0.35, 1.05].forEach((u) => fing(1, u + 0.18, AL2));
    S.b = gl; this.spots(S, gl, 3.2, 4, 1.25);
    this.plaque(g, S, 'HOSPITALIDAD GUAYAQUILEÑA', '', 3.12, 1.6, 4.6);
    return this.pack(g, b, null, gl);
  }

  // ---------- Terminal Terrestre Jaime Roldós Aguilera: pirámide cuadrangular truncada ----------
  terminal(fp) {
    const g = this.group(fp.x, fp.z), b = new Builder(), gl = new Builder();
    const y = 0, ux = Math.cos(fp.a), uz = Math.sin(fp.a);
    const cl = (u, v) => [fp.x + u * ux - v * uz, fp.z + u * uz + v * ux];
    const L = fp.L, W = fp.W, H = 25, run = 13, FL = 5;
    // tronco de pirámide por pisos: franja blanca de losa y paño de vidrio
    const slice = (bb, y0, y1, r0, r1, col) => frustum(bb, cl, y + y0, y + y1, L / 2 - r0, W / 2 - r0, L / 2 - r1, W / 2 - r1, col);
    for (let k = 0; k < FL; k++) {
      const a = (k / FL) * H, c = ((k + 1) / FL) * H, r = (h) => (h / H) * run;
      slice(b, a, a + 0.9, r(a), r(a + 0.9), '#eef0f0');
      slice(b, a + 0.9, c, r(a + 0.9), r(c), k % 2 ? '#3d6f8f' : '#467a99');
      // luz de los pisos por la noche, un poco afuera del vidrio
      slice(gl, a + 2.6, a + 2.9, r(a + 2.6) - 0.08, r(a + 2.9) - 0.08, '#ffe3b0');
    }
    // remate: losa plana con el tragaluz continuo a lo largo
    const tl = L / 2 - run, tw = W / 2 - run;
    frustum(b, cl, y + H, y + H + 0.8, tl + 0.4, tw + 0.4, tl + 0.4, tw + 0.4, '#e3e6e8', true);
    frustum(b, cl, y + H + 0.8, y + H + 3.2, tl - 3, 4.5, tl - 3, 1.2, '#9fc3d6', true);
    // entradas con marquesina en los dos lados largos
    for (const s of [-1, 1]) {
      const [x, z] = cl(0, s * (W / 2 + 2.5));
      b.addGeometry(PRIM.box, M(x, y + 5.2, z, 30, 0.5, 6, -fp.a), '#e9ecee');
      for (const u of [-13, -4.5, 4.5, 13]) { const [px, pz] = cl(u, s * (W / 2 + 5)); b.addGeometry(PRIM.cyl8, M(px, y + 2.6, pz, 0.5, 5.2, 0.5), '#9aa2a8'); }
      const [gx, gz] = cl(0, s * (W / 2 + 0.3));
      gl.addGeometry(PRIM.box, M(gx, y + 2.4, gz, 26, 4.2, 0.3, -fp.a), '#fff0d2');
      const [lx, lz] = cl(0, s * (W / 2 + 5.3));
      g.add(this.h.put(this.h.sign('TERMINAL TERRESTRE', 22, 3, { bg: '#16324f', sub: 'JAIME ROLDÓS AGUILERA' }), lx, y + 7.2, lz, -uz * s, ux * s));
    }
    // andenes techados y buses en un lado largo, como antes
    const COLS = ['#2f8f5b', '#c8423b', '#1f5fa8', '#f2b632', '#ffffff', '#6b3fa0', '#e86a1f'];
    const v0 = W / 2 + 10, a0 = fp.a;
    { const [rx, rz] = cl(0, v0); b.addGeometry(PRIM.box, M(rx, y + 5.25, rz, L, 0.5, 16, -a0), '#d5d8db'); }
    for (let k = 0; k <= 8; k++) { const [x, z] = cl(-L / 2 + (k / 8) * L, v0 - 7); b.addGeometry(PRIM.box, M(x, y + 2.5, z, 0.5, 5, 0.5), '#8d949a'); }
    const nb = Math.floor(L / 4.4);
    for (let k = 0; k < nb; k++) {
      if (k % 3 === 2) continue;
      const [x, z] = cl(-L / 2 + (k + 0.5) * (L / nb), v0 + 1);
      bus(b, x, z, a0 + Math.PI / 2, COLS[k % COLS.length], y);
    }
    g.add(this.north.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
}
