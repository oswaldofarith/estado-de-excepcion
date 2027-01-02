// El gusanito: el tren de paseo que va por los barrios con música y luces. Modelo 3D hecho con las láminas de Oswaldo (pipeline/gusanito):
// la cabeza, que es la que jala, y un vagón que se repite. Adentro lleva un Toyota Land Cruiser FJ40 (fichas.js): chasis aparte, motor de seis
// cilindros con mucha fuerza desde abajo y casi la misma distancia entre ejes.
//   · los vagones siguen a la cabeza con su propia física (vagones.js);
//   · va lleno de gente que baila (gusanitogente.js), con los focos del techo al compás (gusanitoluces.js) y su música (gusanitosonido.js);
//   · no tiene puertas: el que maneja va a la vista, con las manos en el volante (abierto.js).
// Los modelos se bajan cuando hay uno cerca; mientras tanto se ve un cuerpo sencillo con la misma forma y los mismos colores.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_TYPES } from './actors.js';
import { BASE, decode, carTex, detailedBody, detailedShared, attachWheels, detachWheels } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { bodyMat, lamps } from './carmodels.js';
import { NIGHT, headMat, tailMat } from './fx.js';
import { ponHaz } from './haz.js';
import { Builder, PRIM, M } from './geom.js';
import { fichaDe } from './fichas.js';
import { alMover as alMoverAbierto } from './abierto.js';
import { arrastra } from './vagones.js';
import { ponFocos, mallasFocos, charco, deNoche } from './gusanitoluces.js';
import { genteLista, geosGente, matGente, hasta, luzGente } from './gusanitogente.js';

export const ID = 'gusanito', VAGONES = 3;
const L = 4.397, W = 1.86, H = 2.24, CERCA = 0, LEJOS = 1;
const VERDE = '#5fa81f', ROSADO = '#c23a8c', AMARILLO = '#dcae28', CELESTE = '#4fa9d0', MORADO = '#5d2f86', NEGRO = '#191919';
const EJE = 0.81; // del centro del vagón a su eje, hacia atrás
const VE_GENTE = [55, 75]; // a cuántos metros deja de verse la gente [teléfono, computadora]

// ---------- el cuerpo sencillo ----------
const matSencillo = new THREE.MeshLambertMaterial({ vertexColors: true });
const sombraMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
const quemado = new THREE.MeshLambertMaterial({ color: '#1c1a18' });
const caja = (b, x, y, z, l, h, w, col, rz = 0) => b.addGeometry(PRIM.box, M(x, y + h / 2, z, l, h, w, 0, 0, rz), col);
const llanta = (b, x, r, z) => b.addGeometry(PRIM.cyl12, M(x, r, z, r * 2, 0.22, r * 2, 0, Math.PI / 2), NEGRO);
// el techo a franjas, con su faldón
function techo(b, x0, x1, w, y) {
  const n = 7, l = (x1 - x0) / n, C = [ROSADO, CELESTE, AMARILLO, ROSADO, CELESTE, AMARILLO, ROSADO];
  caja(b, (x0 + x1) / 2, y - 0.1, 0, x1 - x0, 0.14, w, AMARILLO);
  for (let i = 0; i < n; i++) { const a = i === 0 || i === n - 1 ? 0.55 : 1; caja(b, x0 + l * (i + 0.5), y + 0.02, 0, l, 0.2 * a, w * 0.94, C[i]); caja(b, x0 + l * (i + 0.5), y + 0.2 * a, 0, l, 0.13 * a, w * 0.6, C[i]); }
}
let base = null;
function geosBase() {
  if (base) return base;
  const c = new Builder();
  caja(c, 1.1, 0.5, 0, 1.0, 0.55, 1.5, VERDE); caja(c, 1.75, 0.42, 0, 0.5, 0.75, 1.2, VERDE); caja(c, 1.95, 0.5, 0, 0.16, 0.2, 0.8, '#b3201c'); caja(c, 2.03, 0.85, 0, 0.2, 0.22, 0.24, ROSADO);
  for (const s of [-1, 1]) { caja(c, 1.72, 1.1, s * 0.25, 0.3, 0.24, 0.26, '#f2f2f2'); caja(c, 1.88, 1.16, s * 0.25, 0.04, 0.12, 0.12, '#2f78c0'); caja(c, 1.5, 1.15, s * 0.3, 0.05, 0.6, 0.05, MORADO, 0.3); caja(c, -0.3, 0.5, s * 0.72, 1.1, 0.34, 0.06, VERDE); caja(c, -1.5, 0.5, s * 0.72, 1.1, 0.5, 0.06, VERDE); caja(c, -0.2, 0.34, s * 0.78, 2.0, 0.17, 0.08, ROSADO); caja(c, 0.42, 1.0, s * 0.72, 0.07, 0.85, 0.07, VERDE); caja(c, -1.95, 1.0, s * 0.72, 0.07, 0.85, 0.07, VERDE); for (const x of [1.091, -1.233]) llanta(c, x, 0.327, s * 0.765); }
  caja(c, -0.7, 0.4, 0, 2.7, 0.14, 1.4, NEGRO); caja(c, 0.45, 0.6, 0, 0.3, 0.55, 1.4, NEGRO);
  for (const x of [-0.2, -1.0]) { caja(c, x, 0.55, 0, 0.45, 0.4, 1.3, MORADO); caja(c, x - 0.27, 0.9, 0, 0.1, 0.42, 1.3, MORADO); }
  techo(c, -2.16, 0.6, 1.78, 1.87);
  const v = new Builder();
  caja(v, 1.15, 0.45, 0, 0.6, 0.7, 1.3, VERDE); caja(v, -1.55, 0.45, 0, 0.4, 0.7, 1.4, VERDE); caja(v, -0.15, 0.38, 0, 2.6, 0.08, 1.4, NEGRO); caja(v, 1.7, 0.36, 0, 1.3, 0.08, 0.1, NEGRO);
  for (const s of [-1, 1]) { caja(v, -0.1, 0.5, s * 0.74, 2.9, 0.3, 0.06, VERDE); caja(v, -0.1, 0.34, s * 0.76, 2.9, 0.18, 0.07, ROSADO); caja(v, 0.875, 0.8, s * 0.695, 0.08, 1.05, 0.08, VERDE); caja(v, -1.348, 0.8, s * 0.695, 0.08, 1.05, 0.08, VERDE); llanta(v, -EJE, 0.293, s * 0.765); }
  for (const x of [0.4, -0.3, -1.01]) { caja(v, x, 0.44, 0, 0.42, 0.38, 1.3, MORADO); caja(v, x - 0.25, 0.8, 0, 0.1, 0.42, 1.3, MORADO); }
  techo(v, -1.83, 1.6, 1.77, 1.87);
  const luz = (x, y, z, h, w) => { const q = new Builder(); for (const s of [-1, 1]) caja(q, x, y, s * z, 0.05, h, w, '#ffffff'); return q.build(); };
  const plano = (l, w) => new THREE.PlaneGeometry(l, w).rotateX(-Math.PI / 2);
  return (base = { cabeza: c.build(), vagon: v.build(), f: luz(1.92, 0.58, 0.55, 0.15, 0.15), b: luz(-2.1, 0.75, 0.6, 0.14, 0.1), bv: luz(-1.76, 0.95, 0.6, 0.14, 0.1), sombra: plano(L, W * 1.05), sombraV: plano(3.5, 1.86) });
}

// ---------- las piezas ----------
const suelo = (geo) => { const s = new THREE.Mesh(geo, sombraMat); s.position.y = 0.16; return s; };
function arma() {
  const B = geosBase(), g = new THREE.Group(), body = new THREE.Mesh(B.cabeza, matSencillo), luz = charco(6.4, 4.6);
  body.castShadow = true;
  body.add(new THREE.Mesh(B.f, headMat), new THREE.Mesh(B.b, tailMat));
  luz.position.x = -0.3;
  g.add(body, suelo(B.sombra), luz);
  Object.assign(g.userData, { body, vagones: [], charcos: [luz] });
  ponHaz(g, L, { largo: 22, hw: 5.5 });
  // cada vagón: un grupo en su eje, a ras del piso; adentro, lo que se inclina con la lanza; y adentro, la carrocería
  for (let i = 0; i < VAGONES; i++) {
    const q = new THREE.Group(), inc = new THREE.Group(), b = new THREE.Mesh(B.vagon, matSencillo), s = suelo(B.sombraV), c = charco(6, 4.6);
    b.castShadow = true; b.position.x = EJE;
    b.add(new THREE.Mesh(B.bv, tailMat));
    s.position.x = EJE - 0.19; c.position.x = EJE;
    inc.add(b); q.add(inc, s, c);
    q.userData = { inc, body: b };
    q.position.set(-2.253 - 3.14 - i * 4.085, 0, 0);
    g.add(q); g.userData.vagones.push(q); g.userData.charcos.push(c);
  }
  const s = listo();
  if (s) viste(g, s, LEJOS);
  return g;
}

// ---------- los modelos ----------
let modelo = null; // null | 'pedido' | { cabeza, vagon }
const vidrio = new THREE.MeshPhongMaterial({ color: '#dfeeee', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, specular: '#ffffff', shininess: 90 });
// Los focos del techo alumbran la pintura de noche (sin luces de verdad): el azul de la máscara y un poco de su propio color
function pintura(tex, brillo) {
  const m = texturedCarMat(tex, brillo), antes = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    antes(sh);
    sh.uniforms.uNoche = NIGHT;
    sh.fragmentShader = 'uniform float uNoche;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 tc = texture2D(map, vMapUv).rgb; totalEmissiveRadiance += tc * (texture2D(uMask, vMapUv).b * (0.12 + 1.1 * uNoche) + 0.10 + 0.05 * uNoche); }');
  };
  m.customProgramCacheKey = () => 'gye-gusanito-1';
  return m;
}
// arma lo que hace falta a partir del archivo de una pieza (también en las pruebas de Node, sin texturas)
function pieza(j, tex, brillo) {
  const d = decode(j), far = detailedBody({ ...d, parts: { body: d.parts.far } }, null), mat = pintura(tex, brillo);
  let glass = null;
  if (d.parts.glass) { const p = d.parts.glass; glass = new THREE.BufferGeometry(); glass.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); glass.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3)); glass.setIndex(new THREE.BufferAttribute(p.idx, 1)); }
  return { piezas: detailedShared({ ...d, id: j.id, mat }), geo: [detailedBody(d, null), far], glass, focos: j.focos, delante: j.delante, asientos: j.asientos };
}
export function preparaModelo(cab, vag) {
  const s = { cabeza: pieza(...cab), vagon: pieza(...vag), luces: [] };
  let f = ponFocos(s.cabeza, 0); s.luces.push(f);
  for (let i = 0; i < VAGONES; i++) s.luces.push((f = ponFocos(s.vagon, f.sigue)));
  return (modelo = s);
}
function listo() {
  if (modelo) return modelo === 'pedido' ? null : modelo;
  if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
  modelo = 'pedido';
  const baja = (id) => Promise.all([fetch(`${BASE}${id}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), carTex(id, true), carTex(id + '-m', false)]);
  Promise.all([baja('gusanito_cabeza'), baja('gusanito_vagon'), MeshoptDecoder.ready]).then(([a, b]) => preparaModelo(a, b))
    .catch(() => { setTimeout(() => { if (modelo === 'pedido') modelo = null; }, 20000); }); // sin señal: el cuerpo sencillo, y se intenta más tarde
  return null;
}
const cuelga = (body, m) => { m.layers.mask = body.layers.mask; body.add(m); return m; };
function visteUna(body, s, luces, nivel, negra) {
  const ud = body.userData;
  if (ud.nivel === nivel) return;
  if (ud.nivel === undefined) {
    if (ud.dentGeo) return; // ya abollada antes de que llegue el modelo: se queda como está (damage.js)
    bodyMat(body, s.piezas.mat); lamps(body, s.piezas.f, s.piezas.b);
    ud.focos = mallasFocos(luces); for (const m of ud.focos) cuelga(body, m);
    if (s.glass) { ud.glass = cuelga(body, new THREE.Mesh(s.glass, vidrio)); ud.glass.renderOrder = 1; }
  }
  if (!ud.dentGeo) { // abollada: se queda con la malla que tenía al chocar
    body.geometry = s.geo[nivel];
    if (nivel === CERCA) { attachWheels(body, s.piezas); for (const w of ud.wheels || []) w.layers.mask = body.layers.mask; } else detachWheels(body); // de lejos van en la malla
  }
  if (ud.glass) ud.glass.visible = nivel === CERCA && !negra;
  ud.nivel = nivel;
}
function viste(g, s, nivel, negra = false) {
  visteUna(g.userData.body, s.cabeza, s.luces[0], nivel, negra);
  g.userData.vagones.forEach((q, i) => visteUna(q.userData.body, s.vagon, s.luces[i + 1], nivel, negra));
}

// ---------- la gente ----------
let mejora = null, celular = 1;
// n: cuántos pasajeros; primero se llena la cabeza y después los vagones, del primero al último
function sienta(g, n, ve) {
  const s = modelo;
  if (!s || s === 'pedido') return;
  const geos = ve ? genteLista([s.cabeza.asientos, s.vagon.asientos], VAGONES, mejora) : geosGente.length ? geosGente : null;
  if (!geos) return;
  [g.userData.body, ...g.userData.vagones.map((q) => q.userData.body)].forEach((body, k) => {
    const ud = body.userData, cupo = k ? s.vagon.asientos.length : s.cabeza.asientos.length - 1, van = Math.max(0, Math.min(cupo, n));
    n -= van;
    if (!ud.gente) { if (!ve) return; ud.gente = cuelga(body, new THREE.Mesh(geos[k], matGente())); ud.van = -1; }
    if (ud.van !== van) { ud.van = van; ud.gente.geometry = geos[k].clone(); ud.gente.geometry.boundingSphere = geos[k].boundingSphere; ud.gente.geometry.setDrawRange(0, hasta(geos[k], van)); }
    ud.gente.visible = ve && van > 0;
  });
}

// el visor del panel (admin.js): el modelo con todo su detalle; false mientras se baja
function vitrina(g) {
  const s = listo();
  if (s) { viste(g, s, CERCA); sienta(g, 32, true); }
  return !!s && !!g.userData.body.userData.gente; // (la gente se baja aparte)
}

// unas veces por segundo (traffic.js); cerca: a cuántos metros se ve con todo su detalle
export function updateGusanitos(vehicles, px, pz, cerca, alCrear, lowSpec = false) {
  if (alCrear && !mejora) mejora = alCrear;
  celular = lowSpec ? 0 : 1;
  for (const v of vehicles) {
    if (v.t.group !== ID || !v.mesh) continue;
    const s = listo(), g = v.mesh, d = lejania(v, px, pz), ya = g.userData.body.userData.nivel === CERCA, mia = v.driver === 'player';
    if (!s) continue;
    viste(g, s, mia || d < (ya ? cerca + 8 : cerca) ? CERCA : LEJOS, !!v.burnt);
    sienta(g, Math.max(0, fichaDe(v.type, v.t).gente - 1), !v.burnt && (mia || d < VE_GENTE[celular]));
    tizna(v);
    const noche = deNoche() && !v.burnt && !v.lightsOut && d < 120;
    for (const c of g.userData.charcos) c.visible = noche;
  }
  luzGente(NIGHT.value);
}
// a cuánto está lo más cercano del tren
export function lejania(v, x, z) {
  let d = Math.hypot(v.pos.x - x, v.pos.z - z);
  for (const r of v.vagones || []) d = Math.min(d, Math.hypot(r.x - x, r.z - z));
  return d;
}
// quemado, o arreglado otra vez (damage.js cambia solo la carrocería de la cabeza)
function tizna(v) {
  const u = v.mesh.userData;
  if (!!u.negra === !!v.burnt || !modelo || modelo === 'pedido') return;
  u.negra = !!v.burnt;
  for (const q of u.vagones) { const b = q.userData.body; b.material = u.negra ? quemado : modelo.vagon.piezas.mat; }
  for (const b of [u.body, ...u.vagones.map((q) => q.userData.body)]) {
    for (const m of b.userData.focos || []) m.visible = !u.negra;
    if (b.userData.glass) b.userData.glass.visible = !u.negra && b.userData.nivel === CERCA;
    if (b.userData.gente && u.negra) b.userData.gente.visible = false;
  }
}

// ---------- en cada cuadro ----------
function alMover(v) {
  alMoverAbierto(v);
  arrastra(v);
  const m = v.mesh, c = Math.cos(v.heading), s = Math.sin(v.heading), y0 = m.position.y;
  m.userData.vagones.forEach((q, i) => {
    const r = v.vagones[i];
    if (!r) return;
    const dx = r.ex - m.position.x, dz = r.ez - m.position.z, { inc, body } = q.userData;
    q.position.set(dx * c + dz * s, r.alto - y0, -dx * s + dz * c);
    q.rotation.y = -(r.h - v.heading);
    inc.rotation.set(r.roll, 0, r.pitch);
    for (const w of body.userData.wheels || []) w.rotation.z = r.giro;
  });
}

CAR_TYPES[ID] = {
  L, W, H, group: ID, max: 27, acc: 7, grip: 6.5, turn: 1.9, mass: 2.4, circles: [-1.25, 1.2], rearCircles: [-0.85, 0.85], art: true, paint: VERDE,
  tren: { n: VAGONES, gancho: 2.253, ojo: 3.14, atras: 0.945, medio: 0.62, tope: 1.12, agarre: 0.66, kg: 980, r: 0.293 },
  // quien maneja va adelante a la izquierda
  abierto: {
    seat: { x: -0.185, d: 0.36, y: 0.958 }, floor: 0.6, talla: 0.87, tronco: -0.1, paso: { x: 0.08 }, pies: { L: { x: 0.3, d: 0.12 }, R: { x: 0.32, d: 0.12 } }, marco: { x: 0.36, y: 1.4, d: 0.71 },
    volante: { c: [0.12, 1.204, -0.36], eje: [0.864, -0.504, 0], r: 0.175 }, toma: { alto: 0.35, atras: 0.075, fuera: 0.02, baja: 0.03, palma: 0.02 },
  },
  snd: { motor: 'i6', p: 0.72, rough: 0.34, vol: 1, brillo: 0.92, marchas: 4 }, make: arma, onSync: alMover, vitrina,
};
