// Los perros que sacan a pasear los vecinos de las urbanizaciones de La Aurora (Oswaldo: "las personas suelen caminar
// paseando a sus perros de diferentes razas"). Cada raza es una malla de instancias con su forma y sus colores; las
// patas son una sola malla para todos (se mueven al paso); la correa va de la mano del dueño al collar. El perro va
// un poco adelante y a la derecha, se queda oliendo algo y alcanza al dueño cuando la correa se estira.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { pisoEn } from './suelo.js';

// L largo del cuerpo, H alto a la cruz, A ancho; c pelaje, c2 segundo color (panza, máscara o manto), o orejas,
// cola: 'up' parada, 'curl' enroscada, 'down' caída, 'none'; peludo: copa esponjosa (poodle)
export const RAZAS = [
  { k: 'labrador', L: 0.82, H: 0.56, A: 0.3, c: '#d9b878', c2: '#cfa864', o: 'flop', cola: 'down' },
  { k: 'labradorNegro', L: 0.82, H: 0.56, A: 0.3, c: '#2a2624', c2: '#232020', o: 'flop', cola: 'down' },
  { k: 'golden', L: 0.84, H: 0.58, A: 0.31, c: '#c8893c', c2: '#e0aa5e', o: 'flop', cola: 'down', peludo: true },
  { k: 'pastor', L: 0.9, H: 0.6, A: 0.3, c: '#a86b34', c2: '#2a2420', o: 'up', cola: 'down', manto: true },
  { k: 'husky', L: 0.8, H: 0.55, A: 0.3, c: '#8b8f95', c2: '#efefec', o: 'up', cola: 'curl' },
  { k: 'beagle', L: 0.58, H: 0.38, A: 0.24, c: '#a8642c', c2: '#f0ece4', o: 'flop', cola: 'up', manto: true },
  { k: 'schnauzer', L: 0.5, H: 0.36, A: 0.22, c: '#7f7f7f', c2: '#cfcfcf', o: 'up', cola: 'up', barba: true },
  { k: 'bulldog', L: 0.46, H: 0.3, A: 0.28, c: '#c9a27a', c2: '#2b2520', o: 'bat', cola: 'none', chato: true },
  { k: 'pug', L: 0.42, H: 0.28, A: 0.25, c: '#d9bf92', c2: '#2b2520', o: 'flop', cola: 'curl', chato: true },
  { k: 'poodle', L: 0.42, H: 0.34, A: 0.2, c: '#f3f0e8', c2: '#f3f0e8', o: 'flop', cola: 'up', peludo: true },
  { k: 'chihuahua', L: 0.3, H: 0.2, A: 0.14, c: '#d6a463', c2: '#efd9b3', o: 'big', cola: 'up' },
  { k: 'mestizo', L: 0.66, H: 0.46, A: 0.26, c: '#7a5233', c2: '#e8dcc8', o: 'flop', cola: 'down' },
];
const NOSE = '#1d1a19', EYE = '#141210';

// el cuerpo de una raza en su sitio: x adelante, y arriba, el suelo en y = 0 (sin las patas)
function bodyGeo(r) {
  const b = new Builder(), { L, H, A, c, c2 } = r, yb = H * 0.72, bh = H * 0.36;
  // el tronco y el pecho
  b.addGeometry(PRIM.sphere, M(0, yb, 0, L, bh, A * 1.05), c);
  b.addGeometry(PRIM.sphere, M(L * 0.3, yb + bh * 0.05, 0, L * 0.45, bh * 1.15, A * 1.08), c);
  b.addGeometry(PRIM.sphere, M(L * 0.05, yb - bh * 0.3, 0, L * 0.7, bh * 0.45, A * 0.8), c2);
  if (r.manto) b.addGeometry(PRIM.sphere, M(-L * 0.05, yb + bh * 0.28, 0, L * 0.72, bh * 0.5, A * 0.95), r.k === 'pastor' ? c2 : '#2a2420');
  if (r.peludo) for (const x of [-0.3, 0.35]) b.addGeometry(PRIM.sphere, M(L * x, yb + bh * 0.1, 0, L * 0.45, bh * 1.2, A * 1.2), c);
  // el cuello y la cabeza
  const hx = L * 0.52, hy = H * 0.98, hs = Math.max(0.12, A * 0.85);
  b.addGeometry(PRIM.cyl8, M(L * 0.42, H * 0.86, 0, hs * 0.7, H * 0.25, hs * 0.75, 0, 0, -0.6), c);
  b.addGeometry(PRIM.sphere, M(hx, hy, 0, hs * 1.05, hs * 0.95, hs * 0.95), c);
  const sn = r.chato ? 0.28 : 0.62;
  b.addGeometry(PRIM.box, M(hx + hs * (0.4 + sn * 0.45), hy - hs * 0.18, 0, hs * sn, hs * 0.42, hs * 0.5), r.chato ? c2 : c);
  b.addGeometry(PRIM.sphere, M(hx + hs * (0.42 + sn * 0.9), hy - hs * 0.1, 0, hs * 0.2, hs * 0.18, hs * 0.22), NOSE);
  if (r.barba) b.addGeometry(PRIM.box, M(hx + hs * 0.65, hy - hs * 0.45, 0, hs * 0.55, hs * 0.35, hs * 0.45), c2);
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.sphere, M(hx + hs * 0.38, hy + hs * 0.12, s * hs * 0.3, hs * 0.14, hs * 0.14, hs * 0.14), EYE);
    // las orejas
    if (r.o === 'up') b.addGeometry(PRIM.cone4, M(hx - hs * 0.1, hy + hs * 0.6, s * hs * 0.3, hs * 0.38, hs * 0.65, hs * 0.18, 0, 0, s * 0.15), c);
    else if (r.o === 'bat' || r.o === 'big') b.addGeometry(PRIM.cone4, M(hx - hs * 0.05, hy + hs * 0.62, s * hs * 0.38, hs * 0.55, hs * 0.75, hs * 0.2, 0, s * 0.35, 0), c);
    else b.addGeometry(PRIM.box, M(hx - hs * 0.05, hy - hs * 0.15, s * hs * 0.5, hs * 0.38, hs * 0.75, hs * 0.1, 0, s * 0.15, 0), r.peludo ? c : r.k === 'beagle' ? '#6e3e1c' : c);
  }
  // el collar
  b.addGeometry(PRIM.cyl8, M(L * 0.4, H * 0.86, 0, hs * 0.8, 0.04, hs * 0.85, 0, 0, -0.6), '#c0392b');
  // la cola
  if (r.cola === 'up') b.addGeometry(PRIM.cyl6, M(-L * 0.52, yb + bh * 0.55, 0, 0.05, H * 0.4, 0.05, 0, 0, 0.5), r.k === 'beagle' ? '#f0ece4' : c);
  else if (r.cola === 'curl') b.addGeometry(PRIM.sphere, M(-L * 0.42, yb + bh * 0.75, 0, A * 0.55, A * 0.45, A * 0.4), c);
  else if (r.cola === 'down') b.addGeometry(PRIM.cyl6, M(-L * 0.56, yb - bh * 0.05, 0, 0.06, H * 0.45, 0.06, 0, 0, -0.55), c);
  if (r.peludo && r.k === 'poodle') b.addGeometry(PRIM.sphere, M(-L * 0.62, yb + bh * 0.9, 0, 0.12, 0.12, 0.12), c);
  return b.build();
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export function nuevoPerro(rnd = Math.random) {
  return { r: Math.floor(rnd() * RAZAS.length), x: null, z: null, ry: 0, ph: rnd(), sniff: 0, ox: 0.4, oz: 1.2, t: rnd() * 5, sp: 0 };
}

export class Perros {
  constructor(scene, cap = 16, shadows = false) {
    this.cap = cap;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.bodies = RAZAS.map((r) => {
      const m = new THREE.InstancedMesh(bodyGeo(r), mat, cap);
      m.count = 0; m.frustumCulled = false; m.castShadow = shadows;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    });
    // una pata: de la cadera (y = 0) hacia abajo, con su pie
    const lb = new Builder();
    lb.addGeometry(PRIM.box, M(0, -0.5, 0, 1, 1, 1), '#ffffff');
    this.legs = new THREE.InstancedMesh(lb.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), cap * 4);
    this.legs.count = 0; this.legs.frustumCulled = false; this.legs.castShadow = shadows;
    this.legs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.legs.setColorAt(0, _c.set('#ffffff'));
    this.legs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.legs);
    // las correas: dos tramos con su caída
    this.lpos = new Float32Array(cap * 4 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.lpos, 3).setUsage(THREE.DynamicDrawUsage));
    this.leash = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#7a1f2b' }));
    this.leash.frustumCulled = false;
    scene.add(this.leash);
    this.list = [...this.bodies, this.legs, this.leash];
    for (const m of this.list) m.userData.recibeFaros = true; // look.js
    this.begin();
  }

  begin() { this.cnt = new Array(RAZAS.length).fill(0); this.nl = 0; this.nleash = 0; }

  // mueve y dibuja el perro d del dueño que está en (px, pz) mirando hacia heading; hand: la mano con la correa
  put(d, px, pz, heading, hand, moving, dt) {
    const r = RAZAS[d.r], i = this.cnt[d.r];
    if (i >= this.cap || this.nleash >= this.cap) return;
    const fx = Math.cos(heading), fz = Math.sin(heading), rx = -fz, rz = fx;
    // a dónde quiere ir: adelante y a la derecha del dueño; a ratos se queda oliendo
    d.t -= dt;
    if (d.t <= 0) { d.t = 2 + Math.random() * 4; d.ox = 0.2 + Math.random() * 0.7; d.oz = 0.6 + Math.random() * 1.2; d.sniff = Math.random() < 0.3 ? 1.5 + Math.random() * 2 : 0; }
    if (d.x == null) { d.x = px + fx * d.oz + rx * d.ox; d.z = pz + fz * d.oz + rz * d.ox; d.ry = heading; }
    d.sniff = Math.max(0, d.sniff - dt);
    const tx = px + fx * d.oz + rx * d.ox, tz = pz + fz * d.oz + rz * d.ox;
    let mx = tx - d.x, mz = tz - d.z, dist = Math.hypot(mx, mz);
    let sp = 0;
    if (dist > 0.15 && !(d.sniff > 0 && dist < 1.4)) sp = Math.min(3.2, dist * 2.2 + (moving ? 0.6 : 0));
    // la correa no deja que se aleje más de 1,9 m de la mano
    const hx = hand ? hand[0] : px + rx * 0.3, hz = hand ? hand[2] : pz + rz * 0.3, hy = hand ? hand[1] : heightAt(px, pz) + 0.85;
    d.sp += (sp - d.sp) * Math.min(1, dt * 6);
    if (dist > 1e-3) { d.x += (mx / dist) * Math.min(dist, d.sp * dt); d.z += (mz / dist) * Math.min(dist, d.sp * dt); }
    let lx = d.x - hx, lz = d.z - hz;
    const ll = Math.hypot(lx, lz);
    if (ll > 1.9) { d.x = hx + (lx / ll) * 1.9; d.z = hz + (lz / ll) * 1.9; lx = d.x - hx; lz = d.z - hz; }
    if (d.sp > 0.2 && dist > 0.05) { const want = Math.atan2(mz, mx); let a = want - d.ry; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; d.ry += a * Math.min(1, dt * 7); }
    const piso = pisoEn(d.x, d.z);
    d.y = d.y == null || Math.abs(piso - d.y) > 1 ? piso : d.y + (piso - d.y) * Math.min(1, dt * 12); // sobre la vereda, y sube el bordillo sin saltos
    const y = d.y, stride = r.L * 1.1;
    d.ph = (d.ph + (d.sp / stride) * dt) % 1;
    const sw = Math.sin(d.ph * Math.PI * 2) * Math.min(0.55, d.sp * 0.35), bob = Math.abs(Math.cos(d.ph * Math.PI * 2)) * Math.min(0.03, d.sp * 0.02);
    const sniffDip = d.sniff > 0 && d.sp < 0.3 ? 0.12 : 0;
    // el cuerpo (rx: agacha la cabeza oliendo)
    _e.set(0, -d.ry, -sniffDip);
    _m.compose(_p.set(d.x, y + bob, d.z), _q.setFromEuler(_e), _s.set(1, 1, 1));
    this.bodies[d.r].setMatrixAt(i, _m);
    this.cnt[d.r]++;
    // las patas: adelante y atrás, alternadas
    const legH = r.H * 0.6, w = Math.max(0.05, r.A * 0.28), cy = Math.cos(d.ry), sy = Math.sin(d.ry);
    _c.set(r.c);
    for (const [ax, az, ph] of [[0.33, 0.55, 0], [0.33, -0.55, 0.5], [-0.33, 0.55, 0.5], [-0.33, -0.55, 0]]) {
      if (this.nl >= this.cap * 4) break;
      const lx0 = r.L * ax, lz0 = r.A * az, wx = d.x + lx0 * cy - lz0 * sy, wz = d.z + lx0 * sy + lz0 * cy;
      const s = ph ? -sw : sw;
      _e.set(0, -d.ry, s);
      _m.compose(_p.set(wx, y + legH + bob, wz), _q.setFromEuler(_e), _s.set(w, legH, w));
      this.legs.setMatrixAt(this.nl, _m);
      this.legs.setColorAt(this.nl, _c);
      this.nl++;
    }
    // la correa: de la mano al collar, con su caída en el medio
    const cx = d.x + Math.cos(d.ry) * r.L * 0.42, cz = d.z + Math.sin(d.ry) * r.L * 0.42, cyy = y + r.H * 0.86;
    const span = Math.hypot(cx - hx, cz - hz), sag = Math.max(0, 0.5 - span * 0.22);
    const mxp = (hx + cx) / 2, myp = (hy + cyy) / 2 - sag, mzp = (hz + cz) / 2, o = this.nleash * 12, P = this.lpos;
    P[o] = hx; P[o + 1] = hy; P[o + 2] = hz; P[o + 3] = mxp; P[o + 4] = myp; P[o + 5] = mzp;
    P[o + 6] = mxp; P[o + 7] = myp; P[o + 8] = mzp; P[o + 9] = cx; P[o + 10] = cyy; P[o + 11] = cz;
    this.nleash++;
  }

  end() {
    this.bodies.forEach((m, k) => { m.count = this.cnt[k]; m.instanceMatrix.needsUpdate = true; });
    this.legs.count = this.nl;
    this.legs.instanceMatrix.needsUpdate = true;
    if (this.legs.instanceColor) this.legs.instanceColor.needsUpdate = true;
    const g = this.leash.geometry;
    g.setDrawRange(0, this.nleash * 4);
    g.attributes.position.needsUpdate = true;
  }
}
