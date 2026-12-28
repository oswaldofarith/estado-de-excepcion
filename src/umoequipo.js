// Lo que llevan encima los policías de la UMO en 3D (umo3d.js), hecho aparte con las medidas de las láminas de Oswaldo: los letreros del uniforme y del
// casco (nítidos de cerca, sobre la misma forma de la tela), el tolete, el escudo y el visor. Sin three ni DOM para poder probarlo en Node.
// Cada pieza sigue a un solo hueso (los tres de después del cuerpo, EXTRA) y está dibujada en su propio sitio: el escudo desde su centro (x hacia
// adelante), el tolete desde su empuñadura (la caña hacia -y) y el visor desde sus pernos, bajado. Los letreros siguen a los huesos de la tela que tapan.
import { EXTRA, ESCUDO } from './umopose.js';

const AN = 1024, AL = 512; // umo-letras.webp (pipeline/peatones/6-umo.py)
const HOJA = { escudo: [4, 4, 504, 208], pecho: [516, 4, 432, 135], espalda: [4, 218, 460, 195], policia: [4, 420, 300, 82], bandera: [516, 146, 208, 160], parche: [732, 146, 176, 182], casco: [470, 336, 252, 95], condor: [732, 336, 160, 147] };
const MUESTRA = { goma: [944, 174], plastico: [992, 174], metal: [944, 222], claro: [992, 222] };
// [letrero, hacia dónde mira, desde y hasta a lo ancho (derecha de quien lo lee), desde y hasta a lo alto, qué tan afuera está], en el modelo de alto 1 centrado
const LUGAR = [
  ['pecho', 'f', -0.0688, 0.0678, 0.2228, 0.2632, 0], ['espalda', 'a', -0.0762, 0.0768, 0.2197, 0.2803, 0], ['policia', 'a', -0.0486, 0.0442, 0.1926, 0.2184, 0],
  ['bandera', 'd', -0.0448, 0.0048, 0.2442, 0.2787, 0.12], ['parche', 'i', -0.0021, 0.0427, 0.2419, 0.2828, 0.12], ['casco', 'a', -0.0281, 0.0228, 0.4187, 0.4372, 0],
  ['condor', 'd', -0.0360, -0.0078, 0.3996, 0.4235, 0], ['condor', 'i', 0.0078, 0.0360, 0.3996, 0.4235, 0],
];
// hacia dónde mira cada lado: [eje, signo] de afuera y de la derecha de quien lo lee
const EJE = { f: [[0, 1], [2, -1]], a: [[0, -1], [2, 1]], d: [[2, 1], [0, 1]], i: [[2, -1], [0, -1]] };
const H = 1.86;

class Pieza {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.hu = []; this.pe = []; this.col = []; this.idx = []; this.m = MUESTRA.goma; this.j = 0; }
  v(p, n, uv = null, piel = null, c = null) {
    const l = Math.hypot(n[0], n[1], n[2]) || 1; this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    this.uv.push((uv || this.m)[0] / AN, (uv || this.m)[1] / AL); if (c) this.col.push(...c);
    const b = piel || [[this.j, 1]]; for (let i = 0; i < 4; i++) { this.hu.push(b[i] ? b[i][0] : 0); this.pe.push(b[i] ? Math.round(b[i][1] * 255) : 0); }
    return this.pos.length / 3 - 1;
  }
  // el triángulo, con su cara hacia donde miran sus puntos
  t(a, b, c) {
    const p = this.pos, u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]), w = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]), n = [0, 1, 2].map((k) => this.nor[a * 3 + k] + this.nor[b * 3 + k] + this.nor[c * 3 + k]);
    const d = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2]; if (d >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }
  // un tubo que sigue una fila de puntos; perfil: [lugar, radio]… con las direcciones a lo ancho U y V
  torno(o, eje, perfil, lados) {
    const E = eje.map((v) => v), U = Math.abs(E[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0], V = [E[1] * U[2] - E[2] * U[1], E[2] * U[0] - E[0] * U[2], E[0] * U[1] - E[1] * U[0]]; let antes = null;
    perfil.forEach(([s, r], i) => {
      const A = perfil[Math.max(0, i - 1)], B = perfil[Math.min(perfil.length - 1, i + 1)], ds = B[0] - A[0], dr = B[1] - A[1], fila = [];
      for (let k = 0; k <= lados; k++) { const a = (k / lados) * 2 * Math.PI, c = Math.cos(a), z = Math.sin(a), rad = [0, 1, 2].map((e) => U[e] * c + V[e] * z); fila.push(this.v([0, 1, 2].map((e) => o[e] + E[e] * s + rad[e] * r), [0, 1, 2].map((e) => rad[e] * ds - E[e] * dr))); }
      if (antes) for (let k = 0; k < lados; k++) this.q(antes[k], antes[k + 1], fila[k + 1], fila[k]); antes = fila;
    });
  }
  // un tubo por una lista de puntos en un plano x-y (z fijo)
  cano(pts, z, r, lados) {
    let antes = null; pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], fila = [];
      for (let k = 0; k <= lados; k++) { const w = (k / lados) * 2 * Math.PI, d = [n[0] * Math.cos(w), n[1] * Math.cos(w), Math.sin(w)]; fila.push(this.v([p[0] + d[0] * r, p[1] + d[1] * r, z + d[2] * r], d)); }
      if (antes) for (let k = 0; k < lados; k++) this.q(antes[k], antes[k + 1], fila[k + 1], fila[k]); antes = fila;
    });
  }
  sale() { return { pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), uv: new Float32Array(this.uv), hu: new Uint8Array(this.hu), pe: new Uint8Array(this.pe), ...(this.col.length ? { col: new Float32Array(this.col) } : {}), idx: new Uint16Array(this.idx) }; }
}

// ---------- los letreros: los triángulos de la tela, recortados con el rectángulo de cada uno ----------
function letreros(P, c) {
  const { pos, nor, hu, pe, idx } = c, punto = (i) => ({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [nor[i * 4], nor[i * 4 + 1], nor[i * 4 + 2]], w: [0, 1, 2, 3].filter((t) => pe[i * 4 + t]).map((t) => [hu[i * 4 + t], pe[i * 4 + t] / 255]) });
  const medio = (a, b, t) => { const m = (x, y) => x.map((v, k) => v + (y[k] - v) * t), w = new Map(); for (const [j, v] of a.w) w.set(j, v * (1 - t)); for (const [j, v] of b.w) w.set(j, (w.get(j) || 0) + v * t); return { p: m(a.p, b.p), n: m(a.n, b.n), w: [...w] }; };
  const corta = (pol, f) => { const o = []; for (let i = 0; i < pol.length; i++) { const a = pol[i], b = pol[(i + 1) % pol.length], fa = f(a.p), fb = f(b.p); if (fa >= 0) o.push(a); if (fa >= 0 !== fb >= 0) o.push(medio(a, b, fa / (fa - fb))); } return o; };
  for (const [que, lado, r0, r1, y0, y1, fuera] of LUGAR) {
    const [[e, se], [d, sd]] = EJE[lado], [hx, hy, hw, hh] = HOJA[que], R0 = r0 * H, R1 = r1 * H, Y0 = (y0 + 0.5) * H, Y1 = (y1 + 0.5) * H, tris = [];
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]]; if (v.every((i) => pos[i * 3 + 1] < Y0) || v.every((i) => pos[i * 3 + 1] > Y1) || v.every((i) => pos[i * 3 + d] * sd < R0) || v.every((i) => pos[i * 3 + d] * sd > R1)) continue;
      if (v.some((i) => pos[i * 3 + e] * se < fuera * H)) continue;
      const [A, B, C] = v.map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), u = B.map((x, k) => x - A[k]), w = C.map((x, k) => x - A[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (n[e] * se < 0.25 * Math.hypot(...n)) continue; // de canto o por dentro
      let pol = v.map(punto); for (const f of [(p) => p[d] * sd - R0, (p) => R1 - p[d] * sd, (p) => p[1] - Y0, (p) => Y1 - p[1]]) pol = pol.length ? corta(pol, f) : pol;
      if (pol.length > 2) tris.push(pol);
    }
    for (const pol of tris) {
      const k = pol.map(({ p, n, w }) => {
        const l = Math.hypot(...n) || 1, W = w.sort((a, b) => b[1] - a[1]).slice(0, 4), S = W.reduce((s, x) => s + x[1], 0);
        const u = [hx + 0.5 + ((p[d] * sd - R0) / (R1 - R0)) * (hw - 1), hy + 0.5 + ((Y1 - p[1]) / (Y1 - Y0)) * (hh - 1)];
        return P.v(p.map((x, q) => x + (n[q] / l) * 0.0025), n, u, W.map(([j, x]) => [j, x / S]));
      });
      for (let i = 1; i + 1 < k.length; i++) P.t(k[0], k[i], k[i + 1]);
    }
  }
}

// ---------- el tolete ----------
function tolete(P, cerca) {
  P.j = EXTRA.tolete; P.m = MUESTRA.goma; const n = cerca ? 8 : 4, L = 0.424;
  const nudos = (a, b, r, k) => { const o = []; for (let i = 0; i < k; i++) { const x = a + ((b - a) * i) / k, y = a + ((b - a) * (i + 0.72)) / k; o.push([x, r + 0.0018], [y, r + 0.0018], [y + (b - a) * 0.02, r - 0.0012]); } return o; };
  P.torno([0, 0, 0], [0, -1, 0], cerca ? [[-0.063, 0.001], [-0.060, 0.013], [-0.052, 0.0185], [-0.042, 0.0185], [-0.036, 0.0145], ...nudos(-0.034, 0.056, 0.0150, 6), [0.058, 0.0175], [0.066, 0.0175], [0.068, 0.0145], [L - 0.012, 0.0142], [L - 0.003, 0.010], [L, 0.001]] : [[-0.06, 0.001], [-0.055, 0.018], [0.06, 0.017], [L, 0.0145], [L, 0.001]], n);
  P.torno([0, -0.080, 0], [0, 0, -1], cerca ? [[0, 0.0135], [0.014, 0.0135], ...nudos(0.016, 0.066, 0.0135, 3), [0.068, 0.013], [0.072, 0.0185], [0.082, 0.0185], [0.089, 0.012], [0.091, 0.001]] : [[0, 0.013], [0.088, 0.016], [0.09, 0.001]], n);
}

// ---------- el escudo ----------
const { an, al, curva } = ESCUDO, X = (z) => Math.sqrt(curva * curva - z * z) - curva, NX = (z) => [Math.sqrt(1 - (z / curva) ** 2), 0, z / curva];
const FRANJA = [-0.126, 0.1405], PERNOS = { z: 0.169, y: [0.166, -0.149] };
function escudo(P, cerca) {
  P.j = EXTRA.escudo; const n = cerca ? 10 : 4, [hx, hy, hw, hh] = HOJA.escudo, [y0, y1] = FRANJA, W = an / 2 - 0.001;
  for (const cara of [1, -1]) { // por delante el letrero; por detrás, la placa oscura
    let antes = null; P.m = MUESTRA.goma;
    for (let i = 0; i <= n; i++) {
      const z = W - (2 * W * i) / n, x = X(z) + (cara > 0 ? 0.004 : -0.007), nn = NX(z).map((v) => v * cara), u = hx + 0.5 + (hw - 1) * (i / n);
      const a = P.v([x, y1, z], nn, cara > 0 ? [u, hy + 0.5] : null), b = P.v([x, y0, z], nn, cara > 0 ? [u, hy + hh - 0.5] : null); if (antes) P.q(antes[0], a, b, antes[1]); antes = [a, b];
    }
  }
  if (!cerca) return;
  for (const z of [-PERNOS.z, PERNOS.z]) {
    const x = X(z), nx = NX(z); P.m = MUESTRA.plastico;
    for (const y of PERNOS.y) {
      P.torno([x, y, z], nx, [[0.001, 0.027], [0.007, 0.027], [0.010, 0.023], [0.010, 0.012], [0.015, 0.011], [0.015, 0.0005]], 10);
      P.torno([x, y, z], nx.map((v) => -v), [[0.001, 0.024], [0.010, 0.022], [0.010, 0.0005]], 8);
    }
    const [a, b] = PERNOS.y, s = 0.072; P.m = MUESTRA.goma; // el mango: un tubo que sale de un perno, baja y vuelve al otro
    P.cano([[x - 0.006, a], [x - s * 0.6, a - 0.006], [x - s * 0.93, a - 0.022], [x - s, a - 0.05], [x - s, 0.05], [x - s, -0.05], [x - s, b + 0.05], [x - s * 0.93, b + 0.022], [x - s * 0.6, b + 0.006], [x - 0.006, b]], z, 0.0125, 8);
  }
  P.m = MUESTRA.plastico; // la correa del brazo, acolchada, de mango a mango
  { let antes = null; for (let i = 0; i <= 8; i++) { const z = 0.150 - 0.0375 * i, x = X(z) - 0.012 - 0.030 * Math.sin((i / 8) * Math.PI), a = P.v([x, 0.052, z], [-1, 0, 0]), b = P.v([x, -0.052, z], [-1, 0, 0]), c = P.v([x + 0.006, 0.052, z], [1, 0, 0]), d = P.v([x + 0.006, -0.052, z], [1, 0, 0]); if (antes) { P.q(antes[0], a, b, antes[1]); P.q(antes[2], c, d, antes[3]); } antes = [a, b, c, d]; } }
}
// lo transparente: color y qué tanto se ve en cada punto
function vidrioEscudo(P) {
  P.j = EXTRA.escudo; const w = an / 2, h = al / 2, r = 0.085, B = 0.007;
  const zs = [...new Set([-1, -0.985, -0.94, -0.86, -0.72, -0.5, -0.32, -0.12, 0.12, 0.32, 0.5, 0.72, 0.86, 0.94, 0.985, 1].map((v) => v * w))];
  const alto = (z, q = 0) => { const d = Math.abs(z) - (w - r); return h - q - (d > 0 ? r - Math.sqrt(Math.max(0, r * r - d * d)) : 0); };
  // reflejos: dos franjas verticales más claras, como en la lámina
  const brillo = (z) => { const k = z / w; return 0.14 + 0.17 * Math.exp(-(((k - 0.62) / 0.16) ** 2)) + 0.10 * Math.exp(-(((k + 0.55) / 0.12) ** 2)); };
  let antes = null;
  for (const z of zs) { const x = X(z), n = NX(z), a = alto(z), c = brillo(z), f = [P.v([x, a, z], n, null, null, [0.86, 0.92, 0.96, c + 0.05]), P.v([x, 0.1405, z], n, null, null, [0.86, 0.92, 0.96, c]), P.v([x, -0.126, z], n, null, null, [0.86, 0.92, 0.96, c * 0.8]), P.v([x, -a, z], n, null, null, [0.86, 0.92, 0.96, c * 0.9])]; if (antes) { P.q(antes[0], f[0], f[1], antes[1]); P.q(antes[2], f[2], f[3], antes[3]); } antes = f; }
  // el canto, más marcado
  const borde = []; for (const s of [1, -1]) { const L = s > 0 ? zs : [...zs].reverse(); for (const z of L) borde.push([z, s * alto(z)]); }
  let e = null; const canto = (z, y) => { const dz = Math.abs(z) > w - r ? Math.sign(z) : 0, dy = Math.abs(y) > h - r ? Math.sign(y) : 0, x = X(z), n = NX(z); return [P.v([x + 0.002, y, z], n, null, null, [0.80, 0.86, 0.9, 0.62]), P.v([X(z - dz * B) + 0.002, y - dy * B, z - dz * B], n, null, null, [0.80, 0.86, 0.9, 0.30])]; };
  for (const [z, y] of [...borde, borde[0]]) { const f = canto(z, y); if (e) P.q(e[0], f[0], f[1], e[1]); e = f; }
}

// ---------- el visor: una lámina curva que cuelga de un arco, de perno a perno ----------
const ARCO = { a: 0.170, z: 0.139, e: 0.09, d: -1.33, l: 0.150 }; // hasta dónde sale, medio ancho, inclinación del arco y de la caída (rad), y largo
const arco = (f) => { const c = Math.max(0, Math.cos(f)) ** 0.88, s = Math.sign(f) * Math.abs(Math.sin(f)) ** 0.92, r = ARCO.a * c; return [r * Math.cos(ARCO.e), r * Math.sin(ARCO.e), ARCO.z * s]; };
const cae = [Math.cos(ARCO.d), Math.sin(ARCO.d), 0];
const fueraArco = (f) => { const n = [Math.cos(f) * ARCO.z, 0, Math.sin(f) * ARCO.a]; return [n[0] * Math.sin(-ARCO.d), n[0] * Math.cos(ARCO.d), n[2]]; }; // a escuadra de la caída
function visor(P, cerca) {
  P.j = EXTRA.visor; P.m = MUESTRA.goma; const n = cerca ? 16 : 6; let antes = null;
  for (let i = 0; i <= n; i++) { // la banda negra de arriba
    const f = -Math.PI / 2 + (Math.PI * i) / n, p = arco(f), N = fueraArco(f), l = Math.hypot(...N), u = N.map((v) => v / l), en = (k, o) => p.map((v, q) => v + cae[q] * k + u[q] * o);
    const a = P.v(en(-0.009, 0.004), N), b = P.v(en(0.009, 0.004), N), c = P.v(en(-0.009, -0.003), u.map((v) => -v)), d = P.v(en(0.009, -0.003), u.map((v) => -v)), g = P.v(en(-0.009, 0.004), cae.map((v) => -v)), h = P.v(en(-0.009, -0.003), cae.map((v) => -v));
    if (antes) { P.q(antes[0], a, b, antes[1]); P.q(antes[2], c, d, antes[3]); if (cerca) P.q(antes[4], g, h, antes[5]); } antes = [a, b, c, d, g, h];
  }
  if (!cerca) return;
  for (const s of [-1, 1]) { P.m = MUESTRA.plastico; P.torno([0, 0, s * 0.126], [0, 0, s], [[0, 0.022], [0.014, 0.022], [0.018, 0.019], [0.018, 0.010], [0.023, 0.009], [0.023, 0.0005]], 12); }
}
function vidrioVisor(P) {
  P.j = EXTRA.visor; const n = 14; let antes = null;
  for (let i = 0; i <= n; i++) {
    const f = (-Math.PI / 2 + (Math.PI * i) / n) * 0.93, p = arco(f), N = fueraArco(f), L = ARCO.l * (0.72 + 0.28 * Math.cos(f)), fila = [];
    const br = 0.12 + 0.16 * Math.exp(-(((f - 0.75) / 0.22) ** 2)) + 0.10 * Math.exp(-(((f + 0.9) / 0.2) ** 2));
    for (const [k, c] of [[0.006, br + 0.06], [L * 0.5, br], [L - 0.008, br], [L - 0.007, 0.4], [L, 0.6]]) fila.push(P.v(p.map((v, q) => v + cae[q] * k), N, null, null, [0.88, 0.93, 0.97, c]));
    if (antes) for (let k = 0; k < 4; k++) P.q(antes[k], fila[k], fila[k + 1], antes[k + 1]); antes = fila;
  }
}

// c: la tela del modelo: { pos, nor (4 por punto), hu, pe, idx: los triángulos de cerca }
export function equipo(c) {
  const cerca = new Pieza(), lejos = new Pieza(), vidrio = new Pieza();
  letreros(cerca, c); for (const [p, k] of [[cerca, true], [lejos, false]]) { tolete(p, k); escudo(p, k); visor(p, k); }
  vidrioVisor(vidrio); vidrioEscudo(vidrio);
  return { cerca: cerca.sale(), lejos: lejos.sale(), vidrio: vidrio.sale() };
}
