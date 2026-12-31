// Terrenos baldíos: el suelo sin construir ni cuidar lleva tierra y maleza, en todo el mapa.
// Qué es baldío lo decide pipeline/build-baldios.mjs (data/baldios.json): una máscara con un punto cada 5 m que deja
// afuera calles, veredas, casas, patios, parques, canchas, planteles, urbanizaciones cerradas, agua, manglar y los
// lugares hechos a mano. Aquí se usa para dos cosas:
//   - el piso: el mismo suelo del cuadro, partido solo donde hace falta, lleva en cada vértice cuánto tiene de baldío
//     y qué tan enmontado está (en las uv, que el suelo no usa). El color lo pone el sombreador de superficies.js, sin
//     mallas ni lecturas de textura de más;
//   - la maleza: matas de hierba, monte de hoja ancha y rastrera alrededor del jugador, donde el piso está pintado de
//     verde. Son instancias (cuatro llamadas de dibujo), no chocan con nada y se aplastan al pasar por encima.
// En calidad baja y en el celular hay menos matas y más cerca.
import * as THREE from 'three';
import { Builder } from './geom.js';
import { heightAt } from './terrain.js';
import { edgesNear, distToEdge } from './graph.js';
import { decodifica } from './baldiosmask.js';
import { tonosSuelo } from './superficies.js';

const OFF = typeof location !== 'undefined' && /[?&]baldios=no\b/.test(location.search); // para el «antes» de las pruebas
const S = 5, N = 40, W = N + 1, C = S * N;
const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
const suave = (t) => t * t * (3 - 2 * t);
const paso = (a, b, v) => suave(Math.max(0, Math.min(1, (v - a) / (b - a))));

// qué tan enmontado está un sitio (0,2 casi pelado … 0,88 tupido): cambia despacio, cada lote tiene lo suyo
// (se guarda en una rejilla de 20 m, los cuadros grandes del piso, para que empalmen sin raya)
const rejilla = new Map(), R0 = 20;
function nudo(i, j) {
  const k = i * 65536 + j;
  let v = rejilla.get(k);
  if (v === undefined) { if (rejilla.size > 40000) rejilla.clear(); rejilla.set(k, (v = nudoDe(i * R0, j * R0))); }
  return v;
}
export function monte(x, z) {
  const u = x / R0, v = z / R0, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
  return (nudo(i, j) * (1 - s) + nudo(i + 1, j) * s) * (1 - t) + (nudo(i, j + 1) * (1 - s) + nudo(i + 1, j + 1) * s) * t;
}
function nudoDe(x, z) {
  const f = (d, k) => {
    const u = x / d + k, v = z / d - k, i = Math.floor(u), j = Math.floor(v), s = suave(u - i), t = suave(v - j);
    const h = (a, b) => hash2(a * 1.7 + k, b * 2.3);
    return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t;
  };
  return 0.2 + 0.68 * (0.46 * hash2(x * 0.17 + 1.3, z * 0.23) + 0.32 * f(70, 3.1) + 0.22 * f(260, 7.7));
}
// cuánta maleza hay en un punto (0 tierra pelada, 1 cerrado): la misma cuenta que hace el sombreador
export function tupido(x, z, q = 1) {
  const [g, m] = tonosSuelo(x, z, q);
  return paso(0.4, 0.62, monte(x, z) + 0.75 * g + 0.6 * m);
}

// ---------------------------------------------------------------- el piso
// El suelo de un cuadro plano: cuadritos de 5 m donde cambia algo y cuadros grandes (hasta 20 m) donde todo es igual.
// cual[r·41 + q] dice cuánto de baldío tiene el punto (0…16, de Baldios.puntos); devuelve cuántos triángulos puso.
export function sueloBaldio(b, x0, z0, cual, color) {
  const id = new Int32Array(W * W).fill(-1), t0 = b.idx.length;
  const v = (q, r) => {
    const k = r * W + q;
    if (id[k] < 0) { const x = x0 + q * S, z = z0 + r * S; id[k] = b.vert(x, 0, z, 0, 1, 0, color, -cual[k] / 16, cual[k] ? monte(x, z) : 0.5); }
    return id[k];
  };
  const parte = (q, r, l) => {
    let igual = true;
    if (l > 1) { const c = cual[r * W + q]; for (let j = r; igual && j <= r + l; j++) for (let i = q; i <= q + l; i++) if (cual[j * W + i] !== c) { igual = false; break; } }
    if (!igual) { const h = l / 2; parte(q, r, h); parte(q + h, r, h); parte(q, r + h, h); parte(q + h, r + h, h); return; }
    const a = v(q, r), d = v(q + l, r), c = v(q + l, r + l), e = v(q, r + l);
    b.idx.push(a, e, c, a, c, d);
  };
  for (let r = 0; r < N; r += 4) for (let q = 0; q < N; q += 4) parte(q, r, 4);
  return (b.idx.length - t0) / 3;
}

// ---------------------------------------------------------------- las matas
// El color de cada mata lo pone la instancia; el modelo solo lleva luz y sombra (abajo oscuro, puntas claras).
// Cada hoja se ve por los dos lados: los mismos vértices, con los triángulos en los dos sentidos.
const _c = new THREE.Color();
const gris = (v, t = 0) => _c.setRGB(v * (1 + 0.25 * t), v, v * (1 - 0.3 * t));
function cinta(b, pts) { // pts: [x, y, z, medio ancho x, medio ancho z, luz, seco]
  let p0 = -1, p1 = -1;
  for (const [x, y, z, wx, wz, l, s] of pts) {
    const nx = x * 0.25, nz = z * 0.25, n = Math.hypot(nx, 1, nz), punta = !wx && !wz;
    const a = b.vert(x - wx, y, z - wz, nx / n, 1 / n, nz / n, gris(l, s)), d = punta ? a : b.vert(x + wx, y, z + wz, nx / n, 1 / n, nz / n, gris(l, s));
    if (p0 >= 0) { b.tri(p0, p1, d); b.tri(p0, d, p1); if (!punta) { b.tri(p0, d, a); b.tri(p0, a, d); } }
    p0 = a; p1 = d;
  }
}
// una hoja de hierba que sale del centro hacia el ángulo a y se dobla
function brizna(b, a, r0, alto, cae, w, tramos, seco = 0) {
  const c = Math.cos(a), s = Math.sin(a), pts = [];
  for (let k = 0; k <= tramos; k++) {
    const t = k / tramos, d = r0 + cae * t * t, m = k === tramos ? 0 : w * (1 - 0.55 * t);
    pts.push([c * d, alto * (t - 0.28 * t * t * (cae / (alto + 0.01))), s * d, -s * m, c * m, 0.42 + 0.68 * t, seco * t]);
  }
  cinta(b, pts);
}
const G = 2.399963;
// hierba alta (saboya, paja): un penacho que se abre, con algunas espigas secas
function hierba(b, cerca) {
  const n = cerca ? 20 : 7;
  for (let k = 0; k < n; k++) { const h = hash2(k * 1.3, 2.7); brizna(b, k * G + h, 0.03 + 0.1 * h, 0.62 + 0.5 * hash2(k, 9.1), 0.22 + 0.42 * h, cerca ? 0.026 : 0.06, cerca ? 2 : 1); }
  if (cerca) for (let k = 0; k < 2; k++) brizna(b, k * 2.6 + 0.7, 0.04, 1.45 - k * 0.2, 0.2, 0.014, 2, 1);
}
// monte de hoja ancha (higuerilla, bledo): tallos cortos y hojas en rombo a varias alturas
function anchas(b) {
  for (let k = 0; k < 17; k++) {
    const a = k * G, h = hash2(k, 4.4), y = 0.16 + 0.058 * k, r = 0.3 - 0.009 * k + 0.08 * h, c = Math.cos(a), s = Math.sin(a), w = 0.055 + 0.04 * h, l = 0.62 + 0.025 * k;
    cinta(b, [[c * 0.03, y * 0.88, s * 0.03, 0, 0.001, l * 0.7, 0], [c * r * 0.6, y + 0.06, s * r * 0.6, -s * w, c * w, l, 0], [c * r * 1.3, y - 0.02, s * r * 1.3, 0, 0, l * 0.9, 0]]);
  }
  for (let k = 0; k < 3; k++) brizna(b, k * 2.1, 0.01, 0.95 - 0.15 * k, 0.09, 0.014, 1, 0.5);
}
// rastrera (verdolaga, hierba baja): hojas cortas pegadas al piso, para cerrar entre mata y mata
function baja(b) {
  for (let k = 0; k < 9; k++) { const h = hash2(k * 2.1, 5.5); brizna(b, k * G, 0.05 + 0.42 * h, 0.16 + 0.14 * h, 0.24, 0.055, 1); }
}
function armar(fn, amp, ...a) {
  const b = new Builder();
  fn(b, ...a);
  const g = b.build(), p = g.attributes.position, sw = new Float32Array(p.count);
  g.deleteAttribute('uv');
  for (let i = 0; i < p.count; i++) sw[i] = amp * Math.pow(Math.max(0, p.getY(i)), 1.4);
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  return g;
}

// El mismo viento de los árboles. uPisa: x, z del jugador, hasta dónde aplasta y hasta dónde hay matas (en el borde se
// van haciendo chicas, así no aparecen de golpe).
const VERT = /* glsl */ `
vec4 mvPosition = instanceMatrix * vec4( transformed, 1.0 );
{
  vec2 tP = instanceMatrix[ 3 ].xz;
  float dJ = distance( tP, uPisa.xy ), k = 1.0 - smoothstep( 0.72 * uPisa.w, uPisa.w, dJ );
  k *= mix( 0.22, 1.0, smoothstep( uPisa.z * 0.75, uPisa.z * 1.25, dJ ) );
  float ph = dot( tP, vec2( 0.31, 0.23 ) );
  float g = 0.55 + 0.45 * sin( uTreeT * 0.42 - dot( tP, uTreeWind.xy ) * 0.012 );
  float s = ( sin( uTreeT * 1.6 + ph ) * 0.6 + sin( uTreeT * 3.4 + ph * 1.7 ) * 0.3 ) * g + 0.4 * g;
  mvPosition.xz += uTreeWind.xy * s * aSway * uTreeWind.z;
  mvPosition.y = instanceMatrix[ 3 ].y + ( mvPosition.y - instanceMatrix[ 3 ].y ) * k;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
function material(uni) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'attribute float aSway;\nuniform float uTreeT;\nuniform vec3 uTreeWind;\nuniform vec4 uPisa;\n' + sh.vertexShader.replace('#include <project_vertex>', VERT);
    sh.fragmentShader = 'uniform float uTreeNight;\n' + sh.fragmentShader
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3( 0.08, 0.10, 0.12 ) * uTreeNight;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'gye-maleza-1';
  return m;
}

// por calidad (baja, media, alta): hasta dónde hay matas (m), hasta dónde llevan detalle y cuántas caben por lado en 10 m
const NIVEL = [{ r: 22, cerca: 0, n: 4 }, { r: 38, cerca: 12, n: 6 }, { r: 46, cerca: 14, n: 7 }];
const CELDA = 10;
const VERDES = ['#5f7340', '#6d7f45', '#7f8a4c', '#566a3a', '#8b9152'].map((h) => new THREE.Color(h));
const SECAS = ['#b5a468', '#a3955c', '#c0ae78'].map((h) => new THREE.Color(h));
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _k = new THREE.Color();

export class Baldios {
  // shared: { uni } de trees.js (el viento); noche: el uniforme de fx.js
  constructor(scene, { shared, noche = { value: 0 } } = {}) {
    this.scene = scene;
    this.data = null; this.cache = new Map(); this.sinCesped = new Set();
    this.celdas = new Map(); // 'i_j' (celda de 10 m) -> { n, t, m, c, xz }
    this.cx = 1e9; this.cz = 1e9; this.sucio = false; this.q = -1;
    this.pisa = 0.9; // m alrededor del jugador donde la maleza queda aplastada (main.js lo agranda en carro)
    this.uPisa = { value: new THREE.Vector4(0, 0, 0.9, 1) };
    if (OFF || !scene) return;
    const mat = this.mat = material({ uTreeT: shared.uni.uTreeT, uTreeWind: shared.uni.uTreeWind, uPisa: this.uPisa, uTreeNight: noche });
    this.ims = [armar(hierba, 0.1, true), armar(hierba, 0.1, false), armar(anchas, 0.05), armar(baja, 0.02)].map((g) => this.im(g, 256));
    mat.name = 'maleza';
  }

  async init(base) {
    if (OFF) return;
    try {
      const r = await fetch(base + 'baldios.json');
      if (r.ok) this.usa(await r.json());
    } catch (e) { /* sin máscara: el suelo queda como antes */ }
  }
  usa(d) { this.data = d; for (const [x, z] of d.fuera || []) this.sinCesped.add(x + '_' + z); }

  // cuadros de campo abierto que el mapa no trae: se arman solo con su suelo (World.extraTiles)
  campo(manifest) { return (i, j) => { const k = i + '_' + j; return !!this.data && k in this.data.chunks && !(k in manifest.chunks); }; }

  // áreas que el mapa del juego traía como parque y son monte o terreno por construir: no llevan césped
  areas(l) { return this.sinCesped.size && l ? l.filter((a) => !(a.k === 'park' && this.sinCesped.has(a.p[0] + '_' + a.p[1]))) : l; }

  // ------------------------------------------------ la máscara
  bits(i, j) {
    if (!this.data) return null;
    const key = i + '_' + j;
    let b = this.cache.get(key);
    if (b === undefined) {
      const t = this.data.chunks[key];
      if (this.cache.size > 400) this.cache.clear();
      this.cache.set(key, (b = t ? decodifica(t, N * N) : null));
    }
    return b;
  }
  punto(gx, gz) { // gx, gz: número de punto en todo el mapa (cada 5 m)
    const i = Math.floor(gx / N), j = Math.floor(gz / N), b = this.bits(i, j);
    return b ? b[(gz - j * N) * N + gx - i * N] : 0;
  }
  // cuánto de baldío tiene un sitio (0…1), como se dibuja en el piso
  en(x, z) {
    const u = x / S, v = z / S, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    return (this.punto(i, j) * (1 - s) + this.punto(i + 1, j) * s) * (1 - t) + (this.punto(i, j + 1) * (1 - s) + this.punto(i + 1, j + 1) * s) * t;
  }
  // los 41×41 puntos de un cuadro, de 0 (nada) a 16 (todo baldío), o null si no tiene nada. Cada punto lleva algo de sus
  // vecinos (1-2-1 a lo largo y a lo ancho): así un lindero en diagonal sale parejo y no como una sierra
  puntos(i, j, fuera) {
    if (!this.data) return null;
    let hay = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.bits(i + a, j + b)) hay = true;
    if (!hay) return null;
    const M = N + 3, u = new Uint8Array(M * M), h = new Uint8Array(M * M), out = new Uint8Array(W * W), g0 = i * N - 1, h0 = j * N - 1;
    for (let r = 0; r < M; r++) for (let q = 0; q < M; q++) if (this.punto(g0 + q, h0 + r) && !fuera((g0 + q) * S, (h0 + r) * S)) u[r * M + q] = 1;
    for (let r = 0; r < M; r++) for (let q = 1; q < M - 1; q++) { const k = r * M + q; h[k] = u[k - 1] + 2 * u[k] + u[k + 1]; }
    let n = 0;
    for (let r = 0; r <= N; r++) for (let q = 0; q <= N; q++) {
      const k = (r + 1) * M + q + 1, v = h[k - M] + 2 * h[k] + h[k + M];
      if (v) { out[r * W + q] = v; n++; }
    }
    return n ? out : null;
  }

  // ------------------------------------------------ las matas de una celda de 10 m
  siembra(world, ci, cj) {
    const x0 = ci * CELDA, z0 = cj * CELDA, g0 = ci * 2, h0 = cj * 2, L = CELDA, nada = { n: 0 };
    let hay = false;
    for (let r = 0; r <= 2 && !hay; r++) for (let q = 0; q <= 2; q++) if (this.punto(g0 + q, h0 + r)) { hay = true; break; }
    if (!hay) return nada;
    const cu = Math.floor(x0 / C), cv = Math.floor(z0 / C), propio = world.chunks.get(cu + '_' + cv);
    if (!propio || propio.state !== 'built') return null; // todavía no se sabe qué hay encima
    const ex = world.exclusions.filter((e) => Math.hypot(Math.max(x0 - e.x, 0, e.x - x0 - L), Math.max(z0 - e.z, 0, e.z - z0 - L)) < e.r);
    const casas = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = world.chunks.get(`${cu + i}_${cv + j}`);
      if (c && c.solid) for (const b of c.solid) if (b.x1 > x0 - 1 && b.x0 < x0 + L + 1 && b.z1 > z0 - 1 && b.z0 < z0 + L + 1) casas.push(b);
    }
    const vias = [...edgesNear(x0 + L / 2, z0 + L / 2, 26)], n = NIVEL[this.q].n, p = L / n, t = [], m = [], c = [], xz = [];
    for (let k = 0; k < n * n; k++) {
      const a = (k % n) * p + x0, b = Math.floor(k / n) * p + z0, h = hash2(a * 1.31 + 0.3, b * 0.77), h2 = hash2(b * 1.13 + 4.1, a * 0.53);
      const x = a + p * h, z = b + p * h2;
      if (this.en(x, z) < 0.45) continue;
      const tup = tupido(x, z, this.q), h3 = hash2(x * 3.7, z * 1.9);
      if (h3 > 0.1 + 0.85 * tup) continue;
      if (ex.length && world.isExcluded(x, z)) continue;
      if (vias.some((e) => distToEdge(e, x, z).d < (e.w || 6) / 2 + (e.drive ? 2.6 : 0.9)) /* con su vereda */) continue;
      if (casas.some((e) => x > e.x0 - 0.6 && x < e.x1 + 0.6 && z > e.z0 - 0.6 && z < e.z1 + 0.6 && dentroCerca(x, z, e.p, 0.6))) continue;
      const h4 = hash2(z * 2.9, x * 4.3), y = heightAt(x, z);
      // en lo tupido, hierba alta y monte; en lo ralo, casi todo rastrera y pasto seco
      const cl = h4 < 0.14 + 0.1 * tup ? 2 : h4 < 0.62 - 0.22 * tup ? 3 : 0;
      const seca = cl !== 2 && hash2(x * 0.9, z * 5.1) < 0.42 - 0.2 * tup;
      const e = (cl === 3 ? 0.9 + 0.7 * h2 : cl === 2 ? 0.55 + 0.85 * h * h + 0.25 * tup : 0.6 + 0.45 * h + 0.35 * tup) * (6 / n) ** 0.35;
      _m.compose(_p.set(x, y - 0.03, z), _q.setFromEuler(_e.set((h - 0.5) * 0.16, h2 * 6.283, (h3 - 0.5) * 0.16)), _s.set(e * 1.05, e * (0.85 + 0.35 * h4), e * 1.05));
      for (const v of _m.elements) m.push(v);
      _k.copy((seca ? SECAS : VERDES)[Math.floor(h * 997) % (seca ? SECAS : VERDES).length]).multiplyScalar(0.9 + 0.3 * h2);
      t.push(cl); c.push(_k.r, _k.g, _k.b); xz.push(x, z);
    }
    return { n: t.length, t, m: new Float32Array(m), c: new Float32Array(c), xz };
  }

  im(geo, cap) {
    const im = new THREE.InstancedMesh(geo, this.mat, cap);
    im.name = 'maleza'; im.count = 0; im.visible = false; im.frustumCulled = false; im.matrixAutoUpdate = false; im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(im);
    return im;
  }

  // ------------------------------------------------ cada cuadro
  update(world, px, pz) {
    if (!this.data || !this.ims) return;
    const q = Math.max(0, Math.min(2, world.facadeQ | 0));
    if (q !== this.q) { this.q = q; this.celdas.clear(); this.cx = 1e9; }
    const { r } = NIVEL[q], P = this.uPisa.value;
    P.set(px, pz, this.pisa, r);
    const movido = Math.abs(px - this.cx) > 3 || Math.abs(pz - this.cz) > 3;
    if (!movido && !this.falta) return;
    // celdas nuevas, las más cercanas primero y unas pocas por cuadro (al llegar a un sitio, todas las de al lado)
    const lejos = r + 5, i0 = Math.floor((px - lejos) / CELDA), i1 = Math.floor((px + lejos) / CELDA), j0 = Math.floor((pz - lejos) / CELDA), j1 = Math.floor((pz + lejos) / CELDA), faltan = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (this.celdas.has(i + '_' + j)) continue;
      const d = Math.hypot((i + 0.5) * CELDA - px, (j + 0.5) * CELDA - pz);
      if (d < lejos + 7) faltan.push([d, i, j]);
    }
    faltan.sort((a, b) => a[0] - b[0]);
    let hechas = 0;
    const tope = 6;
    this.falta = false;
    for (const [, i, j] of faltan) {
      if (hechas >= tope) { this.falta = true; break; }
      const c = this.siembra(world, i, j);
      if (!c) { this.falta = true; continue; }
      this.celdas.set(i + '_' + j, c);
      if (c.n) { hechas++; this.sucio = true; }
    }
    if (movido) {
      for (const k of this.celdas.keys()) { const [i, j] = k.split('_'); if (Math.hypot((+i + 0.5) * CELDA - px, (+j + 0.5) * CELDA - pz) > lejos + 30) this.celdas.delete(k); }
      this.cx = px; this.cz = pz;
    }
    if (movido || this.sucio) this.reparte(px, pz);
  }

  reparte(px, pz) {
    this.sucio = false;
    const { r, cerca } = NIVEL[this.q], R2 = (r + 4) ** 2, C2 = cerca * cerca, n = [0, 0, 0, 0], van = [];
    for (const e of this.celdas.values()) for (let i = 0; i < e.n; i++) {
      const d = (e.xz[i * 2] - px) ** 2 + (e.xz[i * 2 + 1] - pz) ** 2;
      if (d > R2) continue;
      const k = e.t[i] === 0 && d > C2 ? 1 : e.t[i];
      n[k]++; van.push(k, e, i);
    }
    for (let k = 0; k < 4; k++) {
      const im = this.ims[k];
      if (n[k] > im.instanceMatrix.count) {
        let cap = im.instanceMatrix.count; while (cap < n[k]) cap *= 2;
        this.scene.remove(im); im.dispose(); this.ims[k] = this.im(im.geometry, cap);
      }
      n[k] = 0;
    }
    for (let v = 0; v < van.length; v += 3) {
      const im = this.ims[van[v]], e = van[v + 1], i = van[v + 2], j = n[van[v]]++;
      const a = im.instanceMatrix.array, c = im.instanceColor.array;
      for (let w = 0; w < 16; w++) a[j * 16 + w] = e.m[i * 16 + w];
      c[j * 3] = e.c[i * 3]; c[j * 3 + 1] = e.c[i * 3 + 1]; c[j * 3 + 2] = e.c[i * 3 + 2];
    }
    this.ims.forEach((im, k) => { im.count = n[k]; im.visible = n[k] > 0; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; });
  }

  // un cuadro que se arma o se va: lo sembrado encima se revisa otra vez
  olvida(ch) {
    if (!this.data) return;
    const x0 = ch.i * C / CELDA, z0 = ch.j * C / CELDA, l = C / CELDA;
    for (const k of this.celdas.keys()) { const [i, j] = k.split('_'); if (i >= x0 && i < x0 + l && j >= z0 && j < z0 + l) { this.celdas.delete(k); this.falta = this.sucio = true; } }
  }

  // para probar (__gye.world.baldios.stats())
  stats() {
    const tri = (g) => g.index.count / 3;
    return { celdas: this.celdas.size, matas: this.ims ? this.ims.map((i) => i.count) : [], tris: this.ims ? this.ims.reduce((s, i) => s + i.count * tri(i.geometry), 0) : 0, modelos: this.ims ? this.ims.map((i) => tri(i.geometry)) : [], llamadas: this.ims ? this.ims.filter((i) => i.visible).length : 0 };
  }
}
// ¿el punto está dentro del contorno o a menos de m de su borde?
function dentroCerca(x, z, p, m) {
  let d = false;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = p[j], az = p[j + 1], bx = p[i], bz = p[i + 1], dx = bx - ax, dz = bz - az;
    if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) d = !d;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
  }
  return d;
}
