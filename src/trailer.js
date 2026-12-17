// Tráileres con contenedor (diseño propio, formas simplificadas, sin marcas): el cabezal con su
// cabina alta y el tanque de combustible, y la plataforma con un contenedor de 40 o de 20 pies que
// sigue al cabezal desde la quinta rueda, como el cuerpo trasero del bus articulado.
// Circulan mucho cerca del Puerto Marítimo, en la Av. 25 de Julio y en la Perimetral (traffic.js).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES } from './actors.js';
import { heightAt } from './terrain.js';
import { headMat, tailMat, beamMat } from './fx.js';

const LC = 6.4; // cabezal
const W = 2.5;
const CAB = ['#c0392b', '#f4f4f0', '#1f5fae', '#2c3e50', '#e67e22', '#27ae60', '#7f8c8d'];
// contenedores: colores parecidos a los de las navieras, sin nombres ni logos
export const BOX_COLORS = ['#b3392e', '#2f5f8f', '#e0a526', '#3f7d4f', '#8a8f94', '#d9d6cc', '#6b3f2a', '#1f7a8c', '#c7652a', '#4b4f8a'];
const KINDS = { trailer40: 12.2, trailer20: 6.1 };
const HITCH = LC / 2 - 1.4; // la quinta rueda queda sobre el eje de atrás del cabezal

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });

function beamGeo(L) {
  const g = new THREE.BufferGeometry();
  const x0 = L / 2 + 0.2, x1 = x0 + 24, hw = 7, y = 0.22;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
const wheel = (b, x, z) => b.addGeometry(PRIM.cyl8, M(x, 0.52, z, 1.04, 0.34, 1.04, 0, Math.PI / 2), '#1a1a1a');

function cabGeo(color) {
  const b = new Builder();
  // chasis y defensa
  b.addGeometry(PRIM.box, M(-0.4, 0.75, 0, LC - 0.6, 0.35, W - 0.5), '#2a2d31');
  b.addGeometry(PRIM.box, M(LC / 2 - 0.1, 0.55, 0, 0.3, 0.45, W), '#bfc4c8');
  // cabina alta, techo con deflector
  b.addGeometry(PRIM.box, M(LC / 2 - 1.35, 2.05, 0, 2.5, 2.3, W), color);
  b.addGeometry(PRIM.box, M(LC / 2 - 1.5, 3.45, 0, 2.1, 0.5, W - 0.3), color);
  b.addGeometry(PRIM.box, M(LC / 2 - 0.08, 2.3, 0, 0.1, 0.95, W - 0.3), '#1e2a35'); // parabrisas
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(LC / 2 - 0.9, 2.35, s * (W / 2 + 0.01), 1.1, 0.75, 0.04), '#1e2a35');
  b.addGeometry(PRIM.box, M(LC / 2 - 0.05, 1.25, 0, 0.1, 0.6, 1.3), '#9aa1a6'); // parrilla
  // escapes verticales detrás de la cabina y tanques de combustible
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.cyl8, M(LC / 2 - 2.75, 2.6, s * 1.0, 0.18, 2.6, 0.18), '#b9bec2');
    b.addGeometry(PRIM.cyl8, M(LC / 2 - 3.0, 0.75, s * (W / 2 - 0.25), 0.55, 1.1, 0.55, 0, 0, Math.PI / 2), '#cfd3d6');
  }
  // quinta rueda
  b.addGeometry(PRIM.cyl12, M(-HITCH + 0.0, 1.0, 0, 1.2, 0.12, 1.2), '#3a3d40');
  for (const x of [LC / 2 - 1.2, -LC / 2 + 1.5, -LC / 2 + 0.3]) for (const s of [-1, 1]) wheel(b, x, s * (W / 2 - 0.15));
  return b.build();
}
function trailerGeo(len, color) {
  const b = new Builder();
  const L = len + 0.4;
  // plataforma, vigas y patas de apoyo
  b.addGeometry(PRIM.box, M(0, 1.15, 0, L, 0.25, W - 0.1), '#33373b');
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(L / 2 - 2.2, 0.6, s * 0.8, 0.15, 0.9, 0.15), '#4a4e52');
  // el contenedor: cuerpo, nervaduras y puertas de atrás
  const y0 = 1.28, H = 2.59;
  b.addGeometry(PRIM.box, M(0, y0 + H / 2, 0, len, H, 2.44), color);
  const n = Math.round(len / 1.0);
  const rib = '#' + new THREE.Color(color).multiplyScalar(0.78).getHexString();
  for (let i = 1; i < n; i++) for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(-len / 2 + (i * len) / n, y0 + H / 2, s * 1.225, 0.08, H - 0.1, 0.03), rib);
  b.addGeometry(PRIM.box, M(-len / 2 - 0.02, y0 + H / 2, 0, 0.04, H - 0.15, 2.3), '#5b5f63');
  b.addGeometry(PRIM.box, M(0, y0 + H + 0.02, 0, len - 0.2, 0.04, 2.3), '#d2d4d0');
  // ejes de atrás (tres en el de 40, dos en el de 20)
  const axles = len > 9 ? [-len / 2 + 1.2, -len / 2 + 2.5, -len / 2 + 3.8] : [-len / 2 + 1.0, -len / 2 + 2.3];
  for (const x of axles) for (const s of [-1, 1]) wheel(b, x, s * (W / 2 - 0.15));
  return b.build();
}
function lights(L, x, y = 0.85) {
  const b = new Builder();
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x * (L / 2 + 0.06), y, s * (W / 2 - 0.3), 0.08, 0.2, 0.38), '#ffffff');
  return b.build();
}

const GEO = new Map();
function geo(key, build) { let g = GEO.get(key); if (!g) GEO.set(key, (g = build())); return g; }

export function makeTrailerMesh(type) {
  const len = KINDS[type] || 12.2;
  const cab = CAB[Math.floor(Math.random() * CAB.length)];
  const box = BOX_COLORS[Math.floor(Math.random() * BOX_COLORS.length)];
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo('cab' + cab, () => cabGeo(cab)), mat);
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
  // la plataforma con el contenedor: hija del grupo, se acomoda en cada cuadro (syncTrailer)
  const rear = new THREE.Group();
  const rb = new THREE.Mesh(geo('tr' + len + box, () => trailerGeo(len, box)), mat);
  rb.castShadow = true;
  rb.add(new THREE.Mesh(geo('tail' + len, () => lights(len + 0.4, -1, 0.95)), tailMat));
  const rsh = new THREE.Mesh(geo('shr' + len, () => new THREE.PlaneGeometry(len * 1.04, W * 1.1).rotateX(-Math.PI / 2)), shadowMat);
  rsh.position.y = 0.16;
  rear.add(rb, rsh);
  rear.position.set(-HITCH - (len / 2 - 1.2), 0, 0);
  g.add(rear);
  g.userData.rear = rear;
  return g;
}

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// la plataforma gira en la quinta rueda: su pivote está 1.2 m detrás de su frente
function syncTrailer(v) {
  const rear = v.mesh.userData.rear;
  if (!rear) return;
  const len = KINDS[v.type] || 12.2, TRAIL = len / 2 - 1.2;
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
}

for (const [type, len] of Object.entries(KINDS)) {
  CAR_TYPES[type] = {
    L: LC, W, H: 3.9, max: 22, acc: 4.5, grip: 7, turn: 1.1, mass: 6,
    make: makeTrailerMesh, onSync: syncTrailer, circles: [-1.6, 1.6], art: true, snd: { p: 0.6, rough: 0.7 },
    rearCircles: len > 9 ? [-4.6, -1.5, 1.6, 4.6] : [-1.6, 1.6], trailer: true,
  };
}

// ¿la calle va cerca del puerto, por la 25 de Julio o por la Perimetral? Ahí hay muchos tráileres
export function trailerShare(x, z, name = '') {
  if (/Perimetral|25 de Julio|Cacique Tomal|Puerto Mar|Portete/i.test(name)) return 0.3;
  // zona del puerto, Fertisa y las bodegas de contenedores (al oeste de la 25 de Julio, desde la Terminal 25 de Julio)
  if (x < -800 && x > -3600 && z > 5200 && z < 10600) return 0.35;
  return 0;
}
