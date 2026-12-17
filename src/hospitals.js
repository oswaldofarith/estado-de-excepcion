// Hospitales de Guayaquil (arte original, formas simplificadas): el Hospital Luis Vernaza con su verde,
// el complejo del Hospital de Niños Dr. Roberto Gilbert Elizalde y el Hospital de la Mujer Alfredo G. Paulson,
// el Instituto de Neurociencias Dr. Lorenzo Ponce con sus pabellones entre jardines, el Hospital de
// Especialidades Guayaquil Dr. Abel Gilbert Pontón, el complejo del Hospital Teodoro Maldonado Carbo del IESS,
// la Clínica Panamericana y la Clínica San Francisco. Cada uno tiene su entrada de emergencia con ambulancias
// que se manejan (ambulance.js). Los predios y los edificios vienen de OpenStreetMap (data/places.json →
// hospitals); donde OSM no tiene edificios, se ponen en los espacios libres de calles del predio.
// Como en north.js, cada hospital se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { glowMat } from './fx.js';
import { edgesNear, distToEdge } from './graph.js';
import { heightAt } from './terrain.js';
import { rng, cen, pointIn, obx, frame, tree, palm, bench, twoSided, glassMat } from './oeste.js';
import { ambSpot } from './ambulance.js';

const RED = '#c8102e', WHITE = '#f4f5f2', ROOF = '#b9bdb9';

// anillo agrandado (o achicado) unos metros alrededor de su centro
function grow(p, m) {
  const [cx, cz] = cen(p);
  let r = 0; for (let i = 0; i < p.length; i += 2) r = Math.max(r, Math.hypot(p[i] - cx, p[i + 1] - cz));
  const s = r > 0 ? (r + m) / r : 1;
  return p.map((v, i) => (i % 2 ? cz + (v - cz) * s : cx + (v - cx) * s));
}
function area(p) { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a / 2); }

export class Hospitals {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, H = (north.places && north.places.hospitals) || {};
    this.H = H; this.w = w;
    for (const [x, z] of H.hide || []) w.exclusions.push({ x, z, r: 3 });
    const LIST = [
      ['vernaza', 'Hospital Luis Vernaza', 'Luis Vernaza', 'El hospital de la Junta de Beneficencia en la calle Loja, al pie del Cerro del Carmen: sus pabellones verdes, la emergencia y las ambulancias.', ['luisvernaza']],
      ['gilbert', 'Hospital de Niños Dr. Roberto Gilbert Elizalde', 'Roberto Gilbert', 'El hospital de niños de la Junta de Beneficencia en la Atarazana, con su fachada de colores y el helipuerto.', ['robertogilbert', 'hospitaldeninos']],
      ['paulson', 'Hospital de la Mujer Alfredo G. Paulson', 'Alfredo Paulson', 'La maternidad de la Junta de Beneficencia, junto al Roberto Gilbert en la Atarazana.', ['hospitaldelamujer', 'alfredopaulson']],
      ['ponce', 'Instituto de Neurociencias Dr. Lorenzo Ponce', 'Lorenzo Ponce', 'El instituto de salud mental de la Junta de Beneficencia: pabellones con techos de teja entre jardines y palmeras.', ['lorenzoponce', 'neurociencias']],
      ['guayaquil', 'Hospital de Especialidades Guayaquil Dr. Abel Gilbert Pontón', 'Hospital Guayaquil', 'El Hospital Guayaquil del Ministerio de Salud, en la calle 29 y Oriente, en el Suburbio.', ['hospitalguayaquil', 'abelgilbert']],
      ['htmc', 'Hospital de Especialidades Teodoro Maldonado Carbo · IESS', 'Teodoro Maldonado', 'El gran complejo del Seguro Social en la Av. 25 de Julio: la torre de hospitalización, consulta externa, diálisis, el helipuerto y la emergencia.', ['teodoromaldonado', 'hospitaliess']],
      ['panamericana', 'Hospital Clínica Panamericana', 'Clínica Panamericana', 'La clínica de la calle Panamá, en el centro, con su torre blanca y azul.', ['clinicapanamericana']],
      ['sanfrancisco', 'Clínica San Francisco', 'Clínica San Francisco', 'La clínica de la Kennedy y su Torre Médica II, junto a la Av. San Jorge.', ['clinicasanfrancisco']],
    ];
    for (const [key, name, short, desc, alias] of LIST) {
      const S = H[key];
      if (!S || !S.blds || !S.blds.length) continue;
      S.key = key; S.name = name;
      S.f = S.blds.map((b) => frame(b.p, b.front || S.front));
      S.mf = S.f[S.main || 0];
      for (const b of S.blds) this.solidOnce(b.p);
      const extra = [S.ce, S.h3].filter(Boolean).flatMap((o) => o.blds.map((b) => b.p));
      for (const o of [S.dial, S.dir]) if (o) extra.push(o.p);
      for (const p of extra) this.solidOnce(p);
      const [cx, cz] = cen(S.site);
      let r = 0; for (let i = 0; i < S.site.length; i += 2) r = Math.max(r, Math.hypot(S.site[i] - cx, S.site[i + 1] - cz));
      if (key === 'htmc') for (const o of [S.ce, S.h3]) if (o) for (let i = 0; i < o.site.length; i += 2) r = Math.max(r, Math.hypot(o.site[i] - cx, o.site[i + 1] - cz));
      w.treeClear.push({ x: cx, z: cz, r: r * 0.8 });
      lm.info.push({ key, name, desc: desc + ' Súbete a una ambulancia con E y prende la sirena con L.', r: Math.max(50, r * 0.9), x: cx, z: cz, short, big: r > 120, kind: 'hosp' });
      north.site('hosp-' + key, cx, cz, r, () => this[key](S));
      // ambulancias en la entrada de emergencia; ?en= te deja al lado de la primera
      for (const [x, z, hd] of S.amb || []) ambSpot(x, z, hd, short);
      const a = (S.amb || [])[0];
      let at;
      if (a) {
        const [mx, mz] = cen(S.blds[S.main || 0].p);
        let px = -Math.sin(a[2]), pz = Math.cos(a[2]);
        if ((a[0] - mx) * px + (a[1] - mz) * pz < 0) { px = -px; pz = -pz; }
        at = [a[0] + px * 3.8, a[1] + pz * 3.8];
      } else at = S.mf.F(0, S.mf.D / 2 + 14);
      for (const k of [key, ...alias]) if (!lm.pos[k]) lm.pos[k] = at;
    }
  }

  solidOnce(p) {
    this._solid = this._solid || new Set();
    const k = p.slice(0, 4).join(',');
    if (this._solid.has(k)) return;
    this._solid.add(k);
    this.north.solid(this.h.ccw(p.slice()));
  }
  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  pack(g, b, bw, gl, extra = []) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    for (const [bb, m] of extra) if (bb.idx.length) g.add(new THREE.Mesh(bb.build(), m));
    return g;
  }
  p3(f, u, v, y) { const [x, z] = f.F(u, v); return [x, y, z]; }
  baseY(p) { let lo = Infinity; for (let i = 0; i < p.length; i += 2) lo = Math.min(lo, heightAt(p[i], p[i + 1])); return isFinite(lo) ? lo : 0; }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  // cuánto sale el contorno hacia la calle (la fachada real, no la del rectángulo)
  faceV(p, f) { let v1 = -Infinity; for (let i = 0; i < p.length; i += 2) v1 = Math.max(v1, (p[i] - f.cx) * f.nx + (p[i + 1] - f.cz) * f.nz); return v1; }
  sign(g, text, w, ht, opts, f, u, v, y) { const [x, z] = f.F(u, v); g.add(this.h.put(this.h.sign(text, w, ht, opts), x + f.nx * 0.15, y, z + f.nz * 0.15, f.nx, f.nz)); }
  roadGap(x, z) {
    let best = Infinity;
    for (const e of edgesNear(x, z, 40)) best = Math.min(best, distToEdge(e, x, z).d - (e.w || 6) / 2);
    return best;
  }
  // franjas de las losas alrededor de un edificio (blancas, o del color que se pida)
  slabs(b, p, y, floors, fh, col, top = true) {
    const r = this.h.ccw(grow(p, 0.18));
    for (let k = 1; k <= floors; k++) addPrism(b, r, y + k * fh - 0.18, y + k * fh + 0.18, col, col, { windows: false });
    if (top) addPrism(b, r, y + floors * fh, y + floors * fh + 0.9, col, ROOF, { windows: false });
  }
  // marquesina de emergencia sobre las ambulancias, con su letrero hacia la calle
  emergency(g, b, gl, S, y, col = RED) {
    const A = S.amb || [];
    if (!A.length) return;
    let x = 0, z = 0; for (const a of A) { x += a[0]; z += a[1]; } x /= A.length; z /= A.length;
    const hd = A[0][2], hx = Math.cos(hd), hz = Math.sin(hd);
    const [mx, mz] = cen(S.blds[S.main || 0].p);
    let px = -hz, pz = hx; if ((x - mx) * px + (z - mz) * pz < 0) { px = -px; pz = -pz; } // hacia la calle
    const len = 8 + (A.length - 1) * 8, yy = Math.max(y, heightAt(x, z));
    // la marquesina va del edificio hasta media ambulancia, para no tapar el techo del carro
    const cx = x - px * 2.6, cz = z - pz * 2.6;
    obx(b, cx, yy + 4.3, cz, len, 0.4, 5.6, hd, '#f6f6f4');
    obx(b, cx + px * 2.85, yy + 4.1, cz + pz * 2.85, len + 0.2, 0.75, 0.15, hd, col);
    g.add(this.h.put(this.h.sign('EMERGENCIA', Math.min(len - 1, 9), 1.1, { bg: col }), cx + px * 2.96, yy + 4.5, cz + pz * 2.96, px, pz));
    obx(gl, cx - px * 2.7, yy + 0.3, cz - pz * 2.7, len * 0.7, 2.8, 0.12, hd, '#fff4dc');
    // franja roja en el piso: zona de ambulancias
    for (const a of A) obx(b, a[0], heightAt(a[0], a[1]) + 0.04, a[1], 7, 0.03, 0.18, hd, '#d8342b');
  }
  // helipuerto: disco gris con la H y el anillo amarillo
  helipad(b, gl, x, z, y, r, a) {
    b.addGeometry(PRIM.cyl16, M(x, y + 0.1, z, r * 2, 0.2, r * 2), '#5b6168');
    b.addGeometry(PRIM.cyl16, M(x, y + 0.22, z, r * 1.7, 0.04, r * 1.7), '#f2c230');
    b.addGeometry(PRIM.cyl16, M(x, y + 0.25, z, r * 1.55, 0.04, r * 1.55), '#5b6168');
    const c = Math.cos(a), s = Math.sin(a);
    obx(b, x + c * r * 0.45, y + 0.27, z + s * r * 0.45, r * 0.2, 0.04, r * 0.9, a, '#ffffff');
    obx(b, x - c * r * 0.45, y + 0.27, z - s * r * 0.45, r * 0.2, 0.04, r * 0.9, a, '#ffffff');
    obx(b, x, y + 0.27, z, r * 0.9, 0.04, r * 0.2, a, '#ffffff');
    for (let k = 0; k < 8; k++) { const t = (k / 8) * Math.PI * 2; gl.addGeometry(PRIM.sphere, M(x + Math.cos(t) * r * 0.95, y + 0.35, z + Math.sin(t) * r * 0.95, 0.35, 0.25, 0.35), '#9cff9c'); }
  }
  // árboles y palmeras en el predio, lejos de los edificios y las calles
  garden(b, S, n, seed, avoid = []) {
    const R = rng(seed), site = S.site;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < site.length; i += 2) { x0 = Math.min(x0, site[i]); x1 = Math.max(x1, site[i]); z0 = Math.min(z0, site[i + 1]); z1 = Math.max(z1, site[i + 1]); }
    const blds = [...S.blds.map((o) => grow(o.p, 3)), ...avoid];
    for (let k = 0, t = 0; k < n && t < n * 8; t++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (!pointIn(x, z, site) || blds.some((p) => pointIn(x, z, p))) continue;
      const gp = this.roadGap(x, z);
      if (isFinite(gp) && gp < 3) continue;
      if ((S.amb || []).some((a) => Math.hypot(a[0] - x, a[1] - z) < 7)) continue;
      const y = heightAt(x, z);
      if (R() < 0.5) palm(b, x, y, z, 0.9 + R() * 0.4); else tree(b, x, y, z, 0.8 + R() * 0.5);
      k++;
    }
  }

  // ---------- Hospital Luis Vernaza: los edificios de OSM, verdes con losas blancas ----------
  vernaza(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const GREEN = '#69b27d', DARK = '#2f7a4a';
    let yMain = 0;
    S.blds.forEach((o, i) => {
      const p = o.p, y = this.baseY(p), a = area(p);
      const main = i === (S.big || 0);
      const fl = main ? 6 : a > 1400 ? 5 : a > 600 ? 4 : 3, fh = 3.6;
      addPrism(bw, this.h.ccw(p.slice()), y - 1.2, y + fl * fh, GREEN, ROOF);
      this.slabs(b, p, y, fl, fh, '#f2f3ee');
      if (main) yMain = y;
      if (main) {
        const f = S.f[i], v1 = this.faceV(p, f);
        this.sign(g, 'HOSPITAL LUIS VERNAZA', Math.min(26, f.L * 0.6), 2.4, { bg: '#ffffff', fg: DARK, sub: 'JUNTA DE BENEFICENCIA DE GUAYAQUIL' }, f, 0, v1, y + fl * fh - 2.2);
        // cruz verde luminosa en la azotea (diseño propio)
        const [cx, cz] = cen(p);
        obx(gl, cx, y + fl * fh + 0.9, cz, 1.6, 6, 1.6, f.a, '#3bd16f');
        obx(gl, cx, y + fl * fh + 0.9 + 2.2, cz, 5, 1.6, 1.6, f.a, '#3bd16f');
      }
    });
    this.emergency(g, b, gl, S, yMain);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital de Niños Dr. Roberto Gilbert Elizalde ----------
  gilbert(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const f = S.mf, p = S.blds[S.main || 0].p, y = this.baseY(p);
    const L = f.L, D = f.D, BLUE = '#2a9df4', FINS = ['#e63946', '#f4b400', BLUE, '#43aa5b', '#9b5de5'];
    this.block(bw, f, -L / 2, L / 2, -D / 2, D / 2, y - 0.8, y + 18, WHITE, ROOF);
    this.block(b, f, -L / 2 - 0.2, L / 2 + 0.2, -D / 2 - 0.2, D / 2 + 0.2, y + 18, y + 18.9, '#f8f8f6', ROOF, false);
    // aletas de colores en la fachada, como bloques de juguete
    const n = Math.max(4, Math.floor(L / 9));
    for (let k = 0; k < n; k++) {
      const u = -L / 2 + (k + 0.5) * (L / n);
      if (Math.abs(u) < 14) continue; // la entrada al medio
      f.box(b, u, D / 2 + 0.45, y + 0.5, 1.4, 17.5, 0.9, FINS[k % FINS.length]);
      f.box(b, u, -D / 2 - 0.45, y + 0.5, 1.4, 17.5, 0.9, FINS[(k + 2) % FINS.length]);
    }
    // torre de hospitalización al medio con el helipuerto
    const tl = Math.min(44, L * 0.35), td = Math.min(28, D * 0.6);
    this.block(bw, f, -tl / 2, tl / 2, -td / 2, td / 2, y + 18, y + 36, WHITE, ROOF);
    for (let k = 1; k <= 5; k++) this.block(b, f, -tl / 2 - 0.15, tl / 2 + 0.15, -td / 2 - 0.15, td / 2 + 0.15, y + 18 + k * 3.6 - 0.15, y + 18 + k * 3.6 + 0.2, BLUE, BLUE, false);
    const [hx, hz] = f.F(0, 0);
    this.helipad(b, gl, hx, hz, y + 36, Math.min(9, td * 0.4), f.a);
    // entrada principal con alero amarillo
    f.box(b, 0, D / 2 + 3, y + 4.2, 24, 0.5, 6, '#f4b400');
    obx(gl, ...this.p3(f, 0, D / 2 + 0.08, y + 0.3), 14, 3, 0.1, f.a, '#fff4dc');
    this.sign(g, 'HOSPITAL DE NIÑOS', Math.min(30, L * 0.3), 2.6, { bg: BLUE, sub: 'DR. ROBERTO GILBERT ELIZALDE' }, f, 0, td / 2, y + 32);
    this.sign(g, 'HOSPITAL DE NIÑOS DR. ROBERTO GILBERT E.', Math.min(26, L * 0.3), 1.4, { bg: '#ffffff', fg: BLUE }, f, 0, D / 2 + 0.3, y + 6.2);
    // anexo
    S.blds.forEach((o, i) => {
      if (i === (S.main || 0)) return;
      const fa = S.f[i], ya = this.baseY(o.p);
      this.block(bw, fa, -fa.L / 2, fa.L / 2, -fa.D / 2, fa.D / 2, ya - 0.8, ya + 11, '#fbf3d6', ROOF);
      this.block(b, fa, -fa.L / 2 - 0.2, fa.L / 2 + 0.2, -fa.D / 2 - 0.2, fa.D / 2 + 0.2, ya + 11, ya + 11.8, '#f4b400', ROOF, false);
      this.sign(g, 'CONSULTA EXTERNA', Math.min(12, fa.L * 0.7), 1.3, { bg: BLUE }, fa, 0, fa.D / 2, ya + 8.6);
    });
    this.emergency(g, b, gl, S, y);
    this.garden(b, S, 14, 3101);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital de la Mujer Alfredo G. Paulson ----------
  paulson(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const f = S.mf, p = S.blds[S.main || 0].p, y = this.baseY(p), L = f.L, D = f.D, PINK = '#d6488a';
    this.block(bw, f, -L / 2, L / 2, -D / 2, D / 2, y - 0.8, y + 15, WHITE, ROOF);
    for (let k = 1; k <= 4; k++) this.block(b, f, -L / 2 - 0.15, L / 2 + 0.15, -D / 2 - 0.15, D / 2 + 0.15, y + k * 3.6 - 0.12, y + k * 3.6 + 0.18, k === 4 ? PINK : '#f7f7f5', ROOF, false);
    this.block(b, f, -L / 2 - 0.3, L / 2 + 0.3, -D / 2 - 0.3, D / 2 + 0.3, y + 15, y + 16, PINK, ROOF, false);
    // marco rosado de la entrada
    f.box(b, -L * 0.2, D / 2 + 0.5, y, 1.2, 15, 1, PINK);
    f.box(b, -L * 0.2 + 12, D / 2 + 0.5, y, 1.2, 15, 1, PINK);
    f.box(b, -L * 0.2 + 6, D / 2 + 2.5, y + 4, 13, 0.45, 5, PINK);
    obx(gl, ...this.p3(f, -L * 0.2 + 6, D / 2 + 0.08, y + 0.3), 9, 3, 0.1, f.a, '#fff4dc');
    this.sign(g, 'HOSPITAL DE LA MUJER', Math.min(22, L * 0.4), 2.2, { bg: PINK, sub: 'ALFREDO G. PAULSON' }, f, L * 0.15, D / 2, y + 12.2);
    S.blds.forEach((o, i) => {
      if (i === (S.main || 0)) return;
      const fa = S.f[i], ya = this.baseY(o.p);
      this.block(bw, fa, -fa.L / 2, fa.L / 2, -fa.D / 2, fa.D / 2, ya - 0.8, ya + 8, WHITE, ROOF);
      this.block(b, fa, -fa.L / 2 - 0.2, fa.L / 2 + 0.2, -fa.D / 2 - 0.2, fa.D / 2 + 0.2, ya + 8, ya + 8.8, PINK, ROOF, false);
    });
    this.emergency(g, b, gl, S, y, '#c2185b');
    this.garden(b, S, 8, 3102);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Instituto de Neurociencias Dr. Lorenzo Ponce: pabellones con techos de teja ----------
  ponce(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const CREAM = '#efe2c2', TILE = '#b4552d', avoid = [];
    let yMain = 0;
    S.blds.forEach((o, i) => {
      const f = S.f[i], y = this.baseY(o.p);
      // el pabellón ocupa el centro del espacio libre; alrededor quedan los jardines
      const iu = Math.max(4, f.L * 0.12), iv = Math.max(4, f.D * 0.15);
      const u0 = -f.L / 2 + iu, u1 = f.L / 2 - iu, v0 = -f.D / 2 + iv, v1 = f.D / 2 - iv;
      avoid.push(f.rect(u0 - 3, u1 + 3, v0 - 3, v1 + 3));
      this.block(bw, f, u0, u1, v0, v1, y - 0.8, y + 7.6, CREAM, ROOF);
      // techo de teja a cuatro aguas (escalonado)
      this.block(b, f, u0 - 1.2, u1 + 1.2, v0 - 1.2, v1 + 1.2, y + 7.6, y + 8.3, TILE, TILE, false);
      this.block(b, f, u0 + 1.5, u1 - 1.5, v0 + 1.5, v1 - 1.5, y + 8.3, y + 9.2, TILE, '#a44a26', false);
      this.block(b, f, u0 + 4, u1 - 4, v0 + 4, v1 - 4, y + 9.2, y + 9.8, '#a44a26', '#9a4322', false);
      // corredor con columnas blancas en la fachada
      const cols = Math.max(3, Math.floor((u1 - u0) / 4.5));
      for (let k = 0; k <= cols; k++) f.box(b, u0 + ((u1 - u0) * k) / cols, v1 + 1, y, 0.45, 3.6, 0.45, '#fbfaf5');
      f.box(b, (u0 + u1) / 2, v1 + 1, y + 3.6, u1 - u0 + 0.6, 0.35, 2.6, '#fbfaf5');
      if (i === (S.main || 0)) {
        yMain = y;
        this.sign(g, 'INSTITUTO DE NEUROCIENCIAS', Math.min(20, (u1 - u0) * 0.7), 1.9, { bg: '#2f5d46', sub: 'DR. LORENZO PONCE · JUNTA DE BENEFICENCIA' }, f, (u0 + u1) / 2, v1 + 2.4, y + 5.2);
      }
    });
    this.emergency(g, b, gl, S, yMain, '#a33b2a');
    this.garden(b, S, 46, 3103, avoid);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital de Especialidades Guayaquil Dr. Abel Gilbert Pontón ----------
  guayaquil(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const f = S.mf, p = S.blds[S.main || 0].p, y = this.baseY(p), L = f.L, D = f.D, BLUE = '#1d5aa8';
    const iu = 3, iv = 3;
    this.block(bw, f, -L / 2 + iu, L / 2 - iu, -D / 2 + iv, D / 2 - iv, y - 0.8, y + 12, WHITE, ROOF);
    this.block(b, f, -L / 2 + iu - 0.3, L / 2 - iu + 0.3, -D / 2 + iv - 0.3, D / 2 - iv + 0.3, y + 12, y + 13, BLUE, ROOF, false);
    // torre central de hospitalización, blanca con franjas azules
    const tl = L * 0.55, td = Math.min(24, D * 0.4);
    this.block(bw, f, -tl / 2, tl / 2, -td / 2, td / 2, y + 12, y + 34, WHITE, ROOF);
    for (let k = 1; k <= 6; k++) this.block(b, f, -tl / 2 - 0.15, tl / 2 + 0.15, -td / 2 - 0.15, td / 2 + 0.15, y + 12 + k * 3.6 - 0.2, y + 12 + k * 3.6 + 0.2, BLUE, BLUE, false);
    this.block(b, f, -tl / 2 - 0.3, tl / 2 + 0.3, -td / 2 - 0.3, td / 2 + 0.3, y + 34, y + 35, BLUE, ROOF, false);
    const [hx, hz] = f.F(tl / 4, 0);
    this.helipad(b, gl, hx, hz, y + 35, Math.min(8, td * 0.38), f.a);
    this.sign(g, 'HOSPITAL DE ESPECIALIDADES GUAYAQUIL', Math.min(36, tl * 0.8), 2.4, { bg: BLUE, sub: 'DR. ABEL GILBERT PONTÓN' }, f, 0, td / 2, y + 31.5);
    // entrada principal
    f.box(b, -L * 0.2, D / 2 - iv + 3, y + 4.2, 16, 0.5, 6, BLUE);
    obx(gl, ...this.p3(f, -L * 0.2, D / 2 - iv + 0.08, y + 0.3), 10, 3, 0.1, f.a, '#fff4dc');
    this.sign(g, 'HOSPITAL GUAYAQUIL', 12, 1.3, { bg: '#ffffff', fg: BLUE }, f, -L * 0.2, D / 2 - iv, y + 6.3);
    S.blds.forEach((o, i) => {
      if (i === (S.main || 0)) return;
      const fa = S.f[i], ya = this.baseY(o.p);
      this.block(bw, fa, -fa.L / 2, fa.L / 2, -fa.D / 2, fa.D / 2, ya - 0.8, ya + 8, '#eceeef', ROOF);
      this.block(b, fa, -fa.L / 2 - 0.2, fa.L / 2 + 0.2, -fa.D / 2 - 0.2, fa.D / 2 + 0.2, ya + 8, ya + 8.8, BLUE, ROOF, false);
    });
    this.emergency(g, b, gl, S, y);
    this.garden(b, S, 16, 3104);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital de Especialidades Teodoro Maldonado Carbo (IESS) ----------
  htmc(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const GREEN = '#0a7a4b', CONC = '#d8d0bf', CONC2 = '#e6e0d2';
    const f = S.mf, p = S.blds[S.main || 0].p, y = this.baseY(p), L = f.L, D = f.D;
    // el bloque principal: un zócalo de cuatro pisos y la torre de hospitalización de doce
    this.block(bw, f, -L / 2, L / 2, -D / 2, D / 2, y - 0.8, y + 16, CONC, ROOF);
    this.block(b, f, -L / 2 - 0.25, L / 2 + 0.25, -D / 2 - 0.25, D / 2 + 0.25, y + 16, y + 17, '#c9c0ac', ROOF, false);
    const tl = Math.min(110, L * 0.6), td = Math.min(30, D * 0.42);
    this.block(bw, f, -tl / 2, tl / 2, -td / 2, td / 2, y + 16, y + 52, CONC2, ROOF);
    for (let u = -tl / 2 + 3; u < tl / 2 - 1; u += 6) for (const s of [-1, 1]) f.box(b, u, s * (td / 2 + 0.35), y + 16, 0.9, 36, 0.7, '#b9ae97');
    this.block(b, f, -tl / 2 - 0.4, tl / 2 + 0.4, -td / 2 - 0.4, td / 2 + 0.4, y + 52, y + 53.4, '#b9ae97', ROOF, false);
    f.box(b, tl / 2 - 8, 0, y + 53.4, 8, 4, 8, '#a89f8c'); // cuarto de máquinas
    this.sign(g, 'IESS', 9, 3.4, { bg: GREEN }, f, -tl / 4, td / 2 + 0.4, y + 49);
    this.sign(g, 'HOSPITAL DE ESPECIALIDADES TEODORO MALDONADO CARBO', Math.min(46, L * 0.45), 2.2, { bg: GREEN, sub: 'INSTITUTO ECUATORIANO DE SEGURIDAD SOCIAL' }, f, 0, D / 2, y + 12.6);
    f.box(b, -L * 0.25, D / 2 + 3.2, y + 4.4, 22, 0.55, 6.4, GREEN);
    obx(gl, ...this.p3(f, -L * 0.25, D / 2 + 0.08, y + 0.3), 16, 3, 0.1, f.a, '#fff4dc');
    // los otros bloques del complejo
    const low = (fa, ya, fl, col, label) => {
      this.block(bw, fa, -fa.L / 2, fa.L / 2, -fa.D / 2, fa.D / 2, ya - 0.8, ya + fl * 3.8, col, ROOF);
      this.block(b, fa, -fa.L / 2 - 0.2, fa.L / 2 + 0.2, -fa.D / 2 - 0.2, fa.D / 2 + 0.2, ya + fl * 3.8, ya + fl * 3.8 + 0.9, GREEN, ROOF, false);
      if (label) this.sign(g, label, Math.min(18, fa.L * 0.7), 1.5, { bg: GREEN }, fa, 0, fa.D / 2, ya + fl * 3.8 - 2);
    };
    S.blds.forEach((o, i) => { if (i !== (S.main || 0)) low(S.f[i], this.baseY(o.p), i % 2 ? 3 : 4, CONC, null); });
    const sub = (o, labels, fls) => {
      if (!o) return;
      o.blds.forEach((bl, i) => low(frame(bl.p, bl.front), this.baseY(bl.p), fls[i] || 2, CONC2, labels[i]));
    };
    sub(S.ce, ['CONSULTA EXTERNA'], [3]);
    sub(S.h3, ['HTMC · BLOQUE 3', null], [4, 2]);
    for (const [o, fl, label] of [[S.dial, 2, 'UNIDAD DE DIÁLISIS'], [S.dir, 4, 'DIRECCIÓN PROVINCIAL IESS GUAYAS']]) {
      if (!o) continue;
      const fa = frame(o.p, o.front), ya = this.baseY(o.p);
      addPrism(bw, this.h.ccw(o.p.slice()), ya - 0.8, ya + fl * 3.8, CONC2, ROOF);
      this.slabs(b, o.p, ya, fl, 3.8, GREEN);
      this.sign(g, label, Math.min(16, fa.L * 0.8), 1.4, { bg: GREEN }, fa, 0, this.faceV(o.p, fa), ya + fl * 3.8 - 1.6);
    }
    // helipuerto en el piso, junto a la emergencia
    if (S.heli) { const [x, z] = S.heli; this.helipad(b, gl, x, z, heightAt(x, z), 8.5, f.a); }
    this.emergency(g, b, gl, S, y, '#c8102e');
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital Clínica Panamericana ----------
  panamericana(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const f = S.mf, p = S.blds[0].p, y = this.baseY(p), BLUE = '#1e4f9c';
    addPrism(bw, this.h.ccw(p.slice()), y - 0.8, y + 8, WHITE, ROOF);
    this.slabs(b, p, y, 2, 4, BLUE, false);
    const tl = f.L * 0.7, td = f.D * 0.6;
    this.block(bw, f, -tl / 2, tl / 2, -td / 2 + f.D * 0.1, td / 2 + f.D * 0.1, y + 8, y + 30, WHITE, ROOF);
    const v0 = -td / 2 + f.D * 0.1, v1 = td / 2 + f.D * 0.1;
    for (let k = 0; k < 6; k++) {
      const yy = y + 9.6 + k * 3.6;
      f.box(gl, 0, v1 + 0.12, yy, tl - 4, 1.4, 0.2, '#9fc6ea');
      f.box(gl, 0, v0 - 0.12, yy, tl - 4, 1.4, 0.2, '#9fc6ea');
      f.box(gl, -tl / 2 - 0.12, (v0 + v1) / 2, yy, 0.2, 1.4, td - 4, '#9fc6ea');
      f.box(gl, tl / 2 + 0.12, (v0 + v1) / 2, yy, 0.2, 1.4, td - 4, '#9fc6ea');
    }
    // franja azul en la esquina, cuarto de máquinas y tanque en la azotea, ventanas del podio
    f.box(b, tl / 2 - 1.2, v1 + 0.3, y + 8, 2.4, 23, 0.4, BLUE);
    f.box(b, -tl * 0.15, (v0 + v1) / 2, y + 31, tl * 0.3, 3.2, td * 0.35, '#d9dde2');
    f.box(b, tl * 0.25, (v0 + v1) / 2 - td * 0.2, y + 31, 3.2, 2.6, 3.2, '#8c96a0');
    for (let k = 0; k < 2; k++) f.box(gl, 0, this.faceV(p, f) + 0.12, y + 2.4 + k * 3.2, f.L - 6, 1.3, 0.2, '#9fc6ea');
    this.block(b, f, -tl / 2 - 0.3, tl / 2 + 0.3, -td / 2 + f.D * 0.1 - 0.3, td / 2 + f.D * 0.1 + 0.3, y + 30, y + 31, BLUE, ROOF, false);
    this.sign(g, 'HOSPITAL CLÍNICA PANAMERICANA', Math.min(26, tl * 0.85), 2.2, { bg: BLUE }, f, 0, td / 2 + f.D * 0.1, y + 32.6);
    this.sign(g, 'CLÍNICA PANAMERICANA', Math.min(16, f.L * 0.5), 1.4, { bg: '#ffffff', fg: BLUE }, f, -f.L * 0.15, this.faceV(p, f), y + 6.4);
    this.emergency(g, b, gl, S, y);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Clínica San Francisco y su Torre Médica II ----------
  sanfrancisco(S) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const SKY = '#3d8fd1';
    S.blds.forEach((o, i) => {
      const f = S.f[i], p = o.p, y = this.baseY(p), main = i === (S.main || 0);
      const fl = main ? 7 : 10, fh = 3.5;
      addPrism(bw, this.h.ccw(p.slice()), y - 0.8, y + fl * fh, main ? '#f2f4f6' : '#cfe1f0', ROOF);
      this.slabs(b, p, y, fl, fh, main ? SKY : '#f2f4f6');
      this.sign(g, main ? 'CLÍNICA SAN FRANCISCO' : 'TORRE MÉDICA II', Math.min(main ? 18 : 12, f.L * 0.8), 1.8, { bg: SKY }, f, 0, this.faceV(p, f), y + fl * fh - 2.4);
      if (main) this.emergency(g, b, gl, S, y);
    });
    return this.pack(g, b, bw, gl);
  }
}
