// Las luces del gusanito (gusanito.js): los focos de colores del filo del techo y el resplandor de colores en el piso. Siguen el
// compás de su música: RITMO lleva la cuenta de los tiempos, que cuando la música suena viene de ella (gusanitosonido.js) y si no,
// corre sola a la misma velocidad. Cada ocho tiempos cambian de juego: se turnan, corren, laten todos juntos o hacen una ola.
// Cada pieza del tren lleva sus focos en una sola malla y sus resplandores en otra, así que cuestan muy poco.
import * as THREE from 'three';
import { NIGHT } from './fx.js';
import { PISTAS } from './sonidos.js';

export const RITMO = { value: 0 }; // en qué tiempo de la música va
export const COLORES = ['#ffd21f', '#1f8fff', '#ff2a3c', '#22d36b', '#ff4fc3']; // los de la lámina, y el rosado del carro
const ORDEN = [0, 1, 2, 3, 4];
const DELANTE = [0, 1, 2, 0, 2, 3, 0]; // los siete de la frente, de izquierda a derecha según la lámina

// cuánto brilla el foco i (0..1)
const PATRON = /* glsl */ `
uniform float uRitmo;
float focoBrilla(float i) {
  float b = uRitmo, f = fract(b), juego = mod(floor(b / 8.0), 4.0);
  if (juego < 0.5) return step(0.5, fract((i + floor(b)) * 0.5)) * (0.55 + 0.45 * exp(-f * 3.0));
  if (juego < 1.5) { float q = mod(i + floor(b * 4.0), 4.0); return q < 0.5 ? 1.0 : q < 1.5 ? 0.35 : 0.0; }
  if (juego < 2.5) return exp(-f * 2.6);
  return pow(0.5 + 0.5 * sin(i * 0.55 + b * 3.14159), 2.0);
}`;

const matFoco = new THREE.MeshBasicMaterial({ vertexColors: true });
matFoco.onBeforeCompile = (sh) => {
  sh.uniforms.uRitmo = RITMO; sh.uniforms.uNoche = NIGHT;
  sh.vertexShader = 'attribute float aFoco; varying float vFoco;\n' + PATRON + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoco = focoBrilla(aFoco);');
  // apagado, vidrio de color; prendido, más claro en el medio
  sh.fragmentShader = 'uniform float uNoche; varying float vFoco;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb * mix(0.5, 0.2, uNoche), mix(diffuseColor.rgb, vec3(1.0), 0.28), vFoco);');
};
matFoco.customProgramCacheKey = () => 'gye-gusanito-foco-1';

const matHalo = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uRitmo: RITMO, uNoche: NIGHT, uAlto: { value: 700 } },
  vertexShader: /* glsl */ `attribute float aFoco; attribute vec3 color; attribute vec3 normal2; varying vec3 vC; uniform float uNoche, uAlto;
${PATRON}
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal2);
  float mira = smoothstep(-0.25, 0.5, dot(n, normalize(-mv.xyz))); // el de atrás del techo no se ve
  vC = color * focoBrilla(aFoco) * mira * (0.10 + 0.9 * uNoche);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((0.42 + 0.25 * uNoche) * uAlto / max(0.5, -mv.z), 2.0, 90.0);
}`,
  fragmentShader: /* glsl */ `varying vec3 vC;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0, a = pow(max(0.0, 1.0 - d), 2.4);
  gl_FragColor = vec4(vC * a, 1.0);
  #include <colorspace_fragment>
}`,
});

// foco: [x, y, z, nx, nz, r]; los de los lados vienen de un solo lado y aquí se repiten en el otro. i0: por qué número va la cuenta
export function ponFocos(d, i0 = 0) {
  const P = [], N = [], C = [], F = [], I = [], hp = [], hn = [], hc = [], hf = [], base = new THREE.IcosahedronGeometry(1, 1), bp = base.attributes.position, col = new THREE.Color();
  const pon = ([x, y, z, nx, nz, r], i, c) => {
    col.set(COLORES[c]);
    const o = P.length / 3, R = r * 1.3, l = Math.hypot(nx, nz) || 1;
    for (let k = 0; k < bp.count; k++) { const a = bp.getX(k), b = bp.getY(k), e = bp.getZ(k); P.push(x + a * R, y + b * R, z + e * R); N.push(a, b, e); C.push(col.r, col.g, col.b); F.push(i); I.push(o + k); }
    hp.push(x + (nx / l) * R * 1.6, y, z + (nz / l) * R * 1.6); hn.push(nx / l, 0, nz / l); hc.push(col.r, col.g, col.b); hf.push(i);
  };
  (d.delante || []).forEach((f, i) => pon(f, i0 + Math.abs(i - 3), DELANTE[i]));
  const n0 = i0 + (d.delante ? 4 : 0);
  d.focos.forEach((f, i) => { for (const s of Math.abs(f[2]) < 0.05 ? [1] : [1, -1]) pon([f[0], f[1], f[2] * s, f[3], f[4] * s, f[5]], n0 + i, ORDEN[(n0 + i) % ORDEN.length]); });
  const g = new THREE.BufferGeometry(), h = new THREE.BufferGeometry(), A = (q, k, a, s) => q.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  A(g, 'position', P, 3); A(g, 'normal', N, 3); A(g, 'color', C, 3); A(g, 'aFoco', F, 1); g.setIndex(I); g.computeBoundingSphere();
  A(h, 'position', hp, 3); A(h, 'normal2', hn, 3); A(h, 'color', hc, 3); A(h, 'aFoco', hf, 1); h.computeBoundingSphere(); h.boundingSphere.radius += 0.4;
  return { focos: g, halos: h, sigue: n0 + d.focos.length };
}
export function mallasFocos(G) {
  const f = new THREE.Mesh(G.focos, matFoco), h = new THREE.Points(G.halos, matHalo);
  h.renderOrder = 3;
  return [f, h];
}

// ---------- el resplandor en el piso ----------
let matPiso = null;
const geoPiso = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function charco(largo, ancho) {
  if (!matPiso) {
    let map = null;
    if (typeof document !== 'undefined' && document.createElementNS) {
      const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = c.height = 64;
      const r = q.createRadialGradient(32, 32, 2, 32, 32, 32);
      for (const [o, a] of [[0, 0.75], [0.35, 0.5], [0.7, 0.14], [1, 0]]) r.addColorStop(o, `rgba(255,255,255,${a})`);
      q.fillStyle = r; q.fillRect(0, 0, 64, 64); map = new THREE.CanvasTexture(c);
    }
    matPiso = new THREE.MeshBasicMaterial({ map, color: '#000', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  }
  const m = new THREE.Mesh(geoPiso, matPiso);
  m.scale.set(largo, 1, ancho); m.position.y = 0.14; m.renderOrder = 2; m.visible = false; m.userData.charco = true;
  return m;
}

// ---------- el reloj ----------
const A = new THREE.Color(), B = new THREE.Color();
let deMusica = false;
export const alCompas = (tiempos) => { RITMO.value = tiempos; deMusica = true; }; // la música manda mientras suena
// main.js, en cada cuadro
export function tickLuces(dt, alto = 700) {
  if (!deMusica) RITMO.value = (RITMO.value + (Math.min(0.1, dt) * PISTAS.gusanito.bpm) / 60) % 4096;
  deMusica = false;
  matHalo.uniforms.uAlto.value = alto;
  if (!matPiso) return;
  const b = RITMO.value, i = Math.floor(b / 2), f = b - Math.floor(b), q = Math.min(1, (b / 2 - i) * 4);
  A.set(COLORES[i % 5]).lerp(B.set(COLORES[(i + 1) % 5]), 1 - q);
  matPiso.color.copy(A).multiplyScalar(NIGHT.value * (0.16 + 0.3 * Math.exp(-f * 3)));
}
export const deNoche = () => NIGHT.value > 0.15;
