// El articulado de la Metrovía, modelado a partir de las láminas del usuario (pipeline/bus-metrovia): cabina, cola,
// ruedas y luces en public/carros3d/metrovia.json, con una sola textura (metrovia.webp) y su máscara de brillo.
// - Se baja solo cuando un bus anda cerca. Mientras no llega, y en las pruebas sin navegador, se ve el de cajas (metrobus.js).
// - Dos distancias: de cerca el modelo entero con sus ruedas; de lejos unas pocas caras con la misma textura.
// - El fuelle no viene en el archivo: se arma aquí y se dobla con el bus. Cada pliegue es un anillo entre el marco de la
//   cabina y el de la cola, así que los dos extremos quedan siempre pegados a su cuerpo.
// Tiene puertas solo a la izquierda (tres dobles), como en las láminas; por eso para en los andenes que le quedan de ese lado.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodePart, carTex, tapas } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { headMat, tailMat } from './fx.js';

const BASE = './carros3d/metrovia';
const LLEGA = 330; // a esta distancia se empieza a bajar
let CERCA = 60, LEJOS = 70, MAX = 4; // y cuántos enteros a la vez (el que se maneja siempre entra)
export function setBusLejos(m, max = MAX) { CERCA = m; LEJOS = m * 1.15; MAX = max; } // en el celular, el modelo entero solo más cerca y menos a la vez
const cerca = new Map(); // los que están a esa distancia
export function fueraBus(v) { cerca.delete(v); soltarFuelle(v); }

let D = null, pide = null; // los datos ya listos
export function busListo() { return D; }
export function ponBus(j, mat) { D = arma(j, mat); } // (también para la prueba en Node)
export function pideBus() {
  if (pide || typeof fetch !== 'function') return pide;
  pide = Promise.all([fetch(BASE + '.json').then((r) => (r.ok ? r.json() : null)), carTex('metrovia', true), carTex('metrovia-m', false), MeshoptDecoder.ready])
    .then(([j, tex, mask]) => { if (j) ponBus(j, texturedCarMat(tex, mask)); })
    .catch((e) => { D = null; console.warn('no llegó el articulado', e); });
  return pide;
}

const PINTURA = 0.7305; // con este color de vértice la imagen se ve tal cual (carpaint.js)
function arma(j, mat) {
  const g = {};
  for (const [k, q] of Object.entries(j.parts)) {
    const p = decodePart(q), b = (g[k] = new THREE.BufferGeometry());
    b.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
    b.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3));
    b.setIndex(new THREE.BufferAttribute(p.idx, 1));
    b.computeBoundingSphere();
    if (k === 'head' || k === 'tail') { b.userData.tapas = tapas(b); continue; }
    b.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
    b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.n * 3).fill(PINTURA), 3));
    b.setAttribute('gloss', new THREE.BufferAttribute(new Float32Array(p.n).fill(1), 1));
  }
  return { ...j, g, mat };
}

// ---------- de cerca o de lejos (lo llama updateCarLods, unas veces por segundo) ----------
export function lodBus(v, px, pz) {
  const m = v.mesh, body = m && m.userData.body, rear = m && m.userData.rear;
  if (!body || !rear) return;
  const d = Math.hypot(v.pos.x - px, v.pos.z - pz), u = body.userData;
  if (!D) { if (d < LLEGA) pideBus(); return; }
  let lv = v.driver === 'player' || d < (u.busLv === 1 ? LEJOS : CERCA) ? 1 : 2;
  if (lv === 1) {
    cerca.set(v, v.driver === 'player' ? 0 : d);
    let antes = 0;
    for (const [o, q] of cerca) if (o !== v && q < d * (u.busLv === 1 ? 0.88 : 1)) antes++;
    if (antes >= MAX && v.driver !== 'player') lv = 2;
  } else cerca.delete(v);
  if (lv === u.busLv) return;
  if (u.dentGeo) { // uno abollado se queda con su geometría, salvo que el golpe haya sido en la de lejos o la de cajas
    if (u.busLv === 1 || lv === 2) return;
    u.dentGeo.dispose();
    u.dentGeo = u.origGeo = u.orig = u.lampShift = null;
  }
  viste(v, lv);
}
function viste(v, lv) {
  const body = v.mesh.userData.body, rear = v.mesh.userData.rear, u = body.userData;
  u.busLv = lv;
  const g = D.g, cola = rear.userData.body, L = lv === 1 ? '' : 'L';
  body.geometry = g['front' + L]; cola.geometry = g['rear' + L];
  if (u.liveMat) u.liveMat = D.mat; else body.material = D.mat; // quemado: se le deja lo negro (damage.js)
  cola.material = D.mat;
  luz(body, headMat, g.head); luz(cola, tailMat, g.tail);
  if (lv === 1) ponRuedas(body, cola); else quitaRuedas(body, cola);
  ponFuelle(v, lv);
}
// uno entero y recto, como se ve de cerca, para verlo aparte (el panel de administración); null mientras se baja.
// arma: makeMetroMesh. Al quitarlo hay que devolver su fuelle (soltarFuelle)
export function busEntero(arma) {
  if (!D) { pideBus(); return null; }
  const mesh = arma('metro');
  viste({ mesh }, 1);
  return mesh;
}
// detenido y visto a media distancia: las dos mitades livianas y el fuelle recto en una sola malla, para dibujar varios
// de una vez (parked.js); null mientras se baja
let quieto = null;
export function busQuieto() {
  if (!D) { pideBus(); return null; }
  if (quieto) return quieto;
  const P = [], N = [], U = [], C = [], B = [], I = [], une = (g, dx) => {
    const n = P.length / 3, a = g.attributes;
    for (let i = 0; i < a.position.count; i++) {
      P.push(a.position.getX(i) + dx, a.position.getY(i), a.position.getZ(i)); N.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i));
      U.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0); B.push(a.gloss ? a.gloss.getX(i) : 0);
      if (a.color) C.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); else C.push(0.13, 0.12, 0.12); // el fuelle: sin brillo, el color del vértice
    }
    for (let i = 0; i < g.index.count; i++) I.push(n + g.index.getX(i));
  };
  une(D.g.frontL, 0);
  une(D.g.rearL, -(D.LF / 2 + D.GAP * 2 + D.LR / 2));
  une(new THREE.BoxGeometry(D.GAP * 2 + 0.1, Y1 - Y0, Z1 * 2).translate(0, (Y0 + Y1) / 2, 0), -(D.LF / 2 + D.GAP));
  const g = new THREE.BufferGeometry();
  for (const [k, l, m] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['gloss', B, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, m));
  g.setIndex(I);
  return (quieto = [g, D.mat]);
}
function luz(b, mat, g) {
  const c = b.children.find((q) => q.isMesh && q.material === mat);
  if (c) { c.geometry = g; c.userData.shared = g; }
}

// las cuatro de la cabina en el orden que esperan spinWheels y el manejo (adelante primero, derecha y luego izquierda)
function ponRuedas(body, cola) {
  if (body.userData.wheels) return;
  const w = D.wheel, una = (b, geo, x, s, dobla) => {
    const q = new THREE.Mesh(geo, D.mat);
    q.position.set(x, w.y, s * w.z);
    q.scale.z = s; // la de la izquierda es la misma en espejo
    q.userData.front = dobla;
    b.add(q);
    return q;
  };
  const ws = [];
  w.front.forEach((x, i) => { for (const s of [1, -1]) ws.push(una(body, i ? D.g.wheelR : D.g.wheelF, x, s, !i)); });
  Object.assign(body.userData, { wheels: ws, wheelR: w.r, spin: body.userData.spin || 0 });
  cola.userData.wheels = w.rear.flatMap((x) => [1, -1].map((s) => una(cola, D.g.wheelR, x, s, false)));
}
function quitaRuedas(body, cola) {
  for (const b of [body, cola]) { for (const q of b.userData.wheels || []) b.remove(q); b.userData.wheels = null; }
}

// ---------- el fuelle ----------
const matFuelle = new THREE.MeshLambertMaterial({ vertexColors: true });
const Y0 = 0.37, Y1 = 3.0, Z1 = 1.255, R = 0.17, SALE = 0.055; // el contorno, un poco más chico que la carrocería, y cuánto sale cada pliegue
// contorno redondeado, visto desde atrás: [y, z, ny, nz]
function contorno(corto) {
  const o = [], q = corto ? [0.5] : [0, 0.5, 1];
  for (const [cy, cz, a0] of [[Y1 - R, Z1 - R, 0], [Y0 + R, Z1 - R, 1], [Y0 + R, -Z1 + R, 2], [Y1 - R, -Z1 + R, 3]]) for (const t of q) {
    const a = ((a0 + t) * Math.PI) / 2, ny = Math.cos(a), nz = Math.sin(a), r = corto ? R * 1.25 : R;
    o.push([cy + ny * r, cz + nz * r, ny, nz]);
  }
  return o;
}
const FORMAS = {};
function forma(lv) {
  if (FORMAS[lv]) return FORMAS[lv];
  const P = contorno(lv === 2), np = P.length, nr = lv === 1 ? 29 : 5, C = [], I = [], c = new THREE.Color();
  for (let i = 0; i < nr; i++) for (let k = 0; k < np; k++) {
    c.set(lv === 2 ? '#6b6a68' : i === 14 ? '#c9ccce' : i % 2 ? '#a7a099' : '#3f4042');
    const s = 0.8 + 0.2 * Math.min(1, (P[k][0] - Y0) / 1.2); // abajo, con el polvo de la calle
    C.push(c.r * s, c.g * s, c.b * s);
    if (i) { const k1 = (k + 1) % np, a = (i - 1) * np + k, b = (i - 1) * np + k1, d = i * np + k, e = i * np + k1; I.push(a, d, b, b, d, e); }
  }
  return (FORMAS[lv] = { P, np, nr, color: new THREE.Float32BufferAttribute(C, 3), index: new THREE.Uint16BufferAttribute(I, 1) });
}
const libres = { 1: [], 2: [] }; // las que dejan los buses que ya no están o que cambiaron de distancia
function ponFuelle(v, lv) {
  const u = v.mesh.userData;
  soltarFuelle(v);
  let m = libres[lv].pop();
  if (!m) {
    const F = forma(lv), g = new THREE.BufferGeometry(), n = F.np * F.nr;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', F.color);
    g.setIndex(F.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-(D.LF / 2 + D.GAP), 1.7, 0), 2.6);
    m = new THREE.Mesh(g, matFuelle);
    m.castShadow = lv === 1;
    m.userData.lv = lv;
  }
  m.userData.antes = null;
  v.mesh.add(m);
  u.fuelle = m;
  doblaFuelle(v);
}
export function soltarFuelle(v) {
  const u = v.mesh && v.mesh.userData, m = u && u.fuelle;
  if (!m) return;
  v.mesh.remove(m);
  u.fuelle = null;
  libres[m.userData.lv].push(m);
}
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4();
export function doblaFuelle(v) {
  const u = v.mesh.userData, m = u.fuelle;
  if (!m) return;
  const body = u.body, rear = u.rear, cola = rear.userData.body, lv = m.userData.lv;
  body.updateMatrix(); rear.updateMatrix(); cola.updateMatrix();
  _a.copy(body.matrix); _b.multiplyMatrices(rear.matrix, cola.matrix);
  // solo cuando los dos cuerpos se movieron entre sí
  const A = _a.elements, B = _b.elements, q = m.userData.antes || (m.userData.antes = new Float32Array(32).fill(9));
  let dif = 0;
  for (let i = 0; i < 16; i++) dif = Math.max(dif, Math.abs(A[i] - q[i]), Math.abs(B[i] - q[16 + i]));
  if (dif < (lv === 1 ? 0.0015 : 0.012)) return;
  q.set(A); q.set(B, 16);
  const { P, np, nr } = forma(lv), xa = -D.LF / 2 + 0.01, xb = D.LR / 2 - 0.01;
  const pos = m.geometry.attributes.position.array, nor = m.geometry.attributes.normal.array;
  // en la curva el anillo del medio quedaría más angosto: se le devuelve el ancho
  const cos = A[0] * B[0] + A[1] * B[1] + A[2] * B[2], ancho = 1 / Math.sqrt(Math.max(0.5, (1 + cos) / 2)) - 1;
  for (let i = 0, o = 0; i < nr; i++) {
    const t = i / (nr - 1), s = 1 - t, sale = lv === 2 ? SALE * 0.5 * (t > 0 && t < 1) : i === 14 ? SALE * 1.1 : i % 2 ? SALE : 0, w = ancho * 4 * t * s;
    for (let k = 0; k < np; k++, o += 3) {
      const y = P[k][0], z = P[k][1], ny = P[k][2], nz = P[k][3];
      for (let e = 0; e < 3; e++) {
        const up = A[4 + e] * s + B[4 + e] * t, la = A[8 + e] * s + B[8 + e] * t;
        const n = up * ny + la * nz;
        nor[o + e] = n;
        pos[o + e] = (A[e] * xa + A[12 + e]) * s + (B[e] * xb + B[12 + e]) * t + up * y + la * z * (1 + w) + n * sale;
      }
    }
  }
  m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true;
}
