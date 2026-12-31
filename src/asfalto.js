// Detalles del asfalto (arte propio): parches de otro tono, grietas selladas y abiertas, zanjas de tubería vueltas a
// tapar, tapas de alcantarilla en fila, sumideros, baches, cuneta con mugre, aceite, frenazos y huellas del carril.
//
// Este archivo solo decide QUÉ va y DÓNDE, y arma la malla; no depende de three.js para poder probarlo con Node
// (pipeline/prueba-asfalto.mjs). El material está en asfaltomat.js y las marcas que dejan los carros, en skid.js.
//
// Todo se ubica en coordenadas de la calle: d = metros a lo largo (en el sentido en que está dibujada) y o = metros a lo
// ancho (positivo: a la derecha de quien va en ese sentido). Así una grieta dobla con la curva, y en los cerros cada
// pieza se corta por las mismas líneas de la malla de la calzada (veredas.js) y se apoya exactamente en ella.
// El azar sale de la posición: la misma calle se ve igual cada vez.
import { DRIVE, calzadaY, anchoCruce } from './veredas.js';

const LADO = 2048;
// recuadros de la lámina (pipeline/genera-asfalto.py): [x, y, ancho, alto] en píxeles; `m` = metros que mide una
// vuelta de la tira a lo largo
export const LAMINA = {
  desgaste: [0, 0, 256, 2048], sellada: [264, 0, 128, 2048], abierta: [400, 0, 192, 2048], cuneta: [600, 0, 128, 2048],
  zanja: [736, 0, 160, 2048], llanta: [904, 0, 64, 2048], junta: [976, 0, 40, 2048],
  parcheA: [1024, 0, 512, 512], parcheB: [1536, 0, 512, 512], bacheA: [1024, 512, 512, 512], bacheB: [1536, 512, 512, 512],
  cocodrilo: [1024, 1024, 512, 512], flecha: [1536, 1024, 128, 512], flechaDer: [1664, 1024, 192, 512],
  gravilla: [1856, 1024, 192, 192], valvula: [1856, 1216, 96, 96],
  tapaA: [1024, 1536, 256, 256], tapaB: [1280, 1536, 256, 256], tapaC: [1536, 1536, 256, 256], tapaD: [1792, 1536, 256, 256],
  sumidero: [1024, 1792, 256, 256], aceiteA: [1280, 1792, 256, 256], aceiteB: [1536, 1792, 256, 256], pare: [1792, 1792, 256, 256],
};
const UV = {};
for (const k in LAMINA) {
  const [x, y, w, h] = LAMINA[k], e = h === LADO ? 0 : 1.5; // las tiras se repiten a lo largo: ahí no hay margen
  UV[k] = [(x + 1.5) / LADO, (y + e) / LADO, (x + w - 1.5) / LADO, (y + h - e) / LADO];
}
// brillo de cada cosa cuando se moja o le da la luz (asfaltomat.js): 0 asfalto, 1 hierro, 2 brea y aceite, 3 bache (se llena)
const NADA = 0, HIERRO = 1, BREA = 2, BACHE = 3;

// ---------------- dónde va la muestra ----------------
// Por ahora solo dos calles: la Avenida Quito en el centro y Bahía de Caráquez en el Batallón del Suburbio.
// ?asfalto=no lo quita (para comparar) y ?asfalto=todo lo pone en todo el mapa (para medir el caso más pesado).
const MODO = typeof location !== 'undefined' ? (/[?&]asfalto=(no|todo)\b/.exec(location.search) || [])[1] || '' : 'todo';
const MUESTRA = [
  { x0: -860, z0: -130, x1: -640, z1: 330 }, // centro
  { x0: -6120, z0: 2700, x1: -5560, z1: 3260 }, // Suburbio
];
export const asfaltoOn = MODO !== 'no';
export const enMuestra = (x, z) => MODO === 'todo' || (MODO !== 'no' && MUESTRA.some((b) => x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1));
export const cuadroEnMuestra = (x0, z0, x1, z1) => MODO === 'todo' || (MODO !== 'no' && MUESTRA.some((b) => x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1));

// ---------------- malla con transparencia por vértice ----------------
export class Calcos {
  constructor() { this.pos = []; this.col = []; this.uv = []; this.tipo = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  get empty() { return this.idx.length === 0; }
  vert(x, y, z, c, a, u, v, t, lu, lv) {
    this.pos.push(x, y, z); this.col.push(c[0], c[1], c[2], a); this.uv.push(u, v); this.tipo.push(t, lu, lv);
    return this.count - 1;
  }
}

const hash = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;
// serie de números al azar que siempre sale igual para la misma semilla
export function azar(a, b) {
  let s = (Math.floor(hash(a, b) * 2147483646) || 1);
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
const BLANCO = [1, 1, 1];
const gris = (v, calor = 0) => [v * (1 + calor), v, v * (1 - calor)];
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------- la calle como regla ----------------
// Posición y altura de cualquier (d, o) de la calzada c, con la misma malla que dibuja veredas.js
class Regla {
  constructor(c, hfn) {
    this.c = c; this.hw = c.hw; this.hfn = hfn;
    const L = c.H || c.L;
    this.L = L;
    this.cum = [0];
    for (let i = 1; i < L.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
    this.largo = this.cum[this.cum.length - 1];
    this.nq = hfn ? Math.max(1, Math.ceil((2 * c.hw) / 2.5)) : 1;
    this.y0 = calzadaY(c.r) + (hfn ? 0.03 : 0.018); // un pelo encima de la calzada y de su pintura
  }
  tramo(d) {
    const { cum } = this;
    let a = 0, b = cum.length - 2;
    while (a < b) { const m = (a + b + 1) >> 1; if (cum[m] <= d) a = m; else b = m - 1; }
    return a;
  }
  // altura del vértice (i, q) de la malla de la calzada
  alto(i, q) {
    const p = this.L[i], o = this.hw - (2 * this.hw * q) / this.nq;
    return this.hfn(p[0] + p[2] * o, p[1] + p[3] * o);
  }
  en(d, o, i = this.tramo(d)) {
    const A = this.L[i], B = this.L[i + 1], len = this.cum[i + 1] - this.cum[i] || 1, t = (d - this.cum[i]) / len;
    const x = lerp(A[0] + A[2] * o, B[0] + B[2] * o, t), z = lerp(A[1] + A[3] * o, B[1] + B[3] * o, t);
    if (!this.hfn) return [x, this.y0, z];
    const f = Math.max(0, Math.min(this.nq - 1e-6, ((this.hw - o) / (2 * this.hw)) * this.nq)), q = Math.floor(f), s = f - q;
    const h00 = this.alto(i, q), h11 = this.alto(i + 1, q + 1);
    const h = s >= t ? h00 + (h11 - this.alto(i, q + 1)) * t + (this.alto(i, q + 1) - h00) * s : h00 + (this.alto(i + 1, q) - h00) * t + (h11 - this.alto(i + 1, q)) * s;
    return [x, h + this.y0, z];
  }
  dir(d) {
    const i = this.tramo(d), A = this.L[i], B = this.L[i + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    return [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
  }
}
// cortes entre a y b por los puntos de la calle (y, si se pide, cada `cada` metros)
function cortesD(R, a, b, cada) {
  const out = [a];
  for (const c of R.cum) if (c > a + 0.02 && c < b - 0.02) out.push(c);
  out.push(b);
  if (!cada) return out;
  const o = [a];
  for (let i = 1; i < out.length; i++) { const n = Math.max(1, Math.ceil((out[i] - out[i - 1]) / cada)); for (let k = 1; k <= n; k++) o.push(out[i - 1] + ((out[i] - out[i - 1]) * k) / n); }
  return o;
}
function cortesO(R, a, b) {
  if (!R.hfn) return [a, b];
  const out = [a], m = Math.min(a, b), M = Math.max(a, b), g = [];
  for (let q = 1; q < R.nq; q++) { const o = R.hw - (2 * R.hw * q) / R.nq; if (o > m + 0.02 && o < M - 0.02) g.push(o); }
  g.sort((p, q) => (a < b ? p - q : q - p));
  return out.concat(g, b);
}

// Un rectángulo de la calle, de d0 a d1 y de o0 a o1, con el dibujo k. giro: 0..3 cuartos de vuelta. alfa: número o
// función de t (0 en d0, 1 en d1). `desvio`: corre el borde o en d1 (para lo que no va paralelo a la calle)
function sello(b, R, k, d0, d1, o0, o1, col, alfa, tipo = NADA, giro = 0, desvio = 0, cada = 0) {
  if (d0 < 0.05 || d1 > R.largo - 0.05 || d1 - d0 < 0.02) return;
  const lim = R.hw - 0.02, m = Math.max(Math.abs(o0), Math.abs(o1), Math.abs(o0 + desvio), Math.abs(o1 + desvio));
  if (m > lim + 0.02) return;
  const [u0, v0, u1, v1] = UV[k], ds = cortesD(R, d0, d1, cada), os = cortesO(R, o0, o1), base = b.count, w = os.length;
  for (let i = 0; i < ds.length; i++) {
    const t = (ds[i] - d0) / (d1 - d0), a = typeof alfa === 'function' ? alfa(t) : alfa;
    const seg = i === ds.length - 1 ? R.tramo(ds[i] - 1e-4) : R.tramo(ds[i] + 1e-4);
    for (const o of os) {
      const s = (o - o0) / (o1 - o0);
      const [x, y, z] = R.en(ds[i], o + desvio * t, seg);
      let lu = s, lv = 1 - t; // arriba del dibujo = hacia adelante
      for (let g = 0; g < giro; g++) [lu, lv] = [lv, 1 - lu];
      b.vert(x, y, z, col, a, lerp(u0, u1, lu), lerp(v0, v1, lv), tipo, lu, lv);
    }
  }
  caras(b, base, ds.length, w, o1 > o0);
}
// los triángulos parten cada pedazo por la misma diagonal que la calzada: (i, +o) → (i+1, −o)
function caras(b, base, n, w, creceO) {
  for (let i = 0; i < n - 1; i++) for (let q = 0; q < w - 1; q++) {
    const a = base + i * w + q, c = a + 1, e = a + w, f = e + 1; // a: (d, o) c: (d, o') e: (d', o) f: (d', o')
    if (creceO) b.idx.push(a, c, e, c, f, e); // c es la de +o: diagonal c → e
    else b.idx.push(a, e, f, a, f, c);
  }
}
// tira que se repite a lo largo: `vuelta` = metros por vuelta del dibujo. centro(d) corre la tira a lo ancho
function tira(b, R, k, d0, d1, o0, o1, vuelta, col, alfa, tipo = NADA, desfase = 0, punta = 1.2, centro = null) {
  d0 = Math.max(0.05, d0); d1 = Math.min(R.largo - 0.05, d1);
  if (d1 - d0 < 1) return;
  const [u0, , u1] = UV[k], p = Math.min(punta, (d1 - d0) * 0.4);
  // las puntas se desvanecen: hace falta un corte ahí
  const ds = [d0, ...cortesD(R, d0 + p, d1 - p, centro ? 6 : 0), d1], os = cortesO(R, o0, o1), base = b.count, w = os.length;
  for (let i = 0; i < ds.length; i++) {
    const d = ds[i], a = p > 0.01 && (i === 0 || i === ds.length - 1) ? 0 : alfa, seg = i === ds.length - 1 ? R.tramo(d - 1e-4) : R.tramo(d + 1e-4), c = centro ? centro(d) : 0;
    for (const o of os) {
      const [x, y, z] = R.en(d, Math.max(-R.hw + 0.02, Math.min(R.hw - 0.02, o + c)), seg), s = (o - o0) / (o1 - o0);
      b.vert(x, y, z, col, a, lerp(u0, u1, s), d / vuelta + desfase, tipo, s, 0.5);
    }
  }
  caras(b, base, ds.length, w, o1 > o0);
}

// ---------------- cuánto lleva cada calle ----------------
const CARGA = /perimetral|25 de julio|26|daule|domingo comin|portete|trinitaria|puerto maritimo|jose de la cuadra/i;
const AVENIDA = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'motorway_link']);
// daño 0..1 (grietas, baches), parches 0..1, tapas 0..1 según el barrio y la calle
export function receta(r, tier, zona) {
  const av = AVENIDA.has(r.t);
  let q = { dano: 0.35, parche: 0.45, tapas: 0.7, mugre: 0.5, uso: av ? 0.8 : 0.3, bache: 0.1 };
  if (tier === 'centro') q = { dano: 0.4, parche: 0.75, tapas: 1, mugre: 0.6, uso: av ? 0.9 : 0.5, bache: 0.06 };
  else if (tier === 'popular') q = { dano: 0.95, parche: 0.8, tapas: 0.7, mugre: 1, uso: av ? 0.8 : 0.35, bache: av ? 0.45 : 1 };
  else if (tier === 'alto') q = { dano: 0.04, parche: 0.05, tapas: 0.6, mugre: 0.08, uso: av ? 0.5 : 0.1, bache: 0 };
  else if (tier === 'medio') q = { dano: 0.22, parche: 0.3, tapas: 0.75, mugre: 0.3, uso: av ? 0.8 : 0.2, bache: 0.05 };
  if (av && r.n && CARGA.test(r.n)) { q.dano = Math.max(q.dano, 0.75); q.parche = Math.max(q.parche, 0.7); q.bache = Math.max(q.bache, 0.4); }
  if (r.t === 'service') { q.tapas *= 0.3; q.parche *= 0.5; q.uso = 0; }
  if (r.t === 'motorway' || r.t === 'trunk') { q.bache *= 0.4; q.tapas *= 0.4; }
  return q;
}
// centros de los carriles: { o, w, s } con s = sentido (1 hacia adelante, -1 de vuelta)
export function carriles(r) {
  const hw = r.w / 2, out = [];
  if (r.o || r.m) { const n = Math.max(1, Math.min(5, Math.round(r.w / 3.4))), w = r.w / n; for (let i = 0; i < n; i++) out.push({ o: -hw + (i + 0.5) * w, w, s: 1 }); return out; }
  const n = Math.max(1, Math.round(r.w / 6.8)), w = hw / n;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) out.push({ o: s * (i + 0.5) * w, w, s });
  return out;
}

// ---------------- todo junto ----------------
// ctx: { plano, cruces (streets.js), hfn, nivel(x,z) → { tier, zona }, calidad 0..2, adoquin(r) → null | (x,z)→bool,
//        libre(x,z), dentro(x,z) }
export function ponerAsfalto(b, ctx) {
  const { plano, cruces, hfn, calidad } = ctx, cuenta = {};
  const N = (k) => { cuenta[k] = (cuenta[k] || 0) + 1; };
  for (const c of plano.calles) {
    if (!c.prop || !DRIVE.has(c.r.t) || c.r.b) continue;
    const r = c.r, R = new Regla(c, hfn);
    if (R.largo < 6 || r.w < 3) continue;
    const pav = ctx.adoquin ? ctx.adoquin(r) : null, sem = [r.p[0] + c.p[0], r.p[1] + c.p[c.p.length - 1]];
    // cruces: hasta dónde llega lo que cruza, y si hay semáforo
    const nudos = [];
    {
      let d = 0;
      for (let i = 0; i < c.p.length; i += 2) {
        if (i) d += Math.hypot(c.p[i] - c.p[i - 2], c.p[i + 1] - c.p[i - 1]);
        const w = anchoCruce(plano, r, c.p[i], c.p[i + 1]);
        if (w) { const e = cruces.get(c.p[i] + ',' + c.p[i + 1]); nudos.push({ d, w: w / 2, sem: !!(e && e.sig) }); }
      }
    }
    // tramos libres entre cruces
    const libres = [];
    {
      let t = 0.1;
      const cab = nudos.map((n) => [n.d - n.w - 0.4, n.d + n.w + 0.4, n]).sort((p, q) => p[0] - q[0]);
      let ant = null;
      for (const [a, e, n] of cab) { if (a > t + 3) libres.push({ a: t, b: a, ini: ant, fin: n }); if (e > t) { t = e; ant = n; } }
      if (R.largo - 0.1 > t + 3) libres.push({ a: t, b: R.largo - 0.1, ini: ant, fin: null });
    }
    const una = !!(r.o || r.m), carr = carriles(r), y = r.w;
    for (const T of libres) {
      const md = (T.a + T.b) / 2, [mx, , mz] = R.en(md, 0);
      // por pedazos: una avenida larga puede pasar de un barrio a otro, o entrar y salir de la muestra
      const L = T.b - T.a, [ux, uz] = R.dir(md);
      const vale = (d0, d1) => { for (const d of [d0, (d0 + d1) / 2, d1]) { const [x, , z] = R.en(Math.max(0, Math.min(R.largo, d)), 0); if (!enMuestra(x, z) || (pav && pav(x, z)) || (ctx.libre && !ctx.libre(x, z))) return false; } return true; };
      if (!enMuestra(...((p) => [p[0], p[2]])(R.en(T.a + 0.5, 0))) && !enMuestra(mx, mz) && !enMuestra(...((p) => [p[0], p[2]])(R.en(T.b - 0.5, 0)))) continue;
      const rnd = azar(sem[0] * 0.37 + md * 1.71, sem[1] * 0.53 + mx * 0.19), { tier, zona } = ctx.nivel(mx, mz), Q = receta(r, tier, zona);
      const den = calidad >= 2 ? 1 : calidad === 1 ? 0.75 : 0.45; // en el teléfono, menos
      const S = (k, d0, d1, o0, o1, ...m) => { if (vale(d0, d1)) { sello(b, R, k, d0, d1, o0, o1, ...m); N(k); } };
      const Tr = (k, d0, d1, ...m) => { // la tira se recorta a lo que vale, de a 8 m
        let a = null;
        for (let d = d0; d < d1 - 0.5; d += 8) { const e = Math.min(d1, d + 8), v = vale(d, e); if (v && a === null) a = d; if (!v && a !== null) { tira(b, R, k, a, d, ...m); N(k); a = null; } }
        if (a !== null) { tira(b, R, k, a, d1, ...m); N(k); }
      };
      const hue = rnd(); // el tono de los parches de esta cuadra

      // --- 1. huellas del carril: dos franjas pulidas y el goteo de aceite al medio ---
      if (Q.uso > 0.15 && calidad > 0) for (const k of carr) Tr('desgaste', T.a, T.b, k.o - Math.min(1.75, k.w * 0.5) * k.s, k.o + Math.min(1.75, k.w * 0.5) * k.s, 24, BLANCO, (0.12 + 0.62 * Q.uso) * (0.7 + 0.5 * rnd()), BREA, rnd(), 3);

      // --- 2. zanja larga de tubería, vuelta a tapar: va por un lado, no por el medio ---
      let zanja = null;
      if (L > 22 && rnd() < Q.parche * 0.62) {
        const w = 0.8 + rnd() * 0.7, o = (rnd() < 0.5 ? -1 : 1) * (y / 2 - 0.9 - rnd() * Math.max(0.2, y / 2 - 2.4)), a = T.a + rnd() * L * 0.25, e = T.b - rnd() * L * 0.25;
        zanja = { o, w };
        Tr('zanja', a, e, o - w / 2 - 0.08, o + w / 2 + 0.08, 16, gris(rnd() < 0.62 ? 0.115 + rnd() * 0.045 : 0.33 + rnd() * 0.09, 0.012), 0.95, NADA, rnd(), 0.05);
      }
      // --- 3. parches cortados a sierra, cada uno de otro gris ---
      const np = Math.round((L / 11) * Q.parche * den * (0.6 + rnd() * 0.9) * Math.min(1.5, y / 8));
      const usados = [];
      for (let i = 0; i < np; i++) {
        const largo = 1.6 + rnd() * rnd() * 7.5, ancho = Math.min(y * 0.62, 1.3 + rnd() * 2.6), d = T.a + 0.6 + rnd() * (L - largo - 1.2), o = -y / 2 + ancho / 2 + 0.35 + rnd() * (y - ancho - 0.7);
        if (d < T.a || d + largo > T.b || usados.some((q) => d < q[1] + 0.4 && d + largo > q[0] - 0.4 && Math.abs(o - q[2]) < (ancho + q[3]) / 2 + 0.3)) continue;
        usados.push([d, d + largo, o, ancho]);
        const h = rnd(), tono = h < 0.5 ? 0.105 + rnd() * 0.05 : h < 0.8 ? 0.30 + rnd() * 0.10 : 0.20 + hue * 0.06; // nuevo (oscuro), viejo (claro) o parecido
        S(rnd() < 0.7 ? 'parcheA' : 'parcheB', d, d + largo, o - ancho / 2, o + ancho / 2, gris(tono, rnd() * 0.035), 0.93, NADA, Math.floor(rnd() * 4), (rnd() - 0.5) * 0.12);
      }
      // --- 4. grietas: la junta del medio, unas selladas con brea y otras abiertas ---
      if (y >= 6.5 && rnd() < 0.35 + Q.dano * 0.5) { const f = rnd(); Tr('junta', T.a, T.b, -0.16 + (una ? carr[0].w - y / 2 : 0), 0.16 + (una ? carr[0].w - y / 2 : 0), 14, BLANCO, 0.75, NADA, f, 0.5); }
      const ng = Math.round((L / 34) * (0.35 + Q.dano) * den * (0.5 + rnd()) * Math.max(1, y / 9));
      for (let i = 0; i < ng; i++) {
        const l = Math.min(L * 0.85, 7 + rnd() * 24), d = T.a + rnd() * (L - l), sella = rnd() < (tier === 'popular' ? 0.25 : 0.62), w = sella ? 0.72 : 1.35, o = -y / 2 + w / 2 + 0.2 + rnd() * (y - w - 0.4), p1 = rnd() * 6, am = 0.25 + rnd() * 0.5;
        Tr(sella ? 'sellada' : 'abierta', d, d + l, o - w / 2, o + w / 2, sella ? 14 : 11, BLANCO, sella ? 0.82 : 0.72 + 0.25 * Q.dano, sella ? BREA : NADA, rnd(), 0.7, (q) => Math.sin(q * 0.13 + p1) * am);
      }
      // grietas que cruzan la calle de lado a lado
      const nt = Math.round((L / 28) * Q.dano * den * (0.4 + rnd()));
      for (let i = 0; i < nt; i++) {
        const d = T.a + 1 + rnd() * (L - 3), a = -y / 2 + 0.1 + rnd() * y * 0.2, e = y / 2 - 0.1 - rnd() * y * 0.35;
        cruzada(b, R, rnd() < 0.4 ? 'sellada' : 'abierta', d, a, e, rnd, vale) && N('cruzada');
      }
      // --- 5. piel de cocodrilo y baches: donde más se rompe, junto a la cuneta y en la huella ---
      const nc = Math.round((L / 30) * Q.dano * den * (0.3 + rnd() * 1.1));
      for (let i = 0; i < nc; i++) {
        const m = 1.6 + rnd() * 2.2, l = m * (1 + rnd() * 0.8), d = T.a + rnd() * (L - l), o = (rnd() < 0.5 ? -1 : 1) * Math.max(0, y / 2 - m / 2 - 0.1 - rnd() * rnd() * y * 0.4);
        S('cocodrilo', d, d + l, o - m / 2, o + m / 2, BLANCO, 0.62 + 0.3 * rnd(), NADA, Math.floor(rnd() * 4));
      }
      const nb = Math.round((L / 26) * Q.bache * Math.max(0.6, den) * (0.45 + rnd() * 1.1));
      const baches = [];
      for (let i = 0; i < nb; i++) {
        const m = Math.min(y * 0.5, 1.9 + rnd() * rnd() * 2.8), l = m * (0.85 + rnd() * 0.6), d = T.a + 0.5 + rnd() * (L - l - 1), k = carr[Math.floor(rnd() * carr.length)], o = Math.max(-y / 2 + m / 2 + 0.05, Math.min(y / 2 - m / 2 - 0.05, k.o + (rnd() - 0.5) * k.w * 0.8));
        if (baches.some((q) => Math.abs(q[0] - d) < l + q[2] && Math.abs(q[1] - o) < m)) continue;
        baches.push([d, o, l]);
        S(rnd() < 0.5 ? 'bacheA' : 'bacheB', d, d + l, o - m / 2, o + m / 2, BLANCO, 1, BACHE, 0);
        if (rnd() < 0.5) S('gravilla', d + l * 0.7, d + l * 0.7 + 1.5, o - 0.75, o + 0.75, BLANCO, 0.85);
      }
      // --- 6. cuneta: tierra y hojas junto al bordillo ---
      if (Q.mugre > 0.15) for (const s of [1, -1]) if (c.lados & (s > 0 ? 1 : 2)) Tr('cuneta', T.a, T.b, s * (y / 2 - 0.02), s * (y / 2 - 0.35 - 0.55 * Q.mugre), 13, BLANCO, 0.35 + 0.6 * Q.mugre, NADA, rnd(), 0.8);
      // --- 7. tapas: las del alcantarillado en fila por un carril, una cada media cuadra; el resto, sueltas ---
      if (Q.tapas > 0.1) {
        const k = carr[Math.floor(hash(sem[0], sem[1]) * carr.length)], fila = zanja ? zanja.o : carr.length > 1 ? k.o + k.w * 0.18 : k.o * 0.4, paso = 32 + hash(sem[1], sem[0]) * 14, tp = hash(sem[0], 9.1) < 0.6 ? 'tapaA' : 'tapaB';
        const lim = y / 2 - 0.62;
        for (let d = paso * (Math.floor(T.a / paso) + 0.35); d < T.b - 1; d += paso) if (d > T.a + 1 && Math.abs(fila) < lim) tapa(S, tp, d, fila, 1.24, rnd);
        const ns = Math.round((L / 45) * Q.tapas * den * (0.5 + rnd()));
        for (let i = 0; i < ns; i++) { const d = T.a + 1.5 + rnd() * (L - 3), o = (rnd() * 2 - 1) * lim, q = rnd(); if (q < 0.45) tapa(S, 'tapaC', d, o, 1.05, rnd); else if (q < 0.7) tapa(S, tp, d, o, 1.24, rnd); else tapa(S, 'valvula', d, o, 0.42, rnd); }
        // cámaras de teléfono y de energía: planchas de a cuatro, corridas
        if (rnd() < Q.tapas * (AVENIDA.has(r.t) ? 0.42 : 0.1) && L > 14 && y > 6.5) {
          const d = T.a + 3 + rnd() * (L - 9), o = (rnd() < 0.5 ? -1 : 1) * (y / 2 - 1.9), sk = rnd() < 0.5 ? 0.35 : -0.35;
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) S('tapaD', d + i * 1.32, d + i * 1.32 + 1.3, o - 0.78 + j * 0.78 + sk * i, o + j * 0.78 + sk * i, gris(0.9 + rnd() * 0.2), 1, HIERRO);
        }
        // sumideros en la cuneta, cerca de las esquinas
        for (const s of [1, -1]) if (c.lados & (s > 0 ? 1 : 2)) for (const d of [T.a + 2.6 + rnd() * 1.5, T.b - 3.6 - rnd() * 1.5]) if (rnd() < Q.tapas * 0.62 && L > 12) S('sumidero', d, d + 0.95, s * (y / 2 - 0.03), s * (y / 2 - 0.62), gris(0.86 + rnd() * 0.2), 1, HIERRO);
      }
      // --- 8. antes de cada semáforo: frenazos y aceite donde los carros esperan ---
      for (const s of [1, -1]) {
        const n = s > 0 ? T.fin : T.ini;
        if (!n) continue;
        const raya = n.sem ? 4.9 : 1.2, D = s > 0 ? T.b - raya : T.a + raya; // la línea de pare
        for (const k of carr) {
          if (k.s !== s) continue;
          if (n.sem || AVENIDA.has(r.t) || rnd() < 0.3) {
            // manchas de aceite del primero y del segundo de la fila
            for (const m of [2.2, 8.4]) if (rnd() < 0.75 * Math.max(0.4, Q.uso)) { const t = 0.7 + rnd() * 1.1, d = D - s * (m + rnd() * 1.6), o = k.o + (rnd() - 0.5) * 0.4; if (d - t > T.a && d + t < T.b) S(rnd() < 0.5 ? 'aceiteA' : 'aceiteB', d - t, d + t, o - t * 0.55, o + t * 0.55, BLANCO, 0.45 + rnd() * 0.4, BREA, Math.floor(rnd() * 2) * 2); }
          }
          const prob = (n.sem ? 0.72 : 0.22) * Math.max(0.35, Q.uso) * Math.max(0.7, den);
          for (let i = 0; i < 2; i++) if (rnd() < prob * (i ? 0.45 : 1)) {
            const l = Math.min(L * 0.55, 5 + rnd() * 15), fin = D - s * (rnd() * 5 - (n.sem ? 1.2 : 0)), via = 0.72 + rnd() * 0.12, dv = (rnd() - 0.5) * 0.9, o = k.o + (rnd() - 0.5) * 0.5, f = 0.42 + rnd() * 0.4;
            for (const e of [-via, via]) {
              const q = o + e, w = 0.12 + rnd() * 0.03, a = s > 0 ? fin - l : fin + l;
              if (Math.abs(q) + Math.abs(dv) + w > y / 2 - 0.05 || Math.min(a, fin) < T.a || Math.max(a, fin) > T.b) continue;
              // la goma se va cargando hasta el final, donde el carro paró
              const cor = s > 0 ? 0 : 1;
              S('llanta', Math.min(a, fin), Math.max(a, fin), q - w + (cor ? dv : 0), q + w + (cor ? dv : 0), BLANCO, (t) => { const h = cor ? 1 - t : t; return f * Math.min(1, h * 1.8) * (h > 0.985 ? 0.5 : 1); }, BREA, 0, cor ? -dv : dv, 2.2);
            }
          }
        }
      }
      // --- 9. derrapes en la mitad de la cuadra (alguien esquivó o dobló en redondo) ---
      if (rnd() < 0.10 + 0.3 * Q.uso && L > 26 && y >= 7) { arco(b, R, T.a + 6 + rnd() * (L - 22), (rnd() - 0.5) * (y - 4), rnd, vale); N('arco'); }
      // --- 10. flecha gastada en las avenidas de varios carriles, antes del semáforo ---
      if (AVENIDA.has(r.t) && y >= 9) for (const s of [1, -1]) {
        const n = s > 0 ? T.fin : T.ini;
        if (!n || !n.sem || L < 30) continue;
        for (const k of carr) if (k.s === s) {
          const D = (s > 0 ? T.b : T.a) - s * 17, der = Math.abs(k.o * s - Math.max(...carr.filter((q) => q.s === s).map((q) => q.o * s))) < 0.1, a = Math.min(D, D - s * 4.4), w = der ? 0.95 : 0.62;
          S(der ? 'flechaDer' : 'flecha', a, a + 4.4, k.o - w * (der && s > 0 ? 0.7 : der ? 1.3 : 1), k.o + w * (der && s > 0 ? 1.3 : der ? 0.7 : 1), BLANCO, 0.62 + 0.25 * rnd(), NADA, s > 0 ? 0 : 2);
        }
      }
      // PARE en las esquinas de barrio donde la otra calle manda
      for (const s of [1, -1]) {
        const n = s > 0 ? T.fin : T.ini;
        if (!n || n.sem || AVENIDA.has(r.t) || r.t === 'service' || n.w < 4.4 || L < 16 || rnd() > 0.6) continue;
        const D = (s > 0 ? T.b - 5.2 : T.a + 5.2 - 2.6), o = una ? 0 : s * y * 0.25;
        if (una && s < 0) continue;
        S('pare', D, D + 2.6, o - 0.95, o + 0.95, BLANCO, 0.6 + rnd() * 0.25, NADA, s > 0 ? 0 : 2);
      }
      // --- 11. parada de bus: aceite y goma pegados a la vereda ---
      if (ctx.paradas) for (const p of ctx.paradas) {
        const t = (p.x - mx) * ux + (p.z - mz) * uz + md, q = (p.z - mz) * ux - (p.x - mx) * uz;
        if (t < T.a + 6 || t > T.b - 6 || Math.abs(Math.abs(q) - y / 2) > 3) continue;
        const s = Math.sign(q);
        for (const m of [-3.6, 0.4, 3.8]) { const g = 0.9 + rnd() * 0.9; S(rnd() < 0.5 ? 'aceiteA' : 'aceiteB', t + m - g, t + m + g, s * (y / 2 - 1.5) - g * 0.6, s * (y / 2 - 1.5) + g * 0.6, BLANCO, 0.8, BREA); }
      }
    }
  }
  return cuenta;
}
const tapa = (S, k, d, o, t, rnd) => S(k, d - t / 2, d + t / 2, o - t / 2, o + t / 2, gris(0.85 + rnd() * 0.25), 1, HIERRO, Math.floor(rnd() * 4));

// grieta de vereda a vereda: una tira atravesada con vaivén
function cruzada(b, R, k, d, a, e, rnd, vale) {
  const n = Math.max(3, Math.ceil((e - a) / 1.6)), w = k === 'sellada' ? 0.36 : 0.5, p = rnd() * 6, f = rnd(), am = 0.25 + rnd() * 0.4, inc = (rnd() - 0.5) * 1.6;
  const en = (i) => d + Math.sin((i / n) * 4 + p) * am + (inc * i) / n;
  let m = Infinity, M = -Infinity;
  for (let i = 0; i <= n; i++) { m = Math.min(m, en(i)); M = Math.max(M, en(i)); }
  if (m - w < 0.1 || M + w > R.largo - 0.1 || !vale(m - w, M + w)) return false;
  const [u0, , u1] = UV[k], base = b.count;
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
    const [x, y, z] = R.en(en(i) + s * w, lerp(a, e, i / n));
    b.vert(x, y, z, BLANCO, i === 0 || i === n ? 0 : 0.85, s < 0 ? u0 : u1, (i / n) * ((e - a) / 11) + f, k === 'sellada' ? BREA : NADA, s < 0 ? 0 : 1, 0.5);
  }
  for (let i = 0; i < n; i++) { const q = base + i * 2; b.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  return true;
}
// derrape: dos gomas en curva que se abren y se juntan
function arco(b, R, d, o, rnd, vale) {
  const l = 7 + rnd() * 8, giro = (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 1.8), [u0, , u1] = UV.llanta, n = 9, f = 0.5 + rnd() * 0.3;
  if (!vale(d, d + l)) return;
  for (const s of [-0.74, 0.74]) {
    const base = b.count;
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = o + s * (1 - 0.25 * Math.sin(t * 3)) + giro * t * t, dc = (giro * 2 * t) / l;
      for (const e of [-1, 1]) {
        const [x, y, z] = R.en(d + t * l - e * 0.13 * dc, Math.max(-R.hw + 0.05, Math.min(R.hw - 0.05, c + e * 0.13)));
        b.vert(x, y, z, BLANCO, f * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.7 || 0, e < 0 ? u0 : u1, (t * l) / 2.4, BREA, e < 0 ? 0 : 1, 0.5);
      }
    }
    for (let i = 0; i < n; i++) { const q = base + i * 2; b.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
}

// edad del asfalto de una calle, de 0 (recién tendido, oscuro) a 4 (viejo, gris claro). Sale del nombre, para que sea la
// misma en todos los cuadros del mapa; en las calles sin nombre, intermedia.
export function edadCalle(r) {
  if (!r.n) return 2;
  let h = 7;
  for (let i = 0; i < r.n.length; i++) h = (h * 31 + r.n.charCodeAt(i)) >>> 0;
  return 1 + (h % 4);
}
