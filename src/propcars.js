// Vehículos que antes eran decorado y ahora se toman y se manejan (parked.js): los camiones y las casas rodantes del
// circo, los carros chocones de la feria, las motos de los cangrejales, los mixers de cemento de Holcim y las volquetas
// de las canteras de la Vía a la Costa. Cada uno con su forma propia (la misma que tenía en el decorado) y su pinta
// fija, para que el de lejos (parkGeo, con instancias) y el de cerca (make, el vehículo del tráfico) sean el mismo.
// Las piezas se dibujan en coordenadas del vehículo: x hacia adelante, y hacia arriba (desde el suelo), z a un lado.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES } from './actors.js';
import { headMat, tailMat, beamMat } from './fx.js';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
const GEO = new Map();
const geo = (key, build) => { let g = GEO.get(key); if (!g) GEO.set(key, (g = build())); return g; };

// el "kit": cajas y cilindros con la base en y (como obx en el decorado)
class Kit {
  constructor() { this.b = new Builder(); }
  box(x, y, z, L, H, W, col, ry = 0) { this.b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, ry), col); return this; }
  cyl(x, y, z, sx, sy, sz, col, ry = 0, rx = 0, rz = 0, prim = PRIM.cyl8) { this.b.addGeometry(prim, M(x, y, z, sx, sy, sz, ry, rx, rz), col); return this; }
  wheel(x, z, d = 1.0, w = 0.35) { return this.cyl(x, d / 2, z, d, w, d, '#1a1a1a', 0, Math.PI / 2); }
}
const built = (fn) => { const k = new Kit(); fn(k); return k.b.build(); };

function lights(L, W, dir, y, w = 0.36) {
  const b = new Builder();
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(dir * (L / 2 + 0.05), y, s * Math.max(0.12, W / 2 - 0.3), 0.08, 0.18, w), '#ffffff');
  return b.build();
}
function beamGeo(L, hw = 7) {
  const g = new THREE.BufferGeometry();
  const x0 = L / 2 + 0.2, x1 = x0 + 24, y = 0.22;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// registra un tipo: id, su clase de puesto (group), medidas, manejo y la función que lo dibuja
function prop(id, group, spec, draw) {
  const { L, W, ly = 0.8 } = spec;
  const body = () => geo(id, () => built(draw));
  const make = () => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(body(), mat);
    m.castShadow = true;
    m.add(new THREE.Mesh(geo(id + 'h', () => lights(L, W, 1, ly, spec.lw)), headMat));
    m.add(new THREE.Mesh(geo(id + 't', () => lights(L, W, -1, ly, spec.lw)), tailMat));
    const beam = new THREE.Mesh(geo(id + 'b', () => beamGeo(L, spec.beamW)), beamMat);
    beam.visible = false;
    beam.renderOrder = 2;
    m.add(beam);
    const sh = new THREE.Mesh(geo(id + 's', () => new THREE.PlaneGeometry(L * 1.04, W * 1.1).rotateX(-Math.PI / 2)), shadowMat);
    sh.position.y = 0.16;
    g.add(m, sh);
    g.userData.body = m;
    g.userData.beam = beam;
    if (spec.rider) {
      // el que maneja la moto: se ve solo mientras alguien la maneja (el jugador se esconde al subir)
      const r = new THREE.Mesh(geo(id + 'r', () => built(spec.rider)), mat);
      r.visible = false;
      m.add(r);
      g.userData.rider = r;
    }
    return g;
  };
  const { draw: _d, rider, lw, beamW, ly: _ly, ...rest } = spec;
  CAR_TYPES[id] = {
    H: 2, max: 20, acc: 5, grip: 7, turn: 1.2, mass: 2, ...rest, group,
    make, parkGeo: () => [body(), mat],
    onSync: rider ? (v) => { const r = v.mesh.userData.rider; if (r) r.visible = v.driver !== null && !v.boarding; } : undefined,
  };
}
const shade = (col, k) => '#' + new THREE.Color(col).multiplyScalar(k).getHexString();

// ---------- el circo: los tres camiones con su cajón pintado y las dos casas rodantes ----------
for (const col of ['#2f6db5', '#d0342c', '#f2c230']) {
  const L = 13, W = 2.6;
  prop('circo_semi_' + col.slice(1), 'circo_semi', { L, W, H: 4.1, max: 21, acc: 4.2, grip: 7, turn: 1.1, mass: 5.5, big: true, cargo: true, paint: col, circles: [-4.6, -1.5, 1.5, 4.6], snd: { p: 0.6, rough: 0.7 } }, (k) => {
    k.box(-1.5, 1.1, 0, L - 3, 3.0, W, col);
    k.box(-1.5, 2.2, 0, L - 2.9, 0.5, W + 0.04, '#f4f1e8');
    k.box(L / 2 - 1.3, 0.5, 0, 2.6, 2.6, W - 0.1, '#e8e8e8');
    k.box(L / 2 - 0.3, 1.8, 0, 0.6, 0.9, W - 0.4, '#2b3640');
    k.box(0, 0.45, 0, L - 0.4, 0.4, W - 0.6, '#2a2d31'); // chasis
    for (const x of [-L / 2 + 1.5, -L / 2 + 3, L / 2 - 1.3]) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.15));
  });
}
for (const col of ['#f4f1e8', '#e8e2cf']) {
  const L = 8, W = 2.5;
  prop('circo_casa_' + col.slice(1), 'circo_casa', { L, W, H: 2.9, max: 23, acc: 4.8, grip: 7, turn: 1.3, mass: 3, big: true, paint: col, circles: [-2.6, 0, 2.6], snd: { p: 0.7, rough: 0.5 } }, (k) => {
    k.box(0, 0.45, 0, L, 2.4, W, col);
    k.box(0, 1.4, 0, L + 0.02, 0.3, W + 0.02, '#2f6db5');
    for (const x of [-2.2, 0.5, 2.6]) for (const s of [-1, 1]) k.box(x, 1.7, s * W / 2, 1.1, 0.7, 0.05, '#7fb8d8');
    k.box(L / 2, 1.5, 0, 0.06, 0.9, W - 0.4, '#2b3640'); // parabrisas
    k.box(-0.3, 2.85, 0, L * 0.6, 0.12, 0.3, '#d0342c'); // el toldo enrollado sobre el techo
    for (const x of [-1.4, 1.4, L / 2 - 1.1]) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.1), 0.9, 0.3);
  });
}

// ---------- los carros chocones de la feria (lentos: van a 20 km/h como mucho) ----------
const CHOCON = ['#d0342c', '#2f6db5', '#f2c230', '#5fae4f', '#e87aa8', '#f08a24'];
for (const col of CHOCON) {
  prop('chocon_' + col.slice(1), 'chocon', { L: 2.3, W: 1.6, H: 1.1, max: 5.5, acc: 4, grip: 9, turn: 2.4, mass: 0.5, paint: col, circles: [-0.5, 0.5], ly: 0.4, lw: 0.2, beamW: 3, snd: { p: 1.6, rough: 0.2 } }, (k) => {
    k.box(0, 0.075, 0, 2.1, 0.45, 1.4, col);
    k.box(0, 0.01, 0, 2.3, 0.22, 1.6, '#1d1f22'); // el parachoques de caucho alrededor
    k.box(-0.35, 0.5, 0, 0.6, 0.5, 0.9, col); // el respaldo
    k.cyl(-0.6, 2.2, 0, 0.06, 2.8, 0.06, '#8f979e', 0, 0, 0, PRIM.cyl6); // la antena que toca el techo
    k.box(0.75, 0.52, 0, 0.12, 0.25, 0.5, '#2b2b2b'); // el volante
  });
}

// ---------- las motos de los cangrejales ----------
const MOTO = ['#c1121f', '#1d3557', '#111111', '#e9ecef', '#2b9348', '#f77f00', '#5a189a'];
const rider = (k) => {
  // sentado: piernas hacia adelante, torso un poco inclinado, casco
  for (const s of [-1, 1]) { k.box(0.1, 0.72, s * 0.16, 0.55, 0.16, 0.16, '#2b3442'); k.box(0.38, 0.3, s * 0.2, 0.14, 0.45, 0.14, '#2b3442'); }
  k.b.addGeometry(PRIM.box, M(-0.02, 1.2, 0, 0.32, 0.62, 0.48, 0, 0, -0.25), '#3a5f8a');
  for (const s of [-1, 1]) k.b.addGeometry(PRIM.box, M(0.32, 1.22, s * 0.24, 0.55, 0.12, 0.12, 0, 0, 0.35), '#3a5f8a');
  k.b.addGeometry(PRIM.sphere, M(0.08, 1.68, 0, 0.32, 0.32, 0.32), '#1d1d1d');
};
for (const col of MOTO) {
  prop('moto_' + col.slice(1), 'moto', { L: 2.0, W: 0.8, H: 1.2, max: 31, acc: 8.5, grip: 6.5, turn: 2.0, mass: 0.6, paint: col, circles: [-0.45, 0.45], ly: 0.85, lw: 0.14, beamW: 4, rider, snd: { p: 1.35, rough: 0.45 } }, (k) => {
    for (const x of [-0.62, 0.62]) k.cyl(x, 0.31, 0, 0.6, 0.12, 0.6, '#151515', 0, Math.PI / 2);
    k.box(0, 0.41, 0, 1.0, 0.28, 0.24, col);
    k.box(0.25, 0.68, 0, 0.42, 0.2, 0.3, col);
    k.box(-0.25, 0.73, 0, 0.55, 0.1, 0.28, '#1d1d1d');
    k.b.addGeometry(PRIM.box, M(0.58, 0.72, 0, 0.08, 0.6, 0.08, 0, 0, -0.35), '#9aa0a6');
    k.box(0.66, 0.995, 0, 0.06, 0.05, 0.7, '#2b2b2b');
  });
}

// ---------- el mixer de cemento de Holcim ----------
{
  const L = 12.4, W = 2.5, cab = '#2f5d8a';
  prop('mixer_0', 'mixer', { L, W, H: 3.9, max: 21, acc: 4.4, grip: 7, turn: 1.15, mass: 5, big: true, cargo: true, paint: cab, circles: [-4.4, -1.5, 1.5, 4.4], snd: { p: 0.6, rough: 0.75 } }, (k) => {
    k.box(0, 0.4, 0, 12, 0.8, 2.4, '#5d6268'); // chasis
    k.box(4.75, 0.6, 0, 2.5, 2.8, W, cab); // cabina
    k.box(6.01, 1.8, 0, 0.06, 0.9, W - 0.4, '#1e2a35');
    k.cyl(-1.5, 2.6, 0, 2.4, 9, 2.4, '#e9e7e1', 0, 0, Math.PI / 2, PRIM.cyl12); // la tolva
    k.cyl(-1.5, 2.6, 0, 2.46, 0.3, 2.46, '#1f3f73', 0, 0, Math.PI / 2, PRIM.cyl12); // franja azul
    for (const x of [4.6, -2.4, -4.0]) for (const s of [-1, 1]) k.wheel(x, s * (W / 2 - 0.15));
  });
}

// ---------- la volqueta amarilla de las canteras ----------
{
  const L = 7.6, W = 2.8;
  prop('volqueta_0', 'volqueta', { L, W: 3.0, H: 3.6, max: 20, acc: 4.2, grip: 7.5, turn: 1.25, mass: 4.5, big: true, cargo: true, paint: '#e3b21b', circles: [-2.4, 0, 2.4], snd: { p: 0.55, rough: 0.8 } }, (k) => {
    k.box(0, 0, 0, 7.4, 1.1, 2.6, '#3a3a3a');
    k.box(2.6, 0.9, 0, 2.4, 2.2, W, '#e3b21b'); // cabina
    k.box(3.81, 1.9, 0, 0.06, 0.8, W - 0.5, '#1e2a35');
    k.box(-1.2, 1.1, 0, 5.6, 2.4, 3.2, '#d9a514'); // tolva
    k.box(-1.2, 3.45, 0, 5.4, 0.05, 3.0, shade('#d9a514', 0.7)); // la carga de piedra se ve oscura
    for (const x of [2.6, -1.6, -3.0]) for (const s of [-1, 1]) k.wheel(x, s * 1.35, 1.25, 0.45);
  });
}
