// Material de los detalles del asfalto (asfalto.js) y de la pintura gastada. Una sola lámina (public/calzada) y una sola
// malla por cuadro del mapa: cuesta una llamada de dibujo por cuadro. Recibe la sombra de las nubes, lo mojado y los
// faroles, como la calzada; del suelo solo toma el grano fino (superficies.js), que así tiene el mismo tamaño en un
// parche grande y en uno chico. Con la calle mojada el hierro y la brea brillan más, y los baches se llenan de agua que refleja el cielo.
import * as THREE from 'three';
import { Calcos, ponerAsfalto, asfaltoOn, edadCalle, EDADES } from './asfalto.js';
import { patchSurface } from './superficies.js';
import { patchWet } from './lluvia.js';
import { patchLamps } from './noche.js';
import { patchMaterial } from './look.js';
import { pavedTest } from './adoquin.js';

const BASE_KEY = THREE.Material.prototype.customProgramCacheKey;
function chain(m, fn, key) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey !== BASE_KEY ? m.customProgramCacheKey.bind(m) : () => prev.toString();
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); fn(sh); };
  m.customProgramCacheKey = () => prevKey() + '|' + key;
  m.needsUpdate = true;
}

const BRILLO = /* glsl */ `
{
  float gaT = vCalco.x;
  float gaNv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), gaF = pow(1.0 - gaNv, 3.0);
  if (gaT > 0.5 && gaT < 1.5) outgoingLight *= 1.0 + 0.9 * gaF; // hierro pulido por las llantas
  else if (gaT > 1.5 && gaT < 2.5) outgoingLight += uWetSky * uWet * (0.03 + 0.22 * gaF);
  if (gaT > 0.5 && gaT < 1.5) outgoingLight += uWetSky * uWet * (0.07 + 0.35 * gaF);
  if (gaT > 2.5 && uWet > 0.05) {
    vec2 q = vCalco.yz - 0.5;
    float w = sin(atan(q.y, q.x) * 3.0 + 1.3) * 0.02 + sin(atan(q.y, q.x) * 5.0) * 0.012;
    float agua = smoothstep(0.24, 0.205, length(q) + w - 0.05 * (uWet - 0.5));
    vec3 charco = outgoingLight * 0.38 + uWetSky * (0.16 + 0.6 * gaF);
    outgoingLight = mix(outgoingLight, charco, agua * min(1.0, uWet * 1.6));
  }
}
#include <opaque_fragment>`;

const dedo = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches; // celular o tableta
let _mat = null;
function lamina(tier) {
  const t = new THREE.TextureLoader().load(`./calzada/${tier >= 2 || (tier === 1 && !dedo) ? 'asfalto' : 'asfalto-1k'}.webp`, () => { if (_mat) _mat.visible = true; });
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = tier >= 2 ? 8 : tier === 1 ? 4 : 2;
  return t;
}
export function asfaltoMaterial(tier = 1) {
  if (_mat) return _mat;
  const m = _mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: lamina(tier), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  m.visible = false; // hasta que baje la lámina
  patchSurface(m, 'calco');
  patchWet(m, true, 0.3);
  patchLamps(m);
  chain(m, (sh) => {
    sh.vertexShader = 'attribute vec3 aCalco;\nvarying vec3 vCalco;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCalco = aCalco;');
    sh.fragmentShader = 'varying vec3 vCalco;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < 0.035) discard; // lo que no se ve no se ilumina: es más de un tercio de la lámina\n#include <alphatest_fragment>')
      .replace('#include <opaque_fragment>', BRILLO);
  }, 'gye-asfalto-2');
  patchMaterial(m);
  return m;
}

// pintura vieja: se descascara a pedazos, más donde pisan las llantas. Es la misma de siempre (streets.js) con un
// dibujo de desgaste en coordenadas del mundo; no lleva más geometría
const GASTE = /* glsl */ `#include <color_fragment>
{
  vec2 gp = vPintura;
  float n = gpN(gp * 0.35) * 0.5 + gpN(gp * 2.1 + 7.3) * 0.32 + gpN(gp * 11.0 + 3.1) * 0.30;
  diffuseColor.a *= smoothstep(0.36, 0.47, n);
  diffuseColor.rgb *= 0.70 + 0.22 * gpN(gp * 1.3 + 40.0);
}`;
let _gast = null;
export function pinturaGastada(base) {
  if (_gast) return _gast;
  const m = _gast = base.clone();
  chain(m, (sh) => {
    sh.vertexShader = 'varying vec2 vPintura;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vPintura = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = `varying vec2 vPintura;
float gpH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float gpN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gpH(i), gpH(i + vec2(1.0, 0.0)), f.x), mix(gpH(i + vec2(0.0, 1.0)), gpH(i + vec2(1.0, 1.0)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', GASTE);
  }, 'gye-pintura-1');
  patchMaterial(m);
  return m;
}

const TONOS = EDADES.map((c) => new THREE.Color(c));
export const tonoCalle = (r) => TONOS[edadCalle(r)];
export const bajaCalle = (r) => edadCalle(r) * 0.003; // veredas.js
export { asfaltoOn };
// malla de un cuadro del mapa (null si no lleva nada)
export function mallaAsfalto(ctx) {
  const b = new Calcos();
  ponerAsfalto(b, { ...ctx, celular: dedo, adoquin: pavedTest });
  if (b.empty) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  const n = new Float32Array(b.pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('aCalco', new THREE.Float32BufferAttribute(b.tipo, 3));
  g.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
  const m = new THREE.Mesh(g, asfaltoMaterial(ctx.calidad));
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.renderOrder = -2; // antes que cualquier otra cosa transparente (sombras, vidrios, charcos de luz)
  m.name = 'asfalto';
  return m;
}
