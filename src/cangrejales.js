// El Bulevar de Los Sauces, la zona de los cangrejales: los 500 m de la acera este de la Av. Isidro Ayora,
// junto a Sauces 6 (entre la Tamayo Terán y la entrada de servicio del sur), con adoquines, cubiertas
// onduladas como olas sobre cada local, parqueo junto a la vereda y ciclovía.
// Cada local es un cangrejal con su rótulo pintado a mano (nombres inventados), mesas de plástico en la
// vereda con cangrejos, botellas y mazos, la olla al vapor o la parrilla con su humo, parlantes, motos y
// carros parqueados. De día hay poca gente; de noche se llena: foquitos de colores, letreros encendidos,
// neones de cangrejo, meseros que van y vienen, gente paseando y cumbia que sale de los locales.
//
// Costo: por chunk, una malla de utilería (colores por vértice), dos de rótulos (un atlas de 1024² dibujado
// al arrancar), una de foquitos, una de charcos de luz, una de cables y una de humo (puntos). La gente es
// por instancias: dos mallas para todo el bulevar. Los carros parqueados son vehículos del tráfico.
import { randomLook } from './crowd.js';
import { azar, huella } from './vida.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { NIGHT, poolMat } from './fx.js';
import { heightAt } from './terrain.js';
import { nearestEdge } from './graph.js';
import { parkSlot } from './parked.js';
import { gente, footScaled, footDepth } from './gente.js';
import { hash, rng, FONTS, handText, icon, weather, person, tinted, SHIRTS, SKINS } from './barrio.js';

// ---------------- dónde queda ----------------
// eje de la calzada este de la Isidro Ayora (de norte a sur, z creciente); la vereda empieza 6 m al este
export const LINE = [[-1843, -7813], [-1843, -7797], [-1843, -7782], [-1844, -7766], [-1845, -7689], [-1846, -7644], [-1848, -7543], [-1849, -7488], [-1850, -7458], [-1850, -7430], [-1850, -7423], [-1851, -7392], [-1852, -7319], [-1852, -7311]];
export const ZA = -7808, ZB = -7314; // de la Tamayo Terán a la entrada de servicio del sur
const CURB = 6; // borde de la calzada
// calles que entran por el este (no van mesas ni parqueo): [z, media anchura]
const GAPS = [[-7811, 4], [-7782, 3.8], [-7766, 5.6], [-7689, 5.6], [-7644, 5.6], [-7548, 6.5], [-7311, 3]];
// al norte, una vía de servicio corre detrás de los locales (a 11,5 m del eje): ahí el fondo llega hasta 10,4 m
const CAPS = [[-7815, -7779, 10.4]];
// casas que se meten en la calzada (en el mapa): ahí no se parquea
const BLOCK = [[-7576, -7551], [-7623, -7610]];
// edificios con nombre propio que no son cangrejales
const NAMED = /Iglesia|MGM|Walter Mera|Torno/i;
const inGap = (z, pad = 0) => GAPS.some(([g, h]) => Math.abs(z - g) < h + pad);

const _fr = { x: 0, tx: 0, tz: 1, nx: 1, nz: 0 };
// eje en z: centro de la calzada, tangente (hacia el sur) y normal hacia el este (hacia los locales)
export function frame(z, o = _fr) {
  let i = 0;
  while (i < LINE.length - 2 && z > LINE[i + 1][1]) i++;
  const [ax, az] = LINE[i], [bx, bz] = LINE[i + 1];
  const t = (z - az) / (bz - az || 1), l = Math.hypot(bx - ax, bz - az) || 1;
  o.x = ax + (bx - ax) * t; o.tx = (bx - ax) / l; o.tz = (bz - az) / l; o.nx = o.tz; o.nz = -o.tx;
  return o;
}
// punto a lo largo (z) y a s metros al este del eje
export function at(z, s) { const f = frame(z, {}); return [f.x + f.nx * s, z + f.nz * s]; }
export function sOf(x, z) { return x - frame(z, {}).x; }
// ¿cae dentro del bulevar? (vida de barrio no pone tiendas, postes ni vendedores aquí)
export function inBulevar(x, z, pad = 0) {
  if (z < ZA - 6 - pad || z > ZB + 6 + pad) return false;
  const s = sOf(x, z);
  return s > -2 - pad && s < 34 + pad;
}
// distancia a la zona de los locales
export function distBulevar(x, z) {
  const zz = Math.min(ZB, Math.max(ZA, z));
  const s = sOf(x, zz);
  const ds = s < CURB ? CURB - s : s > 16 ? s - 16 : 0;
  return Math.hypot(ds, z - zz);
}

// puestos de parqueo (en paralelo, junto a la vereda): fijos para todo el bulevar
const STALL = 5.8, S_PARK = 4.6;
export const STALLS = (() => {
  const out = [];
  for (let z = ZA + 5; z + STALL <= ZB - 4; z += STALL) {
    const zc = z + STALL / 2;
    if (inGap(zc, STALL / 2 + 1) || BLOCK.some(([a, b]) => zc > a - 3 && zc < b + 3)) continue;
    const k = out.length;
    const [x, zz] = at(zc, S_PARK);
    out.push({ k, z0: z, z1: z + STALL, zc, x, z: zz, moto: hash(zc, 7, 801) < 0.24 });
  }
  return out;
})();

// ---------------- rótulos (arte propio, nombres inventados) ----------------
const SIGNS = [
  ['Cangrejal Los Compadres', 'Cangrejo criollo · Al ajillo', '#f4d35e', '#c1121f', '#ffffff', 'brush'],
  ['La Pinza de Oro', 'Cangrejada todos los días', '#1d3557', '#ffd166', '#000000', 'block'],
  ['Los Tres Mazos', 'Cangrejo · Ceviche · Cerveza helada', '#ffffff', '#d62828', '#1d3557', 'brush'],
  ['Donde Don Chalo', 'El rey del cangrejo criollo', '#2a9d8f', '#ffffff', '#073b4c', 'serif'],
  ['El Manglar de Sauces', 'Cangrejo criollo y encocado', '#264653', '#e9c46a', '#000000', 'brush'],
  ['Las Tenazas', 'Abierto hasta las 2 de la mañana', '#d62828', '#ffffff', '#5c0a0a', 'block'],
  ['Doña Mechita', 'Cangrejos · Sopa marinera', '#ffc2d1', '#7b1e3c', '#ffffff', 'brush'],
  ['El Cangrejo Feliz', 'Al ajillo · Arroz con menestra', '#0077b6', '#ffffff', '#03045e', 'brush'],
  ['Mi Cangrejito', 'Combo familiar · Para llevar', '#80ed99', '#1b4332', '#ffffff', 'block'],
  ['El Morenito', 'Cangrejo · Camarón · Pescado frito', '#ffd6a5', '#1d1d1d', '#ffffff', 'serif'],
  ['Cangrejal Don Cucho', 'Sabor de Sauces desde 1998', '#ffffff', '#1b4965', '#ff8c42', 'brush'],
  ['Sauces Seis', 'Cangrejo al ajillo · Picante de la casa', '#6a4c93', '#ffca3a', '#1d1d1d', 'block'],
];
export const N_SIGNS = SIGNS.length;
const A = 1024, SW = 512, SH = 128;

function drawSign(g, x, y, w, h, s, rnd) {
  const [title, sub, bg, fg, outline, font] = s;
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.strokeStyle = outline || fg; g.lineWidth = 5; g.strokeRect(x + 5, y + 5, w - 10, h - 10);
  // cangrejos pintados a los lados (con un círculo claro detrás para que se vean en cualquier fondo)
  for (const cx of [x + h * 0.55, x + w - h * 0.55]) {
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(cx, y + h * 0.5, h * 0.36, 0, Math.PI * 2); g.fill();
    icon(g, 'crab', cx, y + h * 0.52, h * 0.7, rnd);
  }
  const tx = x + w / 2, tw = w - h * 2.3;
  handText(g, title, tx, y + h * 0.4, tw, h * 0.44, fg, outline, rnd, FONTS[font]);
  g.font = `bold ${Math.round(h * 0.17)}px ${font === 'block' ? 'Arial, sans-serif' : FONTS[font]}`;
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(sub, tx, y + h * 0.79, tw);
  weather(g, x, y, w, h, rnd, 34);
  g.restore();
}
// el letrero del bulevar (en los dos extremos)
function drawTotem(g, x, y, w, h, rnd) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, '#0b3c5d'); gr.addColorStop(1, '#1d70a2');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  // olas
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 5;
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    for (let i = 0; i <= 32; i++) { const px = x + (i / 32) * w, py = y + h * (0.8 + k * 0.07) + Math.sin(i * 0.8 + k) * 6; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.stroke();
  }
  handText(g, 'BULEVAR DE', x + w / 2, y + h * 0.17, w - 40, h * 0.15, '#ffffff', '', rnd, FONTS.block);
  handText(g, 'LOS SAUCES', x + w / 2, y + h * 0.37, w - 40, h * 0.24, '#ffffff', '#0b3c5d', rnd, FONTS.block);
  handText(g, 'Zona de los cangrejales', x + w / 2, y + h * 0.6, w - 150, h * 0.15, '#ffd166', '#0b3c5d', rnd, FONTS.brush);
  for (const cx of [x + 52, x + w - 52]) {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, y + h * 0.6, 40, 0, Math.PI * 2); g.fill();
    icon(g, 'crab', cx, y + h * 0.62, 78, rnd);
  }
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
  g.restore();
}
// pizarra del menú, escrita con tiza
function drawMenu(g, x, y, w, h, rnd) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#7a4f2a'; g.fillRect(x, y, w, h);
  g.fillStyle = '#1f2a24'; g.fillRect(x + 12, y + 12, w - 24, h - 24);
  const lines = [['HOY', 30, '#ffe066'], ['Cangrejo criollo $1,50', 17, '#ffffff'], ['Combo 6 + arroz $10', 17, '#ffffff'], ['Al ajillo $2', 17, '#ffffff'], ['Ceviche mixto $7', 17, '#ffffff'], ['Cerveza helada', 17, '#8ce99a']];
  lines.forEach(([t, s, c], i) => handText(g, t, x + w / 2, y + 40 + i * 33, w - 40, s, c, '', rnd, FONTS.brush, 'normal'));
  g.globalAlpha = 0.25; g.fillStyle = '#ffffff';
  for (let i = 0; i < 40; i++) g.fillRect(x + 14 + rnd() * (w - 28), y + 14 + rnd() * (h - 28), 2 + rnd() * 8, 1);
  g.globalAlpha = 1;
  g.restore();
}
// neón de cangrejo con letrero (fondo transparente)
function drawNeon(g, x, y, w, h) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.clearRect(x, y, w, h);
  g.translate(x + w / 2, y + h * 0.42);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const s = w * 0.34;
  const tube = (col, lw) => {
    g.strokeStyle = col; g.lineWidth = lw;
    g.beginPath(); g.ellipse(0, 0, s * 0.55, s * 0.36, 0, 0, Math.PI * 2); g.stroke();
    for (const sx of [-1, 1]) {
      g.beginPath(); g.moveTo(sx * s * 0.4, -s * 0.2); g.lineTo(sx * s * 0.7, -s * 0.55); g.stroke();
      g.beginPath(); g.arc(sx * s * 0.78, -s * 0.7, s * 0.2, sx > 0 ? Math.PI * 0.6 : -Math.PI * 0.4, sx > 0 ? Math.PI * 2.2 : Math.PI * 1.2); g.stroke();
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(sx * s * 0.5, s * 0.05 + k * s * 0.13); g.lineTo(sx * s * 0.85, s * 0.25 + k * s * 0.18); g.stroke(); }
      g.beginPath(); g.moveTo(sx * s * 0.15, -s * 0.33); g.lineTo(sx * s * 0.17, -s * 0.5); g.stroke();
    }
  };
  tube('rgba(255,60,90,0.35)', 16); tube('#ff3d6e', 7); tube('#ffd0dc', 2.5);
  g.font = `bold ${Math.round(h * 0.15)}px ${FONTS.block}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 9; g.strokeStyle = 'rgba(70,220,255,0.35)'; g.strokeText('CANGREJOS', 0, h * 0.42);
  g.lineWidth = 3; g.strokeStyle = '#5ee7ff'; g.strokeText('CANGREJOS', 0, h * 0.42);
  g.fillStyle = '#d9fbff'; g.fillText('CANGREJOS', 0, h * 0.42);
  g.restore();
}
let ATLAS = null;
export function cangrejalAtlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas');
  c.width = A; c.height = A;
  const g = c.getContext('2d');
  g.clearRect(0, 0, A, A);
  const rnd = rng(0.6161);
  SIGNS.forEach((s, i) => drawSign(g, (i % 2) * SW, Math.floor(i / 2) * SH, SW, SH, s, rnd));
  drawTotem(g, 0, 768, 512, 256, rnd);
  drawMenu(g, 512, 768, 256, 256, rnd);
  drawNeon(g, 768, 768, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  ATLAS = t;
  return t;
}
const cell = (x, y, w, h, p = 2) => [(x + p) / A, (x + w - p) / A, 1 - (y + h - p) / A, 1 - (y + p) / A];
const signUV = (i) => cell((i % 2) * SW, Math.floor(i / 2) * SH, SW, SH);
const TOTEM_UV = cell(0, 768, 512, 256), MENU_UV = cell(512, 768, 256, 256), NEON_UV = cell(768, 768, 256, 256);

// ---------------- materiales (uno de cada uno para todo el bulevar) ----------------
const GLOW = { value: 0 }, GLOW_P = { value: 0 };
function glowing(m, key, u = GLOW) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uGlow = u;
    sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * uGlow;');
  };
  m.customProgramCacheKey = () => key;
  return m;
}
// la gente: los mismos colores por instancia que los vendedores de barrio.js, y algo de luz de noche
function peopleMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aTint;\nattribute vec3 aShirt;\nattribute vec3 aSkin;\nattribute vec3 aUmb;\n' + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  if (aTint > 0.5) vColor.rgb *= aTint > 2.5 ? aUmb : (aTint > 1.5 ? aSkin : aShirt);`);
  };
  return glowing(m, 'gye-cangrejal-gente-1', GLOW_P);
}
let MATS = null;
export function cangrejalMats() {
  if (MATS) return MATS;
  const atlas = cangrejalAtlas();
  // la utilería bajo las cubiertas se ve iluminada de noche (por los foquitos y los tubos): brilla con su propio color
  const deco = footScaled(glowing(new THREE.MeshLambertMaterial({ vertexColors: true }), 'gye-cangrejal-deco-1'), 'pies-1');
  const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  const signLit = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0, alphaTest: 0.3, side: THREE.DoubleSide });
  const sign = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas, side: THREE.DoubleSide });
  // foquitos, tubos y brasas: su propio color, más fuerte de noche
  const bulb = new THREE.MeshBasicMaterial({ vertexColors: true });
  // charcos de luz de colores en el piso
  const pool = new THREE.MeshBasicMaterial({
    map: poolMat.map, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  });
  const wire = new THREE.LineBasicMaterial({ color: '#1b1b1b' });
  // humo de las parrillas y vapor de las ollas: puntos que suben, se abren y se desvanecen
  const smoke = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 800 }, uLight: { value: 1 } },
    vertexShader: `
      attribute float aSeed; attribute float aKind;
      uniform float uTime; uniform float uScale;
      varying float vA; varying float vK;
      void main() {
        float sp = mix(0.2, 0.32, aKind);
        float t = fract(uTime * sp + aSeed);
        vec3 p = position;
        p.y += t * mix(3.4, 2.2, aKind);
        p.x += sin(aSeed * 40.0 + uTime * 0.7) * 0.45 * t + t * 0.5;
        p.z += cos(aSeed * 23.0 + uTime * 0.5) * 0.45 * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.5 + t * mix(2.6, 1.6, aKind)) * uScale / max(1.0, -mv.z);
        vA = (1.0 - t) * smoothstep(0.0, 0.15, t);
        vK = aKind;
      }`,
    fragmentShader: `
      uniform float uLight;
      varying float vA; varying float vK;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = vA * (1.0 - d * 2.0) * mix(0.42, 0.3, vK);
        vec3 col = mix(vec3(0.58, 0.57, 0.56), vec3(0.95), vK) * uLight;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false,
  });
  MATS = { deco, ground, signLit, sign, bulb, pool, wire, smoke, people: peopleMaterial() };
  return MATS;
}

// ---------------- armado de un tramo (sin escena: también lo usa la prueba en Node) ----------------
const _c = new THREE.Color();
const _wc = new THREE.Color('#ffffff');
const SILLA = 0.42 * 1.45 + 0.025; // el alto de la silla sobre el piso
const P = 1.45; // muebles a la escala de la gente (que se dibuja más grande para leerse desde arriba);
// en la vista baja la mesa y sus sillas se encogen con la gente alrededor del centro de la mesa (gente.js)
const ACCENT = ['#1d6fb8', '#0f8b8d', '#d7263d', '#f29e4c', '#2a9d8f', '#5e548e', '#e76f51'];
const PLASTIC = ['#f1f1ee', '#f1f1ee', '#c8102e', '#1f6fb2', '#2b9348', '#f2c230'];
const CLOTH = ['#ffffff', '#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#ffd166'];
const FOCO = ['#ff3b3b', '#ffd23f', '#3bceac', '#4d96ff', '#ff5ec4', '#fff3b0', '#9b5de5'];
const NEON = ['#ff2e88', '#2ee6ff', '#7cff4f', '#ffb000', '#b04dff', '#ff4040'];

// cara (triángulo o cuadrilátero) con normal propia, mirando hacia "out"
function face(b, pts, col, out) {
  const [p, q, r] = pts;
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const c = col.isColor ? col : _c.set(col);
  const ids = pts.map((v) => b.vert(v[0], v[1], v[2], nx, ny, nz, c));
  for (let i = 1; i < ids.length - 1; i++) { if (flip) b.tri(ids[0], ids[i + 1], ids[i]); else b.tri(ids[0], ids[i], ids[i + 1]); }
}
// cuadro con textura: centro, normal (nx, nz) hacia quien mira, ancho W y alto H
function decal(b, x, y, z, nx, nz, W, H, uv, flipU = false) {
  const rx = nz, rz = -nx;
  let [u0, u1, v0, v1] = uv;
  if (flipU) [u0, u1] = [u1, u0];
  const i = b.count;
  b.vert(x - rx * W / 2, y - H / 2, z - rz * W / 2, nx, 0, nz, _wc, u0, v0);
  b.vert(x + rx * W / 2, y - H / 2, z + rz * W / 2, nx, 0, nz, _wc, u1, v0);
  b.vert(x + rx * W / 2, y + H / 2, z + rz * W / 2, nx, 0, nz, _wc, u1, v1);
  b.vert(x - rx * W / 2, y + H / 2, z - rz * W / 2, nx, 0, nz, _wc, u0, v1);
  b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
// cuadro plano en el piso con textura de charco de luz
function pool(b, x, y, z, r, col) {
  const c = _c.set(col), i = b.count;
  b.vert(x - r, y, z - r, 0, 1, 0, c, 0, 0); b.vert(x + r, y, z - r, 0, 1, 0, c, 1, 0);
  b.vert(x + r, y, z + r, 0, 1, 0, c, 1, 1); b.vert(x - r, y, z + r, 0, 1, 0, c, 0, 1);
  b.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
}

// facha de cada metro del tramo: a cuántos metros del eje empieza el edificio y cuál es
function facades(d, za, zb) {
  const bs = [];
  for (const b of d.buildings || []) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < b.p.length; k += 2) { x0 = Math.min(x0, b.p[k]); x1 = Math.max(x1, b.p[k]); z0 = Math.min(z0, b.p[k + 1]); z1 = Math.max(z1, b.p[k + 1]); }
    if (z1 < za - 1 || z0 > zb + 1 || x1 < -1856 || x0 > -1800) continue;
    bs.push(b);
  }
  const out = [];
  for (let z = Math.floor(za) + 0.5; z < zb; z += 1) {
    const f = frame(z, {});
    let best = Infinity, bb = null;
    for (const b of bs) {
      const p = b.p;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const z1 = p[i + 1], z2 = p[j + 1];
        if (z1 > z === z2 > z) continue;
        const xi = p[i] + ((z - z1) * (p[j] - p[i])) / (z2 - z1);
        const s = xi - f.x;
        if (s > 0 && s < 40 && s < best) { best = s; bb = b; }
      }
    }
    const cap = CAPS.find(([a, c]) => z > a && z < c);
    if (cap && best > cap[2]) out.push({ z, sf: cap[2], b: null, open: true });
    else out.push({ z, sf: best, b: bb, open: best > 15.5 });
  }
  return out;
}

// los locales del tramo: tramos de facha seguidos, de 7 a 11 m
function locales(samples) {
  const groups = [];
  let cur = null;
  for (const sm of samples) {
    const ok = !inGap(sm.z, 0.6) && sm.sf >= 7.9 && !(sm.b && NAMED.test(sm.b.n || ''));
    if (!ok) { cur = null; continue; }
    const open = sm.open;
    if (cur && cur.open === open && cur.b === sm.b && (open || Math.abs(sm.sf - cur.last) < 1.6)) {
      cur.z1 = sm.z + 0.5; cur.last = sm.sf; cur.sf = Math.min(cur.sf, sm.sf); cur.h = sm.b ? Math.min(cur.h, sm.b.h) : cur.h;
    } else {
      cur = { z0: sm.z - 0.5, z1: sm.z + 0.5, sf: sm.sf, last: sm.sf, b: sm.b, open, h: sm.b ? sm.b.h : 0 };
      groups.push(cur);
    }
  }
  const out = [];
  for (const g of groups) {
    let z = g.z0;
    while (g.z1 - z >= 5.5) {
      let L = 7 + Math.floor(hash(z, 3, 811) * 5);
      if (g.z1 - z - L < 5.5) L = g.z1 - z; // el resto se queda con el último
      if (L > 13) L = Math.min(L, 11);
      out.push({ z0: z, z1: z + L, sf: g.sf, open: g.open, h: g.h, b: g.b });
      z += L;
    }
  }
  return out;
}

// una mesa de plástico con su mantel y lo que hay encima; devuelve los asientos
function table(env, x, z, ry, plastic, full, food, seats4) {
  const { deco, q } = env;
  const y0 = env.G(x, z) + 0.19;
  const c = Math.cos(ry), s = Math.sin(ry);
  const L = (ax, az) => [x + ax * c + az * s, z - ax * s + az * c]; // local → mundo (x hacia la calle)
  const T = 0.85 * P, h = 0.75 * P;
  deco.foot = [x, y0, z];
  deco.addGeometry(PRIM.box, M(x, y0 + h - 0.03, z, T, 0.05, T, ry), plastic);
  for (const [a, bz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = L(a * T * 0.42, bz * T * 0.42); deco.addGeometry(PRIM.box, M(lx, y0 + h / 2, lz, 0.06, h, 0.06, ry), plastic); }
  deco.addGeometry(PRIM.box, M(x, y0 + h + 0.005, z, T * 0.96, 0.02, T * 0.96, ry), CLOTH[Math.floor(hash(x, z, 821) * CLOTH.length)]);
  if (food) {
    // bandeja de cangrejos, dos botellas, mazos de madera
    deco.addGeometry(PRIM.cyl8, M(x, y0 + h + 0.04, z, 0.62, 0.04, 0.62, ry), '#f8f9fa');
    const n = q >= 1 ? 5 : 3;
    for (let k = 0; k < n; k++) {
      const a = k * 2.4 + hash(x, z, 822) * 6, r = k ? 0.17 : 0;
      deco.addGeometry(PRIM.box, M(x + Math.cos(a) * r, y0 + h + 0.1 + (k ? 0 : 0.05), z + Math.sin(a) * r, 0.2, 0.08, 0.15, a), k % 2 ? '#d9480f' : '#e8590c');
    }
    if (q >= 1) {
      for (const k of [0, 1]) {
        const [bx, bz] = L(-0.3 + k * 0.62, 0.36 - k * 0.7);
        deco.addGeometry(PRIM.cyl6, M(bx, y0 + h + 0.22, bz, 0.09, 0.4, 0.09), hash(x, z, 823 + k) < 0.5 ? '#1b5e20' : '#7f4f24');
      }
      const [mx, mz] = L(0.38, 0.1);
      deco.addGeometry(PRIM.box, M(mx, y0 + h + 0.04, mz, 0.36, 0.04, 0.05, ry + 0.4), '#a0703c');
    }
  }
  // sillas de plástico: dos a lo largo del bulevar, y otras dos si hay espacio
  const out = [];
  const spots = seats4 ? [[0, 1], [0, -1], [1, 0], [-1, 0]] : [[0, 1], [0, -1]];
  for (const [ax, az] of spots) {
    const d = 0.98;
    const [cx, cz] = L(ax * d, az * d);
    // la silla mira a la mesa
    const fx = x - cx, fz = z - cz, fr = Math.atan2(-fz, fx);
    const co = Math.cos(fr), si = Math.sin(fr);
    const sh = 0.42 * P;
    deco.addGeometry(PRIM.box, M(cx, y0 + sh, cz, 0.44 * P, 0.05, 0.44 * P, fr), plastic);
    deco.addGeometry(PRIM.box, M(cx - co * 0.3, y0 + sh + 0.33, cz + si * 0.3, 0.05, 0.62, 0.44 * P, fr, 0, -0.12), plastic);
    for (const sd of [-1, 1]) deco.addGeometry(PRIM.box, M(cx + si * sd * 0.28, y0 + sh / 2, cz + co * sd * 0.28, 0.5 * P, sh, 0.04, fr), plastic);
    if (full) out.push({ x: cx, y: y0, z: cz, ry: fr, tx: x, tz: z });
  }
  deco.foot = null;
  return out;
}

// cangrejo gigante de fibra de vidrio sobre la cubierta
function mascota(deco, x, y, z, ry, k = 1) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const L = (a, b) => [x + (a * c + b * s) * k, z + (-a * s + b * c) * k];
  deco.addGeometry(PRIM.sphere, M(x, y + 0.45 * k, z, 1.5 * k, 0.6 * k, 1.1 * k, ry), '#e4572e');
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const [lx, lz] = L(-0.3 + i * 0.3, sd * 0.75);
      deco.addGeometry(PRIM.box, M(lx, y + 0.25 * k, lz, 0.1 * k, 0.1 * k, 0.6 * k, ry, 0, sd * 0.5), '#d64521');
    }
    const [ax, az] = L(0.75, sd * 0.45); deco.addGeometry(PRIM.box, M(ax, y + 0.6 * k, az, 0.5 * k, 0.12 * k, 0.12 * k, ry + sd * 0.5, 0, 0.5), '#d64521');
    const [px, pz] = L(1.05, sd * 0.6); deco.addGeometry(PRIM.sphere, M(px, y + 0.85 * k, pz, 0.5 * k, 0.32 * k, 0.32 * k, ry + sd * 0.4), '#e4572e');
    const [ex, ez] = L(0.55, sd * 0.18); deco.addGeometry(PRIM.box, M(ex, y + 0.85 * k, ez, 0.06 * k, 0.3 * k, 0.06 * k, ry), '#d64521');
    deco.addGeometry(PRIM.box, M(ex, y + 1.02 * k, ez, 0.13 * k, 0.13 * k, 0.13 * k, ry), '#ffffff');
  }
}

// la cubierta ondulada de un local: de "front" (lado de la calle) a "back" (pared o fondo), entre z0 y z1
function canopy(env, z0, z1, front, back, H, accent, posts2) {
  const { deco, bulbs, lines, G } = env;
  const N = Math.max(2, Math.ceil((z1 - z0) / 0.5));
  const ph = hash(z0, 1, 831) * 6;
  const Y = (z, s) => H + 0.2 * Math.sin(((z - z0) / 2.7) * Math.PI * 2 + ph) + 0.35 * (s - front) / Math.max(0.5, back - front);
  const top = '#eef2f4', under = '#cfd8dc', led = NEON[Math.floor(hash(z0, 2, 832) * NEON.length)];
  for (let i = 0; i < N; i++) {
    const za = z0 + ((z1 - z0) * i) / N, zb = z0 + ((z1 - z0) * (i + 1)) / N;
    const [ax, aZ] = at(za, front), [bx, bZ] = at(zb, front), [cx, cZ] = at(zb, back), [dx, dZ] = at(za, back);
    const ga = G(ax, aZ), gb = G(bx, bZ), gc = G(cx, cZ), gd = G(dx, dZ);
    const pa = [ax, ga + Y(za, front), aZ], pb = [bx, gb + Y(zb, front), bZ], pc = [cx, gc + Y(zb, back), cZ], pd = [dx, gd + Y(za, back), dZ];
    face(deco, [pa, pb, pc, pd], top, [0, 1, 0]);
    face(deco, [pa, pb, pc, pd], under, [0, -1, 0]);
    // borde de color al frente (de los dos lados)
    const qa = [pa[0], pa[1] - 0.24, pa[2]], qb = [pb[0], pb[1] - 0.24, pb[2]];
    const f = frame(za, {});
    face(deco, [qa, qb, pb, pa], accent, [-f.nx, 0, -f.nz]);
    face(deco, [qa, qb, pb, pa], accent, [f.nx, 0, f.nz]);
    // manguera de luz de color por el borde de la cubierta
    const lx = qb[0] - qa[0], lz = qb[2] - qa[2];
    bulbs.addGeometry(PRIM.box, M((qa[0] + qb[0]) / 2 - f.nx * 0.04, (qa[1] + qb[1]) / 2, (qa[2] + qb[2]) / 2 - f.nz * 0.04, 0.06, 0.06, Math.hypot(lx, lz) + 0.03, Math.atan2(-f.nz, f.nx)), led);
  }
  // columnas
  const nPost = Math.max(2, Math.round((z1 - z0) / 3.6) + 1);
  for (let k = 0; k < nPost; k++) {
    const z = z0 + 0.15 + ((z1 - z0 - 0.3) * k) / (nPost - 1);
    for (const s of posts2 ? [front + 0.12, back - 0.12] : [front + 0.12]) {
      const [x, zz] = at(z, s), g = G(x, zz), h = Y(z, s) - 0.05;
      deco.addGeometry(PRIM.cyl6, M(x, g + h / 2, zz, 0.1, h, 0.1), '#8d99a1');
    }
  }
  // tubos fluorescentes debajo
  for (let z = z0 + 1.6; z < z1 - 1; z += 3.2) {
    const s = (front + back) / 2, [x, zz] = at(z, s), f = frame(z, {});
    bulbs.addGeometry(PRIM.box, M(x, G(x, zz) + Y(z, s) - 0.08, zz, 0.06, 0.05, 1.1, Math.atan2(-f.nz, f.nx)), '#f3f8ff');
  }
  // cordón de foquitos de colores por el borde, colgando un poco entre columnas
  const step = env.q >= 1 ? 0.5 : 0.8;
  let prev = null, k = 0;
  for (let z = z0 + 0.2; z <= z1 - 0.2; z += step, k++) {
    const u = ((z - z0) % 3.6) / 3.6, sag = Math.sin(u * Math.PI) * 0.22;
    const [x, zz] = at(z, front - 0.05), y = G(x, zz) + Y(z, front) - 0.3 - sag;
    bulbs.addGeometry(PRIM.box, M(x, y - 0.07, zz, 0.15, 0.17, 0.15), FOCO[(k + Math.floor(ph * 3)) % FOCO.length]);
    if (prev) lines.push(prev[0], prev[1], prev[2], x, y, zz);
    prev = [x, y, zz];
  }
  return Y;
}

// cocina del local: olla de cangrejos al vapor con su tanque de gas, o parrilla de medio tanque con brasas
function cocina(env, z, s, ry, kind) {
  const { deco, bulbs, smoke, G } = env;
  const [x, zz] = at(z, s), y = G(x, zz) + 0.19;
  if (kind === 'olla') {
    deco.addGeometry(PRIM.box, M(x, y + 0.45, zz, 0.7, 0.9, 1.3, ry), '#aeb6bd');
    deco.addGeometry(PRIM.cyl8, M(x, y + 0.98, zz - 0.25, 0.42, 0.16, 0.42), '#222222');
    deco.addGeometry(PRIM.cyl12, M(x, y + 1.32, zz - 0.25, 0.66, 0.55, 0.66), '#c9d0d6');
    deco.addGeometry(PRIM.cyl12, M(x, y + 1.61, zz - 0.25, 0.7, 0.04, 0.7), '#8f979e');
    deco.addGeometry(PRIM.box, M(x, y + 1.0, zz + 0.32, 0.5, 0.12, 0.5, ry), '#d9480f'); // cangrejos cocinados
    const [gx, gz] = at(z + 0.95, s + 0.1);
    deco.addGeometry(PRIM.cyl8, M(gx, y + 0.4, gz, 0.32, 0.8, 0.32), '#f2c230'); // tanque de gas
    deco.addGeometry(PRIM.cyl8, M(gx, y + 0.84, gz, 0.12, 0.1, 0.12), '#555555');
    smoke.push(x, y + 1.7, zz - 0.25, 1);
  } else {
    deco.addGeometry(PRIM.box, M(x, y + 0.42, zz, 0.08, 0.84, 1.1, ry), '#2b2b2b');
    deco.addGeometry(PRIM.cyl12, M(x, y + 0.86, zz, 0.62, 1.35, 0.62, ry, Math.PI / 2), '#1e1e1e');
    deco.addGeometry(PRIM.box, M(x, y + 1.05, zz, 0.66, 0.03, 1.36, ry), '#6c757d'); // rejilla
    bulbs.addGeometry(PRIM.box, M(x, y + 1.0, zz, 0.5, 0.05, 1.2, ry), '#ff5a14'); // brasas
    for (let k = -1; k <= 1; k++) deco.addGeometry(PRIM.box, M(x, y + 1.1, zz + k * 0.36, 0.22, 0.07, 0.16, ry), '#c2410c');
    smoke.push(x, y + 1.2, zz, 0);
    smoke.push(x, y + 1.2, zz + 0.4, 0);
  }
}

// arma la parte del bulevar que cae en el chunk
export function buildStrip(d, box, env0 = {}) {
  const za = Math.max(box.z0, ZA), zb = Math.min(box.z1, ZB);
  if (za >= zb || box.x1 < -1860 || box.x0 > -1806) return null;
  const q = env0.q ?? 1;
  const G = env0.hfn ? (x, z) => env0.hfn(x, z) || 0 : () => 0;
  const env = { q, G, deco: new Builder().trackFeet(), ground: new Builder(), signs: new Builder(), signsLit: new Builder(), bulbs: new Builder(), pools: new Builder(), lines: [], smoke: [] };
  const { deco, ground, signs, signsLit, bulbs, pools } = env;
  const seats = [], cooks = [], trips = [];
  const stats = { locales: 0, terrazas: 0, mesas: 0, asientos: 0, motos: 0, puestos: 0 };
  const samples = facades(d, za, zb);

  // adoquines desde el borde de la calzada hasta la facha (en los locales abiertos, hasta 22 m)
  const TILE = ['#b0603f', '#a2563a', '#bb6a46', '#9a5236'];
  for (const sm of samples) {
    if (inGap(sm.z)) continue;
    const s1 = Math.min(sm.sf, 22) - 0.02;
    if (s1 <= CURB + 0.3) continue;
    for (let s = CURB, j = 0; s < s1 - 0.01; s += 0.9, j++) {
      const sb = Math.min(s1, s + 0.9);
      for (let h = 0; h < 2; h++) {
        const z0 = sm.z - 0.5 + h * 0.5, z1 = z0 + 0.5;
        const col = s < CURB + 0.3 ? '#9ea3a6' : TILE[Math.floor(hash(sm.z + h * 0.5, s, 841) * TILE.length)];
        const [ax, aZ] = at(z0, s), [bx, bZ] = at(z1, s), [cx, cZ] = at(z1, sb), [dx, dZ] = at(z0, sb);
        face(ground, [[ax, G(ax, aZ) + 0.19, aZ], [bx, G(bx, bZ) + 0.19, bZ], [cx, G(cx, cZ) + 0.19, cZ], [dx, G(dx, dZ) + 0.19, dZ]], col, [0, 1, 0]);
      }
    }
    // bordillo pintado
    const [kx, kz] = at(sm.z, CURB + 0.07), f = frame(sm.z, {});
    ground.addGeometry(PRIM.box, M(kx, G(kx, kz) + 0.13, kz, 0.16, 0.14, 1.0, Math.atan2(-f.nz, f.nx)), Math.floor(sm.z / 2) % 2 ? '#f1f3f4' : '#f2c230');
  }

  // ciclovía verde y línea del parqueo, sobre la calzada
  for (let z = Math.ceil(za); z < zb; z += 2) {
    const z1 = Math.min(zb, z + 2), f = frame(z, {});
    const rd = (s0, s1, col, y = 0.135) => {
      const [ax, aZ] = at(z, s0), [bx, bZ] = at(z1, s0), [cx, cZ] = at(z1, s1), [dx, dZ] = at(z, s1);
      face(ground, [[ax, G(ax, aZ) + y, aZ], [bx, G(bx, bZ) + y, bZ], [cx, G(cx, cZ) + y, cZ], [dx, G(dx, dZ) + y, dZ]], col, [0, 1, 0]);
    };
    rd(1.9, 3.1, '#2f8f5b');
    rd(1.82, 1.92, '#f4f4f4', 0.137); rd(3.08, 3.18, '#f4f4f4', 0.137);
    if (!inGap(z + 1, 1)) rd(3.28, 3.4, '#f4f4f4', 0.137);
    // bicicleta pintada cada 30 m
    if (Math.floor(z) % 30 === 0) {
      const [bx, bz] = at(z + 1, 2.5), y = G(bx, bz) + 0.139, ry = Math.atan2(-f.nz, f.nx);
      for (const o of [-0.45, 0.45]) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ground.addGeometry(PRIM.box, M(bx + Math.sin(a) * 0.28, y, bz + o + Math.cos(a) * 0.28, 0.06, 0.01, 0.23, ry + a), '#f4f4f4');
      }
      ground.addGeometry(PRIM.box, M(bx - 0.12, y, bz, 0.06, 0.01, 0.9, ry), '#f4f4f4');
      ground.addGeometry(PRIM.box, M(bx - 0.3, y, bz + 0.15, 0.4, 0.01, 0.06, ry - 0.6), '#f4f4f4');
    }
  }
  // puestos de parqueo: rayas y motos
  for (const st of STALLS) {
    if (st.zc < za || st.zc >= zb) continue;
    stats.puestos++;
    for (const zz of [st.z0, st.z1]) {
      const [x0, z0] = at(zz, 3.34), [x1, z1] = at(zz, CURB - 0.05), f = frame(zz, {});
      const y = G(x0, z0) + 0.137;
      ground.addGeometry(PRIM.box, M((x0 + x1) / 2, y, (z0 + z1) / 2, CURB - 3.4, 0.01, 0.12, Math.atan2(-f.nz, f.nx)), '#f4f4f4');
    }
    if (st.moto) {
      const n = 3 + Math.floor(hash(st.zc, 1, 851) * 2);
      for (let k = 0; k < n; k++) {
        const z = st.z0 + 0.9 + k * ((STALL - 1.8) / Math.max(1, n - 1));
        const [x, zz] = at(z, 4.9), f = frame(z, {});
        // una moto de verdad (propcars.js): se toma con E y se maneja (adelante = -ry, como en el decorado)
        parkSlot(x, zz, -(Math.atan2(f.nz, -f.nx) + (hash(z, k, 852) - 0.5) * 0.25), { owner: ground, type: 'moto' });
        stats.motos++;
      }
    }
  }
  // maceteros con plantas junto al bordillo
  for (let z = Math.ceil((za - ZA) / 11.6) * 11.6 + ZA + 2.9; z < zb; z += 11.6) {
    if (inGap(z, 1.5)) continue;
    const sm = samples[Math.min(samples.length - 1, Math.max(0, Math.floor(z - za)))];
    if (!sm || sm.sf < 7.6) continue;
    const [x, zz] = at(z, 6.55), y = G(x, zz) + 0.19, f = frame(z, {}), ry = Math.atan2(-f.nz, f.nx);
    ground.addGeometry(PRIM.box, M(x, y + 0.3, zz, 0.55, 0.6, 1.2, ry), '#c9c3b6');
    ground.addGeometry(PRIM.ico, M(x, y + 0.75, zz - 0.25, 0.6, 0.55, 0.6), '#3a7d44');
    ground.addGeometry(PRIM.ico, M(x, y + 0.78, zz + 0.25, 0.62, 0.6, 0.6), '#2d6a4f');
    if (q >= 1) for (let k = 0; k < 4; k++) ground.addGeometry(PRIM.box, M(x + (hash(z, k, 861) - 0.5) * 0.4, y + 0.98, zz + (hash(z, k, 862) - 0.5) * 0.9, 0.08, 0.08, 0.08), ['#ff5d8f', '#ffd166', '#f8f9fa', '#c77dff'][k]);
  }
  // letrero del bulevar en los dos extremos
  for (const z of [ZA + 6, ZB - 2.5]) {
    if (z < za || z >= zb) continue;
    const f = frame(z, {}), s = 7.7;
    for (const o of [-1.15, 1.15]) { const [px, pz] = at(z, s + o), g = G(px, pz); deco.addGeometry(PRIM.cyl8, M(px, g + 1.9, pz, 0.14, 3.8, 0.14), '#5c6770'); }
    const [x, zz] = at(z, s), g = G(x, zz);
    deco.addGeometry(PRIM.box, M(x, g + 3.0, zz, 2.6, 1.42, 0.1, Math.atan2(-f.nz, f.nx)), '#0b3c5d');
    for (const sd of [1, -1]) decal(signsLit, x + f.tx * sd * 0.06, g + 3.0, zz + f.tz * sd * 0.06, f.tx * sd, f.tz * sd, 2.5, 1.25, TOTEM_UV);
  }

  // los cangrejales
  const list = locales(samples);
  for (const lo of list) {
    const L = lo.z1 - lo.z0, zm = (lo.z0 + lo.z1) / 2, f = frame(zm, {});
    const ry = Math.atan2(-f.nz, f.nx); // eje local x hacia el este (hacia el local)
    const accent = ACCENT[Math.floor(hash(lo.z0, 2, 871) * ACCENT.length)];
    const plastic = PLASTIC[Math.floor(hash(lo.z0, 3, 872) * PLASTIC.length)];
    const open = lo.open;
    const back = open ? Math.min(lo.sf - 1.2, 15) : lo.sf - 0.03;
    const front = open ? 6.75 : Math.max(6.4, back - 3.3);
    const H = 3.0 + hash(lo.z0, 4, 873) * 0.3;
    const z0 = lo.z0 + 0.15, z1 = lo.z1 - 0.15;
    const Y = canopy(env, z0, z1, front, back, H, accent, open);
    open ? stats.terrazas++ : stats.locales++;
    // rótulo encima del borde de la cubierta
    const si = ((Math.floor((lo.z0 - ZA) / 8) % N_SIGNS) + N_SIGNS) % N_SIGNS;
    const W = Math.min(L - 0.8, 4.4), Hs = W / 4;
    {
      const [x, zz] = at(zm, front + 0.05), g = G(x, zz), y = g + Y(zm, front) + 0.05 + Hs / 2;
      deco.addGeometry(PRIM.box, M(x + f.nx * 0.07, y, zz + f.nz * 0.07, 0.1, Hs + 0.12, W + 0.12, ry), '#2b2d42');
      for (const sd of [-0.42, 0.42]) { const [px, pz] = at(zm + sd * W, front + 0.12); deco.addGeometry(PRIM.box, M(px, y - Hs / 2 - 0.1, pz, 0.06, 0.3, 0.06), '#2b2d42'); }
      decal(hash(lo.z0, 5, 874) < 0.72 ? signsLit : signs, x - f.nx * 0.005, y, zz - f.nz * 0.005, -f.nx, -f.nz, W, Hs, signUV(si));
    }
    // neón de cangrejo en la pared, arriba de la cubierta
    if (!open && lo.h > H + 2.6 && hash(lo.z0, 6, 875) < 0.5) {
      const zn = zm + (hash(lo.z0, 7, 876) - 0.5) * (L - 2.2), [x, zz] = at(zn, back - 0.04);
      decal(signsLit, x, G(x, zz) + H + 1.45, zz, -f.nx, -f.nz, 1.5, 1.5, NEON_UV);
    }
    // cangrejo gigante sobre algunas cubiertas
    if (hash(lo.z0, 8, 877) < 0.22) {
      const zc = zm + (hash(lo.z0, 9, 878) < 0.5 ? -1 : 1) * Math.min(1.4, L / 4), sc = front + 0.9;
      const [x, zz] = at(zc, sc);
      mascota(deco, x, G(x, zz) + Y(zc, sc) + 0.12, zz, ry + Math.PI, 1.0);
    }
    // cocina en un extremo; las mesas en el resto
    const kEnd = hash(lo.z0, 10, 879) < 0.5 ? -1 : 1;
    const kind = open || hash(lo.z0, 11, 880) < 0.45 ? 'parrilla' : 'olla';
    const kz = kEnd < 0 ? z0 + 0.9 : z1 - 0.9;
    const ks = kind === 'parrilla' && open ? front + 1.2 : back - 0.6;
    cocina(env, kz, ks, ry, kind);
    { const [cx, cz] = at(kz + (kEnd < 0 ? 0.9 : -0.9), ks + (ks > back - 1 ? -0.4 : 0.6)); cooks.push({ x: cx, z: cz, ry: Math.atan2(-((at(kz, ks)[1]) - cz), at(kz, ks)[0] - cx), cook: true }); }
    // parlante y pizarra
    if (hash(lo.z0, 12, 881) < 0.45) {
      const [x, zz] = at(kz - kEnd * 0.2, back - 0.35);
      deco.addGeometry(PRIM.box, M(x, G(x, zz) + 0.19 + 0.55, zz, 0.5, 1.1, 0.6, ry), '#141414');
      deco.addGeometry(PRIM.cyl12, M(x - f.nx * 0.26, G(x, zz) + 0.19 + 0.7, zz - f.nz * 0.26, 0.38, 0.02, 0.38, ry, 0, Math.PI / 2), '#3a3a3a');
    }
    if (hash(lo.z0, 13, 882) < 0.6) {
      const [x, zz] = at(kz, front - 0.05 > 6.6 ? front - 0.05 : 6.75), y = G(x, zz) + 0.19;
      for (const sd of [-1, 1]) deco.addGeometry(PRIM.box, M(x + f.nx * sd * 0.18, y + 0.55, zz + f.nz * sd * 0.18, 0.05, 1.15, 0.8, ry, 0, sd * 0.28), '#7a4f2a');
      decal(signs, x - f.nx * 0.24, y + 0.62, zz - f.nz * 0.24, -f.nx, -f.nz, 0.66, 0.66, MENU_UV);
    }
    // mesas
    const tz0 = kEnd < 0 ? z0 + 2.2 : z0 + 0.4, tz1 = kEnd < 0 ? z1 - 0.4 : z1 - 2.2;
    const seats4 = back - 6.75 > 4.2;
    const pitchS = seats4 ? 3.2 : 2.0, pitchZ = 2.95;
    const nz = Math.max(1, Math.floor((tz1 - tz0) / pitchZ));
    const occ0 = hash(lo.z0, 14, 883);
    for (let s = back - (seats4 ? 1.7 : 0.85); s - 0.62 >= 6.7; s -= pitchS) {
      for (let k = 0; k < nz; k++) {
        const z = tz0 + ((tz1 - tz0) * (k + 0.5)) / nz;
        const [x, zz] = at(z, s);
        const food = hash(z, s, 884) < 0.55 + occ0 * 0.3;
        const ss = table(env, x, zz, ry, plastic, true, food, seats4);
        stats.mesas++;
        for (const st of ss) { st.k = hash(st.x, st.z, 885); st.shirt = SHIRTS[Math.floor(hash(st.x, st.z, 886) * SHIRTS.length)]; st.skin = SKINS[Math.floor(hash(st.x, st.z, 887) * SKINS.length)]; st.ph = hash(st.x, st.z, 888) * 6.28; seats.push(st); }
        // el mesero va de la cocina a esta mesa
        if (k === nz - 1 || hash(z, s, 889) < 0.3) {
          const [ax, az] = at(kz, Math.max(6.9, ks - 0.8)), [bx, bz] = at(z + (k % 2 ? -1 : 1) * 1.1, s - 0.75);
          trips.push({ ax, az, bx, bz, ph: hash(z, s, 890) * 6.28, sp: 0.35 + hash(z, s, 891) * 0.2 });
        }
      }
      if (!seats4 && s - pitchS - 0.62 < 6.7) break;
    }
    // charcos de luz de colores (de noche)
    {
      const [x, zz] = at(zm, (front + back) / 2), g = G(x, zz) + 0.215;
      pool(pools, x, g, zz, Math.max(3.2, L * 0.42), '#ffcf8a');
      const [x2, z2] = at(zm, front - 0.6);
      pool(pools, x2, g, z2, Math.max(2.6, L * 0.35), FOCO[Math.floor(hash(lo.z0, 15, 892) * FOCO.length)]);
    }
  }
  stats.asientos = seats.length;
  stats.humo = env.smoke.length / 4;
  return { ...env, seats, cooks, trips, stats };
}

// persona sentada (mirando hacia +x, la mesa), con los mismos colores por instancia que los vendedores
function seated(b, tint) {
  const S = 1.45;
  const Q = (x, y, z, sx, sy, sz, rz = 0) => M(x * S, y * S, z * S, sx * S, sy * S, sz * S, 0, 0, rz);
  const pants = '#2b2d42';
  for (const z of [-0.11, 0.11]) {
    tinted(b, tint, PRIM.box, Q(0.2, 0.46, z, 0.46, 0.15, 0.17), pants, 0);
    tinted(b, tint, PRIM.box, Q(0.42, 0.22, z, 0.14, 0.46, 0.15), pants, 0);
    tinted(b, tint, PRIM.box, Q(0.48, 0.03, z, 0.26, 0.07, 0.17), '#2a2a2a', 0);
  }
  tinted(b, tint, PRIM.box, Q(0, 0.5, 0, 0.3, 0.16, 0.44), pants, 0);
  tinted(b, tint, PRIM.box, Q(-0.02, 0.86, 0, 0.28, 0.6, 0.5), '#ffffff', 1);
  for (const z of [-0.3, 0.3]) {
    tinted(b, tint, PRIM.box, Q(0.08, 0.9, z, 0.32, 0.14, 0.13, -0.5), '#ffffff', 1);
    tinted(b, tint, PRIM.box, Q(0.3, 0.83, z * 0.8, 0.32, 0.11, 0.11), '#ffffff', 2);
  }
  tinted(b, tint, PRIM.box, Q(-0.01, 1.36, 0, 0.27, 0.3, 0.26), '#ffffff', 2);
  tinted(b, tint, PRIM.box, Q(-0.03, 1.52, 0, 0.3, 0.07, 0.28), '#1b1b1b', 0);
}
function instMesh(scene, build, cap, mat, shadow) {
  const b = new Builder(), tint = [];
  build(b, tint);
  const g = b.build();
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(Float32Array.from({ length: b.count }, (_, i) => tint[i] || 0), 1));
  for (const a of ['aShirt', 'aSkin', 'aUmb']) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(g, mat, cap);
  m.count = 0;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.userData.recibeFaros = true; // look.js
  m.castShadow = shadow;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// ---------------- cumbia que sale de los locales (sintetizada, sin grabaciones) ----------------
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [[57, 60, 64], [57, 60, 64], [50, 53, 57], [52, 56, 59]]; // la menor, la menor, re menor, mi
const MELODY = [[0, 2], [2, 4], [4, 7], [6, 4], [8, 2], [10, 4], [12, 0], [14, -1]]; // [paso, intervalo]
class Cumbia {
  constructor(sound) { this.sound = sound; this.step = 0; this.next = 0; this.out = null; }
  ensure() {
    const ctx = this.sound.ctx;
    if (!ctx || !this.sound.master) return false;
    if (this.out) return true;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 4000;
    this.out.connect(this.lp).connect(this.sound.amb || this.sound.master);
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    return true;
  }
  tone(t, f, dur, type, vol, attack = 0.005) {
    const ctx = this.sound.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
    return o;
  }
  hit(t, vol, freq, dur) {
    const ctx = this.sound.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t); s.stop(t + dur + 0.02);
  }
  play(step, t) {
    const bar = Math.floor(step / 16) % 4, p = step % 16, ch = CHORDS[bar];
    // güira: "cha-chi-chá" en corcheas con el contratiempo marcado
    if (p % 2 === 0 || p % 4 === 3) this.hit(t, p % 4 === 2 ? 0.2 : 0.09, 7000, p % 4 === 2 ? 0.09 : 0.04);
    // tambora: golpe grave en 2 y 4, quinto en el contratiempo
    if (p === 4 || p === 12) { const o = this.tone(t, 120, 0.25, 'sine', 0.5); o.frequency.exponentialRampToValueAtTime(62, t + 0.2); }
    if (p === 7 || p === 15) this.tone(t, 210, 0.12, 'sine', 0.22);
    // bajo: tónica y quinta
    if (p === 0 || p === 6) this.tone(t, midi(ch[0] - 24), 0.32, 'triangle', 0.45, 0.01);
    if (p === 8 || p === 14) this.tone(t, midi(ch[2] - 24), 0.28, 'triangle', 0.38, 0.01);
    // acordes cortos (como un acordeón) en los contratiempos
    if (p % 4 === 2) for (const n of ch) this.tone(t, midi(n), 0.14, 'square', 0.035, 0.008);
    // la melodía, cada dos compases
    if (bar % 2 === 1) for (const [ps, iv] of MELODY) if (ps === p && iv >= 0) { this.tone(t, midi(ch[0] + 12 + iv), 0.22, 'sawtooth', 0.045, 0.02); this.tone(t, midi(ch[0] + 12 + iv) * 1.006, 0.22, 'square', 0.025, 0.02); }
  }
  update(level, muffle) {
    if (!this.ensure()) return;
    const ctx = this.sound.ctx, now = ctx.currentTime;
    this.out.gain.setTargetAtTime(level, now, 0.4);
    this.lp.frequency.setTargetAtTime(muffle ? 700 : 4200, now, 0.3);
    if (level < 0.004) { this.next = 0; return; }
    const spb = 60 / 98 / 4;
    if (this.next < now) this.next = now + 0.06;
    let guard = 0;
    while (this.next < now + 0.22 && guard++ < 16) { this.play(this.step, this.next); this.step = (this.step + 1) % 64; this.next += spb; }
  }
}

// ---------------- el bulevar en el juego ----------------
export class Cangrejales {
  constructor(scene, world, traffic, landmarks, opts = {}) {
    this.scene = scene;
    this.world = world;
    this.traffic = traffic;
    this.Vehicle = opts.Vehicle;
    this.carType = opts.carType;
    this.lowSpec = !!opts.lowSpec;
    this.renderer = opts.renderer || null;
    this.parts = new Map(); // chunk -> { group, seats, cooks, trips }
    this.t = 0;
    this.selT = 0;
    this.carT = 0;
    this.cars = new Map(); // puesto -> vehículo
    this.used = new Set();
    this.walkers = [];
    this.mats = cangrejalMats();
    this.capSit = this.lowSpec ? 70 : 170;
    this.capWalk = this.lowSpec ? 24 : 52;
    const vm = this.mats.people;
    this.sit = instMesh(scene, seated, this.capSit, vm, false);
    this.walk = instMesh(scene, (b, t) => person(b, t), this.capWalk, vm, !this.lowSpec);
    // los de cerca son gente de la multitud con cuerpo 3D (crowd.js, peatones3d.js): comen, conversan, cocinan y llevan las bandejas.
    // Estos muñecos sencillos quedan para los de más lejos, donde ya no se distinguen
    this.vivos = new Map(); // asiento, cocinero, mesero o caminante -> su asa en la multitud
    this.cap3 = this.lowSpec ? [34, 14] : [110, 44]; this.R3 = this.lowSpec ? 55 : 95; this.cuadro = 0;
    this.music = opts.sound ? new Cumbia(opts.sound) : null;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._e = new THREE.Euler(); this._col = new THREE.Color();
    const skip0 = world.barrioSkip; // (otro lugar puede haber puesto ya los suyos)
    world.barrioSkip = (x, z) => inBulevar(x, z) || (skip0 ? skip0(x, z) : false);
    world.chunkHooks.push((d, group, box) => this.chunk(d, group, box));
    // en el mapa, en el aviso al llegar y con ?en=cangrejales
    const lm = landmarks;
    if (lm) {
      const [ix, iz] = at(-7560, 10);
      lm.info.push({ key: 'cangrejales', name: 'Bulevar de Los Sauces', desc: 'La zona de los cangrejales, en la Av. Isidro Ayora junto a Sauces 6: cangrejo criollo, mesas en la vereda y mucha vida de noche.', r: 270, x: ix, z: iz, short: 'Cangrejales', big: true });
      const [sx, sz] = at(-7597, 7.1);
      for (const k of ['cangrejales', 'bulevarsauces', 'bulevardelossauces', 'cangrejal']) lm.pos[k] = [sx - 25, sz - 25];
      const st = STALLS.reduce((a, s) => (Math.abs(s.zc + 7590) < Math.abs(a.zc + 7590) && !s.moto ? s : a), STALLS[0]);
      const [fx, fz] = at(-7640, 7.2);
      lm.exact = lm.exact || {};
      lm.exact.cangrejales = lm.exact.bulevarsauces = lm.exact.bulevardelossauces = lm.exact.cangrejal = { x: sx, z: sz, car: { x: st.x, z: st.z, h: this.heading(st.x, st.z) }, face: { x: fx, z: fz } };
      this.ownStall = st.k;
    }
  }

  // hacia dónde corre el tráfico en ese tramo (los carros se parquean en ese sentido)
  heading(x, z) {
    const e = nearestEdge(x, z, 10, (e) => e.drive && e.oneway);
    if (e) return Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x);
    const f = frame(z, {});
    return Math.atan2(f.tz, f.tx);
  }

  chunk(d, group, box) {
    const q = this.world.facadeQ ?? 1;
    const r = buildStrip(d, box, { hfn: box.hfn, q });
    if (!r) return;
    const add = (b, mat, opts = {}) => {
      if (b.empty) return null;
      const m = new THREE.Mesh(b.build(), mat);
      m.matrixAutoUpdate = false;
      m.receiveShadow = opts.recv ?? true;
      m.castShadow = !!opts.cast;
      if (opts.depth) m.customDepthMaterial = opts.depth;
      if (opts.order) m.renderOrder = opts.order;
      group.add(m);
      return m;
    };
    add(r.deco, this.mats.deco, { cast: !this.lowSpec && q >= 1, depth: footDepth() });
    add(r.ground, this.mats.ground);
    add(r.signs, this.mats.sign);
    add(r.signsLit, this.mats.signLit);
    add(r.bulbs, this.mats.bulb, { recv: false });
    add(r.pools, this.mats.pool, { recv: false, order: 2 });
    if (r.lines.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(r.lines, 3));
      g.computeBoundingSphere();
      const l = new THREE.LineSegments(g, this.mats.wire);
      l.matrixAutoUpdate = false;
      group.add(l);
    }
    if (r.smoke.length) {
      const per = this.lowSpec ? 7 : 12, n = r.smoke.length / 4;
      const pos = new Float32Array(n * per * 3), seed = new Float32Array(n * per), kind = new Float32Array(n * per);
      for (let i = 0; i < n; i++) for (let k = 0; k < per; k++) {
        const j = i * per + k;
        pos[j * 3] = r.smoke[i * 4] + (Math.random() - 0.5) * 0.3; pos[j * 3 + 1] = r.smoke[i * 4 + 1]; pos[j * 3 + 2] = r.smoke[i * 4 + 2] + (Math.random() - 0.5) * 0.3;
        seed[j] = k / per + Math.random() * 0.05; kind[j] = r.smoke[i * 4 + 3];
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
      g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
      g.computeBoundingSphere();
      g.boundingSphere.radius += 4;
      const pts = new THREE.Points(g, this.mats.smoke);
      pts.matrixAutoUpdate = false;
      pts.renderOrder = 3;
      group.add(pts);
    }
    if (box.key) this.parts.set(box.key, { group, seats: r.seats, cooks: r.cooks, trips: r.trips, stats: r.stats });
    this.selT = 0;
  }

  // carros parqueados: vehículos del tráfico de verdad (se pueden robar y chocar)
  updateCars(px, pz, far) {
    const tr = this.traffic;
    if (!tr || !this.Vehicle || !this.carType) return;
    for (const [k, v] of this.cars) {
      const st = STALLS[k];
      if (!tr.vehicles.includes(v) || Math.hypot(v.pos.x - st.x, v.pos.z - st.z) > 3) this.cars.delete(k);
    }
    if (far > 450) { this.used.clear(); return; }
    if (far > 240) return;
    const cap = this.lowSpec ? 7 : 12;
    if (this.cars.size >= cap) return;
    const near = STALLS.filter((s) => !s.moto && !this.used.has(s.k) && Math.hypot(s.x - px, s.z - pz) < 210).sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
    for (const st of near) {
      if (this.cars.size >= cap) break;
      this.used.add(st.k);
      if (hash(st.zc, 5, 901) > 0.42 + NIGHT.value * 0.45) continue; // de noche, casi todo lleno
      if (Math.hypot(st.x - px, st.z - pz) < 4) continue;
      if (tr.vehicles.some((v) => Math.hypot(v.pos.x - st.x, v.pos.z - st.z) < 4)) continue;
      const v = new this.Vehicle(this.world, this.carType(0.12, Math.random, st.x, st.z), st.x, st.z, this.heading(st.x, st.z));
      tr.addVehicle(v);
      this.cars.set(st.k, v);
    }
  }

  spawnWalker(px, pz) {
    const z = Math.min(ZB - 3, Math.max(ZA + 3, pz + (Math.random() - 0.5) * 220));
    if (this.vivos.size && Math.abs(z - pz) < 30) return; // no aparece delante del jugador
    const s = 6.65 + Math.random() * 0.45;
    this.walkers.push({ z, s, dir: Math.random() < 0.5 ? 1 : -1, sp: 0.9 + Math.random() * 0.5, ph: Math.random() * 6.28, life: 30 + Math.random() * 60, shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], skin: SKINS[Math.floor(Math.random() * SKINS.length)] });
  }

  update(dt, px, pz, o = {}) {
    this.t += dt;
    const n = NIGHT.value, m = this.mats;
    m.signLit.emissiveIntensity = n * 0.95;
    m.bulb.color.setScalar(0.3 + 0.8 * n);
    GLOW.value = n * 0.42;
    GLOW_P.value = n * 0.36;
    m.pool.opacity = n * 0.75;
    m.pool.visible = n > 0.02;
    m.smoke.uniforms.uTime.value = this.t;
    m.smoke.uniforms.uLight.value = 1 - n * 0.55;
    const h = this.renderer ? this.renderer.domElement.height : (globalThis.innerHeight || 800);
    m.smoke.uniforms.uScale.value = h * 0.9;
    const far = distBulevar(px, pz);
    this.carT -= dt;
    if (this.carT <= 0) { this.carT = 1; this.updateCars(px, pz, far); }
    // música: más fuerte de noche y de cerca; dentro del carro se oye apagada
    if (this.music) {
      const prox = Math.max(0, 1 - far / 150);
      this.cumbia = 0.32 * prox * prox * (0.3 + 0.7 * n) * (o.vehicle ? 0.55 : 1); // (la música de fondo del juego se aparta: main.js)
      this.music.update(this.cumbia, !!o.vehicle || far > 60);
    }
    if (far > 330) { this.sit.count = 0; this.walk.count = 0; this.walkers.length = 0; this.sel = this.cookSel = this.tripSel = null; if (this.vivos.size) this.despide(() => true); return; }
    // los que comen: los asientos más cercanos que están ocupados (de noche, casi todos)
    this.selT -= dt;
    if (this.selT <= 0) {
      this.selT = 0.6;
      const occ = 0.12 + 0.72 * n, R = this.lowSpec ? 120 : 170;
      const near = [], cooks = [], trips = [];
      for (const [k, s] of this.parts) {
        const c = this.world.chunks.get(k);
        if (!c || c.group !== s.group) { this.parts.delete(k); continue; }
        for (const st of s.seats) if (st.k < occ) { const d = Math.hypot(st.x - px, st.z - pz); if (d < R) near.push([d, st]); }
        for (const ck of s.cooks) if (Math.hypot(ck.x - px, ck.z - pz) < R) cooks.push(ck);
        for (const tp of s.trips) if (Math.hypot(tp.ax - px, tp.az - pz) < R && hash(tp.ax, tp.az, 911) < n * 0.9 + 0.1) trips.push(tp);
      }
      near.sort((a, b) => a[0] - b[0]);
      this.sel = near.map((q) => q[1]); this.cambio = true;
      this.cookSel = cooks;
      this.tripSel = trips;
      this.reparte(near, px, pz);
    }
    // la gente que pasea por la vereda
    const want = Math.round((this.lowSpec ? 3 : 6) + (this.lowSpec ? 12 : 30) * n);
    this.walkers = this.walkers.filter((w) => ((w.life -= dt) > 0 || Math.abs(w.z - pz) < 45) && w.z > ZA && w.z < ZB && Math.abs(w.z - pz) < 170);
    if (this.walkers.length < want && Math.random() < dt * 3) this.spawnWalker(px, pz);
    const _e = this._e, _m = this._m, _q = this._q, _p = this._p, _s = this._s.setScalar(gente.k), col = this._col, gk = gente.k;
    const write = (mesh, i, x, y, z, ry, shirt, skin) => {
      _e.set(0, ry, 0);
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s);
      mesh.setMatrixAt(i, _m);
      const g = mesh.geometry;
      col.set(shirt); g.attributes.aShirt.setXYZ(i, col.r, col.g, col.b);
      col.set(skin); g.attributes.aSkin.setXYZ(i, col.r, col.g, col.b);
    };
    const cr = this.traffic && this.traffic.crowd, vivos = this.vivos; this.cuadro++;
    // los de lejos apenas se mecen: en un equipo modesto basta con acomodarlos cada tres cuadros (y enseguida si cambió quién es quién)
    const lejos = !this.lowSpec || this.cambio || gk !== this.gkAntes || this.cuadro % 3 === 0; this.cambio = false; this.gkAntes = gk;
    // la pose de uno de cerca (true: ya está dibujado como persona). Los más lejanos no hace falta moverlos en cada cuadro
    const vivo = (o, i, x, y, z, a, sw, sit, seatY) => {
      const h = vivos.get(o);
      if (!h) return false;
      const d = Math.hypot(x - px, z - pz), c3 = h.m3 && h.m3.cuerpo, fuera = c3 && c3.listo && !c3.visto; // fuera del cuadro no se ve cómo mastica
      const cada = h.gk !== gk || !h.posed ? 1 : fuera ? (sw ? 3 : 8) : sw ? 1 : this.lowSpec ? (d < 9 ? 1 : d < 18 ? 2 : d < 32 ? 4 : 8) : d < 24 ? 1 : d < 50 ? 3 : 7;
      if ((this.cuadro + i) % cada === 0) { h.gk = gk; h.seatY = seatY; cr.pose(h, x, y, z, a, sw, sw ? 0.01 : 0, 0, sit); }
      return true;
    };
    let ns = 0, i3 = 0;
    for (const st of this.sel || []) {
      if (vivos.has(st)) { // sentado en su silla: la mayoría come; por ratos conversan
        const h = vivos.get(st); i3++;
        h.act = Math.sin(this.t * 0.11 + st.ph * 3) > 0.45 ? 'talk' : 'come';
        vivo(st, i3, st.tx + (st.x - st.tx) * gk, st.y, st.tz + (st.z - st.tz) * gk, -st.ry + Math.sin(this.t * 0.3 + st.ph) * 0.05, 0, 1, st.y + SILLA * gk);
        continue;
      }
      if (!lejos) continue;
      if (ns >= this.capSit) break;
      const bob = Math.sin(this.t * 2.2 + st.ph) * 0.012;
      // la silla se acerca a la mesa cuando la gente se encoge (vista baja)
      write(this.sit, ns++, st.tx + (st.x - st.tx) * gk, st.y + 0.01 + bob, st.tz + (st.z - st.tz) * gk, st.ry + Math.sin(this.t * 0.5 + st.ph) * 0.06, st.shirt, st.skin);
    }
    let nw = 0;
    for (const w of this.walkers) {
      w.z += w.dir * w.sp * dt;
      const [x, z] = at(w.z, w.s), f = frame(w.z, {});
      if (vivo(w, 0, x, heightAt(x, z) + 0.19, z, Math.atan2(f.tz * w.dir, f.tx * w.dir), 0.3, 0, null)) continue;
      if (!lejos || nw >= this.capWalk) continue;
      const y = heightAt(x, z) + 0.19 + Math.abs(Math.sin(this.t * 5.5 + w.ph)) * 0.04;
      write(this.walk, nw++, x, y, z, Math.atan2(-f.tz * w.dir, f.tx * w.dir), w.shirt, w.skin);
    }
    for (const ck of this.cookSel || []) {
      const y = ck.y ?? (ck.y = heightAt(ck.x, ck.z) + 0.19);
      if (vivo(ck, ++i3, ck.x, y, ck.z, -ck.ry, 0, 0, null) || !lejos) continue;
      if (nw >= this.capWalk) break;
      write(this.walk, nw++, ck.x, y + Math.sin(this.t * 1.3 + ck.x) * 0.01, ck.z, ck.ry, '#f4f4f0', SKINS[Math.floor(hash(ck.x, ck.z, 921) * SKINS.length)]);
    }
    for (const tp of this.tripSel || []) {
      if (!lejos && !vivos.has(tp)) continue;
      // va, se queda un rato en la mesa y vuelve
      const c = Math.cos(this.t * tp.sp + tp.ph), u = Math.min(1, Math.max(0, 0.5 - c * 0.7));
      const goingOut = Math.sin(this.t * tp.sp + tp.ph) > 0;
      const x = tp.ax + (tp.bx - tp.ax) * u, z = tp.az + (tp.bz - tp.az) * u;
      const dx = (tp.bx - tp.ax) * (goingOut ? 1 : -1), dz = (tp.bz - tp.az) * (goingOut ? 1 : -1);
      const moving = u > 0.02 && u < 0.98;
      if (vivos.has(tp)) { // de ida, con la bandeja; de vuelta, con las manos libres
        vivos.get(tp).act = goingOut || u > 0.98 ? 'bandeja' : null;
        vivo(tp, ++i3, x, heightAt(x, z) + 0.19, z, Math.atan2(dz, dx), moving ? 0.3 : 0, 0, null); continue;
      }
      if (nw >= this.capWalk) continue;
      const y = heightAt(x, z) + 0.19 + (moving ? Math.abs(Math.sin(this.t * 6 + tp.ph)) * 0.04 : 0);
      write(this.walk, nw++, x, y, z, Math.atan2(-dz, dx), '#ffffff', SKINS[Math.floor(hash(tp.ax, tp.bz, 922) * SKINS.length)]);
    }
    if (lejos) for (const [mesh, c] of [[this.sit, ns], [this.walk, nw]]) {
      mesh.count = c;
      if (!c) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.aShirt.needsUpdate = true;
      mesh.geometry.attributes.aSkin.needsUpdate = true;
    }
  }

  // quiénes son personas de la multitud: los más cercanos, hasta donde alcanza
  reparte(near, px, pz) {
    const T = this.traffic, cr = T && T.crowd;
    if (!cr || !cr.pose) return;
    const R = this.R3, k = Math.max(0.4, T.scale ?? 1), quiere = new Map();
    let n = 0;
    for (const [d, st] of near) { if (n >= this.cap3[0] * k || d > R + 12) break; if (d < R || this.vivos.has(st)) { quiere.set(st, 'come'); n++; } }
    const otros = [];
    for (const w of this.walkers) { const [x, z] = at(w.z, w.s); otros.push([Math.hypot(x - px, z - pz), w, 'anda']); }
    for (const c of this.cookSel) otros.push([Math.hypot(c.x - px, c.z - pz), c, 'cocina']);
    for (const p of this.tripSel) otros.push([Math.hypot(p.ax - px, p.az - pz), p, 'mesero']);
    otros.sort((a, b) => a[0] - b[0]); n = 0;
    for (const [d, o, q] of otros) { if (n >= this.cap3[1] * k || d > R + 12) break; if (d < R || this.vivos.has(o)) { quiere.set(o, q); n++; } }
    this.despide((o) => !quiere.has(o));
    for (const [o, q] of quiere) {
      if (this.vivos.has(o)) continue;
      const h = cr.add(o.look3 || (o.look3 = this.aspecto(o, q)));
      if (!h) break;
      if (q === 'cocina') h.act = 'cocina';
      this.vivos.set(o, h);
    }
  }
  despide(cual) { for (const [o, h] of this.vivos) if (cual(o)) { this.traffic.crowd.remove(h); this.vivos.delete(o); } }
  aspecto(o, q) {
    const R = azar(huella(o.x ?? o.ax ?? o.s * 31 + o.ph * 97, o.z ?? o.az ?? o.ph * 53)); for (let k = 0; k < 7; k++) R();
    const trabaja = q === 'cocina' || q === 'mesero', L = randomLook(R, trabaja ? { kind: R() < 0.5 ? 'man' : 'woman' } : {});
    if (trabaja) { L.fixed = { shirt: '#f4f4f0', pants: q === 'cocina' ? '#3a3f45' : '#22252b' }; L.acc = null; }
    if (q === 'come') { L.acc = null; L.holdStrap = false; } // la cartera, en la silla
    return L;
  }

  get visible() { return this.sit.count + this.walk.count + this.vivos.size; }
  get parked() { return this.cars.size; }
  get stats() {
    const t = { locales: 0, terrazas: 0, mesas: 0, asientos: 0, motos: 0 };
    for (const p of this.parts.values()) for (const k of Object.keys(t)) t[k] += p.stats[k] || 0;
    return t;
  }
}
