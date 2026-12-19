// La Joya y Villa del Rey (Daule) y sus vecinas de la Av. León Febres Cordero, en arte original (formas simplificadas,
// letreros con el nombre, sin logotipos). Cada etapa de La Joya (Diamante, Zafiro, Brillante, Rubí, Ónix…) y de
// Villa del Rey, y las urbanizaciones Bali, El Condado, Plaza Madeira y Vicrieel llevan su muro con las aberturas de
// sus calles y, en cada entrada desde la calle pública, la portada con el nombre, las plumas y la garita: el mismo
// modelo de La Aurora (src/aurora.js), con los colores de cada urbanización. El colegio Torremar con su cerramiento,
// su bloque de aulas, la cancha y la bandera; el camposanto Parque de la Paz con su cerramiento, la capilla y las
// filas de lápidas en el césped; y las plazas comerciales (Plaza Tía La Joya, el gimnasio Taurus, CC Plaza Design y,
// si OSM ya lo tiene, el CC Vivantino). Los contornos y puntos vienen de pipeline/lajoya.mjs (data/places.json →
// lajoya). Como en north.js, cada lugar se arma al acercarse y se libera al alejarse; los muros son sólidos desde
// el inicio. El cerro entre La Rioja y La Joya es relieve (pipeline/build-terrain.mjs, ?en=cerrolajoya).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { rng, pointIn, obx, frame, palm, tree, bench, lamp, parkedCar, flag } from './oeste.js';

// muro, remate, letrero y piedra de la portada de cada urbanización (colores originales)
const STYLE = {
  lj: { wall: '#efe9dc', cap: '#8b6b3e', band: '#5a3e6b', stone: '#e6ddc9', fg: '#fff8ea', urb: 'LA JOYA' },
  vr: { wall: '#f1ede4', cap: '#9a7b2f', band: '#6b1f2a', stone: '#e9e1cf', fg: '#fff4d6', urb: 'VILLA DEL REY' },
  bali: { wall: '#ece7da', cap: '#5f7a4a', band: '#2f5a3c', stone: '#e3dbc6', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  condado: { wall: '#f0ebe1', cap: '#7b5a3a', band: '#3d3a5c', stone: '#e5dfd2', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  madeira: { wall: '#f3efe6', cap: '#6d8796', band: '#24506b', stone: '#e8e4da', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  vicrieel: { wall: '#efeae2', cap: '#8a5d3b', band: '#5b3a24', stone: '#e6dccb', fg: '#ffffff', urb: 'URBANIZACIÓN' },
  paz: { wall: '#e9e6dc', cap: '#7d8a6a', band: '#3f5a3a', stone: '#dcd8cc', fg: '#ffffff', urb: 'CAMPOSANTO' },
  torremar: { wall: '#eef0ee', cap: '#2c5d8a', band: '#1d3f66', stone: '#e4e6e4', fg: '#ffffff', urb: 'UNIDAD EDUCATIVA BILINGÜE' },
};
const URB = { lj: 'La Joya', vr: 'Villa del Rey' };
const DESC = {
  lj: 'Etapas cerradas con muro y garita a lo largo del Vial 8, donde baja el puente Guayaquil–Daule: casas de dos pisos, canchas y piscinas en cada etapa.',
  vr: 'La urbanización vecina de La Joya, hacia el norte por la Av. León Febres Cordero: etapas cerradas con muro y garita.',
  bali: 'Urbanización cerrada junto a la Av. León Febres Cordero, con su club social, su cancha de fútbol, la de tenis y el estanque.',
  condado: 'El Condado (Urbanización Condado de Viconlinci), cerrada junto a la Av. León Febres Cordero, frente a La Joya.',
  madeira: 'Urbanización Plaza Madeira, de departamentos y casas, con canchas y piscina, junto a la Av. León Febres Cordero.',
  vicrieel: 'Urbanización Vicrieel junto a la Av. León Febres Cordero, cerca del colegio Torremar. (En OpenStreetMap su contorno figura como «Portón del Río».)',
};
// [clave del lugar, nombre, descripción, ?en=, letrero, subtítulo, alto, color, pisos]
const PLAZAS = [
  ['plazatia', 'Plaza Tía La Joya', 'La plaza comercial de La Joya con el supermercado y locales al frente del parqueadero.', ['plazatia', 'plazatialajoya', 'tialajoya'], 'PLAZA TÍA', 'LA JOYA', 8, '#2d5f8a', 1],
  ['taurus', 'Taurus GYM (La Joya)', 'El gimnasio de La Joya: la sala de máquinas con ventanales y el parqueadero al frente.', ['tauruslajoya', 'eltaurus'], 'TAURUS GYM', 'LA JOYA', 9, '#7a1f24', 2],
  ['design', 'CC Plaza Design', 'El centro comercial pequeño de la Av. León Febres Cordero, entre Bali y El Condado: locales en dos pisos.', ['plazadesign', 'ccplazadesign'], 'PLAZA DESIGN', 'CENTRO COMERCIAL', 8, '#3a3a3a', 2],
  ['vivantino', 'CC Vivantino', 'El centro comercial nuevo de La Joya, entre el Vial 8 y el Vial 1.', ['vivantino', 'ccvivantino'], 'VIVANTINO', 'CENTRO COMERCIAL', 12, '#5c4a2e', 2],
];
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];
const A = Aurora.prototype;

export class LaJoya {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.lajoya) || {};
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
    const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const e of S.etapas) {
      const st = STYLE[e.u] || STYLE.lj;
      // el muro es sólido desde el inicio (aunque todavía no se vea)
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      for (const G of gs) {
        const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2;
        for (const s of [-1, 1]) this.post(G.x + tx * s * half, G.z + tz * s * half, 1.8);
        if (!G.via) this.post(G.x + tx * (half + 3.2) - G.ox * 4, G.z + tz * (half + 3.2) - G.oz * 4, 3.2);
      }
      const spot = S.spots && S.spots[e.key];
      if (e.u === 'lj' || e.u === 'vr') {
        const urb = URB[e.u], vacia = e.calles < 40;
        const desc = `Etapa ${e.n} de ${urb} (Daule). ` + (vacia
          ? 'En OpenStreetMap todavía no tiene calles: las suyas son trazadas a mano dentro del muro.'
          : 'Calles cerradas con casas de dos pisos, su muro perimetral y la garita en la entrada.') + ' (El muro sigue el contorno de OSM y es aproximado.)';
        info(e.key, `${e.n} (${urb})`, desc, e.c[0], e.c[1], Math.min(e.r, 260), { short: e.n });
        const s = slug(e.n);
        if (spot) pos([s + slug(urb), s + 'lj', s], spot);
      } else if (DESC[e.u]) {
        info('lj-' + e.key, e.n, DESC[e.u] + ' (El muro sigue el contorno de OSM y es aproximado.)', e.c[0], e.c[1], Math.min(e.r, 320), { short: e.n, big: true });
      }
      const label = e.u === 'paz' ? 'PARQUE DE LA PAZ' : e.u === 'torremar' ? 'TORREMAR' : e.n.toUpperCase();
      north.site(e.key.startsWith('lj-') ? e.key : 'lj-' + e.key, e.c[0], e.c[1], e.r, () => this.etapa({ ...e, n: label }, gs, st));
    }
    // las urbanizaciones y lugares: su punto de partida en la entrada principal (o en su centro)
    const U = S.urbs || {};
    const at = (u) => U[u] && (U[u].g || U[u].c);
    for (const u of ['lj', 'vr']) if (U[u]) info(u === 'lj' ? 'lajoya' : 'villadelrey', u === 'lj' ? 'La Joya' : 'Villa del Rey', DESC[u], U[u].c[0], U[u].c[1], 700, { short: URB[u], big: true });
    pos(['lajoya', 'joya'], (S.pts && S.pts.vial8 && [S.pts.vial8.x, S.pts.vial8.z]) || at('lj'));
    pos(['villadelrey', 'villarey'], at('vr'));
    pos(['bali', 'urbanizacionbali'], at('bali'));
    pos(['elcondado', 'condado', 'condadodeviconlinci'], at('condado'));
    pos(['plazamadeira', 'madeira', 'plazamaderira'], at('madeira'));
    pos(['vicrieel', 'portondelrio'], at('vicrieel'));
    pos(['parquedelapaz', 'parquesdelapaz', 'camposanto'], at('paz'));
    pos(['torremar', 'colegiotorremar'], at('torremar'));

    // ---------- las plazas comerciales y el gimnasio ----------
    const FR = S.front || {};
    for (const [key, name, desc, keys, sign, sub, H, col, floors] of PLAZAS) {
      if (!S[key]) continue;
      const lot = (S.lots && S.lots[key]) || S[key];
      const f = frame(S[key], FR[key]), fl = frame(lot, FR[key]);
      this.solidOnce(key, S[key]);
      w.treeClear.push({ x: fl.cx, z: fl.cz, r: Math.max(fl.L, fl.D) * 0.6 });
      const r = Math.max(fl.L, fl.D) / 2 + 50;
      info('lj-' + key, name, desc, fl.cx, fl.cz, r, { short: name, big: true });
      north.site('lj-' + key, fl.cx, fl.cz, r + 60, () => this.plaza(key, f, lot, { sign, sub, H, col, floors }));
      pos(keys, this.startAt(key, f, lot));
    }
    // el Taurus de La Joya, si lo arma norte4.js (que arma todas las sedes de Taurus): solo su ?en=
    // (el mismo punto de partida que le da norte4.js, al frente del modelo y fuera del edificio)
    ((north.places.north4 || {}).taurus || []).forEach((t, i) => {
      if (t.x > -5180 && t.x < -1050 && t.z > -19990 && t.z < -15000) {
        const p = lm.pos['taurus' + (i + 1)];
        if (p) { for (const k of ['tauruslajoya', 'eltaurus']) if (!lm.pos[k]) lm.pos[k] = p; }
        else { const [fx, fz] = t.f || [0, 1]; pos(['tauruslajoya', 'eltaurus'], [t.x + fx * 30 + 25, t.z + fz * 30 + 25]); }
      }
    });
    // ---------- el colegio Torremar: el bloque de aulas y la cancha ----------
    if (S.colegio) {
      const f = frame(S.colegio, FR.colegio);
      this.solidOnce('colegio', S.colegio);
      const tor = S.etapas.find((e) => e.u === 'torremar');
      info('lj-torremar', 'Unidad Educativa Bilingüe Torremar', 'El colegio Torremar junto a la Av. León Febres Cordero: su cerramiento con la portada y la garita, el bloque de aulas con su corredor, la cancha y el asta con la bandera.', tor ? tor.c[0] : f.cx, tor ? tor.c[1] : f.cz, 200, { short: 'Torremar', big: true });
      north.site('lj-colegio', f.cx, f.cz, Math.max(f.L, f.D) + 120, () => this.colegio(f, S.cancha ? frame(S.cancha, FR.cancha) : null));
    }
    // ---------- el Parque de la Paz: la capilla y las lápidas ----------
    const paz = S.etapas.find((e) => e.u === 'paz');
    if (paz) {
      info('lj-parquedelapaz', 'Parque de la Paz', 'El camposanto de la Av. León Febres Cordero, frente a La Joya: un parque de césped con filas de lápidas planas, árboles, la capilla y su cerramiento con las entradas.', paz.c[0], paz.c[1], Math.min(paz.r, 400), { short: 'Parque de la Paz', big: true });
      if (S.capilla) this.solidOnce('capilla', S.capilla);
      north.site('lj-pazin', paz.c[0], paz.c[1], paz.r + 40, () => this.cementerio(paz));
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
  // un letrero con el nombre, sobre la fachada
  sign(g, f, text, wd, ht, opts, u, v, y) {
    const [x, z] = f.F(u, v);
    g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, f.nx, f.nz));
  }
  base(f) { return Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)))); }
  startAt(key, f, lot) {
    for (const v of [f.D / 2 + 14, f.D / 2 + 9, f.D / 2 + 22]) {
      const [x, z] = f.F(0, v);
      if (!pointIn(x, z, this.S[key]) && pointIn(x, z, lot)) return [x, z];
    }
    return f.F(0, f.D / 2 + 16);
  }

  // ---------- plaza comercial o gimnasio: el bloque con vitrinas, marquesina y el nombre; el parqueadero al frente ----------
  plaza(key, f, lot, St) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = this.base(f), v = f.D / 2, L = f.L, H = St.H;
    addPrism(b, this.h.ccw(this.S[key]), y - 0.3, y + H, '#efebe3', '#c8c4bc');
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 3, 0.12, '#7fa6bf');
    f.box(b, 0, v + 1.4, y + 3.6, L, 0.35, 2.8, St.col);
    if (St.floors === 2) { f.box(b, 0, v + 0.06, y + 4.6, L - 2, 2.4, 0.12, '#86a8bd'); f.box(b, 0, v + 0.9, y + 7.2, L, 0.3, 1.8, St.col); }
    // remate con el nombre
    f.box(b, 0, v - 0.2, y + H, Math.min(L * 0.55, 26), 2.2, 0.6, St.col);
    for (const s of [-1, 1]) f.box(b, (s * L) / 2 - s * 0.5, 0, y + H, 1, 0.6, f.D, St.col);
    this.sign(g, f, St.sign, Math.min(L * 0.5, 20), 1.6, { bg: St.col, fg: '#ffffff', sub: St.sub }, 0, v + 0.7, y + H + 1.1);
    // equipos en el techo
    const r = rng(key.length * 17 + 5);
    for (let k = 0; k < 4; k++) f.box(b, (r() - 0.5) * L * 0.6, (r() - 0.5) * f.D * 0.5, y + H, 2.4, 1.3, 1.6, '#bfc3c6');
    // palmeras, faroles y autos parqueados al frente (dentro del lote)
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 3), v + 5); palm(b, x, heightAt(x, z), z, 0.85); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 8), v + 18); lamp(b, gl, x, heightAt(x, z), z, 7); }
    const n = this.north.lowSpec ? 5 : 12;
    let k = 0;
    for (const vv of [v + 9, v + 15, v + 21]) for (let u = -L / 2 + 4; u < L / 2 - 3 && k < n; u += 3.1) {
      if (r() < 0.45) continue;
      const [x, z] = f.F(u, vv);
      if (!pointIn(x, z, lot) || pointIn(x, z, this.S[key])) continue;
      parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[Math.floor(r() * CARS.length)]);
      k++;
    }
    return this.pack(g, b, gl);
  }

  // ---------- Torremar: el bloque de aulas de dos pisos con su corredor, la cancha y la bandera ----------
  colegio(f, fc) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = this.base(f), v = f.D / 2, TR = STYLE.torremar.band;
    addPrism(b, this.h.ccw(this.S.colegio), y - 0.3, y + 7.6, '#eef0ee', '#b6b8b6');
    for (const hh of [3.6, 7.2]) f.box(b, 0, v + 0.9, y + hh, f.L, 0.25, 1.8, TR);
    for (let k = 0; k <= Math.round(f.L / 6); k++) f.box(b, -f.L / 2 + (k * f.L) / Math.round(f.L / 6), v + 1.7, y, 0.3, 7.2, 0.3, '#e6e8e6');
    f.box(b, 0, 0, y + 7.6, f.L + 0.6, 0.5, f.D + 0.6, TR);
    this.sign(g, f, 'TORREMAR', Math.min(f.L * 0.35, 14), 1.3, { bg: TR, fg: '#ffffff', sub: 'UNIDAD EDUCATIVA BILINGÜE' }, 0, v + 0.3, y + 6);
    const [fx, fz] = f.F(-f.L / 2 + 5, v + 6);
    flag(b, fx, heightAt(fx, fz), fz, 10, f.nx, f.nz, 'ec');
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F((k * f.L) / 5, v + 5); tree(b, x, heightAt(x, z), z, 0.8); }
    if (fc) {
      // la cancha de fútbol: el césped con sus líneas y los dos arcos
      const yc = this.base(fc) + 0.05;
      addPrism(b, this.h.ccw(this.S.cancha), yc, yc + 0.08, '#4f8a3f', '#4f8a3f', { windows: false });
      fc.box(b, 0, 0, yc + 0.08, 0.2, 0.03, fc.D - 4, '#f4f4f0');
      for (const s of [-1, 1]) {
        fc.box(b, s * (fc.L / 2 - 2), 0, yc + 0.08, 0.2, 0.03, fc.D - 4, '#f4f4f0');
        fc.box(b, s * (fc.L / 2 - 2.2), 0, yc, 0.2, 2.2, 6, '#ffffff');
      }
      for (const s of [-1, 1]) fc.box(b, 0, s * (fc.D / 2 - 2), yc + 0.08, fc.L - 4, 0.03, 0.2, '#f4f4f0');
    }
    return this.pack(g, b, gl);
  }

  // ---------- Parque de la Paz: las filas de lápidas planas, árboles, bancas y la capilla ----------
  cementerio(e) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), S = this.S, T = S.tumbas || { p: [], a: 0 };
    const ca = T.a, ux = Math.cos(ca), uz = Math.sin(ca), low = this.north.lowSpec;
    const r = rng(9091);
    const step = low ? 4 : 2;
    for (let i = 0; i + 1 < T.p.length; i += step) {
      const x = T.p[i], z = T.p[i + 1], y = heightAt(x, z);
      const k = (i / 2) % 17;
      if (k === 0) { tree(b, x, y, z, 0.9 + r() * 0.3, '#4c8a3a'); continue; }
      if (k === 8 && !low) { bench(b, x, y, z, ca); continue; }
      // una fila de tres lápidas planas de piedra en el césped, a lo largo del parque
      for (let q = -1; q <= 1; q++) obx(b, x + ux * q * 2.4, y + 0.02, z + uz * q * 2.4, 1.1, 0.12, 2, ca, q ? '#cfcac0' : '#d9d4ca');
    }
    if (S.capilla) {
      // la capilla: nave blanca con techo a dos aguas oscuro y la cruz al frente
      const f = frame(S.capilla, S.front && S.front.capilla), y = this.base(f), v = f.D / 2;
      addPrism(b, this.h.ccw(S.capilla), y - 0.3, y + 6.5, '#f3f1ea', '#5a4a3c');
      f.box(b, 0, 0, y + 6.5, f.L + 0.8, 1.4, f.D * 0.7, '#5a4a3c');
      f.box(b, 0, 0, y + 7.9, f.L + 0.8, 0.9, f.D * 0.35, '#5a4a3c');
      f.box(b, 0, v + 0.07, y, 3, 3.6, 0.12, '#6b4a32');
      f.box(b, 0, v + 2.5, y, 0.35, 9, 0.35, '#e9e6dc');
      f.box(b, 0, v + 2.5, y + 7, 2.6, 0.35, 0.35, '#e9e6dc');
      for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 + 3), v + 3); lamp(b, gl, x, heightAt(x, z), z, 4); }
      this.sign(g, f, 'PARQUE DE LA PAZ', Math.min(f.L * 0.8, 12), 1, { bg: STYLE.paz.band, fg: '#ffffff', sub: 'CAPILLA' }, 0, v + 0.2, y + 4.3);
    }
    return this.pack(g, b, gl);
  }
}
