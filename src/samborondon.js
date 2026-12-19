// Los primeros kilómetros de la vía a Samborondón (La Puntilla, Entre Ríos y hasta el km 6,5), en arte original:
// formas simplificadas y letreros con el nombre, sin logotipos. Riocentro Entre Ríos, Las Terrazas, Village Plaza,
// el Samborondón Business Center, La Piazza, La Torre, Bocca, el Teatro Sánchez Aguilar, Arcos Plaza, la Clínica
// Kennedy Samborondón, los colegios CENU, IPAC, La Moderna y Liceo Panamericano, la UEES, Alhambra, Marbol,
// Plaza Navona y Plaza Lagos. Los lotes y las huellas vienen de OpenStreetMap (data/places.json → sambo): donde OSM
// tiene los edificios se levantan tal cual; donde solo tiene el lote, el edificio va al fondo con el parqueadero
// al frente. Como en celeste.js, cada lugar se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { ambSpot } from './ambulance.js';
import { rng, cen, pointIn, frame, palm, tree, bench, lamp, parkedCar, flag } from './oeste.js';

const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];

// [clave en places.sambo, nombre, descripción, ?en=, forma, nombre corto]
const SPEC = [
  ['riocentro', 'Riocentro Entre Ríos', 'El centro comercial grande de Entre Ríos, en la Av. Samborondón: dos pisos de tiendas y restaurantes con el parqueadero alrededor.', ['riocentroentrerios', 'riocentrosamborondon'], 'mall', 'Riocentro Entre Ríos'],
  ['terrazas', 'Las Terrazas', 'El centro de locales de La Puntilla junto a la Av. Río Esmeraldas, frente al Teatro Sánchez Aguilar: dos pisos con terrazas.', ['lasterrazas', 'terrazas'], 'mall', 'Las Terrazas'],
  ['village', 'Village Plaza', 'La plaza de locales y restaurantes de la Av. Samborondón, junto a la Clínica Kennedy.', ['villageplaza', 'village'], 'mall', 'Village Plaza'],
  ['business', 'Samborondón Business Center', 'Las oficinas y locales de La Puntilla, en el lote largo junto al Teatro Sánchez Aguilar.', ['businesscenter', 'samborondonbusinesscenter', 'sbc'], 'office', 'Business Center'],
  ['piazza', 'La Piazza Samborondón', 'El centro comercial de La Puntilla junto a la Av. Samborondón: portales y locales alrededor del parqueadero.', ['piazzasamborondon', 'lapiazzasamborondon', 'lapiazzapuntilla'], 'cluster', 'La Piazza'],
  ['torre', 'La Torre', 'El centro comercial de La Puntilla en la Av. Samborondón, junto a Bocca.', ['latorre', 'cclatorre'], 'cluster', 'La Torre'],
  ['bocca', 'Bocca', 'La plaza de locales y restaurantes de La Puntilla junto a La Torre, en la Av. Samborondón.', ['bocca', 'ccbocca'], 'mall', 'Bocca'],
  ['teatro', 'Teatro Sánchez Aguilar', 'El teatro de Samborondón en la Av. Río Esmeraldas, frente a Las Terrazas: la sala, la caja alta del escenario y el vestíbulo de vidrio.', ['sanchezaguilar', 'teatrosanchezaguilar'], 'theater', 'Teatro Sánchez Aguilar'],
  ['arcos', 'Arcos Plaza', 'La torre del hotel de Arcos Plaza en la Av. Los Arcos y la Av. Samborondón. (La huella es la del hotel en OpenStreetMap; la altura es aproximada.)', ['arcosplaza', 'losarcosplaza'], 'tower', 'Arcos Plaza'],
  ['kennedy', 'Clínica Kennedy Samborondón', 'El hospital de Entre Ríos: sus tres torres de consultorios y hospitalización y la entrada de emergencia, donde espera la ambulancia.', ['kennedysamborondon', 'clinicakennedysamborondon'], 'hospital', 'Kennedy Samborondón'],
  ['cenu', 'CENU (Centro Educativo Naciones Unidas)', 'El colegio de La Puntilla junto a la Av. Samborondón, con su asta y la bandera.', ['cenu', 'colegiocenu'], 'school', 'CENU'],
  ['ipac', 'IPAC', 'El colegio de La Puntilla junto al CENU, en la Av. Samborondón, con su asta y la bandera.', ['ipac', 'colegioipac'], 'school', 'IPAC'],
  ['uees', 'Universidad Espíritu Santo (UEES)', 'El campus de la UEES en el km 2,5 de la vía a Samborondón: los edificios de las facultades y, al lado, el complejo deportivo con sus canchas y la piscina.', ['uees', 'universidadespiritusanto'], 'campus', 'UEES'],
  ['alhambra', 'Alhambra', 'El centro comercial del km 2,5 de la vía a Samborondón, cerca de la UEES: locales bajo portales de arcos.', ['alhambra', 'ccalhambra'], 'mall', 'Alhambra'],
  ['moderna', 'Unidad Educativa La Moderna', 'El colegio cerca de la UEES, en la vía a Samborondón, con su asta y la bandera.', ['lamoderna', 'colegiolamoderna'], 'school', 'La Moderna'],
  ['marbol', 'Marbol', 'La plaza de locales del km 3 de la vía a Samborondón.', ['marbol', 'ccmarbol'], 'mall', 'Marbol'],
  ['liceo', 'Liceo Panamericano', 'El colegio del km 3,5 de la vía a Samborondón, con su asta y la bandera.', ['liceopanamericano', 'liceosamborondon'], 'school', 'Liceo Panamericano'],
  ['navona', 'Plaza Navona', 'El centro de locales y restaurantes del km 4,5 de la vía a Samborondón, de muros claros y techos de teja.', ['plazanavona', 'navona'], 'cluster', 'Plaza Navona'],
  ['lagos', 'Plaza Lagos Town Center', 'Los locales, restaurantes y oficinas del km 6,5 de la vía a Samborondón, entre jardines y caminos.', ['plazalagos', 'plazalagostowncenter'], 'cluster', 'Plaza Lagos'],
];
// los colores son originales (no los de las marcas)
const STYLE = {
  riocentro: { H: 13, wall: '#ece8e0', trim: '#2f6f6a', glass: '#7fa9c6', sign: 'RIOCENTRO ENTRE RÍOS', sub: 'CENTRO COMERCIAL', floors: 2 },
  terrazas: { H: 8, wall: '#f1e7d6', trim: '#a0522d', glass: '#86a8bd', sign: 'LAS TERRAZAS', sub: 'LOCALES', floors: 2, terraces: true },
  village: { H: 8, wall: '#f4efe6', trim: '#5b6d3a', glass: '#7d9fb4', sign: 'VILLAGE PLAZA', sub: 'LOCALES Y RESTAURANTES', floors: 2 },
  bocca: { H: 7, wall: '#efe9e1', trim: '#7d2e3a', glass: '#86a8bd', sign: 'BOCCA', sub: 'LOCALES' },
  alhambra: { H: 8, wall: '#f0e2c8', trim: '#9c4a2f', glass: '#86a8bd', sign: 'ALHAMBRA', sub: 'CENTRO COMERCIAL', arches: true },
  marbol: { H: 8, wall: '#f2f2ee', trim: '#3f7d4e', glass: '#7fa9c6', sign: 'MARBOL', sub: 'LOCALES', floors: 2 },
  business: { H: 17, wall: '#dfe6ea', trim: '#24405a', glass: '#4f86ad', sign: 'SAMBORONDÓN BUSINESS CENTER', sub: 'OFICINAS Y LOCALES' },
  cenu: { H: 10.5, wall: '#f1efe8', trim: '#1d4e89', sign: 'CENU', sub: 'CENTRO EDUCATIVO NACIONES UNIDAS' },
  ipac: { H: 10.5, wall: '#f2ede4', trim: '#7a1e2c', sign: 'IPAC', sub: 'UNIDAD EDUCATIVA' },
  moderna: { H: 10.5, wall: '#eff1ea', trim: '#2d6a4f', sign: 'LA MODERNA', sub: 'UNIDAD EDUCATIVA' },
  liceo: { H: 10.5, wall: '#f3f1ea', trim: '#0b3d91', sign: 'LICEO PANAMERICANO', sub: 'SAMBORONDÓN' },
};
// los grupos de huellas de OSM: alto de los edificios grandes y de los chicos (sin pisos en OSM)
const CL = {
  piazza: { H: 9, h: 6, wall: '#efd9b6', roof: '#c7b79c', trim: '#a5532f', sign: 'LA PIAZZA', sub: 'SAMBORONDÓN', arcade: true },
  torre: { H: 13, h: 8, wall: '#f0ede6', roof: '#c3c0b8', trim: '#33536e', sign: 'LA TORRE', sub: 'CENTRO COMERCIAL' },
  navona: { H: 8, h: 6, wall: '#efd9b6', roof: '#b0502e', trim: '#8b4a2b', sign: 'PLAZA NAVONA', sub: 'LOCALES Y RESTAURANTES', arcade: true },
  lagos: { H: 8, h: 6, wall: '#ebe6dc', roof: '#bdb7ab', trim: '#3d5a40', sign: 'PLAZA LAGOS', sub: 'TOWN CENTER' },
  uees: { H: 13, h: 9, wall: '#efeae0', roof: '#c6c0b4', trim: '#7b1d2b', sign: 'UEES', sub: 'UNIVERSIDAD ESPÍRITU SANTO' },
  kennedy: { H: 12, h: 8, wall: '#f3f4f6', roof: '#c9ccd0', trim: '#2b6cb0', sign: 'CLÍNICA KENNEDY', sub: 'SAMBORONDÓN' },
};

export class Samborondon {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.sambo) || {};
    this.S = S; this.w = w; this.fr = {};
    const FR = (this.FR = S.front || {}), BL = S.bl || {};
    this.osm = new Set(S.osm || []);
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // main.js pone al jugador 25 m al este y 25 m al sur del punto de ?en=
    const pos = (keys, p) => { for (const k of keys) if (!lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });

    for (const [key, name, desc, keys, kind, short] of SPEC) {
      if (!S[key]) continue;
      const lot = (S.lots && S.lots[key]) || S[key];
      const f = (this.fr[key] = frame(S[key], FR[key]));
      const fl = frame(lot, FR[key]);
      const bl = BL[key];
      // lo sólido: las huellas de OSM del grupo, o el edificio
      if (bl && bl.length) bl.forEach((o, i) => this.solidOnce(key + i, o.p));
      else this.solidOnce(key, S[key]);
      // el frente del lugar: el edificio más grande del grupo, o el edificio
      const big = bl && bl.length ? bl.reduce((a, o) => (o.a > a.a ? o : a)) : null;
      const fb = big ? frame(big.p, FR[key]) : f;
      this.fr[key + ':b'] = fb;
      w.treeClear.push({ x: fl.cx, z: fl.cz, r: Math.max(fl.L, fl.D) * 0.6 });
      const r = Math.max(fl.L, fl.D) / 2 + 50;
      info('sb-' + key, name, desc, fl.cx, fl.cz, r, { short, big: kind !== 'school' });
      north.site('sb-' + key, fl.cx, fl.cz, r + 60, () => this.build(key, kind, f, fb, fl));
      pos(keys, this.startAt(key, fb, lot));
    }
    // el edificio de locales de Arcos Plaza, junto al hotel
    if (S.arcosmall) this.solidOnce('arcosmall', S.arcosmall);
    // el complejo deportivo de la UEES: lo sólido son sus dos edificios
    (BL.ueesdep || []).forEach((o, i) => this.solidOnce('ueesdep' + i, o.p));
    if (S.lots && S.lots.ueesdep) {
      const f = frame(S.lots.ueesdep);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('sb-ueesdep', 'Complejo deportivo de la UEES', 'Las canchas de fútbol, la piscina y los camerinos de la Universidad Espíritu Santo, junto al campus.', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 40, { short: 'Deportes UEES' });
      north.site('sb-ueesdep', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 100, () => this.sports(f));
      pos(['ueesdeportes', 'complejouees'], f.F(0, f.D / 2 + 10));
    }
    for (const [k, p] of Object.entries(S.spots || {})) pos([k], [p.x, p.z]);
    // la ambulancia de la Clínica Kennedy Samborondón (sin cruz: solo el letrero de emergencia)
    const A = S.amb && S.amb.kennedy;
    if (A) ambSpot(A.x, A.z, A.h, 'Kennedy Samborondón');
  }

  // el punto de ?en=: delante de la fachada, dentro del lote si se puede, y fuera de los edificios
  startAt(key, fb, lot) {
    const bl = (this.S.bl && this.S.bl[key]) || [];
    const free = (x, z) => (bl.length ? !bl.some((o) => pointIn(x, z, o.p)) : !pointIn(x, z, this.S[key]));
    for (const v of [fb.D / 2 + 14, fb.D / 2 + 9, fb.D / 2 + 22, fb.D / 2 + 30]) {
      const [x, z] = fb.F(0, v);
      if (free(x, z) && pointIn(x, z, lot)) return [x, z];
    }
    return fb.F(0, fb.D / 2 + 16);
  }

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
    for (const [text, wd, ht, opts, x, y, z, nx, nz] of this._signs) g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, nx, nz));
    this.__signs = [];
    return g;
  }
  sign2(f, text, wd, ht, opts, u, v, y, back = false) {
    const [x, z] = f.F(u, v), s = back ? -1 : 1;
    this._signs.push([text, wd, ht, opts, x, y, z, f.nx * s, f.nz * s]);
  }
  get _signs() { return (this.__signs = this.__signs || []); }
  base(f) { return Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)))); }

  build(key, kind, f, fb, fl) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = this.base(kind === 'cluster' || kind === 'campus' || kind === 'hospital' ? fl : f);
    if (kind === 'mall') this.mall(key, f, y, b, bw, gl);
    else if (kind === 'office') this.office(key, f, y, b, bw, gl);
    else if (kind === 'school') this.school(key, f, y, b, bw, gl);
    else if (kind === 'theater') this.theater(f, y, b, bw, gl);
    else if (kind === 'tower') this.tower(f, y, b, bw, gl);
    else this.cluster(key, kind, fb, fl, y, b, bw, gl);
    this.parking(key, kind === 'school' ? f : fb, y, b);
    return this.pack(g, b, bw, gl);
  }
  // autos parqueados frente a la fachada: dentro del lote y fuera de los edificios
  parking(key, f, y, b) {
    const S = this.S, lot = S.lots && S.lots[key], bl = (S.bl && S.bl[key]) || [], r = rng(key.length * 31 + 7);
    const n = this.north.lowSpec ? 6 : 16;
    const inB = (x, z) => bl.some((o) => pointIn(x, z, o.p)) || (!bl.length && pointIn(x, z, S[key]));
    let k = 0;
    for (const v of [f.D / 2 + 9, f.D / 2 + 15, f.D / 2 + 21]) for (let u = -f.L / 2 + 4; u < f.L / 2 - 3 && k < n; u += 3.1) {
      if (r() < 0.45) continue;
      const [x, z] = f.F(u, v);
      if (lot ? !pointIn(x, z, lot) : v > f.D / 2 + 10) continue;
      if (inB(x, z)) continue;
      parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[Math.floor(r() * CARS.length)]);
      k++;
    }
  }
  // alero de entrada con dos columnas y luces
  canopy(f, b, gl, u, y, w, h, col) {
    const v = f.D / 2;
    f.box(b, u, v + 2.4, y + h, w, 0.4, 4.8, col);
    for (const s of [-1, 1]) f.box(b, u + (s * w) / 2 - s * 0.3, v + 4.4, y, 0.35, h, 0.35, '#e8e6e0');
    for (const s of [-1, 1]) f.box(gl, u + (s * w) / 4, v + 2.4, y + h - 0.1, 0.8, 0.1, 0.8, '#fff1c8');
  }
  roofUnits(key, f, y, b, n) {
    const r = rng(key.length * 13 + 3);
    for (let k = 0; k < (this.north.lowSpec ? Math.min(2, n) : n); k++) f.box(b, (r() - 0.5) * f.L * 0.6, (r() - 0.5) * f.D * 0.5, y, 2.4, 1.3, 1.6, '#bfc3c6');
  }

  // ---------- centro comercial: vitrinas, marquesina, remate con el nombre y el alero de entrada ----------
  mall(key, f, y, b, bw, gl) {
    const St = STYLE[key], H = St.H, v = f.D / 2, L = f.L;
    if (St.terraces) {
      // el segundo piso retranqueado: la terraza corrida con baranda sobre el primero
      addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + 4.2, St.wall, '#c9c2b4');
      addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v - 4.5)), y + 4.2, y + H, St.wall, '#c9c6bf');
      f.box(b, 0, v - 0.1, y + 4.2, L, 1.1, 0.12, '#e8e2d6');
      f.box(b, 0, v - 2.2, y + 4.25, L - 1, 0.05, 4.2, '#b9875f');
      for (let k = -2; k <= 2; k++) { const [x, z] = f.F((k * L) / 5.5, v - 1.6); b.addGeometry(PRIM.cyl8, M(x, y + 4.75, z, 1.2, 1, 1.2), '#8a6a4a'); tree(b, x, y + 5.2, z, 0.35, '#5c9a45'); }
      f.box(b, 0, v - 4.44, y + 4.7, L - 2, 2.6, 0.12, St.glass);
    } else addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + H, St.wall, '#c9c6bf');
    // vitrinas y marquesina del primer piso
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 3, 0.12, St.glass);
    if (St.arches) {
      // portal de arcos al frente
      const n = Math.max(6, Math.round(L / 5));
      for (let k = 0; k <= n; k++) f.box(b, -L / 2 + (k * L) / n, v + 3, y, 0.8, 4, 0.8, '#f4e6cc');
      f.box(b, 0, v + 3, y + 4, L + 0.8, 0.8, 0.9, '#f4e6cc');
      for (let k = 0; k < n; k++) f.box(b, -L / 2 + ((k + 0.5) * L) / n, v + 3, y + 3.2, L / n - 1.4, 0.8, 0.85, '#f4e6cc');
      f.box(b, 0, v + 1.5, y + 4.8, L + 0.8, 0.3, 3.4, St.trim);
    } else f.box(b, 0, v + 1.4, y + 3.6, L, 0.35, 2.8, St.trim);
    if (St.floors === 2 && !St.terraces) {
      f.box(b, 0, v + 0.06, y + 4.8, L - 2, 2.6, 0.12, St.glass);
      f.box(b, 0, v + 1.0, y + 7.6, L, 0.3, 2, St.trim);
    }
    // el remate de la fachada con el nombre
    f.box(b, 0, v - 0.2, y + H, Math.min(L * 0.5, 30), 2.4, 0.6, St.trim);
    for (const s of [-1, 1]) f.box(b, (s * L) / 2 - s * 0.5, 0, y + H, 1, 0.7, f.D, St.trim);
    this.canopy(f, b, gl, 0, y, Math.min(10, L * 0.25), 4.2, St.trim);
    this.sign2(f, St.sign, Math.min(L * 0.45, 24), 1.7, { bg: St.trim, fg: '#ffffff', sub: St.sub }, 0, v + 0.7, y + H + 1.2);
    this.roofUnits(key, f, y + H, b, L > 80 ? 8 : 4);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x, z] = f.F(s * (L / 2 - 3 - k * 9), v + 5.5); palm(b, x, heightAt(x, z), z, 0.85); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 8), v + 19); lamp(b, gl, x, heightAt(x, z), z, 7); }
  }

  // ---------- Samborondón Business Center: un bloque de oficinas de vidrio sobre la planta de locales ----------
  office(key, f, y, b, bw, gl) {
    const St = STYLE[key], L = f.L, v = f.D / 2, H = St.H;
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + 4.5, '#eef0ef', '#bfc4c6');
    addPrism(bw, this.h.ccw(f.rect(-L / 2 + 1, L / 2 - 1, -v + 1, v - 1)), y + 4.5, y + H, St.wall, '#a9b1b6');
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 3.2, 0.12, '#7fa9c6');
    f.box(b, 0, v + 1.3, y + 4.1, L, 0.3, 2.6, St.trim);
    // franjas de vidrio azul y el remate
    const n = Math.max(3, Math.round(L / 9));
    for (let k = 0; k < n; k++) f.box(b, -L / 2 + 1 + ((k + 0.5) * (L - 2)) / n, v - 0.95, y + 5, (L - 2) / n - 1.6, H - 5.5, 0.1, St.glass);
    f.box(b, 0, 0, y + H, L - 1.4, 0.7, f.D - 1.4, St.trim);
    this.sign2(f, St.sign, Math.min(L * 0.5, 22), 1.4, { bg: St.trim, fg: '#ffffff', sub: St.sub }, 0, v - 0.6, y + H - 1.4);
    this.canopy(f, b, gl, 0, y, 8, 3.8, St.trim);
    this.roofUnits(key, f, y + H + 0.7, b, 4);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x, z] = f.F(s * (L / 2 - 4 - k * 10), v + 5); palm(b, x, heightAt(x, z), z, 0.85); }
  }

  // ---------- colegio: el bloque de aulas con su corredor, el asta con la bandera y la portada ----------
  school(key, f, y, b, bw, gl) {
    const St = STYLE[key], v = f.D / 2;
    addPrism(bw, this.h.ccw(f.rect(-f.L / 2, f.L / 2, -v, v)), y - 0.3, y + St.H, St.wall, '#b6b0a4');
    for (const hh of [3.6, 7.2]) f.box(b, 0, v + 0.9, y + hh, f.L, 0.25, 1.8, St.trim);
    f.box(b, 0, 0, y + St.H, f.L + 0.6, 0.5, f.D + 0.6, St.trim);
    // la portada con el nombre, delante de la fachada
    const ev = v + 12, ey = heightAt(...f.F(0, ev));
    for (const s of [-1, 1]) f.box(b, s * 5, ev, ey, 1.4, 4.6, 1.4, St.wall);
    f.box(b, 0, ev, ey + 4.6, 12, 1.4, 1.6, St.trim);
    const sw = Math.min(11, Math.max(4, St.sign.length * 0.6));
    this.sign2(f, St.sign, sw, 1, { bg: St.trim, fg: '#ffffff', sub: St.sub }, 0, ev + 0.85, ey + 5.3);
    this.sign2(f, St.sign, sw, 1, { bg: St.trim, fg: '#ffffff', sub: St.sub }, 0, ev - 0.85, ey + 5.3, true);
    // el letrero del nombre sobre el bloque
    this.sign2(f, St.sign, Math.min(f.L * 0.4, 16), 1.3, { bg: St.trim, fg: '#ffffff' }, 0, v + 0.3, y + St.H - 1.6);
    const [fx, fz] = f.F(-f.L / 2 + 6, v + 6);
    flag(b, fx, heightAt(fx, fz), fz, 10, f.nx, f.nz, 'ec');
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F((k * f.L) / 5, v + 4); tree(b, x, heightAt(x, z), z, 0.8, '#4f8a3f'); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * 8, ev + 2); lamp(b, gl, x, heightAt(x, z), z, 5); }
  }

  // ---------- Teatro Sánchez Aguilar: la sala, la caja alta del escenario y el vestíbulo de vidrio ----------
  theater(f, y, b, bw, gl) {
    const L = f.L, D = f.D, v = D / 2, TRIM = '#6b2d3c';
    addPrism(bw, this.h.ccw(this.S.teatro), y - 0.3, y + 11, '#e7e2d8', '#b9b4aa');
    // la caja del escenario, hacia el fondo
    f.box(b, 0, -v * 0.35, y + 11, L * 0.5, 9, D * 0.4, '#d8d2c6');
    f.box(b, 0, -v * 0.35, y + 20, L * 0.5 + 0.4, 0.5, D * 0.4 + 0.4, TRIM);
    // el vestíbulo de vidrio al frente, con su alero
    f.box(b, 0, v - 2.1, y, L * 0.72, 8.5, 4.4, '#7fa6bf');
    f.box(b, 0, v + 1.6, y + 8.5, L * 0.8, 0.5, 4, TRIM);
    for (const s of [-1, 1]) f.box(b, s * L * 0.38, v + 3.2, y, 0.4, 8.5, 0.4, '#e8e6e0');
    for (let k = -2; k <= 2; k++) f.box(gl, (k * L) / 7, v + 1.6, y + 8.4, 0.9, 0.1, 0.9, '#fff1c8');
    this.sign2(f, 'TEATRO SÁNCHEZ AGUILAR', Math.min(L * 0.6, 20), 1.5, { bg: TRIM, fg: '#ffffff', sub: 'SAMBORONDÓN' }, 0, v + 3.7, y + 9.7);
    // la plaza de entrada con bancas y árboles
    for (let k = -2; k <= 2; k++) {
      const [x, z] = f.F((k * L) / 5, v + 9);
      if (k) tree(b, x, heightAt(x, z), z, 0.85, '#4f8a3f');
      const [bx, bz] = f.F((k * L) / 5 + 2.5, v + 9);
      bench(b, bx, heightAt(bx, bz), bz, f.a);
    }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 2), v + 7); lamp(b, gl, x, heightAt(x, z), z, 5); }
  }

  // ---------- Arcos Plaza: la torre del hotel sobre su huella, con bandas de vidrio y el remate ----------
  tower(f, y, b, bw, gl) {
    const L = f.L, D = f.D, v = D / 2, H = this.north.lowSpec ? 34 : 40, TRIM = '#3a4c5e';
    addPrism(bw, this.h.ccw(this.S.arcos), y - 0.3, y + 6, '#efece6', '#c2bfb8');
    addPrism(bw, this.h.ccw(f.rect(-L / 2 + 1.5, L / 2 - 1.5, -v + 1.5, v - 1.5)), y + 6, y + H, '#e6e3dc', '#aeb3b6');
    for (let fl = 9; fl < H - 1; fl += 3.2) for (const s of [-1, 1]) f.box(b, 0, s * (v - 1.45), y + fl, L - 3.2, 1.3, 0.08, '#5d86a3');
    f.box(b, 0, 0, y + H, L - 2.4, 1.6, D - 2.4, TRIM);
    f.box(b, 0, v + 0.1, y + 0.4, L - 2, 3.6, 0.12, '#7fa6bf');
    this.canopy(f, b, gl, 0, y, Math.min(12, L * 0.4), 5, TRIM);
    this.sign2(f, 'ARCOS PLAZA', Math.min(L * 0.55, 14), 1.8, { bg: TRIM, fg: '#ffffff' }, 0, v - 1.2, y + H - 1.6);
    this.sign2(f, 'ARCOS PLAZA', 9, 1.2, { bg: TRIM, fg: '#ffffff', sub: 'HOTEL' }, 0, v + 4.9, y + 5.9);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x, z] = f.F(s * (L / 2 - 2 - k * 8), v + 6); palm(b, x, heightAt(x, z), z, 0.9); }
    // los locales de Arcos Plaza, pegados al hotel: dos pisos con su remate y el nombre hacia la calle
    const A = this.S.arcosmall;
    if (A) {
      const fm = frame(A, this.FR.arcosmall || this.FR.arcos), ym = Math.min(y, this.base(fm)), vm = fm.D / 2;
      addPrism(bw, this.h.ccw(A), ym - 0.3, ym + 10, '#efe9df', '#c6c2ba');
      addPrism(b, this.h.ccw(A), ym + 10, ym + 10.7, TRIM, '#c6c2ba', { windows: false });
      fm.box(b, 0, vm + 0.06, ym + 0.4, fm.L - 4, 3.2, 0.12, '#7fa6bf');
      fm.box(b, 0, vm + 1.3, ym + 3.8, fm.L - 2, 0.35, 2.6, TRIM);
      this.sign2(fm, 'ARCOS PLAZA', Math.min(fm.L * 0.4, 16), 1.6, { bg: TRIM, fg: '#ffffff', sub: 'LOCALES' }, 0, vm + 0.3, ym + 8.2);
      this.roofUnits('arcosmall', fm, ym + 10.7, b, 5);
    }
  }

  // ---------- grupos de huellas de OSM: plazas, el campus de la UEES y la Clínica Kennedy ----------
  cluster(key, kind, fb, fl, y, b, bw, gl) {
    const S = this.S, St = CL[key], bl = S.bl[key] || [], low = this.north.lowSpec;
    for (const o of bl) {
      const H = o.lv ? o.lv * 3.6 + 0.4 : o.a >= 1200 ? St.H : St.h;
      const ring = this.h.ccw(o.p);
      addPrism(bw, ring, y - 0.3, y + H, St.wall, St.roof);
      // el remate de color
      addPrism(b, ring, y + H, y + H + 0.6, St.trim, St.roof, { windows: false });
      if (St.arcade && o.a >= 400) {
        // portal al frente del edificio: columnas y la cubierta de teja
        const f = frame(o.p, this.FR[key]), n = Math.max(4, Math.round(f.L / 5));
        for (let k = 0; k <= n; k++) f.box(b, -f.L / 2 + (k * f.L) / n, f.D / 2 + 2.6, y, 0.7, 3.8, 0.7, '#f4e6cc');
        f.box(b, 0, f.D / 2 + 1.4, y + 3.8, f.L + 0.7, 0.35, 3.2, St.roof === '#b0502e' ? St.roof : St.trim);
      }
    }
    const v = fb.D / 2;
    if (kind === 'hospital') this.hospital(fb, y, b, gl);
    else {
      this.canopy(fb, b, gl, 0, y, Math.min(10, fb.L * 0.3), 4.2, St.trim);
      const H = bl.length ? Math.max(...bl.map((o) => (o.lv ? o.lv * 3.6 + 0.4 : o.a >= 1200 ? St.H : St.h))) : St.H;
      this.sign2(fb, St.sign, Math.min(fb.L * 0.45, 18), 1.6, { bg: St.trim, fg: '#ffffff', sub: St.sub }, 0, v + 0.4, y + Math.min(H, 9) - 1.8);
    }
    // jardines del lote (parques de OSM): el césped y unos árboles
    for (const p of (S.green && S.green[key]) || []) {
      addPrism(b, this.h.ccw(p), y, y + 0.08, '#6f9a4f', '#6f9a4f', { windows: false });
      const [cx, cz] = cen(p), r = rng(p.length);
      for (let k = 0; k < (low ? 2 : 5); k++) {
        const x = cx + (r() - 0.5) * 16, z = cz + (r() - 0.5) * 16;
        if (pointIn(x, z, p)) tree(b, x, y + 0.08, z, 0.8, '#4f8a3f');
      }
      const [bx, bz] = [cx + 2, cz];
      if (pointIn(bx, bz, p)) bench(b, bx, y + 0.08, bz, fb.a);
    }
    if (kind === 'campus') {
      // el portón del campus con el nombre, delante del edificio principal
      const ev = v + 14, ey = heightAt(...fb.F(0, ev));
      for (const s of [-1, 1]) fb.box(b, s * 6, ev, ey, 1.4, 5, 1.4, St.wall);
      fb.box(b, 0, ev, ey + 5, 14, 1.4, 1.6, St.trim);
      this.sign2(fb, 'UEES', 6, 1.1, { bg: St.trim, fg: '#ffffff', sub: 'UNIVERSIDAD ESPÍRITU SANTO' }, 0, ev + 0.85, ey + 5.7);
      this.sign2(fb, 'UEES', 6, 1.1, { bg: St.trim, fg: '#ffffff', sub: 'UNIVERSIDAD ESPÍRITU SANTO' }, 0, ev - 0.85, ey + 5.7, true);
      const [fx, fz] = fb.F(-10, ev - 3);
      flag(b, fx, heightAt(fx, fz), fz, 10, fb.nx, fb.nz, 'ec');
    }
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const [x, z] = fb.F(s * (fb.L / 2 - 3 - k * 9), v + 5.5);
      if (pointIn(x, z, S.lots[key] || S[key]) && !bl.some((o) => pointIn(x, z, o.p))) palm(b, x, heightAt(x, z), z, 0.85);
    }
  }
  // la entrada de emergencia: el alero, el letrero y las luces (la ambulancia la pone ambulance.js)
  hospital(fb, y, b, gl) {
    const A = this.S.amb && this.S.amb.kennedy, St = CL.kennedy, v = fb.D / 2;
    this.sign2(fb, St.sign, Math.min(fb.L * 0.7, 16), 1.6, { bg: St.trim, fg: '#ffffff', sub: St.sub }, 0, v + 0.4, y + 16.2);
    if (!A) return;
    // el alero sobre la ambulancia, mirando hacia la calle
    const ef = frame([A.x - 6, A.z - 4, A.x + 6, A.z - 4, A.x + 6, A.z + 4, A.x - 6, A.z + 4], [Math.cos(A.h), Math.sin(A.h)]);
    const ey = heightAt(A.x, A.z);
    ef.box(b, 0, 0, ey + 4.2, 10, 0.4, 7, '#e9ecef');
    for (const s of [-1, 1]) ef.box(b, s * 4.6, 3.2, ey, 0.35, 4.2, 0.35, '#d0d4d8');
    ef.box(gl, 0, 0, ey + 4.1, 1.2, 0.1, 1.2, '#fff1c8');
    this.sign2(ef, 'EMERGENCIA', 6, 1, { bg: '#c62828', fg: '#ffffff' }, 0, 3.6, ey + 5.2);
  }
  // ---------- el complejo deportivo de la UEES: canchas, piscina y sus edificios ----------
  sports(f) {
    const S = this.S, g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = this.base(f);
    for (const p of (S.pitch && S.pitch.uees) || []) {
      addPrism(b, this.h.ccw(p), y, y + 0.06, '#3f8a4a', '#3f8a4a', { windows: false });
      const pf = frame(p);
      // las líneas del borde y del medio, y los arcos
      for (const s of [-1, 1]) pf.box(b, 0, (s * pf.D) / 2 - s * 1, y + 0.06, pf.L - 2, 0.03, 0.15, '#f4f4f0');
      for (const s of [-1, 1]) pf.box(b, (s * pf.L) / 2 - s * 1, 0, y + 0.06, 0.15, 0.03, pf.D - 2, '#f4f4f0');
      pf.box(b, 0, 0, y + 0.06, 0.15, 0.03, pf.D - 2, '#f4f4f0');
      if (pf.L > 30) for (const s of [-1, 1]) { pf.box(b, s * (pf.L / 2 - 1), 0, y + 2.3, 0.15, 0.15, 6, '#f4f4f0'); for (const t of [-1, 1]) pf.box(b, s * (pf.L / 2 - 1), t * 3, y, 0.15, 2.4, 0.15, '#f4f4f0'); }
    }
    for (const p of (S.pool && S.pool.uees) || []) {
      const pf = frame(p);
      pf.box(b, 0, 0, y, pf.L + 3, 0.12, pf.D + 3, '#d9d4c8');
      addPrism(b, this.h.ccw(p), y + 0.05, y + 0.16, '#3fa7d6', '#3fa7d6', { windows: false });
    }
    for (const o of (S.bl && S.bl.ueesdep) || []) {
      addPrism(bw, this.h.ccw(o.p), y - 0.3, y + 7, '#efeae0', '#c6c0b4');
      addPrism(b, this.h.ccw(o.p), y + 7, y + 7.5, '#7b1d2b', '#7b1d2b', { windows: false });
    }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 - 6), f.D / 2 - 4); lamp(b, gl, x, heightAt(x, z), z, 10); }
    return this.pack(g, b, bw, gl);
  }
}
