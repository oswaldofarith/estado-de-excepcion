// Lluvia de invierno: aguaceros guayaquileños con cielo cargado, gotas, truenos, calles mojadas con charcos
// que reflejan el cielo, ondas cuando cae el agua, y faroles y faros que se reflejan en el asfalto (fx.js).
//
// Cuándo llueve (lo decide el calendario de este equipo, como en Guayaquil):
//   invierno (diciembre a mayo): casi todos los días hay un aguacero en la tarde o la noche
//     (más seguido de enero a marzo); dura de 1 a 3 horas del juego y la calle queda mojada un par de horas más.
//   verano (junio a noviembre): a veces una garúa fina en la mañana, que apenas moja.
// La opción «Lluvia de invierno» del menú (O) la apaga del todo. Para probar: ?lluvia=si (llueve ya),
// ?lluvia=mojado (calles mojadas sin lluvia) y ?lluvia=no. En Administración se puede apagar para todos.
//
// Nubes: el cielo de Guayaquil pasa casi siempre nublado, gris claro y parejo. Cada tres horas del juego el
// cielo cambia: unas dos de cada tres veces queda nublado, a ratos medio nublado y de vez en cuando despejado
// (en verano, de junio a noviembre, todavía más gris). Va igual cada vez que se juega desde la misma hora.
// Para probar: ?cielo=nublado, ?cielo=medio y ?cielo=despejado.
//
// Costo: las gotas son una sola malla de líneas que se mueve en el shader (sin trabajo por cuadro en la CPU);
// lo mojado son unas líneas más en los shaders del asfalto, las aceras, el adoquín y los techos.
import * as THREE from 'three';
import { WET } from './fx.js';
import { prefs } from './options.js';
import { pavingMaterial } from './adoquin.js';
import { adminPrefs } from './adminprefs.js';
import { SECONDS_PER_HOUR } from './daynight.js';

// ---------------- piso mojado ----------------
const WET_SKY = { value: new THREE.Color('#7f8a94') }; // lo que refleja el agua en el piso
const WET_GLSL = /* glsl */ `
uniform float uWet;
uniform float uRain;
uniform float uWetT;
uniform vec3 uWetSky;
float gyeWH(vec2 p) { return fract(sin(dot(p, vec2(269.5, 183.3))) * 43758.5453); }
float gyeWN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gyeWH(i), gyeWH(i + vec2(1.0, 0.0)), f.x), mix(gyeWH(i + vec2(0.0, 1.0)), gyeWH(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
// pud: 1 = charcos en lo plano (calles, aceras, plazas); dark: cuánto se oscurece lo mojado
const wetApply = (pud, dark) => /* glsl */ `
#include <lights_fragment_end>
vec3 gyeWetRefl = vec3(0.0);
if (uWet > 0.003) {
  vec3 gwp = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);
  vec3 gN = normalize(normal);
  vec3 gUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float flatK = smoothstep(0.72, 0.95, dot(gN, gUp));
  float pud = 0.0;
  ${pud ? `
  float pn = gyeWN(gwp.xz * 0.11) * 0.62 + gyeWN(gwp.xz * 0.41 + 7.3) * 0.38;
  float thr = 0.76 - 0.22 * uWet;
  pud = smoothstep(thr, thr + 0.05, pn) * flatK * smoothstep(0.2, 0.55, uWet);` : ''}
  float dk = uWet * (${dark.toFixed(3)} + 0.3 * pud);
  reflectedLight.directDiffuse *= 1.0 - dk;
  reflectedLight.indirectDiffuse *= 1.0 - dk * 0.85;
  float nv = clamp(dot(gN, normalize(vViewPosition)), 0.0, 1.0);
  float fres = pow(1.0 - nv, 4.0);
  float rip = 0.0;
  ${pud ? `
  if (uRain > 0.02 && pud > 0.02) {
    // ondas de las gotas en los charcos: un anillo que se abre por celda de ~60 cm
    vec2 q = gwp.xz * 1.7;
    vec2 cell = floor(q);
    float h = gyeWH(cell);
    vec2 c = vec2(0.25 + 0.5 * h, 0.25 + 0.5 * fract(h * 7.31));
    float ph = fract(uWetT * (0.9 + 0.6 * h) + h * 5.0);
    float d = length(fract(q) - c);
    rip = smoothstep(0.06, 0.0, abs(d - ph * 0.42)) * (1.0 - ph) * step(gyeWH(cell + 3.7), uRain * 0.45) * pud;
  }` : ''}
  gyeWetRefl = uWetSky * uWet * flatK * ((0.05 + 0.3 * pud) * (0.35 + 0.65 * fres) + 0.5 * fres * pud) + uWetSky * rip * 0.22;
}`;
const BASE_KEY = THREE.Material.prototype.customProgramCacheKey;
function chain(m, fn, key) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey !== BASE_KEY ? m.customProgramCacheKey.bind(m) : () => prev.toString();
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); fn(sh); };
  m.customProgramCacheKey = () => prevKey() + '|' + key;
  m.needsUpdate = true;
}
export function patchWet(m, pud = true, dark = 0.3) {
  if (!m || m.__gyeWet) return;
  m.__gyeWet = true;
  chain(m, (sh) => {
    if (!sh.fragmentShader.includes('#include <lights_fragment_end>')) return;
    Object.assign(sh.uniforms, WET);
    sh.uniforms.uWetSky = WET_SKY;
    sh.fragmentShader = WET_GLSL + sh.fragmentShader
      .replace('#include <lights_fragment_end>', wetApply(pud, dark))
      .replace('#include <opaque_fragment>', 'outgoingLight += gyeWetRefl;\n#include <opaque_fragment>');
  }, `gye-wet-${pud ? 1 : 0}-${dark}`);
}

// ---------------- gotas ----------------
function makeDrops(n) {
  const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
  let k = 12345;
  const r = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const x = r(), y = r(), z = r();
    pos.set([x, y, z, x, y, z], i * 6);
    end[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(100, 80, 100) },
      uT: { value: 0 }, uVel: { value: new THREE.Vector3(1.6, -13, 0.7) }, uLen: { value: 1.7 },
      uColor: { value: new THREE.Color('#c9d3dc') }, uAlpha: { value: 0.4 },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uCenter; uniform vec3 uSize; uniform float uT; uniform vec3 uVel; uniform float uLen;
      attribute float aEnd;
      varying float vA;
      void main() {
        float sp = 0.85 + 0.3 * fract(position.x * 91.7 + position.z * 13.1);
        vec3 q = position * uSize + uVel * uT * sp;
        vec3 rel = mod(q - uCenter + 0.5 * uSize, uSize) - 0.5 * uSize;
        vec3 wp = uCenter + rel - normalize(uVel) * uLen * aEnd;
        vA = (1.0 - aEnd * 0.85) * smoothstep(0.5, 0.3, max(abs(rel.x) / uSize.x, abs(rel.z) / uSize.z)) * smoothstep(0.5, 0.35, abs(rel.y) / uSize.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAlpha;
      varying float vA;
      void main() { gl_FragColor = vec4(uColor, uAlpha * vA); }`,
    transparent: true, depthWrite: false,
  });
  const m = new THREE.LineSegments(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.visible = false;
  return m;
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GRAY_DAY = new THREE.Color('#8f98a0'), GRAY_NIGHT = new THREE.Color('#1e2a36'), GRAY = new THREE.Color();
const SUN_GRAY = new THREE.Color('#c8ccd0'), HEMI_GRAY = new THREE.Color('#a9b2ba'), WHITE = new THREE.Color('#dfe6ff');
const _f = new THREE.Vector3();
// cielo nublado sin lluvia: gris claro y parejo (más claro que el de aguacero), luz difusa
const OVC_DAY = new THREE.Color('#bcc3c9'), OVC_NIGHT = new THREE.Color('#2a3846'), OVC = new THREE.Color();
const OVC_SUN = new THREE.Color('#e6e4de'), OVC_HEMI = new THREE.Color('#cdd3d8');
const SLOT_H = 3; // horas del juego que dura cada tramo de nubes
const seeded = (seed) => {
  let k = ((seed * 48271) % 2147483647 + 2147483647) % 2147483647 || 1;
  for (let i = 0; i < 3; i++) k = (k * 16807) % 2147483647;
  return () => (k = (k * 16807) % 2147483647) / 2147483647;
};
// cuán nublado está un tramo (0 despejado, 1 cerrado)
function slotCloud(slot, grey) {
  const R = seeded(slot * 7919 + 101), r = R(), r2 = R();
  const a = grey ? 0.8 : 0.68, b = grey ? 0.93 : 0.86;
  return r < a ? 0.66 + 0.28 * r2 : r < b ? 0.36 + 0.2 * r2 : 0.04 + 0.14 * r2;
}

export class Lluvia {
  constructor({ scene, camera, world, sound, tier }) {
    this.scene = scene; this.camera = camera; this.world = world; this.sound = sound;
    this.rain = 0; this.wet = 0; this.over = 0; this.flash = 0;
    this.abs = null; this.lastHour = null; this.dayPlanned = -1;
    this.events = []; // { t0, t1, peak } en horas absolutas del juego
    this.nextBolt = 6; this.thunder = [];
    this.onStart = null; this.wasRaining = false;
    const q = new URLSearchParams(location.search).get('lluvia');
    this.mode = q === 'si' || q === 'sí' ? 'ya' : q === 'mojado' ? 'mojado' : q === 'no' ? 'no' : 'auto';
    // invierno de diciembre a mayo (más fuerte de enero a marzo)
    const mon = new Date().getMonth();
    this.season = [0, 1, 2].includes(mon) ? 0.7 : [11, 3, 4].includes(mon) ? 0.5 : 0;
    // nubes de cada momento (ver arriba)
    const qc = new URLSearchParams(location.search).get('cielo');
    this.cloudFix = qc === 'nublado' ? 0.85 : qc === 'medio' ? 0.45 : qc === 'despejado' ? 0 : null;
    this.cloud = 0;
    // lo que se moja
    patchWet(world.mat.road, true, 0.3);
    patchWet(world.mat.flat, true, 0.26);
    patchWet(world.mat.steps, false, 0.25);
    patchWet(pavingMaterial(), true, 0.3);
    patchWet(world.roofMat, false, 0.2);
    // gotas: muchas en computadora, menos en el celular
    this.nDrops = tier >= 2 ? 7000 : tier >= 1 ? 3800 : 1600;
    this.drops = makeDrops(this.nDrops);
    scene.add(this.drops);
    this.audio = null;
  }

  // ¿hay lluvia ahora mismo? (la HUD y las pruebas lo leen)
  get raining() { return this.rain > 0.08; }
  get label() { return this.rain > 0.6 ? 'aguacero' : this.rain > 0.08 ? 'lluvia' : this.wet > 0.15 ? 'mojado' : 'seco'; }

  // planea el clima de un día del juego (día = floor(horas absolutas / 24))
  planDay(day, from) {
    if (day <= this.dayPlanned) return;
    this.dayPlanned = day;
    const base = day * 24, R = Math.random;
    if (this.season > 0) {
      if (R() < this.season + 0.15) {
        // aguacero de la tarde o de la noche
        const t0 = base + 13 + R() * 9.5, dur = 1.1 + R() * 2;
        if (t0 > from + 0.4) this.events.push({ t0, t1: t0 + dur, peak: R() < 0.75 ? 0.85 + R() * 0.15 : 0.45 + R() * 0.2 });
      }
      if (R() < 0.18) {
        const t0 = base + 3 + R() * 4;
        if (t0 > from + 0.4) this.events.push({ t0, t1: t0 + 0.8 + R(), peak: 0.3 + R() * 0.3 });
      }
    } else if (R() < 0.3) {
      // garúa de verano en la mañana
      const t0 = base + 5.5 + R() * 3;
      if (t0 > from + 0.4) this.events.push({ t0, t1: t0 + 1 + R() * 1.5, peak: 0.16 + R() * 0.12 });
    }
  }

  // cuán nublado está a una hora absoluta: el tramo se mantiene y cambia en sus últimos 45 minutos
  cloudAt(t) {
    if (this.cloudFix !== null) return this.cloudFix;
    const grey = this.season === 0, x = t / SLOT_H, sl = Math.floor(x);
    const w = smooth(0.75, 1, x - sl);
    return slotCloud(sl, grey) * (1 - w) + slotCloud(sl + 1, grey) * w;
  }

  // cuánto llueve (y cuán cargado está el cielo) a una hora absoluta
  targets(t) {
    let r = 0, o = 0;
    for (const e of this.events) {
      const up = smooth(e.t0, e.t0 + 0.25, t), down = 1 - smooth(e.t1 - 0.4, e.t1, t);
      r = Math.max(r, e.peak * up * down);
      const cu = smooth(e.t0 - 1.1, e.t0 - 0.1, t), cd = 1 - smooth(e.t1, e.t1 + 0.8, t);
      o = Math.max(o, Math.min(1, 0.35 + e.peak) * cu * cd);
    }
    return { r, o };
  }

  update(dt, daynight, look) {
    // reloj absoluto (sigue los saltos de la tecla T y de los viajes)
    const h = daynight.hour;
    if (this.abs === null) {
      this.abs = h; this.lastHour = h;
      // para probar: empieza ya en pleno aguacero (o con la calle mojada), sin esperar la subida
      if (this.mode === 'ya') { this.events.push({ t0: h - 0.3, t1: h + 3, peak: 1 }); this.rain = 1; this.over = 1; this.wet = 1; }
      if (this.mode === 'mojado') { this.wet = 0.85; this.over = 0.45; }
    }
    let dh = h - this.lastHour;
    if (dh < -12) dh += 24;
    dh = Math.max(0, dh);
    // con el reloj quieto (día y noche apagado en Administración) la lluvia sigue su propio paso
    if (daynight.frozen) dh = dt / SECONDS_PER_HOUR;
    this.lastHour = h;
    this.abs += dh;
    const noRain = adminPrefs.isOff('juego:lluvia'); // apagada en Administración: no llueve nunca
    const on = this.mode !== 'no' && !noRain && (this.mode !== 'auto' || prefs.lluvia !== false);
    if (this.mode === 'auto') {
      const day = Math.floor(this.abs / 24);
      this.planDay(day, this.abs);
      if (this.abs % 24 > 20) this.planDay(day + 1, this.abs);
      this.events = this.events.filter((e) => e.t1 + 1 > this.abs);
    }
    let { r, o } = on ? this.targets(this.abs) : { r: 0, o: 0 };
    if (this.mode === 'mojado') { r = 0; o = Math.max(o, 0.45); }
    // la lluvia sube y baja con suavidad aunque el reloj salte
    const k = Math.min(1, dt * 0.8);
    this.rain += (r - this.rain) * k;
    this.over += (o - this.over) * Math.min(1, dt * 0.5);
    // nubes: al empezar ya están como corresponde; después cambian despacio aunque el reloj salte
    const cl = Math.max(this.cloudAt(this.abs), Math.min(1, this.over * 1.2));
    this.cloud = this.cloudInit ? this.cloud + (cl - this.cloud) * Math.min(1, dt * 0.35) : cl;
    this.cloudInit = true;
    // se moja rápido; se seca en unas dos horas (más rápido de día)
    if (this.rain > 0.05) this.wet = Math.min(1, this.wet + dh * this.rain * 2.2 + dt * this.rain * 0.05);
    else if (this.mode !== 'mojado') this.wet = Math.max(0, this.wet - dh * (daynight.night > 0.5 ? 0.3 : 0.55));
    if (!on && (this.mode === 'auto' || noRain)) this.wet = Math.max(0, this.wet - dt * 0.2);
    WET.uWet.value = this.wet;
    WET.uRain.value = this.rain;
    WET.uWetT.value = (WET.uWetT.value + dt) % 600;

    // cielo nublado: gris claro y parejo, sol tapado, luz más difusa
    const n = daynight.night, cv = this.cloud;
    daynight.cloud = cv;
    if (cv > 0.002) {
      OVC.copy(OVC_DAY).lerp(OVC_NIGHT, n);
      daynight.sky.lerp(OVC, 0.72 * cv);
      daynight.zenith.lerp(OVC, 0.88 * cv);
      daynight.haze += (0.5 - daynight.haze) * 0.5 * cv;
      this.scene.background.copy(daynight.sky);
      this.scene.fog.color.copy(daynight.sky);
      look.sun.intensity *= 1 - 0.5 * cv;
      look.sun.color.lerp(OVC_SUN, 0.55 * cv);
      daynight.hemi.color.lerp(OVC_HEMI, 0.45 * cv);
      daynight.hemi.intensity *= 1 + 0.16 * cv * (1 - n) + 0.12 * cv * n; // de noche las nubes devuelven la luz de la ciudad
    }
    // cielo cargado: gris, sin sol directo, neblina más cerca
    const ov = this.over;
    if (ov > 0.002) {
      GRAY.copy(GRAY_DAY).lerp(GRAY_NIGHT, n);
      daynight.sky.lerp(GRAY, 0.7 * ov);
      daynight.zenith.lerp(GRAY, 0.75 * ov).multiplyScalar(1 - 0.15 * ov);
      daynight.haze += (0.85 - daynight.haze) * ov;
      this.scene.background.copy(daynight.sky);
      this.scene.fog.color.copy(daynight.sky);
      const sun = look.sun, hemi = daynight.hemi;
      sun.intensity *= 1 - 0.78 * ov;
      sun.color.lerp(SUN_GRAY, 0.6 * ov);
      hemi.color.lerp(HEMI_GRAY, 0.55 * ov);
      hemi.groundColor.multiplyScalar(1 - 0.25 * ov);
      hemi.intensity *= 1 - 0.1 * ov;
    }
    look.fogMul = 1 - 0.38 * ov - 0.12 * this.rain;
    // lo que reflejan los charcos: el cielo gris de día; de noche, el resplandor naranja de la ciudad
    WET_SKY.value.copy(daynight.sky).lerp(daynight.zenith, 0.3).multiplyScalar(0.9 - 0.55 * n);
    WET_SKY.value.r += 0.05 * n; WET_SKY.value.g += 0.035 * n; WET_SKY.value.b += 0.02 * n;

    // relámpagos en los aguaceros fuertes
    this.nextBolt -= dt;
    if (this.rain > 0.6 && this.nextBolt <= 0) {
      this.nextBolt = 7 + Math.random() * 18;
      this.flash = 1; this.flash2 = 0.12 + Math.random() * 0.1;
      this.thunder.push(0.5 + Math.random() * 2.5);
    }
    if (this.flash > 0.001) {
      if (this.flash2 > 0) { this.flash2 -= dt; if (this.flash2 <= 0) this.flash = Math.max(this.flash, 0.8); }
      const f = this.flash * (0.5 + 0.5 * n);
      daynight.hemi.intensity += 2.4 * f;
      this.scene.background.lerp(WHITE, 0.4 * f);
      this.flash *= Math.exp(-dt * 10);
    }

    // gotas alrededor de lo que mira la cámara
    const d = this.drops;
    d.visible = this.rain > 0.01;
    if (d.visible) {
      const u = d.material.uniforms, cam = this.camera;
      cam.getWorldDirection(_f);
      u.uCenter.value.copy(cam.position).addScaledVector(_f, 34);
      u.uT.value = (u.uT.value + dt) % 1000;
      u.uColor.value.copy(daynight.sky).lerp(WHITE, 0.45).multiplyScalar(1 - 0.35 * n);
      u.uAlpha.value = 0.32 + 0.28 * this.rain;
      d.geometry.setDrawRange(0, 2 * Math.floor(this.nDrops * Math.min(1, 0.15 + this.rain)));
    }
    this.sounds(dt);
    if (this.raining && !this.wasRaining && this.onStart) this.onStart(this.rain > 0.5 ? 'aguacero' : 'lluvia');
    this.wasRaining = this.rain > 0.15 ? true : this.rain < 0.05 ? false : this.wasRaining;
  }

  // ruido de la lluvia y truenos (con el audio del juego, si ya arrancó)
  sounds(dt) {
    const S = this.sound;
    if (!S || !S.ctx || !S.master || !S.white) return;
    const ctx = S.ctx;
    const out = S.amb || S.master;
    // audio.js ya hace la lluvia (afuera, en el techo del carro, en las llantas): aquí solo los truenos
    if (!S.rainHiss && !this.audio && this.rain > 0.01) {
      const src = ctx.createBufferSource(); src.buffer = S.white; src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(hp).connect(lp).connect(g).connect(out);
      src.start();
      this.audio = { g };
    }
    if (this.audio) this.audio.g.gain.setTargetAtTime(this.rain * 0.16, ctx.currentTime, 0.4);
    for (let i = this.thunder.length - 1; i >= 0; i--) {
      this.thunder[i] -= dt;
      if (this.thunder[i] > 0) continue;
      this.thunder.splice(i, 1);
      if (!S.brown) continue;
      const src = ctx.createBufferSource(); src.buffer = S.brown; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160 + Math.random() * 120;
      const g = ctx.createGain(), t = ctx.currentTime, v = 0.35 + Math.random() * 0.4;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.08);
      g.gain.setTargetAtTime(v * 0.6, t + 0.3, 0.4);
      g.gain.setTargetAtTime(0, t + 0.9, 0.9);
      src.connect(lp).connect(g).connect(out);
      src.start(t); src.stop(t + 5);
    }
  }
}
