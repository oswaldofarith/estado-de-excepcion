// El reloj del protagonista, en la muñeca izquierda: correa de cuero negro, caja de acero y esfera oscura con sus marcas y manecillas.
// Una sola malla chica con colores por vértice. En su marco, el brazo va hacia −y y la esfera mira hacia −z (el dorso de la mano izquierda).
import * as THREE from 'three';

const CUERO = [0.035, 0.028, 0.024], ACERO = [0.62, 0.64, 0.66], ESFERA = [0.012, 0.02, 0.045], MARCA = [0.85, 0.85, 0.8];
// a, b: medio ancho y medio fondo de la muñeca (m)
function geometria(a, b) {
  const pos = [], nor = [], col = [], idx = [];
  const v = (p, n, c) => { pos.push(...p); nor.push(...n); col.push(...c); return pos.length / 3 - 1; };
  const cara = (A, B, C, D) => idx.push(A, B, C, A, C, D);
  // la correa: un anillo ovalado, plano por fuera
  const N = 20, W = 0.0105, e = 0.0035;
  for (let i = 0; i < N; i++) for (const [y0, r0, y1, r1, ny, nr] of [[-W, e, W, e, 0, 1], [W, e, W, -e, 1, 0], [-W, -e, -W, e, -1, 0]]) {
    const q = []; for (const [k, y, r] of [[i, y0, r0], [i, y1, r1], [i + 1, y1, r1], [i + 1, y0, r0]]) { const t = (k / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); q.push(v([c * (a + r), y, s * (b + r)], [c * nr, ny, s * nr], CUERO)); }
    cara(...q);
  }
  // la caja, el bisel y la esfera, hacia −z
  const K = 20, z0 = -(b - 0.002), z1 = -(b + 0.0085), R = 0.0195, disco = (r, z, c) => { const m = v([0, 0, z], [0, 0, -1], c), o = []; for (let i = 0; i < K; i++) { const t = (i / K) * Math.PI * 2; o.push(v([Math.cos(t) * r, Math.sin(t) * r, z], [0, 0, -1], c)); } for (let i = 0; i < K; i++) idx.push(m, o[(i + 1) % K], o[i]); };
  for (let i = 0; i < K; i++) { const q = []; for (const [k, z] of [[i, z0], [i + 1, z0], [i + 1, z1], [i, z1]]) { const t = (k / K) * Math.PI * 2; q.push(v([Math.cos(t) * R, Math.sin(t) * R, z], [Math.cos(t), Math.sin(t), 0], ACERO)); } cara(q[0], q[3], q[2], q[1]); }
  disco(R, z1, ACERO); disco(R * 0.82, z1 - 0.0004, ESFERA);
  const raya = (an, r0, r1, w, z) => { const c = Math.cos(an), s = Math.sin(an), q = []; for (const [r, k] of [[r0, -w], [r1, -w], [r1, w], [r0, w]]) q.push(v([c * r - s * k, s * r + c * k, z], [0, 0, -1], MARCA)); cara(q[0], q[3], q[2], q[1]); };
  for (let i = 0; i < 12; i++) raya((i / 12) * Math.PI * 2, R * 0.62, R * 0.75, i % 3 ? 0.0004 : 0.0008, z1 - 0.0007);
  raya(2.7, -0.002, R * 0.42, 0.0009, z1 - 0.0008); raya(0.5, -0.002, R * 0.62, 0.0006, z1 - 0.0009);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(new THREE.Uint16BufferAttribute(Uint16Array.from(idx), 1));
  return g;
}
let geo = null; const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#1a1a1c' });
export function reloj(a, b) { geo ??= geometria(a, b); const m = new THREE.Mesh(geo, mat); m.name = 'reloj'; m.castShadow = false; return m; }
