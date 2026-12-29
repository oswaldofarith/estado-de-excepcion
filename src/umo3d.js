// Los policías de la UMO (Unidad de Mantenimiento del Orden) en 3D (diciembre de 2026): el cuerpo sale de las láminas de Oswaldo (pipeline/peatones, 'umo')
// y los letreros, el tolete, el escudo y el visor transparentes están hechos aparte (umoequipo.js). Miden 1,75 m. No reemplazan a los demás policías.
// Cómo ponerlo: grupo.add(new Umo3D(x, y, z, a, { pose })) en cualquier grupo de la escena (en sus coordenadas), con los pies en y y mirando hacia a
// (radianes, como todo el juego: 0 es +x y π/2 es +z). Nada más: se mueve con su grupo y desaparece con él.
//   pose: 'firme' (sin escudo), 'descanso' (escudo en el piso), 'guardia' (escudo en el brazo), 'alerta' (visor abajo y tolete en mano) o 'caido'
//   para que camine: u.anda = 0 a 1 y u.fase += metros × PASO · para que mire a un lado: u.mira = rad, hacia su derecha (null: vigila solo)
// Todos se dibujan en cinco llamadas (cuerpo y piezas de cerca, cuerpo y piezas de lejos, y lo transparente), con sus huesos en una textura.
// Mientras baja el modelo, o si hay demasiados, se ven unos de cajas.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { cuerpoVacio, matrices } from './peatonpose.js';
import { decodePeaton } from './peatones3d.js';
import { posarUmo, lugar, matrizPieza, pasoPorMetro, EXTRA, HUESOS } from './umopose.js';
import { equipo } from './umoequipo.js';
import { Builder, PRIM, M } from './geom.js';
import { adminPrefs } from './adminprefs.js';

export const ESCALA = 1.75 / 1.86; // miden 1,75 m
const BASE = './personajes3d/', ANCHO = HUESOS * 3; // texeles por agente: sus 14 huesos, el escudo, el tolete y el visor
export const PASO = pasoPorMetro(ESCALA);
export const UMO = { id: 'umo', name: 'Policía de la UMO', sub: 'Con casco, visor, chaleco y escudo. En su cuartel de Durán y en los cordones que cierran la calle con mucha alerta.', toggle: 'p3d:umo', offNote: 'Apagado, no salen agentes de la UMO.' };

// ---------- el modelo ----------
let modelo = null; // null | 'bajando' | 'no' | { attrs, cerca, lejos, d, tex, piezas, letras }
function geoPieza(p) {
  const B = THREE.BufferAttribute, attrs = { position: new B(p.pos, 3), normal: new B(p.nor, 3), uv: new B(p.uv, 2), aHu: new B(p.hu, 4), aPe: new B(p.pe, 4, true) };
  if (p.col) attrs.color = new B(p.col, 4); // con lo que deja ver en cada punto
  return { attrs, idx: new B(p.idx, 1) };
}
export function ponUmo(j) { // también para las pruebas en Node
  const m = decodePeaton(j), a = m.attrs, e = equipo({ pos: a.position.array, nor: a.normal.array, hu: a.aHu.array, pe: a.aPe.array, idx: m.cerca.array });
  return (modelo = Object.assign(m, { piezas: { cerca: geoPieza(e.cerca), lejos: geoPieza(e.lejos), vidrio: geoPieza(e.vidrio) } }));
}
function carga() {
  if (modelo) return modelo.attrs ? modelo : null;
  if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
  modelo = 'bajando';
  const T = (f) => new THREE.TextureLoader().loadAsync(BASE + f).then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  Promise.all([fetch(BASE + 'umo.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), T('umo.webp'), T('umo-letras.webp'), MeshoptDecoder.ready])
    .then(([j, tex, letras]) => Object.assign(ponUmo(j), { tex, letras }))
    .catch(() => { modelo = 'no'; setTimeout(() => { modelo = null; }, 20000); }); // sin señal: se intenta más tarde
  return null;
}

export { carga as cargaUmo }; // el policía de la moto (motopolicia.js) lleva el mismo cuerpo

// ---------- el de cajas, de reserva ----------
let cajas = null;
function geoCajas() {
  if (cajas) return cajas;
  const b = new Builder(), K = 0.9, B = (x, h, z, sx, sy, sz, ...r) => M(x * K, h * K, z * K, sx * K, sy * K, sz * K, ...r);
  for (const v of [-0.13, 0.13]) { b.addGeometry(PRIM.box, B(0, 0.5, v, 0.18, 0.82, 0.18), '#1d1d24'); b.addGeometry(PRIM.box, B(0.04, 0.07, v, 0.28, 0.14, 0.18), '#121214'); }
  b.addGeometry(PRIM.box, B(0, 1.24, 0, 0.34, 0.64, 0.5), '#17181a');
  b.addGeometry(PRIM.box, B(0.175, 1.36, 0, 0.01, 0.08, 0.26), '#d9dcde');
  b.addGeometry(PRIM.box, B(-0.175, 1.4, 0, 0.01, 0.1, 0.28), '#d9dcde');
  for (const v of [-0.33, 0.33]) b.addGeometry(PRIM.box, B(0.06, 1.18, v, 0.15, 0.62, 0.14), '#1d1d24');
  b.addGeometry(PRIM.box, B(0.02, 1.7, 0, 0.24, 0.26, 0.22), '#121214');
  b.addGeometry(PRIM.box, B(0.143, 1.74, 0, 0.01, 0.045, 0.16), '#8a5a3c');
  b.addGeometry(PRIM.box, B(-0.01, 1.84, 0, 0.32, 0.22, 0.28), '#202124');
  return (cajas = b.build());
}

// ---------- un agente puesto en la escena ----------
let cuantos = 0;
export class Umo3D extends THREE.Object3D {
  constructor(x = 0, y = 0, z = 0, a = 0, { pose = 'guardia' } = {}) {
    super();
    this.position.set(x, y, z); this.rotation.y = -a; this.updateMatrix();
    this.pose = pose; this.k = ((++cuantos * 0.618) % 1) * 9; // cada uno con su ritmo
    this.anda = 0; this.fase = this.k; this.mira = null; this.name = 'umo'; this.lod = 0;
  }
  // la escena recorre todo lo que tiene en cada cuadro: así se sabe qué agentes siguen puestos, sin llevar la cuenta en cada lugar
  updateMatrixWorld(f) {
    super.updateMatrixWorld(f);
    let o = this.parent; while (o && !o.userData.umos) o = o.parent;
    if (o) o.userData.umos.anota(this);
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
function material(map, tex, op = null) {
  // un poco más de luz propia que los demás peatones 3D, porque va todo de negro; lo transparente brilla con el sol y toma su color y lo que deja ver de cada punto
  const m = op ? new THREE.MeshPhongMaterial(op) : new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.26 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.mTex = { value: tex };
    sh.vertexShader = CABEZA + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'mHuesos(); vec3 objectNormal = normalize(vec3(dot(mX.xyz, normal), dot(mY.xyz, normal), dot(mZ.xyz, normal)));')
      .replace('#include <begin_vertex>', MUEVE);
  };
  m.customProgramCacheKey = () => 'umo3d';
  return m;
}
function materialSombra(tex) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { sh.uniforms.mTex = { value: tex }; sh.vertexShader = CABEZA + sh.vertexShader.replace('#include <begin_vertex>', 'mHuesos(); ' + MUEVE); };
  m.customProgramCacheKey = () => 'umo3d-sombra';
  return m;
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
export class Umos3D {
  // escena: donde se dibujan (los agentes pueden estar en cualquier grupo adentro)
  constructor(escena, { lowSpec = false, sombras = false, cap = lowSpec ? 20 : 32, siempre = false } = {}) {
    this.escena = escena; this.cap = cap; this.sombras = sombras; this.siempre = siempre; escena.userData.umos = this;
    this.cerca = lowSpec ? 9 : 16; this.maxCerca = lowSpec ? 4 : 10; this.alcance = lowSpec ? 130 : 220; // m
    this.puestos = new Map(); // agente → cuadro en que se lo vio por última vez
    this.n = 0; this.t = 0; this.mallas = null; this.reserva = null; this.alCrear = null; this.E = cuerpoVacio();
    this.vistos = 0; this.enCajas = 0;
  }
  anota(s) { this.puestos.set(s, this.n); }
  arma(m) {
    this.data = new Float32Array(ANCHO * this.cap * 4);
    this.tex = new THREE.DataTexture(this.data, ANCHO, this.cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.prof = this.sombras ? materialSombra(this.tex) : null;
    const cuerpo = material(m.tex || null, this.tex), piezas = material(m.letras || null, this.tex), P = m.piezas;
    piezas.alphaTest = 0.45; piezas.polygonOffset = true; piezas.polygonOffsetFactor = -1; piezas.polygonOffsetUnits = -1; // los letreros van pegados a la tela
    const vidrio = material(null, this.tex, { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, specular: '#c8d4dc', shininess: 90, emissive: '#26323a', emissiveIntensity: 0.35 });
    if (this.alCrear) for (const x of [cuerpo, piezas, vidrio]) this.alCrear(x);
    this.mallas = [[m.attrs, m.cerca, cuerpo], [P.cerca.attrs, P.cerca.idx, piezas], [m.attrs, m.lejos, cuerpo], [P.lejos.attrs, P.lejos.idx, piezas], [P.vidrio.attrs, P.vidrio.idx, vidrio]].map(([attrs, idx, mat], i) => {
      const geo = new THREE.InstancedBufferGeometry(); for (const k in attrs) geo.setAttribute(k, attrs[k]); geo.setIndex(idx);
      const fila = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1); fila.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFila', fila); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, mat); mesh.name = ['umo', 'umo-piezas', 'umo-lejos', 'umo-piezas-lejos', 'umo-vidrio'][i];
      mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = this.sombras && i < 4; if (i === 4) mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; // la posición la traen los huesos
      if (this.prof) mesh.customDepthMaterial = this.prof;
      this.escena.add(mesh); return { mesh, geo, fila, n: 0 };
    });
  }
  // una vez por cuadro, justo antes de dibujar y con los carros y la cámara ya en su sitio
  emite(dt = 0, cam = null) {
    this.t += dt; const hoy = this.n++;
    const off = !this.siempre && adminPrefs.isOff(UMO.toggle), lista = [];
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
      const F = posarUmo(E, m.d, { pose: s.pose, t: this.t, k: s.k, anda: s.anda, fase: s.fase, mira: s.mira ?? undefined });
      s.matrixWorld.decompose(_p, _q, _s); lugar(E, _p.x, _p.y, _p.z, 0, ESCALA * _s.y, [_q.x, _q.y, _q.z, _q.w]);
      matrices(E, m.d, this.data, o); for (const p in EXTRA) matrizPieza(E, F[p], this.data, o + EXTRA[p] * 12);
      for (const l of [L[s.lod * 2], L[s.lod * 2 + 1], L[4]]) l.fila.array[l.n++] = i;
    }
    if (L) { for (const l of L) { l.mesh.visible = l.n > 0; l.geo.instanceCount = l.n; if (l.n) l.fila.needsUpdate = true; } if (n) this.tex.needsUpdate = true; }
    // los que no alcanzaron cuerpo (o todavía no baja el modelo)
    const c = Math.min(lista.length - n, 48);
    if (c && !this.reserva) {
      const r = (this.reserva = new THREE.InstancedMesh(geoCajas(), new THREE.MeshLambertMaterial({ vertexColors: true }), 48)); if (this.alCrear) this.alCrear(r.material);
      r.name = 'umo-cajas'; r.frustumCulled = false; r.castShadow = this.sombras; r.raycast = () => {}; this.escena.add(r);
    }
    if (this.reserva) { const r = this.reserva; for (let i = 0; i < c; i++) r.setMatrixAt(i, lista[n + i].s.matrixWorld); r.count = c; r.visible = c > 0; if (c) r.instanceMatrix.needsUpdate = true; }
    this.vistos = n; this.enCajas = c;
  }
  dispose() {
    if (this.mallas) { for (const l of this.mallas) { this.escena.remove(l.mesh); l.geo.dispose(); l.mesh.material.dispose(); } this.tex.dispose(); if (this.prof) this.prof.dispose(); this.mallas = null; }
    if (this.reserva) { this.escena.remove(this.reserva); this.reserva.material.dispose(); this.reserva.dispose(); this.reserva = null; }
    if (this.escena.userData.umos === this) delete this.escena.userData.umos;
  }
}
