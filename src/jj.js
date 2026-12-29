// JJ en 3D, según la hoja de personaje de Oswaldo: el modelo de Tripo H3.1 (Higgsfield) aligerado y con el mismo esqueleto
// de 14 huesos del protagonista y de Cafiva Baby (pipeline/jj/), así camina con las mismas capturas de movimiento. Es una
// malla con una textura (una llamada de dibujo) que se baja solo cuando JJ está cerca; mientras no llega, missions.js
// muestra la figura de siempre. Mira hacia +x y apoya los zapatos en y = 0, como el resto.
// personaje() es la misma receta para otros personajes con nombre: la usa la señora Chelita (chelita.js).
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HERO_ANIMS } from './parado.js';
import { qmul, qconj, qrot, qaxis } from './pisada.js';
import { regPerson, UP } from './gente.js';
import { decodeBaby } from './cafivababy.js';
import { huesosMano, GestoDe } from './gestos3d.js';

const NB = 14;
const HU = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];
const B = Object.fromEntries(HU.map((k, i) => [k, i]));
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

// ---------- el modelo ----------
// mismo formato que el de Baby; la suela viene medida, porque los zapatos son más largos
function decodifica(j, id) { const d = decodeBaby(j); d.suela = j.suela; d.id = id; return d; }

// un personaje con su propio archivo en public/personajes3d/. id: el nombre del archivo · alto: su escala junto a los demás ·
// gesto(act, t): los brazos de cada acción (los de JJ si no dice) · pose(act, t): o un gesto con dedos de poses.js ·
// brazos: cuánto separa los brazos del cuerpo estando de pie
export function personaje({ id, alto: escala = 1.02, gesto: suyo = gesto, pose = null, brazos = 0.17 }) {
  const base = './personajes3d/' + id, C = { gesto: suyo, pose, brazos };
  let datos = null; // null | 'bajando' | { geo, mat, off, inv… } | 'no'
  const decode = (j) => decodifica(j, id);
  // pide el modelo la primera vez; devuelve los datos cuando ya están (null mientras tanto)
  const carga = () => {
    if (datos && datos.geo) return datos;
    if (datos) return null;
    if (typeof document === 'undefined') return null; // pruebas en Node
    datos = 'bajando';
    Promise.all([
      fetch(base + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      new THREE.TextureLoader().loadAsync(base + '.webp'),
      MeshoptDecoder.ready,
    ]).then(([j, tex]) => {
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const d = decode(j);
      d.mat = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.14 }); // un poco de luz propia: de noche se le ve la cara
      datos = d;
    }).catch(() => { datos = 'no'; setTimeout(() => { datos = null; }, 20000); }); // sin señal: se intenta más tarde
    return null;
  };
  return { decode, carga, make: (d, op) => arma3d(d, C, escala, op) };
}

// ---------- animación ----------
const CL = {};
for (const k of ['walk', 'jog', 'idle']) { const c = HERO_ANIMS[k]; CL[k] = { ...c, nb: c.q.length / c.n / 4 }; }
const norma = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const toma = (c, x, j) => { // el hueso j en el cuadro x (con vuelta)
  x = ((x % c.n) + c.n) % c.n;
  const i0 = Math.floor(x), f = x - i0, a = (i0 * c.nb + j) * 4, b = (((i0 + 1) % c.n) * c.nb + j) * 4, q = c.q;
  const s = q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3] < 0 ? -1 : 1;
  return norma([0, 1, 2, 3].map((k) => q[a + k] * (1 - f) + q[b + k] * s * f));
};
const alto = (c, x, k) => { x = ((x % c.n) + c.n) % c.n; const i = Math.floor(x), f = x - i; return (c.h[i * 3 + k] * (1 - f) + c.h[((i + 1) % c.n) * 3 + k] * f) / 1000; };
const mezcla = (a, b, w) => { if (w <= 0) return a; const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norma(a.map((v, k) => v * (1 - w) + b[k] * s * w)); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pos = (v) => (v > 0 ? v : 0);

// brazos de cada gesto: [adelante, afuera, codo, giro del antebrazo hacia adentro, giro de la palma]; cab: [giro, inclinación]
const RELOJ = [0.62, 0.02, 1.62, 0.62, -0.95];
export function gesto(act, t) {
  // esperando a quien lo recoja: brazo en alto; cada tanto lo baja y mira la hora
  if (act === 'llama') { const c = t % 11; act = c < 7.4 ? 'brazo' : 'reloj'; }
  else if (act === 'espera') act = t % 9 > 6.2 ? 'reloj' : null;
  switch (act) {
    case 'brazo': return { R: [0.42, 1.86, 0, -0.98 - 0.24 * Math.sin(t * 5.6), 1.35], L: null, cab: [0, 0.02] };
    case 'reloj': return { R: null, L: RELOJ, cab: [0.3, -0.42] };
    case 'habla': return { R: [0.34 + 0.12 * Math.sin(t * 2.1), 0.16, 1.2 + 0.32 * pos(Math.sin(t * 2.7)), 0.12, 0.9], L: Math.sin(t * 0.8) > 0.2 ? [0.26 + 0.08 * Math.sin(t * 1.9), 0.14, 1.05 + 0.24 * pos(Math.sin(t * 2.3 + 1)), 0.1, 0.9] : null, cab: [0.1 * Math.sin(t * 0.7), 0.04 * Math.sin(t * 3.1)] };
    default: return { R: null, L: null, cab: [0.24 * Math.sin(t * 0.45), 0] };
  }
}

// uno listo para la escena; g.userData.posa(dt, { act, mira }) lo mueve: camina solo según lo que avanza
function arma3d(d, C, escala, { sombra = true } = {}) {
  const g = new THREE.Group(), bones = d.off.map((o, i) => { const b = new THREE.Bone(); b.name = HU[i]; b.position.set(...o); return b; });
  const mesh = new THREE.SkinnedMesh(d.geo, d.mat);
  bones.forEach((b, i) => { if (PARENT[i] >= 0) bones[PARENT[i]].add(b); });
  mesh.add(bones[0]);
  const { hm, inv } = huesosMano(d, bones);
  mesh.bind(new THREE.Skeleton([...bones, ...hm], [...d.inv, ...inv]), new THREE.Matrix4());
  mesh.boundingSphere = d.geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.25; // con el brazo en alto
  mesh.castShadow = sombra;
  g.add(mesh);
  const S = { t: 0, ph: 0, mv: 0, v: 0, lx: null, lz: null, gr: 0, gl: 0, R: null, L: null, yaw: 0, pit: 0, my: 0, ge: new GestoDe(g, d, hm, sombra) };
  Object.assign(g.userData, { personaje: d.id, bones, mesh, S });
  g.userData.posa = (dt, { act = null, mira = null, v = null } = {}) => posa(g, d, C, bones, S, dt, act, mira, v);
  g.userData.quita = () => { g.removeFromParent(); mesh.skeleton.dispose(); S.ge.quita(); };
  regPerson(g, escala * UP);
  g.userData.posa(0);
  return g;
}

function posa(g, d, P, bones, S, dt, act, mira, v0) {
  S.t += dt;
  const k = g.scale.x || 1, x = g.position.x, z = g.position.z, primera = S.lx === null;
  let paso = primera ? 0 : Math.hypot(x - S.lx, z - S.lz) / k; // cuánto avanzó (en largos del modelo)
  if (paso > 3) paso = 0;
  S.lx = x; S.lz = z;
  const v = v0 != null ? v0 / k : dt > 0 ? paso / dt : 0;
  if (dt > 0) { S.v += (v - S.v) * Math.min(1, dt * 10); S.mv += ((v > 0.08 ? 1 : 0) - S.mv) * Math.min(1, dt * 6); }
  // corriendo (gesto 'corre'), el paso pasa del de caminar al de trotar, en la misma fase
  S.co = (S.co || 0) + ((g.userData.gesto === 'corre' && v > 0.08 ? 1 : 0) - (S.co || 0)) * Math.min(1, dt * 5);
  const mv = S.mv, co = S.co, W = CL.walk, C = CL.jog, I = CL.idle, parada = 1 - mv, resp = Math.sin(S.t * 1.6);
  S.ph = (S.ph + (v0 != null ? v * dt : paso) / ((W.stride + (C.stride - W.stride) * co) * d.pierna) + (mv > 0.05 && v < 0.08 ? dt * 0.5 * mv : 0)) % 1;
  const fw = S.ph * W.n, fi = ((S.t * 0.8) % I.dur) / I.dur * I.n, Q = [];
  for (let j = 0; j < NB; j++) {
    let a = toma(W, fw, j), b = toma(I, fi, j); if (co > 0.01) a = mezcla(a, toma(C, S.ph * C.n, j), co);
    if (j >= B.thighL) b = mezcla(b, [0, 0, 0, 1], 0.7);
    else if (j >= B.armL) { a = mezcla(a, [0, 0, 0, 1], 0.1); b = mezcla(b, [0, 0, 0, 1], 0.8); }
    else b = mezcla(b, [0, 0, 0, 1], 0.5);
    Q[j] = mezcla(b, a, mv);
  }
  // rotación de un hueso en el espacio del cuerpo, y girarlo por un eje del cuerpo
  const global = (j) => { let q = Q[j]; for (let p = PARENT[j]; p >= 0; p = PARENT[p]) q = qmul(Q[p], q); return q; };
  const padre = (j) => (PARENT[j] < 0 ? [0, 0, 0, 1] : global(PARENT[j]));
  const gira = (j, r) => { const P = padre(j); Q[j] = norma(qmul(qmul(qconj(P), qmul(r, P)), Q[j])); };
  // postura: hombros atrás, pies separados, el peso apenas cargado en una pierna
  gira(B.spine, qaxis(Z, 0.02 + 0.006 * resp)); gira(B.chest, qaxis(Z, 0.02 + 0.010 * resp)); gira(B.head, qaxis(Z, -0.02));
  const lado = 0.028 * parada * Math.sin(S.t * 0.24 + 1);
  gira(B.hips, qaxis(X, lado)); gira(B.spine, qaxis(X, -lado * 1.4)); gira(B.head, qaxis(X, lado * 0.4));
  for (const [t, s] of [['thighL', 1], ['thighR', -1]]) gira(B[t], qaxis(X, -lado + s * 0.075 * parada + s * 0.02 * mv));
  // brazos: un poco abiertos (el saco de JJ lo pide más); los gestos mandan
  for (const [a, f, s] of [['armL', 'foreL', -1], ['armR', 'foreR', 1]]) { gira(B[a], qaxis(X, -s * (P.brazos - 0.02 * mv))); gira(B[f], qaxis(Z, 0.14 * parada)); }
  const gid = g.userData.gesto || (P.pose && P.pose(act, S.t)) || null;
  const G = P.gesto(act, S.t), kg = primera || dt === 0 ? 1 : Math.min(1, dt * 5);
  S.gr += ((G.R ? 1 : 0) - S.gr) * kg; S.gl += ((G.L && mv < 0.5 ? 1 : 0) - S.gl) * kg;
  const va = (A, N, w) => (!A || kg === 1 || w < 0.02 ? N.slice() : A.map((q, i) => q + (N[i] - q) * Math.min(1, dt * 9)));
  if (G.R) S.R = va(S.R, G.R, S.gr); if (G.L) S.L = va(S.L, G.L, S.gl);
  for (const [w, A, s, a, f] of [[S.gr, S.R, 1, B.armR, B.foreR], [S.gl, S.L, -1, B.armL, B.foreL]]) {
    if (w < 1e-3 || !A) continue;
    // hombro: hacia adelante y hacia afuera; codo: se dobla hacia adelante y el antebrazo gira hacia adentro
    Q[a] = mezcla(Q[a], qmul(qaxis(X, -s * A[1]), qaxis(Z, A[0])), w);
    Q[f] = mezcla(Q[f], qmul(qmul(qaxis(X, s * A[3]), qaxis(Z, A[2])), qaxis(Y, -s * A[4])), w);
  }
  // la cabeza: el gesto, y además te sigue con la mirada (salvo mientras ve la hora)
  const rumbo = -g.rotation.y, ve = G.L === RELOJ || gid === 'reloj';
  let my = 0;
  if (mira && !ve) { my = Math.atan2(mira.z - z, mira.x - x) - rumbo; my = Math.atan2(Math.sin(my), Math.cos(my)); my = Math.abs(my) > 1.9 ? 0 : clamp(my, -0.8, 0.8); }
  S.my += (my - S.my) * kg; S.yaw += (G.cab[0] - S.yaw) * kg; S.pit += (G.cab[1] - S.pit) * kg;
  const cy = -(S.my + S.yaw * (mira && !ve ? 0.3 : -1));
  gira(B.chest, qaxis(Y, cy * 0.2)); gira(B.head, qaxis(Y, cy * 0.8)); gira(B.head, qaxis(qrot(qaxis(Y, cy), Z), S.pit));
  // pies: parado, planos en el piso
  for (const f of [B.footL, B.footR]) { const W0 = padre(f); Q[f] = mezcla(Q[f], qmul(qconj(W0), qaxis(Y, 0)), 0.1 + 0.9 * parada); }

  // un gesto (poses.js) manda sobre lo anterior; caminando, lo suelta
  const ge = S.ge.avanza(gid, dt, v < 0.08); if (ge) S.ge.aplica(Q, parada);

  for (let j = 0; j < NB; j++) bones[j].quaternion.set(...Q[j]);
  // la cadera sube o baja hasta que la suela más baja toca el piso
  const R = [], T = [];
  for (let j = 0; j < NB; j++) { const p = PARENT[j]; if (p < 0) { R[j] = Q[j]; T[j] = d.off[j].slice(); } else { R[j] = qmul(R[p], Q[j]); const o = qrot(R[p], d.off[j]); T[j] = [T[p][0] + o[0], T[p][1] + o[1], T[p][2] + o[2]]; } }
  let bajo = Infinity;
  for (const f of [B.footL, B.footR]) for (const s of d.suela) bajo = Math.min(bajo, T[f][1] + qrot(R[f], [s[0], s[1], f === B.footL ? -s[2] : s[2]])[1]);
  bones[0].position.set(d.off[0][0] + alto(W, fw, 0) * mv * d.pierna + (ge ? S.ge.po.dx : 0), d.off[0][1] - bajo, d.off[0][2] + (alto(W, fw, 2) * mv + lado * 0.4 * parada) * d.pierna);
  S.ge.manos(bones[0].position.toArray());
}

// ---------- JJ ----------
export const { decode: decodeJJ, carga: cargaJJ, make: makeJJ } = personaje({ id: 'jj' });
