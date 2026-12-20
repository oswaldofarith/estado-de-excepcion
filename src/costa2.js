// La Vía a la Costa del km 10 al peaje de Chongón (arte original, formas simplificadas, letreros con el nombre y sin
// logotipos): las urbanizaciones cerradas del camino con su muro, su portada y la garita (el modelo de La Aurora,
// src/aurora.js); la planta de cemento de Holcim al pie de Cerro Blanco, con su torre de precalentadores, el horno,
// los silos, el domo del clínker, la chimenea y las bandas que bajan de la cantera; las canteras de Caliza Huayco,
// Minas San Antonio y la de Holcim, con sus bancos escalonados, volquetas y la trituradora en la boca; Puerto Hondo
// con su parque acuático, las piletas, el mirador y el letrero de entrada; el peaje de Chongón con su cubierta sobre
// los carriles, las casetas y las plumas; y el parque de Chongón. Las industrias del camino las arma perimetral.js.
// Los contornos y puntos vienen de pipeline/costa2.mjs (data/places.json → costa2). Como en north.js, cada lugar se
// arma al acercarse y se libera al alejarse; los muros, los silos y las columnas son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { cen, obx, frame, palm, twoSided } from './oeste.js';

const A = Aurora.prototype;
const TAU = Math.PI * 2;
const AP = ' (El muro sigue el contorno de OpenStreetMap y es aproximado.)';
// colores de muro y portada (cada urbanización toma uno, siempre el mismo)
const STYLES = [
  { wall: '#efe9de', cap: '#2f5d7c', band: '#1d3f5c', stone: '#e2dccd', fg: '#ffffff' },
  { wall: '#f3eee4', cap: '#8c5a3c', band: '#6b3f26', stone: '#e9dfcc', fg: '#fff6e8' },
  { wall: '#eef0ec', cap: '#4b6b4f', band: '#2f4a33', stone: '#dfe3dc', fg: '#ffffff' },
  { wall: '#f1ece6', cap: '#6f7d8c', band: '#2f4a6b', stone: '#e8e4da', fg: '#ffffff' },
  { wall: '#f4efe2', cap: '#b5653d', band: '#8a3b23', stone: '#e7dcc4', fg: '#fff6e8' },
  { wall: '#ebe6dc', cap: '#3d3d3d', band: '#1f1f1f', stone: '#d9d4c8', fg: '#f3d27a' },
];
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
const inFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const _c = new THREE.Color();

// los nombres que se escriben en ?en= para cada urbanización (además del suyo sin espacios ni tildes)
const URB_ALIAS = {
  terranostra: ['terranostra', 'terra'], puertoseymour: ['seymour'], viaalsol: ['viaalsol'], costasol: ['costasol'],
  albadelacosta: ['alba', 'albadelacosta'], costamarii: ['costamar', 'costamar2'], vallealto: ['vallealto', 'cdlavallealto'],
  villasdelbosque: ['villasdelbosque'], ciudadolimpo: ['olimpo', 'ciudadolimpo'], farodelporto: ['farodelporto', 'faro'],
  villablanca: ['villablanca'], viadivento: ['viadivento', 'vento'], paseodelsol: ['paseodelsol'], boquetto: ['boquetto'],
  villageranio: ['villageranio', 'geranio'], rosedal: ['rosedal'], bellavita: ['bellavita'], costabrisa: ['costabrisa'],
  oporto: ['oporto'], viasole: ['viasole'], costanarello: ['costanarello', 'narello'], losficus: ['losficus'],
};

export class Costa2 {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.costa2) || {};
    this.S = S; this.w = w;
    if (!S.etapas && !S.holcim) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (p && p.every(Number.isFinite) && !lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};

    // ---------- las urbanizaciones: muros y portadas ----------
    const gatesOf = new Map();
    for (const G of S.gates || []) { if (!gatesOf.has(G.key)) gatesOf.set(G.key, []); gatesOf.get(G.key).push(G); }
    const groupOf = new Map();
    for (const [u, U] of Object.entries(S.urbs || {})) for (const k of U.k) groupOf.set(k, { u, U });
    for (const e of S.etapas || []) {
      const st = { ...STYLES[hashStr(e.u) % STYLES.length], urb: 'VÍA A LA COSTA' };
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      for (const G of gs) {
        const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2;
        for (const s of [-1, 1]) this.post(G.x + tx * s * half, G.z + tz * s * half, 1.8);
        if (!G.via) this.post(G.x + tx * (half + 3.2) - G.ox * 4, G.z + tz * (half + 3.2) - G.oz * 4, 3.2);
      }
      const grp = groupOf.get(e.key);
      const single = !grp || grp.U.k.length === 1;
      const vacia = e.calles < 40;
      if (single) {
        const desc = `${e.n === 'Urbanización' ? 'Urbanización cerrada' : 'La urbanización ' + e.n} de la Vía a la Costa: ` + (vacia
          ? 'en OpenStreetMap todavía no tiene calles, así que aquí las calles son inventadas; con su muro perimetral y la garita en la entrada.'
          : 'calles cerradas con casas de uno y dos pisos, su muro perimetral y la garita en la entrada.') + AP;
        if (e.n !== 'Urbanización') info(e.key, e.n, desc, e.c[0], e.c[1], Math.min(e.r, 450), { short: e.n, big: e.r > 300 });
      } else info(e.key, e.n, `${e.n}, etapa de ${grp.U.n} en la Vía a la Costa: calles cerradas, su muro y la garita.` + AP, e.c[0], e.c[1], Math.min(e.r, 260), { short: e.n });
      const G = gs.find((g) => !g.via && g.main) || gs.find((g) => !g.via) || gs[0];
      const at = G ? [G.x + G.ox * 14, G.z + G.oz * 14] : sp[e.key] || e.c;
      const k = slug(e.n);
      if (e.n !== 'Urbanización') pos([k, ...(single ? URB_ALIAS[k] || [] : [])], at);
      north.site('c2-' + e.key, e.c[0], e.c[1], e.r, () => this.etapa({ ...e, n: e.n === 'Urbanización' ? 'URBANIZACIÓN' : e.n.toUpperCase() }, gs, st));
    }
    for (const [u, U] of Object.entries(S.urbs || {})) {
      if (U.k.length < 2) continue;
      const r = Math.max(...U.k.map((k) => { const e = S.etapas.find((q) => q.key === k); return e ? Math.hypot(e.c[0] - U.c[0], e.c[1] - U.c[1]) + e.r : 0; }));
      info('c2-u-' + u, U.n, `${U.n}, en la Vía a la Costa: ${U.k.length} etapas cerradas, cada una con su muro, su portada y la garita.` + AP, U.c[0], U.c[1], Math.min(r, 700), { short: U.n, big: true });
      pos([slug(U.n), ...(URB_ALIAS[slug(U.n)] || [])], U.g || U.c);
    }

    // ---------- Holcim ----------
    const Hh = S.holcim;
    if (Hh) {
      const [cx, cz] = Hh.c;
      const f = this.hf = this.holcimFrame(Hh);
      for (const r of f.solids) north.solid(h.ccw(r));
      w.treeClear.push({ x: cx, z: cz, r: 240 });
      info('holcim', 'Planta de cemento Holcim', 'La planta de cemento de Holcim, al pie de Cerro Blanco en el km 18 de la Vía a la Costa: la torre de precalentadores, el horno rotatorio, el domo del clínker, los silos de cemento, la chimenea y las bandas que bajan de la cantera. Los camiones de cemento salen por el redondel de la entrada. (La planta es una recreación aproximada; el lote sigue el contorno de OpenStreetMap.)', cx, cz, 420, { short: 'Holcim', big: true });
      north.site('c2-holcim', cx, cz, 420, () => this.holcim(Hh, f));
      pos(['holcim', 'plantaholcim', 'cementeraholcim', 'holcimguayaquil', 'cementera'], sp.holcim || [cx, cz + 150]);
    }

    // ---------- las canteras ----------
    const QD = {
      huayco: 'La cantera de Caliza Huayco, en la ladera de Cerro Blanco junto a la Vía a la Costa: bancos escalonados de piedra caliza, volquetas y la trituradora en la boca.',
      sanantonio: 'La cantera de Minas San Antonio, en la misma ladera que Huayco: frentes de roca en escalones, volquetas y la trituradora.',
      canteraholcim: 'La cantera de Holcim en la cordillera de Chongón, de donde sale la caliza para la planta de cemento: bancos escalonados, volquetas, la excavadora y la trituradora.',
    };
    for (const Q of S.quarries || []) {
      const r = ringR(Q.p, Q.c);
      w.treeClear.push({ x: Q.c[0], z: Q.c[1], r: r * 0.85 });
      info('c2-' + Q.k, Q.n, QD[Q.k] + ' (Los bancos y las máquinas son una recreación aproximada; el contorno es de OpenStreetMap.)', Q.c[0], Q.c[1], Math.min(r, 500), { short: Q.n.replace(/^Cantera\s*/, '') });
      north.site('c2-q-' + Q.k, Q.c[0], Q.c[1], r, () => this.quarry(Q));
      if (Q.mouth) this.post(Q.mouth[0], Q.mouth[1], 0.1);
    }
    pos(['huayco', 'canterahuayco', 'calizahuayco'], sp.huayco);
    pos(['sanantonio', 'minassanantonio', 'misansa', 'canterasanantonio'], sp.sanantonio);
    pos(['canteraholcim', 'canteradeholcim', 'cantera'], sp.canteraholcim);

    // ---------- Puerto Hondo ----------
    const PH = S.ph;
    if (PH) {
      info('puertohondo', 'Puerto Hondo', 'El pueblo de pescadores del km 17 de la Vía a la Costa, a la orilla del estero: su parque acuático con las piletas, el mirador, el parque municipal, la escuela y el centro de salud. De aquí salen los paseos en canoa por el manglar.', PH.c[0], PH.c[1], 420, { short: 'Puerto Hondo', big: true });
      north.site('c2-ph', PH.c[0], PH.c[1], 300, () => this.puertoHondo(PH));
      pos(['puertohondo', 'puerto_hondo', 'hondo'], sp.puertohondo || PH.c);
      pos(['parqueacuatico', 'parqueacuaticopuertohondo', 'balneariopuertohondo'], sp.parqueacuatico);
      if (PH.mirador) this.post(PH.mirador[0], PH.mirador[1], 4);
    }

    // ---------- el peaje de Chongón ----------
    const T = S.peaje;
    if (T) {
      const nx = -T.uz, nz = T.ux;
      // las columnas de los extremos de la cubierta (las del medio quedan en las islas, entre los carriles)
      for (const v of [T.v0 - 1, T.v1 + 1]) for (const u of [-5, 5]) this.post(T.x + T.ux * u + nx * v, T.z + T.uz * u + nz * v, 1.1);
      info('peajechongon', 'Peaje de Chongón', 'La estación de peaje de la Vía a la Costa en Chongón (km 26), el límite del mapa hacia la costa: la cubierta sobre los carriles, las casetas de cobro y las plumas. Al lado, el centro de retención vehicular. (La cubierta y las casetas son aproximadas; los carriles son los de OpenStreetMap.)', T.x, T.z, 220, { short: 'Peaje de Chongón', big: true });
      north.site('c2-peaje', T.x, T.z, 80, () => this.peaje(T));
      pos(['peajechongon', 'peaje', 'peajedechongon', 'peajeviaalacosta'], sp.peajechongon || [T.x, T.z]);
    }

    // ---------- Chongón ----------
    const C = S.chongon;
    if (C) {
      info('chongon', 'Chongón', 'La parroquia de Chongón, al final de la Vía a la Costa urbana: el parque central, la iglesia de San Jerónimo, el mercado y las calles de casas bajas, rodeada de urbanizaciones nuevas.', C.c[0], C.c[1], 600, { short: 'Chongón', big: true });
      if (C.parque) north.site('c2-chongon', C.c[0], C.c[1], 90, () => this.chongon(C));
      pos(['chongon', 'parroquiachongon', 'parquechongon'], sp.chongon || C.c);
    }

    // ---------- otros ----------
    if (sp.cerroblanco) info('cerroblanco', 'Bosque Protector Cerro Blanco', 'La entrada al bosque seco protegido de Cerro Blanco, en el km 16 de la Vía a la Costa: senderos por el bosque de ceibos y guayacanes hasta las cumbres de la cordillera.', sp.cerroblanco[0], sp.cerroblanco[1], 160, { short: 'Cerro Blanco' });
    pos(['cerroblanco', 'bosquecerroblanco', 'bosqueprotectorcerroblanco'], sp.cerroblanco);
    pos(['electroquil', 'energyquil', 'termoelectricaelectroquil'], sp.electroquil);
    pos(['salesiana', 'ups', 'universidadsalesiana', 'politecnicasalesiana'], sp.salesiana);
    pos(['sek', 'colegiosek'], sp.colegiosek);
    pos(['ecotec', 'universidadecotec'], sp.ecotec);
    pos(['viaalacostakm20', 'km20'], sp.viaalacostakm20);
  }

  // lo de La Aurora: postes sólidos, muros y portadas con garita
  post(x, z, d) { this.w.exclusions.push({ x, z, r: d + 6 }); return A.post.call(this, x, z, d); }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) { return A.pack.call(this, g, b, gl); }
  etapa(e, gs, st) { return A.etapa.call(this, e, gs, st); }
  gate(g, b, gl, G, e, st) { return A.gate.call(this, g, b, gl, G, e, st); }

  // ---------- Holcim: dónde va cada parte (u a lo ancho, v hacia la vía) ----------
  holcimFrame(Hh) {
    const [cx, cz] = Hh.c, fx = Hh.f[0], fz = Hh.f[1], tx = -fz, tz = fx;
    const F = (u, v) => [cx + tx * u + fx * v, cz + tz * u + fz * v];
    const a = Math.atan2(tz, tx);
    const rect = (u, v, L, W) => { const o = []; for (const [du, dv] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]) o.push(...F(u + du, v + dv)); return o; };
    const solids = [
      rect(0, -10, 24, 24), // torre de precalentadores
      rect(-62, 22, 42, 30), // molino de crudo
      rect(96, -12, 26, 16), // enfriador
      rect(30, -40, 7, 7), // chimenea
      rect(-150, -45, 66, 58), // domo del clínker
    ];
    for (let k = 0; k < 6; k++) solids.push(rect(-40 + (k % 3) * 16, 70 + Math.floor(k / 3) * 16, 13, 13)); // silos de cemento
    solids.push(rect(60, 80, 64, 30)); // despacho
    return { cx, cz, fx, fz, tx, tz, a, F, rect, solids };
  }

  holcim(Hh, f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const { F, a } = f;
    const y0 = heightAt(f.cx, f.cz);
    const at = (u, v) => { const [x, z] = F(u, v); return [x, z]; };
    const box = (u, v, y, L, H, W, col, ex = 0) => { const [x, z] = at(u, v); b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -a - ex), col); };
    const cyl = (u, v, y, r, H, col, seg = PRIM.cyl16) => { const [x, z] = at(u, v); b.addGeometry(seg, M(x, y + H / 2, z, r * 2, H, r * 2), col); };
    const CON = '#bdb9b0', STEEL = '#8d9399', DARK = '#5d6268', DUST = '#cfcabd', RED = '#c0392b';
    // el patio: piso de cemento polvoriento
    {
      const P = f.rect(-20, 10, 380, 210), base = b.count;
      for (let i = 0; i < 8; i += 2) b.vert(P[i], y0 + 0.08, P[i + 1], 0, 1, 0, _c.set('#bdb7a8'));
      b.quad(base, base + 3, base + 2, base + 1);
    }
    // torre de precalentadores: estructura de concreto con pisos de acero y los ciclones arriba
    box(0, -10, y0, 22, 88, 22, CON);
    for (let k = 1; k <= 6; k++) box(0, -10, y0 + k * 13, 23.2, 1.2, 23.2, STEEL);
    for (const [du, dv] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) { cyl(du, -10 + dv, y0 + 70, 3.6, 16, '#a7aaa9'); const [x, z] = at(du, -10 + dv); b.addGeometry(PRIM.cone8, M(x, y0 + 66, z, 7.2, 8, 7.2, 0, Math.PI), '#a7aaa9'); }
    box(0, -10, y0 + 88, 14, 8, 14, '#9ea3a6');
    box(0, -10, y0 + 96, 9, 3, 9, RED);
    { const [x, z] = at(0, -10); gl.addGeometry(PRIM.sphere, M(x, y0 + 100, z, 1.2, 1.2, 1.2), '#ff3b2f'); }
    // el horno rotatorio: un cilindro largo, apenas inclinado, sobre sus pilares
    {
      const L = 92, u0 = 10, u1 = u0 + L, um = (u0 + u1) / 2, [x, z] = at(um, -12);
      const tilt = Math.atan2(5, L);
      b.addGeometry(PRIM.cyl16, M(x, y0 + 9, z, 5.4, L, 5.4, -a, 0, Math.PI / 2 - tilt), '#7b7f82');
      for (let k = 0; k < 4; k++) { const u = u0 + 12 + k * 22; box(u, -12, y0, 3, 9 + (L / 2 - (u - u0)) * Math.tan(tilt) * 0.0 + 2 - k * 1.1, 5, CON); }
      for (const u of [u0 + 18, um, u1 - 14]) { const [rx, rz] = at(u, -12); b.addGeometry(PRIM.cyl16, M(rx, y0 + 9, rz, 6.4, 1.2, 6.4, -a, 0, Math.PI / 2), DARK); }
    }
    // el enfriador del clínker al final del horno, y la banda hacia el domo
    box(96, -12, y0, 26, 17, 16, '#c9c5bb');
    box(96, -12, y0 + 17, 27, 1.2, 17, STEEL);
    // la chimenea, con las franjas rojas y blancas arriba
    cyl(30, -40, y0, 2.6, 104, '#c8c4bb', PRIM.cyl12);
    for (let k = 0; k < 4; k++) cyl(30, -40, y0 + 88 + k * 4, 2.65, 2, k % 2 ? '#f2f2f2' : RED, PRIM.cyl12);
    { const [x, z] = at(30, -40); gl.addGeometry(PRIM.sphere, M(x, y0 + 105, z, 1.1, 1.1, 1.1), '#ff3b2f'); }
    // el molino de crudo y el de cemento
    box(-62, 22, y0, 42, 26, 30, '#c2beb4');
    box(-62, 22, y0 + 26, 30, 8, 20, '#b0aca2');
    box(-112, 40, y0, 34, 18, 22, '#c7c3b9');
    // el domo del clínker
    { const [x, z] = at(-150, -45); b.addGeometry(PRIM.hemi, M(x, y0, z, 64, 52, 64), '#d8d5cd'); b.addGeometry(PRIM.cyl16, M(x, y0 + 1.5, z, 64.5, 3, 64.5), '#a7a39a'); }
    // los silos de cemento, con su pasarela arriba
    for (let k = 0; k < 6; k++) { const u = -40 + (k % 3) * 16, v = 70 + Math.floor(k / 3) * 16; cyl(u, v, y0, 6.2, 44, '#dcdad4'); cyl(u, v, y0 + 44, 6.4, 1.2, STEEL); }
    box(-24, 78, y0 + 45.2, 44, 2.2, 3, STEEL);
    // el despacho: galpón con los camiones de cemento esperando
    box(60, 80, y0, 64, 12, 30, '#d1cdc3');
    box(60, 80, y0 + 12, 66, 1, 32, '#7d8a96');
    for (let k = 0; k < 4; k++) {
      const u = 36 + k * 15, v = 104;
      box(u, v, y0 + 0.6, 2.5, 2.8, 2.5, '#2f5d8a'); // cabina
      const [x, z] = at(u, v + 6.5);
      b.addGeometry(PRIM.cyl12, M(x, y0 + 2.6, z, 2.4, 9, 2.4, -a, Math.PI / 2), '#e9e7e1'); // la tolva
      box(u, v + 5, y0 + 0.4, 2.4, 0.8, 12, DARK);
    }
    // las bandas: del lado de la cantera (cerro arriba) a la torre, y del horno al domo
    const belt = (u0, v0, h0, u1, v1, h1) => {
      const [x0, z0] = at(u0, v0), [x1, z1] = at(u1, v1);
      const L = Math.hypot(x1 - x0, z1 - z0), H = (y0 + h1) - (heightAt(x0, z0) + h0);
      const y = heightAt(x0, z0) + h0;
      const ang = Math.atan2(z1 - z0, x1 - x0), pitch = Math.atan2(H, L);
      b.addGeometry(PRIM.box, M((x0 + x1) / 2, y + H / 2, (z0 + z1) / 2, Math.hypot(L, H), 1.6, 2.6, -ang, 0, pitch), '#9a9a94');
      const n = Math.max(1, Math.floor(L / 24));
      for (let k = 1; k < n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, yy = y + H * t; const gy = heightAt(x, z); if (yy - gy > 1) b.addGeometry(PRIM.box, M(x, gy + (yy - gy) / 2, z, 0.9, yy - gy, 0.9), STEEL); }
    };
    belt(-30, -260, 2, -8, -24, 60);
    belt(-62, 7, 26, -11, -10, 40);
    belt(96, -20, 12, -125, -50, 30);
    belt(-40, 64, 44, -62, 36, 30);
    // la entrada: letrero junto al redondel
    if (Hh.gate) {
      const [gx, gz] = Hh.gate, yg = heightAt(gx, gz);
      const sx = gx + f.tx * 16, sz = gz + f.tz * 16;
      obx(b, sx, yg, sz, 0.5, 3.4, 0.5, a, '#6b6b6b');
      twoSided(g, this.h, 'HOLCIM', 9, 1.8, { bg: '#ececec', fg: '#1f3f73', sub: 'PLANTA GUAYAQUIL' }, sx, yg + 4.2, sz, f.fx, f.fz, 0.3);
      for (const s of [-1, 1]) palm(b, gx + f.tx * s * 24 + f.fx * 6, yg, gz + f.tz * s * 24 + f.fz * 6, 0.9);
    }
    // el letrero alto en la torre, visible desde la vía
    { const [x, z] = at(0, -10); g.add(this.h.put(this.h.sign('HOLCIM', 18, 4, { bg: '#ececec', fg: '#1f3f73' }), x + f.fx * 11.2, y0 + 78, z + f.fz * 11.2, f.fx, f.fz)); }
    return this.pack(g, b, gl);
  }

  // ---------- una cantera: el piso de roca en bancos escalonados, sobre la ladera, y sus máquinas ----------
  quarry(Q) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const p = Q.p, ST = 10;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    x0 = Math.floor(x0 / ST) * ST; z0 = Math.floor(z0 / ST) * ST;
    const NI = Math.ceil((x1 - x0) / ST), NJ = Math.ceil((z1 - z0) / ST);
    const H = new Float32Array((NI + 1) * (NJ + 1));
    for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) H[j * (NI + 1) + i] = heightAt(x0 + i * ST, z0 + j * ST);
    const hh = (i, j) => H[j * (NI + 1) + i];
    const C1 = new THREE.Color('#ddd4bf'), C2 = new THREE.Color('#c8bda3'), C3 = new THREE.Color('#ab9f86');
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const cx = x0 + (i + 0.5) * ST, cz = z0 + (j + 0.5) * ST;
      if (!inFlat(cx, cz, p)) continue;
      const a = hh(i, j), bb = hh(i + 1, j), c = hh(i + 1, j + 1), d = hh(i, j + 1);
      const slope = Math.max(Math.abs(bb - a), Math.abs(d - a), Math.abs(c - bb), Math.abs(c - d)) / ST;
      const band = Math.floor(((a + bb + c + d) / 4) / 8);
      const col = slope > 0.55 ? C3 : band % 2 ? C1 : C2;
      // normal de la celda
      const nx = (a + d - bb - c) / (2 * ST), nz = (a + bb - c - d) / (2 * ST), l = Math.hypot(nx, 1, nz);
      const base = b.count;
      b.vert(x0 + i * ST, a + 0.35, z0 + j * ST, nx / l, 1 / l, nz / l, col);
      b.vert(x0 + (i + 1) * ST, bb + 0.35, z0 + j * ST, nx / l, 1 / l, nz / l, col);
      b.vert(x0 + (i + 1) * ST, c + 0.35, z0 + (j + 1) * ST, nx / l, 1 / l, nz / l, col);
      b.vert(x0 + i * ST, d + 0.35, z0 + (j + 1) * ST, nx / l, 1 / l, nz / l, col);
      b.quad(base, base + 3, base + 2, base + 1);
    }
    // las máquinas: volquetas y una excavadora en los bancos más bajos, la trituradora y su banda en la boca
    let seed = hashStr(Q.k);
    const R = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return seed / 4294967296; };
    const [qx, qz] = Q.mouth || Q.c;
    const dx = Q.c[0] - qx, dz = Q.c[1] - qz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    const ang = Math.atan2(uz, ux);
    const truck = (x, z, a) => {
      const y = heightAt(x, z), c = Math.cos(a), s = Math.sin(a);
      obx(b, x + c * 2.6, y + 0.9, z + s * 2.6, 2.4, 2.2, 2.8, a, '#e3b21b'); // cabina
      obx(b, x - c * 1.2, y + 1.1, z - s * 1.2, 5.6, 2.4, 3.2, a, '#d9a514'); // tolva
      obx(b, x, y, z, 7.4, 1.1, 2.6, a, '#3a3a3a');
    };
    for (let k = 0; k < 3; k++) {
      const t = 30 + R() * Math.min(dl * 0.8, 260), off = (R() - 0.5) * 60;
      const x = qx + ux * t - uz * off, z = qz + uz * t + ux * off;
      if (inFlat(x, z, p)) truck(x, z, ang + (R() - 0.5) * 1.2);
    }
    {
      const t = Math.min(dl * 0.9, 300), x = qx + ux * t, z = qz + uz * t;
      if (inFlat(x, z, p)) {
        const y = heightAt(x, z);
        obx(b, x, y, z, 4.5, 2.2, 3.4, ang, '#e0a81c');
        obx(b, x, y + 2.2, z, 3.2, 1.6, 2.8, ang, '#e7b52a');
        b.addGeometry(PRIM.box, M(x + Math.cos(ang) * 4.2, y + 3.8, z + Math.sin(ang) * 4.2, 6.5, 0.6, 0.6, -ang, 0, 0.5), '#cf9a14');
      }
    }
    if (Q.mouth) {
      const x = qx + ux * 22, z = qz + uz * 22, y = heightAt(x, z);
      obx(b, x, y, z, 14, 9, 10, ang, '#a9a499');
      b.addGeometry(PRIM.cone4, M(x, y + 11.5, z, 9, 5, 9, -ang + Math.PI / 4, Math.PI), '#8f8a80');
      const bx = x - ux * 30, bz = z - uz * 30;
      b.addGeometry(PRIM.box, M((x + bx) / 2, y + 5, (z + bz) / 2, 31, 1.2, 1.8, -ang, 0, -0.25), '#8d9399');
      b.addGeometry(PRIM.cone8, M(bx, heightAt(bx, bz) + 3.5, bz, 14, 7, 14), '#cbc2ab'); // la pila de piedra triturada
    }
    return this.pack(g, b, gl);
  }

  // ---------- Puerto Hondo: piletas, toboganes, el mirador y el letrero de entrada ----------
  puertoHondo(PH) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    for (const [x, z] of PH.fountains || []) {
      const y = heightAt(x, z);
      b.addGeometry(PRIM.cyl16, M(x, y + 0.35, z, 5, 0.7, 5), '#d9d4c8');
      b.addGeometry(PRIM.cyl16, M(x, y + 0.72, z, 4.4, 0.06, 4.4), '#3f9fcf');
      b.addGeometry(PRIM.cyl8, M(x, y + 1.4, z, 0.5, 1.6, 0.5), '#d9d4c8');
      gl.addGeometry(PRIM.sphere, M(x, y + 2.6, z, 0.9, 1.6, 0.9), '#cfefff');
    }
    // un tobogán junto a cada piscina del parque (la escalera y el tubo de colores)
    const COLS = ['#e94e3c', '#f2b632', '#2f8ad8', '#3bb273'];
    (PH.pools || []).slice(0, 3).forEach((pool, k) => {
      const [px, pz] = cen(pool);
      let far = [pool[0], pool[1]], fd = 0;
      for (let i = 0; i < pool.length; i += 2) { const d = Math.hypot(pool[i] - px, pool[i + 1] - pz); if (d > fd) { fd = d; far = [pool[i], pool[i + 1]]; } }
      const ux = (far[0] - px) / (fd || 1), uz = (far[1] - pz) / (fd || 1);
      const tx = far[0] + ux * 3, tz = far[1] + uz * 3, y = heightAt(tx, tz);
      for (const s of [-1, 1]) obx(b, tx - uz * s * 1.1, y, tz + ux * s * 1.1, 0.25, 5, 0.25, 0, '#e8e8e8');
      obx(b, tx, y + 5, tz, 2.6, 0.25, 2.6, 0, '#e8e8e8');
      const ex = px + ux * fd * 0.4, ez = pz + uz * fd * 0.4;
      const L = Math.hypot(tx - ex, tz - ez), a = Math.atan2(ez - tz, ex - tx);
      b.addGeometry(PRIM.cyl12, M((tx + ex) / 2, y + 2.8, (tz + ez) / 2, 1.3, Math.hypot(L, 4.6), 1.3, -a, 0, Math.PI / 2 + Math.atan2(4.6, L)), COLS[k % COLS.length]);
    });
    // el mirador: plataforma de madera con baranda y techo de paja
    if (PH.mirador) {
      const [x, z] = PH.mirador, y = heightAt(x, z), Hm = 3.6;
      for (const [du, dv] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) obx(b, x + du, y, z + dv, 0.3, Hm + 3, 0.3, 0, '#7a5532');
      obx(b, x, y + Hm, z, 4.4, 0.3, 4.4, 0, '#8a6038');
      for (const [du, dv, L, W] of [[0, -2.1, 4.4, 0.12], [0, 2.1, 4.4, 0.12], [-2.1, 0, 0.12, 4.4], [2.1, 0, 0.12, 4.4]]) obx(b, x + du, y + Hm + 0.9, z + dv, L, 0.12, W, 0, '#7a5532');
      b.addGeometry(PRIM.cone4, M(x, y + Hm + 3.9, z, 6.4, 1.8, 6.4, Math.PI / 4), '#c9a35b');
      for (let k = 0; k < 6; k++) obx(b, x + 2.6, y + k * 0.6, z - 1.4 + k * 0.55, 1.2, 0.15, 0.5, 0, '#8a6038');
    }
    // el letrero de entrada del pueblo, a la orilla de la vía
    if (PH.sign) {
      const [x, z, dx, dz] = PH.sign, y = heightAt(x, z), tx = -dz, tz = dx, a = Math.atan2(tz, tx);
      for (const s of [-1, 1]) obx(b, x + tx * s * 4.2, y, z + tz * s * 4.2, 0.5, 3.2, 0.5, a, '#6d5a43');
      twoSided(g, this.h, 'PUERTO HONDO', 8, 1.6, { bg: '#1f6f8b', fg: '#ffffff', sub: 'BIENVENIDOS' }, x, y + 3.9, z, -dx, -dz, 0.25);
      for (const s of [-1, 1]) palm(b, x + tx * s * 7, y, z + tz * s * 7, 0.8);
    }
    return this.pack(g, b, gl);
  }

  // ---------- el peaje de Chongón ----------
  peaje(T) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const nx = -T.uz, nz = T.ux, a = Math.atan2(nz, nx);
    const P = (u, v) => [T.x + T.ux * u + nx * v, T.z + T.uz * u + nz * v];
    const y = heightAt(T.x, T.z), Wd = T.v1 - T.v0 + 2, vm = (T.v0 + T.v1) / 2, Hc = 6.4, DEPTH = 16;
    const [cx, cz] = P(0, vm);
    // la cubierta: losa blanca con la franja verde y las luces debajo
    obx(b, cx, y + Hc, cz, Wd, 1.3, DEPTH, a, '#eeeeea');
    obx(b, cx, y + Hc + 1.3, cz, Wd + 0.4, 0.5, DEPTH + 0.4, a, '#2e7d4f');
    for (let k = -2; k <= 2; k++) { const [lx, lz] = P(k * 3, vm); gl.addGeometry(PRIM.box, M(lx, y + Hc - 0.05, lz, Wd * 0.94, 0.08, 0.35, -a), '#fff6dc'); }
    for (const s of [-1, 1]) {
      const [fx, fz] = P(s * (DEPTH / 2 + 0.35), vm);
      g.add(this.h.put(this.h.sign('PEAJE CHONGÓN', Math.min(Wd * 0.6, 18), 1.2, { bg: '#2e7d4f', fg: '#ffffff' }), fx, y + Hc + 0.65, fz, T.ux * s, T.uz * s));
    }
    // columnas de los extremos
    for (const v of [T.v0 - 1, T.v1 + 1]) for (const u of [-5, 5]) { const [x, z] = P(u, v); obx(b, x, heightAt(x, z), z, 1.1, Hc + 0.2, 1.1, a, '#d6d6d0'); }
    // islas entre los carriles con su caseta y la pluma
    const L = T.lanes;
    const isl = [];
    for (let i = 0; i + 1 < L.length; i++) if (L[i + 1] - L[i] > 4.5) isl.push((L[i] + L[i + 1]) / 2);
    isl.push(T.v0 + 0.8, T.v1 - 0.8);
    for (const v of isl) {
      const [x, z] = P(0, v), yi = heightAt(x, z);
      obx(b, x, yi, z, 1.5, 0.25, 12, a + Math.PI / 2, '#f1c40f');
      for (let k = -2; k <= 2; k++) { const [sx, sz] = P(k * 2.4, v); obx(b, sx, yi + 0.25, sz, 1.5, 0.08, 1.2, a + Math.PI / 2, k % 2 ? '#222' : '#f1c40f'); }
      const [bx, bz] = P(1.5, v);
      obx(b, bx, yi + 0.25, bz, 1.4, 2.5, 2.6, a + Math.PI / 2, '#f5f5f0');
      obx(b, bx, yi + 1.25, bz, 1.45, 1.0, 2.65, a + Math.PI / 2, '#5d7f99');
      obx(b, bx, yi + 2.75, bz, 1.8, 0.2, 3.0, a + Math.PI / 2, '#2e7d4f');
      gl.addGeometry(PRIM.box, M(...(() => { const [qx, qz] = P(-1.2, v); return [qx, yi + 2.3, qz]; })(), 0.3, 0.3, 0.3), '#5cff7a');
      // la pluma: atraviesa medio carril, del lado de la llegada
      const side = v < vm ? 1 : -1;
      const [px, pz] = P(-3.5, v), [qx, qz] = P(-3.5, v + side * 3.2);
      obx(b, px, yi + 0.25, pz, 0.35, 1.0, 0.35, a, '#333');
      b.addGeometry(PRIM.box, M((px + qx) / 2, yi + 1.2, (pz + qz) / 2, 3.2, 0.12, 0.12, -a), '#d0342c');
    }
    return this.pack(g, b, gl);
  }

  // ---------- Chongón: las letras del parque central ----------
  chongon(C) {
    const g = new THREE.Group(), b = new Builder();
    const [x, z] = C.c, y = heightAt(x, z);
    const f = C.parque ? frame(C.parque) : null;
    const nx = f ? f.nx : 0, nz = f ? f.nz : 1;
    twoSided(g, this.h, 'CHONGÓN', 7, 1.6, { bg: '#c0392b', fg: '#ffffff', sub: 'PARROQUIA RURAL' }, x, y + 2.2, z, nx, nz, 0.25);
    for (const s of [-1, 1]) obx(b, x - nz * s * 3.4, y, z + nx * s * 3.4, 0.4, 3, 0.4, Math.atan2(nx, -nz), '#6b6b6b');
    for (let k = 0; k < 4; k++) { const ang = (k / 4) * TAU + 0.4; palm(b, x + Math.cos(ang) * 12, y, z + Math.sin(ang) * 12, 0.9); }
    return this.pack(g, b, null);
  }
}
