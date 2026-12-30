// La noche con vida: letreros de neón en bares, discotecas, restaurantes, hoteles, farmacias y tiendas
// (con su resplandor de color en la vereda y en la pared), ventanas que se prenden y se apagan según la hora
// (facades.js), faroles en fila sobre los puentes con su reflejo temblando en el río, y luz que sube
// por los monumentos.
//
// Todo es luz falsa (quads aditivos, sin luces reales), para que cueste casi nada en el celular.
// Los letreros salen de los puntos de OpenStreetMap (discotecas y bares con su nombre; restaurantes, hoteles,
// farmacias con un letrero genérico) y de locales al azar en los barrios; los textos genéricos son inventados.
import * as THREE from 'three';
import { enCerrada } from './cerradas.js';
import { NIGHT, WET, POOL_NEAR, poolMat, glowMat, wetPool } from './fx.js';
import { WIN } from './facades.js';
import { WATER } from './water.js';
import { PRIM, M } from './geom.js';
import { nearestEdge, distToEdge } from './graph.js';
import { pavingMaterial } from './adoquin.js';

// ---------------- atlas de letreros ----------------
const PINK = '#ff3fa4', CYAN = '#38e6ff', GREEN = '#46ff7c', RED = '#ff3b30', YELLOW = '#ffd23a', PURPLE = '#b45cff', ORANGE = '#ff8a1e', BLUE = '#3d7bff', WHITE = '#fff4e0';
const GENERIC = {
  club: [['DISCOTECA', PURPLE], ['SALSOTECA', PINK], ['KARAOKE', CYAN], ['DISCO BAR', BLUE]],
  bar: [['BAR', PINK], ['CERVEZA HELADA', YELLOW], ['KARAOKE', CYAN], ['BILLAR', GREEN], ['CÓCTELES', PURPLE], ['RESTOBAR', ORANGE]],
  food: [['PICANTERÍA', ORANGE], ['CEVICHERÍA', CYAN], ['ASADERO', RED], ['CHIFA', RED], ['PIZZERÍA', GREEN], ['MARISQUERÍA', BLUE], ['ENCEBOLLADOS', YELLOW], ['PARRILLADAS', ORANGE], ['ALMUERZOS', WHITE]],
  fast: [['HAMBURGUESAS', YELLOW], ['POLLO ASADO', ORANGE], ['SALCHIPAPAS', RED], ['HOT DOGS', PINK], ['PIZZA', GREEN]],
  cafe: [['CAFÉ', ORANGE], ['CAFETERÍA', WHITE], ['HELADOS', PINK], ['JUGOS', GREEN]],
  hotel: [['HOTEL', BLUE], ['HOSTAL', CYAN], ['HOTEL', RED]],
  pharma: [['+ FARMACIA', GREEN], ['24 HORAS', GREEN]],
  shop: [['ABIERTO', RED], ['24 HORAS', CYAN], ['LICORERÍA', PURPLE], ['TIENDA', YELLOW], ['BAZAR', PINK], ['PANADERÍA', ORANGE], ['CELULARES', BLUE], ['CABINAS', CYAN], ['PELUQUERÍA', PINK], ['MINIMARKET', GREEN], ['COMIDA TÍPICA', ORANGE], ['FERRETERÍA', WHITE], ['DEPÓSITO', YELLOW], ['BATIDOS', PINK]],
};
const KIND = {
  'amenity=nightclub': 'club', 'amenity=bar': 'bar', 'amenity=pub': 'bar', 'amenity=restaurant': 'food', 'amenity=fast_food': 'fast',
  'amenity=cafe': 'cafe', 'amenity=ice_cream': 'cafe', 'tourism=hotel': 'hotel', 'tourism=hostel': 'hotel', 'tourism=guest_house': 'hotel',
  'tourism=motel': 'hotel', 'amenity=pharmacy': 'pharma',
};
const NAMED = new Set(['club', 'bar']); // estos llevan su nombre de OSM en el letrero
const COLS = 4, ROWS = 16, SW = 256, SH = 64, MAX_SLOTS = COLS * ROWS;
const WHITE_C = new THREE.Color('#ffffff');
const NAME_COLORS = [PINK, CYAN, PURPLE, YELLOW, GREEN, ORANGE, BLUE, RED];

function drawSlot(g, i, text, color) {
  const x0 = (i % COLS) * SW, y0 = Math.floor(i / COLS) * SH;
  g.save();
  g.beginPath(); g.rect(x0, y0, SW, SH); g.clip();
  // marco de tubo
  g.lineJoin = 'round';
  g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 8; g.lineWidth = 3;
  g.globalAlpha = 0.55;
  g.strokeRect(x0 + 6, y0 + 6, SW - 12, SH - 12);
  g.globalAlpha = 1;
  // texto: tubo de color con el centro casi blanco
  let fs = 40;
  g.font = `bold ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const w = g.measureText(text).width;
  if (w > SW - 34) { fs = Math.floor(fs * (SW - 34) / w); g.font = `bold ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = x0 + SW / 2, cy = y0 + SH / 2 + 1;
  g.shadowBlur = 14; g.lineWidth = 5; g.strokeStyle = color;
  g.strokeText(text, cx, cy);
  g.shadowBlur = 4; g.fillStyle = color; g.fillText(text, cx, cy);
  g.shadowBlur = 0; g.globalAlpha = 0.65; g.fillStyle = '#ffffff'; g.lineWidth = 1.2; g.strokeStyle = '#ffffff';
  g.strokeText(text, cx, cy);
  g.restore();
}

// ---------------- materiales ----------------
const NEON_V = /* glsl */ `
attribute vec2 aF;
varying vec2 vUv;
varying vec2 vF;
varying float vFade;
void main() {
  vUv = uv; vF = aF;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vFade = smoothstep(520.0, 240.0, length(cameraPosition - wp.xyz));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const NEON_F = /* glsl */ `
uniform sampler2D map;
uniform float uNight;
uniform float uT;
varying vec2 vUv;
varying vec2 vF;
varying float vFade;
float nh(float x) { return fract(sin(x * 91.31) * 43758.5453); }
void main() {
  vec3 c = texture2D(map, vUv).rgb;
  float on = 1.0;
  if (vF.y > 1.5) on = step(0.32, fract(uT * 0.7 + vF.x)); // parpadea (ABIERTO)
  else if (vF.y > 0.5) { float t = floor(uT * 9.0 + vF.x * 40.0); on = 0.25 + 0.75 * step(0.2, nh(t)) * step(0.06, nh(t * 0.37 + 3.1)); } // tubo que falla
  float k = (0.08 + 1.55 * uNight) * on * vFade;
  gl_FragColor = vec4(c * k, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// reflejo de los faroles en el agua bajo los puentes: una franja que tiembla, en el punto donde se vería la
// imagen del foco desde la cámara (alto o bajo), alargada hacia la cámara
const STREAK_V = /* glsl */ `
attribute vec4 aL;
varying vec2 vUv;
varying vec3 vW;
varying float vK;
void main() {
  vec2 L = aL.xy; float hl = aL.z;
  float hc = max(cameraPosition.y, 1.5);
  vec2 C = cameraPosition.xz;
  vec2 d = L - C; float dist = max(length(d), 0.01);
  vec2 dir = d / dist;
  vec2 R = C + d * hc / (hc + hl);
  float len = aL.w > 0.5 ? 2.0 + dist * 0.035 : 4.0 + hl * 1.3 + dist * 0.06;
  float wid = aL.w > 0.5 ? 0.7 : 1.9;
  vec2 side = vec2(-dir.y, dir.x);
  vec2 p = R + dir * position.z * len + side * position.x * wid;
  vW = vec3(p.x, 0.06, p.y);
  vUv = vec2(position.x + 0.5, position.z + 0.5);
  vK = aL.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const STREAK_F = /* glsl */ `
uniform float uNight;
uniform float uT;
varying vec2 vUv;
varying vec3 vW;
varying float vK;
float sh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh(i), sh(i + vec2(1.0, 0.0)), f.x), mix(sh(i + vec2(0.0, 1.0)), sh(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float x = (vUv.x - 0.5) * 2.0, v = vUv.y;
  float s = sn(vec2(x * 1.6 + vW.x * 0.05, v * 15.0 - uT * 1.6 + vW.z * 0.03));
  float lines = 0.35 + 0.65 * smoothstep(0.3, 0.75, s);
  float shape = exp(-pow((x + 0.18 * sin(v * 8.0 + uT * 1.4 + vW.x)) * 2.3, 2.0)) * smoothstep(0.0, 0.25, v) * smoothstep(1.0, 0.7, v);
  float fade = smoothstep(700.0, 300.0, length(cameraPosition - vW));
  vec3 col = vK > 0.5 ? vec3(1.0, 0.92, 0.74) * 0.5 : vec3(1.0, 0.8, 0.5);
  gl_FragColor = vec4(col * shape * lines * uNight * 0.9 * fade, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// luz que sube por los monumentos desde los focos del piso
const FLOOD_V = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  #ifdef USE_COLOR
  vCol = color;
  #else
  vCol = vec3(0.8);
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FLOOD_F = /* glsl */ `
uniform float uNight;
uniform vec3 uC;
uniform float uH;
uniform float uR;
uniform vec3 uTint;
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
void main() {
  vec3 n = normalize(vN);
  vec2 rad = vW.xz - uC.xz; float rl = max(length(rad), 0.01);
  float side = max(0.0, dot(normalize(n.xz + vec2(1e-4)), rad / rl)) * (1.0 - abs(n.y));
  float up = max(0.0, n.y) * smoothstep(uR * 1.15, uR * 0.15, rl);
  float h = clamp((vW.y - uC.y) / uH, 0.0, 1.0);
  float k = (side * (1.25 - 0.8 * h) * (0.5 + 0.5 * smoothstep(uR * 1.3, uR * 0.3, rl)) + 0.16 * up * (1.0 - 0.7 * h)) * uNight;
  gl_FragColor = vec4(vCol * uTint * k * 0.62, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const floodMats = new Set();
// la llama monumentos.js al armar cada monumento; tint cambia el color de los focos (el Palacio Municipal se ilumina de azul)
const WARM = new THREE.Color(1.0, 0.86, 0.64);
export function floodlight(g, tint = WARM) {
  const meshes = [];
  g.updateMatrixWorld(true);
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.normal) return;
    if (o.userData.text || o.userData.noFlood) return; // los letreros ya traen su propia luz (y el vidrio no se ilumina)
    const m = o.material;
    if (m === glowMat) return;
    if (m && m.blending === THREE.AdditiveBlending) return;
    meshes.push(o);
    o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  if (!meshes.length || box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const mat = new THREE.ShaderMaterial({
    uniforms: { uNight: NIGHT, uC: { value: new THREE.Vector3(c.x, box.min.y, c.z) }, uH: { value: Math.max(3, sz.y) }, uR: { value: Math.max(3, Math.max(sz.x, sz.z) / 2) }, uTint: { value: new THREE.Color(tint) } },
    vertexShader: FLOOD_V, fragmentShader: FLOOD_F, vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  mat.visible = NIGHT.value > 0.02;
  mat.userData.root = g;
  floodMats.add(mat);
  for (const o of meshes) {
    const ov = new THREE.Mesh(o.geometry, mat);
    ov.matrixAutoUpdate = false;
    ov.matrix.copy(o.matrix);
    ov.renderOrder = 2;
    ov.userData.noDispose = true;
    (o.parent || g).add(ov);
  }
}
// suelta el material de los monumentos que ya se soltaron (al alejarse)
function pruneFlood(scene) {
  for (const m of floodMats) {
    let o = m.userData.root;
    while (o.parent) o = o.parent;
    if (o !== scene && m.userData.seen) { floodMats.delete(m); m.dispose(); }
    if (o === scene) m.userData.seen = true;
  }
}

// ---------------- la noche ----------------
const WIN_KEYS = [[0, 0.32], [1.5, 0.22], [3, 0.12], [5, 0.2], [6.5, 0.28], [17.5, 0.18], [18.5, 0.42], [19.5, 0.66], [22, 0.62], [23.5, 0.42], [24, 0.32]];
function winFrac(h) {
  for (let i = 0; i < WIN_KEYS.length - 1; i++) {
    const [a, va] = WIN_KEYS[i], [b, vb] = WIN_KEYS[i + 1];
    if (h >= a && h <= b) return va + (vb - va) * ((h - a) / (b - a || 1));
  }
  return 0.4;
}
const hashN = (x, z, s = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v); };


// ---------------- luz de los postes en el piso ----------------
// Los charcos de luz eran cuadros sumados a 25 cm del piso: tapaban los pies de la gente y la base de todo
// lo que estuviera parado debajo. Ahora, cerca de la cámara, la luz la pinta el piso mismo (calles, veredas,
// gradas, adoquines y la calzada de los pasos elevados) con los postes más cercanos; los cuadros solo quedan
// a lo lejos, donde no se nota. Cada poste: centro, radio y color (con su fuerza). Con lluvia, el mismo
// reflejo del foco corrido hacia la cámara que hacía el charco (fx.js).
const LAMPS_MAX = 32;
export const LAMP = {
  uLampP: { value: Array.from({ length: LAMPS_MAX }, () => new THREE.Vector4()) },
  uLampC: { value: Array.from({ length: LAMPS_MAX }, () => new THREE.Vector3()) },
  uLampN: { value: 0 },
  uLampNear: { value: 0 },
};
const LAMP_GLSL = /* glsl */ `
uniform vec4 uLampP[${LAMPS_MAX}];
uniform vec3 uLampC[${LAMPS_MAX}];
uniform int uLampN;
uniform float uLampNear;
uniform float uLampNight;
uniform float uLampWet;
uniform float uLampRain;
uniform float uLampT;
varying vec3 vGyeLW;
float gyeLH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gyeLN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gyeLH(i), gyeLH(i + vec2(1.0, 0.0)), f.x), mix(gyeLH(i + vec2(0.0, 1.0)), gyeLH(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 gyeLampLight(vec3 alb) {
  if (uLampN == 0 || uLampNight < 0.02) return vec3(0.0);
  vec2 P = vGyeLW.xz, cam = cameraPosition.xz;
  float near = 1.0 - smoothstep(uLampNear - 8.0, uLampNear, distance(P, cam));
  if (near <= 0.0) return vec3(0.0);
  vec3 acc = vec3(0.0);
  // lo que mira hacia arriba recibe toda la luz y el reflejo; las paredes y los postes, menos y sin reflejo
  vec3 gyeN = normalize(cross(dFdx(vGyeLW), dFdy(vGyeLW)));
  float up = smoothstep(0.55, 0.85, abs(gyeN.y));
  float side = mix(0.4, 1.0, up);
  for (int i = 0; i < ${LAMPS_MAX}; i++) {
    if (i >= uLampN) break;
    vec4 L = uLampP[i];
    float dy = vGyeLW.y - L.y;
    if (dy < -1.6 || dy > 1.2) continue;
    vec2 dv = P - L.xz;
    float t = length(dv) / L.w;
    if (t >= 1.0) continue;
    // el mismo perfil que la textura del charco (fx.js: poolMat)
    float a = 0.62 * pow(1.0 - t, 1.6);
    vec3 c = uLampC[i] * a * (1.0 + 0.55 * uLampWet);
    if (uLampWet > 0.01 && L.w > 3.2 && up > 0.0) {
      float rad = L.w, hl = rad * 1.2;
      float hc = max(4.0, cameraPosition.y - L.y);
      vec2 ax = L.xz - cam; float al = length(ax); ax = al > 0.01 ? ax / al : vec2(0.0, 1.0);
      vec2 R = cam + (L.xz - cam) * hc / (hc + hl);
      vec2 d = P - R;
      float sa = dot(d, ax), sb = dot(d, vec2(-ax.y, ax.x));
      // igual que en fx.js: ancho y difuso, se alarga solo cuando la cámara mira de lado
      float gr = al / (al + hc);
      float SW = 0.7 + rad * 0.16, SL = max(SW * 1.15, rad * (0.2 + 0.45 * gr));
      float ripple = 0.8 + 0.2 * gyeLN(vec2(sb * 0.8, sa * 1.2 - uLampT * (1.5 + 3.0 * uLampRain)));
      float sq = sa * sa / (SL * SL) + sb * sb / (SW * SW);
      float st = (0.65 * exp(-sq) + 0.35 * exp(-sq * 0.3)) * ripple * smoothstep(1.0, 0.6, t);
      vec3 tint = uLampC[i] / max(max(uLampC[i].r, uLampC[i].g), max(uLampC[i].b, 1e-3));
      c += tint * st * uLampWet * 0.4 * up * max(max(uLampC[i].r, uLampC[i].g), uLampC[i].b);
    }
    acc += c * side;
  }
  // como el charco de antes (que se sumaba encima), con un poco del color del piso para que no se vea lavado
  vec3 r = acc * uLampNight * near * (0.55 + 0.9 * alb);
  // tope suave para que el reflejo mojado cerca de la cámara no se queme en blanco
  return r / (1.0 + 0.6 * r);
}
`;
const LBASE_KEY = THREE.Material.prototype.customProgramCacheKey;
export function patchLamps(m) {
  if (!m || m.__gyeLamps) return;
  m.__gyeLamps = true;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey !== LBASE_KEY ? m.customProgramCacheKey.bind(m) : () => prev.toString();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    if (!sh.fragmentShader.includes('#include <opaque_fragment>')) return;
    Object.assign(sh.uniforms, LAMP);
    sh.uniforms.uLampNight = NIGHT;
    sh.uniforms.uLampWet = WET.uWet;
    sh.uniforms.uLampRain = WET.uRain;
    sh.uniforms.uLampT = WET.uWetT;
    sh.vertexShader = 'varying vec3 vGyeLW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_INSTANCING
  vGyeLW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vGyeLW = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
    sh.fragmentShader = LAMP_GLSL + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += gyeLampLight(diffuseColor.rgb);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => prevKey() + '|gye-lamps-2';
  m.needsUpdate = true;
}
const POOL_TINT = [1, 0.91, 0.77]; // color de la textura del charco
// saca los postes de una malla de charcos: cuadros de 4 vértices seguidos (Builder) o instancias (poolGeo)
function lampsOf(o, strength) {
  const out = [];
  o.updateWorldMatrix(true, false);
  const mw = o.matrixWorld.elements;
  const put = (x, y, z, r, cr, cg, cb) => {
    if (r < 2.4) return; // los cuadritos junto al foco no son charcos del piso
    const wx = mw[0] * x + mw[4] * y + mw[8] * z + mw[12], wy = mw[1] * x + mw[5] * y + mw[9] * z + mw[13], wz = mw[2] * x + mw[6] * y + mw[10] * z + mw[14];
    out.push(wx, wy, wz, r, cr * POOL_TINT[0] * strength, cg * POOL_TINT[1] * strength, cb * POOL_TINT[2] * strength);
  };
  if (o.isInstancedMesh) {
    const e = o.instanceMatrix.array, ic = o.instanceColor ? o.instanceColor.array : null;
    for (let i = 0; i < o.count; i++) {
      const k = i * 16, sx = Math.hypot(e[k], e[k + 1], e[k + 2]), sz = Math.hypot(e[k + 8], e[k + 9], e[k + 10]);
      put(e[k + 12], e[k + 13], e[k + 14], Math.max(sx, sz) / 2, ic ? ic[i * 3] : 1, ic ? ic[i * 3 + 1] : 1, ic ? ic[i * 3 + 2] : 1);
    }
    return out;
  }
  const g = o.geometry, pa = g && g.attributes.position;
  if (!pa) return out;
  const p = pa.array, ca = g.attributes.color ? g.attributes.color.array : null;
  for (let v = 0; v + 3 < pa.count; v += 4) {
    let x = 0, y = 0, z = 0, minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (let j = 0; j < 4; j++) {
      const q = (v + j) * 3; x += p[q]; y += p[q + 1]; z += p[q + 2];
      minx = Math.min(minx, p[q]); maxx = Math.max(maxx, p[q]); minz = Math.min(minz, p[q + 2]); maxz = Math.max(maxz, p[q + 2]);
    }
    if (Math.abs(p[v * 3 + 1] - p[v * 3 + 4]) > 0.5) continue; // no está echado en el piso
    const r = (Math.max(maxx - minx, maxz - minz) + Math.min(maxx - minx, maxz - minz)) / 4;
    put(x / 4, y / 4, z / 4, r, ca ? ca[v * 3] : 1, ca ? ca[v * 3 + 1] : 1, ca ? ca[v * 3 + 2] : 1);
  }
  return out;
}

// El personaje de noche: una luz suave de relleno y un contorno azul claro (como la luz que rebota en la
// ciudad) para que nunca se pierda en lo oscuro. Solo toca su material; no agrega luces a la escena.
const HERO_N = { value: 0 };
export function patchHeroNight(root) {
  if (!root) return;
  root.traverse((o) => {
    const m = o.isMesh && o.material;
    if (!m || m.__gyeHeroN || Array.isArray(m) || !(m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial)) return;
    m.__gyeHeroN = true;
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      if (!sh.fragmentShader.includes('#include <opaque_fragment>')) return;
      sh.uniforms.uHeroNight = HERO_N;
      sh.fragmentShader = 'uniform float uHeroNight;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
if (uHeroNight > 0.01) {
  vec3 hv = normalize(vViewPosition);
  float hr = 1.0 - clamp(dot(normalize(normal), hv), 0.0, 1.0);
  hr = pow(hr, 2.2);
  outgoingLight += (diffuseColor.rgb * vec3(0.62, 0.72, 0.8) * 0.32 + vec3(0.5, 0.68, 0.82) * hr * 0.38) * uHeroNight;
}
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => prevKey() + '|gye-hero-night-1';
    m.needsUpdate = true;
  });
}

export class Noche {
  constructor(scene, world, { tier = 1, camera = null } = {}) {
    this.scene = scene; this.world = world; this.tier = tier; this.camera = camera;
    // luz de los postes pintada en el piso (arriba): cuántos postes a la vez según el equipo
    this.nLamps = tier >= 2 ? 28 : tier >= 1 ? 16 : 8;
    this.lampCache = new WeakMap(); this.lampList = null; this.scanT = 0; this.pickT = 0;
    if (world && world.mat) for (const m of [world.mat.road, world.mat.flat, world.mat.steps]) patchLamps(m);
    patchLamps(pavingMaterial());
    this.cap = tier >= 2 ? 26 : tier >= 1 ? 16 : 8; // letreros por chunk
    this.t = 0;
    // atlas: los genéricos primero; los nombres de discotecas y bares se agregan al leer los puntos de OSM
    const cv = document.createElement('canvas');
    cv.width = COLS * SW; cv.height = ROWS * SH;
    this.g = cv.getContext('2d');
    this.g.fillStyle = '#000'; this.g.fillRect(0, 0, cv.width, cv.height);
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.slots = new Map(); // texto|color -> { i, color }
    this.groups = {};
    for (const [k, list] of Object.entries(GENERIC)) this.groups[k] = list.map(([t, c]) => this.slot(t, c));
    this.named = new Map();
    this.pois = null;

    this.neonMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, uNight: NIGHT, uT: { value: 0 } },
      vertexShader: NEON_V, fragmentShader: NEON_F,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    // resplandor de color en la vereda (se vuelve reflejo cuando llueve) y en la pared
    const pm = (wet) => {
      const m = new THREE.MeshBasicMaterial({
        map: poolMat.map, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      });
      if (wet) wetPool(m, 'gye-neonpool-2');
      return m;
    };
    this.groundMat = pm(true);
    this.wallMat = pm(false);
    // el borde de arriba de cada letrero, que es lo que se ve con la cámara alta: una raya del color del neón
    this.tubeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.streakMat = new THREE.ShaderMaterial({
      uniforms: { uNight: NIGHT, uT: WATER.uWTime },
      vertexShader: STREAK_V, fragmentShader: STREAK_F,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.streakGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();

    world.chunkHooks.push((d, group, box) => this.chunk(d, group, box));
    this.wrapBridges();
  }

  slot(text, color) {
    const key = text + '|' + color;
    let s = this.slots.get(key);
    if (s) return s;
    if (this.slots.size >= MAX_SLOTS) return null;
    s = { i: this.slots.size, color: new THREE.Color(color), blink: text === 'ABIERTO' };
    this.slots.set(key, s);
    drawSlot(this.g, s.i, text, color);
    this.tex.needsUpdate = true;
    return s;
  }

  // puntos de OSM que llevan letrero, por celda de 200 m
  init(pois) {
    const grid = new Map();
    let nc = 0;
    for (const p of pois || []) {
      const kind = KIND[p.k];
      if (!kind || !Number.isFinite(p.x)) continue;
      let s = null;
      if (NAMED.has(kind) && p.n && p.n.length <= 22 && !/distribuci/i.test(p.n)) {
        s = this.named.get(p.n);
        if (!s) {
          s = this.slot(p.n.toUpperCase(), NAME_COLORS[nc++ % NAME_COLORS.length]);
          if (s) this.named.set(p.n, s);
        }
      }
      const key = Math.floor(p.x / 200) + ',' + Math.floor(p.z / 200);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push({ x: p.x, z: p.z, kind, s });
    }
    this.pois = grid;
  }
  poisIn(x0, z0, x1, z1) {
    if (!this.pois) return [];
    const out = [];
    for (let i = Math.floor(x0 / 200); i <= Math.floor((x1 - 1) / 200); i++) for (let j = Math.floor(z0 / 200); j <= Math.floor((z1 - 1) / 200); j++) {
      const l = this.pois.get(i + ',' + j);
      if (l) for (const p of l) if (p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1) out.push(p);
    }
    return out;
  }

  // la pared del edificio que da a la calle
  wallFor(b, cx, cz, at) {
    const e = nearestEdge(at ? at.x : cx, at ? at.z : cz, 60, (e) => e.drive);
    if (!e) return null;
    const q = distToEdge(e, cx, cz);
    const rx = q.px - cx, rz = q.pz - cz;
    const p = b.p, n = p.length / 2;
    let best = null, bs = -Infinity;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 3) continue;
      let nx = (bz - az) / len, nz = -(bx - ax) / len;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
      const sc = (nx * rx + nz * rz) / (Math.hypot(rx, rz) || 1) + Math.min(len, 12) * 0.02;
      if (sc > bs) { bs = sc; best = { ax, az, bx, bz, len, nx, nz }; }
    }
    return bs > 0.3 ? best : null;
  }

  chunk(d, group, ctx) {
    const gen = ctx.gen || [];
    if (!gen.length) return;
    const signs = [];
    const used = new Set();
    // 1) los lugares de OSM: el edificio más cercano al punto
    for (const p of this.poisIn(ctx.x0, ctx.z0, ctx.x1, ctx.z1)) {
      if (signs.length >= this.cap) break;
      let best = null, bd = 30 * 30;
      for (const g of gen) {
        const d2 = (g.cx - p.x) ** 2 + (g.cz - p.z) ** 2;
        if (d2 < bd && !used.has(g)) { bd = d2; best = g; }
      }
      if (!best) continue;
      const list = this.groups[p.kind];
      const s = p.s || list[Math.floor(hashN(p.x, p.z) * list.length)];
      if (!s) continue;
      used.add(best);
      signs.push({ g: best, s, at: p });
    }
    // 2) locales del barrio al azar
    for (const g of gen) {
      if (signs.length >= this.cap) break;
      if (used.has(g)) continue;
      const r = hashN(g.cx, g.cz, 3);
      if (r > (g.b.s ? 0.32 : 0.03)) continue;
      if (enCerrada(g.cx, g.cz)) continue; // las urbanizaciones cerradas de Samborondón no tienen locales de barrio
      const pick = hashN(g.cx, g.cz, 5);
      const grp = pick < 0.55 ? 'shop' : pick < 0.75 ? 'food' : pick < 0.88 ? 'fast' : pick < 0.95 ? 'bar' : 'cafe';
      const list = this.groups[grp];
      signs.push({ g, s: list[Math.floor(hashN(g.cx, g.cz, 7) * list.length)] });
      used.add(g);
    }
    if (!signs.length) return;
    const nv = [], nuv = [], nf = [], ni = [];
    const gv = [], gc = [], guv = [], gi = [];
    const wv = [], wc = [], wuv = [], wi = [];
    const tv = [], tc = [], tuv = [], ti = [];
    const soft = new THREE.Color();
    const quad = (P, C, U, I, a, b, c, e, col) => {
      const base = P.length / 3;
      P.push(...a, ...b, ...c, ...e);
      U.push(0, 0, 1, 0, 1, 1, 0, 1);
      if (C) for (let k = 0; k < 4; k++) C.push(col.r, col.g, col.b);
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (const { g, s, at } of signs) {
      if (!s) continue;
      const w0 = this.wallFor(g.b, g.cx, g.cz, at);
      if (!w0) continue;
      const { ax, az, bx, bz, len, nx, nz } = w0;
      const h = g.top - g.base;
      if (h < 2.6) continue;
      const sw = Math.min(len * 0.82, 3.4 + hashN(ax, az, 9) * 1.6), shh = sw / 4;
      const t = 0.5 + (hashN(bx, bz, 2) - 0.5) * Math.max(0, (len - sw) / len) * 0.8;
      const cx = ax + (bx - ax) * t + nx * 0.14, cz = az + (bz - az) * t + nz * 0.14;
      const cy = g.base + Math.min(3.9, h - 0.6 - shh / 2) + (s.i % 3) * 0.05;
      const rx = nz, rz = -nx; // derecha vista desde la calle
      const hw = sw / 2, hh = shh / 2;
      const base = nv.length / 3;
      nv.push(cx - rx * hw, cy - hh, cz - rz * hw, cx + rx * hw, cy - hh, cz + rz * hw, cx + rx * hw, cy + hh, cz + rz * hw, cx - rx * hw, cy + hh, cz - rz * hw);
      const u0 = (s.i % COLS) / COLS, u1 = u0 + 1 / COLS;
      const vt = 1 - Math.floor(s.i / COLS) / ROWS, vb = vt - 1 / ROWS;
      nuv.push(u0, vb, u1, vb, u1, vt, u0, vt);
      const seed = hashN(cx, cz, 11);
      const mode = s.blink ? 2 : seed < 0.12 ? 1 : 0;
      for (let k = 0; k < 4; k++) nf.push(seed, mode);
      ni.push(base, base + 1, base + 2, base, base + 2, base + 3);
      // la caja del letrero vista desde arriba: su tapa encendida
      const tw = hw, tdp = 0.55;
      quad(tv, tc, tuv, ti,
        [cx - rx * tw - nx * 0.05, cy + hh, cz - rz * tw - nz * 0.05], [cx - rx * tw + nx * tdp, cy + hh, cz - rz * tw + nz * tdp],
        [cx + rx * tw + nx * tdp, cy + hh, cz + rz * tw + nz * tdp], [cx + rx * tw - nx * 0.05, cy + hh, cz + rz * tw - nz * 0.05], s.color);
      // resplandor en la pared alrededor del letrero y en la vereda: el color del neón, un poco lavado
      const col = soft.copy(s.color).lerp(WHITE_C, 0.3), gw = hw + 1.4, gh = hh + 1.1;
      quad(wv, wc, wuv, wi,
        [cx - rx * gw - nx * 0.06, cy - gh, cz - rz * gw - nz * 0.06], [cx + rx * gw - nx * 0.06, cy - gh, cz + rz * gw - nz * 0.06],
        [cx + rx * gw - nx * 0.06, cy + gh, cz + rz * gw - nz * 0.06], [cx - rx * gw - nx * 0.06, cy + gh, cz - rz * gw - nz * 0.06], col);
      // y en la vereda de enfrente del local
      const px = cx + nx * 2.6, pz = cz + nz * 2.6, py = (ctx.hfn ? ctx.hfn(px, pz) : 0) + 0.26;
      const pw = hw + 2.2, pd = 3.4; // con pd > 3.2 el charco se vuelve reflejo del letrero cuando llueve (fx.js)
      quad(gv, gc, guv, gi,
        [px - rx * pw - nx * pd, py, pz - rz * pw - nz * pd], [px - rx * pw + nx * pd, py, pz - rz * pw + nz * pd],
        [px + rx * pw + nx * pd, py, pz + rz * pw + nz * pd], [px + rx * pw - nx * pd, py, pz + rz * pw - nz * pd], col);
    }
    if (!ni.length) return;
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(nv, 3));
    ng.setAttribute('uv', new THREE.Float32BufferAttribute(nuv, 2));
    ng.setAttribute('aF', new THREE.Float32BufferAttribute(nf, 2));
    ng.setIndex(ni);
    const mk = (geo, mat, ro) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.renderOrder = ro; group.add(m); };
    mk(ng, this.neonMat, 3);
    const flatGeo = (P, C, U, I) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I);
      return g;
    };
    mk(flatGeo(gv, gc, guv, gi), this.groundMat, 2);
    mk(flatGeo(wv, wc, wuv, wi), this.wallMat, 2);
    mk(flatGeo(tv, tc, tuv, ti), this.tubeMat, 3);
  }

  // faroles de los puentes: el doble de faroles (uno cada ~16 m, alternando lados), una fila de focos pequeños
  // sobre la baranda, y el reflejo de todos en el agua
  wrapBridges() {
    const w = this.world;
    const orig = w.addBridgeDeck.bind(w);
    const BOXV = PRIM.box.attributes.position.count;
    w.addBridgeDeck = (r, ch, flat, bulbs, pools, ...rest) => {
      const b0 = bulbs.count;
      orig(r, ch, flat, bulbs, pools, ...rest);
      const refl = ch.__nocheRefl || (ch.__nocheRefl = []);
      // los focos que acaba de poner el puente (cajas de BOXV vértices)
      const P = bulbs.pos;
      for (let v = b0; v + BOXV <= bulbs.count; v += BOXV) {
        let x = 0, y = 0, z = 0;
        for (let k = 0; k < BOXV; k++) { x += P[(v + k) * 3]; y += P[(v + k) * 3 + 1]; z += P[(v + k) * 3 + 2]; }
        x /= BOXV; y /= BOXV; z /= BOXV;
        if (w.inWater(x, z) && !w.waterY(x, z)) refl.push(x, z, y, 0);
      }
      if (r.pb) return; // pasarelas peatonales: las arma santay.js con su propia medida
      const off = r.w / 2 + 1.75;
      const noRail = r.br || 0; // lado sin baranda: ahí va pegada la otra calzada del puente (world.addBridgeDeck)
      let s = 0, nextLamp = 16 + hashN(r.p[0], r.p[1], 4) * 8, nextLed = 3;
      for (let i = 0; i < r.p.length - 2; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux, ry = Math.atan2(-uz, ux);
        const s1 = s + len;
        // faroles extra
        while (nextLamp < s1) {
          const q = nextLamp - s;
          let sd = Math.floor(nextLamp / 32) % 2 ? -1 : 1;
          nextLamp += 32;
          if (noRail === 3) continue; // calzada del medio: sin faroles
          if (noRail & (sd < 0 ? 1 : 2)) sd = -sd;
          const px = ax + ux * q + nx * sd * (off - 0.1), pz = az + uz * q + nz * sd * (off - 0.1);
          if (!w.inWater(px, pz)) continue;
          const H = 9, Y = w.waterY(px, pz); // en un lago de cerro el puente va a la altura del agua
          flat.addGeometry(PRIM.cyl6, M(px, Y + H / 2, pz, 0.26, H, 0.26), '#5e6670');
          const lx = px - nx * sd * 1.8, lz = pz - nz * sd * 1.8;
          flat.addGeometry(PRIM.box, M((px + lx) / 2, Y + H, (pz + lz) / 2, 0.12, 0.12, 1.9, ry + Math.PI / 2), '#5e6670');
          bulbs.addGeometry(PRIM.box, M(lx, Y + H - 0.15, lz, 0.7, 0.22, 0.7), '#fff2c8');
          pools.addGeometry(POOL_Q, M(lx, Y + 0.3, lz, 13, 1, 13), '#ffffff', true);
          if (!Y) refl.push(lx, lz, H - 0.15, 0);
        }
        // focos pequeños sobre las dos barandas, cada 6 m
        while (nextLed < s1) {
          const q = nextLed - s;
          nextLed += 6;
          for (const sd of [-1, 1]) {
            if (noRail & (sd < 0 ? 1 : 2)) continue;
            const px = ax + ux * q + nx * sd * off, pz = az + uz * q + nz * sd * off;
            if (!w.inWater(px, pz)) continue;
            const Y = w.waterY(px, pz);
            bulbs.addGeometry(PRIM.box, M(px, Y + 1.22, pz, 0.22, 0.16, 0.22), '#fff0d0');
            if (!Y && (this.tier >= 1 || nextLed % 12 < 6)) refl.push(px + nx * sd * 0.4, pz + nz * sd * 0.4, 1.22, 1);
          }
        }
        s = s1;
      }
    };
    const ob = w.build.bind(w);
    w.build = (ch) => {
      const res = ob(ch);
      const L = ch.__nocheRefl;
      ch.__nocheRefl = null;
      if (L && L.length && ch.group) {
        const n = L.length / 4;
        const geo = new THREE.InstancedBufferGeometry();
        geo.index = this.streakGeo.index.clone();
        geo.setAttribute('position', this.streakGeo.attributes.position.clone());
        geo.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(L), 4));
        geo.instanceCount = n;
        const m = new THREE.Mesh(geo, this.streakMat);
        m.frustumCulled = false;
        m.renderOrder = 2;
        m.matrixAutoUpdate = false;
        ch.group.add(m);
      }
      return res;
    };
  }

  // postes de la escena: se buscan cada 1,5 s (los chunks entran y salen); los más cercanos a la cámara
  // van al piso, y desde esa distancia hacia afuera siguen los charcos de siempre
  updateLamps(dt, on) {
    if (!on || !this.camera) { LAMP.uLampN.value = 0; POOL_NEAR.value = 0; return; }
    this.scanT -= dt;
    if (this.scanT <= 0 || !this.lampList) {
      this.scanT = 1.5;
      const parts = []; let n = 0;
      this.scene.traverse((o) => {
        if (!o.isMesh || (o.material !== poolMat && o.material !== this.groundMat)) return;
        let a = this.lampCache.get(o);
        if (!a) { a = new Float32Array(lampsOf(o, o.material === poolMat ? 0.6 : 0.32)); this.lampCache.set(o, a); }
        if (a.length) { parts.push(a); n += a.length; }
      });
      const all = new Float32Array(n); let k = 0;
      for (const a of parts) { all.set(a, k); k += a.length; }
      this.lampList = all;
      this.pickT = 0;
    }
    this.pickT -= dt;
    if (this.pickT > 0) return;
    this.pickT = 0.12;
    const L = this.lampList, cx = this.camera.position.x, cz = this.camera.position.z, N = this.nLamps;
    const cand = [];
    for (let i = 0; i < L.length; i += 7) {
      const d = Math.hypot(L[i] - cx, L[i + 2] - cz);
      if (d < 320) cand.push(d, i);
    }
    const idx = []; for (let j = 0; j < cand.length; j += 2) idx.push(j);
    idx.sort((a, b) => cand[a] - cand[b]);
    const m = Math.min(N, idx.length);
    let maxR = 0;
    for (let j = 0; j < m; j++) {
      const i = cand[idx[j] + 1];
      LAMP.uLampP.value[j].set(L[i], L[i + 1], L[i + 2], L[i + 3]);
      LAMP.uLampC.value[j].set(L[i + 4], L[i + 5], L[i + 6]);
      maxR = Math.max(maxR, L[i + 3]);
    }
    LAMP.uLampN.value = m;
    // todo poste cuyo charco alcanza a entrar a esta distancia está en la lista: ahí el piso se pinta solo
    let near = idx.length > N ? cand[idx[N]] - Math.max(maxR, 8) - 1 : 1e5;
    near = Math.max(0, near);
    LAMP.uLampNear.value = near;
    this.lampN = m; this.lampNear = near;
    POOL_NEAR.value = near > 8 ? near : 0;
  }

  update(dt, daynight) {
    this.t = (this.t + dt) % 1000;
    this.neonMat.uniforms.uT.value = this.t;
    WIN.uWinFrac.value = winFrac(daynight.hour);
    WIN.uWinT.value = (WIN.uWinT.value + dt / 60) % 997;
    const n = daynight.night;
    const on = n > 0.02;
    this.groundMat.opacity = n * 0.32 * (1 + 0.5 * WET.uWet.value);
    this.wallMat.opacity = n * 0.3;
    this.tubeMat.opacity = n * 0.95;
    this.groundMat.visible = this.wallMat.visible = this.tubeMat.visible = this.streakMat.visible = on;
    for (const m of floodMats) m.visible = on;
    HERO_N.value = n;
    this.updateLamps(dt, on);
    this.pruneT = (this.pruneT || 0) - dt;
    if (this.pruneT <= 0) { this.pruneT = 5; pruneFlood(this.scene); }
  }
}
const POOL_Q = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
