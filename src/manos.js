// Dibuja las manos con dedos de los gestos (poses.js): una sola malla instanciada para todas las que haya a la vez, así cuesta una llamada
// de dibujo y solo mientras alguien cerca hace un gesto. Las formas de la mano (manosgeo.js) van en una textura y el sombreador mezcla dos;
// cada mano trae su lugar, su giro, su tamaño, el grueso de esa muñeca y el color de esa piel.
import * as THREE from 'three';
import { manos } from './manosgeo.js';

let geoBase = null, texFormas = null;
function base() {
  if (geoBase) return geoBase;
  const M = manos(), nf = M.formas.length, d = new Float32Array(M.nv * nf * 2 * 4);
  M.formas.forEach((f, k) => { for (let i = 0; i < M.nv; i++) for (let c = 0; c < 3; c++) { d[((k * 2) * M.nv + i) * 4 + c] = f.pos[i * 3 + c]; d[((k * 2 + 1) * M.nv + i) * 4 + c] = f.nor[i * 3 + c]; } });
  texFormas = new THREE.DataTexture(d, M.nv, nf * 2, THREE.RGBAFormat, THREE.FloatType); texFormas.magFilter = texFormas.minFilter = THREE.NearestFilter; texFormas.needsUpdate = true;
  geoBase = { position: new THREE.BufferAttribute(M.formas[0].pos, 3), normal: new THREE.BufferAttribute(M.formas[0].nor, 3), aTono: new THREE.BufferAttribute(M.tono, 1), index: new THREE.BufferAttribute(M.idx, 1) };
  return geoBase;
}
const VERT = /* glsl */ `
uniform highp sampler2D mForma;
attribute vec4 iP, iQ, iF, iC; attribute vec2 iA; attribute float aTono;
varying vec4 vPiel;
vec3 mGira(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec3 mLee(int k) { return mix(texelFetch(mForma, ivec2(gl_VertexID, int(iF.x + 0.5) * 2 + k), 0).xyz, texelFetch(mForma, ivec2(gl_VertexID, int(iF.y + 0.5) * 2 + k), 0).xyz, iF.z) * vec3(1.0, 1.0, iF.w); }
vec4 mCosa(float t) { // el celular (3 a 6) y el reloj (7 a 9)
  return t < 3.5 ? vec4(0.012, 0.013, 0.016, 0.2) : t < 4.5 ? vec4(0.62, 0.72, 0.78, 0.75) : t < 5.5 ? vec4(0.03, 0.30, 0.26, 0.75) : t < 6.5 ? vec4(0.92, 0.94, 0.95, 0.75) : t < 7.5 ? vec4(0.03, 0.026, 0.024, 0.1) : t < 8.5 ? vec4(0.58, 0.60, 0.62, 0.15) : vec4(0.012, 0.02, 0.045, 0.1); }
vec3 mPunto() { vec3 p = mLee(0); float f = clamp(1.0 + p.y / 0.45, 0.0, 1.0); p.xz *= 1.0 + (iA - 1.0) * (0.3 + 0.7 * f); return iP.xyz + mGira(iQ, p) * abs(iC.w); }
`;
function material() {
  const mat = new THREE.MeshLambertMaterial({ emissive: '#ffffff', side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.mForma = { value: texFormas };
    sh.vertexShader = VERT + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vPiel = aTono > 2.5 ? mCosa(aTono) : vec4(iC.rgb * (aTono > 1.5 ? 1.0 : aTono), iP.w); if (aTono > 1.5 && aTono < 2.5) vPiel.rgb = mix(vPiel.rgb, vPiel.rgb * vec3(1.25, 1.12, 1.1) + 0.03, 0.7); vec3 objectNormal = mGira(iQ, mLee(1));')
      .replace('#include <begin_vertex>', 'vec3 transformed = mPunto();');
    sh.fragmentShader = 'varying vec4 vPiel;\n' + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);') // la izquierda es la derecha en espejo: las caras salen al revés, las normales no
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vPiel.rgb;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vPiel.rgb * vPiel.a;');
  };
  mat.customProgramCacheKey = () => 'manos-2';
  return mat;
}
function materialSombra() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.uniforms.mForma = { value: texFormas }; sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', 'vPiel = vec4(0.0); vec3 transformed = mPunto();'); };
  mat.customProgramCacheKey = () => 'manos-sombra-1';
  return mat;
}

const VACIO = [0, 0, 0], RECTO = [0, 0, 0, 1];
export class Manos {
  // donde: la escena (o el grupo de un personaje: entonces todo va visto desde él) · cap: cuántas manos a la vez
  constructor(donde, cap, { sombras = false, alCrear = null } = {}) {
    const b = base(), g = new THREE.InstancedBufferGeometry(); this.cap = cap; this.n = 0;
    for (const k of ['position', 'normal', 'aTono']) g.setAttribute(k, b[k]); g.setIndex(b.index);
    this.at = {}; for (const [k, n] of [['iP', 4], ['iQ', 4], ['iF', 4], ['iC', 4], ['iA', 2]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.at[k] = a; }
    g.instanceCount = 0;
    this.mat = material(); if (alCrear) alCrear(this.mat);
    const m = (this.mesh = new THREE.Mesh(g, this.mat)); m.name = 'manos'; m.frustumCulled = false; m.visible = false; m.castShadow = sombras; m.raycast = () => {};
    if (sombras) m.customDepthMaterial = this.prof = materialSombra();
    donde.add(m);
  }
  empieza() { this.n = 0; }
  // H: lo que deja brazos() de poses.js para una mano · lado: −1 izquierda, 1 derecha · ancho: el de su muñeca (medir) · piel: [r, g, b]
  // luz: cuánta luz propia · q0, p, s: dónde y cómo está parada la persona
  // aqui: p ya es el lugar de la muñeca (y no el de los pies)
  pon(H, lado, ancho, piel, luz = 0, q0 = RECTO, p = VACIO, s = 1, aqui = false) {
    if (this.n >= this.cap) return false;
    const { iP, iQ, iF, iC, iA } = this.at, i = this.n++, P = iP.array, Q = iQ.array, F = iF.array, C = iC.array, o = i * 4, h = aqui ? 0 : s, x = H.P[0] * h, y = H.P[1] * h, z = H.P[2] * h, [a, b, c, d] = q0, q = H.q;
    const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
    P[o] = p[0] + x + d * tx + b * tz - c * ty; P[o + 1] = p[1] + y + d * ty + c * tx - a * tz; P[o + 2] = p[2] + z + d * tz + a * ty - b * tx; P[o + 3] = luz;
    Q[o] = d * q[0] + a * q[3] + b * q[2] - c * q[1]; Q[o + 1] = d * q[1] - a * q[2] + b * q[3] + c * q[0]; Q[o + 2] = d * q[2] + a * q[1] - b * q[0] + c * q[3]; Q[o + 3] = d * q[3] - a * q[0] - b * q[1] - c * q[2];
    F[o] = H.a; F[o + 1] = H.b; F[o + 2] = H.m; F[o + 3] = lado; C[o] = piel[0]; C[o + 1] = piel[1]; C[o + 2] = piel[2]; C[o + 3] = H.l * s; iA.array[i * 2] = ancho[0]; iA.array[i * 2 + 1] = ancho[1];
    return true;
  }
  termina() { this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; if (this.n) for (const k in this.at) this.at[k].needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); if (this.prof) this.prof.dispose(); }
}
