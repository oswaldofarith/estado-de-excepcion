// Matemática de la pisada (sin three.js, para poder probarla sola): cuaterniones [x, y, z, w],
// vectores [x, y, z] y la cinemática inversa de dos huesos (muslo y canilla) que lleva el tobillo
// a donde está el piso, doblando la rodilla en el mismo plano en que ya estaba doblada.
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qconj = (a) => [-a[0], -a[1], -a[2], a[3]];
export function qrot(q, v) {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
export function qaxis(ax, ang) {
  const s = Math.sin(ang / 2);
  return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
// giro más corto que lleva la dirección a hacia b (unitarios)
export function qfromTo(a, b) {
  const d = dot(a, b);
  if (d > 0.999999) return [0, 0, 0, 1];
  if (d < -0.999999) { let ax = cross([1, 0, 0], a); if (len(ax) < 1e-6) ax = cross([0, 1, 0], a); return qaxis(norm(ax), Math.PI); }
  const c = cross(a, b), q = [c[0], c[1], c[2], 1 + d], l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

// H cadera, K rodilla, A tobillo, T adonde debe ir el tobillo (todo en el mismo espacio).
// side: eje para doblar si la pierna está estirada del todo (el lateral del muslo).
// Devuelve { t, s }: giros (en ese espacio) que se aplican por delante a la rotación global del muslo
// (t) y de la canilla (s). El largo de la pierna no cambia: si T queda fuera de alcance, se estira.
export function twoBone(H, K, A, T, side) {
  const l1 = len(sub(K, H)), l2 = len(sub(A, K));
  const ht = sub(T, H);
  // alcance blando: si hay que estirar la pierna más de lo que ya está y llega cerca del todo, se frena de
  // a poco (la rodilla no salta); si no hay que estirarla, el tobillo va justo adonde debe
  const dmax = l1 + l2 - 1e-4, ds = Math.min(dmax, Math.max(0.97 * dmax, len(sub(A, H))));
  let d = len(ht);
  if (d > ds) d = dmax - ds < 1e-6 ? dmax : ds + (dmax - ds) * (1 - Math.exp(-(d - ds) / (dmax - ds)));
  d = Math.max(Math.abs(l1 - l2) + 1e-4, d);
  const ha = sub(A, H), hk = sub(K, H);
  if (len(sub(T, A)) < 1e-6) return { t: [0, 0, 0, 1], s: [0, 0, 0, 1] }; // ya está donde debe
  // eje de la rodilla: el plano en que ya está doblada; con la pierna casi recta manda el lateral del
  // muslo (así no cambia de lado de un cuadro a otro ni se dobla hacia atrás)
  const c0 = cross(ha, hk), sl = 0.08 * len(ha) * len(hk);
  let ax = norm([c0[0] + side[0] * sl, c0[1] + side[1] * sl, c0[2] + side[2] * sl]);
  const a0 = Math.acos(clamp1(dot(norm(ha), norm(hk))));
  const b0 = Math.acos(clamp1(dot(norm(sub(H, K)), norm(sub(A, K)))));
  const a1 = Math.acos(clamp1((l2 * l2 - l1 * l1 - d * d) / (-2 * l1 * d)));
  const b1 = Math.acos(clamp1((d * d - l1 * l1 - l2 * l2) / (-2 * l1 * l2)));
  const r0 = qaxis(ax, a1 - a0), r1 = qaxis(ax, b1 - b0);
  // después de doblar: dónde quedó el tobillo; un giro de todo el conjunto lo lleva hacia T
  const K1 = add(H, qrot(r0, hk));
  const A1 = add(K1, qrot(r1, qrot(r0, sub(A, K))));
  const r2 = len(ht) > 1e-6 ? qfromTo(norm(sub(A1, H)), norm(ht)) : [0, 0, 0, 1];
  return { t: qmul(r2, r0), s: qmul(r2, qmul(r1, r0)) };
}
