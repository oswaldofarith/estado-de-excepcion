// Los militares en 3D (diciembre de 2026): el modelo sale de las láminas de Oswaldo (pipeline/peatones, 'militar') y el fusil está hecho aparte (fusil.js).
// Reemplaza a los soldados de cajas de las patrullas, las cárceles de la vía a Daule y el Malecón, en los mismos lugares y a tamaño real (1,75 m).
// Cómo ponerlo: grupo.add(new Soldado3D(x, y, z, a)) en cualquier grupo o carro de la escena (en sus coordenadas), con los pies en y y mirando hacia a
// (radianes, como todo el juego: 0 es +x y π/2 es +z). Nada más: se mueve con su grupo y desaparece con él.
//   { pose: 'balde' }                   de pie en el balde de una camioneta
//   { pose: 'sentado', asiento: 0.4 }   sentado: (x, z) debajo de la cadera, y el piso donde apoya los pies, asiento el alto de la banca sobre ese piso
// Todos se dibujan en tres llamadas (cerca, lejos, fusil), con sus huesos en una textura. Mientras baja el modelo, o si hay demasiados, se ven los de cajas.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { NB, cuerpoVacio, matrices } from './peatonpose.js';
import { decodePeaton } from './peatones3d.js';
import { posarMilitar, lugar, matrizFusil } from './militarpose.js';
import { fusil } from './fusil.js';
import { Builder, PRIM, M } from './geom.js';
import { adminPrefs } from './adminprefs.js';

const BASE = './personajes3d/', ESCALA = 1.75 / 1.86, ANCHO = (NB + 1) * 3; // texeles por soldado: sus 14 huesos y el fusil
export const MILITAR = { id: 'militar', name: 'Militar', sub: 'Con casco, chaleco y fusil. De guardia en las cárceles y el Malecón, y en las patrullas.', toggle: 'p3d:militar', offNote: 'Apagado, no salen soldados.' };

// ---------- el modelo ----------
let modelo = null; // null | 'bajando' | { attrs, cerca, lejos, d, tex, arma, texArma }
function geoFusil() {
  const f = fusil(), n = f.pos.length / 3, hu = new Uint8Array(n * 4), pe = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { hu[i * 4] = NB; pe[i * 4] = 255; } // un solo hueso: el de después del último
  return { attrs: { position: new THREE.BufferAttribute(f.pos, 3), normal: new THREE.BufferAttribute(f.nor, 3), uv: new THREE.BufferAttribute(f.uv, 2), aHu: new THREE.BufferAttribute(hu, 4), aPe: new THREE.BufferAttribute(pe, 4, true) }, idx: new THREE.BufferAttribute(f.idx, 1) };
}
export const ponMilitar = (j) => (modelo = Object.assign(decodePeaton(j), { arma: geoFusil() })); // para las pruebas en Node
function carga() {
  if (modelo) return modelo.attrs ? modelo : null;
  if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
  modelo = 'bajando';
  const T = (f) => new THREE.TextureLoader().loadAsync(BASE + f).then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  Promise.all([fetch(BASE + 'militar.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), T('militar.webp'), T('militar-fusil.webp'), MeshoptDecoder.ready])
    .then(([j, tex, texArma]) => Object.assign(ponMilitar(j), { tex, texArma }))
    .catch(() => { modelo = 'no'; setTimeout(() => { modelo = null; }, 20000); }); // sin señal: se intenta más tarde
  return null;
}

// ---------- el de cajas, de reserva: casco, pasamontañas negro, camuflaje y fusil ----------
let cajas = null;
function geoCajas() {
  if (cajas) return cajas;
  const b = new Builder(), K = 0.9, B = (x, h, z, sx, sy, sz, ...r) => M(x * K, h * K, z * K, sx * K, sy * K, sz * K, ...r);
  for (const v of [-0.12, 0.12]) { b.addGeometry(PRIM.box, B(0, 0.5, v, 0.17, 0.82, 0.17), '#5d6644'); b.addGeometry(PRIM.box, B(0.04, 0.07, v, 0.28, 0.14, 0.18), '#a5835a'); }
  b.addGeometry(PRIM.box, B(0, 1.22, 0, 0.28, 0.62, 0.46), '#4f5a3a');
  b.addGeometry(PRIM.box, B(0, 1.26, 0, 0.32, 0.4, 0.5), '#4a4a30');
  for (const v of [-0.3, 0.3]) b.addGeometry(PRIM.box, B(0.1, 1.2, v, 0.14, 0.55, 0.13), '#4f5a3a');
  b.addGeometry(PRIM.box, B(0.26, 1.2, 0, 0.07, 0.07, 0.8, 0, 0.55), '#1b1b1b');
  b.addGeometry(PRIM.box, B(0, 1.7, 0, 0.26, 0.3, 0.26), '#111111');
  b.addGeometry(PRIM.box, B(0.13, 1.74, 0, 0.01, 0.04, 0.17), '#8a5a3c');
  b.addGeometry(PRIM.box, B(0, 1.88, 0, 0.34, 0.13, 0.34), '#4f5436');
  return (cajas = b.build());
}

// ---------- un soldado puesto en la escena ----------
let cuantos = 0;
export class Soldado3D extends THREE.Object3D {
  constructor(x = 0, y = 0, z = 0, a = 0, { pose = 'guardia', asiento } = {}) {
    super();
    this.position.set(x, y, z); this.rotation.y = -a; this.updateMatrix();
    this.pose = pose; this.asiento = asiento; this.k = ((++cuantos * 0.618) % 1) * 9; // cada uno con su ritmo
    this.name = 'soldado'; this.lod = 0;
  }
  // la escena recorre todo lo que tiene en cada cuadro: así se sabe qué soldados siguen puestos, sin llevar la cuenta en cada lugar
  updateMatrixWorld(f) {
    super.updateMatrixWorld(f);
    let o = this.parent; while (o && !o.userData.militares) o = o.parent;
    if (o) o.userData.militares.anota(this);
  }
}

// ---------- los que se dibujan ----------
const CABEZA = /* glsl */ `
uniform highp sampler2D mTex; attribute vec4 aHu; attribute vec4 aPe; attribute float aFila;
vec4 mX, mY, mZ;
void mHuesos() {
  int f = int(aFila + 0.5); mX = mY = mZ = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    float w = aPe[k]; if (w < 0.002) continue;
    int c = int(aHu[k] + 0.5) * 3;
    mX += w * texelFetch(mTex, ivec2(c, f), 0); mY += w * texelFetch(mTex, ivec2(c + 1, f), 0); mZ += w * texelFetch(mTex, ivec2(c + 2, f), 0);
  }
}
`;
const MUEVE = 'vec4 m0 = vec4(position, 1.0); vec3 transformed = vec3(dot(mX, m0), dot(mY, m0), dot(mZ, m0));';
function material(map, tex) {
  const m = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 }); // la misma luz propia de los demás peatones 3D
  m.onBeforeCompile = (sh) => {
    sh.uniforms.mTex = { value: tex };
    sh.vertexShader = CABEZA + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'mHuesos(); vec3 objectNormal = normalize(vec3(dot(mX.xyz, normal), dot(mY.xyz, normal), dot(mZ.xyz, normal)));')
      .replace('#include <begin_vertex>', MUEVE);
  };
  m.customProgramCacheKey = () => 'militar3d';
  return m;
}
function materialSombra(tex) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { sh.uniforms.mTex = { value: tex }; sh.vertexShader = CABEZA + sh.vertexShader.replace('#include <begin_vertex>', 'mHuesos(); ' + MUEVE); };
  m.customProgramCacheKey = () => 'militar3d-sombra';
  return m;
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
export class Militares3D {
  // escena: donde se dibujan (los soldados pueden estar en cualquier grupo adentro)
  constructor(escena, { lowSpec = false, sombras = false, cap = lowSpec ? 14 : 32, siempre = false } = {}) {
    this.escena = escena; this.cap = cap; this.sombras = sombras; this.siempre = siempre; escena.userData.militares = this;
    this.cerca = lowSpec ? 9 : 16; this.maxCerca = lowSpec ? 4 : 10; this.alcance = lowSpec ? 130 : 220; // m
    this.puestos = new Map(); // soldado → cuadro en que se lo vio por última vez
    this.n = 0; this.t = 0; this.mallas = null; this.reserva = null; this.alCrear = null; this.E = cuerpoVacio();
    this.vistos = 0; this.enCajas = 0;
  }
  anota(s) { this.puestos.set(s, this.n); }
  arma(m) {
    this.data = new Float32Array(ANCHO * this.cap * 4);
    this.tex = new THREE.DataTexture(this.data, ANCHO, this.cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.prof = this.sombras ? materialSombra(this.tex) : null;
    const cuerpo = material(m.tex || null, this.tex), arma = material(m.texArma || null, this.tex);
    if (this.alCrear) { this.alCrear(cuerpo); this.alCrear(arma); }
    this.mallas = [[m.attrs, m.cerca, cuerpo], [m.attrs, m.lejos, cuerpo], [m.arma.attrs, m.arma.idx, arma]].map(([attrs, idx, mat], i) => {
      const geo = new THREE.InstancedBufferGeometry(); for (const k in attrs) geo.setAttribute(k, attrs[k]); geo.setIndex(idx);
      const fila = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1); fila.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFila', fila); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, mat); mesh.name = ['militar', 'militar-lejos', 'militar-fusil'][i];
      mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = this.sombras; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; // la posición la traen los huesos
      if (this.prof) mesh.customDepthMaterial = this.prof;
      this.escena.add(mesh); return { mesh, geo, fila, n: 0 };
    });
  }
  // una vez por cuadro, justo antes de dibujar y con los carros y la cámara ya en su sitio
  emite(dt = 0, cam = null) {
    this.t += dt; const hoy = this.n++;
    const off = !this.siempre && adminPrefs.isOff(MILITAR.toggle), lista = [];
    let cx = 0, cy = 0, cz = 0, tx = 1, ty = 1;
    if (cam) {
      cam.getWorldDirection(_f); _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
      ({ x: cx, y: cy, z: cz } = cam.position); ty = Math.tan((cam.fov * Math.PI) / 360); tx = ty * cam.aspect;
    }
    for (const [s, visto] of this.puestos) {
      if (visto < hoy - 1) { this.puestos.delete(s); continue; } // ya lo quitaron con su lugar o su carro
      if (off) continue;
      let o = s; while (o && o.visible) o = o.parent; if (o) continue; // algo que lo contiene está escondido
      s.updateWorldMatrix(true, false); _p.setFromMatrixPosition(s.matrixWorld);
      const dx = _p.x - cx, dy = _p.y + 0.9 - cy, dz = _p.z - cz, dist = cam ? Math.hypot(dx, dy, dz) : 0;
      if (dist > this.alcance) continue;
      let ve = true;
      if (cam) {
        const hondo = dx * _f.x + dy * _f.y + dz * _f.z, R = 1.6;
        ve = hondo > -R && Math.abs(dx * _r.x + dy * _r.y + dz * _r.z) < tx * hondo + R * 1.6 && Math.abs(dx * _u.x + dy * _u.y + dz * _u.z) < ty * hondo + R * 1.6;
        if (!ve && !(this.sombras && dist < 40)) continue; // fuera del cuadro solo cuenta su sombra
      }
      lista.push({ s, dist, ve });
    }
    lista.sort((a, b) => a.dist - b.dist);
    const m = lista.length ? carga() : null; if (m && !this.mallas) this.arma(m);
    const n = m ? Math.min(lista.length, this.cap) : 0, L = this.mallas;
    if (L) for (const l of L) l.n = 0;
    for (let i = 0; i < n; i++) {
      const { s, dist, ve } = lista[i], E = this.E, o = i * ANCHO * 4;
      s.lod = !ve || i >= this.maxCerca || dist > this.cerca * (s.lod ? 0.94 : 1.06) ? 1 : 0;
      const F = posarMilitar(E, m.d, { pose: s.pose, t: this.t, k: s.k, asiento: s.asiento === undefined ? undefined : s.asiento / ESCALA });
      s.matrixWorld.decompose(_p, _q, _s); lugar(E, _p.x, _p.y, _p.z, 0, ESCALA * _s.y, [_q.x, _q.y, _q.z, _q.w]);
      matrices(E, m.d, this.data, o); matrizFusil(E, F, this.data, o + NB * 12);
      for (const l of [L[s.lod], L[2]]) l.fila.array[l.n++] = i;
    }
    if (L) { for (const l of L) { l.mesh.visible = l.n > 0; l.geo.instanceCount = l.n; if (l.n) l.fila.needsUpdate = true; } if (n) this.tex.needsUpdate = true; }
    // los que no alcanzaron cuerpo (o todavía no baja el modelo)
    const c = Math.min(lista.length - n, 48);
    if (c && !this.reserva) {
      const r = (this.reserva = new THREE.InstancedMesh(geoCajas(), new THREE.MeshLambertMaterial({ vertexColors: true }), 48)); if (this.alCrear) this.alCrear(r.material);
      r.name = 'militar-cajas'; r.frustumCulled = false; r.castShadow = this.sombras; r.raycast = () => {}; this.escena.add(r);
    }
    if (this.reserva) { const r = this.reserva; for (let i = 0; i < c; i++) r.setMatrixAt(i, lista[n + i].s.matrixWorld); r.count = c; r.visible = c > 0; if (c) r.instanceMatrix.needsUpdate = true; }
    this.vistos = n; this.enCajas = c;
  }
  dispose() {
    if (this.mallas) { for (const l of this.mallas) { this.escena.remove(l.mesh); l.geo.dispose(); l.mesh.material.dispose(); } this.tex.dispose(); if (this.prof) this.prof.dispose(); this.mallas = null; }
    if (this.reserva) { this.escena.remove(this.reserva); this.reserva.material.dispose(); this.reserva.dispose(); this.reserva = null; }
    if (this.escena.userData.militares === this) delete this.escena.userData.militares;
  }
}
