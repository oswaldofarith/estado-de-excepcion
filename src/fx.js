// Materiales compartidos que cambian con la hora: focos que se encienden, charcos de luz
// en el piso y conos de los faros de los carros. Todo es "luz falsa" (sin luces reales),
// para que la noche cueste casi nada en el celular.
import * as THREE from 'three';
import { FAROS, PISO_V, PISO_BUSCA, PISO_F, PISO_APLICA } from './farosluz.js';

export const NIGHT = { value: 0 }; // 0 = día, 1 = noche cerrada
// calles mojadas (lluvia.js): cuánto está mojado el piso (0–1), cuánto llueve ahora (0–1) y un reloj para las ondas
export const WET = { uWet: { value: 0 }, uRain: { value: 0 }, uWetT: { value: 0 } };

function radialTex(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function beamTex() {
  // cono de luz de los faros: más intenso cerca del carro, se abre hacia adelante
  const W = 64, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / H; // 0 cerca del carro, 1 lejos
    const half = 0.12 + t * 0.38;
    const dx = Math.abs(x / W - 0.5);
    let a = Math.max(0, 1 - dx / half) * Math.pow(1 - t, 1.3) * Math.min(1, t * 8);
    a = Math.min(1, a * 1.2);
    const i = (y * W + x) * 4;
    img.data[i] = 255; img.data[i + 1] = 236; img.data[i + 2] = 190; img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// focos, ventanas de faroles, relojes: color propio + brillo que sube de noche
export const glowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffd58a', emissiveIntensity: 0 });
// luces de freno y faros traseros
export const tailMat = new THREE.MeshLambertMaterial({ color: '#a32020', emissive: '#ff2a1a', emissiveIntensity: 0 });
export const headMat = new THREE.MeshLambertMaterial({ color: '#fffbe0', emissive: '#fff4c8', emissiveIntensity: 0 });

const additive = (map, color) => new THREE.MeshBasicMaterial({
  map, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
});
// charco de luz bajo cada poste: blanco cálido (LED), suave y sin borde marcado, para que la calle
// se vea iluminada sin encandilar ni tapar lo que hay debajo
export const poolMat = additive(radialTex(128, [[0, 'rgba(255,232,196,0.62)'], [0.22, 'rgba(255,226,186,0.46)'], [0.5, 'rgba(255,214,168,0.2)'], [0.78, 'rgba(255,204,150,0.06)'], [1, 'rgba(255,200,140,0)']]), '#ffd6a6'); // sodio: cálido sobre la noche azul
// halo alrededor del foco (se ve desde arriba como un punto brillante)
export const haloMat = additive(radialTex(64, [[0, 'rgba(255,242,214,0.9)'], [0.2, 'rgba(255,226,180,0.45)'], [0.6, 'rgba(255,210,150,0.1)'], [1, 'rgba(255,200,120,0)']]), '#ffffff');
export const beamMat = additive(beamTex(), '#ffffff');

// Con la calle mojada, el charco de luz de cada poste se vuelve el reflejo del foco: una franja que tiembla,
// corrida hacia la cámara como en el asfalto de verdad. El centro y el tamaño del charco salen de las derivadas
// (sirve igual para las mallas fusionadas de los chunks y para las instancias de los lugares).
const POOL_WET_V = /* glsl */ `
varying vec3 vGyeWP;
`;
const POOL_WET_F = /* glsl */ `
uniform float uPoolNear;
uniform float uWet;
uniform float uRain;
uniform float uWetT;
varying vec3 vGyeWP;
float gyePH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gyePN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gyePH(i), gyePH(i + vec2(1.0, 0.0)), f.x), mix(gyePH(i + vec2(0.0, 1.0)), gyePH(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
const POOL_WET_APPLY = /* glsl */ `
#include <map_fragment>
{
  float ta = diffuseColor.a / max(opacity, 1e-3);
  vec3 lit = diffuseColor.rgb * ta;
  // cerca de la cámara la luz del piso la pinta el propio piso (noche.js: luz de los postes), así el
  // charco no tapa los pies de la gente ni lo que está parado encima; aquí solo se apaga el cuadro
  if (uPoolNear > 0.0) {
    vec2 gyeUx = dFdx(vMapUv), gyeUy = dFdy(vMapUv);
    float gyeDu = max(length(gyeUx), length(gyeUy));
    float gyeDp = max(length(dFdx(vGyeWP.xz)), length(dFdy(vGyeWP.xz)));
    float gyeSize = gyeDp / max(gyeDu, 1e-6); // ancho del cuadro en metros
    if (gyeSize > 4.5 && vGyeWP.y < cameraPosition.y + 2.0) lit *= smoothstep(uPoolNear - 8.0, uPoolNear, distance(vGyeWP.xz, cameraPosition.xz));
  }
  if (uWet > 0.01) {
    vec2 P = vGyeWP.xz;
    vec2 dPx = dFdx(P), dPy = dFdy(P), dUx = dFdx(vMapUv), dUy = dFdy(vMapUv);
    float det = dUx.x * dUy.y - dUy.x * dUx.y;
    if (abs(det) > 1e-9) {
      mat2 Pm = mat2(dPx, dPy);
      mat2 Ui = mat2(dUy.y, -dUx.y, -dUy.x, dUx.x) / det;
      mat2 J = Pm * Ui;
      vec2 c = P - J * (vMapUv - 0.5);
      float rad = length(J * vec2(0.5, 0.0));
      if (rad > 3.2) {
        // el foco está a ~0,6 del ancho del charco; su reflejo cae entre el poste y la cámara
        float hl = rad * 1.2;
        float hc = max(4.0, cameraPosition.y - vGyeWP.y);
        vec2 cam = cameraPosition.xz;
        vec2 ax = c - cam; float al = length(ax); ax = al > 0.01 ? ax / al : vec2(0.0, 1.0);
        vec2 R = cam + (c - cam) * hc / (hc + hl);
        vec2 d = P - R;
        float a = dot(d, ax), b = dot(d, vec2(-ax.y, ax.x));
        // reflejo ancho y difuso (el asfalto no es espejo): visto desde arriba casi redondo, solo se
        // alarga cuando la cámara mira de lado
        float gr = al / (al + hc);
        float W = 0.7 + rad * 0.16, L = max(W * 1.15, rad * (0.2 + 0.45 * gr));
        float ripple = 0.8 + 0.2 * gyePN(vec2(b * 0.8, a * 1.2 - uWetT * (1.5 + 3.0 * uRain)));
        float q = a * a / (L * L) + b * b / (W * W);
        float s = (0.65 * exp(-q) + 0.35 * exp(-q * 0.3)) * ripple;
        float edge = smoothstep(0.5, 0.36, max(abs(vMapUv.x - 0.5), abs(vMapUv.y - 0.5)));
#ifdef USE_COLOR
        vec3 tint = vec3(1.0);
#else
        vec3 tint = vec3(1.0, 0.86, 0.66);
#endif
        lit = lit * (1.0 + 0.45 * uWet) + diffuse * tint * s * edge * uWet * 0.75;
      }
    }
  }
  diffuseColor = vec4(lit, opacity);
}
`;
// El charco es un cuadro plano a la altura del poste; donde el piso de al lado queda un poco más alto (el
// parterre, el bordillo, la calzada de un paso a desnivel) lo tapaba y la luz se cortaba en línea recta. Cada
// vértice se acerca a la cámara por su propia visual: en la pantalla queda en el mismo sitio, pero se pinta
// encima de lo que esté hasta ~0,3 m más alto (más cuando la cámara mira casi de lado). Las paredes de verdad lo
// siguen tapando.
const POOL_LIFT = /* glsl */ `
#include <project_vertex>
{
  vec3 gyeUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  float gyeD = length(mvPosition.xyz);
  float gyeS = dot(-mvPosition.xyz / max(gyeD, 1e-3), gyeUp);
  float gyeB = clamp(0.32 / max(gyeS, 0.12), 0.45, 2.6);
  mvPosition.xyz *= max(0.05, 1.0 - gyeB / max(gyeD, 1e-3));
  gl_Position = projectionMatrix * mvPosition;
}
`;
export const POOL_NEAR = { value: 0 };
export function wetPool(m, key) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WET);
    sh.uniforms.uPoolNear = POOL_NEAR;
    sh.vertexShader = POOL_WET_V + sh.vertexShader.replace('#include <project_vertex>', POOL_LIFT).replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
#ifdef USE_INSTANCING
  vGyeWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vGyeWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
    sh.fragmentShader = POOL_WET_F + sh.fragmentShader.replace('#include <map_fragment>', POOL_WET_APPLY);
  };
  m.customProgramCacheKey = () => key;
}
wetPool(poolMat, 'gye-pool-wet-4');

// Faros: con la calle mojada el haz brilla más, y detrás de cada carro (u entre 2 y 3, ver haz.js)
// aparece el reflejo rojo de las luces de freno.
// El piso no es liso (bordillos, parterres, la vereda en una esquina): como en los charcos de los postes, el haz se pinta
// encima de lo que quede hasta ~0,3 m más alto. Aquí solo cambia la profundidad, no el dibujo, y junto al carro nada,
// para que la luz no se pinte sobre la trompa.
const BEAM_LIFT = /* glsl */ `
#include <project_vertex>
{
  float gyeT = uv.x > 1.5 ? uv.x - 2.0 : 1.0 - uv.y;
  float gyeD = max(length(mvPosition.xyz), 1e-3);
  float gyeS = dot(-mvPosition.xyz / gyeD, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float gyeB = clamp(0.3 / max(gyeS, 0.12), 0.3, 2.0) * smoothstep(0.0, 0.3, gyeT);
  gl_Position.z += projectionMatrix[3][2] * (1.0 / max(0.2, 1.0 - gyeB / gyeD) - 1.0);
}
`;
beamMat.side = THREE.DoubleSide; // en una bajada la malla se curva al revés (haz.js)
beamMat.forceSinglePass = true;
beamMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, WET);
  Object.assign(sh.uniforms, FAROS); // hasta dónde llega la luz en el piso: el primer carro o persona que tenga delante
  sh.vertexShader = PISO_V + sh.vertexShader.replace('#include <project_vertex>', BEAM_LIFT + PISO_BUSCA);
  sh.fragmentShader = 'uniform float uWet;\nuniform float uWetT;\n' + PISO_F + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
  if (vMapUv.x > 1.5) {
    float t = vMapUv.x - 2.0, y = (vMapUv.y - 0.5) * 2.0;
    // un resplandor rojo suave y corto, sin franjas: una mancha redonda que se apaga en unos 2 m detrás
    // del carro (el cuadro mide 8 m de largo y 3 m de ancho)
    float al = t * 8.0, ac = y * 1.5;
    float wob = 0.92 + 0.08 * sin(al * 2.0 - uWetT * 6.0);
    float k = exp(-pow(al / 1.9, 2.0) - pow(ac / 0.85, 2.0)) * smoothstep(1.0, 0.5, abs(y)) * smoothstep(0.0, 0.35, al) * wob * uWet * 0.75;
    diffuseColor = vec4(vec3(1.0, 0.09, 0.05) * k, opacity);
  } else {
    #include <map_fragment>
    diffuseColor.rgb *= 1.0 + 0.7 * uWet;
    ${PISO_APLICA}
  }`);
};
beamMat.customProgramCacheKey = () => 'gye-beam-wet-4';
// haz giratorio del faro del cerro
export const lighthouseMat = additive(beamTex(), '#fff3cf');

export const poolGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();

export function setNight(n) {
  NIGHT.value = n;
  glowMat.emissiveIntensity = n * 1.0;
  headMat.emissiveIntensity = 0.2 + n * 1.2;
  tailMat.emissiveIntensity = 0.15 + n * 0.9;
  poolMat.opacity = n * 0.6;
  haloMat.opacity = n * 0.55;
  beamMat.opacity = n * 0.55;
  lighthouseMat.opacity = n * 0.45;
  poolMat.visible = haloMat.visible = beamMat.visible = lighthouseMat.visible = n > 0.02;
}
