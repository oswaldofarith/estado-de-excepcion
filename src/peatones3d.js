// Peatones con modelo 3D propio: los siete de la calle que llegaron en diciembre de 2026 (pipeline/peatones). Salen entre la gente de
// siempre (traffic.js): la multitud (crowd.js) les calcula el paso y los gestos, peatonpose.js lo lleva a su esqueleto y aquí se dibujan.
// Pensado para que haya varios a la vez en un celular: todas las personas de un mismo modelo van en una sola llamada de dibujo, los huesos
// de todos viven en una textura (una fila por persona), de lejos se cambia a una versión de unos 1.300 triángulos (los de una persona de
// la multitud) y lo que queda detrás de la cámara no se calcula. Cada modelo se baja recién cuando va a salir por primera vez.
// Con los mismos siete cuerpos se arma también el resto de la gente (reparte): a los que están cerca del jugador se les pone el que mejor
// le va a la ropa que les tocó, y el sombreador la pinta (piel, pelo, tela, mangas, estampados) sin otra textura ni otra llamada de dibujo.
// Después llegaron nueve más (diciembre de 2026): se suman a los siete, cada uno con sus propias variantes, y se bajan cuando hacen falta.
// La mujer y el niño de 7 años andan siempre juntos y de la mano: son un solo peatón (p.nino), nadie los puede golpear ni atropellar.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Manos } from './manos.js';
import { NB, tobillo, esqueleto, cuerpoVacio, posar, matrices, tomados, palma } from './peatonpose.js';
import { TELA, ORIGINAL, cuerpos, viste as visteTela, parecidos, cambiaCamiseta } from './peatonropa.js';
import { medidas, piezas } from './peatonpiezas.js';
import { gente, LOW } from './gente.js';
import { adminPrefs } from './adminprefs.js';
import { randomLook, kindWeights, VE_MANOS } from './crowd.js';
import { PAT } from './ropa.js';
import { heightAt } from './terrain.js';

const BASE = './personajes3d/';
export const ANCHO = NB * 3 + 4; // texeles por persona: 42 de huesos y 4 de su ropa (peatonropa.js)
// max: cuántos iguales a la vez en la ciudad [computadora, teléfono] · paso: qué tan rápido camina (m/s)
// est: brazos (cuánto los abre) y paso (cuánto de la zancada deja la ropa), para peatonpose.js
export const PEATONES3D = {
  'hincha-barcelona': { name: 'Hincha de Barcelona', sub: 'Con la amarilla. Sale donde el juego ya pone hinchas de Barcelona.', kind: 'man', max: [3, 2], paso: 1.35 },
  'hincha-emelec': { name: 'Hincha de Emelec', sub: 'Con la azul. Sale sobre todo cerca del Capwell.', kind: 'man', max: [3, 2], paso: 1.35 },
  'senora-vestido': { name: 'Señora de vestido', sub: 'Con su cartera, por toda la ciudad.', kind: 'woman', max: [3, 2], paso: 1.15, est: { brazos: 0.2, paso: 0.72, gesto: { dobla: 1 } } },
  'hombre-afroecuatoriano': { name: 'Hombre afroecuatoriano', sub: 'Por toda la ciudad.', kind: 'man', max: [4, 2], paso: 1.35 },
  'hombre-mayor-guayabera': { name: 'Señor mayor de guayabera', sub: 'Por toda la ciudad, más en el centro.', kind: 'old', max: [3, 2], paso: 1.05, est: { gesto: { dobla: 1 } } },
  'mujer-curvilinea': { name: 'Mujer con su hijo de la mano', sub: 'Siempre los dos juntos. Nadie los puede golpear ni atropellar.', kind: 'woman', max: [2, 1], paso: 1.1, est: { brazos: 0.16 }, par: 'nino-7-anos' },
  'nino-7-anos': { name: 'Niño de 7 años', kind: 'kid', con: 'mujer-curvilinea' },
  'calvo-guayabera': { name: 'Calvo de guayabera', sub: 'En el centro y entre los señores, por toda la ciudad.', kind: 'man', max: [2, 1], paso: 1.2 },
  'mujer-trenzas': { name: 'Mujer de trenzas', sub: 'Con jean y blusa corta, por toda la ciudad.', kind: 'woman', max: [2, 1], paso: 1.25, est: { brazos: 0.2 } },
  'indigena-anaco': { name: 'Mujer indígena de anaco', sub: 'Cerca de los mercados, donde ya salía la gente de la Sierra.', kind: 'woman', max: [3, 2], paso: 1.05, est: { brazos: 0.2, paso: 0.62, gesto: { gorra: 1, nariz: [0.165, 0.13], dobla: 1 } } },
  'vendedora-jugos': { name: 'Vendedora de jugos', sub: 'Atiende los puestos y carretillas de los barrios.', kind: 'woman', max: [2, 1], paso: 1.1, est: { brazos: 0.2, gesto: { gorra: 1 } } },
  'mujer-atletica': { name: 'Mujer atlética', sub: 'Con licras: junto a los gimnasios y caminando por la ciudad.', kind: 'woman', max: [2, 1], paso: 1.45, est: { brazos: 0.14 } },
  'senora-cartera': { name: 'Señora de la cartera', sub: 'Con la mano en la correa, por toda la ciudad.', kind: 'old', max: [2, 1], paso: 1.0 },
  'trabajador-cnel': { name: 'Trabajador de CNEL', sub: 'Junto al edificio de CNEL en La Garzota y a la Planta Sur.', kind: 'man', max: [3, 2], paso: 1.25, est: { gesto: { gorra: 1, nariz: [0.2, 0.09] } } },
  'joven-terno': { name: 'Joven de terno', sub: 'En el centro, donde la gente va de traje.', kind: 'man', max: [2, 1], paso: 1.35 },
  'nengoso': { name: 'Ñengoso', sub: 'Con gorra y riñonera, sobre todo en los barrios.', kind: 'man', max: [1, 1], paso: 1.2, est: { gesto: { gorra: 1 } } },
};
// el color de la mano de cada uno, tomado de su textura: con ese se pinta la mano con dedos de los gestos (manos.js)
const PIEL = { 'hincha-barcelona': '#a9735a', 'hincha-emelec': '#a3735f', 'senora-vestido': '#97644a', 'hombre-afroecuatoriano': '#7b5242', 'hombre-mayor-guayabera': '#9b6853', 'mujer-curvilinea': '#b0765e', 'nino-7-anos': '#b67f65', 'calvo-guayabera': '#b17b6c', 'mujer-trenzas': '#81503f', 'indigena-anaco': '#9e6f5f', 'vendedora-jugos': '#b78776', 'mujer-atletica': '#b88879', 'senora-cartera': '#d8937d', 'trabajador-cnel': '#9e7267', 'joven-terno': '#b5857d', 'nengoso': '#9c6c5d' };
export const interruptor = (id) => 'p3d:' + id;
const MUJER = 'mujer-curvilinea', NINO = 'nino-7-anos', SENORA = 'senora-vestido';
const SEP = 0.66; // metros entre la mujer y el niño, a tamaño real
const LEJOS_DE_SU_IGUAL = 30; // m: dos iguales no salen más cerca que esto

// ---------- los modelos ----------
const datos = new Map(); // id → 'bajando' | 'no' | { attrs, cerca, lejos, d, tex, zona, mide, alto, A, casco }
let chico = false; // en el teléfono, los nueve de después van con texturas más pequeñas (así todos juntos ocupan poca memoria)
const achica = (t, w, h) => { const c = document.createElement('canvas'), i = t.image; if (!i || i.width <= w) return; c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); t.image = c; };
const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function decodePeaton(j, est, id = null) {
  const n = j.nv, D = MeshoptDecoder, u8 = (a) => new Uint8Array(a.buffer);
  const q = new Uint16Array(n * 4), nr = new Int8Array(n * 4), uv = new Uint16Array(n * 2), ji = new Uint8Array(n * 4), jw = new Uint8Array(n * 4), cerca = new Uint16Array(j.ni), lejos = new Uint16Array(j.ni2);
  D.decodeVertexBuffer(u8(q), n, 8, b64(j.pos)); D.decodeVertexBuffer(u8(nr), n, 4, b64(j.nrm)); D.decodeVertexBuffer(u8(uv), n, 4, b64(j.uv));
  D.decodeVertexBuffer(ji, n, 4, b64(j.ji)); D.decodeVertexBuffer(jw, n, 4, b64(j.jw));
  D.decodeIndexBuffer(u8(cerca), j.ni, 2, b64(j.idx)); D.decodeIndexBuffer(u8(lejos), j.ni2, 2, b64(j.idx2));
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = j.min[a] + (q[i * 4 + a] / 65535) * (j.max[a] - j.min[a]);
  const attrs = {
    position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nr, 4, true), uv: new THREE.BufferAttribute(uv, 2, true),
    aHu: new THREE.BufferAttribute(ji, 4), aPe: new THREE.BufferAttribute(jw, 4, true),
  };
  const d = esqueleto(j, pos, ji, jw, est), M = id ? medidas(j, pos, ji, jw, TELA[id]) : null;
  const e = j.juntas.fore, w = j.juntas.mano, mune = { pMune: { value: new THREE.Vector3(...w) }, pAnte: { value: new THREE.Vector3(w[0] - e[0], w[1] - e[1], w[2] - e[2]).normalize() } };
  return { mune, attrs, cerca: new THREE.BufferAttribute(cerca, 1), lejos: new THREE.BufferAttribute(lejos, 1), d, mide: j.mide, alto: j.alto, ...(M ? { A: piezas(M, d, TELA[id]), casco: M.casco } : {}) };
}
// lo baja la primera vez que hace falta; mientras tanto (y si falla) devuelve null
export function cargaPeaton(id) {
  const ya = datos.get(id);
  if (ya) return ya.attrs ? ya : null;
  if (typeof document === 'undefined' || !document.createElementNS) return null; // pruebas en Node
  datos.set(id, 'bajando');
  Promise.all([
    fetch(BASE + id + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new THREE.TextureLoader().loadAsync(BASE + id + '.webp'),
    new THREE.TextureLoader().loadAsync(BASE + id + '-zonas.webp'), // qué parte es piel (rojo), ropa de arriba (verde) y de abajo (azul)
    MeshoptDecoder.ready,
  ]).then(([j, tex, zona]) => {
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    if (chico && TELA[id].nuevo) { achica(tex, 768, 768); achica(zona, 256, 512); }
    zona.flipY = false; zona.colorSpace = THREE.NoColorSpace;
    datos.set(id, Object.assign(decodePeaton(j, PEATONES3D[id].est, id), { tex, zona }));
  }).catch(() => { datos.set(id, 'no'); setTimeout(() => datos.delete(id), 20000); }); // sin señal: se intenta más tarde
  return null;
}
export const ponPeaton = (id, m) => datos.set(id, m); // para las pruebas en Node

// ---------- el sombreador: cada punto sigue a sus huesos, leídos de la fila de su persona ----------
const CABEZA = /* glsl */ `
uniform highp sampler2D pTex;
attribute vec4 aHu; attribute vec4 aPe; attribute float aFila;
uniform vec3 pMune; uniform vec3 pAnte; // la muñeca derecha y hacia dónde sigue la mano
vec4 pX, pY, pZ;
float pBulto(float y, float c, float h) { float t = clamp(1.0 - abs(y - c) / h, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// la forma de esta persona: más delgada o más ancha, con menos curvas, con barriga (f: ancho, curvas de menos, barriga, gorra)
vec3 pForma(vec3 p, vec4 f) {
  float cuello = 1.0 - smoothstep(1.46, 1.56, p.y), pie = smoothstep(0.1, 0.25, p.y), az = abs(p.z), sz = p.z < 0.0 ? -1.0 : 1.0, tronco = 1.0 - smoothstep(0.17, 0.21, az);
  p.x *= 1.0 + (f.x - 1.0) * cuello * pie;
  p.z = sz * (az + min(az, 0.2) * (f.x - 1.0) * cuello);
  p.z *= 1.0 - f.y * 0.13 * pBulto(p.y, 0.92, 0.24);
  p.x *= 1.0 - f.y * tronco * (p.x > 0.0 ? 0.26 * pBulto(p.y, 1.3, 0.15) : 0.2 * pBulto(p.y, 0.95, 0.2));
  if (p.x > 0.0) p.x += f.z * 0.01 * tronco * pBulto(p.y, 1.1, 0.2);
  return p;
}
void pHuesos() {
  int f = int(aFila + 0.5); pX = pY = pZ = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    float w = aPe[k];
    if (w < 0.002) continue;
    int c = int(aHu[k] + 0.5) * 3;
    pX += w * texelFetch(pTex, ivec2(c, f), 0); pY += w * texelFetch(pTex, ivec2(c + 1, f), 0); pZ += w * texelFetch(pTex, ivec2(c + 2, f), 0);
  }
}
// mientras hace un gesto, su mano de dedos pegados se recoge en la muñeca y la dibuja manos.js (gorra + 4: la izquierda, + 8: la derecha)
vec3 pMano(vec3 p, float t) {
  if (t < 3.5) return p;
  bool dere = t > 7.5, izqu = mod(t, 8.0) > 3.5; float wi = 0.0, wd = 0.0;
  for (int k = 0; k < 4; k++) { int b = int(aHu[k] + 0.5); if (b == 5) wi += aPe[k]; else if (b == 7) wd += aPe[k]; }
  float s = wd > 0.5 && dere ? 1.0 : wi > 0.5 && izqu ? -1.0 : 0.0; if (s == 0.0) return p;
  vec3 e = vec3(1.0, 1.0, s), W = pMune * e, D = pAnte * e;
  return dot(p - W, D) > 0.004 ? W + D * 0.004 : p;
}
vec4 pRopa(int k) { return texelFetch(pTex, ivec2(${NB * 3} + k, int(aFila + 0.5)), 0); }
`;
const MUEVE = 'vec4 p0 = vec4(pForma(pMano(position, pF.w), pF), 1.0); vec3 transformed = vec3(dot(pX, p0), dot(pY, p0), dot(pZ, p0));';
// lleva gorra o sombrero: el pelo se aplasta debajo (pCasco: centro en x, altura del filo, medio largo, medio ancho)
const CASCO = `pF.w = mod(pF.w, 4.0); if (pF.w > 0.5 && position.y > pCasco.y) {
  vec3 pq = vec3((p0.x - pCasco.x) / pCasco.z, (p0.y - pCasco.y) / (pF.w > 1.5 ? 0.1 : 1.87 - pCasco.y), p0.z / pCasco.w); float pl = length(pq);
  if (pl > 0.93) { p0.xyz = vec3(pCasco.x, pCasco.y, 0.0) + pq / pl * 0.93 * vec3(pCasco.z, pF.w > 1.5 ? 0.1 : 1.87 - pCasco.y, pCasco.w); }
}
`;
// la ropa de esta persona, pintada sobre la del modelo: cada zona conserva sus arrugas y sombras (la luz de su textura) y cambia de color
const TINTA = /* glsl */ `
uniform sampler2D pZona; uniform vec4 pLuz; uniform vec4 pLuz2; uniform vec3 pPiel;
varying vec3 vRest; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC;
const vec3 pW = vec3(0.2126, 0.7152, 0.0722);
vec3 pCol(float f) { vec3 c = floor(mod(vec3(f, f / 256.0, f / 65536.0), 256.0)) / 255.0; return c * c; }
float pLuzDe(float l, float r) { float v = l / r; return v / (1.0 + 0.25 * max(v - 1.0, 0.0)); }
vec3 pTope(vec3 c, float t) { return c * min(1.0, t / max(max(c.r, c.g), max(c.b, 1e-4))); } // lo muy claro no brilla
float pBanda(float v, float a, float b) { float e = fwidth(v) * 0.7 + 1e-4; return smoothstep(a - e, a + e, v) * (1.0 - smoothstep(b - e, b + e, v)); }
float pSube(float v, float a) { float e = fwidth(v) * 0.7 + 1e-4; return smoothstep(a - e, a + e, v); }
float pRaya(float v) { float e = fwidth(v); return mix(smoothstep(0.25 - e, 0.25 + e, abs(fract(v) - 0.5)), 0.5, clamp(e * 2.0 - 0.6, 0.0, 1.0)); } // de lejos, el promedio
// la parte de arriba con su diseño (los mismos de crowd.js: p en el cuerpo de pie, mirando a +x). a = 0: ahí no hay tela
vec4 pTela(vec3 p, vec3 c, vec3 t, int pat, bool br) {
  float az = abs(p.z), fr = step(0.0, p.x), a = 1.0; vec3 W = vec3(0.86);
  if (pat == 1) { if (!br) { c = mix(c, t, pBanda(p.y, 1.21, 1.3)); c = mix(c, W, pBanda(p.y, 1.2, 1.21) + pBanda(p.y, 1.3, 1.31)); } else c = mix(c, W, pBanda(p.y, 1.24, 1.27)); }
  else if (pat == 2) { if (!br) { c = mix(c, t, pSube(az, 0.15) * (1.0 - pSube(p.y, 1.36))); c = mix(c, vec3(0.6, 0.02, 0.03), pBanda(p.y, 1.27, 1.282) * fr); } }
  else if (pat == 3) { c = mix(c, t, pSube(p.y, 1.42)); c = mix(c, vec3(0.6, 0.02, 0.03), pBanda(p.y, 1.402, 1.42)); }
  else if (pat == 4) { if (!br) {
    float pl = fr * (pBanda(az, 0.066, 0.072) + pBanda(az, 0.086, 0.092)) + (1.0 - fr) * (pBanda(az, 0.045, 0.051) + pBanda(az, 0.09, 0.096));
    c *= 1.0 - 0.22 * min(pl, 1.0) * step(0.95, p.y); } }
  else if (pat == 5) { if (!br) {
    float an = (p.y - 1.15) * 0.36, v = fr * step(1.15, p.y) * (1.0 - pSube(az, an));
    c = mix(c, W, v); c = mix(c, t, v * (1.0 - pSube(az, 0.014 + (p.y - 1.2) * 0.05)));
    c *= 1.0 - 0.4 * fr * step(1.15, p.y) * pBanda(az, an, an + 0.014); } }
  else if (pat == 6) { if (!br) { float ti = pBanda(az, 0.075, 0.115); a = (1.0 - pSube(p.y, 1.36) * (1.0 - ti)) * pSube(p.y, 1.2); c = mix(c, t, pBanda(p.y, 1.2, 1.225)); } }
  else if (pat == 7) c = mix(c, t, pRaya(p.y * 13.0));
  else if (pat == 8) { if (!br) a = 1.0 - max(pSube(p.y, 1.34) * pSube(az, 0.14), fr * pSube(p.y, 1.38) * (1.0 - pSube(az, 0.09))); }
  else if (pat == 9) c = mix(c, t, br ? 1.0 : pSube(p.y, 1.36) * pSube(az, 0.12 + (1.47 - p.y) * 0.7));
  else if (pat == 10) c = mix(c, t, br ? pBanda(p.y, 1.24, 1.26) : pSube(p.y, 1.47));
  else if (pat == 11) c = mix(c, t, 0.4 * (pRaya(p.y * 9.0) * 0.5 + pRaya((p.x + p.z) * 9.0) * 0.5));
  else if (pat == 12) { if (!br) { float r = length(vec2(p.y - 1.27, p.z)); c = mix(c, t, fr * ((1.0 - pSube(r, 0.036)) + pBanda(r, 0.05, 0.062))); } }
  else if (pat == 13) c = mix(c, t, pBanda(p.y, 1.17, 1.27) * (br ? 0.0 : 1.0));
  return vec4(c, a);
}
// z: piel, arriba, abajo · z2 (solo en los nueve de después): pelo, detalle, zapatos
vec3 pVestir(vec3 o, vec3 z, vec3 z2) {
  float l = dot(o, pW), az = abs(vRest.z); vec3 p = vRest; int pat = int(vB.w + 0.5); bool br = az > pLuz2.w;
  float lp = l / dot(pPiel, pW); lp = lp / (1.0 + 0.45 * max(lp - 1.0, 0.0)); // cuánta luz tiene la piel aquí
  vec3 sk = vA.x < 0.0 ? pPiel : pCol(vA.x), piel = vA.x < 0.0 ? o : sk * (o / pPiel) / (1.0 + 0.45 * max(l / dot(pPiel, pW) - 1.0, 0.0));
  vec3 cA = vA.y < 0.0 ? o : pCol(vA.y), cB = vA.z < 0.0 ? o : pCol(vA.z), cT = vB.z < 0.0 ? cA : pCol(vB.z);
  vec3 arriba = o, abajo = o, lisa = vec3(1.0);
#ifdef P_ROJA
  if (vA.y >= 0.0 && p.y > 1.15 && p.y < 1.58) z = mix(z, vec3(0.0, 1.0, 0.0), smoothstep(3.0, 4.5, o.r / max(max(o.g, o.b), 1e-3))); // los pedacitos de la blusa roja entre el pelo
#endif
#ifdef P_VESTIDO
  // el vestido entero es de tela (verde) con flores (azul); con falda y blusa se parte en la cintura
  float dg = clamp(z.g + z.b, 0.0, 1.0);
  if (vA.y >= 0.0) {
    vec3 b = vC.z > 0.5 ? mix(cB, cA, pSube(p.y, 1.1)) : cA; vec4 te = pat == 7 || pat == 5 || pat == 6 ? pTela(p, b, vec3(0.86), pat == 6 ? 8 : pat, br) : vec4(b, 1.0);
    if (vC.y > 2.5 && br) te.a = 0.0;
    arriba = mix(sk, te.rgb, te.a) * pLuzDe(l, pLuz.x);
    abajo = vB.z < 0.0 ? te.rgb * mix(1.0, pLuzDe(l, pLuz.y), 0.35) : (vC.z > 0.5 && p.y < 1.1 ? b : cT) * pLuzDe(l, pLuz.y);
    if (te.a < 0.5) abajo = sk * mix(1.0, pLuzDe(l, pLuz.y), 0.35);
  }
#else
  if (vA.y >= 0.0) {
    vec4 te = pTela(p, cA, cT, pat, br); if (vC.y > 2.5 && br) te.a = 0.0; // sin mangas
    lisa = mix(sk, te.rgb, te.a);
    if (vC.z != 0.0 && !br) { // la correa de la cartera (cruzada) o los tirantes de la mochila (negativo)
      float co = vC.z > 0.0 ? pBanda((p.z - 0.04 + p.y - 1.25) * 0.707, -0.017, 0.017) * step(0.98, p.y) : p.x > 0.0 ? pBanda(az, 0.095, 0.135) * step(1.16, p.y) : pBanda(az, 0.095, 0.135) * step(1.36, p.y);
      lisa = mix(lisa, pCol(abs(vC.z) - 1.0) * 0.8, co); }
    arriba = pTope(lisa * pLuzDe(l, pLuz.x), 0.8);
  }
  if (vA.z >= 0.0) { float t = vC.x > 0.0 ? pSube(p.y, vC.x) : 1.0, lb = pLuzDe(l, pLuz.y); abajo = pTope(mix(sk * mix(1.0, lb, 0.3), cB * lb, t), 0.8); } // la pierna descubierta no lleva los pliegues de la tela
  if (vC.w > 0.5 && az < 0.26) piel = mix(piel, cB * lp, pBanda(p.y, vC.w > 1.5 ? 0.34 : 0.15, 0.86)); // un pantalón más largo que el del modelo
#endif
  if (vC.y > 0.5 && vC.y < 2.5 && br) piel = mix(piel, (vA.y < 0.0 ? piel : pTela(p, cA, cT, pat, true).rgb) * lp, pBanda(p.y, vC.y > 1.5 ? 1.08 : 0.965, 1.5)); // mangas largas, sobre el brazo
#ifdef P_NUEVO
  // cada cosa tiene su zona, y lo que no está en ninguna (logos, bordados, joyas, ojos) se queda como en el modelo
  vec3 pelo = vA.w < 0.0 ? o : pCol(vA.w) * pLuzDe(l, pLuz.z), deta = vB.x < 0.0 ? o : pTope(pCol(vB.x) * pLuzDe(l, pLuz.w), 0.7), zapa = vB.y < 0.0 ? o : pTope(pCol(vB.y) * pLuzDe(l, pLuz2.x), 0.7);
  z2 /= max(z2.r + z2.g + z2.b, max(1.0 - z.r - z.g - z.b, 1e-3));
  vec3 resto = pelo * z2.r + deta * z2.g + zapa * z2.b + o * max(1.0 - z2.r - z2.g - z2.b, 0.0);
#else
  // lo que no es piel ni ropa: arriba el pelo, abajo los zapatos, en medio la correa, la cartera o los filos
  vec3 resto = p.y > pLuz2.z ? (vA.w < 0.0 ? o : pCol(vA.w) * pLuzDe(l, pLuz.z)) : p.y < 0.38 ? (vB.y < 0.0 ? o : pTope(pCol(vB.y) * pLuzDe(l, pLuz2.x), 0.6)) : vB.x < -1.5 ? pTope(lisa * pLuzDe(l, pLuz.w), 0.8) : vB.x < 0.0 ? o : pCol(vB.x) * pLuzDe(l, pLuz.w); // -2: del diseño de la blusa
#endif
  float q = max(z.r + z.g + z.b, 1.0); z /= q;
  return max(piel * z.r + arriba * z.g + abajo * z.b + resto * (1.0 - z.r - z.g - z.b), 0.0);
}
`;
function material(m, tex, id) {
  const T = TELA[id], c = m.casco || { x: 0, y: 1.76, rx: 0.12, rz: 0.11 };
  const mat = new THREE.MeshLambertMaterial({ map: m.tex || null, emissive: '#ffffff', emissiveIntensity: 0.16, side: T.dos ? THREE.DoubleSide : THREE.FrontSide }); // algo de luz propia: de noche se les ve la cara
  const U = {
    pTex: { value: tex }, pZona: { value: m.zona || null }, pPiel: { value: new THREE.Vector3(...T.S) }, pCasco: { value: new THREE.Vector4(c.x, c.y, c.rx, c.rz) },
    ...m.mune, pLuz: { value: new THREE.Vector4(...T.L.slice(0, 4)) }, pLuz2: { value: new THREE.Vector4(T.L[4], 0, T.pelo, T.bra) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = CABEZA + 'uniform vec4 pCasco; varying vec3 vRest; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'pHuesos(); vec4 pF = pRopa(3); vA = pRopa(0); vB = pRopa(1); vC = pRopa(2); vRest = position; vec3 objectNormal = normalize(vec3(dot(pX.xyz, normal), dot(pY.xyz, normal), dot(pZ.xyz, normal)));')
      .replace('#include <begin_vertex>', MUEVE.replace('vec3 transformed', CASCO + 'vec3 transformed'));
    sh.fragmentShader = (T.vestido ? '#define P_VESTIDO\n' : '') + (T.roja ? '#define P_ROJA\n' : '') + (T.nuevo ? '#define P_NUEVO\n' : '') + TINTA + sh.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb = pVestir(texture2D(map, vMapUv).rgb, ' + (T.nuevo ? 'texture2D(pZona, vec2(vMapUv.x, clamp(vMapUv.y, 0.002, 0.998) * 0.5)).rgb, texture2D(pZona, vec2(vMapUv.x, clamp(vMapUv.y, 0.002, 0.998) * 0.5 + 0.5)).rgb' : 'texture2D(pZona, vMapUv).rgb, vec3(0.0)') + '); vec3 pBrillo = diffuseColor.rgb;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= pBrillo;');
  };
  mat.customProgramCacheKey = () => 'peaton3d-4' + (T.vestido ? 'v' : T.nuevo ? 'n' : ''); // seis comparten programa, los nueve de después otro; el del vestido tiene el suyo
  return mat;
}
function materialSombra(tex, mune) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, mune, { pTex: { value: tex } }); sh.vertexShader = CABEZA + sh.vertexShader.replace('#include <begin_vertex>', 'pHuesos(); vec4 pF = pRopa(3); ' + MUEVE); };
  m.customProgramCacheKey = () => 'peaton3d-sombra-3';
  return m;
}

// ---------- los que están en la calle ----------
const _mu = [0, 0, 0], _co = new THREE.Color(), _tela = new Float32Array(16), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const _v = new THREE.Matrix4(), _i = new THREE.Matrix4(), _p = new THREE.Vector3();
const CUERPOS = ['hincha-barcelona', 'mujer-curvilinea', 'hombre-afroecuatoriano', 'senora-vestido', 'hincha-emelec', 'hombre-mayor-guayabera', 'nino-7-anos'];
for (const id in PEATONES3D) if (TELA[id].nuevo) PEATONES3D[id].est = { recto: 1, ...PEATONES3D[id].est }; // parados, con las piernas rectas
const TODOS = [...CUERPOS, ...Object.keys(PEATONES3D).filter((id) => TELA[id].nuevo)]; // en la computadora se bajan todos; en el teléfono, estos últimos solo si hacen falta
const ocupada = (h) => h.lp[6] > 0.01 || !!(h.fx && h.fx.w > 1e-3); // en el suelo o peleando: no se la toca
const repite = (cr, h) => { const p = h.lp; cr.pose(h, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]); }; // la misma pose, ya con su nuevo cuerpo
export class Peatones3D {
  constructor(scene, { cap = 24, sombras = false, lowSpec = false } = {}) {
    this.scene = scene; this.cap = cap; this.sombras = sombras; this.low = lowSpec ? 1 : 0; chico = lowSpec;
    this.cerca = lowSpec ? 11 : 17; // m (a tamaño real): hasta aquí, la versión detallada
    this.maxCerca = lowSpec ? 5 : 14; // y cuántos, como mucho
    this.data = new Float32Array(ANCHO * cap * 4);
    this.tex = new THREE.DataTexture(this.data, ANCHO, cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.libres = Array.from({ length: cap }, (_, i) => cap - 1 - i);
    this.gente = []; // los cuerpos en la calle
    this.grupos = new Map(); // id → { mat, mallas: [cerca, lejos] }
    this.manos = null; // las manos con dedos de los gestos: se crean la primera vez que hacen falta
    this.alcance = lowSpec ? 46 : 60; // m: hasta aquí se reparten las variantes
    this.alCrear = null; // (material) → lo que main.js le agrega a todos (nubes, faroles)
    this.suelo = null; // (x, z, y) → altura de lo dibujado (suelo.js); null si la multitud ya se encarga
    this.t0 = 0;
  }
  grupo(id, m) {
    let g = this.grupos.get(id);
    if (g) return g;
    const mat = material(m, this.tex, id);
    if (this.alCrear) this.alCrear(mat);
    const prof = this.sombras ? materialSombra(this.tex, m.mune) : null;
    g = { mat, prof, mallas: [m.cerca, m.lejos].map((idx) => {
      const geo = new THREE.InstancedBufferGeometry();
      for (const k in m.attrs) geo.setAttribute(k, m.attrs[k]);
      geo.setIndex(idx);
      const fila = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1); fila.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aFila', fila); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = this.sombras; mesh.name = id;
      mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; // la posición la traen los huesos
      if (prof) mesh.customDepthMaterial = prof;
      this.scene.add(mesh);
      return { mesh, geo, fila, n: 0 };
    }) };
    this.grupos.set(id, g);
    return g;
  }
  baja(id) { return !!cargaPeaton(id); } // ¿ya está? (si no, empieza a bajarlo)
  // le pone el cuerpo 3D a una persona de la multitud; false si todavía no se baja o ya no cabe. Tal como llegó el modelo (los siete),
  // o como variante: el mismo cuerpo con la ropa, la piel y el pelo que ya tenía esa persona
  viste(h, id, variante = false) {
    const m = cargaPeaton(id);
    if (!m || h.m3 || !this.libres.length) return false;
    if (!variante) { lookDe(h.look, id, m); h.id3 = id; }
    const yo = this, c = { h, id, m, E: cuerpoVacio(), fila: this.libres.pop(), listo: false, nino: null, de: null, lado: 1, sube: 0, variante, visto: false, gorra: 0, sinDer: !!m.d.fija, piel: null };
    const talla = (variante && TELA[id].talla) || 1, lleva = TELA[id].lleva;
    this.grupo(id, m); this.gente.push(c); this.pinta(c);
    h.m3 = {
      cuerpo: c,
      posa(Q, hx, hy, hz, pelea, q0, x, y, z, s, alza = 0, gx = 0, gz = 0) {
        if (yo.suelo) { // la vereda se dibuja más arriba que el terreno: los pies van sobre lo dibujado
          const y0 = y - alza, g = yo.suelo(x, z, y0) - y0, d = g > -0.06 && g < 0.32 ? g : 0;
          c.sube += c.listo ? (d - c.sube) * 0.3 : d; y += c.sube;
        }
        c.E.quieta = h.an ? 1 - h.an.mv : 0; c.E.g = h.po && h.po.w > 0 ? h.po : null; posar(c.E, m.d, Q, hx, hy, hz, pelea, q0, x, y, z, s * talla, alza, gx || 0, gz || 0); c.listo = true;
      },
      tobillo: (M, f, i, hx, hz) => tobillo(m.d, M, f, hx, hz),
      mano: (out) => palma(c.E, m.d, 1, out),
      cadera: (y) => { c.E.p[1] = y - c.E.T[1] * c.E.s; }, // sentado en una banca: la cadera a esa altura del mundo
      pinta: () => yo.pinta(c),
      // la pieza que lleva encima (crowd.js), en el lugar que le toca a este cuerpo
      pieza(nombre, hueso, out, o) {
        const A = m.A && m.A[nombre];
        if (!A || !c.visto || !c.variante || (nombre === 'bolso' && id === SENORA) || (lleva && !lleva.includes(nombre))) return false;
        const D = yo.data, r = (c.fila * ANCHO + hueso * 3) * 4;
        for (let k = 0; k < 4; k++) for (let f = 0; f < 3; f++) out[o + k * 4 + f] = D[r + f * 4] * A[k] + D[r + f * 4 + 1] * A[4 + k] + D[r + f * 4 + 2] * A[8 + k] + (k === 3 ? D[r + f * 4 + 3] : 0);
        out[o + 3] = out[o + 7] = out[o + 11] = 0; out[o + 15] = 1;
        return true;
      },
      quita() {
        yo.gente.splice(yo.gente.indexOf(c), 1); yo.libres.push(c.fila);
        if (c.nino) { const n = c.nino; c.nino = null; n.de = null; n.alQuitar(); } // el niño nunca se queda solo
        if (c.de) c.de.nino = null;
      },
    };
    return true;
  }
  // su ropa, en los últimos 4 texeles de su fila
  pinta(c) { this.data.set(c.variante ? visteTela(c.h.look, c.id, _tela) : ORIGINAL, (c.fila * ANCHO + NB * 3) * 4); c.gorra = this.data[(c.fila * ANCHO + NB * 3 + 3) * 4 + 3]; c.piel = null; this.sucio = true; }
  // una vez por cuadro, con todos ya posados: une las manos, decide quién se ve y con qué detalle, y sube sus huesos
  emite(cam = null) {
    const D = this.data, k = gente.k / LOW;
    let cx = 0, cy = 0, cz = 0, tx = 1, ty = 1;
    if (cam) {
      cam.getWorldDirection(_f); _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
      ({ x: cx, y: cy, z: cz } = cam.position); ty = Math.tan((cam.fov * Math.PI) / 360); tx = ty * cam.aspect;
    }
    for (const g of this.grupos.values()) for (const l of g.mallas) l.n = 0;
    let algo = this.sucio, muy = 0; this.sucio = false; if (this.manos) this.manos.empieza();
    // en una multitud apretada solo los más cercanos van con la versión detallada: el radio se acomoda solo
    const radio = Math.min(this.cerca, (this.radio = this.radio ?? this.cerca)) * k;
    for (const c of this.gente) {
      c.visto = false;
      if (!c.listo) continue;
      const E = c.E, p = E.p; let lod = 0, dedos = !!E.g;
      if (cam) {
        const dx = p[0] - cx, dy = p[1] + 0.9 * k - cy, dz = p[2] - cz, hondo = dx * _f.x + dy * _f.y + dz * _f.z, R = 1.6 * k;
        // fuera del cuadro no se dibuja (con sombras, la de alguien cercano igual puede entrar)
        const ve = hondo > -R && Math.abs(dx * _r.x + dy * _r.y + dz * _r.z) < tx * hondo + R * 1.6 && Math.abs(dx * _u.x + dy * _u.y + dz * _u.z) < ty * hondo + R * 1.6;
        const dist = Math.hypot(dx, dy, dz);
        if (!ve && !(this.sombras && dist < 40 * k)) continue;
        dedos = dedos && dist < VE_MANOS * k;
        lod = dist > radio * (c.lod ? 0.92 : 1.05) || !ve ? 1 : 0;
      }
      c.lod = lod; c.visto = true; if (!lod) muy++;
      if (c.nino && c.nino.listo) this.une(c); else if (c.de && c.de.listo) this.une(c.de);
      matrices(E, c.m.d, D, c.fila * ANCHO * 4); algo = true;
      D[(c.fila * ANCHO + NB * 3 + 3) * 4 + 3] = c.gorra + (dedos ? this.dedos(c) : 0);
      const l = this.grupos.get(c.id).mallas[lod]; l.fila.array[l.n++] = c.fila;
    }
    for (const c of this.gente) c.unido = false;
    if (this.manos) this.manos.termina();
    this.radio = Math.max(3, Math.min(this.cerca, this.radio * (muy > this.maxCerca ? 0.94 : 1.02)));
    for (const g of this.grupos.values()) for (const l of g.mallas) { l.mesh.visible = l.n > 0; l.geo.instanceCount = l.n; if (l.n) l.fila.needsUpdate = true; }
    if (algo) this.tex.needsUpdate = true;
  }
  // las manos del gesto que está haciendo c, donde quedaron sus muñecas (con la forma de su cuerpo). Devuelve cuáles se recogen
  dedos(c) {
    const D = this.data, E = c.E, o = c.fila * ANCHO * 4, g = E.g, me = c.m.mune.pMune.value, an = D[o + (NB * 3 + 3) * 4]; let tapa = 0;
    if (!c.piel) c.piel = this.color(c);
    for (let i = 0; i < 2; i++) {
      const H = g.manos[i]; if (!H.on) continue;
      if (!this.manos) this.manos = new Manos(this.scene, this.low ? 16 : 40, { sombras: this.sombras, alCrear: this.alCrear });
      const s = i ? 1 : -1, r = o + (i ? 7 : 5) * 12, x = me.x * an, y = me.y, z = s * (me.z + Math.min(me.z, 0.2) * (an - 1));
      _mu[0] = D[r] * x + D[r + 1] * y + D[r + 2] * z + D[r + 3]; _mu[1] = D[r + 4] * x + D[r + 5] * y + D[r + 6] * z + D[r + 7]; _mu[2] = D[r + 8] * x + D[r + 9] * y + D[r + 10] * z + D[r + 11];
      if (this.manos.pon(H, s, c.m.d.gesto.ancho, c.piel, 0.16, E.q0, _mu, E.s, true)) tapa += i ? 8 : 4;
    }
    return tapa;
  }
  // el color de su piel, como lo pinta el sombreador (pVestir)
  color(c) {
    const o = _co.set(PIEL[c.id]), f = this.data[(c.fila * ANCHO + NB * 3) * 4], S = TELA[c.id].S; if (f < 0) return [o.r, o.g, o.b];
    const l = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, t = 1 + 0.45 * Math.max(l(o.r, o.g, o.b) / l(...S) - 1, 0), v = (k) => ((Math.floor(f / 256 ** k) % 256) / 255) ** 2;
    return [(v(0) * o.r) / S[0] / t, (v(1) * o.g) / S[1] / t, (v(2) * o.b) / S[2] / t];
  }
  une(c) {
    if (c.unido) return;
    c.unido = true;
    const an = c.h.an;
    tomados(c.E, c.m.d, c.lado, c.nino.E, c.nino.m.d, -c.lado, an ? 0.05 * Math.sin(an.ph * Math.PI * 2) * (c.E.s / 1.38) : 0);
  }
  dispose() { for (const g of this.grupos.values()) { g.mat.dispose(); if (g.prof) g.prof.dispose(); for (const l of g.mallas) { this.scene.remove(l.mesh); l.geo.dispose(); } } this.grupos.clear(); this.tex.dispose(); if (this.manos) { this.manos.dispose(); this.manos = null; } }

  // ---------- quién sale, y dónde ----------
  hayLugar(id, x, z, peds) {
    let n = 0;
    for (const p of peds) if (p.h.id3 === id) { n++; if (Math.hypot(p.pos.x - x, p.pos.z - z) < LEJOS_DE_SU_IGUAL) return false; }
    return n < PEATONES3D[id].max[this.low];
  }
  // a un peatón recién salido, ya vestido según la zona: si uno de los modelos es como él, se lo pone (o lo deja anotado hasta que se baje)
  toca(p, peds, rnd = Math.random) {
    const id = elige(p.h.look, rnd);
    if (!id || adminPrefs.isOff(interruptor(id)) || !this.hayLugar(id, p.pos.x, p.pos.z, peds)) return;
    p.h.id3 = id; p.speed = PEATONES3D[id].paso * (0.94 + rnd() * 0.14);
    this.viste(p.h, id);
  }
  // los que esperaban su modelo se lo ponen cuando no se nota: lejos del jugador, o recién empezado el juego
  revisa(peds, px, pz, dt) {
    this.t0 += dt;
    const R = this.alcance * Math.min(1.5, gente.k / LOW) * 1.25;
    for (const p of peds) {
      if (!p.h.id3 || p.h.m3 || p.fi || p.down > 0) continue;
      const d = Math.hypot(p.pos.x - px, p.pos.z - pz);
      if (this.t0 < 8 || (d > 32 && d < R)) this.viste(p.h, p.h.id3);
    }
  }
  // ---------- el resto de la gente ----------
  // A los que están cerca del jugador, del más cercano al más lejano, les pone el cuerpo que mejor le va a su ropa; a los que ya quedaron
  // lejos se lo quita y vuelven a su figura de siempre (a esa distancia no se nota), así pocos cuerpos alcanzan para toda la ciudad.
  // El cambio se hace donde no se vea: lejos, fuera del cuadro, o cuando la persona recién aparece.
  // multitudes: las de crowd.js que haya (la calle, los vendedores)
  reparte(multitudes, px, pz, cam = null) {
    const k = gente.k / LOW, R = this.alcance * Math.min(1.5, k), lista = [], puestos = [];
    // los modelos se van bajando de uno en uno
    if (typeof document !== 'undefined') for (const id of this.low ? CUERPOS : TODOS) if (!adminPrefs.isOff(interruptor(id === NINO ? MUJER : id)) && !cargaPeaton(id)) break;
    if (cam) { cam.updateMatrixWorld(); _v.multiplyMatrices(cam.projectionMatrix, _i.copy(cam.matrixWorld).invert()); }
    const seVe = (x, y, z) => { if (!cam) return true; _p.set(x, y + 0.9 * k, z).applyMatrix4(_v); return _p.z < 1 && Math.abs(_p.x) < 1.15 && Math.abs(_p.y) < 1.4; };
    for (const cr of multitudes) for (let i = 0; i < cr.n; i++) {
      const h = cr.owners[i], q = h.lp; if (!q || !h.posed) continue;
      const d = Math.hypot(q[0] - px, q[2] - pz);
      if (h.m3) {
        const c = h.m3.cuerpo; if (!c || !c.m || this.gente.indexOf(c) < 0) continue;
        const L = h.look;
        if (c.nino || c.de || ocupada(h)) { puestos.push([q[0], q[2], c.id, L.shirt]); continue; }
        if (d > R * 1.3 || (c.variante && adminPrefs.isOff(interruptor(c.id === NINO ? MUJER : c.id)) && !seVe(q[0], q[1], q[2]))) { this.suelta(cr, h); continue; }
        puestos.push([q[0], q[2], c.id, c.variante ? L.shirt : null]); lista.push([d, cr, h, true]);
      } else if (d < R && !h.id3 && !h.look.propio && !ocupada(h)) lista.push([d, cr, h, false]);
    }
    lista.sort((a, b) => a[0] - b[0]);
    let ult = lista.length - 1;
    for (let n = 0; n < lista.length; n++) {
      const [d, cr, h, ya] = lista[n], q = h.lp;
      if (ya) continue;
      if (!(this.t0 < 8 || d > 30 * k || cr.t - h.nace < 0.8 || !seVe(q[0], q[1], q[2]))) continue;
      if (!this.libres.length) { // no hay cuerpos: se lo cede el más lejano, si está bastante más lejos
        while (ult > n && !lista[ult][3]) ult--;
        if (ult <= n || lista[ult][0] < d + 12) break;
        this.suelta(lista[ult][1], lista[ult][2]); ult--;
      }
      this.varia(cr, h, puestos);
    }
  }
  // le pone a esta persona su variante: de los cuerpos que le quedan, el que menos se repita alrededor
  varia(cr, h, puestos = []) {
    const L = h.look, x = h.lp[0], z = h.lp[2], k = gente.k / LOW;
    let mejor = null, menos = Infinity;
    cuerpos(L).forEach((id, i) => {
      if (h.sinGua && /guayabera/.test(id)) return; // quien maneja otra cosa que no es un taxi
      if (adminPrefs.isOff(interruptor(id === NINO ? MUJER : id)) || !cargaPeaton(id)) return;
      let p = i * 0.55;
      for (const o of puestos) if (o[2] === id) { const d = Math.hypot(o[0] - x, o[1] - z) / k; if (d < 14) p += (1 - d / 14) * (o[3] && parecidos(o[3], L.shirt) ? 3 : 1.2); }
      if (p < menos) { menos = p; mejor = id; }
    });
    if (!mejor) return false;
    const iguales = puestos.filter((o) => o[2] === mejor && o[3] && Math.hypot(o[0] - x, o[1] - z) < 12 * k).map((o) => o[3]);
    if (iguales.some((c) => parecidos(c, L.shirt)) && cambiaCamiseta(L, iguales)) cr.paint(h.i, L);
    if (!this.viste(h, mejor, true)) return false;
    repite(cr, h); puestos.push([x, z, mejor, L.shirt]);
    return true;
  }
  suelta(cr, h) { h.m3.quita(); h.m3 = null; repite(cr, h); }
  // la mujer con el niño de la mano: los dos asas a la vez, o nada
  pareja(crowd, x, z, sector, side, peds, rnd = Math.random) {
    if (adminPrefs.isOff(interruptor(MUJER)) || !this.hayLugar(MUJER, x, z, peds)) return null;
    const w = Object.fromEntries(kindWeights(sector));
    if (!(w.woman > 0 && w.kid > 0)) return null; // en este sector no salen mujeres o niños (panel de administración)
    return this.formaPareja(crowd, side >= 0 ? 1 : -1, rnd);
  }
  // si no anda ninguna cerca, cada tanto un peatón lejano le cede su lugar (con la calle llena casi no sale gente nueva)
  trae(T, px, pz, dt, sectorDe) {
    if ((this.faltan = (this.faltan ?? 1.5) - dt) > 0) return null;
    this.faltan = 9 + Math.random() * 9;
    if (T.peds.some((p) => p.nino)) return null;
    const lista = T.peds.map((p, i) => [p, i]).filter(([p]) => !p.dog && !p.story && !p.fi && !(p.down > 0) && !p.via && p.edge.drive && !p.edge.steps && Math.abs(p.side) > 2 && Math.hypot(p.pos.x - px, p.pos.z - pz) > 45);
    if (!lista.length) return null;
    const p = lista[Math.floor(Math.random() * lista.length)][0], s = sectorDe(p.pos.x, p.pos.z), h0 = p.h, id0 = h0.id3;
    h0.id3 = null; const par = this.pareja(T.crowd, p.pos.x, p.pos.z, s, p.side, T.peds); h0.id3 = id0;
    if (!par) return null;
    T.crowd.remove(h0);
    if (T.poses) T.poses.corta(p); // si estaba en un gesto, lo suelta: ahora lleva a su hijo de la mano
    p.h = par.h; p.nino = par.nino; p.speed = 1.05 + Math.random() * 0.12; p.scare = 0;
    this.carril(p, true); this.ponNino(p, T.crowd, T.world);
    return p;
  }
  formaPareja(crowd, lado = 1, rnd = Math.random) {
    const a = cargaPeaton(MUJER), b = cargaPeaton(NINO);
    if (!a || !b || this.libres.length < 2 || crowd.n + 2 > crowd.cap) return null;
    const h = crowd.add(randomLook(rnd, { kind: 'woman' })), n = crowd.add(randomLook(rnd, { kind: 'kid' }));
    this.viste(h, MUJER); this.viste(n, NINO);
    const A = h.m3.cuerpo, B = n.m3.cuerpo;
    A.nino = B; B.de = A; A.lado = lado; B.alQuitar = () => crowd.remove(n);
    return { h, nino: { h: n, lado, x: 0, z: 0, f: 1 } };
  }
  // los dos ocupan más vereda: ella va más cerca del filo, y el niño por donde camina la demás gente
  carril(p, mueve) {
    if (!p.edge.drive) return;
    const antes = p.side; p.side = (antes < 0 ? -1 : 1) * (p.edge.w / 2 + 0.85);
    if (mueve) { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz) || 1, d = p.side - antes; p.pos.x -= (dz / l) * d; p.pos.z += (dx / l) * d; }
  }
  // el niño, al lado de ella (T: traffic.js). Si a ese lado hay un muro o un poste, se arrima y va medio paso atrás
  ponNino(p, crowd, world) {
    const n = p.nino, k = gente.k / LOW, fx = Math.cos(p.heading), fz = Math.sin(p.heading), y = (x, z) => heightAt(x, z) + (world.pisoY ? world.pisoY(x, z) : 0);
    const en = (f) => { const s = SEP * k * f, at = SEP * k * (1 - f) * 0.9; n.x = p.pos.x - fz * n.lado * s - fx * at; n.z = p.pos.z + fx * n.lado * s - fz * at; };
    en(1);
    const cerca = 0.5 * k; // las columnas de los soportales salen medio metro de la pared
    const quiere = world.blocked && (world.blocked(n.x, n.z) || world.blocked(n.x - fz * n.lado * cerca, n.z + fx * n.lado * cerca)) ? 0.62 : 1;
    n.f += Math.max(-0.06, Math.min(0.03, quiere - n.f)); if (n.f < 1) en(n.f);
    crowd.pose(n.h, n.x, y(n.x, n.z), n.z, p.heading, p.swing, p.bob);
  }
  // ¿viene un carro hacia ellos (o hacia un niño que anda solo)? Devuelve hacia dónde y a qué velocidad quitarse, o null. Con tiempo se apartan
  // caminando rápido; si es de repente, de un salto: el carro nunca llega a tocarlos
  esquiva(p, vehicles, world) {
    const n = p.nino || p.pos, k = gente.k / LOW, cx = (p.pos.x + n.x) / 2, cz = (p.pos.z + n.z) / 2, r = Math.hypot(p.pos.x - n.x, p.pos.z - n.z) / 2 + 0.35 * k;
    let sx = 0, sz = 0, peor = 0;
    for (const v of vehicles) {
      const vs = v.absSpeed;
      if (vs < 1 || Math.abs(v.lift || 0) >= 1.5) continue;
      const ox = cx - v.pos.x, oz = cz - v.pos.z;
      if (Math.abs(ox) > 60 || Math.abs(oz) > 60) continue;
      const ux = v.vel.x / vs, uz = v.vel.z / vs, L = v.t.L / 2 + r, W = v.t.W / 2 + r + 0.45, along = ox * ux + oz * uz, lat = oz * ux - ox * uz;
      if (along < -L || along > L + vs * 1.7 + 1.5 || Math.abs(lat) > W) continue;
      let lado = lat >= 0 ? 1 : -1, falta = W - Math.abs(lat);
      const libre = (s, m) => !(world.blocked && world.blocked(cx - uz * s * m, cz + ux * s * m));
      if (!libre(lado, falta) && libre(-lado, W + Math.abs(lat))) { lado = -lado; falta = W + Math.abs(lat); }
      const vel = Math.min(14, Math.max(1.8, (falta / Math.max(0.1, (along - L) / vs)) * 1.25));
      if (vel > peor) { peor = vel; sx = -uz * lado; sz = ux * lado; }
    }
    return peor ? { x: sx, z: sz, v: peor } : null;
  }
}
// la persona de la multitud, con el tamaño y los gestos que le quedan a su modelo (sin celular, paraguas ni bolso: no los tiene)
function lookDe(L, id, m) {
  const varia = PEATONES3D[id].par || PEATONES3D[id].con ? 1 : 0.975 + L.seed * 0.05;
  Object.assign(L, { scale: (m.mide / (m.alto * LOW)) * varia, wide: 1, stoop: 0, belly: 0, acc: null, phone: false, walkText: false, holdStrap: false, pace: 1, dressed: true, idles: PEATONES3D[id].par || PEATONES3D[id].con ? ['rest'] : ['rest', 'look'] });
}
// qué modelo le va a esta persona, según cómo la vistió la zona donde salió (ropa.js)
export function elige(L, rnd = Math.random) {
  if (L.kind === 'kid' || L.oficio === 'jugos') return null;
  const largo = !(L.hem > 0.2 && L.hem < 1.2), gorra = L.hat === 'cap', equipo = L.pat === PAT.BARCELONA || L.pat === PAT.EMELEC || L.pat === PAT.ECUADOR;
  if (L.kind === 'teen') return !L.fem && gorra && largo && !equipo && rnd() < 0.08 ? 'nengoso' : null;
  if (L.indig) return L.fem && L.longSkirt && rnd() < 0.5 ? 'indigena-anaco' : null;
  if (L.kind === 'man') {
    if (L.oficio === 'cnel') return rnd() < 0.5 ? 'trabajador-cnel' : null;
    if (L.pat === PAT.BARCELONA) return 'hincha-barcelona';
    if (L.pat === PAT.EMELEC) return 'hincha-emelec';
    if (L.pat === PAT.TRAJE) return rnd() < 0.5 ? 'joven-terno' : null;
    if (L.pat === PAT.GUAYABERA || (L.hairStyle === 'none' && !L.hat)) return rnd() < 0.4 ? 'calvo-guayabera' : null;
    if (gorra && largo && !equipo && rnd() < 0.1) return 'nengoso';
    return L.pat !== PAT.ECUADOR && rnd() < 0.3 ? 'hombre-afroecuatoriano' : null;
  }
  if (!L.fem) return L.pat === PAT.GUAYABERA || rnd() < 0.3 ? (L.pat === PAT.GUAYABERA && L.hairStyle === 'none' && !L.hat && rnd() < 0.5 ? 'calvo-guayabera' : 'hombre-mayor-guayabera') : null;
  if (equipo) return null;
  if (L.skirt) return rnd() < 0.7 ? 'senora-vestido' : null;
  const r = rnd();
  if (L.kind === 'old') return r < 0.5 ? 'senora-cartera' : r < 0.6 ? 'senora-vestido' : null;
  if (L.slim) return r < 0.4 ? 'mujer-atletica' : null;
  return r < 0.15 ? 'senora-vestido' : r < 0.4 && largo ? 'mujer-trenzas' : r < 0.5 ? 'senora-cartera' : null;
}
