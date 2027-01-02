// La tapa oscura de un faro roto (damage.js): los mismos triángulos de las luces de ese lado, 1 cm hacia afuera. Sale de la
// geometría de las luces, sea cual sea (de cajas, redonda o la del modelo detallado), así que sirve para cualquier vehículo
// sin pedirle datos propios. Una caja del tamaño de las luces taparía media cola: la caja de las dos luces va de una
// esquina del carro a la otra, y en unos modelos del parachoques al techo.
import * as THREE from 'three';

const SALE = 0.01; // m que sobresale del faro
const hechas = new WeakMap(); // geometría de las luces → [izquierda, derecha]

// Hacia dónde se corre cada vértice para que la tapa quede cerrada en las esquinas: la dirección que lo separa 1 de todas
// las caras que se juntan en ese punto (sin contar las que miran al revés, en una lámina de dos lados).
function salidas(P, N) {
  const juntos = new Map(), out = new Float32Array(P.length);
  const clave = (i) => `${Math.round(P[i] * 2000)},${Math.round(P[i + 1] * 2000)},${Math.round(P[i + 2] * 2000)}`;
  for (let i = 0; i < P.length; i += 3) { const k = clave(i), l = juntos.get(k); if (l) l.push(i); else juntos.set(k, [i]); }
  for (const l of juntos.values()) for (const i of l) {
    const con = l.filter((j) => N[i] * N[j] + N[i + 1] * N[j + 1] + N[i + 2] * N[j + 2] > -0.2);
    let x = 0, y = 0, z = 0;
    con.forEach((j, q) => { // cada dirección una sola vez
      if (con.some((o, r) => r < q && N[o] * N[j] + N[o + 1] * N[j + 1] + N[o + 2] * N[j + 2] > 0.95)) return;
      x += N[j]; y += N[j + 1]; z += N[j + 2];
    });
    const d = Math.hypot(x, y, z) || 1; x /= d; y /= d; z /= d;
    let c = 1;
    for (const j of con) c = Math.min(c, x * N[j] + y * N[j + 1] + z * N[j + 2]);
    const k = 1 / Math.max(c, 0.57);
    out[i] = x * k; out[i + 1] = y * k; out[i + 2] = z * k;
  }
  return out;
}

// s: 0 = izquierda (z < 0), 1 = derecha. Una luz de lado a lado se corta por el centro del carro.
// userData.lado: cuánto sigue cada vértice a lo que se hundió el lado derecho (0..1); null si toda la tapa va con su lado
export function tapaFaro(g, s) {
  let par = hechas.get(g);
  if (!par) hechas.set(g, (par = []));
  if (par[s]) return par[s];
  if (!g.attributes.normal) g.computeVertexNormals();
  const P = g.attributes.position.array, N = g.attributes.normal.array, S = (par.sale ||= salidas(P, N)), I = g.index && g.index.array, n = I ? I.length : P.length / 3;
  const pos = [], nor = [], lado = [], sg = s ? 1 : -1;
  let mezcla = false;
  // un vértice: punto, normal, hacia dónde sale y de qué lado es
  const lee = (i) => { const a = []; for (const A of [P, N, S]) a.push(A[i], A[i + 1], A[i + 2]); a.push(P[i + 2] > 0 ? 1 : 0); return a; };
  for (let t = 0; t + 2 < n; t += 3) {
    const T = [0, 1, 2].map((q) => lee((I ? I[t + q] : t + q) * 3)), poli = [];
    for (let q = 0; q < 3; q++) { // el pedazo del triángulo que queda de este lado
      const a = T[q], b = T[(q + 1) % 3], da = a[2] * sg, db = b[2] * sg;
      if (da >= 0) poli.push(a);
      if (da * db < 0) { const k = da / (da - db), c = a.map((v, j) => v + (b[j] - v) * k); c[2] = c[8] = 0; poli.push(c); }
    }
    if (poli.length < 3 || !poli.some((v) => v[2] * sg > 1e-5)) continue;
    for (let q = 1; q + 1 < poli.length; q++) for (const v of [poli[0], poli[q], poli[q + 1]]) {
      pos.push(v[0] + v[6] * SALE, v[1] + v[7] * SALE, v[2] + v[8] * SALE); nor.push(v[3], v[4], v[5]); lado.push(v[9]);
      if (Math.abs(v[9] - s) > 1e-6) mezcla = true;
    }
  }
  const c = new THREE.BufferGeometry();
  c.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  c.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  c.computeBoundingBox();
  c.computeBoundingSphere();
  c.userData.lado = mezcla ? Float32Array.from(lado) : null;
  return (par[s] = c);
}
