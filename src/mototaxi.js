// La mototaxi de los barrios: modelo 3D hecho con las láminas de Oswaldo (pipeline/mototaxi). Tres ruedas, techo y nada a
// los lados: se ve a través, con el asiento del chofer, la banca de los pasajeros, los tubos y los vidrios transparentes.
// Siempre es amarilla: el color va en su dibujo y no hay pintura que cambiar (ni sorteo, ni taller, ni panel).
// Circula solo por las calles de los sectores que eligió Oswaldo (SECTORES_MOTOTAXI) y se maneja como los demás carros, pero sin puertas: el
// jugador se sube por el lado abierto (subir.js) y se lo ve sentado, con las manos en el manubrio que gira.
// El modelo se baja solo cuando hay una cerca; mientras tanto se ve un cuerpo sencillo con la misma forma y color.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_TYPES } from './actors.js';
import { BASE, decode, carTex, detailedBody, detailedShared, attachWheels, detachWheels } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { bodyMat, lamps } from './carmodels.js';
import { NIGHT, headMat, tailMat } from './fx.js';
import { ponHaz } from './haz.js';
import { Builder, PRIM, M } from './geom.js';
import { boardSpec, planBoard, solvePose } from './subir.js';
import { cuerpoVacio, posar, matrices, palma, NB } from './peatonpose.js';
import { cargaPeaton } from './peatones3d.js';
import { animateHero } from './hero.js';
import { gente, setPersonK } from './gente.js';
import { RE_ALTO } from './zones.js';
import { sectorOf } from './sectores.js';

const ID = 'mototaxi';
const L = 2.79, W = 1.38, H = 1.68;
export const AMARILLO = '#d79a24'; // el de las láminas, para el cuerpo sencillo
const CERCA = 0, LEJOS = 1;
const GIRA_IA = 0.35; // el manubrio de las que manejan solas gira menos: su chofer no mueve los brazos

export const SPEC = boardSpec({ L, W, H, group: ID });
// hombres del barrio que ya están en el juego
const CHOFERES = ['hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'hincha-barcelona'];

// ---------- el cuerpo sencillo ----------
const matSencillo = new THREE.MeshLambertMaterial({ vertexColors: true });
const sombraMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
const quemado = new THREE.MeshLambertMaterial({ color: '#1c1a18' });
const caja = (b, x, y, z, l, h, w, col, rz = 0) => b.addGeometry(PRIM.box, M(x, y + h / 2, z, l, h, w, 0, 0, rz), col);
let base = null;
function geosBase() {
  if (base) return base;
  const b = new Builder(), Y = AMARILLO, N = '#1b1b1b';
  caja(b, -0.75, 0.3, 0, 1.2, 0.5, 1.02, Y); // la cola y la banca
  caja(b, 0.1, 0.24, 0, 1.0, 0.08, 1.0, '#3a3a3a'); // el piso
  caja(b, 0.86, 0.42, 0, 0.42, 0.62, 0.92, Y); // la trompa
  caja(b, -0.38, 1.6, 0, 1.9, 0.08, 1.3, Y); // el techo
  caja(b, 0.18, 0.32, 0, 0.46, 0.4, 0.8, N); // el asiento del chofer
  caja(b, -0.06, 0.82, 0, 0.08, 0.34, 0.8, N);
  caja(b, -0.8, 0.8, 0, 0.1, 0.45, 0.95, N);
  for (const s of [-1, 1]) {
    caja(b, 0.68, 1.0, s * 0.48, 0.05, 0.62, 0.05, Y, 0.32);
    caja(b, -0.08, 0.8, s * 0.6, 0.04, 0.82, 0.04, N);
    caja(b, -1.15, 0.8, s * 0.56, 0.05, 0.82, 0.05, Y);
    b.addGeometry(PRIM.cyl12, M(-0.926, 0.217, s * 0.612, 0.434, 0.12, 0.434, 0, Math.PI / 2), N);
  }
  b.addGeometry(PRIM.cyl12, M(1.159, 0.217, 0, 0.434, 0.12, 0.434, 0, Math.PI / 2), N);
  caja(b, 1.13, 0.46, 0, 0.42, 0.05, 0.3, Y);
  const luces = (x, y, z, l, h, w) => { const q = new Builder(); for (const s of [-1, 1]) caja(q, x, y, s * z, l, h, w, '#ffffff'); return q.build(); };
  return (base = { cuerpo: b.build(), f: luces(1.08, 0.74, 0.32, 0.04, 0.1, 0.1), b: luces(-1.37, 0.7, 0.42, 0.03, 0.08, 0.14), sombra: new THREE.PlaneGeometry(L * 1.02, W * 1.08).rotateX(-Math.PI / 2) });
}
function arma() {
  const B = geosBase(), g = new THREE.Group(), body = new THREE.Mesh(B.cuerpo, matSencillo);
  body.castShadow = true;
  const sh = new THREE.Mesh(B.sombra, sombraMat);
  sh.position.y = 0.05;
  body.add(new THREE.Mesh(B.f, headMat), new THREE.Mesh(B.b, tailMat));
  g.add(body, sh);
  g.userData.body = body; ponHaz(g, L, { largo: 20, hw: 4.6 });
  const s = listo();
  if (s) viste(body, s, LEJOS);
  return g;
}

// ---------- el modelo ----------
let modelo = null; // null | 'pedido' | { piezas, geo: [cerca, lejos], fork, bar, glass, … }
// los faros y las colas alumbran solos de noche (el azul de la máscara). De día la pintura se aclara un poco (solo lo
// amarillo) para que a la sombra siga siendo el amarillo de las láminas y no uno oscuro.
function pintura(tex, brillo) {
  const m = texturedCarMat(tex, brillo), antes = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    antes(sh);
    sh.uniforms.uNoche = NIGHT;
    sh.fragmentShader = 'uniform float uNoche;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vGloss > 0.4) { vec3 tc = texture2D(map, vMapUv).rgb; float ama = smoothstep(0.04, 0.2, tc.r - tc.b) * smoothstep(0.22, 0.36, tc.g / (tc.r + 0.001)); totalEmissiveRadiance += tc * (texture2D(uMask, vMapUv).b * (0.12 + 1.1 * uNoche) + ama * 0.24 * (1.0 - uNoche)); }');
  };
  m.customProgramCacheKey = () => 'gye-mototaxi-2';
  return m;
}
const vidrio = new THREE.MeshPhongMaterial({ color: '#dfeeee', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, specular: '#ffffff', shininess: 90 });
// arma lo que hace falta a partir del archivo del modelo (también en las pruebas de Node, sin texturas)
export function preparaModelo(j, tex, brillo) {
  const d = decode(j), suelta = (k) => detailedBody({ ...d, parts: { body: d.parts[k] } }, null);
  const [ex, ey] = j.eje, bs = j.manubrio.base, glass = new THREE.BufferGeometry(), gp = d.parts.glass;
  const fork = suelta('fork'), bar = suelta('bar');
  fork.translate(-ex, -ey, 0); bar.translate(-bs[0], -bs[1], -bs[2]);
  glass.setAttribute('position', new THREE.BufferAttribute(gp.pos, 3)); glass.setAttribute('normal', new THREE.BufferAttribute(gp.nrm, 3)); glass.setIndex(new THREE.BufferAttribute(gp.idx, 1));
  const mat = pintura(tex, brillo);
  return (modelo = { piezas: detailedShared({ ...d, id: ID, mat }), geo: [detailedBody(d, null), suelta('far')], fork, bar, glass, eje: j.eje, base: bs, giro: new THREE.Vector3(...j.manubrio.eje), manos: j.manubrio.manos });
}
function listo() {
  if (modelo) return modelo === 'pedido' ? null : modelo;
  if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
  modelo = 'pedido';
  Promise.all([fetch(`${BASE}${ID}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), carTex(ID, true), carTex(ID + '-m', false), MeshoptDecoder.ready])
    .then(([j, tex, brillo]) => preparaModelo(j, tex, brillo))
    .catch(() => { setTimeout(() => { if (modelo === 'pedido') modelo = null; }, 20000); }); // sin señal: el cuerpo sencillo, y se intenta más tarde
  return null;
}

function viste(body, s, nivel) {
  const ud = body.userData;
  if (ud.nivel === nivel) return;
  if (ud.nivel === undefined) {
    if (ud.dentGeo) return; // ya abollada antes de que llegue el modelo: se queda como está (damage.js)
    bodyMat(body, s.piezas.mat); lamps(body, s.piezas.f, s.piezas.b);
    ud.fork = new THREE.Mesh(s.fork, s.piezas.mat); ud.fork.position.set(...s.eje);
    ud.bar = new THREE.Mesh(s.bar, s.piezas.mat); ud.bar.position.set(...s.base);
    ud.glass = new THREE.Mesh(s.glass, vidrio); ud.glass.renderOrder = 1;
    ud.fork.castShadow = true;
    body.add(ud.fork, ud.bar, ud.glass);
  } else if (ud.dentGeo) return; // abollada: se queda con la malla que tenía al chocar
  body.geometry = s.geo[nivel];
  if (nivel === CERCA) {
    attachWheels(body, s.piezas);
    if (ud.wheels) ud.wheels[1].visible = false; // la dirección cuenta con dos ruedas adelante: aquí van en el mismo sitio
  } else detachWheels(body); // de lejos van en la malla
  ud.fork.visible = ud.bar.visible = nivel === CERCA; ud.glass.visible = nivel === CERCA && !ud.negra;
  ud.nivel = nivel;
}

// ---------- el chofer de las que andan solas ----------
// Una sola pose, sentado y con las manos en el manubrio: se calcula una vez por persona, y después es una malla quieta más.
const choferes = new Map(); // id → { geos: [cerca, lejos], mat }
let mejora = null; // lo que main.js les agrega a los materiales (nubes)
const S_CHOFER = 0.86;
export function posaChofer(d) {
  const E = cuerpoVacio(), S = SPEC, s = S_CHOFER, plan = planBoard(S, s), o = { q: new Float32Array(56), h: new Float32Array(3) };
  const P = plan.pose(plan.T), pie = { L: S.floor, R: S.floor }, m = S.agarre;
  P.lean = 0.12;
  const quiero = { L: [m.x, m.y, -m.d], R: [m.x, m.y, m.d] }, mano = { L: { ...S.grip }, R: { ...S.grip, d: -S.grip.d } }, _q0 = [0, 0, 0, 1];
  for (let vez = 0; vez < 8; vez++) {
    P.L = { ...P.L, y: pie.L }; P.R = { ...P.R, y: pie.R };
    P.handL = [[mano.L, 1]]; P.handR = [[mano.R, 1]];
    solvePose(P, { x: S.seat.x, z: 0, yaw: 0, y: 0, s }, S.seat.y, () => 0, o);
    posar(E, d, o.q, 0, 0, 0, 1, _q0, S.seat.x, 0, 0, s);
    E.p[1] = S.seat.y - E.T[1] * s; // la cadera, en el asiento
    // sus piernas y brazos no miden lo mismo que los del protagonista: se corrige lo que falta
    for (const [k, lado, j] of [['L', -1, 10], ['R', 1, 13]]) {
      const p = palma(E, d, lado), Q = quiero[k];
      mano[k].x += (Q[0] - p[0]) * 0.8; mano[k].y += (Q[1] - p[1]) * 0.8; mano[k].d -= (Q[2] - p[2]) * 0.8;
      pie[k] += (S.floor - suelaY(E, d, j, lado)) * 0.8;
    }
  }
  return E;
}
const _v = new THREE.Vector3(), _qh = new THREE.Quaternion();
function suelaY(E, d, j, lado) {
  _qh.set(E.R[j * 4], E.R[j * 4 + 1], E.R[j * 4 + 2], E.R[j * 4 + 3]);
  let y = Infinity;
  for (const v of d.suela) y = Math.min(y, _v.set(v[0], v[1], v[2] * lado).applyQuaternion(_qh).y);
  return E.p[1] + (E.T[j * 3 + 1] + y) * E.s;
}
// E: la pose ya puesta en su cuerpo (los carros abiertos traen la suya: abierto.js)
export function horneaChofer(m, E = posaChofer(m.d)) {
  const mt = new Float64Array(NB * 12), A = m.attrs, n = A.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  matrices(E, m.d, mt, 0);
  for (let i = 0; i < n; i++) {
    const x = A.position.getX(i), y = A.position.getY(i), z = A.position.getZ(i), a = A.normal.getX(i), b = A.normal.getY(i), c = A.normal.getZ(i);
    let t = 0;
    for (let k = 0; k < 4; k++) t += A.aPe.getComponent(i, k);
    for (let k = 0; k < 4; k++) {
      const w = A.aPe.getComponent(i, k) / (t || 1), o = A.aHu.getComponent(i, k) * 12;
      if (w) for (let f = 0; f < 3; f++) {
        P[i * 3 + f] += w * (mt[o + f * 4] * x + mt[o + f * 4 + 1] * y + mt[o + f * 4 + 2] * z + mt[o + f * 4 + 3]);
        N[i * 3 + f] += w * (mt[o + f * 4] * a + mt[o + f * 4 + 1] * b + mt[o + f * 4 + 2] * c);
      }
    }
    const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
    for (let f = 0; f < 3; f++) N[i * 3 + f] /= l;
  }
  const pos = new THREE.BufferAttribute(P, 3), nor = new THREE.BufferAttribute(N, 3);
  return [m.cerca, m.lejos].map((idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', A.uv); g.setIndex(idx); g.computeBoundingSphere(); return g; });
}
function chofer(id) {
  const ya = choferes.get(id);
  if (ya) return ya;
  const m = cargaPeaton(id);
  if (!m) return null;
  const mat = new THREE.MeshLambertMaterial({ map: m.tex || null, emissive: '#ffffff', emissiveMap: m.tex || null, emissiveIntensity: 0.14 });
  if (mejora) mejora(mat);
  const c = { geos: horneaChofer(m), mat };
  choferes.set(id, c);
  return c;
}
function sienta(body, cerca) {
  const ud = body.userData;
  if (ud.quien === undefined) ud.quien = CHOFERES[Math.floor(Math.random() * CHOFERES.length)];
  const c = chofer(ud.quien);
  if (!c) return;
  if (!ud.chofer) { ud.chofer = new THREE.Mesh(c.geos[1], c.mat); ud.chofer.visible = false; body.add(ud.chofer); }
  ud.chofer.geometry = c.geos[cerca ? 0 : 1];
  ud.chofer.castShadow = cerca;
}

// el visor del panel (admin.js): el modelo con todo su detalle; false mientras se baja
function vitrina(g) {
  const s = listo();
  if (s) viste(g.userData.body, s, CERCA);
  return !!s;
}

// unas veces por segundo (traffic.js); cerca = a cuántos metros se ve con todo su detalle; max = cuántas a la vez (las más cercanas)
const fila = [];
export function updateMototaxis(vehicles, px, pz, cerca, alCrear, max = 4) {
  if (alCrear && !mejora) { mejora = alCrear; }
  fila.length = 0;
  for (const v of vehicles) {
    if (v.t.group !== ID || !v.mesh) continue;
    const ya = v.mesh.userData.body.userData.nivel === CERCA, d = Math.hypot(v.pos.x - px, v.pos.z - pz), mia = v.driver === 'player';
    // la que ya está entera lo sigue estando un poco más allá, para que dos parejas no se turnen
    fila.push({ v, d, cabe: mia || d < (ya ? cerca + 8 : cerca), o: mia ? -99 : ya ? d - 3 : d });
  }
  fila.sort((a, b) => a.o - b.o);
  for (let i = 0; i < fila.length; i++) {
    const { v, d, cabe } = fila[i], s = listo(), body = v.mesh.userData.body, c = cabe && i < max;
    if (v.driver === 'ai') sienta(body, c && d < 24);
    muestraChofer(v, body.userData);
    if (s) { viste(body, s, c ? CERCA : LEJOS); tizna(v, body.userData); } // también las que están quietas
  }
}

// ---------- en cada cuadro ----------
// quemada, o arreglada otra vez (damage.js cambia solo la carrocería)
function tizna(v, ud) {
  if (!ud.fork || ud.negra === !!v.burnt) return;
  ud.negra = !!v.burnt;
  ud.fork.material = ud.bar.material = ud.negra ? quemado : modelo.piezas.mat;
  ud.glass.visible = !ud.negra && ud.nivel === CERCA;
}
function muestraChofer(v, ud) { if (ud.chofer) ud.chofer.visible = v.driver !== null && v.driver !== 'player' && !v.boarding && !v.burnt; }
// Las calles van dibujadas a esta altura del terreno: con ruedas tan chicas, en el tráfico se la vería hundida. La que
// maneja el jugador (v.fis) o la que ya dejó (v.apoyo) vienen apoyadas en lo dibujado (manejo.js, actors.js). Si el
// juego ya apoya así a todos los carros (v.apoyo siempre puesto), esto no suma nada y se puede quitar.
const ALZA = 0.1;
function alMover(v) {
  if (!v.fis && !(v.apoyo && v.apoyo.k >= 1)) v.mesh.position.y = Math.max(v.mesh.position.y, v.y + ALZA);
  const body = v.mesh.userData.body, ud = body.userData, s = modelo;
  muestraChofer(v, ud);
  if (ud.nivel !== CERCA || !ud.fork) return;
  const w = ud.wheels && ud.wheels[0];
  if (w) { ud.fork.rotation.y = w.rotation.y; ud.fork.position.y = w.position.y; if (ud.wheels[1].visible) ud.wheels[1].visible = false; }
  ud.vuelta = (w ? w.rotation.y : 0) * (v.driver === 'player' ? 1 : GIRA_IA);
  ud.bar.quaternion.setFromAxisAngle(s.giro, ud.vuelta);
  tizna(v, ud);
}

// ---------- el jugador al manubrio ----------
const plan = planBoard(SPEC, 0.86), P_FIN = plan.pose(plan.T);
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _g = new THREE.Vector3(), _b = new THREE.Vector3(), _e = new THREE.Vector3(...[-0.2796, 0.9601, 0]);
const pose = { c: { air: true }, q: new Float32Array(56), h: new Float32Array(3), w: 1, fist: 0.8, update() { return this.w; } };
let sentado = null; // el vehículo en el que se lo está dibujando
const agarra = (lado, vuelta) => { // la muñeca, que sigue al manubrio
  _g.set(SPEC.grip.x, SPEC.grip.y, lado * SPEC.grip.d);
  if (vuelta) { _b.set(0.66, 0.6, 0); _g.sub(_b).applyAxisAngle(_e, vuelta).add(_b); }
  return [[{ x: _g.x, y: _g.y, d: -_g.z }, 1]];
};
// la pose de manejar, con el manubrio girado (rad); s: el tamaño del cuerpo
export function poseManejo(vuelta, s, out) {
  return solvePose({ ...P_FIN, handL: agarra(-1, vuelta), handR: agarra(1, vuelta) }, { x: SPEC.seat.x, z: 0, yaw: 0, y: 0, s }, SPEC.seat.y, () => 0, out);
}
// main.js, en cada cuadro: en los demás carros el jugador se esconde al subir; aquí va a la vista
export function sientaJugador(player, dt, suelo) {
  const v = player.vehicle, m = player.mesh;
  if (!v || !v.t || v.t.group !== ID || !v.mesh || !m) {
    if (sentado && m) {
      sentado = null;
      m.rotation.set(0, -player.heading, 0);
      if (m.userData.board === pose) m.userData.board = null;
      if (v) m.visible = false; // pasó directo a otro carro
      if (!player.maneuver) setPersonK(m, 1);
    }
    return;
  }
  sentado = v;
  const body = v.mesh.userData.body, sc = Math.min(m.userData.baseScale * gente.k, S_CHOFER);
  setPersonK(m, sc / (m.userData.baseScale * gente.k));
  v.mesh.updateMatrixWorld(true);
  _m.makeTranslation(SPEC.seat.x, 0, 0).premultiply(body.matrixWorld).decompose(_p, _q, _s);
  m.position.copy(_p); m.quaternion.copy(_q);
  m.visible = true;
  poseManejo(body.userData.vuelta || 0, sc, pose);
  m.userData.board = pose;
  animateHero(m, 0, dt, 0, suelo);
}

// ---------- por dónde circulan (traffic.js) ----------
// Cuántas a la vez: dos de cada cinco vehículos del tráfico, y no más de una por cada 150 m de sus calles. No se suman al
// tráfico: ocupan el puesto de otros carros, así que el juego dibuja y mueve lo mismo.
export const PARTE = 0.4;
export const cupoMototaxis = (carros, metros) => Math.min(Math.round(carros * PARTE), Math.floor(metros / 150));
const CALLES = /^(residential|living_street|tertiary|unclassified)$/;
// Solo circulan por estos sectores (el primero que cumple gana). Cada uno: contornos de data/sectors.json que lo forman (c), nombres de
// barrio que le pertenecen (n) o un recuadro (r: x0, z0, x1, z1) o contorno propio (p) en metros del juego, donde el mapa solo tiene puntos.
export const SECTORES_MOTOTAXI = [
  { id: 'jacome', nombre: 'Pancho Jácome', n: /^Francisco J[aá]come$/ }, // el mapa lo llama Francisco Jácome; queda dentro de La Florida
  { id: 'guasmo', nombre: 'El Guasmo', c: ['Guasmo Norte', 'Guasmo Oeste', 'Guasmo Este', 'Unión'], n: /Guasmo/ }, // y la Unión de Bananeros, en el Guasmo Sur
  { id: 'pascuales', nombre: 'Pascuales', c: ['Pascuales'] },
  { id: 'duran', nombre: 'Durán', r: [2700, -5600, 10500, 3400], s: 'duran' }, // la ciudad, sin la Isla Santay ni el campo
  { id: 'bastion', nombre: 'Flor de Bastión', n: /Flor de Basti[oó]n/i },
  { id: 'socio', nombre: 'Socio Vivienda', n: /Socio Vivienda/ },
  { id: 'toral', nombre: 'Jaime Toral', n: /Janeth Toral/ }, // en el mapa son las cooperativas Janeth Toral 1, 2 y 3
  { id: 'sinai', nombre: 'Monte Sinaí', r: [-15700, -8950, -11300, -6100], n: /Cooperativa Monte Sina[ií]/, no: /Sergio Toral/ },
  { id: 'florida', nombre: 'La Florida', c: ['La Florida'], n: /(Colinas|Lomas) de la Florida/ },
  { id: 'prosperina', nombre: 'Prosperina', c: ['Prosperina'], n: /^Lomas de Prosperina$/ }, // la Nueva Prosperina es otro sector
  { id: 'mapasingue', nombre: 'Mapasingue', c: ['Mapasingue'], n: /Mapasingue/ },
  { id: 'sanfrancisco', nombre: 'San Francisco', r: [-8150, -16300, -7180, -15380] }, // frente a la Penitenciaría; el mapa no le pone nombre
  { id: 'montalvo', nombre: 'Juan Montalvo', c: ['Juan Montalvo'] },
  { id: 'mucholote', nombre: 'Mucho Lote', c: ['Mucho Lote 2'], n: /^Mucho Lote/ },
  { id: 'ranchos', nombre: 'Los Ranchos', p: [-4948, -11375, -5005, -11084, -5029, -10923, -5448, -10388, -5635, -10509, -5686, -10594, -5847, -10606, -5938, -11226] }, // la Lotización Los Ranchos, según OpenStreetMap
  { id: 'popular', nombre: 'Bastión Popular', c: ['Bastión Popular'], n: /Basti[oó]n Popular/, no: /Villa España/ }, // Villa España es una urbanización cerrada
  { id: 'paraiso', nombre: 'Paraíso de la Flor', n: /Para[ií]so de la Flor/ },
  { id: 'fortin', nombre: 'El Fortín', c: ['Cooperativa El Fortín'], n: /Fort[ií]n/ },
  { id: 'trinitaria', nombre: 'Isla Trinitaria', c: ['Isla Trinitaria'], n: /Isla Trinitaria/ },
  { id: 'suburbio', nombre: 'Suburbio', c: ['Febres Cordero', 'Letamendi', 'Batallón del Suburbio', 'Abel Gilbert', 'Puerto Lisa', 'Estero Salado'], n: /^Cristo del Consuelo$/ },
  // las zonas pequeñas que quedan entre esos sectores: van al final, con lo que ninguno de los de arriba cubre
  { id: 'nicolas', nombre: 'San Nicolás', c: ['Cooperativa San Nicolás'] }, // al lado de Pascuales
  { id: 'quinto', nombre: 'Quinto Guayas Oeste', c: ['Quinto Guayas Oeste'] }, // entre Juan Montalvo y Bastión Popular
  { id: 'aledanas', nombre: 'Cooperativas del noroeste', no: /Ecocity|Cumbres del Sol/, // Monte Bello, Valerio Estacio, Nueva Prosperina, Sergio Toral, 31 de Octubre, Reynaldo Quiñónez…
    p: [-12750, -9800, -12250, -11150, -7350, -11400, -7350, -12103, -5530, -12103, -5530, -6650, -11300, -6650, -11300, -8300, -12750, -8300] },
];
const dentro = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
};
// ¿en cuál de los sectores de la lista queda este punto? null si en ninguno. n: el nombre del barrio (sectors.at)
export function buscaSector(lista, sectors, x, z) {
  const n = sectors.at(x, z) || '';
  if (RE_ALTO.test(n)) return null;
  let c = null;
  for (const s of lista) {
    if (s.no && s.no.test(n)) continue;
    if (s.n && s.n.test(n)) return s.id;
    if (s.c && (c || (c = sectors.contornos(x, z))).some((q) => s.c.includes(q))) return s.id;
    if (s.p && dentro(s.p, x, z)) return s.id;
    if (s.r && x > s.r[0] && x < s.r[2] && z > s.r[1] && z < s.r[3] && (!s.s || sectorOf(x, z) === s.s)) return s.id;
  }
  return null;
}
export const sectorDeMototaxi = (sectors, x, z) => buscaSector(SECTORES_MOTOTAXI, sectors, x, z);
// ¿una calle por donde andan? Las de barrio de esos sectores, nunca las avenidas
export const calleDeMototaxi = (e, sectors) => !e.major && CALLES.test(e.t) && !!sectorDeMototaxi(sectors, (e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2);

CAR_TYPES[ID] = { L, W, H, group: ID, max: 16, acc: 5.2, grip: 7, turn: 2.1, mass: 0.42, circles: [-0.7, 0.7], snd: { motor: 'tuk', p: 1.4, rough: 0.5 }, paint: AMARILLO, make: arma, onSync: alMover, vitrina };
