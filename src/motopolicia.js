// La moto de la Policía Nacional: modelo 3D hecho con la lámina de Oswaldo (pipeline/moto-policia). Blanca y azul, con las
// defensas negras, la horquilla dorada, el parabrisas y una luz a cada lado: azul a la izquierda y roja a la derecha.
// Patrulla la ciudad y se suma a las persecuciones (police.js); en los barrios peligrosos van dos en la misma moto
// (zonaspeligrosas.js). La conduce un policía con su casco y su visor, el mismo
// cuerpo de la UMO (umo3d.js), sentado: es una malla quieta con dos poses, andando y detenido con un pie en el piso.
// El jugador se la puede llevar: se lo ve a él (enmoto.js), con las manos en el manubrio que gira.
// El modelo se baja solo cuando hay una cerca; mientras tanto se ve un cuerpo sencillo con la misma forma y colores.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_TYPES } from './actors.js';
import { BASE, decode, carTex, detailedBody, detailedShared, attachWheels, detachWheels } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { bodyMat, lamps } from './carmodels.js';
import { headMat, tailMat } from './fx.js';
import { ponHaz } from './haz.js';
import { Builder, PRIM, M } from './geom.js';
import { solvePose } from './subir.js';
import { specDeMoto, pideEnMoto, quieto } from './enmoto.js';
import { cuerpoVacio, posar, matrices, palma, NB } from './peatonpose.js';
import { matrizPieza, EXTRA, HUESOS, VISOR } from './umopose.js';
import { cargaUmo, ESCALA } from './umo3d.js';

export const ID = 'moto_policia';
const L = 2.19, W = 0.96, H = 1.5;
const CERCA = 0, LEJOS = 1;
// el manubrio gira menos que las llantas de un carro; con el policía, casi nada: sus brazos van en una malla quieta
const GIRA = 0.8, GIRA_IA = 0.3;
// Medidas de la moto, en metros: la cadera, las muñecas, los estribos y el pie en el suelo (enmoto.js y subir.js), y el
// eje de la dirección con un punto suyo (public/carros3d/moto_policia.json).
export const DIR = { eje: [-0.41, 0.9121, 0], piv: [0.385, 1.12, 0] };
export const PUNO = [0.262, 1.19, 0.375]; // el centro de cada puño del manubrio
const MOTO = { seat: { x: -0.27, d: 0, y: 0.945 }, grip: { x: 0.2, y: 1.215, d: 0.36 }, estribo: { x: -0.13, d: 0.25, y: 0.38 }, suelo: { x: -0.16, d: 0.26, cadera: 0.05, y: 0.067, pitch: -0.42 }, dir: DIR, W2: 0.42 };
const LUZ = { r: [0.44, 0.635, 0.361], b: [0.441, 0.637, -0.361] };

// ---------- el cuerpo sencillo ----------
const matSencillo = new THREE.MeshLambertMaterial({ vertexColors: true });
const sombraMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
const quemado = new THREE.MeshLambertMaterial({ color: '#1c1a18' });
let base = null;
function geosBase() {
  if (base) return base;
  const b = new Builder(), N = '#1b1c1f', B = '#e9ecef', A = '#1f4f9e';
  const caja = (q, x, y, z, l, h, w, col, rz = 0) => q.addGeometry(PRIM.box, M(x, y, z, l, h, w, 0, 0, rz), col);
  for (const x of [0.77, -0.703]) b.addGeometry(PRIM.cyl12, M(x, 0.327, 0, 0.65, 0.14, 0.65, 0, Math.PI / 2), '#151515');
  caja(b, 0.02, 0.5, 0, 0.62, 0.42, 0.34, N); // el motor
  caja(b, 0.2, 0.86, 0, 0.56, 0.3, 0.36, B); // el tanque
  caja(b, 0.5, 0.86, 0, 0.36, 0.3, 0.3, A, -0.3); // la trompa
  caja(b, -0.35, 0.83, 0, 0.62, 0.1, 0.3, N); // el asiento
  caja(b, -0.8, 0.92, 0, 0.4, 0.14, 0.24, B, 0.12); // la cola
  caja(b, 0.6, 1.24, 0, 0.05, 0.42, 0.34, '#6d777e', 0.42); // el parabrisas
  caja(b, 0.29, 1.18, 0, 0.05, 0.05, 0.86, N); // el manubrio
  for (const s of [-1, 1]) { caja(b, 0.6, 0.66, s * 0.1, 0.06, 0.78, 0.06, '#c99a3c', 0.42); caja(b, 0.3, 0.6, s * 0.28, 0.4, 0.05, 0.05, N); }
  const p = new Builder(); // el policía, mientras baja el suyo
  for (const s of [-1, 1]) {
    caja(p, -0.06, 0.8, s * 0.19, 0.5, 0.16, 0.16, '#17181a', -0.35); caja(p, 0.02, 0.56, s * 0.24, 0.14, 0.42, 0.13, '#17181a', -0.25);
    caja(p, 0.05, 1.3, s * 0.29, 0.52, 0.11, 0.11, '#17181a', -0.32);
  }
  caja(p, -0.24, 1.2, 0, 0.3, 0.6, 0.46, '#1d1e21', -0.18); caja(p, -0.115, 1.32, 0, 0.02, 0.08, 0.26, '#d9dcde', -0.18); caja(p, -0.4, 1.3, 0, 0.02, 0.09, 0.28, '#d9dcde', -0.18);
  p.addGeometry(PRIM.sphere, M(-0.13, 1.66, 0, 0.31, 0.31, 0.29), '#17181a');
  const luz = (x, y, z, l, h, w) => { const q = new Builder(); caja(q, x, y, z, l, h, w, '#ffffff'); return q.build(); };
  return (base = { cuerpo: b.build(), piloto: p.build(), f: luz(0.72, 0.98, 0, 0.04, 0.08, 0.26), b: luz(-1.03, 0.9, 0, 0.04, 0.05, 0.14), sombra: new THREE.PlaneGeometry(L * 1.02, 0.7).rotateX(-Math.PI / 2) });
}
function arma() {
  const B = geosBase(), g = new THREE.Group(), body = new THREE.Mesh(B.cuerpo, matSencillo);
  body.castShadow = true;
  const sh = new THREE.Mesh(B.sombra, sombraMat);
  sh.position.y = 0.16; // la baja actors.js cuando ya va sobre la calle dibujada
  body.add(new THREE.Mesh(B.f, headMat), new THREE.Mesh(B.b, tailMat));
  g.add(body, sh);
  g.userData.body = body; ponHaz(g, L, { largo: 22, hw: 4 });
  const s = listo();
  if (s) viste(body, s, LEJOS);
  return g;
}

// ---------- el modelo ----------
let modelo = null; // null | 'pedido' | { piezas, geo: [cerca, lejos], dir, glass, luz }
const vidrio = new THREE.MeshPhongMaterial({ color: '#cfdde2', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, specular: '#ffffff', shininess: 90 });
const nada = new THREE.MeshBasicMaterial({ visible: false }); // apagada, la luz es la que trae el dibujo del modelo
export const lisa = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere(); return g; };
// arma lo que hace falta a partir del archivo del modelo (también en las pruebas de Node, sin texturas)
export function preparaModelo(j, tex, brillo) {
  const d = decode(j), suelta = (k) => detailedBody({ ...d, parts: { body: d.parts[k] } }, null), dir = suelta('dir');
  dir.translate(-DIR.piv[0], -DIR.piv[1], 0);
  const luz = { r: lisa(d.parts.luzR), b: lisa(d.parts.luzB) };
  return (modelo = { piezas: detailedShared({ ...d, id: ID, mat: texturedCarMat(tex, brillo) }), geo: [detailedBody(d, null), suelta('far')], dir, glass: lisa(d.parts.glass), luz });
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
// en un túnel la moto se dibuja en otra capa (elevated.js): lo que se le agrega después, en la misma
const cuelga = (body, m) => { m.layers.mask = body.layers.mask; body.add(m); return m; };
function viste(body, s, nivel) {
  const ud = body.userData;
  if (ud.nivel === nivel) return;
  if (ud.nivel === undefined) {
    if (ud.dentGeo) return; // ya abollada antes de que llegue el modelo: se queda como está (damage.js)
    bodyMat(body, s.piezas.mat); lamps(body, s.piezas.f, s.piezas.b);
    ud.dir = cuelga(body, new THREE.Mesh(s.dir, s.piezas.mat)); ud.dir.position.set(...DIR.piv); ud.dir.castShadow = true;
    ud.glass = cuelga(body, new THREE.Mesh(s.glass, vidrio)); ud.glass.renderOrder = 1;
  } else if (ud.dentGeo) return; // abollada: se queda con la malla que tenía al chocar
  body.geometry = s.geo[nivel];
  if (nivel === CERCA) {
    attachWheels(body, s.piezas);
    // el manejo cuenta con cuatro ruedas: aquí van dos y dos en el mismo sitio, y se ve una de cada par
    for (const [i, w] of (ud.wheels || []).entries()) { w.visible = !(i & 1); w.castShadow = true; w.layers.mask = body.layers.mask; }
  } else detachWheels(body); // de lejos van en la malla
  ud.dir.visible = nivel === CERCA; ud.glass.visible = nivel === CERCA && !ud.negra;
  ud.nivel = nivel; ud.vuelta = 0;
}

// ---------- el policía ----------
// Una malla quieta por pose, con lo que lleva puesto (los letreros del chaleco y el casco con el visor levantado): se
// calcula una vez y vale para todas las motos.
let policia = null, mejora = null; // mejora: lo que main.js les agrega a los materiales (nubes)
export const SPEC = specDeMoto({ L, W, H, group: ID, moto: MOTO });
const _v = new THREE.Vector3(), _qh = new THREE.Quaternion();
function suelaY(E, d, j, lado) {
  _qh.set(E.R[j * 4], E.R[j * 4 + 1], E.R[j * 4 + 2], E.R[j * 4 + 3]);
  let y = Infinity;
  for (const v of d.suela) y = Math.min(y, _v.set(v[0], v[1], v[2] * lado).applyQuaternion(_qh).y);
  return E.p[1] + (E.T[j * 3 + 1] + y) * E.s;
}
// El que va atrás, en las rondas de dos: la cadera, los estribos de atrás con las rodillas abiertas a los lados del que
// maneja, y las manos en los costados de su chaleco.
const ATRAS = { x: -0.67, y: 1.045, lean: 0.1, estribo: { x: -0.5, d: 0.27, y: 0.53, yaw: 0.35, abre: 0.62 }, mano: [-0.4, 1.17, 0.215] };
// detenido: el pie izquierdo en el piso; atras: el acompañante, que va siempre igual; S y puno: las medidas de otra moto (motocivil.js)
export function posaPolicia(d, detenido, atras = false, S = SPEC, puno = PUNO) {
  const E = cuerpoVacio(), s = ESCALA, o = { q: new Float32Array(56), h: new Float32Array(3) }, P = pideEnMoto({ ...quieto(), pie: detenido ? 1 : 0 }, S);
  const A = atras ? ATRAS : null, asiento = A || S.seat, estribo = A ? A.estribo.y : S.estribo.y, m = A ? A.mano : puno;
  if (A) {
    const pie = (l) => ({ ...P.R, x: A.estribo.x, d: l * A.estribo.d, yaw: -l * A.estribo.yaw, abre: A.estribo.abre });
    Object.assign(P, { hip: { x: A.x, d: 0 }, lean: A.lean, L: pie(1), R: pie(-1) });
  }
  const meta = { L: detenido ? 0.005 : estribo, R: estribo }, pie = { ...meta }, _q0 = [0, 0, 0, 1];
  const quiero = { L: [m[0], m[1], -m[2]], R: m }, mano = { L: { x: m[0], y: m[1], d: m[2] }, R: { x: m[0], y: m[1], d: -m[2] } };
  for (let vez = 0; vez < 10; vez++) {
    P.L = { ...P.L, y: pie.L }; P.R = { ...P.R, y: pie.R };
    P.handL = [[mano.L, 1]]; P.handR = [[mano.R, 1]];
    solvePose(P, { x: asiento.x, z: 0, yaw: 0, y: 0, s }, asiento.y, () => 0, o);
    posar(E, d, o.q, 0, 0, 0, 1, _q0, asiento.x + o.h[0] * s, 0, o.h[2] * s, s);
    E.p[1] = asiento.y - E.T[1] * s; // la cadera, en el asiento
    // sus piernas y brazos no miden lo mismo que los del protagonista: se corrige lo que falta
    for (const [k, lado, j] of [['L', -1, 10], ['R', 1, 13]]) {
      const p = palma(E, d, lado), Q = quiero[k];
      mano[k].x += (Q[0] - p[0]) * 0.8; mano[k].y += (Q[1] - p[1]) * 0.8; mano[k].d -= (Q[2] - p[2]) * 0.8;
      pie[k] += (meta[k] - suelaY(E, d, j, lado)) * 0.8;
    }
  }
  return E;
}
export function hornea(mt, A) {
  const n = A.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = A.position.getX(i), y = A.position.getY(i), z = A.position.getZ(i), a = A.normal.getX(i), b = A.normal.getY(i), c = A.normal.getZ(i);
    let t = 0;
    for (let k = 0; k < 4; k++) t += A.aPe.getComponent(i, k);
    for (let k = 0; k < 4; k++) {
      const w = A.aPe.getComponent(i, k) / (t || 1), o = Math.round(A.aHu.getComponent(i, k)) * 12;
      if (w) for (let f = 0; f < 3; f++) {
        P[i * 3 + f] += w * (mt[o + f * 4] * x + mt[o + f * 4 + 1] * y + mt[o + f * 4 + 2] * z + mt[o + f * 4 + 3]);
        N[i * 3 + f] += w * (mt[o + f * 4] * a + mt[o + f * 4 + 1] * b + mt[o + f * 4 + 2] * c);
      }
    }
    const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
    for (let f = 0; f < 3; f++) N[i * 3 + f] /= l;
  }
  return { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), uv: A.uv, color: A.color };
}
export const malla = (A, idx) => { const g = new THREE.BufferGeometry(); for (const k in A) if (A[k]) g.setAttribute(k, A[k]); g.setIndex(idx); g.computeBoundingSphere(); return g; };
// sin el escudo ni el tolete: en la moto no los lleva
const sinCarga = (p) => {
  const I = p.idx.array, u = [], H = p.attrs.aHu;
  for (let i = 0; i < I.length; i += 3) { const h = Math.round(H.getX(I[i])); if (h !== EXTRA.escudo && h !== EXTRA.tolete) u.push(I[i], I[i + 1], I[i + 2]); }
  return new THREE.BufferAttribute(new Uint16Array(u), 1);
};
const HEAD = 3;
// los dos policías en una sola malla: dibujar la pareja cuesta lo mismo que dibujar a uno
const doble = (a, b) => { const A = a.array, B = b.array, u = new A.constructor(A.length + B.length); u.set(A); u.set(B, A.length); return new THREE.BufferAttribute(u, a.itemSize, a.normalized); };
const dobleIdx = (idx, n) => { const I = idx.array, u = new (n * 2 > 65535 ? Uint32Array : Uint16Array)(I.length * 2); for (let i = 0; i < I.length; i++) { u[i] = I[i]; u[I.length + i] = I[i] + n; } return new THREE.BufferAttribute(u, 1); };
// par: con su compañero atrás
export function horneaPolicia(m, par = false) {
  const d = m.d, P = m.piezas, idx = { cuerpoC: m.cerca, cuerpoL: m.lejos, cerca: sinCarga(P.cerca), lejos: sinCarga(P.lejos), vidrio: sinCarga(P.vidrio) };
  const uno = (detenido, atras) => {
    const E = posaPolicia(d, detenido, atras), mt = new Float64Array(HUESOS * 12);
    matrices(E, d, mt, 0);
    // el visor, levantado: gira sobre los pernos del casco
    _qh.set(E.R[HEAD * 4], E.R[HEAD * 4 + 1], E.R[HEAD * 4 + 2], E.R[HEAD * 4 + 3]);
    _v.set(VISOR.x - d.J[HEAD * 3], VISOR.y - d.J[HEAD * 3 + 1], -d.J[HEAD * 3 + 2]).applyQuaternion(_qh);
    const p = [0, 1, 2].map((k) => E.T[HEAD * 3 + k] + _v.getComponent(k));
    _qh.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), VISOR.alza));
    matrizPieza(E, { p, q: _qh.toArray() }, mt, EXTRA.visor * 12);
    return [m.attrs, P.cerca.attrs, P.lejos.attrs, P.vidrio.attrs].map((a) => hornea(mt, a));
  };
  let otro = null, fijo = null; // el de atrás va igual andando y detenido
  if (par) {
    otro = uno(false, true);
    fijo = [m.attrs, P.cerca.attrs, P.lejos.attrs, P.vidrio.attrs].map((a) => ({ uv: a.uv && doble(a.uv, a.uv), color: a.color && doble(a.color, a.color) }));
    const n = [m.attrs, P.cerca.attrs, P.lejos.attrs, P.vidrio.attrs].map((a) => a.position.count);
    for (const [k, i] of [['cuerpoC', 0], ['cuerpoL', 0], ['cerca', 1], ['lejos', 2], ['vidrio', 3]]) idx[k] = dobleIdx(idx[k], n[i]);
  }
  return [false, true].map((detenido) => {
    const [A, C, F, V] = uno(detenido, false).map((a, i) => (par ? { position: doble(a.position, otro[i].position), normal: doble(a.normal, otro[i].normal), ...fijo[i] } : a));
    return { cuerpo: [malla(A, idx.cuerpoC), malla(A, idx.cuerpoL)], piezas: [malla(C, idx.cerca), malla(F, idx.lejos)], visor: malla(V, idx.vidrio) };
  });
}
function traePolicia() {
  if (policia) return policia;
  const m = cargaUmo();
  if (!m) return null;
  const tela = (map, x) => new THREE.MeshLambertMaterial({ map: map || null, emissive: '#ffffff', emissiveMap: map || null, emissiveIntensity: 0.26, ...x });
  const mats = [tela(m.tex), tela(m.letras, { alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, specular: '#c8d4dc', shininess: 90, emissive: '#26323a', emissiveIntensity: 0.35 })];
  if (mejora) for (const x of mats) mejora(x);
  return (policia = { poses: [horneaPolicia(m), null], mats, m });
}
// las dos poses, solo o con su compañero atrás (se calculan cuando sale la primera pareja)
const posesDe = (par) => (policia.poses[par ? 1 : 0] ||= horneaPolicia(policia.m, true));
const conPolicia = (v) => v.driver !== null && v.driver !== 'player' && !v.boarding && !v.burnt;
// detalle: el de cerca, con el casco y los letreros completos
// par: van dos (police.js los pone en los barrios peligrosos)
function sienta(body, detalle, trae, par) {
  const ud = body.userData, p = trae || policia ? traePolicia() : null;
  if (!ud.piloto) ud.piloto = cuelga(body, new THREE.Group());
  const g = ud.piloto;
  if (!p) { // todavía no baja: el sencillo
    if (!g.children.length) { for (const x of par ? [0, ATRAS.x - SPEC.seat.x] : [0]) { const q = new THREE.Mesh(geosBase().piloto, matSencillo); q.position.set(x, x ? 0.1 : 0, 0); q.layers.mask = body.layers.mask; g.add(q); } }
    return;
  }
  if (!ud.partes) {
    g.clear();
    ud.partes = p.mats.map((mat, i) => { const q = new THREE.Mesh(p.poses[0][0].visor, mat); q.layers.mask = body.layers.mask; if (i === 2) q.renderOrder = 1; g.add(q); return q; });
  }
  ud.detalle = detalle ? 0 : 1; ud.par = !!par; ud.posado = null;
}
function acomodaPiloto(v, ud) {
  const g = ud.piloto;
  if (!g) return;
  g.visible = conPolicia(v);
  const pie = v.absSpeed < 0.9 ? 1 : 0, k = pie * 2 + (ud.detalle || 0);
  if (!ud.partes || !g.visible || ud.posado === k) return;
  ud.posado = k;
  const p = posesDe(ud.par)[pie], [cuerpo, piezas, visor] = ud.partes;
  cuerpo.geometry = p.cuerpo[ud.detalle]; piezas.geometry = p.piezas[ud.detalle]; visor.geometry = p.visor;
  visor.visible = ud.detalle === 0; cuerpo.castShadow = ud.detalle === 0;
}

// ---------- las luces de patrulla (police.js las prende y apaga) ----------
let halos = null;
const haloMat = (m) => new THREE.SpriteMaterial({ map: m.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.85 });
export function ponLuces(v, { on, off, geo, mats }) {
  const body = v.mesh.userData.body;
  v.on = on; v.off = off;
  halos ||= { r: haloMat(mats.r), b: haloMat(mats.b) };
  for (const [k, m, q] of [['r', 'red', 'glowR'], ['b', 'blue', 'glowB']]) {
    const [x, y, z] = LUZ[k], l = (v[m] = new THREE.Mesh(PRIM.box, off[k === 'r' ? 0 : 1])), g = (v[q] = new THREE.Mesh(geo, mats[k])), h = new THREE.Sprite(halos[k]);
    l.position.set(x, y, z); l.scale.set(0.06, 0.12, 0.08);
    g.position.set(x, y - 0.1, z * 2.4); g.scale.setScalar(3); g.visible = false;
    h.position.set(0, 0.1 / 3, (-z * 1.3) / 3); h.scale.setScalar(0.95 / 3); // va con su resplandor: se prenden y apagan juntos
    g.add(h); body.add(l, g);
  }
}
function micas(v, s) { // ya está el modelo: las luces son las suyas
  if (!v.red || v.micas) return;
  v.micas = true;
  [['r', v.red, 0], ['b', v.blue, 1]].forEach(([k, m, i]) => { m.geometry = s.luz[k]; m.position.set(0, 0, 0); m.scale.setScalar(1); if (m.material === v.off[i]) m.material = nada; });
  v.off = [nada, nada];
}

// ---------- unas veces por segundo (traffic.js) ----------
// cerca = a cuántos metros se ve con todo su detalle; max = cuántas a la vez (las más cercanas)
const fila = [];
export function updateMotosPolicia(vehicles, px, pz, cerca, alCrear, max = 3) {
  if (alCrear && !mejora) mejora = alCrear;
  fila.length = 0;
  for (const v of vehicles) {
    if (v.t.group !== ID || !v.mesh) continue;
    const ya = v.mesh.userData.body.userData.nivel === CERCA, d = Math.hypot(v.pos.x - px, v.pos.z - pz), mia = v.driver === 'player';
    // la que ya está entera lo sigue estando un poco más allá, para que dos no se turnen
    fila.push({ v, d, cabe: mia || d < (ya ? cerca + 8 : cerca), o: mia ? -99 : ya ? d - 3 : d });
  }
  fila.sort((a, b) => a.o - b.o);
  for (let i = 0; i < fila.length; i++) {
    const { v, d, cabe } = fila[i], s = listo(), body = v.mesh.userData.body, c = cabe && i < max;
    if (conPolicia(v)) sienta(body, c, d < 160, v.par);
    acomodaPiloto(v, body.userData);
    if (s) { viste(body, s, c ? CERCA : LEJOS); micas(v, s); tizna(v, body.userData); }
  }
}
// el visor del panel (admin.js): el modelo con todo su detalle y su policía; false mientras se baja
function vitrina(g) {
  const s = listo(), body = g.userData.body, p = traePolicia();
  if (s) viste(body, s, CERCA);
  if (p) { sienta(body, true, true); acomodaPiloto({ driver: 'police', absSpeed: 9 }, body.userData); }
  return !!(s && p);
}

// ---------- en cada cuadro ----------
// quemada, o arreglada otra vez (damage.js cambia solo la carrocería)
function tizna(v, ud) {
  if (!ud.dir || ud.negra === !!v.burnt) return;
  ud.negra = !!v.burnt;
  const m = ud.negra ? quemado : modelo.piezas.mat;
  ud.dir.material = m; for (const w of ud.wheels || []) w.material = m;
  ud.glass.visible = !ud.negra && ud.nivel === CERCA;
}
// un choque hunde la carrocería (damage.js): lo que va suelto se corre lo mismo que ella a su lado
function siguelo(v, ud) {
  const g = ud.dentGeo;
  if (!g) { if (ud.corre) { ud.corre = null; pon(v, ud, null, null, null); } return; }
  const P = g.attributes.position;
  if (ud.corre && ud.visto === P.version) return;
  ud.visto = P.version;
  const mide = ([x, y, z], r) => { const m = [0, 0, 0]; let n = 0; for (let i = 0; i < ud.orig.length; i += 3) if (Math.hypot(ud.orig[i] - x, ud.orig[i + 1] - y, ud.orig[i + 2] - z) < r) { n++; for (let k = 0; k < 3; k++) m[k] += P.array[i + k] - ud.orig[i + k]; } return m.map((q) => q / (n || 1)); };
  ud.corre = mide([0.5, 0.95, 0], 0.32);
  pon(v, ud, ud.corre, mide(LUZ.r, 0.16), mide(LUZ.b, 0.16));
}
function pon(v, ud, c, r, b) {
  const z = [0, 0, 0];
  if (ud.glass) ud.glass.position.set(...(c || z));
  if (v.micas) { v.red.position.set(...(r || z)); v.blue.position.set(...(b || z)); }
}
const _eje = new THREE.Vector3(...DIR.eje), _qd = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
function alMover(v) {
  const body = v.mesh.userData.body, ud = body.userData;
  if (!v.fis) { // la que lleva Rapier ya se acuesta en manejo.js
    const sp = v.speed || 0, a = Math.abs(sp), w = v.driver === 'player' ? v.yawRate || 0 : (v.steerIn || 0) * v.t.turn * (Math.min(1, a / 4) / (1 + a / 26));
    const quiere = v.driver === null || a < 1 ? 0 : Math.max(-0.55, Math.min(0.55, Math.atan((w * sp) / 9.81) * 0.8));
    ud.acostada = (ud.acostada || 0) + (quiere - (ud.acostada || 0)) * 0.1;
    if (Math.abs(ud.acostada) > 1e-3) body.rotation.x += ud.acostada;
  }
  acomodaPiloto(v, ud);
  // sin policía encima (o quemada) las luces se apagan
  if (v.red && v.lights && (!conPolicia(v) || v.fire)) { v.lights = false; v.flash(0); }
  if (!ud.dir) return;
  siguelo(v, ud); tizna(v, ud);
  const ws = ud.wheels, w = ws && ws[0];
  if (ud.nivel !== CERCA || !w) return;
  if (ws[1].visible) ws[1].visible = ws[3].visible = false;
  // el manubrio, la horquilla y la rueda de adelante giran juntos sobre el eje de la dirección, y bajan juntos con el resorte
  ud.vuelta = -(v.steerVis || 0) * 0.45 * (v.driver === 'player' ? GIRA / (1 + Math.abs(v.speed || 0) / 18) : GIRA_IA);
  const c = ud.corre, dx = c ? c[0] : 0, dz = c ? c[2] : 0, baja = w.position.y - 0.322;
  _qd.setFromAxisAngle(_eje, ud.vuelta);
  ud.dir.quaternion.copy(_qd);
  ud.dir.position.set(DIR.piv[0] + dx, DIR.piv[1] + baja, dz);
  ud.manos = [dx, baja, dz];
  const giro = w.rotation.z;
  w.quaternion.copy(_qd).multiply(_qr.setFromAxisAngle(_z, giro));
  w.position.x = 0.77 + dx; w.position.z = dz;
}

CAR_TYPES[ID] = { L, W, H, group: ID, moto: MOTO, max: 35, acc: 13.5, grip: 6.8, turn: 2.0, mass: 0.7, circles: [-0.6, 0, 0.6], snd: { motor: 'mono', p: 1.05, rough: 0.5 }, paint: '#e9ecef', tag: 'moto de la Policía', fijo: true, make: arma, onSync: alMover, vitrina };
