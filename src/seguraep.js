// La camioneta negra de Segura EP (Chevrolet LUV D-Max doble cabina), el modelo 3D hecho con las láminas de Oswaldo
// (pipeline/segura-ep), con los militares que patrullan en el balde. Es el tipo «muni_dmax» de carmodels.js, así que de
// cerca, de lejos, las puertas, las ruedas y los choques van por donde van los demás carros con textura; aquí está lo que
// solo tiene ella: los puestos del balde, los militares y las micas roja y azul de la barra de luces.
// Cuándo sale a patrullar está en police.js.
import * as THREE from 'three';
import { CAR_TYPES, matActor } from './actors.js';
import './carmodels.js'; // registra muni_dmax
import { Builder, PRIM, M } from './geom.js';
import { detailFor, detailedShared, detId } from './car3d.js';
import { pedGeometry, PED_BONES, PB, Z, HEAD_Y } from './pedbody.js';
import { dobla, J } from './recolector.js';

const T = CAR_TYPES.muni_dmax;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- los puestos del balde ----------
// Medidas del modelo (metros, x adelante, y arriba, z a la derecha): el piso está en y 0,905; las bancas en y 1,285, con el
// respaldo por fuera en |z| 0,72; la baranda detrás de la cabina, en x −1,03, llega a y 1,83.
// mira: hacia dónde apunta el cuerpo, en grados (0 adelante, 90 a la derecha del carro, 180 atrás). torso y cabeza: cuánto
// se gira además cada uno. Para cambiar de militar (por ejemplo, por un modelo 3D propio) estos puestos quedan igual: solo
// se reemplaza lo que arma escuadra().
export const PISO = 0.905, BANCA = 1.285, BARANDA = { x: -1.03, y: 1.845 };
export const PUESTOS = [
  { pose: 'parado', x: -1.3, y: PISO, z: -0.3, mira: -28, torso: -8, cabeza: -28, k: 0.93, piel: '#8a5a3c', fusil: 'listo' },
  { pose: 'parado', x: -1.3, y: PISO, z: 0.3, mira: 24, torso: 6, cabeza: 38, k: 0.9, piel: '#a8714c', fusil: 'colgado', baranda: 0.12 },
  { pose: 'sentado', x: -1.95, y: BANCA, z: -0.54, mira: 90, torso: 30, cabeza: 62, k: 0.92, piel: '#a8714c', fusil: 'arriba' },
  { pose: 'sentado', x: -1.66, y: BANCA, z: 0.54, mira: -90, torso: 6, cabeza: 16, k: 0.9, piel: '#8a5a3c', fusil: 'arriba' },
  { pose: 'sentado', x: -2.2, y: BANCA, z: 0.54, mira: -96, torso: -34, cabeza: -62, k: 0.93, piel: '#7a4c30', fusil: 'arriba' },
];

// ---------- los militares: camuflaje, chaleco, casco, pasamontañas y fusil ----------
const CAMO = ['#83886a', '#5c6148', '#b8aa8a', '#3f4031'].map((c) => new THREE.Color(c));
const CHALECO = '#62664f', CASCO = '#777b60', NEGRO = '#2b2c2a', BOTA = '#211d17', GUANTE = '#33362a', FIERRO = '#191a1b';
const BAJA = 0.05; // con el casco y el chaleco el cuello se ve más corto
const ry = (a) => new THREE.Matrix4().makeRotationY(-a); // hacia la derecha, como el rumbo de los carros
const rad = (g) => (g * Math.PI) / 180;
const sobre = (m, x, y) => new THREE.Matrix4().makeTranslation(x, y, 0).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-x, -y, 0));
// manchas del camuflaje: un color por cada pedacito de unos centímetros; cada triángulo de la tela lleva uno solo, para que
// la mancha tenga borde y no se funda en un verde parejo
function camo(x, y, z, sem) {
  const h = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + sem * 19.3) * 43758.5453; return s - Math.floor(s); };
  const r = h(Math.floor(x / 0.09), Math.floor(y / 0.075), Math.floor(z / 0.09));
  return CAMO[r < 0.38 ? 0 : r < 0.66 ? 1 : r < 0.86 ? 2 : 3];
}
// del cuerpo (mira hacia +x, pies en y 0) al carro. Sentado, su piso es el del balde
const alCarro = (q) => ry(rad(q.mira)).scale(V(q.k, q.k, q.k)).setPosition(q.x, PISO, q.z);

function militar(b, q, sem) {
  const alla = alCarro(q), aca = alla.clone().invert(), sentado = q.pose === 'sentado';
  const baja = sentado ? (BANCA - PISO) / q.k + 0.115 - J[PB.thighL].y : -0.012; // la cadera, sobre la banca
  const inclina = sentado ? 0.06 : -0.05; // recostado en el respaldo, o apenas hacia la baranda
  const mats = PED_BONES.map(() => new THREE.Matrix4());
  const cad = new THREE.Matrix4().makeTranslation(0, baja, 0);
  const tr = (g) => cad.clone().multiply(sobre(new THREE.Matrix4().makeRotationZ(inclina), 0, 0.95)).multiply(ry(rad(g)));
  mats[PB.hips] = cad.clone();
  mats[PB.spine] = tr(q.torso * 0.5);
  mats[PB.chest] = tr(q.torso);
  mats[PB.head] = tr(q.torso + q.cabeza).multiply(sobre(new THREE.Matrix4().makeRotationZ(-inclina), 0, 1.6)).multiply(new THREE.Matrix4().makeTranslation(0, -BAJA, 0));
  const pecho = mats[PB.chest];
  // el fusil va con el pecho: de la empuñadura (mano derecha) al guardamano (mano izquierda)
  const [G, F] = { listo: [V(0.25, 1.2, 0.12), V(0.3, 1.26, -0.17)], colgado: [V(0.24, 1.17, 0.1), V(0.27, 1.02, -0.12)], arriba: [V(0.27, 1.08, 0.12), V(0.31, 1.3, -0.04)] }[q.fusil];
  const mano = (w) => V(0.008, 0.885, w * 0.252);
  for (const [arm, fore, w, meta] of [[PB.armL, PB.foreL, -1, F], [PB.armR, PB.foreR, 1, G]]) {
    let m = meta.clone().applyMatrix4(pecho);
    if (q.baranda !== undefined && w === (q.z > 0 ? -1 : 1)) m = V(BARANDA.x, BARANDA.y + 0.03, q.baranda).applyMatrix4(aca);
    dobla(mats, arm, fore, mano(w), J[arm].clone().applyMatrix4(pecho), m, V(-0.35, -1, w * 0.7));
  }
  for (const [th, sh, ft, w] of [[PB.thighL, PB.shinL, PB.footL, -1], [PB.thighR, PB.shinR, PB.footR, 1]]) {
    const pie = sentado ? V(0.4 + w * 0.03, 0.1, w * 0.13) : V(w * 0.06, 0.1, w * 0.14);
    dobla(mats, th, sh, J[ft], J[th].clone().applyMatrix4(cad), pie, sentado ? V(0.6, 1, 0) : V(1, 0, w * 0.15));
    mats[ft] = new THREE.Matrix4().makeTranslation(pie.x - J[ft].x, 0, pie.z - J[ft].z);
  }
  const g = pedGeometry(), A = g.attributes, zn = A.aZone, base = b.count;
  const p1 = V(0, 0, 0), p2 = V(0, 0, 0), n1 = V(0, 0, 0), n2 = V(0, 0, 0), p = V(0, 0, 0), n = V(0, 0, 0), col = new THREE.Color(), t = new THREE.Color();
  const pone = (i1, i2, w, c) => {
    p1.copy(p).applyMatrix4(mats[i1]).lerp(p2.copy(p).applyMatrix4(mats[i2]), w).applyMatrix4(alla);
    n1.copy(n).transformDirection(mats[i1]).lerp(n2.copy(n).transformDirection(mats[i2]), w).transformDirection(alla);
    b.vert(p1.x, p1.y, p1.z, n1.x, n1.y, n1.z, c);
  };
  const TELA = new Set([Z.TORSO, Z.ARM, Z.PELVIS, Z.LEG]);
  for (let i = 0; i < A.position.count; i++) {
    const z = zn.getX(i);
    p.fromBufferAttribute(A.position, i); n.fromBufferAttribute(A.normal, i);
    if (TELA.has(z)) col.copy(CAMO[0]);
    else if (z === Z.SHOE || z === Z.SOLE) col.set(BOTA);
    else if (z === Z.SKIN && p.y < 1.1) col.set(GUANTE);
    else if (z === Z.DARK) col.set('#0c0a08');
    else col.set(NEGRO); // el pasamontañas: toda la cabeza y el cuello
    pone(A.aBone.getX(i), A.aBone.getY(i), A.aBW.getX(i), col);
  }
  const fuera = new Set([Z.BEARD, Z.TEETH, Z.HAIR, Z.BROW]);
  const P = A.position, T3 = [0, 0, 0];
  for (let i = 0; i < g.index.count; i += 3) {
    for (let k = 0; k < 3; k++) T3[k] = g.index.getX(i + k);
    if (fuera.has(zn.getX(T3[0]))) continue;
    if (!T3.every((v) => TELA.has(zn.getX(v)))) { b.tri(base + T3[0], base + T3[1], base + T3[2]); continue; }
    const m = (at) => (at.getX(T3[0]) + at.getX(T3[1]) + at.getX(T3[2])) / 3;
    const my = (P.getY(T3[0]) + P.getY(T3[1]) + P.getY(T3[2])) / 3, mz = (P.getZ(T3[0]) + P.getZ(T3[1]) + P.getZ(T3[2])) / 3;
    const c = camo(m(P), my, mz, sem), k0 = b.count;
    for (const v of T3) {
      p.fromBufferAttribute(P, v); n.fromBufferAttribute(A.normal, v);
      pone(A.aBone.getX(v), A.aBone.getY(v), A.aBW.getX(v), col.copy(c).multiply(t.setRGB(A.color.getX(v), A.color.getY(v), A.color.getZ(v))));
    }
    b.tri(k0, k0 + 1, k0 + 2);
  }
  // lo que lleva puesto: cada pieza, con el hueso al que va
  const suma = (geo, m, hueso, color) => {
    const k = b.count, at = geo.attributes, m3 = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < at.position.count; i++) { col.set(color); p.fromBufferAttribute(at.position, i).applyMatrix4(m); n.fromBufferAttribute(at.normal, i).applyMatrix3(m3).normalize(); pone(hueso, hueso, 0, col); }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.idx.push(k + geo.index.getX(i));
    else for (let i = 0; i < at.position.count; i++) b.idx.push(k + i);
  };
  const { copa, faja, bola } = piezas(), hy = HEAD_Y;
  suma(bola, M(0, hy - 0.015, 0, 0.25, 0.31, 0.215), PB.head, NEGRO); // el pasamontañas y el cuello de tela
  suma(faja, M(-0.01, 1.57, 0, 0.19, 0.19, 0.18), PB.chest, NEGRO);
  suma(PRIM.box, M(0.108, hy + 0.012, 0, 0.03, 0.036, 0.115), PB.head, q.piel); // los ojos, por la abertura
  for (const w of [-1, 1]) suma(PRIM.box, M(0.122, hy + 0.012, w * 0.034, 0.006, 0.016, 0.026), PB.head, '#0c0a08');
  suma(copa, M(-0.012, hy + 0.035, 0, 0.33, 0.33, 0.29), PB.head, CASCO);
  suma(faja, M(-0.012, hy + 0.022, 0, 0.332, 0.05, 0.292), PB.head, CASCO);
  for (const w of [-1, 1]) suma(PRIM.box, M(-0.02, hy - 0.03, w * 0.128, 0.09, 0.1, 0.02), PB.head, CASCO);
  // chaleco: placa de adelante y de atrás, los costados y los bolsillos
  suma(faja, M(0.036, 1.2, 0, 0.45, 0.3, 0.45), PB.chest, CHALECO);
  suma(PRIM.box, M(0.196, 1.32, 0, 0.09, 0.32, 0.29), PB.chest, CHALECO);
  suma(PRIM.box, M(-0.15, 1.3, 0, 0.08, 0.38, 0.32), PB.chest, CHALECO);
  for (const w of [-1, 0, 1]) suma(PRIM.box, M(0.258, 1.13, w * 0.095, 0.05, 0.13, 0.08), PB.chest, '#555943');
  for (const w of [-1, 1]) suma(PRIM.box, M(0.03, 1.475, w * 0.115, 0.3, 0.05, 0.065), PB.chest, CHALECO);
  // el fusil
  const d = F.clone().sub(G).normalize(), arr = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), lado = V(0, 0, 0).crossVectors(d, arr);
  const eje = new THREE.Matrix4().makeBasis(d, arr, lado).setPosition(G);
  const parte = (x, y, l, h, w, a = 0) => suma(PRIM.box, eje.clone().multiply(M(x, y, 0, l, h, w, 0, 0, a)), PB.chest, FIERRO);
  parte(0.06, 0.055, 0.24, 0.07, 0.045); parte(0.3, 0.06, 0.26, 0.055, 0.045); parte(0.52, 0.065, 0.22, 0.02, 0.02);
  parte(-0.17, 0.04, 0.24, 0.045, 0.036); parte(-0.27, 0.02, 0.05, 0.12, 0.04); parte(0, -0.02, 0.045, 0.11, 0.036, 0.25);
  parte(0.12, -0.05, 0.055, 0.17, 0.034, 0.18); parte(0.08, 0.115, 0.1, 0.045, 0.036);
}
let _pz = null;
const piezas = () => (_pz ??= { copa: new THREE.SphereGeometry(0.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), faja: new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, true), bola: new THREE.SphereGeometry(0.5, 12, 8) });

// de lejos: los mismos, en los mismos puestos, con unas pocas cajas
function muneco(b, q, i) {
  const alla = alCarro(q), sentado = q.pose === 'sentado', y0 = sentado ? (BANCA - PISO) / q.k + 0.115 - 0.93 : 0;
  const caja = (x, y, z, l, h, w, c, g = 0) => b.addGeometry(PRIM.box, alla.clone().multiply(ry(rad(g))).multiply(M(x, y, z, l, h, w)), c);
  const tela = '#7e8266', a = q.torso, h = q.torso + q.cabeza;
  if (sentado) { caja(0.22, y0 + 0.93, 0, 0.56, 0.19, 0.42, tela); caja(0.41, 0.26, 0, 0.14, 0.5, 0.38, i % 2 ? '#686c53' : tela); caja(0.45, 0.06, 0, 0.28, 0.12, 0.38, BOTA); }
  else { caja(0, 0.5, 0, 0.2, 0.86, 0.4, tela); caja(0.04, 0.06, 0, 0.28, 0.12, 0.4, BOTA); }
  caja(0.02, y0 + 1.2, 0, 0.36, 0.62, 0.42, CHALECO, a); caja(0.03, y0 + 1.25, 0, 0.26, 0.5, 0.62, tela, a);
  caja(0.01, y0 + 1.67, 0, 0.23, 0.3, 0.21, NEGRO, h); caja(0.115, y0 + 1.745, 0, 0.03, 0.04, 0.12, q.piel, h); caja(-0.012, y0 + 1.84, 0, 0.31, 0.13, 0.28, CASCO, h);
  caja(0.3, y0 + 1.2, 0, 0.06, 0.07, 0.6, FIERRO, a);
}
const hechas = [];
export function escuadra(cerca) {
  const k = cerca ? 1 : 0;
  if (!hechas[k]) { const b = new Builder(); PUESTOS.forEach((q, i) => (cerca ? militar : muneco)(b, q, i)); hechas[k] = b.build(); }
  return hechas[k];
}

// ---------- las luces ----------
const nada = new THREE.MeshBasicMaterial({ visible: false }); // apagada, la mica es la que trae el dibujo del modelo
let halos = null; // el resplandor, que se ve desde cualquier lado
const haloMat = (m) => new THREE.SpriteMaterial({ map: m.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.85 });

// La patrulla con su modelo nuevo ya puesto (mientras se baja, la de cajas): la barra pasa a las micas del modelo y los
// militares cambian de cerca a lejos con la camioneta. Se bajan si el jugador se la lleva o si se quema.
export function visteSegura(v) {
  const body = v.mesh && v.mesh.userData.body;
  if (!body) return;
  const ud = body.userData, texto = !!(ud.dentGeo ? ud.origGeo : body.geometry).attributes.uv;
  if (v.red && texto && !v.micas) {
    const d = detailFor(detId(v.t.model), true);
    if (d) {
      const s = detailedShared(d);
      s.micas ||= [d.parts.luzR, d.parts.luzB].map((q) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q.nrm, 3)); g.setIndex(new THREE.BufferAttribute(q.idx, 1)); return g; });
      halos ||= [haloMat(v.glowR.material), haloMat(v.glowB.material)];
      v.off = [nada, nada];
      [[v.red, v.glowR, -0.42], [v.blue, v.glowB, 0.42]].forEach(([m, glow, z], i) => {
        m.geometry = s.micas[i]; m.position.set(0, 0, 0); m.scale.setScalar(1);
        if (m.material !== v.on[i]) m.material = nada;
        glow.position.set(0.035, 2.03, z * 1.6); glow.scale.setScalar(4.4);
        const h = new THREE.Sprite(halos[i]);
        h.position.set(0, -0.1 / 4.4, -z * 0.6 / 4.4); h.scale.setScalar(1.5 / 4.4); // va con su resplandor: se prenden y apagan juntos
        glow.add(h);
      });
      v.micas = true;
    }
  }
  const mal = !!(v.burnt || v.fire), suya = v.driver === 'police' && !v.boarding;
  if (v.squad) {
    v.squad.visible = suya && !mal;
    if (texto) { const g = escuadra(ud.level === 0 || (ud.dentGeo && !!ud.doors)); if (v.squad.geometry !== g) v.squad.geometry = g; }
  }
  // sin policías a bordo (o quemada) la barra se queda apagada
  if (v.red && v.lights && (mal || !suya)) { v.lights = false; v.flash(0); }
}
T.onSync = visteSegura;

// los militares se suben: hasta que llega el modelo, los de siempre (fallback)
export function embarca(v, fallback) {
  v.squad = new THREE.Mesh(fallback, matActor);
  v.squad.castShadow = true;
  v.mesh.userData.body.add(v.squad);
  visteSegura(v);
}
