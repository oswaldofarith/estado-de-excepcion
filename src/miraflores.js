// Miraflores, la Av. Carlos Julio Arosemena y la Vía a Daule (arte original, formas simplificadas):
// el centro comercial Albán Borja, el complejo de la Federación Deportiva del Guayas en Miraflores (el
// diamante de la Liga de Béisbol Miraflores, la cancha sintética Ramón Unamuno, Fedenador con sus canchas,
// su edificio y su teatro, y el patinódromo Carlos Merino), los colegios fiscales 28 de Mayo y Dolores Sucre
// y el Club Nacional. El Kartódromo Internacional, junto al complejo, está en ceibos.js.
// Como en north.js, cada lugar se arma al acercarse y se libera al alejarse.
// Los contornos vienen de OpenStreetMap (data/places.json → north5).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { ringCentroid, pointIn, obx, frame, tree, palm, bench, parkedCar, flag, twoSided } from './kennedy.js';

const TAU = Math.PI * 2;
const netMat = new THREE.MeshLambertMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
const _c = new THREE.Color();
const HIP = new THREE.CylinderGeometry(0.36, 0.7071, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);

// polígono plano (abanico desde su primer punto) con la cara hacia arriba
function flatPoly(b, pts, y, col) {
  if (pts.length < 3) return;
  _c.set(col);
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; area += x1 * z2 - x2 * z1; }
  const ids = pts.map(([x, z]) => b.vert(x, y, z, 0, 1, 0, _c));
  // con x al este y z al sur, la cara mira hacia arriba si el recorrido tiene área negativa
  for (let i = 1; i < ids.length - 1; i++) {
    if (area < 0) b.tri(ids[0], ids[i], ids[i + 1]);
    else b.tri(ids[0], ids[i + 1], ids[i]);
  }
}
// cinta cerrada de ancho w a lo largo de los puntos (pista)
function ribbon(b, pts, w, y, col) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const nrm = (a, c) => { const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1; return [-dz / L, dx / L]; };
    const na = nrm(p0, p2), nb = nrm(p1, p3);
    flatPoly(b, [[p1[0] + na[0] * w / 2, p1[1] + na[1] * w / 2], [p2[0] + nb[0] * w / 2, p2[1] + nb[1] * w / 2], [p2[0] - nb[0] * w / 2, p2[1] - nb[1] * w / 2], [p1[0] - na[0] * w / 2, p1[1] - na[1] * w / 2]], y, col);
  }
}
// raya pintada en el suelo, en coordenadas del marco f
function paint(b, f, u0, v0, u1, v1, y, w = 0.12, col = '#f4f4f0') {
  const [x0, z0] = f.F(u0, v0), [x1, z1] = f.F(u1, v1), L = Math.hypot(x1 - x0, z1 - z0);
  if (L < 0.01) return;
  b.addGeometry(PRIM.box, M((x0 + x1) / 2, y, (z0 + z1) / 2, L, 0.02, w, -Math.atan2(z1 - z0, x1 - x0)), col);
}
function arcPaint(b, f, cu, cv, r, y, a0, a1, n, col = '#f4f4f0', w = 0.12) {
  for (let k = 0; k < n; k++) {
    const t0 = a0 + ((a1 - a0) * k) / n, t1 = a0 + ((a1 - a0) * (k + 1)) / n;
    paint(b, f, cu + Math.cos(t0) * r, cv + Math.sin(t0) * r, cu + Math.cos(t1) * r, cv + Math.sin(t1) * r, y, w, col);
  }
}
// caja en coordenadas del marco: u a lo largo, v hacia la calle
function fbox(b, f, u, v, y, L, H, W, col, rot = 0) { const [x, z] = f.F(u, v); obx(b, x, y, z, L, H, W, f.a + rot, col); }
// torre de luces que mira hacia (tx, tz)
function lightTower(b, gl, x, z, y, h, tx, tz) {
  b.addGeometry(PRIM.cyl6, M(x, y + h / 2, z, 0.5, h, 0.5), '#8f979e');
  const a = Math.atan2(tz, tx) + Math.PI / 2;
  obx(b, x, y + h, z, 4.2, 2.2, 0.5, a, '#5d6870');
  if (gl) obx(gl, x + tx * 0.3, y + h + 0.2, z + tz * 0.3, 3.8, 1.8, 0.1, a, '#fffbe8');
}
// poste de luz de parqueo o vereda
function lamp(b, gl, x, z, y, h = 7) {
  b.addGeometry(PRIM.cyl6, M(x, y + h / 2, z, 0.18, h, 0.18), '#5d6870');
  b.addGeometry(PRIM.box, M(x, y + h, z, 0.7, 0.18, 0.4), '#5d6870');
  if (gl) gl.addGeometry(PRIM.box, M(x, y + h - 0.12, z, 0.5, 0.06, 0.3), '#fff3cf');
}
// graderío recto a lo largo de u, que sube hacia el lado s (±1) de v
function stands(b, f, u, v, len, rows, y, s, col = '#c9ced2', seat = '#2f6db5') {
  for (let k = 0; k < rows; k++) {
    fbox(b, f, u, v + s * (k * 0.9 + 0.45), y, len, 0.45 * (k + 1), 0.9, col);
    fbox(b, f, u, v + s * (k * 0.9 + 0.3), y + 0.45 * (k + 1), len - 0.4, 0.08, 0.35, seat);
  }
}

// cancha según el deporte, en su contorno (ring plano)
function court(b, nb, p, s, y) {
  const f = frame(p), L = f.L - 1.2, W = f.D - 1.2, hl = L / 2, hw = W / 2, ly = y + 0.06;
  if (f.L < 8 || f.D < 5) return;
  const outline = () => { paint(b, f, -hl, -hw, hl, -hw, ly); paint(b, f, -hl, hw, hl, hw, ly); paint(b, f, -hl, -hw, -hl, hw, ly); paint(b, f, hl, -hw, hl, hw, ly); };
  if (s === 'tennis') {
    fbox(b, f, 0, 0, y, f.L, 0.05, f.D, '#3d6f4e');
    fbox(b, f, 0, 0, y + 0.01, L * 0.86, 0.05, W * 0.8, '#3d7fae');
    const a = L * 0.43, c = W * 0.4;
    paint(b, f, -a, -c, a, -c, ly); paint(b, f, -a, c, a, c, ly); paint(b, f, -a, -c, -a, c, ly); paint(b, f, a, -c, a, c, ly);
    for (const e of [-1, 1]) paint(b, f, e * a * 0.55, -c * 0.75, e * a * 0.55, c * 0.75, ly);
    paint(b, f, -a * 0.55, 0, a * 0.55, 0, ly);
    for (const e of [-1, 1]) fbox(b, f, 0, e * (c + 0.4), y, 0.1, 1.07, 0.1, '#5d6870');
    fbox(nb, f, 0, 0, y + 0.05, 0.04, 0.95, c * 2 + 0.6, '#ffffff');
  } else if (s === 'volleyball') {
    fbox(b, f, 0, 0, y, L, 0.06, W, '#e2cf9c');
    const a = Math.min(9, hl - 1), c = Math.min(4.5, hw - 1);
    paint(b, f, -a, -c, a, -c, ly, 0.08, '#2f6db5'); paint(b, f, -a, c, a, c, ly, 0.08, '#2f6db5');
    paint(b, f, -a, -c, -a, c, ly, 0.08, '#2f6db5'); paint(b, f, a, -c, a, c, ly, 0.08, '#2f6db5');
    for (const e of [-1, 1]) fbox(b, f, 0, e * (c + 0.5), y, 0.12, 2.5, 0.12, '#5d6870');
    fbox(nb, f, 0, 0, y + 1.5, 0.04, 1, c * 2 + 1, '#ffffff');
  } else if (s === 'basketball' || (f.L < 34 && s !== 'soccer')) {
    fbox(b, f, 0, 0, y, L, 0.06, W, '#5f7f9a');
    outline(); paint(b, f, 0, -hw, 0, hw, ly); arcPaint(b, f, 0, 0, Math.min(1.8, hw * 0.3), ly, 0, TAU, 12);
    for (const e of [-1, 1]) {
      fbox(b, f, e * (hl + 0.5), 0, y, 0.18, 3.6, 0.18, '#5d6870');
      fbox(b, f, e * (hl - 0.1), 0, y + 2.9, 0.08, 1.05, 1.8, '#f4f4f0');
      fbox(b, f, e * (hl - 0.45), 0, y + 3.05, 0.45, 0.05, 0.45, '#e86a1f');
    }
  } else {
    // fútbol: líneas y arcos de la medida de la cancha
    soccerLines(b, nb, f, L, W, ly);
  }
}
function soccerLines(b, nb, f, L, W, ly) {
  const hl = L / 2, hw = W / 2, gw = Math.min(7.32, W * 0.28), gh = Math.min(2.44, Math.max(1.6, W * 0.07));
  paint(b, f, -hl, -hw, hl, -hw, ly); paint(b, f, -hl, hw, hl, hw, ly); paint(b, f, -hl, -hw, -hl, hw, ly); paint(b, f, hl, -hw, hl, hw, ly);
  paint(b, f, 0, -hw, 0, hw, ly); arcPaint(b, f, 0, 0, Math.min(9.15, hw * 0.35), ly, 0, TAU, 16);
  const pa = Math.min(16.5, hl * 0.3), pw = Math.min(20.15, hw * 0.65);
  for (const e of [-1, 1]) {
    paint(b, f, e * hl, -pw, e * (hl - pa), -pw, ly); paint(b, f, e * hl, pw, e * (hl - pa), pw, ly); paint(b, f, e * (hl - pa), -pw, e * (hl - pa), pw, ly);
    for (const v of [-gw / 2, gw / 2]) fbox(b, f, e * hl, v, ly, 0.12, gh, 0.12, '#ffffff');
    fbox(b, f, e * hl, 0, ly + gh - 0.06, 0.12, 0.12, gw + 0.12, '#ffffff');
    fbox(nb, f, e * (hl + 0.9), 0, ly, 0.04, gh, gw, '#ffffff');
    fbox(nb, f, e * (hl + 0.45), 0, ly + gh - 0.02, 0.9, 0.04, gw, '#ffffff');
  }
}
// cerco de malla alrededor de un rectángulo del marco
function fence(b, nb, f, hl, hw, y, h = 4) {
  for (const [u0, v0, u1, v1] of [[-hl, -hw, hl, -hw], [-hl, hw, hl, hw], [-hl, -hw, -hl, hw], [hl, -hw, hl, hw]]) {
    const len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(len / 4));
    const along = u0 === u1 ? Math.PI / 2 : 0;
    fbox(nb, f, (u0 + u1) / 2, (v0 + v1) / 2, y, len, h, 0.05, '#ffffff', along);
    for (let k = 0; k <= n; k++) fbox(b, f, u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n, y, 0.12, h, 0.12, '#6b7379');
  }
}

// sube a la altura y todo lo que fn agregue al builder (para piezas de kennedy.js que van a nivel 0)
function lift(b, y, fn) { const n0 = b.pos.length; fn(); if (y) for (let i = n0 + 1; i < b.pos.length; i += 3) b.pos[i] += y; }
// altura mínima y máxima del suelo bajo un contorno (vértices y centro)
function groundSpan(r) {
  let lo = Infinity, hi = -Infinity;
  const [cx, cz] = ringCentroid(r);
  for (const [x, z] of [[cx, cz], ...Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]])]) { const y = heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return [lo, hi];
}
// plataforma bajo una cancha cuando el suelo se inclina; devuelve la altura de la cancha
function terrace(b, r, top = '#b9b3a6') {
  const [lo, hi] = groundSpan(r);
  if (hi - lo > 0.25) addPrism(b, r, lo - 0.4, hi, '#b9b3a6', top, { windows: false });
  return hi;
}
// muros que siguen la pendiente: se cortan en tramos donde el suelo sube o baja casi un metro
// (en lo plano queda un solo tramo por lado), cada uno con la altura mínima y máxima del suelo bajo él
function hillWall(b, walls, step, piece) {
  for (const [x0, z0, x1, z1] of walls) {
    const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0), n = Math.max(1, Math.ceil(L / step));
    const P = (k) => [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n];
    let k0 = 0, lo = Infinity, hi = -Infinity;
    for (let k = 0; k <= n; k++) {
      const [x, z] = P(k), y = heightAt(x, z), nlo = Math.min(lo, y), nhi = Math.max(hi, y);
      if (k > k0 + 0 && nhi - nlo > 0.9 && k - 1 > k0) {
        const [ax, az] = P(k0), [bx, bz] = P(k - 1);
        piece((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) + 0.02, a, lo, hi, ax, az, bx, bz);
        k0 = k - 1; const [px, pz] = P(k0), py = heightAt(px, pz); lo = Math.min(py, y); hi = Math.max(py, y);
      } else { lo = nlo; hi = nhi; }
    }
    const [ax, az] = P(k0), [bx, bz] = P(n);
    if (n > k0) piece((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) + 0.02, a, lo, hi, ax, az, bx, bz);
  }
}
export class Miraflores {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, N = (north.places && north.places.north5) || {};
    this.N = N; this.w = w;
    const FR = N.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of N.hide || []) w.exclusions.push({ x, z, r: 3 });
    // en todo el lote del Albán Borja no queda ningún edificio genérico (aunque los datos sean de otra descarga)
    const clearLot = (ring) => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
      for (let x = x0 + 7; x < x1; x += 14) for (let z = z0 + 7; z < z1; z += 14) if (pointIn(x, z, ring)) w.exclusions.push({ x, z, r: 10 });
    };
    if (N.alban) clearLot(N.alban);
    const at = (f, d) => f.F(0, f.D / 2 + d);
    const before = new Set(Object.keys(lm.pos));

    // ---------- Albán Borja ----------
    if (N.alban) {
      const f = (this.fAlban = frame(N.alban, FR.alban));
      this.albanLayout();
      this.solidOnce('alban', this.alb.ring);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      info('albanborja', 'Centro Comercial Albán Borja', 'El centro comercial de la Av. Carlos Julio Arosemena, con sus portales, su torre de entrada y el parqueo al frente.', f.cx, f.cz, 90, { short: 'Albán Borja' });
      north.site('albanborja', f.cx, f.cz, 110, () => this.alban());
      lm.pos.albanborja = lm.pos.alban = at(f, 14);
    }

    // ---------- complejo de Fedeguayas en Miraflores ----------
    if (N.beisbol) {
      const f = (this.fBeis = frame(N.beisbol));
      this.beisLayout();
      for (const [i, p] of this.beis.posts.entries()) this.post('beis' + i, p[0], p[1], 1);
      this.solidOnce('beis-score', this.beis.score);
      info('beisbol', 'Diamante de la Liga de Béisbol Miraflores', 'El estadio de béisbol del complejo de Fedeguayas en Miraflores: diamante, graderío techado detrás del home, dugouts, torres de luces y marcador.', f.cx, f.cz, 120, { short: 'Béisbol Miraflores', big: true });
      north.site('beisbol', f.cx, f.cz, 140, () => this.beisbol());
      const B = this.beis;
      lm.pos.beisbol = lm.pos.beisbolmiraflores = lm.pos.diamante = f.F(B.uh - 4, 22);
    }
    if (N.unamuno) {
      const f = (this.fUna = frame(N.unamuno));
      info('unamuno', 'Cancha Ramón Unamuno', 'La cancha sintética Ramón Unamuno de Fedeguayas, con su cerco de malla, graderío y luces.', f.cx, f.cz, 60, { short: 'Ramón Unamuno' });
      north.site('unamuno', f.cx, f.cz, 70, () => this.unamuno());
      lm.pos.unamuno = lm.pos.ramonunamuno = f.F(0, -f.D / 2 - 8);
    }
    const FD = N.fedenador || {};
    if (FD.futbol || FD.edificio) {
      const pts = [FD.futbol, FD.sintetica, FD.edificio, FD.teatro].filter(Boolean).map(ringCentroid);
      const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, z = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      this.fed = {};
      if (FD.edificio) { const f = (this.fed.ed = frame(FD.edificio, FR.fedenador)); this.solidOnce('fed-ed', f.rect(-f.L / 2 + 1, f.L / 2 - 1, -f.D / 2 + 1, f.D / 2 - 1)); }
      if (FD.teatro) { const f = (this.fed.te = frame(FD.teatro, FR.fedenador)); this.solidOnce('fed-te', f.rect(-f.L / 2 + 1, f.L / 2 - 1, -f.D / 2 + 1, f.D / 2 - 1)); }
      if (FD.futbol) this.fed.fu = frame(FD.futbol);
      if (FD.sintetica) this.fed.si = frame(FD.sintetica);
      if (this.fed.fu) { const f = this.fed.fu; for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = f.F(su * (f.L / 2 + 2), sv * (f.D / 2 + 2)); this.post('fedl' + su + sv, px, pz, 1); } }
      info('fedenador', 'Fedenador', 'La Federación Deportiva Nacional del Ecuador en Miraflores: su edificio, el teatro y sus canchas de fútbol, una de césped con luces y una sintética.', x, z, 100, { short: 'Fedenador' });
      north.site('fedenador', x, z, 110, () => this.fedenador());
      const ed = this.fed.ed || this.fed.fu;
      lm.pos.fedenador = ed.F(0, ed.D / 2 + 12);
    }
    if (N.patin) {
      const f = (this.fPat = frame(N.patin));
      info('patinodromo', 'Patinódromo Carlos Merino', 'La pista de patinaje del complejo de Fedeguayas en Miraflores: óvalo de concreto con peralte, baranda, graderío y luces.', f.cx, f.cz, 70, { short: 'Patinódromo' });
      north.site('patinodromo', f.cx, f.cz, 80, () => this.patinodromo());
      lm.pos.patinodromo = lm.pos.patinaje = f.F(0, f.D / 2 + 8);
    }
    if (N.complejo) {
      const [x, z] = ringCentroid(N.complejo);
      lm.pos.fedeguayas = lm.pos.complejomiraflores = lm.pos.complejo = lm.pos.beisbol || [x, z];
    }

    // ---------- colegios ----------
    this.schools = {};
    const SCH = {
      c28: { key: 'colegio28', alias: ['28demayo', 'veintiochodemayo'], name: 'Colegio Fiscal 28 de Mayo', sign: 'U.E. FISCAL 28 DE MAYO', short: '28 de Mayo', desc: 'La Unidad Educativa Fiscal 28 de Mayo, frente a la Av. Carlos Julio Arosemena: muro con su portada, pabellones de aulas, canchas y la bandera.', wall: '#f1e3b8', trim: '#c0392b', bg: '#b02a22' },
      dolores: { key: 'doloressucre', alias: ['dolores', 'colegiodoloressucre'], name: 'Colegio Fiscal Dolores Sucre', sign: 'U.E. FISCAL DOLORES SUCRE', short: 'Dolores Sucre', desc: 'La Unidad Educativa Fiscal Dolores Sucre, en la Vía a Daule: muro celeste y blanco, portada, pabellones de aulas y el patio de formación.', wall: '#f4f6f8', trim: '#4ea3d8', bg: '#2f7fbf' },
    };
    for (const k of ['c28', 'dolores']) {
      const S = N[k];
      if (!S) continue;
      const o = SCH[k], f = frame(S.ring, FR[k]);
      const L = this.schoolLayout(S, f, (N.gates || {})[k] || [], o);
      this.schools[k] = L;
      for (const s of L.walls) w.addSeg(w.waterSegs, s[0], s[1], s[2], s[3]);
      for (const [i, r] of L.blds.entries()) this.solidOnce(k + 'b' + i, r.ring);
      info(o.key, o.name, o.desc, f.cx, f.cz, 120, { short: o.short });
      north.site(o.key, f.cx, f.cz, 150, () => this.school(L, o));
      lm.pos[o.key] = [L.gate.x + L.gate.ox * -10, L.gate.z + L.gate.oz * -10];
      for (const a of o.alias) lm.pos[a] = lm.pos[o.key];
    }

    // ---------- Club Nacional ----------
    if (N.club) {
      const C = N.club, f = frame(C.ring, FR.club);
      const L = this.clubLayout(C, f, (N.gates || {}).club || []);
      this.club = L;
      for (const s of L.walls) w.addSeg(w.waterSegs, s[0], s[1], s[2], s[3]);
      this.solidOnce('club-house', L.house.ring);
      info('clubnacional', 'Club Nacional', 'El club social y deportivo de la Vía a Daule: piscinas, canchas de tenis y vóley, cancha de fútbol y la casa club.', f.cx, f.cz, 150, { short: 'Club Nacional' });
      north.site('clubnacional', f.cx, f.cz, 180, () => this.clubNacional());
      lm.pos.clubnacional = lm.pos.club = [L.gate.x + L.gate.ox * 14, L.gate.z + L.gate.oz * 14];
    }
    // main.js aparece en lm.pos + 25 m: se resta aquí para que ?en= deje al jugador en el punto calculado
    for (const k of Object.keys(lm.pos)) if (!before.has(k)) lm.pos[k] = [lm.pos[k][0] - 25, lm.pos[k][1] - 25];
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || this.w.mat.build : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, bw, gl, nb) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    if (nb && nb.idx.length) g.add(new THREE.Mesh(nb.build(), netMat));
    return g;
  }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }

  // ---------- Centro Comercial Albán Borja ----------
  albanLayout() {
    const f = this.fAlban, L = Math.min(f.L - 16, 190), D = f.D;
    // el edificio ocupa el fondo del terreno; adelante queda el parqueo
    const v0 = -D / 2 + 6, v1 = Math.min(-D / 2 + 6 + Math.max(30, D * 0.42), D / 2 - 30);
    this.alb = { L, v0, v1, ring: f.rect(-L / 2, L / 2, v0, v1) };
  }
  alban() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fAlban, h = this.h, A = this.alb;
    const y = heightAt(f.cx, f.cz), L = A.L, hl = L / 2, v0 = A.v0, v1 = A.v1;
    // piso del parqueo y vereda de los portales
    fbox(b, f, 0, (v1 + f.D / 2) / 2, y + 0.02, f.L - 4, 0.06, f.D / 2 - v1 - 1, '#8f9194');
    fbox(b, f, 0, v1 + 2.5, y + 0.03, L + 4, 0.18, 5.2, '#d8cbb4');
    // dos plantas de locales, crema con zócalo de ladrillo
    this.block(bw, f, -hl, hl, v0, v1, y, y + 4.2, '#efe4cc', '#c9b99a');
    this.block(bw, f, -hl + 1, hl - 1, v0 + 1, v1 - 1, y + 4.2, y + 9, '#f4ead6', '#bfb49f');
    fbox(b, f, 0, v1 - 0.5, y + 4.2, L + 0.6, 0.5, 1.4, '#a5442e');
    fbox(b, f, 0, v1 - 1.2, y + 9, L - 1.4, 0.6, 0.8, '#a5442e');
    // portales: columnas y alero de teja a lo largo de la fachada
    const n = Math.max(6, Math.round(L / 6));
    for (let k = 0; k <= n; k++) fbox(b, f, -hl + (L * k) / n, v1 + 4.4, y, 0.6, 3.8, 0.6, '#f6efe0');
    fbox(b, f, 0, v1 + 2.4, y + 3.8, L + 1, 0.35, 5.4, '#f6efe0');
    const [rx, rz] = f.F(0, v1 + 2.6);
    b.addGeometry(PRIM.box, M(rx, y + 4.4, rz, L + 1.6, 0.25, 6.2, -f.a, -0.12), '#b5532f');
    // vitrinas encendidas de noche bajo los portales
    for (let k = 0; k < n; k++) { const [x, z] = f.F(-hl + (L * (k + 0.5)) / n, v1 + 0.08); obx(gl, x, y + 0.5, z, (L / n) * 0.7, 2.6, 0.08, f.a, k % 3 ? '#fff2d6' : '#ffe2b0'); }
    // torre de la entrada con el nombre y un reloj
    const tw = 11;
    this.block(b, f, -tw / 2, tw / 2, v1 - 6, v1 + 5.5, y, y + 17, '#f6efe0', '#a5442e', false);
    for (let k = 0; k < 3; k++) fbox(b, f, -tw / 2 + 1.8 + k * 3.7, v1 + 5.6, y, 2.4, 3.4 + (k === 1 ? 0.6 : 0), 0.2, '#3a4a5a');
    const [hx, hz] = f.F(0, v1 - 0.25);
    b.addGeometry(HIP, M(hx, y + 17, hz, tw + 1.6, 3.2, 13, -f.a), '#a5442e');
    twoSided(g, h, 'ALBÁN BORJA', tw - 1, 1.9, { bg: '#a5442e', fg: '#fff8e8' }, ...f.F(0, v1 + 5.5), y + 12.2, f.nx, f.nz, 0.12);
    const [cx, cz] = f.F(0, v1 + 5.65);
    b.addGeometry(PRIM.cyl16, M(cx, y + 8.2, cz, 3.4, 0.25, 3.4, -f.a, Math.PI / 2), '#2b3640');
    obx(b, cx + f.nx * 0.2, y + 6.7, cz + f.nz * 0.2, 3, 3, 0.1, f.a, '#fbf6e6');
    obx(b, cx + f.nx * 0.27, y + 8.1, cz + f.nz * 0.27, 0.15, 1.2, 0.05, f.a, '#2b3640');
    obx(b, cx + f.nx * 0.27, y + 8.15, cz + f.nz * 0.27, 1, 0.15, 0.05, f.a, '#2b3640');
    // letreros de locales
    const names = ['FARMACIA', 'CAFÉ', 'LIBRERÍA', 'ÓPTICA', 'BANCO', 'RELOJERÍA', 'PANADERÍA', 'MODA'];
    const shops = Math.min(names.length, Math.floor(L / 22));
    for (let k = 0; k < shops; k++) {
      const u = -hl + 8 + ((L - 16) * (k + 0.5)) / shops;
      if (Math.abs(u) < tw) continue;
      g.add(h.put(h.sign(names[k], 6, 0.9, { bg: ['#2f6db5', '#3f7d4a', '#7a3b8f', '#d0342c'][k % 4] }), ...f.F(u, v1 + 0.15), y + 6.6, f.nx, f.nz));
    }
    // parqueo: filas de carros, postes y palmeras en el borde
    const rnd = (k) => ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const cols = ['#c9ced2', '#2b3640', '#d0342c', '#f4f4f0', '#2f6db5', '#8a8f94', '#3f7d4a'];
    const pv0 = v1 + 9, pv1 = f.D / 2 - 6;
    for (let row = 0, v = pv0 + 3; v < pv1 - 2; v += 13, row++) {
      for (let u = -f.L / 2 + 8, k = 0; u < f.L / 2 - 8; u += 2.8, k++) {
        if (rnd(row * 97 + k) < 0.35) continue;
        for (const dv of [0, 5.4]) if (v + dv < pv1 - 2 && rnd(row * 31 + k * 7 + dv) > 0.6) { const [x, z] = f.F(u, v + dv); parkedCar(b, x, z, f.a + Math.PI / 2, cols[(k + row) % cols.length]); }
      }
      for (let u = -f.L / 2 + 14; u < f.L / 2 - 8; u += 28) { const [x, z] = f.F(u, v + 9.5); lamp(b, gl, x, z, y, 8); }
    }
    for (let u = -f.L / 2 + 6; u <= f.L / 2 - 6; u += 14) { const [x, z] = f.F(u, f.D / 2 - 2.5); palm(b, x, z, 0.9); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Diamante de la Liga de Béisbol Miraflores ----------
  beisLayout() {
    const f = this.fBeis, L = f.L, D = f.D;
    const uh = -L / 2 + 26;
    const R = Math.min(108, L - 36, (D / 2 - 4) / Math.sin(Math.PI / 4));
    const posts = [];
    const lt = [];
    for (const s of [-1, 1]) {
      lt.push([uh + Math.cos(s * 1.25) * 36, Math.sin(s * 1.25) * 36]);
      lt.push([uh + Math.cos(s * 0.5) * (R + 6), Math.sin(s * 0.5) * (R + 6)]);
    }
    for (const [u, v] of lt) posts.push(f.F(u, v));
    const su = Math.min(uh + R + 5, L / 2 - 2);
    this.beis = { uh, R, lt, su, posts, score: f.rect(su - 0.6, su + 0.6, -7, 7) };
  }
  beisbol() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), nb = new Builder(), f = this.fBeis, h = this.h, B = this.beis;
    const y = heightAt(f.cx, f.cz) + 0.06, uh = B.uh, R = B.R, Q = Math.PI / 4;
    const P = (r, t) => f.F(uh + Math.cos(t) * r, Math.sin(t) * r);
    // césped parejo del campo y tierra del cuadro
    const fan = (r, a0, a1, n) => { const pts = [f.F(uh, 0)]; for (let k = 0; k <= n; k++) pts.push(P(r, a0 + ((a1 - a0) * k) / n)); return pts; };
    flatPoly(b, fan(R, -Q, Q, 24), y, '#5f9e49');
    flatPoly(b, fan(29, -Q - 0.05, Q + 0.05, 16), y + 0.02, '#b8835a');
    // el cuadro interior de césped (rombo) y la loma del lanzador
    const bs = 27.43 / Math.SQRT2;
    flatPoly(b, [f.F(uh + 2.5, 0), f.F(uh + bs, bs - 2.2), f.F(uh + 2 * bs - 2.5, 0), f.F(uh + bs, -bs + 2.2)], y + 0.04, '#5f9e49');
    const [mx, mz] = f.F(uh + 18.44, 0);
    b.addGeometry(PRIM.cyl16, M(mx, y + 0.1, mz, 5.4, 0.25, 5.4), '#b8835a');
    obx(b, mx, y + 0.2, mz, 0.15, 0.06, 0.6, f.a + Math.PI / 2, '#ffffff');
    // home y bases
    const [hx, hz] = f.F(uh, 0);
    b.addGeometry(PRIM.cyl16, M(hx, y + 0.05, hz, 7, 0.06, 7), '#b8835a');
    b.addGeometry(PRIM.box, M(hx, y + 0.1, hz, 0.43, 0.04, 0.43, -f.a + Q), '#ffffff');
    for (const [u, v] of [[bs, bs], [2 * bs, 0], [bs, -bs]]) { const [x, z] = f.F(uh + u, v); b.addGeometry(PRIM.box, M(x, y + 0.12, z, 0.38, 0.1, 0.38, -f.a + Q), '#ffffff'); }
    // líneas de foul y postes amarillos
    for (const s of [-1, 1]) {
      paint(b, f, uh, 0, uh + Math.cos(s * Q) * R, Math.sin(s * Q) * R, y + 0.07, 0.1);
      const [x, z] = P(R + 0.3, s * Q);
      b.addGeometry(PRIM.cyl6, M(x, y + 7, z, 0.35, 14, 0.35), '#f2c230');
    }
    // cerca del jardín: verde con borde amarillo
    const n = 22;
    for (let k = 0; k < n; k++) {
      const t0 = -Q + (2 * Q * k) / n, t1 = -Q + (2 * Q * (k + 1)) / n, [x0, z0] = P(R, t0), [x1, z1] = P(R, t1), len = Math.hypot(x1 - x0, z1 - z0);
      const a = Math.atan2(z1 - z0, x1 - x0);
      obx(b, (x0 + x1) / 2, y, (z0 + z1) / 2, len + 0.1, 2.6, 0.3, a, '#2f5d3a');
      obx(b, (x0 + x1) / 2, y + 2.6, (z0 + z1) / 2, len + 0.1, 0.15, 0.35, a, '#f2c230');
    }
    // graderío detrás del home, en abanico, con techo
    const g0 = Math.PI - 1.15, g1 = Math.PI + 1.15, segs = 12;
    for (let k = 0; k < segs; k++) {
      const t = g0 + ((g1 - g0) * (k + 0.5)) / segs, w = ((g1 - g0) / segs) * 20, a = t + Math.PI / 2;
      for (let r = 0; r < 5; r++) {
        const [x, z] = P(15 + r * 1.3, t);
        obx(b, x, y, z, w * (15 + r * 1.3) / 20 + 0.2, 0.55 * (r + 1), 1.3, a + f.a, '#c9ced2');
        if (k % 2 === 0 || r % 2) obx(b, x, y + 0.55 * (r + 1), z, w * (15 + r * 1.3) / 20 - 0.3, 0.1, 0.5, a + f.a, r % 2 ? '#2f6db5' : '#d0342c');
      }
      const [bx, bz] = P(21.8, t);
      obx(b, bx, y, bz, w * 22 / 20 + 0.2, 3.4, 0.4, a + f.a, '#9aa1a8');
      const [cx, cz] = P(19.4, t);
      obx(b, cx, y + 6.4, cz, w * 20 / 20 + 0.4, 0.3, 6.4, a + f.a, '#f4f4f0');
      if (k % 3 === 0) { const [px, pz] = P(21.6, t); b.addGeometry(PRIM.cyl6, M(px, y + 3.2, pz, 0.3, 6.4, 0.3), '#8f979e'); }
      // malla de protección del público
      const [nx, nz] = P(13.6, t);
      obx(nb, nx, y, nz, w * 13.6 / 20 + 0.1, 6, 0.05, a + f.a, '#ffffff');
    }
    twoSided(g, h, 'LIGA DE BÉISBOL MIRAFLORES', 18, 1.5, { bg: '#1f4f8f' }, ...P(22.2, Math.PI), y + 7.7, -f.tx, -f.tz, 0.25);
    // dugouts a lo largo de las líneas
    for (const s of [-1, 1]) {
      const [x, z] = P(17, s * (Q + 0.42)), a = s * Q + f.a;
      obx(b, x, y, z, 10, 1.1, 3, a, '#7d858c');
      obx(b, x, y + 2.3, z, 10.4, 0.25, 3.4, a, s > 0 ? '#d0342c' : '#2f6db5');
      for (const e of [-1, 1]) { const ox = Math.cos(a) * 5 * e, oz = Math.sin(a) * 5 * e; obx(b, x + ox, y, z + oz, 0.25, 2.3, 3, a, '#7d858c'); }
    }
    // torres de luces que miran al cuadro y marcador detrás del jardín central
    for (const [u, v] of B.lt) {
      const [x, z] = f.F(u, v), [tx, tz] = f.F(uh + 30, 0), L = Math.hypot(tx - x, tz - z) || 1;
      lightTower(b, gl, x, z, y, 24, (tx - x) / L, (tz - z) / L);
    }
    const [sx, sz] = f.F(B.su, 0);
    for (const e of [-1, 1]) { const [px, pz] = f.F(B.su, e * 5.5); b.addGeometry(PRIM.box, M(px, y + 3, pz, 0.5, 6, 0.5, -f.a), '#5d6870'); }
    obx(b, sx, y + 5.5, sz, 1.2, 5.2, 14, f.a, '#1d2a35');
    twoSided(g, h, 'MIRAFLORES', 12, 1.4, { bg: '#1d2a35', fg: '#f2c230' }, sx, y + 9.2, sz, -f.tx, -f.tz, 0.62);
    for (let k = 0; k < 9; k++) obx(gl, sx - f.tx * 0.62, y + 6.2 + Math.floor(k / 3) * 0.9, sz - f.tz * 0.62, 0.05, 0.6, 1.3, f.a, k % 4 ? '#ffd65a' : '#ff6b4a');
    return this.pack(g, b, null, gl, nb);
  }

  // ---------- Cancha Ramón Unamuno (sintética) ----------
  unamuno() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), nb = new Builder(), f = this.fUna, h = this.h;
    const y = heightAt(f.cx, f.cz) + 0.06, L = f.L - 6, W = f.D - 6;
    fbox(b, f, 0, 0, y - 0.02, f.L - 1, 0.06, f.D - 1, '#3e8f46');
    for (let k = -3; k <= 3; k++) fbox(b, f, (k * L) / 7, 0, y + 0.01, L / 14, 0.04, W, '#47a04f');
    soccerLines(b, nb, f, L, W, y + 0.07);
    fence(b, nb, f, f.L / 2 - 0.5, f.D / 2 - 0.5, y, 4.5);
    stands(b, f, 0, -f.D / 2 - 0.3, Math.min(30, L * 0.5), 4, y, -1, '#c9ced2', '#3e8f46');
    twoSided(g, h, 'CANCHA RAMÓN UNAMUNO', 14, 1.4, { bg: '#1f4f8f', sub: 'FEDEGUAYAS' }, ...f.F(0, -f.D / 2 - 4.4), y + 3.6, -f.nx, -f.nz, 0.1);
    for (const e of [-1, 1]) { const [px, pz] = f.F(0, -f.D / 2 - 4.4 + 0.05); obx(b, px + f.tx * e * 6.5, y, pz + f.tz * e * 6.5, 0.3, 4.4, 0.3, f.a, '#5d6870'); }
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [x, z] = f.F(su * (f.L / 2 + 1), sv * (f.D / 2 + 1));
      lightTower(b, gl, x, z, y, 16, -(f.tx * su + f.nx * sv) / Math.SQRT2, -(f.tz * su + f.nz * sv) / Math.SQRT2);
    }
    return this.pack(g, b, null, gl, nb);
  }

  // ---------- Fedenador: edificio, teatro y canchas ----------
  fedenador() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), nb = new Builder(), h = this.h, F = this.fed;
    if (F.fu) {
      const f = F.fu, y = heightAt(f.cx, f.cz) + 0.06, L = f.L - 4, W = f.D - 4;
      soccerLines(b, nb, f, L, W, y + 0.05);
      stands(b, f, 0, f.D / 2 + 0.6, Math.min(40, L * 0.45), 5, y, 1);
      twoSided(g, h, 'FEDENADOR', 10, 1.5, { bg: '#0f3f7a', fg: '#ffffff' }, ...f.F(0, f.D / 2 + 6.4), y + 4.8, f.nx, f.nz, 0.1);
      for (const e of [-1, 1]) { const [x, z] = f.F(e * 4.6, f.D / 2 + 6.4); b.addGeometry(PRIM.box, M(x, y + 2.4, z, 0.3, 4.8, 0.3), '#5d6870'); }
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, z] = f.F(su * (f.L / 2 + 2), sv * (f.D / 2 + 2));
        lightTower(b, gl, x, z, y, 20, -(f.tx * su + f.nx * sv) / Math.SQRT2, -(f.tz * su + f.nz * sv) / Math.SQRT2);
      }
    }
    if (F.si) {
      const f = F.si, y = heightAt(f.cx, f.cz) + 0.06, L = f.L - 3, W = f.D - 3;
      fbox(b, f, 0, 0, y - 0.02, f.L - 0.6, 0.06, f.D - 0.6, '#3e8f46');
      for (let k = -2; k <= 2; k++) fbox(b, f, (k * L) / 5, 0, y + 0.01, L / 10, 0.04, W, '#47a04f');
      soccerLines(b, nb, f, L, W, y + 0.07);
      fence(b, nb, f, f.L / 2 - 0.3, f.D / 2 - 0.3, y, 5);
      for (const e of [-1, 1]) { const [x, z] = f.F(e * (f.L / 2 - 0.3), f.D / 2 - 0.3); lamp(b, gl, x, z, y, 10); }
    }
    if (F.ed) {
      const f = F.ed, y = heightAt(f.cx, f.cz), u0 = -f.L / 2 + 1, u1 = f.L / 2 - 1, v0 = -f.D / 2 + 1, v1 = f.D / 2 - 1;
      this.block(bw, f, u0, u1, v0, v1, y, y + 8, '#f2f4f6', '#b9bfc4');
      fbox(b, f, 0, v1 + 0.05, y + 3.6, u1 - u0 + 0.3, 0.6, 0.3, '#0f3f7a');
      fbox(b, f, 0, v1 + 0.05, y + 8, u1 - u0 + 0.4, 0.5, 0.4, '#0f3f7a');
      fbox(b, f, 0, v1 + 2.2, y + 3.4, 8, 0.3, 4.4, '#f2f4f6');
      for (const e of [-1, 1]) fbox(b, f, e * 3.6, v1 + 4, y, 0.4, 3.4, 0.4, '#f2f4f6');
      obx(gl, ...(() => { const [x, z] = f.F(0, v1 + 0.08); return [x, y + 0.2, z]; })(), 4, 2.6, 0.08, f.a, '#fff1d0');
      twoSided(g, h, 'FEDENADOR', Math.min(14, (u1 - u0) * 0.6), 1.8, { bg: '#0f3f7a', sub: 'FEDERACIÓN DEPORTIVA NACIONAL DEL ECUADOR' }, ...f.F(0, v1), y + 5.9, f.nx, f.nz, 0.12);
      const [fx, fz] = f.F(u1 - 2, v1 + 6);
      flag(b, fx, fz, 10, f.nx, f.nz, 'ec');
      const [gx, gz] = f.F(u0 + 2, v1 + 6);
      flag(b, gx, gz, 10, f.nx, f.nz, 'gye');
    }
    if (F.te) {
      const f = F.te, y = heightAt(f.cx, f.cz), u0 = -f.L / 2 + 1, u1 = f.L / 2 - 1, v0 = -f.D / 2 + 1, v1 = f.D / 2 - 1;
      this.block(b, f, u0, u1, v0, v1, y, y + 10, '#e9dcc3', '#b8a98c', false);
      fbox(b, f, 0, v1 + 0.1, y + 7, u1 - u0 - 4, 2.4, 0.3, '#7a2c2c');
      for (let k = 0; k < 5; k++) fbox(b, f, -8 + k * 4, v1 + 2.6, y, 0.7, 6, 0.7, '#f4ecdc');
      fbox(b, f, 0, v1 + 2.6, y + 6, 18, 0.6, 3.4, '#f4ecdc');
      twoSided(g, h, 'TEATRO FEDENADOR', 13, 1.6, { bg: '#7a2c2c' }, ...f.F(0, v1 + 0.3), y + 8.2, f.nx, f.nz, 0.1);
      const [x, z] = f.F(0, v1 + 0.08);
      obx(gl, x, y + 0.3, z, 8, 2.6, 0.08, f.a, '#ffe2b0');
    }
    return this.pack(g, b, bw, gl, nb);
  }

  // ---------- Patinódromo Carlos Merino ----------
  patinodromo() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), nb = new Builder(), f = this.fPat, h = this.h;
    const y = heightAt(f.cx, f.cz) + 0.06, A = f.L / 2 - 6, Bv = f.D / 2 - 8, r = Bv, s = Math.max(0, A - r), tw = 6;
    // óvalo: dos rectas y dos curvas
    const line = (rad) => {
      const pts = [];
      for (let k = 0; k <= 12; k++) { const t = -Math.PI / 2 + (Math.PI * k) / 12; pts.push(f.F(s + Math.cos(t) * rad, Math.sin(t) * rad)); }
      for (let k = 0; k <= 12; k++) { const t = Math.PI / 2 + (Math.PI * k) / 12; pts.push(f.F(-s + Math.cos(t) * rad, Math.sin(t) * rad)); }
      return pts;
    };
    flatPoly(b, line(r + tw / 2 + 1.5), y - 0.01, '#c9c5bb');
    ribbon(b, line(r), tw, y + 0.05, '#7f8a94');
    flatPoly(b, line(r - tw / 2), y + 0.03, '#6aa356');
    // líneas de los carriles y la meta
    for (const off of [-tw / 4, tw / 4]) { const pts = line(r + off); for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); b.addGeometry(PRIM.box, M((p[0] + q[0]) / 2, y + 0.08, (p[1] + q[1]) / 2, L, 0.02, 0.1, -Math.atan2(q[1] - p[1], q[0] - p[0])), '#f4f4f0'); } }
    paint(b, f, 0, r - tw / 2, 0, r + tw / 2, y + 0.09, 0.4, '#f4f4f0');
    // peralte en las curvas: borde exterior levantado
    for (const e of [-1, 1]) {
      for (let k = 0; k < 12; k++) {
        const t = (e > 0 ? -Math.PI / 2 : Math.PI / 2) + (Math.PI * (k + 0.5)) / 12, cu = e * s;
        const [x, z] = f.F(cu + Math.cos(t) * (r + tw / 2 - 0.8), Math.sin(t) * (r + tw / 2 - 0.8));
        obx(b, x, y, z, (Math.PI / 12) * (r + tw / 2) + 0.3, 0.7, 1.6, Math.atan2(-Math.sin(t) * f.tz + Math.cos(t) * f.nz, -Math.sin(t) * f.tx + Math.cos(t) * f.nx), '#8d969e');
      }
    }
    // baranda exterior
    const out = line(r + tw / 2 + 0.3);
    for (let k = 0; k < out.length; k++) {
      const p = out[k], q = out[(k + 1) % out.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]);
      obx(b, (p[0] + q[0]) / 2, y + 1, (p[1] + q[1]) / 2, L, 0.1, 0.1, a, '#d9dcdf');
      obx(b, p[0], y, p[1], 0.1, 1.05, 0.1, a, '#8f979e');
    }
    // graderío a un lado y letrero
    stands(b, f, 0, r + tw / 2 + 2, Math.max(16, s * 1.6), 5, y, 1, '#c9ced2', '#e0682c');
    twoSided(g, h, 'PATINÓDROMO CARLOS MERINO', 16, 1.5, { bg: '#e0682c', sub: 'FEDEGUAYAS' }, ...f.F(0, r + tw / 2 + 7.4), y + 4.2, f.nx, f.nz, 0.1);
    for (const e of [-1, 1]) { const [x, z] = f.F(e * 7.6, r + tw / 2 + 7.4); b.addGeometry(PRIM.box, M(x, y + 2.1, z, 0.3, 4.2, 0.3), '#5d6870'); }
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [x, z] = f.F(su * (A + 3), sv * (Bv + 4.5));
      lightTower(b, gl, x, z, y, 14, -(f.tx * su + f.nx * sv) / Math.SQRT2, -(f.tz * su + f.nz * sv) / Math.SQRT2);
    }
    // patinadores en la pista
    for (let k = 0; k < 5; k++) {
      const t = k * 1.3, [x, z] = f.F((k % 2 ? 1 : -1) * s * 0.4 + Math.cos(t) * 2, (k % 2 ? r : -r) + (k % 3) - 1);
      b.addGeometry(PRIM.box, M(x, y + 0.75, z, 0.4, 1.1, 0.4, -f.a), ['#d0342c', '#2f6db5', '#f2c230', '#3f7d4a', '#7a3b8f'][k]);
      b.addGeometry(PRIM.sphere, M(x, y + 1.5, z, 0.32, 0.36, 0.32), '#c58f6a');
    }
    return this.pack(g, b, null, gl, nb);
  }

  // ---------- colegios fiscales ----------
  // muro con huecos donde entran calles, portada hacia la calle principal y pabellones
  schoolLayout(S, f, gates, o) {
    const ring = [];
    for (let i = 0; i < S.ring.length; i += 2) ring.push([S.ring[i], S.ring[i + 1]]);
    // la portada: el lado más largo entre los que dan a la calle principal
    let best = null;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 14) continue;
      const mx = (ax + bx) / 2 - f.cx, mz = (az + bz) / 2 - f.cz, sc = mx * f.nx + mz * f.nz + len * 0.15;
      if (!best || sc > best.sc) best = { sc, i, mx: (ax + bx) / 2, mz: (az + bz) / 2, len };
    }
    const [ax, az] = ring[best.i], [bx, bz] = ring[(best.i + 1) % ring.length];
    const ex = (bx - ax) / best.len, ez = (bz - az) / best.len;
    // hacia afuera: perpendicular que se aleja del centro
    let ox = -ez, oz = ex;
    if ((best.mx - f.cx) * ox + (best.mz - f.cz) * oz < 0) { ox = -ox; oz = -oz; }
    const gate = { x: best.mx, z: best.mz, ex, ez, ox, oz, w: 8 };
    const holes = [...gates.map((q) => ({ x: q.x, z: q.z, r: q.w / 2 + 0.5 })), { x: gate.x, z: gate.z, r: gate.w / 2 }];
    const walls = [];
    for (let i = 0; i < ring.length; i++) {
      const [px, pz] = ring[i], [qx, qz] = ring[(i + 1) % ring.length], len = Math.hypot(qx - px, qz - pz);
      if (len < 0.5) continue;
      const n = Math.max(1, Math.ceil(len / 3));
      let start = null;
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = px + (qx - px) * t, z = pz + (qz - pz) * t;
        const open = holes.some((hh) => Math.hypot(hh.x - x, hh.z - z) < hh.r);
        if (!open && start === null) start = t;
        if ((open || k === n) && start !== null) {
          const t1 = open ? (k - 1) / n : t;
          if (t1 > start) walls.push([px + (qx - px) * start, pz + (qz - pz) * start, px + (qx - px) * t1, pz + (qz - pz) * t1]);
          start = null;
        }
      }
    }
    // pabellones: los edificios de OSM (o, si no hay, dos de relleno junto al patio)
    let blds = S.blds.map((r) => {
      let a = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1]; }
      a = Math.abs(a / 2);
      return { ring: r, area: a, floors: a > 1200 ? 3 : a > 150 ? 2 : 1 };
    }).filter((q) => q.area > 25);
    if (!blds.length) blds = [{ ring: f.rect(-f.L * 0.3, f.L * 0.3, -f.D * 0.35, -f.D * 0.2), area: 1, floors: 2 }];
    const main = blds.reduce((m, q) => (q.area > m.area ? q : m), blds[0]);
    return { ring, gate, walls, blds, main, pitches: S.pitches, f };
  }
  school(Ls, o) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), nb = new Builder(), h = this.h;
    // el Dolores Sucre está en la falda del cerro: cada pieza va a la altura del suelo donde cae
    const yA = heightAt;
    // muro: blanco con franja del color del colegio, en tramos que siguen la pendiente
    hillWall(b, Ls.walls, 3, (x, z, L, a, lo, hi) => {
      obx(b, x, lo - 0.4, z, L, hi - lo + 3, 0.25, a, o.wall);
      obx(b, x, hi + 1.9, z, L + 0.02, 0.3, 0.27, a, o.trim);
      obx(b, x, hi + 2.6, z, L + 0.02, 0.12, 0.35, a, '#d9dcdf');
    });
    // portada: dos pilares, dintel con el nombre y reja
    const G = Ls.gate, ga = Math.atan2(G.ez, G.ex), y = yA(G.x, G.z);
    for (const e of [-1, 1]) obx(b, G.x + G.ex * e * (G.w / 2 + 0.5), y - 0.5, G.z + G.ez * e * (G.w / 2 + 0.5), 1.1, 5.5, 1.1, ga, o.trim);
    obx(b, G.x, y + 4.2, G.z, G.w + 2.2, 1.6, 0.8, ga, o.wall);
    twoSided(g, h, o.sign, G.w + 1.6, 1.2, { bg: o.bg }, G.x, y + 5, G.z, G.ox, G.oz, 0.42);
    for (let k = 0; k < 9; k++) { const x = G.x + G.ex * (-G.w / 2 + (G.w * (k + 0.5)) / 9) - G.ox * 1.5, z = G.z + G.ez * (-G.w / 2 + (G.w * (k + 0.5)) / 9) - G.oz * 1.5; obx(b, x, yA(x, z) - 0.3, z, 0.06, 2.5, 0.06, ga, '#3a4046'); }
    // garita del guardia junto a la portada
    { const x = G.x + G.ex * (G.w / 2 + 3) - G.ox * 3, z = G.z + G.ez * (G.w / 2 + 3) - G.oz * 3, yg = yA(x, z); obx(b, x, yg - 0.4, z, 2.6, 3, 2.4, ga, o.wall); obx(b, x, yg + 2.6, z, 3, 0.25, 2.8, ga, o.trim); obx(gl, x + G.ox * 1.22, yg + 1.2, z + G.oz * 1.22, 1.4, 0.8, 0.05, ga, '#fff1d0'); }
    // banderas en el patio, frente a la portada
    for (const [e, kind] of [[1, 'ec'], [-1, 'gye']]) { const x = G.x - G.ox * 9 + G.ex * 3 * e, z = G.z - G.oz * 9 + G.ez * 3 * e; lift(b, yA(x, z), () => flag(b, x, z, 9, G.ox, G.oz, kind)); }
    // pabellones: zócalo hasta el punto más alto del suelo, pisos con franja, corredor y techo
    let mainTop = 0;
    for (const q of Ls.blds) {
      const r = this.h.ccw(q.ring), H = q.floors * 3.4, [lo, hi] = groundSpan(r);
      if (hi - lo > 0.25) addPrism(b, r, lo - 0.4, hi, '#cfc8b8', '#cfc8b8', { windows: false });
      addPrism(bw, r, hi, hi + H, o.wall, '#b9bfc4');
      const [cx, cz] = ringCentroid(r), big = [];
      for (let i = 0; i < r.length; i += 2) { const dx = r[i] - cx, dz = r[i + 1] - cz, d = Math.hypot(dx, dz) || 1; big.push(r[i] + (dx / d) * 0.6, r[i + 1] + (dz / d) * 0.6); }
      // losa saliente de cada piso, del color del colegio
      for (let k = 1; k <= q.floors; k++) addPrism(b, big, hi + k * 3.4 - 0.35, hi + k * 3.4, k === q.floors ? '#d9dcdf' : o.trim, '#c9ced2', { windows: false });
      if (q === Ls.main) mainTop = hi + H;
    }
    // nombre en el pabellón principal, mirando hacia la portada
    {
      const r = Ls.main.ring, [cx, cz] = ringCentroid(r);
      let dx = G.x - cx, dz = G.z - cz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      // borde del edificio en esa dirección
      let reach = 0;
      for (let i = 0; i < r.length; i += 2) reach = Math.max(reach, (r[i] - cx) * dx + (r[i + 1] - cz) * dz);
      g.add(h.put(h.sign(o.sign, 12, 1.4, { bg: o.bg }), cx + dx * (reach + 0.7), mainTop - 1.4, cz + dz * (reach + 0.7), dx, dz));
    }
    // canchas del colegio, sobre una plataforma donde el suelo se inclina
    for (const p of Ls.pitches) court(b, nb, p, '', terrace(b, this.h.ccw(p)) + 0.06);
    // estudiantes en el patio
    for (let k = 0; k < 10; k++) {
      const x = G.x - G.ox * (14 + (k % 4) * 2.2) + G.ex * ((k * 3.7) % 14 - 7), z = G.z - G.oz * (14 + (k % 4) * 2.2) + G.ez * ((k * 3.7) % 14 - 7), ys = yA(x, z);
      b.addGeometry(PRIM.box, M(x, ys + 0.65, z, 0.45, 1.3, 0.35, k), k % 2 ? '#f4f4f0' : '#1f3a64');
      b.addGeometry(PRIM.sphere, M(x, ys + 1.5, z, 0.3, 0.34, 0.3), '#b78560');
    }
    return this.pack(g, b, bw, gl, nb);
  }

  // ---------- Club Nacional ----------
  clubLayout(C, f, gates) {
    const L = this.schoolLayout({ ring: C.ring, blds: [], pitches: [] }, f, gates, {});
    // casa club: junto a las piscinas, en un sitio libre de canchas
    const pools = C.pools.map((p) => ringCentroid(p));
    const pc = pools.length ? [pools.reduce((s, p) => s + p[0], 0) / pools.length, pools.reduce((s, p) => s + p[1], 0) / pools.length] : [f.cx, f.cz];
    const busy = [...C.pitches.map((p) => p.p), ...C.pools];
    const free = (r) => {
      for (let i = 0; i < r.length; i += 2) if (!pointIn(r[i], r[i + 1], C.ring)) return false;
      for (const q of busy) {
        for (let i = 0; i < q.length; i += 2) if (pointIn(q[i], q[i + 1], r)) return false;
        for (let i = 0; i < r.length; i += 2) if (pointIn(r[i], r[i + 1], q)) return false;
      }
      return true;
    };
    let house = null;
    for (const d of [18, 24, 30, 38, 48, 60]) {
      for (let k = 0; k < 16 && !house; k++) {
        const t = (k / 16) * TAU, x = pc[0] + Math.cos(t) * d, z = pc[1] + Math.sin(t) * d;
        const hw = 15, hd = 7, ring = [];
        for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ring.push(x + f.tx * su * hw + f.nx * sv * hd, z + f.tz * su * hw + f.nz * sv * hd);
        if (free(ring)) house = { x, z, ring, hw, hd };
      }
      if (house) break;
    }
    if (!house) { const x = L.gate.x - L.gate.ox * 20, z = L.gate.z - L.gate.oz * 20, ring = []; for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ring.push(x + f.tx * su * 12 + f.nx * sv * 6, z + f.tz * su * 12 + f.nz * sv * 6); house = { x, z, ring, hw: 12, hd: 6 }; }
    return { ...L, house, pools: C.pools, pitches: C.pitches };
  }
  clubNacional() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), nb = new Builder(), h = this.h, Lc = this.club, f = Lc.f;
    const yA = heightAt;
    // cerco: muro bajo con malla verde encima, en tramos que siguen la pendiente
    hillWall(b, Lc.walls, 3, (x, z, L, a, lo, hi, x0, z0, x1, z1) => {
      obx(b, x, lo - 0.4, z, L, hi - lo + 1.6, 0.3, a, '#efe9dc');
      obx(nb, x, hi + 1.2, z, L, 1.8, 0.05, a, '#ffffff');
      const n = Math.max(1, Math.round(L / 3.5));
      for (let k = 0; k < n; k++) obx(b, x0 + ((x1 - x0) * k) / n, hi + 1.2, z0 + ((z1 - z0) * k) / n, 0.1, 1.8, 0.1, a, '#2f5d3a');
    });
    // portada del club
    const G = Lc.gate, ga = Math.atan2(G.ez, G.ex), y = yA(G.x, G.z);
    for (const e of [-1, 1]) obx(b, G.x + G.ex * e * (G.w / 2 + 0.6), y - 0.5, G.z + G.ez * e * (G.w / 2 + 0.6), 1.2, 5.1, 1.2, ga, '#efe9dc');
    obx(b, G.x, y + 3.8, G.z, G.w + 2.4, 1.4, 1, ga, '#1d3b2a');
    twoSided(g, h, 'CLUB NACIONAL', G.w + 1, 1.1, { bg: '#1d3b2a', fg: '#e8c65a' }, G.x, y + 4.5, G.z, G.ox, G.oz, 0.52);
    { const x = G.x + G.ex * (G.w / 2 + 3) - G.ox * 3, z = G.z + G.ez * (G.w / 2 + 3) - G.oz * 3, yg = yA(x, z); obx(b, x, yg - 0.4, z, 2.6, 3, 2.4, ga, '#efe9dc'); obx(b, x, yg + 2.6, z, 3, 0.25, 2.8, ga, '#1d3b2a'); }
    // casa club: blanca, dos pisos, techo de teja y terraza hacia las piscinas, sobre un zócalo de piedra
    const H = Lc.house, hr = this.h.ccw(H.ring), [hlo, hhi] = groundSpan(hr), yh = hhi;
    if (hhi - hlo > 0.25) addPrism(b, hr, hlo - 0.4, hhi, '#b8ab94', '#b8ab94', { windows: false });
    addPrism(bw, hr, yh, yh + 7, '#f6f3ea', '#c9b99a');
    b.addGeometry(HIP, M(H.x, yh + 7, H.z, H.hw * 2 + 2, 3.2, H.hd * 2 + 2, -f.a), '#a5442e');
    for (const s of [-1, 1]) {
      const [x, z] = [H.x + f.nx * s * (H.hd + 2), H.z + f.nz * s * (H.hd + 2)];
      obx(b, x, yh + 3.3, z, H.hw * 2 - 2, 0.3, 4, f.a, '#f6f3ea');
      for (let k = 0; k < 6; k++) { const px = x + f.tx * (-H.hw + 2 + ((H.hw * 2 - 4) * k) / 5) + f.nx * s * 1.6, pz = z + f.tz * (-H.hw + 2 + ((H.hw * 2 - 4) * k) / 5) + f.nz * s * 1.6, py = Math.min(yh, yA(px, pz)) - 0.3; obx(b, px, py, pz, 0.4, yh + 3.3 - py, 0.4, f.a, '#f6f3ea'); }
      obx(gl, H.x + f.nx * s * (H.hd + 0.06), yh + 0.4, H.z + f.nz * s * (H.hd + 0.06), H.hw * 1.4, 2.2, 0.06, f.a, '#fff1d0');
    }
    g.add(h.put(h.sign('CLUB NACIONAL', 9, 1.1, { bg: '#1d3b2a', fg: '#e8c65a' }), H.x + f.nx * (H.hd + 4.1), yh + 5.2, H.z + f.nz * (H.hd + 4.1), f.nx, f.nz));
    { const x = H.x + f.tx * (H.hw + 3), z = H.z + f.tz * (H.hw + 3); lift(b, yA(x, z), () => flag(b, x, z, 11, f.nx, f.nz, 'ec')); }
    // piscinas: borde de piedra, reposeras y sombrillas
    const umb = ['#d0342c', '#f2c230', '#2f6db5', '#f4f4f0'];
    for (const [pi, p] of Lc.pools.entries()) {
      const pf = frame(p), pl = pf.L / 2, pd = pf.D / 2, yp = yA(pf.cx, pf.cz);
      for (const [u, v, L, W] of [[0, -pd - 1.2, pf.L + 4.8, 2.4], [0, pd + 1.2, pf.L + 4.8, 2.4], [-pl - 1.2, 0, 2.4, pf.D], [pl + 1.2, 0, 2.4, pf.D]]) fbox(b, pf, u, v, yp + 0.02, L, 0.12, W, '#e7dcc6');
      if (pi > 0 || pf.L < 10) continue;
      for (let k = 0; k < Math.floor(pf.L / 3); k++) {
        const u = -pl + 1.5 + k * 3;
        fbox(b, pf, u, pd + 3.6, yp, 0.7, 0.35, 1.9, '#f4f4f0');
        if (k % 2 === 0) { const [x, z] = pf.F(u + 1.5, pd + 5.6); b.addGeometry(PRIM.cyl6, M(x, yp + 1.2, z, 0.08, 2.4, 0.08), '#d9dcdf'); b.addGeometry(PRIM.cone8, M(x, yp + 2.5, z, 2.6, 0.7, 2.6), umb[k % umb.length]); }
      }
    }
    // canchas, sobre una plataforma donde el suelo se inclina
    for (const c of Lc.pitches) court(b, nb, c.p, c.s, terrace(b, this.h.ccw(c.p), c.s === 'soccer' || (!c.s && frame(c.p).L > 40) ? '#4f8f44' : '#b9b3a6') + 0.06);
    // palmeras en el borde de la entrada
    for (let k = -3; k <= 3; k++) if (k) { const x = G.x - G.ox * 6 + G.ex * k * 7, z = G.z - G.oz * 6 + G.ez * k * 7; if (pointIn(x, z, this.N.club.ring)) lift(b, yA(x, z), () => palm(b, x, z, 0.9)); }
    return this.pack(g, b, bw, gl, nb);
  }
}
