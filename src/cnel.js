// Edificio de CNEL EP en La Garzota (la antigua Empresa Eléctrica de Guayaquil), hecho a partir de fotos: un
// cuadrado de unos 52 m de lado que llena la manzana entre el 1.er y el 2.º Pasaje 2 NE, la calle René Idrovo
// Rosales y la Luis Mendoza Moreira. Tres pisos de muro cortina de vidrio azul en cuadrícula, columnas de concreto
// gris claro en las cuatro esquinas, una banda alta de concreto con el letrero, techo azul que cae hacia un patio
// central cuadrado con palmeras, un quiosco blanco y una pileta al centro. Adelante, sobre la René Idrovo, el anexo bajo de
// la Agencia Garzota con su caja blanca encima, el jardín con palmeras de tronco pintado de blanco y las astas con
// las banderas; alrededor, unas pocas palmeras junto a las paredes, parqueo en batería (a los costados, camionetas
// blancas de la empresa) y los letreros amarillos de CNEL en la vereda. El letrero es solo texto (sin el logo).
// Como en north.js, se arma al acercarse y se libera al alejarse. El contorno viene de OpenStreetMap
// («Empresa Eléctrica de Guayaquil», data/places.json → north3.electrica).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat, NIGHT } from './fx.js';
import { edgesNear, distToEdge } from './graph.js';
import { heightAt } from './terrain.js';
import { frame, obx, parkedCar, flag } from './oeste.js';
import { parkSlot } from './parked.js';

const TAU = Math.PI * 2;
const _c = new THREE.Color();
// medidas (m): glass = hasta dónde llega el vidrio; top = remate de la banda; court = medio lado del patio
export const CN = { glass: 10, top: 12.6, roofOut: 12.25, roofIn: 10.95, court: 11, pillar: 5.2, plinth: 0.35 };
const COL = {
  concreto: '#cfcac0', banda: '#d8d4ca', remate: '#e6e2d9', junta: '#a9a49a', zocalo: '#55585b', techo: '#3461c6',
  canal: '#2a4fa6', vidrio: '#2b5fc4', puerta: '#1d2f4a', marco: '#b8bec4', cesped: '#5f9440', bordillo: '#d9d6cf',
  vereda: '#bdb8ae', asfalto: '#56595c', linea: '#f1f1ec', tronco: '#8a7a62', blanco: '#f3f2ee', hoja: '#4c8a3c',
  hoja2: '#3f7a33', anexo: '#d3cec4', losa: '#97979a', caja: '#efefea', adoquin: '#c9c2b4', amarillo: '#f5c400',
};
const CARS = ['#f4f4f0', '#c9ccd0', '#2b2f33', '#8e1b1b', '#f2c230', '#5b6670', '#1f3f73', '#e8e8e3', '#7b7f83'];
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// muro cortina: un paño de textura = 4 vidrios de 1,30 m de ancho por 3 pisos de 3 filas (lo que mide el vidrio
// de alto). De noche se prenden oficinas por tramos de piso.
const TILE_W = 5.2;
let _glass = null;
let _water = null;
function waterMat() {
  if (!_water) _water = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.72, specular: '#ffffff', shininess: 90, depthWrite: false });
  return _water;
}
function glassMat() {
  if (_glass) return _glass;
  const W = 256, H = 512, COLS = 4, ROWS = 9;
  const mk = (lit) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = lit ? '#000000' : '#8fa2b6'; g.fillRect(0, 0, W, H);
    let s = lit ? 23 : 5;
    const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const cw = W / COLS, rh = H / ROWS;
    // oficinas prendidas: por piso y por media fachada
    const on = [];
    for (let f = 0; f < 3; f++) for (let h = 0; h < 2; h++) on.push(R() < 0.45);
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
      const floor = Math.floor((ROWS - 1 - r) / 3), x = k * cw + 2, y = r * rh + (r % 3 === 0 ? 4 : 2), w = cw - 4, h = rh - (r % 3 === 0 ? 6 : 4);
      if (lit) {
        if (on[floor * 2 + (k < COLS / 2 ? 0 : 1)] && R() < 0.9) { g.fillStyle = R() < 0.6 ? '#fff4dc' : '#e8f1ff'; g.fillRect(x + 2, y + 2, w - 4, h - 4); }
        continue;
      }
      // azul reflejante: más claro arriba (el cielo) y con paños más oscuros sueltos
      const t = R(), top = 1 - r / ROWS;
      const grd = g.createLinearGradient(x, y, x + w * 0.4, y + h);
      const L = 0.75 + top * 0.35 + (t - 0.5) * 0.3;
      const cl = (r0, g0, b0) => `rgb(${Math.min(255, Math.round(r0 * L))},${Math.min(255, Math.round(g0 * L))},${Math.min(255, Math.round(b0 * L))})`;
      grd.addColorStop(0, cl(78, 132, 226)); grd.addColorStop(0.55, cl(36, 84, 190)); grd.addColorStop(1, cl(52, 104, 206));
      g.fillStyle = grd; g.fillRect(x, y, w, h);
      // un brillo diagonal en algunos
      if (R() < 0.3) { g.fillStyle = 'rgba(200,225,255,0.25)'; g.beginPath(); g.moveTo(x, y + h * 0.2); g.lineTo(x + w * 0.5, y); g.lineTo(x + w * 0.8, y); g.lineTo(x, y + h * 0.6); g.fill(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  _glass = new THREE.MeshPhongMaterial({ map: mk(false), color: '#ffffff', specular: '#6f8fb8', shininess: 70, emissive: '#ffe6bc', emissiveMap: mk(true), emissiveIntensity: 0 });
  return _glass;
}

// paño vertical entre (ax, az) y (bx, bz), de y0 a y1, mirando hacia (nx, nz), con la textura del muro cortina
function curtain(b, ax, az, bx, bz, y0, y1, nx, nz, u0 = 0) {
  const len = Math.hypot(bx - ax, bz - az), c = _c.set(COL.vidrio);
  const ua = u0 / TILE_W, ub = (u0 + len) / TILE_W, va = 0, vb = (y1 - y0) / (CN.glass - CN.plinth);
  const i0 = b.vert(ax, y0, az, nx, 0, nz, c, ua, va), i1 = b.vert(bx, y0, bz, nx, 0, nz, c, ub, va);
  const i2 = b.vert(bx, y1, bz, nx, 0, nz, c, ub, vb), i3 = b.vert(ax, y1, az, nx, 0, nz, c, ua, vb);
  // que la cara mire hacia (nx, nz)
  const ex = bx - ax, ez = bz - az, cross = ez * nx - ex * nz; // (b - a) × arriba · n
  if (cross > 0) b.idx.push(i0, i2, i1, i0, i3, i2); else b.idx.push(i0, i1, i2, i0, i2, i3);
}
// cuadrilátero con la cara hacia arriba
function up4(b, p, col) {
  const [a, bb, c, d] = p;
  const ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = ny < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const k = _c.set(col);
  const i = [a, bb, c, d].map((q) => b.vert(q[0], q[1], q[2], nx, ny, nz, k));
  if (flip) b.idx.push(i[0], i[3], i[2], i[0], i[2], i[1]); else b.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
}
// palmera alta con el pie del tronco pintado de blanco
function palmW(b, x, y, z, H, r, white = true) {
  const lean = (r() - 0.5) * 0.08;
  b.addGeometry(PRIM.cyl6, M(x, y + H / 2, z, 0.42, H, 0.42, 0, lean, 0), COL.tronco);
  if (white) b.addGeometry(PRIM.cyl6, M(x, y + 0.9, z, 0.47, 1.8, 0.47), COL.blanco);
  b.addGeometry(PRIM.cyl6, M(x, y + H - 0.4, z, 0.55, 1.2, 0.55), '#6f7d3e');
  const n = 9, a0 = r() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU, dl = 2.3 + r() * 0.5;
    b.addGeometry(PRIM.box, M(x + Math.cos(a) * dl, y + H + 0.1 - (k % 3) * 0.25, z + Math.sin(a) * dl, 4.6, 0.12, 0.9, -a, 0, -0.42 - (k % 3) * 0.12), k % 2 ? COL.hoja : COL.hoja2);
  }
}

export class CnelGarzota {
  constructor(north, h, ring) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    // la fachada principal (la de la agencia) mira al sur, a la René Idrovo Rosales
    const f = this.f = frame(ring, [0, 1]);
    const A = (this.A = f.L / 2), B = (this.B = f.D / 2);
    // la manzana hasta el eje de las cuatro calles: los edificios de relleno que caían en el parqueo y el jardín
    const blk = f.rect(-A - 11.5, A + 10, -B - 16, B + 18);
    w.exclusions.push({ x: f.cx, z: f.cz, r: 62, p: blk });
    w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(A, B) + 6 });
    // sólidos: el cuadrado (con el patio adentro), el anexo, las columnas de las astas
    this.solid('cnel', f.rect(-A - 0.4, A + 0.4, -B - 0.4, B + 0.4));
    this.solid('cnel-anexo', f.rect(A - 14.4, A + 0.4, B, B + 6.9));
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    info('cnel', 'Edificio de CNEL EP en La Garzota', 'La antigua Empresa Eléctrica de Guayaquil: un cuadrado de vidrio azul de tres pisos con su patio central de palmeras. Adelante, la Agencia Garzota para pagar la planilla de la luz.', f.cx, f.cz, 50, { short: 'CNEL EP Garzota' });
    north.site('cnelgarzota', f.cx, f.cz, 45, (s) => this.make(s));
    // ?en=: en la René Idrovo Rosales, frente a la agencia (main.js corre 25 m al este y al sur)
    const [px, pz] = f.F(-4, B + 18);
    for (const k of ['cnel', 'cnelgarzota', 'agenciagarzota', 'empresaelectrica']) lm.pos[k] = [px - 25, pz - 25];
    this.at = { x: f.cx, z: f.cz, face: [f.nx, f.nz] };
  }
  solid(key, ring) { this.north.solid(this.h.ccw(ring)); }
  // distancia del punto (x, z) al borde de la calzada más cercana (Infinity si no hay calles cargadas)
  roadGap(x, z) {
    let best = Infinity;
    for (const e of edgesNear(x, z, 30)) best = Math.min(best, distToEdge(e, x, z).d - (e.w || 6) / 2);
    return best;
  }

  make(site) {
    const f = this.f, h = this.h, A = this.A, B = this.B, r = rng(4471);
    const g = new THREE.Group(), b = new Builder(), gw = new Builder(), gl = new Builder();
    this._wb = new Builder(); this._jet = null; // el agua de la pileta (traslúcida) y su chorro
    const box = (u, v, y, l, hh, wd, col, rot = 0) => f.box(b, u, v, y, l, hh, wd, col, rot);
    const P = (u, v, y) => { const [x, z] = f.F(u, v); return [x, y, z]; };
    const { glass: GT, top: TOP, plinth: PL, court: C, pillar: PW } = CN;
    // las cuatro caras: punto de partida en (u, v), dirección a lo largo y normal hacia afuera, en el marco (u, v)
    const sides = [
      { n: [0, 1], s: [-1, 0], c: [A, B], len: 2 * A }, // adelante (René Idrovo Rosales)
      { n: [1, 0], s: [0, 1], c: [A, -B], len: 2 * B }, // oeste (1.er Pasaje 2 NE)
      { n: [0, -1], s: [1, 0], c: [-A, -B], len: 2 * A }, // atrás (Luis Mendoza Moreira)
      { n: [-1, 0], s: [0, -1], c: [-A, B], len: 2 * B }, // este (2.º Pasaje 2 NE)
    ];
    const W = (q) => [f.tx * q[0] + f.nx * q[1], f.tz * q[0] + f.nz * q[1]]; // dirección del marco al mundo

    // ---------- el cuadrado: vidrio, columnas de esquina, banda alta ----------
    for (const sd of sides) {
      const [nwx, nwz] = W(sd.n), at = (t, o = 0) => [sd.c[0] + sd.s[0] * t + sd.n[0] * o, sd.c[1] + sd.s[1] * t + sd.n[1] * o];
      // vidrio entre las columnas de las esquinas
      const [a0, a1] = at(PW), [b0, b1] = at(sd.len - PW);
      const [ax, az] = f.F(a0, a1), [bx, bz] = f.F(b0, b1);
      curtain(gw, ax, az, bx, bz, PL, GT, nwx, nwz, 0.65);
      // zócalo oscuro
      { const [mu, mv] = at(sd.len / 2, 0.12); box(mu, mv, 0, Math.abs(sd.s[0]) ? sd.len : 0.3, PL, Math.abs(sd.s[0]) ? 0.3 : sd.len, COL.zocalo); }
      // perfiles verticales gruesos cada 5,2 m (los del vidrio van en la textura)
      for (let t = PW + TILE_W; t < sd.len - PW - 1; t += TILE_W) { const [mu, mv] = at(t + 0.65 - 0.65, 0.06); box(mu, mv, PL, 0.12, GT - PL, 0.12, COL.marco); }
      // columnas de concreto en las dos esquinas de este lado (con las del lado vecino forman una L), con juntas horizontales
      const AL = Math.abs(sd.s[0]) > 0.5;
      for (const [tc, tg] of [[PW / 2 - 0.2, PW * 0.62], [sd.len - PW / 2 + 0.2, sd.len - PW * 0.62]]) {
        const [cu, cv] = at(tc, 0.18);
        box(cu, cv, 0, AL ? PW + 0.4 : 0.9, GT, AL ? 0.9 : PW + 0.4, COL.concreto);
        for (let y = 1.25; y < GT - 0.3; y += 1.25) { const [ju, jv] = at(tc, 0.64); box(ju, jv, y, AL ? PW + 0.42 : 0.04, 0.06, AL ? 0.04 : PW + 0.42, COL.junta); }
        // ranura vertical
        const [ju, jv] = at(tg, 0.64); box(ju, jv, 0.2, AL ? 0.1 : 0.04, GT - 0.4, AL ? 0.04 : 0.1, COL.junta);
      }
      // banda alta: de lado a lado, un poco salida
      { const [mu, mv] = at(sd.len / 2, 0.0); box(mu, mv, GT, Math.abs(sd.s[0]) ? sd.len + 1.3 : 1.6, TOP - GT, Math.abs(sd.s[0]) ? 1.6 : sd.len + 1.3, COL.banda); }
      { const [mu, mv] = at(sd.len / 2, 0.82); box(mu, mv, GT + 1.25, Math.abs(sd.s[0]) ? sd.len + 1.32 : 0.04, 0.08, Math.abs(sd.s[0]) ? 0.04 : sd.len + 1.32, COL.junta); }
      { const [mu, mv] = at(sd.len / 2, 0.05); box(mu, mv, TOP, Math.abs(sd.s[0]) ? sd.len + 1.6 : 1.9, 0.16, Math.abs(sd.s[0]) ? 1.9 : sd.len + 1.6, COL.remate); }
      // losa bajo la banda (un filo de sombra)
      { const [mu, mv] = at(sd.len / 2, 0.55); box(mu, mv, GT - 0.18, Math.abs(sd.s[0]) ? sd.len : 0.5, 0.18, Math.abs(sd.s[0]) ? 0.5 : sd.len, '#8d8a84'); }
    }
    // techo azul que cae hacia el patio (cuatro aguas hacia adentro)
    {
      const o = [[A - 0.8, B - 0.8], [-A + 0.8, B - 0.8], [-A + 0.8, -B + 0.8], [A - 0.8, -B + 0.8]];
      const i = [[C, C], [-C, C], [-C, -C], [C, -C]];
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        up4(b, [P(o[k][0], o[k][1], CN.roofOut), P(o[j][0], o[j][1], CN.roofOut), P(i[j][0], i[j][1], CN.roofIn), P(i[k][0], i[k][1], CN.roofIn)], COL.techo);
        // limatesas (las líneas de las esquinas) un poco más oscuras
        const [mu, mv] = [(o[k][0] + i[k][0]) / 2, (o[k][1] + i[k][1]) / 2], L = Math.hypot(o[k][0] - i[k][0], o[k][1] - i[k][1]);
        const [x, z] = f.F(mu, mv);
        b.addGeometry(PRIM.box, M(x, (CN.roofOut + CN.roofIn) / 2 + 0.06, z, L, 0.1, 0.25, -f.a - Math.atan2(o[k][1] - i[k][1], o[k][0] - i[k][0]), 0, Math.atan2(CN.roofOut - CN.roofIn, L)), COL.canal);
      }
      // dos cajas de equipos sobre el techo (los puntos blancos de la foto aérea)
      box(A - 9, -B + 6, CN.roofOut - 0.35, 1.6, 1.1, 1.2, COL.caja);
      box(-A + 8, -B + 12, CN.roofOut - 0.5, 1.4, 1, 1.4, COL.caja);
    }

    // ---------- el patio central ----------
    {
      const sidesIn = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      for (const [su, sv] of sidesIn) {
        // pared del patio: vidrio mirando hacia el centro, banda de concreto arriba
        const a = [su * C + (sv ? -sv * C : 0), sv * C + (su ? su * C : 0)];
        const bb = [su * C + (sv ? sv * C : 0), sv * C + (su ? -su * C : 0)];
        const [ax, az] = f.F(a[0], a[1]), [bx, bz] = f.F(bb[0], bb[1]);
        const [nwx, nwz] = W([-su, -sv]);
        curtain(gw, ax, az, bx, bz, 0.2, GT - 0.4, nwx, nwz);
        box(su * (C - 0.25), sv * (C - 0.25), GT - 0.4, su ? 0.5 : 2 * C, CN.roofIn - GT + 0.45, su ? 2 * C : 0.5, COL.banda);
        // alero con canal
        box(su * (C - 0.5), sv * (C - 0.5), CN.roofIn - 0.05, su ? 1.2 : 2 * C, 0.15, su ? 2 * C : 1.2, COL.canal);
      }
      // piso de adoquín claro, jardineras, palmeras, el quiosco blanco y la pileta
      box(0, 0, 0, 2 * C - 0.2, 0.08, 2 * C - 0.2, COL.adoquin);
      for (const [u, v] of [[-6.5, -6], [6.2, 5.5], [-6, 6.5], [5.5, -7]]) {
        box(u, v, 0.08, 3.4, 0.4, 3.4, COL.bordillo);
        box(u, v, 0.1, 3, 0.42, 3, COL.cesped);
        const [x, z] = f.F(u, v); palmW(b, x, 0.5, z, 7.5 + r() * 2.5, r, false);
      }
      // quiosco blanco (la caja blanca de la foto aérea)
      box(7, -1.5, 0.08, 4.2, 2.7, 3, COL.caja);
      box(7, -1.5, 2.78, 4.8, 0.2, 3.6, '#dcdcd6');
      box(7 - 2.12, -1.5, 0.3, 0.05, 2, 1.1, COL.puerta);
      // la pileta al centro del patio: taza redonda de piedra clara, dos platos y el chorro de arriba
      this.fountain(b, f.F(0, 0));
      for (const [u, v, a] of [[-3, 8.6, 0], [-8.6, 0, Math.PI / 2], [3.5, 8.6, 0]]) {
        const [x, z] = f.F(u, v);
        obx(b, x, 0.42, z, 1.8, 0.1, 0.5, f.a + a, '#8a6a4a'); obx(b, x, 0, z, 1.6, 0.42, 0.4, f.a + a, '#6b6f73');
      }
    }

    // ---------- puertas principales (al centro de la fachada de adelante) ----------
    for (const s of [-1, 1]) box(s * 1.6, B + 0.08, PL, 2.9, 2.6, 0.12, COL.puerta);
    box(0, B + 0.12, PL, 6.6, 0.18, 0.2, COL.marco); box(0, B + 0.12, PL + 2.6, 6.6, 0.18, 0.2, COL.marco);
    for (const s of [-1, 0, 1]) box(s * 3.2, B + 0.12, PL, 0.16, 2.8, 0.2, COL.marco);
    { const [x, z] = f.F(0, B + 0.25); obx(gl, x, PL + 0.25, z, 5.8, 2.2, 0.05, f.a, '#e9f2ff'); }

    // ---------- anexo de la Agencia Garzota (esquina suroeste, sobre la René Idrovo) ----------
    {
      const u0 = A - 14, u1 = A + 0.35, v0 = B + 0.1, v1 = B + 6.6, H = 4.4, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      box(um, vm, 0, u1 - u0, H, v1 - v0, COL.anexo);
      // frente de vidrio con su marco
      const [ax, az] = f.F(u1 - 1, v1 + 0.02), [bx, bz] = f.F(u0 + 1, v1 + 0.02);
      curtain(gw, ax, az, bx, bz, 0.3, 3.3, f.nx, f.nz);
      box(um, v1 + 0.05, 3.3, u1 - u0, 1.1, 0.25, COL.remate);
      box(um, v1 - 0.3, H, u1 - u0 + 0.4, 0.35, 0.9, COL.remate);
      // losa gris y la caja blanca encima
      box(um, vm, H, u1 - u0 - 0.2, 0.1, v1 - v0 - 0.2, COL.losa);
      box(u0 + 6.2, vm + 0.3, H, 7.2, 1.9, 5.6, COL.caja);
      // puertas de vidrio de la agencia
      box(u0 + 4, v1 + 0.08, 0, 3.2, 2.7, 0.12, COL.puerta);
      { const [x, z] = f.F(u0 + 4, v1 + 0.2); obx(gl, x, 0.3, z, 2.8, 2.2, 0.05, f.a, '#e9f2ff'); }
      // marquesina sobre la puerta
      box(u0 + 4, v1 + 1.1, 3, 4.6, 0.18, 2.2, COL.remate);
      this.sign(g, 'AGENCIA GARZOTA', u1 - u0 - 3, 0.85, { bg: '#1e4c9c', fg: '#ffffff', sub: 'CNEL EP · ATENCIÓN AL CLIENTE' }, um, v1 + 0.2, 3.85);
    }
    // letrero alto en la banda (solo texto): adelante, cerca de la esquina oeste, y en la cara oeste
    this.sign(g, 'CNEL EP', 8.5, 2.2, { fg: '#1d4ea3', sub: 'CORPORACIÓN NACIONAL DE ELECTRICIDAD' }, A - 10, B + 0.85, GT + 1.3);
    {
      const [x, z] = f.F(A + 0.85, B - 12), [nx, nz] = W([1, 0]);
      g.add(h.put(h.sign('CNEL EP', 8.5, 2.2, { fg: '#1d4ea3', sub: 'CORPORACIÓN NACIONAL DE ELECTRICIDAD' }), x, GT + 1.3, z, nx, nz));
    }

    // ---------- jardín de adelante: palmeras, arbustos, astas ----------
    {
      const v0 = B + 0.4, v1 = B + 6.6, u0 = -A - 0.4, u1 = A - 14.2;
      box((u0 + u1) / 2, (v0 + v1) / 2, 0, u1 - u0, 0.18, v1 - v0, COL.bordillo);
      box((u0 + u1) / 2, (v0 + v1) / 2, 0.02, u1 - u0 - 0.4, 0.2, v1 - v0 - 0.4, COL.cesped);
      // caminito a las puertas
      box(0, (v0 + v1) / 2 + 0.1, 0.05, 4, 0.2, v1 - v0 + 0.2, COL.vereda);
      for (const u of [-A + 3.5, -15, 7]) { const [x, z] = f.F(u, B + 3.6 + (r() - 0.5)); palmW(b, x, 0.2, z, 11 + r() * 3, r); }
      for (let u = -A + 1.2; u < u1 - 0.5; u += 1.8) if (Math.abs(u) > 2.5 && r() < 0.7) { const [x, z] = f.F(u, B + 1.2); b.addGeometry(PRIM.ico, M(x, 0.65, z, 1.3, 1, 1.3, u), r() < 0.25 ? '#c94a5a' : '#3f7d34'); }
      // tres astas a la derecha de la puerta (que no tapen el letrero): la de Guayaquil, la del Ecuador y una sin bandera
      const kinds = ['gye', 'ec', null];
      for (let k = 0; k < 3; k++) {
        const [x, z] = f.F(-6.2 - k * 2.1, B + 5.9);
        if (kinds[k]) flag(b, x, 0.2, z, 10.5, f.nx, f.nz, kinds[k]);
        else b.addGeometry(PRIM.cyl6, M(x, 0.2 + 5.25, z, 0.18, 10.5, 0.18), '#d9dcdf');
      }
    }

    // ---------- parqueo y palmeras alrededor ----------
    const curb = (u, v) => this.roadGap(...f.F(u, v));
    const carAt = (u, v, a, need = 2.6) => {
      const [x, z] = f.F(u, v);
      if (this.roadGap(x, z) < need) return false;
      if (r() < 0.78) parkedCar(b, x, 0.02, z, f.a + a, CARS[Math.floor(r() * CARS.length)]);
      return true;
    };
    // a los costados (atrás y sobre el 2.º Pasaje): camionetas blancas de la empresa, de verdad (parked.js); una de cada tres,
    // la de las unidades operativas, con su logo y su escalera (cnelpoer.js)
    let camionetas = 0;
    const pickupAt = (u, v, a) => {
      const [x, z] = f.F(u, v);
      if (this.roadGap(x, z) < 2.6) return false;
      if (r() < 0.85 && parkSlot(x, z, f.a + a, { owner: b, type: camionetas % 3 === 1 ? 'cnel' : 'blanca' })) {
        camionetas++;
        const c = Math.cos(f.a + a), sn = Math.sin(f.a + a);
        b.addGeometry(PRIM.box, M(x - c * 2.95, 0.08, z - sn * 2.95, 0.22, 0.12, 1.5, -(f.a + a)), '#c9c5ba');
      }
      return true;
    };
    // adelante: parqueo en batería entre el jardín y la calle
    {
      const v0 = B + 7, v1 = B + 12.6;
      box(0, (v0 + v1) / 2, 0, 2 * A + 2, 0.04, v1 - v0, COL.asfalto);
      for (let u = -A + 1.4; u <= A - 0.4; u += 2.6) {
        if (curb(u, v1) < 0.5) continue;
        box(u - 1.3, (v0 + v1) / 2, 0.04, 0.12, 0.02, v1 - v0 - 0.6, COL.linea);
        carAt(u, (v0 + v1) / 2, Math.PI / 2);
      }
    }
    // oeste: jardinera con palmeras en fila junto a la pared y vereda
    {
      const u0 = A + 0.4, u1 = A + 2.8;
      box((u0 + u1) / 2, 0, 0, u1 - u0, 0.18, 2 * B, COL.bordillo);
      box((u0 + u1) / 2, 0, 0.02, u1 - u0 - 0.3, 0.2, 2 * B - 0.3, COL.cesped);
      for (const v of [-B + 6, 0, B - 6]) { const [x, z] = f.F((u0 + u1) / 2, v); palmW(b, x, 0.2, z, 11.5 + r() * 3.5, r); }
      for (let v = -B + 1; v < B - 0.5; v += 1.6) if (r() < 0.6) { const [x, z] = f.F(u0 + 0.6, v); b.addGeometry(PRIM.ico, M(x, 0.6, z, 1.1, 0.9, 1.1, v), r() < 0.3 ? '#d04f5d' : '#3f7d34'); }
      box(A + 4.2, 0, 0, 2.8, 0.14, 2 * B + 13, COL.vereda);
      // letreros amarillos de CNEL en la vereda y una carpa blanca junto a la esquina
      for (const v of [B - 3, B - 15, -B + 8]) this.aframe(b, g, A + 4.6, v, [1, 0]);
      this.tent(b, A + 4.3, B - 7, '#f3f3ef');
    }
    // atrás: jardinera y parqueo en diagonal
    {
      box(0, -B - 1.3, 0, 2 * A, 0.18, 1.8, COL.bordillo);
      box(0, -B - 1.3, 0.02, 2 * A - 0.3, 0.2, 1.5, COL.cesped);
      for (const u of [-A + 9, A - 9]) { const [x, z] = f.F(u, -B - 1.3); palmW(b, x, 0.2, z, 10 + r() * 3, r); }
      this.shrubs(b, r, (t) => f.F(-A + 1 + t * (2 * A - 2), -B - 1.3), 2 * A - 2);
      const v0 = -B - 8.2, v1 = -B - 2.3;
      box(0, (v0 + v1) / 2, 0, 2 * A, 0.04, v1 - v0, COL.asfalto);
      for (let u = -A + 2.5; u < A - 2; u += 3.4) {
        if (curb(u, v0) < 0.4) continue;
        box(u + 1.5, (v0 + v1) / 2, 0.04, 0.12, 0.02, 5.4, COL.linea, -0.7);
        pickupAt(u, (v0 + v1) / 2, Math.PI / 2 - 0.7);
      }
    }
    // este: jardinera y parqueo en diagonal sobre el 2.º Pasaje 2 NE
    {
      box(-A - 1.2, 0, 0, 1.6, 0.18, 2 * B, COL.bordillo);
      box(-A - 1.2, 0, 0.02, 1.3, 0.2, 2 * B - 0.3, COL.cesped);
      for (const v of [-B + 9, B - 9]) { const [x, z] = f.F(-A - 1.2, v); palmW(b, x, 0.2, z, 10 + r() * 3, r); }
      this.shrubs(b, r, (t) => f.F(-A - 1.2, -B + 1 + t * (2 * B - 2)), 2 * B - 2);
      const u0 = -A - 7.4, u1 = -A - 2.1;
      box((u0 + u1) / 2, 0, 0, u1 - u0, 0.04, 2 * B, COL.asfalto);
      for (let v = -B + 2.5; v < B - 2; v += 3.4) {
        if (curb(u0, v) < 0.4) continue;
        box((u0 + u1) / 2, v + 1.5, 0.04, 5, 0.02, 0.12, COL.linea, -0.7);
        pickupAt((u0 + u1) / 2 + 0.45, v, 0.7); // pegadas a la jardinera: la llanta de atrás no queda metida en la vereda
      }
      this.aframe(b, g, -A - 1.4, B + 3, [0, 1]);
    }
    // vereda de adelante con dos letreros amarillos y una sombrilla
    this.aframe(b, g, -8, B + 13.4, [0, 1]);
    this.aframe(b, g, 8, B + 13.4, [0, 1]);
    { const [x, z] = f.F(A - 3, B + 8.4); b.addGeometry(PRIM.cyl6, M(x, 1.2, z, 0.08, 2.4, 0.08), '#dcdcdc'); b.addGeometry(PRIM.cone8, M(x, 2.5, z, 3.2, 0.6, 3.2), '#3a64b0'); }
    // postes de luz del parqueo
    for (const [u, v] of [[-A + 2, B + 13], [0, B + 13.2], [-A - 6.8, 0], [-A - 6.8, -B + 5], [A - 8, -B - 8], [-6, -B - 8]]) {
      const [x, z] = f.F(u, v);
      b.addGeometry(PRIM.cyl6, M(x, 3, z, 0.16, 6, 0.16), '#3b4045');
      gl.addGeometry(PRIM.sphere, M(x, 6.15, z, 0.55, 0.45, 0.55), '#fff1c8');
    }

    // ---------- grupo ----------
    if (b.idx.length) g.add(this.north.mesh(b));
    if (gw.idx.length) { const m = new THREE.Mesh(gw.build(), glassMat()); if (!this.north.lowSpec) { m.castShadow = true; m.receiveShadow = true; } g.add(m); }
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    if (this._wb.idx.length) g.add(new THREE.Mesh(this._wb.build(), waterMat()));
    const jet = this._jet; if (jet) g.add(jet);
    this._wb = null; this._jet = null;
    g.position.y = heightAt(f.cx, f.cz);
    if (site) site.anim = (dt, t = 0) => {
      glassMat().emissiveIntensity = NIGHT.value * 0.85;
      if (jet) jet.scale.set(1, 1 + 0.09 * Math.sin(t * 5.3) + 0.04 * Math.sin(t * 13.1), 1);
    };
    return g;
  }
  sign(g, text, w, ht, opts, u, v, y) {
    const [x, z] = this.f.F(u, v);
    g.add(this.h.put(this.h.sign(text, w, ht, opts), x, y, z, this.f.nx, this.f.nz));
  }
  // pileta redonda: taza baja de piedra clara con agua, un pedestal con dos platos que rebalsan y el chorro arriba
  fountain(b, [x, z]) {
    const wb = this._wb, R = 3.7, n = 20;
    b.addGeometry(PRIM.cyl16, M(x, 0.1, z, 2 * R - 0.3, 0.2, 2 * R - 0.3), '#2f6f9c'); // fondo de azulejo
    for (let k = 0; k < n; k++) { // el borde, en tramos
      const a = (k / n) * TAU, ln = 2 * R * Math.sin(Math.PI / n) + 0.08;
      obx(b, x + Math.cos(a) * (R - 0.2), 0, z + Math.sin(a) * (R - 0.2), 0.42, 0.62, ln, a, '#e7e3da');
      obx(b, x + Math.cos(a) * (R - 0.15), 0.62, z + Math.sin(a) * (R - 0.15), 0.6, 0.06, ln + 0.1, a, '#f1eee7');
    }
    b.addGeometry(PRIM.cyl8, M(x, 0.75, z, 0.95, 1.3, 0.95), '#e7e3da'); // pedestal
    b.addGeometry(PRIM.cyl16, M(x, 1.42, z, 2.9, 0.22, 2.9), '#f1eee7'); // plato grande
    b.addGeometry(PRIM.cyl8, M(x, 1.9, z, 0.5, 0.9, 0.5), '#e7e3da');
    b.addGeometry(PRIM.cyl16, M(x, 2.42, z, 1.5, 0.18, 1.5), '#f1eee7'); // plato chico
    b.addGeometry(PRIM.sphere, M(x, 2.6, z, 0.36, 0.3, 0.36), '#e7e3da');
    // el agua: la de la taza, la de los platos y las cortinas que caen de cada plato
    wb.addGeometry(PRIM.cyl16, M(x, 0.42, z, 2 * R - 0.55, 0.04, 2 * R - 0.55), '#5aa6d8');
    wb.addGeometry(PRIM.cyl16, M(x, 1.55, z, 2.6, 0.03, 2.6), '#7cbde4');
    wb.addGeometry(PRIM.cyl16, M(x, 0.98, z, 3.0, 1.06, 3.0), '#cfe9f8');
    wb.addGeometry(PRIM.cyl16, M(x, 1.98, z, 1.58, 0.86, 1.58), '#d8eefa');
    // chorritos alrededor que saltan hacia el pedestal
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.2, rr = R - 0.9;
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      wb.addGeometry(PRIM.cyl6, M(px - Math.cos(a) * 0.25, 0.85, pz - Math.sin(a) * 0.25, 0.09, 0.95, 0.09, -a, 0, 0.45), '#e6f4fc'); // inclinado hacia el centro
    }
    // el chorro de arriba, en su propia malla para que suba y baje
    const jb = new Builder();
    jb.addGeometry(PRIM.cyl6, M(0, 0.7, 0, 0.13, 1.4, 0.13), '#eef8ff');
    jb.addGeometry(PRIM.cone8, M(0, 1.55, 0, 0.55, 0.4, 0.55), '#e2f2fc');
    const jet = new THREE.Mesh(jb.build(), waterMat());
    jet.position.set(x, 2.65, z);
    this._jet = jet;
  }
  // arbustos bajos a lo largo de una jardinera (at(t) da el punto con t de 0 a 1; len, el largo)
  shrubs(b, r, at, len) {
    for (let k = 0, n = Math.floor(len / 1.7); k <= n; k++) {
      if (r() > 0.75) continue;
      const [x, z] = at(k / n);
      b.addGeometry(PRIM.ico, M(x, 0.6, z, 1.1, 0.9, 1.1, k), r() < 0.2 ? '#d04f5d' : '#3f7d34');
    }
  }
  // letrero de pie amarillo de CNEL (de los que ponen en la vereda), con letras por los dos lados
  aframe(b, g, u, v, dir) {
    const f = this.f, [dx, dz] = [f.tx * dir[0] + f.nx * dir[1], f.tz * dir[0] + f.nz * dir[1]];
    const [x, z] = f.F(u, v), a = Math.atan2(dz, dx) + Math.PI / 2;
    for (const s of [-1, 1]) obx(b, x + dx * s * 0.22, 0, z + dz * s * 0.22, 1.2, 1.1, 0.05, a, COL.amarillo);
    obx(b, x, 1.05, z, 1.2, 0.08, 0.5, a, COL.amarillo);
    for (const s of [-1, 1]) g.add(this.h.put(this.h.sign('CNEL', 1, 0.42, { bg: '#f5c400', fg: '#1b3f8f' }), x + dx * s * 0.27, 0.72, z + dz * s * 0.27, dx * s, dz * s));
  }
  // carpa plegable de cuatro patas
  tent(b, u, v, col) {
    const f = this.f, [x, z] = f.F(u, v);
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = f.F(u + su * 1.4, v + sv * 1.4); b.addGeometry(PRIM.cyl6, M(px, 1.1, pz, 0.07, 2.2, 0.07), '#cfd2d4'); }
    obx(b, x, 2.2, z, 3, 0.25, 3, f.a, col);
    b.addGeometry(PRIM.cone4, M(x, 2.85, z, 4.2, 1, 4.2, -f.a + Math.PI / 4), col);
  }
}
