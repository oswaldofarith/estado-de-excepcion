// Buses de la Metrovía (diseño propio, formas simplificadas, sin marcas):
// · «metro»: el articulado azul, con el modelo hecho a partir de las láminas del usuario (bus3d.js): cabina, fuelle
//   que se dobla y cola que sigue a la cabina como un remolque, con tres puertas dobles solo a la izquierda. Aquí
//   está su versión de cajas, con las mismas medidas, para mientras baja el modelo.
// · «metro_p0»…: los articulados de cajas detenidos en la Terminal 25 de Julio, más largos y de varios colores.
// · «metro2_T1», «metro2_T2»…: los buses rígidos nuevos (2025/26, unos 13 m), blancos con una
//   franja ancha del color de su troncal, aire acondicionado en el techo y ventanas grandes.
//   Los colores de los buses nuevos son propios: no encontramos fotos claras de su pintura.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES } from './actors.js';
import { heightAt } from './terrain.js';
import { headMat, tailMat, beamMat } from './fx.js';
import { lodBus, doblaFuelle, fueraBus, busEntero } from './bus3d.js';

export const LF = 11.6; // cuerpo delantero
export const LR = 6.8; // cuerpo trasero
const L2 = 12.8; // bus rígido nuevo
const W = 2.6, H = 3.2, H2 = 3.35;
const GAP = 0.55; // del borde de cada cuerpo al centro del fuelle
// medidas de los articulados: largo de cada cuerpo, fuelle, ruedas y puertas (x desde el centro de su cuerpo)
const VIEJO = { LF, LR, W, H, GAP, lados: [-1, 1], pf: [LF / 2 - 1.6, -0.6, -LF / 2 + 1.4], pr: [0.6], rf: [LF / 2 - 2.1, -LF / 2 + 1.9], rr: [-LR / 2 + 2.2] };
// el de las láminas (los mismos números que trae public/carros3d/metrovia.json)
export const NUEVO = { LF: 8.3582, LR: 5.2462, W: 2.66, H: 3.1293, GAP: 0.4829, lados: [-1], pf: [0, -1.35], pr: [1.75], rf: [1.8243, -2.7885], rr: [0.1505] };
const BLUE = { body: '#1f5fae', band: '#153f78', stripe: '#f2f4f3', glass: '#1c2733', roof: '#c9d1d8', door: '#2a3a4c', bumper: '#22272d', sign: '#ffb627' };
// S8: el alimentador de la Av. 25 de Julio al Puerto Marítimo (la troncal T2 termina en la Terminal 25 de Julio)
export const TRUNK_COLORS = { T1: '#f2c200', T2: '#3aa655', T3: '#2f7fd1', T4: '#8e44ad', EX: '#e0662a', S8: '#7cc242' };
const NEW = (c) => ({ body: '#f4f6f6', band: c, stripe: c, glass: '#18222c', roof: '#dde2e5', door: '#33414d', bumper: '#262b31', sign: '#ffb627' });

// el de la Troncal 4 tiene su propio modelo (busurbano.js); esto se ve solo mientras se baja
const COL_T4 = { ...NEW('#1f86c8'), body: '#f4f6f6', stripe: '#e8df5a', roof: '#eef0f0' };

// los articulados detenidos en los andenes de la Terminal 25 de Julio (parked.js): rojos, azules y verdes
const ART = (body, band) => ({ ...BLUE, body, band });
const PARKED_COLS = [ART('#c63d33', '#8e2620'), ART('#1f5fae', '#153f78'), ART('#2f7bbf', '#1f5a8f'), ART('#3a9a5b', '#25693c')];
const matBus = new THREE.MeshLambertMaterial({ vertexColors: true });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });

function beamGeo(L) {
  const beam = new THREE.BufferGeometry();
  const x0 = L / 2 + 0.2, x1 = x0 + 24, hw = 7, y = 0.22;
  beam.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  beam.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  beam.setIndex([0, 1, 2, 0, 2, 3]);
  beam.computeVertexNormals();
  return beam;
}

// part: 'front' (delantero del articulado), 'rear' (trasero del articulado) o 'solo' (bus rígido)
function unit(L, part, COL, Hh, D = VIEJO) {
  const front = part !== 'rear', solo = part === 'solo', { W, GAP } = D;
  const b = new Builder();
  b.addGeometry(PRIM.box, M(0, 0.45 + (Hh - 0.45) / 2, 0, L, Hh - 0.45, W), COL.body);
  if (solo) {
    // franja ancha del color de la troncal bajo las ventanas y una delgada arriba
    b.addGeometry(PRIM.box, M(0, 0.95, 0, L + 0.02, 0.7, W + 0.02), COL.band);
    b.addGeometry(PRIM.box, M(0, Hh - 0.32, 0, L + 0.02, 0.1, W + 0.02), COL.stripe);
  } else {
    b.addGeometry(PRIM.box, M(0, 0.62, 0, L + 0.02, 0.36, W + 0.02), COL.band);
    b.addGeometry(PRIM.box, M(0, 1.02, 0, L + 0.02, 0.12, W + 0.02), COL.stripe);
  }
  // ventanas corridas (más altas en los nuevos)
  const gh = solo ? 1.15 : 0.95, gy = solo ? 2.08 : 2.05;
  b.addGeometry(PRIM.box, M(front ? -0.3 : 0, gy, 0, L - (front ? 1.6 : 0.8), gh, W + 0.03), COL.glass);
  // techo y aire acondicionado (los nuevos tienen dos equipos)
  b.addGeometry(PRIM.box, M(0, Hh + 0.02, 0, L - 0.3, 0.06, W - 0.2), COL.roof);
  for (const x of solo ? [2.6, -2.4] : [front ? 1.2 : 0]) b.addGeometry(PRIM.box, M(x, Hh + 0.2, 0, 2.6, 0.32, 1.5), COL.roof);
  // puertas a los dos lados (las estaciones pueden quedar a la izquierda o a la derecha)
  const doors = solo ? [L / 2 - 1.6, 0.4, -L / 2 + 2.2] : front ? D.pf : D.pr;
  for (const u of doors) for (const s of D.lados) {
    b.addGeometry(PRIM.box, M(u, 1.45, s * (W / 2 + 0.015), 1.25, 2.1, 0.03), COL.door);
    b.addGeometry(PRIM.box, M(u, 1.75, s * (W / 2 + 0.03), 1.05, 1.15, 0.02), COL.glass);
  }
  if (front) {
    // parabrisas, letrero de ruta y parachoques
    b.addGeometry(PRIM.box, M(L / 2 - 0.03, 1.85, 0, 0.1, solo ? 1.65 : 1.45, W - 0.25), COL.glass);
    b.addGeometry(PRIM.box, M(L / 2 + 0.01, Hh - 0.35, 0, 0.06, 0.28, W - 0.6), COL.sign);
    b.addGeometry(PRIM.box, M(L / 2 + 0.05, 0.42, 0, 0.14, 0.34, W), COL.bumper);
  }
  if (!front || solo) {
    b.addGeometry(PRIM.box, M(-L / 2 - 0.03, 2.05, 0, 0.08, 0.8, W - 0.5), COL.glass);
    b.addGeometry(PRIM.box, M(-L / 2 - 0.05, 0.42, 0, 0.14, 0.34, W), COL.bumper);
  }
  // ruedas
  const wx = solo ? [L / 2 - 2.4, -L / 2 + 3.0] : front ? D.rf : D.rr;
  for (const x of wx) for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x, 0.45, s * (W / 2 - 0.1), 0.9, 0.32, 0.9, 0, Math.PI / 2), '#1a1a1a');
  // fuelle (va con el cuerpo trasero)
  if (part === 'rear') b.addGeometry(PRIM.box, M(L / 2 + GAP, 1.75, 0, GAP * 2 + 0.2, Hh - 0.7, W - 0.12), '#2f343a');
  return b.build();
}
function lights(L, x) {
  const b = new Builder();
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x * (L / 2 + 0.06), 0.8, s * (W / 2 - 0.3), 0.08, 0.2, 0.38), '#ffffff');
  return b.build();
}

// geometría compartida entre todos los buses de cada tipo
const GEO = new Map();
function geos(key) {
  let g = GEO.get(key);
  if (g) return g;
  if (key === 'metro' || key.startsWith('metro_p')) {
    const COL = key === 'metro' ? BLUE : PARKED_COLS[+key.slice(7)], D = key === 'metro' ? NUEVO : VIEJO, { LF, LR, W, H, GAP } = D;
    g = {
      front: unit(LF, 'front', COL, H, D), rear: unit(LR, 'rear', COL, H, D),
      head: lights(LF, 1), tail: lights(LR, -1), beam: beamGeo(LF),
      shF: new THREE.PlaneGeometry(LF * 1.04, W * 1.1).rotateX(-Math.PI / 2),
      shR: new THREE.PlaneGeometry(LR * 1.06 + GAP * 2, W * 1.1).rotateX(-Math.PI / 2).translate(GAP * 0.8, 0, 0),
    };
  } else {
    const ref = key.slice(7);
    g = {
      front: unit(L2, 'solo', ref === 'T4' ? COL_T4 : NEW(TRUNK_COLORS[ref] || '#1f7a8c'), H2),
      head: lights(L2, 1), tail: lights(L2, -1), beam: beamGeo(L2),
      shF: new THREE.PlaneGeometry(L2 * 1.04, W * 1.1).rotateX(-Math.PI / 2),
    };
  }
  GEO.set(key, g);
  return g;
}

export function makeMetroMesh(type = 'metro') {
  const G = geos(type), { LF, LR, GAP } = type === 'metro' ? NUEVO : VIEJO;
  const g = new THREE.Group();
  const body = new THREE.Mesh(G.front, matBus);
  body.castShadow = true;
  body.add(new THREE.Mesh(G.head, headMat));
  if (!G.rear) body.add(new THREE.Mesh(G.tail, tailMat));
  const beam = new THREE.Mesh(G.beam, beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  body.add(beam);
  const sh = new THREE.Mesh(G.shF, shadowMat);
  sh.position.y = 0.16;
  g.add(body, sh);
  g.userData.body = body;
  g.userData.beam = beam;
  if (!G.rear) return g;
  // cuerpo trasero: hijo del grupo, se acomoda en cada cuadro (syncRear)
  const rear = new THREE.Group();
  const rb = new THREE.Mesh(G.rear, matBus);
  rb.castShadow = true;
  rb.add(new THREE.Mesh(G.tail, tailMat));
  const rsh = new THREE.Mesh(G.shR, shadowMat);
  rsh.position.y = 0.16;
  rear.add(rb, rsh);
  rear.userData.body = rb;
  rear.position.set(-(LF / 2 + GAP * 2 + LR / 2), 0, 0);
  g.add(rear);
  g.userData.rear = rear;
  return g;
}

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// el cuerpo trasero sigue al punto de enganche como un remolque
export function syncRear(v) {
  const rear = v.mesh.userData.rear;
  if (!rear) return;
  const { LF, LR, GAP } = v.t.art3d ? NUEVO : VIEJO, HITCH = LF / 2 + GAP, TRAIL = LR / 2 + GAP, DOBLA = v.t.art3d ? 0.68 : 0.85;
  const h = v.heading, fx = Math.cos(h), fz = Math.sin(h);
  const hx = v.pos.x - fx * HITCH, hz = v.pos.z - fz * HITCH;
  let r = v.rear;
  if (!r || Math.hypot(r.x - hx, r.z - hz) > TRAIL * 3) r = v.rear = { x: hx - fx * TRAIL, z: hz - fz * TRAIL, h };
  let dx = r.x - hx, dz = r.z - hz;
  const l = Math.hypot(dx, dz) || 1;
  r.x = hx + (dx / l) * TRAIL; r.z = hz + (dz / l) * TRAIL;
  // el fuelle no dobla más de unos 50° (39° el nuevo: ahí se tocan las esquinas de los dos cuerpos)
  let rel = angDiff(h, Math.atan2(hz - r.z, hx - r.x));
  if (Math.abs(rel) > DOBLA) {
    rel = Math.sign(rel) * DOBLA;
    const a = h + rel;
    r.x = hx - Math.cos(a) * TRAIL; r.z = hz - Math.sin(a) * TRAIL;
  }
  r.h = h + rel;
  // a coordenadas del grupo (que está girado -h alrededor de y)
  const wx = r.x - v.pos.x, wz = r.z - v.pos.z;
  const lx = wx * fx + wz * fz, lz = -wx * fz + wz * fx;
  const alto = Math.abs(v.lift || 0) > 0.5, body = v.mesh.userData.body, cola = rear.userData.body;
  let dy = alto ? 0 : heightAt(r.x, r.z) - heightAt(v.pos.x, v.pos.z);
  if (v.t.art3d) {
    // la cola se inclina con la pendiente: su punta de adelante queda a la altura del enganche de la cabina
    const yh = -Math.sin(body.rotation.z) * HITCH;
    if (alto) dy = yh * (1 + TRAIL / HITCH);
    cola.rotation.z = Math.max(-0.2, Math.min(0.2, Math.atan2(yh - dy, TRAIL)));
  }
  rear.position.set(lx, dy, lz);
  rear.rotation.y = -rel;
  if (!v.t.art3d) return;
  const ws = cola.userData.wheels, u = body.userData;
  if (ws) for (const w of ws) w.rotation.z = u.spin || 0;
  doblaFuelle(v);
}

// puntos de choque del bus completo (cuerpo delantero y trasero) en coordenadas del mundo
export function metroCircles(v, out) {
  const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
  out.length = 0;
  for (const o of v.t.circles) out.push(v.pos.x + fx * o, v.pos.z + fz * o);
  const r = v.rear;
  if (r && v.t.art) {
    const rx = Math.cos(r.h), rz = Math.sin(r.h);
    for (const o of v.t.rearCircles || [-2, 1.4]) out.push(r.x + rx * o, r.z + rz * o);
  }
  return out;
}

const ARTICULADO = {
  L: LF, W, H, max: 22, acc: 5, grip: 7, turn: 1.0, mass: 5,
  make: makeMetroMesh, onSync: syncRear, circles: [-3.9, -1.3, 1.3, 3.9], art: true,
};
CAR_TYPES.metro = {
  ...ARTICULADO, L: NUEVO.LF, W: NUEVO.W, H: NUEVO.H, circles: [-2.85, -0.95, 0.95, 2.85], rearCircles: [-1.3, 1.3],
  art3d: true, lod: lodBus, suelta: fueraBus, completo: () => busEntero(makeMetroMesh),
  izq: true, // puertas solo a la izquierda (citylife.js): dónde quedan desde el centro de la cabina
  puertas: [...NUEVO.pf, NUEVO.pr[0] - (NUEVO.LF / 2 + NUEVO.GAP * 2 + NUEVO.LR / 2)],
};
// parqueados: el bus entero recto, para el dibujo de lejos (parked.js); se toman y se manejan como cualquier articulado
for (const [i, c] of PARKED_COLS.entries()) {
  const id = 'metro_p' + i;
  CAR_TYPES[id] = {
    ...ARTICULADO, group: 'metro_p', paint: c.body, big: true, make: () => makeMetroMesh(id),
    pl: LF + GAP * 2 + LR, po: -(GAP * 2 + LR) / 2,
    parkGeo: () => {
      let g = GEO.get(id + 'park');
      if (!g) {
        const G = geos(id), b = new Builder();
        b.addColored(G.front, new THREE.Matrix4());
        b.addColored(G.rear, new THREE.Matrix4().makeTranslation(-(LF / 2 + GAP * 2 + LR / 2), 0, 0));
        GEO.set(id + 'park', (g = b.build()));
      }
      return [g, matBus];
    },
  };
}
for (const ref of Object.keys(TRUNK_COLORS)) {
  CAR_TYPES['metro2_' + ref] = {
    L: L2, W, H: H2, max: 22, acc: 5.5, grip: 7, turn: 1.0, mass: 4.5,
    make: makeMetroMesh, circles: [-4.6, -1.6, 1.6, 4.6], newBus: true,
  };
}
