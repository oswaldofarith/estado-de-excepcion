// El noroeste, al oeste de la Perimetral por la Av. Casuarina (arte original, formas simplificadas, letreros con el
// nombre y sin logotipos): el Hospital General de Monte Sinaí con su torre de cuatro pisos, la entrada de emergencia y
// las ambulancias; los bloques de departamentos y los condominios de Socio Vivienda 1 con su centro de salud; la UE
// Réplica Vicente Rocafuerte; el mercado TIA de Monte Sinaí; el cementerio municipal con su muro, la portada y los
// nichos; la subestación Nueva Prosperina de CELEC con sus transformadores y pórticos; el cuartel de las FF. AA. con
// su muro y el portón; la cantera; y los letreros de bienvenida de Flor de Bastión, Socio Vivienda, Sergio Toral,
// Paraíso de la Flor, Monte Sinaí y sus vecinos. Las casas de los barrios las pone el relleno (pipeline/build-chunks.mjs
// con pipeline/noroeste.mjs) y los UPC los pone police.js. Los contornos vienen de pipeline/noroeste.mjs
// (data/places.json → noroeste). Como en north.js, cada lugar se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { ambSpot } from './ambulance.js';
import { cen, obx, frame, tree, palm, lamp, flag, twoSided } from './oeste.js';

const P3 = (p, y) => [p[0], y, p[1]];
const AP = ' (El edificio es una recreación aproximada; el terreno sigue el contorno de OpenStreetMap.)';
const inFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
const shrinkTo = (p, k) => { const [cx, cz] = cen(p), o = []; for (let i = 0; i < p.length; i += 2) o.push(cx + (p[i] - cx) * k, cz + (p[i + 1] - cz) * k); return o; };
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
// un marco rectangular centrado en (cx, cz), con los ejes de la caja orientada de un contorno y la fachada hacia f
function rectFrame(ring, c, f, L, D) {
  const ob = orientedBox(ring);
  let ux = ob.ux, uz = ob.uz;
  // la fachada (v) es el eje más parecido a f
  let nx = -uz, nz = ux;
  if (Math.abs(f[0] * ux + f[1] * uz) > Math.abs(f[0] * nx + f[1] * nz)) { nx = ux; nz = uz; }
  if (nx * f[0] + nz * f[1] < 0) { nx = -nx; nz = -nz; }
  const tx = -nz, tz = nx;
  const r = [];
  for (const [u, v] of [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]) r.push(c[0] + u * tx + v * nx, c[1] + u * tz + v * nz);
  return frame(r, [nx, nz]);
}

export class Noroeste {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.noroeste) || {};
    this.S = S; this.w = w;
    if (!S.barrios) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (p && p.every(Number.isFinite) && !lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};

    // ---------- los barrios: nombre, ?en= y el letrero de bienvenida ----------
    const BD = {
      flordebastion: 'Flor de Bastión, la cooperativa más grande del noroeste, repartida en bloques numerados a los dos lados de la Av. Casuarina: casas de bloque de uno y dos pisos, techos de zinc, tiendas en las esquinas y la Metrovía que llega hasta el terminal de Bastión Popular.',
      paraisodelaflor: 'Paraíso de la Flor, el barrio entre Flor de Bastión y Bastión Popular, con su parque y sus casas de dos pisos.',
      valerioestacio: 'Las cooperativas Valerio Estacio, entre Flor de Bastión y Nueva Prosperina: calles de tierra y de lastre, casas de bloque y techos de zinc.',
      janethtoral: 'Las cooperativas Janeth Toral 1, 2 y 3, camino a Sergio Toral.',
      nuevaprosperina: 'La Cooperativa Nueva Prosperina, sus lotizaciones L-1 a L-8 y la Etapa 10, al norte de Socio Vivienda.',
      sociovivienda: 'Socio Vivienda 1, el programa de vivienda del Estado: hileras de casitas iguales, los bloques de departamentos y los condominios, el centro de salud, las canchas y el UPC.',
      sociovivienda2: 'Socio Vivienda 2, con su muro: las casitas iguales del programa de vivienda, en hileras.',
      sociovivienda3: 'Socio Vivienda 3 y Nuevos Ceibos, al sur, junto al bosque de la ESPOL.',
      sociovivienda4: 'Socio Vivienda 4, la etapa más nueva del programa, junto a Sueño Guayaquileño.',
      suenoguayaquileno: 'El Proyecto Habitacional Sueño Guayaquileño, de casitas iguales, al sur de Socio Vivienda.',
      sergiotoral: 'Sergio Toral: cooperativas de casas de bloque de un piso, calles de tierra, el centro polifuncional y la depuradora.',
      hogardecristo: 'Las casas de Hogar de Cristo, la fundación que hace viviendas de caña y madera para las familias del noroeste.',
      valleesperanza: 'El Programa Habitacional Valle Esperanza, entre Sergio Toral y Monte Sinaí.',
      montesinai: 'Monte Sinaí, el borde oeste de la ciudad: cooperativas de casas de un piso, calles de tierra, el Hospital General, el cementerio, el complejo de Las Piscinas y el mercado.',
    };
    for (const B of S.barrios) {
      info('nw-' + B.k, B.n, BD[B.k] || B.n + ', en el noroeste de Guayaquil.', B.c[0], B.c[1], B.r, { short: B.n, big: B.r >= 500 });
      pos([B.k, ...(B.alias || [])], B.at);
      if (B.sign) north.site('nw-s-' + B.k, B.sign[0], B.sign[1], 12, () => this.welcome(B));
    }

    // ---------- el Hospital General de Monte Sinaí ----------
    const Hs = S.hospital;
    if (Hs) {
      const m = Math.max(18, Hs.m);
      const L = Math.min(130, 1.7 * m), D = Math.min(58, 0.85 * m);
      const f = this.hf = rectFrame(Hs.p, Hs.c, Hs.f, L, D);
      this.solidOnce('hosp', f.rect(-L / 2, L / 2, -D / 2, D / 2));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(L, D) * 0.6 });
      for (const du of [-4, 0, 4]) ambSpot(...f.F(L / 2 - 14 + du, D / 2 + 9), f.a, 'Hospital General de Monte Sinaí');
      info('nw-hospital', 'Hospital General de Monte Sinaí', 'El hospital del Ministerio de Salud Pública para todo el noroeste: el bloque de cuatro pisos con su franja azul, la entrada principal con la marquesina y, a un lado, la emergencia con las ambulancias.' + AP, f.cx, f.cz, 180, { short: 'Hospital Monte Sinaí', big: true });
      north.site('nw-hosp', f.cx, f.cz, Math.max(L, D) * 0.6, () => this.hospital(f));
      pos(['hospitalmontesinai', 'hospitalgeneralmontesinai', 'hospitalsinai'], f.F(0, D / 2 + 18));
    }

    // ---------- Socio Vivienda 1: bloques y condominios ----------
    if (S.bloques && S.bloques.length) {
      let x = 0, z = 0;
      for (const B of S.bloques) { const c = cen(B.p); x += c[0]; z += c[1]; B.c = c; }
      x /= S.bloques.length; z /= S.bloques.length;
      const r = Math.max(...S.bloques.map((B) => Math.hypot(B.c[0] - x, B.c[1] - z))) + 20;
      for (const [i, B] of S.bloques.entries()) this.solidOnce('svb' + i, this.h.ccw(shrinkTo(B.p, 0.86)));
      info('nw-bloques', 'Bloques de Socio Vivienda 1', 'Los bloques de departamentos y los condominios de Socio Vivienda 1: edificios de cuatro pisos con escaleras abiertas y tanques de agua en la terraza, y condominios de dos pisos.' + AP, x, z, r, { short: 'Bloques Socio Vivienda' });
      north.site('nw-bloques', x, z, r, () => this.bloques(S.bloques));
      pos(['bloquessociovivienda', 'bloquessocio', 'condominiossociovivienda'], [x + 30, z]);
    }

    // ---------- el centro de salud, la escuela réplica y el TIA ----------
    if (S.salud) {
      const f = this.sf = frame(S.salud.p, S.salud.f);
      this.solidOnce('salud', shrinkTo(S.salud.p, 0.9));
      ambSpot(...f.F(f.L / 2 + 4, f.D / 2 + 6), f.a, 'Centro de Salud Socio Vivienda');
      info('nw-salud', 'Centro de Salud Socio Vivienda', 'El centro de salud del Ministerio de Salud Pública en Socio Vivienda 1.' + AP, f.cx, f.cz, 40, { short: 'Centro de Salud' });
      north.site('nw-salud', f.cx, f.cz, 25, () => this.salud(f));
      pos(['centrodesaludsociovivienda', 'subcentrosociovivienda'], sp.salud);
    }
    if (S.replica) {
      const f = this.rf = frame(S.replica.p, S.replica.f);
      const R = this.replicaPlan(f);
      for (const [i, r] of R.entries()) this.solidOnce('rep' + i, r);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.5 });
      info('nw-replica', 'UE Réplica Vicente Rocafuerte', 'La Unidad Educativa Réplica Vicente Rocafuerte, una de las escuelas réplica del Estado, en Socio Vivienda: los bloques de aulas de dos pisos, la cancha techada y el patio con la bandera.' + AP, f.cx, f.cz, 80, { short: 'Réplica Vicente Rocafuerte' });
      north.site('nw-replica', f.cx, f.cz, Math.max(f.L, f.D) * 0.6, () => this.replica(f));
      pos(['replicavicenterocafuerte', 'colegioreplica'], sp.replica);
    }
    if (S.tia) {
      const f = this.tf = frame(S.tia.p, S.tia.f);
      const L = Math.min(f.L - 4, 48), D = Math.min(f.D - 14, 34);
      this.tdim = [L, D];
      this.solidOnce('tia', f.rect(-L / 2, L / 2, -f.D / 2 + 2, -f.D / 2 + 2 + D));
      info('nw-tia', 'Mercado TIA de Monte Sinaí', 'El almacén TIA de Monte Sinaí con su parqueadero, donde el barrio hace las compras; afuera, carretillas y puestos de fruta.' + AP, f.cx, f.cz, 50, { short: 'TIA Monte Sinaí' });
      north.site('nw-tia', f.cx, f.cz, 40, () => this.tia(f));
      pos(['tiamontesinai', 'mercadomontesinai'], sp.tia);
    }

    // ---------- el cementerio de Monte Sinaí ----------
    const Ce = S.cementerio;
    if (Ce) {
      const gaps = this.gapsOf(Ce);
      this.walls(Ce.p, gaps, 'cem');
      w.treeClear.push({ x: Ce.c[0], z: Ce.c[1], r: ringR(Ce.p, Ce.c) * 0.8 });
      info('nw-cementerio', 'Cementerio Municipal de Monte Sinaí', 'El cementerio municipal del noroeste: su muro blanco, la portada con la cruz y los pabellones de nichos entre los caminos.' + ' (Los nichos y la portada son aproximados; el muro sigue el contorno de OpenStreetMap.)', Ce.c[0], Ce.c[1], ringR(Ce.p, Ce.c), { short: 'Cementerio Monte Sinaí', big: true });
      north.site('nw-cem', Ce.c[0], Ce.c[1], ringR(Ce.p, Ce.c), () => this.cementerio(Ce, gaps));
      pos(['cementeriomontesinai', 'cementeriosinai'], Ce.gate ? [Ce.gate[0] + Ce.gate[2] * 12, Ce.gate[1] + Ce.gate[3] * 12] : sp.cementeriomontesinai);
    }

    // ---------- la subestación Nueva Prosperina ----------
    const Su = S.subestacion;
    if (Su) {
      const c = cen(Su.p);
      w.treeClear.push({ x: c[0], z: c[1], r: ringR(Su.p, c) * 0.9 });
      this.walls(Su.p, Su.gaps || [], 'sub', 2.6);
      info('nw-subestacion', 'Subestación Nueva Prosperina', 'La subestación de 230 kV de CELEC Transelectric que reparte la luz al noroeste: los transformadores, los pórticos de acero y la cerca de malla.' + ' (Los equipos son una recreación aproximada; la cerca sigue el contorno de OpenStreetMap.)', c[0], c[1], ringR(Su.p, c), { short: 'Subestación' });
      north.site('nw-sub', c[0], c[1], ringR(Su.p, c), () => this.subestacion(Su));
      pos(['subestacionnuevaprosperina', 'subestacionsinai'], sp.subestacion);
    }

    // ---------- el cuartel de Monte Sinaí ----------
    const Mi = S.militar;
    if (Mi) {
      const gaps = [Mi.at, ...(Mi.gaps || [])];
      this.walls(Mi.p, gaps, 'mil', 2.4);
      info('nw-cuartel', 'Unidad Especial de Seguridad Sinaí', 'El cuartel de las Fuerzas Armadas en Monte Sinaí: muro con alambre, el portón con la garita y la bandera.' + ' (El portón y los pabellones son aproximados; el muro sigue el contorno de OpenStreetMap.)', Mi.c[0], Mi.c[1], ringR(Mi.p, Mi.c), { short: 'Cuartel Sinaí' });
      north.site('nw-mil', Mi.c[0], Mi.c[1], ringR(Mi.p, Mi.c), () => this.militar(Mi));
      pos(['cuartelsinai', 'cuartelmontesinai', 'militarsinai'], sp.cuartelsinai);
    }

    // ---------- la cantera ----------
    const Q = S.cantera;
    if (Q && north.costa2) {
      const r = ringR(Q.p, Q.c);
      w.treeClear.push({ x: Q.c[0], z: Q.c[1], r: r * 0.85 });
      info('nw-cantera', 'Cantera de Monte Sinaí', 'La cantera al norte de Monte Sinaí: el piso de piedra, volquetas y la trituradora en la boca. (Las máquinas son aproximadas; OSM no le da nombre.)', Q.c[0], Q.c[1], Math.min(r, 400), { short: 'Cantera' });
      north.site('nw-q', Q.c[0], Q.c[1], r, () => north.costa2.quarry(Q));
      pos(['canterasinai', 'canteramontesinai'], sp.canterasinai);
    }
    pos(['polifuncionalsergiotoral'], sp.polifuncionalsergiotoral);
    pos(['complejomontesinai', 'complejodeportivomontesinai'], sp.complejomontesinai);
    pos(['laspiscinas', 'complejolaspiscinas'], sp.laspiscinas);
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  pack(g, b, bw, gl) {
    if (b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  // los huecos del muro: la portada y donde una calle cruza el contorno
  gapsOf(C) {
    const g = [];
    if (C.gate) g.push([C.gate[0], C.gate[1]]);
    for (const q of C.gaps || []) g.push(q);
    return g;
  }
  // muro (o cerca) sólido por el contorno, con huecos de 9 m donde entra una calle
  walls(p, gaps, key, hgt = 2) {
    const w = this.w, n = p.length / 2;
    const segs = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      // se parte en tramos de hasta 8 m para dejar los huecos
      const k = Math.max(1, Math.ceil(L / 8));
      for (let s = 0; s < k; s++) {
        const x0 = ax + ((bx - ax) * s) / k, z0 = az + ((bz - az) * s) / k, x1 = ax + ((bx - ax) * (s + 1)) / k, z1 = az + ((bz - az) * (s + 1)) / k;
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        if (gaps.some(([gx, gz]) => Math.hypot(gx - mx, gz - mz) < 7)) continue;
        segs.push([x0, z0, x1, z1]);
        w.addSeg(w.waterSegs, x0, z0, x1, z1);
      }
    }
    (this._walls = this._walls || {})[key] = { segs, hgt };
  }
  wallMesh(b, key, col, cap) {
    const W = this._walls && this._walls[key];
    if (!W) return;
    for (const [x0, z0, x1, z1] of W.segs) {
      const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
      obx(b, (x0 + x1) / 2, 0, (z0 + z1) / 2, L + 0.2, W.hgt, 0.25, a, col);
      if (cap) obx(b, (x0 + x1) / 2, W.hgt, (z0 + z1) / 2, L + 0.3, 0.15, 0.4, a, cap);
    }
  }

  // ---------- letrero de bienvenida del barrio ----------
  welcome(B) {
    const g = new THREE.Group(), b = new Builder();
    const [x, z, ux, uz] = B.sign;
    // el letrero mira a lo largo de la calle (a los que llegan por los dos lados)
    const tx = -uz, tz = ux, wd = Math.min(9, 3 + B.n.length * 0.38);
    for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * s * (wd / 2 - 0.3), 2, z + tz * s * (wd / 2 - 0.3), 0.16, 4, 0.16), '#4a4f55');
    obx(b, x, 2.4, z, wd, 1.8, 0.12, Math.atan2(tz, tx), '#f2efe6');
    twoSided(g, this.h, B.n.toUpperCase(), wd - 0.3, 1.1, { bg: '#1f6f4a', fg: '#ffffff', sub: 'BIENVENIDOS' }, x, 3.3, z, ux, uz, 0.08);
    return this.pack(g, b);
  }

  // ---------- Hospital General de Monte Sinaí ----------
  hospital(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const L = f.L, D = f.D, WH = '#f1f1ee', BL = '#2f6fae', GR = '#c9ccce';
    // bloque bajo (consulta externa e imagen) de dos pisos y la torre de hospitalización de cuatro
    this.block(bw, f, -L / 2, L / 2, -D / 2, D / 2, 0, 8, WH, '#d7d9db');
    const tu = L * 0.32;
    this.block(bw, f, -tu, tu, -D / 2 + 3, D / 2 - 6, 8, 16.6, WH, '#cfd2d4');
    // franjas azules en la fachada y las cornisas
    for (const y of [7.6, 16.2]) { const [x, z] = f.F(0, D / 2 + 0.06 - (y > 8 ? 6 : 0)); obx(b, x, y, z, y > 8 ? 2 * tu : L, 0.6, 0.15, f.a, BL); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (tu + 0.06), 0); obx(b, x, 8, z, 0.15, 8.6, D - 9, f.a, '#e8e8e5'); }
    // cuarto de máquinas y tanques en la terraza
    { const [x, z] = f.F(-tu * 0.5, -D * 0.1); obx(b, x, 16.6, z, 10, 3, 7, f.a, GR); }
    for (const du of [6, 10]) { const [x, z] = f.F(tu * 0.4 + du, -D * 0.15); b.addGeometry(PRIM.cyl8, M(x, 18, z, 1.6, 2.8, 1.6), '#4d6f8a'); }
    // la entrada principal: marquesina con columnas y el letrero
    {
      const [x, z] = f.F(0, D / 2 + 4);
      obx(b, x, 4.2, z, 22, 0.5, 8, f.a, '#e3e4e2');
      for (const s of [-1, 1]) for (const dv of [-3.2, 3.2]) { const [px, pz] = f.F(s * 10, D / 2 + 4 + dv); b.addGeometry(PRIM.cyl8, M(px, 2.1, pz, 0.35, 4.2, 0.35), '#bfc3c6'); }
      const [dx, dz] = f.F(0, D / 2 + 0.08);
      obx(gl, dx, 0.1, dz, 8, 3.2, 0.1, f.a, '#cfe6ff');
      g.add(h.put(h.sign('HOSPITAL GENERAL MONTE SINAÍ', Math.min(26, L * 0.5), 1.5, { bg: BL, fg: '#ffffff' }), ...P3(f.F(0, D / 2 - 5.9), 12.2), f.nx, f.nz));
      g.add(h.put(h.sign('CONSULTA EXTERNA', 7, 0.8, { bg: '#ffffff', fg: BL }), ...P3(f.F(0, D / 2 + 8.05), 4.9), f.nx, f.nz));
    }
    // la emergencia a un lado, con su marquesina roja y las ambulancias
    {
      const u = L / 2 - 14;
      const [x, z] = f.F(u, D / 2 + 5);
      obx(b, x, 4, z, 14, 0.45, 10, f.a, '#e8e8e5');
      for (const du of [-6.5, 6.5]) for (const dv of [-4.5, 4.5]) { const [px, pz] = f.F(u + du, D / 2 + 5 + dv); b.addGeometry(PRIM.cyl6, M(px, 2, pz, 0.3, 4, 0.3), '#bfc3c6'); }
      const [sx, sz] = f.F(u, D / 2 + 9.9);
      g.add(h.put(h.sign('EMERGENCIA', 7, 1, { bg: '#c8102e', fg: '#ffffff' }), sx, 4.9, sz, f.nx, f.nz));
      gl.addGeometry(PRIM.box, M(sx, 5.6, sz, 7, 0.12, 0.12, -f.a), '#ff4040');
    }
    // parqueadero al frente: líneas y faroles
    for (let u = -L / 2 + 6; u < L / 2 - 26; u += 3) { const [x, z] = f.F(u, D / 2 + 16); obx(b, x, 0.02, z, 0.12, 0.03, 5, f.a, '#f4f4f0'); }
    for (let u = -L / 2 + 8; u < L / 2; u += 24) { const [x, z] = f.F(u, D / 2 + 12); lamp(b, gl, x, 0, z, 6); }
    // la bandera y las palmeras de la entrada
    { const [x, z] = f.F(-16, D / 2 + 10); flag(b, x, 0, z, 9, f.nx, f.nz); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * 20, D / 2 + 3); palm(b, x, 0, z, 0.9); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Socio Vivienda 1: bloques de departamentos y condominios ----------
  bloques(L) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder();
    const COL = ['#f3e2c2', '#dfe9e6', '#f1d8c8', '#e7e3f0', '#f6efcf'];
    for (const [i, B] of L.entries()) {
      const p = this.h.ccw(shrinkTo(B.p, 0.86)), c = B.c;
      const tall = B.k === 'b';
      const H = tall ? 12.4 : 6.2, col = COL[i % COL.length];
      addPrism(bw, p, 0, H, col, '#bdbab2', { windows: true });
      // cornisa de color por piso y la escalera abierta en el medio de la fachada más larga
      const ob = orientedBox(p);
      const a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
      for (let y = 3.1; y < H; y += 3.1) obx(b, ob.cx, y - 0.15, ob.cz, ob.L + 0.3, 0.3, ob.Wd + 0.3, a, '#7a8f9c');
      const [sx, sz] = [ob.cx + nx * (ob.Wd / 2 + 0.9), ob.cz + nz * (ob.Wd / 2 + 0.9)];
      obx(b, sx, 0, sz, 3.4, H + 0.6, 1.8, a, '#d7d3cb');
      if (tall) {
        // tanques de agua en la terraza
        for (const du of [-0.25, 0.25]) b.addGeometry(PRIM.cyl8, M(ob.cx + ob.ux * ob.L * du, H + 0.8, ob.cz + ob.uz * ob.L * du, 1.1, 1.6, 1.1), '#2d3a44');
      } else {
        // los condominios: techo de zinc a dos aguas
        for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(ob.cx + nx * s * ob.Wd * 0.25, H + 0.5, ob.cz + nz * s * ob.Wd * 0.25, ob.L + 0.6, 0.12, ob.Wd * 0.56, -a, s * 0.32), s > 0 ? '#9aa1a6' : '#8f969b');
      }
      // ropa tendida y un par de árboles de patio
      if (i % 3 === 0) tree(b, c[0] + nx * (ob.Wd / 2 + 6), 0, c[1] + nz * (ob.Wd / 2 + 6), 0.8);
    }
    return this.pack(g, b, bw);
  }

  // ---------- el centro de salud de Socio Vivienda ----------
  salud(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), h = this.h;
    const p = this.h.ccw(shrinkTo(this.S.salud.p, 0.9));
    addPrism(bw, p, 0, 4.2, '#f4f4f1', '#d0d3d5');
    obx(b, f.cx, 4.2, f.cz, f.L * 0.9 + 0.4, 0.6, f.D * 0.9 + 0.4, f.a, '#2f6fae');
    const [x, z] = f.F(0, f.D * 0.45 + 2);
    obx(b, x, 3, z, Math.min(8, f.L * 0.7), 0.3, 4, f.a, '#e3e4e2');
    g.add(h.put(h.sign('CENTRO DE SALUD', Math.min(9, f.L * 0.85), 0.9, { bg: '#ffffff', fg: '#2f6fae', sub: 'SOCIO VIVIENDA' }), ...P3(f.F(0, f.D * 0.45 + 0.1), 5.2), f.nx, f.nz));
    return this.pack(g, b, bw);
  }

  // ---------- la UE Réplica Vicente Rocafuerte ----------
  replicaPlan(f) {
    const L = f.L, D = f.D, mu = Math.min(L * 0.42, 45);
    this.rp = { mu, front: [D / 2 - 14, D / 2 - 4], back: [-D / 2 + 4, -D / 2 + 14], cancha: [-D / 2 + 20, D / 2 - 20] };
    const P = this.rp;
    return [f.rect(-mu, mu, P.front[0], P.front[1]), f.rect(-mu, mu, P.back[0], P.back[1])];
  }
  replica(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h, P = this.rp;
    const mu = P.mu;
    // los dos bloques de aulas: blanco con franjas rojas y azules (los colores del colegio Vicente Rocafuerte)
    for (const [v0, v1] of [P.front, P.back]) {
      this.block(bw, f, -mu, mu, v0, v1, 0, 7.6, '#f3f3ef', '#c9c9c4');
      for (const y of [3.6, 7.4]) { const [x, z] = f.F(0, v1 + 0.06); obx(b, x, y, z, 2 * mu, 0.35, 0.12, f.a, y < 4 ? '#b3202a' : '#1f4fa0'); const [x2, z2] = f.F(0, v0 - 0.06); obx(b, x2, y, z2, 2 * mu, 0.35, 0.12, f.a, y < 4 ? '#b3202a' : '#1f4fa0'); }
      // corredor volado del segundo piso hacia el patio
      const vv = v0 > 0 ? v0 - 1.2 : v1 + 1.2;
      const [x, z] = f.F(0, vv);
      obx(b, x, 3.6, z, 2 * mu, 0.25, 2.4, f.a, '#d8d8d2');
      obx(b, x, 4.6, z, 2 * mu, 0.9, 0.08, f.a, '#5b6670');
    }
    // la cancha techada en el patio: piso, arcos y la cubierta curva sobre columnas
    const [c0, c1] = P.cancha;
    if (c1 - c0 > 12) {
      const cv = (c0 + c1) / 2, cw = Math.min(28, c1 - c0), cl = Math.min(2 * mu - 8, 40);
      const [x, z] = f.F(0, cv);
      obx(b, x, 0, z, cl, 0.08, cw, f.a, '#4f8f6a');
      for (const s of [-1, 1]) { const [hx, hz] = f.F(s * (cl / 2 - 1), cv); obx(b, hx, 0, hz, 0.15, 2, 3, f.a, '#ffffff'); }
      for (let u = -cl / 2; u <= cl / 2 + 0.1; u += cl / 4) for (const s of [-1, 1]) { const [px, pz] = f.F(u, cv + s * (cw / 2 + 0.5)); b.addGeometry(PRIM.cyl6, M(px, 4, pz, 0.25, 8, 0.25), '#6f7a84'); }
      for (let k = 0; k < 6; k++) {
        const t0 = (k / 6) * Math.PI, t1 = ((k + 1) / 6) * Math.PI;
        const v0 = Math.cos(t0) * (cw / 2 + 0.6), v1 = Math.cos(t1) * (cw / 2 + 0.6), y0 = 8 + Math.sin(t0) * 3, y1 = 8 + Math.sin(t1) * 3;
        const [qx, qz] = f.F(0, cv + (v0 + v1) / 2);
        b.addGeometry(PRIM.box, M(qx, (y0 + y1) / 2, qz, cl + 1, 0.12, Math.hypot(v1 - v0, y1 - y0) + 0.05, -f.a, Math.atan2(y1 - y0, v1 - v0)), '#b8c2c9');
      }
    }
    // la portada con el nombre y la bandera
    const [ex, ez] = f.F(mu + 6, f.D / 2 - 2);
    for (const s of [-1, 1]) { const [px, pz] = [ex + f.tx * s * 3.2, ez + f.tz * s * 3.2]; obx(b, px, 0, pz, 0.8, 4.2, 0.8, f.a, '#b3202a'); }
    obx(b, ex, 4.2, ez, 7.6, 0.9, 0.9, f.a, '#1f4fa0');
    twoSided(g, h, 'UE RÉPLICA VICENTE ROCAFUERTE', 7.4, 0.8, { bg: '#1f4fa0', fg: '#ffffff' }, ex, 4.65, ez, f.nx, f.nz, 0.47);
    { const [x, z] = f.F(-mu - 4, 0); flag(b, x, 0, z, 9, f.nx, f.nz); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- el TIA de Monte Sinaí ----------
  tia(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const [L, D] = this.tdim, v0 = -f.D / 2 + 2, v1 = v0 + D;
    this.block(bw, f, -L / 2, L / 2, v0, v1, 0, 6.5, '#f2f2ee', '#c4c6c8', false);
    // fachada roja con el nombre, marquesina y la entrada de vidrio
    { const [x, z] = f.F(0, v1 + 0.1); obx(b, x, 4.4, z, L, 2.1, 0.2, f.a, '#c8102e'); obx(gl, x, 0.2, z, 10, 2.8, 0.08, f.a, '#d9ecff'); }
    { const [x, z] = f.F(0, v1 + 2); obx(b, x, 3.1, z, L * 0.6, 0.25, 4, f.a, '#e9e9e6'); }
    g.add(h.put(h.sign('TIA', 6, 1.6, { bg: '#c8102e', fg: '#ffffff' }), ...P3(f.F(0, v1 + 0.25), 5.45), f.nx, f.nz));
    // el parqueadero, carretillas y puestos de fruta
    for (let u = -L / 2 + 3; u < L / 2; u += 3) { const [x, z] = f.F(u, v1 + 7); obx(b, x, 0.02, z, 0.12, 0.03, 4.6, f.a, '#f4f4f0'); }
    const FR = ['#f2a516', '#7fb33a', '#d8432c'];
    for (let k = 0; k < 4; k++) {
      const [x, z] = f.F(-L / 2 + 4 + k * 4.5, v1 + 2.5);
      obx(b, x, 0, z, 2.4, 0.9, 1.2, f.a, '#7a5a3a');
      obx(b, x, 0.9, z, 2.2, 0.35, 1, f.a, FR[k % 3]);
      b.addGeometry(PRIM.box, M(x, 2.3, z, 2.8, 0.06, 1.8, -f.a), k % 2 ? '#2f6fae' : '#e05a2a');
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- el cementerio de Monte Sinaí ----------
  cementerio(Ce, gaps) {
    const g = new THREE.Group(), b = new Builder(), h = this.h;
    this.wallMesh(b, 'cem', '#f1efe8', '#c9c4b6');
    // la portada: dos pilares, el arco y la cruz
    if (Ce.gate) {
      const [x, z, ox, oz] = Ce.gate, tx = -oz, tz = ox, a = Math.atan2(tz, tx);
      for (const s of [-1, 1]) obx(b, x + tx * s * 4.4, 0, z + tz * s * 4.4, 1.4, 5.2, 1.4, a, '#e9e6dc');
      obx(b, x, 5.2, z, 10.2, 1.1, 1.4, a, '#e9e6dc');
      obx(b, x, 6.3, z, 0.4, 2.6, 0.4, a, '#f6f4ee');
      obx(b, x, 7.4, z, 1.6, 0.35, 0.4, a, '#f6f4ee');
      twoSided(g, h, 'CEMENTERIO MUNICIPAL', 8.6, 0.8, { bg: '#2c3b4a', fg: '#ffffff', sub: 'MONTE SINAÍ' }, x, 5.75, z, ox, oz, 0.75);
    }
    // los pabellones de nichos: filas alineadas con el lado más largo, lejos de los caminos y del muro
    const ob = orientedBox(Ce.p), a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
    const paths = Ce.paths || [];
    let n = 0;
    for (let v = -ob.Wd / 2 + 12; v < ob.Wd / 2 - 10 && n < 90; v += 13) {
      for (let u = -ob.L / 2 + 12; u < ob.L / 2 - 10 && n < 90; u += 15) {
        const x = ob.cx + ob.ux * u + nx * v, z = ob.cz + ob.uz * u + nz * v;
        if (!inFlat(x, z, Ce.p)) continue;
        if (paths.some((s) => segD(x, z, s[0], s[1], s[2], s[3]) < 7)) continue;
        if (gaps.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 16)) continue;
        obx(b, x, 0, z, 11, 2.6, 2.2, a, '#e4e0d4');
        obx(b, x, 2.6, z, 11.4, 0.2, 2.6, a, '#b9b3a3');
        // las lápidas (filas de tapas más claras) a los dos lados
        for (const s of [-1, 1]) obx(b, x + nx * s * 1.12, 0.3, z + nz * s * 1.12, 10.4, 2.1, 0.04, a, '#f4f1ea');
        n++;
        // cruces en tierra entre los pabellones
        if (n % 2) for (const k of [-3, 3]) { const cx = x + nx * 6.2 + ob.ux * k, cz = z + nz * 6.2 + ob.uz * k; obx(b, cx, 0, cz, 0.12, 1.1, 0.12, a, '#f6f4ee'); obx(b, cx, 0.75, cz, 0.6, 0.1, 0.1, a, '#f6f4ee'); }
      }
    }
    return this.pack(g, b);
  }

  // ---------- la subestación Nueva Prosperina ----------
  subestacion(Su) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    this.wallMesh(b, 'sub', '#9aa3a8', null);
    const ob = orientedBox(Su.p), a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
    const [cx, cz] = Su.c, m = Math.max(20, Su.m);
    const L = Math.min(ob.L * 0.7, m * 1.6), W = Math.min(ob.Wd * 0.7, m * 1.2);
    const P = (u, v) => [cx + ob.ux * u + nx * v, cz + ob.uz * u + nz * v];
    const STEEL = '#8e979d';
    // piso de ripio
    { obx(b, cx, 0, cz, L + 10, 0.06, W + 10, a, '#a8a59c'); }
    // pórticos de acero (columnas y vigas) en tres filas
    for (const v of [-W / 2, 0, W / 2]) {
      for (let u = -L / 2; u <= L / 2 + 0.1; u += L / 4) { const [x, z] = P(u, v); b.addGeometry(PRIM.box, M(x, 7, z, 0.5, 14, 0.5, -a), STEEL); }
      const [x, z] = P(0, v);
      obx(b, x, 13.4, z, L, 0.5, 0.5, a, STEEL);
      // aisladores colgando de la viga
      for (let u = -L / 2 + L / 8; u < L / 2; u += L / 4) for (const dv of [-0.8, 0, 0.8]) { const [ix, iz] = P(u, v + dv); b.addGeometry(PRIM.cyl6, M(ix, 12.2, iz, 0.18, 2, 0.18), '#c9b48a'); }
    }
    // los transformadores (con radiadores) entre los pórticos
    for (let u = -L / 2 + L / 8; u < L / 2; u += L / 4) for (const v of [-W / 4, W / 4]) {
      const [x, z] = P(u, v);
      obx(b, x, 0, z, 5.2, 4.2, 3.6, a, '#6f7b72');
      obx(b, x, 0.4, z, 6.2, 3.2, 1.6, a, '#5e6a62');
      for (const du of [-1.4, 0, 1.4]) { const [px, pz] = P(u + du, v); b.addGeometry(PRIM.cyl6, M(px, 5.4, pz, 0.22, 2.4, 0.22), '#c9b48a'); }
    }
    // el letrero en la cerca
    {
      const ex = cx + nx * (ob.Wd / 2 + 0.2), ez = cz + nz * (ob.Wd / 2 + 0.2);
      g.add(h.put(h.sign('SUBESTACIÓN NUEVA PROSPERINA', 7, 0.8, { bg: '#ffffff', fg: '#1d3f5c', sub: '230 kV · PELIGRO ALTA TENSIÓN' }), ex, 2.2, ez, nx, nz));
    }
    for (let u = -L / 2; u <= L / 2; u += L / 2) { const [x, z] = P(u, -W / 2 - 4); lamp(b, gl, x, 0, z, 7); }
    return this.pack(g, b, null, gl);
  }

  // ---------- el cuartel de Monte Sinaí ----------
  militar(Mi) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), h = this.h;
    this.wallMesh(b, 'mil', '#d8cfb4', '#6b6f4b');
    // alambre de púas sobre el muro (una línea oscura)
    const W = this._walls.mil;
    for (const [x0, z0, x1, z1] of W.segs) obx(b, (x0 + x1) / 2, W.hgt + 0.35, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 0.08, 0.08, Math.atan2(z1 - z0, x1 - x0), '#3a3a3a');
    // el portón con la garita, la pluma y el letrero
    const [ax, az] = Mi.at, [fx, fz] = Mi.f, tx = -fz, tz = fx, a = Math.atan2(tz, tx);
    const gx = ax - fx * 8, gz = az - fz * 8;
    for (const s of [-1, 1]) obx(b, gx + tx * s * 5, 0, gz + tz * s * 5, 1.2, 3.6, 1.2, a, '#c9bf9f');
    obx(b, gx, 3.6, gz, 11.2, 0.9, 1.2, a, '#556b2f');
    twoSided(g, h, 'UNIDAD ESPECIAL DE SEGURIDAD SINAÍ', 10.4, 0.75, { bg: '#556b2f', fg: '#ffffff', sub: 'FUERZAS ARMADAS DEL ECUADOR' }, gx, 4.05, gz, fx, fz, 0.65);
    { const bx = gx + tx * 8 - fx * 3, bz = gz + tz * 8 - fz * 3; obx(bw, bx, 0, bz, 3, 2.8, 3, a, '#d8cfb4'); obx(b, bx, 2.8, bz, 3.6, 0.3, 3.6, a, '#556b2f'); }
    obx(b, gx + tx * 2, 1, gz + tz * 2, 4, 0.18, 0.18, a, '#e9e9e9');
    { const [x, z] = [gx - fx * 14 + tx * 6, gz - fz * 14 + tz * 6]; flag(b, x, 0, z, 10, fx, fz); }
    g.add(h.put(h.sign('ZONA MILITAR · PROHIBIDO EL PASO', 6, 0.6, { bg: '#c8102e', fg: '#ffffff' }), gx + tx * 9 + fx * 0.8, 2.2, gz + tz * 9 + fz * 0.8, fx, fz));
    // dos pabellones de tropa en el centro del terreno
    const [cx, cz] = Mi.c;
    for (const s of [-1, 1]) {
      const x = cx + tx * s * 14, z = cz + tz * s * 14;
      if (!inFlat(x, z, Mi.p)) continue;
      const r = [];
      for (const [u, v] of [[-18, -5], [18, -5], [18, 5], [-18, 5]]) r.push(x + u * fx + v * tx, z + u * fz + v * tz);
      this.solidOnce('milp' + s, r);
      addPrism(bw, this.h.ccw(r), 0, 4, '#d8cfb4', '#6b6f4b');
    }
    return this.pack(g, b, bw);
  }
}
