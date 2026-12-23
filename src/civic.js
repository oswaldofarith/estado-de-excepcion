// Arquitectura de iglesias, colegios y universidades, y la cerca con letrero de cada campus.
import * as THREE from 'three';
import { PRIM, M, orientedBox } from './geom.js';
import { edgesNear, distToEdge } from './graph.js';

const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
const CHURCH_WALL = ['#f3eee2', '#efe3c4', '#f6f1e6', '#e9dcc0', '#f2e8d0'];
const CHURCH_ROOF = ['#9c5a43', '#8c4a3a', '#7d7a74', '#a8664a'];

// techo a dos aguas sobre una caja orientada: prisma triangular de largo 1
const GABLE = (() => {
  const g = new THREE.BufferGeometry();
  const v = [
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, // faldón norte
    0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, // faldón sur
    -0.5, 0, 0.5, -0.5, 0, -0.5, -0.5, 1, 0, // hastial oeste
    0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0, // hastial este
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6, 8, 10, 9, 11, 13, 12]);
  g.computeVertexNormals();
  return g;
})();

function inFlat(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}
// ¿el punto cae en la calzada de una calle manejable?
function onRoad(x, z) {
  for (const e of edgesNear(x, z, 14)) if (e.drive && distToEdge(e, x, z).d < (e.w || 6) / 2 + 0.6) return true;
  return false;
}

// Iglesia: nave con techo a dos aguas y campanario con cruz en el frente.
// La huella del mapa sigue siendo la que choca; el modelo cabe dentro de ella.
export function addChurch(b, bd, base, cx, cz) {
  const ob = orientedBox(bd.p);
  if (ob.L < 8 || ob.Wd < 5) return false;
  const r = hash2(cx, cz);
  const wall = CHURCH_WALL[Math.floor(r * CHURCH_WALL.length)];
  const roof = CHURCH_ROOF[Math.floor(hash2(cz, cx) * CHURCH_ROOF.length)];
  const ang = -ob.angle;
  const big = ob.L * ob.Wd > 900;
  // en una huella que no es un rectángulo (un trapecio, una manzana entera) la caja se sale de ella y la nave o la
  // torre quedan sobre la calle: se achica hasta que las cuatro esquinas caen dentro de la huella
  let fit = 1;
  for (; fit > 0.6; fit -= 0.08) {
    let ok = true;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const x = ob.cx + ob.ux * su * ob.L * 0.46 * fit - ob.uz * sv * ob.Wd * 0.43 * fit, z = ob.cz + ob.uz * su * ob.L * 0.46 * fit + ob.ux * sv * ob.Wd * 0.43 * fit;
      if (!inFlat(x, z, bd.p)) ok = false;
    }
    if (ok) break;
  }
  const L = ob.L * 0.92 * fit, W = ob.Wd * 0.86 * fit;
  const wallH = Math.min(14, Math.max(7, bd.h * 0.55));
  // la torre va en el extremo que da a la calle (no lo sabemos: lo decide la posición)
  const dir = r > 0.5 ? 1 : -1;
  const tw = Math.min(W * 0.42, 7);
  const naveL = L - tw * 0.6;
  const ncx = ob.cx - ob.ux * dir * tw * 0.3, ncz = ob.cz - ob.uz * dir * tw * 0.3;
  b.addGeometry(PRIM.box, M(ncx, base + wallH / 2, ncz, naveL, wallH, W, ang), wall);
  b.addGeometry(GABLE, M(ncx, base + wallH, ncz, naveL + 0.6, Math.min(W * 0.45, 7), W + 0.8, ang), roof);
  // contrafuertes a los lados
  const nb = Math.max(2, Math.floor(naveL / 6));
  for (let i = 0; i < nb; i++) {
    const s = -naveL / 2 + (naveL / nb) * (i + 0.5);
    for (const sd of [-1, 1]) {
      const x = ncx + ob.ux * s - ob.uz * sd * (W / 2 + 0.35), z = ncz + ob.uz * s + ob.ux * sd * (W / 2 + 0.35);
      b.addGeometry(PRIM.box, M(x, base + wallH * 0.4, z, 0.9, wallH * 0.8, 0.7, ang), wall);
    }
  }
  // campanario (dos si la iglesia es grande)
  const fx = ob.cx + ob.ux * dir * (L / 2 - tw / 2), fz = ob.cz + ob.uz * dir * (L / 2 - tw / 2);
  const towerH = wallH + Math.max(8, bd.h * 0.7);
  const towers = big ? [-1, 1] : [0];
  for (const t of towers) {
    const off = t * (W / 2 - tw / 2);
    const x = fx - ob.uz * off, z = fz + ob.ux * off;
    const tww = big ? Math.min(tw, W * 0.3) : tw;
    b.addGeometry(PRIM.box, M(x, base + towerH / 2, z, tww, towerH, tww, ang), wall);
    // cornisa y vano de campanas
    b.addGeometry(PRIM.box, M(x, base + towerH - 2.4, z, tww + 0.5, 0.4, tww + 0.5, ang), '#d9cfb8');
    b.addGeometry(PRIM.box, M(x, base + towerH - 1.4, z, tww + 0.04, 1.4, tww * 0.4, ang), '#3a3530');
    b.addGeometry(PRIM.box, M(x, base + towerH - 1.4, z, tww * 0.4, 1.4, tww + 0.04, ang), '#3a3530');
    // aguja y cruz
    b.addGeometry(PRIM.cone4, M(x, base + towerH + tww * 0.75, z, tww * 1.05, tww * 1.5, tww * 1.05, ang + Math.PI / 4), roof);
    const cy = base + towerH + tww * 1.5;
    b.addGeometry(PRIM.box, M(x, cy + 1, z, 0.22, 2, 0.22, ang), '#e8e2d0');
    b.addGeometry(PRIM.box, M(x, cy + 1.35, z, 0.22, 0.22, 1.2, ang), '#e8e2d0');
  }
  // puerta en el frente
  const dx = ob.cx + ob.ux * dir * (L / 2 + 0.05), dz = ob.cz + ob.uz * dir * (L / 2 + 0.05);
  b.addGeometry(PRIM.box, M(dx, base + 1.8, dz, 0.2, 3.6, 2.4, ang), '#5b3b26');
  return true;
}

// colegios y universidades: el edificio normal con alero, franja de color y entrada techada
const EDU = { sc: '#2f5d8a', un: '#7a2a2a' };
export function addInstitution(b, bd, base, top) {
  const ob = orientedBox(bd.p);
  const band = EDU[bd.k] || '#2f5d8a';
  const ang = -ob.angle;
  // franja en el remate (parapeto) siguiendo el contorno
  const n = bd.p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x1 = bd.p[i * 2], z1 = bd.p[i * 2 + 1], x2 = bd.p[j * 2], z2 = bd.p[j * 2 + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) continue;
    b.addGeometry(PRIM.box, M((x1 + x2) / 2, top + 0.45, (z1 + z2) / 2, len + 0.3, 0.9, 0.35, Math.atan2(-(z2 - z1), x2 - x1)), band);
  }
  if (ob.L < 10) return;
  // entrada con columnas en el lado largo
  const sd = hash2(ob.cx, ob.cz) > 0.5 ? 1 : -1;
  const ex = ob.cx - ob.uz * sd * (ob.Wd / 2 + 1.6), ez = ob.cz + ob.ux * sd * (ob.Wd / 2 + 1.6);
  const cw = Math.min(10, ob.L * 0.4);
  b.addGeometry(PRIM.box, M(ex, base + 3.9, ez, cw, 0.35, 3.4, ang), band);
  for (const t of [-1, 1]) {
    const x = ex + ob.ux * t * (cw / 2 - 0.4) - ob.uz * sd * 1.3, z = ez + ob.uz * t * (cw / 2 - 0.4) + ob.ux * sd * 1.3;
    b.addGeometry(PRIM.cyl8, M(x, base + 1.9, z, 0.45, 3.8, 0.45), '#efeae0');
  }
}

// ---- letreros: textura por nombre, compartida ----
const signCache = new Map();
function signMat(text, color) {
  const k = text + color;
  let m = signCache.get(k);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 512, 80);
  g.fillStyle = '#f4efe2'; g.fillRect(6, 6, 500, 68);
  g.fillStyle = color;
  let size = 40;
  g.font = `bold ${size}px sans-serif`;
  while (g.measureText(text).width > 480 && size > 14) { size -= 2; g.font = `bold ${size}px sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  m = new THREE.MeshLambertMaterial({ map: t });
  signCache.set(k, m);
  return m;
}
// nombre corto para que se lea desde arriba
export function shortName(n) {
  return n.replace(/^(UE\.?|U\.E\.)\s*(Fiscal|Particular)?\s*[-:.]?\s*/i, 'Unidad Educativa ').replace(/\s*\(UG\)\s*$/, '').replace(/\s+-\s+Universidad de Guayaquil$/i, '').replace(/"/g, '').trim();
}

// Cerca del campus (muro bajo con rejas), portada con el nombre y patio interior.
// Es solo decorado: no frena al carro, así nadie queda encerrado.
export function addCampus(flat, group, a, hfn) {
  const p = a.p, n = p.length / 2;
  const color = a.e === 'un' ? EDU.un : EDU.sc;
  const wallC = a.e === 'un' ? '#e6dfcf' : '#eae4d4';
  const gt = a.gt;
  const H = (x, z) => (hfn ? hfn(x, z) : 0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x1 = p[i * 2], z1 = p[i * 2 + 1], x2 = p[j * 2], z2 = p[j * 2 + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.5) continue;
    const ux = (x2 - x1) / len, uz = (z2 - z1) / len, ry = Math.atan2(-uz, ux);
    // tramos de ~6 m; se salta el hueco de la puerta
    const pieces = Math.max(1, Math.round(len / 6));
    for (let k = 0; k < pieces; k++) {
      const s0 = (len * k) / pieces, s1 = (len * (k + 1)) / pieces, sm = (s0 + s1) / 2;
      const x = x1 + ux * sm, z = z1 + uz * sm;
      if (gt && Math.hypot(x - gt[0], z - gt[1]) < 5.5) continue;
      // el cerco no cruza la calle que entra al colegio
      if (onRoad(x, z) || onRoad(x1 + ux * s0, z1 + uz * s0) || onRoad(x1 + ux * s1, z1 + uz * s1)) continue;
      const y = H(x, z);
      flat.addGeometry(PRIM.box, M(x, y + 0.45, z, s1 - s0 + 0.05, 0.9, 0.3, ry), wallC);
      flat.addGeometry(PRIM.box, M(x, y + 1.4, z, s1 - s0 + 0.05, 0.08, 0.08, ry), '#3d4247');
      const px = x1 + ux * s0, pz = z1 + uz * s0;
      flat.addGeometry(PRIM.box, M(px, H(px, pz) + 1.0, pz, 0.4, 2.0, 0.4, ry), color);
    }
  }
  if (!gt) return;
  const [gx, gz, ux, uz] = gt, ry = Math.atan2(-uz, ux), y = H(gx, gz);
  // portada: dos pilares y la viga con el nombre encima, horizontal para leerse desde arriba
  for (const sd of [-1, 1]) flat.addGeometry(PRIM.box, M(gx + ux * sd * 4.8, y + 2.6, gz + uz * sd * 4.8, 0.9, 5.2, 0.9, ry), color);
  flat.addGeometry(PRIM.box, M(gx, y + 5.0, gz, 10.6, 0.6, 1.4, ry), color);
  if (!a.n) return;
  const geo = new THREE.PlaneGeometry(10.2, 1.6);
  geo.rotateX(-Math.PI / 2);
  const sign = new THREE.Mesh(geo, signMat(shortName(a.n), color));
  sign.position.set(gx, y + 5.32, gz);
  sign.rotation.y = ry;
  // que el texto no quede de cabeza: la cámara mira hacia el norte, así que se lee de izquierda a derecha
  if (Math.cos(ry) < 0) sign.rotation.y += Math.PI;
  sign.matrixAutoUpdate = false;
  sign.updateMatrix();
  group.add(sign);
}
