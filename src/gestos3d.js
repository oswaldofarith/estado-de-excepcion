// Los gestos de poses.js en los personajes que van cada uno con su propia malla y sus huesos de three: las Cafivas, JJ, Pelado Sambo y
// su amigo. Aquí van tres cosas: las medidas de su cuerpo, dos huesos de más (las muñecas, para recoger la mano de dedos pegados del
// modelo mientras se dibuja la de dedos) y el gesto de cada cuadro. El gesto se pide en g.userData.gesto: 'saluda', 'taxi'… o null.
import * as THREE from 'three';
import { Manos } from './manos.js';
import { medir, nuevoGesto, avanza, tronco, brazos, arma, brazosLocales } from './poses.js';

// el color de la mano de cada uno, tomado de su textura
const PIEL = { 'cafiva-baby': '#d8a890', 'cafiva-diva': '#dda78b', 'cafiva-sweet': '#dfaf96', 'cafiva-queen': '#d2ad9a', 'pelado-sambo': '#d8ac90', 'amigo-pelado': '#d9a482', jj: '#b88461', chelita: '#c78b6a', goyo: '#c88f7a', heroe: '#aa806c' };
export const LUZ_MANOS = { alCrear: null }; // main.js: el material de la mano, con la misma luz que lo demás
const RECOGE = 0.004, CHICA = 1e-3; // la mano recogida queda en un punto, apenas pasada la muñeca

// la mano, en su propio hueso: 14 la izquierda, 15 la derecha. j: el archivo del modelo · joint: sus 14 articulaciones
export function preparaManos(geo, j, joint) {
  const pos = geo.attributes.position.array, ji = geo.attributes.skinIndex.array, jw = geo.attributes.skinWeight.array, n = pos.length / 3, due = new Uint8Array(n), w = j.juntas.mano;
  for (let i = 0; i < n; i++) { let k = 0; for (let t = 1; t < 4; t++) if (jw[i * 4 + t] > jw[i * 4 + k]) k = t; due[i] = ji[i * 4 + k]; }
  const gesto = medir(pos, due, joint, w), lados = [-1, 1].map((s) => {
    const W = [w[0], w[1], s * w[2]], e = joint[s < 0 ? 5 : 7], D = W.map((v, k) => v - e[k]), l = Math.hypot(...D); return { f: s < 0 ? 5 : 7, W: W.map((v, k) => v + (D[k] / l) * RECOGE), D: D.map((v) => v / l) };
  });
  lados.forEach(({ f, W, D }, i) => { for (let v = 0; v < n; v++) if (due[v] === f && (pos[v * 3] - W[0]) * D[0] + (pos[v * 3 + 1] - W[1]) * D[1] + (pos[v * 3 + 2] - W[2]) * D[2] > 0) { ji[v * 4] = 14 + i; jw[v * 4] = 255; for (let t = 1; t < 4; t++) { ji[v * 4 + t] = 0; jw[v * 4 + t] = 0; } } });
  return { gesto, puntas: lados.map((l) => l.W) };
}
// los dos huesos de las manos para un personaje: cuelgan del antebrazo. d: { inv, off, manos }
export function huesosMano(d, bones) {
  const hm = d.manos.puntas.map((W, i) => {
    const f = i ? 7 : 5, b = new THREE.Bone(), v = new THREE.Vector3(...W).applyMatrix4(d.inv[f]); b.name = i ? 'manoR' : 'manoL'; b.position.copy(v); bones[f].add(b); return b;
  });
  // su matriz inversa: la del antebrazo, corrida hasta la muñeca
  const inv = hm.map((b, i) => new THREE.Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z).multiply(d.inv[i ? 7 : 5]));
  return { hm, inv };
}

// el gesto de un personaje. g: su grupo · hm: sus huesos de las manos
export class GestoDe {
  constructor(g, d, hm, sombra) { this.g = g; this.d = d; this.hm = hm; this.sombra = sombra; this.po = null; this.dedos = null; this.R = new Float64Array(56); this.T = new Float64Array(42); this.q = new Float64Array(56); }
  // ¿hace alguno? (o está saliendo de él). libre: si puede hacerlo ahora
  avanza(id, dt, libre = true) {
    if (!this.po) { if (!id) return false; this.po = nuevoGesto(); }
    if (this.po.w <= 0) this.po.lado = this.g.userData.gestoLado || 1;
    this.po.compas = this.g.userData.compas ?? null; // el pulso de la música, si baila con otras (baile.js)
    return avanza(this.po, libre ? id : null, dt, 1, libre ? 1 : 2.6);
  }
  get w() { return this.po ? this.po.w : 0; }
  // Q: los 14 giros locales [[x, y, z, w]…]; les pone el gesto. quieta: 1 parado, 0 caminando
  aplica(Q, quieta = 1) {
    const { q, R, T, po } = this, M = this.d.manos.gesto; for (let j = 0; j < 14; j++) for (let k = 0; k < 4; k++) q[j * 4 + k] = Q[j][k];
    tronco(q, po, M, quieta); arma(q, M, R, T); brazos(R, T, po, M); brazosLocales(R, q);
    for (let j = 0; j < 14; j++) Q[j] = [q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]];
  }
  // dibuja las manos con dedos; P: dónde quedó la cadera
  manos(P) {
    const si = this.po && this.po.w > 0;
    for (let i = 0; i < 2; i++) this.hm[i].scale.setScalar(si && this.po.manos[i].on ? CHICA : 1);
    if (!si) { if (this.dedos && this.dedos.mesh.visible) { this.dedos.empieza(); this.dedos.termina(); } return; }
    this.dedos ??= new Manos(this.g, 2, { sombras: this.sombra, alCrear: LUZ_MANOS.alCrear });
    const d = this.d; d.piel ??= new THREE.Color(PIEL[d.id] || '#c79a80').toArray();
    this.dedos.empieza(); for (let i = 0; i < 2; i++) if (this.po.manos[i].on) this.dedos.pon(this.po.manos[i], i ? 1 : -1, d.manos.gesto.ancho, d.piel, 0.16, undefined, P);
    this.dedos.termina();
  }
  quita() { if (this.dedos) { this.dedos.dispose(); this.dedos = null; } }
}

// ---------- el protagonista ----------
// Su malla trae los brazos un poco abiertos y sus propias manos con dedos (hero.js): se pasa al reposo de los demás (brazos y piernas
// colgando rectos) y de vuelta, y mientras hace un gesto su mano se recoge, igual que la de todos
const DE = (i) => (i < 14 ? i : { 14: 2, 15: 2, 16: 2, 17: 5, 19: 5, 21: 5, 25: 5, 18: 7, 20: 7, 22: 7, 26: 7, 23: 10, 24: 13 }[i] ?? 2);
let heroe = null;
export class GestoHeroe extends GestoDe {
  // huesos: HERO_BODY.bones · bn: los de three
  constructor(g, geo, huesos, bn) {
    if (!heroe) {
      const pos = geo.attributes.position.array, ji = geo.attributes.skinIndex.array, jw = geo.attributes.skinWeight.array, n = pos.length / 3, due = new Uint8Array(n);
      for (let i = 0; i < n; i++) { let k = 0; for (let t = 1; t < 4; t++) if (jw[i * 4 + t] > jw[i * 4 + k]) k = t; due[i] = DE(ji[i * 4 + k]); }
      const J = huesos.slice(0, 14).map((b) => b.slice(2, 5)), M = huesos[18].slice(2, 5), bq = J.map(() => new THREE.Quaternion()), ab = new THREE.Vector3(0, -1, 0);
      for (const [a, b] of [[4, J[5]], [5, huesos[17].slice(2, 5)], [6, J[7]], [7, M], [8, J[9]], [9, J[10]], [11, J[12]], [12, J[13]]]) bq[a].setFromUnitVectors(ab, new THREE.Vector3(...b.map((v, k) => v - J[a][k])).normalize());
      heroe = { d: { id: 'heroe', manos: { gesto: Object.assign(medir(pos, due, J, M), { reloj: true }) } }, bq };
    }
    super(g, heroe.d, [bn[17], bn[18]], true); this.bn = bn;
  }
  aplicaHeroe(quieta) {
    const { bq } = heroe, P = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12], Q = []; // de sus huesos al reposo de todos: q' = conj(padre) · q · suyo
    for (let j = 0; j < 14; j++) { _q.copy(this.bn[j].quaternion).multiply(bq[j]); if (P[j] >= 0) _q.premultiply(_r.copy(bq[P[j]]).conjugate()); Q[j] = _q.toArray(); }
    this.aplica(Q, quieta);
    for (let j = 0; j < 14; j++) { _q.fromArray(Q[j]); if (P[j] >= 0) _q.premultiply(bq[P[j]]); this.bn[j].quaternion.copy(_q.multiply(_r.copy(bq[j]).conjugate())).normalize(); }
  }
}
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion();
