// La parte de los faros (faros.js) que va en los materiales: los datos que comparten y lo que se les agrega. Va aparte para
// que fx.js y look.js la usen sin traerse el resto del juego.
import * as THREE from 'three';

export const RAYOS = 64, ABRE = 1.15; // por haz; los rayos cubren un poco más que su ancho
export const MAX = 16; // haces a la vez
const v4 = () => Array.from({ length: MAX }, () => new THREE.Vector4());
// por rayo, a qué distancia choca contra un carro (tapa toda la luz) y contra una persona o una moto (flacas: tapan una parte)
export const filas = new Float32Array(RAYOS * MAX * 2).fill(1e3);
// uFarP: el foco (x, y, z) y cuánto sube la calle por metro. uFarD: hacia dónde (x, z) y el medio ancho del haz, a + b·avance.
// uFarK: el largo, la fuerza (ya con la noche), y dónde está su lámina (x, z), para que ella encuentre su fila
export const FAROS = { uFarN: { value: 0 }, uFarP: { value: v4() }, uFarD: { value: v4() }, uFarK: { value: v4() }, uFarT: { value: null } };
// la textura nace la primera vez que hace falta
export function sube() {
  let t = FAROS.uFarT.value;
  if (!t) { t = FAROS.uFarT.value = new THREE.DataTexture(filas, RAYOS, MAX, THREE.RGFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  t.needsUpdate = true;
}

const COMUN = /* glsl */ `
uniform int uFarN;
uniform highp sampler2D uFarT;
// cuánta luz pasa por el rayo s a la distancia x: todo hasta donde choca, y se apaga entre ahí + ini y ahí + fin
float gyePasa(int fila, float s, float x, float ini, float fin) {
  float q = clamp((s / ${ABRE.toFixed(2)} * 0.5 + 0.5) * ${RAYOS.toFixed(1)} - 0.5, 0.0, ${(RAYOS - 1.001).toFixed(3)});
  int i = int(q);
  vec4 o = vec4(texelFetch(uFarT, ivec2(i, fila), 0).rg, texelFetch(uFarT, ivec2(i + 1, fila), 0).rg);
  vec4 t = smoothstep(o + ini, o + fin, vec4(x));
  vec2 d = max(vec2(0.0), x - o.yw); // pegado a los pies no pasa nada (la luz del piso no les sube a los zapatos); más atrás
  t.yw *= mix(vec2(1.0), 0.5 * exp(-d / 5.0), smoothstep(1.1, 2.3, d)); // la alcanzan los dos focos y su sombra se va borrando
  vec2 v = (1.0 - t.xz) * (1.0 - t.yw);
  return mix(v.x, v.y, fract(q));
}
`;

// ---------- la lámina del piso (fx.js) ----------
export const PISO_V = /* glsl */ `
uniform int uFarN;
uniform vec4 uFarK[${MAX}];
flat varying vec3 vFar; // fila (o -1), largo y cuánto pesa
`;
export const PISO_BUSCA = /* glsl */ `
vFar = vec3(-1.0, 1.0, 0.0);
for (int i = 0; i < uFarN; i++) if (distance(uFarK[i].zw, modelMatrix[3].xz) < 0.05) vFar = vec3(float(i), abs(uFarK[i].x), uFarK[i].y);
`;
export const PISO_F = COMUN + 'flat varying vec3 vFar;\n';
export const PISO_APLICA = /* glsl */ `
if (vFar.x > -0.5) {
  float t = 1.0 - vMapUv.y;
  diffuseColor.rgb *= mix(1.0, gyePasa(int(vFar.x + 0.5), (vMapUv.x - 0.5) / (0.12 + 0.38 * t), t * vFar.y, 0.0, 0.7), min(1.0, vFar.z * 3.0));
}
`;

// ---------- lo que recibe la luz (look.js) ----------
export const RECIBE_F = COMUN + /* glsl */ `
uniform vec4 uFarP[${MAX}];
uniform vec4 uFarD[${MAX}];
uniform vec4 uFarK[${MAX}];
vec3 gyeFaros(vec3 alb, vec3 w, vec3 n) {
  float e = 0.0;
  for (int i = 0; i < uFarN; i++) {
    vec4 P = uFarP[i], D = uFarD[i], K = uFarK[i];
    vec2 d = w.xz - P.xz;
    float x = dot(d, D.xy), R = K.x * 1.35;
    if (x < 0.05 || x > R) continue;
    float l = dot(d, vec2(-D.y, D.x)), s = l / (D.z + D.w * x);
    if (abs(s) > 1.12) continue;
    float h = w.y - P.y - P.w * x; // sobre (o bajo) la altura de los faros
    float al = 1.7 + 0.05 * x;
    if (h > al * 2.4 || h < -3.0) continue;
    float li = clamp(l, -0.6, 0.6); // los dos focos: el punto de la trompa que queda más cerca
    vec3 L = vec3(P.x - D.y * li, P.y, P.z + D.x * li) - w;
    float nl = (dot(n, normalize(L)) + 0.12) / 1.12;
    if (nl <= 0.0) continue;
    float k = nl * pow(1.0 - x / R, 1.6) * smoothstep(0.0, 0.5, x) * (1.0 - smoothstep(0.35, 1.1, abs(s)));
    if (h > 0.0) k *= exp(-h * h / (al * al));
    e += k * K.y * gyePasa(i, s, x, 0.9, 2.2);
  }
  vec3 r = alb * vec3(1.0, 0.92, 0.75) * e * 1.5;
  return r / (1.0 + 0.45 * r); // tope suave: un carro blanco pegado a los faros no se quema
}
`;
export const RECIBE_APLICA = /* glsl */ `
if (uFarN > 0) outgoingLight += gyeFaros(diffuseColor.rgb, cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition), inverseTransformDirection(normalize(normal), viewMatrix));
#include <opaque_fragment>`;
