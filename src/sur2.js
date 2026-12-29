// Más al sur de Guayaquil (arte original, formas simplificadas): el Mercado Municipal Caraguay, la
// Terminal de Integración 25 de Julio de la Metrovía, Riocentro Sur, el Complejo Judicial Sur, el
// Registro Civil del Sur y De Prati Sur. Los letreros llevan solo el nombre en letra propia, sin logos.
// Como en sur.js, cada lugar se arma al acercarse y se libera al alejarse.
// Los contornos vienen de OpenStreetMap (data/places.json → south2).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { glowMat } from './fx.js';
import { parkSlot } from './parked.js';
import { edgesNear, distToEdge } from './graph.js';
import { ESC_W, escaleraDe, altoEscalera, muros, enMapa, agregaAnden } from './anden.js';
import { rng, obx, frame, line, tree, palm, bench, lamp, parkedCar, truck, figure, flag, GABLE, VAULT } from './sur.js';

const TAU = Math.PI * 2;
const CARS = ['#c8423b', '#f4f4f0', '#2b2f33', '#7d868c', '#2f6db5', '#e0b23a', '#9aa3a8'];
const glassMat = new THREE.MeshLambertMaterial({ color: '#7fb2cf', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });

// persona de pie (gente en la fila, sin detalle)
function person(b, x, z, a, R) {
  const C = ['#d0342c', '#2f6db5', '#f2c230', '#3bb273', '#f4f4f0', '#6b4c8a', '#2b2f33'];
  figure(b, x, 0, z, a, 0.8 + R() * 0.11, C[Math.floor(R() * C.length)], '#a8774f');
}

export class Sur2 {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.south2) || {};
    this.S = S; this.w = w;
    const FR = S.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (f, d) => f.F(0, f.D / 2 + d);
    const fr = (this.fr = {});
    const F = (k) => (S[k] ? (fr[k] = frame(S[k], FR[k])) : null);

    // ---------- Mercado Municipal Caraguay ----------
    if (F('caraguay')) {
      const f = fr.caraguay;
      this.carLayout();
      // paredes con portones abiertos: se puede entrar caminando por los pasillos del mercado
      const K = this.car, gap = 7;
      const walls = [];
      const side = (u0, v0, u1, v1, doors) => {
        const L = Math.hypot(u1 - u0, v1 - v0); let t = 0;
        const cuts = doors.map((d) => [(d - gap / 2) / L, (d + gap / 2) / L]).sort((a, b) => a[0] - b[0]);
        for (const [c0, c1] of [...cuts, [1, 1]]) { if (c0 > t) walls.push([u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, u0 + (u1 - u0) * c0, v0 + (v1 - v0) * c0]); t = c1; }
      };
      const Lh = K.u1 - K.u0, Dh = K.v1 - K.v0;
      side(K.u0, K.v1, K.u1, K.v1, [Lh * 0.2, Lh * 0.5, Lh * 0.8]); // fachada
      side(K.u1, K.v1, K.u1, K.v0, [Dh * 0.3, Dh * 0.7]);
      side(K.u1, K.v0, K.u0, K.v0, [Lh * 0.5]);
      side(K.u0, K.v0, K.u0, K.v1, [Dh * 0.3, Dh * 0.7]);
      for (const [a0, b0, a1, b1] of walls) { const [x0, z0] = f.F(a0, b0), [x1, z1] = f.F(a1, b1); w.addSeg(w.waterSegs, x0, z0, x1, z1); }
      info('caraguay', 'Mercado Municipal Caraguay', 'El gran mercado del sur, junto al muelle del Guayas: mariscos, cangrejos, pescado, frutas y legumbres bajo sus naves de techo de lámina.', f.cx, f.cz, 130, { short: 'Mercado Caraguay', big: true });
      north.site('caraguay', f.cx, f.cz, 130, () => this.caraguay());
      lm.pos.caraguay = lm.pos.mercadocaraguay = at(f, 10);
    }

    // ---------- Terminal de Integración 25 de Julio (Metrovía) ----------
    if (F('terminal25')) {
      const f = fr.terminal25;
      // el edificio de boletería en el extremo, sólido; a los andenes se sube por las escaleras de las puntas (anden.js)
      for (const s of this.andenes25()) { agregaAnden(s, 'terminal25'); for (const q of enMapa(s, muros(s).pie)) w.addSeg(w.footSegs, ...q); }
      this.solidOnce('t25', this.h.ccw(f.rect(-f.L / 2 + 3, -f.L / 2 + 31, -f.D / 2 + 8, f.D / 2 - 10)));
      info('terminal25', 'Terminal de Integración 25 de Julio', 'La estación del sur de la Metrovía, en la Av. 25 de Julio: andenes techados donde los buses articulados y los alimentadores se cruzan.', f.cx, f.cz, 130, { short: 'Terminal 25 de Julio', big: true });
      north.site('terminal25', f.cx, f.cz, 130, () => this.terminal25());
      lm.pos.terminal25 = lm.pos.estacionsur = lm.pos.terminalsur = lm.pos['25dejulio'] = at(f, 12);
    }

    // ---------- Riocentro Sur ----------
    if (F('riocentro')) {
      const f = fr.riocentro;
      this.rcB = { u0: -f.L * 0.42, u1: f.L * 0.42, v0: -f.D / 2 + 6, v1: -f.D / 2 + f.D * 0.6 };
      const B = this.rcB;
      this.solidOnce('riocentro', this.h.ccw(f.rect(B.u0, B.u1, B.v0, B.v1)));
      info('riocentrosur', 'Riocentro Sur', 'El centro comercial de la Av. 25 de Julio: tiendas, supermercado, patio de comidas y cines, con su parqueo al frente.', f.cx, f.cz, 130, { short: 'Riocentro Sur', big: true });
      north.site('riocentro', f.cx, f.cz, 130, () => this.riocentro());
      lm.pos.riocentrosur = lm.pos.riocentro = at(f, 6);
    }

    // ---------- Complejo Judicial Sur ----------
    if (F('judicial')) {
      const f = fr.judicial;
      this.solidOnce('judicial', this.h.ccw(f.rect(-f.L / 2 + 1, f.L / 2 - 1, -f.D / 2 + 1, f.D / 2 - 1)));
      info('judicial', 'Complejo Judicial Sur', 'Las unidades judiciales del sur de Guayaquil: edificio de cinco pisos con quiebrasoles, plaza de ingreso y banderas.', f.cx, f.cz, 90, { short: 'Complejo Judicial' });
      north.site('judicial', f.cx, f.cz, 100, () => this.judicial());
      lm.pos.judicial = lm.pos.complejojudicial = lm.pos.judicialsur = at(f, 14);
    }

    // ---------- Registro Civil del Sur ----------
    if (F('registro')) {
      const f = fr.registro;
      this.rgB = { u0: -f.L * 0.4, u1: f.L * 0.4, v0: -f.D / 2 + 4, v1: f.D / 2 - 20 };
      const B = this.rgB;
      this.solidOnce('registro', this.h.ccw(f.rect(B.u0, B.u1, B.v0, B.v1)));
      info('registrocivil', 'Registro Civil del Sur', 'La agencia del Registro Civil junto a la Av. 25 de Julio: cédulas, pasaportes y partidas, con la fila bajo el toldo desde temprano.', f.cx, f.cz, 70, { short: 'Registro Civil' });
      north.site('registro', f.cx, f.cz, 75, () => this.registro());
      lm.pos.registrocivil = lm.pos.registro = at(f, 4);
    }

    // ---------- De Prati Sur ----------
    if (F('deprati')) {
      const f = fr.deprati;
      this.solidOnce('deprati', this.h.ccw(f.rect(-f.L / 2 + 1, f.L / 2 - 1, -f.D / 2 + 1, f.D / 2 - 1)));
      info('deprati', 'De Prati Sur', 'El almacén por departamentos frente al Mall del Sur: tres pisos de ropa, hogar y perfumería, con vitrinas iluminadas.', f.cx, f.cz, 110, { short: 'De Prati' });
      north.site('deprati', f.cx, f.cz, 120, () => this.deprati());
      lm.pos.deprati = lm.pos.depratisur = at(f, 14);
    }

    // barrios del sur nuevo para ?en=
    const o = w.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
    Object.assign(lm.pos, {
      floresta: ll(-2.2512, -79.8858), floresta2: ll(-2.2483, -79.8863), floresta3: ll(-2.2481, -79.8890),
      guasmonorte: ll(-2.2470, -79.8820), malecondelguasmo: ll(-2.2550, -79.8712),
      ciudadela9: ll(-2.2335, -79.8938), cdla9deoctubre: ll(-2.2335, -79.8938), pradera: ll(-2.2385, -79.8900), valdivia: ll(-2.2440, -79.8960),
    });
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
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

  // ---------- Mercado Municipal Caraguay ----------
  carLayout() {
    const f = this.fr.caraguay;
    // el mercado ocupa el predio menos una franja de vereda y de carga alrededor
    const u0 = -f.L / 2 + 8, u1 = f.L / 2 - 8, v0 = -f.D / 2 + 10, v1 = f.D / 2 - 14;
    // naves a lo largo de v (cumbreras perpendiculares a la fachada), de 26 m cada una
    const n = Math.max(2, Math.round((u1 - u0) / 26));
    this.car = { u0, u1, v0, v1, n, nw: (u1 - u0) / n };
  }
  caraguay() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.caraguay, K = this.car, h = this.h;
    const R = rng(77), WALL = '#e9e2cf', BASE = '#3d7f8c', ROOF = '#9aa6ad', H = 7.5;
    const Lh = K.u1 - K.u0, Dh = K.v1 - K.v0, uc = (K.u0 + K.u1) / 2, vc = (K.v0 + K.v1) / 2;
    // piso de baldosa
    f.box(b, uc, vc, 0, Lh, 0.08, Dh, '#cfc9bb');
    // muros bajos de bloque con zócalo y rejas arriba, con los portones abiertos
    const doorsF = [Lh * 0.2, Lh * 0.5, Lh * 0.8], doorsS = [Dh * 0.3, Dh * 0.7];
    const run = (ua, va, ub, vb, doors) => {
      const L = Math.hypot(ub - ua, vb - va), du = (ub - ua) / L, dv = (vb - va) / L, ang = Math.atan2(dv, du);
      let t = 0;
      const cuts = doors.map((d) => [d - 3.5, d + 3.5]);
      for (const [c0, c1] of [...cuts, [L, L]]) {
        if (c0 > t) {
          const m = (t + c0) / 2, l = c0 - t, mu = ua + du * m, mv = va + dv * m;
          f.box(b, mu, mv, 0, l, 2.6, 0.35, WALL, ang);
          f.box(b, mu, mv, 0, l + 0.02, 0.9, 0.38, BASE, ang);
          f.box(b, mu, mv, 2.6, l, 3.2, 0.12, '#56616a', ang); // rejilla (se lee como reja oscura)
          f.box(b, mu, mv, 5.8, l, H - 5.8, 0.3, WALL, ang);
        }
        if (c1 < L) { const m = (c0 + c1) / 2; f.box(b, ua + du * m, va + dv * m, 5.4, 7.6, 0.5, 0.5, BASE, ang); } // dintel
        t = c1;
      }
    };
    run(K.u0, K.v1, K.u1, K.v1, doorsF);
    run(K.u1, K.v1, K.u1, K.v0, doorsS);
    run(K.u1, K.v0, K.u0, K.v0, [Lh * 0.5]);
    run(K.u0, K.v0, K.u0, K.v1, doorsS);
    // naves de techo de lámina a dos aguas, con su linterna de ventilación en la cumbrera
    for (let i = 0; i < K.n; i++) {
      const u = K.u0 + K.nw * (i + 0.5);
      const [x, z] = f.F(u, vc);
      b.addGeometry(GABLE, M(x, H, z, Dh + 1.6, 3.6, K.nw + 0.8, -f.a - Math.PI / 2), ROOF);
      b.addGeometry(GABLE, M(x, H + 4.0, z, Dh * 0.9, 1.0, 3.2, -f.a - Math.PI / 2), '#b3bdc2');
      f.box(b, u, vc, H + 3.2, 2.2, 0.8, Dh * 0.9, '#6b767d');
      // canalón entre naves
      if (i) f.box(b, K.u0 + K.nw * i, vc, H - 0.2, 0.6, 0.3, Dh + 1.6, '#7d878d');
      // columnas en el eje entre naves
      if (i) for (let v = K.v0 + 9; v < K.v1 - 4; v += 12) f.box(b, K.u0 + K.nw * i, v, 0, 0.45, H, 0.45, '#d6d0c0');
      // tímpano con la ventana en la fachada
      const [tx, tz] = f.F(u, K.v1 + 0.2);
      b.addGeometry(GABLE, M(tx, H, tz, 0.3, 3.6, K.nw, -f.a - Math.PI / 2), WALL);
    }
    // letrero grande sobre el portón central y uno a cada lado
    this.sign(g, 'MERCADO MUNICIPAL CARAGUAY', Math.min(30, Lh * 0.32), 2.6, { bg: '#1f5f8b', fg: '#ffffff', sub: 'MUNICIPIO DE GUAYAQUIL' }, f, uc, K.v1 + 0.45, H + 1.2);
    for (const s of [-1, 1]) this.sign(g, 'CARAGUAY', 9, 1.6, { bg: '#3d7f8c' }, f, uc + s * Lh * 0.3, K.v1 + 0.45, 4.7);
    // pasillos de puestos adentro: mesones de concreto con mercadería, techos bajos y focos
    const FISH = ['#c9d3da', '#e8a6a0', '#b9c5cc', '#e7c58c'], FRUIT = ['#e84a2c', '#f2b632', '#3bb273', '#f78154', '#7a3b8f', '#e9d34a', '#88b04b'];
    let idx = 0;
    for (let i = 0; i < K.n; i++) {
      const u = K.u0 + K.nw * (i + 0.5);
      for (const s of [-1, 1]) for (let v = K.v0 + 6; v < K.v1 - 5; v += 9) {
        const pu = u + s * (K.nw * 0.24);
        idx++;
        const kind = (i + (v > vc ? 1 : 0)) % 3; // 0 mariscos, 1 frutas y legumbres, 2 abarrotes
        f.box(b, pu, v, 0, 3.2, 0.95, 4.6, '#bdb6a6');
        f.box(b, pu, v, 0.95, 3.3, 0.06, 4.7, kind === 0 ? '#e6eef2' : '#a5815a');
        if (kind === 0) {
          for (let k = 0; k < 2; k++) f.box(b, pu + (R() - 0.5) * 2, v + (k - 0.5) * 1.6, 1.0, 1.4, 0.22, 0.6, FISH[Math.floor(R() * FISH.length)], R() * 0.4);
          // sartas de cangrejos colgadas
          if (idx % 3 === 0) for (let k = 0; k < 2; k++) f.box(b, pu - s * 1.5, v + (k - 0.5) * 1.6, 1.4, 0.35, 1.1, 0.35, '#c8552f');
        } else if (kind === 1) {
          for (let k = 0; k < 3; k++) f.box(b, pu + (R() - 0.5) * 2.2, v + (k - 1) * 1.3, 1.0, 0.8, 0.35, 0.7, FRUIT[Math.floor(R() * FRUIT.length)]);
          // racimo de verde
          if (idx % 4 === 0) f.box(b, pu - s * 1.6, v, 1.0, 0.7, 1.6, 1.2, '#5c8f2f');
        } else {
          for (let k = 0; k < 2; k++) f.box(b, pu - s * 1.2, v + (k - 0.5) * 1.8, 0.95, 0.9, 1.6 + R(), 1.0, ['#e9d8a6', '#d4a373', '#f4f1de', '#b5838d'][k % 4]);
        }
        // toldito del puesto y foco
        f.box(b, pu - s * 0.6, v, 2.6, 4.2, 0.08, 4.8, ['#d1495b', '#00798c', '#edae49', '#30638e'][idx % 4]);
        if (idx % 2 === 0) { const [lx, lz] = f.F(pu, v); gl.addGeometry(PRIM.sphere, M(lx, 3.4, lz, 0.4, 0.4, 0.4), '#fff3d6'); }
      }
    }
    // vereda: puestos con sombrillas, javas de cangrejos, gavetas de frutas y camiones descargando
    const UMB = ['#d1495b', '#00798c', '#edae49', '#30638e', '#f4f4f0'];
    for (let u = K.u0 + 4; u <= K.u1 - 4; u += 6.5) {
      if (R() < 0.3 || doorsF.some((d) => Math.abs(u - (K.u0 + d)) < 4.5)) continue;
      const [x, z] = f.F(u + (R() - 0.5), K.v1 + 4);
      if (!this.clear(x, z, 1.2)) continue;
      obx(b, x, 0, z, 2.2, 0.85, 1.3, f.a, '#8a6a4a');
      for (let k = 0; k < 3; k++) obx(b, x + f.tx * (k - 1) * 0.7, 0.85, z + f.tz * (k - 1) * 0.7, 0.6, 0.3, 1, f.a, FRUIT[Math.floor(R() * FRUIT.length)]);
      b.addGeometry(PRIM.cyl6, M(x, 1.3, z, 0.08, 2.6, 0.08), '#555');
      b.addGeometry(PRIM.cone8, M(x, 2.75, z, 3.4, 0.7, 3.4), UMB[Math.floor(R() * UMB.length)]);
    }
    for (const [u, v] of [[K.u0 - 4, vc - Dh * 0.2], [K.u1 + 4, vc + Dh * 0.15], [uc + Lh * 0.15, K.v0 - 5]]) {
      const [x, z] = f.F(u, v);
      if (!this.clear(x, z, 2.5)) continue;
      const along = Math.abs(u - uc) > Lh * 0.4 ? f.a + Math.PI / 2 : f.a;
      truck(b, x, z, along, ['#d0342c', '#2f6db5', '#3bb273'][Math.floor(R() * 3)]);
      // gavetas apiladas junto al camión
      for (let k = 0; k < 4; k++) obx(b, x + Math.cos(along + Math.PI / 2) * 3 + Math.cos(along) * (k - 1.5) * 0.9, k % 2 ? 0.45 : 0, z + Math.sin(along + Math.PI / 2) * 3 + Math.sin(along) * (k - 1.5) * 0.9, 0.8, 0.45, 0.6, along, k % 2 ? '#2f6db5' : '#e0b23a');
    }
    // faroles de la vereda
    for (let u = K.u0; u <= K.u1; u += 24) { const [x, z] = f.F(u, K.v1 + 7); if (this.clear(x, z, 0.6)) lamp(b, gl, x, z, 5); }
    return this.pack(g, b, null, gl);
  }

  // ---------- Terminal de Integración 25 de Julio ----------
  // los tres andenes, entre carriles: largo, ancho y dónde
  andenes25() {
    const f = this.fr.terminal25, u0 = -f.L / 2 + 36, u1 = f.L / 2 - 8;
    return [-0.3, 0, 0.3].map((k) => { const [x, z] = f.F((u0 + u1) / 2, f.D * k); return { x, z, a: f.a, l: u1 - u0, w: 5.2, liso: true }; });
  }
  terminal25() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), f = this.fr.terminal25, h = this.h;
    const L = f.L, D = f.D, R = rng(25);
    const pu0 = -L / 2 + 36, pu1 = L / 2 - 8, pl = pu1 - pu0, pm = (pu0 + pu1) / 2;
    // patio de buses: asfalto con carriles pintados
    f.box(b, pm, 0, 0.02, pl + 6, 0.06, D - 6, '#4a4d50');
    // tres andenes elevados con techo curvo, entre carriles
    const lanes = [-D * 0.3, 0, D * 0.3], PW = 5.2, PH = 0.95;
    for (const v of lanes) {
      f.box(b, pm, v, 0, pl, PH, PW, '#bfc3c4');
      f.box(b, pm, v + PW / 2 - 0.25, PH, pl, 0.04, 0.4, '#f2c230'); // franja de borde
      f.box(b, pm, v - PW / 2 + 0.25, PH, pl, 0.04, 0.4, '#f2c230');
      // paneles de vidrio con puertas cada 12 m
      for (let u = pu0 + 3; u < pu1 - 3; u += 12) for (const s of [-1, 1]) { const [x, z] = f.F(u + 3, v + s * (PW / 2 - 0.1)); obx(glass, x, PH, z, 5.6, 2.3, 0.06, f.a, '#9cc6dc'); }
      // la escalera de cada punta
      const liso = { liso: true }, E = escaleraDe(liso), p = E.l / E.n;
      for (const e of [-1, 1]) for (let k = 0; k < E.n; k++) f.box(b, pm + e * (pl / 2 + p * (k + 0.5)), v, 0, p + 0.01, altoEscalera(liso, k), ESC_W, '#b4b9bb');
      // columnas y bóveda de lámina con lucernario
      for (let u = pu0 + 2; u <= pu1 - 2; u += 12) for (const s of [-1, 1]) f.box(b, u, v + s * (PW / 2 - 0.6), PH, 0.35, 5.6, 0.35, '#5e6a72');
      const [x, z] = f.F(pm, v);
      b.addGeometry(VAULT, M(x, PH + 5.6, z, pl, 2.2, PW + 4.5, -f.a), '#d9dee1');
      f.box(b, pm, v, PH + 6.7, pl, 0.15, 1.4, '#eef5f8');
      for (let u = pu0 + 8; u < pu1; u += 16) { const [lx, lz] = f.F(u, v); gl.addGeometry(PRIM.box, M(lx, PH + 5.4, lz, 3, 0.1, 0.5, -f.a), '#fff3d6'); }
      // gente esperando
      for (let k = 0; k < 10; k++) { const [x2, z2] = f.F(pu0 + 6 + R() * (pl - 12), v + (R() - 0.5) * 2.6); figure(b, x2, PH, z2, f.a + R() * TAU, 0.86, ['#d0342c', '#2f6db5', '#f2c230', '#f4f4f0', '#2b2f33'][k % 5], '#a8774f'); }
    }
    // carriles: líneas blancas y buses articulados detenidos junto a los andenes
    for (const v of [-D * 0.45, -D * 0.15, D * 0.15, D * 0.45]) line(f, b, pu0, v, pu1, v, 0.06, '#f4f4f0', 0.18);
    for (const v of lanes) for (const s of [-1, 1]) {
      if (R() < 0.3) continue;
      const u = pu0 + 16 + R() * (pl - 40), [x, z] = f.F(u, v + s * (PW / 2 + 1.7));
      // un articulado de verdad (parked.js), que se puede tomar y manejar; el punto anotado es el cuerpo delantero
      const a = f.a + (s > 0 ? Math.PI : 0); // sus puertas están solo a la izquierda: de ese lado queda el andén
      parkSlot(x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, a, { owner: b, type: 'metro' });
    }
    // edificio de boletería y torniquetes en el extremo, con el vestíbulo de vidrio
    const bu0 = -L / 2 + 3, bu1 = -L / 2 + 31, bv0 = -D / 2 + 8, bv1 = D / 2 - 10;
    this.block(bw, f, bu0, bu1, bv0, bv1, 0, 6.5, '#e8e6e0', '#b9bec2', false);
    const [bx, bz] = f.F((bu0 + bu1) / 2, (bv0 + bv1) / 2);
    obx(glass, bx + f.tx * ((bu1 - bu0) / 2 + 0.1), 0.2, bz + f.tz * ((bu1 - bu0) / 2 + 0.1), 0.1, 5.2, bv1 - bv0 - 6, f.a, '#9cc6dc');
    f.box(b, (bu0 + bu1) / 2, (bv0 + bv1) / 2, 6.5, bu1 - bu0 + 4, 0.6, bv1 - bv0 + 4, '#c63d33');
    // el techo del vestíbulo se une a los andenes
    f.box(b, (bu1 + pu0) / 2, 0, 6.0, pu0 - bu1 + 1, 0.3, D * 0.7, '#d9dee1');
    for (const v of [-D * 0.33, D * 0.33]) f.box(b, (bu1 + pu0) / 2, v, 0, 0.4, 6, 0.4, '#5e6a72');
    for (let i = 0; i < 6; i++) { const v = bv0 + 4 + i * ((bv1 - bv0 - 8) / 5); f.box(b, bu1 + 3, v, 0, 0.8, 1.1, 0.3, '#3a3f44'); }
    // letreros: en la fachada hacia la avenida y un tótem en la esquina
    this.sign(g, 'TERMINAL 25 DE JULIO', 22, 2.8, { bg: '#c63d33', fg: '#ffffff', sub: 'METROVÍA · ESTACIÓN SUR' }, f, (bu0 + bu1) / 2 + 20, D / 2 - 2, 7.6);
    {
      const [x, z] = f.F(-L / 2 + 6, D / 2 + 3);
      if (this.clear(x, z, 1)) {
        obx(b, x, 0, z, 1.6, 7, 1.6, f.a, '#c63d33');
        g.add(h.put(h.sign('M', 1.4, 1.4, { bg: '#ffffff', fg: '#c63d33' }), x + f.nx * 0.82, 5.6, z + f.nz * 0.82, f.nx, f.nz));
        g.add(h.put(h.sign('25 DE JULIO', 1.5, 2.6, { bg: '#c63d33' }), x + f.nx * 0.82, 2.4, z + f.nz * 0.82, f.nx, f.nz));
      }
    }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }

  // ---------- Riocentro Sur ----------
  riocentro() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), f = this.fr.riocentro, B = this.rcB;
    const H = 15, L = B.u1 - B.u0, D = B.v1 - B.v0, um = (B.u0 + B.u1) / 2, vm = (B.v0 + B.v1) / 2, R = rng(14);
    this.block(bw, f, B.u0, B.u1, B.v0, B.v1, 0, H, '#ece4d4', '#cfd2d4', false);
    // franja de piedra en la base y cornisa oscura con el nombre
    this.block(bw, f, B.u0 - 0.1, B.u1 + 0.1, B.v0 - 0.1, B.v1 + 0.1, 0, 3.2, '#b8a88e', '#cfd2d4', false);
    this.block(bw, f, B.u0 - 0.2, B.u1 + 0.2, B.v0 - 0.2, B.v1 + 0.2, H - 3, H, '#2d4a5e', '#cfd2d4', false);
    // atrio de vidrio en la entrada principal, con marquesina, y dos entradas laterales
    for (const [u, w] of [[um, Math.min(28, L * 0.22)], [B.u0 + L * 0.18, 12], [B.u1 - L * 0.18, 12]]) {
      const [x, z] = f.F(u, B.v1 + 1.2);
      obx(glass, x, 0.2, z, w, w > 20 ? H + 3 : 9, 2.4, f.a, '#8fbbd6');
      f.box(b, u, B.v1 + 5, w > 20 ? 7.5 : 5.2, w + 6, 0.5, 8, '#f6f6f4');
      for (const s of [-1, 1]) f.box(b, u + s * (w / 2 + 2), B.v1 + 8.5, 0, 0.5, w > 20 ? 7.5 : 5.2, 0.5, '#9aa0a6');
      obx(gl, x + f.nx * 1.3, 0.3, z + f.nz * 1.3, w * 0.8, 3.6, 0.1, f.a, '#ffe9c2');
    }
    this.sign(g, 'RIOCENTRO SUR', Math.min(30, L * 0.25), 3.2, { bg: '#2d4a5e', fg: '#ffffff' }, f, um, B.v1 + 0.3, H - 1.5);
    // vitrinas iluminadas a lo largo de la fachada
    for (const s of [-1, 1]) { const [x, z] = f.F(um + s * L * 0.3, B.v1 + 0.08); obx(gl, x, 0.4, z, L * 0.18, 2.6, 0.1, f.a, '#ffe9c2'); }
    // claraboyas y equipos del techo
    for (const s of [-0.28, 0, 0.28]) { const [x, z] = f.F(um + s * L, vm); b.addGeometry(PRIM.hemi, M(x, H, z, 12, 4.5, 12), '#a9d0ea'); }
    for (let k = 0; k < 12; k++) { const [x, z] = f.F(um + (R() - 0.5) * L * 0.85, vm + (R() - 0.5) * D * 0.7); obx(b, x, H, z, 4, 1.8, 3, f.a, '#b5b9bc'); }
    // parqueo al frente: líneas, carros, palmeras y postes de luz
    const pv0 = B.v1 + 14, pv1 = f.D / 2 - 4;
    if (pv1 - pv0 > 10) {
      f.box(b, um, (pv0 + pv1) / 2, 0.02, L, 0.05, pv1 - pv0, '#55595c');
      for (let v = pv0 + 3; v < pv1 - 3; v += 14) for (let u = B.u0 + 2; u < B.u1 - 2; u += 2.8) {
        line(f, b, u, v - 2.5, u, v + 2.5, 0.06, '#f4f4f0', 0.12);
        if (R() < 0.55) { const [x, z] = f.F(u + 1.4, v); if (this.clear(x, z, 2)) parkedCar(b, x, z, f.a + Math.PI / 2, CARS[Math.floor(R() * CARS.length)]); }
      }
      for (let u = B.u0 + 8; u < B.u1; u += 26) {
        const [x, z] = f.F(u, (pv0 + pv1) / 2 + 6.5);
        if (!this.clear(x, z, 1)) continue;
        palm(b, x, z, 1.05);
        const [lx, lz] = f.F(u + 13, (pv0 + pv1) / 2 + 6.5);
        if (this.clear(lx, lz, 0.5)) { b.addGeometry(PRIM.cyl6, M(lx, 4.5, lz, 0.2, 9, 0.2), '#7d868c'); gl.addGeometry(PRIM.box, M(lx, 9, lz, 1.6, 0.25, 0.6, -f.a), '#fff1c8'); }
      }
    }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }

  // ---------- Complejo Judicial Sur ----------
  judicial() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), f = this.fr.judicial, h = this.h;
    const L = f.L, D = f.D, H = 21, FL = 4;
    const u0 = -L / 2 + 1, u1 = L / 2 - 1, v0 = -D / 2 + 1, v1 = D / 2 - 1;
    // planta baja retirada, con columnas; pisos de vidrio azulado encima
    this.block(bw, f, u0 + 2, u1 - 2, v0 + 2, v1 - 3, 0, FL + 0.5, '#d8d6d0', '#c9cbcc', true);
    this.block(bw, f, u0, u1, v0, v1, FL + 0.5, H, '#7fa6bd', '#c9cbcc', true);
    // losas de cada piso y quiebrasoles verticales de hormigón en la fachada
    for (let y = FL + 0.5; y <= H; y += 4.1) f.box(b, 0, (v0 + v1) / 2, y - 0.25, u1 - u0 + 0.6, 0.5, v1 - v0 + 0.6, '#e9e7e1');
    for (let u = u0 + 1; u <= u1 - 1; u += 2.4) f.box(b, u, v1 + 0.45, FL + 0.5, 0.35, H - FL - 0.5, 0.9, '#efede8');
    for (let u = u0 + 2; u <= u1 - 2; u += 6) f.box(b, u, v1 - 1.5, 0, 0.7, FL + 0.5, 0.7, '#efede8');
    // volumen de escaleras en un extremo, más alto y ciego
    this.block(bw, f, u1 - 9, u1 + 0.5, v0 - 0.5, v0 + 8, 0, H + 3, '#e2dfd7', '#c9cbcc', false);
    // entrada: marquesina, el nombre y el escudo propio (balanza) en relieve
    f.box(b, 0, v1 + 4, FL + 0.2, Math.min(20, L * 0.4), 0.5, 8, '#efede8');
    for (const s of [-1, 1]) f.box(b, s * Math.min(9, L * 0.18), v1 + 7.5, 0, 0.5, FL + 0.2, 0.5, '#9aa0a6');
    { const [ex, ez] = f.F(0, v1 + 0.08); obx(gl, ex, 0.3, ez, Math.min(14, L * 0.3), 3.2, 0.1, f.a, '#ffe9c2'); }
    this.sign(g, 'COMPLEJO JUDICIAL SUR', Math.min(22, L * 0.42), 2.2, { bg: '#21374f', fg: '#ffffff', sub: 'UNIDADES JUDICIALES' }, f, 0, v1 + 8.1, FL + 1.8);
    // balanza de diseño propio sobre la entrada
    {
      const [x, z] = f.F(0, v1 + 1.2), yb = H - 3;
      obx(b, x, yb, z, 0.25, 2.2, 0.25, f.a, '#c9a227');
      obx(b, x, yb + 2.2, z, 3.2, 0.18, 0.2, f.a, '#c9a227');
      for (const s of [-1, 1]) { b.addGeometry(PRIM.cone8, M(x + f.tx * s * 1.5, yb + 1.2, z + f.tz * s * 1.5, 1, 0.5, 1, 0, Math.PI), '#c9a227'); }
    }
    // plaza con astas, bolardos y bancas
    const flags = [['ec', -10], ['gye', -6], ['ec', 6]];
    for (const [kind, u] of flags) { const [x, z] = f.F(u, v1 + 12); if (this.clear(x, z, 0.8)) flag(b, x, z, 10, f.nx, f.nz, kind); }
    for (let u = -L / 2 + 3; u <= L / 2 - 3; u += 3) { const [x, z] = f.F(u, v1 + 14); if (this.clear(x, z, 0.4)) b.addGeometry(PRIM.cyl8, M(x, 0.45, z, 0.35, 0.9, 0.35), '#9aa0a6'); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * L * 0.3, v1 + 9); if (this.clear(x, z, 1)) { bench(b, x, z, f.a); tree(b, x + f.nx * 2.5, z + f.nz * 2.5, 0.9); } }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }

  // ---------- Registro Civil del Sur ----------
  registro() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.registro, B = this.rgB, R = rng(42);
    const H = 8.4, um = (B.u0 + B.u1) / 2, L = B.u1 - B.u0;
    this.block(bw, f, B.u0, B.u1, B.v0, B.v1, 0, H, '#f4f2ec', '#c9cbcc', true);
    this.block(bw, f, B.u0 - 0.15, B.u1 + 0.15, B.v0 - 0.15, B.v1 + 0.15, H - 1.6, H, '#1f4fa0', '#c9cbcc', false);
    this.block(bw, f, B.u0 - 0.1, B.u1 + 0.1, B.v0 - 0.1, B.v1 + 0.1, 0, 0.9, '#c9c3b5', '#c9cbcc', false);
    // franja tricolor bajo la cornisa
    for (const [c, y, t] of [['#f7d117', H - 2.2, 0.3], ['#1f4fa0', H - 2.5, 0.15], ['#d0342c', H - 2.65, 0.15]]) f.box(b, um, B.v1 + 0.18, y, L, t, 0.1, c);
    this.sign(g, 'REGISTRO CIVIL', Math.min(16, L * 0.4), 2, { bg: '#1f4fa0', fg: '#ffffff', sub: 'AGENCIA SUR' }, f, um, B.v1 + 0.3, H - 0.8);
    // puerta de vidrio iluminada
    { const [ex, ez] = f.F(um, B.v1 + 0.08); obx(gl, ex, 0.2, ez, 6, 2.6, 0.1, f.a, '#ffe9c2'); }
    // toldo largo para la fila, con la gente esperando
    const tv = B.v1 + 7, tl = Math.min(L * 0.85, 46);
    f.box(b, um, tv, 3.1, tl, 0.12, 5.5, '#2f6db5');
    for (let u = um - tl / 2 + 1; u <= um + tl / 2 - 1; u += 6) for (const s of [-1, 1]) f.box(b, u, tv + s * 2.5, 0, 0.18, 3.1, 0.18, '#9aa0a6');
    for (let u = um - tl / 2 + 2; u <= um + tl / 2 - 2; u += 1.1) {
      if (R() < 0.12) continue;
      const [x, z] = f.F(u, tv + (R() - 0.5) * 0.6);
      person(b, x, z, f.a + Math.PI + (R() - 0.5) * 0.8, R);
    }
    // vendedores de café y copias junto a la fila
    for (const s of [-1, 1]) {
      const [x, z] = f.F(um + s * (tl / 2 + 3), tv);
      if (!this.clear(x, z, 1)) continue;
      obx(b, x, 0, z, 1.6, 1.0, 1.0, f.a, '#e0b23a');
      b.addGeometry(PRIM.cyl6, M(x, 1.4, z, 0.07, 2.8, 0.07), '#555');
      b.addGeometry(PRIM.cone8, M(x, 2.9, z, 2.8, 0.6, 2.8), s > 0 ? '#d1495b' : '#00798c');
    }
    { const [x, z] = f.F(B.u1 - 3, B.v1 + 13); if (this.clear(x, z, 0.8)) flag(b, x, z, 9, f.nx, f.nz, 'ec'); }
    for (let u = B.u0 + 3; u < B.u0 + L * 0.35; u += 3) { const [x, z] = f.F(u, f.D / 2 - 4); if (R() < 0.6 && this.clear(x, z, 2)) parkedCar(b, x, z, f.a + Math.PI / 2, CARS[Math.floor(R() * CARS.length)]); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- De Prati Sur ----------
  deprati() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), glass = new Builder(), f = this.fr.deprati;
    const L = f.L, D = f.D, H = 16;
    const u0 = -L / 2 + 1, u1 = L / 2 - 1, v0 = -D / 2 + 1, v1 = D / 2 - 1;
    this.block(bw, f, u0, u1, v0, v1, 0, H, '#f3f1ec', '#cfd2d4', false);
    // banda negra arriba y base de piedra
    this.block(bw, f, u0 - 0.15, u1 + 0.15, v0 - 0.15, v1 + 0.15, H - 3.4, H, '#1d1d1f', '#cfd2d4', false);
    this.block(bw, f, u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, 0, 1.0, '#bdb4a6', '#cfd2d4', false);
    // vitrinas iluminadas en la planta baja y la entrada de vidrio con su marquesina
    for (let u = u0 + 6; u < u1 - 6; u += 11) {
      if (Math.abs(u) < 10) continue;
      const [x, z] = f.F(u, v1 + 0.08);
      obx(gl, x, 0.9, z, 8, 3.2, 0.1, f.a, '#fff0d4');
      obx(b, x, 4.1, z + 0, 8.6, 0.3, 0.3, f.a, '#1d1d1f');
    }
    {
      const [x, z] = f.F(0, v1 + 1);
      obx(glass, x, 0.2, z, 16, 10, 2, f.a, '#8fbbd6');
      f.box(b, 0, v1 + 4.5, 6.4, 22, 0.5, 7, '#1d1d1f');
      obx(gl, x + f.nx * 1.1, 0.3, z + f.nz * 1.1, 13, 3.6, 0.1, f.a, '#ffe9c2');
    }
    this.sign(g, 'DE PRATI', Math.min(28, L * 0.18), 3.4, { bg: '#1d1d1f', fg: '#ffffff' }, f, 0, v1 + 0.3, H - 1.7);
    for (const s of [-1, 1]) this.sign(g, 'DE PRATI', 10, 1.6, { bg: '#1d1d1f', fg: '#ffffff' }, f, s * L * 0.35, v1 + 0.3, H - 1.7);
    // franjas verticales de vidrio en los pisos altos
    for (let u = u0 + 10; u < u1 - 6; u += 18) { if (Math.abs(u) < 14) continue; const [x, z] = f.F(u, v1 + 0.06); obx(glass, x, 5, z, 2.2, 7, 0.1, f.a, '#8fbbd6'); }
    // equipos del techo
    const R = rng(8);
    for (let k = 0; k < 8; k++) { const [x, z] = f.F((R() - 0.5) * L * 0.85, (R() - 0.5) * D * 0.6); obx(b, x, H, z, 4, 1.8, 3, f.a, '#b5b9bc'); }
    // palmeras en la vereda
    for (let u = u0 + 8; u < u1; u += 22) { const [x, z] = f.F(u, v1 + 6); if (Math.abs(u) > 14 && this.clear(x, z, 1)) palm(b, x, z, 0.95); }
    return this.pack(g, b, bw, gl, [[glass, glassMat]]);
  }
}
