// El recolector de basura, el modelo 3D hecho con las láminas de Oswaldo (pipeline/recolector): compactador blanco de
// 10 m con la tolva verde, tres ejes, y dos recolectores de chaleco naranja en los estribos de atrás, agarrados de las
// manijas amarillas. Reemplaza al de cajas (garbage.js), que se ve solo mientras este se baja. El modelo se baja cuando
// hay un recolector en la calle; de cerca va la malla completa con ruedas que giran, de lejos una liviana con el mismo dibujo.
// Cómo recorre el barrio y dónde se para a recoger está en garbage.js y traffic.js.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_TYPES, matActor } from './actors.js';
import { Builder, PRIM, M } from './geom.js';
import { makeGarbageMesh } from './garbage.js';
import { BASE, decode, carTex, detailedBody, detailedShared, attachWheels, detachWheels } from './car3d.js';
import { piel } from './busurbano.js';
import { texturedCarMat } from './carpaint.js';
import { bodyMat, lamps } from './carmodels.js';
import { pedGeometry, pedAccessories, PED_BONES, PB, Z } from './pedbody.js';

const ID = 'recolector';
const CERCA = 0, LEJOS = 1;
const T = CAR_TYPES.basura;

// ---------- los recolectores ----------
// Parados de cara al camión, un pie al lado del otro; una mano en la manija amarilla y la otra en el tubo del costado.
// Medidas del modelo: el piso del estribo está en y 0,622, de z 1,15 a 1,42.
export const ESTRIBO = { y: 0.622, x0: -4.71, x1: -3.89, z0: 1.15, z1: 1.42 };
const GENTE = [
  { lado: 1, x: -4.42, k: 0.9, piel: '#8a5a3c', manija: [-4.66, 1.62, 1.23], tubo: [-4.16, 1.66, 1.24] },
  { lado: -1, x: -4.4, k: 0.87, piel: '#a8714c', manija: [-4.66, 1.68, 1.23], tubo: [-4.14, 1.66, 1.24] },
];
const ROPA = { [Z.TORSO]: '#f2711c', [Z.ARM]: '#f2711c', [Z.PELVIS]: '#2c3440', [Z.LEG]: '#2c3440', [Z.SHOE]: '#1c1a18', [Z.SOLE]: '#2a2522', [Z.HAIR]: '#17120f', [Z.FADE]: '#17120f', [Z.BROW]: '#17120f', [Z.DARK]: '#17110d', [Z.TEETH]: '#efe9de' };
const CINTA = '#e8f0a0', GORRA = '#1f8a4c', GUANTE = '#d8d2c4';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const J = PED_BONES.map((b) => V(b[2], b[3], b[4]));
// lleva un hueso de su articulación de reposo j a la p, apuntando a donde le toca (de reposo iba hacia fin)
function hueso(j, fin, p, meta) {
  _q.setFromUnitVectors(_a.subVectors(fin, j).normalize(), _b.subVectors(meta, p).normalize());
  return new THREE.Matrix4().makeRotationFromQuaternion(_q).setPosition(p).multiply(_m.makeTranslation(-j.x, -j.y, -j.z));
}
// brazo o pierna: dos huesos desde p hasta la meta, con el codo (o la rodilla) hacia «codo»
function dobla(mats, i1, i2, fin, p, meta, codo) {
  const l1 = J[i1].distanceTo(J[i2]), l2 = J[i2].distanceTo(fin), dir = V(0, 0, 0).subVectors(meta, p);
  const d = Math.min(dir.length(), (l1 + l2) * 0.999); dir.normalize();
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
  const lat = codo.clone().addScaledVector(dir, -codo.dot(dir)).normalize();
  const e = p.clone().addScaledVector(dir, l1 * c).addScaledVector(lat, h), f = p.clone().addScaledVector(dir, d);
  mats[i1] = hueso(J[i1], J[i2], p, e);
  mats[i2] = hueso(J[i2], fin, e, f);
  return f;
}
// el cuerpo de la gente de la calle (pedbody.js) quieto en esta pose, con su ropa de trabajo
function persona(b, q) {
  const s = q.lado, z0 = 1.45; // la cadera, un poco afuera del estribo
  // del camión a su cuerpo: mira hacia el costado (su +x es −z del camión a la derecha y +z a la izquierda)
  const aca = ([x, y, z]) => V((z0 - z) / q.k, (y - ESTRIBO.y) / q.k, (s * (x - q.x)) / q.k);
  const alla = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).scale(V(q.k, q.k, q.k)).setPosition(q.x, ESTRIBO.y, s * z0);
  const mats = PED_BONES.map(() => new THREE.Matrix4());
  const lean = 0.05; // apenas inclinado hacia el camión
  const tronco = new THREE.Matrix4().makeTranslation(0, 0.93, 0).multiply(_m.makeRotationZ(-lean)).multiply(new THREE.Matrix4().makeTranslation(0, -0.945, 0));
  for (const i of [PB.hips, PB.spine, PB.chest, PB.head]) mats[i] = tronco.clone();
  // en su cuerpo, la cola del camión queda hacia −z a la derecha y hacia +z a la izquierda
  const mano = (x) => V(0.008, 0.9, x * 0.252);
  for (const [arm, fore, w] of [[PB.armL, PB.foreL, -1], [PB.armR, PB.foreR, 1]]) {
    const meta = aca(w === -s ? q.manija : q.tubo);
    dobla(mats, arm, fore, mano(w), J[arm].clone().applyMatrix4(tronco), meta, V(-0.35, -1, w * 0.7));
  }
  for (const [th, sh, ft, w] of [[PB.thighL, PB.shinL, PB.footL, -1], [PB.thighR, PB.shinR, PB.footR, 1]]) {
    const pie = V(0.08, 0.1, w * 0.15);
    dobla(mats, th, sh, J[ft], J[th].clone().applyMatrix4(tronco), pie, V(1, 0, w * 0.1));
    mats[ft] = new THREE.Matrix4().makeTranslation(pie.x - J[ft].x, 0, pie.z - J[ft].z);
  }
  const g = pedGeometry(), P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, zn = g.attributes.aZone, B = g.attributes.aBone, W = g.attributes.aBW;
  const p1 = V(0, 0, 0), p2 = V(0, 0, 0), n1 = V(0, 0, 0), n2 = V(0, 0, 0), base = b.count, col = new THREE.Color(), t = new THREE.Color();
  const pone = (p, n, i1, i2, w, c) => {
    p1.copy(p).applyMatrix4(mats[i1]).lerp(p2.copy(p).applyMatrix4(mats[i2]), w).applyMatrix4(alla);
    n1.copy(n).transformDirection(mats[i1]).lerp(n2.copy(n).transformDirection(mats[i2]), w).transformDirection(alla);
    b.vert(p1.x, p1.y, p1.z, n1.x, n1.y, n1.z, c);
  };
  const p = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < P.count; i++) {
    const z = zn.getX(i), h = z === Z.SKIN && P.getY(i) < 1.1;
    col.set(h ? GUANTE : ROPA[z] || q.piel).multiply(t.setRGB(C.getX(i), C.getY(i), C.getZ(i)));
    if (ROPA[z] && (z === Z.DARK || z === Z.TEETH)) col.set(ROPA[z]);
    if (z === Z.SKIND) col.multiplyScalar(0.88);
    p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
    if (z === Z.TORSO && p.y < 1.15) p.addScaledVector(n, 0.014); // el chaleco va suelto por encima del pantalón
    pone(p, n, B.getX(i), B.getY(i), W.getX(i), col);
  }
  for (let i = 0; i < g.index.count; i += 3) {
    const a = g.index.getX(i);
    if (zn.getX(a) !== Z.BEARD) b.tri(base + a, base + g.index.getX(i + 1), base + g.index.getX(i + 2));
  }
  // la gorra y las cintas del chaleco y del pantalón
  const suma = (geo, m, i1, color) => {
    const k = b.count, A = geo.attributes, m3 = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < A.position.count; i++) { col.set(color); if (A.color) col.multiply(t.setRGB(A.color.getX(i), A.color.getY(i), A.color.getZ(i))); pone(p.fromBufferAttribute(A.position, i).applyMatrix4(m), n.fromBufferAttribute(A.normal, i).applyMatrix3(m3).normalize(), i1, i1, 0, col); }
    for (let i = 0; i < geo.index.count; i++) b.idx.push(k + geo.index.getX(i));
  };
  suma(pedAccessories().cap, new THREE.Matrix4(), PB.head, GORRA);
  const aro = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  for (const [y, rx, x, rz] of [[1.12, 0.199, 0.041, 0.221], [1.3, 0.187, 0.026, 0.226]]) suma(aro, M(x, y, 0, rx, 0.055, rz), PB.chest, CINTA);
  for (const [bone, w] of [[PB.shinL, -1], [PB.shinR, 1]]) suma(aro, M(0, 0.32, w * 0.12, 0.074, 0.05, 0.074), bone, CINTA);
  aro.dispose();
}
// de lejos: los mismos, con unas pocas cajas
function muneco(b, q) {
  const s = q.lado, z = s * 1.45, y = ESTRIBO.y, k = q.k;
  const caja = (dx, dy, dz, l, h, w, c) => b.addGeometry(PRIM.box, M(q.x + dx, y + dy * k, z - s * dz, l * k, h * k, w * k), c);
  for (const w of [-1, 1]) caja(w * 0.13, 0.46, 0.04, 0.17, 0.92, 0.17, '#2c3440');
  caja(0, 1.2, 0.02, 0.46, 0.66, 0.3, '#f2711c');
  caja(0, 1.16, 0.02, 0.47, 0.06, 0.31, CINTA);
  for (const w of [-1, 1]) caja(w * 0.24, 1.2, 0.12, 0.12, 0.3, 0.32, '#f2711c');
  caja(0, 1.76, 0.03, 0.2, 0.28, 0.22, q.piel);
  caja(0, 1.9, 0.06, 0.23, 0.1, 0.32, GORRA);
}
export function recolectores(cerca) {
  const b = new Builder();
  for (const q of GENTE) (cerca ? persona : muneco)(b, q);
  return b.build();
}

// ---------- la baliza: las luces ámbar que el modelo ya trae apagadas (cabina, hombros de la caja y atrás) ----------
function baliza() {
  const b = new Builder(), c = '#ffb21c';
  for (const s of [-1, 1]) {
    b.addGeometry(PRIM.sphere, M(2.94, 2.79, s * 0.84, 0.22, 0.15, 0.2), c);
    b.addGeometry(PRIM.sphere, M(2.99, 2.82, s * 0.225, 0.2, 0.13, 0.17), c);
    b.addGeometry(PRIM.sphere, M(1.59, 2.97, s * 1.1, 0.1, 0.2, 0.16), c);
    b.addGeometry(PRIM.sphere, M(-3.87, 2.65, s * 0.88, 0.08, 0.17, 0.17), c);
  }
  return b.build();
}

// ---------- el camión ----------
let modelo = null; // 'pedido' | { piezas, geo, gente, baliza }: se pide una vez
function listo() {
  if (modelo) return modelo === 'pedido' ? null : modelo;
  modelo = 'pedido';
  Promise.all([fetch(`${BASE}${ID}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), carTex(ID, true), carTex(ID + '-m', false), MeshoptDecoder.ready]).then(([j, tex, brillo]) => {
    const d = decode(j), geo = [detailedBody(d, null), detailedBody({ ...d, parts: { body: d.parts.far } }, null)];
    geo[CERCA].userData.piel = geo[LEJOS].userData.piel = piel(j.piel);
    modelo = { geo, piezas: detailedShared({ ...d, mat: texturedCarMat(tex, brillo) }), gente: [recolectores(true), recolectores(false)], baliza: baliza() };
  }).catch(() => {}); // sin conexión: se queda el de cajas
  return null;
}

function viste(m, s, nivel) {
  const body = m.userData.body, ud = body.userData;
  if (ud.nivel === nivel || ud.dentGeo) return; // abollado: se queda con la malla que tenía al chocar (damage.js)
  if (ud.nivel === undefined) {
    bodyMat(body, s.piezas.mat); lamps(body, s.piezas.f, s.piezas.b);
    for (const c of [...body.children]) if (c.userData.letrero) body.remove(c); // los del camión de cajas
    m.userData.beacon.geometry = s.baliza;
    m.userData.gente = new THREE.Mesh(s.gente[nivel], matActor);
    body.add(m.userData.gente);
  }
  body.geometry = s.geo[nivel];
  m.userData.gente.geometry = s.gente[nivel];
  m.userData.gente.castShadow = nivel === CERCA;
  if (nivel === CERCA) attachWheels(body, s.piezas); else detachWheels(body); // las de lejos van en la malla
  ud.nivel = nivel;
}
function arma() {
  const m = makeGarbageMesh(), s = listo();
  if (s) viste(m, s, LEJOS);
  return m;
}

// el completo, para verlo de cerca en el panel de administración; null mientras se baja
function completo() {
  const s = listo();
  if (!s) return null;
  const m = makeGarbageMesh();
  viste(m, s, CERCA);
  return m;
}

// unas veces por segundo (traffic.js), como los buses urbanos
export function updateRecolectores(vehicles, px, pz, cerca) {
  for (const v of vehicles) {
    if (v.type !== 'basura' || !v.mesh) continue;
    const s = listo();
    if (!s) continue;
    const d = Math.hypot(v.pos.x - px, v.pos.z - pz), n = v.mesh.userData.body.userData.nivel;
    viste(v.mesh, s, v.driver === 'player' || d < (n === CERCA ? cerca + 8 : cerca) ? CERCA : LEJOS);
  }
}

const CALZADA = 0.1;
// la baliza parpadea mientras recoge; si el camión se incendia, los recolectores se bajan
function sincroniza(v) {
  const u = v.mesh.userData;
  if (u.beacon) u.beacon.visible = !!(v.ai && v.ai.pick > 0) && Math.floor(performance.now() / 280) % 2 === 0;
  if (u.gente) u.gente.visible = !(v.burnt || v.fire);
  // las calles van dibujadas a esta altura del terreno: en el tráfico las llantas quedarían hundidas. El que maneja el
  // jugador (v.fis) o el que ya dejó (v.apoyo) vienen apoyados en lo dibujado, y los puentes, en su tablero (v.lift).
  if (!v.fis && !v.lift && !(v.apoyo && v.apoyo.k >= 1)) v.mesh.position.y = Math.max(v.mesh.position.y, v.y + CALZADA);
}

Object.assign(T, { make: arma, completo, onSync: sincroniza });
