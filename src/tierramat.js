// Caminos de tierra: el material. Barro que se secó con las huellas de las llantas marcadas: dos huellas hondas con el
// dibujo del labrado, huellas viejas medio borradas, barro partido, piedritas, polvo y monte seco en las orillas y a
// ratos en el medio. Una lámina en gris (public/tierra/huellas.webp, la dibuja pipeline/genera-tierra.py) trae la altura
// y el tono; aquí se saca el relieve una sola vez, al ver el primer camino. Es una malla por cuadro del mapa y recibe lo
// mismo que el resto del suelo: sombras, nubes, faroles y lluvia (en las huellas hondas se queda el agua).
import * as THREE from 'three';
import { Tierra, ponerTierra, esTierra } from './tierra.js';
import { SURF, noiseTexture } from './superficies.js';
import { patchWet } from './lluvia.js';
import { patchLamps } from './noche.js';
import { patchMaterial } from './look.js';

export { esTierra };

const ANCHO = 6, LARGO = 12;       // m que mide cada tramo de la lámina
const LO = -0.085, HI = 0.075;     // m: los mismos de genera-tierra.py
const PEND = 1.4;                  // pendiente más grande que se guarda
const lin = (c) => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };

const VERT_PARS = /* glsl */ `
attribute vec4 aTierra; // hacia dónde va el camino (x, z), cuánto se ve, medio ancho
uniform vec2 uGyeSO;
varying vec4 vTie;
varying vec2 vTieUV, vTieW;
`;
const VERT = /* glsl */ `#include <project_vertex>
  vTie = aTierra; vTieUV = uv;
  vTieW = (modelMatrix * vec4(transformed, 1.0)).xz - uGyeSO;
`;
const FRAG_PARS = /* glsl */ `
uniform sampler2D uTierra, uGyeSurf;
uniform float uTieQ;
uniform vec2 uGyeSO;
varying vec4 vTie;
varying vec2 vTieUV, vTieW;
vec3 tieN;
float tieH, tieK, tieU, tieMed; // altura, cuál de los dos tramos toca, u ya corrida, ruido mediano
vec2 tieDx, tieDy;
// un tramo de la lámina: 0 el de las dos huellas, 1 el de las huellas cruzadas
vec4 tieLee(float u, float v, float cual) {
  return textureGrad(uTierra, vec2((clamp(u / ${ANCHO.toFixed(1)}, -0.492, 0.492) + 0.5 + cual) * 0.5, v / ${LARGO.toFixed(1)}), tieDx, tieDy);
}
`;
const COLOR = /* glsl */ `#include <color_fragment>
{
  vec4 gA = texture2D(uGyeSurf, vTieW * 0.0625), gB = texture2D(uGyeSurf, vTieW.yx * 0.015625 + vec2(0.37, 0.11)), gC = texture2D(uGyeSurf, vTieW * 0.5);
  float des = texture2D(uGyeSurf, vTieW * 0.171875 + 0.2).g - 0.5; // para que la orilla no salga en ondas parejas
  float med = gA.g - 0.5, gran = gB.g - 0.5;
  // las huellas no van a cordel: se corren unos centímetros a trechos largos
  float u = vTieUV.x + gran * 0.45, v = vTieUV.y, au = abs(u);
  float k = smoothstep(-0.05, 0.05, gran * 0.55 + med * 0.75);
  if (uTieQ < 0.5) k = 0.0;
  // casi siempre toca uno solo de los dos tramos: el otro ni se lee
  vec2 esc = vec2(${(0.5 / ANCHO).toFixed(6)}, ${(1 / LARGO).toFixed(6)});
  tieDx = dFdx(vec2(u, v)) * esc; tieDy = dFdy(vec2(u, v)) * esc;
  vec4 T = vec4(0.0);
  if (k < 0.999) T += tieLee(u, v, 0.0) * (1.0 - k);
  if (k > 0.001) T += tieLee(u, v + 5.0, 1.0) * k;
  tieH = T.b; tieK = step(0.5, k); tieU = u; tieMed = med;
  vec2 pend = (T.rg * 2.0 - 1.0) * ${PEND.toFixed(2)};
  float tono = T.a + 0.42 * gran + 0.26 * med + 0.16 * (gC.r - 0.5);
  vec3 c = mix(${lin('#6b5a47')}, ${lin('#ab977a')}, smoothstep(0.0, 0.55, tono));
  c = mix(c, ${lin('#d2c3a6')}, smoothstep(0.5, 1.05, tono));
  // de a trechos la tierra tira a rojiza o a gris ceniza
  c *= mix(vec3(1.05, 0.98, 0.90), vec3(0.97, 0.99, 1.02), smoothstep(-0.18, 0.18, gran - 0.4 * med));
  // monte bajo: en el lomo del medio a ratos, y en las orillas
  float brizna = gC.b - 0.5, ori = vTie.w - 0.15 - au + med * 1.1 + des * 1.3;
  float medio = smoothstep(0.46, 0.12, au + 0.25 * (gC.g - 0.5)) * smoothstep(0.02, 0.16, gran * 0.8 - med * 0.7 + brizna * 0.15);
  float verde = max(medio * 0.75, 0.8 * smoothstep(0.35, -0.5, ori)) * smoothstep(-0.16, 0.10, brizna + 0.25 * (T.a - 0.5));
  vec3 monte = mix(${lin('#857c4c')}, ${lin('#b9a873')}, clamp(0.5 + 1.6 * med + 0.9 * brizna, 0.0, 1.0));
  c = mix(c, monte * (0.85 + 0.6 * brizna), verde * 0.8);
  pend *= 1.0 - 0.5 * verde;
  diffuseColor.rgb = c;
  // la orilla se deshace en terrones, no es una raya
  float fin = vTie.w + 0.42 - abs(vTieUV.x) + med * 0.9 + des * 1.3 + (gC.g - 0.5) * 0.15 + (gC.r - 0.5) * 0.30;
  float al = smoothstep(-0.05, 0.62, fin + 0.35 * (gC.r - 0.5)) * smoothstep(0.9, 0.62, abs(vTieUV.x) - vTie.w);
  // en las puntas y sobre el asfalto se riega: primero se pierde lo hondo y quedan los terrones
  float q = vTie.z * 2.1 - 0.95 + (gC.r - 0.5) * 0.9 + (gC.g - 0.5) * 0.7 + (T.b - 0.5) * 0.8;
  al *= mix(smoothstep(0.12, 0.6, q), 1.0, step(0.999, vTie.z));
  diffuseColor.a *= al;
  if (diffuseColor.a < 0.01) discard;
  vec2 t = normalize(vTie.xy);
  tieN = -(pend.x * vec3(-t.y, 0.0, t.x) + pend.y * vec3(t.x, 0.0, t.y)); // cuánto se inclina, en el mundo
}`;
const NORMAL = /* glsl */ `#include <normal_fragment_maps>
float tieCh = uWet > 0.003 ? gyeCharco(vTieW + uGyeSO, uWet) : 0.0; // el agua de los charcos es lisa: no se ve el relieve de abajo
tieN *= 1.0 - tieCh;
normal = normalize(normal + (viewMatrix * vec4(tieN, 0.0)).xyz);`;
// el filo de la huella le hace sombra al fondo cuando el sol está bajo (solo en calidad alta)
const LUZ = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
if (uTieQ > 1.5 && vViewPosition.z < 30.0) { // de lejos no se nota
  vec3 sol = transpose(mat3(viewMatrix)) * directionalLights[0].direction;
  vec2 t = normalize(vTie.xy), d = vec2(dot(sol.xz, vec2(-t.y, t.x)), dot(sol.xz, t)) / max(sol.y, 0.22);
  float sv = vTieUV.y + 5.0 * tieK;
  float h1 = tieLee(tieU + d.x * 0.03, sv + d.y * 0.03, tieK).b - tieH, h2 = tieLee(tieU + d.x * 0.06, sv + d.y * 0.06, tieK).b - tieH;
  float s = smoothstep(30.0, 20.0, vViewPosition.z), hh = max(h1 * ${(HI - LO).toFixed(3)} - 0.03, h2 * ${(HI - LO).toFixed(3)} - 0.06);
  reflectedLight.directDiffuse *= 1.0 - 0.55 * s * smoothstep(-0.012, 0.012, hh);
}
#endif
#include <lights_fragment_end>`;
// con la lluvia, lo hondo de las huellas se llena de agua que refleja el cielo
const AGUA = /* glsl */ `
if (uWet > 0.05) {
  float nivel = 0.30 + 0.16 * uWet + tieMed * 0.35;
  float agua = smoothstep(nivel, nivel - 0.07, tieH) * min(1.0, uWet * 1.5) * smoothstep(0.5, 0.9, diffuseColor.a) * (1.0 - tieCh);
  float f = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
  outgoingLight = mix(outgoingLight, outgoingLight * 0.45 + uWetSky * (0.14 + 0.6 * f), agua);
}
#include <opaque_fragment>`;

const BASE_KEY = THREE.Material.prototype.customProgramCacheKey;
function chain(m, fn, key) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey !== BASE_KEY ? m.customProgramCacheKey.bind(m) : () => prev.toString();
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); fn(sh); };
  m.customProgramCacheKey = () => prevKey() + '|' + key;
  m.needsUpdate = true;
}

const U = { uTierra: { value: null }, uTieQ: { value: 1 } };
let _mat = null;

function textura(data, w, h, tier) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = tier >= 2 ? 4 : tier === 1 ? 2 : 1;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
// Lee la lámina y saca el relieve, de a pocos para que no se trabe el juego. En el teléfono, a la mitad de tamaño.
function cargar(tier) {
  const dedo = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const listo = (t) => { U.uTierra.value = t; if (_mat) _mat.visible = true; };
  const liso = () => listo(textura(new Uint8Array([128, 128, 140, 130]), 1, 1, 0)); // sin lámina: tierra lisa
  if (typeof Image === 'undefined') return liso();
  const img = new Image();
  img.onerror = liso;
  img.onload = () => {
    const w = tier >= 2 || (tier === 1 && !dedo) ? img.width : img.width >> 1, h = w; // la mitad de arriba: altura; la de abajo: tono
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h * 2;
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) return liso();
    g.drawImage(img, 0, 0, w, h * 2);
    const out = new Uint8Array(w * h * 4), px = (ANCHO * 2) / w, FILAS = 128, medio = w >> 1;
    const f = (HI - LO) / 255 / (2 * px) / PEND;
    let y = 0;
    const paso = () => {
      const n = Math.min(FILAS, h - y), arr = (y + h - 1) % h, aba = (y + n) % h;
      const c = g.getImageData(0, y, w, n).data, a0 = g.getImageData(0, arr, w, 1).data, b0 = g.getImageData(0, aba, w, 1).data, t = g.getImageData(0, y + h, w, n).data;
      for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4, q = ((y + j) * w + i) * 4;
        const iz = i % medio ? c[o - 4] : c[o], de = (i + 1) % medio ? c[o + 4] : c[o];
        const ar = j ? c[o - w * 4] : a0[i * 4], ab = j < n - 1 ? c[o + w * 4] : b0[i * 4];
        out[q] = 128 + Math.max(-127, Math.min(127, (de - iz) * f * 127));
        out[q + 1] = 128 + Math.max(-127, Math.min(127, (ab - ar) * f * 127));
        out[q + 2] = c[o]; out[q + 3] = t[o];
      }
      y += n;
      if (y < h) setTimeout(paso, 0); else listo(textura(out, w, h, tier));
    };
    paso();
  };
  img.src = './tierra/huellas.webp';
}

function material(tier) {
  U.uTieQ.value = tier;
  if (_mat) return _mat;
  const m = _mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.name = 'tierra';
  m.visible = false; // hasta que esté la lámina
  cargar(tier);
  chain(m, (sh) => {
    SURF.uGyeSurf.value = noiseTexture();
    Object.assign(sh.uniforms, U, { uGyeSurf: SURF.uGyeSurf, uGyeSO: SURF.uGyeSO });
    sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <project_vertex>', VERT);
    sh.fragmentShader = FRAG_PARS + sh.fragmentShader
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <lights_fragment_end>', LUZ);
  }, 'gye-tierra-2');
  patchWet(m, true, 0.42); // la tierra mojada se oscurece más que el asfalto
  patchLamps(m);
  chain(m, (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', AGUA); }, 'gye-tierra-agua-2');
  patchMaterial(m);
  return m;
}

const PASTO = ['#b5a368', '#c4b27a', '#a39658', '#cdbb88', '#8f8c50'].map((c) => new THREE.Color(c));
// matas de monte seco: unas hojas sueltas, en la malla del suelo (no cuestan otra llamada de dibujo)
function matas(flat, lista) {
  for (const [x, y, z, a, b] of lista) {
    const c = PASTO[Math.floor(a * 4.99)], n = 8 + Math.floor(b * 6), alto = 0.12 + 0.24 * a * b + 0.10 * b;
    for (let i = 0; i < n; i++) {
      const q = Math.abs(Math.sin(i * 7.1 + b * 40)), g = i * 2.4 + a * 6.283 + q, l = 0.45 + 0.55 * q, dx = Math.cos(g), dz = Math.sin(g), r = (0.02 + 0.13 * Math.abs(Math.sin(i * 3.7 + a * 20))) * (0.6 + b), w = 0.010 + 0.008 * a, cae = 0.15 + 0.55 * Math.abs(Math.sin(i * 5.3 + a * 9));
      const px = x + dx * r, pz = z + dz * r, h = alto * l;
      const v0 = flat.vert(px - dz * w, y - 0.02, pz + dx * w, 0, 1, 0, c), v1 = flat.vert(px + dz * w, y - 0.02, pz - dx * w, 0, 1, 0, c);
      const v2 = flat.vert(px + dx * h * cae, y + h, pz + dz * h * cae, 0, 1, 0, c);
      flat.idx.push(v0, v1, v2, v0, v2, v1);
    }
  }
}

// malla de los caminos de tierra de un cuadro del mapa; el monte de las orillas va a `flat`
export function mallaTierra(caminos, { plano, hfn, flat, calidad = 1, libre }) {
  const t = ponerTierra(new Tierra(), caminos, plano, hfn, { matas: calidad >= 2 ? 1 : calidad === 1 ? 0.5 : 0, libre });
  if (flat) matas(flat, t.matas);
  if (t.empty) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t.uv, 2));
  g.setAttribute('aTierra', new THREE.Float32BufferAttribute(t.dat, 4));
  g.setIndex(t.count > 65535 ? new THREE.Uint32BufferAttribute(t.idx, 1) : new THREE.Uint16BufferAttribute(t.idx, 1));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material(calidad));
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.renderOrder = -1; // antes que lo demás transparente, después de los detalles del asfalto
  m.name = 'tierra';
  m.userData.walk = true; // se pisa (suelo.js)
  return m;
}
