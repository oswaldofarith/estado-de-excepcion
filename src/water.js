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
    sh.vertexShader = 'attribute float aRough;\nvarying vec3 vWPos;\nvarying float vWRough;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWRough = aRough;'
    );
    sh.fragmentShader = `#define WATER_Q ${q}\n` + WATER_PARS + sh.fragmentShader
      // manchas de sedimento que derivan despacio (el Guayas es turbio)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float wSed = wNoise(vWPos.xz * 0.006 + vec2(uWTime * 0.004, 0.0)) * 0.65 + wNoise(vWPos.xz * 0.021 - uWTime * 0.006) * 0.35;
  diffuseColor.rgb *= 0.86 + 0.26 * wSed;`)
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
    sky = mix(sky, mix(vec3(1.0), uWHor, 0.3), cl * uWCloud * 1.2);
#endif
    float refl = mix(0.16, 0.8, fres) * (1.0 - 0.55 * uWNight);
    outgoingLight = mix(outgoingLight, sky * (1.0 - 0.8 * uWNight), refl);
    // destellos del sol (de día) o de la luna (de noche) en las crestas
    float sp = pow(max(dot(R, normalize(uWSun)), 0.0), 1100.0) * step(0.02, uWSun.y);
    sp *= smoothstep(0.35, 0.75, wNoise(vWPos.xz * 0.7 + vec2(uWTime * 0.9, -uWTime * 0.6)));
    outgoingLight += uWSunCol * min(sp, 1.0) * (1.1 - 0.7 * uWNight);
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gye-water-2-q' + (world.facadeQ | 0);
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
  add(x1, z1, x2, z2, nA, nB, width, mud, foam) {
    const b = this.pos.length / 3;
    const y = 0.03;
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
    this.q = world.facadeQ | 0;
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

  update(dt, daynight, sun, cloudOff) {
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
  }
}
