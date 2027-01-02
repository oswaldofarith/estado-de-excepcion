// El agua que tiran las llantas al pisar un charco, hacia los dos lados del vehículo.
//
// Vale para todos: el que manejas y los del tráfico (carros, buses, tráileres, motos y mototaxis). Cada llanta mira si
// en ese punto hay un charco dibujado (charcos.js hace la misma cuenta que el piso) y si lo que pisa es calle, vereda o
// adoquín (suelo.js). Cuanto más rápido va, más agua, más alta y más lejos; a paso de gente, casi nada.
//
// Costo: una sola malla de instancias. Cada chorrito se escribe una vez, al salir; de ahí en adelante lo mueve el
// shader (sube, se abre, cae y se deshace). Con la calle seca no se dibuja ni se calcula nada.
import * as THREE from 'three';
import { NIGHT } from './fx.js';
import { LAMP } from './noche.js';
import { charcoEn } from './charcos.js';
import { planoConCharcos, pisoAgua } from './suelo.js';
import { traseros } from './remolques.js';

const V_MIN = 1.4; // m/s: más despacio no salpica
const V_MAX = 150; // m/s: más rápido que eso no va nada en la calle
const PASO = 0.42; // metros que rueda la llanta entre un chorrito y el siguiente
const LAMINA = 0, GOTA = 1, ESPUMA = 2, BRUMA = 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = Math.random;

// cuánta agua levanta según la velocidad: 0 a paso de gente, 1 a unos 60 km/h
export function fuerzaDe(sp) { return sp <= V_MIN ? 0 : clamp(((sp - V_MIN) / 14.5) ** 1.25, 0, 1.3); }

// las llantas de cada vehículo: [adelante (m), costado (m), 0 delantera | 1 trasera, cuerpo de atrás].
// costado 0: va al centro (motos y la de adelante de la mototaxi) y tira a los dos lados
export function llantasDe(v) {
  const t = v.t, L = t.L, W = t.W;
  const body = v.mesh && v.mesh.userData && v.mesh.userData.body, ws = body && body.userData && body.userData.wheels;
  const out = [];
  if (ws && ws.length) {
    for (const w of ws) if (w.visible !== false) out.push([w.position.x, Math.abs(w.position.z) < 0.12 ? 0 : w.position.z, w.userData.front ? 0 : 1, 0]);
  } else if (W < 1) out.push([L * 0.31, 0, 0, 0], [-L * 0.31, 0, 1, 0]);
  else if (t.group === 'mototaxi') out.push([L * 0.32, 0, 0, 0], [-L * 0.28, W / 2 - 0.12, 1, 0], [-L * 0.28, 0.12 - W / 2, 1, 0]);
  else {
    const s = W / 2 - 0.17;
    out.push([L * 0.31, s, 0, 0], [L * 0.31, -s, 0, 0], [-L * 0.31, s, 1, 0], [-L * 0.31, -s, 1, 0]);
  }
  // el cuerpo de atrás del bus articulado, la plataforma de los tráileres y los vagones del gusanito
  if (v.rear && (t.art || t.trailer)) {
    const c = t.rearCircles || [-2, 1.4], x = t.trailer ? Math.min(...c) * 0.8 : 0.2, s = W / 2 - 0.17;
    traseros(v).forEach((r, i) => out.push([v.vagones ? -t.tren.medio : x, s, 1, i + 1], [v.vagones ? -t.tren.medio : x, -s, 1, i + 1]));
  }
  return out;
}

// ruido rasgado: con él el agua sale en hilachas y se deshace, no como una bola
function textura() {
  const n = 128, d = new Uint8Array(n * n * 4);
  let k = 7919;
  const r = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  const capa = (cx, cy) => {
    const g = new Float32Array(cx * cy); for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
      const u = (x / n) * cx, v = (y / n) * cy, i = Math.floor(u), j = Math.floor(v);
      let f = u - i, h = v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h);
      const G = (a, b) => g[(b % cy) * cx + (a % cx)];
      return (G(i, j) * (1 - f) + G(i + 1, j) * f) * (1 - h) + (G(i, j + 1) * (1 - f) + G(i + 1, j + 1) * f) * h;
    };
  };
  // hilachas: alargadas en x (que es hacia donde vuela el agua); grumos: parejos, para la espuma
  const h1 = capa(6, 16), h2 = capa(14, 40), h3 = capa(40, 64), g1 = capa(12, 12), g2 = capa(32, 32);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (y * n + x) * 4;
    d[o] = clamp((h1(x, y) * 0.45 + h2(x, y) * 0.35 + h3(x, y) * 0.2 - 0.2) * 1.6, 0, 1) * 255;
    d[o + 1] = clamp((g1(x, y) * 0.55 + g2(x, y) * 0.45 - 0.2) * 1.6, 0, 1) * 255;
    d[o + 2] = 0; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const NL = LAMP.uLampP.value.length;
const VERT = /* glsl */ `
uniform float uT; uniform float uPx; uniform float uNoche; uniform vec3 uLuz;
uniform vec4 uLampP[${NL}]; uniform vec3 uLampC[${NL}]; uniform int uLampN;
attribute vec4 aP; // de dónde sale y cuándo
attribute vec4 aV; // velocidad y cuánto dura
attribute vec4 aK; // tipo (+ de qué luces del carro está cerca), tamaño, azar, cuánta agua
varying vec2 vQ; varying vec4 vD; varying vec3 vC;
#include <common>
#include <fog_pars_vertex>
void main() {
  float t = uT - aP.w, vida = aV.w;
  if (t < 0.0 || t >= vida) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); vD = vec4(0.0); vC = vec3(0.0); return; }
  float e = t / vida, tipo = floor(aK.x), faro = fract(aK.x) * 4.0, tam = aK.y, az = aK.z;
  // caída con el freno del aire: las gotas llegan más lejos que la bruma
  float k = tipo < 0.5 ? 1.5 : tipo < 1.5 ? 0.7 : 3.2;
  float g = tipo > 2.5 ? 1.6 : 9.8;
  float ek = exp(-k * t), f = (1.0 - ek) / k;
  vec3 p = aP.xyz;
  vec3 vel = vec3(aV.x * ek, (aV.y + g / k) * ek - g / k, aV.z * ek);
  vec4 mvPosition;
  float px = 0.0, al = 1.0;
  if (tipo > 1.5 && tipo < 2.5) {
    // espuma: una mancha pegada al piso que se abre
    float s = tam * (0.45 + 0.9 * sqrt(e)), a = az * 6.2832;
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s;
    p.xz += aV.xz * f + q;
    p.y += 0.035;
    mvPosition = viewMatrix * vec4(p, 1.0);
  } else {
    p.xz += aV.xz * f;
    p.y = max(aP.y + 0.02, aP.y + (aV.y + g / k) * f - g / k * t);
    mvPosition = viewMatrix * vec4(p, 1.0);
    vec2 dir = (viewMatrix * vec4(vel, 0.0)).xy;
    float sl = length(dir);
    float a = az * 6.2832;
    vec2 ax = sl > 0.3 ? dir / sl : vec2(cos(a), sin(a));
    vec2 s;
    if (tipo < 0.5) { float w = tam * (0.45 + 1.0 * sqrt(e)); s = vec2(w * (1.15 + min(sl * 0.13, 1.1)), w); }
    else if (tipo < 1.5) s = vec2(tam + min(sl * 0.05, 0.4), tam);
    else s = vec2(tam * (0.6 + 1.3 * e));
    // una gota nunca es más fina que un punto de la pantalla: de lejos se aclara en vez de titilar
    float fino = 1.4 * max(-mvPosition.z, 0.5) / uPx;
    if (s.y < fino) { al = max(0.25, s.y / fino); s = max(s, vec2(fino)); }
    vec2 c = position.xy * s;
    mvPosition.xy += ax * c.x + vec2(-ax.y, ax.x) * c.y;
  }
  gl_Position = projectionMatrix * mvPosition;
  vQ = position.xy * 2.0;
  vD = vec4(tipo, e, az, aK.w * al);
  // de noche la alumbran los postes de cerca y las luces del mismo carro
  vec3 luz = uLuz;
  if (uNoche > 0.02) {
    vec3 acc = vec3(0.0);
    for (int i = 0; i < ${NL}; i++) {
      if (i >= uLampN) break;
      vec4 L = uLampP[i];
      if (abs(p.y - L.y) > 4.0) continue;
      float q = length(p.xz - L.xz) / (L.w * 1.15);
      if (q < 1.0) acc += uLampC[i] * pow(1.0 - q, 1.3);
    }
    acc *= 1.5; acc /= 1.0 + 0.7 * acc;
    if (faro > 1.5) acc += vec3(0.09, 0.035, 0.028);
    else if (faro > 0.5) acc += vec3(0.34, 0.33, 0.29);
    luz += acc * uNoche;
  }
  vC = luz;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
uniform sampler2D uTex;
varying vec2 vQ; varying vec4 vD; varying vec3 vC;
#include <common>
#include <fog_pars_fragment>
void main() {
  float tipo = vD.x, e = vD.y, r = length(vQ), a;
  float claro = 1.0;
  if (tipo < 0.5) {
    if (r > 1.0) discard;
    // lámina: hilachas que se van rompiendo a medida que vuela
    float n = texture2D(uTex, vQ * vec2(0.2, 0.46) + vD.z * vec2(7.3, 3.1)).r;
    float m = n * (1.0 - r * r * 0.75);
    float corte = 0.12 + 0.5 * e;
    a = smoothstep(corte, corte + 0.42, m) * (1.0 - smoothstep(0.5, 1.0, e)) * 0.62;
    claro = 0.66 + 0.55 * n;
  } else if (tipo < 1.5) {
    a = smoothstep(1.0, 0.35, r) * (1.0 - smoothstep(0.75, 1.0, e)) * 0.8;
    claro = 1.12;
  } else if (tipo < 2.5) {
    if (r > 1.0) discard;
    float n = texture2D(uTex, vQ * 0.24 + vD.z * vec2(5.7, 9.1)).g;
    float aro = smoothstep(1.0, 0.35, r) * (0.75 + 0.25 * smoothstep(0.1, 0.75, r));
    float corte = 0.25 + 0.5 * e;
    a = smoothstep(corte, corte + 0.35, n * aro + 0.12) * (1.0 - e) * 0.42;
    claro = 0.95;
  } else {
    a = exp(-r * r * 3.0) * (1.0 - r) * sin(3.1416 * min(1.0, 0.15 + e)) * 0.3;
    if (r > 1.0) discard;
  }
  a *= vD.w;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vC * claro, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Salpica {
  // tier: calidad del equipo (0 a 2). piso(x, z, y): cuán plano es un piso con charcos, 0 si no lleva (suelo.js)
  constructor(scene, { tier = 1, lowSpec = false, piso = planoConCharcos, altura = pisoAgua, sound = null } = {}) {
    this.scene = scene; this.piso = piso; this.altura = altura; this.sound = sound;
    this.max = lowSpec || tier < 1 ? 1100 : tier < 2 ? 2200 : 3600;
    this.radio = lowSpec || tier < 1 ? 75 : 105; // más lejos no se alcanza a ver
    this.poco = lowSpec || tier < 1 ? 1.6 : 1; // en teléfonos, un chorrito cada más metros
    this.t = 0; this.hasta = 0; this.i = 0; this.ini = 0; this.nuevas = 0;
    this.estado = new WeakMap(); // vehículo -> { m: metros por llanta, en: estaba en un charco, ... }
    this.sonar = 0;
    this.cuenta = { total: 0, llantas: 0 }; // para las pruebas
    const N = this.max, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['aP', 'aV', 'aK'].map((n) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a);
      return a;
    });
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uT: { value: 0 }, uPx: { value: 900 }, uNoche: NIGHT, uLuz: { value: new THREE.Color('#dfe6ea') }, uTex: { value: textura() },
        uLampP: LAMP.uLampP, uLampC: LAMP.uLampC, uLampN: LAMP.uLampN,
      },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    if (scene) scene.add(this.mesh);
  }

  // cuánto charco hay en un punto plano (para las pruebas)
  charcoEn(x, z, wet) { return charcoEn(x, z, wet); }

  // un chorrito más (el más viejo deja su sitio)
  pon(tipo, x, y, z, vx, vy, vz, vida, tam, agua) {
    const o = this.i * 4, [P, V, K] = this.at.map((a) => a.array);
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = this.t;
    V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = vida;
    K[o] = tipo; K[o + 1] = tam; K[o + 2] = R(); K[o + 3] = agua;
    this.i = (this.i + 1) % this.max;
    this.nuevas++;
    this.hasta = Math.max(this.hasta, this.t + vida);
    this.mesh.geometry.instanceCount = Math.min(this.max, Math.max(this.mesh.geometry.instanceCount, this.i || this.max));
  }

  // lo que tira una llanta en un paso. lado: +1 o −1 (hacia afuera), 0 si va al centro (a los dos lados)
  chorro(x, y, z, fx, fz, lado, vx, vz, q, agua, talla, atras, luz, n, lejos) {
    const lados = lado ? [lado, -lado] : [1, -1];
    for (let s = 0; s < 2; s++) {
      const L = lados[s];
      // por dentro (debajo del carro) sale poco y bajito
      const c = lado && s ? 0.32 : 1;
      if (c < 1 && n % 3) continue;
      const fz2 = q * c * (atras ? 0.72 : 1), nx = -fz * L, nz = fx * L;
      const lat = (0.7 + 5.4 * fz2) * talla, sube = (0.45 + 3.5 * fz2) * talla;
      // la rueda también arrastra algo del agua hacia adelante
      const ax = vx * 0.2, az = vz * 0.2;
      const lam = lejos ? 1 : q > 0.35 ? 2 : 1;
      if (q > 0.05) for (let j = 0; j < lam; j++) {
        const a = 0.55 + R() * 0.6, b = 0.55 + R() * 0.65, u = (R() - 0.5) * PASO;
        const vy = sube * b;
        this.pon(LAMINA + luz, x + fx * u + nx * 0.12, y + 0.06, z + fz * u + nz * 0.12, nx * lat * a + ax * a, vy, nz * lat * a + az * a,
          clamp(0.24 + (2 * vy) / 9.8, 0.26, 1.15), (0.32 + 0.62 * fz2) * talla * (0.75 + R() * 0.5), agua * clamp(0.35 + fz2 * 1.1, 0, 1));
      }
      const got = lejos ? (n % 2) : q > 0.5 ? 3 : q > 0.12 ? 2 : 1;
      for (let j = 0; j < got; j++) {
        const a = 0.5 + R() * 0.8, b = 0.6 + R() * 0.75, w = (R() - 0.5) * 1.6 * q, vy = sube * b;
        this.pon(GOTA + luz, x + nx * 0.1, y + 0.05, z + nz * 0.1, nx * lat * a + ax + fx * w, vy, nz * lat * a + az + fz * w,
          clamp(0.08 + (2 * vy) / 9.8, 0.16, 1.4), 0.035 + R() * 0.05 * (0.6 + fz2), agua * clamp(0.5 + fz2, 0, 1));
      }
      if (!lejos && q > 0.55 && c === 1 && n % 3 === 0) {
        this.pon(BRUMA + luz, x + nx * 0.3, y + 0.2, z + nz * 0.3, nx * lat * 0.8 + ax, sube * 0.5, nz * lat * 0.8 + az, 0.7 + R() * 0.4, (0.9 + 0.9 * q) * talla, agua * clamp(q, 0, 1));
      }
      if (c === 1 && n % 2 === 0) {
        this.pon(ESPUMA + luz, x + nx * (0.15 + 0.3 * q), y, z + nz * (0.15 + 0.3 * q), nx * lat * 0.55, 0, nz * lat * 0.55, 0.5 + 0.5 * q, (0.45 + 0.95 * q) * talla, agua * clamp(0.3 + q, 0, 1));
      }
    }
  }

  // px, pz: el jugador (lo que se ve está alrededor). cam: la cámara y alto: puntos de alto del dibujo, para las gotas finas
  update(dt, { vehicles, wet, px, pz, player = null, env = null, cam = null, alto = 0, cielo = null }) {
    this.t += dt;
    this.sonar -= dt;
    this.nuevas = 0;
    const de = this.i;
    this.cuenta.llantas = 0;
    if (wet > 0.22 && dt > 0) for (const v of vehicles) this.vehiculo(v, dt, wet, px, pz, player, env);
    const vivo = this.t < this.hasta;
    if (!vivo && !this.nuevas) {
      if (this.mesh.visible) { this.mesh.visible = false; this.mesh.geometry.instanceCount = 0; this.i = 0; this.t = 0; this.hasta = 0; }
      return;
    }
    this.mesh.visible = true;
    this.cuenta.total += this.nuevas;
    if (this.nuevas) this.sube(de, Math.min(this.nuevas, this.max));
    const u = this.mat.uniforms;
    u.uT.value = this.t;
    if (cam && alto) u.uPx.value = alto / (2 * Math.tan((cam.fov * Math.PI) / 360));
    if (cielo) {
      // de día, blanca con algo del cielo; de noche, oscura: la aclaran los postes y los faros
      const n = NIGHT.value;
      u.uLuz.value.copy(cielo).lerp(BLANCO, 0.45).multiplyScalar(0.88 - 0.62 * n);
    }
  }

  // sube a la tarjeta solo lo que se escribió en este cuadro
  sube(de, n) {
    const a = Math.min(n, this.max - de), b = n - a;
    for (const at of this.at) {
      at.addUpdateRange(de * 4, a * 4);
      if (b) at.addUpdateRange(0, b * 4);
      at.needsUpdate = true;
    }
  }

  vehiculo(v, dt, wet, px, pz, player, env) {
    const sp = v.absSpeed;
    if (!(sp > V_MIN && sp < V_MAX)) return; // (con tope: si la física dispara un vehículo, el cuadro no se queda haciendo chorros)
    const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
    if (d > this.radio) return;
    // en un paso elevado o un túnel no hay charcos; en el aire, la llanta no toca el agua
    if (v.el && Math.abs(v.lift || 0) > 0.3) return;
    if (v.fis && v.fis.enPiso === 0) return; // (cuántas llantas tocan el piso)
    const mio = !!player && v === player.vehicle, lejos = !mio && d > 60;
    let e = this.estado.get(v);
    if (!e) this.estado.set(v, (e = { m: [], en: [], n: 0, llantas: null, ws: null, rear: false, suena: 0 }));
    const body = v.mesh && v.mesh.userData && v.mesh.userData.body, ws = (body && body.userData && body.userData.wheels) || null;
    if (!e.llantas || e.ws !== ws || e.rear !== !!v.rear) { e.llantas = llantasDe(v); e.ws = ws; e.rear = !!v.rear; }
    const q = fuerzaDe(sp), t = v.t;
    // un bus o un camión desplaza más agua que un carro, y una moto mucha menos
    const talla = t.W < 1 ? 0.62 : t.group === 'mototaxi' ? 0.7 : t.big || t.art || t.trailer || t.W > 2.3 ? 1.28 : 1;
    const paso = PASO * this.poco * (lejos ? 2 : 1), prende = v.driver && !v.lightsOut;
    const y0 = v.y + (v.apoyo ? v.apoyo.y * v.apoyo.k : 0);
    let golpe = 0;
    e.suena -= dt;
    for (let i = 0; i < e.llantas.length; i++) {
      const [a, b, atras, cola] = e.llantas[i];
      const r = cola ? traseros(v)[cola - 1] : null, h = r ? r.h : v.heading, cx = r ? r.x : v.pos.x, cz = r ? r.z : v.pos.z;
      const fx = Math.cos(h), fz = Math.sin(h);
      const x = cx + fx * a - fz * b, z = cz + fz * a + fx * b;
      let agua = charcoEn(x, z, wet);
      if (agua > 0.12) {
        const plano = this.piso(x, z, y0);
        agua *= plano > 0 ? clamp((plano - 0.72) / 0.23, 0, 1) : 0;
      }
      if (agua <= 0.12) { e.en[i] = false; e.m[i] = 0; continue; }
      const y = this.altura.y, lado = Math.sign(b), luz = prende ? (atras ? 0.5 : 0.25) : 0;
      if (!e.en[i]) {
        // recién entra al charco: el golpe levanta un poco más
        e.en[i] = true; e.m[i] = paso * (0.4 + 0.6 * R());
        golpe = Math.max(golpe, q * agua);
        if (q > 0.12) this.chorro(x, y, z, fx, fz, lado, v.vel.x, v.vel.z, Math.min(1.3, q * 1.12), agua, talla, atras, luz, 0, lejos);
      }
      const antes = e.m[i] || 0;
      let m = antes + sp * dt, c = paso - antes;
      while (m >= paso) {
        m -= paso;
        // dónde iba la llanta cuando completó ese paso (a buena velocidad rueda más de un paso por cuadro)
        const s = sp * dt - c; c += paso;
        const k = s / sp;
        this.chorro(x - v.vel.x * k, y, z - v.vel.z * k, fx, fz, lado, v.vel.x, v.vel.z, q, agua, talla, atras, luz, e.n++, lejos);
      }
      e.m[i] = m;
      this.cuenta.llantas++;
    }
    if (golpe > 0.06) this.suena(v, e, golpe * (talla > 1 ? 1.2 : talla < 1 ? 0.6 : 1), d, mio, env);
  }

  // el golpe de agua, por el lado de donde viene
  suena(v, e, k, d, mio, env) {
    const S = this.sound;
    if (!S || !S.charco || e.suena > 0 || this.sonar > 0) return;
    const cerca = mio ? 1 : clamp(1 - d / 45, 0, 1) ** 2;
    if (k * cerca < 0.03) return;
    e.suena = 0.32; this.sonar = 0.07;
    const oido = env && env.ear;
    const pan = mio || !oido ? 0 : clamp(((v.pos.x - oido.x) * oido.rx + (v.pos.z - oido.z) * oido.rz) / 22, -1, 1);
    S.charco(Math.min(1.2, k) * cerca, pan);
  }
}
const BLANCO = new THREE.Color('#ffffff');
