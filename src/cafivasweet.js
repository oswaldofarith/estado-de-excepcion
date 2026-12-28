// Cafiva Sweet en 3D, según la hoja de personaje de Oswaldo: el modelo de Tripo (Higgsfield) aligerado, con aretes de
// plata y el vestido de lentejuelas retocados en pipeline/cafiva-sweet/. Usa el mismo esqueleto y las mismas animaciones
// de Cafiva Baby (cafivababy.js); aquí solo van sus archivos, su material y sus gestos.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeBaby, makeBaby } from './cafivababy.js';

const BASE = './personajes3d/cafiva-sweet';
let datos = null; // null | 'bajando' | 'no' | { geo, mat, … }

// las lentejuelas: cada una mira a un lado un poco distinto, y brilla cuando le da la luz hacia la cámara. Va por la
// textura (solo donde es roja), sin luces ni texturas extra, para que en el celular cueste casi nada.
export function brilla(mat) {
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_MAP
      {
        float roja = smoothstep(0.16, 0.3, sampledDiffuseColor.r - 1.6 * max(sampledDiffuseColor.g, sampledDiffuseColor.b)) * step(vMapUv.y, 0.6667); // abajo van la cara y el cuello: los labios no brillan
        vec2 px = vMapUv * vec2(256.0, 384.0);
        float lejos = smoothstep(1.1, 0.35, max(length(dFdx(px)), length(dFdy(px))));
        vec2 c = floor(px), f = fract(px) - 0.5;
        vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
        vec3 nn = normalize(normalize(vNormal) + (h - 0.5) * 0.95);
        float e = pow(max(dot(nn, normalize(vec3(0.25, 0.5, 0.83))), 0.0), 38.0) * smoothstep(0.5, 0.36, length(f)) * lejos;
        float seda = pow(max(dot(normalize(vNormal), normalize(vec3(0.25, 0.45, 0.86))), 0.0), 7.0);
        totalEmissiveRadiance += roja * (vec3(1.0, 0.62, 0.6) * e * 0.75 + vec3(0.30, 0.05, 0.05) * seda * 0.35);
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => 'lentejuelas';
  return mat;
}

// pide el modelo la primera vez; devuelve los datos cuando ya están (null mientras tanto)
export function cargaSweet() {
  if (datos && datos.geo) return datos;
  if (datos || typeof document === 'undefined') return null;
  datos = 'bajando';
  Promise.all([
    fetch(BASE + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new THREE.TextureLoader().loadAsync(BASE + '.webp'),
    MeshoptDecoder.ready,
  ]).then(([j, tex]) => {
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const d = decodeBaby(j);
    d.mat = brilla(new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22 }));
    datos = d;
  }).catch(() => { datos = 'no'; setTimeout(() => { datos = null; }, 20000); }); // sin señal: se intenta más tarde
  return null;
}

// una Cafiva Sweet lista para la escena; se mueve con userData.posa(dt, { act, mira }) igual que Cafiva Baby
export function makeSweet(d, o) {
  const g = makeBaby(d, o);
  g.userData.baby = false; g.userData.sweet = true;
  return g;
}
