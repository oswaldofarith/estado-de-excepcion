// Agua del Guayas, el Daule y los esteros: oleaje (en el sombreador, la malla es plana), reflejo del cielo y de
// las nubes, destellos del sol y de la luna, espuma y orilla lodosa, y de noche el reflejo de los faroles del malecón.
// También el manglar de las orillas: mangle rojo con raíces zancudas en el agua y árboles más altos detrás.
//
// Calidad (world.facadeQ, la fija look.js): baja = solo ondas largas, sin nubes reflejadas ni manglar de fondo;
// media = ondas y rizos; alta = además rizos finos.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

// uniformes compartidos por el agua, la orilla y los reflejos de los faroles
export const WATER = {
  uWTime: { value: 0 },
  uWSun: { value: new THREE.Vector3(0.4, 0.8, -0.3) },
  uWSunCol: { value: new THREE.Color('#fff1d8') },
  uWZen: { value: new THREE.Color('#6fa6d6') },
  uWHor: { value: new THREE.Color('#bcd8ec') },
  uWNight: { value: 0 },
  uWLight: { value: 1 },
  uWCloudOff: { value: new THREE.Vector2() },
  uWCloud: { value: 0.3 },
};

const NOISE = /* glsl */ `
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

const WATER_PARS = /* glsl */ `
uniform float uWTime;
uniform vec3 uWSun;
uniform vec3 uWSunCol;
uniform vec3 uWZen;
uniform vec3 uWHor;
uniform float uWNight;
uniform vec2 uWCloudOff;
uniform float uWCloud;
varying vec3 vWPos;
varying float vWRough;
varying float vWTurb;
${NOISE}
// pendiente de una onda que viaja en la dirección d (longitud L, alto a)
vec2 wWave(vec2 p, vec2 d, float L, float a, float spd, float t) {
  float k = 6.2832 / L;
  return d * (a * k * cos(k * (dot(d, p) - spd * t)));
}
// normal del agua en el mundo: ondas largas con la brisa del golfo (suroeste a noreste) y rizos encima
vec3 wNormal(vec2 p, float t, float rough, float fine) {
  vec2 g = wWave(p, vec2(0.80, -0.60), 13.0, 0.13, 1.6, t);
  g += wWave(p, vec2(0.45, -0.89), 7.1, 0.07, 1.2, t);
  g += wWave(p, vec2(0.97, -0.24), 4.3, 0.04, 0.9, t);
  g += wWave(p, vec2(-0.30, -0.95), 2.6, 0.022, 0.7, t);
#if WATER_Q > 0
  // rizos: ruido que corre con el viento (pendiente por diferencias)
  vec2 q = p * 0.42 + vec2(t * 0.30, -t * 0.18);
  float n0 = wNoise(q), e = 0.3;
  g += vec2(wNoise(q + vec2(e, 0.0)) - n0, wNoise(q + vec2(0.0, e)) - n0) * (0.42 / e) * 0.38 * fine;
#endif
#if WATER_Q > 1
  vec2 q2 = p * 1.35 + vec2(-t * 0.55, -t * 0.4);
  float m0 = wNoise(q2);
  g += vec2(wNoise(q2 + vec2(0.3, 0.0)) - m0, wNoise(q2 + vec2(0.0, 0.3)) - m0) * (1.35 / 0.3) * 0.11 * fine;
#endif
  g *= rough;
  return normalize(vec3(-g.x, 1.0, -g.y));
}
`;

// material del agua: el Phong de siempre (look.js le cambia color y brillo con la hora) con oleaje y reflejos
export function makeWaterMaterial(world) {
  const m = new THREE.MeshPhongMaterial({ color: '#4f86b0', shininess: 70, specular: '#2a4a66', vertexColors: true });
  m.onBeforeCompile = (sh) => {
    const q = Math.max(0, Math.min(2, world.facadeQ | 0));
    Object.assign(sh.uniforms, WATER);
    sh.vertexShader = 'attribute float aRough;\nattribute float aTurb;\nvarying vec3 vWPos;\nvarying float vWRough;\nvarying float vWTurb;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWRough = aRough;\nvWTurb = aTurb;'
    );
    sh.fragmentShader = `#define WATER_Q ${q}\n` + WATER_PARS + sh.fragmentShader
      // manchas de sedimento que derivan despacio (el Guayas es turbio)
      .replace('#include <color_fragment>', `#include <color_fragment>
  // agua turbia (ríos y esteros): el tinte del vértice es el color del agua; de la luz del día (look.js) se toma solo el brillo
  float wLum = clamp(max(max(diffuse.r, diffuse.g), diffuse.b) / 0.69, 0.25, 1.2);
  diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * wLum, vWTurb);
  float wSed = wNoise(vWPos.xz * 0.006 + vec2(uWTime * 0.004, 0.0)) * 0.65 + wNoise(vWPos.xz * 0.021 - uWTime * 0.006) * 0.35;
  diffuseColor.rgb *= 0.86 + 0.26 * wSed + vWTurb * 0.08 * (wSed - 0.5);
  // vetas largas de lodo que la corriente estira río abajo (norte a sur), como se ve el Guayas desde arriba
  float wVeta = wNoise(vec2(vWPos.x * 0.05, vWPos.z * 0.0042 - uWTime * 0.012)) * 0.7 + wNoise(vec2(vWPos.x * 0.13 + 7.0, vWPos.z * 0.011 - uWTime * 0.03)) * 0.3;
  diffuseColor.rgb *= 1.0 + vWTurb * 0.13 * (wVeta - 0.5);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float wDist = length(cameraPosition - vWPos);
  vec3 wN = wNormal(vWPos.xz, uWTime, vWRough, smoothstep(320.0, 70.0, wDist));
  // la luz del Phong ve una ola más suave (si no, el brillo se vuelve manchas blancas grandes)
  normal = normalize((viewMatrix * vec4(normalize(mix(vec3(0.0, 1.0, 0.0), wN, 0.3)), 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `
  {
    vec3 V = normalize(cameraPosition - vWPos);
    vec3 R = reflect(-V, wN);
    R.y = abs(R.y);
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(wN, V), 0.0), 5.0);
    vec3 sky = mix(uWHor, uWZen, smoothstep(0.0, 0.7, R.y));
#if WATER_Q > 0
    // nubes reflejadas (las mismas que pasan con la brisa)
    vec2 cp = (vWPos.xz + R.xz / max(R.y, 0.2) * 500.0) * 0.0042 + uWCloudOff;
    float cl = smoothstep(0.5, 0.74, wNoise(cp) * 0.62 + wNoise(cp * 2.7 + 13.1) * 0.38);
    sky = mix(sky, mix(vec3(1.0), uWHor, 0.3), cl * uWCloud * 1.2 * (1.0 - 0.5 * vWTurb));
#endif
    // el agua turbia refleja menos cielo mirando hacia abajo (si no, se ve azul)
    float refl = mix(0.16 - 0.1 * vWTurb, 0.8 - 0.15 * vWTurb, fres) * (1.0 - 0.55 * uWNight);
    outgoingLight = mix(outgoingLight, sky * (1.0 - 0.8 * uWNight), refl);
    // destellos del sol (de día) o de la luna (de noche) en las crestas
    float sp = pow(max(dot(R, normalize(uWSun)), 0.0), 1100.0) * step(0.02, uWSun.y);
    sp *= smoothstep(0.35, 0.75, wNoise(vWPos.xz * 0.7 + vec2(uWTime * 0.9, -uWTime * 0.6)));
    outgoingLight += uWSunCol * min(sp, 1.0) * (1.1 - 0.7 * uWNight);
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gye-water-4-q' + (world.facadeQ | 0);
  return m;
}

// ---------- piscinas y fuentes: agua clara sobre fondo de baldosa, con la red de luz que el sol dibuja en el fondo ----------
// Material aparte y barato (sin el oleaje ni las nubes del río). La uv trae los metros a lo largo y a lo ancho de la
// piscina (world.js), para que las baldosas queden derechas con sus bordes.
export function makePoolMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WATER);
    sh.vertexShader = 'varying vec2 vPool;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPool = uv;');
    sh.fragmentShader = 'uniform float uWTime;\nuniform vec3 uWHor;\nuniform float uWNight;\nvarying vec2 vPool;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float t = uWTime;
    // el agua se mueve apenas y tuerce lo que se ve del fondo
    vec2 q = vPool + 0.045 * vec2(sin(vPool.y * 2.3 + t * 1.7) + sin(vPool.x * 1.1 - t * 1.2), sin(vPool.x * 2.6 - t * 1.5) + sin(vPool.y * 1.3 + t * 1.1));
    // juntas de las baldosas (0,5 m); a lo lejos se apagan solas
    vec2 gd = (0.5 - abs(fract(q * 2.0) - 0.5)) * 0.5;
    float fw = max(fwidth(q.x) + fwidth(q.y), 0.001);
    float line = (1.0 - smoothstep(0.012, 0.012 + fw, min(gd.x, gd.y))) * clamp(0.07 / fw, 0.0, 1.0);
    // red de luz del sol en el fondo
    float c1 = wNoise(q * 1.5 + vec2(t * 0.33, t * 0.21)), c2 = wNoise(q * 2.6 + vec2(5.2 - t * 0.27, t * 0.3));
    float ca = pow(1.0 - abs(c1 + c2 - 1.0), 7.0) * (1.0 - uWNight);
    vec3 pc = vec3(0.075, 0.47, 0.62) * (0.92 + 0.16 * wNoise(q * 0.35));
    pc *= 1.0 - 0.3 * line;
    pc += vec3(0.30, 0.42, 0.40) * ca * 0.42;
    diffuseColor.rgb *= pc;
  }`)
      .replace('#include <opaque_fragment>', `
  {
    // algo de cielo en el agua cuando se mira rasante
    float pf = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
    outgoingLight = mix(outgoingLight, uWHor * (1.0 - 0.8 * uWNight), 0.05 + 0.6 * pf);
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gye-pool-1';
  return m;
}

// ---------- orilla: espuma que llega en franjas y agua baja lodosa junto al manglar ----------
function makeShoreMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WATER);
    sh.vertexShader = 'attribute vec3 aShore;\nvarying vec3 vShore;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvShore = aShore;'
    );
    sh.fragmentShader = 'uniform float uWTime;\nuniform float uWLight;\nvarying vec3 vShore;\nvarying vec3 vWPos;\n' + NOISE + sh.fragmentShader.replace(
      '#include <opaque_fragment>', `
  {
    float a = 1.0 - vShore.x;           // 1 en la orilla, 0 mar adentro
    float t = uWTime;
    float br = wNoise(vWPos.xz * 0.11 + vec2(t * 0.05, 0.0));
    // franjas que avanzan hacia la orilla y se rompen
    float ph = vShore.x * 7.0 + t * 1.25 + br * 5.0;
    float band = smoothstep(0.8, 0.99, sin(ph)) * pow(a, 2.2) * smoothstep(0.4, 0.75, wNoise(vWPos.xz * 0.06 + vec2(t * 0.02, 0.0)));
    float edge = smoothstep(0.80, 1.0, a) * (0.45 + 0.55 * wNoise(vWPos.xz * 0.8 + vec2(t * 0.5, -t * 0.3)));
    float foam = clamp((band * 0.45 + edge) * (0.55 + 0.45 * wNoise(vWPos.xz * 0.45 - t * 0.15)), 0.0, 1.0) * vShore.z;
    float mud = vShore.y * pow(a, 1.4) * 0.55;
    vec3 col = mix(vec3(0.33, 0.30, 0.21), vec3(0.93, 0.95, 0.94), foam / max(foam + mud, 0.001));
    outgoingLight = col * uWLight;
    diffuseColor.a = clamp(foam * 0.6 + mud, 0.0, 0.8);
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gye-shore-2';
  return m;
}

// arma la franja de orilla de un tramo [x1,z1]-[x2,z2] hacia adentro del agua (normales por vértice nA, nB)
export class ShoreBuilder {
  constructor() { this.pos = []; this.attr = []; this.idx = []; }
  add(x1, z1, x2, z2, nA, nB, width, mud, foam, base = 0) {
    const b = this.pos.length / 3;
    const y = base + 0.03;
    this.pos.push(x1, y, z1, x2, y, z2, x1 + nA[0] * width, y, z1 + nA[1] * width, x2 + nB[0] * width, y, z2 + nB[1] * width);
    this.attr.push(0, mud, foam, 0, mud, foam, 1, mud, foam, 1, mud, foam);
    this.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  build() {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aShore', new THREE.Float32BufferAttribute(this.attr, 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, makeShoreMaterial());
    mesh.renderOrder = 1;
    mesh.frustumCulled = false; // una sola malla para toda la ciudad
    return mesh;
  }
}

// ---------- reflejo de los faroles del malecón en el agua (de noche) ----------
export function makeLampReflections(posts) {
  if (!posts.length) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: '#ffcf8a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WATER);
    sh.vertexShader = 'varying vec2 vLUv;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvLUv = uv;\nvWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;'
    );
    sh.fragmentShader = 'uniform float uWTime;\nuniform float uWNight;\nvarying vec2 vLUv;\nvarying vec3 vWPos;\n' + NOISE + sh.fragmentShader.replace(
      '#include <opaque_fragment>', `
  {
    // franja temblorosa: más fuerte junto a la orilla (v = 1) y cortada por las olas
    float x = (vLUv.x - 0.5) * 2.0;
    float v = vLUv.y;
    float s = wNoise(vec2(x * 1.7 + vWPos.x * 0.05, v * 16.0 - uWTime * 1.5));
    float lines = 0.4 + 0.6 * smoothstep(0.25, 0.8, s);
    float shape = exp(-pow((x + 0.12 * sin(v * 7.0 + uWTime * 1.3)) * 2.2, 2.0)) * smoothstep(0.0, 0.6, v) * (0.3 + 0.7 * v);
    float fade = smoothstep(650.0, 260.0, length(cameraPosition - vWPos));
    outgoingLight = diffuseColor.rgb * shape * lines * uWNight * 0.55 * fade;
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gye-lampwater-2';
  const im = new THREE.InstancedMesh(geo, m, posts.length);
  const L = 10, W = 2.0;
  posts.forEach(([x, z, nx, nz], i) => {
    // el largo va de la orilla hacia adentro del agua; v = 1 en la orilla
    const ry = Math.atan2(nx, nz);
    im.setMatrixAt(i, M(x + nx * (L / 2 + 0.5), 0.045, z + nz * (L / 2 + 0.5), W, 1, L, ry));
  });
  im.computeBoundingSphere();
  im.renderOrder = 2;
  im.visible = false;
  return im;
}

// ---------- manglar ----------
// 0: mangle de orilla (bajo, ancho, raíces zancudas que entran al agua)
// 1: mangle alto de atrás (tronco, copa en capas)
// 2: mata baja de manglar joven (relleno barato)
export function makeMangroveGeos() {
  const ROOT = '#5a4634', BARK = '#4e4031';
  const g0 = new Builder();
  // raíces en arco: tramo inclinado que baja del tronco y otro casi vertical hasta el agua o el lodo
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.3;
    const ca = Math.cos(a), sa = Math.sin(a), r1 = 1.0 + (k % 3) * 0.25;
    // (en M: ry = -a gira hacia la dirección a; rz > 0 inclina la punta de arriba hacia el tronco)
    g0.addGeometry(PRIM.box, M(ca * r1 * 0.5, 1.5, sa * r1 * 0.5, 0.13, 1.3, 0.13, -a, 0, 0.95), ROOT);
    g0.addGeometry(PRIM.box, M(ca * r1, 0.5, sa * r1, 0.11, 1.15, 0.11, -a, 0, 0.18), ROOT);
  }
  g0.addGeometry(PRIM.cyl6, M(0, 2.0, 0, 0.32, 1.6, 0.32), BARK);
  g0.addGeometry(PRIM.ico, M(0, 3.25, 0, 4.8, 2.1, 4.4), '#2c5e31');
  g0.addGeometry(PRIM.ico, M(1.25, 3.7, -0.7, 3.3, 1.8, 3.0, 0.8), '#367036');
  g0.addGeometry(PRIM.ico, M(-1.3, 3.55, 0.85, 3.0, 1.7, 3.0, 1.7), '#24522b');
  const g1 = new Builder();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.7;
    g1.addGeometry(PRIM.box, M(Math.cos(a) * 0.75, 0.55, Math.sin(a) * 0.75, 0.16, 1.4, 0.16, -a, 0, 0.45), ROOT);
  }
  g1.addGeometry(PRIM.cyl6, M(0, 3.0, 0, 0.42, 5.2, 0.42), BARK);
  g1.addGeometry(PRIM.ico, M(0, 6.1, 0, 6.2, 3.0, 5.8), '#285a2e');
  g1.addGeometry(PRIM.ico, M(1.6, 7.0, -0.9, 4.2, 2.4, 4.0, 0.5), '#326a35');
  g1.addGeometry(PRIM.ico, M(-1.5, 6.8, 1.1, 4.0, 2.3, 3.8, 1.9), '#22502a');
  g1.addGeometry(PRIM.ico, M(0.2, 7.8, 0.3, 3.0, 1.8, 3.0, 2.6), '#3a743b');
  const g2 = new Builder();
  g2.addGeometry(PRIM.ico, M(0, 1.1, 0, 3.4, 1.9, 3.1), '#2f6234');
  g2.addGeometry(PRIM.ico, M(0.9, 1.5, -0.4, 2.2, 1.5, 2.1, 0.8), '#3a713a');
  return [g0.build(), g1.build(), g2.build()];
}

// puntos de manglar a lo largo de un tramo de orilla. (nx, nz): hacia adentro del agua.
// natural: orilla sin casas (dos filas y árboles altos atrás); si no, solo la franja del agua.
export function mangroveAlong(out, x1, z1, x2, z2, nx, nz, natural) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 3) return;
  const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
  const step = natural ? 5.2 : 6.5;
  for (let s = hash2(x1, z1) * step; s < len; s += step * (0.8 + hash2(s, x1) * 0.4)) {
    const px = x1 + ux * s, pz = z1 + uz * s, h = hash2(px, pz);
    // franja en el agua: raíces mojadas a 1-3 m de la orilla
    const off = 1.0 + h * 2.0;
    out.push(px + nx * off, pz + nz * off, h < 0.82 ? 0 : 2, 1, h);
    if (natural) {
      // detrás, en tierra: árboles altos y matas
      const h2 = hash2(pz, px);
      const back = 4 + h2 * 5;
      out.push(px - nx * back + ux * h2 * 2, pz - nz * back + uz * h2 * 2, h2 < 0.6 ? 1 : 2, 0, h2);
      if (h2 > 0.55) out.push(px - nx * (back + 6) - ux * 1.5, pz - nz * (back + 6) - uz * 1.5, 1, 0, (h2 * 7.3) % 1);
    }
  }
}
export const MANGROVE_STRIDE = 5; // x, z, tipo, enElAgua, azar

// ---------- todo junto ----------
export class WaterFX {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.lamps = null;
    this.drift = null;
    this.q = world.facadeQ | 0;
  }

  // lechuguines en los ríos que los traen (polys: [{ p }])
  // dos capas: balsas grandes y, como en la foto aérea del Malecón, muchas matas sueltas pequeñas
  addDrift(polys) {
    if (!polys.length) return;
    this.drift = new Drift(this.world, this.scene, polys);
    this.drift2 = new Drift(this.world, this.scene, [], { src: this.drift, geo: makeLechuguinSmallGeo(), max: 420, counts: [90, 190, 320], small: true, R: 150 });
  }

  // faroles del malecón cada 24 m (los mismos que pone landmarks.js): su reflejo en el agua
  // edges: [x1, z1, x2, z2, nx, nz] con (nx, nz) hacia adentro del agua
  addLampReflections(edges) {
    const posts = [];
    let acc = 0;
    for (const [x1, z1, x2, z2, nx, nz] of edges) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.01) continue;
      for (let s = (24 - acc) % 24; s < len; s += 24) posts.push([x1 + ((x2 - x1) * s) / len, z1 + ((z2 - z1) * s) / len, nx, nz]);
      acc = (acc + len) % 24;
    }
    this.lamps = makeLampReflections(posts);
    if (this.lamps) this.scene.add(this.lamps);
  }

  update(dt, daynight, sun, cloudOff, px, pz) {
    WATER.uWTime.value = (WATER.uWTime.value + dt) % 3600;
    const n = daynight.night;
    WATER.uWNight.value = n;
    WATER.uWSun.value.copy(daynight.dir).normalize();
    WATER.uWSunCol.value.copy(sun.color).multiplyScalar(Math.min(1.5, sun.intensity));
    WATER.uWZen.value.copy(daynight.zenith);
    WATER.uWHor.value.copy(daynight.sky);
    WATER.uWLight.value = 0.22 + 0.78 * (1 - n);
    WATER.uWCloud.value = (this.world.facadeQ > 0 ? 0.3 : 0) * (1 - n) * (0.6 + 0.4 * (1 - daynight.haze));
    if (cloudOff) WATER.uWCloudOff.value.copy(cloudOff);
    if (this.lamps) this.lamps.visible = n > 0.08;
    // si look.js bajó la calidad, el agua se vuelve a armar con menos ondas
    const q = this.world.facadeQ | 0;
    if (q !== this.q) { this.q = q; this.world.mat.water.needsUpdate = true; }
    if (this.drift && px !== undefined) this.drift.update(Math.min(dt, 0.1), px, pz, WATER.uWTime.value, q);
    if (this.drift2 && px !== undefined) this.drift2.update(Math.min(dt, 0.1), px, pz, WATER.uWTime.value, q);
  }
}

// mata suelta de lechuguín (1 a 2 m): pocas hojas, barata para poner cientos
export function makeLechuguinSmallGeo() {
  const b = new Builder();
  b.addGeometry(PRIM.ico, M(0, 0.03, 0, 1.5, 0.12, 1.2, 0.4), '#2a4f25');
  b.addGeometry(PRIM.ico, M(0.25, 0.16, 0.1, 0.8, 0.3, 0.7, 0.2), '#3d6e31');
  b.addGeometry(PRIM.ico, M(-0.35, 0.13, -0.2, 0.65, 0.26, 0.6, 1.1), '#477a37');
  return b.build();
}

// ---------- lechuguines: balsas de jacinto de agua que bajan con la corriente del Daule, el Babahoyo y el Guayas ----------
// Rosetas de hojas redondas verde brillante, algunas con espiga lila. Una balsa es una instancia.
export function makeLechuguinGeo() {
  const b = new Builder();
  b.addGeometry(PRIM.ico, M(0, 0.02, 0, 4.4, 0.12, 3.6, 0.3), '#2f5d2a'); // raíces y hojas al ras del agua
  const R = [[0, 0, 1], [1.3, 0.45, 0.8], [-1.15, 0.7, 0.85], [0.35, -1.2, 0.75], [-0.95, -0.85, 0.7], [1.55, -0.8, 0.6], [-1.7, -0.15, 0.62]];
  R.forEach(([x, z, sc], k) => {
    b.addGeometry(PRIM.ico, M(x, 0.16 * sc, z, 1.05 * sc, 0.34 * sc, 0.95 * sc, k), k % 2 ? '#3f7d35' : '#4c8f3b');
    const a = k * 2.1;
    b.addGeometry(PRIM.ico, M(x + Math.cos(a) * 0.35 * sc, 0.3 * sc, z + Math.sin(a) * 0.35 * sc, 0.6 * sc, 0.2 * sc, 0.45 * sc, -a, 0, 0.5), '#5aa045');
    if (k === 0 || k === 4) {
      b.addGeometry(PRIM.box, M(x + 0.1, 0.4 * sc, z, 0.05, 0.4 * sc, 0.05), '#4a7d38');
      b.addGeometry(PRIM.ico, M(x + 0.1, 0.66 * sc, z, 0.2, 0.3 * sc, 0.2), '#a08cc9');
    }
  });
  return b.build();
}

const DRIFT_CELL = 250;
export class Drift {
  // polys: [{ p: [x, z, ...] }] ríos que llevan lechuguines
  // opt: { src: otra Drift de la que copia los polígonos, geo, max, counts: [baja, media, alta], small }
  constructor(world, scene, polys, opt = {}) {
    this.world = world;
    this.polys = [];
    this.segs = new Map();
    if (opt.src) { this.polys = opt.src.polys; this.segs = opt.src.segs; polys = []; }
    for (const { p } of polys) {
      const n = p.length / 2;
      let ar = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, mi = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        ar += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1];
        x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]); z0 = Math.min(z0, p[i * 2 + 1]); z1 = Math.max(z1, p[i * 2 + 1]);
        if (p[i * 2 + 1] > p[mi * 2 + 1]) mi = i;
      }
      // río abajo: hacia el punto más al sur del polígono (la junta con el Guayas, o el golfo)
      const poly = { p, x0, x1, z0, z1, tx: p[mi * 2], tz: p[mi * 2 + 1] };
      const sg = ar >= 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.5) continue;
        const s = [ax, az, bx, bz, (-(bz - az) / l) * sg, ((bx - ax) / l) * sg, poly];
        const c0 = Math.floor(Math.min(ax, bx) / DRIFT_CELL), c1 = Math.floor(Math.max(ax, bx) / DRIFT_CELL);
        const r0 = Math.floor(Math.min(az, bz) / DRIFT_CELL), r1 = Math.floor(Math.max(az, bz) / DRIFT_CELL);
        for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) {
          const k = c * 100003 + r;
          let L = this.segs.get(k);
          if (!L) this.segs.set(k, (L = []));
          L.push(s);
        }
      }
      this.polys.push(poly);
    }
    this.max = opt.max || 90;
    this.counts = opt.counts || [24, 56, 90];
    this.mesh = new THREE.InstancedMesh(opt.geo || makeLechuguinGeo(), world.mat.tree, this.max);
    this.mesh.frustumCulled = false; // siempre están alrededor del jugador
    this.mesh.visible = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    const tint = new THREE.Color();
    for (let i = 0; i < this.max; i++) {
      this.mesh.setMatrixAt(i, M(0, -50, 0, 0, 0, 0));
      this.mesh.setColorAt(i, tint.setHSL(0.27 + hash2(i, 3) * 0.06, 0.5, 0.82 + hash2(i, 9) * 0.18));
    }
    scene.add(this.mesh);
    this.items = Array.from({ length: this.max }, (_, i) => ({ on: false, x: 0, z: 0, vx: 0, vz: 0, poly: null, yaw: hash2(i, 1) * 6.28, spin: (hash2(i, 2) - 0.5) * 0.06, ph: hash2(i, 4) * 6.28, sp: 0.6 + hash2(i, 5) * 0.5, sc: opt.small ? 0.55 + hash2(i, 6) * 1.1 : hash2(i, 6) < 0.08 ? 1.8 + hash2(i, 10) * 1.0 : 0.6 + hash2(i, 6) * 1.2, sx: 0.8 + hash2(i, 7) * 0.5, chk: hash2(i, 8) * 0.5 }));
    this.R = opt.R || 180; // alrededor del jugador; las nuevas nacen lejos, fuera de cuadro
    this.started = false;
  }

  inside(poly, x, z) {
    if (x < poly.x0 || x > poly.x1 || z < poly.z0 || z > poly.z1) return false;
    const p = poly.p;
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const zi = p[i + 1], zj = p[j + 1];
      if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c;
    }
    return c;
  }

  polyAt(x, z) {
    for (const poly of this.polys) if (this.inside(poly, x, z)) return poly;
    return null;
  }

  // corriente: a lo largo de las orillas cercanas, hacia río abajo; empuja hacia el centro si está muy cerca de la orilla
  flow(it) {
    const { x, z, poly } = it;
    let fx = 0, fz = 0, dmin = 1e9, nx = 0, nz = 0;
    const cx = Math.floor(x / DRIFT_CELL), cz = Math.floor(z / DRIFT_CELL);
    const dx0 = poly.tx - x, dz0 = poly.tz - z;
    for (let c = cx - 1; c <= cx + 1; c++) for (let r = cz - 1; r <= cz + 1; r++) {
      const L = this.segs.get(c * 100003 + r);
      if (!L) continue;
      for (const s of L) {
        const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez;
        const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
        const d = Math.hypot(x - s[0] - ex * t, z - s[1] - ez * t);
        const l = Math.sqrt(l2);
        let tx = ex / l, tz = ez / l;
        if (tx * dx0 + tz * dz0 < 0) { tx = -tx; tz = -tz; }
        const w = s[6] === poly ? 1 / ((d + 25) * (d + 25)) : 0;
        fx += tx * w; fz += tz * w;
        if (d < dmin && s[6] === poly) { dmin = d; nx = s[4]; nz = s[5]; }
      }
    }
    let l = Math.hypot(fx, fz);
    if (l < 1e-9) { fx = dx0; fz = dz0; l = Math.hypot(fx, fz) || 1; }
    fx /= l; fz /= l;
    // lejos de la orilla, la corriente es más rápida
    const v = it.sp * (0.55 + 0.45 * Math.min(1, dmin / 120));
    it.vx = fx * v; it.vz = fz * v;
    if (dmin < 14) { const k = (14 - dmin) * 0.06; it.vx += nx * k; it.vz += nz * k; }
    return dmin;
  }

  spawn(it, px, pz, rMin) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, r = this.R * Math.sqrt(rMin + Math.random() * (1 - rMin));
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      const poly = this.polyAt(x, z);
      if (!poly) continue;
      it.x = x; it.z = z; it.poly = poly; it.on = true; it.gen = (it.gen || 0) + 1;
      it.puente = !!this.world.bajoPuente?.(x, z, 1.5 + it.sc); it.hunde = it.puente ? 1 : 0;
      if (this.flow(it) < 8) { it.on = false; continue; }
      return true;
    }
    it.on = false;
    return false;
  }

  update(dt, px, pz, t, q) {
    const R = this.R;
    let near = false;
    for (const p of this.polys) if (px > p.x0 - R && px < p.x1 + R && pz > p.z0 - R && pz < p.z1 + R) { near = true; break; }
    this.mesh.visible = near;
    if (!near) { this.started = false; return; }
    const n = Math.min(this.max, this.counts[Math.max(0, Math.min(2, q))]);
    this.mesh.count = n;
    const first = !this.started;
    this.started = true;
    let spawned = 0;
    for (let i = 0; i < n; i++) {
      const it = this.items[i];
      if (it.on) {
        it.x += it.vx * dt; it.z += it.vz * dt;
        it.yaw += it.spin * dt;
        it.chk -= dt;
        if (it.chk <= 0) {
          it.chk = 0.5;
          const far = Math.hypot(it.x - px, it.z - pz) > R * 1.15;
          if (!far && !this.inside(it.poly, it.x, it.z)) it.poly = this.polyAt(it.x, it.z); // del Daule pasa al Guayas
          if (far || !it.poly || this.flow(it) < 2) it.on = false;
          // el tablero de los puentes va a ras del agua: el lechuguín se hunde, pasa por debajo y sale del otro lado
          it.puente = it.on && this.world.bajoPuente?.(it.x, it.z, 1.5 + it.sc);
        }
        it.hunde = Math.max(0, Math.min(1, (it.hunde || 0) + (it.puente ? dt : -dt) * 1.6));
      }
      // las nuevas aparecen lejos (fuera de cuadro); al empezar, en todo el círculo
      if (!it.on && spawned < 6) { spawned++; this.spawn(it, px, pz, first ? 0 : 0.5); }
      if (it.on) {
        const y = 0.06 + 0.035 * Math.sin(t * 1.1 + it.ph) - (it.hunde || 0) * 1.6 * it.sc;
        this.mesh.setMatrixAt(i, M(it.x, y, it.z, it.sc * it.sx, it.sc, it.sc, it.yaw, 0.03 * Math.sin(t * 0.9 + it.ph), 0.03 * Math.cos(t * 0.8 + it.ph)));
      } else this.mesh.setMatrixAt(i, M(0, -50, 0, 0, 0, 0));
    }
    if (first) for (let i = 0; i < n; i++) if (!this.items[i].on) this.spawn(this.items[i], px, pz, 0);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
