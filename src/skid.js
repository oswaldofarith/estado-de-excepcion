// Marcas de llanta que dejan TODOS los vehículos cuando derrapan o frenan en seco: el del jugador, el tráfico, la policía,
// los bomberos y las ambulancias. Se van borrando solas en un par de minutos.
//
// Es una sola malla con un búfer circular (una llamada de dibujo): cada tramo nuevo empieza en los mismos dos puntos donde
// terminó el anterior, así la huella sale continua, dobla con la curva y sigue el piso dibujado en lomas y puentes.
import * as THREE from 'three';
import { groundY } from './suelo.js';
import { heightAt } from './terrain.js';

const VIDA = 140; // s hasta que desaparece
const LEJOS = 150; // m: más allá no se marcan
const SUBE = 0.022;
const T = { value: 0 };
const MOTO = new Set(['moto']);

// dibujo de la goma: hombros cargados y centro flojo, con vetas a lo largo
function goma() {
  const W = 32, H = 64, d = new Uint8Array(W * H * 4);
  let k = 77;
  const r = () => (k = (k * 16807) % 2147483647) / 2147483647, veta = Array.from({ length: W }, r);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs((x + 0.5) / W - 0.5), h = Math.exp(-(((u - 0.27) / 0.12) ** 2)), m = u < 0.3 ? 0.5 : 0, b = Math.min(1, (0.5 - u) / 0.09);
    const a = Math.max(h, m) * b * (0.65 + 0.5 * veta[x]) * (0.8 + 0.4 * r());
    d.set([20, 20, 21, Math.max(0, Math.min(255, a * 255))], (y * W + x) * 4);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

export class Skids {
  constructor(scene, { lowSpec = false } = {}) {
    const N = this.N = lowSpec ? 700 : 1800;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(N * 8), 2).setUsage(THREE.DynamicDrawUsage);
    this.dat = new THREE.BufferAttribute(new Float32Array(N * 8).fill(-1e4), 2).setUsage(THREE.DynamicDrawUsage); // cuándo nació, qué tan cargada
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv); g.setAttribute('aGoma', this.dat);
    const idx = new Uint16Array(N * 6);
    for (let i = 0; i < N; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    const mat = new THREE.MeshBasicMaterial({ map: goma(), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uGomaT = T;
      sh.vertexShader = 'attribute vec2 aGoma;\nuniform float uGomaT;\nvarying float vGoma;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vGoma = aGoma.y * (1.0 - smoothstep(${(VIDA * 0.55).toFixed(1)}, ${VIDA.toFixed(1)}, uGomaT - aGoma.x));`);
      sh.fragmentShader = 'varying float vGoma;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= vGoma;');
    };
    mat.customProgramCacheKey = () => 'gye-goma-1';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; // rodea siempre al jugador
    this.mesh.renderOrder = -0.5; // encima de los detalles del asfalto y de la tierra regada, debajo de las sombras de los carros
    this.mesh.matrixAutoUpdate = false;
    this.mesh.name = 'gomas';
    scene.add(this.mesh);
    this.i = 0; this.usados = 0; this.ultima = -1e4;
    this.huellas = new Map(); // vehículo → última posición de cada llanta
  }

  // qué tan fuerte marca este vehículo ahora mismo (0 = no marca)
  fuerza(v, dt) {
    const sp = v.absSpeed, mio = v.driver === 'player', ac = v.accel * Math.max(1, Math.ceil((sp * dt) / 0.45)); // actors.js la reparte entre sus pasos
    if (sp < 1.2) return 0;
    const lado = v.slip > 2.6 && sp > 5 ? Math.min(1, 0.45 + (v.slip - 2.6) * 0.12) : 0;
    const tope = mio ? -8.5 : -14; // el tráfico frena más brusco de lo normal: solo cuenta el frenazo de verdad
    const freno = v.braking && sp > (mio ? 5 : 7) && ac < tope ? Math.min(0.95, 0.4 + (tope - ac) * 0.05) : 0;
    const arranca = mio && v.throttle > 0.95 && sp < 4.5 && ac > 5.2 && !v.t.ev ? 0.4 : 0;
    return Math.max(lado, freno, arranca);
  }

  // lista: todos los vehículos; (px, pz): el jugador
  update(dt, lista, px, pz) {
    T.value += dt;
    let n = 0;
    for (const v of lista) {
      const h = this.huellas.get(v);
      if (Math.abs(v.pos.x - px) > LEJOS || Math.abs(v.pos.z - pz) > LEJOS) { if (h) this.huellas.delete(v); continue; }
      const f = !v.el && Math.abs(v.lift || 0) > 0.3 ? 0 : this.fuerza(v, dt); // en el aire no marca
      if (!f) { if (h) this.huellas.delete(v); continue; }
      n++;
      const una = MOTO.has(v.t.group), fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      const back = -v.t.L / 2 + (una ? 0.35 : 0.85), side = una ? 0 : v.t.W / 2 - 0.25, w = una ? 0.06 : v.t.W > 2.2 ? 0.19 : 0.12;
      let e = h;
      if (!e) this.huellas.set(v, (e = {}));
      for (const s of una ? [1] : [-1, 1]) {
        const x = v.pos.x + fx * back - fz * s * side, z = v.pos.z + fz * back + fx * s * side, a = e[s];
        if (!a) { e[s] = { x, z, l: null, d: 0, f: 0 }; continue; }
        const dx = x - a.x, dz = z - a.z, len = Math.hypot(dx, dz);
        if (len < 0.45) continue;
        if (len > 5) { e[s] = { x, z, l: null, d: 0, f: 0 }; continue; }
        const nx = (-dz / len) * w, nz = (dx / len) * w, y = (q, r) => this.piso(v, q, r);
        const l = a.l || [a.x + nx, y(a.x + nx, a.z + nz), a.z + nz, a.x - nx, y(a.x - nx, a.z - nz), a.z - nz];
        const m = [x + nx, y(x + nx, z + nz), z + nz, x - nx, y(x - nx, z - nz), z - nz];
        this.tramo(l, m, a.d, a.d + len / 1.4, a.f, f);
        e[s] = { x, z, l: m, d: (a.d + len / 1.4) % 64, f };
      }
    }
    // los que ya no existen
    if (this.huellas.size > n) for (const v of this.huellas.keys()) if (!lista.includes(v)) this.huellas.delete(v);
    this.mesh.visible = T.value - this.ultima < VIDA;
  }

  piso(v, x, z) {
    if (v.el) return (v.y ?? heightAt(x, z)) + SUBE + 0.02; // en un paso a desnivel, la altura a la que va el carro
    const b = heightAt(x, z);
    return Math.max(groundY(x, z, b), b + 0.1) + SUBE;
  }

  tramo(l, m, v0, v1, f0, f1) {
    const i = this.i;
    this.i = (i + 1) % this.N;
    this.usados = Math.max(this.usados, i + 1);
    this.pos.array.set(l, i * 12); this.pos.array.set(m, i * 12 + 6);
    this.uv.array.set([0.02, v0, 0.98, v0, 0.02, v1, 0.98, v1], i * 8);
    const t = T.value;
    this.dat.array.set([t, f0, t, f0, t, f1, t, f1], i * 8);
    for (const [a, n] of [[this.pos, 12], [this.uv, 8], [this.dat, 8]]) {
      if (a.updateRanges.length > 24) a.clearUpdateRanges(), a.addUpdateRange(0, this.N * n); else a.addUpdateRange(i * n, n);
      a.needsUpdate = true;
    }
    this.geo.setDrawRange(0, this.usados * 6);
    this.ultima = t;
  }
}
