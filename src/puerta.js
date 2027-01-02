// La puerta del conductor de cualquier vehículo. Los carros detallados ya traen su puerta suelta (car3d.js); a los
// demás (carros simples, buses, camiones) se les arma una con el mismo dibujo de su carrocería: una hoja que gira en
// su bisagra y el hueco oscuro que deja, que existen solo mientras está abierta.
import * as THREE from 'three';
import { swingDoor } from './car3d.js';
import { boardSpec } from './subir.js';

const OPEN = 1.15; // lo mismo que car3d.js
const NX = 8, NY = 11;
const bodyOf = (v) => v && v.mesh && v.mesh.userData && v.mesh.userData.body;

// Mira la carrocería de costado, desde el lado del conductor: en cada punto (x, y) qué z y qué color se ve.
function look(geo, xs, ys) {
  const n = xs.length * ys.length, z = new Float32Array(n).fill(Infinity), rgb = new Float32Array(n * 3);
  const P = geo.attributes.position, C = geo.attributes.color, ix = geo.index, N = ix ? ix.count : P.count;
  const x0 = Math.min(...xs) - 0.01, x1 = Math.max(...xs) + 0.01, y0 = Math.min(...ys) - 0.01, y1 = Math.max(...ys) + 0.01;
  for (let t = 0; t + 2 < N; t += 3) {
    const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2;
    const ax = P.getX(a), bx = P.getX(b), cx = P.getX(c), ay = P.getY(a), by = P.getY(b), cy = P.getY(c);
    if (Math.max(ax, bx, cx) < x0 || Math.min(ax, bx, cx) > x1 || Math.max(ay, by, cy) < y0 || Math.min(ay, by, cy) > y1) continue;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-9) continue;
    const az = P.getZ(a), bz = P.getZ(b), cz = P.getZ(c);
    for (let j = 0; j < ys.length; j++) for (let i = 0; i < xs.length; i++) {
      const u = ((by - cy) * (xs[i] - cx) + (cx - bx) * (ys[j] - cy)) / d, w = ((cy - ay) * (xs[i] - cx) + (ax - cx) * (ys[j] - cy)) / d, q = 1 - u - w;
      if (u < -1e-6 || w < -1e-6 || q < -1e-6) continue;
      const zz = u * az + w * bz + q * cz, k = j * xs.length + i;
      if (zz >= z[k]) continue;
      z[k] = zz;
      if (C) for (let m = 0; m < 3; m++) { const g = m === 0 ? 'getX' : m === 1 ? 'getY' : 'getZ'; rgb[k * 3 + m] = u * C[g](a) + w * C[g](b) + q * C[g](c); }
    }
  }
  return { z, rgb };
}
const med = (a) => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };

// En los vehículos grandes la cabina no está siempre en el mismo sitio: se busca la ventana de costado de más adelante
function findCab(geo, t) {
  const xs = [], y = Math.min(2.35, t.H * 0.76);
  for (let x = t.L / 2 - 0.05; x > t.L / 2 - 5.2; x -= 0.09) xs.push(x);
  const r = look(geo, xs, [y, 1.25]), n = xs.length;
  const dark = (i) => r.z[i] < -t.W / 2 + 0.3 && r.rgb[i * 3] + r.rgb[i * 3 + 1] + r.rgb[i * 3 + 2] < 0.16;
  let a = -1, run = 0;
  for (let i = 0; i < n; i++) {
    if (dark(i)) { if (!run) a = i; run++; if (run * 0.09 >= 0.42) break; } else run = 0;
  }
  if (run * 0.09 >= 0.42) {
    let e = a; while (e < n && dark(e)) e++;
    return { hx: xs[a] + 0.14, len: Math.min(1.05, Math.max(0.85, (e - a) * 0.09 + 0.2)) };
  }
  // sin ventana de costado (mezcladora, volqueta): donde empieza la chapa del costado
  for (let i = 0; i < n; i++) if (r.z[n + i] < -t.W / 2 + 0.35) return { hx: xs[i] - 0.12, len: 1 };
  return null;
}

// la hoja y el hueco, una vez por carrocería
const skins = new WeakMap();
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
function skinOf(geo, t) {
  let s = skins.get(geo);
  if (s) return s;
  const src = geo;
  if (geo.userData.piel) geo = geo.userData.piel; // el costado con sus colores, si el dibujo va en la textura (busurbano.js)
  const big = t.L > 6.6 || t.H > 3, cab = geo.userData.cab || (big ? findCab(geo, t) : null);
  const S = boardSpec(t, null, cab);
  const { hx, len } = S, y0 = S.y0, y1 = Math.min(S.y1, t.H - 0.06), W2 = t.W / 2;
  const xs = Array.from({ length: NX }, (_, i) => hx - len * ((i + 0.5) / NX)), ys = Array.from({ length: NY }, (_, j) => y0 + (y1 - y0) * ((j + 0.5) / NY));
  const r = look(geo, xs, ys);
  // cada fila a una sola profundidad (la hoja gira pareja); las filas donde no hay costado no van
  const rows = [];
  for (let j = 0; j < NY; j++) {
    const zs = []; for (let i = 0; i < NX; i++) { const q = r.z[j * NX + i]; if (q < -W2 + 0.5) zs.push(q); }
    rows.push(zs.length >= NX / 2 ? Math.max(med(zs), -W2 - 0.12) : null);
  }
  let a = rows.findIndex((q) => q !== null), b = NY - 1; while (b >= 0 && rows[b] === null) b--;
  if (a < 0 || b - a < 3) { a = 0; b = NY - 1; rows.fill(-W2); }
  for (let j = a; j <= b; j++) if (rows[j] === null) rows[j] = rows[j - 1];
  // las molduras finas (el filo bajo la ventana) sobresalen entre fila y fila: la hoja y el hueco van por fuera de ellas
  const M = 4, fine = look(geo, xs, Array.from({ length: NY * M }, (_, j) => y0 + (y1 - y0) * ((j + 0.5) / (NY * M))));
  for (let j = a; j <= b; j++) for (let m = 0; m < M; m++) {
    const zs = []; for (let i = 0; i < NX; i++) { const q = fine.z[(j * M + m) * NX + i]; if (q < rows[j]) zs.push(q); }
    if (zs.length > NX / 2) rows[j] = Math.max(Math.min(rows[j], med(zs)), -W2 - 0.12);
  }
  const h = (y1 - y0) / NY, zAt = (j) => (j <= a ? rows[a] : j > b ? rows[b] : (rows[j - 1] + rows[j]) / 2); // en los bordes entre filas
  // el borde de adelante sigue el parante del parabrisas: por encima del capó la hoja empieza donde empieza el costado
  const FX = NX * 4, side = look(geo, Array.from({ length: FX }, (_, i) => hx - len * ((i + 0.5) / FX)), ys);
  let edge = 0; // solo de la mitad para arriba, y cada fila empieza igual o más atrás que la de abajo: queda un borde limpio
  const front = rows.map((_, j) => {
    if (j < NY * 0.45) return 0;
    let i = 0; while (i < FX / 2 && !(side.z[j * FX + i] < -W2 + 0.5)) i++;
    return (edge = Math.max(edge, len * (i / FX)));
  });
  const fAt = (j) => (j <= a ? front[a] : j > b ? front[b] : (front[j - 1] + front[j]) / 2);
  const zh = rows[a + ((b - a) >> 2)]; // la bisagra
  const leaf = { p: [], c: [] }, hole = { p: [], c: [] }, UV = geo.userData.uv, cara = { p: [], u: [] }; // cara: la hoja por fuera, con el dibujo de la textura
  const quad = (o, q, c) => { for (const k of [0, 1, 2, 0, 2, 3]) { o.p.push(...q[k]); o.c.push(...c); } };
  for (let j = a; j <= b; j++) {
    const ya = y0 + h * j, yb = ya + h, za = zAt(j), zb = zAt(j + 1);
    const fa = fAt(j), fb = fAt(j + 1); // dónde empieza la chapa abajo y arriba de la fila
    if (UV) for (const [x, y, z] of [[fa, ya, za], [len, yb, zb], [fb, yb, zb], [fa, ya, za], [len, ya, za], [len, yb, zb]]) { cara.p.push(-x, y, z - zh - 0.02); cara.u.push(...UV(hx - x, y)); }
    else for (let i = 0; i < NX; i++) {
      const xa = (n) => fa + (len - fa) * (n / NX), xb = (n) => fb + (len - fb) * (n / NX);
      const m = Math.min(FX - 1, Math.floor(((xa(i + 0.5) + xb(i + 0.5)) / 2 / len) * FX)), k = j * FX + m, c = side.z[k] < -W2 + 0.5 ? [side.rgb[k * 3], side.rgb[k * 3 + 1], side.rgb[k * 3 + 2]] : [0.05, 0.052, 0.058];
      quad(leaf, [[-xa(i), ya, za - zh - 0.02], [-xb(i), yb, zb - zh - 0.02], [-xb(i + 1), yb, zb - zh - 0.02], [-xa(i + 1), ya, za - zh - 0.02]], c);
    }
    // por dentro, tapizado; y el canto
    const g = [0.05, 0.052, 0.058];
    quad(leaf, [[-fa, ya, za - zh + 0.05], [-fb, yb, zb - zh + 0.05], [-len, yb, zb - zh + 0.05], [-len, ya, za - zh + 0.05]], g);
    quad(leaf, [[-len, ya, za - zh - 0.02], [-len, yb, zb - zh - 0.02], [-len, yb, zb - zh + 0.05], [-len, ya, za - zh + 0.05]], [0.1, 0.1, 0.11]);
    quad(hole, [[hx - fa, ya, za - 0.012], [hx - fb, yb, zb - 0.012], [hx - len, yb, zb - 0.012], [hx - len, ya, za - 0.012]], [0.006, 0.006, 0.008]);
  }
  const build = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.computeVertexNormals(); return g; };
  s = { cab: { hx, len, y0: y0 + h * a, y1: y0 + h * (b + 1), d: -zh }, zh, leaf: build(leaf), hole: build(hole), cara: null };
  if (UV) { // con el material de la carrocería (carpaint.js), que pide color y brillo por vértice
    const n = cara.p.length / 3, g = (s.cara = new THREE.BufferGeometry());
    for (const [k, a, m] of [['position', cara.p, 3], ['uv', cara.u, 2], ['color', new Array(n * 3).fill(1), 3], ['gloss', new Array(n).fill(1), 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m));
    g.computeVertexNormals();
  }
  skins.set(src, s);
  src.addEventListener('dispose', () => { s.leaf.dispose(); s.hole.dispose(); if (s.cara) s.cara.dispose(); skins.delete(src); });
  return s;
}
// la puerta suelta del modelo detallado
function realDoor(v) {
  const b = bodyOf(v), m = b && b.userData.doors && b.userData.doors[-1];
  if (!m) return null;
  const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
  const q = g.boundingBox;
  return { hx: m.position.x, len: -q.min.x, y0: m.position.y + q.min.y, y1: m.position.y + q.max.y, d: Math.abs(m.position.z) + 0.03 };
}
const noDoor = (t) => t.group === 'moto' || t.group === 'chocon' || t.group === 'mototaxi' || !!t.abierto || t.L < 2.6;
// las medidas para subir y bajar de este vehículo (subir.js)
export function specOf(v) {
  const t = v.t;
  if (noDoor(t)) return boardSpec(t);
  const r = realDoor(v), b = bodyOf(v);
  return boardSpec(t, r, !r && b && b.geometry && b.geometry.attributes ? skinOf(b.geometry, t).cab : null);
}

// ---------- abrir y cerrar ----------
const live = []; // hojas armadas que están puestas
function putLeaf(v, side) {
  const b = bodyOf(v);
  if (!b || !b.geometry || noDoor(v.t) || realDoor(v)) return;
  if (live.some((l) => l.v === v && l.side === side)) return;
  const s = skinOf(b.geometry, v.t), g = new THREE.Group();
  const leaf = new THREE.Mesh(s.leaf, mat), hole = new THREE.Mesh(s.hole, mat);
  leaf.position.set(s.cab.hx, 0, s.zh);
  leaf.castShadow = true;
  if (s.cara) leaf.add(new THREE.Mesh(s.cara, b.material));
  g.add(leaf, hole);
  g.scale.z = -side; // la del pasajero es la misma, reflejada
  g.visible = false;
  b.add(g);
  live.push({ v, side, b, g, leaf });
}
// secs: cuánto queda abierta (Infinity: hasta cerrarla); k: hasta dónde abre (1 del todo; menos si al lado no hay lugar)
export function openDoor(v, side, secs, k = 1) {
  if (!v || !v.mesh || noDoor(v.t)) return;
  swingDoor(v, side, secs);
  v.doorSwing[side].k = k;
  putLeaf(v, side);
}
export function closeDoor(v, side) { const d = v && v.doorSwing && v.doorSwing[side]; if (d) d.until = 0; }
// ángulo de la puerta en este momento
export function doorAngle(v, side) { const d = v && v.doorSwing && v.doorSwing[side]; return d ? (d.e || 0) * OPEN : 0; }
export const doorK = (clear, len) => Math.max(0.3, Math.min(1, Math.asin(Math.min(1, Math.max(0, clear - 0.06) / len)) / OPEN));
// cada cuadro: las hojas armadas siguen a su puerta y se quitan al cerrarse
export function tickDoors() {
  for (let i = live.length - 1; i >= 0; i--) {
    const l = live[i], d = l.v.doorSwing && l.v.doorSwing[l.side];
    if (!d || !l.v.mesh.parent) { l.b.remove(l.g); live.splice(i, 1); continue; }
    l.g.visible = (d.e || 0) > 0.002 && !l.b.userData.doors;
    l.leaf.rotation.y = -OPEN * (d.e || 0);
  }
}
