// La vía a Daule del km 17 al Zoológico El Pantanal, en arte original (formas simplificadas, letreros con el nombre, sin
// logotipos): la Penitenciaría del Litoral y la Cárcel Regional con su muro alto, el alambre de púas y las torres de
// vigilancia, y La Roca al lado, con sus tres muros; afuera de cada portón, el control militar (las camionetas con la
// escuadra en el balde, soldados con casco y pasamontañas, sacos de arena y la bandera) y guardias en las esquinas.
// El Parque Empresarial California (sus dos lotes de bodegas por bloques, con el cerramiento y la portada), las etapas
// de Ciudad Santiago con su muro y portada (el modelo de La Aurora, src/aurora.js) y el Zoológico El Pantanal con su
// portada, el estanque de los caimanes, las tortugas, los venados y el aviario. Las plantas de la vía (Unilever y
// Pingüino, RANSA, Protisa, El Rosado, PepsiCo y las demás) las arma perimetral.js.
// Los contornos y puntos vienen de pipeline/viadaule.mjs (data/places.json → viadaule). Como en north.js, cada lugar
// se arma al acercarse y se libera al alejarse; los muros, cercas y bodegas son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon } from './geom.js';
import { heightAt } from './terrain.js';
import { Aurora } from './aurora.js';
import { CAR_TYPES, matActor } from './actors.js';
import { buildSquad } from './police.js';
import { buildCarBody } from './carbody.js';
import { matCar } from './carpaint.js';
import { rng, cen, pointIn, obx, frame, palm, tree, bench, lamp, flag, twoSided, parkedCar } from './oeste.js';

const STYLE = { cs: { wall: '#efe9de', cap: '#2f5d7c', band: '#1d3f5c', stone: '#e2dccd', fg: '#ffffff', urb: 'CIUDAD SANTIAGO' } };
const A = Aurora.prototype;
const TAU = Math.PI * 2;
const CAMO = ['#4f5a3a', '#5d6644', '#3f4930'];
const AP = ' (El muro sigue el contorno de OSM y es aproximado.)';

const PRISON = {
  peni: {
    name: 'Penitenciaría del Litoral', sign: 'PENITENCIARÍA DEL LITORAL', sub: 'CENTRO DE PRIVACIÓN DE LIBERTAD',
    keys: ['penitenciaria', 'penitenciariadellitoral', 'peni', 'litoral', 'carcel'],
    desc: 'La cárcel más grande del país, en el km 17 de la vía a Daule: el muro alto con alambre de púas, las torres de vigilancia y los pabellones adentro. Afuera del portón, el control de los militares que custodian la entrada, con sus camionetas, sacos de arena y la bandera, y soldados en las esquinas del muro. (Los pabellones siguen los contornos de OpenStreetMap; las torres, el alambre y el puesto militar son una recreación aproximada.)',
  },
  regional: {
    name: 'Cárcel Regional', sign: 'CÁRCEL REGIONAL', sub: 'CENTRO DE PRIVACIÓN DE LIBERTAD',
    keys: ['regional', 'carcelregional', 'cpl8', 'carcelregionalguayaquil'],
    desc: 'La Cárcel Regional, al norte de la Penitenciaría en la vía a Daule: muro alto con alambre de púas y torres, y sus bloques adentro. En la entrada, el control militar con camionetas y soldados, y guardias en las esquinas. (Los edificios siguen los contornos de OpenStreetMap; las torres, el alambre y el puesto militar son una recreación aproximada.)',
  },
  roca: {
    name: 'La Roca', sign: 'LA ROCA', sub: 'MÁXIMA SEGURIDAD',
    keys: ['laroca', 'carcellaroca', 'roca'],
    desc: 'La cárcel de máxima seguridad, a pocos metros de la Regional en el km 17 de la vía a Daule: tres muros, uno dentro de otro, con torres en las esquinas, y un solo bloque de celdas con su patio. Afuera, la custodia militar. (No está en OpenStreetMap: el sitio, junto a la Regional como dice la prensa, y la forma son aproximados.)',
  },
};

const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
// los lados de un contorno, con una abertura de media anchura `half` donde está cada portón
function edges(f, gaps = []) {
  const out = [], n = f.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = f[i * 2], z1 = f[i * 2 + 1], x2 = f[j * 2], z2 = f[j * 2 + 1];
    const L = Math.hypot(x2 - x1, z2 - z1);
    if (L < 0.2) continue;
    const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
    let cuts = [];
    for (const [gx, gz, half] of gaps) {
      const s = (gx - x1) * ux + (gz - z1) * uz, d = Math.abs((gx - x1) * uz - (gz - z1) * ux);
      if (d < 2 && s > -half && s < L + half) cuts.push([Math.max(0, s - half), Math.min(L, s + half)]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    let s0 = 0;
    for (const [a, b] of cuts) { if (a > s0 + 0.2) out.push([x1 + ux * s0, z1 + uz * s0, x1 + ux * a, z1 + uz * a]); s0 = Math.max(s0, b); }
    if (L > s0 + 0.2) out.push([x1 + ux * s0, z1 + uz * s0, x2, z2]);
  }
  return out;
}
// un tramo de muro o cerca, partido cada `step` m para que siga el terreno
function run(seg, step, fn) {
  const [x1, z1, x2, z2] = seg, L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(L / step)), a = Math.atan2(z2 - z1, x2 - x1);
  for (let k = 0; k < n; k++) {
    const ax = x1 + ((x2 - x1) * k) / n, az = z1 + ((z2 - z1) * k) / n, bx = x1 + ((x2 - x1) * (k + 1)) / n, bz = z1 + ((z2 - z1) * (k + 1)) / n;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    fn(mx, Math.min(heightAt(ax, az), heightAt(bx, bz), heightAt(mx, mz)) - 0.3, mz, L / n, a, ax, az, bx, bz);
  }
}
// rectángulo (contorno plano) de largo L hacia a y ancho W, centrado en (x, z)
const rectAt = (x, z, L, W, a) => {
  const c = Math.cos(a), s = Math.sin(a), o = [];
  for (const [u, v] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]) o.push(x + u * c - v * s, z + u * s + v * c);
  return o;
};

// soldado de pie (pies en y), mirando hacia a: botas, camuflaje, chaleco, fusil cruzado, pasamontañas negro y casco
function soldier(b, x, y, z, a, k = 0) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const P = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
  const shirt = CAMO[k % 3], pants = CAMO[(k + 1) % 3];
  for (const v of [-0.12, 0.12]) {
    const [px, pz] = P(0, v), [bx, bz] = P(0.04, v);
    b.addGeometry(PRIM.box, M(px, y + 0.5, pz, 0.17, 0.82, 0.17, -a), pants);
    b.addGeometry(PRIM.box, M(bx, y + 0.07, bz, 0.28, 0.14, 0.18, -a), '#141414');
  }
  b.addGeometry(PRIM.box, M(x, y + 1.22, z, 0.28, 0.62, 0.46, -a), shirt);
  b.addGeometry(PRIM.box, M(x, y + 1.26, z, 0.32, 0.4, 0.5, -a), '#2c3122');
  for (const v of [-0.3, 0.3]) { const [px, pz] = P(0.1, v); b.addGeometry(PRIM.box, M(px, y + 1.2, pz, 0.14, 0.55, 0.13, -a), shirt); }
  const [rx, rz] = P(0.26, 0);
  b.addGeometry(PRIM.box, M(rx, y + 1.2, rz, 0.07, 0.07, 0.8, -a, 0.55), '#1b1b1b');
  b.addGeometry(PRIM.box, M(x, y + 1.7, z, 0.26, 0.3, 0.26, -a), '#111111');
  const [ex, ez] = P(0.13, 0);
  b.addGeometry(PRIM.box, M(ex, y + 1.74, ez, 0.01, 0.04, 0.17, -a), '#8a5a3c');
  b.addGeometry(PRIM.box, M(x, y + 1.88, z, 0.34, 0.13, 0.34, -a), '#3c4529');
}
// sacos de arena en arco (centro, radio, desde/hasta en radianes), tres hiladas
function sandbags(b, x, z, r, t0, t1) {
  const n = Math.max(3, Math.round((Math.abs(t1 - t0) * r) / 0.62));
  for (let c = 0; c < 3; c++) for (let k = 0; k < n; k++) {
    const t = t0 + ((t1 - t0) * (k + (c % 2) * 0.5)) / n;
    if (c % 2 && k === n - 1) continue;
    const px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r;
    obx(b, px, heightAt(px, pz) + c * 0.3, pz, 0.62, 0.3, 0.42, t + Math.PI / 2, c % 2 ? '#b8a27a' : '#a8926a');
  }
}

export class ViaDaule {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.viadaule) || {};
    this.S = S; this.w = w;
    if (!S.carceles && !S.etapas) return;
    const low = north.lowSpec;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (p && p.every(Number.isFinite) && !lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const seg = (s) => w.addSeg(w.waterSegs, s[0], s[1], s[2], s[3]);

    // ---------- Ciudad Santiago: muros y portadas de sus etapas ----------
    const gatesOf = new Map();
    for (const G of S.gates || []) { if (!gatesOf.has(G.key)) gatesOf.set(G.key, []); gatesOf.get(G.key).push(G); }
    for (const e of S.etapas || []) {
      const st = e.n === 'Ciudad Santiago' ? { ...STYLE.cs, urb: 'URBANIZACIÓN' } : STYLE.cs;
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      for (const G of gs) {
        const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2;
        for (const s of [-1, 1]) this.post(G.x + tx * s * half, G.z + tz * s * half, 1.8);
        if (!G.via) this.post(G.x + tx * (half + 3.2) - G.ox * 4, G.z + tz * (half + 3.2) - G.oz * 4, 3.2);
      }
      if (e.n !== 'Ciudad Santiago') {
        info(e.key, e.n, `${e.n}, etapa de Ciudad Santiago en la vía a Daule: calles cerradas con casas de uno y dos pisos, su muro perimetral y la garita en la entrada.` + AP, e.c[0], e.c[1], Math.min(e.r, 300), { short: e.n });
        const roman = e.n.replace(/^Ciudad Santiago\s*/i, '').toLowerCase();
        if (roman) { const G = gs.find((g) => !g.via) || gs[0]; pos(['ciudadsantiago' + roman, 'santiago' + roman], G ? [G.x + G.ox * 14, G.z + G.oz * 14] : e.c); }
      }
      north.site('vd-' + e.key, e.c[0], e.c[1], e.r, () => this.etapa({ ...e, n: e.n.toUpperCase() }, gs, st));
    }
    const U = S.urbs && S.urbs.cs;
    if (U) {
      info('vd-cs', 'Ciudad Santiago', 'La urbanización de la vía a Daule junto a Los Lojas: etapas cerradas con su muro, la portada con el nombre y la garita; adentro, casas de uno y dos pisos y sus clubes.' + AP, U.c[0], U.c[1], 700, { short: 'Ciudad Santiago', big: true });
      pos(['ciudadsantiago', 'santiago', 'urbanizacionciudadsantiago'], U.g || U.c);
    }

    // ---------- las cárceles ----------
    for (const C of S.carceles || []) {
      const T = PRISON[C.k] || { name: C.n, sign: C.n.toUpperCase(), sub: '', keys: [], desc: '' };
      // el muro es sólido entero (el portón está cerrado)
      for (const s of edges(C.p)) seg(s);
      const r = ringR(C.p, C.c);
      w.treeClear.push({ x: C.c[0], z: C.c[1], r });
      const G = C.gate;
      if (G) for (const s of [-1, 1]) this.post(G.x - G.oz * s * (G.w / 2 + 1.2), G.z + G.ox * s * (G.w / 2 + 1.2), 1.8);
      if (C.post) for (const t of this.trucksAt(C.post, low)) { north.solid(h.ccw(rectAt(t.x, t.z, 5.6, 2.1, t.a))); }
      if (C.post) { w.exclusions.push({ x: C.post.x, z: C.post.z, r: 14 }); w.treeClear.push({ x: C.post.x, z: C.post.z, r: 16 }); }
      info('vd-' + C.k, T.name, T.desc, C.c[0], C.c[1], Math.min(r + 40, 500), { short: T.name, big: C.k !== 'roca' });
      const out = G ? [G.x + G.ox * 24, G.z + G.oz * 24] : C.c;
      pos(T.keys, out);
      north.site('vd-' + C.k, C.c[0], C.c[1], r + 120, () => this.carcel(C, T));
    }

    // ---------- el Parque Empresarial California ----------
    for (const C of S.cal || []) {
      const G = C.gate, half = G ? G.w / 2 + 2.5 : 0;
      for (const s of edges(C.lot, G ? [[G.x, G.z, half]] : [])) seg(s);
      for (const bl of C.bl) north.solid(h.ccw(bl.p));
      const r = ringR(C.lot, C.c);
      w.treeClear.push({ x: C.c[0], z: C.c[1], r });
      if (G) { const tx = -G.oz, tz = G.ox; this.post(G.x + tx * (half + 3) - G.ox * 4, G.z + tz * (half + 3) - G.oz * 4, 3); }
      const num = C.k === 'cal2' ? '2' : '1';
      const named = C.bl.filter((b) => b.n).length;
      info('vd-' + C.k, C.n, `${C.n}, del Parque Empresarial California, junto a la vía a Daule: bodegas por bloques (${C.bl.length}${named ? `, ${named} con su letra o nombre de OpenStreetMap` : ''}), el cerramiento y la garita en la entrada. (Las bodegas siguen los contornos de OSM; las puertas y los letreros son aproximados.)`, C.c[0], C.c[1], Math.min(r + 40, 400), { short: C.n });
      const keys = num === '1' ? ['parquecalifornia', 'california', 'parqueempresarialcalifornia', 'california1', 'parquecalifornia1'] : ['california2', 'parquecalifornia2'];
      pos(keys, G ? [G.x + G.ox * 16, G.z + G.oz * 16] : C.c);
      north.site('vd-' + C.k, C.c[0], C.c[1], r + 60, () => this.california(C, num));
    }

    // ---------- el Zoológico El Pantanal ----------
    if (S.zoo) {
      const Z = S.zoo, G = Z.gate, half = G ? G.w / 2 + 2 : 0;
      for (const s of edges(Z.p, G ? [[G.x, G.z, half]] : [])) seg(s);
      if (G) for (const s of [-1, 1]) this.post(G.x - G.oz * s * (half + 0.6), G.z + G.ox * s * (half + 0.6), 1.2);
      const r = ringR(Z.p, Z.c);
      info('vd-zoo', 'Zoológico El Pantanal', 'El zoológico de la vía a Daule, junto al Lago de Capeira: la portada de troncos con techo de paja, el estanque de los caimanes, las tortugas, el corral de los venados y el aviario con guacamayos, entre árboles y senderos. (El contorno es el de OpenStreetMap; los recintos y los animales son una recreación original.)' + (Z.aprox ? ' (OSM no trae su contorno en esta descarga: el recuadro es aproximado.)' : ''), Z.c[0], Z.c[1], Math.min(r + 40, 400), { short: 'El Pantanal', big: true });
      pos(['pantanal', 'elpantanal', 'zoologicoelpantanal', 'zoopantanal', 'zoologico', 'zoo'], G ? [G.x + G.ox * 14, G.z + G.oz * 14] : Z.c);
      north.site('vd-zoo', Z.c[0], Z.c[1], r + 60, () => this.zoo(Z));
    }

    // ---------- el Lago de Capeira, el Country Club, Los Lojas y la vía ----------
    const sp = S.spots || {};
    if (S.capeira) info('vd-capeira', 'Lago de Capeira', 'La laguna al oeste de la vía a Daule, junto al Zoológico El Pantanal, rodeada de monte y casas de campo.', S.capeira.c[0], S.capeira.c[1], S.capeira.r + 80, { short: 'Capeira', big: true });
    pos(['lagodecapeira', 'capeira', 'lagunadecapeira'], sp.capeira);
    if (S.country) info('vd-country', 'Guayaquil Country Club', 'El club campestre de la vía a Daule, con sus canchas y áreas verdes junto a la vía.', S.country.c[0], S.country.c[1], Math.min(S.country.r + 60, 600), { short: 'Country Club' });
    pos(['countryclub', 'guayaquilcountryclub', 'country'], sp.country);
    if (sp.lojas) info('vd-lojas', 'Los Lojas', 'El recinto de Los Lojas, junto a Ciudad Santiago: tiendas, la UPC y el centro de salud a lo largo de su calle principal.', sp.lojas[0], sp.lojas[1], 260, { short: 'Los Lojas' });
    pos(['loslojas', 'lojas', 'recintoloslojas'], sp.lojas);
    pos(['viadaulekm17', 'km17'], sp.via17);
    pos(['viadaulekm22', 'km22'], sp.via22);
  }

  // lo de La Aurora: postes sólidos, muros y portadas con garita
  post(x, z, d) { this.w.exclusions.push({ x, z, r: d + 6 }); return A.post.call(this, x, z, d); }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) { return A.pack.call(this, g, b, gl); }
  etapa(e, gs, st) { return A.etapa.call(this, e, gs, st); }
  gate(g, b, gl, G, e, st) { return A.gate.call(this, g, b, gl, G, e, st); }
  wallSign(g, text, wd, ht, opts, x, y, z, nx, nz) { g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, nx, nz)); }

  // las camionetas del puesto militar: dos lado a lado (una en celular), mirando hacia la vía, lejos del portón
  trucksAt(P, low) {
    const a = P.a + Math.PI, lx = -Math.sin(a), lz = Math.cos(a);
    return (low ? [0] : [-1.6, 1.6]).map((s) => ({ x: P.x + lx * s * 2, z: P.z + lz * s * 2, a }));
  }
  truck(g, x, z, a) {
    const t = CAR_TYPES.mil_poer;
    if (!t || !t.model) return;
    const grp = new THREE.Group();
    // geometría nueva (se libera con el sitio), con la pintura y las franjas de la patrulla militar
    const body = new THREE.Mesh(buildCarBody(t.model, t.paint, false, t.livery), matCar);
    const squad = new THREE.Mesh(buildSquad(t.model), matActor);
    body.castShadow = squad.castShadow = true;
    grp.add(body, squad);
    grp.position.set(x, heightAt(x, z), z);
    grp.rotation.y = -a;
    g.add(grp);
  }

  // ---------- una cárcel: muro alto con alambre de púas, torres, portón con el letrero, los edificios y los militares ----------
  carcel(C, T) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const roca = C.k === 'roca', H = roca ? 7 : 6.5;
    const WALL = '#cdc8bd', BASE = '#9b968b';
    const wall = (f, Hh, towers) => {
      for (const s of edges(f)) {
        run(s, 20, (x, y, z, L, a) => {
          obx(b, x, y, z, L + 0.4, Hh, 0.45, a, WALL);
          obx(b, x, y, z, L + 0.45, 1.1, 0.5, a, BASE);
          // el alambre de púas en espiral sobre el remate y sus soportes
          obx(b, x, y + Hh, z, L + 0.4, 0.08, 0.6, a, '#6d7276');
          obx(b, x, y + Hh + 0.08, z, L + 0.4, 0.5, 0.5, a, '#7d8388');
          obx(b, x, y + Hh + 0.2, z, L + 0.42, 0.26, 0.56, a, '#5e6368');
        });
      }
      if (!towers) return;
      // torres en cada esquina y cada ~90 m
      const pts = [];
      for (const [x1, z1, x2, z2] of edges(f)) {
        const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(L / 90));
        for (let k = 0; k < n; k++) pts.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n, Math.atan2(z2 - z1, x2 - x1)]);
      }
      const [cx, cz] = cen(f);
      pts.forEach(([x, z, a], i) => {
        if (low && i % 2) return;
        const y = heightAt(x, z) - 0.2, th = Hh + 5;
        // la cabina se mete hacia adentro del muro
        const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1, ix = x + (dx / d) * 1.2, iz = z + (dz / d) * 1.2;
        obx(b, ix, y, iz, 1.8, th, 1.8, a, '#bcb6aa');
        obx(b, ix, y + th, iz, 3.4, 0.3, 3.4, a, '#8e897f');
        obx(b, ix, y + th + 0.3, iz, 3.2, 1.0, 3.2, a, '#d6d1c6');
        obx(b, ix, y + th + 1.3, iz, 3.2, 1.1, 3.2, a, '#3b4a55');
        obx(b, ix, y + th + 2.4, iz, 3.8, 0.35, 3.8, a, '#7a2f22');
        gl.addGeometry(PRIM.box, M(ix, y + th + 2.3, iz, 0.8, 0.1, 0.8), '#fff1c8');
        if (!low && i % 2 === 0) soldier(b, ix, y + th + 0.3, iz, Math.atan2(-dz, -dx), i);
      });
    };
    wall(C.p, H, true);
    // ---------- La Roca: dos muros más adentro y el bloque de celdas ----------
    if (roca) {
      const f = frame(C.p, C.gate ? [C.gate.ox, C.gate.oz] : null);
      wall(f.rect(-f.L / 2 + 7, f.L / 2 - 7, -f.D / 2 + 7, f.D / 2 - 7), H + 0.8, false);
      wall(f.rect(-f.L / 2 + 14, f.L / 2 - 14, -f.D / 2 + 14, f.D / 2 - 14), H + 1.6, true);
      const y = Math.min(...[[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([u, v]) => heightAt(...f.F((u * f.L) / 4, (v * f.D) / 4)))) - 0.3;
      const BL = Math.max(20, f.L - 50), BD = Math.max(10, f.D * 0.3);
      addPrism(b, this.h.ccw(f.rect(-BL / 2, BL / 2, -BD - 4, -4)), y, y + 9, '#b8b2a6', '#8d887e');
      // ventanas en ranura y el patio enrejado al frente
      for (let u = -BL / 2 + 3; u < BL / 2 - 2; u += 3.2) for (const yy of [2.2, 6]) f.box(b, u, -3.96, y + yy, 0.35, 1.3, 0.06, '#2a2f33');
      f.box(b, 0, -BD / 2 - 4, y + 9, BL * 0.4, 1.2, 3, '#a39d92');
      for (let u = -BL / 2 + 4; u <= BL / 2 - 4; u += 4) f.box(b, u, 6, y, 0.12, 4, 0.12, '#55595d');
      f.box(b, 0, 6, y + 4, BL - 8, 0.12, 0.12, '#55595d');
      for (const s of [-1, 1]) f.box(b, (s * (BL - 8)) / 2, 1, y + 4, 0.12, 0.12, 10, '#55595d');
      // los portones de los muros de adentro, en línea con el de afuera
      for (const v of [f.D / 2 - 7, f.D / 2 - 14]) f.box(b, 0, v + 0.3, y, 7, H, 0.4, '#3d4a52');
    } else {
      // ---------- los pabellones (contornos de OSM) ----------
      const r = rng(C.k.length * 131 + C.bl.length);
      for (const bl of C.bl) {
        const [x, z] = cen(bl.p), y = heightAt(x, z) - 0.3;
        const Hh = bl.lv ? bl.lv * 3.2 : bl.a > 2500 ? 9.6 : bl.a > 700 ? 6.4 : 3.6;
        const tone = ['#c9c2b3', '#bfb8a9', '#d1cabb', '#b7b2a6'][Math.floor(r() * 4)];
        addPrism(b, this.h.ccw(bl.p), y, y + Hh, tone, '#8f8a80');
        // las ventanas en ranura de cada piso, en el lado más largo
        if (Hh > 4 && !low) {
          const P = pairs(bl.p);
          let best = 0, bi = 0;
          for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); if (l > best) { best = l; bi = i; } }
          const p0 = P[bi], p1 = P[(bi + 1) % P.length], a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
          let nx = Math.sin(a), nz = -Math.cos(a);
          if ((p0[0] + p1[0]) / 2 * nx + (p0[1] + p1[1]) / 2 * nz < x * nx + z * nz) { nx = -nx; nz = -nz; }
          for (let s = 2.5; s < best - 2; s += 3) {
            const t = s / best, wx = p0[0] + (p1[0] - p0[0]) * t + nx * 0.05, wz = p0[1] + (p1[1] - p0[1]) * t + nz * 0.05;
            for (let yy = 1.6; yy < Hh - 1; yy += 3.2) obx(b, wx, y + yy, wz, 1.2, 0.5, 0.08, a, '#2a2f33');
          }
        }
      }
    }
    // ---------- el portón: pilares, el portón de acero cerrado y el letrero ----------
    const G = C.gate;
    if (G) {
      const tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), y = heightAt(G.x, G.z) - 0.2, half = G.w / 2 + 1.2;
      for (const s of [-1, 1]) obx(b, G.x + tx * s * half + G.ox * 0.4, y, G.z + tz * s * half + G.oz * 0.4, 1.8, H + 1.6, 1.8, a, '#9a948a');
      obx(b, G.x + G.ox * 0.35, y, G.z + G.oz * 0.35, G.w + 0.6, H - 0.4, 0.3, a, '#3d4a52');
      for (let k = -2; k <= 2; k++) obx(b, G.x + tx * k * (G.w / 5) + G.ox * 0.52, y + 0.3, G.z + tz * k * (G.w / 5) + G.oz * 0.52, 0.12, H - 1, 0.06, a, '#2b353c');
      obx(b, G.x + G.ox * 0.4, y + H + 0.1, G.z + G.oz * 0.4, half * 2 + 1.8, 1.9, 1.2, a, '#2a3440');
      this.wallSign(g, T.sign, Math.min(half * 2 + 1, 16), 1.2, { bg: '#2a3440', fg: '#ffffff', sub: T.sub }, G.x + G.ox * 1.05, y + H + 1.05, G.z + G.oz * 1.05, G.ox, G.oz);
      for (const s of [-1, 1]) gl.addGeometry(PRIM.box, M(G.x + tx * s * half + G.ox * 1.4, y + H + 1.3, G.z + tz * s * half + G.oz * 1.4, 0.5, 0.25, 0.5), '#fff1c8');
      // los soldados del portón, dos a cada lado, mirando hacia afuera
      const fa = Math.atan2(G.oz, G.ox);
      const n = low ? 1 : 2;
      for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
        const x = G.x + tx * s * (half + 2 + k * 1.4) + G.ox * (2.5 + k * 0.8), z = G.z + tz * s * (half + 2 + k * 1.4) + G.oz * (2.5 + k * 0.8);
        soldier(b, x, heightAt(x, z), z, fa + s * 0.25, k + (s > 0 ? 1 : 0));
      }
      // barreras de concreto a los lados del paso
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
        const x = G.x + tx * s * (G.w / 2 + 0.8) + G.ox * (9 + k * 4), z = G.z + tz * s * (G.w / 2 + 0.8) + G.oz * (9 + k * 4), yy = heightAt(x, z);
        obx(b, x, yy, z, 0.6, 0.9, 3, a + Math.PI / 2, '#d8d6d0');
        obx(b, x, yy + 0.5, z, 0.62, 0.18, 3.02, a + Math.PI / 2, '#c0392b');
      }
    }
    // ---------- el puesto militar: camionetas con la escuadra, sacos de arena, soldados, la bandera y el letrero ----------
    const P = C.post;
    if (P) {
      for (const t of this.trucksAt(P, low)) this.truck(g, t.x, t.z, t.a);
      const fx = Math.cos(P.a), fz = Math.sin(P.a), lx = -fz, lz = fx;
      const bx = P.x + fx * 6, bz = P.z + fz * 6;
      sandbags(b, bx, bz, 2.4, P.a - 1.4 + Math.PI, P.a + 1.4 + Math.PI);
      sandbags(b, bx, bz, 2.4, P.a - 1.4, P.a + 1.4);
      for (const [u, v, k] of low ? [[0, 0.6, 0]] : [[0, 0.6, 0], [0, -0.7, 1], [-1.2, 0, 2]]) {
        const x = bx + fx * u + lx * v, z = bz + fz * u + lz * v;
        soldier(b, x, heightAt(x, z), z, P.a + Math.PI / 2 * (k === 2 ? -1 : 0) + (k === 1 ? 0.6 : 0), k);
      }
      // carpa del puesto
      const kx = P.x - fx * 6 + lx * 10, kz = P.z - fz * 6 + lz * 10, ky = heightAt(kx, kz);
      for (const [u, v] of [[-2, -1.8], [2, -1.8], [2, 1.8], [-2, 1.8]]) { const x = kx + fx * u + lx * v, z = kz + fz * u + lz * v; obx(b, x, ky, z, 0.12, 2.4, 0.12, P.a, '#3a3a33'); }
      obx(b, kx, ky + 2.4, kz, 4.6, 0.25, 4.2, P.a, '#4f5a3a');
      obx(b, kx, ky + 0.4, kz, 1.6, 0.8, 0.8, P.a, '#6b7351');
      flag(b, P.x - fx * 2 - lx * 9, heightAt(P.x - lx * 9, P.z - lz * 9), P.z - fz * 2 - lz * 9, 7, fx, fz, 'ec');
      const sx = P.x + lx * 7 + fx * 3, sz = P.z + lz * 7 + fz * 3, sy = heightAt(sx, sz);
      for (const s of [-1, 1]) obx(b, sx + lx * s * 1.3, sy, sz + lz * s * 1.3, 0.12, 2.2, 0.12, P.a, '#2f3438');
      twoSided(g, this.h, 'CONTROL MILITAR', 3, 0.8, { bg: '#3f4930', fg: '#f2f2ea', sub: 'FUERZAS ARMADAS' }, sx, sy + 1.8, sz, fx, fz, 0.05);
      lamp(b, gl, P.x + lx * 4 - fx * 1, heightAt(P.x, P.z), P.z + lz * 4 - fz * 1, 5);
    }
    // ---------- los guardias de las esquinas ----------
    for (const [x, z, a] of C.guards || []) {
      const lx = -Math.sin(a), lz = Math.cos(a), y = heightAt(x, z);
      sandbags(b, x + Math.cos(a) * 1.2, z + Math.sin(a) * 1.2, 1.6, a - 1.2, a + 1.2);
      for (const s of low ? [0] : [-0.5, 0.5]) soldier(b, x + lx * s, y, z + lz * s, a + s * 0.4, s > 0 ? 1 : 2);
    }
    return this.pack(g, b, gl);
  }

  // ---------- Parque California: la cerca con su portada, las bodegas por bloques y camiones en el patio ----------
  california(C, num) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const G = C.gate, half = G ? G.w / 2 + 2.5 : 0;
    for (const s of edges(C.lot, G ? [[G.x, G.z, half]] : [])) {
      run(s, 12, (x, y, z, L, a, ax, az) => {
        obx(b, x, y, z, L + 0.1, 0.6, 0.25, a, '#c9c6bd');
        obx(b, x, y + 0.6, z, L + 0.05, 1.8, 0.04, a, '#8f979c');
        obx(b, ax, y, az, 0.12, 2.8, 0.12, a, '#6a7176');
        obx(b, x, y + 2.6, z, L, 0.06, 0.06, a, '#6a7176');
      });
    }
    // las bodegas: paredes claras, techo de lata, portones enrollables en el lado más largo y el letrero del bloque
    const r = rng(num.charCodeAt(0) * 977);
    const [lcx, lcz] = C.c;
    for (const bl of C.bl) {
      const [x, z] = cen(bl.p), y = heightAt(x, z) - 0.3;
      const Hh = bl.a > 4000 ? 11 : bl.a > 1500 ? 9 : 7;
      addPrism(b, this.h.ccw(bl.p), y, y + Hh, ['#e2e0d8', '#dcdad2', '#e6e3db'][Math.floor(r() * 3)], '#a3abb0');
      const P = pairs(bl.p);
      let best = 0, bi = 0;
      for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); if (l > best) { best = l; bi = i; } }
      const p0 = P[bi], p1 = P[(bi + 1) % P.length], a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      let nx = Math.sin(a), nz = -Math.cos(a);
      if (((p0[0] + p1[0]) / 2 - x) * nx + ((p0[1] + p1[1]) / 2 - z) * nz < 0) { nx = -nx; nz = -nz; }
      const at = (t, o = 0.08) => [p0[0] + (p1[0] - p0[0]) * t + nx * o, p0[1] + (p1[1] - p0[1]) * t + nz * o];
      const nd = Math.min(8, Math.floor(best / 9));
      for (let k = 0; k < nd; k++) {
        const [dx, dz] = at((k + 0.5) / nd);
        obx(b, dx, y + 0.3, dz, 4.2, 4.8, 0.14, a, '#5d666c');
        obx(b, dx, y + 0.3, dz, 3.8, 4.4, 0.18, a, '#98a1a7');
        if (!low && k % 2 === 0) { const [qx, qz] = at((k + 0.5) / nd, 9); parkedCar(b, qx, heightAt(qx, qz), qz, a + Math.PI / 2, ['#f2f2ee', '#c0392b', '#2b4c7e'][k % 3]); }
      }
      // franja azul bajo el alero
      const [mx, mz] = at(0.5, 0.1);
      obx(b, mx, y + Hh - 1.2, mz, best, 0.8, 0.1, a, '#2f5d8c');
      if (bl.n) {
        const label = bl.n.length <= 2 ? 'BLOQUE ' + bl.n.toUpperCase() : bl.n.toUpperCase();
        const [sx, sz] = at(0.5, 0.2);
        this.wallSign(g, label, Math.min(best * 0.6, 15), 2, { bg: '#1f3f66', fg: '#ffffff' }, sx, y + Hh - 1.0, sz, nx, nz);
      }
    }
    // camiones de carga parqueados en el patio (sin tocar las bodegas)
    if (!low) {
      const f = frame(C.lot);
      let n = 0;
      for (let k = 0; k < 40 && n < 5; k++) {
        const u = (r() - 0.5) * f.L * 0.8, v = (r() - 0.5) * f.D * 0.8, [x, z] = f.F(u, v);
        if (!pointIn(x, z, C.lot) || C.bl.some((q) => pointIn(x, z, q.p) || Math.hypot(...cen(q.p).map((c, i) => c - [x, z][i])) < Math.sqrt(q.a) * 0.75 + 10)) continue;
        const y = heightAt(x, z), a = f.a + (r() < 0.5 ? 0 : Math.PI);
        obx(b, x, y + 1.2, z, 12, 2.9, 2.5, a, ['#e9e7e2', '#c9ccd0', '#b33a2e'][n % 3]);
        const cx = x + Math.cos(a) * 7.4, cz = z + Math.sin(a) * 7.4;
        obx(b, cx, y + 0.6, cz, 2.6, 2.8, 2.5, a, '#2c4a6b');
        obx(b, cx + Math.cos(a) * 0.9, y + 2.2, cz + Math.sin(a) * 0.9, 0.08, 0.9, 2.1, a, '#9cc0d8');
        for (const ox of [-4, 3.5, 7.4]) for (const s of [-1, 1]) obx(b, x + Math.cos(a) * ox - Math.sin(a) * s * 1.1, y, z + Math.sin(a) * ox + Math.cos(a) * s * 1.1, 1, 1, 0.4, a, '#1b1b1b');
        n++;
      }
    }
    // ---------- la portada con el nombre, la pluma y la garita ----------
    if (G) {
      const tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), y = heightAt(G.x, G.z);
      for (const s of [-1, 1]) { const x = G.x + tx * s * half, z = G.z + tz * s * half; obx(b, x, y, z, 1.4, 6, 1.4, a, '#3b4f66'); }
      obx(b, G.x, y + 5, G.z, half * 2 + 1.4, 1.4, 0.9, a, '#1f3f66');
      twoSided(g, this.h, 'PARQUE CALIFORNIA ' + num, Math.min(half * 2 - 1, 12), 1.0, { bg: '#1f3f66', fg: '#ffffff', sub: 'PARQUE EMPRESARIAL' }, G.x, y + 5.7, G.z, G.ox, G.oz, 0.5);
      obx(b, G.x - tx * (G.w / 2 - 0.4) - G.ox * 2, y, G.z - tz * (G.w / 2 - 0.4) - G.oz * 2, 0.5, 1.1, 0.5, a, '#f2c230');
      for (let k = 0; k < 5; k++) { const u = -(G.w / 2 - 0.4) + 0.45 + k * 0.9; obx(b, G.x + tx * u - G.ox * 2, y + 1.0, G.z + tz * u - G.oz * 2, 0.9, 0.12, 0.12, a, k % 2 ? '#ffffff' : '#d0342c'); }
      const gx = G.x + tx * (half + 3) - G.ox * 4, gz = G.z + tz * (half + 3) - G.oz * 4, gy = heightAt(gx, gz);
      obx(b, gx, gy, gz, 3, 2.7, 3, a, '#e3e0d6');
      obx(b, gx, gy + 2.7, gz, 3.8, 0.3, 3.8, a, '#1f3f66');
      obx(b, gx + G.ox * 1.52, gy + 1.1, gz + G.oz * 1.52, 2, 0.9, 0.06, a, '#9cc0d8');
      gl.addGeometry(PRIM.box, M(gx, gy + 2.5, gz, 0.9, 0.1, 0.9), '#fff1c8');
      for (const s of [-1, 1]) { const x = G.x + tx * s * (half + 1.5) + G.ox * 3, z = G.z + tz * s * (half + 1.5) + G.oz * 3; lamp(b, gl, x, heightAt(x, z), z, 6); }
    }
    return this.pack(g, b, gl);
  }

  // ---------- Zoológico El Pantanal: cerca de madera, portada de troncos y los recintos ----------
  zoo(Z) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = this.north.lowSpec;
    const G = Z.gate, half = G ? G.w / 2 + 2 : 0, ring = Z.p;
    for (const s of edges(ring, G ? [[G.x, G.z, half]] : [])) {
      run(s, 10, (x, y, z, L, a, ax, az) => {
        obx(b, ax, y, az, 0.22, 2.3, 0.22, a, '#6b4e30');
        for (const yy of [0.5, 1.2, 1.9]) obx(b, x, y + yy, z, L + 0.1, 0.14, 0.1, a, '#7a5a3a');
        obx(b, x, y, z, L, 2.1, 0.03, a, '#4f6b3a');
      });
    }
    const f = frame(ring, G ? [G.ox, G.oz] : null);
    const inside = (u, v, m = 4) => { const [x, z] = f.F(u, v); return pointIn(x, z, ring) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([du, dv]) => pointIn(...f.F(u + du, v + dv), ring)); };
    const R = rng(4523);
    // pasto adentro del cerco
    addFlatPolygon(b, ring, 0.03, '#6f8f4a', heightAt);
    // el estanque con su isla y los caimanes
    const PR = Math.min(14, Math.max(6, Math.min(f.L, f.D) * 0.12));
    const pond = (() => { for (const [u, v] of [[-f.L * 0.15, 0], [f.L * 0.15, -f.D * 0.1], [0, -f.D * 0.2], [0, 0]]) if (inside(u, v, PR + 6)) return [u, v]; return null; })();
    if (pond) {
      const pr = PR, [px, pz] = f.F(...pond), py = heightAt(px, pz);
      b.addGeometry(PRIM.cyl16, M(px, py - 0.15, pz, pr * 2 + 1.6, 0.4, pr * 2 + 1.6), '#8a7a5c');
      b.addGeometry(PRIM.cyl16, M(px, py + 0.02, pz, pr * 2, 0.12, pr * 2), '#3f6f6a');
      b.addGeometry(PRIM.cyl12, M(px, py + 0.05, pz, pr * 0.5, 0.4, pr * 0.5), '#6f8a4a');
      palm(b, px, py + 0.25, pz, 0.6);
      for (let k = 0; k < (low ? 2 : 4); k++) {
        const t = (k / 4) * TAU + 0.4, x = px + Math.cos(t) * (pr * 0.8), z = pz + Math.sin(t) * (pr * 0.8), a = t + Math.PI / 2;
        const cx = Math.cos(a), cz = Math.sin(a);
        obx(b, x, py + 0.08, z, 2.2, 0.32, 0.55, a, '#3e4a2c');
        obx(b, x + cx * 1.45, py + 0.1, z + cz * 1.45, 0.8, 0.22, 0.38, a, '#465334');
        obx(b, x - cx * 1.7, py + 0.08, z - cz * 1.7, 1.4, 0.18, 0.26, a, '#3a4529');
        for (const s of [-1, 1]) for (const o of [0.6, -0.6]) obx(b, x + cx * o - cz * s * 0.38, py, z + cz * o + cx * s * 0.38, 0.22, 0.12, 0.22, a, '#323c24');
        gl.addGeometry(PRIM.box, M(x + cx * 1.3 - cz * 0.15, py + 0.24, z + cz * 1.3 + cx * 0.15, 0.06, 0.06, 0.06), '#e8d14a');
      }
      // baranda alrededor del estanque
      for (let k = 0; k < 18; k++) {
        const t0 = (k / 18) * TAU, t1 = ((k + 1) / 18) * TAU, r0 = pr + 2.2;
        const x0 = px + Math.cos(t0) * r0, z0 = pz + Math.sin(t0) * r0, x1 = px + Math.cos(t1) * r0, z1 = pz + Math.sin(t1) * r0;
        obx(b, (x0 + x1) / 2, py + 0.9, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 0.1, 0.1, Math.atan2(z1 - z0, x1 - x0), '#7a5a3a');
        obx(b, x0, py, z0, 0.14, 1, 0.14, 0, '#6b4e30');
      }
    }
    // recintos en los lugares libres: las tortugas, los venados y el aviario
    const spots = [], cand = [];
    for (let k = 0; k < 200; k++) cand.push([(R() - 0.5) * f.L * 0.8, (R() - 0.5) * f.D * 0.8]);
    // los más cercanos al portón primero, para que se vean al entrar
    const gu = G ? f.D / 2 : 0;
    cand.sort((p, q) => Math.hypot(p[0], p[1] - gu) - Math.hypot(q[0], q[1] - gu));
    for (const [u, v] of cand) {
      if (spots.length >= 3) break;
      if (!inside(u, v, 12)) continue;
      if (pond && Math.hypot(u - pond[0], v - pond[1]) < PR + 18) continue;
      if (spots.some(([a, c]) => Math.hypot(a - u, c - v) < 26)) continue;
      spots.push([u, v]);
    }
    const pen = (x, z, y, r, col) => {
      for (let k = 0; k < 14; k++) {
        const t0 = (k / 14) * TAU, t1 = ((k + 1) / 14) * TAU;
        const x0 = x + Math.cos(t0) * r, z0 = z + Math.sin(t0) * r, x1 = x + Math.cos(t1) * r, z1 = z + Math.sin(t1) * r;
        obx(b, x0, y, z0, 0.16, 1.3, 0.16, 0, '#6b4e30');
        obx(b, (x0 + x1) / 2, y + 1.1, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 0.1, 0.08, Math.atan2(z1 - z0, x1 - x0), col);
      }
    };
    spots.forEach(([u, v], i) => {
      const [x, z] = f.F(u, v), y = heightAt(x, z);
      if (i === 0) {
        // tortugas en su corral de arena
        pen(x, z, y, 8, '#7a5a3a');
        b.addGeometry(PRIM.cyl16, M(x, y + 0.02, z, 15, 0.06, 15), '#cbb889');
        for (let k = 0; k < 5; k++) {
          const tx = x + (R() - 0.5) * 10, tz = z + (R() - 0.5) * 10, a = R() * TAU;
          b.addGeometry(PRIM.hemi, M(tx, y + 0.05, tz, 1.0, 0.7, 0.8, -a), '#5b4a2e');
          b.addGeometry(PRIM.sphere, M(tx + Math.cos(a) * 0.6, y + 0.18, tz + Math.sin(a) * 0.6, 0.25, 0.2, 0.22), '#7b6a46');
        }
      } else if (i === 1) {
        // venados en el corral con pasto y un árbol
        pen(x, z, y, 10, '#7a5a3a');
        tree(b, x + 4, y, z - 3, 0.9);
        for (let k = 0; k < (low ? 1 : 3); k++) {
          const dx = x + (R() - 0.5) * 12, dz = z + (R() - 0.5) * 12, a = R() * TAU, ca = Math.cos(a), sa = Math.sin(a);
          obx(b, dx, y + 0.7, dz, 1.1, 0.5, 0.4, a, '#9a6b3e');
          for (const o of [0.4, -0.4]) for (const s of [-1, 1]) obx(b, dx + ca * o - sa * s * 0.14, y, dz + sa * o + ca * s * 0.14, 0.08, 0.72, 0.08, a, '#6b4a2a');
          obx(b, dx + ca * 0.6, y + 1.05, dz + sa * 0.6, 0.18, 0.5, 0.16, a, '#9a6b3e');
          obx(b, dx + ca * 0.75, y + 1.35, dz + sa * 0.75, 0.36, 0.18, 0.18, a, '#8a5e34');
          obx(b, dx - ca * 0.58, y + 0.85, dz - sa * 0.58, 0.1, 0.14, 0.12, a, '#f2ede2');
        }
      } else {
        // aviario: postes, vigas del techo de malla y guacamayos en las perchas
        const r = 7;
        for (let k = 0; k < 10; k++) {
          const t = (k / 10) * TAU, px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r;
          obx(b, px, y, pz, 0.18, 6, 0.18, 0, '#4a4f52');
          const t1 = ((k + 1) / 10) * TAU, qx = x + Math.cos(t1) * r, qz = z + Math.sin(t1) * r;
          obx(b, (px + qx) / 2, y + 6, (pz + qz) / 2, Math.hypot(qx - px, qz - pz), 0.08, 0.08, Math.atan2(qz - pz, qx - px), '#4a4f52');
          obx(b, (px + x) / 2, y + 6.4, (pz + z) / 2, r, 0.06, 0.06, t, '#4a4f52');
          obx(b, (px + qx) / 2, y + 0.4, (pz + qz) / 2, Math.hypot(qx - px, qz - pz), 0.8, 0.05, Math.atan2(qz - pz, qx - px), '#5a6064');
        }
        tree(b, x, y, z, 0.8, '#3f7a35');
        for (let k = 0; k < (low ? 3 : 7); k++) {
          const t = R() * TAU, rr = 2 + R() * 3, bx = x + Math.cos(t) * rr, bz = z + Math.sin(t) * rr, by = y + 2 + R() * 2.5;
          const col = ['#d0342c', '#1f6fc0', '#f2c230', '#2f9a4a'][k % 4];
          obx(b, bx, by - 0.1, bz, 0.9, 0.06, 0.06, t, '#6b4e30');
          obx(b, bx, by, bz, 0.22, 0.4, 0.2, t, col);
          obx(b, bx - Math.cos(t) * 0.1, by - 0.35, bz - Math.sin(t) * 0.1, 0.06, 0.4, 0.12, t, col);
          obx(b, bx, by + 0.4, bz, 0.16, 0.14, 0.16, t, col);
        }
      }
    });
    // árboles, palmeras, senderos y bancas
    for (let k = 0, n = 0; k < 300 && n < (low ? 18 : 60); k++) {
      const u = (R() - 0.5) * f.L * 0.9, v = (R() - 0.5) * f.D * 0.9;
      if (!inside(u, v, 3)) continue;
      if (spots.some(([a, c]) => Math.hypot(a - u, c - v) < 13)) continue;
      if (pond && Math.hypot(u - pond[0], v - pond[1]) < PR + 6) continue;
      const [x, z] = f.F(u, v), y = heightAt(x, z);
      if (n % 3) tree(b, x, y, z, 0.8 + R() * 0.5, ['#4f8a3f', '#3f7a35', '#5a9a46'][n % 3]); else palm(b, x, y, z, 0.8);
      n++;
    }
    if (G) {
      // sendero del portón hacia adentro y bancas
      const [ex, ez] = [G.x - G.ox * 2, G.z - G.oz * 2];
      for (let k = 0; k < 6; k++) {
        const x = ex - G.ox * k * 5, z = ez - G.oz * k * 5;
        if (!pointIn(x, z, ring)) break;
        obx(b, x, heightAt(x, z) + 0.02, z, 5.2, 0.05, 3, Math.atan2(G.oz, G.ox), '#c9b58a');
        if (k % 2) bench(b, x - G.oz * 2.4, heightAt(x, z), z + G.ox * 2.4, Math.atan2(G.oz, G.ox));
      }
      // la portada: dos troncos, la viga, el techo de paja y el letrero
      const tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), y = heightAt(G.x, G.z);
      for (const s of [-1, 1]) { const x = G.x + tx * s * (half + 0.6), z = G.z + tz * s * (half + 0.6); b.addGeometry(PRIM.cyl8, M(x, y + 2.8, z, 0.9, 5.6, 0.9), '#6b4e30'); }
      obx(b, G.x, y + 5.2, G.z, half * 2 + 3, 0.6, 0.7, a, '#5a3f26');
      obx(b, G.x, y + 5.8, G.z, half * 2 + 5, 0.5, 4.2, a, '#b0904f');
      obx(b, G.x, y + 6.3, G.z, half * 2 + 3, 0.5, 2.8, a, '#a1803f');
      obx(b, G.x, y + 6.8, G.z, half * 2 + 1, 0.4, 1.4, a, '#8f7034');
      twoSided(g, this.h, 'EL PANTANAL', Math.min(half * 2 + 1, 10), 1.1, { bg: '#2f5a2a', fg: '#fff6d8', sub: 'ZOOLÓGICO' }, G.x, y + 4.4, G.z, G.ox, G.oz, 0.4);
      // la boletería, a un lado y adentro
      const bx = G.x + tx * (half + 4) - G.ox * 4, bz = G.z + tz * (half + 4) - G.oz * 4, by = heightAt(bx, bz);
      obx(b, bx, by, bz, 3.2, 2.6, 2.6, a, '#c9a46a');
      obx(b, bx, by + 2.6, bz, 4, 0.4, 3.4, a, '#a1803f');
      obx(b, bx + G.ox * 1.32, by + 1.1, bz + G.oz * 1.32, 1.6, 0.8, 0.06, a, '#9cc0d8');
      for (const s of [-1, 1]) { const x = G.x + tx * s * (half + 2) + G.ox * 4, z = G.z + tz * s * (half + 2) + G.oz * 4; lamp(b, gl, x, heightAt(x, z), z, 4.2); }
    }
    return this.pack(g, b, gl);
  }
}
