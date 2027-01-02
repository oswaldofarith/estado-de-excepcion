// Carros detallados de cerca: modelos 3D de carros reales con licencia libre (pipeline/carros3d.json, convertidos
// por pipeline/car3d.mjs a public/carros3d/<id>.json). Cada uno se baja solo cuando un carro de ese modelo se acerca
// al jugador, así la portada no espera. Mientras no llega, o lejos, se ve el carro de siempre (carbody.js).
//
// Un modelo trae: la carrocería en una sola malla con colores por vértice (la pintura marcada para cambiar de color),
// las luces de adelante y de atrás aparte (para que brillen de noche y se rompan al chocar, igual que antes) y una
// rueda que se copia en las cuatro posiciones y gira con el carro. Con la misma convención que carbody.js: largo en
// X con la trompa hacia +X, alto en Y desde el suelo, ancho en Z. Sin texturas: los logos no pasan.
// Los que arma pipeline/carros-tripo (el Deepal S05, la Tahoe y el Haval H6) sí traen textura: <id>.webp y <id>-m.webp (la máscara
// de pintura y brillo), que se dibujan con texturedCarMat (carpaint.js) en lugar de matCar.
// Las dos puertas de adelante vienen aparte (car3d.mjs las corta de la carrocería): se abren cuando alguien sube o baja.
// Los modelos propios pueden traer además las puertas de atrás, el capó y la compuerta (más abajo, «panels»).
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { matCar, texturedCarMat, MATE } from './carpaint.js';

export const BASE = './carros3d/';
const GLOSS = [0.35, 1, 1, 0.7, 0.15, 0.03, 0.55, 0.2, 0.5, 0.5]; // por código de papel (car3d.mjs CODE)
const PAINT = 1, GLASS = 2;

let index = null; // id → créditos
const state = new Map(); // id → 'loading' | datos decodificados | 'none'
let enabled = true;

export function setDetailedCars(on) { enabled = !!on; }
export function detailedCarsOn() { return enabled; }

// la lista de modelos (pequeña); se pide una vez al empezar a manejar cerca de carros
export function loadIndex() {
  if (index) return index instanceof Promise ? null : index;
  index = fetch(BASE + 'index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []).then((list) => {
    index = new Map(list.map((e) => [e.id, e]));
    return index;
  });
  return null;
}
// el modelo detallado que usa un carro: el suyo o, si lo dice, el de otro (el del personaje usa el del Deepal S05)
export const detId = (m) => m.detail || m.id;
export function carCredits() { return index instanceof Map ? [...index.values()] : []; }
export function hasDetail(id) { return index instanceof Map && index.has(baseDe(id)); }
// Un modelo con otro dibujo encima: la misma malla y la misma máscara que otro, con su propia textura (<id>.webp), que ya trae
// el color. tinta es el gris con que está pintada la zona de pintura: teñida de ese mismo gris, la textura sale tal cual.
// Puede cambiar además dos piezas, que vienen en el mismo <id>.json: rueda (sus llantas) y copete (lo que lleva en el techo).
// «<id>-taxi» es el dibujo de taxi de ese modelo: con ponerlo aquí, su taxi (o.tx en carmodels.js) ya lo usa en la calle, en el
// trabajo de taxista y en Admin. Los taxis sin dibujo propio siguen siendo el carro de siempre pintado de amarillo.
const VARIANTES = {
  'm_kia_pregio-expreso': { de: 'm_kia_pregio', tinta: '#dedede' },
  'm_chevrolet_aveo-taxi': { de: 'm_chevrolet_aveo', tinta: '#dedede', rueda: 'ruedaTaxi', copete: 'copete' },
  'm_renault_logan-taxi': { de: 'm_renault_logan', tinta: '#dedede', rueda: 'ruedaTaxi', copete: 'copete' },
};
export const baseDe = (id) => (VARIANTES[id] ? VARIANTES[id].de : id);
export const dibujoTaxi = (id) => (VARIANTES[id + '-taxi'] ? id + '-taxi' : null);
export const variante = (d, id, mat) => {
  const V = VARIANTES[id], P = d.parts;
  return { ...d, id, tinta: V.tinta, mat, parts: V.rueda ? { ...P, wheel: P[V.rueda] } : P, copete: V.copete ? P[V.copete] : null };
};

// pide el modelo si hace falta; devuelve los datos cuando ya están
// force: aunque la opción esté apagada (el carro del personaje, que no es de los «reales»: carmodels.js)
export function detailFor(id, force) {
  if ((!enabled && !force) || !(index instanceof Map) || !index.has(baseDe(id))) return null;
  const s = state.get(id), V = VARIANTES[id];
  if (s && s !== 'loading' && s !== 'none') return s;
  if (V && !s) {
    const d = detailFor(V.de, true);
    if (d) {
      state.set(id, 'loading');
      carTex(id, true).then((t) => state.set(id, variante(d, id, texturedCarMat(t, d.mask)))).catch(() => state.set(id, 'none'));
    }
    return null;
  }
  if (!s) {
    state.set(id, 'loading');
    Promise.all([fetch(BASE + id + '.json').then((r) => (r.ok ? r.json() : null)), MeshoptDecoder.ready])
      .then(async ([j]) => {
        if (!j) return state.set(id, 'none');
        const d = decode(j);
        if (j.tex) {
          const [tx, mk] = await Promise.all([carTex(id, true), carTex(id + '-m', false)]);
          d.mask = mk; d.mat = texturedCarMat(tx, mk, !!j.negra, !!j.luces);
        }
        state.set(id, d);
      })
      .catch(() => state.set(id, 'none'));
  }
  return null;
}

// las texturas de un modelo; en el celular se achican a la mitad de memoria (setDetailTex)
let texMax = 2048;
export function setDetailTex(n) { texMax = n; }
export async function carTex(file, color) {
  let t = await new THREE.TextureLoader().loadAsync(BASE + file + '.webp');
  const im = t.image, max = color ? texMax : texMax / 2;
  if (im.width > max) {
    const c = document.createElement('canvas');
    c.width = max; c.height = Math.round((im.height * max) / im.width);
    const cx = c.getContext('2d');
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(im, 0, 0, c.width, c.height);
    t = new THREE.CanvasTexture(c);
  }
  t.flipY = false;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

function b64(s) {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
function decodePart(p) {
  const n = p.nv;
  const q = new Uint16Array(n * 4), nr = new Int8Array(n * 4), col = p.uv ? null : new Uint8Array(n * 4), uq = p.uv ? new Uint16Array(n * 2) : null, idx = new Uint16Array(p.ni);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, b64(p.pos));
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(nr.buffer), n, 4, b64(p.nrm));
  if (p.uv) MeshoptDecoder.decodeVertexBuffer(new Uint8Array(uq.buffer), n, 4, b64(p.uv));
  else MeshoptDecoder.decodeVertexBuffer(col, n, 4, b64(p.col));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.ni, 2, b64(p.idx));
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    pos[i * 3 + a] = p.min[a] + (q[i * 4 + a] / 65535) * (p.max[a] - p.min[a]);
    nrm[i * 3 + a] = nr[i * 4 + a] / 127;
  }
  return { n, pos, nrm, col, uv: uq && Float32Array.from(uq, (v) => v / 65535), idx };
}
export function decode(j) {
  const d = { id: j.id, L: j.L, W: j.W, H: j.H, wheel: j.wheel || null, doors: j.doors || null, panels: j.panels || null, aro: j.aro ? 1 : 0, volante: j.volante || null, parts: {} };
  for (const [k, p] of Object.entries(j.parts)) d.parts[k] = decodePart(p);
  // altura del techo en el medio (para el letrero del taxi)
  const b = d.parts.body;
  let top = 0;
  if (b) for (let i = 0; i < b.n; i++) if (Math.abs(b.pos[i * 3]) < 0.5 && Math.abs(b.pos[i * 3 + 2]) < 0.35) top = Math.max(top, b.pos[i * 3 + 1]);
  d.roof = top || j.H;
  return d;
}

export { decodePart, tapas }; // los usa también el bus de la Metrovía (bus3d.js)

const _c = new THREE.Color();
// geometría con colores lineales y brillo (como la que arma carbody.js); paint = color de la pintura o null
function geo(part, paint) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(part.pos.slice(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(part.nrm, 3));
  const n = part.n, C = new Float32Array(n * 3), G = new Float32Array(n);
  const pc = paint ? _c.set(paint).clone() : null; // THREE.Color.set con hex queda lineal
  const dark = pc ? pc.r * 0.3 + pc.g * 0.59 + pc.b * 0.11 < 0.01 : false;
  if (part.uv) {
    // con textura: el color de la pintura en todos los vértices; qué es pintura lo dice la máscara
    g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
    for (let i = 0; i < n; i++) { C[i * 3] = pc ? pc.r : 1; C[i * 3 + 1] = pc ? pc.g : 1; C[i * 3 + 2] = pc ? pc.b : 1; }
    G.fill(pc && MATE.has(paint) ? 0.5 : dark ? 1.15 : 1);
  } else for (let i = 0; i < n; i++) {
    const code = part.col[i * 4 + 3];
    if (code === PAINT && pc) { C[i * 3] = pc.r; C[i * 3 + 1] = pc.g; C[i * 3 + 2] = pc.b; G[i] = MATE.has(paint) ? 0.5 : dark ? 1.15 : 1; }
    else {
      for (let a = 0; a < 3; a++) C[i * 3 + a] = s2l(part.col[i * 4 + a] / 255);
      G[i] = GLOSS[code] ?? 0.35;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('gloss', new THREE.BufferAttribute(G, 1));
  g.setIndex(new THREE.BufferAttribute(part.idx, 1));
  g.computeBoundingSphere();
  return g;
}

// carrocería de cerca para un modelo y un color (la guarda carmodels.js junto a las otras)
export function detailedBody(d, color, taxi) {
  const g = geo(d.parts.body, d.tinta || color);
  if (d.copete) return mergeTwo(g, geo(d.copete, d.tinta).toNonIndexed()); // el suyo, con su dibujo
  if (!taxi) return d.parts.antena ? mergeTwo(g, geo(d.parts.antena, color).toNonIndexed()) : g;
  // letrero del taxi en el techo, como el de carbody.js
  const sign = new THREE.BoxGeometry(0.42, 0.18, 0.85).toNonIndexed();
  sign.translate(-0.1, d.roof + 0.1, 0);
  const n = sign.attributes.position.count;
  const C = new Float32Array(n * 3).fill(1), G = new Float32Array(n).fill(0.3);
  sign.setAttribute('color', new THREE.BufferAttribute(C, 3));
  sign.setAttribute('gloss', new THREE.BufferAttribute(G, 1));
  if (g.attributes.uv) { G.fill(0); sign.attributes.uv.array.fill(0); } else sign.deleteAttribute('uv'); // sin brillo, el dibujo no la toca (texturedCarMat)
  return mergeTwo(g, sign);
}
function mergeTwo(a, b) {
  const out = new THREE.BufferGeometry();
  const na = a.attributes.position.count, nb = b.attributes.position.count;
  for (const k of ['position', 'normal', 'color', 'gloss', 'uv']) {
    if (!a.attributes[k]) continue;
    const s = a.attributes[k].itemSize, arr = new Float32Array((na + nb) * s);
    arr.set(a.attributes[k].array, 0); arr.set(b.attributes[k].array, na * s);
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  const ia = a.index.array, I = new Uint32Array(ia.length + nb);
  I.set(ia, 0);
  for (let i = 0; i < nb; i++) I[ia.length + i] = na + i;
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingSphere();
  return out;
}

// ---------- cargas del balde (la Hilux con cajas, con víveres o con plátanos) ----------
// Las cargas de un modelo vienen juntas en <id>_cargas.json, con una sola textura: una pieza de cerca y otra liviana («…F») por
// carga, en las coordenadas del carro. Se bajan la primera vez que hay uno cargado; mientras tanto se ve la de cajas (carbody.js).
const cargas = new Map(); // id → 'loading' | 'none' | { mat, cajas: { g, f }, … }
let sinPintura = null;
export function cargasFor(id) {
  const s = cargas.get(id);
  if (s) return typeof s === 'string' ? null : s;
  cargas.set(id, 'loading');
  Promise.all([fetch(BASE + id + '_cargas.json').then((r) => (r.ok ? r.json() : null)), carTex(id + '_cargas', true), MeshoptDecoder.ready]).then(([j, tx]) => {
    if (!j) return cargas.set(id, 'none');
    // la máscara de los carros, de un solo punto: nada es pintura y casi nada brilla
    if (!sinPintura) { sinPintura = new THREE.DataTexture(new Uint8Array([0, 20, 0, 255]), 1, 1); sinPintura.needsUpdate = true; }
    const o = { mat: texturedCarMat(tx, sinPintura) };
    for (const k of Object.keys(j.parts)) if (!k.endsWith('F')) o[k] = { g: geo(decodePart(j.parts[k]), null), f: geo(decodePart(j.parts[k + 'F'] || j.parts[k]), null) };
    cargas.set(id, o);
  }).catch(() => cargas.set(id, 'none'));
  return null;
}
// La carga es una malla que cuelga de la carrocería: anda, salta y se vuelca con ella.
export function ponCarga(body, g, mat) {
  let c = body.userData.carga;
  if (!c) {
    c = body.userData.carga = new THREE.Mesh(g, mat);
    c.castShadow = true;
    body.add(c);
  }
  if (c.userData.sano) return c; // golpeada: se queda con su copia hundida (damage.js)
  c.geometry = g;
  c.userData.mat = mat;
  if (!body.userData.liveMat) c.material = mat; // la de un carro quemado sigue negra
  return c;
}

// luces y rueda: una por modelo
const shared = new Map();
// La tapa oscura de un faro roto (damage.js) en los modelos con textura: los triángulos de las luces de ese lado
// (0 = izquierda, 1 = derecha), 1 cm hacia afuera. Una caja como la de los demás taparía media trompa, porque aquí las
// luces dan la vuelta a la esquina.
function tapas(g) {
  const hechas = [];
  return (s) => {
    if (hechas[s]) return hechas[s];
    const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, out = [], nor = [];
    for (let t = 0; t < I.length; t += 3) {
      const z = P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2];
      if ((z > 0) !== (s === 1)) continue;
      for (let q = 0; q < 3; q++) for (let a = 0; a < 3; a++) { const i = I[t + q] * 3 + a; out.push(P[i] + N[i] * 0.01); nor.push(N[i]); }
    }
    const c = new THREE.BufferGeometry();
    c.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    c.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return (hechas[s] = c);
  };
}
export function detailedShared(d) {
  let s = shared.get(d.id);
  if (s) return s;
  const plain = (p) => {
    if (!p) return new THREE.BufferGeometry();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3));
    g.setIndex(new THREE.BufferAttribute(p.idx, 1));
    g.computeBoundingSphere();
    return g;
  };
  s = { mat: d.mat || matCar, f: plain(d.parts.head), b: plain(d.parts.tail), wheel: d.parts.wheel && d.wheel ? geo(d.parts.wheel, null) : null, wheelR: d.parts.wheelR ? geo(d.parts.wheelR, null) : null, wpos: d.wheel && d.wheel.pos, r: d.wheel ? d.wheel.r : 0.33, aro: d.aro,
    glass: d.parts.glass ? plain(d.parts.glass) : null, volante: d.parts.volante && d.volante ? ejeVolante(geo(d.parts.volante, null), d.volante) : null };
  if (d.mat) for (const g of [s.f, s.b]) g.userData.tapas = tapas(g);
  shared.set(d.id, s);
  return s;
}

// la misma rueda con el aro de este color: comparte todo menos la pintura
function aroDe(s, color) {
  const ya = (s.aros ||= new Map());
  let g = ya.get(color);
  if (!g) {
    g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(s.wheel.attributes)) if (k !== 'color') g.setAttribute(k, a);
    g.setIndex(s.wheel.index);
    const c = new THREE.Color(color), n = s.wheel.attributes.position.count, C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) C.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.boundingSphere = s.wheel.boundingSphere;
    ya.set(color, g);
  }
  return g;
}

// ruedas sueltas: se agregan al pasar a la versión de cerca y se quitan al alejarse
// (color: el del carro, para los que llevan el aro de la llanta pintado como la carrocería, como el Escarabajo)
export function attachWheels(body, s, color) {
  if (!s.wheel) return;
  const rueda = s.aro && color ? aroDe(s, color) : s.wheel, ya = body.userData.wheels;
  if (ya) { if (s.aro) for (const w of ya) w.geometry = rueda; return; } // ya las tiene: solo cambia el color del aro
  const ws = [];
  s.wpos.forEach((p, q) => {
    const w = new THREE.Mesh((q > 1 && s.wheelR) || rueda, s.mat); // wheelR: las de atrás, si son distintas (busurbano.js)
    w.position.set(p[0], p[1], p[2]);
    // las del lado derecho (z negativo) son la misma rueda en espejo
    if (q & 1) w.scale.z = -1;
    w.castShadow = false;
    w.userData.front = q < 2;
    body.add(w);
    ws.push(w);
  });
  body.userData.wheels = ws;
  body.userData.wheelR = s.r;
  body.userData.spin = 0;
}
export function detachWheels(body) {
  const ws = body.userData.wheels;
  if (!ws) return;
  for (const w of ws) body.remove(w);
  body.userData.wheels = null;
}
// ---------- lo suelto de los descapotados: el parabrisas transparente y el volante que gira (abierto.js) ----------
const vidrioClaro = new THREE.MeshPhongMaterial({ color: '#dfeeee', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, specular: '#ffffff', shininess: 90 });
// el volante con su centro en el origen y su eje en z: así gira con un solo ángulo
function ejeVolante(g, v) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...v.eje).normalize());
  g.translate(-v.c[0], -v.c[1], -v.c[2]).applyQuaternion(q.clone().invert());
  g.computeBoundingSphere();
  return { g, c: v.c, q };
}
export function attachSueltas(body, s) {
  if (body.userData.sueltas || (!s.glass && !s.volante)) return;
  const o = (body.userData.sueltas = {}), negro = !!body.userData.liveMat;
  if (s.volante) {
    const p = (o.pie = new THREE.Group()); // inclinado como la columna; adentro, el aro
    p.position.set(...s.volante.c); p.quaternion.copy(s.volante.q);
    o.volante = body.userData.volante = new THREE.Mesh(s.volante.g, negro ? body.material : s.mat);
    o.volante.layers.mask = body.layers.mask;
    p.add(o.volante); body.add(p);
  }
  if (s.glass) {
    o.glass = new THREE.Mesh(s.glass, vidrioClaro);
    o.glass.renderOrder = 1; o.glass.visible = !negro; o.glass.layers.mask = body.layers.mask;
    body.add(o.glass);
  }
}
export function detachSueltas(body) {
  const o = body.userData.sueltas;
  if (!o) return;
  if (o.pie) body.remove(o.pie);
  if (o.glass) body.remove(o.glass);
  body.userData.sueltas = body.userData.volante = null;
}
// giro y dirección de las ruedas (actors.js, en cada cuadro)
export function spinWheels(v, body) {
  const ws = body.userData.wheels;
  const now = performance.now();
  const dt = Math.min(0.1, (now - (body.userData.wt || now)) / 1000);
  body.userData.wt = now;
  const sp = v.speed || 0;
  body.userData.spin = (body.userData.spin - (sp * dt) / (body.userData.wheelR || 0.33)) % (Math.PI * 2);
  const steer = -(v.steerVis || 0) * 0.45;
  for (const w of ws) { w.rotation.z = body.userData.spin; w.rotation.y = w.userData.front ? steer : 0; }
}

// ---------- puertas de adelante y, en los modelos que las traen, las de atrás, el capó y la compuerta ----------
// La geometría de cada puerta para un modelo y un color, con el eje en la bisagra (la punta de adelante, por fuera)
// y el lado de adentro oscuro (las mismas caras al revés). La guarda carmodels.js junto a la carrocería.
// Un modelo propio (pipeline/ceibo-chongon.mjs) puede traer además «panels»: las puertas de atrás ('rr' la derecha,
// 'rl' la izquierda), el capó ('hood') y la compuerta ('gate'), cada uno con su pieza, su bisagra, el eje de giro
// ('y' o 'z'), el ángulo abierto (con signo) y hacia dónde mira su piel por fuera (para oscurecerla por dentro).
const INNER = [0.035, 0.036, 0.04];
export const PANEL_IDS = ['rr', 'rl', 'hood', 'gate'];
const LEAVES = [1, -1, ...PANEL_IDS];
const OPEN = 1.15; // radianes, las puertas de adelante
function leafGeo(part, color, hinge, outward) {
  const g = geo(part, color);
  const n = part.n, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, G = g.attributes.gloss.array;
  const P2 = new Float32Array(n * 6), N2 = new Float32Array(n * 6), C2 = new Float32Array(n * 6), G2 = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    P2[i * 3 + a] = P2[(n + i) * 3 + a] = P[i * 3 + a] - hinge[a];
    N2[i * 3 + a] = N[i * 3 + a]; N2[(n + i) * 3 + a] = -N[i * 3 + a];
    C2[i * 3 + a] = C[i * 3 + a]; C2[(n + i) * 3 + a] = INNER[a];
  }
  G2.set(G, 0); G2.fill(0.15, n);
  // la copia oscura al revés solo de las caras que miran hacia afuera (la piel): las que ya miran hacia adentro (el
  // forro de la puerta) quedan como vienen; su copia se vería desde afuera por las rendijas
  const ia = part.idx, I = [...ia];
  for (let t = 0; t < ia.length; t += 3) {
    const a = ia[t] * 3, b = ia[t + 1] * 3, c = ia[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz);
    if (nl > 0 && (nx * outward[0] + ny * outward[1] + nz * outward[2]) / nl < -0.15) continue;
    I.push(n + ia[t], n + ia[t + 2], n + ia[t + 1]);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P2, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(N2, 3));
  o.setAttribute('color', new THREE.BufferAttribute(C2, 3));
  o.setAttribute('gloss', new THREE.BufferAttribute(G2, 1));
  if (part.uv) {
    const U = new Float32Array(n * 4);
    U.set(part.uv, 0); U.set(part.uv, n * 2);
    o.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  }
  o.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
  o.computeBoundingSphere();
  g.dispose();
  return o;
}
export function detailedDoors(d, color) {
  if (d.tinta) color = d.tinta;
  if (!d.doors || !d.parts.doorL || !d.parts.doorR) return null;
  const out = {};
  for (const h of d.doors) {
    out[h.side] = { g: leafGeo(d.parts[h.side > 0 ? 'doorR' : 'doorL'], color, h.hinge, [0, 0, h.side]), hinge: h.hinge, axis: 'y', open: h.side * OPEN };
  }
  for (const p of d.panels || []) {
    if (!PANEL_IDS.includes(p.id) || !d.parts[p.part]) continue;
    out[p.id] = { g: leafGeo(d.parts[p.part], color, p.hinge, p.out || [0, 0, 0]), hinge: p.hinge, axis: p.axis === 'z' ? 'z' : 'y', open: +p.open || 0, nombre: p.nombre };
  }
  return out;
}
// para soltar las geometrías de un juego de puertas (carmodels.js, admin.js)
export function doorGeos(doors) { return doors ? LEAVES.filter((k) => doors[k]).map((k) => doors[k].g) : []; }
// se ponen con la versión de cerca (sin ellas la carrocería tiene el hueco) y se quitan al alejarse
export function attachDoors(body, doors) {
  const old = body.userData.doors;
  if (old && old.src === doors) return;
  detachDoors(body);
  if (!doors) return;
  const m = { src: doors };
  for (const sd of LEAVES) {
    const dr = doors[sd];
    if (!dr) continue;
    const mesh = new THREE.Mesh(dr.g, body.material);
    mesh.position.set(dr.hinge[0], dr.hinge[1], dr.hinge[2]);
    mesh.castShadow = body.castShadow;
    mesh.userData.door = sd;
    mesh.userData.axis = dr.axis; mesh.userData.open = dr.open; mesh.userData.nombre = dr.nombre;
    body.add(mesh);
    m[sd] = mesh;
  }
  body.userData.doors = m;
}
export function detachDoors(body) {
  const m = body.userData.doors;
  if (!m) return;
  for (const sd of LEAVES) if (m[sd]) body.remove(m[sd]);
  body.userData.doors = null;
}
// abre la puerta de un lado (1 = +Z, la del pasajero; -1 = la del conductor) y la cierra sola después de unos
// segundos. Se guarda en el carro, así sirve aunque todavía no esté de cerca. También vale para 'rr', 'rl',
// 'hood' y 'gate' en los modelos que los traen.
export function swingDoor(v, side, secs) {
  if (!v) return;
  const s = v.doorSwing || (v.doorSwing = { 1: { a: 0, until: 0 }, [-1]: { a: 0, until: 0 } });
  (s[side] || (s[side] = { a: 0, until: 0 })).until = performance.now() + secs * 1000;
}
// las puertas de atrás, el capó y la compuerta se quedan abiertos hasta que se cierran a mano o el carro arranca
export function carPanels(v) {
  const m = v && v.mesh && v.mesh.userData.body && v.mesh.userData.body.userData.doors;
  return m ? PANEL_IDS.filter((k) => m[k]) : [];
}
// cómo se llama lo que se abre, si no es lo de siempre: en el Escarabajo adelante va el baúl y atrás el motor
export function panelNombre(v, id) { const m = v.mesh.userData.body.userData.doors; return (m && m[id] && m[id].userData.nombre) || id; }
export function panelOpen(v, id) { const s = v && v.doorSwing && v.doorSwing[id]; return !!s && s.until > performance.now(); }
export function setPanel(v, id, open) {
  if (!v) return;
  const s = v.doorSwing || (v.doorSwing = { 1: { a: 0, until: 0 }, [-1]: { a: 0, until: 0 } });
  (s[id] || (s[id] = { a: 0, until: 0 })).until = open ? Infinity : 0;
}
export function animDoors(v, body) {
  const s = v.doorSwing, m = body.userData.doors;
  if (m && m[1].material !== body.material) for (const sd of LEAVES) if (m[sd]) m[sd].material = body.material; // quemado (damage.js) o normal
  if (!s) return;
  const now = performance.now();
  const dt = Math.min(0.1, (now - (s.t || now)) / 1000);
  s.t = now;
  const moving = Math.abs(v.speed || 0) > 1.5;
  let busy = false;
  for (const sd of LEAVES) {
    const d = s[sd];
    if (!d) continue;
    // con el carro andando, lo que quedó abierto se cierra solo
    if (moving && d.until === Infinity) d.until = 0;
    const want = now < d.until ? 1 : 0, slow = sd === 'hood' || sd === 'gate' ? 0.55 : 1;
    if (d.a !== want) d.a = want > d.a ? Math.min(1, d.a + dt * 3.2 * slow) : Math.max(0, d.a - dt * 2.6 * slow);
    busy = busy || d.a > 0 || want > 0;
    // al abrir sale rápido y frena al final; al cerrar golpea. d.k: hasta dónde abre (con poco lugar al lado, puerta.js)
    const k = d.a;
    d.e = (want ? 1 - (1 - k) * (1 - k) : k * (2 - k) * 0.5 + k * k * 0.5) * (d.k ?? 1);
    if (m && m[sd]) m[sd].rotation[m[sd].userData.axis] = m[sd].userData.open * d.e;
  }
  if (!busy) {
    if (m) for (const sd of LEAVES) if (m[sd]) m[sd].rotation[m[sd].userData.axis] = 0;
    v.doorSwing = null;
  }
}
