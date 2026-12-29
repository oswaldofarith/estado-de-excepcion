// Cafiva Baby en 3D, según la hoja de personaje de Oswaldo: el modelo de Tripo (Higgsfield) aligerado y con el mismo
// esqueleto de 14 huesos del protagonista y de la gente (pipeline/cafiva-baby/), así camina con las mismas capturas de
// movimiento. Es una malla con una textura (una llamada de dibujo) que se baja solo cuando la misión la necesita; mientras
// no llega, cafivas.js muestra la figura de siempre. Mira hacia +x y apoya los tacos en y = 0, como el resto.
// Las demás Cafivas usan esto mismo con su propio archivo: cargaCafiva('cafiva-diva') y makeBaby(datos).
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HERO_ANIMS } from './parado.js';
import { qmul, qconj, qrot, qaxis, qfromTo } from './pisada.js';
import { regPerson, UP } from './gente.js';
import { preparaManos, huesosMano, GestoDe } from './gestos3d.js';

const BASE = './personajes3d/';
const NB = 14;
const HU = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];
const B = Object.fromEntries(HU.map((k, i) => [k, i]));
const DOWN = [0, -1, 0], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

// ---------- el modelo ----------
const datos = new Map(); // archivo → 'bajando' | { geo, mat, off, inv… } | 'no'
const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// arma la geometría y el esqueleto en reposo (brazos y piernas colgando rectos, como lo esperan las capturas).
// El modelo viene con los brazos abiertos: la diferencia queda guardada en la matriz inversa de cada hueso.
export function decodeBaby(j) {
  const n = j.nv, q = new Uint16Array(n * 4), nr = new Int8Array(n * 4), uv = new Uint16Array(n * 2), ji = new Uint8Array(n * 4), jw = new Uint8Array(n * 4), idx = new Uint16Array(j.ni);
  const D = MeshoptDecoder;
  D.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, b64(j.pos));
  D.decodeVertexBuffer(new Uint8Array(nr.buffer), n, 4, b64(j.nrm));
  D.decodeVertexBuffer(new Uint8Array(uv.buffer), n, 4, b64(j.uv));
  D.decodeVertexBuffer(ji, n, 4, b64(j.ji));
  D.decodeVertexBuffer(jw, n, 4, b64(j.jw));
  D.decodeIndexBuffer(new Uint8Array(idx.buffer), j.ni, 2, b64(j.idx));
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = j.min[a] + (q[i * 4 + a] / 65535) * (j.max[a] - j.min[a]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(ji, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, j.alto / 2, 0), j.alto * 0.62);
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(...j.min), new THREE.Vector3(...j.max));
  // articulaciones en el modelo y su lugar en reposo
  const J = j.juntas, joint = [];
  for (const k of HU) { const izq = k.endsWith('L'), b = J[k.replace(/[LR]$/, '')] || J[k]; joint.push([b[0], b[1], izq ? -b[2] : b[2]]); }
  const bind = joint.map(() => [0, 0, 0, 1]), off = joint.map((p, i) => (PARENT[i] < 0 ? p : menos(p, joint[PARENT[i]])));
  for (const s of ['L', 'R']) for (const [a, b, c] of [['arm', 'fore', 'mano'], ['thigh', 'shin', 'foot']]) {
    const A = joint[B[a + s]], C = joint[B[b + s]], m = J[c], E = [m[0], m[1], s === 'L' ? -m[2] : m[2]];
    const d1 = menos(C, A), d2 = menos(E, C), l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
    bind[B[a + s]] = qfromTo(DOWN, d1.map((v) => v / l1)); bind[B[b + s]] = qfromTo(DOWN, d2.map((v) => v / l2));
    off[B[b + s]] = [0, -l1, 0];
    if (c === 'foot') off[B[c + s]] = [0, -l2, 0]; else geo.userData['mano' + s] = [0, -l2, 0];
  }
  const inv = joint.map((p, i) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(...bind[i]), new THREE.Vector3(1, 1, 1)).invert());
  // la suela: talón y punta de cada pie, desde el tobillo
  const f = J.foot, suela = (j.suela || [-0.028 * j.alto, 0.052 * j.alto]).map((x) => (Array.isArray(x) ? x : [x - f[0], -f[1], 0])); // (Pelado trae ya sus puntos)
  // largo de la pierna frente a la del protagonista: su paso se acorta en la misma medida
  const manos = preparaManos(geo, j, joint); // para los gestos: sus medidas y sus manos
  manos.gesto.suela = suela; // (para bailar: el talón se levanta sobre la punta)
  return { manos, geo, off, inv, suela, corto: j.corto || 0.74, pierna: (J.thigh[1] - J.foot[1]) / 0.83 };
}

// pide un modelo la primera vez (su archivo en public/personajes3d/); devuelve los datos cuando ya están (null mientras
// tanto). material(tex): el suyo propio, si no le va el de todas; estilo: su manera de pararse y moverse (cafivaqueen.js)
export function cargaCafiva(id, material = null, estilo = null) {
  const ya = datos.get(id);
  if (ya) return ya.geo ? ya : null;
  if (typeof document === 'undefined') return null; // pruebas en Node
  datos.set(id, 'bajando');
  Promise.all([
    fetch(BASE + id + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new THREE.TextureLoader().loadAsync(BASE + id + '.webp'),
    MeshoptDecoder.ready,
  ]).then(([j, tex]) => {
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const d = decodeBaby(j);
    d.mat = material ? material(tex) : matCafiva(tex); d.estilo = estilo; d.id = id;
    datos.set(id, d);
  }).catch(() => { datos.set(id, 'no'); setTimeout(() => datos.delete(id), 20000); }); // sin señal: se intenta más tarde
  return null;
}
export const matCafiva = (tex) => new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.16 }); // un poco de luz propia: de noche se le ve la cara
export const cargaBaby = () => cargaCafiva('cafiva-baby');

// ---------- animación ----------
const CL = {};
for (const k of ['walk', 'jog', 'idle']) { const c = HERO_ANIMS[k]; CL[k] = { ...c, nb: c.q.length / c.n / 4 }; }
const toma = (c, x, j) => { // el hueso j en el cuadro x (con vuelta)
  x = ((x % c.n) + c.n) % c.n;
  const i0 = Math.floor(x), i1 = (i0 + 1) % c.n, f = x - i0, a = (i0 * c.nb + j) * 4, b = (i1 * c.nb + j) * 4, q = c.q;
  const s = q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3] < 0 ? -1 : 1;
  return norma([0, 1, 2, 3].map((k) => q[a + k] * (1 - f) + q[b + k] * s * f));
};
const alto = (c, x, k) => { x = ((x % c.n) + c.n) % c.n; const i = Math.floor(x), f = x - i; return (c.h[i * 3 + k] * (1 - f) + c.h[((i + 1) % c.n) * 3 + k] * f) / 1000; };
const norma = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const mezcla = (a, b, w) => { if (w <= 0) return a; const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norma(a.map((v, k) => v * (1 - w) + b[k] * s * w)); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pos = (v) => (v > 0 ? v : 0);

// brazos de cada gesto: [adelante, afuera, codo, giro del antebrazo hacia adentro, giro de la palma]
function gesto(act, t) {
  switch (act) {
    // el celular en la derecha, a la altura del pecho; la izquierda en la cintura
    case 'phone': return { R: [0.34, 0.1, 1.72, 0.42, 1.25], L: CINTURA, cab: [-0.1, -0.34], cel: 1 };
    case 'text': return { R: [0.34, 0.1, 1.72, 0.42, 1.25], L: null, cab: [-0.1, -0.34], cel: 1 };
    case 'talk': return { R: [0.3 + 0.12 * Math.sin(t * 2.1), 0.14, 1.15 + 0.4 * pos(Math.sin(t * 2.7)), 0.05, 0.9], L: CINTURA, cab: [0.12 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 3.1)] };
    case 'saluda': return { R: [0.3, 1.12, 0, -1.72 - 0.3 * Math.sin(t * 8.5), 1.45], L: CINTURA, cab: [0, 0.04] };
    default: return { R: null, L: null, cab: [0.18 * Math.sin(t * 0.45), 0] };
  }
}
const CINTURA = [-0.22, 0.78, 0.22, 1.72, 0.3];

// una Cafiva Baby lista para la escena; g.userData.posa(dt, { act, mira }) la mueve: camina sola según lo que avanza
// mirada: al mirarte, la cara apunta de verdad hacia ti
export function makeBaby(d, { sombra = true, mirada = false } = {}) {
  const g = new THREE.Group(), bones = d.off.map((o, i) => { const b = new THREE.Bone(); b.name = HU[i]; b.position.set(...o); return b; });
  const mesh = new THREE.SkinnedMesh(d.geo, d.mat);
  bones.forEach((b, i) => { if (PARENT[i] >= 0) bones[PARENT[i]].add(b); });
  mesh.add(bones[0]);
  const { hm, inv } = huesosMano(d, bones);
  mesh.bind(new THREE.Skeleton([...bones, ...hm], [...d.inv, ...inv]), new THREE.Matrix4());
  mesh.boundingSphere = d.geo.boundingSphere.clone();
  mesh.castShadow = sombra;
  g.add(mesh);
  // el celular, en la mano derecha
  const cel = new THREE.Mesh(CEL(), MCEL());
  const m = d.geo.userData.manoR;
  cel.position.set(0.012, m[1] - 0.1, -0.03); cel.rotation.set(0.12, 0, 0);
  bones[B.foreR].add(cel);
  cel.visible = false;
  const S = { t: Math.random() * 9, ph: 0, mv: 0, v: 0, lx: null, lz: null, gr: 0, gl: 0, R: null, L: null, yaw: 0, pit: 0, my: 0, km: 0, mirada, ge: new GestoDe(g, d, hm, sombra) };
  Object.assign(g.userData, { baby: true, bones, mesh, S });
  g.userData.posa = (dt, { act = null, mira = null, v = null } = {}) => posa(g, d, bones, cel, S, dt, act, mira, v);
  g.userData.quita = () => { g.removeFromParent(); mesh.skeleton.dispose(); S.ge.quita(); };
  regPerson(g, 0.98 * UP);
  g.userData.posa(0);
  return g;
}
let gCel = null, mCel = null;
const CEL = () => (gCel ??= new THREE.BoxGeometry(0.066, 0.138, 0.011));
const MCEL = () => (mCel ??= new THREE.MeshLambertMaterial({ color: '#1b1d24', emissive: '#28334a' }));

function posa(g, d, bones, cel, S, dt, act, mira, v0) {
  S.t += dt;
  const k = g.scale.x || 1, x = g.position.x, z = g.position.z, primera = S.lx === null;
  // cuánto avanzó (en largos del modelo)
  let paso = primera ? 0 : Math.hypot(x - S.lx, z - S.lz) / k;
  if (paso > 3) paso = 0;
  S.lx = x; S.lz = z;
  const v = v0 != null ? v0 / k : dt > 0 ? paso / dt : 0;
  if (dt > 0) { S.v += (v - S.v) * Math.min(1, dt * 10); S.mv += ((v > 0.08 ? 1 : 0) - S.mv) * Math.min(1, dt * 6); }
  // corriendo (gesto 'corre'), el paso pasa del de caminar al de trotar, en la misma fase
  S.co = (S.co || 0) + ((g.userData.gesto === 'corre' && v > 0.08 ? 1 : 0) - (S.co || 0)) * Math.min(1, dt * 5);
  const mv = S.mv, co = S.co, W = CL.walk, C = CL.jog, I = CL.idle, E = d.estilo || {}, corto = (E.paso ?? d.corto) * (1 - co) + 0.74 * co; // con falda y tacos, pasos más cortos (y al trotar, sin que el muslo asome por la tela)
  S.ph = (S.ph + ((v0 != null ? v * dt : paso) / ((W.stride + (C.stride - W.stride) * co) * d.pierna * corto)) + (mv > 0.05 && v < 0.08 ? dt * 0.5 * mv : 0)) % 1;
  const fw = S.ph * W.n, fi = ((S.t * 0.85) % I.dur) / I.dur * I.n;
  const Q = [];
  for (let j = 0; j < NB; j++) {
    let a = toma(W, fw, j), b = toma(I, fi, j); if (co > 0.01) a = mezcla(a, toma(C, S.ph * C.n, j), co);
    if (j >= B.thighL) { a = mezcla(a, [0, 0, 0, 1], j === B.thighL || j === B.thighR ? 1 - corto : 0.12); b = mezcla(b, [0, 0, 0, 1], 0.75); }
    else if (j >= B.armL) { a = mezcla(a, [0, 0, 0, 1], 0.15); b = mezcla(b, [0, 0, 0, 1], 0.4); }
    else b = mezcla(b, [0, 0, 0, 1], 0.55);
    Q[j] = mezcla(b, a, mv);
  }
  // rotación de un hueso en el espacio del cuerpo, y girarlo por un eje del cuerpo
  const global = (j) => { let q = Q[j]; for (let p = PARENT[j]; p >= 0; p = PARENT[p]) q = qmul(Q[p], q); return q; };
  const padre = (j) => (PARENT[j] < 0 ? [0, 0, 0, 1] : global(PARENT[j]));
  const gira = (j, r) => { const P = padre(j); Q[j] = norma(qmul(qmul(qconj(P), qmul(r, P)), Q[j])); };
  const parada = 1 - mv, resp = Math.sin(S.t * 1.7);
  // postura: derecha, la cadera acompaña el paso; parada, el peso en una pierna
  gira(B.spine, qaxis(Z, 0.075 * parada + 0.045 * mv + 0.006 * resp));
  gira(B.chest, qaxis(Z, 0.05 * parada + 0.05 * mv + 0.008 * resp));
  gira(B.head, qaxis(Z, -0.05));
  const bal = Math.sin(S.ph * Math.PI * 2 + 0.6) * mv;
  const lado = 0.055 * parada * Math.sin(S.t * 0.28 + 1) + 0.075 * bal; // hacia qué lado carga la cadera
  gira(B.hips, qaxis(X, lado)); gira(B.spine, qaxis(X, -lado * 1.5)); gira(B.head, qaxis(X, lado * 0.45));
  for (const [t, s] of [['thighL', 1], ['thighR', -1]]) gira(B[t], qaxis(X, -lado - s * (0.035 * mv + 0.045 * parada)));
  // parada, una rodilla suelta y ese pie un poco adelante
  const suelta = E.izquierda ? 'L' : 'R';
  gira(B['thigh' + suelta], qaxis(Z, 0.17 * parada)); gira(B['shin' + suelta], qaxis(Z, -0.27 * parada));

  // brazos: un poco abiertos para no cruzar la falda; los gestos mandan
  for (const [a, f, s] of [['armL', 'foreL', -1], ['armR', 'foreR', 1]]) { gira(B[a], qaxis(X, -s * ((E.abre ?? 0.17) - 0.03 * mv))); gira(B[f], qaxis(Z, 0.12 * parada)); }
  const G = E.gesto?.(act, S.t) || gesto(act, S.t), kg = primera || dt === 0 ? 1 : Math.min(1, dt * 6);
  S.gr += ((G.R ? 1 : 0) - S.gr) * kg; S.gl += ((G.L && mv < 0.5 ? 1 : 0) - S.gl) * kg;
  const va = (A, N) => (!A || kg === 1 ? N.slice() : A.map((q, i) => q + (N[i] - q) * kg));
  if (G.R) S.R = va(S.R, G.R); if (G.L) S.L = va(S.L, G.L);
  for (const [w, A, s, a, f] of [[S.gr, S.R, 1, B.armR, B.foreR], [S.gl, S.L, -1, B.armL, B.foreL]]) {
    if (w < 1e-3 || !A) continue;
    // hombro: hacia adelante y hacia afuera; codo: se dobla hacia adelante y el antebrazo gira hacia adentro
    Q[a] = mezcla(Q[a], qmul(qaxis(X, -s * A[1]), qaxis(Z, A[0])), w);
    Q[f] = mezcla(Q[f], qmul(qmul(qaxis(X, s * A[3]), qaxis(Z, A[2])), qaxis(Y, -s * A[4])), w);
  }
  cel.visible = !!G.cel && S.gr > 0.4;
  // la cabeza: el gesto, y además te sigue con la mirada
  const rumbo = -g.rotation.y;
  let my = 0;
  if (mira) { my = Math.atan2(mira.z - z, mira.x - x) - rumbo; my = Math.atan2(Math.sin(my), Math.cos(my)); my = Math.abs(my) > 1.9 ? 0 : clamp(my, -0.85, 0.85); }
  S.my += (my - S.my) * kg; S.yaw += (G.cab[0] - S.yaw) * kg; S.pit += (G.cab[1] - S.pit) * kg;
  const cy = -(S.my + S.yaw * (mira ? 0.3 : 1));
  gira(B.chest, qaxis(Y, cy * 0.18)); gira(B.head, qaxis(Y, cy * 0.8)); gira(B.head, qrotEje(cy, S.pit));
  // con «mirada», la cara apunta de verdad hacia ti: la captura «idle» trae la cabeza volteada hasta 30° y, sumada a la
  // mirada, la dejaba viendo a un lado. Se corrige solo ese giro, sin quitarle el resto del gesto
  S.km += ((mira && S.mirada ? 1 : 0) - S.km) * (primera || dt === 0 ? 1 : Math.min(1, dt * 5));
  if (S.km > 1e-3) { const c = qrot(global(B.head), X), e = cy * 0.98 - Math.atan2(-c[2], c[0]); gira(B.head, qaxis(Y, Math.atan2(Math.sin(e), Math.cos(e)) * S.km)); }
  // pies: parada, planos en el piso; caminando, el talón levanta menos que en zapatos bajos
  for (const f of [B.footL, B.footR]) { const s = f === B.footL ? 1 : -1, P = padre(f); Q[f] = mezcla(Q[f], qmul(qconj(P), qaxis(Y, s * 0.1)), 0.2 + 0.8 * parada); }

  // un gesto (poses.js) manda sobre lo anterior; caminando, lo suelta
  const ge = S.ge.avanza(g.userData.gesto, dt, v < 0.08); if (ge) { S.ge.po.z0 = lado * 0.35 * parada * d.pierna; S.ge.aplica(Q, parada); if (S.ge.w > 0.3) cel.visible = false; }

  for (let j = 0; j < NB; j++) bones[j].quaternion.set(...Q[j]);
  // la cadera sube o baja hasta que la suela más baja toca el piso
  const R = [], T = [];
  for (let j = 0; j < NB; j++) { const p = PARENT[j]; if (p < 0) { R[j] = Q[j]; T[j] = d.off[j].slice(); } else { R[j] = qmul(R[p], Q[j]); const o = qrot(R[p], d.off[j]); T[j] = [T[p][0] + o[0], T[p][1] + o[1], T[p][2] + o[2]]; } }
  let bajo = Infinity;
  for (const f of [B.footL, B.footR]) for (const s of d.suela) bajo = Math.min(bajo, T[f][1] + qrot(R[f], s)[1]);
  bones[0].position.set(d.off[0][0] + (alto(W, fw, 0) * mv) * d.pierna + (ge ? S.ge.po.dx : 0), d.off[0][1] - bajo, d.off[0][2] + (alto(W, fw, 2) * mv + lado * 0.35 * parada) * d.pierna + (ge ? S.ge.po.dz : 0));
  S.ge.manos(bones[0].position.toArray());
}
// inclinar la cabeza hacia abajo en la dirección en que mira
const qrotEje = (yaw, pit) => { const e = qrot(qaxis(Y, yaw), Z); return qaxis(e, pit); };
