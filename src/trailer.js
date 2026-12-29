// Tráileres y camiones de carga (diseño propio, formas simplificadas, sin marcas ni logos):
// - el cabezal, de cabina alta plana (cabover) o trompudo, con el capó largo adelante, los escapes y el tanque de
//   combustible;
// - la plataforma con un contenedor de 20 pies (trailer20) o el furgón cerrado de 13 m (trailerVan), que sigue al
//   cabezal desde la quinta rueda, como el cuerpo trasero del bus articulado;
// - el de 40 pies, con contenedor o sin él (trailer40), lleva el modelo en 3D de trailer3d.js; aquí está su armazón de
//   cajas, con las mismas medidas, para las pruebas sin navegador y mientras se baja;
// - el camión con cajón (camion): de una pieza, con el cajón metálico cerrado o de estacas con la lona encima.
// Circulan por la Perimetral, la vía a Daule y la 25 de Julio hacia los puertos (carga.js decide por dónde) y se
// ven estacionados en los patios de contenedores (rigInto los dibuja quietos, en la misma geometría del patio).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES } from './actors.js';
import { heightAt } from './terrain.js';
import { headMat, tailMat, beamMat } from './fx.js';
import { RIG3D, lodTrailer, fueraTrailer, visteTrailer, trailerEntero, trailerQuieto, trailerEspera } from './trailer3d.js';

const LC = 6.4; // cabezal
const W = 2.5;
const CAB = ['#c0392b', '#f4f4f0', '#1f5fae', '#2c3e50', '#e67e22', '#27ae60', '#7f8c8d', '#f2c230', '#8e1b1b', '#e8e8e2'];
// contenedores: colores parecidos a los de las navieras, sin nombres ni logos
export const BOX_COLORS = ['#b3392e', '#2f5f8f', '#e0a526', '#3f7d4f', '#8a8f94', '#d9d6cc', '#6b3f2a', '#1f7a8c', '#c7652a', '#4b4f8a'];
// furgones y cajones: casi todos blancos o de aluminio
const VAN_COLORS = ['#f2f2ee', '#f2f2ee', '#d8dcdf', '#c9ced2', '#e9e6dc', '#2f5f8f', '#8a2b2b'];
const KINDS = { trailer40: 12.2, trailer20: 6.1, trailerVan: 13.2 };
const HITCH = LC / 2 - 1.4; // la quinta rueda queda sobre el eje de atrás del cabezal
// el modelo en 3D: el rojo de la lámina sale más, y pocos colores (cada uno es una copia de los vértices)
const ROJO = '#bd2728', CAB3D = [ROJO, ROJO, ROJO, '#efeee8', '#efeee8', '#1f5fae', '#2b3138', '#dba51f', '#1f6b3e'];
const SIN = 0.2; // de cada cuántos de 40 pies, los que van sin contenedor

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });

// Las piezas se arman con un "kit" que pone cada caja en el Builder, sola (para el vehículo que anda) o con la
// posición y el giro de un tráiler estacionado en un patio (para la geometría fija del patio).
const _T = new THREE.Matrix4();
class Kit {
  constructor(b, Wm = null) { this.b = b; this.W = Wm; }
  m(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { const m = M(x, y, z, sx, sy, sz, ry, rx, rz); return this.W ? _T.multiplyMatrices(this.W, m) : m; }
  box(x, y, z, sx, sy, sz, col, ry = 0) { this.b.addGeometry(PRIM.box, this.m(x, y, z, sx, sy, sz, ry), col); }
  cyl(x, y, z, sx, sy, sz, col, ry = 0, rx = 0, rz = 0, prim = PRIM.cyl8) { this.b.addGeometry(prim, this.m(x, y, z, sx, sy, sz, ry, rx, rz), col); }
  wheel(x, z) { this.cyl(x, 0.52, z, 1.04, 0.34, 1.04, '#1a1a1a', 0, Math.PI / 2); }
}
const shade = (col, k) => '#' + new THREE.Color(col).multiplyScalar(k).getHexString();

function beamGeo(L) {
  const g = new THREE.BufferGeometry();
  const x0 = L / 2 + 0.2, x1 = x0 + 24, hw = 7, y = 0.22;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ---------- el cabezal ----------
function cabover(k, color) {
  // chasis y defensa
  k.box(-0.4, 0.75, 0, LC - 0.6, 0.35, W - 0.5, '#2a2d31');
  k.box(LC / 2 - 0.1, 0.55, 0, 0.3, 0.45, W, '#bfc4c8');
  // cabina alta, techo con deflector
  k.box(LC / 2 - 1.35, 2.05, 0, 2.5, 2.3, W, color);
  k.box(LC / 2 - 1.5, 3.45, 0, 2.1, 0.5, W - 0.3, color);
  k.box(LC / 2 - 0.08, 2.3, 0, 0.1, 0.95, W - 0.3, '#1e2a35'); // parabrisas
  for (const s of [-1, 1]) k.box(LC / 2 - 0.9, 2.35, s * (W / 2 + 0.01), 1.1, 0.75, 0.04, '#1e2a35');
  k.box(LC / 2 - 0.05, 1.25, 0, 0.1, 0.6, 1.3, '#9aa1a6'); // parrilla
  // escapes verticales detrás de la cabina y tanques de combustible
  for (const s of [-1, 1]) {
    k.cyl(LC / 2 - 2.75, 2.6, s * 1.0, 0.18, 2.6, 0.18, '#b9bec2');
    k.cyl(LC / 2 - 3.0, 0.75, s * (W / 2 - 0.25), 0.55, 1.1, 0.55, '#cfd3d6', 0, 0, Math.PI / 2);
  }
  fifthAndWheels(k);
}
// el trompudo: el motor va adelante, bajo un capó largo; la cabina queda detrás del eje delantero
function hood(k, color) {
  const F = LC / 2;
  k.box(-0.4, 0.75, 0, LC - 0.6, 0.35, W - 0.6, '#2a2d31');
  k.box(F - 0.1, 0.6, 0, 0.32, 0.5, W, '#c9ced2'); // defensa cromada
  // capó: un poco más angosto que la cabina, con la parrilla alta y los guardafangos
  k.box(F - 1.05, 1.62, 0, 1.9, 1.15, W - 0.55, color);
  k.box(F - 1.0, 2.25, 0, 1.75, 0.14, W - 0.75, shade(color, 0.92));
  k.box(F - 0.13, 1.55, 0, 0.1, 1.05, 1.25, '#b9bec2'); // parrilla
  for (let i = 0; i < 4; i++) k.box(F - 0.08, 1.15 + i * 0.26, 0, 0.04, 0.05, 1.15, '#7d858b');
  for (const s of [-1, 1]) {
    k.box(F - 1.1, 1.2, s * (W / 2 - 0.12), 1.7, 0.35, 0.3, shade(color, 0.85)); // guardafangos
    k.cyl(F - 1.25, 2.55, s * (W / 2 - 0.35), 0.12, 0.55, 0.12, '#b9bec2'); // filtros de aire
    k.box(F - 0.2, 2.05, s * 0.85, 0.06, 0.18, 0.32, '#f4f1d0'); // faros (bloque)
  }
  // la cabina: alta, con parabrisas partido y el dormitorio detrás
  k.box(0.55, 2.2, 0, 1.75, 2.4, W, color);
  k.box(-0.15, 3.55, 0, 0.8, 0.55, W - 0.25, color); // deflector sobre el dormitorio
  k.box(1.43, 2.65, 0, 0.06, 0.85, W - 0.35, '#1e2a35');
  k.box(1.46, 2.65, 0, 0.03, 0.85, 0.06, color); // la división del parabrisas
  for (const s of [-1, 1]) {
    k.box(0.75, 2.75, s * (W / 2 + 0.01), 0.9, 0.7, 0.04, '#1e2a35');
    k.box(1.55, 2.6, s * (W / 2 + 0.25), 0.08, 0.55, 0.18, '#2a2d31'); // espejos
    // escapes a los lados de la cabina y tanques bajo la puerta
    k.cyl(-0.25, 2.7, s * (W / 2 - 0.15), 0.2, 3.0, 0.2, '#c9ced2');
    k.cyl(0.4, 0.75, s * (W / 2 - 0.25), 0.6, 1.25, 0.6, '#d6dadd', 0, 0, Math.PI / 2);
    k.box(0.55, 1.0, s * (W / 2 + 0.02), 0.9, 0.08, 0.3, '#3a3d40'); // estribo
  }
  fifthAndWheels(k);
}
function fifthAndWheels(k) {
  k.cyl(-HITCH, 1.0, 0, 1.2, 0.12, 1.2, '#3a3d40', 0, 0, 0, PRIM.cyl12);
  for (const x of [LC / 2 - 1.2, -LC / 2 + 1.5, -LC / 2 + 0.3]) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.15));
  for (const s of [-1, 1]) k.box(-LC / 2 + 0.9, 1.15, s * (W / 2 - 0.1), 2.2, 0.08, 0.5, '#2a2d31'); // loderas
}

// ---------- lo que arrastra ----------
function containerTrailer(k, len, color) {
  const L = len + 0.4;
  // plataforma, vigas y patas de apoyo
  k.box(0, 1.15, 0, L, 0.25, W - 0.1, '#33373b');
  for (const s of [-1, 1]) k.box(L / 2 - 2.2, 0.6, s * 0.8, 0.15, 0.9, 0.15, '#4a4e52');
  // el contenedor: cuerpo, nervaduras y puertas de atrás
  const y0 = 1.28, H = 2.59;
  k.box(0, y0 + H / 2, 0, len, H, 2.44, color);
  const n = Math.round(len / 1.0);
  const rib = shade(color, 0.78);
  for (let i = 1; i < n; i++) for (const s of [-1, 1]) k.box(-len / 2 + (i * len) / n, y0 + H / 2, s * 1.225, 0.08, H - 0.1, 0.03, rib);
  k.box(-len / 2 - 0.02, y0 + H / 2, 0, 0.04, H - 0.15, 2.3, '#5b5f63');
  k.box(0, y0 + H + 0.02, 0, len - 0.2, 0.04, 2.3, '#d2d4d0');
  // ejes de atrás (tres en el de 40, dos en el de 20)
  const axles = len > 9 ? [-len / 2 + 1.2, -len / 2 + 2.5, -len / 2 + 3.8] : [-len / 2 + 1.0, -len / 2 + 2.3];
  for (const x of axles) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.15));
}
// el furgón: caja de aluminio alta, con los postes, la franja de abajo, el faldón lateral y las puertas de atrás
function vanTrailer(k, len, color) {
  const y0 = 1.25, H = 2.85, Wb = W - 0.04;
  k.box(0, y0 - 0.12, 0, len, 0.22, W - 0.2, '#2f3337');
  k.box(0, y0 + H / 2, 0, len, H, Wb, color);
  const post = shade(color, 0.86);
  for (let x = -len / 2 + 0.6; x < len / 2 - 0.3; x += 1.2) for (const s of [-1, 1]) k.box(x, y0 + H / 2, s * (Wb / 2 + 0.01), 0.06, H - 0.1, 0.02, post);
  for (const s of [-1, 1]) {
    k.box(0, y0 + 0.12, s * (Wb / 2 + 0.02), len, 0.18, 0.02, '#9aa1a6'); // franja de abajo
    k.box(0.6, 0.72, s * (W / 2 - 0.12), len - 6.5, 0.5, 0.04, '#d6d9dc'); // faldón aerodinámico
  }
  k.box(0, y0 + H + 0.03, 0, len - 0.1, 0.06, Wb - 0.1, '#e2e4e2');
  k.box(-len / 2 - 0.03, y0 + H / 2, 0, 0.05, H - 0.1, Wb - 0.1, shade(color, 0.92)); // puertas
  k.box(-len / 2 - 0.06, y0 + H / 2, 0, 0.03, H - 0.3, 0.05, '#5b5f63');
  for (const s of [-1, 1]) k.box(-len / 2 - 0.07, y0 + H / 2, s * 0.35, 0.03, H - 0.4, 0.04, '#7d858b');
  k.box(-len / 2 + 0.1, 0.65, 0, 0.12, 0.25, W - 0.2, '#c0392b'); // parachoques trasero
  for (const s of [-1, 1]) k.box(len / 2 - 2.2, 0.6, s * 0.8, 0.15, 0.9, 0.15, '#4a4e52');
  for (const x of [-len / 2 + 1.3, -len / 2 + 2.6, -len / 2 + 3.9]) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.15));
}
// la plataforma vacía (portacontenedor), sin carga
function flatTrailer(k, len) {
  k.box(0, 1.15, 0, len + 0.4, 0.25, W - 0.1, '#33373b');
  for (const s of [-1, 1]) k.box(0, 1.33, s * (W / 2 - 0.2), len + 0.4, 0.12, 0.12, '#3a3d40');
  for (const xx of [-len / 2 + 1.2, -len / 2 + 2.5, -len / 2 + 3.8]) for (const s of [-1, 1]) k.wheel(xx, s * (W / 2 - 0.15));
}
function rearGeoOf(k, type, len, color) { if (type === 'trailerVan') vanTrailer(k, len, color); else containerTrailer(k, len, color); }

function lights(L, x, y = 0.85) {
  const b = new Builder();
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x * (L / 2 + 0.06), y, s * (W / 2 - 0.3), 0.08, 0.2, 0.38), '#ffffff');
  return b.build();
}

const GEO = new Map();
function geo(key, build) { let g = GEO.get(key); if (!g) GEO.set(key, (g = build())); return g; }
const built = (fn) => { const b = new Builder(); fn(new Kit(b)); return b.build(); };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const CABS = { cabover, hood };

export function makeTrailerMesh(type, fx) {
  // fx: la pinta fija de un tráiler parqueado (parked.js): { style, cab, kind, box, len }
  const f = fx && fx.style ? fx : null;
  const len = f ? f.len : KINDS[type] || 12.2;
  const style = f ? f.style : Math.random() < 0.45 ? 'hood' : 'cabover';
  const cab = f ? f.cab : pick(CAB);
  const box = f ? f.box : type === 'trailerVan' ? pick(VAN_COLORS) : pick(BOX_COLORS);
  if (f) type = f.kind;
  if (type === 'trailer40') return makeRig3D({ cab: pick(CAB3D), box: Math.random() < SIN ? null : box });
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo(style + cab, () => built((k) => CABS[style](k, cab))), mat);
  body.castShadow = true;
  body.add(new THREE.Mesh(geo('head', () => lights(LC, 1, 0.75)), headMat));
  const beam = new THREE.Mesh(geo('beam', () => beamGeo(LC)), beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  body.add(beam);
  const sh = new THREE.Mesh(geo('shc', () => new THREE.PlaneGeometry(LC * 1.04, W * 1.1).rotateX(-Math.PI / 2)), shadowMat);
  sh.position.y = 0.16;
  g.add(body, sh);
  g.userData.body = body;
  g.userData.beam = beam;
  // la plataforma con el contenedor o el furgón: hija del grupo, se acomoda en cada cuadro (syncTrailer)
  const rear = new THREE.Group();
  const rb = new THREE.Mesh(geo(type + box, () => built((k) => rearGeoOf(k, type, len, box))), mat);
  rb.castShadow = true;
  rb.add(new THREE.Mesh(geo('tail' + len, () => lights(len + 0.4, -1, 0.95)), tailMat));
  const rsh = new THREE.Mesh(geo('shr' + len, () => new THREE.PlaneGeometry(len * 1.04, W * 1.1).rotateX(-Math.PI / 2)), shadowMat);
  rsh.position.y = 0.16;
  rear.add(rb, rsh);
  rear.userData.body = rb;
  rear.position.set(-HITCH - (len / 2 - 1.2), 0, 0);
  g.add(rear);
  g.userData.rear = rear;
  return g;
}

// ---------- el de 40 pies, con el modelo en 3D (trailer3d.js) ----------
const K3 = RIG3D.L / LC;
const caja3D = (cab) => geo('hood3' + cab, () => built((k) => hood(k, cab)).scale(K3, 1, 1));
const atras3D = (box) => geo('atras3' + box, () => built((k) => (box ? containerTrailer(k, 12.2, box) : flatTrailer(k, 12.2))));
const sombra = (key, L) => { const s = new THREE.Mesh(geo(key, () => new THREE.PlaneGeometry(L * 1.02, W * 1.1).rotateX(-Math.PI / 2)), shadowMat); s.position.y = 0.16; return s; };
// pinta: { cab: color del cabezal, box: color del contenedor o null sin contenedor }
function makeRig3D(pinta) {
  const g = new THREE.Group(), rear = new THREE.Group();
  const body = new THREE.Mesh(caja3D(pinta.cab), mat), cola = new THREE.Mesh(atras3D(pinta.box), mat);
  body.castShadow = cola.castShadow = true;
  body.add(new THREE.Mesh(geo('head3', () => lights(RIG3D.L, 1, 0.75)), headMat));
  cola.add(new THREE.Mesh(geo('tail3', () => lights(12.6, -1, 0.95)), tailMat));
  const beam = new THREE.Mesh(geo('beam3', () => beamGeo(RIG3D.L)), beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  body.add(beam);
  g.add(body, sombra('sh3', RIG3D.L));
  rear.add(cola, sombra('shr3', RIG3D.LEN));
  rear.userData.body = cola;
  rear.position.set(-RIG3D.HITCH - RIG3D.TRAIL, 0, 0);
  g.add(rear);
  Object.assign(g.userData, { body, beam, rear, pinta });
  visteTrailer(g, 2); // si el modelo ya se bajó, sale con él; lodTrailer decide si va entero
  return g;
}

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// la plataforma gira en la quinta rueda: su pivote está 1.2 m detrás de su frente
function syncTrailer(v) {
  const rear = v.mesh.userData.rear;
  if (!rear) return;
  const len = v.t.len || KINDS[v.type] || 12.2, TRAIL = v.t.trail || len / 2 - 1.2, HITCH = v.t.hitch || LC / 2 - 1.4;
  const h = v.heading, fx = Math.cos(h), fz = Math.sin(h);
  const hx = v.pos.x - fx * HITCH, hz = v.pos.z - fz * HITCH;
  let r = v.rear;
  if (!r || Math.hypot(r.x - hx, r.z - hz) > TRAIL * 3) r = v.rear = { x: hx - fx * TRAIL, z: hz - fz * TRAIL, h };
  const dx = r.x - hx, dz = r.z - hz, l = Math.hypot(dx, dz) || 1;
  r.x = hx + (dx / l) * TRAIL; r.z = hz + (dz / l) * TRAIL;
  // no dobla más de unos 75° (después la cabina chocaría con el contenedor)
  let rel = angDiff(h, Math.atan2(hz - r.z, hx - r.x));
  if (Math.abs(rel) > 1.3) {
    rel = Math.sign(rel) * 1.3;
    const a = h + rel;
    r.x = hx - Math.cos(a) * TRAIL; r.z = hz - Math.sin(a) * TRAIL;
  }
  r.h = h + rel;
  // a coordenadas del grupo (que está girado -h alrededor de y)
  const wx = r.x - v.pos.x, wz = r.z - v.pos.z;
  const lx = wx * fx + wz * fz, lz = -wx * fz + wz * fx;
  const dy = Math.abs(v.lift || 0) > 0.5 ? 0 : heightAt(r.x, r.z) - heightAt(v.pos.x, v.pos.z);
  rear.position.set(lx, dy, lz);
  rear.rotation.y = -rel;
  const cola = rear.userData.body, body = v.mesh.userData.body;
  if (v.t.trail && cola) {
    // en una pendiente el chasis se inclina: el perno sigue apoyado en la quinta rueda
    const yh = -Math.sin(body.rotation.z) * HITCH;
    cola.rotation.z = Math.max(-0.2, Math.min(0.2, Math.atan2(yh - dy, TRAIL)));
    if (cola.userData.wheels) for (const w of cola.userData.wheels) w.rotation.z = body.userData.spin || 0;
  }
}

for (const [type, len] of Object.entries(KINDS)) {
  CAR_TYPES[type] = {
    L: LC, W, H: type === 'trailerVan' ? 4.1 : 3.9, max: 22, acc: 4.5, grip: 7, turn: 1.1, mass: 6,
    make: makeTrailerMesh, onSync: syncTrailer, circles: [-1.6, 1.6], art: true, snd: { p: 0.6, rough: 0.7 },
    rearCircles: len > 9 ? [-4.6, -1.5, 1.6, 4.6] : [-1.6, 1.6], trailer: true, cargo: true,
  };
}
// el de 40 pies: las medidas y el modelo en 3D
const RIG = {
  L: RIG3D.L, H: RIG3D.H, len: RIG3D.LEN, hitch: RIG3D.HITCH, trail: RIG3D.TRAIL, circles: [-2.7, -0.9, 0.9, 2.7], rearCircles: [-4.9, -1.6, 1.6, 4.9],
  lod: lodTrailer, suelta: fueraTrailer,
};
Object.assign(CAR_TYPES.trailer40, RIG);

// ---------- el camión con cajón (de una pieza) ----------
const LT = 9.4;
function camion(k, cabCol, kind, boxCol) {
  const F = LT / 2;
  k.box(-0.3, 0.72, 0, LT - 0.8, 0.32, W - 0.7, '#2a2d31'); // chasis
  k.box(F - 0.1, 0.55, 0, 0.28, 0.42, W - 0.05, '#bfc4c8');
  // cabina plana, más baja que la del cabezal
  k.box(F - 1.05, 1.95, 0, 1.9, 2.05, W - 0.1, cabCol);
  k.box(F - 0.07, 2.2, 0, 0.08, 0.85, W - 0.4, '#1e2a35');
  for (const s of [-1, 1]) {
    k.box(F - 0.65, 2.25, s * (W / 2 - 0.04), 0.9, 0.7, 0.04, '#1e2a35');
    k.box(F + 0.05, 2.25, s * (W / 2 + 0.2), 0.07, 0.5, 0.16, '#2a2d31');
    k.box(F - 0.6, 1.0, s * (W / 2 - 0.02), 0.6, 0.08, 0.28, '#3a3d40'); // estribo
    k.cyl(F - 2.4, 0.75, s * (W / 2 - 0.3), 0.5, 0.9, 0.5, '#cfd3d6', 0, 0, Math.PI / 2); // tanque
  }
  k.box(F - 0.04, 1.2, 0, 0.08, 0.45, 1.2, '#9aa1a6');
  // el cajón: de F - 2.2 hacia atrás
  const bl = LT - 2.25, bx = F - 2.2 - bl / 2, y0 = 1.05;
  if (kind === 'box') {
    const H = 2.55;
    k.box(bx, y0 + H / 2, 0, bl, H, W - 0.02, boxCol);
    const post = shade(boxCol, 0.84);
    for (let x = bx - bl / 2 + 0.5; x < bx + bl / 2 - 0.2; x += 1.1) for (const s of [-1, 1]) k.box(x, y0 + H / 2, s * (W / 2), 0.06, H - 0.1, 0.02, post);
    k.box(bx, y0 + H + 0.03, 0, bl - 0.1, 0.06, W - 0.1, '#e2e4e2');
    k.box(bx - bl / 2 - 0.03, y0 + H / 2, 0, 0.05, H - 0.1, W - 0.12, shade(boxCol, 0.9));
    k.box(bx - bl / 2 - 0.06, y0 + H / 2, 0, 0.03, H - 0.3, 0.05, '#5b5f63');
  } else {
    // estacas de madera y la lona amarrada encima
    const H = 1.9, wood = '#9a6b3f';
    k.box(bx, y0 + 0.05, 0, bl, 0.14, W - 0.02, '#6e4b2c');
    for (let x = bx - bl / 2 + 0.1; x <= bx + bl / 2 - 0.05; x += 0.62) for (const s of [-1, 1]) k.box(x, y0 + H / 2, s * (W / 2 - 0.04), 0.1, H, 0.08, wood);
    for (const s of [-1, 1]) for (const y of [0.55, 1.2, 1.8]) k.box(bx, y0 + y, s * (W / 2 - 0.03), bl, 0.12, 0.05, wood);
    for (const y of [0.55, 1.2, 1.8]) { k.box(bx - bl / 2, y0 + y, 0, 0.05, 0.12, W - 0.1, wood); k.box(bx + bl / 2, y0 + y, 0, 0.05, 0.12, W - 0.1, wood); }
    k.box(bx, y0 + H + 0.25, 0, bl + 0.1, 0.5, W + 0.04, boxCol); // la lona, un poco abultada
    k.box(bx, y0 + H + 0.52, 0, bl - 0.6, 0.12, W - 0.6, shade(boxCol, 0.9));
    for (let x = bx - bl / 2 + 0.8; x < bx + bl / 2; x += 1.6) k.box(x, y0 + H + 0.25, 0, 0.04, 0.54, W + 0.08, '#3a3328'); // sogas
  }
  k.box(-F + 0.15, 0.62, 0, 0.12, 0.22, W - 0.3, '#c0392b');
  for (const x of [F - 1.15, -F + 1.6, -F + 2.8]) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.15));
}
const LONAS = ['#2f5f8f', '#3f7d4f', '#7f8c8d', '#c7652a', '#1f2a36', '#8a2b2b'];
// los camiones parqueados (parked.js) tienen su pinta fija, para que el de lejos y el de cerca sean el mismo
const PARKED_CAMION = [['#f4f4f0', 'box', '#f2f2ee'], ['#1f5fae', 'box', '#d8dcdf'], ['#c0392b', 'stake', '#2f5f8f'],
  ['#e8e8e2', 'box', '#8a2b2b'], ['#2c3e50', 'stake', '#3f7d4f'], ['#f2c230', 'box', '#e9e6dc']];
const camionGeo = (cab, kind, col) => geo('camion' + cab + kind + col, () => built((k) => camion(k, cab, kind, col)));
export function makeCamionMesh(f) {
  const fixed = Array.isArray(f) ? f : null; // actors.js la llama con (tipo, rnd)
  const cab = fixed ? fixed[0] : pick(CAB), kind = fixed ? fixed[1] : Math.random() < 0.6 ? 'box' : 'stake';
  const col = fixed ? fixed[2] : kind === 'box' ? pick(VAN_COLORS) : pick(LONAS);
  const g = new THREE.Group();
  const body = new THREE.Mesh(camionGeo(cab, kind, col), mat);
  body.castShadow = true;
  body.add(new THREE.Mesh(geo('headT', () => lights(LT, 1, 0.72)), headMat));
  body.add(new THREE.Mesh(geo('tailT', () => lights(LT, -1, 0.85)), tailMat));
  const beam = new THREE.Mesh(geo('beamT', () => beamGeo(LT)), beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  body.add(beam);
  const sh = new THREE.Mesh(geo('shT', () => new THREE.PlaneGeometry(LT * 1.04, W * 1.1).rotateX(-Math.PI / 2)), shadowMat);
  sh.position.y = 0.16;
  g.add(body, sh);
  g.userData.body = body;
  g.userData.beam = beam;
  return g;
}
CAR_TYPES.camion = {
  L: LT, W, H: 3.7, max: 25, acc: 5.5, grip: 7.5, turn: 1.35, mass: 4,
  make: makeCamionMesh, circles: [-3.3, -1.1, 1.1, 3.3], big: true, cargo: true, snd: { p: 0.65, rough: 0.6 },
};
for (const [i, f] of PARKED_CAMION.entries()) {
  CAR_TYPES['camion_p' + i] = { ...CAR_TYPES.camion, make: () => makeCamionMesh(f), parkGeo: () => [camionGeo(...f), mat], paint: f[0] };
}

// ---------- los tráileres parqueados en los patios y en la fila de la entrada del puerto (parked.js) ----------
// Cada uno con su pinta fija (cabezal, color y carga), para que el de lejos y el de cerca sean el mismo. Se toman y se
// manejan como los que andan por la Perimetral. group: la clase de puesto que llenan (rig_box, rig_box20, rig_van, rig_flat).
const PARKED_RIG = [
  ['3d', ROJO, 'box', '#9ea1a1'], ['3d', '#efeee8', 'box', '#b3392e'], ['3d', '#1f5fae', 'box', '#e0a526'],
  ['3d', '#2b3138', 'box', '#3f7d4f'], ['3d', ROJO, 'box', '#2f5f8f'], ['3d', '#efeee8', 'box', '#1f7a8c'],
  ['hood', '#f2c230', 'box20', '#c7652a'], ['cabover', '#7f8c8d', 'box20', '#4b4f8a'],
  ['hood', '#e8e8e2', 'van', '#f2f2ee'], ['cabover', '#8e1b1b', 'van', '#d8dcdf'],
  ['3d', ROJO, 'flat', null], ['3d', '#1f5fae', 'flat', null],
];
const RIG_KIND = { box20: ['trailer20', 6.1], van: ['trailerVan', 13.2] };
function rig3D(i, cab, load, box) {
  const pinta = { cab, box }, hace = () => makeRig3D(pinta), at = -RIG3D.HITCH - RIG3D.TRAIL; // at: el centro del chasis
  // el de cajas, entero y recto, cuando el modelo no se puede bajar
  const cajas = () => [geo('rigP' + i, () => built((k) => {
    k.W = new THREE.Matrix4().makeScale(K3, 1, 1); hood(k, cab);
    k.W = new THREE.Matrix4().makeTranslation(at, 0, 0); if (box) containerTrailer(k, 12.2, box); else flatTrailer(k, 12.2);
  })), mat];
  const a = RIG3D.L / 2, b = at - RIG3D.LEN / 2;
  CAR_TYPES['rig_p' + i] = {
    ...CAR_TYPES.trailer40, group: 'rig_' + load, paint: cab, big: true, pl: a - b, po: (a + b) / 2, make: hace,
    parkGeo: () => (trailerEspera() ? undefined : trailerQuieto(pinta) || cajas()), espera: trailerEspera, completo: () => trailerEntero(hace),
  };
}
for (const [i, [style, cab, load, box]] of PARKED_RIG.entries()) {
  if (style === '3d') { rig3D(i, cab, load, box); continue; }
  const [kind, len] = RIG_KIND[load], fx = { style, cab, kind, box, len };
  const base = CAR_TYPES[kind];
  // la planta completa, recta: el cabezal y la plataforma detrás (para el dibujo de lejos)
  const parkGeo = () => [geo('rigP' + i, () => built((k) => {
    CABS[style](k, cab);
    const kr = new Kit(k.b, new THREE.Matrix4().makeTranslation(-HITCH - (len / 2 - 1.2), 0, 0));
    rearGeoOf(kr, kind, len, box);
  })), mat];
  CAR_TYPES['rig_p' + i] = {
    ...base, len, group: 'rig_' + load, paint: cab, big: true,
    rearCircles: len > 9 ? [-4.6, -1.5, 1.6, 4.6] : [-1.6, 1.6],
    pl: LC / 2 + HITCH + len - 1.2, po: (LC / 2 - (HITCH + len - 1.2)) / 2,
    make: () => makeTrailerMesh(kind, fx), parkGeo,
  };
}

// ---------- estacionados (para los patios y la fila de la entrada del puerto) ----------
// Un tráiler quieto en la geometría fija de un patio: en (x, z), mirando hacia a (ángulo en el plano x, z como el
// heading de los vehículos). load: 'box' contenedor de 40, 'box20', 'van' furgón, null sin carga (la plataforma sola).
const _W = new THREE.Matrix4(), _Rm = new THREE.Matrix4(), _Tm = new THREE.Matrix4();
export function rigInto(b, x, z, a, R = Math.random, load = 'box', y = 0) {
  const pk = (arr) => arr[Math.floor(R() * arr.length)];
  _W.makeTranslation(x, y, z).multiply(_Rm.makeRotationY(-a));
  (R() < 0.45 ? hood : cabover)(new Kit(b, _W.clone()), pk(CAB));
  const len = load === 'van' ? 13.2 : load === 'box20' ? 6.1 : 12.2;
  // la plataforma, recta detrás del cabezal
  _W.multiply(_Tm.makeTranslation(-HITCH - (len / 2 - 1.2), 0, 0));
  const kr = new Kit(b, _W.clone());
  if (load === 'van') vanTrailer(kr, len, pk(VAN_COLORS));
  else if (load) containerTrailer(kr, len, pk(BOX_COLORS));
  else {
    // plataforma vacía (portacontenedor)
    kr.box(0, 1.15, 0, len + 0.4, 0.25, W - 0.1, '#33373b');
    for (const s of [-1, 1]) kr.box(0, 1.33, s * (W / 2 - 0.2), len + 0.4, 0.12, 0.12, '#3a3d40');
    for (const xx of [-len / 2 + 1.2, -len / 2 + 2.5, -len / 2 + 3.8]) for (const s of [-1, 1]) kr.wheel(xx, s * (W / 2 - 0.15));
  }
}
// la planta de un tráiler de 40 quieto (para hacerlo sólido): [adelante, atrás] desde (x, z) a lo largo de a
export const RIG_SPAN = [RIG3D.L / 2, RIG3D.HITCH + RIG3D.TRAIL + RIG3D.LEN / 2];

// ¿la calle va cerca del puerto, por la 25 de Julio o por la Perimetral? Ahí hay muchos tráileres
// (lo que se usaba antes de carga.js; queda para los datos sin las rutas de la carga)
export function trailerShare(x, z, name = '') {
  if (/Perimetral|25 de Julio|Cacique Tomal|Puerto Mar|Portete/i.test(name)) return 0.3;
  // zona del puerto, Fertisa y las bodegas de contenedores (al oeste de la 25 de Julio, desde la Terminal 25 de Julio)
  if (x < -800 && x > -3600 && z > 5200 && z < 10600) return 0.35;
  return 0;
}
