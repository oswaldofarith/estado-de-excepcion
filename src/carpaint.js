// Pintura de los carros de la calle: laca con brillo. Antes la carrocería era mate (Lambert) y un carro
// negro (#16181b) se veía como una mancha del mismo gris oscuro que el asfalto y que su propia sombra.
// En la calle un carro negro se distingue porque refleja: el techo y el capó llevan el cielo, los
// costados el horizonte, el sol deja un brillo, y de noche la luz de la ciudad le marca el borde.
//
// - Cada vértice lleva su brillo (atributo «gloss», lo pone glossify() al armar la carrocería):
//   pintura 1, vidrio 1, cromo 0,7, plásticos y llantas casi nada. Sin ese atributo el material se
//   comporta como el mate de antes (los carros viejos de actors.js no lo usan).
// - Reflejo del cielo según hacia dónde apunta la superficie, más fuerte en los bordes (Fresnel) y en
//   las pinturas oscuras: a un carro blanco casi no le cambia nada.
// - Brillo del sol (o de la luna) con Phong, que respeta las sombras de los edificios.
// - De noche: el reflejo no baja de un resplandor de ciudad, y un filo azulado marca el contorno.
import * as THREE from 'three';

// negros que de noche tienen que verse negros y no azulados por el reflejo del cielo (la Tahoe de «Las Cafivas»)
export const MATE = new Set(['#0a0a0a']);

export const CAR_REFL = {
  zenith: { value: new THREE.Color('#5a9bd4') },
  horizon: { value: new THREE.Color('#a3cbe6') },
  ground: { value: new THREE.Color('#3a3c40') },
  amount: { value: 1 },
  rim: { value: new THREE.Color('#000000') },
};

export const matCar = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#ffffff', shininess: 24 });
matCar.onBeforeCompile = (sh) => {
  sh.uniforms.uCarZen = CAR_REFL.zenith;
  sh.uniforms.uCarHor = CAR_REFL.horizon;
  sh.uniforms.uCarGnd = CAR_REFL.ground;
  sh.uniforms.uCarAmt = CAR_REFL.amount;
  sh.uniforms.uCarRim = CAR_REFL.rim;
  sh.vertexShader = 'attribute float gloss;\nvarying float vGloss;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGloss = gloss;');
  sh.fragmentShader = 'varying float vGloss;\nuniform vec3 uCarZen, uCarHor, uCarGnd, uCarRim;\nuniform float uCarAmt;\n' + sh.fragmentShader
    // el brillo del sol solo donde hay laca, vidrio o cromo
    .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength = vGloss * 0.05;')
    .replace('#include <envmap_fragment>', /* glsl */ `#include <envmap_fragment>
{
  vec3 gN = normalize(normal), gV = normalize(vViewPosition);
  float nv = clamp(dot(gN, gV), 0.0, 1.0);
  vec3 rW = inverseTransformDirection(reflect(-gV, gN), viewMatrix);
  vec3 env = rW.y >= 0.0 ? mix(uCarHor, uCarZen, smoothstep(0.0, 0.75, rW.y)) : mix(uCarHor * 0.6, uCarGnd, smoothstep(0.0, 0.3, -rW.y));
  env = mix(env, vec3(dot(env, vec3(0.3, 0.59, 0.11))), 0.35); // un negro con algo de cielo, no azul marino
  float edge = 1.0 - nv;
  float fr = 0.055 + 0.6 * edge * edge * edge;
  // las pinturas oscuras dependen del reflejo para verse; las claras ya se ven por su color
  float dark = 1.0 - clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 2.2, 0.0, 1.0);
  outgoingLight += vGloss * (env * fr * uCarAmt * (0.4 + 0.6 * dark) + uCarRim * edge * edge * (0.35 + 0.65 * dark));
}`);
};
matCar.customProgramCacheKey = () => 'gye-carpaint-1';

// colores de la carrocería (carbody.js) y su brillo; lo demás (luces, placas, aros pintados) queda medio
const _c = new THREE.Color();
const key = (c) => _c.set(c).getHexString();
export function glossify(geo, glossOf) {
  const col = geo.attributes.color, n = col.count, out = new Float32Array(n);
  const cache = new Map();
  for (let i = 0; i < n; i++) {
    _c.setRGB(col.getX(i), col.getY(i), col.getZ(i), THREE.LinearSRGBColorSpace);
    const k = _c.getHexString();
    let gv = cache.get(k);
    if (gv === undefined) cache.set(k, (gv = glossOf(k)));
    out[i] = gv;
  }
  geo.setAttribute('gloss', new THREE.BufferAttribute(out, 1));
  return geo;
}
export const hexKey = key;

// colores del cielo del momento (look.js lo llama cada cuadro)
const NIGHT_GLOW = new THREE.Color('#2b3350'), NIGHT_HOR = new THREE.Color('#3a3a4a'), RIM = new THREE.Color('#3b4a6e');
export function updateCarPaint(daynight, hemi) {
  const n = daynight.night;
  CAR_REFL.zenith.value.copy(daynight.zenith).lerp(daynight.sky, 0.25);
  CAR_REFL.horizon.value.copy(daynight.sky);
  // de noche el cielo de Guayaquil no es negro: lo aclaran las luces de la ciudad
  if (n > 0) {
    CAR_REFL.zenith.value.lerp(NIGHT_GLOW, n * 0.7);
    CAR_REFL.horizon.value.lerp(NIGHT_HOR, n * 0.6);
  }
  CAR_REFL.ground.value.copy(hemi.groundColor).multiplyScalar(0.5);
  CAR_REFL.amount.value = 1.0 + 0.5 * n;
  CAR_REFL.rim.value.copy(RIM).multiplyScalar(n * 0.9);
}
