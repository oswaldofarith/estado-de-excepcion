// Estaciones de la Metrovía (arte original, formas simplificadas): andén elevado con rampa,
// paneles de vidrio con puertas del lado de los buses, columnas, techo curvo, torniquetes,
// bancas y el cartel con el nombre de la estación. Las posiciones vienen de las paradas de las
// troncales en OpenStreetMap (data/places.json → metro). Como en north.js, cada estación se arma
// al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';

const VAULT = new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
const glassMat = new THREE.MeshLambertMaterial({ color: '#a9d6e2', transparent: true, opacity: 0.38, depthWrite: false });
const COL = {
  deck: '#b8b2a5', edge: '#e6c229', wall: '#d9d4c8', steel: '#566672', roof: '#e9eef0', band: '#1f7a8c', band2: '#7fbf3f',
  floor: '#c9c3b6', bench: '#3c4a55', gate: '#9aa3a8', ramp: '#aaa497', rail: '#c5ccd0',
};
export const DECK_H = 0.95;

export class Metrovia {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    const list = (north.places && north.places.metro) || [];
    this.list = list;
    for (const [i, s] of list.entries()) {
      const ux = Math.cos(s.a), uz = Math.sin(s.a);
      const ring = [];
      for (const [u, v] of [[-s.l / 2, -s.w / 2], [s.l / 2, -s.w / 2], [s.l / 2, s.w / 2], [-s.l / 2, s.w / 2]]) ring.push(s.x + u * ux - v * uz, s.z + u * uz + v * ux);
      if (s.s) north.solid(h.ccw(ring));
      w.treeClear.push({ x: s.x, z: s.z, r: s.l / 2 + 2 });
      const name = s.n ? `Estación ${s.n}` : 'Estación de la Metrovía';
      lm.info.push({ key: 'metro' + i, name: `Metrovía · ${s.n || 'estación'}`, desc: s.n ? `${name}: andén elevado con puertas de vidrio. Los buses de la Metrovía paran junto a las puertas.` : 'Andén elevado con puertas de vidrio. Los buses de la Metrovía paran junto a las puertas.', x: s.x, z: s.z, r: s.l / 2 + 6, kind: 'metro' });
      north.site('metro' + i, s.x, s.z, s.l / 2, () => this.station(s));
    }
    // punto de partida: la estación más cercana al centro de cada nombre pedido
    const byName = (re) => list.find((s) => re.test(s.n || ''));
    const side = (s, d) => [s.x - Math.sin(s.a) * d * (s.d & 1 ? -1 : 1), s.z + Math.cos(s.a) * d * (s.d & 1 ? -1 : 1)];
    const first = byName(/Plaza del Centenario/i) || list[0];
    if (first) lm.pos.metrovia = side(first, -(first.w / 2 + 6));
  }

  station(s) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), gb = new Builder();
    const ux = Math.cos(s.a), uz = Math.sin(s.a), L = s.l, W = s.w;
    const y = heightAt(s.x, s.z);
    const P = (u, v) => [s.x + u * ux - v * uz, s.z + u * uz + v * ux];
    const bx = (bb, u, v, y0, l, hh, ww, col) => { const [x, z] = P(u, v); bb.addGeometry(PRIM.box, M(x, y0 + hh / 2, z, l, hh, ww, -s.a), col); };
    const D = DECK_H, top = y + D, roofY = top + 3.1;
    // andén: losa con borde amarillo (guía) del lado de las puertas
    bx(b, 0, 0, y, L, D, W, COL.deck);
    bx(b, 0, 0, top, L - 0.2, 0.04, W - 0.2, COL.floor);
    const doorSides = [];
    if (s.d & 1) doorSides.push(1);
    if (s.d & 2) doorSides.push(-1);
    for (const sd of doorSides) bx(b, 0, sd * (W / 2 - 0.35), top + 0.04, L - 0.4, 0.02, 0.4, COL.edge);
    // rampa con barandas en un extremo (en escalones bajos para no torcer la caja) y escalera en el otro
    const RL = 7, RW = 2.2, steps = 7;
    for (let k = 0; k < steps; k++) {
      const hh = (D * (k + 1)) / (steps + 1), u = -L / 2 - RL + (RL / steps) * (k + 0.5);
      bx(b, u, 0, y, RL / steps + 0.02, hh, RW, COL.ramp);
    }
    for (const v of [-RW / 2, RW / 2]) {
      for (let k = 0; k <= 3; k++) bx(b, -L / 2 - RL + (RL / 3) * k, v, y, 0.08, 1 + (D * k) / 3, 0.08, COL.rail);
      const [x0, z0] = P(-L / 2 - RL, v), [x1, z1] = P(-L / 2, v);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, rise = D;
      b.addGeometry(PRIM.box, M(mx, y + 1 + rise / 2, mz, Math.hypot(RL, rise), 0.07, 0.07, -s.a, 0, Math.atan2(rise, RL)), COL.rail);
    }
    for (let k = 0; k < 4; k++) bx(b, L / 2 + 0.35 * (k + 0.5), 0, y, 0.36, D - (D / 4) * k, 1.8, COL.ramp);
    // boletería y torniquetes junto a la rampa
    bx(b, -L / 2 + 1.6, -(W / 2 - 1), top, 2.4, 2.4, 1.4, COL.wall);
    bx(gb, -L / 2 + 1.6, -(W / 2 - 1.75), top + 1.1, 1.8, 0.9, 0.05, 0);
    for (let k = -1; k <= 1; k++) bx(b, -L / 2 + 3.6, k * 0.8 + 0.3, top, 0.5, 1, 0.18, COL.gate);
    // paredes bajas, columnas y vidrio; las puertas quedan del lado de los buses
    const doors = L >= 28 ? [-L / 4, 0, L / 4] : [-L / 6, L / 6];
    const DW = 2.4;
    for (const sd of [1, -1]) {
      const open = doorSides.includes(sd);
      // tramos de pared entre puertas
      const cuts = open ? doors.map((u) => [u - DW / 2, u + DW / 2]) : [];
      let u0 = -L / 2 + 0.1;
      const spans = [];
      for (const [a, c] of cuts) { spans.push([u0, a]); u0 = c; }
      spans.push([u0, L / 2 - 0.1]);
      for (const [a, c] of spans) {
        if (c - a < 0.2) continue;
        const um = (a + c) / 2, l = c - a, v = sd * (W / 2 - 0.08);
        bx(b, um, v, top, l, 0.9, 0.14, COL.wall);
        bx(gb, um, v, top + 0.9, l, 1.9, 0.06, 0);
        bx(b, um, v, top + 2.8, l, 0.12, 0.16, COL.steel);
      }
      // puertas: marcos y hojas de vidrio corridas
      if (open) for (const u of doors) {
        for (const e of [-DW / 2, DW / 2]) bx(b, u + e, sd * (W / 2 - 0.08), top, 0.12, 2.9, 0.18, COL.steel);
        bx(b, u, sd * (W / 2 - 0.08), top + 2.6, DW, 0.3, 0.18, COL.band);
        bx(gb, u - DW / 2 - 0.55, sd * (W / 2 - 0.25), top, 1.1, 2.5, 0.05, 0);
      }
    }
    // extremos cerrados con vidrio (el de la rampa con su paso)
    for (const e of [-1, 1]) {
      const u = e * (L / 2 - 0.08);
      if (e < 0) {
        for (const v of [-(W / 4 + RW / 4), W / 4 + RW / 4]) bx(gb, u, v, top + 0.9, 0.06, 1.9, W / 2 - RW / 2, 0);
      } else bx(gb, u, 0, top + 0.9, 0.06, 1.9, W - 0.2, 0);
      bx(b, u, 0, top + 2.8, 0.16, 0.12, W, COL.steel);
    }
    // columnas que sostienen el techo
    const nc = Math.max(2, Math.round(L / 6));
    for (let k = 0; k <= nc; k++) {
      const u = -L / 2 + 0.3 + ((L - 0.6) * k) / nc;
      for (const sd of [-1, 1]) {
        const [x, z] = P(u, sd * (W / 2 + 0.25));
        b.addGeometry(PRIM.cyl8, M(x, top + 1.55, z, 0.22, 3.1, 0.22), COL.steel);
      }
    }
    // techo curvo con alero y franja de color
    {
      const [x, z] = P(0, 0);
      b.addGeometry(VAULT, M(x, roofY, z, L + 1.4, 1.5, W + 2, -s.a), COL.roof);
      b.addGeometry(PRIM.box, M(x, roofY - 0.05, z, L + 1.4, 0.12, W + 2, -s.a), '#8f9aa1');
    }
    // nervios transversales y lucernario a lo largo del techo
    const nr = Math.max(3, Math.round(L / 3.2));
    for (let k = 0; k <= nr; k++) {
      const u = -L / 2 - 0.5 + ((L + 1) * k) / nr, [x, z] = P(u, 0);
      b.addGeometry(VAULT, M(x, roofY + 0.02, z, 0.22, 1.56, W + 2.1, -s.a), COL.band);
    }
    bx(b, 0, 0, roofY + 0.72, L - 2, 0.06, 0.9, '#8cc7d6');
    for (const sd of [-1, 1]) bx(b, 0, sd * (W / 2 + 1.02), roofY - 0.55, L + 1.4, 0.5, 0.1, sd > 0 ? COL.band : COL.band2);
    // luz bajo el techo
    bx(gl, 0, 0, roofY - 0.2, L - 1, 0.08, 0.3, '#fff1c8');
    // bancas al centro
    for (let k = -1; k <= 1; k++) {
      if (Math.abs(k * L * 0.25) > L / 2 - 3) continue;
      bx(b, k * L * 0.25 + 2, 0, top + 0.42, 2.4, 0.08, 0.6, COL.bench);
      for (const e of [-1, 1]) bx(b, k * L * 0.25 + 2 + e, 0, top, 0.1, 0.42, 0.5, COL.steel);
    }
    g.add(this.north.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    const glass = new THREE.Mesh(gb.build(), glassMat);
    glass.renderOrder = 2;
    g.add(glass);
    // carteles: METROVÍA y el nombre de la estación, a la vista en los dos extremos y sobre el techo
    const name = s.n || 'Metrovía';
    for (const e of [-1, 1]) {
      const sg = this.h.sign('METROVÍA', 5.2, 1.3, { bg: '#1f6f8b', sub: name });
      const [x, z] = P(e * (L / 2 + 0.75), 0);
      this.h.put(sg, x, roofY + 0.2, z, e * ux, e * uz);
      g.add(sg);
    }
    {
      const top2 = this.h.sign(name, Math.min(L * 0.8, 3 + name.length * 0.9), 1.5, { bg: '', fg: '#1f6f8b' });
      const hold = new THREE.Group();
      const [x, z] = P(0, 0);
      hold.position.set(x, roofY + 0.78, z);
      hold.rotation.y = -s.a;
      top2.rotation.x = -Math.PI / 2;
      hold.add(top2);
      g.add(hold);
    }
    return g;
  }
}
