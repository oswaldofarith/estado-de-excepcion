// Villa Club y sus vecinas de La Aurora (Daule), a lo largo de la Av. León Febres Cordero, en arte original (formas
// simplificadas, letreros con el nombre, sin logotipos). Villa Club (con su etapa Natura), Santa María de Casa Grande,
// las etapas de Casa Laguna (Paradisa, Brisana, Floreana), Sambo City y sus etapas, Vistana 1000 y 2000, Bosquira, el
// Village de Plaza Parque, Matices y Casole llevan su muro con las aberturas de sus calles y, en cada entrada desde la
// calle pública, la portada con el nombre, las plumas y la garita: el mismo modelo de La Aurora (src/aurora.js), con
// los colores de cada urbanización. Las plazas comerciales (La Piazza Villa Club, Plaza Laguna I y II, la Plaza
// Comercial Casa Laguna, Plaza Parque Shops y Plazole), el CC El Dorado, las dos torres de Ciudad Millenium (el Edificio
// Platinum), el Parque Municipal de La Aurora con su glorieta y el monumento del colibrí en el Redondel de Natura.
// Los contornos y puntos vienen de pipeline/villaclub.mjs (data/places.json → villaclub). Como en north.js, cada lugar
// se arma al acercarse y se libera al alejarse; los muros son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon, cyl } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { rng, pointIn, obx, frame, palm, tree, bench, lamp, parkedCar } from './oeste.js';

// muro, remate, letrero y piedra de la portada de cada urbanización (colores originales)
const STYLE = {
  vc: { wall: '#f2ede2', cap: '#3f6e8c', band: '#1f4e6e', stone: '#e8dfcc', fg: '#ffffff', urb: 'VILLA CLUB' },
  smcg: { wall: '#efe9dd', cap: '#8a6a3c', band: '#5b3b22', stone: '#e6dccb', fg: '#fff6e4', urb: 'URBANIZACIÓN' },
  cl: { wall: '#eef0ea', cap: '#3f8a8c', band: '#1d5a63', stone: '#e3e6de', fg: '#ffffff', urb: 'CASA LAGUNA' },
  sambo: { wall: '#f0ece4', cap: '#a0612f', band: '#6b3518', stone: '#e8e0d2', fg: '#ffffff', urb: 'SAMBO CITY' },
  vistana: { wall: '#eeebe4', cap: '#6a7f5a', band: '#3e5636', stone: '#e4dfd2', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  bosquira: { wall: '#ebe8dc', cap: '#4f7a46', band: '#2d4f2a', stone: '#e0dccd', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  pp: { wall: '#f1eee6', cap: '#6d6a3a', band: '#4a4a22', stone: '#e6e2d4', fg: '#ffffff', urb: 'PLAZA PARQUE' },
  matices: { wall: '#f3efe7', cap: '#7a4f6b', band: '#4e2d45', stone: '#e8e2d8', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  casole: { wall: '#f1e6d2', cap: '#b0603a', band: '#7a3a1f', stone: '#eadbc0', fg: '#fff6e8', urb: 'LA DOLCE VITA' },
};
const URB = {
  vc: 'Villa Club', smcg: 'Santa María de Casa Grande', cl: 'Casa Laguna', sambo: 'Sambo City', vistana: 'Vistana',
  bosquira: 'Bosquira', pp: 'Plaza Parque', matices: 'Matices', casole: 'Casole',
};
const AP = ' (El muro sigue el contorno de OSM y es aproximado.)';
const DESC = {
  vc: 'La urbanización más grande de La Aurora, junto a la Av. León Febres Cordero: etapas cerradas a lo largo de la Av. Villa Club, con el Redondel de las Mariposas y el de Natura. En OpenStreetMap sus etapas no tienen contorno propio, así que el muro sigue el de toda la urbanización.',
  smcg: 'Urbanización Santa María de Casa Grande, junto a la Av. León Febres Cordero, al lado de Villa Club y de la Piazza.',
  cl: 'Casa Laguna, con sus etapas Paradisa, Brisana y Floreana junto al Vial 1 y Plaza Laguna: casas de uno y dos pisos.',
  sambo: 'Sambo City y sus etapas Hollywood Park, Manhattan Park y Madison Park, junto a la Av. León Febres Cordero.',
  vistana: 'Vistana 1000 y Vistana 2000, junto a Villa Club, con su entrada por el Vial 1.',
  bosquira: 'Urbanización Bosquira, al oeste de Villa Club. En OpenStreetMap todavía no tiene calles: las suyas son trazadas a mano dentro del muro.',
  pp: 'El Village de Plaza Parque Town Center, junto a Plaza Parque Shops en la Av. León Febres Cordero.',
  matices: 'Urbanización Matices, cerrada, en la loma junto a la Av. León Febres Cordero, frente a El Dorado.',
  casole: 'Casole – La Dolce Vita, de estilo mediterráneo, en lo alto de la loma junto a Matices, con Plazole a su entrada.',
};
// [clave del lugar, nombre, descripción, ?en=, letrero, subtítulo, alto, color, pisos]
const PLAZAS = [
  ['piazza', 'La Piazza Villa Club', 'La plaza comercial de la entrada de Villa Club, en la Av. León Febres Cordero: locales en dos pisos, restaurantes y el gimnasio, con el parqueadero al frente.', ['piazzavillaclub', 'lapiazzavillaclub', 'piazzavc'], 'LA PIAZZA', 'VILLA CLUB', 9, '#8a3b2a', 2],
  ['plazalaguna', 'Plaza Laguna', 'El centro comercial de Casa Laguna junto al Vial 1, con unos 34 locales.', ['plazalaguna', 'ccplazalaguna'], 'PLAZA LAGUNA', 'CENTRO COMERCIAL', 9, '#2f6f8f', 2],
  ['plazalaguna2', 'Plaza Laguna II', 'La segunda etapa de Plaza Laguna, al otro lado del Vial 1.', ['plazalaguna2', 'plazalagunaii'], 'PLAZA LAGUNA II', 'CENTRO COMERCIAL', 8, '#2f6f8f', 1],
  ['plazacl', 'Plaza Comercial Casa Laguna', 'Locales junto a la Av. León Febres Cordero, cerca de la sede del Municipio de Daule en La Aurora.', ['plazacasalaguna', 'plazacomercialcasalaguna'], 'CASA LAGUNA', 'PLAZA COMERCIAL', 7, '#3b7a5a', 1],
  ['ppshops', 'Plaza Parque Shops', 'El centro comercial abierto de Plaza Parque Town Center: unos 42 locales, el supermercado, restaurantes y la plaza con juegos, con el parqueadero al frente.', ['plazaparque', 'plazaparqueshops', 'towncenter', 'plazaparquetowncenter'], 'PLAZA PARQUE', 'SHOPS', 9, '#4a5d2f', 1],
  ['plazole', 'Plazole', 'La plaza comercial de la entrada de Casole, junto a Matices. (Su forma es aproximada.)', ['plazole', 'plazoleplaza'], 'PLAZOLE', 'PLAZA', 9, '#b0603a', 2],
];
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];
const A = Aurora.prototype;
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export class VillaClub {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.villaclub) || {};
    this.S = S; this.w = w;
    if (!S.etapas) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (p && !lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const gatesOf = new Map();
    for (const G of S.gates || []) {
      if (!gatesOf.has(G.key)) gatesOf.set(G.key, []);
      gatesOf.get(G.key).push(G);
    }
    for (const e of S.etapas) {
      const base = STYLE[e.u] || STYLE.vc;
      // el contorno de toda la urbanización lleva su nombre y «urbanización» encima; una etapa, el de su urbanización
      const st = e.n === URB[e.u] || e.n === 'Santa María de Casa Grande' ? { ...base, urb: e.u === 'casole' ? base.urb : 'URBANIZACIÓN' } : base;
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      for (const G of gs) {
        const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2;
        for (const s of [-1, 1]) this.post(G.x + tx * s * half, G.z + tz * s * half, 1.8);
        if (!G.via) this.post(G.x + tx * (half + 3.2) - G.ox * 4, G.z + tz * (half + 3.2) - G.oz * 4, 3.2);
      }
      const spot = S.spots && S.spots[e.key];
      const urb = URB[e.u];
      if (e.n !== urb && e.u !== 'smcg') {
        const vacia = e.calles < 40;
        const desc = `${e.n}, ${e.u === 'pp' ? 'en' : 'etapa de'} ${urb} (La Aurora, Daule). ` + (vacia
          ? 'En OpenStreetMap todavía no tiene calles: las suyas son trazadas a mano dentro del muro.'
          : 'Calles cerradas con casas de uno y dos pisos, su muro perimetral y la garita en la entrada.') + AP;
        info(e.key, `${e.n} (${urb})`, desc, e.c[0], e.c[1], Math.min(e.r, 300), { short: e.n });
        const s = slug(e.n);
        if (spot) pos([s + slug(urb), s], spot);
      } else {
        info(e.key, e.u === 'vc' || e.u === 'sambo' || e.u === 'smcg' || e.u === 'matices' ? `Urbanización ${e.n}` : e.n, (DESC[e.u] || '') + AP, e.c[0], e.c[1], Math.min(e.r, 700), { short: e.n, big: true });
      }
      north.site(e.key, e.c[0], e.c[1], e.r, () => this.etapa({ ...e, n: e.n.toUpperCase() }, gs, st));
    }
    // las urbanizaciones: su punto de partida en la entrada principal (o en su centro)
    const U = S.urbs || {};
    const at = (u) => U[u] && (U[u].g || U[u].c);
    for (const u of ['cl', 'vistana', 'pp']) if (U[u]) info('vc-' + u, URB[u], DESC[u], U[u].c[0], U[u].c[1], 500, { short: URB[u], big: true });
    pos(['villaclub', 'urbanizacionvillaclub'], at('vc'));
    pos(['santamariadecasagrande', 'casagrande', 'santamaria'], at('smcg'));
    pos(['casalaguna', 'urbanizacioncasalaguna'], at('cl'));
    pos(['sambocity', 'sambo'], at('sambo'));
    pos(['vistana'], at('vistana'));
    pos(['bosquira', 'urbanizacionbosquira'], at('bosquira'));
    pos(['village', 'plazaparquevillage'], at('pp'));
    pos(['matices', 'urbanizacionmatices'], at('matices'));
    pos(['casole', 'ladolcevita', 'casoleladolcevita'], at('casole'));

    // ---------- las plazas comerciales ----------
    const FR = S.front || {};
    for (const [key, name, desc, keys, sign, sub, H, col, floors] of PLAZAS) {
      if (!S[key]) continue;
      const lot = (S.lots && S.lots[key]) || S[key];
      const f = frame(S[key], FR[key]), fl = frame(lot, FR[key]);
      this.solidOnce(key, S[key]);
      w.treeClear.push({ x: fl.cx, z: fl.cz, r: Math.max(fl.L, fl.D) * 0.6 });
      const r = Math.max(f.L, f.D) / 2 + 60;
      info('vc-' + key, name, desc, f.cx, f.cz, r, { short: name, big: true });
      north.site('vc-' + key, f.cx, f.cz, r + 40, () => this.plaza(key, f, lot, { sign, sub, H, col, floors }));
      pos(keys, this.startAt(key, f, lot));
    }
    // ---------- el CC El Dorado ----------
    if (S.eldorado) {
      const lot = (S.lots && S.lots.eldorado) || S.eldorado;
      const f = frame(S.eldorado, FR.eldorado);
      this.solidOnce('eldorado', S.eldorado);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.7 });
      info('vc-eldorado', 'Centro Comercial El Dorado', 'El centro comercial grande de La Aurora, junto a la Av. León Febres Cordero y la vía a Salitre: dos pisos de tiendas, el patio de comidas y el cine, con el parqueadero alrededor. (El edificio va donde OSM no tiene pasillos de parqueo y su forma es aproximada.)', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 80, { short: 'El Dorado', big: true });
      north.site('vc-eldorado', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 60, () => this.eldorado(f, lot));
      pos(['eldorado', 'cceldorado', 'centrocomercialeldorado', 'riocentroeldorado'], this.startAt('eldorado', f, lot, [f.D / 2 + 30, f.D / 2 + 20, f.D / 2 + 45]));
    }
    // ---------- Ciudad Millenium: el Edificio Platinum ----------
    if (S.platinum) {
      const f = frame(S.platinum, FR.platinum);
      this.solidOnce('platinum', S.platinum);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('vc-platinum', 'Edificio Platinum (Ciudad Millenium)', 'Las dos torres de quince pisos de Ciudad Millenium en la Av. León Febres Cordero, en diagonal a El Dorado: cuatro pisos de parqueo, oficinas y suites arriba. (En OpenStreetMap figura como «Millenium Towers»; la forma es aproximada.)', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 60, { short: 'Platinum', big: true });
      north.site('vc-platinum', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 120, () => this.platinum(f));
      const [x, z] = f.F(0, f.D / 2 + 14);
      pos(['platinum', 'edificioplatinum', 'millenium', 'milleniumtowers', 'ciudadmillenium'], [x, z]);
    }
    // ---------- el Parque Municipal de La Aurora ----------
    if (S.parque) {
      const f = frame(S.parque.p);
      info('vc-parquelaaurora', 'Parque Municipal de La Aurora', 'El parque del centro de La Aurora, cabecera de la parroquia, junto a la Av. León Febres Cordero: la glorieta, los caminos, bancas y árboles, con la sede del municipio, el mercado y las tiendas alrededor.', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 80, { short: 'La Aurora', big: true });
      this.post(f.cx, f.cz, 7);
      w.treeClear.push({ x: f.cx, z: f.cz, r: 11 });
      north.site('vc-parque', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 40, () => this.parque(f));
      const [x, z] = f.F(0, f.D / 2 + 6);
      pos(['centrolaaurora', 'parquelaaurora', 'parquemunicipallaaurora', 'auroracentro'], [x, z]);
    }
    // ---------- el monumento del colibrí en el Redondel de Natura ----------
    if (S.colibri) {
      const c = S.colibri;
      info('vc-colibri', 'Monumento del colibrí', 'Un colibrí con las alas abiertas junto a una flor, sobre su pedestal en el Redondel de Natura, en la Av. Villa Club. (No encontré una fuente pública con el sitio ni la forma del monumento: el lugar y el modelo son aproximados.)', c.x, c.z, 80, { short: 'Colibrí' });
      this.post(c.x, c.z, 5);
      w.treeClear.push({ x: c.x, z: c.z, r: 16 });
      north.site('vc-colibri', c.x, c.z, c.r + 10, () => this.colibri(c));
      pos(['colibri', 'monumentocolibri', 'monumentoalcolibri', 'redondeldenatura'], [c.x + c.r + 12, c.z]);
    }
  }

  // lo de La Aurora: postes sólidos, muros y portadas con garita
  post(x, z, d) { this.w.exclusions.push({ x, z, r: d + 6 }); return A.post.call(this, x, z, d); }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) { return A.pack.call(this, g, b, gl); }
  etapa(e, gs, st) { return A.etapa.call(this, e, gs, st); }
  gate(g, b, gl, G, e, st) { return A.gate.call(this, g, b, gl, G, e, st); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
    // ninguna casa del relleno encima del edificio (el anillo agrandado 8 m, por las casas que lo pisan de costado)
    let cx = 0, cz = 0, n = ring.length / 2;
    for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cz += ring[i + 1]; }
    cx /= n; cz /= n;
    const p = [];
    let r = 0;
    for (let i = 0; i < ring.length; i += 2) {
      const dx = ring[i] - cx, dz = ring[i + 1] - cz, d = Math.hypot(dx, dz) || 1;
      p.push(ring[i] + (dx / d) * 8, ring[i + 1] + (dz / d) * 8);
      r = Math.max(r, d + 8);
    }
    this.w.exclusions.push({ x: cx, z: cz, r, p });
  }
  sign(g, f, text, wd, ht, opts, u, v, y) {
    const [x, z] = f.F(u, v);
    g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, f.nx, f.nz));
  }
  base(f) { return Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)))); }
  startAt(key, f, lot, vs = [f.D / 2 + 14, f.D / 2 + 9, f.D / 2 + 22]) {
    for (const v of vs) {
      const [x, z] = f.F(0, v);
      if (!pointIn(x, z, this.S[key]) && pointIn(x, z, lot)) return [x, z];
    }
    return f.F(0, vs[0]);
  }
  // autos parqueados al frente, dentro del lote
  cars(b, f, key, lot, rows, n, r) {
    let k = 0;
    for (const vv of rows) for (let u = -f.L / 2 + 4; u < f.L / 2 - 3 && k < n; u += 3.1) {
      if (r() < 0.45) continue;
      const [x, z] = f.F(u, vv);
      if (!pointIn(x, z, lot) || pointIn(x, z, this.S[key])) continue;
      parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[Math.floor(r() * CARS.length)]);
      k++;
    }
  }

  // ---------- plaza comercial: el bloque con vitrinas, marquesina y el nombre; el parqueadero al frente ----------
  plaza(key, f, lot, St) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = this.base(f), v = f.D / 2, L = f.L, H = St.H;
    addPrism(b, this.h.ccw(this.S[key]), y - 0.3, y + H, '#efebe3', '#c8c4bc');
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 3, 0.12, '#7fa6bf');
    f.box(b, 0, v + 1.4, y + 3.6, L, 0.35, 2.8, St.col);
    if (St.floors === 2) { f.box(b, 0, v + 0.06, y + 4.6, L - 2, 2.4, 0.12, '#86a8bd'); f.box(b, 0, v + 0.9, y + 7.2, L, 0.3, 1.8, St.col); }
    f.box(b, 0, v - 0.2, y + H, Math.min(L * 0.55, 26), 2.2, 0.6, St.col);
    for (const s of [-1, 1]) f.box(b, (s * L) / 2 - s * 0.5, 0, y + H, 1, 0.6, f.D, St.col);
    this.sign(g, f, St.sign, Math.min(L * 0.5, 20), 1.6, { bg: St.col, fg: '#ffffff', sub: St.sub }, 0, v + 0.7, y + H + 1.1);
    const r = rng(key.length * 23 + 7);
    for (let k = 0; k < 4; k++) f.box(b, (r() - 0.5) * L * 0.6, (r() - 0.5) * f.D * 0.5, y + H, 2.4, 1.3, 1.6, '#bfc3c6');
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 3), v + 5); palm(b, x, heightAt(x, z), z, 0.85); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 8), v + 18); lamp(b, gl, x, heightAt(x, z), z, 7); }
    this.cars(b, f, key, lot, [v + 9, v + 15, v + 21], this.north.lowSpec ? 5 : 12, r);
    return this.pack(g, b, gl);
  }

  // ---------- CC El Dorado: dos pisos de tiendas con la entrada principal de vidrio y dos laterales ----------
  eldorado(f, lot) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = this.base(f), v = f.D / 2, L = f.L, H = 15;
    const GOLD = '#c9a23a', DARK = '#6b4e12';
    addPrism(b, this.h.ccw(this.S.eldorado), y - 0.3, y + H, '#ebe6da', '#cfc9bd');
    // vitrinas de los dos pisos y la franja del remate
    f.box(b, 0, v + 0.06, y + 0.5, L - 6, 4, 0.12, '#86a9bf');
    f.box(b, 0, v + 0.06, y + 7.5, L - 6, 3, 0.12, '#8fb0c4');
    f.box(b, 0, v + 0.3, y + H - 2, L, 1.2, 0.6, GOLD);
    // la entrada principal (vidrio y la marquesina dorada) y dos entradas a los lados
    for (const [u, wd, main] of [[0, 30, true], [-L * 0.32, 16, false], [L * 0.32, 16, false]]) {
      const hh = main ? H + 5 : H + 1.5;
      f.box(b, u, v + 3, y, wd, hh, 6, main ? '#e2d6b4' : '#e6e0d0');
      f.box(b, u, v + 6.07, y + 0.4, wd - 4, hh - 2, 0.12, '#9cc0d8');
      f.box(b, u, v + 10, y + 5.2, wd + 6, 0.45, 8, GOLD);
      for (const s of [-1, 1]) f.box(b, u + s * (wd / 2 + 2), v + 13.5, y, 0.6, 5.2, 0.6, '#d8d2c2');
      if (main) this.sign(g, f, 'EL DORADO', 24, 2.8, { bg: DARK, fg: '#fff6d8', sub: 'CENTRO COMERCIAL' }, u, v + 6.3, y + hh - 2.6);
      else this.sign(g, f, 'EL DORADO', 10, 1.2, { bg: DARK, fg: '#fff6d8' }, u, v + 6.3, y + hh - 1.6);
    }
    // el letrero en el techo, visible desde la avenida
    this.sign(g, f, 'EL DORADO', 30, 3.4, { bg: DARK, fg: '#fff6d8' }, L * 0.25, v - 6, y + H + 2.4);
    f.box(b, L * 0.25, v - 6.4, y + H, 30, 4.1, 0.5, '#3a3a3a');
    // equipos en el techo y los tragaluces
    const r = rng(4101);
    for (let k = 0; k < 14; k++) f.box(b, (r() - 0.5) * L * 0.8, (r() - 0.5) * f.D * 0.7, y + H, 3 + r() * 3, 1.6, 2 + r() * 2, '#bfc3c6');
    for (let k = -2; k <= 2; k++) f.box(b, (k * L) / 6, 0, y + H, 8, 1.2, f.D * 0.5, '#a9c6d6');
    // palmeras en la vereda, faroles y autos en el parqueadero del frente
    for (let k = -4; k <= 4; k++) { const [x, z] = f.F((k * L) / 9, v + 16); if (pointIn(x, z, lot)) palm(b, x, heightAt(x, z), z, 0.9); }
    for (let k = -3; k <= 3; k++) { const [x, z] = f.F((k * L) / 7, v + 34); if (pointIn(x, z, lot)) lamp(b, gl, x, heightAt(x, z), z, 8); }
    this.cars(b, f, 'eldorado', lot, [v + 22, v + 28, v + 40, v + 46], this.north.lowSpec ? 10 : 34, r);
    return this.pack(g, b, gl);
  }

  // ---------- Ciudad Millenium: el zócalo de cuatro pisos de parqueo y las dos torres de vidrio ----------
  platinum(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = this.base(f), L = f.L, D = f.D;
    const PH = 13, TOP = PH + 11 * 3.3;
    addPrism(b, this.h.ccw(this.S.platinum), y - 0.3, y + PH, '#d5d8dc', '#9aa0a6', { windows: false });
    for (let k = 1; k <= 3; k++) f.box(b, 0, 0, y + k * 3.2, L + 0.3, 0.9, D + 0.3, '#5a6068');
    f.box(b, 0, D / 2 + 0.07, y + 0.4, L * 0.5, 3.2, 0.12, '#8fb3c8');
    const tw = Math.min(L * 0.36, 34), td = Math.min(D * 0.55, 30);
    for (const s of [-1, 1]) {
      const u = s * L * 0.24;
      addPrism(b, this.h.ccw(f.rect(u - tw / 2, u + tw / 2, -td / 2, td / 2)), y + PH, y + TOP, '#a9c4d6', '#7d8a96');
      // franjas de losa cada piso y el remate claro
      for (let k = 1; k < 11; k += 2) f.box(b, u, 0, y + PH + k * 3.3, tw + 0.25, 0.35, td + 0.25, '#e6eaee');
      f.box(b, u, 0, y + TOP, tw + 0.8, 1.8, td + 0.8, '#eef1f4');
      f.box(b, u, 0, y + TOP + 1.8, tw * 0.4, 2.6, td * 0.4, '#c9ced4');
      this.sign(g, f, 'PLATINUM', Math.min(tw * 0.7, 18), 2.2, { bg: '#3c4650', fg: '#f2f4f6', sub: 'CIUDAD MILLENIUM' }, u, td / 2 + 0.2, y + TOP - 3);
      const [lx, lz] = f.F(u, 0);
      gl.addGeometry(PRIM.box, M(lx, y + TOP + 4.6, lz, 0.6, 0.6, 0.6), '#ff5a4a');
    }
    // la entrada de las oficinas, con su marquesina
    f.box(b, 0, D / 2 + 3, y + 4, 16, 0.4, 6, '#3c4650');
    this.sign(g, f, 'CIUDAD MILLENIUM', 12, 1.2, { bg: '#3c4650', fg: '#ffffff' }, 0, D / 2 + 0.2, y + 6.2);
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 4), D / 2 + 5); palm(b, x, heightAt(x, z), z, 0.9); }
    return this.pack(g, b, gl);
  }

  // ---------- el Parque Municipal de La Aurora: el césped, los caminos en cruz, la glorieta, bancas y árboles ----------
  parque(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), P = this.S.parque.p;
    addFlatPolygon(b, this.h.ccw(P), 0.06, '#5e9b46', heightAt);
    const yc = heightAt(f.cx, f.cz);
    // los caminos en cruz y el de alrededor
    f.box(b, 0, 0, yc + 0.04, f.L - 3, 0.1, 3, '#d9cfb8');
    f.box(b, 0, 0, yc + 0.04, 3, 0.1, f.D - 3, '#d9cfb8');
    f.box(b, 0, 0, yc + 0.05, 16, 0.1, 16, '#d9cfb8');
    // la glorieta: base, ocho columnas y el techo
    cyl(b, f.cx, yc, f.cz, 4.2, 0.7, '#e7e1d4', 12);
    for (let k = 0; k < 8; k++) { const t = (k / 8) * Math.PI * 2; cyl(b, f.cx + Math.cos(t) * 3.6, yc + 0.7, f.cz + Math.sin(t) * 3.6, 0.22, 3.2, '#f4f1ea', 6); }
    cyl(b, f.cx, yc + 3.9, f.cz, 5, 0.4, '#2f6f6a', 12);
    cyl(b, f.cx, yc + 4.3, f.cz, 5, 2.4, '#2f6f6a', 12, 0.4);
    gl.addGeometry(PRIM.sphere, M(f.cx, yc + 3.5, f.cz, 0.6, 0.6, 0.6), '#fff1c8');
    // árboles, bancas y faroles
    const r = rng(7331), low = this.north.lowSpec;
    for (let u = -f.L / 2 + 5; u <= f.L / 2 - 5; u += low ? 14 : 9) for (let v = -f.D / 2 + 5; v <= f.D / 2 - 5; v += low ? 14 : 9) {
      if (Math.abs(u) < 10 && Math.abs(v) < 10) continue;
      if (Math.abs(u) < 3 || Math.abs(v) < 3) continue;
      const [x, z] = f.F(u + (r() - 0.5) * 3, v + (r() - 0.5) * 3);
      if (!pointIn(x, z, P)) continue;
      tree(b, x, heightAt(x, z), z, 0.8 + r() * 0.4, r() < 0.5 ? '#4f8a3f' : '#5c9a44');
    }
    for (const [u, v] of [[8, 3], [-8, 3], [8, -3], [-8, -3], [3, 10], [-3, 10], [3, -10], [-3, -10]]) {
      const [x, z] = f.F(u, v);
      if (pointIn(x, z, P)) bench(b, x, heightAt(x, z), z, Math.abs(u) > Math.abs(v) ? f.a : f.a + Math.PI / 2);
    }
    for (const [u, v] of [[12, 12], [-12, 12], [12, -12], [-12, -12]]) { const [x, z] = f.F(u, v); if (pointIn(x, z, P)) lamp(b, gl, x, heightAt(x, z), z, 4.5); }
    // el letrero con el nombre, al frente
    const [sx, sz] = f.F(0, f.D / 2 - 3);
    obx(b, sx, heightAt(sx, sz), sz, 7, 1.2, 0.6, f.a, '#d8d2c4');
    this.sign(g, f, 'PARQUE MUNICIPAL', 6, 0.8, { bg: '#2f6f6a', fg: '#ffffff', sub: 'LA AURORA' }, 0, f.D / 2 - 2.65, heightAt(sx, sz) + 1.9);
    return this.pack(g, b, gl);
  }

  // ---------- el colibrí: en vuelo junto a una flor, sobre su pedestal en el centro del redondel ----------
  colibri(c) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), x = c.x, z = c.z, y = heightAt(x, z);
    // flores bajas en la isla del redondel
    const n = Math.max(8, Math.round(c.r * 1.2));
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.PI * 2, rr = Math.max(3.5, c.r - 3), px = x + Math.cos(t) * rr, pz = z + Math.sin(t) * rr;
      b.addGeometry(PRIM.sphere, M(px, heightAt(px, pz) + 0.35, pz, 1.4, 0.8, 1.4), k % 3 ? '#3f7d3a' : k % 2 ? '#d8436a' : '#f0b429');
    }
    // el pedestal
    cyl(b, x, y, z, 2.6, 0.5, '#cfc9bb', 12);
    cyl(b, x, y + 0.5, z, 1.9, 2.4, '#e2dccd', 12);
    const bb = new Builder();
    // el ave, mirando a la avenida (hacia el sur del mapa), con el cuerpo erguido como al libar
    const a = 0, t = 0.75, ct = Math.cos(t), sn = Math.sin(t);
    const fwd = [Math.sin(a) * ct, sn, Math.cos(a) * ct], side = [Math.cos(a), 0, -Math.sin(a)];
    const at = (o, d, k) => [o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k];
    const C0 = [x, y + 2.9 + 3.2, z - 0.8];
    const GREEN = '#1e8f6a', BACK = '#2fae7c';
    bb.addGeometry(PRIM.sphere, M(...C0, 1.6, 1.5, 3.4, a, -t), GREEN);
    bb.addGeometry(PRIM.sphere, M(...at(C0, fwd, 0.2).map((q, i) => (i === 1 ? q - 0.25 : q)), 1.25, 1.2, 2.6, a, -t), '#e9efe4');
    const head = at(C0, fwd, 1.95);
    bb.addGeometry(PRIM.sphere, M(...head, 1.35, 1.3, 1.45, a, -t), BACK);
    bb.addGeometry(PRIM.sphere, M(...at(head, [0, -1, 0], 0.45).map((q, i) => (i === 2 ? q + Math.cos(a) * 0.35 : q)), 0.9, 0.6, 0.8, a, -t), '#c0264a');
    for (const s of [-1, 1]) bb.addGeometry(PRIM.sphere, M(...at(at(head, side, s * 0.58), fwd, 0.25), 0.22, 0.22, 0.22), '#111111');
    // el pico largo, casi horizontal, hacia la flor
    const t2 = 0.18, bdir = [Math.sin(a) * Math.cos(t2), Math.sin(t2), Math.cos(a) * Math.cos(t2)];
    const tip = at(head, bdir, 3.3);
    bb.addGeometry(PRIM.box, M(...at(head, bdir, 1.9), 0.16, 0.16, 2.6, a, -t2), '#2a2a2a');
    // la cola en abanico y las dos alas abiertas en V
    const tail = at(C0, fwd, -2.1);
    for (const s of [-1, 0, 1]) bb.addGeometry(PRIM.box, M(...at(tail, side, s * 0.35), 0.55, 0.1, 1.9, a + s * 0.28, -t + 0.2), '#16694e');
    for (const s of [-1, 1]) {
      const wc = at(at(C0, side, s * 2.3), [0, 1, 0], 0.9);
      bb.addGeometry(PRIM.box, M(...wc, 3.8, 0.12, 1.3, a, -0.2, s * 0.55), '#3c7f6f');
      bb.addGeometry(PRIM.box, M(...at(at(wc, side, s * 1.2), [0, 1, 0], 0.8), 2.2, 0.1, 0.9, a, -0.2, s * 0.85), '#4f9a86');
    }
    // la flor: su tallo desde el pedestal y la corola abierta hacia el pico
    const fl = at(tip, bdir, 1.0);
    const fx = fl[0], fz = fl[2];
    const gy = heightAt(fx, fz - 0.4);
    bb.addGeometry(PRIM.box, M(fx, (gy + fl[1]) / 2, fz - 0.4, 0.25, fl[1] - gy, 0.25), '#3a6b2e');
    for (const s of [-1, 1]) bb.addGeometry(PRIM.box, M(fx + s * 0.7, gy + (fl[1] - gy) * (s > 0 ? 0.4 : 0.6), fz - 0.4, 1.5, 0.1, 0.6, 0, 0, s * 0.4), '#4f8a3f');
    for (let k = 0; k < 5; k++) {
      const q = (k / 5) * Math.PI * 2;
      bb.addGeometry(PRIM.sphere, M(fx + Math.cos(q) * 0.7, fl[1] + Math.sin(q) * 0.7, fz + 0.3, 0.9, 0.9, 0.3), '#e8443a');
    }
    bb.addGeometry(PRIM.sphere, M(fx, fl[1], fz + 0.35, 0.5, 0.5, 0.4), '#f0b429');
    // el ave y la flor, a 1,6 veces su tamaño desde lo alto del pedestal (que se vea desde la avenida)
    const K = 1.6, py = y + 2.9, i0 = b.count;
    for (let i = 0; i < bb.pos.length; i += 3) b.pos.push(x + (bb.pos[i] - x) * K, py + (bb.pos[i + 1] - py) * K, z + (bb.pos[i + 2] - z) * K);
    b.nor.push(...bb.nor); b.col.push(...bb.col); b.uv.push(...bb.uv);
    for (const q of bb.idx) b.idx.push(q + i0);
    // la placa con el nombre y las luces del pedestal
    g.add(this.h.put(this.h.sign('COLIBRÍ', 2.6, 0.7, { bg: '#2d4f44', fg: '#ffffff', sub: 'VILLA CLUB' }), x, y + 1.7, z + 1.95, 0, 1));
    for (let k = 0; k < 4; k++) { const q = (k / 4) * Math.PI * 2 + Math.PI / 4; gl.addGeometry(PRIM.box, M(x + Math.cos(q) * 2.4, y + 0.6, z + Math.sin(q) * 2.4, 0.4, 0.2, 0.4), '#fff1c8'); }
    return this.pack(g, b, gl);
  }
}
