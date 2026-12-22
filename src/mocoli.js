// La Isla Mocolí y las urbanizaciones de los primeros kilómetros de la vía a Samborondón (de La Puntilla a Entre
// Ríos y Terrasol), en arte original: formas simplificadas y letreros con el nombre, sin logotipos. Cada
// urbanización cerrada que OpenStreetMap dibuja con su contorno lleva su muro con las aberturas de sus calles y, en
// cada entrada desde la calle pública, la portada con el nombre, las plumas y la garita: el mismo modelo de La
// Aurora (src/aurora.js), con colores propios para la isla y para la vía. Adentro, las áreas comunes que OSM marca
// (piscinas, parques y canchas) llevan bancas, juegos y tumbonas, y la casa club va junto a la más grande. En la isla,
// el campo de golf con sus greens y su casa club, el redondel de la entrada con el letrero, la feria y la
// subestación. Los datos vienen de pipeline/mocoli.mjs (data/places.json → mocoli). Como en north.js, cada lugar se
// arma al acercarse y se libera al alejarse; los muros son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon, cyl } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { rng, pointIn, obx, frame, palm, tree, bench, lamp, parkedCar } from './oeste.js';

// muro, remate, letrero y piedra de la portada: en la isla tonos de río y arena, en la vía tonos de tierra
const ISLA = [
  { wall: '#f3efe6', cap: '#2f7f86', band: '#1d5960', stone: '#e6dfd0', fg: '#ffffff' },
  { wall: '#f1ede4', cap: '#3d6f96', band: '#244a6b', stone: '#e4ddcf', fg: '#ffffff' },
  { wall: '#efeae0', cap: '#5f8a5a', band: '#3a5c37', stone: '#e2dccc', fg: '#ffffff' },
  { wall: '#f2ebdf', cap: '#b78a4a', band: '#7a5628', stone: '#e8dcc6', fg: '#fff8ea' },
];
const VIA = [
  { wall: '#f0ebe1', cap: '#9a5a36', band: '#6a351b', stone: '#e6dccb', fg: '#ffffff' },
  { wall: '#eeeae2', cap: '#6f7550', band: '#454b2c', stone: '#e2ddcf', fg: '#ffffff' },
  { wall: '#f1ece3', cap: '#7b5a7a', band: '#4e3550', stone: '#e6e0d5', fg: '#ffffff' },
  { wall: '#efe8dc', cap: '#a7743c', band: '#6e4619', stone: '#e8dcc4', fg: '#fff6e6' },
  { wall: '#eef0ec', cap: '#4f7f7a', band: '#2c534f', stone: '#e0e3dc', fg: '#ffffff' },
];
const AP = ' (El muro sigue el contorno de OpenStreetMap y es aproximado.)';
// la portada (gate): ancho de cada ala y los tres estilos de las garitas de Ciudad Celeste
const WING = 3.4;
const PORTADA = [
  { wall: '#efe4cf', base: '#6b5a4c', trim: '#5b4636', roof: '#b4553a', dark: '#4a3a2e', letter: '#3a2c22', panel: '#1f5aa6', arch: true },
  { wall: '#f1e9d6', base: '#a8553c', trim: '#e9dfc8', roof: '#3f7f5a', dark: '#3a3a36', letter: '#2b5c43', panel: '#1f5aa6', arch: false },
  { wall: '#efe6d3', base: '#8f8577', trim: '#e8dfcc', roof: '#6b4433', dark: '#5a3b2b', letter: '#4a3226', panel: '#1f5aa6', arch: false },
];
// techo a dos aguas: prisma triangular de largo 1 (eje x, la cumbrera), alto 1, ancho 1, con el cielo raso abajo
// (desde la calle el techo de la portada se ve desde abajo)
const GABLE = (() => {
  const g = new THREE.BufferGeometry();
  const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6, 8, 10, 9, 11, 13, 12, 0, 1, 4, 0, 4, 5]);
  g.computeVertexNormals();
  return g;
})();
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];
const A = Aurora.prototype;
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const hash = (s) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

export class Mocoli {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.mocoli) || {};
    this.S = S; this.w = w;
    if (!S.etapas) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto. Una clave que ya existe no se cambia;
    // una casa del relleno con el centro a unos pasos del punto de llegada lo taparía: esa no se levanta
    const pos = (keys, p) => {
      let put = false;
      for (const k of keys) if (p && k && !lm.pos[k]) { lm.pos[k] = [p[0] - 25, p[1] - 25]; put = true; }
      if (put) w.exclusions.push({ x: p[0], z: p[1], r: 4.5 });
    };
    this.pos = pos;
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const gatesOf = new Map();
    for (const G of S.gates || []) {
      if (!gatesOf.has(G.key)) gatesOf.set(G.key, []);
      gatesOf.get(G.key).push(G);
    }
    const clubOf = new Map((S.clubs || []).map((c) => [c.key, c]));
    const areasOf = new Map();
    for (const a of S.areas || []) { if (!areasOf.has(a.key)) areasOf.set(a.key, []); areasOf.get(a.key).push(a); }
    const U = S.urbs || {};

    // ---------- las urbanizaciones: muro, portadas, áreas comunes y casa club ----------
    for (const e of S.etapas) {
      const isla = e.u === 'isla', pal = isla ? ISLA : VIA;
      const salitre = e.u === 'salitre';
      const st = { ...pal[hash(e.key) % pal.length], urb: isla ? 'ISLA MOCOLÍ' : salitre ? 'VÍA A SALITRE' : 'SAMBORONDÓN' };
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      for (const G of gs) {
        const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2;
        if (G.via) { for (const s of [-1, 1]) this.post(G.x + tx * s * half, G.z + tz * s * half, 1.8); continue; }
        // la portada: las dos alas (una es la garita) y el letrero bajo de afuera son sólidos
        for (const s of [-1, 1]) this.rectSolid(G.x + tx * s * (half + WING / 2) - G.ox * 0.6, G.z + tz * s * (half + WING / 2) - G.oz * 0.6, WING, 4.6, tx, tz);
        this.rectSolid(G.x - tx * (half + 6.5) + G.ox * 5, G.z - tz * (half + 6.5) + G.oz * 5, 5.6, 1.2, tx, tz);
      }
      const club = clubOf.get(e.key), areas = areasOf.get(e.key) || [];
      const torres = /torre|tower|edificio/i.test(e.n);
      const donde = isla ? 'en la Isla Mocolí (Samborondón)' : salitre ? 'en la vía a Salitre' : 'en la vía a Samborondón';
      const calles = e.inv
        ? 'En OpenStreetMap todavía no tiene calles: las suyas son trazadas a mano dentro del muro.'
        : !e.calles ? 'En OpenStreetMap no tiene calles adentro.'
          : torres ? 'Torres de departamentos con su cerramiento y la garita en la entrada.'
            : 'Calles cerradas con casas de uno y dos pisos, su muro perimetral y la garita en la entrada.';
      const comun = [];
      if (areas.some((a) => a.k === 'pool')) comun.push('piscina');
      if (areas.some((a) => a.k === 'park')) comun.push('parque');
      if (areas.some((a) => a.k === 'pitch')) comun.push('canchas');
      const extra = (comun.length ? ` Áreas comunes: ${comun.join(', ')}.` : '') + (club ? ' La casa club va junto a ellas (su lugar y su forma son aproximados).' : '');
      const name = torres || /^\d|tenis/i.test(e.n) ? e.n : `Urbanización ${e.n}`;
      info(e.key, name, `${e.n}, urbanización cerrada ${donde}. ${calles}${extra}${AP}`, e.c[0], e.c[1], Math.min(e.r, 500), { short: e.n, big: e.r > 180 });
      const s = slug(e.n), start = (Array.isArray(U[e.key]) && U[e.key]) || (S.spots && S.spots[e.key]) || e.c;
      // la clave corta para la que no choca con otra urbanización de la ciudad, y siempre la que dice dónde está
      pos([s.endsWith('mocoli') ? s : s + (isla ? 'mocoli' : salitre ? 'salitre' : 'samborondon'), s], start);
      north.site(e.key, e.c[0], e.c[1], e.r, () => this.etapa({ ...e, n: e.n.toUpperCase() }, gs, st));
      if (club) this.solidOnce(e.key + '-club', club.p);
      if (club || areas.length) {
        const pts = areas.map((a) => a.c).concat(club ? [[club.x, club.z]] : []);
        let cx = 0, cz = 0, r = 30;
        for (const p of pts) { cx += p[0] / pts.length; cz += p[1] / pts.length; }
        for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz) + 40);
        north.site(e.key + '-comun', cx, cz, r + 60, () => this.comun(e, club, areas, st));
      }
    }

    // ---------- la Isla Mocolí: el nombre, el puente, el golf, el redondel, la feria y la subestación ----------
    const isla = (S.redondel && S.redondel.c) || null;
    if (S.isla) {
      // el centro de la isla: el promedio de sus urbanizaciones
      const is = S.etapas.filter((e) => e.u === 'isla'), c = [0, 0];
      for (const e of is) { c[0] += e.c[0] / is.length; c[1] += e.c[1] / is.length; }
      info('mo-isla', 'Isla Mocolí', `La isla del río Babahoyo frente a La Puntilla, en Samborondón: ${S.isla} urbanizaciones cerradas, el campo de golf, colegios y centros de locales, unidos a la vía a Samborondón por el puente de la Av. Isla Mocolí. Antes de las urbanizaciones era una isla de manglar y cultivos.`, c[0], c[1], 1400, { short: 'Isla Mocolí', big: true });
    }
    if (S.puente) {
      const P = S.puente, mx = (P.a[0] + P.b[0]) / 2, mz = (P.a[1] + P.b[1]) / 2;
      info('mo-puente', 'Puente de la Isla Mocolí', `El puente de unos ${Math.round(P.L / 10) * 10} m que cruza el brazo del río Babahoyo entre La Puntilla y la Isla Mocolí, con la Av. Isla Mocolí.`, mx, mz, P.L / 2 + 40, { short: 'Puente Mocolí' });
      pos(['puentemocoli', 'puenteislamocoli'], [P.a[0] - P.d[0] * 30, P.a[1] - P.d[1] * 30]);
      // la entrada a la isla: al bajar del puente
      pos(['islamocoli', 'mocoli'], [P.b[0] + P.d[0] * 40, P.b[1] + P.d[1] * 40]);
    }
    if (S.golf) {
      const G = S.golf, cl = G.club;
      info('mo-golf', 'Campo de golf de la Isla Mocolí', `El campo de golf en el centro de la isla, rodeado por las urbanizaciones: ${G.greens.length} greens con su bandera, las trampas de arena, los carritos y la casa club junto a la ${cl ? cl.st || 'avenida' : 'avenida'}. (El contorno del campo es de OpenStreetMap; los greens, las trampas y la casa club son aproximados.)`, G.c[0], G.c[1], 450, { short: 'Golf Mocolí', big: true });
      if (cl) this.solidOnce('mo-golfclub', cl.p);
      north.site('mo-golf', G.c[0], G.c[1], 700, () => this.golf(G));
      if (cl) pos(['golfmocoli', 'golf', 'clubdegolf', 'mocoligolf'], [cl.x + cl.fx * 22, cl.z + cl.fz * 22]);
      else pos(['golfmocoli', 'golf'], G.c);
    }
    if (S.redondel) {
      const [x, z] = S.redondel.c, r = S.redondel.r;
      info('mo-redondel', 'Redondel de la Isla Mocolí', 'El redondel de la entrada a la isla, en la Av. Isla Mocolí: césped, palmeras y el letrero con el nombre de la isla. (El letrero es original y aproximado.)', x, z, r + 60, { short: 'Redondel Mocolí' });
      this.post(x, z, 7);
      w.treeClear.push({ x, z, r: 9 });
      north.site('mo-redondel', x, z, r + 40, () => this.redondel(x, z, r));
      pos(['redondelmocoli', 'redondelislamocoli'], [x + r + 12, z]);
    }
    if (S.feria) {
      const F = S.feria, f = frame(F.p, F.f);
      info('mo-feria', 'Feria de la Isla Mocolí', 'El terreno de la feria de la isla, junto a la avenida: kioscos de comida y artesanías, mesas con sombrillas y luces colgadas. (Los kioscos y las mesas son aproximados.)', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 40, { short: 'Feria' });
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      north.site('mo-feria', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 60, () => this.feria(f, F.p));
      const [x, z] = f.F(0, f.D / 2 + 10);
      pos(['feriamocoli', 'feriaislamocoli'], [x, z]);
    }
    if (S.sub) {
      const f = frame(S.sub.p);
      info('mo-sub', 'Subestación de la Isla Mocolí', 'La subestación eléctrica de la CNEL que alimenta la isla: los transformadores y los pórticos detrás de su malla.', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 30, { short: 'Subestación' });
      this.solidOnce('mo-sub', S.sub.p, 2);
      north.site('mo-sub', f.cx, f.cz, Math.max(f.L, f.D) / 2 + 60, () => this.sub(f));
      const [x, z] = f.F(0, f.D / 2 + 8);
      pos(['subestacionmocoli'], [x, z]);
    }
    for (const T of S.towers || []) {
      const desc = T.key === 'mocoli360'
        ? 'Las torres de departamentos de Mocolí 360, en la punta sur de la isla, frente al río.'
        : 'Pacifica 1000, el edificio de departamentos de la urbanización Pacífica, en la orilla este de la isla.';
      info('mo-' + T.key, T.n, desc, T.c[0], T.c[1], 120, { short: T.n });
      pos([T.key, slug(T.n)], [T.c[0] + 30, T.c[1]]);
    }
    if (isla && !lm.pos.islamocoli) pos(['islamocoli', 'mocoli'], [isla[0] + 110, isla[1]]);
  }

  // lo de La Aurora: postes sólidos, muros y portadas con garita
  post(x, z, d) { this.w.exclusions.push({ x, z, r: d + 6 }); return A.post.call(this, x, z, d); }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) { return A.pack.call(this, g, b, gl); }
  etapa(e, gs, st) { return A.etapa.call(this, e, gs, st); }
  rectSolid(cx, cz, L, W, tx, tz) {
    const ox = tz, oz = -tx, p = [];
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(cx + tx * (u * L) / 2 + ox * (v * W) / 2, cz + tz * (u * L) / 2 + oz * (v * W) / 2);
    this.north.solid(this.h.ccw(p));
    this.w.exclusions.push({ x: cx, z: cz, r: Math.max(L, W) / 2 + 6 });
  }

  // ---------- la portada de una urbanización, según las garitas de Ciudad Celeste que mandó Oswaldo ----------
  // Un pórtico crema sobre la calle entre dos alas (la de la derecha, entrando, es la garita del guardia, con sus
  // ventanas hacia la calle), el nombre sobre la entrada, las plumas de entrada y salida, y afuera el letrero bajo
  // con el nombre sobre una base de piedra. Tres estilos, uno por urbanización: arcos con techo de teja y torre
  // (como La Costanera), techo largo de lámina verde con la torre-mirador al centro (como la portada de las fotos de
  // Kubiloc) y frontón de dos aguas con cerchas a la vista y el cupulín encima (como Babor). Diseños propios: solo el
  // nombre, sin logotipos.
  gate(g, b, gl, G, e, st) {
    if (G.via) return A.gate.call(this, g, b, gl, G, e, st);
    const k = hash(e.key) % 3, P = PORTADA[k];
    const y = heightAt(G.x, G.z) - 0.05, tx = -G.oz, tz = G.ox, ox = G.ox, oz = G.oz, a = Math.atan2(tz, tx);
    const half = G.w / 2 + 2, H = 4.6, low = this.north.lowSpec;
    // un punto del marco de la portada: u a lo ancho (hacia tx), v hacia afuera
    const F = (u, v) => [G.x + tx * u + ox * v, G.z + tz * u + oz * v];
    const bx = (u, v, y0, L, h, W, col, rot = a) => { const [x, z] = F(u, v); obx(b, x, y0, z, L, h, W, rot, col); };
    const gable = (u, v, y0, L, rise, W, col, along) => {
      // along = 't': cumbrera a lo ancho de la calle; 'o': cumbrera a lo largo de la calle (frontón hacia afuera)
      const [x, z] = F(u, v), ry = along === 't' ? -a : -Math.atan2(oz, ox);
      b.addGeometry(GABLE, M(x, y0, z, L, rise, W, ry), col);
    };
    const pyramid = (u, v, y0, s, h, col) => { const [x, z] = F(u, v); b.addGeometry(PRIM.cone4, M(x, y0 + h / 2, z, s * 1.42, h, s * 1.42, -a + Math.PI / 4), col); };
    const light = (u, v, yy) => { const [x, z] = F(u, v); gl.addGeometry(PRIM.sphere, M(x, yy, z, 0.4, 0.4, 0.4), '#fff1c8'); };
    const wingX = half + WING / 2;
    // ---- las alas: zócalo, paredes crema, cornisa; la de la derecha (u > 0) es la garita
    for (const s of [-1, 1]) {
      const u = s * wingX;
      bx(u, -0.6, y, WING, 0.8, 4.6, P.base);
      bx(u, -0.6, y + 0.8, WING - 0.1, H - 0.8, 4.5, P.wall);
      bx(u, -0.6, y + H, WING + 0.5, 0.35, 5.1, P.trim);
      if (s > 0) {
        // la garita: ventana hacia la calle y hacia afuera, la puerta por dentro y la luz encendida
        bx(half - 0.02, -0.6, y + 1.2, 0.06, 1.3, 2.8, '#8fb0c4');
        bx(u, 1.72, y + 1.2, 2.0, 1.3, 0.06, '#8fb0c4');
        bx(u, -2.92, y + 0.05, 1.0, 2.2, 0.06, '#5a4636');
        light(u, -0.6, y + H - 0.3);
      } else {
        // el ala de la izquierda: una ventana alta y un portón peatonal de reja hacia afuera
        bx(u, 1.72, y + 2.2, 1.0, 1.0, 0.06, '#3c4a52');
        for (let q = 0; q < 7; q++) bx(u - WING / 2 - 0.2 - q * 0.24, -0.6, y, 0.05, 2.1, 0.05, '#2e3236');
        for (const hh of [0.1, 1.95]) bx(u - WING / 2 - 0.92, -0.6, y + hh, 1.55, 0.08, 0.06, '#2e3236');
      }
    }
    // ---- el pórtico sobre la calle, con el nombre de los dos lados
    const span = half * 2, top = H + 1.3;
    if (P.arch) {
      // arco rebajado: el dintel grueso y el intradós escalonado hacia las alas
      bx(0, -0.6, y + H - 0.4, span + 0.2, top - H + 0.4, 1.4, P.wall);
      const n = low ? 6 : 12;
      for (let i = 0; i < n; i++) {
        const u0 = -half + (i * span) / n, u1 = u0 + span / n, um = (u0 + u1) / 2;
        const t = um / half, drop = 1.5 * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
        if (drop > 0.05) bx(um, -0.6, y + H - 0.4 - drop, span / n + 0.02, drop, 1.4, P.wall);
      }
      bx(0, -0.6, y + top, span + WING * 2 + 0.6, 0.35, 1.9, P.trim);
    } else {
      // viga recta sobre ménsulas en diagonal (cerchas a la vista)
      bx(0, -0.6, y + H - 0.1, span + 0.2, top - H + 0.1, 1.2, P.wall);
      for (const s of [-1, 1]) for (const v of [-1.2, 0.0]) {
        const [x, z] = F(s * (half - 0.8), v - 0.6 + 0.6);
        b.addGeometry(PRIM.box, M(x, y + H - 0.7, z, 1.9, 0.22, 0.22, -a, 0, s * 0.7), P.dark);
      }
    }
    for (const sgn of [1, -1]) {
      const [x, z] = F(0, -0.6 + sgn * 0.74);
      g.add(this.h.put(this.h.sign(e.n, Math.min(span - 1, 9), 0.95, { bg: P.wall, fg: P.letter }), x, y + H + 0.5, z, ox * sgn, oz * sgn));
    }
    // ---- techos
    if (k === 0) {
      // teja: las alas con techo a cuatro aguas, la torre al centro con su ventana y su techo de teja
      for (const s of [-1, 1]) pyramid(s * wingX, -0.6, y + H + 0.35, 5.0, 1.3, P.roof);
      bx(0, -0.6, y + top + 0.35, 2.8, 2.6, 2.4, P.wall);
      bx(0, -0.6, y + top + 2.95, 3.3, 0.3, 2.9, P.trim);
      for (const sg of [1, -1]) bx(0, -0.6 + sg * 1.21, y + top + 1.0, 0.9, 1.3, 0.06, '#2f3438');
      pyramid(0, -0.6, y + top + 3.25, 3.6, 1.5, P.roof);
      for (const s of [-1, 1]) { const [x, z] = F(s * (half + WING + 0.1), -0.6); cyl(b, x, y + top + 0.35, z, 0.25, 0.6, P.trim, 6); b.addGeometry(PRIM.sphere, M(x, y + top + 1.1, z, 0.45, 0.45, 0.45), P.trim); }
    } else if (k === 1) {
      // lámina verde: un solo techo largo de dos aguas sobre todo el conjunto y la torre-mirador al centro
      gable(0, -0.6, y + top + 0.35, span + WING * 2 + 2.4, 1.1, 6.2, P.roof, 't');
      bx(0, -0.6, y + top + 0.35, 2.6, 2.8, 2.6, P.wall);
      // el mirador: cuatro pilares, el balcón abierto y su techo de pirámide
      for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bx(du * 1.15, -0.6 + dv * 1.15, y + top + 3.15, 0.3, 1.4, 0.3, P.wall);
      bx(0, -0.6, y + top + 3.1, 3.0, 0.12, 3.0, P.trim);
      bx(0, -0.6, y + top + 4.55, 3.0, 0.2, 3.0, P.trim);
      pyramid(0, -0.6, y + top + 4.75, 4.2, 1.6, P.roof);
      for (const sg of [1, -1]) bx(0, -0.6 + sg * 1.31, y + top + 1.3, 0.9, 0.9, 0.06, '#2f3438');
      light(0, -0.6, y + top + 4.3);
    } else {
      // frontón: dos aguas de lámina café sobre la calle con el frontón hacia afuera, las alas con techo bajo y el
      // cupulín con su techito en la cumbrera
      gable(0, -0.6, y + top + 0.35, 6.2, 2.0, span + 2.6, P.roof, 'o');
      for (const sg of [1, -1]) {
        // el frontón crema de cada lado, un poco más chico que el techo para que el alero se vea, con su ojo de buey
        const [x, z] = F(0, -0.6 + sg * 3.13);
        b.addGeometry(GABLE, M(x, y + top + 0.5, z, 0.05, 1.6, span + 0.6, -Math.atan2(oz, ox)), P.wall);
        bx(0, -0.6 + sg * 3.17, y + top + 0.9, 0.9, 0.7, 0.04, P.dark);
      }
      for (const s of [-1, 1]) gable(s * wingX, -0.6, y + H + 0.35, WING + 1.2, 0.7, 5.6, P.roof, 't');
      bx(0, -0.6, y + top + 2.6, 1.5, 1.2, 1.5, P.wall);
      gable(0, -0.6, y + top + 3.8, 2.0, 0.7, 2.0, P.roof, 'o');
      light(0, 0.9, y + top - 0.2);
    }
    // ---- las plumas: la isla al medio (un poco adentro) con la de entrada y la de salida
    bx(0, -4, y, 0.9, 0.25, 8, '#c9c4b8', a + Math.PI / 2);
    for (const s of [-1, 1]) {
      bx(s * 0.6, -s * 2.5, y, 0.5, 1.1, 0.5, '#f2c230');
      for (let q = 0; q < 4; q++) bx(s * (0.6 + q * 0.9 + 0.45), -s * 2.5, y + 1.0, 0.9, 0.12, 0.12, q % 2 ? '#ffffff' : '#d0342c');
    }
    // ---- el letrero bajo de afuera: base de piedra, el panel azul con la franja y el nombre
    const su = -(half + 6.5), sv = 5;
    bx(su, sv, y, 5.6, 0.7, 1.2, P.base);
    bx(su, sv, y + 0.7, 5.2, 1.5, 0.5, P.panel);
    bx(su, sv, y + 0.7, 5.2, 0.18, 0.54, '#e2b93b');
    bx(su, sv, y + 2.2, 5.4, 0.18, 0.7, P.wall);
    {
      const [x, z] = F(su, sv + 0.27);
      g.add(this.h.put(this.h.sign(e.n.toUpperCase(), 4.8, 1.1, { bg: P.panel, fg: '#ffffff', sub: st.urb }), x, y + 1.5, z, ox, oz));
    }
    // jardinera con arbustos al pie del letrero y una palmera del lado de afuera de cada ala
    if (!low) for (let q = 0; q < 5; q++) { const [x, z] = F(su - 2.2 + q * 1.1, sv + 1.2); b.addGeometry(PRIM.ico, M(x, y + 0.35, z, 0.9, 0.7, 0.9), q % 2 ? '#3f7d3a' : '#c2413a'); }
    for (const s of [-1, 1]) {
      const [x, z] = F(s * (half + WING + 2.2), 2.5);
      if (s > 0 || !low) palm(b, x, heightAt(x, z), z, 0.85);
    }
    if (G.main) { const [x, z] = F(half + WING + 1.2, 4.5); lamp(b, gl, x, heightAt(x, z), z, 4.5); }
  }
  solidOnce(key, ring, grow = 6) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
    // ninguna casa del relleno encima (el anillo agrandado unos metros)
    let cx = 0, cz = 0, n = ring.length / 2;
    for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cz += ring[i + 1]; }
    cx /= n; cz /= n;
    const p = [];
    let r = 0;
    for (let i = 0; i < ring.length; i += 2) {
      const dx = ring[i] - cx, dz = ring[i + 1] - cz, d = Math.hypot(dx, dz) || 1;
      p.push(ring[i] + (dx / d) * grow, ring[i + 1] + (dz / d) * grow);
      r = Math.max(r, d + grow);
    }
    this.w.exclusions.push({ x: cx, z: cz, r, p });
  }
  sign(g, f, text, wd, ht, opts, u, v, y) {
    const [x, z] = f.F(u, v);
    g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, f.nx, f.nz));
  }
  base(f) { return Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)))); }

  // la casa club: un piso con terraza techada hacia el área común, el nombre y palmeras
  clubhouse(g, b, gl, club, st, title, sub, floors = 1) {
    const f = frame(club.p, [club.fx, club.fz]), y = this.base(f), H = floors === 2 ? 7.6 : 4.4, v = f.D / 2;
    addPrism(b, this.h.ccw(club.p), y - 0.3, y + H, '#f4f0e8', '#b9b2a6');
    f.box(b, 0, v + 0.06, y + 0.4, f.L - 2, 2.6, 0.12, '#8fb3c6');
    if (floors === 2) f.box(b, 0, v + 0.06, y + 4.2, f.L - 2, 2.2, 0.12, '#8fb3c6');
    // la terraza con su techo y sus columnas
    f.box(b, 0, v + 2.2, y + 3.3, f.L + 1, 0.3, 4.6, st.cap);
    for (const s of [-1, 1]) for (const k of [0.15, 0.85]) f.box(b, s * (f.L / 2 - 0.5) * k * 1.1, v + 4.2, y, 0.3, 3.3, 0.3, '#f4f0e8');
    f.box(b, 0, v + 2.2, y + 0.02, f.L, 0.12, 4.4, '#d9cdb5');
    f.box(b, 0, 0, y + H, f.L + 0.6, 0.5, f.D + 0.6, st.band);
    this.sign(g, f, title, Math.min(f.L * 0.7, 10), 1.0, { bg: st.band, fg: st.fg, sub }, 0, v + 0.35, y + H - 1.2);
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 + 2), v + 3); palm(b, x, heightAt(x, z), z, 0.8); }
    const [lx, lz] = f.F(0, v + 4.5);
    gl.addGeometry(PRIM.sphere, M(lx, y + 3.1, lz, 0.4, 0.4, 0.4), '#fff1c8');
    return f;
  }

  // ---------- las áreas comunes de una urbanización ----------
  comun(e, club, areas, st) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(hash(e.key));
    const low = this.north.lowSpec;
    if (club) this.clubhouse(g, b, gl, club, st, 'CASA CLUB', e.n.toUpperCase());
    for (const a of areas) {
      const f = frame(a.p), y = heightAt(f.cx, f.cz);
      if (a.k === 'pool') {
        // el borde de la piscina, tumbonas y sombrillas alrededor
        for (const s of [-1, 1]) {
          f.box(b, 0, s * (f.D / 2 + 1.2), y + 0.02, f.L + 4.8, 0.1, 2.4, '#e8e1d2');
          f.box(b, s * (f.L / 2 + 1.2), 0, y + 0.02, 2.4, 0.1, f.D, '#e8e1d2');
        }
        const n = Math.max(2, Math.min(low ? 4 : 8, Math.round(f.L / 3)));
        for (let k = 0; k < n; k++) {
          const u = -f.L / 2 + ((k + 0.5) * f.L) / n, [x, z] = f.F(u, f.D / 2 + 1.3);
          obx(b, x, y + 0.1, z, 0.7, 0.3, 1.8, f.a + Math.PI / 2, '#f6f6f2');
          obx(b, x, y + 0.4, z, 0.7, 0.08, 0.6, f.a + Math.PI / 2, '#2f7f86');
          if (k % 2 === 0) {
            const [ux, uz] = f.F(u + 1.4, f.D / 2 + 1.6);
            b.addGeometry(PRIM.cyl6, M(ux, y + 1.2, uz, 0.08, 2.4, 0.08), '#dcdcdc');
            cyl(b, ux, y + 2.2, uz, 1.5, 0.5, k % 4 ? '#e8e0c8' : st.cap, 8, 0.1);
          }
        }
      } else if (a.k === 'park') {
        // bancas en el borde, un juego infantil y faroles
        if (a.a > 600) {
          const [px, pz] = f.F(0, 0), py = heightAt(px, pz);
          // columpio: dos patas en A, el travesaño y los dos asientos
          for (const s of [-1, 1]) for (const t of [-1, 1]) {
            const [x, z] = f.F(s * 1.6 + t * 0.35, 0);
            obx(b, x, py, z, 0.12, 2.4, 0.12, f.a, '#c8402e');
          }
          f.box(b, 0, 0, py + 2.4, 3.6, 0.12, 0.12, '#c8402e');
          for (const s of [-1, 1]) f.box(b, s * 0.7, 0, py + 0.5, 0.5, 0.06, 0.25, '#2b4c7e');
          // resbaladera
          const [sx, sz] = f.F(0, Math.min(5, f.D / 3));
          obx(b, sx, py, sz, 1.2, 1.6, 1.2, f.a, '#f0b429');
          obx(b, sx, py + 0.6, sz + 0.0, 0.7, 0.08, 3, f.a + Math.PI / 2, '#3f8a5a');
        }
        const nb = low ? 2 : 4;
        for (let k = 0; k < nb; k++) {
          const u = (r() - 0.5) * f.L * 0.7, v = (k % 2 ? 1 : -1) * (f.D / 2 - 2);
          const [x, z] = f.F(u, v);
          if (pointIn(x, z, a.p)) bench(b, x, heightAt(x, z), z, f.a);
        }
        for (let k = 0; k < (low ? 1 : 2); k++) {
          const [x, z] = f.F((k ? 1 : -1) * f.L * 0.3, 0);
          if (pointIn(x, z, a.p)) lamp(b, gl, x, heightAt(x, z), z, 4.5);
        }
      } else if (a.k === 'pitch') {
        // los arcos en las cabeceras de la cancha
        const long = f.L >= f.D, Lh = (long ? f.L : f.D) / 2 - 1;
        if (Lh < 6) continue;
        for (const s of [-1, 1]) {
          const u = long ? s * Lh : 0, v = long ? 0 : s * Lh, aa = long ? f.a + Math.PI / 2 : f.a;
          const [x, z] = f.F(u, v), w = Math.min(5, (long ? f.D : f.L) * 0.3);
          const tx = Math.cos(aa), tz = -Math.sin(aa);
          for (const q of [-1, 1]) b.addGeometry(PRIM.box, M(x + tx * q * w / 2, y + 1.1, z + tz * q * w / 2, 0.12, 2.2, 0.12), '#f4f4f0');
          obx(b, x, y + 2.2, z, w, 0.12, 0.12, aa, '#f4f4f0');
        }
      }
    }
    return this.pack(g, b, gl);
  }

  // ---------- el campo de golf: el césped, los greens con su bandera, las trampas, la casa club y los carritos ----------
  golf(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(9091), low = this.north.lowSpec;
    addFlatPolygon(b, this.h.ccw(G.p), 0.05, '#6aa84a', heightAt);
    G.greens.forEach(([x, z], k) => {
      const y = heightAt(x, z), rr = 9 + r() * 3;
      // el green, más claro, y su collar
      cyl(b, x, y, z, rr + 2.5, 0.08, '#5f9e44', 16);
      cyl(b, x, y, z, rr, 0.12, '#8ccf62', 16);
      // la bandera con el número del hoyo
      const a = r() * Math.PI * 2, fx = x + Math.cos(a) * rr * 0.4, fz = z + Math.sin(a) * rr * 0.4;
      b.addGeometry(PRIM.cyl6, M(fx, y + 1.4, fz, 0.06, 2.8, 0.06), '#f4f4f0');
      obx(b, fx + 0.45, y + 2.4, fz, 0.9, 0.55, 0.04, 0, k % 2 ? '#d0342c' : '#f0b429');
      g.add(this.h.put(this.h.sign(String(k + 1), 0.7, 0.5, { bg: '#ffffff', fg: '#1d3b2a' }), fx, y + 1.2, fz + 0.1, 0, 1));
      // una o dos trampas de arena al lado
      for (let t = 0; t < (k % 3 ? 1 : 2); t++) {
        const q = a + Math.PI * (0.6 + t * 0.8), d = rr + 6;
        const bx = x + Math.cos(q) * d, bz = z + Math.sin(q) * d;
        if (!pointIn(bx, bz, G.p)) continue;
        b.addGeometry(PRIM.sphere, M(bx, heightAt(bx, bz) - 0.05, bz, 7, 0.3, 4.5, q), '#e8d9a8');
      }
      // el tee del hoyo siguiente: un rectángulo corto con dos marcas
      const nx = G.greens[(k + 1) % G.greens.length];
      const dx = nx[0] - x, dz = nx[1] - z, L = Math.hypot(dx, dz) || 1;
      const tx = x + (dx / L) * (rr + 14), tz = z + (dz / L) * (rr + 14);
      if (pointIn(tx, tz, G.p)) {
        const ty = heightAt(tx, tz), aa = Math.atan2(-dz, dx);
        obx(b, tx, ty, tz, 6, 0.1, 4, aa, '#7cc05a');
        for (const s of [-1, 1]) b.addGeometry(PRIM.sphere, M(tx - (dz / L) * s * 1.4, ty + 0.15, tz + (dx / L) * s * 1.4, 0.3, 0.3, 0.3), '#f4f4f0');
      }
    });
    // árboles y palmeras en el rough, lejos de los greens
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < G.p.length; i += 2) { x0 = Math.min(x0, G.p[i]); x1 = Math.max(x1, G.p[i]); z0 = Math.min(z0, G.p[i + 1]); z1 = Math.max(z1, G.p[i + 1]); }
    const nt = low ? 40 : 110;
    for (let k = 0, tries = 0; k < nt && tries < nt * 8; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!pointIn(x, z, G.p) || G.greens.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 30)) continue;
      if (G.club && Math.hypot(G.club.x - x, G.club.z - z) < 40) continue;
      const y = heightAt(x, z);
      if (r() < 0.45) palm(b, x, y, z, 0.8 + r() * 0.3); else tree(b, x, y, z, 0.8 + r() * 0.5, r() < 0.5 ? '#3f7a34' : '#4f8a3f');
      k++;
    }
    // la casa club del golf: dos pisos, la terraza hacia el campo, los carritos y el parqueo
    if (G.club) {
      const st = { cap: '#2f6b46', band: '#1f4a30', fg: '#ffffff' };
      const f = this.clubhouse(g, b, gl, G.club, st, 'CLUB DE GOLF', 'ISLA MOCOLÍ', 2);
      const y = this.base(f);
      for (let k = 0; k < (low ? 3 : 6); k++) {
        const [x, z] = f.F(-f.L / 2 + 2 + k * 2.4, -f.D / 2 - 4);
        const yy = heightAt(x, z);
        obx(b, x, yy + 0.25, z, 1.2, 0.7, 2.2, f.a + Math.PI / 2, '#f4f4f0');
        obx(b, x, yy + 1.6, z, 1.3, 0.08, 2.3, f.a + Math.PI / 2, '#2f6b46');
        for (const s of [-1, 1]) obx(b, x, yy + 0.9, z + s * 0.9, 0.08, 0.7, 0.08, f.a, '#3a3a3a');
      }
      for (let k = 0; k < (low ? 3 : 8); k++) {
        const [x, z] = f.F(-f.L / 2 + 1.5 + k * 3.1, f.D / 2 + 12);
        if (pointIn(x, z, G.p)) continue;
        parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[k % CARS.length]);
      }
      void y;
    }
    return this.pack(g, b, gl);
  }

  // ---------- el redondel: césped, palmeras en círculo y el letrero de la isla en el centro ----------
  redondel(x, z, r) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = heightAt(x, z);
    const R = Math.max(10, Math.min(r * 0.55, 40)), n = Math.max(8, Math.round(R / 3.5));
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.PI * 2, px = x + Math.cos(t) * R, pz = z + Math.sin(t) * R;
      palm(b, px, heightAt(px, pz), pz, 0.95);
      const fx = x + Math.cos(t + 0.2) * (R - 4), fz = z + Math.sin(t + 0.2) * (R - 4);
      b.addGeometry(PRIM.sphere, M(fx, heightAt(fx, fz) + 0.3, fz, 1.6, 0.7, 1.6), k % 3 ? '#3f7d3a' : k % 2 ? '#d8436a' : '#f0b429');
    }
    // el letrero: un muro bajo de piedra con el nombre a los dos lados
    obx(b, x, y, z, 12, 1.6, 1.2, 0, '#e2d8c4');
    obx(b, x, y + 1.6, z, 12.6, 0.25, 1.5, 0, '#2f7f86');
    for (const s of [-1, 1]) g.add(this.h.put(this.h.sign('ISLA MOCOLÍ', 10, 1.0, { bg: '#1d5960', fg: '#ffffff', sub: 'SAMBORONDÓN' }), x, y + 0.85, z + s * 0.65, 0, s));
    for (const s of [-1, 1]) for (const t of [-1, 1]) gl.addGeometry(PRIM.box, M(x + s * 4.5, y + 0.1, z + t * 2.2, 0.4, 0.2, 0.4), '#fff1c8');
    return this.pack(g, b, gl);
  }

  // ---------- la feria: kioscos en fila frente a la avenida, mesas con sombrilla y luces colgadas ----------
  feria(f, P) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(5150), low = this.north.lowSpec;
    const COL = ['#d0342c', '#2f7f86', '#f0b429', '#3f8a5a', '#7b5a7a', '#2b4c7e'];
    const nk = Math.max(3, Math.min(low ? 6 : 12, Math.floor(f.L / 5)));
    const v = f.D / 2 - 5;
    for (let k = 0; k < nk; k++) {
      const u = -f.L / 2 + 4 + ((k + 0.5) * (f.L - 8)) / nk, [x, z] = f.F(u, v);
      if (!pointIn(x, z, P)) continue;
      const y = heightAt(x, z), c = COL[k % COL.length];
      obx(b, x, y, z, 3.2, 2.4, 2.6, f.a, '#f2ede2');
      // el mostrador abierto hacia la avenida y el techo de lona
      const [mx, mz] = f.F(u, v + 1.35);
      obx(b, mx, y + 0.9, mz, 3.0, 0.15, 0.6, f.a, '#8a6a4a');
      const [tx, tz] = f.F(u, v + 0.4);
      obx(b, tx, y + 2.4, tz, 3.6, 0.25, 3.6, f.a, c);
    }
    // mesas con sombrilla en el medio
    const nm = low ? 6 : 14;
    for (let k = 0, tries = 0; k < nm && tries < nm * 6; tries++) {
      const [x, z] = f.F((r() - 0.5) * (f.L - 10), (r() - 0.5) * (f.D - 16) - 3);
      if (!pointIn(x, z, P)) continue;
      const y = heightAt(x, z);
      cyl(b, x, y, z, 0.8, 0.75, '#f4f4f0', 8);
      for (let q = 0; q < 4; q++) { const t = (q / 4) * Math.PI * 2; cyl(b, x + Math.cos(t) * 1.3, y, z + Math.sin(t) * 1.3, 0.25, 0.45, '#d9d6cf', 6); }
      b.addGeometry(PRIM.cyl6, M(x, y + 1.3, z, 0.06, 2.6, 0.06), '#dcdcdc');
      cyl(b, x, y + 2.4, z, 1.7, 0.45, COL[k % COL.length], 8, 0.1);
      k++;
    }
    // las luces colgadas de poste a poste, a lo largo de la feria
    const posts = [];
    for (let k = 0; k <= 4; k++) {
      const [x, z] = f.F(-f.L / 2 + 3 + (k * (f.L - 6)) / 4, -2);
      if (!pointIn(x, z, P)) continue;
      const y = heightAt(x, z);
      b.addGeometry(PRIM.cyl6, M(x, y + 2.5, z, 0.12, 5, 0.12), '#5a5f64');
      posts.push([x, y + 4.8, z]);
    }
    for (let k = 0; k + 1 < posts.length; k++) {
      const [ax, ay, az] = posts[k], [bx, by, bz] = posts[k + 1];
      for (let q = 1; q < 8; q++) {
        const t = q / 8, sag = Math.sin(t * Math.PI) * 0.8;
        gl.addGeometry(PRIM.sphere, M(ax + (bx - ax) * t, ay + (by - ay) * t - sag, az + (bz - az) * t, 0.2, 0.2, 0.2), q % 3 ? '#fff1c8' : '#ffd27a');
      }
    }
    // el letrero en la entrada
    const [sx, sz] = f.F(0, f.D / 2 - 1), sy = heightAt(sx, sz);
    for (const s of [-1, 1]) { const [x, z] = f.F(s * 4, f.D / 2 - 1); b.addGeometry(PRIM.cyl6, M(x, heightAt(x, z) + 2, z, 0.18, 4, 0.18), '#6b5641'); }
    this.sign(g, f, 'FERIA', 7, 1.0, { bg: '#d0342c', fg: '#ffffff', sub: 'ISLA MOCOLÍ' }, 0, f.D / 2 - 0.9, sy + 3.4);
    return this.pack(g, b, gl);
  }

  // ---------- la subestación: la malla, los transformadores y los pórticos ----------
  sub(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = this.base(f), P = this.S.sub.p;
    addFlatPolygon(b, this.h.ccw(P), 0.06, '#b9b6ae', heightAt);
    // la malla perimetral
    const n = P.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x1 = P[i * 2], z1 = P[i * 2 + 1], x2 = P[j * 2], z2 = P[j * 2 + 1];
      const L = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      obx(b, (x1 + x2) / 2, y, (z1 + z2) / 2, L, 2.4, 0.05, a, '#9aa0a6');
      for (let s = 0; s <= L; s += 3) b.addGeometry(PRIM.cyl6, M(x1 + ((x2 - x1) * s) / L, y + 1.3, z1 + ((z2 - z1) * s) / L, 0.07, 2.6, 0.07), '#6b7176');
    }
    // dos transformadores con sus radiadores y aisladores
    for (const s of [-1, 1]) {
      const [x, z] = f.F(s * f.L * 0.22, -f.D * 0.12);
      obx(b, x, y, z, 4.2, 3.2, 3, f.a, '#7d868c');
      obx(b, x, y + 3.2, z, 3.4, 0.6, 2.2, f.a, '#6b7176');
      for (const q of [-1, 0, 1]) b.addGeometry(PRIM.cyl6, M(x + Math.cos(f.a) * q * 1.1, y + 4.4, z - Math.sin(f.a) * q * 1.1, 0.18, 1.6, 0.18), '#c9a56a');
      for (const q of [-1, 1]) { const [rx, rz] = f.F(s * f.L * 0.22, -f.D * 0.12 + q * 1.9); obx(b, rx, y + 0.4, rz, 3.6, 2.2, 0.5, f.a, '#5e676d'); }
    }
    // los pórticos de llegada de las líneas
    for (const s of [-1, 1]) {
      const [x, z] = f.F(s * f.L * 0.3, f.D * 0.25);
      obx(b, x, y, z, 0.4, 9, 0.4, f.a, '#9aa0a6');
    }
    f.box(b, 0, f.D * 0.25, y + 9, f.L * 0.62, 0.4, 0.4, '#9aa0a6');
    // la caseta de control
    f.box(b, 0, f.D * 0.3, y, 6, 3, 4, '#e8e2d6');
    this.sign(g, f, 'SUBESTACIÓN', 4, 0.6, { bg: '#1f3b57', fg: '#ffffff', sub: 'ISLA MOCOLÍ' }, 0, f.D / 2 + 0.1, y + 1.8);
    return this.pack(g, b, gl);
  }
}
