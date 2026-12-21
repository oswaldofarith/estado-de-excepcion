// El norte de Samborondón hasta los límites del mapa (arte original, formas simplificadas, letreros con el nombre y
// sin logotipos): el peaje de Samborondón y el del PAN con su cubierta sobre los carriles, las casetas y las plumas;
// el Redondel de Samborondón con el letrero; los letreros del Puente Alterno Norte en cada orilla; la portada de la
// ECOTEC; el CC Plaza Málaga en la vía a Salitre; los parqueaderos de OpenStreetMap con carros que se pueden tomar y
// manejar; y el aviso con el nombre de los lugares conocidos del camino. Las urbanizaciones de esta zona (muro,
// portadas y garita) las dibuja src/mocoli.js. Los datos vienen de pipeline/sambonorte.mjs (data/places.json →
// sambonorte). Como en north.js, cada lugar se arma al acercarse y se libera al alejarse; las columnas, las casetas y
// el edificio de Plaza Málaga son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { rng, cen, obx, frame, palm, lamp, parkedCar, twoSided } from './oeste.js';

const A = Aurora.prototype;
const TAU = Math.PI * 2;
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];

// los lugares conocidos: clave de pipeline/sambonorte.mjs → [nombre, descripción, claves de ?en=, nombre corto]
const LUGARES = {
  plazamalaga: null, // lo arma plazaMalaga()
  ecotec: null, // lo arma ecotec()
  mcdonalds: ["McDonald's (vía a Salitre)", 'El restaurante de comida rápida de la vía a Salitre, frente a las urbanizaciones Milán y Napoli, con su autoservicio.', ['mcdonaldssalitre', 'mcdonaldsviaasalitre'], "McDonald's"],
  primaxecotec: ['Gasolinera Primax (vía Samborondón)', 'La gasolinera de la vía Samborondón a la altura de la ECOTEC, camino al redondel y al peaje.', ['primaxecotec', 'gasolineraecotec'], 'Gasolinera'],
  primaxsalitre: ['Gasolinera Primax (vía a Salitre)', 'La gasolinera del cruce de la vía a Salitre con la vía Samborondón, junto a los locales de ferretería y el TUTI.', ['primaxsalitre', 'gasolinerasalitre'], 'Gasolinera'],
  primaxsannicolas: ['Gasolinera Primax San Nicolás', 'La gasolinera de la vía a Salitre a la altura de Málaga.', ['primaxsannicolas', 'gasolinerasannicolas', 'gasolineramalaga'], 'Gasolinera'],
  primaxaurora: ['Gasolinera Primax (La Aurora)', 'La gasolinera de la Av. León Febres Cordero, entre Matices y la vía a Salitre.', ['primaxaurora', 'gasolineraaurora'], 'Gasolinera'],
  tuti: ['TUTI (vía a Salitre)', 'El supermercado de descuento del cruce de la vía a Salitre, junto a la ferretería, el Disensa y el restaurante La Tejedora.', ['tutisalitre', 'tuti'], 'TUTI'],
  tutiaurora: ['TUTI (La Aurora)', 'El supermercado de descuento de la Av. León Febres Cordero, frente a San Sebastián.', ['tutiaurora'], 'TUTI'],
  disensa: ['Disensa (vía a Salitre)', 'La ferretería de materiales de construcción del cruce de la vía a Salitre.', ['disensasalitre', 'disensa'], 'Disensa'],
  atvs: ['Revisión vehicular ATVS de Samborondón', 'El centro de revisión de la Autoridad de Tránsito de Samborondón en la vía Samborondón, junto a la ECOTEC: las líneas de revisión de los carros.', ['atvs', 'revisionvehicular', 'revisionsamborondon'], 'Revisión vehicular'],
  klinic: ['Centro Médico Klinic', 'El centro médico de la vía a Salitre, a la entrada de las urbanizaciones Milán.', ['klinic', 'centromedicoklinic'], 'Centro médico'],
  montetabor: ['Unidad Educativa Monte Tabor Nazaret', 'El colegio de la vía Samborondón, al sur de la ECOTEC.', ['montetabor', 'montetabornazaret'], 'Monte Tabor'],
  thomasmore: ['Unidad Educativa Thomas More', 'El colegio de la vía Samborondón, al norte de la ECOTEC, con su pista atlética, la piscina y las canchas.', ['thomasmore', 'colegiothomasmore'], 'Thomas More'],
  innova: ['Innova Schools (vía a Salitre)', 'El colegio junto a La Gran Vittoria, del lado de La Aurora.', ['innovaschools', 'innova'], 'Innova Schools'],
  navalnorte: ['Academia Naval Illingworth (campus norte)', 'El campus norte de la Academia Naval Almirante Illingworth, en la vía a Salitre a la altura de Málaga 2.', ['academianavalnorte', 'illingworthnorte', 'navalnorte'], 'Academia Naval'],
  santotomas: ['Iglesia Santo Tomás Apóstol', 'La iglesia católica de la vía a Salitre (María Auxiliadora), frente a San Antonio y Cataluña.', ['santotomas', 'iglesiasantotomas'], 'Iglesia'],
  alianza: ['Iglesia Alianza Samborondón', 'La iglesia evangélica de la vía Samborondón, junto a la gasolinera, camino al redondel.', ['alianzasamborondon'], 'Iglesia'],
  crazypark: ['Crazy Park', 'El parque de diversiones y canchas de la vía Samborondón, entre la ECOTEC y el redondel.', ['crazypark'], 'Crazy Park'],
  carvis: ['Supermercado Carvis', 'El supermercado de la vía a Salitre, frente a Plaza Málaga.', ['carvis', 'supermercadocarvis'], 'Supermercado'],
  minicomisariato: ['Mini Comisariato (vía a Salitre)', 'El supermercado de la vía a Salitre, junto a los colegios Campoverde y Santa María de Los Lojas.', ['minicomisariatosalitre'], 'Supermercado'],
  calcuta: ['Escuela Fiscal María Teresa de Calcuta', 'La escuela de Barranca, en la vía Samborondón camino al redondel.', ['escuelabarranca', 'mariateresadecalcuta'], 'Escuela'],
  clubarmada: ['Club Campestre de La Armada', 'El club de la Armada junto a Parque Norte: piscinas, canchas de fútbol y de básquet y el salón social.', ['clubarmada', 'clubcampestrearmada'], 'Club de La Armada'],
  delta: ['Unidad Educativa Bilingüe Delta', 'El colegio de la Av. León Febres Cordero, junto a Marina d’Or Park.', ['colegiodelta', 'delta'], 'Colegio Delta'],
  jacaranda: ['Unidad Educativa Jacarandá', 'El colegio de la Av. León Febres Cordero, junto al Delta.', ['jacaranda'], 'Jacarandá'],
  dinatek: ['Dinatek', 'El galpón de la vía Samborondón junto al redondel, camino al peaje.', ['dinatek'], 'Dinatek'],
  equus: ['Equus Razo', 'El club de equitación de la vía Samborondón, junto a la ECOTEC.', ['equus', 'equusrazo'], 'Equitación'],
  bomberossamborondon: ['Cuerpo de Bomberos de Samborondón', 'La estación de bomberos de la vía Samborondón, junto al Municipio, en la entrada a La Aurora.', ['bomberossamborondon'], 'Bomberos'],
  municipiosamborondon: ['Municipio de Samborondón (oficinas de la vía)', 'Las oficinas del Municipio de Samborondón en la vía Samborondón, junto a los bomberos y Amagua.', ['municipiosamborondon'], 'Municipio'],
  campamentopan: ['Campamento del PAN', 'El campamento de la constructora junto al Puente Alterno Norte, en la orilla de Samborondón.', ['campamentopan'], 'Campamento'],
  cristorey: ['Monumento a Cristo Rey', 'El monumento de la vía a Salitre, en la entrada de San Antonio.', ['cristorey', 'monumentocristorey'], 'Cristo Rey'],
  santamartha: ['Iglesia Santa Martha', 'La iglesia del caserío junto a la vía Samborondón, pasando el peaje.', ['santamartha'], 'Iglesia'],
};

export class SamboNorte {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.sambonorte) || {};
    this.S = S; this.w = w;
    if (!S.peajes) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto. Una clave que ya existe no se cambia
    const pos = (keys, p) => {
      let put = false;
      for (const k of keys) if (p && p.every(Number.isFinite) && !lm.pos[k]) { lm.pos[k] = [p[0] - 25, p[1] - 25]; put = true; }
      if (put) w.exclusions.push({ x: p[0], z: p[1], r: 4.5 });
    };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};

    // ---------- los peajes ----------
    const PJ = {
      peajesamborondon: ['Peaje de Samborondón', 'La estación de peaje de la vía a Samborondón, pasando el redondel, el límite del mapa hacia la cabecera cantonal: la cubierta sobre los carriles, las casetas de cobro y las plumas. (La cubierta, las casetas y las plumas son aproximadas; la vía es la de OpenStreetMap.)', ['peajesamborondon', 'peajedesamborondon', 'peajeviasamborondon'], 'Peaje de Samborondón'],
      peajepan: ['Peaje del PAN', 'La estación de peaje de la vía al PAN, pasando el Puente Alterno Norte, del lado de Yaguachi: el límite del mapa hacia el este. La cubierta sobre los carriles, las casetas de cobro y las plumas. (La cubierta, las casetas y las plumas son aproximadas; la vía es la de OpenStreetMap.)', ['peajepan', 'peajedelpan', 'peajepuentealternonorte'], 'Peaje del PAN'],
    };
    for (const T of S.peajes) {
      const M_ = PJ[T.key];
      const nx = -T.uz, nz = T.ux;
      for (const v of [T.v0 - 1, T.v1 + 1]) for (const u of [-5, 5]) this.post(T.x + T.ux * u + nx * v, T.z + T.uz * u + nz * v, 1.1);
      info(T.key, M_[0], M_[1], T.x, T.z, 220, { short: M_[3], big: true });
      north.site('sn-' + T.key, T.x, T.z, 90, () => this.peaje(T));
      pos(M_[2], sp[T.key] || [T.x, T.z]);
    }

    // ---------- el Redondel de Samborondón ----------
    if (S.redondel) {
      const [x, z] = S.redondel.c, r = S.redondel.r;
      info('sn-redondel', 'Redondel de Samborondón', 'El redondel donde la vía Samborondón se parte: al noreste, el peaje y la cabecera cantonal; al este, la vía al PAN y el Puente Alterno Norte hacia Yaguachi y Durán. En el centro, el césped con palmeras y el letrero. (El letrero es original y aproximado.)', x, z, r + 80, { short: 'Redondel de Samborondón', big: true });
      this.post(x, z, 6);
      w.treeClear.push({ x, z, r: 8 });
      north.site('sn-redondel', x, z, r + 60, () => this.redondel(x, z, r));
      pos(['redondelsamborondon', 'redondeldesamborondon'], sp.redondelsamborondon);
    }

    // ---------- el Puente Alterno Norte ----------
    if (S.pan) {
      const P = S.pan, mx = (P.a[0] + P.b[0]) / 2, mz = (P.a[1] + P.b[1]) / 2;
      info('sn-pan', 'Puente Alterno Norte (PAN)', `El puente de unos ${Math.round(P.L / 10) * 10} m sobre el río Babahoyo que une Samborondón con Yaguachi y Durán, por la vía al PAN. Del otro lado está su peaje, el límite del mapa hacia el este.`, mx, mz, P.L / 2 + 60, { short: 'Puente Alterno Norte', big: true });
      const tx = -P.d[1], tz = P.d[0];
      // los letreros, a un lado de la vía en cada orilla
      const ends = [[P.a[0] - P.d[0] * 25 + tx * 9, P.a[1] - P.d[1] * 25 + tz * 9, -1], [P.b[0] + P.d[0] * 25 - tx * 9, P.b[1] + P.d[1] * 25 - tz * 9, 1]];
      for (const [x, z] of ends) this.post(x, z, 1.6);
      north.site('sn-pan', mx, mz, P.L / 2 + 120, () => this.panSigns(ends, P));
      pos(['pan', 'puentealternonorte', 'puentepan'], sp.puentealternonorte);
    }

    // ---------- la ECOTEC ----------
    if (S.ecotec) {
      const E = S.ecotec, tx = -E.o[1], tz = E.o[0];
      info('sn-ecotec', 'Universidad ECOTEC (campus Samborondón)', 'El campus de la Universidad Tecnológica ECOTEC en la vía Samborondón (km 13,5): los edificios de aulas B, C y D, la estación de los EcoBuses, las canchas y la portada con el nombre. (La portada es aproximada.)', E.c[0], E.c[1], 260, { short: 'ECOTEC', big: true });
      for (const s of [-1, 1]) this.post(E.g[0] + tx * s * 7, E.g[1] + tz * s * 7, 1.4);
      north.site('sn-ecotec', E.g[0], E.g[1], 80, () => this.ecotec(E));
      pos(['ecotecsamborondon', 'universidadecotecsamborondon', 'ecotecnorte'], sp.ecotec);
    }

    // ---------- el CC Plaza Málaga ----------
    if (S.malaga) {
      const Mg = S.malaga, f = frame(Mg.p, Mg.f);
      const D = Math.min(f.D * 0.45, 26), L = f.L * 0.85, v = -f.D / 2 + D / 2 + 3;
      this.mg = { f, D, L, v };
      if (!Mg.osm) this.solidOnce('sn-malaga', f.rect(-L / 2, L / 2, v - D / 2, v + D / 2));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('sn-plazamalaga', 'CC Plaza Málaga', 'El centro comercial de la vía a Salitre, frente a las urbanizaciones Málaga 1 y Ciudad del Valle: un piso de locales, restaurantes y el parqueadero al frente.' + (Mg.osm ? '' : ' (El edificio es aproximado: OpenStreetMap solo tiene el terreno.)'), f.cx, f.cz, Math.max(f.L, f.D) / 2 + 60, { short: 'Plaza Málaga', big: true });
      north.site('sn-malaga', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 80, () => this.plazaMalaga(Mg, this.mg));
      pos(['plazamalaga', 'ccplazamalaga'], sp.plazamalaga);
      pos(['malaga', 'viaasalitre'], sp.viaasalitre);
    }

    // ---------- los parqueaderos: carros de verdad en los puestos ----------
    for (const Pk of S.parking || []) {
      let x = 0, z = 0;
      for (const p of Pk.s) { x += p[0] / Pk.s.length; z += p[1] / Pk.s.length; }
      let r = 20; for (const p of Pk.s) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z) + 10);
      north.site('sn-pk-' + Pk.id, x, z, r + 120, () => this.parking(Pk));
    }

    // ---------- los lugares conocidos ----------
    for (const [key, L] of Object.entries(S.lugares || {})) {
      const meta = LUGARES[key];
      if (!meta) continue;
      info('sn-' + key, meta[0], meta[1], L.c[0], L.c[1], 70, { short: meta[3] });
      pos(meta[2], L.at);
    }
    if (sp.barranca) {
      info('sn-barranca', 'Barranca', 'El caserío de la vía Barranca, entre Ciudad Celeste y la vía Samborondón: casas de un piso, la escuela y los potreros que bajan al río Babahoyo.', sp.barranca[0], sp.barranca[1], 400, { short: 'Barranca' });
      pos(['barranca', 'viabarranca'], sp.barranca);
    }
    pos(['viaalpan'], sp.viaalpan);
  }

  post(x, z, d) { this.w.exclusions.push({ x, z, r: d + 6 }); return A.post.call(this, x, z, d); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) { return A.pack.call(this, g, b, gl); }

  // ---------- un peaje: la cubierta, las islas con su caseta y las plumas ----------
  peaje(T) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const nx = -T.uz, nz = T.ux, a = Math.atan2(nz, nx);
    const P = (u, v) => [T.x + T.ux * u + nx * v, T.z + T.uz * u + nz * v];
    const y = heightAt(T.x, T.z), Wd = T.v1 - T.v0 + 2, vm = (T.v0 + T.v1) / 2, Hc = 6.2, DEPTH = 14;
    const [cx, cz] = P(0, vm);
    const BAND = T.key === 'peajepan' ? '#1f5f99' : '#c0392b';
    obx(b, cx, y + Hc, cz, Wd, 1.2, DEPTH, a, '#efefea');
    obx(b, cx, y + Hc + 1.2, cz, Wd + 0.4, 0.5, DEPTH + 0.4, a, BAND);
    for (let k = -2; k <= 2; k++) { const [lx, lz] = P(k * 2.6, vm); gl.addGeometry(PRIM.box, M(lx, y + Hc - 0.05, lz, Wd * 0.94, 0.08, 0.35, -a), '#fff6dc'); }
    for (const s of [-1, 1]) {
      const [fx, fz] = P(s * (DEPTH / 2 + 0.35), vm);
      g.add(this.h.put(this.h.sign(T.label, Math.min(Wd * 0.7, 16), 1.2, { bg: BAND, fg: '#ffffff' }), fx, y + Hc + 0.6, fz, T.ux * s, T.uz * s));
    }
    for (const v of [T.v0 - 1, T.v1 + 1]) for (const u of [-5, 5]) { const [x, z] = P(u, v); obx(b, x, heightAt(x, z), z, 1.1, Hc + 0.2, 1.1, a, '#d6d6d0'); }
    const L = T.lanes, isl = [];
    for (let i = 0; i + 1 < L.length; i++) if (L[i + 1] - L[i] > 4.5) isl.push((L[i] + L[i + 1]) / 2);
    isl.push(T.v0 + 0.8, T.v1 - 0.8);
    for (const v of isl) {
      const [x, z] = P(0, v), yi = heightAt(x, z);
      obx(b, x, yi, z, 1.5, 0.25, 11, a + Math.PI / 2, '#f1c40f');
      for (let k = -2; k <= 2; k++) { const [sx, sz] = P(k * 2.2, v); obx(b, sx, yi + 0.25, sz, 1.5, 0.08, 1.1, a + Math.PI / 2, k % 2 ? '#222' : '#f1c40f'); }
      const [bx, bz] = P(1.5, v);
      obx(b, bx, yi + 0.25, bz, 1.4, 2.5, 2.6, a + Math.PI / 2, '#f5f5f0');
      obx(b, bx, yi + 1.25, bz, 1.45, 1.0, 2.65, a + Math.PI / 2, '#5d7f99');
      obx(b, bx, yi + 2.75, bz, 1.8, 0.2, 3.0, a + Math.PI / 2, BAND);
      const [qx0, qz0] = P(-1.2, v);
      gl.addGeometry(PRIM.box, M(qx0, yi + 2.3, qz0, 0.3, 0.3, 0.3), '#5cff7a');
      const side = v < vm ? 1 : -1;
      const [px, pz] = P(-3.5, v), [qx, qz] = P(-3.5, v + side * 3.0);
      obx(b, px, yi + 0.25, pz, 0.35, 1.0, 0.35, a, '#333');
      b.addGeometry(PRIM.box, M((px + qx) / 2, yi + 1.2, (pz + qz) / 2, 3.0, 0.12, 0.12, -a), '#d0342c');
    }
    return this.pack(g, b, gl);
  }

  // ---------- el redondel: palmeras alrededor y el letrero en el centro ----------
  redondel(x, z, r) {
    const g = new THREE.Group(), b = new Builder();
    const y = heightAt(x, z);
    twoSided(g, this.h, 'SAMBORONDÓN', 7.5, 1.6, { bg: '#1f6f8b', fg: '#ffffff', sub: 'CANTÓN' }, x, y + 2.2, z, 1, 0, 0.25);
    for (const s of [-1, 1]) obx(b, x, y, z + s * 3.6, 0.4, 3, 0.4, 0, '#6b6b6b');
    const n = Math.max(4, Math.min(10, Math.round(r / 4)));
    for (let k = 0; k < n; k++) { const ang = (k / n) * TAU + 0.3; const rr = Math.max(6, r * 0.7); palm(b, x + Math.cos(ang) * rr, y, z + Math.sin(ang) * rr, 0.9); }
    return this.pack(g, b, null);
  }

  // ---------- los letreros del puente, en cada orilla ----------
  panSigns(ends, P) {
    const g = new THREE.Group(), b = new Builder();
    for (const [x, z, s] of ends) {
      const y = heightAt(x, z);
      obx(b, x, y, z, 0.3, 3.4, 0.3, 0, '#7b8086');
      // mira a los carros que llegan al puente
      g.add(this.h.put(this.h.sign('PUENTE ALTERNO NORTE', 6, 1.1, { bg: '#1f5f99', fg: '#ffffff', sub: 'RÍO BABAHOYO' }), x, y + 3.6, z, P.d[0] * s, P.d[1] * s));
    }
    return this.pack(g, b, null);
  }

  // ---------- la portada de la ECOTEC: dos pilares y el nombre ----------
  ecotec(E) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const tx = -E.o[1], tz = E.o[0], a = Math.atan2(tz, tx);
    const [gx, gz] = E.g, y = heightAt(gx, gz);
    for (const s of [-1, 1]) obx(b, gx + tx * s * 7, y, gz + tz * s * 7, 1.4, 4.2, 1.4, a, '#2a3d66');
    obx(b, gx, y + 4.2, gz, 15.4, 1.1, 1.2, a, '#2a3d66');
    // el nombre mira hacia la calle (afuera del campus)
    g.add(this.h.put(this.h.sign('ECOTEC', 8, 1.0, { bg: '#2a3d66', fg: '#ffffff', sub: 'UNIVERSIDAD TECNOLÓGICA' }), gx - E.o[0] * 0.65, y + 4.75, gz - E.o[1] * 0.65, -E.o[0], -E.o[1]));
    for (const s of [-1, 1]) lamp(b, gl, gx + tx * s * 9.5 + E.o[0] * 4, y, gz + tz * s * 9.5 + E.o[1] * 4, 5);
    for (const s of [-1, 1]) palm(b, gx + tx * s * 12 + E.o[0] * 8, y, gz + tz * s * 12 + E.o[1] * 8, 0.85);
    return this.pack(g, b, gl);
  }

  // ---------- el CC Plaza Málaga: un piso de locales con vitrinas, el letrero y el tótem en la vía ----------
  plazaMalaga(Mg, G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const { f, D, L, v } = G, H = 7;
    const y = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([du, dv]) => heightAt(...f.F((du * L) / 2, v + (dv * D) / 2))));
    if (!Mg.osm) {
      f.box(b, 0, v, y - 0.3, L, H + 0.3, D, '#f4efe4');
      f.box(b, 0, v, y + H - 1.2, L + 0.3, 1.5, D + 0.3, '#b5543a');
      const fv = v + D / 2 + 0.2;
      f.box(b, 0, fv, y + 0.35, L - 2, 3.0, 0.3, '#7d9fb4');
      f.box(gl, 0, fv + 0.1, y + 1.8, L - 3, 2.2, 0.1, '#ffe9c2');
      f.box(b, 0, fv + 1.6, y + 3.5, L, 0.3, 3.2, '#b5543a');
      for (let u = -L / 2 + 4; u < L / 2 - 3; u += 8) f.box(b, u, fv + 0.2, y, 0.8, H - 1.2, 0.5, '#e4dfd4');
      const [sx, sz] = f.F(0, fv + 0.4);
      g.add(this.h.put(this.h.sign('PLAZA MÁLAGA', Math.min(L * 0.5, 18), 1.6, { bg: '#b5543a', fg: '#ffffff', sub: 'CENTRO COMERCIAL' }), sx, y + H + 1.2, sz, f.nx, f.nz));
      const r = rng(77);
      for (let k = 0; k < (this.north.lowSpec ? 2 : 4); k++) f.box(b, (r() - 0.5) * L * 0.6, v + (r() - 0.5) * D * 0.5, y + H, 2.4, 1.2, 1.6, '#bfc3c6');
    }
    // el tótem junto a la vía
    const [tx, tz] = f.F(-f.L / 2 + 4, f.D / 2 - 2), ty = heightAt(tx, tz);
    obx(b, tx, ty, tz, 1.6, 7, 0.6, f.a, '#b5543a');
    g.add(this.h.put(this.h.sign('PLAZA MÁLAGA', 2.6, 1.3, { bg: '#b5543a', fg: '#ffffff' }), tx + f.nx * 0.35, ty + 5.6, tz + f.nz * 0.35, f.nx, f.nz));
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 - 6), f.D / 2 - 4); lamp(b, gl, x, heightAt(x, z), z, 7); }
    return this.pack(g, b, gl);
  }

  // ---------- un parqueadero: la mitad de los puestos con carro ----------
  parking(Pk) {
    const g = new THREE.Group(), b = new Builder();
    const r = rng(Pk.id % 100000);
    const cap = this.north.lowSpec ? 18 : 40;
    // los puestos ocupados, repartidos por todo el lote (en los grandes, hasta cap carros)
    const p = Math.min(0.55, cap / Pk.s.length);
    let k = 0;
    for (const [x, z] of Pk.s) {
      if (k >= cap) break;
      if (r() > p) continue;
      parkedCar(b, x, heightAt(x, z), z, Pk.a + (r() < 0.5 ? 0 : Math.PI), CARS[Math.floor(r() * CARS.length)]);
      k++;
    }
    return this.pack(g, b, null);
  }
}
