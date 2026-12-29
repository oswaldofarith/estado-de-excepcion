// La mano con dedos de los gestos (poses.js), sin three ni DOM para poder probarla en Node. Los modelos traen los dedos pegados,
// así que, mientras dura un gesto, su mano se cambia por esta, que sabe abrirse, curvarse, rascar, pellizcar… Se arma aquí
// mismo al cargar: la palma y cinco dedos de anillos, posados en cada forma; todas las formas tienen los mismos vértices, y pasar
// de una a otra es mezclarlos.
// Reposo de la mano derecha: la muñeca en el origen, los dedos hacia −y, la palma hacia −z y el pulgar hacia +x (como cuelga el
// brazo). La izquierda es la misma en espejo (z al revés). Mide 1 de la muñeca a la punta del dedo medio, recta.
const G = Math.PI / 180, LARGO = 0.184;
const DED = [ // dónde nace (x, y), largo, grueso en la raíz y en la punta: índice, medio, anular, meñique
  [0.0300, -0.088, 0.074, 0.0118, 0.0094], [0.0098, -0.0945, 0.0885, 0.0120, 0.0096], [-0.0105, -0.090, 0.081, 0.0115, 0.0091], [-0.0292, -0.080, 0.064, 0.0103, 0.0081],
];
const FAL = [0.47, 0.29, 0.24]; // cuánto toca a cada falange
const NS = 8, NP = 14;
// cada forma: por dedo [doblez en la raíz, en medio, en la punta, cuánto se separa]; pulgar: hacia dónde va cada uno de sus tres
// tramos; uña: hacia dónde mira
const P_REL = { t: [[0.62, -0.70, -0.36], [0.30, -0.92, -0.24], [0.10, -0.98, -0.18]], u: [0.75, 0.2, 0.62] };
const P_LADO = { t: [[0.55, -0.80, -0.22], [0.22, -0.97, -0.08], [0.06, -1, -0.02]], u: [0.7, 0.15, 0.7] };
const P_ABRE = { t: [[0.80, -0.58, -0.16], [0.82, -0.57, -0.05], [0.72, -0.69, 0.0]], u: [0.35, 0.45, 0.82] };
const P_PINZA = { t: [[0.55, -0.68, -0.48], [0.22, -0.80, -0.56], [0.10, -0.86, -0.50]], u: [0.6, 0.35, -0.7] };
const P_ATRAS = { t: [[0.86, -0.42, -0.28], [0.95, -0.20, -0.22], [0.96, -0.10, -0.24]], u: [0.1, 0.8, 0.6] };
const P_PUNO = { t: [[0.55, -0.70, -0.46], [0.10, -0.62, -0.78], [-0.45, -0.45, -0.77]], u: [0.7, 0.4, -0.6] };
const P_BRAZO = { t: [[0.80, -0.50, -0.34], [0.55, -0.62, -0.56], [0.34, -0.66, -0.67]], u: [0.5, 0.4, 0.75] };
const P_CEL = { t: [[0.72, -0.60, -0.36], [0.40, -0.80, -0.45], [-0.12, -0.96, -0.24]], u: [0.45, 0.1, -0.88] };
const P_CEL2 = { t: [[0.72, -0.60, -0.38], [0.16, -0.82, -0.55], [-0.62, -0.76, -0.18]], u: [0.45, 0.1, -0.88] };
const P_CE = { t: [[0.62, -0.42, -0.66], [0.40, -0.52, -0.76], [0.16, -0.70, -0.70]], u: [0.75, 0.3, 0.55] };
export const FORMAS = {
  suelta: { d: [[16, 20, 12, 1], [20, 24, 14, 0], [24, 28, 16, -1], [28, 30, 18, -2]], p: P_REL },
  abierta: { d: [[0, 4, 3, 9], [-2, 4, 3, 2], [0, 5, 4, -6], [2, 6, 4, -15]], p: P_ABRE },
  plana: { d: [[5, 6, 4, -1.5], [4, 6, 4, 0], [5, 7, 4, 1], [7, 8, 5, 2]], p: P_LADO },
  curva: { d: [[26, 22, 12, -1.2], [28, 24, 12, 0], [30, 25, 12, 0.8], [32, 26, 14, 2]], p: P_LADO },
  garra: { d: [[24, 46, 34, 5], [26, 48, 36, 1], [28, 50, 36, -4], [30, 52, 38, -9]], p: P_REL },
  cadera: { d: [[20, 26, 16, 3], [24, 30, 18, 0], [28, 32, 18, -3], [30, 34, 20, -7]], p: P_ATRAS },
  pinza: { d: [[48, 46, 24, 0], [56, 52, 30, 0], [64, 58, 34, 0], [68, 60, 36, 0]], p: P_PINZA },
  agarra: { d: [[62, 78, 42, 0], [66, 80, 44, 0], [70, 82, 44, 0], [74, 84, 46, 0]], p: P_PUNO }, // la solapa, entre los dedos y el pulgar
  menton: { d: [[30, 34, 22, 0], [34, 38, 24, 0], [40, 44, 28, 0], [46, 50, 32, 0]], p: P_CE }, // la barba, entre el pulgar y los dedos
  brazo: { d: [[14, 26, 16, 4], [16, 28, 16, 0.5], [18, 30, 18, -3], [20, 32, 20, -7]], p: P_BRAZO }, // apoyada en el otro brazo
  celular: { d: [[10, 40, 34, 2], [12, 46, 40, 0], [14, 50, 44, -2], [18, 54, 46, -5]], p: P_CEL, trae: 'celular' },
  celular2: { d: [[10, 40, 34, 2], [12, 46, 40, 0], [14, 50, 44, -2], [18, 54, 46, -5]], p: P_CEL2, trae: 'celular' }, // el pulgar, al otro lado de la pantalla
  reloj: { d: [[26, 22, 12, -1.2], [28, 24, 12, 0], [30, 25, 12, 0.8], [32, 26, 14, 2]], p: P_LADO, trae: 'reloj' },
};
// lo que trae la mano en algunas formas (en las demás queda escondido dentro de ella): tonos 3 en adelante, manos.js les da color
// el celular: la espalda en la palma y en los dedos, la pantalla hacia afuera; at: su centro y cuánto se inclina hacia el pulgar
const CEL = { x: 0.004, y: -0.098, z: -0.0265, an: 38 * G, a: 0.0355, b: 0.074, c: 0.0042 };
function celular(out, idx, si) {
  const { x, y, z, an, a, b, c } = CEL, k = si ? 1 : 0, X = [Math.cos(an), Math.sin(an)], Y = [Math.sin(an), -Math.cos(an)];
  const p = (u, v, w) => (k ? [x + X[0] * u + Y[0] * v, y + X[1] * u + Y[1] * v, z - w] : [0, -0.05, 0]);
  const cara = (P, t) => { const n = out.pos.length / 3; for (const q of P) { out.pos.push(...p(...q)); out.tono.push(t); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const e = 0.010, O = [[-a, -b + e], [-a + e, -b], [a - e, -b], [a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e]]; // el contorno, con las esquinas cortadas
  for (const w of [-c, c]) { const n = out.pos.length / 3; for (const [u, v] of O) { out.pos.push(...p(u, v, w)); out.tono.push(3); } for (let i = 1; i < 7; i++) idx.push(n, n + i, n + i + 1); }
  O.forEach(([u, v], i) => { const [u1, v1] = O[(i + 1) % 8]; cara([[u, v, -c], [u1, v1, -c], [u1, v1, c], [u, v, c]], 3); });
  const f = 0.0035, r = (u0, v0, u1, v1, w, t) => cara([[u0, v0, w], [u1, v0, w], [u1, v1, w], [u0, v1, w]], t);
  r(-a + f, -b + f * 1.6, a - f, b - f * 1.6, c + 0.0004, 4); r(-a + f, b - 0.021, a - f, b - f * 1.6, c + 0.0008, 5); // la pantalla y su barra de arriba
  for (const [v, i] of [[0.036, 0], [0.012, 1], [-0.012, 0], [-0.036, 1]]) r(i ? -0.006 : -a + 0.008, v - 0.008, i ? a - 0.008 : 0.008, v + 0.008, c + 0.0008, i ? 5 : 6);
}
// el reloj de quien no trae uno: correa oscura en la muñeca y la esfera en el dorso
function pulsera(out, idx, si) {
  const N = 14, k = si ? 1 : 0.6, y0 = 0.009, a = 0.0262, b = 0.0178, n0 = out.pos.length / 3;
  for (const [y, r] of [[-0.0085, 0.0005], [-0.0085, 0.0032], [0.0085, 0.0032], [0.0085, 0.0005]]) for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, f = (v) => Math.sign(v) * Math.abs(v) ** 0.8; out.pos.push(f(Math.cos(t)) * (a + r) * k, y0 + y * k, f(Math.sin(t)) * (b + r) * k); out.tono.push(7); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const p = n0 + j * N + i, q = n0 + j * N + (i + 1) % N; idx.push(p, p + N, q, q, p + N, q + N); }
  const R = 0.0165, K = 14, z0 = b * k, z1 = si ? b + 0.0088 : z0 * 0.9, an = (r, z, t) => { const n = out.pos.length / 3; for (let i = 0; i < K; i++) { const w = (i / K) * Math.PI * 2; out.pos.push(Math.cos(w) * r * k, y0 + Math.sin(w) * r * k, z); out.tono.push(t); } return n; };
  const p0 = an(R, z0 - 0.002, 8), p1 = an(R, z1, 8); for (let i = 0; i < K; i++) { const j = (i + 1) % K; idx.push(p0 + i, p0 + j, p1 + i, p0 + j, p1 + j, p1 + i); }
  for (const [r, z, t] of [[R, 0, 8], [R * 0.8, 0.0005, 9]]) { const n = an(r, z1 + z, t); for (let i = 1; i < K - 1; i++) idx.push(n, n + i, n + i + 1); }
  for (const [w, l] of [[2.7, 0.55], [0.5, 0.72]]) { const n = out.pos.length / 3, c = Math.cos(w), q = Math.sin(w), g = 0.0009; for (const [u, v] of [[0, -g], [R * l, -g], [R * l, g], [0, g]]) { out.pos.push((c * u - q * v) * k, y0 + (q * u + c * v) * k, z1 + 0.001); out.tono.push(6); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
}
export const NOMBRES = Object.keys(FORMAS);
export const F = Object.fromEntries(NOMBRES.map((k, i) => [k, i]));

const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const uni = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const mas = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const entre = (a, b) => uni(mas(a, b));

// un dedo: articulaciones, y hacia dónde va y hacia dónde mira la uña de cada tramo → sus anillos
function dedo(out, ini, dirs, unas, largos, r0, r1, dentro, tronco) {
  const P = [ini]; for (let k = 0; k < 3; k++) P.push(mas(P[k], dirs[k], largos[k]));
  const tot = largos[0] + largos[1] + largos[2]; let hecho = 0;
  const anillo = (c, d, u, r, sombra, una) => {
    const lado = uni(cruz(d, u)), n = uni(cruz(lado, d));
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2, s = Math.sin(a), k = Math.cos(a), yema = k < 0 ? 0.94 : una ? 0.80 : 0.92;
      out.pos.push(...mas(mas(c, lado, s * r), n, k * r * yema)); out.tono.push(una && k > 0.6 ? 2 : sombra);
    }
  };
  const R = (t) => r0 + (r1 - r0) * t;
  // la raíz sale de la palma por donde va la palma; el nudillo queda a medio camino
  const d0 = tronco || dirs[0], u0 = tronco ? [0, 0, 1] : unas[0];
  anillo(mas(ini, d0, -dentro), d0, u0, r0 * 0.8, 0.92);
  anillo(P[0], tronco ? entre(d0, dirs[0]) : dirs[0], tronco ? entre(u0, unas[0]) : unas[0], r0 * 1.02, 0.92);
  for (let k = 0; k < 3; k++) {
    const m = hecho + largos[k] / 2;
    if (k < 2) {
      anillo(mas(P[k], dirs[k], largos[k] * 0.5), dirs[k], unas[k], R(m / tot) * 0.965, 1);
      const cos = dirs[k][0] * dirs[k + 1][0] + dirs[k][1] * dirs[k + 1][1] + dirs[k][2] * dirs[k + 1][2]; // el nudillo no se aplasta al doblarse
      anillo(P[k + 1], entre(dirs[k], dirs[k + 1]), entre(unas[k], unas[k + 1]), R((hecho + largos[k]) / tot) * (1.03 + 0.10 * Math.max(0, 1 - cos)), 0.96);
    } else {
      anillo(mas(P[k], dirs[k], largos[k] * 0.46), dirs[k], unas[k], r1 * 1.0, 1, true);
      anillo(mas(P[k], dirs[k], largos[k] * 0.84), dirs[k], unas[k], r1 * 0.78, 1, true);
    }
    hecho += largos[k];
  }
  out.pos.push(...mas(P[2], dirs[2], largos[2])); out.tono.push(1);
}
const ANILLOS = 8;
function tubo(idx, base, na, ns) { // caras de un tubo de na anillos que termina en punta
  for (let a = 0; a + 1 < na; a++) for (let i = 0; i < ns; i++) { const p = base + a * ns + i, q = base + a * ns + (i + 1) % ns; idx.push(p, q, p + ns, q, q + ns, p + ns); }
  const fin = base + na * ns; for (let i = 0; i < ns; i++) idx.push(fin - ns + i, fin - ns + (i + 1) % ns, fin);
}
// la palma: [y, medio ancho hacia el pulgar, medio ancho hacia el meñique, medio grueso, corrida hacia la palma]
const PALMA = [[0.0225, 0.006, 0.006, 0.0045, 0], [0.0155, 0.0195, 0.0195, 0.0135, 0], [0.0, 0.0262, 0.0262, 0.0178, 0], [-0.022, 0.0325, 0.0310, 0.0178, -0.001], [-0.048, 0.0390, 0.0375, 0.0172, -0.001], [-0.074, 0.0412, 0.0400, 0.0158, 0], [-0.092, 0.0395, 0.0370, 0.0132, 0], [-0.102, 0.029, 0.027, 0.007, 0]];

function forma({ d, p, trae }) {
  const out = { pos: [], tono: [] };
  for (const [y, xa, xb, g, cz] of PALMA) for (let i = 0; i < NP; i++) {
    const a = (i / NP) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    const x = f(c, 0.8) * (c > 0 ? xa : xb); // el lado del meñique baja menos
    out.pos.push(x, y + (x < 0 && y < -0.07 ? -x * 0.28 : 0), f(s, 0.8) * g + cz); out.tono.push(1);
  }
  out.pos.push(0.002, -0.103, 0); out.tono.push(1);
  DED.forEach(([x, y, l, r0, r1], k) => {
    const [m, i, t, sep] = d[k], ds = [], us = [], sp = sep * G; let a = 0;
    for (const f of [m, i, t]) { a += f * G; const c = Math.cos(a); ds.push(uni([Math.sin(sp) * c, -Math.cos(sp) * c, -Math.sin(a)])); us.push([-Math.sin(sp) * Math.sin(a), Math.cos(sp) * Math.sin(a), Math.cos(a)].map((v, j) => (j === 2 ? v : -v))); }
    dedo(out, [x, y, 0.0015 * (k === 1 || k === 2 ? 1 : 0)], ds, us, FAL.map((v) => v * l), r0, r1, 0.022, [0, -1, 0]);
  });
  const td = p.t.map(uni);
  dedo(out, [0.0185, -0.018, -0.004], td, [p.u, p.u, p.u], [0.040, 0.032, 0.0265], 0.0165, 0.0112, 0.012);
  out.mano = out.pos.length / 3; out.idx = []; celular(out, out.idx, trae === 'celular'); pulsera(out, out.idx, trae === 'reloj');
  return out;
}

let hecha = null;
// { nv, idx, tono (Float32: 2 es uña), formas: [{ pos, nor }] }, de largo 1
export function manos() {
  if (hecha) return hecha;
  const idx = []; tubo(idx, 0, PALMA.length, NP); let base = PALMA.length * NP + 1;
  for (let k = 0; k < 5; k++) { tubo(idx, base, ANILLOS, NS); base += ANILLOS * NS + 1; }
  const formas = [], solo = idx.length; let tono = null;
  for (const k of NOMBRES) {
    const o = forma(FORMAS[k]), pos = Float32Array.from(o.pos, (v) => v / LARGO), nor = new Float32Array(pos.length); tono = o.tono; if (idx.length === solo) idx.push(...o.idx);
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], v = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]], n = cruz(u, v);
      for (const q of [a, b, c]) for (let t = 0; t < 3; t++) nor[q + t] += n[t];
    }
    for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
    formas.push({ pos, nor });
  }
  // hasta dónde sobresale el lado de la palma (sin el pulgar) a cada décimo del largo: con eso cada gesto apoya la mano y no la mete
  const fondo = formas.map(({ pos }) => { const f = new Float32Array(12).fill(-1); for (let i = 0; i < base - (ANILLOS * NS + 1); i++) { const u = Math.max(0, -pos[i * 3 + 1] * 10), a = Math.round(u); if (a < 12) f[a] = Math.max(f[a], -pos[i * 3 + 2]); } for (let a = 1; a < 12; a++) if (f[a] < 0) f[a] = f[a - 1]; return f; });
  hecha = { fondo, nv: tono.length, solo, // solo: los índices de la mano sin lo que trae
     idx: Uint16Array.from(idx), tono: Float32Array.from(tono), formas };
  return hecha;
}
