// Recolectores de basura al estilo de Urvaseo (diseño propio, sin su logo): camión compactador blanco
// con franjas verdes y celestes, cabina baja adelante, la caja compactadora y la tolva atrás, con dos
// recolectores de chaleco naranja parados en el estribo. Recorren las calles de barrio despacio y cada
// tanto se detienen unos segundos a recoger, con la baliza ámbar encendida (traffic.js).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES, matActor } from './actors.js';
import { headMat, tailMat, beamMat } from './fx.js';

const L = 9.0, W = 2.5, H = 3.6, X = L / 2;
const WHITE = '#f2f3ef', GREEN = '#1f8a4c', CELESTE = '#46aee3', DARK = '#26292c', GLASS = '#1d2a35', STEEL = '#8d9398';

const wheel = (b, x, z) => {
  b.addGeometry(PRIM.cyl12, M(x, 0.52, z, 1.04, 0.34, 1.04, 0, Math.PI / 2), '#151515');
  b.addGeometry(PRIM.cyl8, M(x, 0.52, z + Math.sign(z) * 0.02, 0.5, 0.33, 0.5, 0, Math.PI / 2), '#a7acb0');
};
// recolector parado en el estribo: pantalón oscuro, chaleco naranja con cinta, gorra
function worker(b, x, z) {
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x, 0.98, z + s * 0.1, 0.18, 0.78, 0.16), '#2c3440');
  b.addGeometry(PRIM.box, M(x, 1.62, z, 0.26, 0.55, 0.44), '#f2711c');
  b.addGeometry(PRIM.box, M(x, 1.55, z, 0.27, 0.06, 0.45), '#e8f0d0');
  b.addGeometry(PRIM.box, M(x - 0.05, 1.7, z + Math.sign(z) * 0.29, 0.14, 0.5, 0.12), '#f2711c'); // brazo al pasamanos
  b.addGeometry(PRIM.sphere, M(x, 2.03, z, 0.24, 0.26, 0.24), '#8a5a3c');
  b.addGeometry(PRIM.box, M(x + 0.02, 2.16, z, 0.28, 0.07, 0.26), GREEN);
}

function truckGeo() {
  const b = new Builder();
  // chasis
  b.addGeometry(PRIM.box, M(0, 0.78, 0, L - 0.6, 0.32, W - 0.6), DARK);
  // cabina baja y adelantada, como los compactadores
  const cx0 = X - 2.25;
  b.addGeometry(PRIM.box, M(cx0 + 1.05, 1.75, 0, 2.1, 1.75, W), WHITE);
  b.addGeometry(PRIM.box, M(cx0 + 0.95, 2.75, 0, 1.9, 0.3, W - 0.1), WHITE);
  b.addGeometry(PRIM.box, M(X - 0.04, 2.25, 0, 0.08, 0.85, W - 0.25), GLASS); // parabrisas
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(cx0 + 1.3, 2.3, s * (W / 2 + 0.005), 1.15, 0.7, 0.02), GLASS); // ventana
    b.addGeometry(PRIM.box, M(cx0 + 1.05, 1.15, s * (W / 2 + 0.01), 2.1, 0.22, 0.02), GREEN); // franja verde
    b.addGeometry(PRIM.box, M(cx0 + 1.05, 1.32, s * (W / 2 + 0.01), 2.1, 0.07, 0.02), CELESTE);
    b.addGeometry(PRIM.box, M(X - 0.15, 2.4, s * (W / 2 + 0.17), 0.08, 0.38, 0.06), DARK); // espejo
    b.addGeometry(PRIM.box, M(cx0 + 0.4, 0.72, s * (W / 2 - 0.05), 0.5, 0.08, 0.3), STEEL); // gradita
  }
  // parachoques, parrilla y faros (los faros encendidos van aparte, con headMat)
  b.addGeometry(PRIM.box, M(X - 0.08, 0.68, 0, 0.18, 0.36, W), '#3a3e42');
  b.addGeometry(PRIM.box, M(X + 0.01, 1.35, 0, 0.04, 0.55, 1.3), '#4d5358');
  for (let i = 0; i < 4; i++) b.addGeometry(PRIM.box, M(X + 0.025, 1.15 + i * 0.13, 0, 0.02, 0.04, 1.25), '#7d8489');
  b.addGeometry(PRIM.box, M(X + 0.02, 1.62, 0, 0.03, 0.12, W - 0.2), GREEN);
  // baliza ámbar apagada en el techo de la cabina
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(cx0 + 1.4, 2.98, s * 0.75, 0.22, 0.16, 0.3), '#8a5a12');
  // caja compactadora: blanca, techo apenas redondeado, con franjas verde y celeste abajo
  const bx1 = cx0 - 0.12, bx0 = -X + 1.45, bl = bx1 - bx0, bc = (bx0 + bx1) / 2;
  b.addGeometry(PRIM.box, M(bc, 2.15, 0, bl, 2.45, W), WHITE);
  b.addGeometry(PRIM.cyl16, M(bc, 3.37, 0, 0.5, bl, W * 0.98, 0, 0, Math.PI / 2), WHITE);
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(bc, 1.12, s * (W / 2 + 0.01), bl, 0.3, 0.02), GREEN);
    b.addGeometry(PRIM.box, M(bc, 1.34, s * (W / 2 + 0.01), bl, 0.08, 0.02), CELESTE);
    for (let i = 1; i < 6; i++) b.addGeometry(PRIM.box, M(bx0 + (i * bl) / 6, 2.3, s * (W / 2 + 0.012), 0.06, 2.0, 0.02), '#d9dbd6'); // nervaduras
    b.addGeometry(PRIM.box, M(bc, 0.95, s * (W / 2 - 0.1), bl, 0.12, 0.1), STEEL); // defensa lateral
  }
  // tolva de atrás: compuerta inclinada con la boca de carga oscura
  const tx = -X + 0.72;
  b.addGeometry(PRIM.box, M(tx, 2.25, 0, 1.45, 2.65, W - 0.06), WHITE);
  b.addGeometry(PRIM.box, M(tx - 0.38, 3.0, 0, 0.9, 0.9, W - 0.04, 0, 0, 0.45), WHITE);
  b.addGeometry(PRIM.box, M(-X + 0.02, 1.55, 0, 0.06, 0.75, W - 0.45), '#2b2a25'); // boca de carga
  b.addGeometry(PRIM.box, M(-X + 0.03, 1.15, 0, 0.06, 0.12, W - 0.3), STEEL); // labio
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.box, M(-X + 0.04, 2.55, s * (W / 2 - 0.3), 0.04, 0.9, 0.4), GREEN); // franjas de atrás
    b.addGeometry(PRIM.box, M(-X + 0.04, 2.55, s * 0.45, 0.04, 0.9, 0.25), '#f4f4f0');
    b.addGeometry(PRIM.cyl8, M(-X + 0.2, 2.6, s * (W / 2 + 0.03), 0.18, 2.3, 0.18), STEEL); // pistones
    // estribos y pasamanos para los recolectores
    b.addGeometry(PRIM.box, M(-X - 0.2, 0.62, s * 0.85, 0.45, 0.06, 0.6), STEEL);
    b.addGeometry(PRIM.cyl8, M(-X - 0.06, 1.9, s * 0.85, 0.05, 0.9, 0.05), '#c9cdd0');
    worker(b, -X - 0.25, s * 0.85);
  }
  // ruedas: un eje adelante y dos atrás
  for (const x of [X - 1.5, -X + 2.85, -X + 1.75]) for (const s of [-1, 1]) wheel(b, x, s * (W / 2 - 0.15));
  return b.build();
}

function lightsGeo(front) {
  const b = new Builder();
  for (const s of [-1, 1]) {
    if (front) b.addGeometry(PRIM.box, M(X + 0.05, 0.98, s * (W / 2 - 0.3), 0.06, 0.22, 0.42), '#ffffff');
    else b.addGeometry(PRIM.box, M(-X - 0.01, 1.05, s * (W / 2 - 0.2), 0.06, 0.32, 0.2), '#ffffff');
  }
  return b.build();
}
function beaconGeo() {
  const b = new Builder();
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(X - 2.25 + 1.4, 2.99, s * 0.75, 0.24, 0.18, 0.32), '#ffb21c');
  return b.build();
}
function beamGeo() {
  const g = new THREE.BufferGeometry();
  const x0 = X + 0.2, x1 = x0 + 24, hw = 7, y = 0.22;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// rotulado a los costados: el nombre en letras verdes sencillas (no es su logo) y el servicio
function signTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 512, 160);
  x.fillStyle = GREEN;
  x.font = 'bold 84px Arial, Helvetica, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('URVASEO', 256, 62);
  x.fillStyle = '#2d6f9a';
  x.font = 'bold 30px Arial, Helvetica, sans-serif';
  x.fillText('Recolección de basura · Guayaquil', 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let shared = null;
function parts() {
  if (shared) return shared;
  const signMat = new THREE.MeshLambertMaterial({ map: signTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  shared = {
    body: truckGeo(), head: lightsGeo(true), tail: lightsGeo(false), beacon: beaconGeo(), beam: beamGeo(),
    sign: new THREE.PlaneGeometry(3.6, 1.12), signMat,
    beaconMat: new THREE.MeshBasicMaterial({ color: '#ffb21c' }),
    shadow: new THREE.PlaneGeometry(L * 1.03, W * 1.1).rotateX(-Math.PI / 2),
    shadowMat: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }),
  };
  return shared;
}

export function makeGarbageMesh() {
  const p = parts();
  const g = new THREE.Group();
  const body = new THREE.Mesh(p.body, matActor);
  body.castShadow = true;
  body.add(new THREE.Mesh(p.head, headMat), new THREE.Mesh(p.tail, tailMat));
  const bc = (X - 2.37 + (-X + 1.45)) / 2;
  for (const s of [-1, 1]) {
    const sign = new THREE.Mesh(p.sign, p.signMat);
    sign.position.set(bc, 2.35, s * (W / 2 + 0.03));
    if (s < 0) sign.rotation.y = Math.PI;
    body.add(sign);
  }
  const beacon = new THREE.Mesh(p.beacon, p.beaconMat);
  beacon.visible = false;
  body.add(beacon);
  const beam = new THREE.Mesh(p.beam, beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  body.add(beam);
  const sh = new THREE.Mesh(p.shadow, p.shadowMat);
  sh.position.y = 0.16;
  g.add(body, sh);
  g.userData.body = body;
  g.userData.beam = beam;
  g.userData.beacon = beacon;
  return g;
}

// la baliza parpadea mientras recoge
function syncGarbage(v) {
  const b = v.mesh.userData.beacon;
  if (b) b.visible = !!(v.ai && v.ai.pick > 0) && Math.floor(performance.now() / 280) % 2 === 0;
}

CAR_TYPES.basura = {
  L, W, H, max: 20, acc: 4.2, grip: 7, turn: 1.15, mass: 5.5,
  make: makeGarbageMesh, onSync: syncGarbage, circles: [-3.2, -1.1, 1.1, 3.2],
  snd: { p: 0.62, rough: 0.8 }, big: true, garbage: true, tag: 'Urvaseo',
  model: { id: 'm_recolector', name: 'Recolector de basura', sil: 'x', L, W, H, w: 0, o: { d: 1 }, ev: false, hybrid: false, diesel: true, v8: false },
};

// En las calles de barrio, despacio, y cada 35 a 90 m se para unos segundos a recoger (lejos de los cruces).
// Devuelve la velocidad que quiere llevar.
export function garbageTarget(v, dt, distToCorner, target) {
  const ai = v.ai;
  if (ai.pick > 0) {
    if (ai.speed < 0.6) ai.pick -= dt;
    if (ai.pick <= 0) ai.gNext = 35 + Math.random() * 55;
    return 0;
  }
  if (ai.gNext == null) ai.gNext = 15 + Math.random() * 30;
  ai.gNext -= ai.speed * dt;
  if (ai.gNext <= 0 && !ai.edge.major && distToCorner > 14) ai.pick = 5 + Math.random() * 4;
  return Math.min(target, ai.edge.major ? 9 : 6.5);
}
