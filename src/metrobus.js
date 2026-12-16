// Bus articulado de la Metrovía (diseño propio, formas simplificadas): cuerpo delantero largo,
// fuelle y cuerpo trasero que sigue al delantero como un remolque. Blanco con las franjas verde
// azulado y verde de las estaciones (metrovia.js), puertas a los dos lados y letrero de ruta.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES } from './actors.js';
import { heightAt } from './terrain.js';
import { headMat, tailMat, beamMat } from './fx.js';

export const LF = 11.6; // cuerpo delantero
export const LR = 6.8; // cuerpo trasero
const W = 2.6, H = 3.2;
const GAP = 0.55; // del borde de cada cuerpo al centro del fuelle
const COL = { body: '#f2f4f3', band: '#1f7a8c', stripe: '#7fbf3f', glass: '#22313f', roof: '#d6dbde', door: '#3d4b55', bumper: '#2b3138', sign: '#ffb627' };

const matBus = new THREE.MeshLambertMaterial({ vertexColors: true });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });

// una sola vez: la geometría se comparte entre todos los buses
let GEO = null;
function geos() {
  if (GEO) return GEO;
  const unit = (L, front) => {
    const b = new Builder();
    // caja con la franja baja y la línea verde
    b.addGeometry(PRIM.box, M(0, 0.45 + (H - 0.45) / 2, 0, L, H - 0.45, W), COL.body);
    b.addGeometry(PRIM.box, M(0, 0.62, 0, L + 0.02, 0.36, W + 0.02), COL.band);
    b.addGeometry(PRIM.box, M(0, 1.02, 0, L + 0.02, 0.12, W + 0.02), COL.stripe);
    // ventanas corridas
    b.addGeometry(PRIM.box, M(front ? -0.3 : 0, 2.05, 0, L - (front ? 1.6 : 0.8), 0.95, W + 0.03), COL.glass);
    // techo y aire acondicionado
    b.addGeometry(PRIM.box, M(0, H + 0.02, 0, L - 0.3, 0.06, W - 0.2), COL.roof);
    b.addGeometry(PRIM.box, M(front ? 1.2 : 0, H + 0.2, 0, 2.6, 0.32, 1.5), COL.roof);
    // puertas a los dos lados (las estaciones pueden quedar a la izquierda o a la derecha)
    const doors = front ? [L / 2 - 1.6, -0.6, -L / 2 + 1.4] : [0.6];
    for (const u of doors) for (const s of [-1, 1]) {
      b.addGeometry(PRIM.box, M(u, 1.45, s * (W / 2 + 0.015), 1.25, 2.1, 0.03), COL.door);
      b.addGeometry(PRIM.box, M(u, 1.75, s * (W / 2 + 0.03), 1.05, 1.15, 0.02), COL.glass);
    }
    if (front) {
      // parabrisas, letrero de ruta y parachoques
      b.addGeometry(PRIM.box, M(L / 2 - 0.03, 1.85, 0, 0.1, 1.45, W - 0.25), COL.glass);
      b.addGeometry(PRIM.box, M(L / 2 + 0.01, 2.85, 0, 0.06, 0.28, W - 0.6), COL.sign);
      b.addGeometry(PRIM.box, M(L / 2 + 0.05, 0.42, 0, 0.14, 0.34, W), COL.bumper);
    } else {
      b.addGeometry(PRIM.box, M(-L / 2 - 0.03, 2.05, 0, 0.08, 0.8, W - 0.5), COL.glass);
      b.addGeometry(PRIM.box, M(-L / 2 - 0.05, 0.42, 0, 0.14, 0.34, W), COL.bumper);
    }
    // ruedas
    const wx = front ? [L / 2 - 2.1, -L / 2 + 1.9] : [-L / 2 + 2.2];
    for (const x of wx) for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x, 0.45, s * (W / 2 - 0.1), 0.9, 0.32, 0.9, 0, Math.PI / 2), '#1a1a1a');
    // fuelle (va con el cuerpo trasero)
    if (!front) b.addGeometry(PRIM.box, M(L / 2 + GAP, 1.75, 0, GAP * 2 + 0.2, H - 0.7, W - 0.12), '#2f343a');
    return b.build();
  };
  const lights = (L, front) => {
    const b = new Builder();
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(front ? L / 2 + 0.06 : -L / 2 - 0.06, 0.8, s * (W / 2 - 0.3), 0.08, 0.2, 0.38), '#ffffff');
    return b.build();
  };
  const beam = new THREE.BufferGeometry();
  {
    const x0 = LF / 2 + 0.2, x1 = x0 + 24, hw = 7, y = 0.22;
    beam.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
    beam.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    beam.setIndex([0, 1, 2, 0, 2, 3]);
    beam.computeVertexNormals();
  }
  GEO = {
    front: unit(LF, true), rear: unit(LR, false),
    head: lights(LF, true), tail: lights(LR, false), beam,
    shF: new THREE.PlaneGeometry(LF * 1.04, W * 1.1).rotateX(-Math.PI / 2),
    shR: new THREE.PlaneGeometry(LR * 1.06 + GAP * 2, W * 1.1).rotateX(-Math.PI / 2).translate(GAP * 0.8, 0, 0),
  };
  return GEO;
}

export function makeMetroMesh() {
  const G = geos();
  const g = new THREE.Group();
  const body = new THREE.Mesh(G.front, matBus);
  body.castShadow = true;
  body.add(new THREE.Mesh(G.head, headMat));
  const beam = new THREE.Mesh(G.beam, beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  body.add(beam);
  const sh = new THREE.Mesh(G.shF, shadowMat);
  sh.position.y = 0.16;
  g.add(body, sh);
  // cuerpo trasero: hijo del grupo, se acomoda en cada cuadro (syncRear)
  const rear = new THREE.Group();
  const rb = new THREE.Mesh(G.rear, matBus);
  rb.castShadow = true;
  rb.add(new THREE.Mesh(G.tail, tailMat));
  const rsh = new THREE.Mesh(G.shR, shadowMat);
  rsh.position.y = 0.16;
  rear.add(rb, rsh);
  rear.position.set(-(LF / 2 + GAP * 2 + LR / 2), 0, 0);
  g.add(rear);
  g.userData.body = body;
  g.userData.beam = beam;
  g.userData.rear = rear;
  return g;
}

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const HITCH = LF / 2 + GAP, TRAIL = LR / 2 + GAP;

// el cuerpo trasero sigue al punto de enganche como un remolque
export function syncRear(v) {
  const rear = v.mesh.userData.rear;
  if (!rear) return;
  const h = v.heading, fx = Math.cos(h), fz = Math.sin(h);
  const hx = v.pos.x - fx * HITCH, hz = v.pos.z - fz * HITCH;
  let r = v.rear;
  if (!r || Math.hypot(r.x - hx, r.z - hz) > TRAIL * 3) r = v.rear = { x: hx - fx * TRAIL, z: hz - fz * TRAIL, h };
  let dx = r.x - hx, dz = r.z - hz;
  const l = Math.hypot(dx, dz) || 1;
  r.x = hx + (dx / l) * TRAIL; r.z = hz + (dz / l) * TRAIL;
  // el fuelle no dobla más de unos 50°
  let rel = angDiff(h, Math.atan2(hz - r.z, hx - r.x));
  if (Math.abs(rel) > 0.85) {
    rel = Math.sign(rel) * 0.85;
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

// puntos de choque del bus completo (cuerpo delantero y trasero) en coordenadas del mundo
export function metroCircles(v, out) {
  const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
  out.length = 0;
  for (const o of [-3.9, -1.3, 1.3, 3.9]) out.push(v.pos.x + fx * o, v.pos.z + fz * o);
  const r = v.rear;
  if (r) {
    const rx = Math.cos(r.h), rz = Math.sin(r.h);
    for (const o of [-2, 1.4]) out.push(r.x + rx * o, r.z + rz * o);
  }
  return out;
}

CAR_TYPES.metro = {
  L: LF, W, H, max: 22, acc: 5, grip: 7, turn: 1.0, mass: 5,
  make: makeMetroMesh, onSync: syncRear, circles: [-3.9, -1.3, 1.3, 3.9],
};
