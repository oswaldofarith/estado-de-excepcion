// El tráiler en 3D, modelado a partir de la lámina de Oswaldo (pipeline/trailer-3d): el cabezal rojo con dormitorio, el
// chasis portacontenedor y el contenedor de 40 pies, cada uno por su lado. Con y sin contenedor son la misma pieza de
// atrás, así que el cabezal se dobla igual en los dos. Archivos: public/carros3d/trailer_cabezal y trailer_remolque
// (.json con las piezas, .webp con el dibujo y -m.webp con la máscara de pintura y brillo).
// - Se bajan solos cuando un tráiler anda cerca. Mientras no llegan, y en las pruebas sin navegador, se ve el de cajas (trailer.js).
// - Dos distancias: de cerca el modelo entero con sus doce ruedas; de lejos uno liviano con el mismo dibujo.
// - El color del cabezal y el del contenedor van en los vértices: todos comparten los puntos y las dos texturas.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodePart, carTex, tapas } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { headMat, tailMat } from './fx.js';

const BASE = './carros3d/trailer_', PARTES = ['cabezal', 'remolque'];
// medidas (las mismas de los archivos): el largo del cabezal; de su centro hacia atrás hasta la quinta rueda; y de la
// quinta rueda al centro del chasis, que lleva el perno 0,9 m detrás de su punta
export const RIG3D = { L: 8.04, H: 4.01, HITCH: 2.7, TRAIL: 5.3, LEN: 12.42 };
const ATRAS = -(RIG3D.HITCH + RIG3D.TRAIL); // el centro del chasis, recto detrás del cabezal
const LLEGA = 330; // a esta distancia se empiezan a bajar
let CERCA = 55, LEJOS = 64, MAX = 4; // y cuántos enteros a la vez (el que se maneja siempre entra)
export function setTrailerLejos(m, max = MAX) { CERCA = m; LEJOS = m * 1.15; MAX = max; } // en el celular, menos y más cerca
const cerca = new Map(); // los que están a esa distancia
export function fueraTrailer(v) { cerca.delete(v); }

let D = null, pide = null, falla = typeof window === 'undefined'; // los datos ya listos; y si no se van a poder bajar
export const trailerListo = () => D;
export const trailerEspera = () => { if (!D && !falla) pideTrailer(); return !D && !falla; };
export function ponTrailer(jc, jr, matC, matR) { D = { cab: arma(jc, matC), rem: arma(jr, matR), hechas: new Map() }; } // (también para la prueba en Node)
export function pideTrailer() {
  if (pide || falla) return pide;
  const baja = (n) => Promise.all([fetch(BASE + n + '.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))), carTex('trailer_' + n, true), carTex('trailer_' + n + '-m', false)]);
  pide = Promise.all([...PARTES.map(baja), MeshoptDecoder.ready])
    .then(([c, r]) => ponTrailer(c[0], r[0], texturedCarMat(c[1], c[2]), texturedCarMat(r[1], r[2])))
    .catch((e) => { D = null; falla = true; console.warn('no llegó el tráiler', e); });
  return pide;
}

const PINTURA = 0.7305; // con este color de vértice la imagen se ve tal cual (carpaint.js)
const lleno = (n, k, v) => new THREE.BufferAttribute(new Float32Array(n * k).fill(v), k);
function arma(j, mat) {
  const g = {};
  for (const [k, q] of Object.entries(j.parts)) {
    const p = decodePart(q), b = (g[k] = new THREE.BufferGeometry());
    if (k[0] === 'w') { // la rueda, centrada en ella misma: así se copia, gira y dobla sobre su centro
      const z = (q.min[2] + q.max[2]) / 2;
      for (let i = 2; i < p.pos.length; i += 3) p.pos[i] -= z;
      b.userData.z = z;
    }
    b.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
    b.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3));
    b.setIndex(new THREE.BufferAttribute(p.idx, 1));
    b.computeBoundingSphere();
    if (k === 'head' || k === 'tail') { b.userData.tapas = tapas(b); continue; }
    b.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
    b.setAttribute('color', lleno(p.n, 3, PINTURA));
    b.setAttribute('gloss', lleno(p.n, 1, 1));
  }
  return { ...j, parts: null, g, mat };
}
const una = (k, f) => { let g = D.hechas.get(k); if (!g) D.hechas.set(k, (g = f())); return g; };

// el cabezal de un color: los mismos puntos, con su propio color de vértice
const _c = new THREE.Color();
function cabeza(color, lv) {
  return una(`c${lv}${color}`, () => {
    const o = D.cab.g[lv === 1 ? 'body' : 'far'], g = new THREE.BufferGeometry(), n = o.attributes.position.count, C = new Float32Array(n * 3);
    for (const k of ['position', 'normal', 'uv', 'gloss']) g.setAttribute(k, o.attributes[k]);
    _c.set(color);
    for (let i = 0; i < n * 3; i += 3) { C[i] = _c.r; C[i + 1] = _c.g; C[i + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(o.index);
    g.boundingSphere = o.boundingSphere;
    g.userData.piel = una('p' + color, () => puerta(color));
    return g;
  });
}
// la puerta del conductor vista de costado, con sus colores: de ahí saca puerta.js la hoja que se abre
function puerta(color) {
  const { x: [x0, x1], y: [y0, y1], z, n: [nx, ny], c } = D.cab.puerta, bin = atob(c), P = [], C = [];
  _c.set(color);
  const pin = [_c.r, _c.g, _c.b], dx = (x1 - x0) / nx, dy = (y1 - y0) / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = (j * nx + i) * 4, m = bin.charCodeAt(o + 3) / 255, xa = x0 + i * dx, ya = y0 + j * dy, xb = xa + dx, yb = ya + dy;
    const col = pin.map((p, k) => { const t = bin.charCodeAt(o + k) / 255; return t + m * ((p * t) / PINTURA - t); });
    P.push(xa, ya, z, xb, yb, z, xb, ya, z, xa, ya, z, xa, yb, z, xb, yb, z);
    for (let k = 0; k < 6; k++) C.push(...col);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.userData.cab = D.cab.puerta.cab;
  return g;
}
// junta piezas del mismo material en una sola geometría: [geometría, color o null, cuánto se corre en x]
function junta(l) {
  const n = l.reduce((a, [g]) => a + g.attributes.position.count, 0), ni = l.reduce((a, [g]) => a + g.index.count, 0);
  const out = new THREE.BufferGeometry(), I = new Uint16Array(ni), A = {};
  for (const [k, m] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['gloss', 1]]) out.setAttribute(k, new THREE.BufferAttribute((A[k] = new Float32Array(n * m)), m));
  let v = 0, i = 0;
  for (const [g, color, dx = 0] of l) {
    const c = g.attributes.position.count;
    for (const k of ['position', 'normal', 'uv', 'color', 'gloss']) A[k].set(g.attributes[k].array, v * g.attributes[k].itemSize);
    if (dx) for (let q = v; q < v + c; q++) A.position[q * 3] += dx;
    if (color) { _c.set(color); for (let q = v; q < v + c; q++) { A.color[q * 3] = _c.r; A.color[q * 3 + 1] = _c.g; A.color[q * 3 + 2] = _c.b; } }
    for (let q = 0; q < g.index.count; q++) I[i + q] = v + g.index.array[q];
    v += c; i += g.index.count;
  }
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingSphere();
  return out;
}
// el chasis solo o con su contenedor encima, en una sola malla
function carga(box, lv) {
  const g = D.rem.g, ch = g[lv === 1 ? 'body' : 'far'];
  return box ? una(`r${lv}${box}`, () => junta([[ch, null], [g[lv === 1 ? 'cont' : 'contfar'], box]])) : ch;
}

// ---------- de cerca o de lejos (lo llama updateCarLods, unas veces por segundo) ----------
export function lodTrailer(v, px, pz) {
  const m = v.mesh, body = m && m.userData.body, rear = m && m.userData.rear;
  if (!body || !rear || !m.userData.pinta) return;
  // la distancia a la parte más cercana: el cabezal o el remolque
  const d = Math.min(Math.hypot(v.pos.x - px, v.pos.z - pz), v.rear ? Math.hypot(v.rear.x - px, v.rear.z - pz) : Infinity), u = body.userData;
  if (!D) { if (d < LLEGA) pideTrailer(); return; }
  let lv = v.driver === 'player' || d < (u.rigLv === 1 ? LEJOS : CERCA) ? 1 : 2;
  if (lv === 1) {
    cerca.set(v, v.driver === 'player' ? 0 : d);
    let antes = 0;
    for (const [o, q] of cerca) if (o !== v && q < d * (u.rigLv === 1 ? 0.88 : 1)) antes++;
    if (antes >= MAX && v.driver !== 'player') lv = 2;
  } else cerca.delete(v);
  if (lv === u.rigLv) return;
  if (u.dentGeo) { // uno abollado se queda con su geometría, salvo que el golpe haya sido en la de lejos o la de cajas
    if (u.rigLv === 1 || lv === 2) return;
    u.dentGeo.dispose();
    u.dentGeo = u.origGeo = u.orig = u.lampShift = null;
  }
  visteTrailer(m, lv);
}
// le pone el modelo a uno armado por makeTrailerMesh; m.userData.pinta: { cab, box } (box null: sin contenedor)
export function visteTrailer(m, lv) {
  if (!D) return false;
  const body = m.userData.body, cola = m.userData.rear.userData.body, u = body.userData, { cab, box } = m.userData.pinta;
  u.rigLv = lv;
  body.geometry = cabeza(cab, lv); cola.geometry = carga(box, lv);
  if (u.liveMat) u.liveMat = D.cab.mat; else body.material = D.cab.mat; // quemado: se le deja lo negro (damage.js)
  cola.material = D.rem.mat;
  luz(body, headMat, D.cab.g.head); luz(body, tailMat, D.cab.g.tail); luz(cola, tailMat, D.rem.g.tail);
  if (lv === 1) ponRuedas(body, cola); else quitaRuedas(body, cola);
  return true;
}
function luz(b, mat, g) {
  let c = b.children.find((q) => q.isMesh && q.material === mat);
  if (!c) b.add((c = new THREE.Mesh(g, mat)));
  c.geometry = g; c.userData.shared = g;
}
// las seis del cabezal en el orden que esperan spinWheels y el manejo (adelante primero, derecha y luego izquierda)
function ponRuedas(body, cola) {
  if (body.userData.wheels) return;
  const pone = (b, d, geo, mat, x, dobla) => [1, -1].map((s) => {
    const q = new THREE.Mesh(geo, mat);
    q.position.set(x, d.wheel.r, s * geo.userData.z);
    q.scale.z = s; // la de la izquierda es la misma en espejo
    q.userData.front = dobla;
    b.add(q);
    return q;
  });
  const { cab, rem } = D;
  Object.assign(body.userData, { wheels: cab.wheel.x.flatMap((x, i) => pone(body, cab, i ? cab.g.wr : cab.g.wf, cab.mat, x, !i)), wheelR: cab.wheel.r, spin: body.userData.spin || 0 });
  cola.userData.wheels = rem.wheel.x.flatMap((x) => pone(cola, rem, rem.g.wt, rem.mat, x, false));
}
function quitaRuedas(body, cola) {
  for (const b of [body, cola]) { for (const q of b.userData.wheels || []) b.remove(q); b.userData.wheels = null; }
}

// ---------- quieto ----------
// uno entero y recto, como se ve de cerca, para verlo aparte (el panel de administración); null mientras se baja
export function trailerEntero(hace) {
  if (!D) { pideTrailer(); return falla ? hace() : null; }
  const m = hace();
  visteTrailer(m, 1);
  return m;
}
// parqueado y visto a media distancia: cabezal, chasis y contenedor livianos en una sola malla, para dibujar varios de una
// vez (parked.js). Dos dibujos: el del cabezal y el de atrás. undefined mientras se baja
export function trailerQuieto({ cab, box }) {
  if (!D) return undefined;
  return una('q' + cab + box, () => {
    const a = cabeza(cab, 2), b = carga(box, 2), g = junta([[a, null], [b, null, ATRAS]]);
    g.addGroup(0, a.index.count, 0); g.addGroup(a.index.count, b.index.count, 1);
    return [g, [D.cab.mat, D.rem.mat]];
  });
}
