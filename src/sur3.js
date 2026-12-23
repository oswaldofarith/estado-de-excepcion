// El Guasmo Sur y el Puerto Marítimo (arte original, formas simplificadas): la acería ANDEC, El
// Pedregal, la Maternidad del Guasmo, el Monasterio de Santa Clara en la Av. Raúl Clemente Huerta,
// el Planetario de la Armada, la Base Naval Sur, el Hospital General Guasmo Sur, La Cartonera,
// La Plazita, el mercado y el balneario de La Playita, y el puerto: muelles con grúas pórtico,
// barcos portacontenedores y patios de contenedores apilados (el Puerto Marítimo, Fertisa y las
// bodegas de la 25 de Julio). Los letreros llevan solo el nombre en letra propia, sin logos.
// Como en sur.js, cada lugar se arma al acercarse y se libera al alejarse; el puerto va por partes.
// Los contornos y los patios vienen de OpenStreetMap (data/places.json → south3).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon } from './geom.js';
import { glowMat } from './fx.js';
import { rng, obx, frame, tree, palm, bench, lamp, parkedCar, truck, figure, flag, GABLE } from './sur.js';
import { ambSpot } from './ambulance.js';

const TAU = Math.PI * 2;
const CARS = ['#c8423b', '#f4f4f0', '#2b2f33', '#7d868c', '#2f6db5', '#e0b23a', '#9aa3a8'];
// contenedores: colores parecidos a los de las navieras, sin nombres ni logos
const BOXES = ['#b3392e', '#2f5f8f', '#e0a526', '#3f7d4f', '#8a8f94', '#d9d6cc', '#6b3f2a', '#1f7a8c', '#c7652a', '#4b4f8a', '#a8322a', '#36668f'];
const CH = 2.59; // alto de un contenedor
const pipFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };

// grúa pórtico de muelle (STS): patas en tierra, la pluma sale sobre el agua hacia (nx, nz)
function stsCrane(b, x, z, tx, tz, nx, nz, col) {
  const a = Math.atan2(tz, tx), an = Math.atan2(nz, nx);
  const P = (t, n) => [x + tx * t + nx * n, z + tz * t + nz * n];
  const H = 44, span = 26;
  for (const t of [-9, 9]) for (const n of [-span + 4, 4]) {
    const [px, pz] = P(t, n);
    obx(b, px, 0, pz, 1.6, H, 1.6, a, col);
    obx(b, px, 0, pz, 2.8, 1.2, 2.2, a, '#3a3d40'); // carro de rieles
  }
  // vigas del pórtico
  for (const n of [-span + 4, 4]) { const [px, pz] = P(0, n); obx(b, px, 17, pz, 20, 1.6, 1.6, a, col); obx(b, px, H - 2, pz, 20, 2, 1.8, a, col); }
  for (const t of [-9, 9]) { const [px, pz] = P(t, -span / 2 + 4); obx(b, px, 17, pz, 1.4, 1.4, span, a, col); }
  // la pluma: de la parte de atrás (contrapeso) hasta 48 m sobre el agua
  const [bx, bz] = P(0, 10);
  obx(b, bx, H + 1, bz, 92, 2.4, 3.6, an, col);
  const [cx, cz] = P(0, -span - 8);
  obx(b, cx, H + 0.2, cz, 7, 4, 8, an, '#6b7176'); // contrapeso
  // la casa de máquinas y la torre con tensores
  const [mx, mz] = P(0, -span / 2 + 4);
  obx(b, mx, H, mz, 8, 4.5, 12, an, '#e9e6de');
  for (const t of [-6, 6]) { const [px, pz] = P(t, 0); obx(b, px, H + 1, pz, 1.2, 14, 1.2, a, col); }
  // el carro con la cabina del operador y el spreader colgando
  const [ox, oz] = P(0, 30);
  obx(b, ox, H - 2.2, oz, 3.2, 2.2, 3.4, an, '#f2f2ee');
  obx(b, ox, H - 14, oz, 0.2, 11, 0.2, an, '#2a2d30');
  obx(b, ox, H - 15, oz, 2.6, 0.6, 12.2, an, '#e0a526');
}
// grúa de patio (RTG): pórtico sobre llantas que cruza un bloque de contenedores
function rtg(b, x, z, ux, uz, W, col = '#e0a526') {
  const a = Math.atan2(uz, ux), vx = -uz, vz = ux, H = 18;
  for (const s of [-1, 1]) for (const u of [-3.5, 3.5]) {
    const px = x + ux * u + vx * s * (W / 2 + 1.5), pz = z + uz * u + vz * s * (W / 2 + 1.5);
    obx(b, px, 1.2, pz, 1.1, H - 1.2, 1.1, a, col);
    obx(b, px, 0, pz, 1.6, 1.3, 1.0, a, '#1d1f21');
  }
  for (const s of [-1, 1]) { const px = x + vx * s * (W / 2 + 1.5), pz = z + vz * s * (W / 2 + 1.5); obx(b, px, H - 1, pz, 8.5, 1.4, 1.2, a, col); obx(b, px, 1.2, pz, 8, 0.8, 0.8, a, col); }
  for (const u of [-3.5, 3.5]) obx(b, x + ux * u, H - 1, z + uz * u, 1.2, 1.4, W + 4, a, col);
  obx(b, x + vx * (W / 2 + 1.5), H - 4, z + vz * (W / 2 + 1.5), 2.2, 2.4, 2.4, a, '#f2f2ee'); // cabina
}
// barco portacontenedores amarrado al muelle (proa hacia t), costado a (n) del borde del muelle
function ship(b, R, x, z, tx, tz, L, Wd) {
  const a = Math.atan2(tz, tx), nx = -tz, nz = tx;
  const P = (u, v) => [x + tx * u + nx * v, z + tz * u + nz * v];
  const HULL = ['#1f3a5a', '#7a2a24', '#2b2f33', '#2f5f4a'][Math.floor(R() * 4)];
  // casco con la línea de flotación roja y la proa en punta
  obx(b, x, -2.5, z, L - 16, 2.5, Wd, a, '#9c2f26');
  obx(b, x, 0, z, L - 16, 7.5, Wd, a, HULL);
  // la proa: tramos cada vez más angostos
  for (let k = 0; k < 4; k++) { const [px, pz] = P(L / 2 - 7 + k * 2, 0); obx(b, px, -1 + k * 0.6, pz, 2.2, 8.5 - k * 0.6, Wd * (0.82 - k * 0.2), a, HULL); }
  const [sx, sz] = P(-L / 2 + 8, 0);
  obx(b, sx, -2.5, sz, 16, 10, Wd - 2, a, HULL); // popa
  obx(b, x, 7.4, z, L - 6, 0.3, Wd - 0.6, a, '#a7a39a'); // cubierta
  // puente de mando cerca de la popa, con su chimenea
  const [bx, bz] = P(-L / 2 + 22, 0);
  obx(b, bx, 7.5, bz, 12, 16, Wd - 4, a, '#f2f2ee');
  obx(b, bx, 23.5, bz, 13, 1.2, Wd + 2, a, '#f2f2ee');
  for (let k = 0; k < 4; k++) obx(b, bx, 10 + k * 3.5, bz, 12.1, 1, Wd - 3.8, a, '#24323d');
  const [fx, fz] = P(-L / 2 + 12, 0);
  obx(b, fx, 7.5, fz, 5, 18, 6, a, '#2b2f33');
  // contenedores en bahías a lo largo de la cubierta
  const rows = Math.floor((Wd - 2) / 2.5);
  for (let u = -L / 2 + 34; u < L / 2 - 14; u += 13) {
    for (let r = 0; r < rows; r++) {
      const v = -((rows - 1) * 2.5) / 2 + r * 2.5;
      const tiers = 2 + Math.floor(R() * 4);
      const [cx, cz] = P(u, v);
      obx(b, cx, 7.7, cz, 12.1, tiers * CH, 2.4, a, BOXES[Math.floor(R() * BOXES.length)]);
    }
  }
}
// pila de contenedores (una caja por pila, con su color de arriba y las rayas de los de abajo)
// (dos cajas por pila: las de abajo juntas y la de arriba con otro color, para no cargar el puerto)
function stack(b, x, z, a, len, tiers, R) {
  if (tiers > 1) obx(b, x, 0, z, len, (tiers - 1) * CH - 0.04, 2.42, a, BOXES[Math.floor(R() * BOXES.length)]);
  obx(b, x, (tiers - 1) * CH, z, len, CH - 0.04, 2.42, a, BOXES[Math.floor(R() * BOXES.length)]);
}
// tráiler estacionado (cabezal y plataforma con contenedor), mira hacia a
function parkedTrailer(b, x, z, a, R, withBox = true) {
  const ca = Math.cos(a), sa = Math.sin(a);
  obx(b, x + ca * 7.8, 0.6, z + sa * 7.8, 2.6, 2.9, 2.5, a, ['#c0392b', '#f4f4f0', '#1f5fae', '#2c3e50', '#e67e22'][Math.floor(R() * 5)]);
  obx(b, x + ca * 6.0, 0.5, z + sa * 6.0, 3.2, 0.5, 2.3, a, '#2a2d31');
  obx(b, x, 1.0, z, 12.6, 0.25, 2.4, a, '#33373b');
  if (withBox) obx(b, x, 1.26, z, 12.2, CH, 2.44, a, BOXES[Math.floor(R() * BOXES.length)]);
  for (const u of [-5.2, -4, 6.6, 8.6]) for (const v of [-1.1, 1.1]) b.addGeometry(PRIM.cyl8, M(x + u * ca - v * sa, 0.5, z + u * sa + v * ca, 1, 0.34, 1, -a, 0, Math.PI / 2), '#1a1a1a');
}
function chimney(b, x, z, h, r, stripes = true) {
  b.addGeometry(PRIM.cyl12, M(x, h / 2, z, r * 2, h, r * 2), '#d9d6cc');
  if (stripes) for (let k = 0; k < 3; k++) b.addGeometry(PRIM.cyl12, M(x, h - 2 - k * 7, z, r * 2 + 0.1, 2.6, r * 2 + 0.1), '#c0392b');
}

export class Sur3 {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.south3) || {};
    this.S = S; this.w = w;
    const FR = S.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (f, d) => f.F(0, f.D / 2 + d);
    const fr = (this.fr = {});
    const F = (k) => (S[k] && S[k].length > 5 ? (fr[k] = frame(S[k], FR[k])) : null);
    const R = this.R = rng(2511);

    // ---------- ANDEC ----------
    if (F('andec')) {
      const f = fr.andec;
      this.anB = this.andecLayout(f);
      for (const [k, r] of Object.entries(this.anB.solid)) this.solidOnce('andec' + k, r);
      info('andec', 'ANDEC', 'La acería del Guasmo junto al Guayas: la nave del horno eléctrico con sus chimeneas, el tren de laminación de la varilla, el patio de chatarra y las grúas.', f.cx, f.cz, 260, { short: 'ANDEC', big: true });
      north.site('andec', f.cx, f.cz, 300, () => this.andec());
      lm.pos.andec = lm.pos.aceria = at(f, 12);
    }

    // ---------- El Pedregal ----------
    if (S.pedregal) {
      const p = S.pedregal;
      w.exclusions.push({ x: p.x, z: p.z, r: p.r });
      info('pedregal', 'El Pedregal', 'Barrio del Guasmo Sur sobre la Av. Raúl Clemente Huerta: casas de bloque de dos pisos, tiendas de barrio y su parquecito de piedras.', p.x, p.z, 160, { short: 'El Pedregal' });
      north.site('pedregal', p.x, p.z, 40, () => this.plaza('pedregal'));
      lm.pos.pedregal = lm.pos.elpedregal = [p.x + p.fx * (p.e + p.r * 0.5), p.z + p.fz * (p.e + p.r * 0.5)];
    }

    // ---------- Maternidad del Guasmo ----------
    if (F('maternidad')) {
      const f = fr.maternidad;
      const B = (this.maB = { u0: -f.L / 2 + 6, u1: f.L / 2 - 6, v0: -f.D / 2 + 4, v1: f.D / 2 - 9 });
      this.solidOnce('maternidad', f.rect(B.u0, B.u1, B.v0, B.v1));
      info('maternidad', 'Maternidad del Guasmo', 'El hospital Matilde Hidalgo de Procel: partos, neonatología y consulta para las madres del sur, con la emergencia abierta día y noche.', f.cx, f.cz, 80, { short: 'Maternidad' });
      north.site('maternidad', f.cx, f.cz, 90, () => this.maternidad());
      lm.pos.maternidad = lm.pos.maternidadguasmo = at(f, 6);
    }

    // ---------- Monasterio de Santa Clara ----------
    if (F('monasterio')) {
      // el lote es un trapecio y la caja que lo envuelve se sale por el frente: la capilla y el muro quedaban sobre la
      // avenida. Se retira el frente hasta que sus dos esquinas caen dentro del lote (queda un atrio verde adelante)
      {
        const f0 = fr.monasterio, out = (d) => [-1, 1].some((sd) => { const [x, z] = f0.F(sd * (f0.L / 2 - 0.5), f0.D / 2 - d - 0.5); return !pipFlat(x, z, S.monasterio); });
        let d = 0;
        while (d < f0.D * 0.5 && out(d)) d += 1;
        if (d) fr.monasterio = frame(f0.rect(-f0.L / 2, f0.L / 2, -f0.D / 2, f0.D / 2 - d), FR.monasterio);
      }
      const f = fr.monasterio;
      // los muros del claustro con un portón al frente; la capilla da a la avenida
      const L = f.L, D = f.D, gap = 6;
      for (const [u0, v0, u1, v1] of [[-L / 2, D / 2, -gap / 2, D / 2], [gap / 2, D / 2, L / 2, D / 2], [L / 2, D / 2, L / 2, -D / 2], [L / 2, -D / 2, -L / 2, -D / 2], [-L / 2, -D / 2, -L / 2, D / 2]]) {
        const [x0, z0] = f.F(u0, v0), [x1, z1] = f.F(u1, v1); w.addSeg(w.waterSegs, x0, z0, x1, z1);
      }
      this.solidOnce('monasterio', f.rect(-L / 2 + 3, -L / 2 + 17, -D / 2 + 3, D / 2 - 3));
      info('monasterio', 'Monasterio de Santa Clara', 'El monasterio de las clarisas en la Av. Raúl Clemente Huerta: capilla con campanario, muros altos y el claustro con su huerto adentro.', f.cx, f.cz, 70, { short: 'Monasterio' });
      north.site('monasterio', f.cx, f.cz, 80, () => this.monasterio());
      lm.pos.monasterio = lm.pos.santaclara = lm.pos.clarisas = at(f, 6);
    }

    // ---------- Planetario de la Armada ----------
    if (F('planetario')) {
      const f = fr.planetario;
      const r = Math.min(17, f.L * 0.12, f.D * 0.12);
      this.plB = { r, v: 0 };
      const ring = [];
      for (let k = 0; k < 12; k++) { const t = (k / 12) * TAU, [x, z] = f.F(Math.cos(t) * r, Math.sin(t) * r); ring.push(x, z); }
      this.solidOnce('planetario', ring);
      info('planetario', 'Planetario de la Armada', 'La cúpula del planetario en la Av. 25 de Julio: funciones del cielo nocturno para las escuelas, con la plaza del ancla y las banderas de la Armada.', f.cx, f.cz, 120, { short: 'Planetario', big: true });
      north.site('planetario', f.cx, f.cz, 130, () => this.planetario());
      lm.pos.planetario = at(f, 8);
    }

    // ---------- Base Naval Sur ----------
    if (F('basenaval')) {
      const f = fr.basenaval;
      this.bnB = this.navalLayout(f);
      for (const [k, r] of Object.entries(this.bnB.solid)) this.solidOnce('bn' + k, r);
      info('basenaval', 'Base Naval Sur', 'La base de la Armada junto al estero, en la Av. 25 de Julio: guardia en el portón, los edificios grises, el patio de formación y una lancha patrullera en el muelle.', f.cx, f.cz, 200, { short: 'Base Naval Sur', big: true });
      north.site('basenaval', f.cx, f.cz, 230, () => this.basenaval());
      lm.pos.basenaval = lm.pos.basenavalsur = lm.pos.armadasur = at(f, 10);
    }

    // ---------- Hospital General Guasmo Sur ----------
    if (F('hospital')) {
      const f = fr.hospital;
      const L = Math.min(170, f.L * 0.6), D = Math.min(46, f.D * 0.42);
      const B = (this.hoB = { u0: -L / 2, u1: L / 2, v0: -f.D / 2 + 12, v1: -f.D / 2 + 12 + D });
      this.solidOnce('hospital', f.rect(B.u0, B.u1, B.v0, B.v1));
      for (const s of [-1, 1]) this.solidOnce('hospw' + s, f.rect(s > 0 ? L / 2 : -L / 2 - 30, s > 0 ? L / 2 + 30 : -L / 2, B.v0, B.v0 + D * 0.7));
      info('hospitalguasmo', 'Hospital General Guasmo Sur', 'El gran hospital del Ministerio de Salud en el Guasmo: seis pisos, emergencia, consulta externa y helipuerto en la terraza. Súbete a una ambulancia con E y prende la sirena con L.', f.cx, f.cz, 200, { short: 'Hospital Guasmo Sur', big: true, kind: 'hosp' });
      north.site('hospital', f.cx, f.cz, 220, () => this.hospital());
      // dos ambulancias en la boca de la marquesina de emergencia, mirando a la calle (bajo el techo no se verían desde arriba)
      { const ue = B.u1 + 15, ve = B.v0 + D * 0.7 + 11.5; for (const du of [-3.5, 3.5]) ambSpot(...f.F(ue + du, ve), f.a - Math.PI / 2, 'Hospital Guasmo Sur'); }
      lm.pos.hospitalguasmo = lm.pos.hospitalguasmosur = lm.pos.hospitaldelguasmo = at(f, 6);
    }

    // ---------- La Cartonera ----------
    if (F('cartonera')) {
      const f = fr.cartonera;
      const B = (this.caB = { u0: -f.L / 2 + 14, u1: f.L / 2 - 50, v0: -f.D / 2 + 10, v1: f.D / 2 - 34 });
      this.solidOnce('cartonera', f.rect(B.u0, B.u1, B.v0, B.v1));
      if (F('cartonera2')) { const g = fr.cartonera2; this.solidOnce('cartonera2', g.rect(-g.L / 2 + 10, g.L / 2 - 10, -g.D / 2 + 8, g.D / 2 - 8)); }
      info('cartonera', 'La Cartonera', 'La Industria Cartonera Ecuatoriana en el Guasmo Sur: la nave de las corrugadoras, las bobinas de papel, las pacas de cartón y los camiones de reparto.', f.cx, f.cz, 200, { short: 'La Cartonera', big: true });
      north.site('cartonera', f.cx, f.cz, 240, () => this.cartonera());
      lm.pos.cartonera = lm.pos.lacartonera = at(f, 8);
    }

    // ---------- La Plazita ----------
    if (S.plazita) {
      const p = S.plazita;
      w.exclusions.push({ x: p.x, z: p.z, r: p.r });
      info('plazita', 'La Plazita', 'La placita del Guasmo Sur junto a la parada del Expreso de la Metrovía: kioscos, bancas, palmeras y la gente esperando el bus.', p.x, p.z, 60, { short: 'La Plazita' });
      north.site('plazita', p.x, p.z, 40, () => this.plaza('plazita'));
      lm.pos.plazita = lm.pos.laplazita = [p.x + p.fx * (p.e + p.r * 0.5), p.z + p.fz * (p.e + p.r * 0.5)];
    }

    // ---------- Mercado La Playita ----------
    if (F('mercado')) {
      const f = fr.mercado;
      const B = (this.meB = { u0: -f.L / 2 + 3, u1: f.L / 2 - 3, v0: -f.D / 2 + 3, v1: f.D / 2 - 5 });
      // paredes bajas con portones: se puede entrar caminando
      const doors = (u0, v0, u1, v1, cuts) => {
        const L = Math.hypot(u1 - u0, v1 - v0); let t = 0;
        for (const [c0, c1] of [...cuts.map((c) => [(c - 3) / L, (c + 3) / L]), [1, 1]]) { if (c0 > t) { const [x0, z0] = f.F(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t), [x1, z1] = f.F(u0 + (u1 - u0) * c0, v0 + (v1 - v0) * c0); w.addSeg(w.waterSegs, x0, z0, x1, z1); } t = c1; }
      };
      const Lm = B.u1 - B.u0, Dm = B.v1 - B.v0;
      doors(B.u0, B.v1, B.u1, B.v1, [Lm * 0.3, Lm * 0.7]); doors(B.u1, B.v1, B.u1, B.v0, [Dm * 0.5]);
      doors(B.u1, B.v0, B.u0, B.v0, [Lm * 0.5]); doors(B.u0, B.v0, B.u0, B.v1, [Dm * 0.5]);
      info('mercadoplayita', 'Mercado La Playita', 'El mercado municipal del Guasmo Sur, a una cuadra del balneario: mariscos, frutas, legumbres y comedores bajo un techo de lámina.', f.cx, f.cz, 60, { short: 'Mercado La Playita' });
      north.site('mercado', f.cx, f.cz, 70, () => this.mercado());
      lm.pos.mercadoplayita = lm.pos.mercadolaplayita = lm.pos.mercadoguasmosur = at(f, 6);
    }

    // ---------- Balneario La Playita ----------
    if (S.playita && S.playita.length > 5) {
      const [x, z] = this.cen(S.playita);
      info('playita', 'La Playita del Guasmo', 'El balneario del Guasmo Sur a orillas del río: arena, palmeras, cabañas de paja y familias que bajan los domingos.', x, z, 120, { short: 'La Playita', big: true });
      north.site('playita', x, z, 130, () => this.playita());
      // el ingreso: el punto del contorno más lejos del agua
      let best = null;
      for (let i = 0; i < S.playita.length; i += 2) { const px = S.playita[i], pz = S.playita[i + 1]; const d = Math.hypot(px - x, pz - z); if (!w.inWater(px + (px - x) * 0.3, pz + (pz - z) * 0.3) && (!best || d > best.d)) best = { px, pz, d }; }
      lm.pos.playita = lm.pos.laplayita = best ? [x + (best.px - x) * 1.2, z + (best.pz - z) * 1.2] : [x, z];
    }

    // ---------- el puerto ----------
    this.portParts(lm, info);

    // el Guasmo Sur para ?en=
    const o = w.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
    Object.assign(lm.pos, {
      guasmosur: ll(-2.2700, -79.8850), guasmoeste: ll(-2.2745, -79.8930), guasmooeste: ll(-2.2650, -79.8990),
      unionbananeros: ll(-2.2715, -79.8760), causaproletaria: ll(-2.2770, -79.8790), trinitaria: ll(-2.2450, -79.9200),
    });
  }

  cen(p) { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [(x * 2) / p.length, (z * 2) / p.length]; }
  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  pack(g, b, bw, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  sign(g, text, w, ht, opts, f, u, v, y, off = 0.12) { const [x, z] = f.F(u, v); g.add(this.h.put(this.h.sign(text, w, ht, opts), x + f.nx * off, y, z + f.nz * off, f.nx, f.nz)); }
  // nave a dos aguas con la cumbrera a lo largo de u
  hall(b, f, u0, u1, v0, v1, H, wall, roof, rise = 4) {
    const L = u1 - u0, D = v1 - v0, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
    f.box(b, uc, vc, 0, L, H, D, wall);
    const [x, z] = f.F(uc, vc);
    b.addGeometry(GABLE, M(x, H, z, L + 0.8, rise, D + 1.2, -f.a), roof);
  }

  // ---------- ANDEC ----------
  andecLayout(f) {
    const L = f.L, D = f.D;
    // la acería (horno) atrás, la laminación a lo largo, oficinas al frente junto al portón
    const melt = { u0: -L / 2 + 30, u1: -L / 2 + 30 + Math.min(170, L * 0.3), v0: -D / 2 + 40, v1: -D / 2 + 40 + Math.min(46, D * 0.12) };
    const mill = { u0: -L / 2 + 30, u1: L / 2 - 40, v0: melt.v1 + 30, v1: melt.v1 + 30 + Math.min(34, D * 0.09) };
    const store = { u0: L / 2 - 40 - Math.min(140, L * 0.25), u1: L / 2 - 40, v0: mill.v1 + 26, v1: mill.v1 + 26 + 30 };
    const office = { u0: -24, u1: 24, v0: D / 2 - 34, v1: D / 2 - 18 };
    const solid = {};
    for (const [k, B] of Object.entries({ melt, mill, store, office })) if (B.v1 < D / 2 - 6 && B.u1 > B.u0) solid[k] = f.rect(B.u0, B.u1, B.v0, B.v1);
    return { melt, mill, store, office, solid };
  }
  andec() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.andec, K = this.anB, R = rng(31);
    const BLUE = '#4f6f8f', GREY = '#9aa3a8', RUST = ['#7a3e22', '#8c5a3c', '#5e4a3e', '#6f6f6a', '#9a5a2e'];
    // piso de concreto y tierra
    addFlatPolygon(b, this.S.andec, 0.04, '#a9a59b');
    const { melt, mill, store, office } = K;
    if (melt.v1 < f.D / 2) {
      // nave del horno eléctrico: alta, con la cumbrera de ventilación
      this.hall(b, f, melt.u0, melt.u1, melt.v0, melt.v1, 26, BLUE, '#8796a3', 6);
      f.box(b, (melt.u0 + melt.u1) / 2, (melt.v0 + melt.v1) / 2, 32, melt.u1 - melt.u0 - 20, 2.2, 6, '#6b7a86');
      for (let k = 0; k < 2; k++) { const [x, z] = f.F(melt.u0 + 30 + k * 26, melt.v0 - 8); chimney(b, x, z, 62 - k * 8, 2.4); }
      // ductos del filtro de humos
      const [dx, dz] = f.F(melt.u1 + 14, (melt.v0 + melt.v1) / 2);
      f.box(b, melt.u1 + 14, (melt.v0 + melt.v1) / 2, 0, 18, 16, 22, '#7d868c');
      b.addGeometry(PRIM.cyl12, M(dx, 22, dz, 3, 12, 3), '#b9bec2');
      // resplandor del horno por los portones
      for (const k of [0.3, 0.6]) { const [x, z] = f.F(melt.u0 + (melt.u1 - melt.u0) * k, melt.v1 + 0.3); gl.addGeometry(PRIM.box, M(x, 4, z, 8, 7, 0.3, -f.a), '#ffb04a'); }
    }
    if (mill.v1 < f.D / 2) {
      // tren de laminación: nave larga y baja, con la cama de enfriamiento afuera
      this.hall(b, f, mill.u0, mill.u1, mill.v0, mill.v1, 15, GREY, '#b3bdc2', 3);
      for (let u = mill.u0 + 10; u < mill.u1 - 10; u += 16) f.box(b, u, mill.v0 - 0.5, 0, 0.8, 15, 1, '#6b767d');
    }
    if (store.v1 < f.D / 2 - 6) {
      this.hall(b, f, store.u0, store.u1, store.v0, store.v1, 12, '#d9d6cc', '#8796a3', 3);
      // atados de varilla corrugada esperando el camión
      for (let u = store.u0 + 4; u < store.u1 - 4; u += 7) for (let k = 0; k < 2; k++) f.box(b, u, store.v1 + 6 + k * 3.5, 0, 6.2, 0.9 + R() * 0.6, 2.4, '#7a4a32');
      for (let k = 0; k < 2; k++) { const [x, z] = f.F(store.u0 + 20 + k * 40, store.v1 + 16); truck(b, x, z, f.a, '#2f6db5'); }
    }
    // patio de chatarra con montañas de fierro y una grúa puente
    const su0 = mill.u0, su1 = melt.u0 + (melt.u1 - melt.u0) * 0.6, sv0 = -f.D / 2 + 10, sv1 = melt.v0 - 14;
    if (sv1 > sv0 + 8) {
      for (let k = 0; k < 9; k++) {
        const u = su0 + 10 + R() * (su1 - su0 - 20), v = sv0 + 4 + R() * (sv1 - sv0 - 8), [x, z] = f.F(u, v);
        b.addGeometry(PRIM.ico, M(x, 1.5, z, 14 + R() * 10, 6 + R() * 5, 12 + R() * 8, R() * 3), RUST[k % RUST.length]);
      }
      const uc = (su0 + su1) / 2, vc = (sv0 + sv1) / 2;
      for (const s of [-1, 1]) { f.box(b, uc + s * 30, sv0 + 1, 0, 1.2, 16, 1.2, '#e0a526'); f.box(b, uc + s * 30, sv1 - 1, 0, 1.2, 16, 1.2, '#e0a526'); f.box(b, uc + s * 30, vc, 15, 1.4, 1.4, sv1 - sv0, '#e0a526'); }
      f.box(b, uc, vc, 15, 60, 1.6, 2.2, '#e0a526');
    }
    // oficinas al frente, con el letrero y las banderas
    if (office.v1 < f.D / 2) {
      this.block(bw, f, office.u0, office.u1, office.v0, office.v1, 0, 11, '#e9e6de', '#cfd3d6');
      this.sign(g, 'ANDEC', 18, 3, { bg: '#24456b', fg: '#ffffff', sub: 'ACERÍA DEL ECUADOR' }, f, 0, office.v1 + 0.3, 8.5);
      for (const k of [-1, 0, 1]) { const [x, z] = f.F(office.u1 + 8 + k * 4, f.D / 2 - 6); flag(b, x, z, 10, f.nx, f.nz, k ? 'ec' : 'gye'); }
      for (let k = 0; k < 6; k++) { const [x, z] = f.F(-f.L / 2 + 40 + k * 7, f.D / 2 - 12); parkedCar(b, x, z, f.a + Math.PI / 2, CARS[k % CARS.length]); }
    }
    // muro perimetral con portón al frente
    this.fence(b, f, this.S.andec, 3.2, '#cfc9bb', 14);
    return this.pack(g, b, bw, gl);
  }
  // muro sobre un contorno con un portón del ancho dado donde el muro cruza la fachada (v = D/2)
  fence(b, f, ring, H, col, gate = 10) {
    const n = ring.length / 2;
    const [gx, gz] = f.F(0, f.D / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, a = Math.atan2(uz, ux);
      // el portón: el tramo del lado más cercano al centro de la fachada
      const t = Math.max(0, Math.min(L, (gx - ax) * ux + (gz - az) * uz));
      const near = Math.hypot(ax + ux * t - gx, az + uz * t - gz) < 25;
      const cuts = near ? [[t - gate / 2, t + gate / 2]] : [];
      let s = 0;
      for (const [c0, c1] of [...cuts, [L, L]]) {
        if (c0 > s + 0.3) { const m = (s + Math.min(c0, L)) / 2, l = Math.min(c0, L) - s; obx(b, ax + ux * m, 0, az + uz * m, l, H, 0.3, a, col); }
        s = Math.max(s, c1);
      }
    }
  }

  // ---------- plazas sin contorno: El Pedregal y La Plazita ----------
  plaza(key) {
    const p = this.S[key], g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = rng(key.length * 97);
    const a = Math.atan2(p.fz, p.fx) - Math.PI / 2; // u a lo largo de la calle
    const tx = Math.cos(a), tz = Math.sin(a);
    const P = (u, v) => [p.x + tx * u + p.fx * v, p.z + tz * u + p.fz * v];
    const r = p.r;
    // piso de baldosa y bordillo
    b.addGeometry(PRIM.cyl16, M(p.x, 0.06, p.z, r * 2, 0.12, r * 2), key === 'pedregal' ? '#b9b2a3' : '#d4c9b4');
    b.addGeometry(PRIM.cyl16, M(p.x, 0.04, p.z, r * 2 + 0.8, 0.08, r * 2 + 0.8), '#8d8a83');
    if (key === 'pedregal') {
      // montoncitos de piedras de río y una placa de piedra con el nombre
      for (let k = 0; k < 10; k++) { const t = R() * TAU, d = r * (0.35 + R() * 0.5), [x, z] = P(Math.cos(t) * d, Math.sin(t) * d); b.addGeometry(PRIM.ico, M(x, 0.3, z, 1 + R() * 1.6, 0.6 + R() * 0.8, 1 + R() * 1.4, R() * 3), ['#8f8a80', '#a39d92', '#7c776f', '#b4aea2'][k % 4]); }
      const [mx, mz] = P(0, r * 0.55);
      obx(b, mx, 0, mz, 6, 2.6, 1.2, a, '#8a857b');
      g.add(this.h.put(this.h.sign('EL PEDREGAL', 5.2, 1.3, { bg: '#5a5248', fg: '#f4efe3', sub: 'GUASMO SUR' }), mx + p.fx * 0.65, 1.5, mz + p.fz * 0.65, p.fx, p.fz));
      for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU + 0.4, [x, z] = P(Math.cos(t) * r * 0.8, Math.sin(t) * r * 0.8); tree(b, x, z, 0.9 + R() * 0.3, '#4f8a3f'); }
      for (let k = 0; k < 3; k++) { const t = (k / 3) * TAU + 1.2, [x, z] = P(Math.cos(t) * r * 0.45, Math.sin(t) * r * 0.45); bench(b, x, z, t + Math.PI / 2); }
    } else {
      // kiosco octogonal en el medio, kioscos de venta, palmeras y bancas
      b.addGeometry(PRIM.cyl8, M(p.x, 0.3, p.z, 7, 0.6, 7), '#cfc9bb');
      for (let k = 0; k < 8; k++) { const t = (k / 8) * TAU, x = p.x + Math.cos(t) * 3.1, z = p.z + Math.sin(t) * 3.1; b.addGeometry(PRIM.cyl6, M(x, 2, z, 0.25, 3.4, 0.25), '#f4f4f0'); }
      b.addGeometry(PRIM.cone8, M(p.x, 4.6, p.z, 8, 2.2, 8), '#c8552f');
      for (let k = 0; k < 6; k++) { const t = (k / 6) * TAU + 0.3, [x, z] = P(Math.cos(t) * r * 0.78, Math.sin(t) * r * 0.78); palm(b, x, z, 0.8); }
      for (let k = 0; k < 6; k++) { const t = (k / 6) * TAU, [x, z] = P(Math.cos(t) * r * 0.5, Math.sin(t) * r * 0.5); bench(b, x, z, t + Math.PI / 2); lamp(b, gl, P(Math.cos(t + 0.5) * r * 0.62, Math.sin(t + 0.5) * r * 0.62)[0], P(Math.cos(t + 0.5) * r * 0.62, Math.sin(t + 0.5) * r * 0.62)[1]); }
      const KC = ['#d1495b', '#00798c', '#edae49', '#30638e'];
      for (let k = 0; k < 3; k++) {
        const [x, z] = P(-r * 0.45 + k * r * 0.45, r * 0.75);
        obx(b, x, 0, z, 2.4, 2.2, 1.8, a, '#f4f1de');
        obx(b, x, 2.2, z, 3, 0.15, 2.6, a, KC[k]);
      }
      const [sx, sz] = P(0, r + 0.4);
      for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(sx + tx * s * 2.4, 1.5, sz + tz * s * 2.4, 0.16, 3, 0.16), '#3a3f44');
      g.add(this.h.put(this.h.sign('LA PLAZITA', 4.6, 1.1, { bg: '#1f6f8b', fg: '#ffffff', sub: 'GUASMO SUR' }), sx, 2.6, sz, p.fx, p.fz));
      // gente
      for (let k = 0; k < 6; k++) { const t = R() * TAU, d = r * (0.3 + R() * 0.5), [x, z] = P(Math.cos(t) * d, Math.sin(t) * d); figure(b, x, 0, z, R() * TAU, 0.95, ['#d0342c', '#2f6db5', '#f2c230', '#3bb273', '#f4f4f0'][k % 5], '#a8774f'); }
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- Maternidad del Guasmo ----------
  maternidad() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.maternidad, B = this.maB;
    addFlatPolygon(b, this.S.maternidad, 0.05, '#c9c4b8');
    // cuatro pisos, el último retirado, con franjas rosadas
    this.block(bw, f, B.u0, B.u1, B.v0, B.v1, 0, 13.5, '#f1ece6', '#d6d2ca');
    this.block(bw, f, B.u0 + 6, B.u1 - 6, B.v0 + 3, B.v1 - 3, 13.5, 17, '#f1ece6', '#cfd3d6');
    for (const y of [3.6, 7.2, 10.8]) f.box(b, 0, B.v1 + 0.05, y, B.u1 - B.u0 + 0.2, 0.45, 0.2, '#d98ba0');
    // la emergencia: marquesina con su letrero
    const ue = B.u1 - 14;
    f.box(b, ue, B.v1 + 4, 3.4, 12, 0.4, 8, '#e9e6de');
    for (const s of [-1, 1]) f.box(b, ue + s * 5.5, B.v1 + 7.5, 0, 0.4, 3.4, 0.4, '#bfc4c8');
    this.sign(g, 'EMERGENCIA', 7, 1.0, { bg: '#c0392b', fg: '#ffffff' }, f, ue, B.v1 + 8.05, 4.1);
    this.sign(g, 'MATERNIDAD DEL GUASMO', Math.min(22, (B.u1 - B.u0) * 0.5), 2.0, { bg: '#ffffff', fg: '#a03a5a', sub: 'MATILDE HIDALGO DE PROCEL' }, f, -6, B.v1 + 0.3, 15.5);
    const [ax, az] = f.F(ue - 2, B.v1 + 5);
    obx(b, ax, 0.3, az, 5.6, 2.2, 2.1, f.a + Math.PI / 2, '#f4f4f0');
    obx(b, ax, 1.4, az, 2.6, 0.35, 2.14, f.a + Math.PI / 2, '#d0342c');
    gl.addGeometry(PRIM.box, M(ax, 2.6, az, 0.6, 0.2, 1.0, -f.a), '#ff5a4a');
    // gente esperando en la entrada principal, bancas y palmeras
    const R = rng(5);
    for (let k = 0; k < 7; k++) { const [x, z] = f.F(-12 + R() * 14, B.v1 + 2 + R() * 4); figure(b, x, 0, z, R() * TAU, 0.95, ['#e8a6c0', '#2f6db5', '#f4f4f0', '#d0342c', '#3bb273'][k % 5], '#a8774f'); }
    for (let u = B.u0 + 4; u < B.u1 - 18; u += 12) { const [x, z] = f.F(u, f.D / 2 - 2); palm(b, x, z, 0.85); }
    this.fence(b, f, this.S.maternidad, 1.6, '#e9e2cf', 8);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Monasterio de Santa Clara ----------
  monasterio() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.monasterio, R = rng(9);
    const L = f.L, D = f.D, WALL = '#efe6d2', TILE = '#a5532f';
    addFlatPolygon(b, this.S.monasterio, 0.05, '#7d9a5a');
    // muros altos con el portón al frente
    for (const [u, v, l, w] of [[-L / 4 - 1.5, D / 2, L / 2 - 3, 0.5], [L / 4 + 1.5, D / 2, L / 2 - 3, 0.5], [L / 2, 0, 0.5, D], [0, -D / 2, L, 0.5], [-L / 2, 0, 0.5, D]]) f.box(b, u, v, 0, l, 5, w, WALL);
    f.box(b, 0, D / 2, 5, 7.5, 1.6, 0.8, WALL);
    b.addGeometry(GABLE, M(...(() => { const [x, z] = f.F(0, D / 2); return [x, 6.6, z]; })(), 8, 1.2, 1.2, -f.a), TILE);
    // la capilla a un lado del portón, con su nave y el campanario
    const cu0 = -L / 2 + 3, cu1 = -L / 2 + 17, cv0 = -D / 2 + 3, cv1 = D / 2 - 3;
    f.box(bw, (cu0 + cu1) / 2, (cv0 + cv1) / 2, 0, cu1 - cu0, 10, cv1 - cv0, WALL);
    const [nx, nz] = f.F((cu0 + cu1) / 2, (cv0 + cv1) / 2);
    b.addGeometry(GABLE, M(nx, 10, nz, cu1 - cu0 + 1, 4.5, cv1 - cv0 + 1, -f.a - Math.PI / 2), TILE);
    const tu = cu1 - 2.5, tv = cv1 - 2.5;
    f.box(b, tu, tv, 0, 5, 22, 5, WALL);
    f.box(b, tu, tv, 17, 5.4, 0.5, 5.4, '#d8ccb2');
    for (const [du, dv] of [[2.55, 0], [-2.55, 0], [0, 2.55], [0, -2.55]]) f.box(b, tu + du, tv + dv, 18, du ? 0.12 : 2.2, 2.8, dv ? 0.12 : 2.2, '#3a2f28'); // ventanas del campanario
    const [tx, tz] = f.F(tu, tv);
    b.addGeometry(PRIM.cone4, M(tx, 25, tz, 7, 6, 7, -f.a + Math.PI / 4), TILE);
    b.addGeometry(PRIM.box, M(tx, 29.2, tz, 0.25, 2.2, 0.25), '#d9dcdf');
    b.addGeometry(PRIM.box, M(tx, 29.6, tz, 1.2, 0.22, 0.25, -f.a), '#d9dcdf');
    // rosetón y puerta de la capilla hacia la calle
    f.box(b, (cu0 + cu1) / 2, cv1 + 0.05, 6.5, 2.6, 2.6, 0.1, '#5a7fa8');
    f.box(b, (cu0 + cu1) / 2, cv1 + 0.05, 0, 2.4, 3.6, 0.12, '#5a3b26');
    gl.addGeometry(PRIM.box, M(...(() => { const [x, z] = f.F((cu0 + cu1) / 2, cv1 + 0.12); return [x, 7.8, z]; })(), 1.8, 1.8, 0.05, -f.a), '#ffd98a');
    // el claustro: galería de arcos alrededor del patio y el huerto con su pozo
    const ku0 = cu1 + 4, ku1 = L / 2 - 4, kv0 = -D / 2 + 4, kv1 = D / 2 - 8;
    if (ku1 - ku0 > 14) {
      for (const [a0, b0, a1, b1] of [[ku0, kv0, ku1, kv0], [ku0, kv1, ku1, kv1], [ku0, kv0, ku0, kv1], [ku1, kv0, ku1, kv1]]) {
        const l = Math.hypot(a1 - a0, b1 - b0), along = a1 !== a0;
        f.box(b, (a0 + a1) / 2, (b0 + b1) / 2, 0, along ? l + 8 : 8, 7, along ? 8 : l, WALL);
        const [x, z] = f.F((a0 + a1) / 2, (b0 + b1) / 2);
        b.addGeometry(GABLE, M(x, 7, z, along ? l + 8.6 : 8.6, 2.4, along ? 8.6 : l, -f.a - (along ? 0 : Math.PI / 2)), TILE);
      }
      const iu0 = ku0 + 4, iu1 = ku1 - 4, iv0 = kv0 + 4, iv1 = kv1 - 4;
      for (let u = iu0 + 2; u < iu1 - 1; u += 3.2) for (const v of [iv0, iv1]) f.box(b, u, v - Math.sign(v - (iv0 + iv1) / 2) * 0.1, 0, 0.5, 3, 0.5, '#d8ccb2');
      const uc = (iu0 + iu1) / 2, vc = (iv0 + iv1) / 2;
      const [px, pz] = f.F(uc, vc);
      b.addGeometry(PRIM.cyl12, M(px, 0.5, pz, 2.4, 1, 2.4), '#bfb39b');
      for (let k = 0; k < 4; k++) { const [x, z] = f.F(uc + (k % 2 ? 1 : -1) * (iu1 - iu0) * 0.28, vc + (k < 2 ? 1 : -1) * (iv1 - iv0) * 0.25); tree(b, x, z, 0.7 + R() * 0.2, '#5c8f3f'); }
    }
    this.sign(g, 'MONASTERIO SANTA CLARA', 9, 1.1, { bg: '#5a3b26', fg: '#f4efe3' }, f, 0, D / 2 + 0.45, 7.6);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Planetario de la Armada ----------
  planetario() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.planetario, r = this.plB.r, R = rng(13);
    const [cx, cz] = f.F(0, 0);
    // plaza de baldosa con jardines
    b.addGeometry(PRIM.cyl16, M(cx, 0.05, cz, r * 4.4, 0.1, r * 4.4), '#d7d2c6');
    b.addGeometry(PRIM.cyl16, M(cx, 0.06, cz, r * 3.0, 0.1, r * 3.0), '#7d9a5a');
    f.box(b, 0, f.D / 4 + r * 0.6, 0.02, 8, 0.12, f.D / 2 - r * 1.2, '#d7d2c6'); // camino desde la avenida
    // el tambor y la cúpula blanca, con el anillo de ventanas
    b.addGeometry(PRIM.cyl16, M(cx, 4.5, cz, r * 2, 9, r * 2), '#e9e6de');
    b.addGeometry(PRIM.cyl16, M(cx, 7.2, cz, r * 2 + 0.2, 1.2, r * 2 + 0.2), '#1f3f7a');
    b.addGeometry(PRIM.hemi, M(cx, 9, cz, r * 2, r * 1.9, r * 2), '#f4f4f2');
    b.addGeometry(PRIM.cyl8, M(cx, 9 + r * 0.95, cz, 1.4, 1.2, 1.4), '#cfd3d6');
    // pabellón de ingreso con su alero
    const pv = r + 3;
    f.box(bw, 0, pv, 0, 18, 5.5, 8, '#e9e6de');
    f.box(b, 0, pv + 3, 5.5, 22, 0.5, 6, '#1f3f7a');
    this.sign(g, 'PLANETARIO DE LA ARMADA', 14, 1.5, { bg: '#1f3f7a', fg: '#ffffff', sub: 'ARMADA DEL ECUADOR' }, f, 0, pv + 6.05, 4.5);
    gl.addGeometry(PRIM.box, M(...(() => { const [x, z] = f.F(0, pv + 4.05); return [x, 1.6, z]; })(), 6, 2.6, 0.1, -f.a), '#bfe3ff');
    // el ancla y las banderas en la plaza, palmeras alrededor
    const [ax, az] = f.F(0, r * 1.95);
    b.addGeometry(PRIM.box, M(ax, 0.4, az, 3, 0.8, 3, -f.a), '#bfb8a6');
    obx(b, ax, 0.8, az, 0.4, 4.2, 0.4, f.a, '#2b2f33');
    obx(b, ax, 4.2, az, 2.2, 0.35, 0.35, f.a, '#2b2f33');
    obx(b, ax, 0.9, az, 3.6, 0.4, 0.4, f.a, '#2b2f33');
    for (const [k, kind] of [[-1, 'ec'], [0, 'navy'], [1, 'gye']]) { const [x, z] = f.F(k * 6, r * 1.95 + 5); flag(b, x, z, 11, f.nx, f.nz, kind); }
    for (let k = 0; k < 14; k++) { const t = (k / 14) * TAU, [x, z] = f.F(Math.cos(t) * r * 1.9, Math.sin(t) * r * 1.9); if (Math.abs(Math.cos(t)) < 0.25 && Math.sin(t) > 0) continue; palm(b, x, z, 0.9 + R() * 0.2); }
    for (let k = 0; k < 5; k++) { const [x, z] = f.F(-8 + k * 4, pv + 8); figure(b, x, 0, z, f.a + Math.PI / 2, 0.8, ['#f4f4f0', '#1f3f7a', '#f2c230'][k % 3], '#a8774f'); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Base Naval Sur ----------
  navalLayout(f) {
    const L = f.L, D = f.D;
    const blocks = [
      { u0: -L / 2 + 30, u1: -L / 2 + 100, v0: D / 2 - 70, v1: D / 2 - 50, H: 12 },
      { u0: L / 2 - 100, u1: L / 2 - 30, v0: D / 2 - 70, v1: D / 2 - 50, H: 12 },
      { u0: -L / 2 + 30, u1: -L / 2 + 90, v0: -D / 2 + 40, v1: -D / 2 + 58, H: 9 },
      { u0: L / 2 - 90, u1: L / 2 - 30, v0: -D / 2 + 40, v1: -D / 2 + 58, H: 9 },
      { u0: -20, u1: 20, v0: -10, v1: 10, H: 15 },
    ].filter((B) => B.u1 - B.u0 > 10 && B.v0 > -D / 2 && B.v1 < D / 2);
    const solid = {};
    blocks.forEach((B, i) => { solid[i] = f.rect(B.u0, B.u1, B.v0, B.v1); });
    return { blocks, solid };
  }
  basenaval() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.basenaval, R = rng(21);
    const GREY = '#c9cdd0', NAVY = '#1f3f7a';
    addFlatPolygon(b, this.S.basenaval, 0.04, '#8fae6a');
    for (const [i, B] of this.bnB.blocks.entries()) {
      this.block(bw, f, B.u0, B.u1, B.v0, B.v1, 0, B.H, i === 4 ? '#eef0f0' : GREY, '#9aa3a8');
      f.box(b, (B.u0 + B.u1) / 2, B.v1 + 0.05, B.H - 1.4, B.u1 - B.u0 + 0.2, 0.6, 0.2, NAVY);
    }
    // el comando con su letrero; patio de formación con las banderas
    this.sign(g, 'BASE NAVAL SUR', 12, 1.6, { bg: NAVY, fg: '#ffffff', sub: 'ARMADA DEL ECUADOR' }, f, 0, 10.3, 12.5);
    f.box(b, 0, 30, 0.03, 60, 0.08, 26, '#b9b4a8');
    for (const [k, kind] of [[-1, 'ec'], [0, 'navy'], [1, 'ec']]) { const [x, z] = f.F(k * 8, 45); flag(b, x, z, 14, f.nx, f.nz, kind); }
    // marineros en formación
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) { const [x, z] = f.F(-14 + c * 4, 24 + r * 3); figure(b, x, 0, z, f.a + Math.PI / 2, 0.95, '#f4f6f8', '#a8774f'); }
    // el portón con la garita, la barrera y el muro
    const D = f.D;
    f.box(bw, 10, D / 2 - 4, 0, 5, 3.2, 4, GREY);
    f.box(b, 10, D / 2 - 4, 3.2, 6, 0.3, 5, NAVY);
    f.box(b, -2, D / 2 - 1, 1, 9, 0.18, 0.18, '#d0342c');
    f.box(b, 3, D / 2 - 1, 0, 0.3, 1.1, 0.3, '#2b2f33');
    for (let k = 0; k < 2; k++) { const [x, z] = f.F(-6 + k * 12, D / 2 + 1); figure(b, x, 0, z, f.a + Math.PI / 2, 1, '#2f4a3a', '#a8774f'); }
    this.fence(b, f, this.S.basenaval, 3, '#e9e6de', 12);
    // el muelle sobre el estero con una patrullera gris
    const q = (this.S.quay && this.S.quay.basenaval) || [];
    const best = q.slice().sort((a, b2) => Math.hypot(b2[2] - b2[0], b2[3] - b2[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))[0];
    if (best) {
      const [ax, az, bx, bz, nx, nz] = best, L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const a = Math.atan2(tz, tx);
      obx(b, mx + nx * 6, 0, mz + nz * 6, Math.min(80, L - 10), 1.2, 12, a, '#b9b4a8');
      const sx = mx + nx * 18, sz = mz + nz * 18;
      obx(b, sx, -1.5, sz, 48, 4.5, 8.5, a, '#7b858c');
      obx(b, sx - tx * 4, 3, sz - tz * 4, 16, 5, 6.5, a, '#8d969c');
      obx(b, sx - tx * 6, 8, sz - tz * 6, 3, 6, 3, a, '#8d969c');
      for (let k = 0; k < 3; k++) obx(b, sx + tx * (25 + k * 1.8), -1.5, sz + tz * (25 + k * 1.8), 2, 4.5, 8.5 * (0.75 - k * 0.22), a, '#7b858c');
      obx(b, sx + tx * 14, 3, sz + tz * 14, 1.5, 1.4, 1.5, a, '#5a6268');
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital General Guasmo Sur ----------
  hospital() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.hospital, B = this.hoB, R = rng(17);
    const L = B.u1 - B.u0, Dd = B.v1 - B.v0, WH = '#f2f1ec', BLUE = '#2f6db5';
    addFlatPolygon(b, this.S.hospital, 0.04, '#bdb8ad');
    // bloque principal de seis pisos con franjas azules y las alas de tres pisos
    this.block(bw, f, B.u0, B.u1, B.v0, B.v1, 0, 22, WH, '#d6d9db');
    for (let y = 3.6; y < 22; y += 3.6) f.box(b, 0, B.v1 + 0.05, y, L + 0.2, 0.4, 0.2, BLUE);
    for (const s of [-1, 1]) {
      const u0 = s > 0 ? B.u1 : B.u0 - 30, u1 = s > 0 ? B.u1 + 30 : B.u0;
      this.block(bw, f, u0, u1, B.v0, B.v0 + Dd * 0.7, 0, 11, WH, '#d6d9db');
    }
    // el helipuerto en la terraza
    const [hx, hz] = f.F(-L * 0.25, (B.v0 + B.v1) / 2);
    b.addGeometry(PRIM.cyl16, M(hx, 22.3, hz, 22, 0.5, 22), '#5e6670');
    b.addGeometry(PRIM.cyl16, M(hx, 22.58, hz, 20, 0.06, 20), '#7d868c');
    for (const s of [-1, 1]) obx(b, hx + f.tx * s * 3, 22.6, hz + f.tz * s * 3, 0.9, 0.05, 7, f.a, '#f4f4f0');
    obx(b, hx, 22.6, hz, 6, 0.05, 0.9, f.a, '#f4f4f0');
    // la caja de las escaleras y equipos en la terraza
    f.box(b, L * 0.25, (B.v0 + B.v1) / 2, 22, 10, 4, 8, '#cfd3d6');
    // la entrada principal con su marquesina, y la emergencia a un lado
    f.box(b, 0, B.v1 + 5, 4.2, 24, 0.5, 10, '#e9e6de');
    for (const s of [-1, 1]) f.box(b, s * 11, B.v1 + 9.5, 0, 0.5, 4.2, 0.5, '#bfc4c8');
    gl.addGeometry(PRIM.box, M(...(() => { const [x, z] = f.F(0, B.v1 + 0.1); return [x, 1.6, z]; })(), 10, 3, 0.05, -f.a), '#bfe3ff');
    this.sign(g, 'HOSPITAL GENERAL GUASMO SUR', Math.min(34, L * 0.4), 2.4, { bg: '#ffffff', fg: BLUE, sub: 'MINISTERIO DE SALUD PÚBLICA' }, f, 0, B.v1 + 0.3, 19);
    const ue = B.u1 + 15;
    f.box(b, ue, B.v0 + Dd * 0.7 + 5, 3.4, 14, 0.4, 10, '#e9e6de');
    this.sign(g, 'EMERGENCIA', 8, 1.1, { bg: '#c0392b', fg: '#ffffff' }, f, ue, B.v0 + Dd * 0.7 + 10.05, 4.2);
    // las ambulancias de la emergencia son de verdad (ambulance.js), se registran en el constructor
    // el parqueo al frente, con carros, y palmeras en el parterre
    const pv0 = B.v1 + 16, pv1 = f.D / 2 - 6;
    if (pv1 - pv0 > 10) {
      f.box(b, 0, (pv0 + pv1) / 2, 0.02, f.L * 0.8, 0.06, pv1 - pv0, '#5a5e62');
      for (let u = -f.L * 0.38; u < f.L * 0.38; u += 3) {
        f.box(b, u, (pv0 + pv1) / 2, 0.06, 0.12, 0.02, 5, '#e9e6de');
        if (R() < 0.6) { const [x, z] = f.F(u + 1.5, pv0 + 3); parkedCar(b, x, z, f.a + Math.PI / 2, CARS[Math.floor(R() * CARS.length)]); }
        if (pv1 - pv0 > 18 && R() < 0.5) { const [x, z] = f.F(u + 1.5, pv1 - 3); parkedCar(b, x, z, f.a - Math.PI / 2, CARS[Math.floor(R() * CARS.length)]); }
      }
    }
    for (let u = -L / 2; u <= L / 2; u += 14) { const [x, z] = f.F(u, B.v1 + 13); palm(b, x, z, 0.9); }
    for (let k = 0; k < 10; k++) { const [x, z] = f.F(-10 + R() * 20, B.v1 + 2 + R() * 6); figure(b, x, 0, z, R() * TAU, 0.95, ['#2f6db5', '#f4f4f0', '#d0342c', '#3bb273', '#f2c230'][k % 5], '#a8774f'); }
    this.fence(b, f, this.S.hospital, 2.0, '#d9d4c7', 14);
    return this.pack(g, b, bw, gl);
  }

  // ---------- La Cartonera ----------
  cartonera() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.cartonera, B = this.caB, R = rng(23);
    addFlatPolygon(b, this.S.cartonera, 0.04, '#a9a59b');
    if (this.S.cartonera2) addFlatPolygon(b, this.S.cartonera2, 0.04, '#a9a59b');
    // la nave de techo diente de sierra (las corrugadoras)
    const L = B.u1 - B.u0, Dd = B.v1 - B.v0, uc = (B.u0 + B.u1) / 2, vc = (B.v0 + B.v1) / 2, H = 11;
    f.box(b, uc, vc, 0, L, H, Dd, '#d9d3c2');
    for (let v = B.v0 + 6; v < B.v1; v += 12) {
      const [x, z] = f.F(uc, v);
      b.addGeometry(GABLE, M(x, H, z, L, 3.2, 12, -f.a), '#9aa6ad');
      f.box(b, uc, v - 2.5, H, L - 1, 2.6, 0.12, '#8fb6c9'); // ventanales del diente
    }
    f.box(b, uc, B.v1 + 0.05, 1.2, L * 0.9, 0.8, 0.12, '#8a5a32');
    // portones de carga y camiones esperando
    for (let k = 0; k < 4; k++) {
      const u = B.u0 + L * (0.15 + k * 0.23);
      f.box(b, u, B.v1 + 0.06, 0, 7, 5.5, 0.1, '#5a6066');
      const [x, z] = f.F(u, B.v1 + 9); truck(b, x, z, f.a - Math.PI / 2, ['#2f6db5', '#c0392b', '#f4f4f0', '#2b2f33'][k]);
    }
    this.sign(g, 'INDUSTRIA CARTONERA ECUATORIANA', Math.min(30, L * 0.3), 2.0, { bg: '#7a4a24', fg: '#ffffff', sub: 'LA CARTONERA' }, f, uc, B.v1 + 0.2, H - 1.6);
    // caldera y chimenea, bobinas de papel y pacas de cartón para reciclar
    const [kx, kz] = f.F(B.u1 + 14, B.v0 + 10);
    f.box(b, B.u1 + 14, B.v0 + 10, 0, 16, 9, 14, '#8d969c');
    chimney(b, kx + f.nx * -8, kz + f.nz * -8, 32, 1.4, false);
    for (let k = 0; k < 18; k++) {
      const u = B.u1 + 8 + (k % 6) * 4, v = B.v0 + 28 + Math.floor(k / 6) * 4;
      if (v > f.D / 2 - 4) continue;
      const [x, z] = f.F(u, v);
      b.addGeometry(PRIM.cyl12, M(x, 1.1, z, 2.6, 2.2, 2.6), '#c9a46c');
      b.addGeometry(PRIM.cyl8, M(x, 2.22, z, 0.6, 0.05, 0.6), '#7a5a32');
    }
    for (let k = 0; k < 14; k++) {
      const [x, z] = f.F(B.u0 - 6 + (k % 2) * 2.5, B.v0 + 4 + k * 3.2);
      if (k * 3.2 > Dd) break;
      obx(b, x, 0, z, 2.2, 1.4 + R() * 1.4, 1.8, f.a, ['#b08a5a', '#a07a4a', '#c19a68'][k % 3]);
    }
    // la bodega del otro predio
    if (this.fr.cartonera2) {
      const c = this.fr.cartonera2;
      this.hall(b, c, -c.L / 2 + 10, c.L / 2 - 10, -c.D / 2 + 8, c.D / 2 - 8, 9, '#e1dccd', '#9aa6ad', 3);
      for (let k = 0; k < 3; k++) { const [x, z] = c.F(-c.L / 4 + k * c.L / 4, c.D / 2 - 3); truck(b, x, z, c.a, '#7a4a24'); }
    }
    this.fence(b, f, this.S.cartonera, 2.6, '#cfc9bb', 12);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Mercado La Playita ----------
  mercado() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.mercado, B = this.meB, R = rng(29);
    const Lm = B.u1 - B.u0, Dm = B.v1 - B.v0, uc = (B.u0 + B.u1) / 2, vc = (B.v0 + B.v1) / 2, H = 6, WALL = '#e8e2cf';
    f.box(b, uc, vc, 0, Lm, 0.08, Dm, '#cfc9bb');
    // muros bajos con rejas y los portones abiertos
    const run = (ua, va, ub, vb, doors) => {
      const L = Math.hypot(ub - ua, vb - va), du = (ub - ua) / L, dv = (vb - va) / L, ang = Math.atan2(dv, du);
      let t = 0;
      for (const [c0, c1] of [...doors.map((d) => [d - 3, d + 3]), [L, L]]) {
        if (c0 > t) { const m = (t + c0) / 2, l = c0 - t; f.box(b, ua + du * m, va + dv * m, 0, l, 1.4, 0.3, WALL, ang); f.box(b, ua + du * m, va + dv * m, 1.4, l, 2.6, 0.1, '#4f6d5e', ang); }
        t = c1;
      }
    };
    run(B.u0, B.v1, B.u1, B.v1, [Lm * 0.3, Lm * 0.7]); run(B.u1, B.v1, B.u1, B.v0, [Dm * 0.5]);
    run(B.u1, B.v0, B.u0, B.v0, [Lm * 0.5]); run(B.u0, B.v0, B.u0, B.v1, [Dm * 0.5]);
    // el techo de lámina a dos aguas, sobre columnas
    const [x, z] = f.F(uc, vc);
    b.addGeometry(GABLE, M(x, H, z, Lm + 2, 3, Dm + 2, -f.a), '#9aa6ad');
    for (let u = B.u0 + 6; u < B.u1 - 3; u += 10) for (const v of [B.v0 + 0.5, B.v1 - 0.5]) f.box(b, u, v, 0, 0.4, H, 0.4, '#3d7f8c');
    this.sign(g, 'MERCADO LA PLAYITA', Math.min(16, Lm * 0.7), 1.6, { bg: '#3d7f8c', fg: '#ffffff', sub: 'MERCADO MUNICIPAL GUASMO SUR' }, f, uc, B.v1 + 0.3, 4.6);
    // puestos: mariscos, frutas, legumbres y comedores
    const FR = ['#e84a2c', '#f2b632', '#3bb273', '#f78154', '#7a3b8f', '#e9d34a'], TOLDO = ['#d1495b', '#00798c', '#edae49', '#30638e'];
    let idx = 0;
    for (let u = B.u0 + 5; u < B.u1 - 4; u += 8) for (const s of [-1, 1]) {
      const v = vc + s * Dm * 0.22; idx++;
      f.box(b, u, v, 0, 4.4, 0.95, 2.6, '#bdb6a6');
      if (idx % 3 === 0) for (let k = 0; k < 2; k++) f.box(b, u + (k - 0.5) * 1.8, v, 0.95, 1.4, 0.22, 0.7, '#c9d3da');
      else for (let k = 0; k < 3; k++) f.box(b, u + (k - 1) * 1.3, v, 0.95, 0.8, 0.35, 0.8, FR[Math.floor(R() * FR.length)]);
      f.box(b, u, v - s * 0.6, 2.4, 4.6, 0.08, 3.2, TOLDO[idx % 4]);
      if (idx % 2) { const [lx, lz] = f.F(u, v); gl.addGeometry(PRIM.sphere, M(lx, 3.1, lz, 0.35, 0.35, 0.35), '#fff3d6'); }
      if (R() < 0.5) { const [px, pz] = f.F(u + 1.5, vc); figure(b, px, 0, pz, R() * TAU, 0.95, ['#d0342c', '#2f6db5', '#f2c230', '#3bb273'][idx % 4], '#a8774f'); }
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- Balneario La Playita ----------
  playita() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), p = this.S.playita, R = rng(37), w = this.w;
    const [cx, cz] = this.cen(p);
    addFlatPolygon(b, p, 0.06, '#e6d3a3');
    // palmeras, cabañas de paja, bancas y la torre del salvavidas en la arena
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    const spots = [];
    for (let k = 0; k < 220 && spots.length < 40; k++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (!pipFlat(x, z, p) || w.inWater(x, z) || spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 7)) continue;
      spots.push([x, z]);
    }
    spots.forEach(([x, z], i) => {
      if (i % 3 === 0) palm(b, x, z, 0.8 + R() * 0.3);
      else if (i % 3 === 1) {
        b.addGeometry(PRIM.cyl6, M(x, 1.3, z, 0.25, 2.6, 0.25), '#8a7a62');
        b.addGeometry(PRIM.cone8, M(x, 3.1, z, 4.6, 1.4, 4.6), '#c9a86a');
        bench(b, x + 1.6, z, R() * TAU);
      } else {
        const t = R() * TAU;
        obx(b, x, 0.06, z, 1.8, 0.06, 1, t, ['#d1495b', '#00798c', '#edae49', '#30638e', '#f4f4f0'][i % 5]); // toalla
        if (R() < 0.6) figure(b, x + 1.2, 0, z, t, 0.9, ['#d0342c', '#2f6db5', '#f2c230', '#3bb273'][i % 4], '#a8774f');
      }
    });
    const [tx, tz] = spots.length ? spots[0] : [cx, cz];
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.addGeometry(PRIM.box, M(tx + 3 + dx * 0.9, 2, tz + dz * 0.9, 0.18, 4, 0.18), '#f4f4f0');
    b.addGeometry(PRIM.box, M(tx + 3, 4.3, tz, 2.4, 1.6, 2.4), '#d0342c');
    b.addGeometry(PRIM.cone4, M(tx + 3, 5.6, tz, 3.4, 1, 3.4, Math.PI / 4), '#f4f4f0');
    // el arco de ingreso, del lado de tierra
    let far = null;
    for (let i = 0; i < p.length; i += 2) { const d = Math.hypot(p[i] - cx, p[i + 1] - cz); if (!w.inWater(p[i] + (p[i] - cx) * 0.3, p[i + 1] + (p[i + 1] - cz) * 0.3) && (!far || d > far.d)) far = { x: p[i], z: p[i + 1], d }; }
    if (far) {
      const nx = (far.x - cx) / far.d, nz = (far.z - cz) / far.d, txx = -nz, tzz = nx;
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(far.x + txx * s * 4, 2.5, far.z + tzz * s * 4, 0.9, 5, 0.9), '#2f8f9d');
      b.addGeometry(PRIM.box, M(far.x, 5.2, far.z, 10, 1.4, 1, -Math.atan2(tzz, txx)), '#2f8f9d');
      g.add(this.h.put(this.h.sign('LA PLAYITA DEL GUASMO', 8.6, 1.1, { bg: '#2f8f9d', fg: '#ffffff' }), far.x + nx * 0.55, 5.2, far.z + nz * 0.55, nx, nz));
      lamp(b, gl, far.x + txx * 6, far.z + tzz * 6); lamp(b, gl, far.x - txx * 6, far.z - tzz * 6);
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- el puerto: muelles, grúas, barcos y patios ----------
  portParts(lm, info) {
    const S = this.S, w = this.w, north = this.north;
    const lowSpec = !!north.lowSpec;
    // los bloques de contenedores van por tramos de ~450 m, cada uno se arma al acercarse
    const tiles = new Map();
    for (const [key, blocks] of Object.entries(S.yards || {})) {
      for (const bl of blocks) {
        const [x, z, a, c, r, teu] = bl;
        const tk = key + ':' + Math.floor(x / 450) + '_' + Math.floor(z / 450);
        let t = tiles.get(tk);
        if (!t) tiles.set(tk, (t = { key, blocks: [], x: 0, z: 0 }));
        t.blocks.push(bl);
        // cada bloque es sólido (se puede caminar por los pasillos)
        const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux, BL = c * teu + (c - 1) * 0.4, BW = r * 2.5 + (r - 1) * 0.3, ring = [];
        for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ring.push(x + ux * su * BL / 2 + vx * sv * BW / 2, z + uz * su * BL / 2 + vz * sv * BW / 2);
        this.solidOnce('blk' + x + ',' + z, ring);
        // sin árboles ni casas encima de las pilas
        for (const k of [-1, 0, 1]) w.exclusions.push({ x: x + ux * k * BL / 3, z: z + uz * k * BL / 3, r: Math.max(BW, BL / 3) / 2 + 1.5 });
      }
    }
    let n = 0;
    for (const t of tiles.values()) {
      for (const bl of t.blocks) { t.x += bl[0]; t.z += bl[1]; }
      t.x /= t.blocks.length; t.z /= t.blocks.length;
      let rr = 0; for (const bl of t.blocks) rr = Math.max(rr, Math.hypot(bl[0] - t.x, bl[1] - t.z) + 25);
      const id = n++;
      north.site('patio' + id, t.x, t.z, rr, () => this.yardTile(t, id, lowSpec));
    }
    // muelles con grúas pórtico y los barcos amarrados
    let qn = 0;
    for (const [key, segs] of Object.entries(S.quay || {})) {
      if (key === 'basenaval') continue;
      for (const s of segs) {
        const [ax, az, bx, bz] = s, mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az);
        const id = qn++;
        north.site('muelle' + id, mx, mz, L / 2 + 60, () => this.quay(s, key, id));
      }
    }
    // información y puntos de partida
    if (S.puerto) {
      const [x, z] = this.cen(S.puerto);
      info('puerto', 'Puerto Marítimo Simón Bolívar', 'El puerto de Guayaquil sobre el Estero Salado: los muelles de Contecon con sus grúas pórtico, los barcos portacontenedores y los patios donde se apilan los contenedores; afuera, la fila de tráileres.', x, z, 700, { short: 'Puerto Marítimo', big: true });
      const q = ((S.quay || {}).puerto || []).slice().sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))[0];
      // el punto de partida: junto al muelle, del lado de tierra
      lm.pos.puerto = lm.pos.puertomaritimo = lm.pos.contecon = q ? [(q[0] + q[2]) / 2 - q[4] * 45, (q[1] + q[3]) / 2 - q[5] * 45] : [x, z];
    }
    if (this.F2('contecon')) {
      const f = this.fr.contecon;
      this.solidOnce('contecon', f.rect(-f.L / 2 + 2, f.L / 2 - 2, -f.D / 2 + 2, f.D / 2 - 2));
      north.site('contecon', f.cx, f.cz, 140, () => this.contecon());
    }
    if (this.F2('capitania')) {
      const f = this.fr.capitania;
      this.solidOnce('capitania', f.rect(-14, 14, -8, 8));
      info('capitania', 'Capitanía del Puerto', 'La autoridad marítima del puerto de Guayaquil: controla la entrada y salida de los barcos por el canal del estero.', f.cx, f.cz, 60, { short: 'Capitanía' });
      north.site('capitania', f.cx, f.cz, 60, () => this.capitania());
    }
    if (S.fertisa) {
      const [x, z] = this.cen(S.fertisa);
      info('fertisa', 'Terminal Portuario Fertisa', 'La otra terminal del sur sobre el estero: bodegas de fertilizantes, silos y un patio de contenedores junto al muelle.', x, z, 250, { short: 'Fertisa', big: true });
      north.site('fertisa', x, z, 260, () => this.fertisa());
      lm.pos.fertisa = [x, z];
    }
    for (const [key, name] of [['contsud', 'Container Sudamérica'], ['investmega', 'Investmega'], ['fertisa1', 'Fertisa P-1']]) {
      if (!S[key]) continue;
      const [x, z] = this.cen(S[key]);
      info(key, name, 'Patio de contenedores junto a la Av. 25 de Julio: las pilas de cajas de colores y los tráileres entrando a cargar.', x, z, 70, { short: name });
    }
  }
  F2(k) { const S = this.S; if (!S[k] || S[k].length < 6) return null; return (this.fr[k] = frame(S[k], (S.front || {})[k])); }
  yardTile(t, id, lowSpec) {
    const g = new THREE.Group(), b = new Builder(), R = rng(1000 + id);
    for (const [x, z, a, c, r, teu] of t.blocks) {
      const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
      const BL = c * teu + (c - 1) * 0.4, BW = r * 2.5 + (r - 1) * 0.3;
      // piso del bloque con las rayas amarillas
      obx(b, x, 0.03, z, BL + 3, 0.04, BW + 3, a, '#7a7d80');
      // pilas: una caja por contenedor (en el celular, una por pila)
      for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) {
        const u = -BL / 2 + teu / 2 + i * (teu + 0.4), v = -BW / 2 + 1.25 + j * 2.8;
        const tiers = 1 + Math.floor(R() * (R() < 0.3 ? 2 : 4.5));
        const px = x + ux * u + vx * v, pz = z + uz * u + vz * v;
        if (lowSpec) obx(b, px, 0, pz, teu - 0.1, tiers * CH, 2.42, a, BOXES[Math.floor(R() * BOXES.length)]);
        else stack(b, px, pz, a, teu - 0.1, tiers, R);
      }
      // de vez en cuando una grúa de patio sobre el bloque, y tráileres en el pasillo
      if (R() < 0.2) rtg(b, x + ux * (R() - 0.5) * BL * 0.6, z + uz * (R() - 0.5) * BL * 0.6, ux, uz, BW);
      if (R() < 0.35) parkedTrailer(b, x + vx * (BW / 2 + 4.2), z + vz * (BW / 2 + 4.2), a + (R() < 0.5 ? 0 : Math.PI), R);
    }
    return this.pack(g, b);
  }
  quay(s, key, id) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = rng(500 + id);
    const [ax, az, bx, bz, nx, nz] = s, L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const a = Math.atan2(tz, tx);
    // el muelle: losa de concreto sobre el agua, defensas y bitas
    obx(b, mx + nx * 6, -0.6, mz + nz * 6, L, 1.3, 14, a, '#a9a59b');
    obx(b, mx + nx * 13.1, -1.6, mz + nz * 13.1, L, 1.4, 0.4, a, '#2b2f33');
    for (let t = -L / 2 + 8; t < L / 2 - 4; t += 16) {
      b.addGeometry(PRIM.cyl8, M(mx + tx * t + nx * 12, 0.9, mz + tz * t + nz * 12, 0.7, 0.6, 0.7), '#2b2f33');
      obx(b, mx + tx * t + nx * 13.3, -1.8, mz + tz * t + nz * 13.3, 1.6, 1.8, 0.6, a, '#1d1f21');
    }
    // rieles de las grúas
    for (const o of [3, -21]) obx(b, mx + nx * o, 0.72, mz + nz * o, L, 0.06, 0.3, a, '#5a5e62');
    // grúas pórtico cada ~95 m (rojas y blancas o azules, sin marcas)
    const big = key === 'puerto';
    const nC = Math.max(1, Math.floor((L - 30) / (big ? 95 : 140)));
    for (let k = 0; k < nC; k++) {
      const t = -L / 2 + 15 + ((L - 30) * (k + 0.5)) / nC;
      stsCrane(b, mx + tx * t + nx * 2, mz + tz * t + nz * 2, tx, tz, nx, nz, big ? (k % 2 ? '#c0392b' : '#d0342c') : '#2f6db5');
      gl.addGeometry(PRIM.sphere, M(mx + tx * t + nx * 2, 46.5, mz + tz * t + nz * 2, 0.7, 0.7, 0.7), '#ff3b2f'); // baliza
    }
    // un barco amarrado en los muelles largos
    if (L > 200) {
      const sl = Math.min(L - 30, big ? 230 : 160), sw = big ? 32 : 24;
      const sg = R() < 0.5 ? 1 : -1;
      ship(b, R, mx + nx * (14 + sw / 2 + 1.5), mz + nz * (14 + sw / 2 + 1.5), tx * sg, tz * sg, sl, sw);
    }
    // tráileres esperando bajo las grúas
    for (let k = 0; k < Math.floor(L / 60); k++) parkedTrailer(b, mx + tx * (-L / 2 + 30 + k * 60) - nx * 9, mz + tz * (-L / 2 + 30 + k * 60) - nz * 9, a, R, R() < 0.7);
    return this.pack(g, b, null, gl);
  }
  contecon() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), f = this.fr.contecon;
    this.hall(bw, f, -f.L / 2 + 2, f.L / 2 - 2, -f.D / 2 + 2, f.D / 2 - 2, 12, '#e9e6de', '#9aa6ad', 2.5);
    for (let u = -f.L / 2 + 8; u < f.L / 2 - 6; u += 14) f.box(b, u, f.D / 2 - 1.9, 0, 7, 6, 0.1, '#4f5a63');
    this.sign(g, 'CONTECON GUAYAQUIL', Math.min(18, f.L * 0.5), 1.8, { bg: '#1f3f7a', fg: '#ffffff', sub: 'TERMINAL DE CONTENEDORES' }, f, 0, f.D / 2 - 1.7, 9.5);
    return this.pack(g, b, bw);
  }
  capitania() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), f = this.fr.capitania;
    this.block(bw, f, -14, 14, -8, 8, 0, 11, '#f2f1ec', '#cfd3d6');
    f.box(b, 0, 8.05, 3.6, 28.2, 0.4, 0.2, '#1f3f7a'); f.box(b, 0, 8.05, 7.2, 28.2, 0.4, 0.2, '#1f3f7a');
    this.sign(g, 'CAPITANÍA DEL PUERTO', 12, 1.2, { bg: '#1f3f7a', fg: '#ffffff', sub: 'GUAYAQUIL' }, f, 0, 8.3, 9.4);
    const [x, z] = f.F(18, 10); flag(b, x, z, 12, f.nx, f.nz, 'navy');
    const [x2, z2] = f.F(21, 10); flag(b, x2, z2, 12, f.nx, f.nz, 'ec');
    return this.pack(g, b, bw);
  }
  fertisa() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), S = this.S, f = frame(S.fertisa, null), R = rng(41);
    addFlatPolygon(b, S.fertisa, 0.04, '#a9a59b');
    // bodegas de granel y silos, lejos de los bloques de contenedores
    const blocks = (S.yards && S.yards.fertisa) || [];
    const free = (u, v, rr) => { const [x, z] = f.F(u, v); return !blocks.some((bl) => Math.hypot(bl[0] - x, bl[1] - z) < rr + 25) && pipFlat(x, z, S.fertisa) && !this.w.inWater(x, z); };
    let placed = 0;
    for (let u = -f.L / 2 + 40; u < f.L / 2 - 40 && placed < 3; u += 30) for (let v = -f.D / 2 + 40; v < f.D / 2 - 40 && placed < 3; v += 30) {
      if (!free(u, v, 40)) continue;
      this.hall(bw, f, u - 30, u + 30, v - 14, v + 14, 10, '#d9d6cc', '#8796a3', 4);
      this.solidOnce('fer' + u + v, f.rect(u - 30, u + 30, v - 14, v + 14));
      placed++;
      for (let k = 0; k < 3; k++) { const [x, z] = f.F(u - 20 + k * 20, v + 22); if (free(u - 20 + k * 20, v + 22, 6)) { b.addGeometry(PRIM.cyl16, M(x, 10, z, 10, 20, 10), '#cfd3d6'); b.addGeometry(PRIM.cone8, M(x, 21.5, z, 10.4, 3, 10.4), '#b3bdc2'); } }
    }
    this.sign(g, 'TERMINAL PORTUARIO FERTISA', 14, 1.5, { bg: '#2f7d4f', fg: '#ffffff' }, f, 0, f.D / 2 - 3, 4);
    for (let k = 0; k < 5; k++) { const [x, z] = f.F(-f.L / 4 + k * 12, f.D / 2 - 14); parkedTrailer(b, x, z, f.a + Math.PI / 2, R); }
    return this.pack(g, b, bw);
  }
}
