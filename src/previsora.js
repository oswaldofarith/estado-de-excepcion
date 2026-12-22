// El Edificio La Previsora, en la esquina de la 9 de Octubre y el Malecón Simón Bolívar: la torre más alta del centro
// (unos 133 m). Abajo, un zócalo de piedra crema de nueve pisos con una cuadrícula de ventanitas cuadradas y la planta
// baja de arcos, con su cornisa; arriba, la torre de vidrio verdoso espejado, partida en paños altos por pilastras crema
// que suben de corrido, con las esquinas de vidrio, y en lo alto una franja crema con una fila de ventanas en arco.
// Arte original y simplificado a partir de fotos: la huella es la de OpenStreetMap; la cantidad de paños, los pisos y
// las medidas de cada pieza son aproximadas.
import * as THREE from 'three';
import { Builder, PRIM, M, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';
import { NIGHT } from './fx.js';

const CREAM = '#e6dfcd', CREAM2 = '#d9d1bc', ROOF = '#8d9092';
const POD = 34, TOP = 118, CAP = 131, H = 133; // zócalo, fin de los paños de vidrio, franja de arcos y remate

function tex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let mats = null;
function materials() {
  if (mats) return mats;
  // vidrio: dos paños de 1,5 m por un piso de 3,6 m, con los parantes claros
  const glass = tex(128, 154, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#8fa79f'); gr.addColorStop(0.5, '#6d857e'); gr.addColorStop(1, '#7d958d');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, 0, w / 2, h);
    g.fillStyle = '#bdbba9';
    g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 4, h); g.fillRect(w / 2 - 2, 0, 4, h);
    g.fillStyle = 'rgba(40,50,48,0.35)'; g.fillRect(0, h * 0.82, w, 3);
  });
  // zócalo: piedra crema con una ventanita cuadrada cada 3,4 m
  const stone = tex(128, 128, (g, w, h) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.05)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1);
    g.fillStyle = '#cfc6b0'; g.fillRect(w * 0.31, h * 0.27, w * 0.38, h * 0.46);
    g.fillStyle = '#3b4247'; g.fillRect(w * 0.34, h * 0.3, w * 0.32, h * 0.4);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(w * 0.34, h * 0.3, w * 0.32, h * 0.08);
  });
  // planta baja: piedra almohadillada con un ventanal en arco cada 4,8 m
  const ground = tex(128, 200, (g, w, h) => {
    g.fillStyle = CREAM2; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < h; y += 14) g.fillRect(0, y, w, 2);
    const ax = w / 2, r = w * 0.24, top = h * 0.25;
    g.fillStyle = '#c6bca4'; g.beginPath(); g.moveTo(ax - r - 4, h); g.lineTo(ax - r - 4, top + r); g.arc(ax, top + r, r + 4, Math.PI, 0); g.lineTo(ax + r + 4, h); g.fill();
    g.fillStyle = '#2b3136'; g.beginPath(); g.moveTo(ax - r, h); g.lineTo(ax - r, top + r); g.arc(ax, top + r, r, Math.PI, 0); g.lineTo(ax + r, h); g.fill();
    g.fillStyle = '#7e8a8c'; g.fillRect(ax - 1, top + r, 2, h);
  });
  // la franja de arriba: crema con una ventana alta en arco cada 3 m
  const crown = tex(64, 256, (g, w, h) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
    const ax = w / 2, r = w * 0.22, top = h * 0.22, bot = h * 0.78;
    g.fillStyle = '#4b5b5a'; g.beginPath(); g.moveTo(ax - r, bot); g.lineTo(ax - r, top + r); g.arc(ax, top + r, r, Math.PI, 0); g.lineTo(ax + r, bot); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(ax - r, top + r, r, bot - top - r);
  });
  // de noche: algunas oficinas con luz y el resto a oscuras (16 paños × 16 pisos que se repiten)
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lit = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let fy = 0; fy < 16; fy++) {
      let on = rnd() < 0.35;
      for (let px = 0; px < 16; px++) {
        if (rnd() < 0.3) on = rnd() < 0.4; // oficinas de varios paños seguidos
        if (!on) continue;
        const k = 0.55 + rnd() * 0.45;
        g.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(236 * k)},${Math.round(196 * k)})`;
        g.fillRect(px * 16 + 1, fy * 16 + 2, 14, 11);
      }
    }
  });
  lit.repeat.set(1 / 8, 1 / 16);
  const glassMat = new THREE.MeshPhongMaterial({ map: glass, vertexColors: true, shininess: 90, specular: '#a9bdb8', emissive: '#ffe2a8', emissiveMap: lit, emissiveIntensity: 0 });
  mats = {
    glass: glassMat, glassTile: [3, 3.6],
    stone: new THREE.MeshLambertMaterial({ map: stone, vertexColors: true }), stoneTile: [3.4, 3.4],
    ground: new THREE.MeshLambertMaterial({ map: ground, vertexColors: true }), groundTile: [4.8, 7.5],
    crown: new THREE.MeshLambertMaterial({ map: crown, vertexColors: true }), crownTile: [3, CAP - TOP],
  };
  return mats;
}

const WHITE = new THREE.Color('#ffffff');
// un paño plano vertical de (a0, b0) a (a1, b1), de y0 a y1, con la cara hacia (nx, nz); UV en metros / baldosa
function face(b, a0, b0, a1, b1, y0, y1, nx, nz, [tw, th], u0 = 0) {
  if ((-(b1 - b0)) * nx + (a1 - a0) * nz < 0) { [a0, b0, a1, b1] = [a1, b1, a0, b0]; }
  const len = Math.hypot(a1 - a0, b1 - b0), base = b.count;
  b.vert(a0, y0, b0, nx, 0, nz, WHITE, u0 / tw, y0 / th);
  b.vert(a1, y0, b1, nx, 0, nz, WHITE, (u0 + len) / tw, y0 / th);
  b.vert(a1, y1, b1, nx, 0, nz, WHITE, (u0 + len) / tw, y1 / th);
  b.vert(a0, y1, b0, nx, 0, nz, WHITE, u0 / tw, y1 / th);
  b.quad(base, base + 1, base + 2, base + 3);
}
// las cuatro caras de un rectángulo de medio largo A y medio ancho B: [a0, b0, a1, b1, nx, nz, largo]
const sides = (A, B) => [[-A, -B, A, -B, 0, -1, 2 * A], [A, -B, A, B, 1, 0, 2 * B], [A, B, -A, B, 0, 1, 2 * A], [-A, B, -A, -B, -1, 0, 2 * B]];

export function buildPrevisora(lm, bd) {
  const m = materials(), ob = orientedBox(bd.p);
  const g = new THREE.Group(), solid = new Builder(), gl = new Builder(), st = new Builder(), gr = new Builder(), cr = new Builder();
  const A = ob.L / 2 - 0.3, B = ob.Wd / 2 - 0.3;
  // ---------- el zócalo ----------
  for (const [a0, b0, a1, b1, nx, nz] of sides(A, B)) {
    face(gr, a0, b0, a1, b1, 0, 7.5, nx, nz, m.groundTile);
    face(st, a0, b0, a1, b1, 8.3, POD - 1, nx, nz, m.stoneTile);
  }
  // cornisas: sobre la planta baja, al pie y en lo alto del zócalo
  solid.addGeometry(PRIM.box, M(0, 0.35, 0, 2 * A + 0.4, 0.7, 2 * B + 0.4), '#c9bfa8');
  solid.addGeometry(PRIM.box, M(0, 7.9, 0, 2 * A + 0.7, 0.8, 2 * B + 0.7), CREAM2);
  solid.addGeometry(PRIM.box, M(0, POD - 0.5, 0, 2 * A + 0.9, 1.0, 2 * B + 0.9), CREAM2);
  solid.addGeometry(PRIM.box, M(0, POD + 0.15, 0, 2 * A + 0.3, 0.3, 2 * B + 0.3), '#cbc2ad');
  // ---------- la torre de vidrio ----------
  const TA = A - 0.7, TB = B - 0.7, CORNER = 2.6;
  for (const [a0, b0, a1, b1, nx, nz, len] of sides(TA, TB)) {
    face(gl, a0, b0, a1, b1, POD, CAP, nx, nz, m.glassTile);
    // pilastras crema de corrido: las dos de afuera, más anchas, y las del medio que parten los paños
    const nb = len > 40 ? 6 : 4, outerW = 1.5, innerW = 0.9;
    const span = len - 2 * CORNER - 2 * outerW, bay = (span - (nb - 1) * innerW) / nb;
    const tx = (a1 - a0) / len, tz = (b1 - b0) / len, ry = Math.atan2(-tz, tx);
    const P = (s, d) => [a0 + tx * s + nx * d, b0 + tz * s + nz * d];
    const pil = (s, w) => { const [x, z] = P(s, 0.22); solid.addGeometry(PRIM.box, M(x, (POD + CAP) / 2, z, w, CAP - POD, 0.45, ry), CREAM); };
    pil(CORNER + outerW / 2, outerW);
    pil(len - CORNER - outerW / 2, outerW);
    for (let k = 1; k < nb; k++) pil(CORNER + outerW + k * bay + (k - 0.5) * innerW, innerW);
    // la franja de arriba con sus ventanas en arco, entre las pilastras de afuera
    const [c0x, c0z] = P(CORNER, 0.12), [c1x, c1z] = P(len - CORNER, 0.12);
    face(cr, c0x, c0z, c1x, c1z, TOP, CAP, nx, nz, m.crownTile, CORNER);
    // el arranque de cada paño de vidrio: una cornisita crema
    for (let k = 0; k < nb; k++) {
      const s = CORNER + outerW + k * (bay + innerW) + bay / 2, [x, z] = P(s, 0.25);
      solid.addGeometry(PRIM.box, M(x, POD + 1.2, z, bay, 0.5, 0.5, ry), CREAM2);
    }
  }
  // remate: cornisa, pretil y techo
  solid.addGeometry(PRIM.box, M(0, CAP + 0.4, 0, 2 * TA + 0.8, 0.8, 2 * TB + 0.8), CREAM2);
  solid.addGeometry(PRIM.box, M(0, CAP + 1.3, 0, 2 * TA + 0.2, 1.0, 2 * TB + 0.2), CREAM);
  solid.addGeometry(PRIM.box, M(0, CAP + 0.6, 0, 2 * TA - 1, 1.0, 2 * TB - 1), ROOF);
  // casetas de máquinas y antenas en la azotea
  solid.addGeometry(PRIM.box, M(-TA * 0.3, H + 1.6, 0, TA * 0.6, 3.2, TB * 0.7), '#bdb8aa');
  solid.addGeometry(PRIM.box, M(TA * 0.45, H + 1.0, -TB * 0.2, 5, 2, 4), '#a9a59a');
  solid.addGeometry(PRIM.cyl8, M(-TA * 0.3, H + 9, 0, 0.25, 12, 0.25), '#cfd3d6');
  // ---------- mallas ----------
  const own = (o) => { o.userData.own = false; return o; };
  g.add(lm.mesh(solid));
  g.add(own(new THREE.Mesh(gl.build(), m.glass)));
  g.add(own(new THREE.Mesh(st.build(), m.stone)));
  g.add(own(new THREE.Mesh(gr.build(), m.ground)));
  g.add(own(new THREE.Mesh(cr.build(), m.crown)));
  for (const o of g.children) { o.castShadow = !lm.lowSpec; o.receiveShadow = !lm.lowSpec; }
  // de noche, la torre se enciende un poco (oficinas con luz)
  if (!buildPrevisora.anim) { buildPrevisora.anim = true; lm.anim.push(() => { m.glass.emissiveIntensity = NIGHT.value * 0.85; }); }
  g.position.set(ob.cx, heightAt(ob.cx, ob.cz), ob.cz);
  g.rotation.y = Math.atan2(-ob.uz, ob.ux);
  return g;
}
