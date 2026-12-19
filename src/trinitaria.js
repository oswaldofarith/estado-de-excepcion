// Las Malvinas, la Isla Trinitaria y la Perimetral sur (arte original, formas simplificadas): la piscina de la
// Coviem (Parque Acuático Laguna del Sur), el Complejo Náutico 4 Mosqueteros, el Mercado Municipal Huancavilca,
// Fertisa, el Parque Viernes Santo con su piscina y su muelle de canotaje, el Parque Ecológico y el muelle de la
// Isla Trinitaria, la entrada del Terminal Portuario de Guayaquil (el Trinipuerto; sus patios y grúas los arma
// sur3.js), el Terminal Tres Bocas con sus tanques y el cartel del manglar junto a la Perimetral. El bosque de
// manglar lo pone world.js con la máscara de cada chunk. Como en north.js, cada lugar se arma al acercarse y se
// libera al alejarse. Los contornos y puntos vienen de OpenStreetMap (data/places.json → trinitaria).
import * as THREE from 'three';
import { Builder, PRIM, M, addFlatPolygon } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, cen, obx, frame, palm, tree, bench, lamp, parkedCar, flag, twoSided } from './oeste.js';

const TAU = Math.PI * 2;
const POOL = '#36b3dc', RIM = '#e9e4d6', DECK = '#d8cdb5';
const CANOE = ['#d0342c', '#f2b632', '#1f5fa8', '#2f8a57', '#f4f4f0'];

export class Trinitaria {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.trinitaria) || {};
    this.S = S; this.w = w;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    const pos = (keys, p) => { if (p) for (const k of keys) if (!lm.pos[k]) lm.pos[k] = p; };
    const sp = (k) => (S.spots && S.spots[k] ? [S.spots[k].x, S.spots[k].z] : null);
    const P = S.pts || {}, SG = S.signs || {}, FR = S.front || {};
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    // sin árboles ni manglar encima de lo hecho a mano
    const clear = (f, k = 0.6) => {
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * k });
      w.exclusions.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * k });
    };

    // ---------- Las Malvinas ----------
    if (P.malvinas) {
      info('malvinas', 'Las Malvinas', 'El barrio del sur entre el Suburbio y el Guasmo, al borde del estero, frente a la Isla Trinitaria: calles de casas de bloque de uno y dos pisos, tiendas de barrio y la calle Malvinas que le da el nombre.', P.malvinas[0], P.malvinas[1], 450, { short: 'Las Malvinas', big: true });
      pos(['malvinas', 'lasmalvinas'], sp('malvinas'));
      if (SG.malvinas) this.roadSign('malvinas', SG.malvinas, 'LAS MALVINAS', 'BIENVENIDOS', '#1f5fa8');
    }

    // ---------- la piscina de la Coviem (Parque Acuático Laguna del Sur) ----------
    if (S.coviem) {
      const f = (this.covF = frame(S.coviem, FR.coviem));
      clear(f, 0.7);
      info('coviem', 'Piscina de la Coviem', 'El Parque Acuático Laguna del Sur, junto a la Ciudadela Coviem en la Pío Jaramillo Alvarado: una piscina grande en forma de laguna, con tobogán, sombrillas y palmeras.', f.cx, f.cz, 120, { short: 'Piscina Coviem', big: true });
      north.site('tr-coviem', f.cx, f.cz, 220, () => this.coviem(f));
      pos(['coviem', 'piscinacoviem', 'lagunadelsur'], sp('coviem'));
    }

    // ---------- Complejo Náutico 4 Mosqueteros ----------
    if (S.mosqueteros) {
      const f = (this.mosF = frame(S.mosqueteros, FR.mosqueteros));
      clear(f, 0.65);
      // las gradas son sólidas
      this.solidOnce('mos-gradas', f.rect(-f.L / 2 + 6, f.L / 2 - 6, f.D / 2 - 16, f.D / 2 - 4));
      this.solidOnce('mos-casa', f.rect(-f.L / 2 + 4, -f.L / 2 + 30, -f.D / 2 + 4, -f.D / 2 + 16));
      info('mosqueteros', 'Complejo Náutico 4 Mosqueteros', 'El complejo de natación de Fedeguayas en el sur, sobre la Pío Jaramillo Alvarado: la piscina olímpica de 50 m con sus andariveles, la fosa de clavados con la torre de plataformas y las gradas techadas.', f.cx, f.cz, 120, { short: '4 Mosqueteros', big: true });
      north.site('tr-mosq', f.cx, f.cz, 220, () => this.mosqueteros(f));
      pos(['mosqueteros', '4mosqueteros', 'cuatromosqueteros'], sp('mosqueteros'));
    }

    // ---------- Mercado Municipal Huancavilca ----------
    if (S.mercado) {
      const f = (this.merF = frame(S.mercado, FR.mercado));
      clear(f, 0.55);
      const hall = this.mercadoHall(f);
      this.solidOnce('mer-hall', f.rect(-hall.L / 2, hall.L / 2, -hall.D / 2 + hall.v, hall.D / 2 + hall.v));
      info('mercadohuancavilca', 'Mercado Huancavilca', 'El mercado municipal del sur, en la calle Zamora: el galpón con techo de arco, los puestos de frutas, legumbres, mariscos y comidas, y afuera los toldos, los triciclos y las cajas.', f.cx, f.cz, 100, { short: 'Mercado Huancavilca', big: true });
      north.site('tr-mercado', f.cx, f.cz, 200, () => this.mercado(f, hall));
      pos(['mercadohuancavilca', 'huancavilca', 'mercado'], sp('mercadohuancavilca'));
    }

    // ---------- Fertisa ----------
    if (S.fertisa) {
      const [x, z] = cen(S.fertisa);
      info('barriofertisa', 'Fertisa', 'El barrio del sur que lleva el nombre de la vieja fábrica de fertilizantes, entre el Guasmo y el estero, al lado del terminal portuario: casas de bloque, calles de tierra y lastre y canchas de barrio.', x, z, 300, { short: 'Fertisa' });
      pos(['barriofertisa', 'fertisabarrio'], sp('barriofertisa'));
      if (SG.fertisa) this.roadSign('fertisa', SG.fertisa, 'FERTISA', 'GUAYAQUIL SUR', '#2f8a57');
    }

    // ---------- Parque Viernes Santo ----------
    if (S.viernessanto) {
      const [x, z] = cen(S.viernessanto);
      info('viernessanto', 'Parque Viernes Santo', 'El parque acuático del sur a orillas del estero: la piscina con toboganes, las canchas, las palmeras y el muelle de canotaje.', x, z, 300, { short: 'Parque Viernes Santo', big: true });
      pos(['viernessanto', 'parqueviernessanto', 'parqueacuatico'], sp('viernessanto'));
      if (S.vsPool) {
        const f = (this.vsF = frame(S.vsPool));
        clear(f, 0.8);
        north.site('tr-vs', f.cx, f.cz, 200, () => this.vsPool(f));
      }
      if (P.vsGate) {
        const [gx, gz] = P.vsGate, d = FR.viernessanto || [0, 1];
        north.site('tr-vs-gate', gx, gz, 120, () => this.portal(gx - d[0] * 4, gz - d[1] * 4, -d[0], -d[1], 'PARQUE VIERNES SANTO', 'PARQUE ACUÁTICO', '#0f6fa8'));
      }
      if (P.vsMuelle) north.site('tr-vs-muelle', P.vsMuelle[0], P.vsMuelle[1], 160, () => this.dock(P.vsMuelle[0], P.vsMuelle[1], 'vs', 4, true));
    }

    // ---------- Isla Trinitaria: Parque Ecológico y muelle ----------
    if (P.ecotrini) {
      info('trinitaria', 'Isla Trinitaria', 'La isla del sur entre el Estero Salado y el Estero del Muerto: barrios de casas de caña y de bloque levantados sobre el manglar, el Parque Ecológico con su ciclovía y su mirador, el muelle de las lanchas y, al oeste, el puerto de contenedores.', P.ecotrini[0], P.ecotrini[1], 900, { short: 'Isla Trinitaria', big: true });
      pos(['trinitaria', 'islatrinitaria', 'parqueecologico'], sp('trinitaria'));
      if (SG.ecotrini) {
        const [sx, sz, nx, nz] = SG.ecotrini;
        north.site('tr-eco', sx, sz, 160, () => this.ecoPark(sx, sz, nx, nz));
      }
    }
    if (P.muelletrini) {
      const [mx, mz] = P.muelletrini;
      info('muelletrinitaria', 'Muelle de la Isla Trinitaria', 'El muelle de las lanchas de la Trinitaria, sobre el estero: tablones de madera, pilotes y las pangas que cruzan hacia el Guasmo.', mx, mz, 80, { short: 'Muelle Trinitaria' });
      pos(['muelletrinitaria'], sp('muelletrinitaria'));
      north.site('tr-muelle', mx, mz, 160, () => this.dock(mx, mz, 'trini', 6, false));
    }

    // ---------- Terminal Portuario de Guayaquil (TPG, el Trinipuerto) ----------
    if (S.tpg) {
      const [x, z] = cen(S.tpg);
      info('trinipuerto', 'Trinipuerto (Terminal Portuario de Guayaquil)', 'El puerto de contenedores de la Isla Trinitaria, sobre el Estero Salado: los muelles con sus grúas pórtico azules, los barcos amarrados y los patios donde se apilan los contenedores. La entrada tiene garita y pluma.', x, z, 500, { short: 'Trinipuerto', big: true });
      pos(['trinipuerto', 'tpg', 'terminalportuario'], sp('trinipuerto'));
      if (P.tpgGate) {
        const [gx, gz] = P.tpgGate, d = FR.tpg || [0, 1];
        // la garita y la pluma, adentro del predio, mirando hacia la calle
        const cx = gx - d[0] * 14, cz = gz - d[1] * 14;
        this.post('tpg-garita', cx - d[1] * 9, cz + d[0] * 9, 4);
        north.site('tr-tpg', cx, cz, 180, () => this.tpgGate(cx, cz, d[0], d[1]));
        w.exclusions.push({ x: cx, z: cz, r: 12 });
      }
    }

    // ---------- Terminal Tres Bocas ----------
    if (S.tresbocas) {
      const f = (this.tbF = frame(S.tresbocas, FR.tresbocas));
      clear(f, 0.55);
      this.tanks = this.tbTanks(f);
      for (const [i, t] of this.tanks.entries()) this.post('tb-tank' + i, t.x, t.z, t.r * 1.7);
      info('tresbocas', 'Terminal Tres Bocas', 'La estación de bombeo de combustibles de Petroecuador junto a la Perimetral, entre el manglar y el estero: los tanques blancos, las tuberías y las bombas, y el muelle donde atracan las barcazas.', f.cx, f.cz, 200, { short: 'Tres Bocas', big: true });
      north.site('tr-tresbocas', f.cx, f.cz, 320, () => this.tresBocas(f));
      pos(['tresbocas', '3bocas', 'terminaltresbocas'], sp('tresbocas'));
      if (P.tbMuelle) north.site('tr-tb-muelle', P.tbMuelle[0], P.tbMuelle[1], 200, () => this.dock(P.tbMuelle[0], P.tbMuelle[1], 'tb', 2, false, true));
    }

    // ---------- la Perimetral sur y el manglar ----------
    if (P.puente) {
      info('puenteperimetral', 'Puente de la Perimetral', 'El puente de la Perimetral sobre el Estero Salado, al oeste de la Isla Trinitaria: de un lado el puerto y la isla, del otro el manglar de la reserva.', P.puente[0], P.puente[1], 200, { short: 'Puente Perimetral' });
      pos(['puenteperimetral'], sp('puenteperimetral'));
    }
    if (P.manglar) {
      info('manglar', 'Manglares El Salado', 'El manglar que rodea a la Perimetral entre la Trinitaria y la Vía a la Costa: mangle rojo con raíces en arco, ramales del Estero Salado y zona protegida. Aquí no se construye.', P.manglar[0], P.manglar[1], 900, { short: 'Manglar', big: true });
      pos(['manglar', 'perimetralsur', 'manglares'], sp('manglar'));
      if (SG.manglar) this.roadSign('manglar', SG.manglar, 'MANGLARES EL SALADO', 'ZONA PROTEGIDA · NO BOTE BASURA', '#2f6b34');
    }
    if (P.intercambiador) {
      info('intercambiador', 'Intercambiador de la Vía a la Costa', 'El paso a desnivel donde la Perimetral cruza la Vía a la Costa: de aquí la Perimetral baja al sur entre el manglar hasta Tres Bocas y la Trinitaria.', P.intercambiador[0], P.intercambiador[1], 250, { short: 'Intercambiador' });
      pos(['intercambiador', 'intercambiadorcosta'], sp('intercambiador'));
    }
    for (const [k, p] of Object.entries(S.spots || {})) pos([k], [p.x, p.z]);
  }

  mesh(b) { return this.north.mesh(b); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  // cartel de dos caras sobre dos postes, de frente a la calle
  roadSign(key, [x, z, nx, nz], text, sub, bg) {
    const tx = -nz, tz = nx;
    for (const s of [-1, 1]) this.post(`sg-${key}-${s}`, x + tx * s * 3.4, z + tz * s * 3.4, 0.6);
    this.north.site('tr-sign-' + key, x, z, 260, () => {
      const g = new THREE.Group(), b = new Builder(), y = heightAt(x, z);
      for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * s * 3.4, y + 2.6, z + tz * s * 3.4, 0.22, 5.2, 0.22), '#5b6066');
      obx(b, x, y + 3.3, z, 8, 2.2, 0.25, Math.atan2(tz, tx), '#f4f4f0');
      twoSided(g, this.h, text, 7.6, 1.9, { bg, fg: '#ffffff', sub }, x, y + 4.4, z, nx, nz, 0.15);
      return this.pack(g, b);
    });
  }
  // borde de una piscina: el agua, el bordillo y la losa alrededor
  poolBasin(b, ring, y, deck = 3) {
    addFlatPolygon(b, ring, y + 0.05, POOL);
    const n = ring.length / 2;
    let area = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]; }
    const sg = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      const a = Math.atan2(bz - az, bx - ax), ux = (bx - ax) / L, uz = (bz - az) / L;
      const ox = -uz * sg, oz = ux * sg; // hacia afuera
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      obx(b, mx + ox * 0.35, y, mz + oz * 0.35, L + 0.8, 0.3, 0.7, a, RIM);
      if (deck) obx(b, mx + ox * (0.7 + deck / 2), y - 0.05, mz + oz * (0.7 + deck / 2), L + deck, 0.2, deck, a, DECK);
    }
  }
  // sombrilla de playa
  umbrella(b, x, y, z, col) {
    b.addGeometry(PRIM.cyl6, M(x, y + 1.2, z, 0.08, 2.4, 0.08), '#e9e6dc');
    b.addGeometry(PRIM.cone8, M(x, y + 2.5, z, 2.8, 0.6, 2.8), col);
  }
  lounger(b, x, y, z, a) { obx(b, x, y + 0.3, z, 1.9, 0.12, 0.7, a, '#f4f4f0'); obx(b, x - Math.cos(a) * 0.75, y + 0.45, z - Math.sin(a) * 0.75, 0.5, 0.5, 0.68, a, '#f4f4f0'); }
  // tobogán: torre con escalera y la rampa en curva hasta el agua (u, v en el marco f)
  slide(b, f, u, v, y, h, toward, col) {
    const [x, z] = f.F(u, v);
    for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = f.F(u + du * 1.2, v + dv * 1.2); b.addGeometry(PRIM.cyl6, M(px, y + h / 2, pz, 0.18, h, 0.18), '#d8d8d4'); }
    f.box(b, u, v, y + h, 3, 0.25, 3, '#f2b632');
    f.box(b, u, v + 1.6, y + h + 0.5, 3, 1, 0.12, '#f2b632');
    // escalera
    for (let k = 0; k < 8; k++) f.box(b, u - 1.9, v - 1.2 + (k * 2.4) / 8, y + (k * h) / 8, 0.9, 0.12, 0.35, '#c9ccd0');
    // la rampa: tramos que bajan girando hacia el agua
    let px = x, pz = z, py = y + h, a = Math.atan2(toward[1], toward[0]);
    for (let k = 0; k < 8; k++) {
      const step = 2.6, na = a + (k % 4 < 2 ? 0.35 : -0.35);
      const qx = px + Math.cos(na) * step, qz = pz + Math.sin(na) * step, qy = py - h / 8.4;
      const mx = (px + qx) / 2, mz = (pz + qz) / 2, my = (py + qy) / 2;
      b.addGeometry(PRIM.box, M(mx, my, mz, step + 0.2, 0.25, 1.1, -na, 0, -Math.atan2(py - qy, step)), col);
      b.addGeometry(PRIM.box, M(mx, my + 0.3, mz, step + 0.2, 0.4, 0.12, -na, 0, -Math.atan2(py - qy, step)), col);
      if (k % 2 === 0 && qy > y + 1) b.addGeometry(PRIM.cyl6, M(qx, (qy + y) / 2, qz, 0.15, qy - y, 0.15), '#d8d8d4');
      px = qx; pz = qz; py = qy; a = na;
    }
  }
  fence(b, f, pad, y, col = '#3d6b4f', gate = 0) {
    const L = f.L + pad * 2, D = f.D + pad * 2;
    for (const [u, v, l, ang] of [[0, -D / 2, L, 0], [0, D / 2, L, 0], [-L / 2, 0, D, Math.PI / 2], [L / 2, 0, D, Math.PI / 2]]) {
      if (gate && v > 0) {
        // la reja del frente con su puerta en el medio
        for (const s of [-1, 1]) f.box(b, s * (L / 4 + gate / 4), v, y, L / 2 - gate / 2, 2.2, 0.08, col);
        continue;
      }
      f.box(b, u, v, y, ang ? 0.08 : l, 2.2, ang ? l : 0.08, col);
    }
  }

  // ---------- la piscina de la Coviem ----------
  coviem(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(4101);
    const ring = this.S.coviem;
    let y = Infinity;
    for (let i = 0; i < ring.length; i += 6) y = Math.min(y, heightAt(ring[i], ring[i + 1]));
    this.poolBasin(b, ring, y, 4);
    // el tobogán y la isla con palmeras en la laguna (no: la laguna queda libre), palmeras y sombrillas alrededor
    this.slide(b, f, f.L / 2 - 3, -f.D / 2 + 4, y, 7, [-f.tx, -f.tz], '#1f5fa8');
    const n = ring.length / 2;
    for (let i = 0; i < n; i += 3) {
      const x = ring[i * 2], z = ring[i * 2 + 1];
      const dx = x - f.cx, dz = z - f.cz, l = Math.hypot(dx, dz) || 1;
      const px = x + (dx / l) * 6.5, pz = z + (dz / l) * 6.5;
      if (r() < 0.45) palm(b, px, y, pz, 0.8 + r() * 0.3);
      else if (r() < 0.6) this.umbrella(b, px, y, pz, ['#d0342c', '#f2b632', '#1f5fa8', '#ffffff'][Math.floor(r() * 4)]);
      else this.lounger(b, px, y, pz, Math.atan2(dz, dx));
    }
    this.fence(b, f, 9, y, '#2f5f8a', 10);
    // la boletería junto a la puerta
    f.box(b, 9, f.D / 2 + 6, y, 6, 3, 4, '#f4ead8');
    f.box(b, 9, f.D / 2 + 6, y + 3, 7, 0.3, 5, '#1f5fa8');
    const [sx, sz] = f.F(0, f.D / 2 + 9.5);
    for (const s of [-1, 1]) { const [px, pz] = f.F(s * 6, f.D / 2 + 9.5); b.addGeometry(PRIM.cyl6, M(px, y + 2.5, pz, 0.3, 5, 0.3), '#f4f4f0'); }
    g.add(this.h.put(this.h.sign('LAGUNA DEL SUR', 11, 1.7, { bg: '#1f5fa8', fg: '#ffffff', sub: 'PISCINA COVIEM' }), sx, y + 5.4, sz, f.nx, f.nz));
    for (const s of [-1, 1]) { const [px, pz] = f.F(s * 12, f.D / 2 + 10); lamp(b, gl, px, y, pz, 5); }
    return this.pack(g, b, gl);
  }

  // ---------- Complejo Náutico 4 Mosqueteros ----------
  mosqueteros(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    let y = Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) y = Math.min(y, heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)));
    // la losa de todo el complejo
    f.box(b, 0, 0, y - 0.2, f.L - 2, 0.2, f.D - 2, DECK);
    // la piscina olímpica (50 × 25) con sus andariveles, y la fosa de clavados al lado
    const PL = Math.min(50, f.L - 30), PW = Math.min(25, f.D - 40), pu = -6, pv = -2;
    const pool = f.rect(pu - PL / 2, pu + PL / 2, pv - PW / 2, pv + PW / 2);
    this.poolBasin(b, pool, y, 0);
    for (let k = 1; k < 10; k++) {
      const v = pv - PW / 2 + (PW * k) / 10;
      f.box(b, pu, v, y + 0.07, PL - 1, 0.06, 0.12, k % 2 ? '#f2f2ee' : '#d0342c');
    }
    // bloques de partida
    for (let k = 0; k < 10; k++) f.box(b, pu - PL / 2 + 0.6, pv - PW / 2 + (PW * (k + 0.5)) / 10, y, 0.7, 0.75, 0.6, '#f4f4f0');
    const du = pu + PL / 2 + 14, DL = Math.min(20, f.L / 2 - (pu + PL / 2) - 4);
    const dive = f.rect(du - DL / 2 + 2, du + DL / 2 - 2, pv - 9, pv + 9);
    this.poolBasin(b, dive, y, 0);
    // la torre de clavados (plataformas de 3, 5, 7,5 y 10 m)
    const tu = du, tv = pv - 9 - 3.5;
    f.box(b, tu, tv - 1.5, y, 6, 10.5, 2.5, '#e8e6e0');
    for (const [hh, len] of [[3, 3.5], [5, 4], [7.5, 4.5], [10, 5]]) {
      f.box(b, tu - 2 + (hh % 2) * 2.5, tv + len / 2 - 1, y + hh, 1.8, 0.3, len, '#d9d6cc');
      f.box(b, tu - 2 + (hh % 2) * 2.5, tv + len / 2 - 1, y + hh + 0.3, 1.8, 0.9, 0.08, '#1f5fa8');
    }
    // las gradas techadas a lo largo de la piscina
    const gv0 = f.D / 2 - 16, gv1 = f.D / 2 - 4, GL = f.L - 12;
    for (let k = 0; k < 8; k++) f.box(b, 0, gv0 + 1 + k * 1.4, y, GL, 0.6 + k * 0.55, 1.4, k % 2 ? '#bfc4c9' : '#cfd3d7');
    for (let k = 0; k < 4; k++) f.box(b, 0, gv0 + 2 + k * 2.8, y + 0.65 + k * 1.1, GL - 2, 0.5, 0.9, ['#1f5fa8', '#f2b632', '#d0342c', '#1f5fa8'][k]);
    for (let u = -GL / 2; u <= GL / 2 + 0.1; u += GL / 6) {
      f.box(b, u, gv0 - 1, y, 0.4, 9, 0.4, '#8a8f95');
      f.box(b, u, gv1, y, 0.4, 11, 0.4, '#8a8f95');
    }
    f.box(b, 0, (gv0 + gv1) / 2, y + 9, GL + 2, 0.3, gv1 - gv0 + 3, '#e9edf0');
    f.box(b, 0, gv1, y + 9, GL + 2, 2, 0.3, '#1f5fa8');
    // la casa: camerinos y oficinas, con el letrero
    const cu = -f.L / 2 + 17, cv = -f.D / 2 + 10;
    f.box(b, cu, cv, y, 26, 6, 12, '#f2ead8');
    f.box(b, cu, cv, y + 6, 27, 0.4, 13, '#1f5fa8');
    for (let k = -3; k <= 3; k++) f.box(b, cu + k * 3.3, cv - 6.05, y + 3, 1.6, 1.4, 0.1, '#7fa9c6');
    const [sx, sz] = f.F(cu, cv - 6.2);
    g.add(this.h.put(this.h.sign('COMPLEJO 4 MOSQUETEROS', 14, 1.5, { bg: '#1f5fa8', fg: '#ffffff', sub: 'NATACIÓN · CLAVADOS · WATERPOLO' }), sx, y + 7.6, sz, -f.nx, -f.nz));
    // la reja y las banderas
    this.fence(b, f, -0.5, y, '#5d6b73');
    for (let k = -1; k <= 1; k++) { const [px, pz] = f.F(-f.L / 2 + 34 + k * 3, -f.D / 2 + 3); flag(b, px, y, pz, 9, -f.nx, -f.nz, k ? 'ec' : 'gye'); }
    for (const [u, v] of [[-f.L / 2 + 4, 0], [f.L / 2 - 4, 0], [-f.L / 2 + 4, f.D / 2 - 20], [f.L / 2 - 4, -f.D / 2 + 8]]) { const [x, z] = f.F(u, v); lamp(b, gl, x, y, z, 12); }
    return this.pack(g, b, gl);
  }

  // ---------- Mercado Huancavilca ----------
  mercadoHall(f) { return { L: Math.min(f.L - 8, 90), D: Math.min(f.D - 18, 70), v: -4 }; }
  mercado(f, hall) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(611);
    let y = Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) y = Math.min(y, heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)));
    const { L, D, v } = hall, H = 6;
    // muros con portones, el techo en arco de planchas metálicas
    f.box(b, 0, v, y, L, 1.2, D, '#d8d2c4');
    for (const [u, vv, l, w] of [[0, v - D / 2, L, 0.4], [0, v + D / 2, L, 0.4], [-L / 2, v, 0.4, D], [L / 2, v, 0.4, D]]) {
      f.box(b, u, vv, y + 1.2, l, H - 1.2, w, '#ece3cf');
      f.box(b, u, vv, y + H - 1.4, l + 0.2, 1.4, w + 0.2, '#2f7d4f');
    }
    // portones abiertos (oscuro) en el frente
    for (let k = -2; k <= 2; k++) f.box(b, (k * L) / 5, v + D / 2 + 0.05, y, 5, 3.6, 0.1, '#3a3530');
    const NA = 10;
    for (let k = 0; k < NA; k++) {
      const t0 = (k / NA) * Math.PI, t1 = ((k + 1) / NA) * Math.PI;
      const r0 = D / 2, ya = y + H + Math.sin(t0) * 7, yb = y + H + Math.sin(t1) * 7;
      const va = v - Math.cos(t0) * r0, vb = v - Math.cos(t1) * r0;
      // el arco en tramos planos escalonados
      f.box(b, 0, (va + vb) / 2, Math.min(ya, yb) - 0.1, L + 1, Math.abs(yb - ya) + 0.3, Math.abs(vb - va) + 0.3, k % 2 ? '#b8bec3' : '#c7ccd1');
    }
    // letrero sobre el portón central
    const [sx, sz] = f.F(0, v + D / 2 + 0.4);
    g.add(this.h.put(this.h.sign('MERCADO MUNICIPAL HUANCAVILCA', 22, 1.8, { bg: '#2f7d4f', fg: '#ffffff', sub: 'MUY ILUSTRE MUNICIPALIDAD DE GUAYAQUIL' }), sx, y + H + 1.2, sz, f.nx, f.nz));
    // los puestos de afuera con toldos de colores, cajas de fruta y triciclos
    const COL = ['#d0342c', '#f2b632', '#1f5fa8', '#2f8a57', '#f78154', '#ffffff'];
    for (let k = 0; k < 9; k++) {
      const u = -L / 2 + 6 + k * ((L - 12) / 8), vv = v + D / 2 + 4.5;
      if (Math.abs(u) < 4) continue;
      f.box(b, u, vv, y, 3.2, 0.9, 1.8, '#8a6a4a');
      for (let q = 0; q < 3; q++) f.box(b, u - 1 + q, vv, y + 0.9, 0.8, 0.35, 1.2, ['#f2b632', '#d0342c', '#2f8a57', '#f78154'][Math.floor(r() * 4)]);
      for (const s of [-1, 1]) for (const sv of [-1, 1]) { const [px, pz] = f.F(u + s * 1.6, vv + sv * 1.2); b.addGeometry(PRIM.cyl6, M(px, y + 1.25, pz, 0.06, 2.5, 0.06), '#cfcfcf'); }
      f.box(b, u, vv, y + 2.5, 3.8, 0.12, 3, COL[k % COL.length]);
    }
    for (let k = 0; k < 4; k++) {
      const [x, z] = f.F(-L / 2 + 8 + k * 7, v + D / 2 + 9);
      const a = f.a + (r() - 0.5) * 0.6;
      obx(b, x, y + 0.5, z, 2, 0.6, 1.1, a, '#3b6fb6');
      b.addGeometry(PRIM.cyl8, M(x + Math.cos(a) * 1.4, y + 0.35, z + Math.sin(a) * 1.4, 0.7, 0.1, 0.7, -a, Math.PI / 2), '#222');
    }
    for (let k = 0; k < 3; k++) { const [x, z] = f.F(L / 2 - 8 - k * 6, v + D / 2 + 9); parkedCar(b, x, y, z, f.a, ['#e8e8e4', '#d0342c', '#f2b632'][k]); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 2), v + D / 2 + 2); lamp(b, gl, x, y, z, 6); }
    return this.pack(g, b, gl);
  }

  // ---------- la piscina del Parque Viernes Santo ----------
  vsPool(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(3303);
    const ring = this.S.vsPool;
    let y = Infinity;
    for (let i = 0; i < ring.length; i += 2) y = Math.min(y, heightAt(ring[i], ring[i + 1]));
    this.poolBasin(b, ring, y, 5);
    this.slide(b, f, -f.L / 2 - 4, -f.D / 2 - 6, y, 8, [f.tx, f.tz], '#d0342c');
    this.slide(b, f, f.L / 2 + 4, -f.D / 2 - 6, y, 6, [-f.tx, -f.tz], '#2f8a57');
    for (let k = -3; k <= 3; k++) {
      const [x, z] = f.F((k * f.L) / 7, f.D / 2 + 8);
      if (k % 2) this.umbrella(b, x, y, z, ['#d0342c', '#f2b632', '#1f5fa8'][(k + 3) % 3]); else this.lounger(b, x, y, z, f.a + Math.PI / 2);
    }
    for (let k = 0; k < 10; k++) {
      const t = (k / 10) * TAU, [x, z] = f.F(Math.cos(t) * (f.L / 2 + 13), Math.sin(t) * (f.D / 2 + 13));
      palm(b, x, heightAt(x, z), z, 0.8 + r() * 0.3);
    }
    this.fence(b, f, 11, y, '#2f5f8a');
    return this.pack(g, b, gl);
  }

  // portada de un parque sobre la vereda: dos columnas, la viga con el letrero
  portal(x, z, nx, nz, text, sub, bg) {
    const g = new THREE.Group(), b = new Builder(), y = heightAt(x, z), tx = -nz, tz = nx, W = 12;
    for (const s of [-1, 1]) {
      b.addGeometry(PRIM.box, M(x + tx * s * W / 2, y + 3, z + tz * s * W / 2, 1.2, 6, 1.2, -Math.atan2(tz, tx)), '#f2ead8');
      palm(b, x + tx * s * (W / 2 + 3), y, z + tz * s * (W / 2 + 3), 0.9);
    }
    obx(b, x, y + 6, z, W + 2, 1.2, 1.2, Math.atan2(tz, tx), bg);
    twoSided(g, this.h, text, W - 1, 1.4, { bg, fg: '#ffffff', sub }, x, y + 6.6, z, nx, nz, 0.65);
    return this.pack(g, b);
  }

  // ---------- Parque Ecológico de la Isla Trinitaria: la entrada y el mirador de madera ----------
  ecoPark(x, z, nx, nz) {
    const g = this.portal(x - nx * 1, z - nz * 1, nx, nz, 'PARQUE ECOLÓGICO ISLA TRINITARIA', 'CICLOVÍA · MIRADOR · MANGLAR', '#2f6b34');
    const b = new Builder(), r = rng(808);
    // el mirador: torre de madera detrás de la portada
    const mx = x - nx * 22, mz = z - nz * 22, y = heightAt(mx, mz);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.addGeometry(PRIM.box, M(mx + u * 2, y + 5, mz + v * 2, 0.3, 10, 0.3), '#7a5a3a');
    for (const hh of [3.5, 7, 10]) b.addGeometry(PRIM.box, M(mx, y + hh, mz, 4.8, 0.2, 4.8), '#9b7650');
    b.addGeometry(PRIM.box, M(mx, y + 10.6, mz, 5, 0.9, 0.12), '#7a5a3a');
    b.addGeometry(PRIM.cone8, M(mx, y + 12.3, mz, 6.5, 1.8, 6.5), '#6b4b2e');
    for (let k = 0; k < 10; k++) b.addGeometry(PRIM.box, M(mx + 3, y + k, mz - 2 + k * 0.4, 0.9, 0.12, 0.35), '#9b7650');
    for (let k = 0; k < 6; k++) { const a = r() * TAU, d = 8 + r() * 10; tree(b, mx + Math.cos(a) * d, y, mz + Math.sin(a) * d, 0.9 + r() * 0.4, '#3f7a3a'); }
    for (const s of [-1, 1]) bench(b, x - nx * 8 + -nz * s * 6, y, z - nz * 8 + nx * s * 6, Math.atan2(nz, nx) + Math.PI / 2);
    return this.pack(g, b);
  }

  // un muelle de madera sobre el estero con pangas amarradas (o una barcaza en Tres Bocas)
  dock(x, z, key, boats, canoes, barge = false) {
    const g = new THREE.Group(), b = new Builder(), r = rng(key.length * 97 + 13), w = this.w;
    // hacia dónde está el agua
    let best = null;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU; let n = 0;
      for (const d of [10, 20, 30, 40]) if (w.inWater(x + Math.cos(a) * d, z + Math.sin(a) * d)) n++;
      if (!best || n > best.n) best = { a, n };
    }
    // el arranque: el último punto en tierra mirando al agua
    const a = best.a, ux = Math.cos(a), uz = Math.sin(a);
    let s0 = -20;
    while (s0 < 30 && !w.inWater(x + ux * s0, z + uz * s0)) s0 += 2;
    const sx = x + ux * (s0 - 6), sz = z + uz * (s0 - 6), L = barge ? 40 : 26, y = 0.9;
    const mx = sx + ux * L / 2, mz = sz + uz * L / 2;
    obx(b, mx, y, mz, L, 0.25, barge ? 6 : 3, a, '#9b7650');
    if (!barge) obx(b, sx + ux * L, y, sz + uz * L, 3, 0.25, 9, a, '#9b7650');
    for (let t = 0; t <= L; t += 4) for (const sd of [-1, 1]) b.addGeometry(PRIM.cyl6, M(sx + ux * t - uz * sd * (barge ? 3 : 1.5), y - 1.2, sz + uz * t + ux * sd * (barge ? 3 : 1.5), 0.22, 3.2, 0.22), '#5e4530');
    if (barge) {
      // la barcaza de combustible amarrada al costado
      const bx = mx - uz * 10, bz = mz + ux * 10;
      obx(b, bx, -0.6, bz, 36, 2.2, 10, a, '#3c4148');
      obx(b, bx, 1.6, bz, 34, 0.3, 9, a, '#8a3b2c');
      for (const t of [-10, 0, 10]) b.addGeometry(PRIM.cyl8, M(bx + ux * t, 2.2, bz + uz * t, 4, 1.2, 4), '#e8e6e0');
      obx(b, bx - ux * 15, 3, bz - uz * 15, 4, 3, 7, a, '#f4f4f0');
    } else {
      for (let k = 0; k < boats; k++) {
        const t = 6 + k * ((L - 6) / Math.max(1, boats)), sd = k % 2 ? 1 : -1;
        const px = sx + ux * t - uz * sd * 3.6, pz = sz + uz * t + ux * sd * 3.6;
        const col = canoes ? CANOE[Math.floor(r() * CANOE.length)] : ['#f4f4f0', '#1f5fa8', '#2f8a57', '#d9d4c7'][Math.floor(r() * 4)];
        const len = canoes ? 5 : 8, wd = canoes ? 0.9 : 2.1;
        b.addGeometry(PRIM.sphere, M(px, 0.15, pz, len, 0.9, wd, -a), col);
        if (!canoes) { obx(b, px - ux * 2.6, 0.55, pz - uz * 2.6, 1.2, 0.6, 1, a, '#3a3a3a'); obx(b, px + ux * 0.5, 0.7, pz + uz * 0.5, 2.4, 0.08, 1.6, a, '#e9e6dc'); }
      }
    }
    return this.pack(g, b);
  }

  // ---------- TPG: la garita, la pluma y el letrero ----------
  tpgGate(x, z, fx, fz) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = heightAt(x, z), tx = -fz, tz = fx, a = Math.atan2(tz, tx);
    const gx = x - fz * 9, gz = z + fx * 9;
    obx(b, gx, y, gz, 4, 3, 4, a, '#f4f4f0');
    obx(b, gx, y + 3, gz, 4.8, 0.3, 4.8, a, '#1f4f86');
    obx(b, gx + fx * 2.05, y + 1.2, gz + fz * 2.05, 3, 1.2, 0.1, a, '#7fa9c6');
    // pluma a rayas
    obx(b, x - fz * 4.5, y + 1.05, z + fx * 4.5, 9, 0.18, 0.18, a, '#d0342c');
    for (let k = 0; k < 4; k++) obx(b, x - fz * (1 + k * 2.2), y + 1.06, z + fx * (1 + k * 2.2), 1, 0.2, 0.2, a, '#ffffff');
    // pórtico con el nombre
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x + tx * s * 12, y + 5, z + tz * s * 12, 0.9, 10, 0.9, -a), '#1f4f86');
    obx(b, x, y + 9.2, z, 25, 1.6, 0.9, a, '#1f4f86');
    twoSided(g, this.h, 'TERMINAL PORTUARIO DE GUAYAQUIL', 22, 1.4, { bg: '#1f4f86', fg: '#ffffff', sub: 'TRINIPUERTO · TPG' }, x, y + 9.9, z, fx, fz, 0.5);
    for (const s of [-1, 1]) lamp(b, gl, x + tx * s * 14, y, z + tz * s * 14, 7);
    return this.pack(g, b, gl);
  }

  // ---------- Terminal Tres Bocas: tanques, tuberías y bombas ----------
  tbTanks(f) {
    const out = [], R = Math.min(13, f.D / 5);
    const n = Math.max(2, Math.min(4, Math.floor((f.L - 30) / (R * 2.6))));
    for (let k = 0; k < n; k++) {
      const u = -f.L / 2 + 15 + R + k * R * 2.6;
      const [x, z] = f.F(u, -f.D / 4);
      out.push({ x, z, r: R, h: 11 + (k % 2) * 3 });
    }
    return out;
  }
  tresBocas(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    let y = Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) y = Math.min(y, heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)));
    f.box(b, 0, 0, y - 0.1, f.L - 4, 0.2, f.D - 4, '#b9b4a6');
    for (const t of this.tanks) {
      // dique de contención, el tanque blanco con su techo y la escalera en espiral
      b.addGeometry(PRIM.cyl8, M(t.x, y + 0.5, t.z, t.r * 2.6, 1, t.r * 2.6), '#a8a294');
      b.addGeometry(PRIM.cyl8, M(t.x, y + 1.2, t.z, t.r * 2.4, 0.3, t.r * 2.4), '#8d8a80');
      b.addGeometry(PRIM.cyl8, M(t.x, y + t.h / 2, t.z, t.r * 2, t.h, t.r * 2), '#f1f0ec');
      b.addGeometry(PRIM.cone8, M(t.x, y + t.h + 0.8, t.z, t.r * 2.04, 1.6, t.r * 2.04), '#c9ccd0');
      b.addGeometry(PRIM.cyl8, M(t.x, y + t.h * 0.55, t.z, t.r * 2.02, 0.5, t.r * 2.02), '#1f6b3a');
      for (let k = 0; k < 10; k++) {
        const an = (k / 10) * Math.PI * 1.2;
        b.addGeometry(PRIM.box, M(t.x + Math.cos(an) * (t.r + 0.5), y + (k * t.h) / 10, t.z + Math.sin(an) * (t.r + 0.5), 1, 0.12, 0.6, -an), '#6b6f73');
      }
    }
    // el rack de tuberías a lo largo del predio y la casa de bombas
    const pv = f.D / 6;
    for (let u = -f.L / 2 + 8; u <= f.L / 2 - 8; u += 8) { f.box(b, u, pv, y, 0.4, 3, 0.4, '#5b6066'); f.box(b, u, pv, y + 3, 0.4, 0.3, 3, '#5b6066'); }
    for (const [dv, col] of [[-0.9, '#c9a227'], [0, '#8a8f95'], [0.9, '#3f6e9a']]) {
      const [x, z] = f.F(0, pv + dv);
      b.addGeometry(PRIM.cyl8, M(x, y + 3.6, z, 0.6, f.L - 16, 0.6, -f.a, 0, Math.PI / 2), col);
    }
    for (const t of this.tanks) {
      const [x, z] = f.F(((t.x - f.cx) * f.tx + (t.z - f.cz) * f.tz), pv);
      const l = Math.hypot(x - t.x, z - t.z);
      b.addGeometry(PRIM.cyl8, M((x + t.x) / 2, y + 1.6, (z + t.z) / 2, 0.5, l, 0.5, -Math.atan2(z - t.z, x - t.x), 0, Math.PI / 2), '#8a8f95');
    }
    f.box(b, f.L / 2 - 20, f.D / 2 - 14, y, 22, 5, 12, '#e8e2d2');
    f.box(b, f.L / 2 - 20, f.D / 2 - 14, y + 5, 23, 0.4, 13, '#a33a2a');
    for (let k = 0; k < 3; k++) f.box(b, f.L / 2 - 28 + k * 7, f.D / 2 - 7.9, y, 2.5, 2.2, 0.1, '#5a5e62');
    const [sx, sz] = f.F(f.L / 2 - 20, f.D / 2 - 7.7);
    g.add(this.h.put(this.h.sign('TERMINAL TRES BOCAS', 12, 1.5, { bg: '#a33a2a', fg: '#ffffff', sub: 'ESTACIÓN DE BOMBEO · PELIGRO INFLAMABLE' }), sx, y + 3.8, sz, f.nx, f.nz));
    // la antorcha y la cerca de malla
    const [ax, az] = f.F(-f.L / 2 + 8, f.D / 2 - 8);
    b.addGeometry(PRIM.cyl6, M(ax, y + 9, az, 0.5, 18, 0.5), '#8a8f95');
    gl.addGeometry(PRIM.sphere, M(ax, y + 18.6, az, 1.2, 1.8, 1.2), '#ffb347');
    this.fence(b, f, -1, y, '#8a8f95');
    for (const [u, v] of [[-f.L / 2 + 3, -f.D / 2 + 3], [f.L / 2 - 3, -f.D / 2 + 3], [f.L / 2 - 3, f.D / 2 - 3], [-f.L / 2 + 3, f.D / 2 - 3]]) { const [x, z] = f.F(u, v); lamp(b, gl, x, y, z, 10); }
    return this.pack(g, b, gl);
  }
}
