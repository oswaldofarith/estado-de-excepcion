// Cómo se ve la ciudad: calidad según el equipo, tono de color, sombras, neblina, sombras de nubes,
// reflejo del cielo en vidrios y agua, y un brillo leve en las luces (solo en computadora).
//
// Calidad (se puede fijar con ?calidad=alta|media|baja; si no, se elige sola y baja si el juego va lento):
//   alta  · computadora: sombras suaves 2048, brillo en luces, nubes, todo en las azoteas
//   media · celular o computadora modesta: sombras 1024, nubes, azoteas con tanques y aires
//   baja  · si el celular no llega a ~38 cuadros por segundo: sin sombras ni nubes
import * as THREE from 'three';
import { SKY_REFL } from './facades.js';
import { updateCarPaint } from './carpaint.js';
import { FAROS, RECIBE_F, RECIBE_APLICA } from './farosluz.js';

const TIERS = { baja: 0, media: 1, alta: 2 };
const NAMES = ['baja', 'media', 'alta'];

export function chooseTier(esMovil) {
  const q = new URLSearchParams(location.search).get('calidad');
  if (q && q in TIERS) return { tier: TIERS[q], fixed: true };
  const cores = navigator.hardwareConcurrency || 4;
  if (esMovil) return { tier: 1, fixed: false };
  return { tier: cores <= 4 ? 1 : 2, fixed: false };
}

// sombras de nubes y neblina, añadidas a cualquier material con luces (Lambert, Phong, Standard)
const ATMOS = { uWind: { value: new THREE.Vector2() }, uCloud: { value: 0.3 } };
const CLOUD_GLSL = /* glsl */ `
uniform vec2 uWind;
uniform float uCloud;
float gyeH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gyeN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gyeH(i), gyeH(i + vec2(1.0, 0.0)), f.x), mix(gyeH(i + vec2(0.0, 1.0)), gyeH(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
const CLOUD_APPLY = /* glsl */ `
#include <lights_fragment_end>
if (uCloud > 0.001) {
  vec3 gw = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);
  vec2 q = gw.xz * 0.0042 + uWind;
  float cn = gyeN(q) * 0.62 + gyeN(q * 2.7 + 13.1) * 0.38;
  float cs = smoothstep(0.52, 0.7, cn);
  reflectedLight.directDiffuse *= 1.0 - uCloud * cs;
  reflectedLight.directSpecular *= 1.0 - uCloud * cs;
}`;
const PATCHED = '__gyeAtmos', FARO = '__gyeFaros';
const recibe = (m) => !!m[FARO] && !m.__gyeLamps;
const baseKey = THREE.Material.prototype.customProgramCacheKey;
// faros: si recibe la luz de los faros de los carros (faros.js): los vehículos, la gente y lo que se mueve. Las calles no,
// que ya las alumbra el haz (haz.js)
export function patchMaterial(m, faros = true) {
  if (!m) return;
  if (faros && !m[FARO]) { m[FARO] = true; if (m[PATCHED]) m.needsUpdate = true; }
  if (m[PATCHED]) return;
  m[PATCHED] = true;
  if (!(m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial)) return;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey !== baseKey ? m.customProgramCacheKey.bind(m) : () => prev.toString();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uWind = ATMOS.uWind;
    sh.uniforms.uCloud = ATMOS.uCloud;
    if (!sh.fragmentShader.includes('#include <lights_fragment_end>')) return;
    sh.fragmentShader = CLOUD_GLSL + sh.fragmentShader.replace('#include <lights_fragment_end>', CLOUD_APPLY);
    if (!recibe(m) || !sh.fragmentShader.includes('#include <opaque_fragment>')) return;
    Object.assign(sh.uniforms, FAROS);
    sh.fragmentShader = RECIBE_F + sh.fragmentShader.replace('#include <opaque_fragment>', RECIBE_APLICA);
  };
  m.customProgramCacheKey = () => prevKey() + '|gye-atmos-1' + (recibe(m) ? '|faros-1' : '');
  m.needsUpdate = true;
}
const seMueve = (o) => { const u = o.userData; return !!(u.beam || u.baseScale !== undefined || u.recibeFaros); };
// faros: todo lo de obj recibe la luz de los faros; si no, solo los vehículos, la gente y lo que se mueve que haya en él
export function patchTree(obj, faros = false) {
  faros = faros || seMueve(obj);
  const m = obj.material;
  if (m) { if (Array.isArray(m)) for (const x of m) patchMaterial(x, faros); else patchMaterial(m, faros); }
  for (const o of obj.children) patchTree(o, faros);
}

export class Look {
  constructor({ renderer, scene, camera, sun, world, esMovil }) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.sun = sun; this.world = world;
    const { tier, fixed } = chooseTier(esMovil);
    this.tier = tier; this.fixed = fixed;
    // tono: el modo neutral de Khronos respeta los colores y suaviza los blancos quemados del mediodía
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = tier >= 1;
    renderer.shadowMap.type = tier >= 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.shadowR = tier >= 2 ? 150 : 110;
    if (tier >= 1) {
      sun.castShadow = true;
      const sz = tier >= 2 ? 2048 : 1024;
      sun.shadow.mapSize.set(sz, sz);
      const s = sun.shadow.camera;
      s.left = -this.shadowR; s.right = this.shadowR; s.top = this.shadowR; s.bottom = -this.shadowR; s.near = 10; s.far = 700;
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.6;
      if ('intensity' in sun.shadow) sun.shadow.intensity = 0.82; // sombras no tan negras: rebota luz del cielo
    }
    ATMOS.uCloud.value = tier >= 1 ? 0.3 : 0;
    this.cloudMax = tier >= 1 ? 0.3 : 0;
    this.wind = new THREE.Vector2(0.7, 0.25);
    this.waterBase = world.mat.water.color.clone();
    this.composer = null;
    this.bloom = null;
    this.patchT = 0;
    this.fogMul = 1;
    world.facadeQ = tier;
    document.body.dataset.calidad = NAMES[tier];
  }

  get name() { return NAMES[this.tier]; }

  // brillo leve alrededor de luces y focos (solo calidad alta)
  async initBloom() {
    if (this.tier < 2) return;
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
      ]);
      const size = this.renderer.getSize(new THREE.Vector2());
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.45, 0.95);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer; this.bloom = bloom;
    } catch (e) {
      console.warn('sin brillo de luces:', e);
    }
  }

  setSize(w, h) { if (this.composer) this.composer.setSize(w, h); }
  setPixelRatio(r) { if (this.composer) this.composer.setPixelRatio(r); }

  // baja un escalón de calidad; devuelve false si ya no hay nada que bajar aquí
  degrade() {
    if (this.fixed) return false;
    if (this.composer) { this.composer = null; this.bloom = null; return true; }
    if (this.sun.castShadow) { this.sun.castShadow = false; this.tier = Math.min(this.tier, 1); return true; }
    if (this.cloudMax > 0) { this.cloudMax = 0; ATMOS.uCloud.value = 0; this.tier = 0; this.world.facadeQ = 0; document.body.dataset.calidad = 'baja'; return true; }
    return false;
  }

  update(dt, daynight) {
    // nubes que pasan con la brisa del golfo (de suroeste a noreste)
    this.wind.x += dt * 0.0045; this.wind.y -= dt * 0.0016;
    ATMOS.uWind.value.copy(this.wind);
    // con el cielo medio nublado pasan más sombras de nubes; cerrado del todo, casi no se distinguen (lluvia.js)
    const cv = daynight.cloud || 0;
    ATMOS.uCloud.value = this.cloudMax * (1 - daynight.night) * (0.6 + 0.4 * (1 - daynight.haze)) * (1 + 1.6 * cv * (1 - cv) - 0.5 * cv * cv);
    // neblina: más cerca y más densa al amanecer y al atardecer; el color es el del cielo del momento
    const fog = this.scene.fog;
    const far = this.farBase || (this.farBase = fog.far);
    fog.far = far * (1 - 0.18 * daynight.haze) * this.fogMul; // fogMul: cielo cargado de lluvia (lluvia.js)
    fog.near = fog.far * (0.24 - 0.2 * daynight.haze);
    // los vidrios reflejan el cielo (más claro hacia arriba) y el agua toma su color
    SKY_REFL.color.value.copy(daynight.sky).lerp(daynight.zenith, 0.4);
    SKY_REFL.amount.value = 0.55 + 0.5 * (1 - daynight.night);
    // la laca de los carros refleja el mismo cielo (carpaint.js)
    updateCarPaint(daynight, daynight.hemi);
    const w = this.world.mat.water;
    w.color.copy(this.waterBase).lerp(daynight.sky, 0.32).multiplyScalar(0.55 + 0.45 * (1 - daynight.night));
    w.specular.copy(this.sun.color).multiplyScalar(0.35 + 0.25 * daynight.haze);
    // atardecer y amanecer: el sol bajo y la bruma dejan las sombras más suaves y el cielo alumbra un poco más
    // (antes las sombras del atardecer quedaban casi negras)
    const dusk = daynight.haze * (1 - daynight.night);
    // de noche la luna (y el cielo que alumbra la ciudad) deja sombras tenues: bajo los árboles no queda un pozo negro
    if ('intensity' in this.sun.shadow) this.sun.shadow.intensity = (0.82 - 0.3 * dusk) * (1 - 0.4 * cv) * (1 - 0.5 * daynight.night); // nublado: sombras suaves
    // sombra suave bajo los árboles: más fuerte cuando la del sol es débil o está apagada
    const fo = this.world.forest;
    if (fo && fo.aoMat) {
      const sh = this.sun.castShadow && 'intensity' in this.sun.shadow ? this.sun.shadow.intensity : 0;
      fo.aoMat.opacity = (0.64 - 0.42 * sh) * (1 - 0.4 * daynight.night);
    }
    daynight.hemi.intensity *= 1 + 0.3 * dusk;
    if (this.bloom) {
      // de día solo brillan reflejos fuertes; de noche, focos, ventanas y letreros
      const n = daynight.night;
      // de noche el brillo es leve: los faroles no deben encandilar ni tapar la calle
      // (con más letreros y ventanas encendidas se bajó otro poco para que los faroles no hagan halos grandes)
      this.bloom.threshold = 0.95 - 0.14 * n;
      this.bloom.strength = 0.22 + 0.04 * n + 0.08 * daynight.haze * (1 - n);
      if (this.bloom.highPassUniforms) this.bloom.highPassUniforms.luminosityThreshold.value = this.bloom.threshold;
    }
    // materiales nuevos (lugares que se arman al acercarse) reciben las nubes
    this.patchT -= dt;
    if (this.patchT <= 0) { this.patchT = 1; patchTree(this.scene); }
  }

  render(xray) {
    if (this.composer && !xray) { this.composer.render(); return; }
    this.renderer.render(this.scene, this.camera);
  }
}
