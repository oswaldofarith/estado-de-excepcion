// Bosque tropical de los cerros protegidos: Cerro Blanco, Cerro Azul, San Eduardo, Cerro Paraíso y Cerro Colorado.
// La máscara (data/bosque.json, de pipeline/build-bosque.mjs) marca celdas de 10 m; en cada una va un árbol con un
// desvío al azar, y el suelo debajo se pinta de hojarasca. Las copas se tocan, así que de lejos el cerro se ve
// cerrado de verde, como en las imágenes satelitales.
//
// Rendimiento (pensado para el celular): un árbol por celda dentro de los cuadros cargados, en tres niveles:
//   - cerca (hasta near): cuatro especies con detalle, matas al pie y sombra; una malla con instancias por especie;
//   - medio (hasta mid): tronco y copa simples, una sola malla con instancias (el color de cada una da la especie);
//   - lejos (el resto de los cuadros cargados): solo una copa de 12 triángulos; en el celular, la mitad de los
//     árboles con la copa más ancha.
// Son seis llamadas de dibujo en total. El viento y las copas transparentes sobre el jugador son los de trees.js
// (mismo material), y el reparto entre niveles se rehace cada vez que el jugador se mueve unos metros.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { esMovil } from './equipo.js';
import { heightAt } from './terrain.js';

const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

// ---------------------------------------------------------------- piezas
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _D = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const cyls = new Map();
const cylGeo = (seg) => cyls.get(seg) || cyls.set(seg, new THREE.CylinderGeometry(1, 1, 1, seg, 1, true)).get(seg);
// tronco o rama de a a c, radio r0 abajo y r1 arriba (cilindro abierto, escalado en cada extremo)
function limb(b, a, c, r0, r1, col, seg = 6) {
  _A.set(a[0], a[1], a[2]); _B.set(c[0], c[1], c[2]);
  _D.subVectors(_B, _A);
  const L = _D.length();
  _q.setFromUnitVectors(_Y, _D.normalize());
  _m.compose(_A.add(_B).multiplyScalar(0.5), _q, _s.set(1, L, 1));
  const g = cylGeo(seg), base = b.count;
  b.addGeometry(g, _m, col);
  // abajo más grueso que arriba: se corrige el radio de cada vértice según su altura en el cilindro
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, r = r0 + (r1 - r0) * t, k = (base + i) * 3;
    const cx = a[0] + (c[0] - a[0]) * t, cy = a[1] + (c[1] - a[1]) * t, cz = a[2] + (c[2] - a[2]) * t;
    b.pos[k] = cx + (b.pos[k] - cx) * r; b.pos[k + 1] = cy + (b.pos[k + 1] - cy) * r; b.pos[k + 2] = cz + (b.pos[k + 2] - cz) * r;
  }
}
const blob = (b, x, y, z, sx, sy, sz, col, hi, ry = 0) => b.addGeometry(hi ? PRIM.sphere : PRIM.ico, M(x, y, z, sx, sy, sz, ry), col);
// copa lejana: bipirámide hexagonal achatada (12 triángulos)
function dome(b, y0, y1, ym, r, col) {
  const c = new THREE.Color(col), top = b.vert(0, y1, 0, 0, 1, 0, c), bot = b.vert(0, y0, 0, 0, -1, 0, c), ring = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ring.push(b.vert(Math.cos(a) * r, ym, Math.sin(a) * r, Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8, c));
  }
  for (let k = 0; k < 6; k++) { const a = ring[k], n = ring[(k + 1) % 6]; b.tri(top, n, a); b.tri(bot, a, n); }
}

// ---------------------------------------------------------------- las especies del bosque seco tropical
// h0: altura desde la que se mece; top: altura de la copa; amp: vaivén de la punta (m)
const TRUNK = '#6b5d4c', TRUNK_D = '#57493b', TRUNK_G = '#8a8a78';
const SPECIES = [
  {
    key: 'laurel', name: 'Laurel y beldaco (copa ancha)', h0: 4, top: 13, amp: 0.25,
    build(b) {
      limb(b, [0, 0, 0], [0.3, 7, 0], 0.45, 0.3, TRUNK, 7);
      for (const [x, z] of [[2.6, 0.8], [-2.2, 1.6], [0.2, -2.6]]) limb(b, [0.3, 6.2, 0], [x, 9.4, z], 0.22, 0.12, TRUNK, 5);
      blob(b, 0, 10.2, 0, 10.5, 5.4, 10.5, '#2f612b', true);
      blob(b, 2.6, 11.4, 1, 6, 4, 6, '#3b6f31', false, 0.6);
      blob(b, -2.4, 11, 1.6, 5.6, 3.6, 5.6, '#2a5628', false, 1.4);
      blob(b, 0.4, 12.4, -2, 5, 3.2, 5, '#40753a', false, 2.2);
    },
  },
  {
    key: 'ceibo', name: 'Ceibo (tronco de botella, copa en sombrilla)', h0: 8, top: 18, amp: 0.3,
    build(b) {
      limb(b, [0, 0, 0], [0, 2.5, 0], 1.05, 0.95, TRUNK_G, 8);
      limb(b, [0, 2.5, 0], [0, 11, 0], 0.95, 0.42, TRUNK_G, 8);
      for (const [x, z] of [[4.4, 0.8], [-3.6, 2.6], [0.4, -4.4], [-1.8, -2.4]]) limb(b, [0, 10.4, 0], [x, 14.6, z], 0.3, 0.14, TRUNK_G, 5);
      blob(b, 0, 15.6, 0, 14, 3.6, 14, '#4a7b37', true);
      blob(b, 3.4, 16.4, 1.4, 6.5, 2.6, 6.5, '#55843c', false, 0.3);
      blob(b, -3.2, 16.2, -1.8, 6, 2.4, 6, '#3f6f31', false, 1.1);
    },
  },
  {
    key: 'guayacan', name: 'Guayacán y pechiche (copa alta en pisos)', h0: 5, top: 16, amp: 0.3,
    build(b) {
      limb(b, [0, 0, 0], [-0.3, 12, 0.2], 0.36, 0.2, TRUNK_D, 6);
      for (const [x, y, z] of [[2.2, 9, 1], [-2, 10, -1.2], [1, 12.4, -1.8]]) limb(b, [-0.2, y - 2, 0.1], [x, y, z], 0.16, 0.08, TRUNK_D, 5);
      blob(b, 0, 10.4, 0, 8, 4.8, 8, '#33602c', true);
      blob(b, -0.4, 13.8, 0.2, 6, 4.2, 6, '#3c6a30', true, 0.5);
      blob(b, 2.4, 9.6, 1.2, 4.4, 3, 4.4, '#2d5a29', false, 1.2);
    },
  },
  {
    key: 'higueron', name: 'Higuerón y matapalo (domo oscuro)', h0: 3, top: 11, amp: 0.2,
    build(b) {
      limb(b, [0, 0, 0], [0, 4.6, 0], 0.7, 0.5, TRUNK_D, 7);
      for (const [x, z] of [[1.2, 0.5], [-1, 0.9], [0.2, -1.2]]) limb(b, [x * 1.4, 0, z * 1.4], [x * 0.4, 3.6, z * 0.4], 0.24, 0.16, TRUNK_D, 4); // raíces tabulares
      blob(b, 0, 7.6, 0, 11.5, 7.6, 11.5, '#244f25', true);
      blob(b, 2.2, 9.4, -1, 6, 4.4, 6, '#2c5a2a', false, 0.9);
      blob(b, -2.6, 8.8, 1.8, 5.4, 3.8, 5.4, '#1f4721', false, 2);
    },
  },
];
// matas del sotobosque al pie de cada árbol cercano (y una en los de distancia media)
function understory(b, hi) {
  blob(b, 3.1, 0.9, 1.2, 3.4, 2.2, 3.4, '#3d6a2f', false, 0.4);
  if (hi) {
    blob(b, -2.4, 0.7, -2.6, 2.8, 1.7, 2.8, '#345f2a', false, 1.3);
    // un arbolito joven
    limb(b, [-3, 0, 2.4], [-3.1, 3.4, 2.5], 0.09, 0.06, TRUNK, 4);
    blob(b, -3.1, 3.8, 2.5, 2.6, 2.2, 2.6, '#4a7a36', false, 2.1);
  }
}
function midGeo() {
  const b = new Builder();
  limb(b, [0, 0, 0], [0, 8, 0], 0.4, 0.26, TRUNK, 5);
  blob(b, 0, 10.4, 0, 11, 6.6, 11, '#336430', false);
  understory(b, false);
  return b;
}
function farGeo() {
  const b = new Builder();
  dome(b, 6.4, 14.2, 10, 6.4, '#336430');
  return b;
}
function withSway(b, h0, top, amp) {
  const g = b.build();
  g.deleteAttribute('uv');
  const p = g.attributes.position, sw = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), w = Math.min(1, Math.max(0, (y - h0) / (top - h0)));
    sw[i] = y < 0.3 ? 0 : amp * Math.pow(w, 1.4);
  }
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  return g;
}
// tonos de cada árbol (multiplican el color del modelo): verdes distintos y algunos que ya botaron hojas (oliva)
const TINTS = [[1, 1, 1], [0.9, 0.95, 0.88], [1.08, 1.06, 0.95], [0.86, 0.9, 0.95], [1.15, 1.1, 0.9], [0.95, 1.04, 0.9], [1.3, 1.12, 0.78], [1.25, 1.05, 0.8]];
// tinte de cada especie en el nivel medio y lejano (que comparten un solo modelo)
const SP_TINT = [[0.95, 0.98, 0.95], [1.22, 1.12, 1], [1.02, 1.02, 0.96], [0.78, 0.86, 0.85]];
// hojarasca del suelo del bosque
export const FLOOR = [new THREE.Color('#3f5430'), new THREE.Color('#465a33'), new THREE.Color('#3a4c2c'), new THREE.Color('#4b5a35')];
export const FAR_GREEN = new THREE.Color('#355a2c');

const _mat4 = new THREE.Matrix4(), _pos = new THREE.Vector3(), _quat = new THREE.Quaternion(), _scl = new THREE.Vector3(), _eul = new THREE.Euler();

export class Bosque {
  // shared: { mat, depth } de trees.js (mismo viento y copas transparentes)
  constructor(scene, { lowSpec, shared } = {}) {
    this.scene = scene;
    if (lowSpec === undefined) lowSpec = esMovil || navigator.hardwareConcurrency <= 4;
    this.lowSpec = lowSpec;
    this.near = lowSpec ? 50 : 85;
    this.mid = lowSpec ? 140 : 220;
    this.mat = shared.mat; this.depth = shared.depth;
    this.data = null;
    this.bitsCache = new Map();
    this.geo = {
      near: SPECIES.map((s) => { const b = new Builder(); s.build(b); understory(b, true); return withSway(b, s.h0, s.top, s.amp); }),
      mid: withSway(midGeo(), 4, 14, 0.25),
      far: withSway(farGeo(), 6, 14, 0.25),
    };
    this.ims = { near: this.geo.near.map((g) => this.makeIM(g, 64, true)), mid: this.makeIM(this.geo.mid, 256, false), far: this.makeIM(this.geo.far, 512, false) };
    this.chunks = new Map(); // clave -> { n, sp, m, c, xz, far }
    this.dirty = false;
    this.cx = 1e9; this.cz = 1e9;
  }

  async init(base) {
    try {
      const r = await fetch(base + 'bosque.json');
      if (r.ok) this.data = await r.json();
    } catch (e) { /* sin máscara: no hay bosque */ }
  }

  makeIM(geo, cap, near) {
    const im = new THREE.InstancedMesh(geo, this.mat, cap);
    im.count = 0;
    im.visible = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.castShadow = near;
    im.receiveShadow = near;
    im.customDepthMaterial = this.depth;
    im.matrixAutoUpdate = false;
    im.userData.cap = cap;
    this.scene.add(im);
    return im;
  }

  grow(im, need, near) {
    if (need <= im.userData.cap) return im;
    let cap = im.userData.cap;
    while (cap < need) cap *= 2;
    this.scene.remove(im);
    im.dispose();
    return this.makeIM(im.geometry, cap, near);
  }

  // ------------------------------------------------ la máscara
  bits(key) {
    if (!this.data) return null;
    let b = this.bitsCache.get(key);
    if (b === undefined) {
      const e = this.data.chunks[key];
      b = null;
      if (e) {
        const n = this.data.n, bin = atob(e[1]);
        b = new Uint8Array(n * n);
        for (let k = 0; k < n * n; k++) b[k] = (bin.charCodeAt(k >> 3) >> (k & 7)) & 1;
      }
      this.bitsCache.set(key, b);
    }
    return b;
  }
  // ¿hay bosque en este punto?
  has(x, z) {
    if (!this.data) return false;
    const C = this.data.cell * this.data.n, i = Math.floor(x / C), j = Math.floor(z / C);
    const b = this.bits(i + '_' + j);
    if (!b) return false;
    const n = this.data.n, q = Math.min(n - 1, Math.floor((x - i * C) / this.data.cell)), r = Math.min(n - 1, Math.floor((z - j * C) / this.data.cell));
    return b[r * n + q] === 1;
  }

  // suelo de hojarasca en un cuadro plano: una franja por cada tramo de celdas seguidas en una fila
  ground(b, key, x0, z0, skip) {
    const on = this.bits(key);
    if (!on) return;
    const n = this.data.n, S = this.data.cell;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; ) {
        if (!on[r * n + c] || skip(x0 + (c + 0.5) * S, z0 + (r + 0.5) * S)) { c++; continue; }
        let e = c + 1;
        while (e < n && on[r * n + e] && !skip(x0 + (e + 0.5) * S, z0 + (r + 0.5) * S)) e++;
        const xa = x0 + c * S, za = z0 + r * S, zb = z0 + (r + 1) * S;
        const base = b.count;
        for (let k = 0; k <= e - c; k++) {
          const x = xa + k * S;
          b.vert(x, 0.04, za, 0, 1, 0, FLOOR[Math.floor(hash2(x, za) * 4)]);
          b.vert(x, 0.04, zb, 0, 1, 0, FLOOR[Math.floor(hash2(x, zb) * 4)]);
        }
        for (let k = 0; k < e - c; k++) { const i = base + k * 2; b.tri(i, i + 1, i + 3); b.tri(i, i + 3, i + 2); }
        c = e;
      }
    }
  }

  // ------------------------------------------------ los árboles de un cuadro
  plant(world, ch) {
    const on = this.bits(ch.key);
    if (!on) { this.removeChunk(ch.key); return; }
    const n = this.data.n, S = this.data.cell, x0 = ch.i * S * n, z0 = ch.j * S * n;
    const ex = world.exclusions ? world.exclusions.filter((e) => e.x + e.r > x0 - 10 && e.x - e.r < x0 + S * n + 10 && e.z + e.r > z0 - 10 && e.z - e.r < z0 + S * n + 10) : [];
    const clear = world.treeClear ? world.treeClear.filter((e) => e.x + e.r > x0 - 10 && e.x - e.r < x0 + S * n + 10 && e.z + e.r > z0 - 10 && e.z - e.r < z0 + S * n + 10) : [];
    const out = [];
    for (let k = 0; k < n * n; k++) {
      if (!on[k]) continue;
      const cx = x0 + ((k % n) + 0.5) * S, cz = z0 + (Math.floor(k / n) + 0.5) * S;
      const h = hash2(cx * 0.71, cz * 1.31), h2 = hash2(cz * 0.37 + 5.1, cx * 0.53);
      const x = cx + (h - 0.5) * 6.5, z = cz + (h2 - 0.5) * 6.5;
      if (ex.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || world.isExcluded(x, z))) || clear.some((e) => Math.hypot(x - e.x, z - e.z) < e.r)) continue;
      if (world.elev && world.elev.estorba(x, z, 4)) continue; // atravesaría la losa de un paso o taparía la boca de un túnel
      // especie: más ceibos arriba en la loma, más higuerones en las quebradas
      const y = heightAt(x, z), hs = hash2(x * 1.9 + 0.7, z * 2.3);
      const sp = hs < 0.36 ? 0 : hs < 0.36 + Math.min(0.3, 0.12 + y / 600) ? 1 : hs < 0.8 ? 2 : 3;
      out.push(sp, x, y - 0.15, z, 0.78 + hash2(z * 3.1, x * 0.9) * 0.5);
    }
    this.setChunk(ch.key, out);
  }

  setChunk(key, out) {
    const n = out.length / 5;
    if (!n) { this.removeChunk(key); return; }
    const sp = new Uint8Array(n), m = new Float32Array(n * 16), c = new Float32Array(n * 3), xz = new Float32Array(n * 2), half = new Uint8Array(n);
    const mf = new Float32Array(n * 16); // en el celular, los lejanos que quedan llevan la copa más ancha
    for (let i = 0; i < n; i++) {
      const k = out[i * 5], x = out[i * 5 + 1], y = out[i * 5 + 2], z = out[i * 5 + 3], s = out[i * 5 + 4];
      const h = hash2(x * 0.37, z * 1.13);
      _quat.setFromEuler(_eul.set(0, h * Math.PI * 2, 0));
      _mat4.compose(_pos.set(x, y, z), _quat, _scl.set(s, s * (0.9 + h * 0.2), s));
      _mat4.toArray(m, i * 16);
      const w = this.lowSpec ? 1.38 : 1;
      _mat4.compose(_pos.set(x, y, z), _quat, _scl.set(s * w, s * (0.9 + h * 0.2), s * w));
      _mat4.toArray(mf, i * 16);
      sp[i] = k;
      const t = TINTS[Math.floor(hash2(z * 0.13, x * 0.29) * TINTS.length)], v = 0.92 + hash2(z, x) * 0.16;
      c[i * 3] = t[0] * v; c[i * 3 + 1] = t[1] * v; c[i * 3 + 2] = t[2] * v;
      xz[i * 2] = x; xz[i * 2 + 1] = z;
      half[i] = hash2(x * 0.11, z * 0.17) < 0.5 ? 1 : 0;
    }
    this.chunks.set(key, { n, sp, m, mf, c, xz, half });
    this.dirty = true;
  }

  removeChunk(key) {
    if (this.chunks.delete(key)) this.dirty = true;
  }

  // ------------------------------------------------ cada cuadro
  update(px, pz) {
    if (this.dirty || Math.abs(px - this.cx) > 15 || Math.abs(pz - this.cz) > 15) this.rebuild(px, pz);
  }

  rebuild(px, pz) {
    this.dirty = false;
    this.cx = px; this.cz = pz;
    const K = SPECIES.length, nearC = new Array(K).fill(0);
    let midC = 0, farC = 0;
    const N2 = this.near * this.near, M2 = this.mid * this.mid;
    const lvl = [];
    for (const e of this.chunks.values()) {
      const l = new Uint8Array(e.n); // 0 cerca, 1 medio, 2 lejos, 3 nada
      for (let i = 0; i < e.n; i++) {
        const dx = e.xz[i * 2] - px, dz = e.xz[i * 2 + 1] - pz, d2 = dx * dx + dz * dz;
        if (d2 < N2) { l[i] = 0; nearC[e.sp[i]]++; } else if (d2 < M2) { l[i] = 1; midC++; } else if (this.lowSpec && e.half[i]) l[i] = 3; else { l[i] = 2; farC++; }
      }
      lvl.push(l);
    }
    const near = this.ims.near.map((im, k) => (this.ims.near[k] = this.grow(im, nearC[k], true)));
    const mid = (this.ims.mid = this.grow(this.ims.mid, midC, false)), far = (this.ims.far = this.grow(this.ims.far, farC, false));
    const ni = new Array(K).fill(0);
    let mi = 0, fi = 0, q = 0;
    for (const e of this.chunks.values()) {
      const l = lvl[q++];
      for (let i = 0; i < e.n; i++) {
        let im, j, mat = e.m, tint = null;
        if (l[i] === 0) { im = near[e.sp[i]]; j = ni[e.sp[i]]++; }
        else if (l[i] === 1) { im = mid; j = mi++; tint = SP_TINT[e.sp[i]]; }
        else if (l[i] === 2) { im = far; j = fi++; tint = SP_TINT[e.sp[i]]; mat = e.mf; }
        else continue;
        im.instanceMatrix.array.set(mat.subarray(i * 16, i * 16 + 16), j * 16);
        const a = im.instanceColor.array, o = j * 3;
        if (tint) { a[o] = e.c[i * 3] * tint[0]; a[o + 1] = e.c[i * 3 + 1] * tint[1]; a[o + 2] = e.c[i * 3 + 2] * tint[2]; }
        else a.set(e.c.subarray(i * 3, i * 3 + 3), o);
      }
    }
    const fin = (im, n) => { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; };
    near.forEach((im, k) => fin(im, ni[k]));
    fin(mid, mi); fin(far, fi);
  }

  // ------------------------------------------------ para probar (__gye.world.bosque.stats())
  stats() {
    let total = 0;
    for (const e of this.chunks.values()) total += e.n;
    const tri = (g) => g.index.count / 3;
    const near = this.ims.near.reduce((s, im) => s + im.count, 0);
    const trisNear = this.ims.near.reduce((s, im, k) => s + im.count * tri(this.geo.near[k]), 0);
    return {
      chunks: this.chunks.size, total, near, mid: this.ims.mid.count, far: this.ims.far.count,
      tris: Math.round(trisNear + this.ims.mid.count * tri(this.geo.mid) + this.ims.far.count * tri(this.geo.far)),
      model: { near: this.geo.near.map(tri), mid: tri(this.geo.mid), far: tri(this.geo.far) },
      draws: this.ims.near.filter((im) => im.visible).length + (this.ims.mid.visible ? 1 : 0) + (this.ims.far.visible ? 1 : 0),
    };
  }
}

export { SPECIES };
