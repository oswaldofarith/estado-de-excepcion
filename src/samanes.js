// Parque Samanes y el norte nuevo (arte original, formas simplificadas): el Estadio Christian
// «Chucho» Benítez, el Coliseo Abel Jiménez Parra, la Concha Acústica, las lagunas con botes a
// pedal y las canchas del parque con sus líneas, arcos, tableros y redes.
// Los contornos vienen de OpenStreetMap (data/places.json → samanes). Como en north.js, cada
// lugar se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';

const VAULT = new THREE.CylinderGeometry(0.5, 0.5, 1, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
// media cúpula (cuarto de esfera) abierta hacia -x: la concha
const SHELL = new THREE.SphereGeometry(0.5, 16, 8, Math.PI / 2, Math.PI, 0, Math.PI / 2);
const netMat = new THREE.MeshLambertMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });

function cen(p) { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [(x * 2) / p.length, (z * 2) / p.length]; }
// marco local de una caja orientada: u a lo largo, v a lo ancho
function frame(ob, a = ob.angle) {
  const ux = Math.cos(a), uz = Math.sin(a);
  const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
  const box = (b, u, v, y, l, h, w, col, extra = 0) => { const [x, z] = P(u, v); b.addGeometry(PRIM.box, M(x, y + h / 2, z, l, h, w, -a - extra), col); };
  return { ux, uz, P, box, a };
}
// línea pintada (caja delgada) entre dos puntos locales
function line(f, b, u0, v0, u1, v1, y, col = '#f4f4f0', w = 0.12) {
  const l = Math.hypot(u1 - u0, v1 - v0); if (l < 0.01) return;
  f.box(b, (u0 + u1) / 2, (v0 + v1) / 2, y, l + w, 0.03, w, col, Math.atan2(v1 - v0, u1 - u0));
}
function circle(f, b, u, v, r, y, col, n = 18, from = 0, to = Math.PI * 2) {
  for (let k = 0; k < n; k++) {
    const t0 = from + ((to - from) * k) / n, t1 = from + ((to - from) * (k + 1)) / n;
    line(f, b, u + Math.cos(t0) * r, v + Math.sin(t0) * r, u + Math.cos(t1) * r, v + Math.sin(t1) * r, y, col);
  }
}

export class Samanes {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.samanes) || {};
    this.S = S;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    const o = w.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];

    if (S.stadium) {
      const ob = orientedBox(S.stadium);
      this.st = ob;
      for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
      w.treeClear.push({ x: ob.cx, z: ob.cz, r: ob.L / 2 + 4 });
      this.stadiumSolid(ob);
      info('chucho', 'Estadio Christian Benítez', 'El estadio del Parque Samanes lleva el nombre del «Chucho» Benítez, goleador de la selección.', ob.cx, ob.cz, ob.L / 2 + 15, { short: 'Estadio Benítez', big: true });
      north.site('estadio-benitez', ob.cx, ob.cz, ob.L / 2, () => this.stadium(ob));
      // partida frente a la entrada de una cabecera
      const out = ob.L / 2 + 20;
      lm.pos.chucho = [ob.cx + ob.ux * out, ob.cz + ob.uz * out];
    }
    if (S.coliseo) {
      w.nameHooks.push({ re: /Abel Jim[eé]nez/i, fn: () => ({}) });
      const [x, z] = cen(S.coliseo);
      info('coliseo-samanes', 'Coliseo Abel Jiménez Parra', 'El polideportivo del Parque Samanes: básquet, vóley y eventos bajo techo.', x, z, 60, { short: 'Coliseo' });
      north.site('coliseo-samanes', x, z, 45, () => this.coliseo(S.coliseo));
    }
    if (S.concha) {
      const [x, z] = cen(S.concha);
      w.treeClear.push({ x, z, r: 40 });
      info('concha', 'Concha Acústica del Parque Samanes', 'El escenario al aire libre del parque: conciertos y festivales frente a la explanada.', x, z, 60, { short: 'Concha' });
      north.site('concha', x, z, 45, () => this.concha(S.concha));
      lm.pos.concha = [x - 45, z - 45];
    }
    const area = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a / 2); };
    const lag = (S.lagoons || []).slice().sort((a, b) => area(b) - area(a));
    for (const [i, p] of lag.entries()) {
      const [x, z] = cen(p);
      if (i === 0) {
        info('lagunas', 'Lagunas del Parque Samanes', 'Botes a pedal, patos y caminatas alrededor de las lagunas del parque.', x, z, 70, { short: 'Lagunas' });
        // partida en la orilla, junto al muelle
        let bi = 0, bd = Infinity;
        for (let k = 0; k < p.length; k += 2) { const d = Math.hypot(p[k] - x, p[k + 1] - z); if (d < bd) { bd = d; bi = k; } }
        const ox = p[bi] - x, oz = p[bi + 1] - z, ol = Math.hypot(ox, oz) || 1;
        lm.pos.lagunas = [p[bi] + (ox / ol) * 7, p[bi + 1] + (oz / ol) * 7];
      }
      // sin árboles dentro del agua (círculo hasta la orilla más cercana)
      let rin = Infinity;
      for (let k = 0; k < p.length; k += 2) rin = Math.min(rin, Math.hypot(p[k] - x, p[k + 1] - z));
      w.treeClear.push({ x, z, r: rin + 4 });
      north.site('laguna' + i, x, z, 40, (site) => this.lagoon(p, i, site));
    }
    // canchas: se agrupan en celdas de 160 m para no armar una por una
    const cells = new Map();
    for (const c of S.pitches || []) {
      const [x, z] = cen(c.p), k = `${Math.floor(x / 160)}_${Math.floor(z / 160)}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(c);
    }
    for (const [k, list] of cells) {
      const all = list.map((c) => cen(c.p));
      const x = all.reduce((s, p) => s + p[0], 0) / all.length, z = all.reduce((s, p) => s + p[1], 0) / all.length;
      north.site('canchas' + k, x, z, 110, () => this.courts(list));
    }
    // partida: junto a la celda con más canchas
    let most = null;
    for (const list of cells.values()) if (!most || list.length > most.length) most = list;
    if (most) { const [x, z] = cen(most[0].p); lm.pos.canchas = [x, z]; }
    // barrios del norte nuevo para ?en=
    Object.assign(lm.pos, {
      samanes: ll(-2.1010, -79.8990), parquesamanes: ll(-2.1010, -79.8990), vergeles: ll(-2.0915, -79.9060), orquideas: ll(-2.0870, -79.9140),
      guayacanes: ll(-2.1180, -79.8870), sanabria: ll(-2.1150, -79.8920), ciudadsamanes: ll(-2.1120, -79.9040),
    });
    if (!lm.pos.chucho) lm.pos.chucho = ll(-2.1030, -79.9060);
    lm.pos.benitez = lm.pos.estadiobenitez = lm.pos.chucho;
  }

  mesh(b) { return this.north.mesh(b); }

  // ---------- Estadio Christian Benítez ----------
  // paredes sólidas: anillo exterior e interior con un paso en cada cabecera para entrar a la cancha
  stadiumSolid(ob) {
    const f = frame(ob), A = ob.L / 2, B = ob.Wd / 2, ai = Math.min(A - 6, 60), bi = Math.min(B - 6, 41), g = 4;
    const seg = (u0, v0, u1, v1) => { const [x0, z0] = f.P(u0, v0), [x1, z1] = f.P(u1, v1); this.north.world.addSeg(this.north.world.waterSegs, x0, z0, x1, z1); };
    for (const [a, b] of [[A, B], [ai, bi]]) {
      seg(-a, -b, a, -b); seg(-a, b, a, b);
      for (const e of [-1, 1]) { seg(e * a, -b, e * a, -g); seg(e * a, g, e * a, b); }
    }
    for (const e of [-1, 1]) for (const s of [-1, 1]) seg(e * A, s * g, e * ai, s * g);
  }

  stadium(ob) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), nb = new Builder();
    const f = frame(ob), A = ob.L / 2, B = ob.Wd / 2, y = heightAt(ob.cx, ob.cz);
    const ai = Math.min(A - 6, 60), bi = Math.min(B - 6, 41);
    const PL = Math.min(105, 2 * ai - 10), PW = Math.min(68, 2 * bi - 8);
    // césped en franjas y la pista de alrededor
    f.box(b, 0, 0, y, 2 * ai, 0.08, 2 * bi, '#8a6f55');
    const nS = 12;
    for (let k = 0; k < nS; k++) f.box(b, -PL / 2 - 3 + ((PL + 6) * (k + 0.5)) / nS, 0, y + 0.08, (PL + 6) / nS, 0.04, PW + 6, k % 2 ? '#4f9a45' : '#5aa84e');
    const ly = y + 0.12, hl = PL / 2, hw = PW / 2;
    line(f, b, -hl, -hw, hl, -hw, ly); line(f, b, -hl, hw, hl, hw, ly);
    line(f, b, -hl, -hw, -hl, hw, ly); line(f, b, hl, -hw, hl, hw, ly); line(f, b, 0, -hw, 0, hw, ly);
    circle(f, b, 0, 0, 9.15, ly, '#f4f4f0', 22);
    for (const e of [-1, 1]) {
      const u0 = e * hl, u1 = e * (hl - 16.5), u2 = e * (hl - 5.5);
      line(f, b, u0, -20.15, u1, -20.15, ly); line(f, b, u0, 20.15, u1, 20.15, ly); line(f, b, u1, -20.15, u1, 20.15, ly);
      line(f, b, u0, -9.16, u2, -9.16, ly); line(f, b, u0, 9.16, u2, 9.16, ly); line(f, b, u2, -9.16, u2, 9.16, ly);
      circle(f, b, e * (hl - 11), 0, 9.15, ly, '#f4f4f0', 10, e > 0 ? Math.PI - 0.93 : -0.93, e > 0 ? Math.PI + 0.93 : 0.93);
      // arco: postes, travesaño y red
      for (const v of [-3.66, 3.66]) f.box(b, u0 + e * 0.06, v, ly, 0.12, 2.44, 0.12, '#ffffff');
      f.box(b, u0 + e * 0.06, 0, ly + 2.38, 0.12, 0.12, 7.44, '#ffffff');
      f.box(nb, u0 + e * 1.1, 0, ly, 0.04, 2.44, 7.32, 0);
      for (const v of [-3.66, 3.66]) f.box(nb, u0 + e * 0.6, v, ly, 1.1, 2.44, 0.04, 0);
      f.box(nb, u0 + e * 0.6, 0, ly + 2.42, 1.1, 0.04, 7.32, 0);
    }
    // graderías escalonadas: largas a los costados, más bajas detrás de los arcos
    const SEAT = ['#5fb4e6', '#f4f4f0', '#5fb4e6', '#f2c230'];
    const tiers = (side) => {
      const long = side === 'v', depth = long ? B - bi : A - ai, n = long ? 9 : 6, rise = long ? 1.5 : 1.2;
      for (let k = 0; k < n; k++) {
        const d0 = (depth * k) / n, d1 = depth, hgt = 1.2 + rise * (k + 1);
        const col = SEAT[k % SEAT.length];
        for (const e of [-1, 1]) {
          if (long) {
            f.box(b, 0, e * (bi + (d0 + d1) / 2), y, 2 * A, hgt, d1 - d0, k === n - 1 ? '#c9c2b4' : col);
            f.box(b, 0, e * (bi + d0 + 0.15), y + hgt, 2 * A, 0.05, 0.3, '#4a5056');
          }
          else for (const s of [-1, 1]) f.box(b, e * (ai + (d0 + d1) / 2), s * (bi / 2 + 3.5), y, d1 - d0, hgt * 0.9, bi - 7, k === n - 1 ? '#c9c2b4' : col);
        }
      }
    };
    tiers('v'); tiers('u');
    // fachada: muro exterior con franja celeste y el nombre
    for (const e of [-1, 1]) f.box(b, 0, e * (B - 0.3), y + 15, 2 * A, 1.6, 0.6, '#4b9fd5');
    // techo de la tribuna principal (lado -v), en voladizo sobre columnas
    const tb = -1, td = B - bi;
    for (let k = 0; k <= 10; k++) {
      const u = -A * 0.8 + (1.6 * A * k) / 10;
      f.box(b, u, tb * (B - 1), y, 0.8, 21, 0.8, '#8f979c');
    }
    f.box(b, 0, tb * (B - td / 2 - 2), y + 21, 1.6 * A + 2, 0.5, td + 6, '#e7ecee');
    f.box(b, 0, tb * (bi - 1.5), y + 20.4, 1.6 * A + 2, 0.8, 0.4, '#4b9fd5');
    // torres de luz en las cuatro esquinas
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      const [x, z] = f.P(e * (A - 3), s * (B - 3));
      b.addGeometry(PRIM.cyl8, M(x, y + 16, z, 1, 32, 1), '#7d868c');
      f.box(b, e * (A - 3), s * (B - 3), y + 31, 6, 3, 1.2, '#3b434a', -Math.atan2(s, e) + Math.PI / 4);
      f.box(gl, e * (A - 3.6), s * (B - 3.6), y + 31.2, 5.2, 2.4, 0.4, '#fff7da', -Math.atan2(s, e) + Math.PI / 4);
    }
    // marcador detrás de un arco
    f.box(b, A - 2, 0, y + 9, 1, 7, 14, '#2d3439');
    f.box(gl, A - 2.6, 0, y + 10, 0.2, 5, 12.4, '#ffd166');
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    g.add(new THREE.Mesh(nb.build(), netMat));
    // carteles en las dos fachadas largas
    for (const e of [-1, 1]) {
      const sg = this.h.sign('ESTADIO CHRISTIAN BENÍTEZ', 28, 3.6, { bg: '#1d3557', sub: 'Parque Samanes · Guayaquil' });
      const [x, z] = f.P(0, e * (B + 0.15));
      this.h.put(sg, x, y + 18, z, -Math.sin(ob.angle) * e, Math.cos(ob.angle) * e);
      g.add(sg);
    }
    return g;
  }

  // ---------- Coliseo Abel Jiménez Parra ----------
  coliseo(ring) {
    const g = new THREE.Group(), b = new Builder();
    const ob = orientedBox(ring), f = frame(ob), [cx, cz] = cen(ring), y = heightAt(cx, cz);
    const r = this.h.ccw(ring.slice());
    addPrism(b, r, y, y + 9, '#e3ddd0', '#5b88a8', { windows: false });
    for (let k = 0; k < 8; k++) f.box(b, -ob.L / 2 + 0.6 + ((ob.L - 1.2) * k) / 7, 0, y + 2.5, 0.5, 6.5, ob.Wd + 0.3, '#c9c1b2');
    const [x, z] = f.P(0, 0);
    b.addGeometry(VAULT, M(x, y + 9, z, ob.L * 0.98, 7, ob.Wd * 0.98, -ob.angle), '#6f9fc0');
    g.add(this.mesh(b));
    const sg = this.h.sign('COLISEO ABEL JIMÉNEZ PARRA', 16, 2, { bg: '#1f6f8b', sub: 'Parque Samanes' });
    const [sx, sz] = f.P(0, -(ob.Wd / 2 + 0.2));
    this.h.put(sg, sx, y + 6.5, sz, Math.sin(ob.angle), -Math.cos(ob.angle));
    g.add(sg);
    return g;
  }

  // ---------- Concha Acústica ----------
  concha(ring) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const ob = orientedBox(ring), f = frame(ob), y = heightAt(ob.cx, ob.cz);
    const A = ob.L / 2, R = Math.min(ob.Wd * 0.3, 10);
    const us = A - R * 0.6;
    // escenario y concha (media cúpula abierta hacia el público)
    f.box(b, us - R * 0.2, 0, y, R * 1.3, 1.4, R * 1.9, '#d8d2c6');
    {
      const [x, z] = f.P(us, 0);
      b.addGeometry(SHELL, M(x, y + 1.4, z, R * 2, R * 1.5, R * 2, -ob.angle + Math.PI), '#f2efe8');
      b.addGeometry(SHELL, M(x, y + 1.38, z, R * 2.08, R * 1.56, R * 2.08, -ob.angle + Math.PI), '#1f7a8c');
    }
    for (let k = 0; k < 5; k++) f.box(gl, us - R * 0.5, -R * 0.6 + (R * 1.2 * k) / 4, y + R * 1.1, 0.4, 0.4, 0.4, '#fff3c4');
    // gradas en abanico frente al escenario
    for (let k = 0; k < 6; k++) circle(f, b, us, 0, R * 1.5 + k * 3, y + 0.25 + k * 0.35, '#bfb7a8', 14, Math.PI - 0.8, Math.PI + 0.8);
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    const sg = this.h.sign('CONCHA ACÚSTICA', 10, 1.6, { bg: '#1d3557', sub: 'Parque Samanes' });
    const [sx, sz] = f.P(us - R * 0.9, -R * 1.1);
    this.h.put(sg, sx, y + 2.4, sz, -f.ux, -f.uz);
    g.add(sg);
    return g;
  }

  // ---------- lagunas: muelle de madera y botes a pedal ----------
  lagoon(p, idx, site) {
    const g = new THREE.Group(), b = new Builder();
    const [cx, cz] = cen(p), y = heightAt(cx, cz);
    // muelle desde la orilla más cercana al centro hacia adentro
    let best = 0, bd = Infinity;
    for (let i = 0; i < p.length; i += 2) { const d = Math.hypot(p[i] - cx, p[i + 1] - cz); if (d < bd) { bd = d; best = i; } }
    const ex = p[best], ez = p[best + 1], dx = cx - ex, dz = cz - ez, dl = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx);
    const len = Math.min(14, dl * 0.6);
    b.addGeometry(PRIM.box, M(ex + (dx / dl) * len * 0.5, y + 0.55, ez + (dz / dl) * len * 0.5, len + 2, 0.2, 2.6, -a), '#8a6440');
    for (let k = 0; k <= 4; k++) for (const s of [-1, 1]) {
      const u = (len * k) / 4, px = ex + (dx / dl) * u - (dz / dl) * s * 1.2, pz = ez + (dz / dl) * u + (dx / dl) * s * 1.2;
      b.addGeometry(PRIM.cyl6, M(px, y + 0.3, pz, 0.22, 1.4, 0.22), '#5e4530');
    }
    g.add(this.mesh(b));
    // botes a pedal: casco blanco, cuello de cisne y toldo de color
    const boats = [];
    const COLS = ['#f2c230', '#e35d6a', '#4b9fd5', '#5aa84e'];
    const n = idx === 0 ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const bb = new Builder();
      bb.addGeometry(PRIM.sphere, M(0, 0.35, 0, 3, 0.9, 1.8), '#f6f4ef');
      bb.addGeometry(PRIM.cyl6, M(1.3, 1.1, 0, 0.35, 1.4, 0.35), '#f6f4ef');
      bb.addGeometry(PRIM.sphere, M(1.5, 1.8, 0, 0.7, 0.5, 0.45), '#f6f4ef');
      bb.addGeometry(PRIM.cone4, M(1.95, 1.8, 0, 0.3, 0.5, 0.3, 0, 0, -Math.PI / 2), '#f29f1b');
      bb.addGeometry(PRIM.box, M(-0.3, 1.6, 0, 1.8, 0.12, 1.6), COLS[(k + idx) % 4]);
      for (const s of [-0.7, 0.7]) bb.addGeometry(PRIM.box, M(-0.3, 1.1, s, 0.08, 1, 0.08), '#9aa3a8');
      const m = this.mesh(bb);
      m.userData.moves = true;
      g.add(m);
      boats.push({ m, r: Math.min(dl * 0.45, 9 + k * 4), t: (k / n) * Math.PI * 2, w: 0.05 + 0.02 * k });
    }
    site.anim = (dt, t) => {
      for (const o of boats) {
        const ang = o.t + t * o.w;
        o.m.position.set(cx + Math.cos(ang) * o.r, y + 0.18 + Math.sin(t * 1.3 + o.t) * 0.05, cz + Math.sin(ang) * o.r);
        o.m.rotation.set(0, -ang - Math.PI / 2, Math.sin(t + o.t) * 0.03);
        o.m.updateMatrix();
      }
    };
    site.anim(0, 0);
    return g;
  }

  // ---------- canchas del parque ----------
  courts(list) {
    const g = new THREE.Group(), b = new Builder(), nb = new Builder();
    for (const c of list) {
      const ob = orientedBox(c.p);
      if (!ob || ob.L < 8 || ob.Wd < 5) continue;
      const f = frame(ob), y = heightAt(ob.cx, ob.cz) + 0.06;
      const L = ob.L - 2, W = ob.Wd - 2, hl = L / 2, hw = W / 2;
      if (c.s === 'basketball') {
        f.box(b, 0, 0, y - 0.04, ob.L, 0.06, ob.Wd, '#3f7d4a');
        f.box(b, 0, 0, y, L, 0.04, W, '#c96f4a');
        const ly = y + 0.04;
        line(f, b, -hl, -hw, hl, -hw, ly); line(f, b, -hl, hw, hl, hw, ly); line(f, b, -hl, -hw, -hl, hw, ly); line(f, b, hl, -hw, hl, hw, ly);
        line(f, b, 0, -hw, 0, hw, ly); circle(f, b, 0, 0, Math.min(1.8, hw * 0.3), ly, '#f4f4f0', 12);
        for (const e of [-1, 1]) {
          circle(f, b, e * hl, 0, Math.min(6.75, hw * 0.9), ly, '#f4f4f0', 12, e > 0 ? Math.PI / 2 : -Math.PI / 2, e > 0 ? Math.PI * 1.5 : Math.PI / 2);
          f.box(b, e * (hl + 0.6), 0, y, 0.18, 3.6, 0.18, '#5d6870');
          f.box(b, e * (hl - 0.1), 0, y + 2.9, 0.08, 1.05, 1.8, '#f4f4f0');
          f.box(b, e * (hl - 0.45), 0, y + 3.05, 0.45, 0.05, 0.45, '#e86a1f');
        }
      } else if (c.s === 'tennis') {
        f.box(b, 0, 0, y - 0.04, ob.L, 0.06, ob.Wd, '#3d6f4e');
        f.box(b, 0, 0, y, L, 0.04, W, '#3d7fae');
        const ly = y + 0.04;
        line(f, b, -hl, -hw, hl, -hw, ly); line(f, b, -hl, hw, hl, hw, ly); line(f, b, -hl, -hw, -hl, hw, ly); line(f, b, hl, -hw, hl, hw, ly);
        line(f, b, -hl * 0.55, 0, hl * 0.55, 0, ly);
        for (const e of [-1, 1]) line(f, b, e * hl * 0.55, -hw, e * hl * 0.55, hw, ly);
        for (const v of [-hw - 0.3, hw + 0.3]) f.box(b, 0, v, y, 0.1, 1.07, 0.1, '#5d6870');
        f.box(nb, 0, 0, y, 0.04, 0.95, W + 0.6, 0);
      } else if (c.s === 'skateboard') {
        f.box(b, 0, 0, y, L, 0.05, W, '#a8a49b');
        for (const e of [-1, 1]) for (let k = 0; k < 4; k++) f.box(b, e * (hl - 1 - k * 0.7), 0, y, 0.7, 0.4 * (k + 1), W * 0.6, '#9a958b');
        f.box(b, 0, 0, y, Math.min(6, L * 0.3), 0.6, 1.6, '#8d887e');
      } else {
        // fútbol (o multiuso): líneas y arcos de la medida de la cancha
        const ly = y + 0.02, gw = Math.min(7.32, W * 0.28), gh = Math.min(2.44, Math.max(1.6, W * 0.07));
        line(f, b, -hl, -hw, hl, -hw, ly); line(f, b, -hl, hw, hl, hw, ly); line(f, b, -hl, -hw, -hl, hw, ly); line(f, b, hl, -hw, hl, hw, ly);
        line(f, b, 0, -hw, 0, hw, ly); circle(f, b, 0, 0, Math.min(9.15, hw * 0.35), ly, '#f4f4f0', 14);
        const pa = Math.min(16.5, hl * 0.3), pw = Math.min(20.15, hw * 0.65);
        for (const e of [-1, 1]) {
          line(f, b, e * hl, -pw, e * (hl - pa), -pw, ly); line(f, b, e * hl, pw, e * (hl - pa), pw, ly); line(f, b, e * (hl - pa), -pw, e * (hl - pa), pw, ly);
          for (const v of [-gw / 2, gw / 2]) f.box(b, e * hl, v, ly, 0.12, gh, 0.12, '#ffffff');
          f.box(b, e * hl, 0, ly + gh - 0.06, 0.12, 0.12, gw + 0.12, '#ffffff');
          f.box(nb, e * (hl + 0.9), 0, ly, 0.04, gh, gw, 0);
          f.box(nb, e * (hl + 0.45), 0, ly + gh - 0.02, 0.9, 0.04, gw, 0);
        }
      }
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(nb.build(), netMat));
    return g;
  }
}
