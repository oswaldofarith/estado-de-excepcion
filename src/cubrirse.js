// Al cubrirse en una pelea, los puños van delante de la cara, no dentro de ella. Las poses de fightanim.js están hechas para
// el cuerpo de la multitud; al pasar los mismos giros a otro cuerpo (Pelado, su amigo, el protagonista, los peatones en 3D),
// con otros largos de brazo y otra cabeza, el puño caía en otro lado: en la boca. Aquí, cuando en la pose un puño está cerca
// de la cara, el brazo se acomoda (hombro y codo) para que quede en el mismo lugar respecto a la nariz de este cuerpo.
// Sin three ni DOM, y sin crear objetos en cada cuadro. Lo prueba pipeline/smoke-cubrirse.mjs.
const HEAD = 3, ARM = [4, 6];
// el cuerpo de la multitud (los huesos de fightanim.js), visto desde el pecho; el puño, desde el codo
const REF = { cab: [0, 0.33, 0], hom: [[0, 0.2, -0.245], [0, 0.2, 0.245]], codo: [[0, -0.27, -0.005], [0, -0.27, 0.005]], puno: [0, -0.328, 0] };
export const NARIZ = [0.137, 0.163]; // su nariz, desde la articulación de la cabeza: adelante y arriba
const CERCA = 0.2, LEJOS = 0.31; // m entre el puño y la nariz: hasta aquí manda la cara; desde aquí, la pose tal cual

const rot = (q, o, x, y, z, r) => { // r = q · (x, y, z)
  const a = q[o], b = q[o + 1], c = q[o + 2], w = q[o + 3], u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), t = 2 * (a * y - b * x);
  r[0] = x + w * u + b * t - c * v; r[1] = y + w * v + c * u - a * t; r[2] = z + w * t + a * v - b * u; return r;
};
const mul = (a, ao, b, bo, r) => { // r = a · b
  const x = a[ao], y = a[ao + 1], z = a[ao + 2], w = a[ao + 3], X = b[bo], Y = b[bo + 1], Z = b[bo + 2], W = b[bo + 3];
  r[0] = w * X + x * W + y * Z - z * Y; r[1] = w * Y - x * Z + y * W + z * X; r[2] = w * Z + x * Y - y * X + z * W; r[3] = w * W - x * X - y * Y - z * Z; return r;
};
const entre = (a, b, r) => { // el giro más corto de a hacia b
  const la = Math.hypot(a[0], a[1], a[2]) || 1, lb = Math.hypot(b[0], b[1], b[2]) || 1, k = la * lb;
  const x = (a[1] * b[2] - a[2] * b[1]) / k, y = (a[2] * b[0] - a[0] * b[2]) / k, z = (a[0] * b[1] - a[1] * b[0]) / k, w = 1 + (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / k, l = Math.hypot(x, y, z, w) || 1;
  r[0] = x / l; r[1] = y / l; r[2] = z / l; r[3] = w / l; return r;
};
const V = () => new Float64Array(3), _e = V(), _p = V(), _n = V(), _c = V(), _t = V(), _u = V(), _v = V(), _w = V();
const G = () => new Float64Array(4), _q = G(), _g = G(), _a = G(), _f = G(), _i = G();
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

// lo que hace falta de un cuerpo. off: el lugar de cada hueso desde el anterior ·
// puno: el centro del puño derecho visto desde el codo · nariz: narizDe()
export function cuerpoCubre(off, puno, nariz) {
  const p = [[puno[0], puno[1], -puno[2]], [puno[0], puno[1], puno[2]]];
  return { cab: off[HEAD], hom: ARM.map((a) => off[a]), codo: ARM.map((a) => off[a + 1]), puno: p, nariz };
}
// la punta de la nariz (o de la visera) desde la articulación de la cabeza: lo que más sale al frente, en el medio de la cara
export function narizDe(pos, due, cab, hueso = HEAD) {
  const n = due.length; let alto = -Infinity, x = -Infinity, y = 0;
  for (let i = 0; i < n; i++) if (due[i] === hueso) alto = Math.max(alto, pos[i * 3 + 1]);
  for (let i = 0; i < n; i++) if (due[i] === hueso && Math.abs(pos[i * 3 + 2]) < 0.022 && pos[i * 3 + 1] < alto - 0.12 && pos[i * 3 + 1] > alto - 0.22 && pos[i * 3] > x) { x = pos[i * 3]; y = pos[i * 3 + 1]; }
  if (x === -Infinity) return NARIZ.slice();
  let v = x + 0.02; // si lleva visera, los puños van delante de ella
  for (let i = 0; i < n; i++) if (due[i] === hueso && pos[i * 3 + 1] > y && pos[i * 3 + 1] < y + 0.13) v = Math.max(v, pos[i * 3]);
  return [v - 0.02 - cab[0], y - cab[1]];
}
// q: los 14 giros locales, seguidos (se cambian los de los brazos) · c: cuerpoCubre() · w: cuánto manda la pelea ·
// solo: 0 o 1 si solo puede mover el brazo izquierdo o el derecho
export function acomoda(q, c, w = 1, solo = -1) {
  if (w <= 0) return;
  const h = HEAD * 4;
  for (let l = 0; l < 2; l++) {
    if (solo >= 0 && solo !== l) continue;
    const a = ARM[l] * 4, f = a + 4;
    // el puño de la pose, en el cuerpo de la multitud y visto desde su nariz
    rot(q, f, REF.puno[0], REF.puno[1], REF.puno[2], _p); const R = REF.codo[l], H = REF.hom[l];
    rot(q, a, R[0] + _p[0], R[1] + _p[1], R[2] + _p[2], _p);
    for (let k = 0; k < 3; k++) _p[k] += H[k] - REF.cab[k];
    _i[0] = -q[h]; _i[1] = -q[h + 1]; _i[2] = -q[h + 2]; _i[3] = q[h + 3]; rot(_i, 0, _p[0], _p[1], _p[2], _n);
    _n[0] -= NARIZ[0]; _n[1] -= NARIZ[1];
    const t = lim((LEJOS - Math.hypot(_n[0], _n[1], _n[2])) / (LEJOS - CERCA), 0, 1), m = t * t * (3 - 2 * t) * w;
    if (m <= 0.001) continue;
    // ese mismo lugar en este cuerpo, desde su hombro
    rot(q, h, _n[0] + c.nariz[0], _n[1] + c.nariz[1], _n[2], _t);
    const S = c.hom[l], E = c.codo[l], P = c.puno[l];
    for (let k = 0; k < 3; k++) _t[k] += c.cab[k] - S[k];
    // dónde están ahora el codo y el puño
    rot(q, a, E[0], E[1], E[2], _e); mul(q, a, q, f, _f); rot(_f, 0, P[0], P[1], P[2], _v);
    const l1 = Math.hypot(E[0], E[1], E[2]), l2 = Math.hypot(P[0], P[1], P[2]);
    for (let k = 0; k < 3; k++) { _u[k] = _e[k] + _v[k]; _t[k] = _u[k] + (_t[k] - _u[k]) * m; }
    // el codo, lo justo para el largo que hace falta
    const D = lim(Math.hypot(_t[0], _t[1], _t[2]), Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.995);
    const hoy = Math.acos(lim(-(_e[0] * _v[0] + _e[1] * _v[1] + _e[2] * _v[2]) / (l1 * l2), -1, 1)), va = Math.acos(lim((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1));
    _c[0] = _e[2] * _v[1] - _e[1] * _v[2]; _c[1] = _e[0] * _v[2] - _e[2] * _v[0]; _c[2] = _e[1] * _v[0] - _e[0] * _v[1]; // −codo × antebrazo
    const lc = Math.hypot(_c[0], _c[1], _c[2]); if (lc < 1e-6) continue; // brazo recto del todo: no está cerca de la cara
    const s = Math.sin((va - hoy) / 2) / lc; _g[0] = _c[0] * s; _g[1] = _c[1] * s; _g[2] = _c[2] * s; _g[3] = Math.cos((va - hoy) / 2);
    mul(_g, 0, _f, 0, _q); rot(_q, 0, P[0], P[1], P[2], _w);
    for (let k = 0; k < 3; k++) _w[k] += _e[k];
    // y el hombro lo lleva a su lugar
    entre(_w, _t, _g); mul(_g, 0, q, a, _a); mul(_g, 0, _q, 0, _f);
    _i[0] = -_a[0]; _i[1] = -_a[1]; _i[2] = -_a[2]; _i[3] = _a[3]; mul(_i, 0, _f, 0, _q);
    const na = Math.hypot(_a[0], _a[1], _a[2], _a[3]) || 1, nq = Math.hypot(_q[0], _q[1], _q[2], _q[3]) || 1;
    for (let k = 0; k < 4; k++) { q[a + k] = _a[k] / na; q[f + k] = _q[k] / nq; }
  }
}
export const PUNO_HEROE = [0, -0.306, 0.034]; // el centro de su puño cerrado, desde el codo (hero.js)
