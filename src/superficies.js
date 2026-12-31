// Textura de las superficies del suelo (arte propio, generada al arrancar): el asfalto, las aceras y los pisos de
// concreto, la tierra de los solares y el césped dejan de ser un color liso.
//
// Una sola textura de ruido de 256 px que se repite (cuatro dibujos, uno por canal) se muestrea en coordenadas del
// mundo a tres escalas (2 m, 16 m y 64 m): grano fino de cerca, manchas medianas y cambios de tono grandes de lejos,
// para que no se note la repetición. Como va en coordenadas del mundo, dos mallas encimadas (los cruces de calles)
// pintan lo mismo y no parpadean. Las losas de las aceras sí siguen a la calle (streets.js marca la uv).
//   R: grano (piedritas del asfalto, poros del concreto)   G: manchas suaves
//   B: briznas de hierba                                    A: grietas
// Cuesta tres lecturas de textura por píxel (menos que las nubes o los faroles que ya había) y los mipmaps apagan
// solos el detalle fino a lo lejos, así que no titila.
import * as THREE from 'three';

const S = 256;
const PERIOD = 64; // m: todas las escalas de muestreo caben un número entero de veces

const rng = (seed) => { let k = seed; return () => (k = (k * 16807) % 2147483647) / 2147483647; };

// ruido de valores que empalma en los bordes (cells celdas por lado)
function valueNoise(cells, seed) {
  const r = rng(seed), lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x / S) * cells, fy = (y / S) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
    let tx = fx - x0, ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1], c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
    out[y * S + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }
  return out;
}
function fbm(cells, oct, seed) {
  const out = new Float32Array(S * S);
  let amp = 1;
  for (let o = 0; o < oct; o++, amp *= 0.5) {
    const n = valueNoise(cells << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
  }
  return out;
}
// deja la media en 0,5 y la desviación en `spread`
function level(a, spread) {
  let m = 0, v = 0;
  for (let i = 0; i < a.length; i++) m += a[i];
  m /= a.length;
  for (let i = 0; i < a.length; i++) v += (a[i] - m) * (a[i] - m);
  const sd = Math.sqrt(v / a.length) || 1;
  for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(1, 0.5 + ((a[i] - m) / sd) * spread));
  return a;
}
const wrap = (i) => ((i % S) + S) % S;

function grain() {
  const r = rng(4711), w = new Float32Array(S * S), w2 = new Float32Array(S * S), out = new Float32Array(S * S);
  for (let i = 0; i < w.length; i++) { w[i] = r(); w2[i] = r(); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += w2[wrap(y + dy) * S + wrap(x + dx)];
    out[y * S + x] = 0.5 * w[y * S + x] + 0.5 * (s / 9 - 0.5) * 3 + 0.25;
  }
  // piedritas claras y poros oscuros
  for (let k = 0; k < 2600; k++) {
    const x = Math.floor(r() * S), y = Math.floor(r() * S), d = r() < 0.5 ? 0.55 : -0.55;
    out[y * S + x] += d;
    if (r() < 0.4) out[y * S + wrap(x + 1)] += d * 0.7;
    if (r() < 0.4) out[wrap(y + 1) * S + x] += d * 0.7;
  }
  return level(out, 0.2);
}
function blades() {
  const r = rng(90210), out = new Float32Array(S * S);
  for (let k = 0; k < 9000; k++) {
    let x = r() * S, y = r() * S;
    const a = r() * Math.PI * 2, len = 3 + r() * 7, v = (r() - 0.45) * 1.2;
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let t = 0; t < len; t++) {
      out[wrap(Math.round(y)) * S + wrap(Math.round(x))] += v * (1 - t / len * 0.6);
      x += dx; y += dy;
    }
  }
  // matas: manchas del tamaño de un palmo encima de las briznas
  const tuft = valueNoise(32, 77);
  for (let i = 0; i < out.length; i++) out[i] = out[i] * 0.75 + (tuft[i] - 0.5) * 1.6;
  return level(out, 0.2);
}
function cracks() {
  const r = rng(1337), N = 30, px = [], py = [];
  for (let i = 0; i < N; i++) { px.push(r()); py.push(r()); }
  const wx = fbm(6, 3, 11), wy = fbm(6, 3, 23), gap = fbm(5, 2, 57), out = new Float32Array(S * S);
  let gm = 0;
  for (let i = 0; i < gap.length; i++) gm += gap[i];
  gm /= gap.length;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const u = x / S + (wx[i] - 0.9) * 0.05, v = y / S + (wy[i] - 0.9) * 0.05;
    let f1 = 9, f2 = 9;
    for (let k = 0; k < N; k++) {
      let dx = Math.abs(u - px[k]) % 1, dy = Math.abs(v - py[k]) % 1;
      if (dx > 0.5) dx = 1 - dx;
      if (dy > 0.5) dy = 1 - dy;
      const d = Math.hypot(dx, dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const e = f2 - f1; // 0 en el borde entre dos celdas
    const line = 1 - Math.min(1, Math.max(0, (e - 0.0015) / 0.006));
    // las grietas se cortan a trechos
    const on = Math.min(1, Math.max(0, (gap[i] - gm - 0.02) / 0.2));
    out[i] = line * on;
  }
  return out;
}

let _tex = null;
export function noiseTexture() {
  if (_tex) return _tex;
  const R = grain(), G = level(fbm(4, 5, 2024), 0.2), B = blades(), A = cracks();
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = Math.round(R[i] * 255); data[i * 4 + 1] = Math.round(G[i] * 255);
    data[i * 4 + 2] = Math.round(B[i] * 255); data[i * 4 + 3] = Math.round(A[i] * 255);
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = _q >= 2 ? 4 : _q === 0 ? 1 : 2;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  _tex = t;
  return t;
}

// Los tonos del suelo en un punto del mapa, como los lee el sombreador: [tono grande (64 m), manchas (16 m)], ±0,5.
// Los usa baldios.js para poner las matas donde el piso está pintado de maleza. En baja no hay tono grande.
export function tonosSuelo(x, z, q = 1) {
  const d = noiseTexture().image.data;
  const lee = (u, v) => {
    const a = u * S - 0.5, b = v * S - 0.5, i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j;
    const g = (p, r) => d[(wrap(r) * S + wrap(p)) * 4 + 1] / 255;
    return (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t - 0.5;
  };
  return [q > 0 ? lee(z * 0.015625 + 0.37, x * 0.015625 + 0.11) : 0, lee(x * 0.0625, z * 0.0625)];
}

// uniformes compartidos: la textura y el origen cercano a la cámara (múltiplo de 64 m), para que las coordenadas
// que se interpolan sean pequeñas y no pierdan precisión lejos del centro del mapa
export const SURF = { uGyeSurf: { value: null }, uGyeSO: { value: new THREE.Vector2() }, uGyeSQ: { value: 1 } };
let _q = -1;
// cada cuadro (world.update): el origen sigue al jugador; q es la calidad (0 baja, 1 media, 2 alta): en baja se
// ahorra la lectura del tono grande y el filtro anisotrópico
export function setSurfaceOrigin(x, z, q = 1) {
  SURF.uGyeSO.value.set(Math.floor(x / PERIOD) * PERIOD, Math.floor(z / PERIOD) * PERIOD);
  if (q !== _q) {
    _q = q;
    SURF.uGyeSQ.value = q > 0 ? 1 : 0;
    if (_tex) { _tex.anisotropy = q >= 2 ? 4 : q === 1 ? 2 : 1; _tex.needsUpdate = true; }
  }
}
// solo para medir en las pruebas: ?superficies=no deja los colores lisos de antes
const OFF = typeof location !== 'undefined' && /[?&]superficies=no\b/.test(location.search);

const VERT_PARS = /* glsl */ `
uniform vec2 uGyeSO;
varying vec2 vGyeS;
varying vec3 vGyeTU;
`;
const VERT = /* glsl */ `#include <project_vertex>
{
#ifdef USE_INSTANCING
  vec4 gyeSW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
#else
  vec4 gyeSW = modelMatrix * vec4(transformed, 1.0);
#endif
  vGyeS = gyeSW.xz - uGyeSO;
  vGyeTU = vec3(uv, normalize(mat3(modelMatrix) * normal).y);
}`;
const FRAG_PARS = /* glsl */ `
uniform sampler2D uGyeSurf;
uniform float uGyeSQ;
varying vec2 vGyeS;
varying vec3 vGyeTU;
`;
// tres lecturas: manchas medianas (16 m), tono grande (64 m, girada para que no coincida) y grano fino (2 m)
const SAMPLE = /* glsl */ `
  vec4 gA = texture2D(uGyeSurf, vGyeS * 0.0625);
  vec4 gC = texture2D(uGyeSurf, vGyeS * 0.5);
  float gMacro = 0.0, gMed = gA.g - 0.5;
  if (uGyeSQ > 0.5) gMacro = texture2D(uGyeSurf, vGyeS.yx * 0.015625 + vec2(0.37, 0.11)).g - 0.5;
`;
// asfalto: grano, manchas, zonas gastadas (más claras y pardas) y nuevas (más oscuras), grietas en lo gastado
const FRAG_ROAD = /* glsl */ `#include <color_fragment>
{
${SAMPLE}
  float tone = 1.0 + 0.44 * gMacro + 0.36 * gMed + 0.34 * (gC.r - 0.5) + 0.16 * (gC.g - 0.5);
  float worn = clamp(0.5 + 1.7 * (gMacro + 0.6 * gMed), 0.0, 1.0);
  vec3 c = diffuseColor.rgb * tone;
  c = mix(c * vec3(0.90, 0.92, 0.97), c * vec3(1.20, 1.16, 1.07), worn);
  float crack = gA.a * smoothstep(0.02, 0.2, gMacro + 0.6 * gMed);
  c *= 1.0 - 0.42 * crack;
  diffuseColor.rgb = c;
}`;
// lo plano: solo lo que mira hacia arriba (pisos); el verde es césped, lo demás concreto o tierra;
// las aceras (uv.x >= 8: metros desde el bordillo; uv.y: metros a lo largo) llevan juntas de losa
// Los terrenos baldíos (baldios.js) vienen con uv.x negativa: cuánto tiene de baldío (0…-1), y en uv.y qué tan
// enmontado está. Tierra seca, resquebrajada a trechos, con maleza verde y seca encima; el borde va irregular.
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const FRAG_FLAT = /* glsl */ `#include <color_fragment>
{
${SAMPLE}
  float up = smoothstep(0.55, 0.85, vGyeTU.z);
  vec3 c0 = diffuseColor.rgb;
  float green = smoothstep(0.10, 0.32, (c0.g - max(c0.r, c0.b)) / max(c0.g, 0.001));
  // concreto, baldosa, tierra
  vec3 cm = c0 * (1.0 + 0.19 * gMacro + 0.13 * gMed + 0.15 * (gC.r - 0.5) + 0.10 * (gC.g - 0.5));
  // humedad y mugre en lo que quedó oscuro
  cm = mix(cm, cm * vec3(0.93, 0.95, 0.94), smoothstep(0.02, 0.2, -gMed - 0.5 * gMacro));
  float slab = step(7.5, vGyeTU.x);
  float sa = vGyeTU.y / 1.2;
  float sw = max(fwidth(vGyeTU.y), 0.0005);
  float sd = (0.5 - abs(fract(sa) - 0.5)) * 1.2;
  float joint = (1.0 - smoothstep(0.012, 0.012 + sw * 1.3, sd)) * clamp(0.05 / sw, 0.0, 1.0);
  float sh = fract(sin(floor(sa) * 12.9898) * 43758.5453);
  cm *= 1.0 + slab * ((sh - 0.5) * 0.09 - 0.22 * joint);
  // césped: briznas de cerca, parches secos (amarillentos) y parches tupidos (más oscuros)
  float gv = 1.5 * gMacro + 1.2 * gMed;
  vec3 cg = c0 * (1.0 + 0.55 * (gC.b - 0.5) + 0.25 * (gA.b - 0.5));
  cg = mix(cg, cg * vec3(1.22, 1.04, 0.70), clamp(gv, 0.0, 1.0) * 0.75);
  cg = mix(cg, cg * vec3(0.66, 0.84, 0.66), clamp(-gv, 0.0, 1.0) * 0.8);
  // un poco menos chillón que el verde liso de antes
  cg = mix(vec3(dot(cg, vec3(0.3, 0.6, 0.1))), cg, 0.88);
  vec3 cf = mix(cm, cg, green);
  if (vGyeTU.x < -0.01) {
    float bal = smoothstep(0.34, 0.60, -vGyeTU.x + 0.45 * gMed + 0.30 * (gC.g - 0.5));
    float mon = smoothstep(0.40, 0.62, vGyeTU.y + 1.25 * gMacro + 0.75 * gMed + 0.22 * (gC.b - 0.5));
    vec3 tie = mix(${lin('#8a7354')}, ${lin('#b9a27e')}, clamp(0.5 - 0.9 * gMacro + 1.1 * gMed, 0.0, 1.0));
    tie *= 1.0 + 0.42 * (gC.r - 0.5) + 0.30 * (gC.g - 0.5);
    tie *= 1.0 - 0.30 * gA.a * (1.0 - mon);
    vec3 hie = mix(${lin('#a89a5c')}, ${lin('#5f7836')}, clamp(0.25 + 2.2 * (vGyeTU.y - 0.40) + 1.1 * gMacro - 0.8 * gMed, 0.0, 1.0));
    hie *= 1.0 + 1.15 * (gC.b - 0.5) + 0.55 * (gA.b - 0.5);
    cf = mix(cf, mix(tie, hie, mon * 0.92), bal);
  }
  diffuseColor.rgb = mix(c0, cf, up);
}`;

// lo que va pintado encima del asfalto (asfaltomat.js): solo el grano fino, una lectura
const FRAG_CALCO = /* glsl */ `#include <color_fragment>
{
  vec4 gC = texture2D(uGyeSurf, vGyeS * 0.5);
  diffuseColor.rgb *= 1.0 + 0.40 * (gC.r - 0.5) + 0.18 * (gC.g - 0.5);
}`;
const FRAGS = { road: FRAG_ROAD, flat: FRAG_FLAT, calco: FRAG_CALCO };

const BASE_KEY = THREE.Material.prototype.customProgramCacheKey;
// kind: 'road' (asfalto), 'flat' (pisos, aceras, tierra y césped) o 'calco' (parches, tapas y grietas del asfalto)
export function patchSurface(m, kind = 'flat') {
  if (!m || m.__gyeSurf || OFF) return m;
  m.__gyeSurf = true;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey !== BASE_KEY ? m.customProgramCacheKey.bind(m) : () => prev.toString();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    if (!sh.fragmentShader.includes('#include <color_fragment>') || !sh.vertexShader.includes('#include <project_vertex>')) return;
    SURF.uGyeSurf.value = noiseTexture();
    sh.uniforms.uGyeSurf = SURF.uGyeSurf;
    sh.uniforms.uGyeSO = SURF.uGyeSO;
    sh.uniforms.uGyeSQ = SURF.uGyeSQ;
    sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <project_vertex>', VERT);
    sh.fragmentShader = FRAG_PARS + sh.fragmentShader.replace('#include <color_fragment>', FRAGS[kind]);
  };
  m.customProgramCacheKey = () => prevKey() + '|gye-surf-5-' + kind;
  m.needsUpdate = true;
  return m;
}
