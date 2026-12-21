// El Deepal S05 del personaje, hecho a mano a partir de fotos (no hay un modelo libre de este carro).
// La carrocería se arma como una sucesión de cortes a lo largo del carro: la silueta de costado (techo, capó,
// vidrio de atrás), el piso con los pasos de rueda, el ancho visto desde arriba y la forma de cada corte
// (costado abombado, hombro, ventanas que se meten hacia el techo). Cada triángulo toma su papel según dónde
// queda: vidrio, plástico negro, faros, la barra de luz de atrás, placas, pintura. Las ruedas tienen cinco
// rayos torcidos como las del S05. Sale un .glb que pasa por el mismo convertidor que los demás carros.
//   node pipeline/deepal-s05.mjs [salida.glb]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const TOOLS = process.env.TOOLS || path.resolve('node_modules');
const req = createRequire(path.join(TOOLS, 'x.js'));
const { Document, NodeIO } = req('@gltf-transform/core');

const OUT = process.argv[2] || '/mnt/project-files/carros3d/originales/deepal_s05.glb';
const L = 4.62, AX = [0.86, 3.74], WR = 0.36, WW = 0.235, ARCH = 0.435;

// ---------- curvas ----------
// interpolación suave (Catmull-Rom) por nudos [s, valor]
const curve = (k) => (s) => {
  if (s <= k[0][0]) return k[0][1];
  if (s >= k[k.length - 1][0]) return k[k.length - 1][1];
  let i = 0; while (k[i + 1][0] < s) i++;
  const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)];
  const t = (s - p1[0]) / (p2[0] - p1[0]);
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0] || 1)) * (p2[0] - p1[0]), m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0] || 1)) * (p2[0] - p1[0]);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
};
// silueta de arriba: trompa baja y plana, capó que sube, parabrisas inclinado, techo largo, alerón, vidrio de atrás
const top = curve([[0, 0.78], [0.05, 0.85], [0.14, 0.895], [0.5, 0.955], [0.95, 1.015], [1.3, 1.075], [1.55, 1.3], [1.85, 1.5], [2.2, 1.595], [3.0, 1.605], [3.6, 1.6], [3.95, 1.585], [4.12, 1.56], [4.3, 1.43], [4.48, 1.235], [4.58, 1.13], [4.62, 1.09]]);
// piso
const floor = curve([[0, 0.36], [0.18, 0.25], [0.5, 0.21], [2.3, 0.19], [4.1, 0.22], [4.45, 0.27], [4.62, 0.37]]);
// medio ancho visto desde arriba
const half = curve([[0, 0.79], [0.06, 0.865], [0.2, 0.92], [0.45, 0.935], [0.85, 0.95], [2.3, 0.94], [3.74, 0.95], [4.25, 0.935], [4.45, 0.89], [4.57, 0.8], [4.62, 0.7]]);
// línea de cintura (borde de abajo de las ventanas), sube hacia atrás
const belt = (s) => 1.075 + 0.115 * Math.min(1, Math.max(0, (s - 1.3) / 2.9));
// los pasos de rueda levantan el piso
const arch = (s) => {
  let y = -1;
  for (const a of AX) { const d = s - a; if (Math.abs(d) < ARCH) y = Math.max(y, WR + Math.sqrt(ARCH * ARCH - d * d)); }
  return y;
};
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ---------- un corte de la carrocería: puntos (z, y) del lado derecho, de abajo al centro de arriba ----------
function section(s) {
  const hw = half(s), yt = top(s), yb = Math.max(floor(s), arch(s)), ysh = Math.min(yt - 0.03, belt(s));
  const g = clamp((yt - ysh - 0.04) / 0.33);
  const low = yb, mid = ysh - yb;
  // el paso de rueda: el costado de abajo se mete un poco (el plástico negro sobresale apenas)
  const q = [
    [0, low], [0.82 * hw, low], [0.94 * hw, low + Math.min(0.07, mid * 0.2)],
    [0.99 * hw, low + 0.3 * mid], [hw, low + 0.62 * mid], [0.975 * hw, ysh],
    [lerp(0.8 * hw, 0.925 * hw, g), lerp(yt - 0.012, ysh + 0.035, g)],
    [lerp(0.55 * hw, 0.84 * hw, g), lerp(yt - 0.004, ysh + 0.6 * (yt - ysh), g)],
    [lerp(0.3 * hw, 0.74 * hw, g), lerp(yt, yt - 0.04, g)],
    [lerp(0.12, 0.42, g) * hw, yt], [0, yt + 0.004 * (1 - g)],
  ];
  // se suaviza con Catmull-Rom: 4 puntos por tramo
  const out = [];
  for (let i = 0; i < q.length - 1; i++) {
    const p0 = q[Math.max(0, i - 1)], p1 = q[i], p2 = q[i + 1], p3 = q[Math.min(q.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) {
      const t = k / 6, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((a) => 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3)));
    }
  }
  out.push(q[q.length - 1]);
  return out;
}

// ---------- estaciones a lo largo (más juntas en los pasos de rueda y en las puntas) ----------
const S = [];
for (let s = 0; s <= L + 1e-6;) {
  S.push(Math.min(s, L));
  const nearArch = AX.some((a) => Math.abs(Math.abs(s - a) - ARCH) < 0.1);
  s += s < 0.25 || s > L - 0.25 ? 0.02 : nearArch ? 0.012 : 0.035;
}
if (S[S.length - 1] < L) S.push(L);
for (const a of AX) for (const d of [-ARCH, ARCH]) S.push(a + d);
S.sort((a, b) => a - b);

// ---------- piezas por papel ----------
const parts = {}; // nombre → lista de triángulos (9 números)
const add = (name, a, b, c) => name !== 'skip' && (parts[name] ||= []).push(...a, ...b, ...c);
const X = (s) => L / 2 - s; // trompa hacia +X
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

// el papel de un triángulo de la carrocería según dónde queda
function roleAt(c, n) {
  const s = L / 2 - c[0], y = c[1], az = Math.abs(c[2]), hw = half(s), yt = top(s), ysh = Math.min(yt - 0.03, belt(s));
  const yb = Math.max(floor(s), arch(s));
  const front = n[0] > 0.55, rear = n[0] < -0.55, side = Math.abs(n[2]) > 0.45, up = n[1] > 0.3;
  if (n[1] < -0.55) return 'skip'; // la panza no se ve nunca
  // ---- adelante ----
  const u = az / hw; // 0 al centro, 1 en el costado
  if (s < 0.45) {
    // faros finos al filo del capó, más bajos hacia adentro
    const hy = yt - 0.055 - 0.045 * clamp((0.93 - u) / 0.35);
    if (u > 0.58 && u < 0.95 && Math.abs(y - hy) < 0.022 && s < 0.4) return 'headlight';
    if (u > 0.58 && u < 0.95 && Math.abs(y - hy + 0.034) < 0.012 && s < 0.4) return 'black_clad';
    if (front || s < 0.06) {
      if (u < 0.3 && y > 0.46 && y < 0.59) return 'plate';
      if (u > 0.72 && u < 0.93 && y > 0.59 && y < 0.62) return 'headlight'; // luces de día dentro del bumerán
      // el bumerán negro: un triángulo que apunta hacia adentro
      const k = (y - 0.58) / 0.17;
      if (Math.abs(k) < 1 && u > 0.66 + 0.22 * Math.abs(k) && u < 0.96) return 'black_clad';
      if (y < 0.45) return 'black_grille';
    }
  }
  // ---- atrás ----
  if (s > 4.38) {
    if (y > 1.035 && y < 1.11 && (rear || s > 4.5)) return 'taillight'; // barra de luz de lado a lado
    if (rear && az < 0.27 && y > 0.6 && y < 0.75) return 'plate';
    if (rear && az > 0.6 && az < 0.82 && y > 0.46 && y < 0.495) return 'taillight';
    if (y < 0.56 && (rear || s > 4.52)) return 'black_clad';
    if (y > 1.12 && az < 0.83 * hw && !side) return 'glass';
  }
  // ---- abajo: estribo, pasos de rueda ----
  for (const a of AX) {
    const d = Math.hypot(s - a, y - WR);
    if (d < ARCH + 0.085 && y < WR + 0.55 && az > 0.55 * hw) return 'black_clad';
  }
  if (y < yb + 0.15 && az > 0.5 * hw) return 'black_clad';
  // ---- vidrios ----
  if (s > 1.32 && s < 1.97 && up && az < 0.66 && y > ysh + 0.02) return 'glass'; // parabrisas
  if (side && s > 1.5 && s < 3.86 && y > ysh + 0.04 && y < yt - 0.09) return 'glass'; // ventanas de costado
  if (n[1] > 0.8 && s > 1.95 && s < 3.85 && az < 0.5) return 'glass'; // techo de vidrio
  return 'carpaint';
}

// carrocería: anillos completos (lado derecho de abajo a arriba, luego el izquierdo de arriba a abajo)
const rings = S.map((s) => {
  const h = section(s), ring = h.map(([z, y]) => [X(s), y, z]);
  for (let i = h.length - 2; i >= 1; i--) ring.push([X(s), h[i][1], -h[i][0]]);
  return ring;
});
const center = (p) => [clamp(p[0], -L / 2 + 0.9, L / 2 - 0.9), 0.8, 0];
function face(a, b, c, role) {
  const cc = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
  let n = norm(cross(sub(b, a), sub(c, a)));
  const out = sub(cc, center(cc));
  if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [b, c] = [c, b]; n = n.map((v) => -v); }
  if (Math.hypot(...cross(sub(b, a), sub(c, a))) < 1e-9) return;
  if (role) return add(role, a, b, c);
  // donde el papel cambia dentro del triángulo, se parte en cuatro (hasta 3 veces): bordes nítidos
  const split = (a, b, c, d) => {
    const cc = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), r = roleAt(cc, n);
    if (d < 2 && [a, b, c].some((p) => roleAt(p, n) !== r)) {
      const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      const ab = m(a, b), bc = m(b, c), ca = m(c, a);
      split(a, ab, ca, d + 1); split(ab, b, bc, d + 1); split(ca, bc, c, d + 1); split(ab, bc, ca, d + 1);
    } else add(r, a, b, c);
  };
  split(a, b, c, 0);
}
for (let i = 0; i < rings.length - 1; i++) {
  const A = rings[i], B = rings[i + 1], n = A.length;
  for (let j = 0; j < n; j++) {
    const j2 = (j + 1) % n;
    face(A[j], B[j], B[j2]);
    face(A[j], B[j2], A[j2]);
  }
}
// tapas de adelante y de atrás
// en anillos que se achican hacia el centro, así cada pedazo toma su propio papel (faros, placa, rejilla)
for (const [ring, dir] of [[rings[0], 1], [rings[rings.length - 1], -1]]) {
  const cy = ring.reduce((a, p) => a + p[1], 0) / ring.length, K = 16;
  const at = (j, t) => { const p = ring[j]; return [p[0] + dir * 0.025 * (1 - t * t), cy + (p[1] - cy) * t, p[2] * t]; };
  for (let k = K; k > 0; k--) {
    const t0 = k / K, t1 = (k - 1) / K;
    for (let j = 0; j < ring.length; j++) {
      const j2 = (j + 1) % ring.length;
      face(at(j, t0), at(j2, t0), at(j2, t1));
      if (k > 1) face(at(j, t0), at(j2, t1), at(j, t1));
    }
  }
}

// espejos: una caja redondeada sobre un brazo negro
function box(cx, cy, cz, sx, sy, sz, name, taper = 0) {
  const v = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) v.push([cx + i * sx / 2 * (j > 0 ? 1 - taper : 1), cy + j * sy / 2, cz + k * sz / 2]);
  const q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const c = [cx, cy, cz];
  for (const f of q) for (const [a, b, d] of [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]) {
    let p = [v[a], v[b], v[d]];
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0])), cc = p[0].map((_, k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
    if (n[0] * (cc[0] - c[0]) + n[1] * (cc[1] - c[1]) + n[2] * (cc[2] - c[2]) < 0) p = [p[0], p[2], p[1]];
    add(name, ...p);
  }
}
for (const side of [1, -1]) {
  const s = 1.58, z = side * (half(s) + 0.02);
  box(X(s) + 0.02, 1.13, z + side * 0.05, 0.05, 0.04, 0.1, 'black_clad');
  box(X(s) - 0.02, 1.17, z + side * 0.14, 0.2, 0.12, 0.17, 'carpaint', 0.25);
  box(X(s) - 0.115, 1.17, z + side * 0.14, 0.012, 0.1, 0.15, 'black_clad');
}

// ---------- ruedas: llanta y aro de cinco rayos torcidos (eje en Z) ----------
function wheel(cx, side, tag) {
  const N = 36, put = (name, p) => add(name + tag, ...p.map(([x, y, z]) => [cx + x, WR + y, side * z]).map((v, k, arr) => v));
  const tri = (name, a, b, c) => { const p = side > 0 ? [a, b, c] : [a, c, b]; add(name, ...p.map(([x, y, z]) => [cx + x, WR + y, (side > 0 ? 1 : -1) * z + side * zOff])); };
  const zOff = half(cx > 0 ? AX[0] : AX[1]) - WW / 2 - 0.03;
  // perfil de la llanta (radio, z) de adentro hacia afuera
  const prof = [[0.245, -0.1], [0.33, -0.118], [0.356, -0.095], [0.362, 0], [0.356, 0.095], [0.33, 0.118], [0.245, 0.1]];
  const P = (r, z, a) => [r * Math.cos(a), r * Math.sin(a), z];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * 2 * Math.PI, a1 = ((i + 1) / N) * 2 * Math.PI;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, z0] = prof[k], [r1, z1] = prof[k + 1];
      tri('tire', P(r0, z0, a0), P(r1, z1, a1), P(r1, z1, a0));
      tri('tire', P(r0, z0, a0), P(r0, z0, a1), P(r1, z1, a1));
    }
    // cara del aro, hacia afuera (+z): rayos claros y huecos oscuros
    const R = [0, 0.05, 0.09, 0.13, 0.17, 0.21, 0.245];
    for (let k = 0; k < R.length - 1; k++) {
      const rm = (R[k] + R[k + 1]) / 2, am = (a0 + a1) / 2 + 1.1 * (rm / 0.245);
      const f = (((am * 5) / (2 * Math.PI)) % 1 + 1) % 1;
      const name = rm < 0.06 || rm > 0.225 || f < 0.4 ? 'rim' : 'rim_dark';
      const zz = (r) => 0.1 - 0.035 * (r / 0.245) * (1 - r / 0.245) * 4; // el aro se hunde un poco al centro
      if (k === 0) tri(name, P(0, zz(0), 0), P(R[1], zz(R[1]), a0), P(R[1], zz(R[1]), a1));
      else {
        tri(name, P(R[k], zz(R[k]), a0), P(R[k + 1], zz(R[k + 1]), a0), P(R[k + 1], zz(R[k + 1]), a1));
        tri(name, P(R[k], zz(R[k]), a0), P(R[k + 1], zz(R[k + 1]), a1), P(R[k], zz(R[k]), a1));
      }
    }
    // la cara de adentro, oscura
    tri('rim_dark', P(0, -0.09, 0), P(0.245, -0.1, a1), P(0.245, -0.1, a0));
  }
}
// el guardafango por dentro: un disco negro detrás de cada rueda, para no ver a través del paso de rueda
for (const a of AX) for (const side of [1, -1]) {
  const z = side * (half(a) - WW - 0.06), c = [X(a), WR, z], N = 32;
  for (let i = 0; i < N; i++) {
    const t0 = (i / N) * 2 * Math.PI, t1 = ((i + 1) / N) * 2 * Math.PI;
    if (t0 >= Math.PI) continue; // solo la mitad de arriba: abajo la tapa la rueda
    const p0 = [X(a) + ARCH * Math.cos(t0), WR + ARCH * Math.sin(t0), z], p1 = [X(a) + ARCH * Math.cos(t1), WR + ARCH * Math.sin(t1), z];
    add('black_under', c, p0, p1); add('black_under', c, p1, p0);
    // y el techo del paso de rueda, del disco hasta el costado
    if (t0 < Math.PI) {
      const zb = side * (half(a) - 0.02), q0 = [p0[0], p0[1], zb], q1 = [p1[0], p1[1], zb];
      add('black_under', p0, q0, q1); add('black_under', p0, q1, q0); add('black_under', p0, q1, p1); add('black_under', p0, p1, q1);
    }
  }
}
// cada rueda con su propio nodo, así el convertidor reconoce las cuatro
const wheelParts = [];
for (const [s, tagF] of [[AX[0], 'f'], [AX[1], 'r']]) for (const side of [1, -1]) {
  const before = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.length]));
  wheel(X(s), side, '');
  for (const name of ['tire', 'rim', 'rim_dark']) {
    const all = parts[name], from = before[name] || 0;
    wheelParts.push({ node: `wheel_${tagF}${side > 0 ? 'l' : 'r'}_${name}`, mat: name, tris: all.splice(from) });
  }
}

// ---------- materiales (color en sRGB → lineal) y el .glb ----------
const MAT = {
  carpaint: '#c5cacf', glass: '#121519', black_clad: '#17181a', black_grille: '#0f1011', black_under: '#141516',
  headlight: '#eef3f7', taillight: '#c0141f', plate: '#e9e8e2', tire: '#19191b', rim: '#c3c7cb', rim_dark: '#232528',
};
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene('deepal_s05');
const mats = {};
for (const [k, h] of Object.entries(MAT)) {
  const c = [1, 3, 5].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255));
  mats[k] = doc.createMaterial(k).setBaseColorFactor([...c, 1]).setRoughnessFactor(0.5).setMetallicFactor(0);
}
const mesh = (name, mat, tris) => {
  if (!tris.length) return;
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(tris)).setBuffer(buf);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(mats[mat]);
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
};
let total = 0;
for (const [k, tris] of Object.entries(parts)) { mesh('body_' + k, k, tris); total += tris.length / 9; }
for (const w of wheelParts) { mesh(w.node, w.mat, w.tris); total += w.tris.length / 9; }
fs.mkdirSync(path.dirname(OUT), { recursive: true });
await new NodeIO().write(OUT, doc);
console.log('Deepal S05:', total, 'triángulos →', OUT);
for (const [k, v] of Object.entries(parts)) console.log('  ', k, v.length / 9);
