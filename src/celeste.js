// Ciudad Celeste y El Batán, en la vía a Samborondón (arte original, formas simplificadas, sin logotipos: solo
// letreros con el nombre): Plaza Batán, Batán Town Center, el Colegio Menor, Buijo City Center, el Parque
// Bicentenario, la portada de Jardines de Parque Magno, Plaza Celeste, La Piazza, Plaza Mía, el Colegio Alemán
// Humboldt, Porto Celeste, e Isla Celeste con la portada de Estribor y el club de Babor con sus piscinas.
// Como en north.js, cada lugar se arma al acercarse y se libera al alejarse. Los contornos vienen de
// OpenStreetMap (data/places.json → celeste); los que OSM aún no tiene van en el punto que dan las páginas de
// cada lugar y se dicen aproximados en su descripción.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, cen, pointIn, obx, frame, palm, tree, bench, lamp, parkedCar, flag, twoSided } from './oeste.js';
import { drawWall, drawGate, gateSolids, MUROS_DESC } from './celestemuros.js';
import { estParque, estCasa, CASA_CUERPO } from './estriboroasis.js';
import { fachada, fachadas } from './celestefach.js';
import { humboldtInit } from './humboldt.js';

const TAU = Math.PI * 2;
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];
const ap = ' (La ubicación y la forma son aproximadas: OpenStreetMap todavía no lo tiene.)';

// los lugares: [clave en places.celeste, nombre, descripción, ?en=, forma, nombre corto]
const SPEC = [
  ['plazabatan', 'Plaza Batán', 'El centro comercial de El Batán, en la vía a Samborondón junto a la Av. León Febres Cordero: locales, restaurantes y el parqueadero al frente.', ['plazabatan', 'ccplazabatan'], 'mall', 'Plaza Batán'],
  ['batantown', 'Batán Town Center', 'El centro de locales y oficinas del km 8,5 de la vía a Samborondón, frente a Plaza Batán: dos pisos de locales alrededor de un jardín central y la torre de oficinas; la segunda etapa sigue en obra.', ['batantown', 'batantowncenter'], 'town', 'Batán Town Center'],
  ['colmenor', 'Colegio Menor Samborondón', 'El colegio de la entrada de Ciudad Celeste, con su edificio de aulas, el asta con la bandera y las canchas de fútbol.', ['colegiomenor', 'colmenor'], 'school', 'Colegio Menor'],
  ['buijo', 'Buijo City Center', 'El centro comercial junto al Primer Redondel de Ciudad Celeste, en la Av. León Febres Cordero: dos pisos de locales con su parqueadero.', ['buijo', 'buijocitycenter'], 'mall', 'Buijo City Center'],
  ['riocentro', 'Riocentro Plaza', 'El centro comercial del redondel del Parque Bicentenario, en la Av. León Febres Cordero, que también se conoce como el Hipermarket de Ciudad Celeste: el hipermercado, dos pisos de locales y un parqueadero grande al frente.', ['riocentroplaza', 'riocentroceleste', 'hipermarket', 'hipermarketbuijo'], 'mall', 'Riocentro Plaza'],
  ['plazaceleste', 'Plaza Celeste', 'El centro de locales y oficinas de Ciudad Celeste: dos torres sobre una planta de locales, frente a la Av. León Febres Cordero.', ['plazaceleste'], 'towers', 'Plaza Celeste'],
  ['piazza', 'La Piazza Ciudad Celeste', 'El centro comercial del Segundo Redondel de Ciudad Celeste: portales de arcos, el supermercado y los restaurantes.', ['piazzaceleste', 'lapiazzaceleste', 'lapiazzaciudadceleste'], 'piazza', 'La Piazza'],
  ['plazamia', 'Plaza Mía', 'La plaza de locales junto al Tercer Redondel de Ciudad Celeste, al final de la Av. León Febres Cordero.', ['plazamia'], 'mall', 'Plaza Mía'],
  ['humboldt', 'Colegio Alemán Humboldt (Samborondón)', 'El campus del colegio alemán en Ciudad Celeste, en la Av. León Febres Cordero frente a la entrada de Isla Celeste.', ['humboldtsamborondon', 'colegioalemansamborondon', 'humboldtceleste'], 'school', 'Colegio Alemán'],
  ['porto', 'Porto Celeste', 'Los locales y restaurantes a la entrada de Isla Celeste, a la orilla del canal, con su terraza.', ['portoceleste'], 'porto', 'Porto Celeste'],
];
const STYLE = {
  plazabatan: { H: 10, wall: '#efe6d6', trim: '#8a5a3c', glass: '#6f97b3', sign: 'PLAZA BATÁN', sub: 'CENTRO COMERCIAL', bg: '#8a5a3c' },
  riocentro: { H: 12, wall: '#f3f1eb', trim: '#2d5f73', glass: '#86a9bf', sign: 'RIOCENTRO PLAZA', sub: 'HIPERMARKET', bg: '#2d5f73', floors: 2 },
  buijo: { H: 9, wall: '#f2f0ea', trim: '#1d5f8f', glass: '#7fa9c6', sign: 'BUIJO CITY CENTER', sub: 'CIUDAD CELESTE', bg: '#1d5f8f', floors: 2 },
  plazamia: { H: 6, wall: '#f6f1e7', trim: '#b2563a', glass: '#7d9fb4', sign: 'PLAZA MÍA', sub: 'LOCALES', bg: '#b2563a' },
  colmenor: { H: 8, wall: '#f1ede2', trim: '#2f5d8c', sign: 'COLEGIO MENOR', sub: 'SAMBORONDÓN', bg: '#2f5d8c', flags: ['ec'] },
  humboldt: { H: 10.5, wall: '#f3f3ef', trim: '#13294b', sign: 'COLEGIO ALEMÁN HUMBOLDT', sub: 'SAMBORONDÓN', bg: '#13294b', flags: ['ec', 'de'], court: true },
};

export class Celeste {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.celeste) || {};
    this.S = S; this.w = w; this.fr = {};
    const FR = S.front || {}, AP = new Set(S.aprox || []), OSM = new Set(S.osm || []);
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // main.js pone al jugador 25 m al este y 25 m al sur del punto de ?en=
    // una casa del relleno con el centro a unos pasos del punto de llegada lo taparía: esa no se levanta
    const pos = (keys, p) => { let put = false; for (const k of keys) if (!lm.pos[k]) { lm.pos[k] = [p[0] - 25, p[1] - 25]; put = true; } if (put) w.exclusions.push({ x: p[0], z: p[1], r: 4.5 }); };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    this.osm = OSM;

    // ---------- centros comerciales y colegios ----------
    for (const [key, name, desc, keys, kind, short] of SPEC) {
      if (!S[key]) continue;
      const f = (this.fr[key] = frame(S[key], FR[key]));
      this.solidOnce(key, S[key]);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.7 });
      const r = Math.max(f.L, f.D) / 2 + 60;
      info('ce-' + key, name, desc + (AP.has(key) ? ap : ''), f.cx, f.cz, r, { short, big: kind !== 'porto' });
      north.site('ce-' + key, f.cx, f.cz, r + 40, () => this.build(key, kind, f));
      pos(keys, f.F(0, f.D / 2 + 16));
    }

    // ---------- Parque Bicentenario ----------
    if (S.bicentenario) {
      const f = (this.fr.bicentenario = frame(S.bicentenario, FR.bicentenario));
      info('ce-bicentenario', 'Parque Bicentenario de Samborondón', 'El parque junto al Primer Redondel de Ciudad Celeste: caminos entre los árboles, bancas, juegos para niños y el monumento del Bicentenario en la plaza del centro.', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 50, { short: 'Parque Bicentenario', big: true });
      north.site('ce-bicentenario', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 80, () => this.park(f));
      this.post('bic-mon', f.cx, f.cz, 3.2);
      // de la plaza del monumento hacia el lado de la avenida
      pos(['bicentenario', 'parquebicentenario'], f.F(0, Math.min(f.D / 2 - 6, 16)));
    }

    // ---------- el santuario de Schoenstatt y su entrada enfrente del Supermaxi de La Piazza ----------
    if (S.santuario) {
      const f = (this.fr.santuario = frame(S.santuario, FR.santuario));
      this.solidOnce('santuario', f.rect(-4.6, 4.6, -9.6, 2.6));
      w.treeClear.push({ x: f.cx, z: f.cz, r: 22 });
      info('ce-santuario', 'Santuario de Schoenstatt (Samborondón)', 'El santuario católico de Schoenstatt en Ciudad Celeste, a la orilla del río: la capilla blanca con su campanario, la plaza con la cruz y las bancas entre los árboles. Se entra por la calle que sale de la Av. León Febres Cordero, enfrente del Supermaxi de La Piazza. (La forma de la capilla es aproximada: OpenStreetMap solo tiene el punto.)', f.cx, f.cz, 70, { short: 'Santuario de Schoenstatt', big: true });
      north.site('ce-santuario', f.cx, f.cz, 120, () => this.santuario(f));
      pos(['santuario', 'schoenstatt', 'santuarioschoenstatt'], f.F(0, f.D / 2 - 3));
    }
    if (S.schEntrada) {
      const E = S.schEntrada, tx = -E.oz, tz = E.ox, half = E.w / 2 + 1.5;
      for (const sg of [-1, 1]) this.post(`sch-${sg}`, E.x + tx * sg * half, E.z + tz * sg * half, 1.6);
      info('ce-sch-entrada', 'Entrada al santuario de Schoenstatt', 'La entrada al santuario, en la calle que sale de la Av. León Febres Cordero enfrente del Supermaxi de La Piazza.', E.x, E.z, 35, { short: 'Entrada al santuario' });
      north.site('ce-sch-entrada', E.x, E.z, 60, () => this.schGate(E));
      pos(['entradaschoenstatt'], [E.x + E.ox * 6, E.z + E.oz * 6]);
    }

    // ---------- portadas: Jardines de Parque Magno, Estribor (y Babor, si OSM la trae) ----------
    const URB = {
      magno: ['Jardines de Parque Magno', 'La urbanización junto al Parque Bicentenario, frente al Primer Redondel de Ciudad Celeste, con su muro perimetral, su portada y su garita.', ['parquemagno', 'jardinesdeparquemagno']],
      estribor: ['Estribor', 'La urbanización de la mitad oeste de Isla Celeste, entre el canal y el río Babahoyo, con su muro perimetral y la portada con la garita de frontón de madera, como la de Babor.' + (S.estribor && S.estribor.lots ? ` Adentro, los ${S.estribor.lots.length} solares del plano de la urbanización con casas de cuatro tipos (diseño del juego: el plano no trae modelos de casa), el Área Social con sus piscinas y el parque Oasis que baja al río. La manzana 11 queda vacía porque el plano la marca como un solo solar sin lotizar.` : ''), ['estribor']],
      babor: ['Babor', 'La urbanización de la mitad este de Isla Celeste, con su muro perimetral, la portada con la garita de frontón de madera y el club de piscinas y canchas.', ['babor']],
    };
    // las etapas de Ciudad Celeste: el muro perimetral y la portada con la garita (src/celestemuros.js)
    const gatesOf = new Map();
    for (const G of S.egates || []) { if (!gatesOf.has(G.key)) gatesOf.set(G.key, []); gatesOf.get(G.key).push(G); }
    for (const e of S.etapas || []) {
      // el muro es sólido desde el inicio, para que nadie lo atraviese de lejos
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      gs.forEach((G, n) => { for (const [x, z, d] of gateSolids(G, e.gm)) this.post(`eg-${e.key}-${n}-${x.toFixed(1)}-${z.toFixed(1)}`, x, z, d); });
      const U = URB[e.key];
      info('ce-urb-' + e.key, U ? U[0] : e.n, U ? U[1] : MUROS_DESC, e.c[0], e.c[1], Math.min(e.r, 300), { short: U ? U[0] : e.n });
      // el punto de partida: afuera de la portada principal; si la etapa solo tiene un paso desde la vecina, adentro
      const G = gs.find((q) => q.main && !q.via) || gs.find((q) => !q.via);
      const keys = U ? U[2] : [e.key + 'celeste', e.key];
      if (G) pos([...keys, 'garita' + e.key], [G.x + G.ox * 16, G.z + G.oz * 16]);
      else if (S.espots && S.espots[e.key]) pos(keys, S.espots[e.key]);
      north.site('ce-etapa-' + e.key, e.c[0], e.c[1], e.r + 60, () => {
        const g = new THREE.Group(), b = new Builder(), gl = new Builder();
        drawWall(b, e, north.lowSpec);
        for (const q of gs) drawGate(b, gl, g, this.h, q, e);
        return this.pack(g, b, null, gl);
      });
    }

    // las fachadas de las fotos de Ciudad Celeste en las casas de las etapas (src/celestefach.js), en grupos de 200 m
    {
      const F = S.fach || [], cells = new Map();
      for (let i = 0; i + 6 < F.length; i += 7) {
        const k = Math.floor(F[i] / 200) + '_' + Math.floor(F[i + 1] / 200);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(...F.slice(i, i + 7));
      }
      for (const [k, L] of cells) {
        const [i, j] = k.split('_').map(Number);
        north.site('ce-fach-' + k, i * 200 + 100, j * 200 + 100, 140 + 150, () => {
          const g = new THREE.Group(), b = new Builder();
          fachadas(b, L, north.lowSpec);
          if (b.idx.length) g.add(this.mesh(b));
          return g;
        });
      }
    }

    // ---------- Isla Celeste y el club de Babor ----------
    if (S.isla) {
      const [ix, iz] = cen(S.isla);
      let R = 0;
      for (let i = 0; i < S.isla.length; i += 2) R = Math.max(R, Math.hypot(S.isla[i] - ix, S.isla[i + 1] - iz));
      info('ce-isla', 'Isla Celeste', 'La isla de Ciudad Celeste entre el canal y el río Babahoyo: Estribor al oeste, Babor al este con su club, y el malecón que le da la vuelta.' + (S.islaPuente === false ? ' (El puente de entrada todavía no está en los datos de OpenStreetMap.)' : ''), ix, iz, R + 40, { short: 'Isla Celeste', big: true });
      north.site('ce-malecon', ix, iz, R + 120, () => this.malecon());
    }
    if (S.clubbabor) {
      const f = (this.fr.clubbabor = frame(S.clubbabor, FR.clubbabor));
      this.solidOnce('clubbabor', S.clubbabor);
      w.treeClear.push({ x: f.cx, z: f.cz, r: 60 });
      info('ce-clubbabor', 'Club de Babor (Isla Celeste)', 'El club de la urbanización Babor en Isla Celeste: la casa club, la piscina con tobogán, la de estilo playa y la de los niños con chorros, dos canchas de tenis, la cancha múltiple y el gimnasio al aire libre.' + ap, f.cx, f.cz, 120, { short: 'Club Babor', big: true });
      north.site('ce-clubbabor', f.cx, f.cz, 170, () => this.club(f));
      pos(['clubbabor', 'babor', 'islaceleste'], f.F(0, f.D / 2 + 14));
    }

    // ---------- Estribor por dentro: el Área Social, el parque Oasis y los solares con sus casas ----------
    if (S.estribor) this.estriborInit(S.estribor, info, pos);

    // ---------- el Colegio Alemán Humboldt por dentro, con su reja y sus paredes (src/humboldt.js) ----------
    if (S.humb) humboldtInit(this, S.humb, info, pos);

    // los puntos sobre la calle que calculó el armado de datos mandan sobre los de delante de cada lugar
    for (const [k, p] of Object.entries(S.spots || {})) lm.pos[k] = [p.x - 25, p.z - 25];
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, bw, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    this.flushSigns(g);
    return g;
  }
  sign2(f, text, wd, ht, opts, u, v, y, back = false) {
    const [x, z] = f.F(u, v), s = back ? -1 : 1;
    this._signs.push([text, wd, ht, opts, x, y, z, f.nx * s, f.nz * s]);
  }
  get _signs() { return (this.__signs = this.__signs || []); }
  flushSigns(g) {
    for (const [text, wd, ht, opts, x, y, z, nx, nz] of this._signs) g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, nx, nz));
    this.__signs = [];
  }
  base(f) { return Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)))); }

  build(key, kind, f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = this.base(f);
    if (kind === 'mall') this.mall(key, f, y, b, bw, gl);
    else if (kind === 'town') this.town(f, y, b, bw, gl);
    else if (kind === 'school') this.school(key, f, y, b, bw, gl);
    else if (kind === 'towers') this.towers(f, y, b, bw, gl);
    else if (kind === 'piazza') this.piazza(f, y, b, bw, gl);
    else if (kind === 'porto') this.porto(f, y, b, bw, gl);
    this.parking(key, f, y, b);
    return this.pack(g, b, bw, gl);
  }
  // el cuerpo de un edificio: la huella de OSM levantada, o la caja del marco
  body(key, f, y, H, wall, roof, b, bw, windows = true) {
    if (this.osm.has(key)) addPrism(windows ? bw : b, this.h.ccw(this.S[key]), y - 0.3, y + H, wall, roof, { windows });
    else if (windows) addPrism(bw, this.h.ccw(f.rect(-f.L / 2, f.L / 2, -f.D / 2, f.D / 2)), y - 0.3, y + H, wall, roof);
    else f.box(b, 0, 0, y - 0.3, f.L, H + 0.3, f.D, wall);
  }
  // autos parqueados frente a la fachada, solo dentro del lote (o en una franja corta si no hay lote)
  parking(key, f, y, b) {
    const lot = this.S.lots && this.S.lots[key], r = rng(key.length * 31 + 7);
    const n = this.north.lowSpec ? 6 : 14;
    let k = 0;
    for (const v of [f.D / 2 + 9, f.D / 2 + 16]) for (let u = -f.L / 2 + 4; u < f.L / 2 - 3 && k < n; u += 3.1) {
      if (r() < 0.45) continue;
      const [x, z] = f.F(u, v);
      if (lot ? !pointIn(x, z, lot) : v > f.D / 2 + 10) continue;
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

  // ---------- centro comercial de uno o dos pisos ----------
  mall(key, f, y, b, bw, gl) {
    const St = STYLE[key], H = St.H, v = f.D / 2, L = f.L;
    // paredes lisas de centro comercial (sin ventanas de oficina) con un remate de color arriba
    this.body(key, f, y, H, St.wall, '#c9c6bf', b, bw, false);
    if (this.osm.has(key)) {
      const r = this.h.ccw(this.S[key]), cx = r.reduce((a, c, i) => a + (i % 2 ? 0 : c), 0) / (r.length / 2), cz = r.reduce((a, c, i) => a + (i % 2 ? c : 0), 0) / (r.length / 2);
      const big = r.map((c, i) => (i % 2 ? cz + (c - cz) * 1.004 : cx + (c - cx) * 1.004));
      addPrism(b, big, y + H - 1.3, y + H + 0.5, St.trim, '#c9c6bf', { windows: false });
    } else {
      f.box(b, 0, 0, y + H - 1.3, L + 0.3, 1.8, f.D + 0.3, St.trim);
    }
    const fv = v + 0.2; // la fachada del frente, apenas por fuera de la huella
    // vitrinas de la planta baja y del segundo piso, con pilastras cada 9 m
    f.box(b, 0, fv, y + 0.35, L - 2, 3.1, 0.3, St.glass);
    f.box(b, 0, fv + 1.4, y + 3.6, L, 0.35, 2.8, St.trim);
    if (St.floors === 2) {
      f.box(b, 0, fv, y + 4.6, L - 2, 2.7, 0.3, St.glass);
      f.box(b, 0, fv + 0.9, y + 7.5, L, 0.3, 1.8, St.trim);
    }
    for (let u = -L / 2 + 4.5; u < L / 2 - 4; u += 9) f.box(b, u, fv + 0.2, y, 0.9, H - 1.3, 0.5, '#e4dfd4');
    // la entrada principal: un volumen de vidrio más alto que el resto, con el nombre encima
    f.box(b, 0, fv + 0.5, y, 16, H + 2.2, 1.2, St.glass);
    f.box(b, 0, fv + 0.5, y + H + 2.2, 16.6, 0.7, 1.6, St.trim);
    for (const s of [-1, 1]) f.box(b, s * 8.3, fv + 0.5, y, 0.8, H + 2.2, 1.4, St.trim);
    f.box(b, 0, v + 0.6, y + H + 2.9, Math.min(L * 0.5, 30), 2.6, 0.6, St.trim); // el letrero, sobre la entrada
    // atrás: andenes de carga y puertas enrollables
    for (let u = -L / 2 + 8; u < -L / 2 + 8 + Math.min(4, Math.floor(L / 30)) * 7; u += 7) {
      f.box(b, u, -v - 0.15, y, 4.2, 4.2, 0.3, '#8c9196');
      f.box(b, u, -v - 1.5, y, 5.4, 1.2, 3, '#a9a59c');
    }
    this.canopy(f, b, gl, 0, y, 9, 4.2, St.trim);
    const sw = Math.min(f.L * 0.45, 24);
    this.sign2(f, St.sign, sw, 1.7, { bg: St.bg, fg: '#ffffff', sub: St.sub }, 0, v + 1.0, y + H + 4.2);
    // aire acondicionado en el techo
    const r = rng(key.length * 13);
    for (let k = 0; k < (this.north.lowSpec ? 2 : 5); k++) f.box(b, (r() - 0.5) * f.L * 0.6, (r() - 0.5) * f.D * 0.5, y + H, 2.4, 1.3, 1.6, '#bfc3c6');
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x, z] = f.F(s * (f.L / 2 - 3 - k * 9), v + 5.5); palm(b, x, heightAt(x, z), z, 0.85); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 - 8), v + 19); lamp(b, gl, x, heightAt(x, z), z, 7); }
  }

  // ---------- Batán Town Center: locales en U alrededor del jardín y la torre de oficinas ----------
  town(f, y, b, bw, gl) {
    const L = f.L, D = f.D, v = D / 2, WING = 11, H = 8.4, TRIM = '#2f3f4c';
    // alas: izquierda, derecha y fondo (dos pisos de locales con ventanas)
    for (const s of [-1, 1]) addPrism(bw, this.h.ccw(f.rect(s > 0 ? L / 2 - WING : -L / 2, s > 0 ? L / 2 : -L / 2 + WING, -v, v)), y - 0.3, y + H, '#ecebe7', '#bdbab3');
    addPrism(bw, this.h.ccw(f.rect(-L / 2 + WING, L / 2 - WING, -v, -v + WING)), y - 0.3, y + H, '#ecebe7', '#bdbab3');
    // la torre de oficinas sobre el ala del fondo
    addPrism(bw, this.h.ccw(f.rect(-L * 0.22, L * 0.22, -v + 0.5, -v + WING - 0.5)), y + H, y + H + 13, '#d9e2e8', '#a9b1b6');
    f.box(b, 0, -v + WING / 2, y + H + 13, L * 0.44 + 0.6, 0.5, WING - 0.4, TRIM);
    // corredores y barandas del segundo piso hacia el jardín
    for (const s of [-1, 1]) f.box(b, s * (L / 2 - WING - 1.2), WING / 2 - 0.5, y + 4.2, 2.4, 0.3, D - WING - 1, TRIM);
    f.box(b, 0, -v + WING + 1.2, y + 4.2, L - WING * 2, 0.3, 2.4, TRIM);
    // el jardín central: césped, caminos, árboles y la fuente
    const gu = L - WING * 2, gv = D - WING;
    f.box(b, 0, WING / 2, y, gu, 0.12, gv, '#6f9a4f');
    f.box(b, 0, WING / 2, y + 0.12, 3, 0.04, gv, '#d8cfbf');
    f.box(b, 0, WING / 2, y + 0.12, gu, 0.04, 3, '#d8cfbf');
    {
      const [x, z] = f.F(0, WING / 2);
      b.addGeometry(PRIM.cyl12, M(x, y + 0.35, z, 6, 0.7, 6), '#cfc8ba');
      b.addGeometry(PRIM.cyl12, M(x, y + 0.72, z, 5.2, 0.06, 5.2), '#5aa6c8');
      b.addGeometry(PRIM.cyl8, M(x, y + 1.4, z, 0.5, 1.4, 0.5), '#e6e2d8');
    }
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const [x, z] = f.F((su * gu) / 4, WING / 2 + (sv * gv) / 4);
      tree(b, x, y, z, 0.9, '#4f8a3f');
      const [bx, bz] = f.F((su * gu) / 4 + su * 4, WING / 2 + (sv * gv) / 4);
      bench(b, bx, y, bz, f.a + Math.PI / 2);
    }
    // vitrinas hacia la calle en las puntas de las alas
    for (const s of [-1, 1]) f.box(b, s * (L / 2 - WING / 2), v + 0.06, y + 0.4, WING - 1, 3, 0.12, '#7fa0b6');
    // el pórtico de entrada al jardín con el nombre
    for (const s of [-1, 1]) f.box(b, s * (gu / 2 - 0.6), v - 0.6, y, 1.2, 7, 1.2, TRIM);
    f.box(b, 0, v - 0.6, y + 7, gu, 1.6, 1.4, TRIM);
    this.sign2(f, 'BATÁN TOWN CENTER', Math.min(gu - 2, 22), 1.4, { bg: TRIM, fg: '#ffffff', sub: 'LOCALES Y OFICINAS' }, 0, v + 0.2, y + 7.8);
    // la segunda etapa en obra: andamio y malla verde en el ala derecha
    if (!this.north.lowSpec) {
      const u0 = L / 2 - WING / 2;
      f.box(b, u0, 0, y + H, WING - 1, 6, D * 0.5, '#b9b6ae');
      for (let k = -2; k <= 2; k++) f.box(b, u0 - WING / 2 + 0.2, k * (D * 0.1), y + H, 0.15, 6.5, 0.15, '#7b7f83');
      f.box(b, u0 - WING / 2 + 0.05, 0, y + H + 0.5, 0.06, 5, D * 0.5, '#2f6b45');
    }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 + 4), v + 4); lamp(b, gl, x, heightAt(x, z), z, 7); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const [x, z] = f.F(s * (gu / 2 - 4 - k * 8), v + 3.5); palm(b, x, heightAt(x, z), z, 0.8); }
  }

  // ---------- colegio: aulas con corredor, el asta con las banderas y el letrero de la entrada ----------
  school(key, f, y, b, bw, gl) {
    const St = STYLE[key], v = f.D / 2;
    this.body(key, f, y, St.H, St.wall, '#b6b0a4', b, bw);
    if (!this.osm.has(key)) {
      // aleros entre los pisos y el corredor al frente
      for (const hh of [3.6, 7.2]) if (hh < St.H) f.box(b, 0, v + 0.9, y + hh, f.L, 0.25, 1.8, St.trim);
      f.box(b, 0, 0, y + St.H, f.L + 0.6, 0.5, f.D + 0.6, St.trim);
    }
    // la portada de la entrada con el nombre
    const ev = v + 12, ey = heightAt(...f.F(0, ev));
    for (const s of [-1, 1]) f.box(b, s * 5, ev, ey, 1.4, 4.6, 1.4, St.wall);
    f.box(b, 0, ev, ey + 4.6, 12, 1.4, 1.6, St.trim);
    this.sign2(f, St.sign, Math.min(11, St.sign.length * 0.5), 1, { bg: St.bg, fg: '#ffffff', sub: St.sub }, 0, ev + 0.85, ey + 5.3);
    this.sign2(f, St.sign, Math.min(11, St.sign.length * 0.5), 1, { bg: St.bg, fg: '#ffffff', sub: St.sub }, 0, ev - 0.85, ey + 5.3, true);
    // banderas
    (St.flags || []).forEach((k, i) => {
      const [x, z] = f.F(-f.L / 2 + 6 + i * 5, v + 6);
      if (k === 'de') {
        b.addGeometry(PRIM.cyl6, M(x, heightAt(x, z) + 5, z, 0.18, 10, 0.18), '#d9dcdf');
        const tx = -f.nz, tz = f.nx, a = Math.atan2(tz, tx);
        const cx = x + tx * 2.05, cz = z + tz * 2.05, yy = heightAt(x, z) + 10 - 0.2;
        [['#1b1b1b', 0], ['#c8102e', 1], ['#f5c400', 2]].forEach(([c, j]) => obx(b, cx, yy - (j + 1) * 0.65, cz, 3.8, 0.65, 0.06, a, c));
      } else flag(b, x, heightAt(x, z), z, 10, f.nx, f.nz, k);
    });
    // cancha múltiple a un costado (si hay lugar dentro del lote, o en el colegio alemán)
    if (St.court) {
      const cu = f.L / 2 + 18, [x, z] = f.F(cu, 0), yy = heightAt(x, z);
      f.box(b, cu, 0, yy, 30, 0.08, 18, '#3f7f6a');
      for (const s of [-1, 1]) f.box(b, cu + s * 14, 0, yy, 0.2, 3.2, 0.2, '#e8e8e4');
      for (const s of [-1, 1]) f.box(b, cu, s * 9, yy, 30, 2.2, 0.06, '#9aa0a4');
    }
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F((k * f.L) / 5, v + 4); tree(b, x, heightAt(x, z), z, 0.8, '#4f8a3f'); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * 8, ev + 2); lamp(b, gl, x, heightAt(x, z), z, 5); }
  }

  // ---------- Plaza Celeste: dos torres de oficinas sobre la planta de locales ----------
  towers(f, y, b, bw, gl) {
    const L = f.L, D = f.D, v = D / 2, TRIM = '#2a6f9e';
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + 5, '#eef0ef', '#bfc4c6');
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 3.2, 0.12, '#7fa9c6');
    f.box(b, 0, v + 1.3, y + 4, L, 0.3, 2.6, TRIM);
    const TW = L * 0.34, TD = D * 0.8, TH = this.north.lowSpec ? 16 : 20;
    for (const s of [-1, 1]) {
      const u = s * (L / 2 - TW / 2 - 2);
      addPrism(bw, this.h.ccw(f.rect(u - TW / 2, u + TW / 2, -TD / 2, TD / 2)), y + 5, y + 5 + TH, '#dfe7ec', '#aab2b7');
      f.box(b, u, 0, y + 5 + TH, TW + 0.5, 0.6, TD + 0.5, TRIM);
      // franjas verticales de vidrio azul en la cara de la calle
      for (const k of [-1, 0, 1]) f.box(b, u + (k * TW) / 3, TD / 2 + 0.05, y + 5.5, 1.2, TH - 1, 0.1, '#4f86ad');
    }
    // el puente de vidrio entre las torres
    f.box(b, 0, 0, y + 5 + TH * 0.55, L - TW * 2 - 4, 3, 5, '#7fa9c6');
    this.sign2(f, 'PLAZA CELESTE', 14, 1.6, { bg: TRIM, fg: '#ffffff', sub: 'LOCALES Y OFICINAS' }, 0, v + 2.7, y + 5.4);
    this.canopy(f, b, gl, 0, y, 8, 3.8, TRIM);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x, z] = f.F(s * (L / 2 - 4 - k * 10), v + 5); palm(b, x, heightAt(x, z), z, 0.85); }
  }

  // ---------- La Piazza: portales de arcos, la torre y techos de teja ----------
  piazza(f, y, b, bw, gl) {
    const L = f.L, D = f.D, v = D / 2, WALL = '#efd9b6', TEJA = '#b0502e', H = 6.5;
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v - 4)), y - 0.3, y + H, WALL, TEJA);
    // el portal con arcos (columnas, la viga y la cubierta)
    const n = Math.max(6, Math.round(L / 5));
    for (let k = 0; k <= n; k++) f.box(b, -L / 2 + (k * L) / n, v - 0.5, y, 0.9, 4.2, 0.9, '#f4e6cc');
    f.box(b, 0, v - 0.5, y + 4.2, L + 0.9, 0.9, 1, '#f4e6cc');
    f.box(b, 0, v - 2.2, y + 5.1, L + 0.9, 0.4, 4.4, TEJA);
    for (let k = 0; k < n; k++) f.box(b, -L / 2 + ((k + 0.5) * L) / n, v - 0.5, y + 3.3, L / n - 1.6, 0.9, 0.95, '#f4e6cc');
    f.box(b, 0, v - 4 + 0.06, y + 0.3, L - 2, 3, 0.1, '#86a8bd');
    // la torre del reloj en una esquina
    const tu = -L / 2 + 4;
    f.box(b, tu, v - 3, y, 5, 15, 5, WALL);
    f.box(b, tu, v - 3, y + 15, 5.6, 0.5, 5.6, '#f4e6cc');
    {
      const [x, z] = f.F(tu, v - 3);
      b.addGeometry(PRIM.cone4, M(x, y + 16.8, z, 5.6, 3.2, 5.6, -f.a + Math.PI / 4), TEJA);
      const [cx, cz] = f.F(tu, v - 0.45);
      b.addGeometry(PRIM.cyl12, M(cx, y + 12.5, cz, 2.4, 0.15, 2.4, -f.a, Math.PI / 2), '#fbf6ea');
      gl.addGeometry(PRIM.box, M(cx + f.nx * 0.1, y + 12.5, cz + f.nz * 0.1, 0.12, 0.9, 0.06, -f.a), '#3a2a1a');
    }
    this.sign2(f, 'LA PIAZZA', 12, 1.5, { bg: '#7a3b22', fg: '#fff6e6', sub: 'CIUDAD CELESTE' }, 4, v + 0.1, y + 6.2);
    // la placita con macetas y sombrillas al frente
    for (let k = -2; k <= 2; k++) {
      const [x, z] = f.F(6 + k * 7, v + 6), yy = heightAt(x, z);
      b.addGeometry(PRIM.cyl6, M(x, yy + 1.1, z, 0.1, 2.2, 0.1), '#e9e6dc');
      b.addGeometry(PRIM.cone8, M(x, yy + 2.4, z, 3, 0.6, 3), k % 2 ? '#2f6b45' : '#f2ece0');
      obx(b, x + f.tx * 2.5, yy, z + f.tz * 2.5, 0.8, 0.7, 0.8, f.a, '#a8553a');
    }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 6), v + 10); lamp(b, gl, x, heightAt(x, z), z, 5); }
  }

  // ---------- Porto Celeste: locales con terraza hacia el canal ----------
  porto(f, y, b, bw, gl) {
    const L = f.L, D = f.D, v = D / 2, TRIM = '#2b5d7c';
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + 4.2, '#f6f4ef', '#d2cec6');
    addPrism(bw, this.h.ccw(f.rect(-L / 2 + 6, L / 2 - 6, -v, v - 4)), y + 4.2, y + 8, '#f6f4ef', '#d2cec6');
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 2.9, 0.12, '#7fa9c6');
    f.box(b, 0, v - 2, y + 4.2, L - 12, 1, 0.12, '#ffffff');
    f.box(b, 0, v + 1.2, y + 3.4, L, 0.3, 2.4, TRIM);
    // la terraza de madera del lado de atrás (el canal), con sombrillas
    f.box(b, 0, -v - 4, y + 0.2, L - 4, 0.25, 8, '#a2825e');
    for (let k = -2; k <= 2; k++) {
      const [x, z] = f.F(k * (L / 6), -v - 4);
      b.addGeometry(PRIM.cyl6, M(x, y + 1.4, z, 0.1, 2.4, 0.1), '#e9e6dc');
      b.addGeometry(PRIM.cone8, M(x, y + 2.8, z, 3.2, 0.6, 3.2), k % 2 ? TRIM : '#f2f2ee');
    }
    this.sign2(f, 'PORTO CELESTE', 12, 1.4, { bg: TRIM, fg: '#ffffff', sub: 'ISLA CELESTE' }, 0, v - 1.9, y + 6.4);
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 + 3), v + 2); palm(b, x, heightAt(x, z), z, 0.85); lamp(b, gl, x + f.nx * 3, heightAt(x, z), z + f.nz * 3, 5); }
  }

  // ---------- Parque Bicentenario ----------
  park(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), ring = this.S.bicentenario, r = rng(2026);
    const y = heightAt(f.cx, f.cz), low = this.north.lowSpec;
    const inside = (u, v, m = 4) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([du, dv]) => pointIn(...f.F(u + du, v + dv), ring));
    // caminos en cruz y un anillo alrededor de la plaza
    f.box(b, 0, 0, y, 3, 0.06, f.D - 10, '#d6cdbd');
    f.box(b, 0, 0, y, f.L - 10, 0.06, 3, '#d6cdbd');
    for (let k = 0; k < 20; k++) {
      const t0 = (k / 20) * TAU, t1 = ((k + 1) / 20) * TAU, R = 11;
      const u0 = Math.cos(t0) * R, v0 = Math.sin(t0) * R, u1 = Math.cos(t1) * R, v1 = Math.sin(t1) * R;
      f.box(b, (u0 + u1) / 2, (v0 + v1) / 2, y, Math.hypot(u1 - u0, v1 - v0) + 0.4, 0.07, 2.4, '#d6cdbd', Math.atan2(v1 - v0, u1 - u0));
    }
    // el monumento: base escalonada, obelisco y la placa
    const [mx, mz] = f.F(0, 0);
    b.addGeometry(PRIM.box, M(mx, y + 0.3, mz, 6, 0.6, 6, -f.a), '#d9d4c8');
    b.addGeometry(PRIM.box, M(mx, y + 0.8, mz, 4.2, 0.5, 4.2, -f.a), '#e6e1d6');
    b.addGeometry(PRIM.box, M(mx, y + 5.5, mz, 1.6, 9, 1.6, -f.a), '#f1eee6');
    b.addGeometry(PRIM.cone4, M(mx, y + 10.6, mz, 2.2, 1.4, 2.2, -f.a + Math.PI / 4), '#c9a44a');
    this.sign2(f, 'BICENTENARIO', 3.6, 0.7, { bg: '#2a3d58', fg: '#f2e3b0', sub: 'SAMBORONDÓN' }, 0, 2.15, y + 1.9);
    { const [fx, fz] = f.F(4.5, -4.5); flag(b, fx, y, fz, 9, f.nx, f.nz, 'ec'); }
    // árboles, bancas y faroles por los caminos
    for (let k = 0; k < (low ? 26 : 55); k++) {
      const u = (r() - 0.5) * f.L, v = (r() - 0.5) * f.D;
      if (Math.abs(u) < 3.5 || Math.abs(v) < 3.5 || Math.hypot(u, v) < 15 || !inside(u, v, 3)) continue;
      const [x, z] = f.F(u, v);
      if (r() < 0.3) palm(b, x, heightAt(x, z), z, 0.8 + r() * 0.3); else tree(b, x, heightAt(x, z), z, 0.8 + r() * 0.5, r() < 0.5 ? '#4f8a3f' : '#3f7a3a');
    }
    for (let k = -3; k <= 3; k++) {
      if (!k) continue;
      for (const [u, v, a] of [[k * 9, 3.2, f.a], [3.2, k * 9, f.a + Math.PI / 2]]) {
        if (!inside(u, v, 1)) continue;
        const [x, z] = f.F(u, v);
        if (k % 2) bench(b, x, heightAt(x, z), z, a); else lamp(b, gl, x, heightAt(x, z), z, 4.5);
      }
    }
    // los juegos para niños en un cuadrante
    {
      const u = f.L / 4, v = -f.D / 4;
      if (inside(u, v, 8)) {
        f.box(b, u, v, y, 14, 0.1, 12, '#d9b37a');
        f.box(b, u - 3, v, y, 0.25, 3, 0.25, '#d0342c');
        f.box(b, u + 3, v, y, 0.25, 3, 0.25, '#d0342c');
        f.box(b, u, v, y + 3, 6.2, 0.25, 0.25, '#d0342c');
        for (const s of [-1, 1]) f.box(b, u + s * 1.3, v, y + 0.6, 0.8, 0.1, 0.5, '#2b4c7e');
        f.box(b, u + 4, v + 4, y, 2, 2.4, 2, '#f2c230');
        f.box(b, u + 4, v + 1.6, y + 0.6, 1, 0.2, 4, '#2f8a57', -0.5);
      }
    }
    this.flushSigns(g);
    if (b.idx.length) g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- portada de urbanización (como las de la Vía a la Costa) ----------
  // la capilla del santuario: blanca, con techo a dos aguas, el campanario sobre la entrada y la plaza al frente
  santuario(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(1914), low = this.north.lowSpec;
    const y = this.base(f), W = 8, C0 = -9, C1 = 2.4, top = y + 0.4 + 5.2, th = 0.62, half = W / 2 + 0.5;
    const white = '#f6f4ee', roof = '#8a4b3a', cc = (C0 + C1) / 2, len = C1 - C0;
    f.box(b, 0, cc, y - 0.2, W + 3, 0.6, len + 3, '#d8d3c8');
    f.box(b, 0, cc, y + 0.4, W, 5.2, len, white);
    // el techo a dos aguas y sus hastiales
    for (const sg of [-1, 1]) {
      const [x, z] = f.F((sg * half) / 2, cc);
      b.addGeometry(PRIM.box, M(x, top + (half / 2) * Math.tan(th), z, half / Math.cos(th) + 0.1, 0.22, len + 1, -f.a, 0, -sg * th), roof);
    }
    for (const v of [C0 + 0.15, C1 - 0.15]) for (let k = 0; k < 6; k++) f.box(b, 0, v, top + (k * half * Math.tan(th)) / 6, W * (1 - (k + 0.5) / 6), (half * Math.tan(th)) / 6, 0.3, white);
    // la puerta, el óculo y las ventanas de los costados
    f.box(b, 0, C1 + 0.06, y + 0.4, 1.8, 2.7, 0.1, '#6b4a2e');
    f.box(b, 0, C1 + 0.06, y + 3.6, 1.1, 1.1, 0.1, '#8fb3cf');
    for (const sg of [-1, 1]) for (const v of [-6.5, -2.5]) f.box(b, sg * (W / 2 + 0.05), v, y + 2, 0.1, 1.6, 0.9, '#8fb3cf');
    // el campanario sobre la entrada, con la cruz
    const by = top + half * Math.tan(th) - 0.4;
    f.box(b, 0, C1 - 1.2, by, 1.6, 2.2, 1.6, white);
    f.box(b, 0, C1 - 1.2, by + 0.5, 1.7, 1, 1.0, '#3a3a3a');
    { const [x, z] = f.F(0, C1 - 1.2); b.addGeometry(PRIM.cone4, M(x, by + 2.2 + 0.8, z, 2.1, 1.6, 2.1, -f.a + Math.PI / 4), roof); }
    f.box(b, 0, C1 - 1.2, by + 3.8, 0.14, 1.3, 0.14, '#c9a44a');
    f.box(b, 0, C1 - 1.2, by + 4.6, 0.7, 0.14, 0.14, '#c9a44a');
    // la plaza con la cruz grande, las bancas y los árboles
    const pv0 = C1 + 1.5, pv1 = f.D / 2 - 1;
    f.box(b, 0, (pv0 + pv1) / 2, y, Math.min(18, f.L - 4), 0.06, pv1 - pv0, '#e2dccf');
    f.box(b, -6.5, pv0 + 3, y, 0.4, 5.5, 0.4, '#7a5a3a');
    f.box(b, -6.5, pv0 + 3, y + 3.8, 2.2, 0.35, 0.4, '#7a5a3a');
    for (const u of [-3.2, 3.2]) for (let k = 0; k < (low ? 2 : 3); k++) { const [x, z] = f.F(u, pv0 + 2 + k * 2.6); bench(b, x, y, z, f.a); }
    for (const [u, v] of [[-8, -10], [8, -10], [-8, -1], [8, -1], [-8.5, pv1 - 2], [8.5, pv1 - 2]]) {
      if (Math.abs(u) > f.L / 2 || Math.abs(v) > f.D / 2) continue;
      const [x, z] = f.F(u, v);
      tree(b, x, heightAt(x, z), z, 0.8 + r() * 0.4, r() < 0.5 ? '#4f8a3f' : '#3f7a3a');
    }
    for (const sg of [-1, 1]) { const [x, z] = f.F(sg * 5.5, pv1 - 1); lamp(b, gl, x, heightAt(x, z), z, 4.5); }
    // el letrero en un muro bajo junto a la plaza
    f.box(b, 5.5, pv1 - 0.6, y, 7.2, 1.3, 0.4, '#e8e3d8');
    this.sign2(f, 'SANTUARIO DE SCHOENSTATT', 6.6, 0.9, { bg: '#3b4f6b', fg: '#ffffff', sub: 'SAMBORONDÓN' }, 5.5, pv1 - 0.38, y + 0.75);
    return this.pack(g, b, null, gl);
  }
  // la entrada al santuario desde la avenida: dos pilares, el arco con el nombre y una cruz
  schGate(E) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(E.x, E.z), tx = -E.oz, tz = E.ox, a = Math.atan2(tz, tx), half = E.w / 2 + 1.5;
    for (const sg of [-1, 1]) {
      const x = E.x + tx * sg * half, z = E.z + tz * sg * half;
      obx(b, x, y, z, 1.6, 5, 1.6, a, '#ece7dc');
      obx(b, x, y + 5, z, 2, 0.4, 2, a, '#8a4b3a');
      gl.addGeometry(PRIM.sphere, M(x, y + 5.7, z, 0.5, 0.5, 0.5), '#fff1c8');
    }
    obx(b, E.x, y + 4.2, E.z, half * 2 + 1.6, 1.1, 1, a, '#3b4f6b');
    obx(b, E.x, y + 5.3, E.z, 0.16, 1.4, 0.16, a, '#c9a44a');
    obx(b, E.x, y + 6.0, E.z, 0.8, 0.16, 0.16, a, '#c9a44a');
    twoSided(g, this.h, 'SANTUARIO DE SCHOENSTATT', Math.min(half * 2 - 0.5, 10), 0.9, { bg: '#3b4f6b', fg: '#ffffff', sub: 'CIUDAD CELESTE' }, E.x, y + 4.75, E.z, E.ox, E.oz, 0.55);
    for (const sg of [-1, 1]) { const x = E.x + tx * sg * (half + 2.5) - E.ox * 2, z = E.z + tz * sg * (half + 2.5) - E.oz * 2; palm(b, x, heightAt(x, z), z, 0.85); }
    if (b.idx.length) g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  gate(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(G.x, G.z), tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), half = G.w / 2 + 2;
    const [stone, band, fg] = { magno: ['#e9e4d8', '#3c6b4a', '#ffffff'], estribor: ['#eef1f4', '#1d4f7a', '#ffffff'], babor: ['#eef1f4', '#7a2a2a', '#ffffff'] }[G.key] || ['#eeeae2', '#33475b', '#ffffff'];
    for (const s of [-1, 1]) {
      const x = G.x + tx * s * half, z = G.z + tz * s * half;
      obx(b, x, y, z, 1.8, 6, 1.8, a, stone);
      obx(b, x, y + 6, z, 2.3, 0.5, 2.3, a, band);
      gl.addGeometry(PRIM.sphere, M(x, y + 6.8, z, 0.6, 0.6, 0.6), '#fff1c8');
    }
    obx(b, G.x, y + 5, G.z, half * 2 + 1.8, 1.3, 1.2, a, band);
    twoSided(g, this.h, G.name, Math.min(half * 2 - 1, 12), 1.1, { bg: band, fg, sub: G.key === 'magno' ? 'URBANIZACIÓN' : 'ISLA CELESTE' }, G.x, y + 5.65, G.z, G.ox, G.oz, 0.65);
    // un ancla de adorno en las portadas de la isla
    if (G.key !== 'magno') {
      const x = G.x + tx * (half + 1.2) + G.ox * 1.2, z = G.z + tz * (half + 1.2) + G.oz * 1.2;
      obx(b, x, y + 1.2, z, 0.25, 2.2, 0.25, a, '#2a3440');
      obx(b, x, y + 3.1, z, 1.2, 0.2, 0.25, a, '#2a3440');
      obx(b, x, y + 1.1, z, 1.8, 0.25, 0.25, a, '#2a3440');
    }
    // plumas de entrada y salida
    for (const s of [-1, 1]) {
      const bx = G.x + tx * s * 0.6 - G.ox * s * 2.5, bz = G.z + tz * s * 0.6 - G.oz * s * 2.5;
      obx(b, bx, y, bz, 0.5, 1.1, 0.5, a, '#f2c230');
      for (let k = 0; k < 4; k++) {
        const u = s * (0.6 + k * 0.9 + 0.45);
        obx(b, G.x + tx * u - G.ox * s * 2.5, y + 1.0, G.z + tz * u - G.oz * s * 2.5, 0.9, 0.12, 0.12, a, k % 2 ? '#ffffff' : '#d0342c');
      }
    }
    // garita
    const gx = G.x + tx * (half + 3.2) - G.ox * 4, gz = G.z + tz * (half + 3.2) - G.oz * 4, gy = heightAt(gx, gz);
    obx(b, gx, gy, gz, 3.2, 2.8, 3.2, a, stone);
    obx(b, gx, gy + 2.8, gz, 4, 0.35, 4, a, band);
    obx(b, gx + G.ox * 1.62, gy + 1.1, gz + G.oz * 1.62, 2.2, 1, 0.06, a, '#9cc0d8');
    gl.addGeometry(PRIM.box, M(gx, gy + 2.6, gz, 1, 0.12, 1), '#fff1c8');
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const x = G.x + tx * s * (half + 2.5 + k * 5) + G.ox * 3, z = G.z + tz * s * (half + 2.5 + k * 5) + G.oz * 3;
      if (k || s < 0) palm(b, x, heightAt(x, z), z, 0.9);
    }
    if (b.idx.length) g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- el malecón de Isla Celeste: faroles y bancas por el sendero que la rodea ----------
  malecon() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = this.S.isla, n = R.length / 2;
    const step = this.north.lowSpec ? 70 : 40;
    const [ix, iz] = cen(R);
    let acc = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x1 = R[i * 2], z1 = R[i * 2 + 1], x2 = R[j * 2], z2 = R[j * 2 + 1], L = Math.hypot(x2 - x1, z2 - z1);
      for (let t = step - acc; t < L; t += step) {
        const x = x1 + ((x2 - x1) * t) / L, z = z1 + ((z2 - z1) * t) / L;
        // del lado de adentro del sendero
        const dx = ix - x, dz = iz - z, l = Math.hypot(dx, dz) || 1, px = x + (dx / l) * 2.2, pz = z + (dz / l) * 2.2;
        if (this.w.inWater && this.w.inWater(px, pz)) continue;
        const y = heightAt(px, pz);
        if (k++ % 2) lamp(b, gl, px, y, pz, 4.5);
        else bench(b, px, y, pz, Math.atan2(z2 - z1, x2 - x1));
      }
      acc = (acc + L) % step;
    }
    if (b.idx.length) g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- el club de Babor: casa club, piscinas, canchas de tenis, cancha múltiple y gimnasio ----------
  club(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = this.base(f), L = f.L, D = f.D, v = D / 2, NAVY = '#1d4f7a';
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + 4.4, '#f7f6f2', '#c9c6bf');
    f.box(b, 0, 0, y + 4.4, L + 1.6, 0.4, D + 1.6, NAVY);
    f.box(b, -L * 0.2, 0, y + 4.8, L * 0.4, 3, D * 0.7, '#f7f6f2');
    f.box(b, -L * 0.2, 0, y + 7.8, L * 0.44, 0.4, D * 0.76, NAVY);
    f.box(b, 0, v + 0.06, y + 0.6, L - 3, 2.6, 0.1, '#7fa9c6');
    this.sign2(f, 'CLUB BABOR', 8, 1.2, { bg: NAVY, fg: '#ffffff', sub: 'ISLA CELESTE' }, L * 0.15, v + 0.3, y + 3.2);
    // detrás de la casa club: las piscinas sobre una losa clara
    const P0 = -v - 3, deck = (u, vv, l, w) => f.box(b, u, vv, y, l, 0.12, w, '#e9e1d0');
    const water = (u, vv, l, w, col = '#3fa7d6') => f.box(b, u, vv, y + 0.08, l, 0.1, w, col);
    deck(0, P0 - 15, L + 20, 30);
    // la piscina de adultos con tobogán
    water(-8, P0 - 12, 25, 12);
    {
      const [x, z] = f.F(-22, P0 - 8);
      obx(b, x, y, z, 2.4, 4.5, 2.4, f.a, '#e8e6e0');
      for (let k = 0; k < 6; k++) {
        const [sx, sz] = f.F(-20.2 + k * 1.4, P0 - 8 - k * 0.5);
        obx(b, sx, y + 4.2 - k * 0.68, sz, 1.6, 0.3, 1.2, f.a + 0.3, k % 2 ? '#f2c230' : '#d0342c');
      }
    }
    // la de estilo playa: entrada en pendiente con arena
    water(14, P0 - 13, 16, 14, '#57bde0');
    f.box(b, 14, P0 - 4.5, y + 0.05, 16, 0.14, 3, '#e8d7a8');
    // la de los niños con chorros
    water(-6, P0 - 25, 10, 6, '#6cc8e8');
    for (let k = 0; k < 4; k++) { const [x, z] = f.F(-9 + k * 2, P0 - 25); b.addGeometry(PRIM.cyl6, M(x, y + 0.9, z, 0.18, 1.6, 0.18), k % 2 ? '#f2c230' : '#2f8a57'); }
    // sombrillas y tumbonas
    if (!this.north.lowSpec) for (let k = 0; k < 6; k++) {
      const u = -L / 2 - 6 + k * 7, vv = P0 - 28.5;
      const [x, z] = f.F(u, vv);
      b.addGeometry(PRIM.cyl6, M(x, y + 1.2, z, 0.1, 2.2, 0.1), '#e9e6dc');
      b.addGeometry(PRIM.cone8, M(x, y + 2.5, z, 3, 0.6, 3), k % 2 ? NAVY : '#f2f2ee');
      f.box(b, u + 1.6, vv, y + 0.12, 0.7, 0.35, 1.9, '#ffffff');
    }
    // dos canchas de tenis, la cancha múltiple y el gimnasio al aire libre, al lado
    const CU = L / 2 + 26;
    for (const vv of [0, -20]) {
      f.box(b, CU, vv, y, 18, 0.08, 34, '#2f7a6a');
      f.box(b, CU, vv, y + 0.08, 11, 0.02, 24, '#3a8fd0');
      f.box(b, CU, vv, y + 0.12, 12, 0.9, 0.08, '#f4f4f0');
      for (const s of [-1, 1]) f.box(b, CU + s * 9, vv, y, 0.08, 3, 34, '#4b5156');
    }
    f.box(b, CU + 26, -10, y, 28, 0.08, 16, '#b0563a');
    for (const s of [-1, 1]) f.box(b, CU + 26 + s * 13, -10, y, 0.2, 3.1, 0.2, '#e8e8e4');
    for (let k = 0; k < 5; k++) {
      const [x, z] = f.F(CU + 16 + k * 4, 12);
      b.addGeometry(PRIM.cyl6, M(x, y + 1.1, z, 0.2, 2.2, 0.2), '#f2c230');
      obx(b, x, y + 2.1, z, 1.8, 0.15, 0.15, f.a, '#2f8a57');
    }
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F(k * 9, v + 8); palm(b, x, heightAt(x, z), z, 0.9); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 + 4), v + 4); lamp(b, gl, x, heightAt(x, z), z, 5); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Estribor (Isla Celeste) por dentro ----------
  // El plano de lotización de la urbanización da los solares, el solar del Área Social y la forma del parque Oasis
  // (pipeline/estribor.mjs). Las casas son edificios de los chunks; aquí va lo de cada solar (la entrada del carro,
  // el muro bajo o el seto, un árbol y a veces el carro), la casa club con sus piscinas y el parque.
  estriborInit(E, info, pos) {
    const north = this.north, w = this.w;
    if (E.social) {
      const f = (this.fr.estsocial = frame(E.social, E.sfront));
      // la casa club va entre las piscinas y el parqueadero del frente
      let vp = -Infinity;
      for (const p of E.pools || []) for (let i = 0; i < p.length; i += 2) vp = Math.max(vp, (p[i] - f.cx) * f.nx + (p[i + 1] - f.cz) * f.nz);
      const c0 = Math.min(Number.isFinite(vp) ? vp + 4 : f.D / 2 - 27, f.D / 2 - 22), cb = [c0, c0 + 13];
      this.solidOnce('estsocial', f.rect(-12, 12, cb[0], cb[1]));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) / 2 });
      info('ce-estsocial', 'Área Social de Estribor', 'La casa club de Estribor, en el solar que el plano de la urbanización deja para el Área Social: el edificio de dos pisos con su terraza, las dos piscinas con la losa, sombrillas y tumbonas, los juegos para niños, la pérgola de las parrillas y el parqueadero al frente. El edificio y lo de alrededor son diseño del juego; las piscinas tienen la forma que trae OpenStreetMap.', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 15, { short: 'Área Social', big: true });
      north.site('ce-estsocial', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 120, () => this.estSocial(f, E, cb));
      pos(['areasocialestribor', 'piscinaestribor'], f.F(0, f.D / 2 + 6));
    }
    if (E.oasis && E.camino) {
      const [cx, cz] = cen(E.oasis);
      let R = 0;
      for (let i = 0; i < E.oasis.length; i += 2) R = Math.max(R, Math.hypot(E.oasis[i] - cx, E.oasis[i + 1] - cz));
      info('ce-estverde', 'Área verde de Estribor', 'El área verde grande de Estribor que baja del Área Social hacia el río: el sendero con bancas y faroles, la laguna con su pileta, las palmeras, el kiosko y el mirador de madera, con parqueaderos a los dos lados. La forma sale del plano de la urbanización; lo de adentro es diseño del juego.', cx, cz, R, { short: 'Área verde', big: true });
      north.site('ce-estverde', cx, cz, R + 140, () => this.estOasis(E));
      pos(['areaverdeestribor'], [cx, cz]);
    }
    if (E.parque && E.parque.p) {
      const Pq = E.parque, [cx, cz] = cen(Pq.p);
      let R = 0;
      for (let i = 0; i < Pq.p.length; i += 2) R = Math.max(R, Math.hypot(Pq.p[i] - cx, Pq.p[i + 1] - cz));
      this.post('estglorieta', Pq.glo[0], Pq.glo[1], 9);
      w.treeClear.push({ x: cx, z: cz, r: R });
      info('ce-oasis', 'Parque Oasis (Estribor)', 'El parque de Estribor junto al malecón, en la orilla sur de la urbanización: el césped con senderos y jardineras redondas, la glorieta de techo oscuro con sus mesas, los juegos para niños, palmas reales, olivos negros y guayacanes, y enfrente, en el parterre al otro lado de la calle, los ficus grandes. La forma, los senderos y la ubicación de los árboles salen de la vista aérea; los modelos son simplificados.', cx, cz, R, { short: 'Parque Oasis', big: true });
      north.site('ce-oasis', cx, cz, R + 160, () => estParque(this, Pq));
      pos(['parqueoasis', 'oasisestribor'], [cx, cz]);
    }
    if (E.casa && E.casa.o) {
      const C = E.casa, [ox, oz] = C.o, [ux, uz] = C.u, vx = -uz, vz = ux, [u0, u1, v0, v1] = CASA_CUERPO;
      const X = (u, v) => [ox + ux * u + vx * v, oz + uz * u + vz * v];
      this.solidOnce('estcasaoasis', [...X(u0, v0 + 3), ...X(u1, v0 + 8), ...X(u1, v1), ...X(u0, v1)]);
      const [cx, cz] = X(0, 13);
      info('ce-casaoasis', 'La casa junto al Parque Oasis (Estribor)', 'La casa de dos pisos al lado del Parque Oasis, hecha según los renders de su diseño: dos losas gruesas en L con vuelos grandes, el volumen de arriba con vidrio de piso a techo detrás de aletas de madera, los paneles de lamas hacia el parque, la piedra laja del garaje y del ingreso, las jardineras con enredaderas que cuelgan de la losa del medio, el cobogó de greca sobre el zócalo, la terraza de madera del fondo con el comedor y la hamaca, y la cerca de listones. De noche se encienden los bañadores de las lamas, los apliques de la piedra, los focos de los aleros y los del jardín. El garaje abierto del frente está vacío.', cx, cz, 18, { short: 'Casa del Oasis' });
      north.site('ce-casaoasis', cx, cz, 220, () => estCasa(this, C));
      pos(['casaoasis', 'casaestribor'], X(2.5, -12));
    }
    // los solares, en grupos de 160 m: cada grupo se arma al acercarse
    const cells = new Map();
    for (const L of E.lots || []) {
      const k = Math.floor((L[0] + L[2]) / 320) + '_' + Math.floor((L[1] + L[3]) / 320);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(L);
    }
    for (const [k, lots] of cells) {
      let cx = 0, cz = 0, R = 0;
      for (const L of lots) { cx += (L[0] + L[2]) / 2 / lots.length; cz += (L[1] + L[3]) / 2 / lots.length; }
      for (const L of lots) R = Math.max(R, Math.hypot((L[0] + L[2]) / 2 - cx, (L[1] + L[3]) / 2 - cz));
      north.site('ce-estcasas-' + k, cx, cz, R + 160, () => this.estCasas(lots));
    }
  }

  // la casa club, las piscinas, los juegos, la pérgola y el parqueadero
  estSocial(f, E, cb) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), low = this.north.lowSpec, r = rng(4471);
    const y = this.base(f), L = f.L, D = f.D, v = D / 2, NAVY = '#1d4f7a', WHITE = '#f6f5f0', [c0, c1] = cb;
    // las piscinas: la losa alrededor, el borde y el agua (con la forma de OSM)
    for (const p of E.pools || []) {
      const ob = orientedBox(p), tx = -ob.uz, tz = ob.ux;
      const deck = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) deck.push(ob.cx + ob.ux * su * (ob.L / 2 + 3.5) + tx * sv * (ob.Wd / 2 + 3.5), ob.cz + ob.uz * su * (ob.L / 2 + 3.5) + tz * sv * (ob.Wd / 2 + 3.5));
      addPrism(b, this.h.ccw(deck), y - 0.3, y + 0.06, '#d9d1c1', '#e9e1d0', { windows: false });
      addPrism(b, this.h.ccw(p), y - 0.3, y + 0.16, '#f1efe8', '#3fa7d6', { windows: false });
      // tumbonas y sombrillas a lo largo de la piscina
      const n = low ? 2 : 4;
      for (let k = 0; k < n; k++) {
        const t = -ob.L / 2 + ((k + 0.5) * ob.L) / n, s = k % 2 ? 1 : -1;
        const x = ob.cx + ob.ux * t + tx * s * (ob.Wd / 2 + 2.2), z = ob.cz + ob.uz * t + tz * s * (ob.Wd / 2 + 2.2);
        obx(b, x, y + 0.06, z, 1.9, 0.35, 0.7, ob.angle, '#ffffff');
        obx(b, x + ob.ux * 0.7, y + 0.3, z + ob.uz * 0.7, 0.6, 0.45, 0.7, ob.angle, '#ffffff');
        b.addGeometry(PRIM.cyl6, M(x - ob.ux * 1.4, y + 1.2, z - ob.uz * 1.4, 0.1, 2.3, 0.1), '#e9e6dc');
        b.addGeometry(PRIM.cone8, M(x - ob.ux * 1.4, y + 2.6, z - ob.uz * 1.4, 3, 0.6, 3), k % 2 ? NAVY : '#f2f2ee');
      }
      // la silla del salvavidas en una esquina
      {
        const x = ob.cx + ob.ux * (ob.L / 2 + 1.6), z = ob.cz + ob.uz * (ob.L / 2 + 1.6);
        for (const s of [-1, 1]) obx(b, x + tx * s * 0.4, y, z + tz * s * 0.4, 0.12, 1.8, 0.12, ob.angle, '#ffffff');
        obx(b, x, y + 1.8, z, 0.8, 0.12, 1, ob.angle, '#ffffff');
        obx(b, x, y + 1.9, z, 0.12, 0.8, 1, ob.angle, '#d0342c');
      }
    }
    // la casa club: planta baja con vidrio hacia las piscinas, segundo piso más corto con terraza y el nombre al frente
    addPrism(bw, this.h.ccw(f.rect(-12, 12, c0, c1)), y - 0.3, y + 4, WHITE, '#c9c6bf');
    addPrism(bw, this.h.ccw(f.rect(-12, 4, c0 + 1, c1)), y + 4, y + 7.6, WHITE, '#c9c6bf');
    f.box(b, 0, (c0 + c1) / 2, y + 4, 25, 0.35, c1 - c0 + 1.2, NAVY);
    f.box(b, -4, (c0 + c1) / 2 + 0.5, y + 7.6, 17, 0.4, c1 - c0 + 0.4, NAVY);
    f.box(b, 0, c0 - 0.07, y + 0.4, 21, 3, 0.1, '#7fa9c6');
    f.box(b, -4, c1 + 0.07, y + 0.4, 6, 2.8, 0.1, '#6f97b3');
    // la baranda de la terraza del segundo piso (del lado del ala de un piso)
    f.box(b, 12 - 0.1, (c0 + c1) / 2, y + 4.35, 0.12, 1.05, c1 - c0, '#e8e8e4');
    f.box(b, 8, c0 + 0.1, y + 4.35, 8, 1.05, 0.12, '#e8e8e4');
    // alero de la entrada
    f.box(b, -4, c1 + 2, y + 3.2, 8, 0.3, 4, NAVY);
    for (const s of [-1, 1]) f.box(b, -4 + s * 3.6, c1 + 3.7, y, 0.3, 3.2, 0.3, '#e8e6e0');
    { const [x, z] = f.F(-4, c1 + 2); gl.addGeometry(PRIM.box, M(x, y + 3.15, z, 1, 0.08, 1, -f.a), '#fff1c8'); }
    this.sign2(f, 'ÁREA SOCIAL', 7, 1.2, { bg: NAVY, fg: '#ffffff', sub: 'ESTRIBOR' }, -4, c1 + 0.25, y + 5.9);
    // la pérgola de las parrillas y los juegos para niños, del lado del parque
    {
      const vv = -v + 10;
      f.box(b, -L / 4, vv, y, 10, 0.08, 7, '#d9d1c1');
      for (const su of [-1, 1]) for (const sv of [-1, 1]) f.box(b, -L / 4 + su * 4.6, vv + sv * 3.1, y, 0.25, 2.8, 0.25, '#7a5a3a');
      for (let k = -4; k <= 4; k++) f.box(b, -L / 4 + k * 1.1, vv, y + 2.8, 0.15, 0.15, 7, '#8a6a4a');
      f.box(b, -L / 4 - 3, vv - 2.2, y, 2, 0.95, 0.8, '#6b6f73');
      f.box(b, -L / 4 + 1, vv, y, 3.2, 0.75, 1.2, '#8a6a4a');
      const u = L / 4;
      f.box(b, u, vv, y, 12, 0.1, 10, '#d9b37a');
      for (const s of [-1, 1]) f.box(b, u + s * 3, vv - 2, y, 0.25, 3, 0.25, '#d0342c');
      f.box(b, u, vv - 2, y + 3, 6.2, 0.25, 0.25, '#d0342c');
      for (const s of [-1, 1]) f.box(b, u + s * 1.3, vv - 2, y + 0.6, 0.8, 0.1, 0.5, '#2b4c7e');
      f.box(b, u + 3.5, vv + 2.5, y, 2, 2.4, 2, '#f2c230');
      f.box(b, u + 3.5, vv + 0.2, y + 0.6, 1, 0.2, 4, '#2f8a57', -0.5);
    }
    // el cerramiento: muro bajo con reja, abierto en la entrada del parqueadero
    const fence = (u0, v0, u1, v1) => {
      const l = Math.hypot(u1 - u0, v1 - v0), a = Math.atan2(v1 - v0, u1 - u0);
      f.box(b, (u0 + u1) / 2, (v0 + v1) / 2, y, l, 0.6, 0.25, '#e8e3d8', a);
      if (!low) f.box(b, (u0 + u1) / 2, (v0 + v1) / 2, y + 0.6, l, 1.2, 0.06, '#2f3a44', a);
    };
    fence(-L / 2, -v, L / 2, -v);
    for (const s of [-1, 1]) fence(s * L / 2, -v, s * L / 2, v);
    for (const s of [-1, 1]) fence(s * L / 2, v, s * 4, v);
    // el parqueadero del frente
    f.box(b, 0, (c1 + 4 + v) / 2, y, L - 2, 0.05, v - c1 - 4, '#5b5e62');
    const pr = rng(919);
    for (let u = -L / 2 + 3; u < L / 2 - 2; u += 2.8) {
      if (Math.abs(u) < 4 || pr() < 0.4) continue;
      const [x, z] = f.F(u, v - 3.2);
      parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[Math.floor(pr() * CARS.length)]);
    }
    // palmeras alrededor de las piscinas y faroles en el parqueadero
    for (let k = 0; k < (low ? 5 : 10); k++) {
      const u = (r() - 0.5) * (L - 4), vv = -v + 18 + r() * (c0 - (-v + 18) - 2);
      const [x, z] = f.F(u, vv);
      if ((E.pools || []).some((p) => pointIn(x, z, p))) continue;
      const near = (E.pools || []).some((p) => { const ob = orientedBox(p); return Math.abs((x - ob.cx) * ob.ux + (z - ob.cz) * ob.uz) < ob.L / 2 + 4.5 && Math.abs(-(x - ob.cx) * ob.uz + (z - ob.cz) * ob.ux) < ob.Wd / 2 + 4.5; });
      if (!near) palm(b, x, heightAt(x, z), z, 0.85);
    }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 2), v - 2); lamp(b, gl, x, heightAt(x, z), z, 5); }
    return this.pack(g, b, bw, gl);
  }

  // el parque Oasis: sendero, laguna con pileta, palmeras, kiosko, mirador sobre el río y los parqueaderos
  estOasis(E) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec, r = rng(1185);
    const O = E.oasis, P = [];
    for (let i = 0; i < E.camino.length; i += 2) P.push([E.camino[i], E.camino[i + 1]]);
    const segD = (x, z) => {
      let m = Infinity;
      for (let i = 0; i + 1 < P.length; i++) {
        const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return m;
    };
    // el sendero, con bancas y faroles a los lados
    let k = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const [x1, z1] = P[i], [x2, z2] = P[i + 1], l = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      obx(b, mx, heightAt(mx, mz), mz, l + 2.4, 0.07, 2.6, a, '#d9cdb5');
      const nx = -Math.sin(a), nz = Math.cos(a);
      for (let t = 6; t < l - 2; t += low ? 22 : 13) {
        const s = k++ % 2 ? 1 : -1, x = x1 + ((x2 - x1) * t) / l + nx * s * 2.4, z = z1 + ((z2 - z1) * t) / l + nz * s * 2.4;
        if (!pointIn(x, z, O)) continue;
        if (k % 3) bench(b, x, heightAt(x, z), z, a); else lamp(b, gl, x, heightAt(x, z), z, 4.5);
      }
    }
    // la laguna con la pileta y su borde de piedra
    const [lx, lz] = E.laguna || cen(O), ly = heightAt(lx, lz);
    b.addGeometry(PRIM.cyl12, M(lx, ly + 0.2, lz, 13.4, 0.4, 11), '#cfc6b4');
    b.addGeometry(PRIM.cyl12, M(lx, ly + 0.25, lz, 12.2, 0.4, 9.8), '#3f8fb5');
    b.addGeometry(PRIM.cyl8, M(lx, ly + 0.7, lz, 1.6, 0.6, 1.6), '#d9d4c8');
    gl.addGeometry(PRIM.cyl6, M(lx, ly + 1.6, lz, 0.35, 1.8, 0.35), '#bfe6f5');
    for (let j = 0; j < 6; j++) {
      const t = (j / 6) * TAU, x = lx + Math.cos(t) * 8.6, z = lz + Math.sin(t) * 7.4;
      if (pointIn(x, z, O) && segD(x, z) > 2.5) palm(b, x, heightAt(x, z), z, 0.8 + r() * 0.25);
    }
    // el kiosko
    if (E.kiosko) {
      const [kx, kz] = E.kiosko, ky = heightAt(kx, kz);
      b.addGeometry(PRIM.cyl8, M(kx, ky + 0.15, kz, 7, 0.3, 7), '#d9d1c1');
      for (let j = 0; j < 6; j++) { const t = (j / 6) * TAU; b.addGeometry(PRIM.cyl6, M(kx + Math.cos(t) * 2.9, ky + 1.6, kz + Math.sin(t) * 2.9, 0.22, 2.9, 0.22), '#f4f1ea'); }
      b.addGeometry(PRIM.cone8, M(kx, ky + 4, kz, 7.6, 1.8, 7.6), '#9e3a28');
      gl.addGeometry(PRIM.sphere, M(kx, ky + 2.9, kz, 0.4, 0.4, 0.4), '#fff1c8');
    }
    // el mirador de madera en la punta del sendero, sobre la orilla
    {
      const [x1, z1] = P[P.length - 2], [x2, z2] = P[P.length - 1], a = Math.atan2(z2 - z1, x2 - x1);
      const mx = x2 + Math.cos(a) * 3, mz = z2 + Math.sin(a) * 3, my = Math.max(heightAt(x2, z2), 0.3);
      obx(b, mx, my + 0.25, mz, 8, 0.25, 6, a, '#a2825e');
      for (const s of [-1, 1]) obx(b, mx - Math.sin(a) * s * 3, my + 0.5, mz + Math.cos(a) * s * 3, 8, 1, 0.1, a, '#7a5a3a');
      obx(b, mx + Math.cos(a) * 4, my + 0.5, mz + Math.sin(a) * 4, 0.1, 1, 6, a, '#7a5a3a');
      for (const s of [-1, 1]) for (const t of [-3.5, 0, 3.5]) obx(b, mx + Math.cos(a) * t - Math.sin(a) * s * 2.8, my - 2, mz + Math.sin(a) * t + Math.cos(a) * s * 2.8, 0.25, 2.3, 0.25, a, '#6b5641');
    }
    // árboles y palmeras por todo el parque, lejos del sendero y de la laguna
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < O.length; i += 2) { x0 = Math.min(x0, O[i]); x1 = Math.max(x1, O[i]); z0 = Math.min(z0, O[i + 1]); z1 = Math.max(z1, O[i + 1]); }
    for (let j = 0; j < (low ? 70 : 160); j++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!pointIn(x, z, O) || segD(x, z) < 3.5 || Math.hypot((x - lx) / 1.2, z - lz) < 9) continue;
      if (E.kiosko && Math.hypot(x - E.kiosko[0], z - E.kiosko[1]) < 6) continue;
      if (r() < 0.45) palm(b, x, heightAt(x, z), z, 0.75 + r() * 0.3); else tree(b, x, heightAt(x, z), z, 0.7 + r() * 0.45, r() < 0.5 ? '#4f8a3f' : '#3f7a3a');
    }
    // el letrero en la entrada de abajo, mirando hacia el Área Social
    {
      const [x1, z1] = P[0], [x2, z2] = P[1], l = Math.hypot(x2 - x1, z2 - z1), nx = (x1 - x2) / l, nz = (z1 - z2) / l, a = Math.atan2(nz, nx) + Math.PI / 2;
      const sx = x1 - nz * 3.4, sz = z1 + nx * 3.4, sy = heightAt(sx, sz);
      obx(b, sx, sy, sz, 4.6, 1.1, 0.5, a, '#e8e3d8');
      g.add(this.h.put(this.h.sign('ÁREA VERDE', 4.2, 0.8, { bg: '#2f6b45', fg: '#ffffff', sub: 'ESTRIBOR' }), sx + nx * 0.27, sy + 0.6, sz + nz * 0.27, nx, nz));
    }
    // los parqueaderos a los lados del parque: carros en batería
    for (const s of E.parq || []) {
      const [ax, az, bx, bz] = s, l = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax), pr = rng(Math.round(ax * 7));
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      obx(b, mx, heightAt(mx, mz), mz, l, 0.05, 5.4, a, '#5b5e62');
      for (let t = 1.5; t < l - 1; t += 2.8) {
        if (pr() < (low ? 0.6 : 0.4)) continue;
        const x = ax + ((bx - ax) * t) / l, z = az + ((bz - az) * t) / l;
        parkedCar(b, x, heightAt(x, z), z, a + Math.PI / 2, CARS[Math.floor(pr() * CARS.length)]);
      }
    }
    this.flushSigns(g);
    if (b.idx.length) g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // lo de cada solar: la entrada del carro, el muro bajo o el seto del frente, un árbol del jardín y a veces el carro
  estCasas(lots) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    for (const L of lots) {
      const [ax, az, bx, bz, Ds, t, sf, dl] = L;
      const W = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / W, uz = (bz - az) / W, sg = Ds < 0 ? -1 : 1;
      const nx = -uz * sg, nz = ux * sg, au = Math.atan2(uz, ux), an = Math.atan2(nz, nx);
      const r = rng(Math.round(ax * 13 + az * 7));
      const F = (u, v) => [ax + ux * u + nx * v, az + uz * u + nz * v];
      const [fx, fz] = F(W / 2, 0), y = heightAt(fx, fz);
      // la entrada del carro, del lado del garaje
      const du = dl ? 2.6 : W - 2.6, dlen = t === 1 ? sf - 1 : sf;
      { const [x, z] = F(du, dlen / 2); obx(b, x, y, z, dlen, 0.06, 3, an, '#d3cec4'); }
      // el seto o la jardinera baja a lo largo del frente (sin tapar la entrada); sin rejas, como en toda
      // urbanización cerrada de Samborondón
      const hedge = r() < 0.5;
      for (const [u0, u1] of [[0.3, du - 1.7], [du + 1.7, W - 0.3]]) {
        if (u1 - u0 < 0.8) continue;
        const [x, z] = F((u0 + u1) / 2, 0.35);
        if (hedge) obx(b, x, y, z, u1 - u0, 1.1, 0.7, au, '#3f7a3a');
        else {
          obx(b, x, y, z, u1 - u0, 0.45, 0.5, au, '#ece7dc');
          if (!low) obx(b, x, y + 0.45, z, u1 - u0 - 0.2, 0.25, 0.34, au, '#4f8a3f');
        }
      }
      // un árbol o una palmera en el jardín
      if (r() < (low ? 0.45 : 0.7)) {
        const [x, z] = F(dl ? W * 0.72 : W * 0.28, Math.min(sf * 0.55, 3));
        if (r() < 0.45) palm(b, x, y, z, 0.55 + r() * 0.15); else tree(b, x, y, z, 0.55 + r() * 0.2, r() < 0.5 ? '#4f8a3f' : '#3f7a3a');
      }
      // la fachada de Ciudad Celeste en el volumen principal (uno de los seis modelos de src/celestefach.js)
      if (L[8] >= 0 && L.length >= 14) {
        const [fm, u0, u1, v0, v1, mh] = L.slice(8);
        const [qx, qz] = F(u0, v0), [px, pz] = F(u1, v0);
        fachada(b, qx, qz, px, pz, nx, nz, v1 - v0, mh, fm, low);
      }
      // el carro en la entrada
      if (dlen >= 4.6 && r() < (low ? 0.35 : 0.55)) {
        const [x, z] = F(du, dlen / 2 + 0.1);
        parkedCar(b, x, y, z, an, CARS[Math.floor(r() * CARS.length)]);
      }
    }
    if (b.idx.length) g.add(this.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
}
