// El protagonista, como en su hoja de personaje: hombre maduro y fornido, chaqueta de cuero negra abierta
// (cuello, puños y ruedo de punto, cierre, bolsillos), camisa negra estampada, dos cadenas de oro, reloj de oro
// en la muñeca izquierda y pulsera en la derecha, jean oscuro recto con correa café, botas de cuero con suela
// gruesa; pelo oscuro peinado hacia atrás con degradado a los lados, barba tupida unida a las patillas.
// La malla es un cuerpo humano modelado de verdad (base de MakeHuman, CC0) ajustado a la hoja y vestido en
// pipeline/human (ver su README); la cara lleva su propia textura. Es una sola malla con esqueleto de 27 huesos
// (SkinnedMesh, una llamada de dibujo): los 14 de siempre (los que mueven las animaciones y la pelea) más
// cuello, clavículas, manos, dedos, pulgares y puntas de los pies, que siguen a los de siempre.
// Se mueve con animaciones de captura de movimiento de personas reales (heroanim-data.js): parado, caminar,
// trotar, correr, saltar, sentarse y pararse, mezcladas según la velocidad.
// Mira hacia +x (como el resto de personas del juego); los pies apoyan en y = 0.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { HERO_BODY } from './herobody-data.js';
import { HERO_ANIMS } from './heroanim-data.js';
import { qmul, qconj, qrot, qaxis, twoBone } from './pisada.js';
import { FightLayer, LOWER, FIGHT } from './fightanim.js';

// huesos: nombre, padre, posición de la articulación (en el modelo, de pie). Los 14 primeros son los de
// las animaciones (mismo orden que heroanim-data.js y fightanim.js).
const BONES = HERO_BODY.bones;
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const ANB = 14; // huesos con animación
const FIST = [1.3, 1.45, 0.4, 1.3, 1.3]; // puño cerrado (radianes): nudillo, segunda falange, pulgar hacia la palma, hacia abajo, cruzado
const _tq = new THREE.Quaternion(), _tq2 = new THREE.Quaternion();

const b64 = (s) => {
  if (typeof atob === 'function') { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; }
  const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
function buildGeometry() {
  const D = HERO_BODY, n = D.n;
  const geo = new THREE.BufferGeometry();
  const pos = new Int16Array(b64(D.pos)), nrm = new Int8Array(b64(D.nrm)), uv = new Uint16Array(b64(D.uv));
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  for (let i = 0; i < n * 3; i++) { P[i] = pos[i] / D.pq; N[i] = nrm[i] / 127; }
  for (let i = 0; i < n * 2; i++) U[i] = uv[i] === 65535 ? -1 : uv[i] / 65534;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Uint8BufferAttribute(new Uint8Array(b64(D.col)), 3, true));
  geo.setAttribute('huv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(new Uint8Array(b64(D.si))), 4));
  geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(new Uint8Array(b64(D.sw)), 4, true));
  // qué tela es cada vértice: 0 piel, 1 camisa, 2 jean, 3 pelo, 4 barba, 5 cuero café (botas, correa),
  // 6 cuero de la chaqueta, 7 tejido de punto, 8-9 metal (oro, cierre, hebilla), 10 ojos
  geo.setAttribute('cloth', new THREE.Float32BufferAttribute(Float32Array.from(new Uint8Array(b64(D.cloth))), 1));
  // el arte de la hoja proyectado: coordenada en el atlas para la vista de frente, la de espalda y la de lado,
  // y cuánto pesa cada una (el cuarto canal: cuánto manda la hoja sobre el color liso)
  if (D.pw) {
    // la pose de la hoja (brazos y piernas un poco abiertos) con los mismos huesos y pesos de la piel; en esa pose
    // la coordenada del atlas es lineal en la posición
    const si = new Uint8Array(b64(D.si)), sw = new Uint8Array(b64(D.sw));
    const chains = [];
    for (const [s, sg] of [['L', 1], ['R', -1]]) {
      chains.push([B['arm' + s], sg * D.pose.arm, ['arm', 'fore', 'hand', 'fing', 'thumb'].map((k) => B[k + s])]);
      chains.push([B['thigh' + s], sg * D.pose.leg, ['thigh', 'shin', 'foot', 'toe'].map((k) => B[k + s])]);
    }
    const PU = new Float32Array(n * 6), cloth8 = new Uint8Array(b64(D.cloth));
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      let ay = y, az = z;
      for (const [root, a, bs] of chains) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (bs.includes(si[i * 4 + k])) w += sw[i * 4 + k] / 255;
        if (w === 0) continue;
        const J = BONES[root], dy = y - J[3], dz = z - J[4], c = Math.cos(a), s = Math.sin(a);
        ay += w * (c * dy - s * dz + J[3] - y); az += w * (s * dy + c * dz + J[4] - z);
      }
      // lo alto del cuello de la chaqueta lee el cuero de la hoja de justo debajo, doblado hacia abajo (la hoja pinta
      // ahí la piel del cuello y la barba)
      const cl = D.pose.collar;
      if (cl && (cloth8[i] === 6 || cloth8[i] === 7) && y > cl[0]) ay -= 2 * (y - cl[0]) + cl[1];
      // la cara de la hoja va un poco más arriba que la de la malla: la altura de la cabeza se corre por tramos
      const wp = D.pose.warp;
      if (wp && ay > wp[0][0]) {
        let k = 1;
        while (k < wp.length - 1 && ay > wp[k][0]) k++;
        const t = Math.min(1, (ay - wp[k - 1][0]) / (wp[k][0] - wp[k - 1][0]));
        ay = wp[k - 1][1] + t * (wp[k][1] - wp[k - 1][1]);
      }
      for (let j = 0; j < 3; j++) {
        const [fu, fv] = D.pfit[j], [lo, hi] = D.pclamp[j];
        const u = fu[0] + fu[1] * x + fu[2] * ay + fu[3] * az, v = fv[0] + fv[1] * x + fv[2] * ay + fv[3] * az;
        PU[i * 6 + j * 2] = Math.min(hi, Math.max(lo, u)); PU[i * 6 + j * 2 + 1] = Math.min(0.999, Math.max(0.001, v));
      }
    }
    const ib = new THREE.InterleavedBuffer(PU, 6);
    geo.setAttribute('puvA', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    geo.setAttribute('puvB', new THREE.InterleavedBufferAttribute(ib, 2, 4));
    geo.setAttribute('pw', new THREE.Uint8BufferAttribute(new Uint8Array(b64(D.pw)), 4, true));
  }
  geo.setIndex(new THREE.Uint16BufferAttribute(new Uint16Array(b64(D.idx)), 1));
  geo.computeBoundingSphere();
  return geo;
}
// textura de la cara y el pelo (solo la usan los vértices de la cabeza)
const heroTex = new THREE.Texture();
heroTex.colorSpace = THREE.SRGBColorSpace;
heroTex.anisotropy = 4;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => { heroTex.image = im; heroTex.needsUpdate = true; };
  im.src = HERO_BODY.tex;
}
// el atlas de la hoja (frente, espalda y lado del arte del protagonista)
const sheetTex = new THREE.Texture();
sheetTex.colorSpace = THREE.SRGBColorSpace;
sheetTex.anisotropy = 4;
sheetTex.flipY = false; // las coordenadas del atlas cuentan desde arriba, como las filas de la hoja
if (typeof Image !== 'undefined' && HERO_BODY.ptex) {
  const im = new Image();
  im.onload = () => { sheetTex.image = im; sheetTex.needsUpdate = true; };
  im.src = HERO_BODY.ptex;
}

// Textura de la ropa y el pelo, hecha en el sombreador sobre la posición de reposo de cada vértice (así se
// queda pegada a la tela al moverse): lino con hebras y las alforzas de la guayabera, sarga del pantalón,
// mechones del pelo, barba tupida, cuero de los zapatos. De lejos se apaga sola para no titilar.
const CLOTH_GLSL = /* glsl */ `
varying vec3 vRest;
flat varying float vCloth;
varying vec2 vHUv;
varying vec4 vPuvA;
varying vec2 vPuvB;
varying vec4 vPw;
uniform sampler2D heroTex;
uniform sampler2D sheetTex;
uniform float sheetOn;
float gSa = 0.0;
vec3 gSc = vec3(0.0);
float hLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// el mapeo de tonos Neutral del juego resta hasta 0,04 en los oscuros (oscurece y satura el jean, la piel en sombra y
// el pelo); para lo que viene de la hoja se deshace antes, así sale con el color dibujado
vec3 hInvNeutral(vec3 c) {
  float t = min(c.r, min(c.g, c.b));
  float x = t < 0.04 ? 0.4 * sqrt(max(t, 0.0)) : t + 0.04;
  return c + (x < 0.08 ? x - 6.25 * x * x : 0.04);
}
float hN(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  #define H(c) fract(sin(dot(i + c, vec3(127.1, 311.7, 74.7))) * 43758.5453)
  return mix(mix(mix(H(o.xxx), H(o.yxx), f.x), mix(H(o.xyx), H(o.yyx), f.x), f.y),
             mix(mix(H(o.xxy), H(o.yxy), f.x), mix(H(o.xyy), H(o.yyy), f.x), f.y), f.z);
  #undef H
}
// cuánto se ve un detalle de esa frecuencia a este tamaño en pantalla
float hAA(float f) { return 1.0 - smoothstep(0.25, 0.6, f * length(fwidth(vRest))); }
`;
const CLOTH_APPLY = /* glsl */ `
{
  vec3 p = vRest;
  float k = vCloth, m = 1.0;
  if (vHUv.x >= 0.0) diffuseColor.rgb = diffuse * texture2D(heroTex, vHUv).rgb; // cara, pelo y barba: la textura trae su color
  if (k > 9.5) {
    // ojos: lisos
  } else if (k > 0.5 && k < 1.5) {
    // camisa negra con estampado de arabescos, en tono sobre tono
    float sw = sin(dot(p.zy, vec2(70.0, 46.0)) + hN(p * 14.0) * 6.0) * sin(dot(p.zy, vec2(-38.0, 64.0)) + hN(p * 9.0) * 5.0);
    m += smoothstep(0.2, 0.7, sw) * 0.55 * hAA(70.0);
    m += (hN(p * 6.0) - 0.5) * 0.1;
  } else if (k > 1.5 && k < 2.5) {
    // jean: sarga en diagonal, más gastado al frente de los muslos y con arrugas detrás de la rodilla
    m += sin((p.y + 0.6 * (p.x + p.z)) * 300.0) * 0.06 * hAA(50.0);
    m += (hN(p * vec3(30.0, 6.0, 30.0)) - 0.5) * 0.14;
    m += smoothstep(0.03, 0.09, p.x) * smoothstep(0.6, 0.76, p.y) * (1.0 - smoothstep(0.92, 1.02, p.y)) * 0.28;
  } else if (k > 2.5 && k < 3.5) {
    // pelo: mechones peinados hacia atrás, más claros arriba
    m += (hN(p * vec3(30.0, 90.0, 150.0)) - 0.5) * 0.34 * hAA(150.0);
    m += (hN(p * 160.0) - 0.5) * 0.2 * hAA(160.0);
    m += smoothstep(1.85, 1.94, p.y) * 0.12;
  } else if (k > 3.5 && k < 4.5) {
    // barba tupida: puntos de pelo
    m += (hN(p * 210.0) - 0.5) * 0.42 * hAA(210.0);
    m += (hN(p * 40.0) - 0.5) * 0.12;
  } else if (k > 4.5 && k < 5.5) {
    // cuero café: poro y raspones
    m += (hN(p * 70.0) - 0.5) * 0.14 * hAA(70.0) + (hN(p * 9.0) - 0.5) * 0.14;
  } else if (k > 5.5 && k < 6.5) {
    // cuero de la chaqueta: arrugas largas que se aclaran en los dobleces, poro fino
    float cr = hN(p * vec3(16.0, 34.0, 16.0));
    m += smoothstep(0.55, 0.8, cr) * 0.5 - 0.06;
    m += (hN(p * 90.0) - 0.5) * 0.12 * hAA(90.0);
  } else if (k > 6.5 && k < 7.5) {
    // tejido de punto: canales finos
    m += sin((p.x * 0.7 + p.z) * 420.0) * 0.18 * hAA(420.0);
  } else if (k > 7.5) {
    // metal: un poco de brillo irregular
    m += (hN(p * 120.0) - 0.5) * 0.25;
  } else {
    // piel: apenas más rosada en mejillas y nudillos, sin manchas
    m += (hN(p * 6.0) - 0.5) * 0.05;
    // cuello: sombra bajo la barba y a los costados, como el cuello dibujado en la hoja del rostro
    // (en la cabeza, pw.x dice cuánto es cuello: donde la cabeza baja al cuello lleva la misma sombra)
    float nkW = vHUv.x < 0.0 ? 1.0 : vPw.x;
    if (nkW > 0.001 && p.y > 1.46 && abs(p.z) < 0.11) {
      float nk = smoothstep(1.46, 1.52, p.y) * nkW;
      m *= 1.0 - nk * (0.3 * smoothstep(1.57, 1.635, p.y) + 0.16 * smoothstep(0.03, 0.075, abs(p.z)));
      m *= 1.0 - nk * 0.08 * smoothstep(0.0015, 0.0, abs(abs(p.z) - 0.028 + 0.12 * (p.y - 1.55))) * smoothstep(1.5, 1.56, p.y);
    }
  }
  // el arte de la hoja manda donde se proyecta: trae su propio cuero, costuras, estampado y gastado
  float sa = vPw.w * sheetOn;
  gSa = sa;
  if (sa > 0.001) {
    vec3 w = vPw.xyz / max(vPw.x + vPw.y + vPw.z, 1e-4);
    vec3 sc = texture2D(sheetTex, vPuvA.xy).rgb * w.x + texture2D(sheetTex, vPuvA.zw).rgb * w.y + texture2D(sheetTex, vPuvB).rgb * w.z;
    gSc = diffuse * sc;
    m = mix(m, 1.0, sa);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * sc, sa);
  }
  diffuseColor.rgb *= m;
  // la cabeza y los ojos (textura de la hoja del rostro), las manos y demás piel sin proyectar: van por el mismo camino que la hoja (su color de piel de la hoja, con la luz
  // suave y sin el oscurecido del mapeo de tonos); si no, quedaban naranjas junto a la cara
  if (sheetOn > 0.5 && (vCloth < 0.5 || vHUv.x >= 0.0)) { gSc = mix(diffuseColor.rgb, gSc, sa); gSa = 1.0; }
  // el cuero de la chaqueta donde no llega la hoja (lo alto del cuello, el canto junto a la garganta): con su color
  // de cuero de la hoja y la misma luz que el resto de la chaqueta (con la del juego quedaba casi negro)
  else if (sheetOn > 0.5 && vCloth > 5.5 && vCloth < 7.5 && p.y > 1.5) { gSc = mix(diffuseColor.rgb, gSc, sa); gSa = 1.0; }
}
`;
// brillo de borde: el cuero y el oro reflejan algo de luz al mirarlos de canto
const SHEEN_APPLY = /* glsl */ `
{
  // el arte de la hoja ya trae su luz y sus sombras dibujadas: con la luz del juego encima quedaba la mitad de claro
  // (o menos) que la hoja. Donde se proyecta, el color sale de la hoja tal cual a pleno día, con un poco del
  // sombreado del juego (sol, sombras) y bajando con la luz de la escena (atardecer, noche, lluvia)
  #if NUM_HEMI_LIGHTS > 0 && NUM_DIR_LIGHTS > 0
  if (gSa > 0.001) {
    float Ls = 0.5 * (hLum(hemisphereLights[0].skyColor) + hLum(hemisphereLights[0].groundColor)) + 0.5 * hLum(directionalLights[0].color);
    float Lsurf = hLum(outgoingLight) / max(hLum(diffuseColor.rgb), 1e-4);
    float shade = pow(clamp(Lsurf / max(Ls * 0.3183, 1e-4), 0.15, 2.0), 0.45);
    vec3 lit = gSc * shade * pow(clamp(Ls / 1.55, 0.0, 1.3), 0.6);
    outgoingLight = mix(outgoingLight, hInvNeutral(lit), gSa);
  }
  #else
  outgoingLight *= 1.0 + 0.9 * gSa;
  #endif
  float fr = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5);
  // (lo que viene de la hoja ya trae sus brillos dibujados: los de aquí van suaves encima, si no el cuero se agrisa)
  float gl = 1.0 - 0.75 * gSa;
  if (vCloth > 5.5 && vCloth < 6.5) outgoingLight += (vec3(0.1, 0.1, 0.11) * fr + vec3(0.012)) * gl;
  else if (vCloth > 4.5 && vCloth < 5.5) outgoingLight += vec3(0.05, 0.04, 0.03) * fr * gl;
  else if (vCloth > 7.5 && vCloth < 9.5) outgoingLight += diffuseColor.rgb * (0.3 + 0.8 * fr);
  // brillo del cuero (chaqueta y botas): un reflejo del sol, como en la hoja; la luz del juego no tiene brillo propio
  #if NUM_DIR_LIGHTS > 0
  if (vCloth > 4.5 && vCloth < 6.5) {
    vec3 hv = normalize(directionalLights[0].direction + normalize(vViewPosition));
    float sp = pow(max(dot(normal, hv), 0.0), 18.0);
    outgoingLight += directionalLights[0].color * sp * (vCloth > 5.5 ? 0.16 : 0.08) * gl;
  }
  #endif
  // luz de relleno en la piel y la cara (como la luz de personaje de los juegos): la cara no queda negra a contraluz
  if (vCloth < 0.5 || vHUv.x >= 0.0) outgoingLight += diffuseColor.rgb * 0.22 * (1.0 - gSa);
}
`;
const matHero = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
matHero.onBeforeCompile = (sh) => {
  sh.uniforms.heroTex = { value: heroTex };
  sh.uniforms.sheetTex = { value: sheetTex };
  sh.uniforms.sheetOn = { value: HERO_BODY.pw ? 1 : 0 };
  sh.vertexShader = 'attribute float cloth;\nattribute vec2 huv;\nattribute vec4 puvA;\nattribute vec2 puvB;\nattribute vec4 pw;\n' +
    'varying vec3 vRest;\nflat varying float vCloth;\nvarying vec2 vHUv;\nvarying vec4 vPuvA;\nvarying vec2 vPuvB;\nvarying vec4 vPw;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvCloth = cloth;\nvHUv = huv;\nvPuvA = puvA;\nvPuvB = puvB;\nvPw = pw;');
  sh.fragmentShader = CLOTH_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + CLOTH_APPLY)
    .replace('#include <opaque_fragment>', SHEEN_APPLY + '#include <opaque_fragment>');
};
matHero.customProgramCacheKey = () => 'gye-hero-cloth-10';

let heroGeo = null;
export function makeHero(opts = {}) {
  heroGeo ??= buildGeometry();
  const bones = BONES.map(([name, parent, x, y, z]) => {
    const bone = new THREE.Bone();
    bone.name = name;
    if (parent < 0) bone.position.set(x, y, z);
    else { const p = BONES[parent]; bone.position.set(x - p[2], y - p[3], z - p[4]); }
    return bone;
  });
  BONES.forEach(([, parent], i) => { if (parent >= 0) bones[parent].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(heroGeo, matHero);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.frustumCulled = false; // siempre está en pantalla; evita recalcular la esfera con los huesos
  const g = new THREE.Group();
  g.add(mesh);
  const rest = bones.map((bn) => bn.position.clone());
  g.userData = { hero: true, mesh, bones, rest, phase: 0, move: 0, run: 0, lean: 0, look: 0, gy: 0, gp: 0, ex: 0, bp: 0, t: 0, it: 0,
    w: [1, 0, 0], act: null, at: 0, arate: 1, aw: 0, ahold: false };
  regPerson(g, (opts.scale || 1.05) * UP); // mismo tamaño que el resto de personas
  return g;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// Animaciones: cuaterniones locales de los 14 huesos de siempre y desplazamiento de la cadera, cuadro por cuadro.
// Las vueltas de caminar, trotar y correr empiezan con el pie izquierdo adelante, así se mezclan
// en la misma fase del paso.
const NB = ANB;
// (retarget.py ya pasa las capturas al largo de estas piernas: paso y cadera vienen a escala)
const LEGK = 1;
const CLIP = {};
for (const [k, c] of Object.entries(HERO_ANIMS)) {
  CLIP[k] = { dur: c.dur, stride: c.stride * LEGK, n: c.n, loop: ['walk', 'jog', 'run', 'idle'].includes(k),
    q: Float32Array.from(c.q, (v) => v / 1000), h: Float32Array.from(c.h, (v) => (v / 1000) * LEGK) };
}
const LOCO = [CLIP.walk, CLIP.jog, CLIP.run];
// velocidad natural de cada una (en largos del modelo por segundo): ~1,7 caminar, ~3,2 trotar, ~4,3 correr
const NAT = LOCO.map((c) => c.stride / c.dur);

const accQ = new Float32Array(NB * 4), accH = new Float32Array(3);
let accN = 0;
function addClip(c, x, w) {
  if (w < 1e-4) return;
  // x: cuadro (con fracción); las vueltas dan la vuelta, los tramos se quedan en el último cuadro
  let i0, i1, f;
  if (c.loop) { x = ((x % c.n) + c.n) % c.n; i0 = Math.floor(x); i1 = (i0 + 1) % c.n; f = x - i0; }
  else { x = Math.max(0, Math.min(c.n - 1, x)); i0 = Math.min(c.n - 2, Math.floor(x)); i1 = i0 + 1; f = x - i0; }
  const q = c.q, a = i0 * NB * 4, b = i1 * NB * 4;
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    let ax = q[a + o], ay = q[a + o + 1], az = q[a + o + 2], aw = q[a + o + 3];
    let bx = q[b + o], by = q[b + o + 1], bz = q[b + o + 2], bw = q[b + o + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let x2 = ax + (bx - ax) * f, y2 = ay + (by - ay) * f, z2 = az + (bz - az) * f, w2 = aw + (bw - aw) * f;
    // mismo hemisferio que lo ya sumado
    if (accN && accQ[o] * x2 + accQ[o + 1] * y2 + accQ[o + 2] * z2 + accQ[o + 3] * w2 < 0) { x2 = -x2; y2 = -y2; z2 = -z2; w2 = -w2; }
    accQ[o] += x2 * w; accQ[o + 1] += y2 * w; accQ[o + 2] += z2 * w; accQ[o + 3] += w2 * w;
  }
  const h = c.h, ha = i0 * 3, hb = i1 * 3;
  for (let k = 0; k < 3; k++) accH[k] += (h[ha + k] + (h[hb + k] - h[ha + k]) * f) * w;
  accN++;
}

// Empieza una animación de una sola vez: 'jump' (saltar), 'sit' (sentarse para entrar al carro),
// 'stand' (pararse al bajar). rate: más rápido que la captura; hold: se queda en el último cuadro;
// now: sin mezclar desde la pose anterior. Devuelve cuánto dura (s).
export function heroAction(g, name, { rate = 1, hold = false, now = false } = {}) {
  const u = g.userData, c = CLIP[name];
  if (!u || !c) return 0;
  u.act = name; u.at = 0; u.arate = rate; u.ahold = hold;
  if (now) u.aw = 1;
  return c.dur / rate;
}
// corta la animación de una sola vez (por ejemplo, si el juego mueve al jugador a otro lado)
export function heroStop(g) { const u = g.userData; if (u) { u.act = null; u.aw = 0; } }
// La capa de pelea (fightanim.js): puñetes, patadas, guardia, golpes recibidos y caídas van encima de todo lo
// demás. heroFight(g) la devuelve (se crea al pedirla): .play('punchR'), .stop(), .cut()
export function heroFight(g) { const u = g.userData; return u.fl || (u.fl = new FightLayer(HERO_FIGHT)); }
// golpes de boxeadores reales (retarget.py, fight_*): reemplazan los de poses clave solo en el protagonista.
// Van un poco más rápidos que la captura (el juego pide golpes vivos); el momento del golpe, desde cuándo se
// encadena y por dónde entra encadenado se escalan con la duración
const FSPD = 1.25;
// el golpe de captura pega cuando pega el boxeador; lo que se puede encadenar va igual de lejos detrás del golpe que en
// la animación de poses clave, y la entrada encadenada se adelanta en la misma proporción
function fightTimes(base, hit, r) {
  return { hit, cancel: Math.min(base.dur * r, hit + (base.cancel - base.hit) * r), skip: Math.min(hit * 0.5, (base.skip || 0) * (hit / base.hit)) };
}
const HERO_FIGHT = {};
for (const [k, c] of Object.entries(HERO_ANIMS)) {
  if (!k.startsWith('fight_')) continue;
  const name = k.slice(6), base = FIGHT[name];
  if (!base) continue;
  // la guardia es una vuelta: sampleFight espera el primer cuadro repetido al final
  const cq = base.loop ? [...c.q, ...c.q.slice(0, 56)] : c.q, ch = base.loop ? [...c.h, ...c.h.slice(0, 3)] : c.h;
  const dur = base.loop ? c.dur : c.dur / FSPD, r = dur / base.dur;
  HERO_FIGHT[name] = { ...base, name, dur, n: cq.length / 56, q: Float32Array.from(cq, (v) => v / 1000), h: Float32Array.from(ch, (v) => v / 1000),
    ...(c.hit != null ? fightTimes(base, c.hit / FSPD, r) : {}) };
}
// ¿está saltando (la animación de una sola vez es el salto)?
export function heroJumping(g) { const u = g.userData; return u.act === 'jump' && u.at < CLIP.jump.dur * 0.8; }
// tiempo que le queda a la animación de una sola vez (0 si no hay)
export function heroActionLeft(g) {
  const u = g.userData;
  return u.act ? Math.max(0, (CLIP[u.act].dur - u.at) / u.arate) : 0;
}

const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion();
const _ax = new THREE.Vector3(1, 0, 0), _ay = new THREE.Vector3(0, 1, 0), _az = new THREE.Vector3(0, 0, 1);

// speed: m/s (como Player.speed); turn: rad/s del rumbo (para inclinarse en las curvas)
// ground(x, z, ref): altura del piso en el mundo (suelo.js); con ella cada pie pisa lo que tiene debajo
// gaze: punto del mundo que mira (mirada.js) o null
export function animateHero(g, speed, dt, turn = 0, ground = null, gaze = null) {
  const u = g.userData, bn = u.bones;
  if (!u.hero) return;
  u.t += dt;
  // velocidad respecto al cuerpo: el mismo paso se ve igual de cerca (vista baja) o de lejos
  const v = speed / (g.scale.x || 1);
  // cuánto de cada andar: caminar → trotar → correr
  let tw = 1, tj = 0, tr = 0;
  if (v > NAT[2]) { tw = 0; tr = 1; }
  else if (v > NAT[1]) { tr = (v - NAT[1]) / (NAT[2] - NAT[1]); tj = 1 - tr; tw = 0; }
  else if (v > NAT[0]) { tj = (v - NAT[0]) / (NAT[1] - NAT[0]); tw = 1 - tj; }
  const k = Math.min(1, dt * 5), w = u.w;
  w[0] += (tw - w[0]) * k; w[1] += (tj - w[1]) * k; w[2] += (tr - w[2]) * k;
  const ws = w[0] + w[1] + w[2]; w[0] /= ws; w[1] /= ws; w[2] /= ws;
  u.move += (smooth((v - 0.05) / 0.9) - u.move) * Math.min(1, dt * 7);
  u.run = w[1] + w[2]; // trotar o correr: hay un instante con los dos pies en el aire
  // girar parado: da pasitos en el sitio en vez de rotar sobre los pies quietos
  const tsw = smooth((Math.abs(turn) - 1.2) / 2.5) * (1 - smooth(v / 1.2)) * (u.act || (u.fl && u.fl.c) ? 0 : 1);
  u.ts = (u.ts || 0) + (tsw - (u.ts || 0)) * Math.min(1, dt * 6);
  const mv = Math.max(u.move, 0.55 * u.ts);
  // la fase avanza con lo recorrido; muy despacio, el paso no se vuelve cámara lenta
  const stride = w[0] * LOCO[0].stride + w[1] * LOCO[1].stride + w[2] * LOCO[2].stride;
  u.phase = (u.phase + (Math.max(v, NAT[0] * 0.55 * mv) / stride) * dt) % 1;
  u.it = (u.it + dt) % CLIP.idle.dur;

  // animación de una sola vez encima (saltar, sentarse, pararse)
  let aw = 0, ac = null;
  if (u.act) {
    ac = CLIP[u.act];
    u.at += dt * u.arate;
    const done = u.at >= ac.dur;
    if (done && !u.ahold) u.aw -= u.aw * Math.min(1, dt * 7);
    else u.aw += (1 - u.aw) * Math.min(1, dt * 14);
    if (done && !u.ahold && u.aw < 0.01) { u.act = null; u.aw = 0; ac = null; }
    aw = u.aw;
  }

  accQ.fill(0); accH.fill(0); accN = 0;
  if (ac) addClip(ac, (u.at / ac.dur) * (ac.n - 1), aw);
  const lw0 = 1 - aw;
  for (let i = 0; i < 3; i++) addClip(LOCO[i], u.phase * LOCO[i].n, lw0 * mv * w[i]);
  addClip(CLIP.idle, (u.it / CLIP.idle.dur) * CLIP.idle.n, lw0 * (1 - mv));
  for (let j = 0; j < NB; j++) {
    const o = j * 4;
    const l = Math.hypot(accQ[o], accQ[o + 1], accQ[o + 2], accQ[o + 3]) || 1;
    bn[j].quaternion.set(accQ[o] / l, accQ[o + 1] / l, accQ[o + 2] / l, accQ[o + 3] / l);
  }
  const hips = bn[B.hips], r0 = u.rest[B.hips];
  hips.position.set(r0.x + accH[0], r0.y + accH[1], r0.z + accH[2]);

  // pelea: el golpe (o la guardia, o la caída) manda sobre lo anterior; en guardia y caminando, las piernas
  // siguen el paso y solo el tronco y los brazos pelean
  const fl = u.fl;
  let fw = 0, fwLow = 0, fAir = false;
  if (fl && fl.c) {
    fw = fl.update(dt);
    if (fw > 0) {
      const c = fl.c, fq = fl.q;
      fAir = !!c.air;
      fwLow = fw * (c.legsFree ? 1 - smooth(mv * 1.6) : 1);
      for (let j = 0; j < NB; j++) {
        const wj = LOWER[j] ? fwLow : fw;
        if (wj < 1e-4) continue;
        const o = j * 4, q = bn[j].quaternion;
        const d = q.x * fq[o] + q.y * fq[o + 1] + q.z * fq[o + 2] + q.w * fq[o + 3] < 0 ? -1 : 1;
        q.set(q.x + (fq[o] * d - q.x) * wj, q.y + (fq[o + 1] * d - q.y) * wj, q.z + (fq[o + 2] * d - q.z) * wj, q.w + (fq[o + 3] * d - q.w) * wj).normalize();
      }
      hips.position.x += (r0.x + fl.h[0] - hips.position.x) * fwLow;
      hips.position.y += (r0.y + fl.h[1] - hips.position.y) * fwLow;
      hips.position.z += (r0.z + fl.h[2] - hips.position.z) * fwLow;
    }
  }
  const lw = lw0 * (1 - fw); // cuánto queda de andar o estar parado (para mirar, respirar, inclinarse)

  // inclinarse hacia adentro en las curvas, más corriendo; la cabeza se queda más derecha
  const leanWant = Math.max(-0.15, Math.min(0.15, turn * speed * 0.016)) * lw;
  u.lean += (leanWant - u.lean) * Math.min(1, dt * 6);
  hips.quaternion.premultiply(_q.setFromAxisAngle(_ax, u.lean));
  bn[B.head].quaternion.multiply(_q.setFromAxisAngle(_ax, -u.lean * 0.5));
  // al doblar, la cabeza mira primero hacia donde va y el pecho la sigue un poco
  const lookWant = Math.max(-0.45, Math.min(0.45, -turn * 0.12)) * (0.4 + 0.6 * mv) * lw;
  u.look += (lookWant - u.look) * Math.min(1, dt * 8);
  // mirar lo que pasa cerca (un carro, alguien): la cabeza gira y el pecho la sigue un poco;
  // corriendo casi no, y si queda muy atrás no se tuerce
  let gyw = 0, gpw = 0;
  if (gaze) {
    const m = g.matrix.elements, s2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1;
    const dx = gaze.x - m[12], dz = gaze.z - m[14];
    const lx = (m[0] * dx + m[2] * dz) / s2, lz = (m[8] * dx + m[10] * dz) / s2;
    const a = Math.atan2(-lz, lx);
    const k = 1 - smooth((Math.abs(a) - 1.25) / 0.5);
    gyw = Math.max(-1.15, Math.min(1.15, a)) * k;
    gpw = Math.max(-0.35, Math.min(0.3, Math.atan2(gaze.y - (m[13] + 1.75 * Math.sqrt(s2)), Math.hypot(dx, dz)))) * k;
  }
  const gw = lw * (1 - 0.75 * u.run * mv);
  u.gy += (gyw * gw - u.gy) * Math.min(1, dt * 3.5);
  u.gp += (gpw * gw - u.gp) * Math.min(1, dt * 3.5);
  // parado: la captura de reposo está algo encorvada y mira mucho a los lados por su cuenta; se endereza
  // un poco y la cabeza vuelve al frente, así lo que mira lo decide lo que pasa cerca (mirada.js)
  const iw = lw * (1 - mv);
  if (iw > 1e-3) {
    rotModel(bn, B.spine, _az, 0.11 * iw);
    rotModel(bn, B.chest, _az, 0.07 * iw);
    modelQ(bn, B.chest, _P2); modelQ(bn, B.head, _G2);
    _v1.set(1, 0, 0).applyQuaternion(_P2); _v2.set(1, 0, 0).applyQuaternion(_G2);
    const dyaw = Math.atan2(-_v2.z, _v2.x) - Math.atan2(-_v1.z, _v1.x);
    const d = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    rotModel(bn, B.head, _ay, -0.8 * d * iw);
  }
  // (los giros van en el espacio del cuerpo: girar = alrededor de la vertical, asentir = del eje lateral,
  // sea como sea que la captura tenga orientado cada hueso)
  rotModel(bn, B.spine, _ay, u.gy * 0.1);
  rotModel(bn, B.chest, _ay, u.look * 0.3 + u.gy * 0.22);
  rotModel(bn, B.head, _az, u.gp * 0.8);
  rotModel(bn, B.head, _ay, u.look + u.gy * 0.68);

  // respira: el pecho sube y los hombros se abren un poco; después de correr, más hondo y más rápido
  u.ex += ((u.run * mv > 0.5 ? 1 : 0) - u.ex) * dt * (u.run * mv > 0.5 ? 0.12 : 0.05);
  u.bp = (u.bp + dt * Math.PI * 2 * (0.27 + 0.33 * u.ex)) % (Math.PI * 2);
  const br = Math.sin(u.bp) * (1 + 1.6 * u.ex) * (0.35 + 0.65 * (1 - mv)) * lw;
  rotModel(bn, B.spine, _az, 0.007 * br);
  rotModel(bn, B.chest, _az, 0.016 * br);
  rotModel(bn, B.head, _az, -0.023 * br);
  rotModel(bn, B.armL, _ax, 0.018 * br);
  rotModel(bn, B.armR, _ax, -0.018 * br);
  // los brazos, un poco abiertos: con estas proporciones (cadera ancha, brazos pegados) la mano no roza el muslo
  rotModel(bn, B.armL, _ax, 0.11 * lw);
  rotModel(bn, B.armR, _ax, -0.11 * lw);

  // huesos de ayuda: el cuello acompaña a la cabeza, las clavículas un poco a los brazos; los dedos van
  // algo cerrados y en la pelea hacen puño
  for (const [h, src, f] of HELP) bn[h].quaternion.identity().slerp(bn[src].quaternion, f);
  u.fist = (u.fist || 0) + ((fl && fl.c ? 1 : 0) - (u.fist || 0)) * Math.min(1, dt * 12);
  // corriendo, las manos se cierran a medias (no van con los dedos abiertos)
  const rc = 0.45 * u.run * mv * (1 - u.fist);
  // dos articulaciones por dedo: nudillo y segunda falange (la malla ya trae los dedos algo doblados)
  const fa = 0.06 + FIST[0] * u.fist + rc, fb = 0.04 + FIST[1] * u.fist + 0.8 * rc, ta = 0.08 + FIST[2] * u.fist + 0.5 * rc;
  bn[B.fingL].quaternion.setFromAxisAngle(_ax, -fa); bn[B.fingR].quaternion.setFromAxisAngle(_ax, fa);
  bn[B.fing2L].quaternion.setFromAxisAngle(_ax, -fb); bn[B.fing2R].quaternion.setFromAxisAngle(_ax, fb);
  // el pulgar se dobla hacia abajo y se cruza delante de los dedos (si solo gira hacia la palma queda tieso afuera)
  const tz = 0.24 + (FIST[3] - 0.24) * u.fist, ty = 0.24 + (FIST[4] - 0.24) * u.fist; // (algo plegado también en reposo: abierto se veía tieso)
  bn[B.thumbL].quaternion.setFromAxisAngle(_ay, -ty).multiply(_tq.setFromAxisAngle(_az, -tz)).multiply(_tq2.setFromAxisAngle(_ax, -ta));
  bn[B.thumbR].quaternion.setFromAxisAngle(_ay, ty).multiply(_tq.setFromAxisAngle(_az, -tz)).multiply(_tq2.setFromAxisAngle(_ax, ta));

  // pies en el suelo: parado y caminando el pie de apoyo pisa justo; trotando, corriendo y saltando
  // la cadera sigue la captura (con su instante en el aire), y ningún pie se hunde
  const low = Math.min(soleY(bn, B.thighL, B.shinL, B.footL), soleY(bn, B.thighR, B.shinR, B.footR));
  let corr = -low * lw0 * (1 - fwLow) * (1 - u.run * mv);
  if (low + corr < 0 && !fAir) corr = -low;
  hips.position.y += corr;

  // cada pie sobre su piso (vereda, calle, escalón, rampa); en el aire o en el suelo tendido, no
  if (ground) footIK(g, u, bn, ground, dt, fAir ? 1 - fw : u.act === 'jump' ? 1 : Math.max(lw0, fw), mv);

  // las muñecas van un poco detrás del antebrazo al bracear (sueltas, no tiesas)
  const wr = u.wr || (u.wr = [null, null]);
  [[B.foreL, B.handL, 0], [B.foreR, B.handR, 1]].forEach(([fo, ha, i]) => {
    modelQ(bn, fo, _P2); _v1.set(0, -1, 0).applyQuaternion(_P2);
    const a = Math.atan2(_v1.x, -_v1.y);
    if (wr[i] === null || dt > 0.2) wr[i] = a;
    wr[i] += (a - wr[i]) * Math.min(1, dt * 9);
    const lag = Math.max(-0.3, Math.min(0.3, (wr[i] - a) * 0.45)) * (1 - u.fist);
    bn[ha].quaternion.identity();
    rotModel(bn, ha, _az, lag);
  });
  // la punta del pie se dobla al despegar: el talón sube y los dedos siguen en el piso
  const toe = u.toe || (u.toe = [0, 0]);
  [[B.thighL, B.shinL, B.footL, B.toeL, 0], [B.thighR, B.shinR, B.footR, B.toeR, 1]].forEach(([th, sh, ft, to, i]) => {
    modelQ(bn, ft, _P2); _v1.set(1, 0, 0).applyQuaternion(_P2);
    const pitch = Math.asin(Math.max(-1, Math.min(1, _v1.y)));
    hips.updateMatrix(); bn[th].updateMatrix(); bn[sh].updateMatrix(); bn[ft].updateMatrix();
    _m.multiplyMatrices(hips.matrix, bn[th].matrix).multiply(bn[sh].matrix).multiply(bn[ft].matrix);
    const ty = _p.copy(bn[to].position).applyMatrix4(_m).y;
    const gy = u.ik && u.ik.seen ? u.ik.dy[i] : 0;
    const c = 1 - smooth((ty - gy - 0.06) / 0.06);
    const want = pitch < 0 ? Math.min(0.75, -pitch) * c : 0;
    toe[i] += (want - toe[i]) * Math.min(1, dt * 20);
    bn[to].quaternion.setFromAxisAngle(_az, toe[i]);
  });
}


const HELP = [[B.neck, B.head, 0.4], [B.clavL, B.armL, 0.12], [B.clavR, B.armR, 0.12]];

// gira un hueso alrededor de un eje del cuerpo (no del hueso): local' = P⁻¹ · R · P · local
const PARENT = BONES.map((b) => b[1]);
const _P = new THREE.Quaternion(), _R = new THREE.Quaternion();
// rotación del hueso en el espacio del cuerpo
const _P2 = new THREE.Quaternion(), _G2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
function modelQ(bn, j, out) {
  out.copy(bn[j].quaternion);
  for (let p = PARENT[j]; p >= 0; p = PARENT[p]) out.premultiply(bn[p].quaternion);
  return out;
}
function rotModel(bn, j, axis, ang) {
  if (Math.abs(ang) < 1e-5) return;
  _P.identity();
  for (let p = PARENT[j]; p >= 0; p = PARENT[p]) _P.premultiply(bn[p].quaternion);
  _R.setFromAxisAngle(axis, ang);
  const q = bn[j].quaternion;
  q.premultiply(_P).premultiply(_R).premultiply(_P.invert()).normalize();
}

// ---------- pisada: los pies se apoyan en lo que tienen debajo ----------
// Por cada pie: la altura del piso bajo el talón y la punta (en el modelo, respecto a los pies del
// cuerpo) sube o baja ese tobillo; la cadera baja lo que haga falta para que la pierna del lado más bajo
// llegue; la rodilla se dobla en su mismo plano (pisada.js). En una rampa el pie se inclina con ella.
// No patina: el paso de la captura va al ritmo de lo que avanza el cuerpo (la fase sigue a la velocidad).
const LEGS = [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]];
const qa = (q) => [q.x, q.y, q.z, q.w];
const va = (v) => [v.x, v.y, v.z];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const setQ = (bone, q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; bone.quaternion.set(q[0] / l, q[1] / l, q[2] / l, q[3] / l); };
function footIK(g, u, bn, ground, dt, w, mv) {
  const ik = u.ik || (u.ik = { dy: [0, 0], pel: 0, seen: false });
  if (w < 1e-3) { ik.seen = false; return; }
  const s = g.scale.x || 1, rootY = g.position.y;
  g.updateMatrix();
  const m = g.matrix.elements;
  const W = (p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  const hips = bn[B.hips], Qh = qa(hips.quaternion);
  const first = !ik.seen;
  ik.seen = true;
  const legs = LEGS.map(([ti, si, fi], i) => {
    const Gt = qmul(Qh, qa(bn[ti].quaternion)), Gs = qmul(Gt, qa(bn[si].quaternion)), Gf = qmul(Gs, qa(bn[fi].quaternion));
    const H = vadd(va(hips.position), qrot(Qh, va(bn[ti].position)));
    const K = vadd(H, qrot(Gt, va(bn[si].position))), A = vadd(K, qrot(Gs, va(bn[fi].position)));
    const heel = vadd(A, qrot(Gf, SOLE[0])), toe = vadd(A, qrot(Gf, SOLE[1]));
    const c = 1 - smooth((Math.min(heel[1], toe[1]) - 0.03) / 0.12); // cuánto está apoyando
    // piso bajo el talón y la punta; en el aire, también un poco más adelante (para no rozar el bordillo)
    const ref = rootY + ik.dy[i] * s;
    const [hx, hz] = W(heel), [tx, tz] = W(toe);
    const gh = (ground(hx, hz, ref) - rootY) / s, gt = (ground(tx, tz, ref) - rootY) / s;
    let want = Math.max(gh, gt);
    const air = mv > 0.15 && Math.min(heel[1], toe[1]) > 0.012; // ya despegó (caminando, la punta apenas se levanta)
    if (air) {
      // el pie sube de a poco (sin tirón): mira hasta pie y medio adelante para empezar a tiempo
      for (const f of [0.5, 1.0, 1.3]) {
        const [ax, az] = W([toe[0] + (toe[0] - heel[0]) * f, toe[1], toe[2] + (toe[2] - heel[2]) * f]);
        want = Math.max(want, (ground(ax, az, ref) - rootY) / s);
      }
    }
    want = Math.max(-0.5, Math.min(0.5, want));
    let step = (want - ik.dy[i]) * Math.min(1, dt * (want > ik.dy[i] ? (air ? 32 : 45) : 14));
    if (air && step > 0) step = Math.min(step, 2.6 * dt); // en el aire sube parejo: la rodilla no da tirones
    ik.dy[i] = first ? want : ik.dy[i] + step;
    // rampa: inclinación entre talón y punta (un escalón o un bordillo no inclinan el pie)
    const dd = gt - gh, fx = toe[0] - heel[0], fz = toe[2] - heel[2], fl = Math.hypot(fx, fz) || 1;
    const tilt = Math.abs(dd) < 0.09 ? Math.atan2(dd, fl) * c : 0;
    // parado: el pie que la captura deja apenas levantado (talón al aire) se apoya del todo
    const plant = Math.min(heel[1], toe[1]) * c * (1 - smooth(mv / 0.3)); // solo parado
    return { ti, si, fi, Gt, Gs, Gf, H, K, A, tilt, plant, ax: [-fz / fl, 0, fx / fl] };
  });
  // la cadera baja (o sube un poco) para que la pierna del pie más bajo llegue a su piso
  // la cadera baja con el pie más bajo, sin tirones (si queda alta, la rodilla se estira de a poco)
  const pelWant = Math.max(-0.35, Math.min(0.2, Math.min(ik.dy[0], ik.dy[1])));
  ik.pel = first ? pelWant : ik.pel + (pelWant - ik.pel) * Math.min(1, dt * 10);
  const shift = ik.pel * w;
  hips.position.y += shift;
  legs.forEach((L, i) => {
    const up = [0, shift, 0];
    const T = vadd(L.A, [0, (ik.dy[i] - L.plant) * w, 0]);
    const r = twoBone(vadd(L.H, up), vadd(L.K, up), vadd(L.A, up), T, qrot(L.Gt, [0, 0, 1]));
    const Gt = qmul(r.t, L.Gt), Gs = qmul(r.s, L.Gs);
    const Gf = Math.abs(L.tilt) > 1e-4 ? qmul(qaxis(L.ax, L.tilt * w), L.Gf) : L.Gf;
    setQ(bn[L.ti], qmul(qconj(Qh), Gt));
    setQ(bn[L.si], qmul(qconj(Gt), Gs));
    setQ(bn[L.fi], qmul(qconj(Gs), Gf));
  });
}
// altura (en el modelo) del punto más bajo del zapato: talón o punta
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
const SOLE = HERO_BODY.sole;
function soleY(bn, th, sh, ft) {
  const hips = bn[B.hips];
  hips.updateMatrix(); bn[th].updateMatrix(); bn[sh].updateMatrix(); bn[ft].updateMatrix();
  _m.multiplyMatrices(hips.matrix, bn[th].matrix).multiply(bn[sh].matrix).multiply(bn[ft].matrix);
  let y = Infinity;
  for (const q of SOLE) y = Math.min(y, _p.set(q[0], q[1], q[2]).applyMatrix4(_m).y);
  return y;
}
