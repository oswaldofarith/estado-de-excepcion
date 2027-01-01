import * as THREE from 'three';
// Tamaño de las personas. Desde arriba se dibujan un 45 % más grandes para que se lean entre carros y
// edificios; en la vista baja eso las hace ver gigantes, así que main.js baja «k» hasta el tamaño real.
// Las personas sueltas (actors.js, hero.js, carjack.js) se anotan aquí; la multitud (crowd.js) lee k al posarlas.
export const UP = 1.45; // aumento de la vista de arriba
export const LOW = 0.64; // en la vista baja: 1.45 × 0.64 ≈ 0.93, gente de 1,65 a 1,80 m
export const gente = { k: 1 };
// la misma k para los shaders: gente hecha de instancias o pegada a la geometría de un decorado (aFoot, ver geom.js)
export const GENTE_U = { value: 1 };
const reg = [];
// g: grupo de la persona; base: su escala de la vista de arriba
export function regPerson(g, base) {
  g.userData.baseScale = base;
  g.scale.setScalar(base * gente.k);
  reg.push(new WeakRef(g));
  if (reg.length > 400) prune();
}
// las personas sueltas que siguen vivas (faros.js: para que la luz choque con ellas)
export function cadaPersona(f) { for (const w of reg) { const g = w.deref(); if (g) f(g); } }
function prune() {
  for (let i = reg.length - 1; i >= 0; i--) if (!reg[i].deref()) reg.splice(i, 1);
}
// tamaño propio de una persona encima del de todos (al subir al carro se achica para caber por la puerta, player.js)
export function setPersonK(g, sk) {
  g.userData.sk = sk;
  g.scale.setScalar((g.userData.baseScale || 1) * gente.k * sk);
}
// cambia k; devuelve true si cambió (para que la multitud se vuelva a posar)
export function setGenteK(k) {
  if (Math.abs(k - gente.k) < 0.002) return false;
  gente.k = k;
  GENTE_U.value = k;
  for (let i = reg.length - 1; i >= 0; i--) {
    const g = reg[i].deref();
    if (!g) { reg.splice(i, 1); continue; }
    g.scale.setScalar(g.userData.baseScale * k * (g.userData.sk ?? 1));
  }
  return true;
}

// Material (o su material de sombra) cuyos vértices con aFoot.w = 0 se escalan por k alrededor de aFoot.xyz,
// en el espacio del objeto (antes de la matriz de la instancia). Toda geometría que lo use debe traer aFoot.
const FOOT_GLSL = '\n  transformed = mix(aFoot.xyz + (transformed - aFoot.xyz) * uGenteK, transformed, aFoot.w);';
export function footScaled(m, key) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uGenteK = GENTE_U;
    sh.vertexShader = 'attribute vec4 aFoot;\nuniform float uGenteK;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + FOOT_GLSL);
  };
  const base = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey ? prevKey.call(m) : '';
  m.customProgramCacheKey = () => base + '|' + key;
  return m;
}
// la sombra de esa gente, con el mismo tamaño
const depths = new Map();
export function footDepth(key = 'gye-pies-sombra-1') {
  let d = depths.get(key);
  if (!d) {
    d = footScaled(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), key);
    depths.set(key, d);
  }
  return d;
}
