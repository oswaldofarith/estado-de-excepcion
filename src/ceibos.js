// Los Ceibos y la ESPOL (arte original, formas simplificadas): el campus Gustavo Galindo de la ESPOL con su
// portada, el Rectorado, la Biblioteca Central, los letreros de las facultades, el lago con su muelle y los
// monumentos de la plaza; los colegios Alemán Humboldt, Balandra Cruz del Sur y Blue Hill; Riocentro Ceibos
// y su expansión al otro lado de la Av. del Bombero, La Piazza, el Hospital del IESS, el Edificio Grace, el
// C.C. Vista San Eduardo, el Teatro Centro de Arte, el kartódromo y los moteles de la Av. Madre Teresa de
// Calcuta. Como en north.js, cada lugar se arma al acercarse y se libera al alejarse. Los contornos vienen
// de OpenStreetMap (data/places.json → ceibos); los marcados como aproximados no tienen contorno allí.
import * as THREE from 'three';
import { ambSpot } from './ambulance.js';
import { Builder, PRIM, M, addPrism, addRibbon, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { edgesNear, distToEdge } from './graph.js';
import { heightAt } from './terrain.js';
import { rng, cen, obx, frame, line, tree, palm, bench, lamp, parkedCar, figure, flag, twoSided, glassMat } from './oeste.js';

const TAU = Math.PI * 2;
const NAVY = '#0b3d6e', GOLD = '#f2a900';
const CARS = ['#e8e8e8', '#1f2a36', '#8a929a', '#3a5f8a', '#f2f2f2', '#2f2f2f', '#9b2c2c', '#c9b48a'];
const hf = (x, z) => heightAt(x, z);

// lados de un contorno con su normal hacia afuera
function pointInRing(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function ringDist(x, z, p) {
  let d = Infinity;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    d = Math.min(d, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return d;
}
function ringEdges(p) {
  const out = [], n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1], L = Math.hypot(bx - ax, bz - az);
    if (L < 0.5) continue;
    const ex = (bx - ax) / L, ez = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    let ox = -ez, oz = ex;
    if (pointInRing(mx + ox * 0.6, mz + oz * 0.6, p)) { ox = -ox; oz = -oz; }
    out.push({ L, ex, ez, ox, oz, mx, mz, a: Math.atan2(ez, ex) });
  }
  return out;
}
// pirámide truncada de base cuadrada (caras planas)
const TRUNC = (() => { const g = new THREE.CylinderGeometry(0.21, 0.5, 1, 4, 1).toNonIndexed(); g.deleteAttribute('normal'); g.computeVertexNormals(); return g; })();
const skyMat = new THREE.MeshLambertMaterial({ color: '#4d7590', transparent: true, opacity: 0.85 });
const orbMat = new THREE.MeshLambertMaterial({ color: '#cfeeff', transparent: true, opacity: 0.5, depthWrite: false });
// tortuga gigante (escultura de diseño propio) mirando hacia (dx, dz)
function tortoise(b, x, y, z, dx, dz, s) {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const a = Math.atan2(dz, dx), ry = Math.atan2(dx, dz), P = (f, sd) => [x + dx * f * s - dz * sd * s, z + dz * f * s + dx * sd * s];
  const BR = '#6e6a58', SK = '#7f7a66';
  obx(b, x, y, z, 7 * s, 0.4 * s, 5 * s, a, '#9b9a94');
  for (const [f, sd] of [[1.5, 1.6], [1.5, -1.6], [-1.5, 1.5], [-1.5, -1.5]]) { const [px, pz] = P(f, sd); b.addGeometry(PRIM.cyl8, M(px, y + 0.4 * s + 0.6 * s, pz, 1 * s, 1.2 * s, 1 * s), SK); }
  b.addGeometry(PRIM.cyl16, M(x, y + 1.25 * s, z, 5.6 * s, 0.4 * s, 4.4 * s, -a), '#5b5747');
  b.addGeometry(PRIM.hemi, M(x, y + 1.4 * s, z, 5.2 * s, 3.2 * s, 4.1 * s, -a), BR);
  for (const [f, sd] of [[0, 0], [1.2, 0.8], [1.2, -0.8], [-1.2, 0.8], [-1.2, -0.8]]) { const [px, pz] = P(f, sd); b.addGeometry(PRIM.sphere, M(px, y + (2.6 + (f || sd ? -0.45 : 0.3)) * s, pz, 1.4 * s, 0.7 * s, 1.3 * s), '#635f4f'); }
  const [nx, nz] = P(2.9, 0); b.addGeometry(PRIM.cyl8, M(nx, y + 2.1 * s, nz, 0.8 * s, 1.9 * s, 0.8 * s, ry, 0.75), SK);
  const [hx, hz] = P(3.6, 0); b.addGeometry(PRIM.sphere, M(hx, y + 2.9 * s, hz, 1.1 * s, 0.85 * s, 1.3 * s, ry), SK);
}
// estandarte blanco con franja celeste (de diseño propio)
function banner(b, x, y0, z, h, nx, nz) {
  b.addGeometry(PRIM.cyl6, M(x, y0 + h / 2, z, 0.18, h, 0.18), '#d9dcdf');
  const tx = -nz, tz = nx, a = Math.atan2(tz, tx), w = 3.8, cx = x + tx * (w / 2 + 0.15), cz = z + tz * (w / 2 + 0.15);
  obx(b, cx, y0 + h - 2.2, cz, w, 2, 0.06, a, '#ffffff');
  obx(b, cx, y0 + h - 1.7, cz, w, 0.5, 0.08, a, '#3fa7e0');
}

export class Ceibos {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.ceibos) || {};
    this.S = S; this.w = w;
    const FR = S.front || {};
    const aprox = new Set(S.aprox || []);
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (f, d) => f.F(0, f.D / 2 + d);
    const fr = (this.fr = {});
    const F = (k, ring = S[k], front = FR[k]) => (ring ? (fr[k] = frame(ring, front)) : null);
    const E = S.espol || {};

    // ---------- ESPOL: campus Gustavo Galindo ----------
    if (E.gate) {
      const G = E.gate;
      info('espol', 'ESPOL · Campus Gustavo Galindo', 'La Escuela Superior Politécnica del Litoral en el km 30.5 de la Perimetral: el Rectorado, la Biblioteca Central, las facultades, el lago y el bosque protector.', G.x, G.z, 600, { short: 'ESPOL', big: true });
      north.site('cb-espol-portada', G.x, G.z, 40, () => this.espolGate(G));
      const tx = -G.oz, tz = G.ox;
      for (const s of [-1, 1]) this.post('espol-pilar-' + s, G.x + tx * s * (G.w / 2 + 2), G.z + tz * s * (G.w / 2 + 2), 2.4);
      lm.pos.espolportada = [G.x + G.ox * 25, G.z + G.oz * 25];
    }
    if (E.rectorado) {
      const f = (fr.rectorado = frame(E.rectorado, FR.rectorado));
      this.solidOnce('rectorado', h.ccw(E.rectorado));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('rectorado', 'Rectorado de la ESPOL', 'El edificio del rectorado, con su pórtico y las banderas, junto a la plaza del obelisco y el busto del Ing. Gustavo Galindo.', f.cx, f.cz, 60, { short: 'Rectorado ESPOL' });
      north.site('cb-rectorado', f.cx, f.cz, 70, () => this.rectorado(f));
      lm.pos.espol = at(f, 22);
      // ?en=rectorado aparece (main.js suma 25 m en x y z) en la calle de servicio frente al pórtico, mirando el edificio
      { const [sx, sz] = f.F(14, 36); lm.pos.rectorado = [sx - 25, sz - 25]; }
    }
    if (E.obelisco) {
      const P = E.obelisco;
      for (const [k, p, d] of [['obelisco', E.obelisco, 5.4], ['busto', E.busto, 1.6], ['galapago', E.galapago, 2.4]]) if (p) this.post('espol-' + k, p.x, p.z, d);
      north.site('cb-espol-plaza', P.x, P.z, 30, () => this.espolPlaza());
      lm.pos.espolplaza = [P.x, P.z];
    }
    if (E.biblioteca) {
      const f = (fr.biblioteca = frame(E.biblioteca, FR.biblioteca));
      this.solidOnce('biblioteca', h.ccw(E.biblioteca));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('biblioteca', 'Biblioteca Central de la ESPOL', 'La biblioteca del campus Gustavo Galindo: salas de lectura con ventanales y la escalinata de la entrada.', f.cx, f.cz, 55, { short: 'Biblioteca ESPOL' });
      north.site('cb-biblioteca', f.cx, f.cz, 60, () => this.biblioteca(f));
      lm.pos.biblioteca = at(f, 16);
    }
    if (E.lake) {
      const [cx, cz] = cen(E.lake);
      info('lagoespol', 'Lago de la ESPOL', 'El lago artificial del campus, con su sendero alrededor, el muelle y los kayaks del club de canotaje.', cx, cz, 120, { short: 'Lago ESPOL' });
      north.site('cb-lago', cx, cz, 140, () => this.lake(E.lake));
      // el muelle: desde la orilla más cercana a la calle hacia el centro
      this.dock = this.dockOf(E.lake);
      if (this.dock) lm.pos.lagoespol = lm.pos.lago = [this.dock.x - this.dock.nx * 18, this.dock.z - this.dock.nz * 18];
    }
    for (const fac of E.facs || []) {
      const f = frame(fac.ring, fac.front);
      fac.f = f;
      const key = fac.k.toLowerCase();
      info('fac-' + key, `${fac.k} · ESPOL`, fac.n + ', en el campus Gustavo Galindo.', f.cx, f.cz, 50, { short: fac.k });
      north.site('cb-fac-' + key, f.cx, f.cz, 45, () => this.facSign(fac));
      const [sx, sz] = f.F(0, f.D / 2 + 5);
      this.post('fac-' + key, sx, sz, 1.2);
      lm.pos[key] = at(f, 14);
    }

    // ---------- colegios ----------
    const school = (key, name, desc, short, o, posKeys) => {
      const ring = S[key];
      if (!ring) return;
      const [cx, cz] = cen(ring);
      info(key, name, desc, cx, cz, 120, { short });
      const e = this.entryOf(ring, FR[key]);
      if (!e) return;
      const tx = -e.nz, tz = e.nx;
      for (const s of [-1, 1]) this.post(`${key}-pilar-${s}`, e.x + tx * s * 6, e.z + tz * s * 6, 1.6);
      north.site('cb-' + key, e.x, e.z, 35, () => this.schoolGate(e, o));
      for (const k of posKeys) lm.pos[k] = [e.x + e.nx * 15, e.z + e.nz * 15];
    };
    school('humboldt', 'Colegio Alemán Humboldt', 'El colegio alemán de Guayaquil, en Los Ceibos: su portada con el nombre y las banderas.', 'Colegio Alemán',
      { name: 'COLEGIO ALEMÁN HUMBOLDT', sub: 'DEUTSCHE HUMBOLDT-SCHULE GUAYAQUIL', bg: '#13294b', trim: '#ffffff', flags: ['ec', 'de'] }, ['humboldt', 'colegioaleman']);
    school('balandra', 'Unidad Educativa Balandra Cruz del Sur', 'El colegio Balandra Cruz del Sur, entre Los Ceibos y Santa Cecilia: portada con el nombre y su escudo de diseño propio.', 'Balandra',
      { name: 'UNIDAD EDUCATIVA BALANDRA', sub: 'CRUZ DEL SUR', bg: '#123a6b', trim: '#c8102e', flags: ['ec', 'gye'] }, ['balandra', 'cruzdelsur']);
    if (F('bluehill')) {
      const f = fr.bluehill;
      this.solidOnce('bluehill', h.ccw(f.rect(-f.L / 2 + 4, f.L / 2 - 4, -f.D / 2 + 4, f.D / 2 - 12)));
      info('bluehill', 'Blue Hill College', 'El colegio e instituto Blue Hill: pabellón de aulas, cancha y su portada azul (predio aproximado).', f.cx, f.cz, 70, { short: 'Blue Hill' });
      north.site('cb-bluehill', f.cx, f.cz, 60, () => this.blueHill(f));
      lm.pos.bluehill = at(f, 12);
    }

    // ---------- Riocentro Ceibos, su expansión y La Piazza ----------
    if (F('riocentro')) {
      const f = fr.riocentro;
      this.solidOnce('riocentro', h.ccw(S.riocentro));
      info('riocentroceibos', 'C.C. Riocentro Ceibos', 'El centro comercial de la Av. del Bombero: tiendas, supermercado, patio de comidas y cines, con el parqueo al frente.', f.cx, f.cz, 140, { short: 'Riocentro Ceibos', big: true });
      north.site('cb-riocentro', f.cx, f.cz, 140, () => this.mall(f, S.riocentro, { name: 'RIOCENTRO CEIBOS', H: 16, wall: '#ece4d4', band: '#2d4a5e', seed: 21 }));
      lm.pos.riocentroceibos = at(f, 10);
    }
    if (F('riocentro2')) {
      const f = fr.riocentro2;
      const B = (this.rc2B = { u0: -f.L * 0.4, u1: f.L * 0.4, v0: -f.D / 2 + 5, v1: -f.D / 2 + f.D * 0.55 });
      const r = f.rect(B.u0, B.u1, B.v0, B.v1);
      this.solidOnce('riocentro2', h.ccw(r));
      info('riocentroceibos2', 'Riocentro Ceibos (expansión)', 'La ampliación de Riocentro Ceibos al otro lado de la Av. del Bombero: más tiendas, restaurantes y parqueo.', f.cx, f.cz, 110, { short: 'Riocentro Ceibos 2' });
      north.site('cb-riocentro2', f.cx, f.cz, 120, () => this.mall(f, r, { name: 'RIOCENTRO CEIBOS', sub: 'EXPANSIÓN', H: 12, wall: '#efe9dd', band: '#2d4a5e', seed: 22, lot: [B.v1 + 10, f.D / 2 - 4, B.u0, B.u1] }));
      lm.pos.riocentroceibos2 = lm.pos.riocentro2 = at(f, 8);
    }
    if (F('piazza')) {
      const f = fr.piazza;
      this.solidOnce('piazza', h.ccw(S.piazza));
      info('piazza', 'C.C. La Piazza Ceibos', 'El centro comercial de estilo italiano junto al Riocentro: portales con arcos, la torre del reloj y restaurantes.', f.cx, f.cz, 90, { short: 'La Piazza' });
      north.site('cb-piazza', f.cx, f.cz, 90, () => this.piazza(f));
      lm.pos.piazza = lm.pos.lapiazza = at(f, 10);
    }

    // ---------- Hospital IESS Los Ceibos ----------
    if (F('iess')) {
      const f = fr.iess;
      this.solidOnce('iess', h.ccw(S.iess));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      info('iessceibos', 'Hospital General del Norte de Guayaquil IESS Los Ceibos', 'El gran hospital del Seguro Social en Los Ceibos: torre de hospitalización, emergencia con marquesina y helipuerto en la azotea.', f.cx, f.cz, 160, { short: 'Hospital IESS Ceibos', big: true, kind: 'hosp' });
      north.site('cb-iess', f.cx, f.cz, 150, () => this.iess(f));
      {
        let v1 = -Infinity; const ring = S.iess;
        for (let i = 0; i < ring.length; i += 2) v1 = Math.max(v1, (ring[i] - f.cx) * f.nx + (ring[i + 1] - f.cz) * f.nz);
        for (const du of [-4, 4]) ambSpot(...f.F(-f.L * 0.25 + du, v1 + 6), f.a, 'IESS Los Ceibos');
      }
      lm.pos.iessceibos = lm.pos.hospitalceibos = at(f, 14);
    }

    // ---------- Edificio Grace y C.C. Vista San Eduardo (aproximados) ----------
    if (F('grace')) {
      const f = fr.grace;
      this.solidOnce('grace', h.ccw(S.grace));
      info('grace', 'Edificio Grace', 'Torre de oficinas de vidrio sobre la Av. del Bombero, en Los Ceibos' + (aprox.has('grace') ? ' (ubicación aproximada).' : '.'), f.cx, f.cz, 70, { short: 'Edificio Grace' });
      north.site('cb-grace', f.cx, f.cz, 80, () => this.grace(f));
      lm.pos.grace = lm.pos.edificiograce = at(f, 14);
    }
    if (F('vista')) {
      const f = fr.vista;
      const B = (this.vB = { u0: -f.L / 2, u1: f.L / 2, v0: -f.D / 2, v1: f.D / 2 - 9 });
      this.solidOnce('vista', h.ccw(f.rect(B.u0, B.u1, B.v0, B.v1)));
      info('vistasaneduardo', 'C.C. Vista San Eduardo', 'Plaza comercial de La Vista de San Eduardo, junto a sus condominios' + (aprox.has('vista') ? ' (ubicación y forma aproximadas).' : '.'), f.cx, f.cz, 70, { short: 'Vista San Eduardo' });
      north.site('cb-vista', f.cx, f.cz, 70, () => this.vista(f));
      lm.pos.vistasaneduardo = at(f, 10);
    }

    // ---------- Teatro Centro de Arte ----------
    if (F('teatro')) {
      const f = fr.teatro;
      this.solidOnce('teatro', h.ccw(S.teatro));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('centrodearte', 'Teatro Centro de Arte', 'El teatro de la Sociedad Femenina de Cultura en el km 3.5 de la Vía a la Costa: la caja escénica, el vestíbulo de vidrio y la marquesina.', f.cx, f.cz, 90, { short: 'Centro de Arte' });
      north.site('cb-teatro', f.cx, f.cz, 80, () => this.teatro(f));
      lm.pos.centrodearte = lm.pos.teatrocentrodearte = at(f, 18);
    }

    // ---------- Kartódromo ----------
    if (S.kart) {
      const [cx, cz] = cen(S.kart);
      info('kartodromo', 'Kartódromo Internacional de Guayaquil', 'La pista de karts junto al Centro de Arte: curvas con pianos rojos y blancos, llantas en las curvas y los boxes.', cx, cz, 120, { short: 'Kartódromo' });
      north.site('cb-kart', cx, cz, 130, () => this.kart(S.kart));
      lm.pos.kartodromo = lm.pos.karts = [S.kart[0], S.kart[1]];
    }

    // ---------- moteles ----------
    (S.motels || []).forEach((m, i) => {
      const f = (m.f = frame(m.ring, m.front));
      this.solidOnce('motel-' + i, h.ccw(m.ring));
      const nm = 'Motel ' + m.n.charAt(0) + m.n.slice(1).toLowerCase();
      info('motel-' + i, nm, 'Uno de los moteles de la Av. Madre Teresa de Calcuta, la avenida de los moteles junto al Centro de Arte: muro, cocheras con cortina y su letrero de neón.', f.cx, f.cz, 40, { short: i < 4 ? nm : undefined });
      north.site('cb-motel-' + i, f.cx, f.cz, 40, () => this.motel(m));
      const k = m.n.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
      if (!lm.pos[k]) lm.pos[k] = at(f, 10);
    });

    // ---------- barrios para ?en= ----------
    for (const [k, p] of Object.entries(S.spots || {})) if (!lm.pos[k]) lm.pos[k] = [p.x, p.z];
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, bw, gl, extra = []) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    for (const [bb, m] of extra) if (bb.idx.length) g.add(new THREE.Mesh(bb.build(), m));
    return g;
  }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  sign(g, text, w, ht, opts, f, u, v, y, off = 0.12) { const [x, z] = f.F(u, v); g.add(this.h.put(this.h.sign(text, w, ht, opts), x + f.nx * off, y, z + f.nz * off, f.nx, f.nz)); }
  roadGap(x, z) {
    let best = Infinity;
    for (const e of edgesNear(x, z, 40)) best = Math.min(best, distToEdge(e, x, z).d - (e.w || 6) / 2);
    return best;
  }
  clear(x, z, m) { const g = this.roadGap(x, z); return !isFinite(g) || g > m; }
  // punto de la orilla del contorno más cercano a la calle, con la normal hacia afuera
  entryOf(ring, front) {
    const n = ring.length / 2, [cx, cz] = cen(ring);
    let best = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x = (ring[i * 2] + ring[j * 2]) / 2, z = (ring[i * 2 + 1] + ring[j * 2 + 1]) / 2;
      const L = Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]);
      if (L < 16) continue;
      const g = this.roadGap(x, z);
      const score = isFinite(g) ? g : front ? -((x - cx) * front[0] + (z - cz) * front[1]) : 0;
      if (!best || score < best.score) best = { score, x, z };
    }
    if (!best) return null;
    let nx = best.x - cx, nz = best.z - cz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    return { x: best.x - nx * 3, z: best.z - nz * 3, nx, nz };
  }
  // edificio con la planta real (y la altura de su base en el terreno)
  footprint(bw, ring, y0, y1, wall, roof, windows = true) { addPrism(bw, this.h.ccw(ring), y0, y1, wall, roof, { windows }); }
  baseY(ring) { let lo = Infinity; for (let i = 0; i < ring.length; i += 2) lo = Math.min(lo, heightAt(ring[i], ring[i + 1])); return isFinite(lo) ? lo : 0; }

  // ---------- ESPOL ----------
  espolGate(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(G.x, G.z), tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), half = G.w / 2 + 2;
    for (const s of [-1, 1]) {
      const x = G.x + tx * s * half, z = G.z + tz * s * half;
      obx(b, x, y, z, 2.2, 9, 2.2, a, '#f1efe9');
      obx(b, x, y + 9, z, 2.8, 0.6, 2.8, a, NAVY);
      obx(b, x, y, z, 2.6, 1.2, 2.6, a, '#9aa3ab');
    }
    obx(b, G.x, y + 9, G.z, half * 2 + 3, 2, 1.6, a, NAVY);
    obx(b, G.x, y + 8.6, G.z, half * 2 + 3, 0.4, 1.8, a, GOLD);
    twoSided(g, this.h, 'ESPOL', 10, 1.6, { bg: NAVY, fg: '#ffffff', sub: 'CAMPUS GUSTAVO GALINDO' }, G.x, y + 10, G.z, G.ox, G.oz, 0.85);
    // garita a un lado y el separador con jardinera
    const gx = G.x + tx * (half + 5), gz = G.z + tz * (half + 5);
    if (this.clear(gx, gz, 1)) { obx(b, gx, y, gz, 3.2, 3, 3.2, a, '#e4e0d6'); obx(b, gx, y + 3, gz, 3.8, 0.3, 3.8, a, NAVY); obx(gl, gx + G.ox * 1.62, y + 1.2, gz + G.oz * 1.62, 2.2, 1.1, 0.05, a, '#bcd6e8'); }
    for (const s of [-1, 1]) for (let k = 1; k <= 4; k++) {
      const x = G.x - G.ox * k * 9 + tx * s * (half + 3), z = G.z - G.oz * k * 9 + tz * s * (half + 3);
      if (this.clear(x, z, 1.5)) palm(b, x, heightAt(x, z), z, 1);
    }
    return this.pack(g, b, null, gl);
  }
  rectorado(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), sky = new Builder(), E = this.S.espol;
    const ring = E.rectorado, y = this.baseY(ring), H = 8.2;
    const CREAM = '#ebe1ca', EAVE = '#f6f2e9', DARK = '#23303a', MULL = '#d8d1c0';
    // dos pisos de muro crema sobre la planta real (las ventanas van aparte)
    this.footprint(bw, ring, y, y + H, CREAM, '#d4cfc4', false);
    const edges = ringEdges(ring), dRing = (x, z) => ringDist(x, z, ring);
    let sign = null;
    edges.forEach((e, i) => {
      const front = e.ox * f.nx + e.oz * f.nz, por = front > 0.5 && e.L > 6;
      const P = (t, o) => [e.mx + e.ex * t + e.ox * o, e.mz + e.ez * t + e.oz * o];
      // planta baja de vidrio oscuro y la franja de ventanas del segundo piso, con parantes claros
      if (e.L > 2.5) {
        for (const [y0, h] of [[0.6, 2.7], [4.3, 2.3]]) {
          const [x, z] = P(0, 0.06); obx(b, x, y + y0, z, e.L - 1.2, h, 0.12, e.a, DARK);
          for (let t = -e.L / 2 + 1.4; t < e.L / 2 - 1; t += 1.8) { const [mx, mz] = P(t, 0.14); obx(b, mx, y + y0, mz, 0.14, h, 0.1, e.a, MULL); }
        }
      }
      // alero plano: hondo sobre el pórtico del frente, corto en los otros lados
      const w = por ? 4.4 : 1.4, [ex, ez] = P(0, w / 2);
      obx(b, ex, y + H - 0.62 - (i % 2) * 0.03, ez, e.L + w, 0.56, w, e.a, EAVE);
      if (!por) return;
      // piso del pórtico y columnas cuadradas
      const [px, pz] = P(0, w / 2); obx(b, px, y, pz, e.L, 0.18, w, e.a, '#cbc4b4');
      const nc = Math.max(1, Math.round(e.L / 5));
      for (let k = 0; k <= nc; k++) {
        const t = -e.L / 2 + 0.6 + (k / nc) * (e.L - 1.2), [cx, cz] = P(t, w - 0.6);
        if (this.clear(cx, cz, 0.4)) obx(b, cx, y, cz, 0.7, H - 0.62, 0.7, e.a, '#f3eee3');
      }
      if (!sign || e.L * front > sign.L * sign.front) sign = { ...e, front, w };
    });
    // letras «espol» sobre la esquina del alero y la placa con el 6⁴ (rotulado propio)
    if (sign) {
      const e = sign, t = e.L / 2 - 4.5, o = e.w + 0.08;
      const x = e.mx + e.ex * t + e.ox * o, z = e.mz + e.ez * t + e.oz * o;
      g.add(this.h.put(this.h.sign('espol', 5.2, 1.6, { bg: '', fg: '#1c6db5' }), x, y + H + 0.55, z, e.ox, e.oz));
      obx(b, x - e.ox * 0.05, y + H - 0.06, z - e.oz * 0.05, 5.6, 0.12, 0.4, e.a, EAVE);
      const t2 = e.L / 2 - 1.2, x2 = e.mx + e.ex * t2 + e.ox * 0.2, z2 = e.mz + e.ez * t2 + e.oz * 0.2;
      g.add(this.h.put(this.h.sign('6⁴', 1.3, 1.3, { bg: '#1c6db5', fg: '#ffffff' }), x2, y + 3.6, z2, e.ox, e.oz));
    }
    // banda de claraboyas a lo largo del techo
    for (const v of [9, -3, -15]) for (let u = -56; u <= 56; u += 3.6) {
      const ok = [[-1.8, -1.6], [1.8, -1.6], [1.8, 1.6], [-1.8, 1.6]].every(([du, dv]) => { const [x, z] = f.F(u + du, v + dv); return pointInRing(x, z, ring) && dRing(x, z) > 1.2; });
      if (!ok) continue;
      f.box(b, u, v, y + H, 3.2, 0.4, 2.6, '#e6e1d6');
      f.box(sky, u, v, y + H + 0.4, 3.0, 0.9, 2.2, '#3b5a70');
    }
    // jardín del frente: césped, setos de ixoras rojas y palmeras
    const R = rng(91);
    for (let u = -64; u <= 64; u += 4) for (let v = 2; v <= 62; v += 4) {
      const [x, z] = f.F(u, v);
      if (pointInRing(x, z, ring) || dRing(x, z) < 5.2 || !this.clear(x, z, 3)) continue;
      obx(b, x, hf(x, z) + 0.02, z, 4.05, 0.06, 4.05, f.a, R() < 0.5 ? '#5e9a43' : '#66a247');
    }
    for (const e of edges) {
      if (e.ox * f.nx + e.oz * f.nz <= 0.5 || e.L < 6) continue;
      for (let t = -e.L / 2 + 1; t <= e.L / 2 - 1; t += 1.3) {
        const x = e.mx + e.ex * t + e.ox * 5.6, z = e.mz + e.ez * t + e.oz * 5.6;
        if (pointInRing(x, z, ring) || dRing(x, z) < 5.3 || !this.clear(x, z, 0.9)) continue;
        const yy = hf(x, z); obx(b, x, yy, z, 1.3, 0.55, 0.9, e.a, '#3d7634'); obx(b, x, yy + 0.55, z, 1.2, 0.22, 0.8, e.a, R() < 0.8 ? '#d3242e' : '#e8433b');
      }
    }
    for (const [u, v] of [[-50, 26], [-40, 44], [-20, 44], [-3, 40], [28, 30], [33, 44], [48, 30], [55, 18]]) {
      const [x, z] = f.F(u, v); if (dRing(x, z) > 7 && !pointInRing(x, z, ring) && this.clear(x, z, 2.5)) palm(b, x, hf(x, z), z, 0.95 + R() * 0.25);
    }
    // la tortuga gigante del jardín (escultura de diseño propio)
    const [tx, tz] = f.F(-30, 34);
    if (this.clear(tx, tz, 3)) {
      tortoise(b, tx, hf(tx, tz), tz, f.nx, f.nz, 1);
      for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU, x = tx + Math.cos(t) * 4.6, z = tz + Math.sin(t) * 4.6; const yy = hf(x, z); obx(b, x, yy, z, 1.1, 0.5, 0.7, -t + Math.PI / 2, '#3d7634'); obx(b, x, yy + 0.5, z, 1, 0.2, 0.6, -t + Math.PI / 2, '#d3242e'); }
    }
    // tótem negro con el sello celeste junto al acceso
    const [ox, oz] = f.F(-9, 45);
    if (this.clear(ox, oz, 1.2)) {
      const yy = hf(ox, oz), ry = Math.atan2(f.nx, f.nz);
      obx(b, ox, yy, oz, 1.6, 0.3, 0.8, f.a, '#6b6f73');
      obx(b, ox, yy + 0.3, oz, 1.4, 4.2, 0.45, f.a, '#18191b');
      for (const [r, c, d] of [[1.1, '#3fa7e0', 0.24], [0.78, '#ffffff', 0.27], [0.52, '#3fa7e0', 0.3]]) b.addGeometry(PRIM.cyl16, M(ox + f.nx * d, yy + 3.2, oz + f.nz * d, r, 0.04, r, ry, Math.PI / 2), c);
      g.add(this.h.put(this.h.sign('ESPOL', 1.2, 0.36, { bg: '', fg: '#e9eef2' }), ox + f.nx * 0.24, yy + 1.7, oz + f.nz * 0.24, f.nx, f.nz));
    }
    // garita del guardia con la pluma de la barrera (levantada) en la entrada del camino curvo
    const [gx, gz] = f.F(-6, 44.5), [bx, bz] = f.F(-2.8, 46);
    if (this.clear(gx, gz, 1.6)) {
      const yy = hf(gx, gz);
      obx(b, gx, yy, gz, 2.8, 2.6, 2.6, f.a, '#ece6d8'); obx(b, gx, yy + 2.6, gz, 3.4, 0.3, 3.2, f.a, '#1c6db5');
      obx(b, gx + f.nx * 1.31, yy + 1.1, gz + f.nz * 1.31, 2, 1, 0.04, f.a, '#9fc3da'); obx(b, gx + f.tx * 1.41, yy + 1.1, gz + f.tz * 1.41, 0.04, 1, 1.8, f.a, '#9fc3da');
      if (this.clear(bx, bz, 0.2)) {
        const by = hf(bx, bz); obx(b, bx, by, bz, 0.5, 1.1, 0.5, f.a, '#e2b100');
        const up = 1.1, L = 5;
        for (let k = 0; k < 5; k++) { const s = (k + 0.5) * (L / 5), x = bx + f.tx * s * Math.cos(up), z = bz + f.tz * s * Math.cos(up); b.addGeometry(PRIM.box, M(x, by + 1.05 + s * Math.sin(up), z, L / 5, 0.12, 0.12, -f.a, 0, up), k % 2 ? '#d0202a' : '#ffffff'); }
      }
    }
    return this.pack(g, b, bw, gl, [[sky, skyMat]]);
  }
  espolPlaza() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), glass = new Builder(), E = this.S.espol, ring = E.rectorado;
    // obelisco: pirámide truncada negra con el nombre y una esfera de vidrio arriba, rodeada de astas (diseño propio)
    if (E.obelisco) {
      const { x, z } = E.obelisco, y = heightAt(x, z), BH = 10, W = 3.4, top = 0.42;
      obx(b, x, y, z, 7, 0.4, 7, 0, '#8e9092');
      obx(b, x, y + 0.4, z, 5.2, 0.4, 5.2, 0, '#a6a8aa');
      b.addGeometry(TRUNC, M(x, y + 0.8 + BH / 2, z, W * Math.SQRT2, BH, W * Math.SQRT2, Math.PI / 4), '#24272b');
      obx(b, x, y + 0.8 + BH, z, W * top + 0.2, 0.25, W * top + 0.2, 0, '#b7babd');
      glass.addGeometry(PRIM.sphere, M(x, y + BH + 2.15, z, 2.3, 2.3, 2.3), '#bfe6ff');
      gl.addGeometry(PRIM.sphere, M(x, y + BH + 2.15, z, 0.5, 0.5, 0.5), '#e8f6ff');
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const hh = 3.2, off = (W / 2) * (1 - (1 - top) * (hh - 0.8) / BH) + 0.1;
        g.add(this.h.put(this.h.sign('espol', 2.4, 0.8, { bg: '', fg: '#e9eef2' }), x + nx * off, y + hh, z + nz * off, nx, nz));
      }
      // las astas con banderas en círculo
      const kinds = ['ec', 'gye', 'espol', 'ec', 'gye', 'espol', 'ec', 'gye', 'espol', 'gye'];
      kinds.forEach((k, i) => {
        const t = (i / kinds.length) * TAU, px = x + Math.cos(t) * 9, pz = z + Math.sin(t) * 9;
        if (pointInRing(px, pz, ring) || !this.clear(px, pz, 0.5)) return;
        if (k === 'espol') banner(b, px, heightAt(px, pz), pz, 9, Math.cos(t), Math.sin(t)); else flag(b, px, heightAt(px, pz), pz, 9.5, Math.cos(t), Math.sin(t), k);
      });
      for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU + Math.PI / 4; bench(b, x + Math.cos(t) * 6, y, z + Math.sin(t) * 6, t + Math.PI / 2); }
      for (let k = 0; k < 8; k++) { const t = (k / 8) * TAU + 0.2, px = x + Math.cos(t) * 15, pz = z + Math.sin(t) * 15; if (!pointInRing(px, pz, ring) && ringDist(px, pz, ring) > 5 && this.clear(px, pz, 2)) palm(b, px, heightAt(px, pz), pz, 1); }
    }
    // busto del Ing. Gustavo Galindo (diseño propio)
    if (E.busto) {
      const { x, z } = E.busto, y = heightAt(x, z);
      obx(b, x, y, z, 1.4, 1.8, 1.4, 0, '#d9d4c8');
      obx(b, x, y + 1.8, z, 1.2, 0.7, 0.7, 0, '#5b4a3a');
      b.addGeometry(PRIM.sphere, M(x, y + 2.85, z, 0.6, 0.72, 0.6), '#5b4a3a');
    }
    // el galápago Polito, más chico que el del jardín
    if (E.galapago) { const { x, z } = E.galapago; tortoise(b, x, heightAt(x, z), z, 1, 0, 0.55); }
    return this.pack(g, b, null, gl, [[glass, orbMat]]);
  }
  biblioteca(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), E = this.S.espol;
    const y = this.baseY(E.biblioteca), H = 11;
    this.footprint(bw, E.biblioteca, y, y + H, '#e9e3d6', '#c8c3b8', false);
    this.footprint(bw, E.biblioteca, y + H, y + H + 1, '#7b8792', '#bfbab0', false);
    // fachada de vidrio con parteluces
    const v = f.D / 2, L = Math.min(f.L - 4, 40);
    f.box(glass, 0, v + 0.4, y + 1.2, L, H - 2.4, 0.4, '#8fbbd6');
    for (let k = 0; k <= 10; k++) f.box(b, -L / 2 + (L * k) / 10, v + 0.75, y + 1, 0.35, H - 2, 0.6, '#f4f1ea');
    // escalinata y alero
    for (let k = 0; k < 4; k++) f.box(b, 0, v + 2 + k * 0.9, y, 16, 0.9 - k * 0.22, 0.9, '#d6d1c6');
    f.box(b, 0, v + 3, y + 5, 18, 0.5, 6, '#f6f6f4');
    for (const s of [-1, 1]) f.box(b, s * 8.5, v + 5.6, y, 0.5, 5, 0.5, '#9aa0a6');
    f.box(gl, 0, v + 3, y + 4.95, 14, 0.1, 4, '#ffe9c2');
    this.sign(g, 'BIBLIOTECA CENTRAL', 14, 1.4, { bg: NAVY, fg: '#ffffff', sub: 'ESPOL' }, f, 0, v + 0.7, y + H - 0.6, 0.2);
    for (const s of [-1, 1]) for (let k = 1; k <= 2; k++) { const [x, z] = f.F(s * (10 + k * 7), v + 8); if (this.clear(x, z, 1.5)) tree(b, x, heightAt(x, z), z, 1.1); }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }
  dockOf(ring) {
    const n = ring.length / 2, [cx, cz] = cen(ring);
    let best = null;
    for (let i = 0; i < n; i++) {
      const x = ring[i * 2], z = ring[i * 2 + 1], gap = this.roadGap(x, z);
      const d = Math.hypot(x - cx, z - cz);
      const score = (isFinite(gap) ? gap : 60) - d * 0.05;
      if (!best || score < best.score) best = { score, x, z };
    }
    if (!best) return null;
    let nx = cx - best.x, nz = cz - best.z; const l = Math.hypot(nx, nz) || 1;
    return { x: best.x, z: best.z, nx: nx / l, nz: nz / l, len: Math.min(18, l * 0.5) };
  }
  lake(ring) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = rng(31);
    const n = ring.length / 2;
    // bancas, postes y árboles por el sendero de la orilla
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = ring[i * 2], z0 = ring[i * 2 + 1], x1 = ring[j * 2], z1 = ring[j * 2 + 1];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue;
      const tx = (x1 - x0) / L, tz = (z1 - z0) / L;
      for (let s = 0; s < L; s += 2) {
        acc += 2;
        if (acc % 26 !== 0) continue;
        // hacia afuera del lago: probar los dos lados
        const [cx, cz] = cen(ring);
        let nx = -tz, nz = tx; if ((x0 - cx) * nx + (z0 - cz) * nz < 0) { nx = -nx; nz = -nz; }
        const x = x0 + tx * s + nx * 4, z = z0 + tz * s + nz * 4;
        if (this.w.inWater && this.w.inWater(x, z)) continue;
        if (!this.clear(x, z, 2)) continue;
        const y = heightAt(x, z), k = (acc / 26) % 3;
        if (k === 0) bench(b, x, y, z, Math.atan2(nz, nx) + Math.PI / 2);
        else if (k === 1) lamp(b, gl, x + nx * 1.5, y, z + nz * 1.5, 4);
        else tree(b, x + nx * 3, y, z + nz * 3, 0.9 + R() * 0.4, '#3f7d38');
      }
    }
    // muelle de madera con kayaks
    const D = this.dock;
    if (D) {
      const y = heightAt(D.x - D.nx * 2, D.z - D.nz * 2), a = Math.atan2(D.nz, D.nx);
      const mx = D.x + D.nx * (D.len / 2 - 2), mz = D.z + D.nz * (D.len / 2 - 2);
      obx(b, mx, y + 0.2, mz, D.len + 4, 0.25, 3, a, '#8a6a4a');
      for (let k = 0; k <= 4; k++) for (const s of [-1, 1]) {
        const t = -2 + ((D.len + 2) * k) / 4, x = D.x + D.nx * t - D.nz * s * 1.3, z = D.z + D.nz * t + D.nx * s * 1.3;
        b.addGeometry(PRIM.cyl6, M(x, y - 0.4, z, 0.25, 1.6, 0.25), '#5e4a36');
      }
      const cols = ['#e2461f', '#f2c12e', '#2b7bd8', '#21a179'];
      for (let k = 0; k < 4; k++) {
        const t = D.len * (0.3 + k * 0.17), s = k % 2 ? 1 : -1;
        const x = D.x + D.nx * t - D.nz * s * 2.6, z = D.z + D.nz * t + D.nx * s * 2.6;
        b.addGeometry(PRIM.sphere, M(x, y - 0.05, z, 3.6, 0.35, 0.65, -a), cols[k]);
      }
      const [sx, sz] = [D.x - D.nx * 3, D.z - D.nz * 3];
      g.add(this.h.put(this.h.sign('LAGO ESPOL', 4.5, 0.9, { bg: NAVY, fg: '#ffffff', sub: 'Club de canotaje' }), sx, y + 1.6, sz, -D.nx, -D.nz));
      b.addGeometry(PRIM.box, M(sx + D.nx * 0.12, y + 0.7, sz + D.nz * 0.12, 0.2, 1.4, 0.2), '#3a3f45');
    }
    return this.pack(g, b, null, gl);
  }
  facSign(fac) {
    const g = new THREE.Group(), b = new Builder(), f = fac.f;
    const [x, z] = f.F(0, f.D / 2 + 5), y = heightAt(x, z);
    obx(b, x, y, z, 5.2, 0.5, 1.4, f.a, '#9aa3ab');
    obx(b, x - f.nx * 0.1, y + 0.5, z - f.nz * 0.1, 4.8, 2.6, 0.6, f.a, '#f1efe9');
    obx(b, x - f.nx * 0.1, y + 3.1, z - f.nz * 0.1, 4.8, 0.25, 0.7, f.a, GOLD);
    g.add(this.h.put(this.h.sign(fac.k, 4.4, 1.2, { bg: NAVY, fg: '#ffffff', sub: 'ESPOL' }), x + f.nx * 0.22, y + 1.8, z + f.nz * 0.22, f.nx, f.nz));
    return this.pack(g, b, null, null);
  }

  // ---------- colegios ----------
  schoolGate(e, o) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(e.x, e.z), tx = -e.nz, tz = e.nx, a = Math.atan2(tz, tx);
    for (const s of [-1, 1]) {
      obx(b, e.x + tx * s * 6, y, e.z + tz * s * 6, 1.6, 5.5, 1.6, a, '#f1efe9');
      obx(b, e.x + tx * s * 6, y + 5.5, e.z + tz * s * 6, 2, 0.4, 2, a, o.trim);
      // muro a los lados de la portada
      for (let k = 1; k <= 4; k++) {
        const x = e.x + tx * s * (6 + k * 4), z = e.z + tz * s * (6 + k * 4);
        if (!this.clear(x, z, 0.3)) break;
        obx(b, x, heightAt(x, z), z, 4, 2.4, 0.4, a, '#e8e2d4');
        obx(b, x, heightAt(x, z) + 2.4, z, 4, 0.2, 0.5, a, o.bg);
      }
    }
    obx(b, e.x, y + 5.5, e.z, 13.6, 1.4, 1.2, a, o.bg);
    twoSided(g, this.h, o.name, 11.5, 1, { bg: o.bg, fg: '#ffffff', sub: o.sub }, e.x, y + 6.25, e.z, e.nx, e.nz, 0.65);
    // rejas corredizas abiertas y las banderas adentro
    for (const s of [-1, 1]) obx(b, e.x + tx * s * 4.2 - e.nx * 0.5, y, e.z + tz * s * 4.2 - e.nz * 0.5, 3.4, 2.2, 0.08, a, '#2d3237');
    o.flags.forEach((kind, i) => {
      const x = e.x - e.nx * 8 + tx * (i ? 3 : -3), z = e.z - e.nz * 8 + tz * (i ? 3 : -3);
      if (kind === 'de') {
        // bandera de Alemania: negro, rojo y oro
        b.addGeometry(PRIM.cyl6, M(x, heightAt(x, z) + 4.5, z, 0.16, 9, 0.16), '#d9dcdf');
        let yy = heightAt(x, z) + 8.8;
        for (const c of ['#111111', '#dd0000', '#ffce00']) { obx(b, x + tx * 2, yy - 0.6, z + tz * 2, 3.6, 0.6, 0.06, a, c); yy -= 0.6; }
      } else flag(b, x, heightAt(x, z), z, 9, e.nx, e.nz, kind);
    });
    lamp(b, gl, e.x + tx * 6, y + 5.9, e.z + tz * 6, 0.6);
    lamp(b, gl, e.x - tx * 6, y + 5.9, e.z - tz * 6, 0.6);
    return this.pack(g, b, null, gl);
  }
  blueHill(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = heightAt(f.cx, f.cz), BL = '#1f5fa8';
    const u0 = -f.L / 2 + 4, u1 = f.L / 2 - 4, v0 = -f.D / 2 + 4, v1 = f.D / 2 - 12;
    // pabellón en L de tres pisos con pasillos abiertos
    this.block(bw, f, u0, u1, v0, v0 + 12, y, y + 10.5, '#f3f1ea', '#c9cdd1');
    this.block(bw, f, u0, u0 + 12, v0 + 12, v1, y, y + 10.5, '#f3f1ea', '#c9cdd1');
    for (let k = 1; k <= 3; k++) f.box(b, (u0 + u1) / 2, v0 + 12.6, y + k * 3.5 - 0.3, u1 - u0, 0.3, 1.4, BL);
    // cancha de uso múltiple en el patio
    const cu = (u0 + 14 + u1) / 2, cv = (v0 + 14 + v1) / 2, cl = Math.min(28, u1 - u0 - 18), cw = Math.min(15, v1 - v0 - 16);
    if (cl > 10 && cw > 6) {
      f.box(b, cu, cv, y, cl, 0.06, cw, '#3f7fb5');
      for (const [a0, b0, a1, b1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [0, -1, 0, 1]]) line(f, b, cu + (a0 * cl) / 2, cv + (b0 * cw) / 2, cu + (a1 * cl) / 2, cv + (b1 * cw) / 2, y + 0.08);
      for (const s of [-1, 1]) { f.box(b, cu + s * (cl / 2 - 0.3), cv, y, 0.15, 3.2, 0.15, '#7d868c'); f.box(b, cu + s * (cl / 2 - 0.3), cv, y + 3, 0.1, 1, 1.8, '#f4f4f0'); }
    }
    // portada azul hacia la calle
    const [ex, ez] = f.F(0, f.D / 2 - 2);
    for (const s of [-1, 1]) obx(b, ex + f.tx * s * 5, y, ez + f.tz * s * 5, 1.2, 4.8, 1.2, f.a, BL);
    obx(b, ex, y + 4.8, ez, 11.2, 1.2, 1, f.a, BL);
    twoSided(g, this.h, 'BLUE HILL COLLEGE', 9.5, 0.9, { bg: BL, fg: '#ffffff', sub: 'UNIDAD EDUCATIVA' }, ex, y + 5.4, ez, f.nx, f.nz, 0.55);
    for (let k = -3; k <= 3; k++) { if (Math.abs(k) < 1) continue; const [x, z] = f.F(k * 6, f.D / 2 - 6); if (this.clear(x, z, 1.5)) tree(b, x, y, z, 0.9); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- centros comerciales ----------
  mall(f, ring, o) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), R = rng(o.seed || 7);
    const y = this.baseY(ring), H = o.H;
    this.footprint(bw, ring, y, y + H, o.wall, '#cfd2d4', false);
    this.footprint(bw, ring, y, y + 3.2, '#b8a88e', '#cfd2d4', false);
    this.footprint(bw, ring, y + H - 3, y + H + 0.2, o.band, '#cfd2d4', false);
    // la fachada: el lado del contorno que mira a la calle
    const ob = orientedBox(ring);
    let v1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) v1 = Math.max(v1, (ring[i] - f.cx) * f.nx + (ring[i + 1] - f.cz) * f.nz);
    let u0 = Infinity, u1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) { const u = (ring[i] - f.cx) * f.tx + (ring[i + 1] - f.cz) * f.tz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    const L = u1 - u0, um = (u0 + u1) / 2;
    for (const [u, w] of [[um, Math.min(26, L * 0.24)], [u0 + L * 0.2, 11], [u1 - L * 0.2, 11]]) {
      const [x, z] = f.F(u, v1 + 1.2);
      obx(glass, x, y + 0.2, z, w, w > 20 ? H + 3 : 9, 2.4, f.a, '#8fbbd6');
      f.box(b, u, v1 + 5, y + (w > 20 ? 7.5 : 5.2), w + 6, 0.5, 8, '#f6f6f4');
      for (const s of [-1, 1]) f.box(b, u + s * (w / 2 + 2), v1 + 8.5, y, 0.5, w > 20 ? 7.5 : 5.2, 0.5, '#9aa0a6');
      obx(gl, x + f.nx * 1.3, y + 0.3, z + f.nz * 1.3, w * 0.8, 3.6, 0.1, f.a, '#ffe9c2');
    }
    this.sign(g, o.name, Math.min(30, L * 0.3), 3, { bg: o.band, fg: '#ffffff', sub: o.sub || '' }, f, um, v1 + 0.3, y + H - 1.4);
    for (let k = 0; k < Math.round(ob.L * ob.Wd / 400); k++) {
      const u = (R() - 0.5) * ob.L * 0.7, v = (R() - 0.5) * ob.Wd * 0.7;
      const x = ob.cx + u * Math.cos(ob.angle) - v * Math.sin(ob.angle), z = ob.cz + u * Math.sin(ob.angle) + v * Math.cos(ob.angle);
      obx(b, x, y + H, z, 4, 1.8, 3, ob.angle, '#b5b9bc');
    }
    b.addGeometry(PRIM.hemi, M(ob.cx, y + H, ob.cz, 14, 5, 14), '#a9d0ea');
    // parqueo al frente
    const [pv0, pv1, pu0, pu1] = o.lot || [v1 + 14, v1 + 14 + 34, u0, u1];
    for (let v = pv0 + 3; v < pv1 - 3; v += 14) for (let u = pu0 + 2; u < pu1 - 2; u += 2.8) {
      const [x, z] = f.F(u + 1.4, v);
      if (!this.clear(x, z, 3)) continue;
      const yy = heightAt(x, z);
      line(f, b, u, v - 2.5, u, v + 2.5, yy + 0.06, '#f4f4f0', 0.12);
      if (R() < 0.55) parkedCar(b, x, yy, z, f.a + Math.PI / 2, CARS[Math.floor(R() * CARS.length)]);
    }
    for (let u = pu0 + 8; u < pu1; u += 26) {
      const [x, z] = f.F(u, (pv0 + pv1) / 2 + 6.5);
      if (this.clear(x, z, 1.5)) palm(b, x, heightAt(x, z), z, 1.05);
    }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }
  piazza(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), ring = this.S.piazza;
    const y = this.baseY(ring), H = 9, TERRA = '#d9925c', CREAM = '#f2e3c6';
    this.footprint(bw, ring, y, y + H, CREAM, '#b8614a', false);
    this.footprint(bw, ring, y + H - 1, y + H + 0.6, TERRA, '#b8614a', false);
    let v1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) v1 = Math.max(v1, (ring[i] - f.cx) * f.nx + (ring[i + 1] - f.cz) * f.nz);
    const L = Math.min(f.L - 4, 70);
    // portal con arcos (pilares y vigas) y faroles
    f.box(b, 0, v1 + 2.5, y + 4.2, L, 0.8, 5, CREAM);
    for (let k = 0; k <= 12; k++) {
      const u = -L / 2 + (L * k) / 12;
      f.box(b, u, v1 + 4.6, y, 0.9, 4.2, 0.9, TERRA);
      if (k < 12) { f.box(b, u + L / 24, v1 + 4.6, y + 3.4, L / 12 - 0.9, 0.5, 0.7, CREAM); f.box(gl, u + L / 24, v1 + 0.15, y + 0.4, L / 12 - 2, 2.6, 0.1, '#ffe2b0'); }
    }
    // torre del reloj (diseño propio)
    const [tx0, tz0] = f.F(-L / 2 + 4, v1 - 3);
    obx(bw, tx0, y, tz0, 5, 19, 5, f.a, CREAM);
    obx(b, tx0, y + 19, tz0, 6, 1, 6, f.a, TERRA);
    b.addGeometry(PRIM.cone4, M(tx0, y + 21.5, tz0, 6.5, 4, 6.5, -f.a + Math.PI / 4), '#b8614a');
    gl.addGeometry(PRIM.cyl12, M(tx0 + f.nx * 2.55, y + 16, tz0 + f.nz * 2.55, 2.6, 0.1, 2.6, 0, Math.PI / 2, 0), '#fff6dc');
    this.sign(g, 'LA PIAZZA', 16, 2.2, { bg: TERRA, fg: '#ffffff', sub: 'CEIBOS' }, f, 6, v1 + 5.1, y + 6.5);
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F(k * 12, v1 + 10); if (this.clear(x, z, 1.5)) { tree(b, x, heightAt(x, z), z, 0.8, '#3f7d38'); bench(b, x + f.tx * 3, heightAt(x, z), z + f.tz * 3, f.a); } }
    return this.pack(g, b, bw, gl);
  }
  grace(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), ring = this.S.grace;
    const y = this.baseY(ring), H = 48;
    const u0 = -f.L / 2 + 2, u1 = f.L / 2 - 2, v0 = -f.D / 2 + 2, v1 = f.D / 2 - 2;
    this.block(bw, f, u0, u1, v0, v1, y, y + 6, '#3b4652', '#5d6873', false);
    const r = this.h.ccw(f.rect(u0 + 1, u1 - 1, v0 + 1, v1 - 1));
    addPrism(glass, r, y + 6, y + H, '#5d86a8', '#5d6873', { windows: false });
    for (let k = 1; k < 14; k++) addPrism(b, this.h.ccw(f.rect(u0 + 0.9, u1 - 0.9, v0 + 0.9, v1 - 0.9)), y + 6 + k * 3.0, y + 6.25 + k * 3.0, '#e8ecef', '#e8ecef', { windows: false });
    this.block(bw, f, u0 + 4, u1 - 4, v0 + 4, v1 - 4, y + H, y + H + 4, '#e8ecef', '#9aa0a6', false);
    // marquesina y nombre
    f.box(b, 0, v1 + 3, y + 4, 12, 0.4, 6, '#e8ecef');
    f.box(gl, 0, v1 + 3, y + 3.95, 9, 0.1, 4, '#ffe9c2');
    this.sign(g, 'EDIFICIO GRACE', 12, 1.6, { bg: '#1f2a36', fg: '#ffffff' }, f, 0, v1 + 0.1, y + 4.6, 0.2);
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 - 1), f.D / 2 + 1); gl.addGeometry(PRIM.sphere, M(x, y + H + 4.5, z, 0.5, 0.5, 0.5), '#ff4a3a'); }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }
  vista(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), R = rng(41), B = this.vB;
    const y = heightAt(f.cx, f.cz);
    this.block(bw, f, B.u0, B.u1, B.v0, B.v1, y, y + 8, '#ede7dc', '#c4c7c9', false);
    this.block(bw, f, B.u0, B.u1, B.v1 - 4, B.v1, y + 8, y + 9, '#6a8a6f', '#c4c7c9', false);
    // locales con vitrinas y toldos de colores bajo un alero corrido
    f.box(b, 0, B.v1 + 2.2, y + 3.6, B.u1 - B.u0, 0.4, 4.4, '#f6f6f4');
    const n = Math.max(4, Math.floor((B.u1 - B.u0) / 7));
    const cols = ['#c8553d', '#2a9d8f', '#e9c46a', '#264653', '#f4a261'];
    for (let k = 0; k < n; k++) {
      const u = B.u0 + ((B.u1 - B.u0) * (k + 0.5)) / n;
      f.box(gl, u, B.v1 + 0.12, y + 0.4, (B.u1 - B.u0) / n - 1.4, 2.6, 0.1, '#ffe9c2');
      f.box(b, u, B.v1 + 0.6, y + 3.1, (B.u1 - B.u0) / n - 0.8, 0.5, 1.2, cols[k % cols.length]);
    }
    this.sign(g, 'VISTA SAN EDUARDO', 16, 1.8, { bg: '#3f6b4f', fg: '#ffffff', sub: 'CENTRO COMERCIAL' }, f, 0, B.v1 + 0.1, y + 6.8, 0.2);
    for (let u = B.u0 + 2; u < B.u1 - 2; u += 2.8) {
      const [x, z] = f.F(u + 1.4, B.v1 + 7);
      if (this.clear(x, z, 2.5) && R() < 0.6) parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[Math.floor(R() * CARS.length)]);
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital IESS Los Ceibos ----------
  iess(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), ring = this.S.iess;
    const y = this.baseY(ring), GREEN = '#0a7a4b';
    this.footprint(bw, ring, y, y + 12, '#eef0ee', '#c9ccc9');
    // torre de hospitalización en el centro del predio
    const tl = Math.min(90, f.L * 0.55), td = Math.min(28, f.D * 0.35);
    this.block(bw, f, -tl / 2, tl / 2, -td / 2, td / 2, y + 12, y + 40, '#f4f5f3', '#b9bdb9');
    for (let k = 0; k < 9; k++) f.box(glass, 0, td / 2 + 0.15, y + 13.5 + k * 3, tl - 4, 1.6, 0.3, '#8fbbd6');
    for (const s of [-1, 1]) this.block(bw, f, s * tl / 2 - (s > 0 ? 6 : 0), s * tl / 2 + (s > 0 ? 0 : 6), -td / 2 - 1, td / 2 + 1, y + 12, y + 42, GREEN, '#b9bdb9', false);
    // helipuerto en la azotea de la torre
    const [hx, hz] = f.F(0, 0);
    b.addGeometry(PRIM.cyl16, M(hx, y + 40.1, hz, 18, 0.25, 18), '#5b6168');
    const ca = f.a;
    obx(b, hx, y + 40.25, hz, 1, 0.05, 7, ca, '#ffffff');
    obx(b, hx, y + 40.25, hz, 1, 0.05, 7, ca + Math.PI / 2, '#ffffff');
    obx(b, hx - f.tx * 2.5, y + 40.25, hz - f.tz * 2.5, 0.8, 0.05, 7, ca, '#ffffff');
    for (let k = 0; k < 8; k++) { const t = (k / 8) * TAU; gl.addGeometry(PRIM.sphere, M(hx + Math.cos(t) * 8.6, y + 40.4, hz + Math.sin(t) * 8.6, 0.4, 0.3, 0.4), '#9cff9c'); }
    // marquesina de emergencia con ambulancias
    let v1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) v1 = Math.max(v1, (ring[i] - f.cx) * f.nx + (ring[i + 1] - f.cz) * f.nz);
    const eu = -f.L * 0.25;
    f.box(b, eu, v1 + 5, y + 5, 22, 0.6, 10, '#f6f6f4');
    for (const s of [-1, 1]) for (const d of [3, 9]) f.box(b, eu + s * 10, v1 + d, y, 0.6, 5, 0.6, '#9aa0a6');
    this.sign(g, 'EMERGENCIA', 8, 1.2, { bg: '#c8102e', fg: '#ffffff' }, f, eu, v1 + 10.1, y + 5.9, 0.1);
    // nombre y logotipo de la cruz (diseño propio)
    this.sign(g, 'HOSPITAL GENERAL DEL NORTE DE GUAYAQUIL', 26, 1.6, { bg: GREEN, fg: '#ffffff', sub: 'IESS LOS CEIBOS' }, f, f.L * 0.15, v1 + 0.15, y + 9.4);
    const [cx, cz] = f.F(0, td / 2 + 0.4);
    obx(gl, cx, y + 36, cz, 1.5, 5, 0.2, f.a, '#ffffff');
    obx(gl, cx, y + 37.75, cz, 5, 1.5, 0.2, f.a, '#ffffff');
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }

  // ---------- Teatro Centro de Arte ----------
  teatro(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), ring = this.S.teatro;
    const y = this.baseY(ring);
    this.footprint(bw, ring, y, y + 13, '#d9d2c4', '#a9a49a', false);
    // caja escénica atrás
    const fl = Math.min(32, f.L * 0.5), fd = Math.min(22, f.D * 0.35);
    this.block(bw, f, -fl / 2, fl / 2, -f.D / 2 + 3, -f.D / 2 + 3 + fd, y + 13, y + 26, '#cbc3b3', '#9a958b', false);
    // vestíbulo de vidrio y marquesina
    let v1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) v1 = Math.max(v1, (ring[i] - f.cx) * f.nx + (ring[i + 1] - f.cz) * f.nz);
    const L = Math.min(f.L - 6, 36);
    f.box(glass, 0, v1 + 1, y + 0.3, L, 9, 2, '#8fbbd6');
    for (let k = 0; k <= 8; k++) f.box(b, -L / 2 + (L * k) / 8, v1 + 2.1, y + 0.3, 0.3, 9, 0.3, '#5b6168');
    f.box(b, 0, v1 + 6, y + 9.5, L + 6, 0.8, 10, '#3a3f45');
    f.box(gl, 0, v1 + 6, y + 9.45, L + 4, 0.1, 9, '#ffe9c2');
    f.box(gl, 0, v1 + 1.1, y + 1, L - 2, 6, 0.1, '#ffd59a');
    this.sign(g, 'TEATRO CENTRO DE ARTE', 20, 2, { bg: '#7a1f2b', fg: '#ffffff', sub: 'GUAYAQUIL' }, f, 0, v1 + 11.05, y + 11.5, 0.1);
    // carteleras y plaza con palmeras
    for (const s of [-1, 1]) {
      const [x, z] = f.F(s * (L / 2 + 5), v1 + 6);
      if (!this.clear(x, z, 1)) continue;
      obx(b, x, heightAt(x, z), z, 2.2, 3.2, 0.4, f.a, '#2d3237');
      obx(gl, x + f.nx * 0.22, heightAt(x, z) + 0.6, z + f.nz * 0.22, 1.8, 2.4, 0.05, f.a, s > 0 ? '#f6c1d0' : '#c9e4f6');
    }
    for (let k = -3; k <= 3; k++) { const [x, z] = f.F(k * 8, v1 + 16); if (this.clear(x, z, 1.5)) palm(b, x, heightAt(x, z), z, 1); }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }

  // ---------- Kartódromo ----------
  kart(p) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = rng(51);
    const W = 8;
    addRibbon(b, p, W, 0.09, '#3b3d40', { hfn: hf, step: 3, caps: false });
    // pianos rojos y blancos a los dos lados
    const n = p.length / 2;
    let k = 0, sharp = [];
    for (let i = 0; i < n - 1; i++) {
      const x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[i * 2 + 2], z1 = p[i * 2 + 3];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue;
      const tx = (x1 - x0) / L, tz = (z1 - z0) / L, a = Math.atan2(tz, tx);
      for (let s = 0; s < L; s += 2) {
        const x = x0 + tx * s, z = z0 + tz * s, y = heightAt(x, z);
        for (const side of [-1, 1]) obx(b, x - tz * side * (W / 2 + 0.4), y + 0.02, z + tx * side * (W / 2 + 0.4), 2, 0.14, 0.8, a, k % 2 ? '#d62828' : '#f4f4f0');
        k++;
      }
      if (i > 0) {
        const px = p[i * 2 - 2], pz = p[i * 2 - 1], pl = Math.hypot(x0 - px, z0 - pz) || 1;
        const dot = ((x0 - px) * tx + (z0 - pz) * tz) / pl;
        if (dot < 0.6) sharp.push([x0, z0, tx, tz]);
      }
    }
    // barreras de llantas en las curvas cerradas
    for (const [x, z, tx, tz] of sharp) {
      for (const side of [-1, 1]) for (let q = -2; q <= 2; q++) {
        const bx = x - tz * side * (W / 2 + 2.2) + tx * q * 1.1, bz = z + tx * side * (W / 2 + 2.2) + tz * q * 1.1;
        const y = heightAt(bx, bz);
        for (let l = 0; l < 2; l++) b.addGeometry(PRIM.cyl8, M(bx, y + 0.2 + l * 0.38, bz, 1, 0.36, 1), l ? '#202020' : '#2a2a2a');
      }
    }
    // karts en la pista y boxes junto a la recta más larga
    let best = null;
    for (let i = 0; i < n - 1; i++) { const L = Math.hypot(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]); if (!best || L > best.L) best = { i, L }; }
    const kcol = ['#e63946', '#2a9d8f', '#f4a261', '#3a86ff', '#ffbe0b', '#8338ec'];
    for (let q = 0; q < 6; q++) {
      const i = Math.floor(R() * (n - 1)), x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[i * 2 + 2], z1 = p[i * 2 + 3];
      const t = R(), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, a = Math.atan2(z1 - z0, x1 - x0), y = heightAt(x, z);
      const off = (R() - 0.5) * 3, ox = -Math.sin(a) * off, oz = Math.cos(a) * off;
      obx(b, x + ox, y + 0.15, z + oz, 1.8, 0.3, 1.1, a, kcol[q]);
      obx(b, x + ox, y + 0.45, z + oz, 0.5, 0.5, 0.45, a, '#222222');
      b.addGeometry(PRIM.sphere, M(x + ox, y + 1.0, z + oz, 0.45, 0.45, 0.45), kcol[(q + 2) % kcol.length]);
    }
    if (best) {
      const i = best.i, x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[i * 2 + 2], z1 = p[i * 2 + 3];
      const L = best.L, tx = (x1 - x0) / L, tz = (z1 - z0) / L, a = Math.atan2(tz, tx);
      const [cx, cz] = cen(p);
      let nx = -tz, nz = tx; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if ((cx - mx) * nx + (cz - mz) * nz > 0) { nx = -nx; nz = -nz; } // los boxes van del lado de afuera
      const bx = mx + nx * (W / 2 + 9), bz = mz + nz * (W / 2 + 9), y = heightAt(bx, bz);
      if (this.clear(bx, bz, 3)) {
        obx(b, bx, y, bz, Math.min(30, L * 0.6), 3.4, 7, a, '#f1efe9');
        obx(b, bx + nx * -0.5, y + 3.4, bz + nz * -0.5, Math.min(32, L * 0.6 + 2), 0.35, 9, a, '#d62828');
        for (let q = 0; q < 5; q++) obx(gl, bx - nx * 3.52 + tx * (q - 2) * 5, y + 0.3, bz - nz * 3.52 + tz * (q - 2) * 5, 3.6, 2.4, 0.05, a, '#ffe9c2');
        g.add(this.h.put(this.h.sign('KARTÓDROMO', 12, 1.6, { bg: '#d62828', fg: '#ffffff', sub: 'INTERNACIONAL DE GUAYAQUIL' }), bx - nx * 3.62, y + 5.3, bz - nz * 3.62, -nx, -nz));
        // línea de meta a cuadros
        for (let q = -4; q < 4; q++) for (let r = 0; r < 2; r++) obx(b, mx + nx * (q + 0.5), heightAt(mx, mz) + 0.1, mz + nz * (q + 0.5) + 0, 0.5, 0.03, 1, a, (q + r) % 2 ? '#111111' : '#ffffff');
      }
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- moteles ----------
  motel(m) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = m.f;
    const y = this.baseY(m.ring), H = 6.5;
    const PALS = { ROYALTON: ['#5b2a86', '#ffd166'], MIAMI: ['#ff4f9a', '#3df0e0'], 'MADAME DIAMANTE': ['#1b1b3a', '#e0c3fc'], 'ÉXTASIS': ['#b5179e', '#ff006e'], GARZONIER: ['#264653', '#e9c46a'] };
    const [wall, neon] = PALS[m.n] || ['#6d597a', '#f72585'];
    this.footprint(bw, m.ring, y, y + H, '#efe6dc', '#8d6e63', false);
    this.footprint(bw, m.ring, y + H - 0.8, y + H + 0.4, wall, '#8d6e63', false);
    // cocheras con cortina a lo largo de la fachada
    let v1 = -Infinity;
    for (let i = 0; i < m.ring.length; i += 2) v1 = Math.max(v1, (m.ring[i] - f.cx) * f.nx + (m.ring[i + 1] - f.cz) * f.nz);
    const L = Math.min(f.L - 2, 60), n = Math.max(2, Math.floor(L / 4.5));
    for (let k = 0; k < n; k++) {
      const u = -L / 2 + (L * (k + 0.5)) / n;
      f.box(b, u, v1 + 0.15, y, L / n - 0.9, 2.6, 0.2, '#7a1f2b');
      f.box(gl, u, v1 + 0.3, y + 2.75, 0.6, 0.25, 0.1, neon);
    }
    // letrero de neón en su poste, hacia la avenida
    const [sx, sz] = f.F(f.L * 0.3, v1 + 3);
    const sy = heightAt(sx, sz);
    if (this.clear(sx, sz, 0.5)) {
      b.addGeometry(PRIM.cyl6, M(sx, sy + 3.5, sz, 0.3, 7, 0.3), '#2d3237');
      obx(gl, sx - f.nx * 0.18, sy + 6.6, sz - f.nz * 0.18, 6.4, 2.4, 0.1, f.a, neon);
      g.add(this.h.put(this.h.sign('MOTEL ' + m.n, 6, 2, { bg: wall, fg: '#ffffff', sub: 'Cocheras privadas' }), sx + f.nx * 0.1, sy + 6.6, sz + f.nz * 0.1, f.nx, f.nz));
      g.add(this.h.put(this.h.sign('MOTEL ' + m.n, 6, 2, { bg: wall, fg: '#ffffff', sub: 'Cocheras privadas' }), sx - f.nx * 0.3, sy + 6.6, sz - f.nz * 0.3, -f.nx, -f.nz));
    }
    // palmeras en la entrada
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 + 1), v1 + 2); if (this.clear(x, z, 1)) palm(b, x, heightAt(x, z), z, 0.85); }
    return this.pack(g, b, bw, gl);
  }
}
