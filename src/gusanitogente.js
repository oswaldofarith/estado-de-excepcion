// La gente que va en el gusanito: la misma del juego (peatones3d.js), sentada en las bancas. Unos van con las manos en las piernas, otros
// aplauden y otros llevan un brazo arriba, y todos se mecen y rebotan con la música. Para que treinta personas cuesten poco, cada
// pieza del tren lleva a los suyos en una sola malla quieta (con la versión liviana de cada uno y un solo dibujo con la ropa de todos) y el
// baile lo hace el sombreador.
import * as THREE from 'three';
import { solvePose } from './subir.js';
import { cuerpoVacio, posar, matrices, palma, NB } from './peatonpose.js';
import { suelaY } from './abiertopose.js';
import { cargaPeaton } from './peatones3d.js';
import { RITMO } from './gusanitoluces.js';

const QUIENES = ['hincha-barcelona', 'mujer-trenzas', 'nino-7-anos', 'hombre-afroecuatoriano', 'senora-vestido', 'nengoso', 'mujer-atletica', 'hincha-emelec', 'senora-cartera', 'calvo-guayabera', 'joven-terno', 'indigena-anaco'];
const TALLA = 0.88, PISO = 0.38; // cuánto más abajo del asiento queda el piso
const COLS = 4, FILAS = 3, CELDA = 512;

// ---------- sentarlos ----------
// pose: 0 manos en las piernas · 1 aplaude · 2 el brazo derecho arriba · 3 el izquierdo. Queda con la cadera en el origen, mirando a +x
export function sentado(d, pose, nino = false) {
  const E = cuerpoVacio(), o = { q: new Float32Array(56), h: new Float32Array(3) }, s = TALLA, y0 = PISO;
  const pierna = (l) => [0.31, y0 + 0.17, l * 0.13], arriba = (l) => [0.1, y0 + 0.83, l * 0.27], palmada = (l) => [0.33, y0 + 0.43, l * 0.035];
  const quiero = { L: pose === 1 ? palmada(-1) : pose === 3 ? arriba(-1) : pierna(-1), R: pose === 1 ? palmada(1) : pose === 2 ? arriba(1) : pierna(1) };
  const mano = {}, pie = { L: 0, R: 0 };
  for (const k of ['L', 'R']) mano[k] = { x: quiero[k][0] - 0.06, y: quiero[k][1], d: -quiero[k][2] };
  const P = { hip: { x: 0, d: 0 }, sit: 1, yaw: 0, lean: pose === 1 ? 0.04 : -0.06, tilt: 0, head: 0, headYaw: pose === 2 ? -0.25 : pose === 3 ? 0.25 : 0 };
  for (let vez = 0; vez < 10; vez++) {
    P.L = { x: 0.36, d: 0.11, y: pie.L, up: 0, yaw: -0.06, pitch: 0, on: true }; P.R = { x: 0.36, d: -0.11, y: pie.R, up: 0, yaw: 0.06, pitch: 0, on: true };
    P.handL = [[mano.L, 1]]; P.handR = [[mano.R, 1]];
    solvePose(P, { x: 0, z: 0, yaw: 0, y: 0, s }, y0, () => 0, o);
    posar(E, d, o.q, 0, 0, 0, 1, [0, 0, 0, 1], 0, 0, 0, s);
    E.p[1] = y0 - E.T[1] * s;
    for (const [k, lado, j] of [['L', -1, 10], ['R', 1, 13]]) {
      const p = palma(E, d, lado), Q = quiero[k];
      if (!nino) pie[k] += (0 - suelaY(E, d, j, lado)) * 0.8; // al niño le cuelgan
      mano[k].x += (Q[0] - p[0]) * 0.7; mano[k].y += (Q[1] - p[1]) * 0.7; mano[k].d -= (Q[2] - p[2]) * 0.7;
    }
  }
  return E;
}
// la malla liviana de una persona ya sentada: { pos, nor, uv, baile, idx }
const hechos = new Map();
function persona(id, m, pose) {
  const k = id + pose;
  if (hechos.has(k)) return hechos.get(k);
  const E = sentado(m.d, pose, id.startsWith('nino')), mt = new Float64Array(NB * 12), A = m.attrs, L = m.lejos.array, nuevo = new Map(), idx = new Uint16Array(L.length);
  matrices(E, m.d, mt, 0);
  for (let i = 0; i < L.length; i++) { let q = nuevo.get(L[i]); if (q === undefined) nuevo.set(L[i], (q = nuevo.size)); idx[i] = q; }
  const n = nuevo.size, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), baile = new Float32Array(n * 3), pm = [palma(E, m.d, -1), palma(E, m.d, 1)];
  for (const [v, i] of nuevo) {
    const x = A.position.getX(v), y = A.position.getY(v), z = A.position.getZ(v), a = A.normal.getX(v), b = A.normal.getY(v), c = A.normal.getZ(v);
    let t = 0; for (let h = 0; h < 4; h++) t += A.aPe.getComponent(v, h);
    for (let h = 0; h < 4; h++) {
      const w = A.aPe.getComponent(v, h) / (t || 1), o = A.aHu.getComponent(v, h) * 12;
      if (w) for (let f = 0; f < 3; f++) { pos[i * 3 + f] += w * (mt[o + f * 4] * x + mt[o + f * 4 + 1] * y + mt[o + f * 4 + 2] * z + mt[o + f * 4 + 3]); nor[i * 3 + f] += w * (mt[o + f * 4] * a + mt[o + f * 4 + 1] * b + mt[o + f * 4 + 2] * c); }
    }
    uv[i * 2] = A.uv.getX(v); uv[i * 2 + 1] = A.uv.getY(v);
    // baile: x, cuánto se mece (nada en la cadera, todo en la cabeza); y, cuánto se separa la mano al aplaudir (− la izquierda); z, cuánto se
    // agita el brazo que va arriba
    const X = pos[i * 3], Y = pos[i * 3 + 1], Z = pos[i * 3 + 2];
    baile[i * 3] = Math.min(1, Math.max(0, (Y - PISO - 0.06) / 0.62)) * (X > 0.24 && Y < PISO + 0.25 ? 0 : 1);
    if (pose) for (const l of [0, 1]) {
      if (pose === 2 && !l) continue; if (pose === 3 && l) continue;
      const r = Math.hypot(X - pm[l][0], Y - pm[l][1], Z - pm[l][2]), w = Math.max(0, 1 - r / 0.26);
      if (pose > 1) baile[i * 3 + 2] = w;
      else if (w > Math.abs(baile[i * 3 + 1]) && Z * (l ? 1 : -1) > -0.01) baile[i * 3 + 1] = (l ? 1 : -1) * w;
    }
  }
  const o = { pos, nor, uv, baile, idx };
  hechos.set(k, o);
  return o;
}

// ---------- la ropa de todos en un solo dibujo ----------
let mat = null, lista = null, desde = 0;
export const geosGente = []; // una por pieza del tren: la cabeza y cada vagón
function dibujo(ms) {
  const c = document.createElement('canvas'), k = Math.max(...ms.map((q) => q.m.tex.image.width)) < 800 ? 384 : CELDA; c.width = COLS * k; c.height = FILAS * k;
  const g = c.getContext('2d');
  ms.forEach(({ m }, i) => g.drawImage(m.tex.image, (i % COLS) * k, Math.floor(i / COLS) * k, k, k));
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function material(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.14 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRitmo = RITMO;
    sh.vertexShader = 'uniform float uRitmo; attribute vec3 aBaile; attribute vec2 aQuien;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
{ // aQuien: su fase y cuánto se anima
  float b = uRitmo * 3.14159, w = aBaile.x * aBaile.x * (3.0 - 2.0 * aBaile.x), g = aQuien.y;
  transformed.z += sin(b + aQuien.x * 0.6) * 0.055 * w * g;
  transformed.y += (abs(sin(b + aQuien.x * 0.25)) - 0.5) * 0.03 * min(1.0, aBaile.x * 3.0) * g;
  transformed.x += sin(b * 2.0 + aQuien.x) * 0.016 * w * g;
  transformed.z += sin(b + aQuien.x) * 0.09 * aBaile.z + aBaile.y * 0.085 * pow(abs(sin(b)), 1.4); // las palmas se juntan en cada tiempo
  transformed.y += sin(b * 2.0) * 0.03 * aBaile.z;
}`);
  };
  m.customProgramCacheKey = () => 'gye-gusanito-gente-1';
  return m;
}
// quién va en cada asiento: siempre los mismos, sin repetir en la misma pieza mientras alcance. Los brazos arriba, al lado de afuera
function arma(ms, asientos, k, conChofer) {
  const P = [], N = [], U = [], B = [], Q = [], I = [], cortes = [0];
  asientos.forEach(([x, y, z], i) => {
    if (conChofer && i === 0) return;
    const r = (k * 7 + i * 5) % ms.length, { id, m } = ms[(k * 5 + i) % ms.length], lado = z > 0.2 ? 1 : z < -0.2 ? -1 : 0;
    const pose = i % 3 === 1 || r % 4 === 0 ? 1 : lado && r % 3 === 1 ? 0 : lado > 0 ? 2 : lado < 0 ? 3 : 0;
    const g = persona(id, m, pose), o = P.length / 3, n = g.pos.length / 3, c = (k * 5 + i) % ms.length, fase = ((k * 13 + i * 7) % 10) / 10, anima = 0.7 + ((i * 3 + k) % 5) * 0.12;
    for (let v = 0; v < n; v++) {
      P.push(g.pos[v * 3] + x, g.pos[v * 3 + 1] + y - PISO, g.pos[v * 3 + 2] + z * 0.96); N.push(g.nor[v * 3], g.nor[v * 3 + 1], g.nor[v * 3 + 2]);
      U.push(((c % COLS) + g.uv[v * 2]) / COLS, (Math.floor(c / COLS) + g.uv[v * 2 + 1]) / FILAS); B.push(g.baile[v * 3], g.baile[v * 3 + 1], g.baile[v * 3 + 2]); Q.push(fase, anima);
    }
    for (const q of g.idx) I.push(o + q);
    cortes.push(I.length);
  });
  const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  A('position', P, 3); A('normal', N, 3); A('uv', U, 2); A('aBaile', B, 3); A('aQuien', Q, 2); g.setIndex(I); g.computeBoundingSphere();
  g.userData.cortes = cortes;
  return g;
}
// Pide a la gente y, cuando llega (o a los 12 s, con los que haya), arma las mallas. asientos: [los de la cabeza, los de un vagón]. null mientras no están
export function genteLista(asientos, vagones, mejora) {
  if (mat) return geosGente;
  const ahora = performance.now();
  if (!desde) desde = ahora;
  const ms = QUIENES.map((id) => ({ id, m: cargaPeaton(id) })).filter((q) => q.m && q.m.tex && q.m.tex.image);
  if (ms.length < QUIENES.length && !(ahora - desde > 12000 && ms.length >= 5)) return null;
  ms.length = Math.min(ms.length, COLS * FILAS);
  lista = ms; mat = material(dibujo(ms));
  if (mejora) mejora(mat);
  for (let k = 0; k <= vagones; k++) geosGente.push(arma(ms, k ? asientos[1] : asientos[0], k, !k));
  hechos.clear();
  return geosGente;
}
export const armaGente = (ms, asientos, k, conChofer) => arma(ms, asientos, k, conChofer); // para las pruebas en Node
export const matGente = () => mat;
export const quienes = () => (lista ? lista.length : 0);
// cuántos índices dibujar para que se vean n personas en la pieza k
export const hasta = (g, n) => g.userData.cortes[Math.max(0, Math.min(g.userData.cortes.length - 1, n))];
// de noche los alumbran los focos del techo
export function luzGente(noche) { if (mat) mat.emissiveIntensity = 0.14 + 0.16 * noche; }
