// El Palacio Municipal de Guayaquil, en el Malecón Simón Bolívar, entre la 10 de Agosto y la Plaza de la Administración.
// Gris con molduras blancas: portales en la planta baja, columnas gigantes en los dos pisos de arriba, balaustrada con
// jarrones en el techo, cuatro torres redondas en las esquinas con cúpulas de escamas pizarra, el pasaje central de norte
// a sur con su bóveda de vidrio y, en los dos extremos del pasaje, el arco con columnas pareadas, el frontón
// «HONOR Y PATRIA» y las águilas del ático. De noche, los focos lo bañan de azul, como en las fotos.
// Arte original y simplificado a partir de fotos: las medidas de cada pieza son aproximadas; la huella es la de OpenStreetMap.
import * as THREE from 'three';
import { Builder, PRIM, M, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';
import { floodlight } from './noche.js';

const WALL = '#a7aaa8', PIL = '#b9bbb8', TRIM = '#eceae4', BASE = '#8c8f8d', DARK = '#262a2e', IRON = '#1b1d20', DOOR = '#3d3128';
const BRONZE = '#4a4538', GOLD = '#c8a24c', SLATE = '#b4bbbf';
// la luz azul de los focos de noche
export const PALACIO_BLUE = new THREE.Color(0.36, 0.64, 1.6);

const glassMat = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.5, shininess: 90, specular: '#ffffff', depthWrite: false, side: THREE.DoubleSide });

// ---------- piezas que se repiten (se arman una sola vez) ----------
const cache = {};
// tímpano de arco: el bloque entre dos pilares de los portales, con el medio punto recortado
function spandrelGeo(P, r, H, depth) {
  const k = `sp${P.toFixed(2)}`;
  if (cache[k]) return cache[k];
  const s = new THREE.Shape();
  s.moveTo(-P / 2, 0); s.lineTo(-r, 0);
  for (let i = 1; i < 12; i++) { const a = Math.PI - (i / 12) * Math.PI; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  s.lineTo(r, 0); s.lineTo(P / 2, 0); s.lineTo(P / 2, H); s.lineTo(-P / 2, H); s.lineTo(-P / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return (cache[k] = g);
}
// el frente del pabellón del pasaje: un bloque con el gran arco de medio punto
function archBlockGeo() {
  if (cache.arch) return cache.arch;
  const s = new THREE.Shape(), r = 3.7, yS = 9.2;
  s.moveTo(-9.5, 0); s.lineTo(-r, 0); s.lineTo(-r, yS);
  for (let i = 1; i < 16; i++) { const a = Math.PI - (i / 16) * Math.PI; s.lineTo(Math.cos(a) * r, yS + Math.sin(a) * r); }
  s.lineTo(r, yS); s.lineTo(r, 0); s.lineTo(9.5, 0); s.lineTo(9.5, 17.4); s.lineTo(-9.5, 17.4); s.lineTo(-9.5, 0);
  return (cache.arch = new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: false, curveSegments: 1 }));
}
function triGeo(w, h, depth) {
  const k = `tri${w}_${h}_${depth}`;
  if (cache[k]) return cache[k];
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return (cache[k] = g);
}
const capGeo = () => cache.cap || (cache.cap = new THREE.CylinderGeometry(0.72, 0.5, 1, 8)); // capitel corintio (simplificado)
const ringGeo = () => cache.ring || (cache.ring = new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 1, true));
const halfRingGeo = () => cache.hr || (cache.hr = new THREE.TorusGeometry(4.5, 0.09, 4, 12, Math.PI));
// perfil de la cúpula (radio, altura) de la base a la linterna
const DOME_PROFILE = [[1, 0], [0.99, 0.12], [0.95, 0.3], [0.86, 0.48], [0.72, 0.65], [0.54, 0.8], [0.34, 0.91], [0.18, 0.97]];
function domeGeo() {
  if (cache.dome) return cache.dome;
  return (cache.dome = new THREE.LatheGeometry(DOME_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 20));
}
function ribGeo(k) {
  const key = 'rib' + k;
  if (cache[key]) return cache[key];
  return (cache[key] = new THREE.LatheGeometry(DOME_PROFILE.map(([r, y]) => new THREE.Vector2(r * 1.02 + 0.004, y + 0.004)), 1, (k / 8) * Math.PI * 2, 0.035));
}
// escamas de pizarra de las cúpulas
let domeMat = null;
function getDomeMat() {
  if (domeMat) return domeMat;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#aab2b7'; x.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) for (let i = -1; i < 9; i++) {
    const cx = i * 16 + (r % 2 ? 8 : 0), cy = r * 16;
    x.fillStyle = (r + i) % 3 ? '#c4cacd' : '#b6bdc1';
    x.beginPath(); x.arc(cx, cy, 8, 0, Math.PI); x.fill();
    x.strokeStyle = '#7d868c'; x.lineWidth = 1.5;
    x.beginPath(); x.arc(cx, cy, 8, 0, Math.PI); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(12, 4);
  t.colorSpace = THREE.SRGBColorSpace;
  return (domeMat = new THREE.MeshLambertMaterial({ map: t }));
}
// letreros tallados (texto oscuro sobre piedra clara)
const textMats = new Map();
function carvedText(text, w, h, bg = '#e2e0d9', fg = '#3b3b38', font = 'bold 74px Georgia, serif') {
  if (textMats.has(text)) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), textMats.get(text)); m.userData.text = true; return m; }
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 1024, 128);
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 512, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  textMats.set(text, new THREE.MeshLambertMaterial({ map: t }));
  return carvedText(text, w, h, bg, fg, font);
}

// el marco del palacio a partir de la huella: x local hacia el Malecón (este), z local hacia el sur
export function palacioFrame(p) {
  const ob = orientedBox(p);
  const opts = [[ob.ux, ob.uz, ob.L, ob.Wd], [-ob.ux, -ob.uz, ob.L, ob.Wd], [-ob.uz, ob.ux, ob.Wd, ob.L], [ob.uz, -ob.ux, ob.Wd, ob.L]];
  let best = opts[0];
  for (const o of opts) if (o[0] > best[0]) best = o;
  const [ex, ez, D, W] = best;
  const P = (x, z) => [ob.cx + ex * x - ez * z, ob.cz + ez * x + ex * z];
  return { cx: ob.cx, cz: ob.cz, ry: Math.atan2(-ez, ex), hx: D / 2 - 0.3, hz: W / 2 - 0.3, P };
}

export function buildPalacio(lm, bd) {
  const F = palacioFrame(bd.p), lo = !!lm.lowSpec;
  const { hx, hz } = F;
  const b = new Builder(), dome = new Builder(), gl = new Builder();
  const g = new THREE.Group();
  const pw = 9; // ancho del pasaje
  const box = (x0, x1, y0, y1, z0, z1, c) => b.addGeometry(PRIM.box, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), c);

  // una fachada: plano a distancia d del centro, mirando hacia (nx, nz); s corre a lo largo, o hacia afuera
  const face = (nx, nz, d, s0, s1, opt = {}) => {
    const tx = nz, tz = -nx, ryf = Math.atan2(nx, nz);
    const at = (s, o) => [nx * (d + o) + tx * s, nz * (d + o) + tz * s];
    const Bx = (s, y0, y1, o0, o1, w, c) => { const [x, z] = at(s, (o0 + o1) / 2); b.addGeometry(PRIM.box, M(x, (y0 + y1) / 2, z, w, y1 - y0, o1 - o0, ryf), c); };
    const len = s1 - s0, mid = (s0 + s1) / 2;
    const n = Math.max(1, Math.round(len / 4.6)), P = len / n;
    const skip = (s) => (opt.skip || []).some(([a, c]) => s > a && s < c);
    // bandas corridas: zócalo, cornisa del primer piso, arquitrabe, cornisa y balaustrada del techo
    Bx(mid, 7.5, 8.3, 0, 0.45, len, TRIM);
    Bx(mid, 19.0, 19.7, 0, 0.3, len, TRIM);
    Bx(mid, 20.7, 21.5, -0.2, 0.9, len + 0.6, TRIM);
    if (opt.roof !== false) {
      Bx(mid, 21.5, 21.8, -0.6, 0.15, len, TRIM);
      Bx(mid, 22.6, 22.85, -0.65, 0.2, len, TRIM);
      if (lo) Bx(mid, 21.8, 22.6, -0.45, 0.0, len, PIL);
      else for (let s = s0 + 0.35; s < s1 - 0.2; s += 0.55) Bx(s, 21.8, 22.6, -0.32, -0.12, 0.17, TRIM);
    }
    // ejes de los vanos
    for (let j = 0; j <= n; j++) {
      const sB = s0 + j * P;
      if (skip(sB - 0.5) && skip(sB + 0.5)) continue;
      if (opt.arcade) {
        Bx(sB, 0, 0.8, -0.55, 0.5, 1.6, BASE);
        Bx(sB, 0.8, 4.9, -0.45, 0.45, 1.35, WALL);
        Bx(sB, 4.7, 5.0, -0.55, 0.52, 1.55, TRIM);
      }
      if (opt.upper !== false) {
        Bx(sB, 8.3, 8.8, 0, 0.42, 1.05, TRIM);
        Bx(sB, 8.8, 18.5, 0, 0.32, 0.85, PIL);
        Bx(sB, 18.5, 19.0, 0, 0.45, 1.15, TRIM);
      }
      if (opt.roof !== false) {
        Bx(sB, 21.5, 23.0, -0.5, 0.2, 0.75, TRIM);
        if (opt.urns) {
          const [x, z] = at(sB, -0.15);
          b.addGeometry(PRIM.box, M(x, 23.15, z, 0.5, 0.3, 0.5, ryf), TRIM);
          b.addGeometry(lo ? PRIM.ico : PRIM.sphere, M(x, 23.75, z, 0.62, 0.8, 0.62), TRIM);
          b.addGeometry(PRIM.cyl6, M(x, 24.3, z, 0.22, 0.35, 0.22), TRIM);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const c = s0 + (i + 0.5) * P;
      if (skip(c)) continue;
      // planta baja: portales con arcos (o vitrinas en el pasaje)
      if (opt.arcade) {
        const [x, z] = at(c, 0);
        b.addGeometry(spandrelGeo(P, (P - 1.35) / 2, 2.6, 0.8), M(x, 4.9, z, 1, 1, 1, ryf), WALL);
        Bx(c, 6.05, 7.3, 0.25, 0.55, 0.55, TRIM);
        Bx(c, 0, 3.7, -3.5, -3.38, 1.8, DOOR);
        Bx(c, 4.0, 5.2, -3.5, -3.4, 1.8, DARK);
      } else {
        Bx(c, 0.6, 4.6, 0, 0.08, P - 1.7, DARK);
        Bx(c, 4.6, 4.95, 0, 0.25, P - 1.2, TRIM);
      }
      if (opt.upper === false) continue;
      // piso noble: ventana alta con balcón; las alternas, con frontoncito
      Bx(c, 9.4, 13.2, 0, 0.06, 1.9, DARK);
      Bx(c - 1.08, 9.3, 13.3, 0, 0.18, 0.26, TRIM);
      Bx(c + 1.08, 9.3, 13.3, 0, 0.18, 0.26, TRIM);
      Bx(c, 13.3, 13.65, 0, 0.42, 2.7, TRIM);
      if (i % 2 === 0) { const [x, z] = at(c, 0.2); b.addGeometry(triGeo(2.7, 0.75, 0.4), M(x, 13.65, z, 1, 1, 1, ryf), TRIM); }
      if (opt.balcony) {
        Bx(c, 9.0, 9.3, 0, 1.0, 2.9, TRIM);
        Bx(c, 10.15, 10.3, 0.82, 1.0, 2.9, TRIM);
        if (!lo) for (let k = 0; k < 5; k++) Bx(c - 1.2 + k * 0.6, 9.3, 10.15, 0.85, 0.97, 0.14, TRIM);
        for (const e of [-1, 1]) { const [x, z] = at(c + e * 1.38, 0.91); b.addGeometry(PRIM.ico, M(x, 10.55, z, 0.34, 0.34, 0.34), TRIM); }
      }
      // segundo piso
      Bx(c, 14.8, 17.6, 0, 0.06, 1.7, DARK);
      Bx(c, 14.55, 14.8, 0, 0.3, 2.2, TRIM);
      Bx(c, 17.6, 17.9, 0, 0.3, 2.3, TRIM);
    }
  };

  // ---------- masas: dos alas a los lados del pasaje; la planta baja va metida 3.5 m (los portales) ----------
  const LOG = 10; // media loggia de columnas gigantes hacia el Malecón
  for (const sd of [-1, 1]) {
    const xa = sd > 0 ? pw / 2 : -hx, xb = sd > 0 ? hx : -pw / 2;
    const xi0 = sd > 0 ? pw / 2 : -hx + 3.5, xi1 = sd > 0 ? hx - 3.5 : -pw / 2;
    box(xi0, xi1, 0, 7.5, -hz + 3.5, hz - 3.5, WALL);
    // arriba, en cruz, para que las esquinas no asomen fuera de las torres redondas
    const zc = hz - 4.6;
    if (sd > 0) {
      box(xa, hx - 4.6, 7.5, 21.5, -hz, hz, WALL);
      box(hx - 4.6, hx - 3.2, 7.5, 21.5, -zc, zc, WALL);
      box(hx - 3.2, hx, 7.5, 21.5, -zc, -LOG, WALL);
      box(hx - 3.2, hx, 7.5, 21.5, LOG, zc, WALL);
      box(hx - 3.2, hx, 7.5, 8.3, -LOG, LOG, TRIM);
      box(hx - 3.2, hx, 19.0, 21.5, -LOG, LOG, WALL);
    } else {
      box(-hx + 4.6, xb, 7.5, 21.5, -hz, hz, WALL);
      box(-hx, -hx + 4.6, 7.5, 21.5, -zc, zc, WALL);
    }
    box(xa + 0.6, xb - 0.6, 21.5, 21.7, -hz + 0.6, hz - 0.6, '#7c8082'); // techo
  }
  // ---------- fachadas ----------
  const tm = 10.2; // espacio que ocupan las torres de las esquinas
  const full = { arcade: true, balcony: true, urns: true };
  face(1, 0, hx, -hz + tm, -LOG, full); // Malecón, a los dos lados de la loggia
  face(1, 0, hx, LOG, hz - tm, full);
  face(1, 0, hx, -LOG, LOG, { arcade: true, upper: false, urns: true }); // bajo la loggia, solo los portales
  face(-1, 0, hx, -hz + tm, hz - tm, full); // calle Pichincha
  for (const n of [-1, 1]) { // plaza (norte) y 10 de Agosto (sur), a los lados del pabellón del pasaje
    face(0, n, hz, -hx + tm, -9.7, full);
    face(0, n, hz, 9.7, hx - tm, full);
  }
  face(-1, 0, -pw / 2, -hz + 2, hz - 2, { roof: false }); // las dos caras del pasaje
  face(1, 0, -pw / 2, -hz + 2, hz - 2, { roof: false });

  // ---------- la loggia del Malecón: columnas gigantes, balaustrada y la pared de atrás con ventanas ----------
  {
    const nC = 8;
    for (let k = 0; k < nC; k++) {
      const z = -LOG + 0.9 + (k * (2 * LOG - 1.8)) / (nC - 1), x = hx - 0.8;
      b.addGeometry(PRIM.box, M(x, 8.55, z, 1.2, 0.5, 1.2), TRIM);
      b.addGeometry(PRIM.cyl12, M(x, 13.6, z, 1.0, 9.6, 1.0), '#c3c4c0');
      b.addGeometry(capGeo(), M(x, 18.75, z, 1.05, 0.5, 1.05), TRIM);
      if (k < nC - 1) {
        const zm = z + (2 * LOG - 1.8) / (nC - 1) / 2, w = (2 * LOG - 1.8) / (nC - 1) - 1.0;
        box(x - 0.15, x + 0.15, 9.45, 9.6, zm - w / 2, zm + w / 2, TRIM);
        if (!lo) for (let q = -2; q <= 2; q++) box(x - 0.07, x + 0.07, 8.3, 9.45, zm + q * 0.42 - 0.07, zm + q * 0.42 + 0.07, TRIM);
        // ventanas de la pared del fondo (dos pisos)
        box(hx - 3.26, hx - 3.18, 9.6, 13.4, zm - 0.9, zm + 0.9, DARK);
        box(hx - 3.26, hx - 3.18, 14.8, 17.6, zm - 0.8, zm + 0.8, DARK);
      }
    }
    box(hx - 3.2, hx - 3.0, 8.3, 19.0, -LOG, -LOG + 0.6, PIL);
    box(hx - 3.2, hx - 3.0, 8.3, 19.0, LOG - 0.6, LOG, PIL);
    // escudo de la ciudad sobre la loggia (aproximado: óvalo celeste con borde dorado)
    box(hx - 1.6, hx - 0.8, 21.5, 23.2, -2.4, 2.4, TRIM);
    b.addGeometry(PRIM.sphere, M(hx - 0.7, 24.2, 0, 0.4, 2.4, 2.0), GOLD);
    b.addGeometry(PRIM.sphere, M(hx - 0.55, 24.2, 0, 0.3, 2.0, 1.6), '#5fb3e6');
  }

  // ---------- torres de las esquinas: columnas gigantes en curva, tambor, cúpula de escamas y linterna ----------
  const R = 5.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * (hx - 4.6), cz = sz * (hz - 4.6), th = Math.atan2(sz, sx);
    const cyl = (r, y0, y1, c, geo = PRIM.cyl16) => b.addGeometry(geo, M(cx, (y0 + y1) / 2, cz, r * 2, y1 - y0, r * 2), c);
    cyl(R + 0.25, 0, 0.9, BASE);
    cyl(R, 0.9, 21.5, WALL);
    cyl(R + 0.35, 7.5, 8.3, TRIM);
    cyl(R + 0.25, 19.0, 19.7, TRIM);
    cyl(R + 0.8, 20.7, 21.5, TRIM);
    const rad = (a, r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    const radRy = (a) => Math.atan2(Math.cos(a), Math.sin(a)); // z local hacia afuera
    for (let k = 0; k < 5; k++) {
      const a = th - Math.PI / 4 - 0.15 + (k * (Math.PI / 2 + 0.3)) / 4;
      const [x, z] = rad(a, R + 0.55);
      b.addGeometry(PRIM.box, M(x, 8.55, z, 1.1, 0.5, 1.1, radRy(a)), TRIM);
      b.addGeometry(PRIM.cyl8, M(x, 13.65, z, 0.95, 9.7, 0.95), '#c3c4c0');
      b.addGeometry(capGeo(), M(x, 18.75, z, 1.0, 0.5, 1.0), TRIM);
      if (k < 4) {
        const am = a + (Math.PI / 2 + 0.3) / 8, [wx, wz] = rad(am, R + 0.02), ry = radRy(am);
        b.addGeometry(PRIM.box, M(wx, 11.3, wz, 1.6, 3.8, 0.1, ry), DARK);
        b.addGeometry(PRIM.box, M(wx, 13.45, wz, 2.2, 0.35, 0.4, ry), TRIM);
        b.addGeometry(PRIM.box, M(wx, 16.2, wz, 1.4, 2.6, 0.1, ry), DARK);
        b.addGeometry(PRIM.box, M(wx, 2.6, wz, 1.9, 4.6, 0.1, ry), DOOR);
        b.addGeometry(PRIM.box, M(wx, 5.1, wz, 2.3, 0.4, 0.35, ry), TRIM);
      }
    }
    // balaustrada alrededor del tambor y jarrones
    cyl(R + 0.45, 21.5, 21.8, TRIM);
    b.addGeometry(ringGeo(), M(cx, 22.72, cz, (R + 0.45) * 2, 0.25, (R + 0.45) * 2), TRIM);
    if (lo) b.addGeometry(ringGeo(), M(cx, 22.2, cz, (R + 0.3) * 2, 0.8, (R + 0.3) * 2), PIL);
    else {
      const nb = Math.round((2 * Math.PI * (R + 0.3)) / 0.6);
      for (let k = 0; k < nb; k++) { const a = (k / nb) * Math.PI * 2, [x, z] = rad(a, R + 0.3); b.addGeometry(PRIM.box, M(x, 22.2, z, 0.17, 0.8, 0.17, radRy(a)), TRIM); }
    }
    for (let k = 0; k < 3; k++) {
      const a = th - Math.PI / 4 + (k * Math.PI) / 4, [x, z] = rad(a, R + 0.3);
      b.addGeometry(PRIM.box, M(x, 23.1, z, 0.5, 0.3, 0.5), TRIM);
      b.addGeometry(lo ? PRIM.ico : PRIM.sphere, M(x, 23.7, z, 0.62, 0.8, 0.62), TRIM);
    }
    // tambor con ventanas ovaladas
    const rd = R - 0.9;
    cyl(rd, 21.5, 24.4, WALL);
    cyl(rd + 0.3, 24.2, 24.7, TRIM);
    for (let k = 0; k < 6; k++) {
      const a = th + (k / 6) * Math.PI * 2, [x, z] = rad(a, rd + 0.02);
      b.addGeometry(PRIM.box, M(x, 23.0, z, 0.9, 1.3, 0.1, radRy(a)), DARK);
      b.addGeometry(PRIM.box, M(x, 23.0, z, 1.2, 1.6, 0.06, radRy(a)), TRIM);
    }
    // cúpula de escamas, con nervios blancos y lucarnas
    const dh = 6.6;
    dome.addGeometry(domeGeo(), M(cx, 24.7, cz, rd, dh, rd), SLATE, true);
    for (let k = 0; k < 8; k++) b.addGeometry(ribGeo(k), M(cx, 24.7, cz, rd, dh, rd), TRIM);
    for (let k = 0; k < 4; k++) {
      const a = th + Math.PI / 8 + (k * Math.PI) / 2, r = rd * 0.8, [x, z] = rad(a, r);
      b.addGeometry(PRIM.box, M(x, 24.7 + dh * 0.45, z, 0.9, 1.1, 0.6, radRy(a), -0.5), TRIM);
      const [x2, z2] = rad(a, r + 0.28);
      b.addGeometry(PRIM.box, M(x2, 24.7 + dh * 0.45, z2, 0.55, 0.7, 0.1, radRy(a), -0.5), DARK);
    }
    // linterna
    const yl = 24.7 + dh * 0.96;
    cyl(1.0, yl, yl + 1.7, TRIM, PRIM.cyl8);
    for (let k = 0; k < 4; k++) { const a = th + (k * Math.PI) / 2, [x, z] = rad(a, 1.0); b.addGeometry(PRIM.box, M(x, yl + 0.85, z, 0.5, 1.0, 0.08, radRy(a)), DARK); }
    b.addGeometry(PRIM.hemi, M(cx, yl + 1.7, cz, 2.1, 1.1, 2.1), SLATE);
    b.addGeometry(PRIM.cyl6, M(cx, yl + 3.0, cz, 0.14, 1.6, 0.14), GOLD);
    b.addGeometry(PRIM.ico, M(cx, yl + 3.85, cz, 0.35, 0.35, 0.35), GOLD);
  }

  // ---------- el pasaje: bóveda de vidrio con arcos de hierro, piso de piedra ----------
  {
    const z0 = -hz + 1.8, z1 = hz - 1.8, L = z1 - z0;
    const vault = new THREE.CylinderGeometry(pw / 2, pw / 2, L, 14, 1, true, Math.PI / 2, Math.PI);
    gl.addGeometry(vault, M(0, 21.5, 0, 1, 1, 1, 0, Math.PI / 2), '#cfe6ef');
    vault.dispose();
    const na = Math.round(L / 3.6);
    for (let k = 0; k <= na; k++) b.addGeometry(halfRingGeo(), M(0, 21.5, z0 + (k * L) / na), IRON);
    box(-0.12, 0.12, 25.9, 26.1, z0, z1, IRON);
    for (const e of [-1, 1]) box(e * pw / 2 - 0.15, e * pw / 2 + 0.15, 21.4, 21.7, z0, z1, IRON);
    box(-pw / 2, pw / 2, 0, 0.06, -hz, hz, '#cbc4b4');
    // faroles del pasaje
    for (let z = z0 + 4; z < z1 - 2; z += 8) box(-0.1, 0.1, 6.5, 8.0, z - 0.1, z + 0.1, IRON);
  }

  // ---------- los pabellones del pasaje: arco triunfal, columnas pareadas, frontón y ático con águilas ----------
  const eagle = (x, y, z, ry) => {
    b.addGeometry(PRIM.box, M(x, y + 0.25, z, 1.3, 0.5, 1.3, ry), TRIM);
    b.addGeometry(PRIM.ico, M(x, y + 1.15, z, 0.9, 1.4, 0.8, ry), TRIM);
    const fx = Math.sin(ry), fz = Math.cos(ry), rx = Math.cos(ry), rz = -Math.sin(ry);
    b.addGeometry(PRIM.ico, M(x + fx * 0.3, y + 2.0, z + fz * 0.3, 0.5, 0.5, 0.55, ry), TRIM);
    b.addGeometry(PRIM.cone4, M(x + fx * 0.65, y + 1.95, z + fz * 0.65, 0.16, 0.35, 0.16, ry, Math.PI / 2), GOLD);
    for (const e of [-1, 1]) b.addGeometry(PRIM.box, M(x + rx * e * 1.0, y + 1.75, z + rz * e * 1.0, 1.9, 0.75, 0.12, ry, 0, e * 0.55), TRIM);
  };
  const pavilion = (sg, text) => {
    const nx = 0, nz = sg, tx = nz, tz = -nx, ryf = Math.atan2(nx, nz), d = hz;
    const at = (s, o) => [nx * (d + o) + tx * s, nz * (d + o) + tz * s];
    const Bx = (s, y0, y1, o0, o1, w, c) => { const [x, z] = at(s, (o0 + o1) / 2); b.addGeometry(PRIM.box, M(x, (y0 + y1) / 2, z, w, y1 - y0, o1 - o0, ryf), c); };
    const [ax, az] = at(0, 0);
    b.addGeometry(archBlockGeo(), M(ax, 0, az, 1, 1, 1, ryf), WALL);
    for (const e of [-1, 1]) Bx(e * 6.65, 0, 0.9, 0, 1.95, 5.9, BASE);
    // arquivolta y clave
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI - (k / 10) * Math.PI, [x, z] = at(Math.cos(a) * 4.05, 1.85);
      b.addGeometry(PRIM.box, M(x, 9.2 + Math.sin(a) * 4.05, z, 1.25, 0.55, 0.25, ryf, 0, a - Math.PI / 2), TRIM);
    }
    Bx(0, 12.6, 14.1, 1.8, 2.15, 1.0, TRIM);
    for (const e of [-1, 1]) Bx(e * 3.85, 8.8, 9.35, 1.8, 2.05, 0.9, TRIM);
    // ángeles recostados sobre el arco (relieve simplificado)
    for (const e of [-1, 1]) {
      const [x, z] = at(e * 2.6, 2.05);
      b.addGeometry(PRIM.sphere, M(x, 14.5, z, 2.2, 0.6, 0.3, ryf, 0, e * 0.4), TRIM); // cuerpo, tendido sobre la curva
      const [hx2, hz2] = at(e * 1.4, 1.95);
      b.addGeometry(PRIM.sphere, M(hx2, 15.0, hz2, 0.5, 0.5, 0.3, ryf), TRIM);
      const [wx, wz] = at(e * 3.0, 1.9);
      b.addGeometry(PRIM.sphere, M(wx, 15.3, wz, 1.0, 1.9, 0.16, ryf, 0, e * 0.6), TRIM); // ala
    }
    // reja de hierro en el arco (el pasaje se ve detrás)
    for (let s = -3.45; s <= 3.46; s += 0.3) Bx(s, 0, 8.9, 0.86, 0.94, 0.06, IRON);
    for (const y of [0.4, 4.4, 8.9]) Bx(0, y - 0.06, y + 0.06, 0.84, 0.96, 7.4, IRON);
    for (let k = 1; k < 8; k++) {
      const a = (k / 8) * Math.PI, [x, z] = at(Math.cos(a) * 1.8, 0.9);
      b.addGeometry(PRIM.box, M(x, 9.2 + Math.sin(a) * 1.8, z, 3.6, 0.07, 0.07, ryf, 0, a), IRON);
    }
    // pedestales y columnas pareadas
    for (const s of [-7.6, -5.2, 5.2, 7.6]) {
      Bx(s, 0, 3.2, 1.8, 3.4, 1.6, PIL);
      Bx(s, 3.0, 3.35, 1.75, 3.5, 1.8, TRIM);
      const [x, z] = at(s, 2.6);
      b.addGeometry(PRIM.box, M(x, 3.6, z, 1.4, 0.5, 1.4, ryf), TRIM);
      b.addGeometry(PRIM.cyl12, M(x, 10.05, z, 1.2, 12.4, 1.2), '#d2d2cd');
      b.addGeometry(capGeo(), M(x, 16.6, z, 1.3, 0.7, 1.3), TRIM);
    }
    // entablamento, frontón y ático
    Bx(0, 17.0, 17.8, 0, 3.6, 19.8, TRIM);
    Bx(0, 17.8, 18.9, 0, 3.4, 19.4, PIL);
    Bx(0, 18.9, 19.6, -0.2, 3.95, 20.6, TRIM);
    {
      const [x, z] = at(0, 2.4);
      b.addGeometry(triGeo(19.2, 3.9, 2.2), M(x, 19.6, z, 1, 1, 1, ryf), PIL);
      const sl = Math.atan2(4.3, 10.3), ln = Math.hypot(10.3, 4.3);
      for (const e of [-1, 1]) {
        const [x2, z2] = at(e * 5.15, 3.6);
        b.addGeometry(PRIM.box, M(x2, 19.6 + 2.15 + 0.2, z2, ln, 0.55, 0.75, ryf, 0, -e * sl), TRIM);
      }
    }
    if (text) {
      const t = carvedText('HONOR Y PATRIA', 9.2, 1.15, '#bdbfbc', '#2f3133');
      const [x, z] = at(0, 3.53);
      t.position.set(x, 20.55, z);
      t.rotation.y = ryf;
      g.add(t);
    }
    Bx(0, 19.6, 23.2, -2.5, 0.6, 13.0, WALL);
    Bx(0, 23.2, 23.6, -2.7, 0.8, 13.4, TRIM);
    for (const e of [-1, 1]) { const [x, z] = at(e * 6.0, 0.1); eagle(x, 23.6, z, ryf); }
    // acroteras en las esquinas del frontón
    for (const e of [-1, 1]) {
      const [x, z] = at(e * 9.8, 3.2);
      b.addGeometry(PRIM.box, M(x, 19.95, z, 0.7, 0.7, 0.7, ryf), TRIM);
      b.addGeometry(lo ? PRIM.ico : PRIM.sphere, M(x, 20.7, z, 0.6, 0.85, 0.6), TRIM);
    }
    // asta con la bandera de la ciudad (celeste y blanco) sobre el ático
    const [fx, fz] = at(0, -1.0);
    b.addGeometry(PRIM.cyl6, M(fx, 27.6, fz, 0.18, 8, 0.18), '#d0d0d0');
    for (let k = 0; k < 5; k++) b.addGeometry(PRIM.box, M(fx + tx * 1.6, 31.0 - k * 0.4, fz + tz * 1.6, 3, 0.4, 0.05, ryf), k % 2 ? '#ffffff' : '#5fb3e6');
  };
  pavilion(-1, true); // hacia la Plaza de la Administración
  pavilion(1, false); // hacia la 10 de Agosto

  g.add(lm.mesh(b));
  g.add(lm.mesh(dome, getDomeMat()));
  const glass = lm.mesh(gl, glassMat);
  glass.castShadow = false;
  glass.userData.noFlood = true;
  g.add(glass);
  g.position.set(F.cx, heightAt(F.cx, F.cz), F.cz);
  g.rotation.y = F.ry;
  floodlight(g, PALACIO_BLUE); // de noche, los focos lo bañan de azul
  return g;
}
