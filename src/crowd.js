// Multitud de peatones dibujada con instancias. Todas las personas comparten seis mallas
// (camisa con brazos, cadera, piel, pelo y las dos piernas) y cada una solo cambia de color y
// de posición: cien peatones cuestan seis llamadas de dibujo en vez de trescientas, y no se crea
// geometría nueva cada vez que aparece alguien (antes cada peatón armaba la suya y nunca se liberaba).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

const SKIN = ['#8d5a3b', '#a26b47', '#c08a63', '#6e4630', '#d4a27c', '#b47a52', '#9a6240'];
// camisetas: también la amarilla de Barcelona y la azul de Emelec, que se ven en todo Guayaquil
const SHIRT = ['#f4f1e8', '#2d7dd2', '#f2c14e', '#e15554', '#3bb273', '#7768ae', '#ff9f1c', '#ffffff', '#1d3557', '#e84a8a', '#5bc0eb', '#9bc53d', '#f5c400', '#1e4fa3', '#d9d4c5', '#444b55'];
const PANTS = ['#2b2d42', '#3d405b', '#5c4b3a', '#1f4e79', '#6c757d', '#22223b', '#e9e4d8', '#38506b'];
const HAIR = ['#1b1b1b', '#2e1f14', '#3b2a1a', '#555555', '#140d08', '#1b1b1b'];
const KID = ['#ff9f1c', '#e84a8a', '#5bc0eb', '#9bc53d', '#f5c400', '#e15554'];

const colCache = new Map();
const col = (hex) => { let c = colCache.get(hex); if (!c) colCache.set(hex, (c = new THREE.Color(hex))); return c; };
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

export function randomLook(rnd = Math.random, opts = {}) {
  const kid = opts.kid ?? false;
  return {
    shirt: col(opts.shirt || pick(kid ? KID : SHIRT, rnd)),
    pants: col(opts.pants || pick(PANTS, rnd)),
    skin: col(opts.skin || pick(SKIN, rnd)),
    hair: col(opts.hair || pick(HAIR, rnd)),
    // un poco más grandes que en la vida real para que se lean desde la cámara alta (como en actors.js)
    scale: (opts.scale || (kid ? 0.62 + rnd() * 0.1 : 0.95 + rnd() * 0.12)) * 1.45,
  };
}

// piezas en blanco: el color de cada persona llega por instancia y se multiplica con el del vértice
function part(fn) { const b = new Builder(); fn(b); return b.build(); }
const W = '#ffffff';
const GEO = {
  shirt: part((b) => {
    b.addGeometry(PRIM.box, M(0, 1.22, 0, 0.32, 0.62, 0.52), W); // torso
    b.addGeometry(PRIM.box, M(0, 1.2, 0.33, 0.18, 0.6, 0.14), W); // brazos
    b.addGeometry(PRIM.box, M(0, 1.2, -0.33, 0.18, 0.6, 0.14), W);
  }),
  hip: part((b) => b.addGeometry(PRIM.box, M(0, 0.95, 0, 0.3, 0.16, 0.48), W)),
  skin: part((b) => {
    b.addGeometry(PRIM.box, M(0, 1.72, 0, 0.28, 0.3, 0.27), W); // cabeza
    b.addGeometry(PRIM.box, M(0, 0.85, 0.33, 0.14, 0.14, 0.12), W); // manos
    b.addGeometry(PRIM.box, M(0, 0.85, -0.33, 0.14, 0.14, 0.12), W);
  }),
  hair: part((b) => {
    b.addGeometry(PRIM.box, M(-0.02, 1.88, 0, 0.32, 0.08, 0.3), W);
    b.addGeometry(PRIM.box, M(0.14, 1.75, 0, 0.04, 0.06, 0.18), '#6a6a6a'); // ojos (miran a +x), oscuros como el pelo
  }),
  leg: part((b) => {
    b.addGeometry(PRIM.box, M(0, -0.42, 0, 0.2, 0.84, 0.2), W);
    b.addGeometry(PRIM.box, M(0.05, -0.86, 0, 0.3, 0.1, 0.22), '#2a2a2a'); // zapato
  }),
};

const _base = new THREE.Matrix4(), _loc = new THREE.Matrix4(), _out = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const FALL = -Math.PI / 2 + 0.1;

export class Crowd {
  constructor(scene, cap = 128, shadows = false) {
    this.cap = cap;
    this.n = 0;
    this.owners = new Array(cap).fill(null);
    this.colorsDirty = false;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mk = (geo) => {
      const m = new THREE.InstancedMesh(geo, this.mat, cap);
      m.count = 0;
      m.frustumCulled = false; // se mueven todo el tiempo y siempre están cerca del jugador
      m.castShadow = shadows;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, col(W));
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    this.parts = { shirt: mk(GEO.shirt), hip: mk(GEO.hip), skin: mk(GEO.skin), hair: mk(GEO.hair), legL: mk(GEO.leg), legR: mk(GEO.leg) };
    this.list = Object.values(this.parts);
  }

  get full() { return this.n >= this.cap; }

  // agrega una persona; devuelve su asa (o null si ya no cabe nadie)
  add(look) {
    if (this.n >= this.cap) return null;
    const h = { i: this.n++, look };
    this.owners[h.i] = h;
    this.paint(h.i, look);
    return h;
  }

  paint(i, look) {
    const P = this.parts;
    P.shirt.setColorAt(i, look.shirt);
    P.hip.setColorAt(i, look.pants); P.legL.setColorAt(i, look.pants); P.legR.setColorAt(i, look.pants);
    P.skin.setColorAt(i, look.skin);
    P.hair.setColorAt(i, look.hair);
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

  // pone a la persona en (x, y, z) mirando hacia heading (adelante = cos, sin en x, z).
  // swing: vaivén de las piernas; bob: rebote al caminar; fall: 0..1 tendido en el suelo; sit: 0..1 sentado
  pose(h, x, y, z, heading, swing = 0, bob = 0, fall = 0, sit = 0) {
    if (!h || h.i < 0) return;
    const i = h.i, s = h.look.scale, P = this.parts;
    _e.set(0, -heading, fall * FALL, 'YXZ');
    _q.setFromEuler(_e);
    _base.compose(_p.set(x, y + fall * 0.3, z), _q, _s.set(s, s, s));
    const drop = -sit * 0.82;
    _loc.makeTranslation(0, bob + drop, 0);
    _out.multiplyMatrices(_base, _loc);
    P.shirt.setMatrixAt(i, _out); P.hip.setMatrixAt(i, _out); P.skin.setMatrixAt(i, _out); P.hair.setMatrixAt(i, _out);
    const legA = sit * (Math.PI / 2) + (1 - sit) * swing;
    const legB = sit * (Math.PI / 2) - (1 - sit) * swing;
    _loc.makeRotationZ(legA).setPosition(0, 0.9 + drop, 0.12);
    _out.multiplyMatrices(_base, _loc);
    P.legL.setMatrixAt(i, _out);
    _loc.makeRotationZ(legB).setPosition(0, 0.9 + drop, -0.12);
    _out.multiplyMatrices(_base, _loc);
    P.legR.setMatrixAt(i, _out);
  }

  // una vez por cuadro, después de mover a todos
  flush() {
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
