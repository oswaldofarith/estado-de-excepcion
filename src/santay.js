// La Isla Santay, sus dos puentes peatonales y el sur de Durán (arte original, formas simplificadas, letreros con el
// nombre y sin logotipos): la Eco Aldea de la isla con sus casas en palafitos, el centro de visitantes, la cocodrilera
// con su corral, el restaurante y el patio de comidas, el mirador de madera y el muelle con una lancha; el tramo
// basculante del puente que sale de Guayaquil (las torres y la caseta de control) y los portales de los dos puentes
// (el tablero, la baranda y las pilas los pone world.js); los letreros de Los Helechos, El Bosque, Brisas de Santay,
// Panorama y La Delia; el Hospital General Dr. Enrique Ortega Moreira con su emergencia y las ambulancias; el Club
// Deportivo Difare (la portada y la casa club; las canchas y las piscinas son las de OSM); la Unidad de Mantenimiento
// del Orden de la Zona 8 de la Policía, con su muro, la garita, los pabellones y el patio de formación; y el Imperio
// Night Club con su letrero de neón. El manglar de la isla lo pone el relleno de manglar (pipeline/trinitaria.mjs), las
// casas de los barrios el relleno de build-chunks.mjs y las fábricas de la vía Durán–Tambo perimetral.js.
// Los contornos y puntos vienen de pipeline/santay.mjs (data/places.json → santay). Como en north.js, cada lugar se
// arma al acercarse y se libera al alejarse.
import { Umo3D } from './umo3d.js';
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { ambSpot } from './ambulance.js';
import { cen, obx, frame, tree, palm, lamp, flag, twoSided, figure } from './oeste.js';

const P3 = (p, y) => [p[0], y, p[1]];
const AP = ' (El edificio es una recreación aproximada; el terreno sigue el contorno de OpenStreetMap.)';
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
const shrinkTo = (p, k) => { const [cx, cz] = cen(p), o = []; for (let i = 0; i < p.length; i += 2) o.push(cx + (p[i] - cx) * k, cz + (p[i + 1] - cz) * k); return o; };
const inFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
// un marco rectangular centrado en (cx, cz), con los ejes de la caja orientada de un contorno y la fachada hacia f
function rectFrame(ring, c, f, L, D) {
  const ob = orientedBox(ring);
  let ux = ob.ux, uz = ob.uz;
  let nx = -uz, nz = ux;
  if (Math.abs(f[0] * ux + f[1] * uz) > Math.abs(f[0] * nx + f[1] * nz)) { nx = ux; nz = uz; }
  if (nx * f[0] + nz * f[1] < 0) { nx = -nx; nz = -nz; }
  const tx = -nz, tz = nx;
  const r = [];
  for (const [u, v] of [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]) r.push(c[0] + u * tx + v * nx, c[1] + u * tz + v * nz);
  return frame(r, [nx, nz]);
}
// un marco libre: centro, fachada hacia (fx, fz), largo L y fondo D
function freeFrame(cx, cz, fx, fz, L, D) {
  const tx = -fz, tz = fx, r = [];
  for (const [u, v] of [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]) r.push(cx + u * tx + v * fx, cz + u * tz + v * fz);
  return frame(r, [fx, fz]);
}

export class Santay {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.santay) || {};
    this.S = S; this.w = w;
    if (!S.isla) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (p && p.every(Number.isFinite) && !lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};

    // ---------- la isla ----------
    const I = S.isla;
    info('sa-isla', 'Isla Santay', 'El Área Nacional de Recreación Isla Santay, en medio del Guayas entre Guayaquil y Durán: humedal de importancia internacional (sitio Ramsar), con manglar en la orilla, esteros, sabana y bosque seco adentro. Se llega a pie o en bicicleta por los dos puentes peatonales; en el centro está la Eco Aldea de los pescadores con sus casas en palafitos, el centro de visitantes y la cocodrilera.', I.c[0], I.c[1], I.r, { short: 'Isla Santay', big: true });
    pos(['islasantay', 'santay', 'ecoaldea', 'ecoaldeasantay'], sp.islasantay);
    for (const Pu of S.pueblos || []) {
      if (/Santay/i.test(Pu.n)) info('sa-comuna', 'Comuna Santay', 'El caserío del norte de la isla, frente a Durán: casas de los comuneros entre el manglar.', Pu.c[0], Pu.c[1], 200, { short: 'Comuna Santay' });
    }

    // la Eco Aldea: las casas en palafitos (los edificios de OSM de la isla) y su portada
    if (S.casas && S.casas.length) {
      const C = S.casas;
      for (const [i, K] of C.entries()) { K.c = cen(K.p); this.solidOnce('pal' + i, shrinkTo(K.p, 0.92)); }
      const E = S.ecoaldea || C[0].c;
      const r = Math.max(60, ...C.map((K) => Math.hypot(K.c[0] - E[0], K.c[1] - E[1]) + 20));
      info('sa-ecoaldea', 'Eco Aldea Isla Santay', 'La Eco Aldea de la isla: las casas de los pescadores en palafitos, de madera y caña con techo de zinc, unidas por pasarelas; el centro de visitantes con el museo de la isla, el restaurante, el patio de comidas y la escuelita.' + ' (Las casas son una recreación aproximada sobre los edificios de OpenStreetMap.)', E[0], E[1], r, { short: 'Eco Aldea' });
      north.site('sa-aldea', E[0], E[1], r, () => this.aldea(C, E));
      // claros en el manglar: la portada y el patio de la aldea
      w.exclusions.push({ x: E[0], z: E[1], r: 9 });
    }
    // la cocodrilera: el corral al lado del edificio
    if (S.cocodrilera) {
      const Kc = (S.casas || []).find((K) => K.k === 'cocodrilera');
      let [x, z] = S.cocodrilera, R = 9, pond = null;
      // la poza de OSM (es agua en el mapa): el corral la rodea y los cocodrilos toman sol en la orilla
      if (S.poza) { [x, z] = S.poza.c; pond = S.poza.r; R = S.poza.r + 5; }
      else if (Kc) { const dx = x - Kc.c[0], dz = z - Kc.c[1], l = Math.hypot(dx, dz) || 1; x = Kc.c[0] + (dx / l) * 18; z = Kc.c[1] + (dz / l) * 18; }
      this.croc = [x, z];
      this.ring(x, z, R, 'croc', 1.3);
      w.exclusions.push({ x, z, r: R + 3 });
      info('sa-cocodrilera', 'Cocodrilera de la Isla Santay', 'El criadero de cocodrilos de la isla: el corral con la poza y los cocodrilos tomando sol en la orilla.' + ' (La poza es la de OpenStreetMap; el corral es aproximado.)', x, z, R + 20, { short: 'Cocodrilera' });
      north.site('sa-croc', x, z, R + 10, () => this.cocodrilera(x, z, pond));
      pos(['cocodrilera', 'cocodrilerasantay'], [x + R + 6, z]);
    }
    // el mirador
    if (S.mirador) {
      const [x, z] = S.mirador;
      this.solidOnce('mir', [x - 2.5, z - 2.5, x + 2.5, z - 2.5, x + 2.5, z + 2.5, x - 2.5, z + 2.5]);
      info('sa-mirador', 'Mirador de la Isla Santay', 'La torre de madera desde donde se ve el manglar, el Guayas y, al fondo, Guayaquil.' + ' (La torre es aproximada; el punto es el de OpenStreetMap.)', x, z, 25, { short: 'Mirador' });
      north.site('sa-mir', x, z, 12, () => this.mirador(x, z));
      w.exclusions.push({ x, z, r: 7 });
      pos(['miradorsantay'], [x + 8, z + 8]);
    }
    // el muelle con la lancha
    if (S.muelle) {
      const [x, z, ox, oz] = S.muelle;
      info('sa-muelle', 'Muelle de la Isla Santay', 'El muelle de la Eco Aldea, donde atracan las lanchas que vienen desde el malecón de Guayaquil.' + ' (El muelle es aproximado; el punto es el de OpenStreetMap.)', x + ox * 20, z + oz * 20, 35, { short: 'Muelle Santay' });
      north.site('sa-muelle', x + ox * 20, z + oz * 20, 30, () => this.muelle(x, z, ox, oz));
      w.exclusions.push({ x: x - ox * 4, z: z - oz * 4, r: 8 });
      pos(['muellesantay'], [x - ox * 10, z - oz * 10]);
    }

    // ---------- los dos puentes peatonales ----------
    for (const B of S.puentes || []) {
      const [ux, uz] = B.u;
      const mx = (B.a[0] + B.b[0]) / 2, mz = (B.a[1] + B.b[1]) / 2;
      if (B.k === 'basculante') {
        info('sa-basculante', 'Puente basculante Guayaquil–Isla Santay', `El puente peatonal y de ciclovía que sale del sur del malecón de Guayaquil hacia la isla: ${B.L} m sobre el Guayas, con un tramo que se levanta para que pasen los barcos. (El sitio del tramo basculante es aproximado.)`, mx, mz, B.L / 2, { short: 'Puente basculante' });
        north.site('sa-bas', B.m[0], B.m[1], 30, () => this.basculante(B));
        pos(['puentebasculante', 'basculante', 'puenteguayaquilsantay'], sp.puentebasculante);
        pos(['puentebasculantemedio'], sp.puentebasculantemedio);
        pos(['puentebasculanteisla'], sp.puentebasculanteisla);
      } else {
        info('sa-puenteduran', 'Puente Durán–Isla Santay', `El puente peatonal y de ciclovía de ${B.L} m que une la isla con el malecón de Durán.`, mx, mz, B.L / 2, { short: 'Puente a Durán' });
        pos(['puenteduransantay', 'puenteduranisla'], sp.puenteduranisla);
        pos(['puentesantaymedio'], sp.puentesantaymedio);
        pos(['puenteduranladoisla'], sp.puenteduranladoisla);
      }
      // la portada en la orilla de la isla (u va de la isla a la ciudad)
      const ax = B.a[0] - ux * 4, az = B.a[1] - uz * 4;
      north.site('sa-port-' + B.k, ax, az, 10, () => this.portada(ax, az, ux, uz, B.k === 'basculante' ? 'GUAYAQUIL' : 'DURÁN'));
      w.exclusions.push({ x: ax, z: az, r: 7 });
    }

    // ---------- los barrios del sur de Durán ----------
    const BD = {
      loshelechos: 'La Ciudadela Los Helechos, junto a la Av. Nicolás Lapentti, a la salida de Durán: casas de una y dos plantas y calles adoquinadas.',
      elbosque: 'La Ciudadela El Bosque, pegada a Los Helechos frente a la vía Durán–Tambo.',
      brisasdesantay: 'Brisas de Santay, entre la vía Durán–Tambo y la orilla frente a la isla, con su laguna y el club El Lago.',
      panorama: 'La Ciudadela Panorama y Panorama Real, sobre la vía Durán–Tambo, entre las bodegas y las fábricas.',
      ladelia: 'La Delia, el barrio de fincas y lotes al sur de la vía Durán–Tambo, con su cancha.',
    };
    for (const B of S.barrios || []) {
      info('sd-' + B.k, B.n, BD[B.k] || B.n + ', en el sur de Durán.', B.c[0], B.c[1], B.r, { short: B.n, big: B.r >= 400 });
      pos([B.k, ...(B.alias || [])], B.at);
      if (B.sign) north.site('sd-s-' + B.k, B.sign[0], B.sign[1], 12, () => this.welcome(B));
    }

    // ---------- el Hospital General Dr. Enrique Ortega Moreira ----------
    const Hs = S.hospital;
    if (Hs) {
      const m = Math.max(18, Hs.m);
      const L = Math.min(120, 1.7 * m), D = Math.min(56, 0.85 * m);
      const f = this.hf = rectFrame(Hs.p, Hs.c, Hs.f, L, D);
      this.solidOnce('hosp', f.rect(-L / 2, L / 2, -D / 2, D / 2));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(L, D) * 0.6 });
      for (const du of [-4, 0, 4]) ambSpot(...f.F(L / 2 - 14 + du, D / 2 + 9), f.a, 'Hospital Ortega Moreira');
      info('sd-hospital', 'Hospital General Dr. Enrique Ortega Moreira', 'El hospital del Ministerio de Salud Pública en el km 2,5 de la vía Durán–Tambo, el más grande de Durán: el bloque de hospitalización, la consulta externa con la marquesina y la emergencia con las ambulancias.' + AP, f.cx, f.cz, 160, { short: 'Hospital Ortega Moreira', big: true });
      north.site('sd-hosp', f.cx, f.cz, Math.max(L, D) * 0.6, () => this.hospital(f));
      pos(['hospitalortegamoreira', 'ortegamoreira', 'hospitalduran', 'hospitalenriqueortegamoreira'], f.F(0, D / 2 + 18));
    }

    // ---------- el Club Deportivo Difare ----------
    const Df = S.difare;
    if (Df) {
      const c = Df.c;
      if (Df.club) {
        const [x, z] = Df.club, fx = Df.gate ? Df.gate[0] - x : Df.f[0], fz = Df.gate ? Df.gate[1] - z : Df.f[1], l = Math.hypot(fx, fz) || 1;
        const L = Math.min(26, Df.club[2] * 1.6), D = Math.min(12, Df.club[2] * 0.8);
        this.df = freeFrame(x, z, fx / l, fz / l, L, D);
        this.solidOnce('dfclub', this.df.rect(-L / 2, L / 2, -D / 2, D / 2));
      }
      info('sd-difare', 'Club Deportivo Difare', 'El club deportivo de Difare, la distribuidora de medicinas, en la vía Durán–Tambo: canchas de fútbol, de tenis y de básquet, las piscinas, el área de juegos y la casa club. (El lugar es aproximado: OpenStreetMap marca este terreno de canchas y piscinas como sede del Liceo San Francisco de Asís y Wikimapia como el club; la casa club y la portada son una recreación.)', c[0], c[1], ringR(Df.p, c), { short: 'Club Difare' });
      north.site('sd-difare', c[0], c[1], ringR(Df.p, c), () => this.difare(Df));
      // frente a la portada, en la vereda
      pos(['clubdifare', 'difareclub', 'clubdeportivodifare'], Df.gate ? [Df.gate[0] + Df.f[0] * 6, Df.gate[1] + Df.f[1] * 6] : c);
    }

    // ---------- la UMO de la Zona 8 ----------
    const U = S.umo;
    if (U) {
      const c = cen(U.p);
      const f = this.uf = frame(U.p, U.f);
      // el muro con el portón al medio del frente
      const gate = f.F(0, f.D / 2);
      this.walls(U.p, [gate], 'umo', 2.8);
      // los pabellones (sólidos)
      this.umoPlan = [
        f.rect(-f.L / 2 + 10, -f.L / 2 + 50, -f.D / 2 + 8, -f.D / 2 + 22),
        f.rect(f.L / 2 - 50, f.L / 2 - 10, -f.D / 2 + 8, -f.D / 2 + 22),
        f.rect(-f.L / 2 + 10, -f.L / 2 + 34, f.D / 2 - 30, f.D / 2 - 14),
        f.rect(f.L / 2 - 30, f.L / 2 - 12, f.D / 2 - 30, f.D / 2 - 16),
      ];
      for (const [i, r] of this.umoPlan.entries()) this.solidOnce('umo' + i, r);
      w.treeClear.push({ x: c[0], z: c[1], r: ringR(U.p, c) });
      info('sd-umo', 'Unidad de Mantenimiento del Orden · Zona 8', 'La UMO de la Policía Nacional para Guayaquil, Durán y Samborondón, en el antiguo Centro de Entrenamiento de Alto Rendimiento de Durán, entre las industrias de la vía Durán–Tambo: el muro, la garita en el portón, los pabellones de los agentes, el patio de formación y los patrulleros. (El lugar es aproximado: el sitio exacto no está en ningún mapa público; va en un terreno libre junto a la E40.)', c[0], c[1], ringR(U.p, c), { short: 'UMO Zona 8', big: true });
      north.site('sd-umo', c[0], c[1], ringR(U.p, c), () => this.umo(f));
      pos(['umo', 'umoz8', 'umozona8', 'unidadmantenimientoorden', 'umoduran'], [U.at[0], U.at[1]]);
    }

    // ---------- el Imperio Night Club ----------
    const Im = S.imperio;
    if (Im) {
      const f = this.imf = frame(Im.p, Im.f);
      this.solidOnce('imp', shrinkTo(Im.p, 0.95));
      info('sd-imperio', 'Imperio Night Club', 'El Imperio, el night club a la orilla de la vía Durán–Tambo: fachada oscura, el letrero de neón con la corona y el parqueadero.', f.cx, f.cz, 40, { short: 'Imperio' });
      north.site('sd-imp', f.cx, f.cz, Math.max(f.L, f.D), () => this.imperio(f, Im));
      pos(['imperio', 'imperionightclub', 'nightclubimperio'], f.F(0, f.D / 2 + 14));
    }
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
    return g;
  }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  // muro (o cerca) sólido por el contorno, con huecos de 9 m en gaps
  walls(p, gaps, key, hgt = 2) {
    const w = this.w, n = p.length / 2, segs = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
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
  // una cerca redonda (sólida)
  ring(x, z, r, key, hgt) {
    const p = [];
    for (let k = 0; k < 16; k++) { const t = (k / 16) * Math.PI * 2; p.push(x + Math.cos(t) * r, z + Math.sin(t) * r); }
    this.walls(p, [], key, hgt);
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
    const tx = -uz, tz = ux, wd = Math.min(9, 3 + B.n.length * 0.38);
    for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * s * (wd / 2 - 0.3), 2, z + tz * s * (wd / 2 - 0.3), 0.16, 4, 0.16), '#4a4f55');
    obx(b, x, 2.4, z, wd, 1.8, 0.12, Math.atan2(tz, tx), '#f2efe6');
    twoSided(g, this.h, B.n.toUpperCase(), wd - 0.3, 1.1, { bg: '#1d5f8a', fg: '#ffffff', sub: 'DURÁN' }, x, 3.3, z, ux, uz, 0.08);
    return this.pack(g, b);
  }

  // ---------- la Eco Aldea: casas en palafitos ----------
  aldea(C, E) {
    const g = new THREE.Group(), b = new Builder(), h = this.h;
    const WOOD = ['#9b7653', '#a8835c', '#8c6a4a', '#b08d68'], ROOF = ['#9aa1a6', '#8f969b', '#a3a9ad'];
    const LBL = { museo: 'CENTRO DE VISITANTES', cocodrilera: 'COCODRILERA', restaurante: 'RESTAURANTE SANTAY', comida: 'PATIO DE COMIDAS', escuela: 'ESCUELA' };
    for (const [i, K] of C.entries()) {
      const ob = orientedBox(K.p), a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
      const L = Math.max(4, ob.L * 0.92), W = Math.max(3.5, ob.Wd * 0.92), [cx, cz] = [ob.cx, ob.cz];
      const H0 = 1.6, H1 = H0 + (K.k === 'casa' ? 2.6 : 3.2);
      // los pilotes
      for (const du of [-0.45, 0, 0.45]) for (const dv of [-0.45, 0.45]) b.addGeometry(PRIM.cyl6, M(cx + ob.ux * L * du + nx * W * dv, H0 / 2, cz + ob.uz * L * du + nz * W * dv, 0.28, H0, 0.28), '#5c4a36');
      // el piso, las paredes de tabla y el pasamanos del portal
      obx(b, cx, H0 - 0.2, cz, L + 1.4, 0.2, W + 1.4, a, '#7d6246');
      obx(b, cx, H0, cz, L, H1 - H0, W, a, WOOD[i % WOOD.length]);
      for (let y = H0 + 0.5; y < H1; y += 0.5) obx(b, cx + nx * (W / 2 + 0.02), y, cz + nz * (W / 2 + 0.02), L, 0.04, 0.04, a, '#6e5238');
      obx(b, cx + nx * (W / 2 + 0.65), H0, cz + nz * (W / 2 + 0.65), L + 1.4, 0.9, 0.08, a, '#5c4a36');
      // el techo de zinc a dos aguas
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(cx + nx * s * W * 0.27, H1 + 0.55, cz + nz * s * W * 0.27, L + 1.2, 0.1, W * 0.62, -a, s * 0.36), ROOF[i % ROOF.length]);
      // la escalera hacia el suelo
      { const sx = cx + nx * (W / 2 + 1.6) + ob.ux * L * 0.3, sz = cz + nz * (W / 2 + 1.6) + ob.uz * L * 0.3; b.addGeometry(PRIM.box, M(sx, H0 / 2, sz, 1.2, 0.12, 2.2, -a, 0.55), '#7d6246'); }
      if (LBL[K.k]) g.add(h.put(h.sign(LBL[K.k], Math.min(L * 0.8, 6.5), 0.7, { bg: '#2f5a3a', fg: '#ffffff' }), cx + nx * (W / 2 + 0.05), H1 - 0.6, cz + nz * (W / 2 + 0.05), nx, nz));
    }
    // la portada de la aldea, con el nombre
    {
      const [x, z] = E, c0 = C.reduce((q, K) => [q[0] + K.c[0] / C.length, q[1] + K.c[1] / C.length], [0, 0]);
      let ox = x - c0[0], oz = z - c0[1];
      const l = Math.hypot(ox, oz);
      if (l < 1) { ox = 0; oz = 1; } else { ox /= l; oz /= l; }
      const tx = -oz, tz = ox, a = Math.atan2(tz, tx);
      for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x + tx * s * 3.4, 2.2, z + tz * s * 3.4, 0.45, 4.4, 0.45), '#8c6a4a');
      obx(b, x, 4.4, z, 7.8, 0.5, 0.6, a, '#7d6246');
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x + ox * s * 0.6, 5.2, z + oz * s * 0.6, 8.4, 0.12, 1.5, -a, s * 0.5), '#c9a86a');
      twoSided(g, h, 'ECO ALDEA ISLA SANTAY', 7, 0.8, { bg: '#2f5a3a', fg: '#ffffff', sub: 'ÁREA NACIONAL DE RECREACIÓN' }, x, 3.6, z, ox, oz, 0.35);
      // un par de pescadores y las redes al sol
      figure(b, x + tx * 6, 0, z + tz * 6, a, 1, '#3d6e8f', '#8a5a3c');
      figure(b, x - tx * 7 + ox * 3, 0, z - tz * 7 + oz * 3, a + 1, 1, '#c96a2a', '#6e4630');
      for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * (9 + s * 2) - ox * 4, 0.9, z + tz * (9 + s * 2) - oz * 4, 0.1, 1.8, 0.1), '#5c4a36');
      obx(b, x + tx * 9 - ox * 4, 0.6, z + tz * 9 - oz * 4, 4, 1.1, 0.04, a, '#4a5a4e');
      palm(b, x - tx * 12, 0, z - tz * 12, 0.9);
      palm(b, x + tx * 14 + ox * 6, 0, z + tz * 14 + oz * 6, 0.8);
    }
    return this.pack(g, b);
  }

  // ---------- la cocodrilera ----------
  cocodrilera(x, z, pond) {
    const g = new THREE.Group(), b = new Builder();
    this.wallMesh(b, 'croc', '#7d6246', '#5c4a36');
    // los cocodrilos: cuerpo, cabeza y cola (en la orilla de la poza de OSM, o en una poza propia)
    let CR;
    if (pond) {
      CR = [0.3, 1.9, 3.4, 4.6, 5.5].map((t, k) => { const rr = pond + 1.6 + (k % 2) * 0.8; return [Math.cos(t) * rr, Math.sin(t) * rr, t + Math.PI / 2 + (k % 2 ? 0.4 : -0.3)]; });
    } else {
      b.addGeometry(PRIM.cyl8, M(x, 0.03, z, 14, 0.06, 14), '#c9b27f');
      b.addGeometry(PRIM.cyl8, M(x + 1.5, 0.07, z - 1, 9, 0.06, 8), '#3f6b6a');
      CR = [[-3.5, 3, 0.4], [3, 3.5, 2.2], [-1, -4.5, 4], [4.5, -0.5, 1.1]];
    }
    for (const [du, dv, a] of CR) {
      const cx = x + du, cz = z + dv, ux = Math.cos(a), uz = Math.sin(a);
      obx(b, cx, 0.1, cz, 1.9, 0.35, 0.55, a, '#4a5a32');
      obx(b, cx + ux * 1.25, 0.1, cz + uz * 1.25, 0.8, 0.25, 0.32, a, '#53653a');
      obx(b, cx - ux * 1.5, 0.1, cz - uz * 1.5, 1.4, 0.2, 0.25, a, '#45552f');
    }
    return this.pack(g, b);
  }

  // ---------- el mirador ----------
  mirador(x, z) {
    const g = new THREE.Group(), b = new Builder(), h = this.h;
    for (const [du, dv] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) b.addGeometry(PRIM.cyl6, M(x + du, 5.5, z + dv, 0.35, 11, 0.35), '#6e5238');
    for (const y of [3.6, 7.2]) obx(b, x, y, z, 4.6, 0.15, 4.6, 0, '#7d6246');
    obx(b, x, 10.8, z, 5.4, 0.2, 5.4, 0, '#7d6246');
    for (const [dx, dz, a] of [[0, 2.7, 0], [0, -2.7, 0], [2.7, 0, Math.PI / 2], [-2.7, 0, Math.PI / 2]]) obx(b, x + dx, 11, z + dz, 5.4, 1, 0.1, a, '#5c4a36');
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x + s * 0.27 * 6, 13.2, z, 6, 0.1, 3.6, Math.PI / 2, s * 0.5), '#c9a86a');
    // la escalera en zigzag por un costado
    for (let k = 0; k < 3; k++) b.addGeometry(PRIM.box, M(x + 3.1, 1.8 + k * 3.6, z + (k % 2 ? -0.6 : 0.6), 1, 0.12, 4.4, 0, (k % 2 ? -1 : 1) * 0.68), '#7d6246');
    g.add(h.put(h.sign('MIRADOR', 3.2, 0.6, { bg: '#2f5a3a', fg: '#ffffff' }), x, 2.6, z + 2.2, 0, 1));
    return this.pack(g, b);
  }

  // ---------- el muelle ----------
  muelle(x, z, ox, oz) {
    const g = new THREE.Group(), b = new Builder(), h = this.h;
    const tx = -oz, tz = ox, a = Math.atan2(oz, ox), L = 40;
    const cx = x + ox * (L / 2 - 2), cz = z + oz * (L / 2 - 2);
    obx(b, cx, 0.6, cz, L, 0.25, 3.2, a, '#8c6a4a');
    for (let s = 0; s <= L; s += 5) for (const e of [-1.5, 1.5]) b.addGeometry(PRIM.cyl6, M(x + ox * (s - 2) + tx * e, -0.4, z + oz * (s - 2) + tz * e, 0.3, 2.2, 0.3), '#5c4a36');
    for (const e of [-1.55, 1.55]) obx(b, cx + tx * e, 0.85, cz + tz * e, L, 0.08, 0.08, a, '#5c4a36');
    // el techito al final y la lancha atracada
    const ex = x + ox * (L - 6), ez = z + oz * (L - 6);
    for (const [du, dv] of [[-2, -1.4], [2, -1.4], [2, 1.4], [-2, 1.4]]) b.addGeometry(PRIM.cyl6, M(ex + ox * du + tx * dv, 2, ez + oz * du + tz * dv, 0.15, 2.8, 0.15), '#6e5238');
    obx(b, ex, 3.3, ez, 5, 0.15, 3.6, a, '#9aa1a6');
    const bx = ex + tx * 4.2, bz = ez + tz * 4.2;
    obx(b, bx, -0.1, bz, 8.5, 0.9, 2.2, a, '#e9e6dc');
    obx(b, bx, 0.75, bz, 8.6, 0.12, 2.3, a, '#2f6fae');
    obx(b, bx - ox * 1, 0.8, bz - oz * 1, 3.2, 1.3, 1.8, a, '#d8d4c8');
    b.addGeometry(PRIM.box, M(bx + ox * 4.3, 0.2, bz + oz * 4.3, 1.4, 0.7, 1.6, -a, 0, 0.5), '#e9e6dc');
    g.add(h.put(h.sign('MUELLE ISLA SANTAY', 4.8, 0.6, { bg: '#1d5f8a', fg: '#ffffff' }), ex - ox * 2.6, 2.8, ez - oz * 2.6, -ox, -oz));
    return this.pack(g, b);
  }

  // ---------- la portada en la orilla de la isla ----------
  portada(x, z, ux, uz, to) {
    const g = new THREE.Group(), b = new Builder(), h = this.h;
    const tx = -uz, tz = ux, a = Math.atan2(tz, tx);
    for (const s of [-1, 1]) obx(b, x + tx * s * 3.2, 0, z + tz * s * 3.2, 0.7, 4.6, 0.7, a, '#8c6a4a');
    obx(b, x, 4.6, z, 7.2, 0.6, 0.8, a, '#7d6246');
    // el lado que mira a la ciudad: bienvenida; el que mira a la isla: hacia dónde va el puente
    g.add(h.put(h.sign('ISLA SANTAY', 6.4, 0.9, { bg: '#2f5a3a', fg: '#ffffff', sub: 'BIENVENIDOS' }), x + ux * 0.45, 4.1, z + uz * 0.45, ux, uz));
    g.add(h.put(h.sign('A ' + to, 6.4, 0.9, { bg: '#1d5f8a', fg: '#ffffff', sub: 'PUENTE PEATONAL' }), x - ux * 0.45, 4.1, z - uz * 0.45, -ux, -uz));
    return this.pack(g, b);
  }

  // ---------- el tramo basculante ----------
  basculante(B) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const [ux, uz] = B.u, [mx, mz] = B.m, tx = -uz, tz = ux, a = Math.atan2(uz, ux);
    const half = 3.2, span = 25;
    // las cuatro torres (dos a cada lado del tramo móvil), con el travesaño arriba
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) {
        const px = mx + ux * s * (span / 2) + tx * e * half, pz = mz + uz * s * (span / 2) + tz * e * half;
        obx(b, px, -1.5, pz, 1.4, 15.5, 1.4, a, '#d9dcdf');
        gl.addGeometry(PRIM.box, M(px, 14.2, pz, 0.5, 0.3, 0.5), '#ff4b3a');
      }
      const bx = mx + ux * s * (span / 2), bz = mz + uz * s * (span / 2);
      obx(b, bx, 12.6, bz, 1.4, 1.2, 2 * half + 1.4, a, '#c9cdd1');
      // la caseta de control junto a la torre del lado de Guayaquil
      if (s > 0) { const cx = bx + tx * (half + 2.6), cz = bz + tz * (half + 2.6); obx(b, cx, -1.5, cz, 3.4, 5.7, 3.4, a, '#e5e3dc'); obx(b, cx, 4.2, cz, 4, 0.3, 4, a, '#2f6fae'); }
    }
    // las juntas del tramo móvil y sus pesos (contrapesos) bajo el tablero
    for (const s of [-1, 1]) obx(b, mx + ux * s * (span / 2 - 1), 0.05, mz + uz * s * (span / 2 - 1), 0.3, 0.04, 2 * half - 0.6, a, '#f2c14e');
    for (const s of [-1, 1]) obx(b, mx + ux * s * (span / 2 + 2), -2.4, mz + uz * s * (span / 2 + 2), 4, 2.4, 2 * half + 2, a, '#8d8a83');
    g.add(h.put(h.sign('PUENTE BASCULANTE', 6, 0.8, { bg: '#1d5f8a', fg: '#ffffff', sub: 'GUAYAQUIL · ISLA SANTAY' }), mx + ux * (span / 2) + 0.75 * ux, 10.8, mz + uz * (span / 2) + 0.75 * uz, ux, uz));
    g.add(h.put(h.sign('PUENTE BASCULANTE', 6, 0.8, { bg: '#1d5f8a', fg: '#ffffff', sub: 'GUAYAQUIL · ISLA SANTAY' }), mx - ux * (span / 2) - 0.75 * ux, 10.8, mz - uz * (span / 2) - 0.75 * uz, -ux, -uz));
    return this.pack(g, b, null, gl);
  }

  // ---------- Hospital General Dr. Enrique Ortega Moreira ----------
  hospital(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const L = f.L, D = f.D, WH = '#f1f1ee', BL = '#2f6fae', GR = '#c9ccce';
    // consulta externa de dos pisos y la torre de hospitalización de cinco
    this.block(bw, f, -L / 2, L / 2, -D / 2, D / 2, 0, 8, WH, '#d7d9db');
    const tu = L * 0.3;
    this.block(bw, f, -tu, tu, -D / 2 + 3, D / 2 - 7, 8, 20.6, WH, '#cfd2d4');
    for (const y of [7.6, 20.2]) { const [x, z] = f.F(0, D / 2 + 0.06 - (y > 8 ? 7 : 0)); obx(b, x, y, z, y > 8 ? 2 * tu : L, 0.6, 0.15, f.a, BL); }
    // las franjas verticales de vidrio de la torre
    for (const du of [-0.6, 0, 0.6]) { const [x, z] = f.F(du * tu, D / 2 - 6.94); obx(b, x, 8.6, z, 2.2, 11.2, 0.12, f.a, '#5f8aa6'); }
    { const [x, z] = f.F(-tu * 0.5, -D * 0.1); obx(b, x, 20.6, z, 10, 3, 7, f.a, GR); }
    for (const du of [6, 10]) { const [x, z] = f.F(tu * 0.4 + du, -D * 0.15); b.addGeometry(PRIM.cyl8, M(x, 22, z, 1.6, 2.8, 1.6), '#4d6f8a'); }
    // el helipuerto pintado en la terraza
    { const [x, z] = f.F(tu * 0.4, -D * 0.05 + 2); b.addGeometry(PRIM.cyl8, M(x, 20.65, z, 9, 0.06, 9), '#7c8186'); obx(b, x, 20.7, z, 1, 0.04, 4.4, f.a, '#f4f4f0'); for (const s of [-1, 1]) { const [hx, hz] = [x + f.tx * s * 1.4, z + f.tz * s * 1.4]; obx(b, hx, 20.7, hz, 0.6, 0.04, 4.4, f.a, '#f4f4f0'); } }
    // la entrada principal: marquesina con columnas y el letrero
    {
      const [x, z] = f.F(0, D / 2 + 4);
      obx(b, x, 4.2, z, 22, 0.5, 8, f.a, '#e3e4e2');
      for (const s of [-1, 1]) for (const dv of [-3.2, 3.2]) { const [px, pz] = f.F(s * 10, D / 2 + 4 + dv); b.addGeometry(PRIM.cyl8, M(px, 2.1, pz, 0.35, 4.2, 0.35), '#bfc3c6'); }
      const [dx, dz] = f.F(0, D / 2 + 0.08);
      obx(gl, dx, 0.1, dz, 8, 3.2, 0.1, f.a, '#cfe6ff');
      g.add(h.put(h.sign('HOSPITAL GENERAL DR. ENRIQUE ORTEGA MOREIRA', Math.min(30, 2 * tu - 2), 1.4, { bg: BL, fg: '#ffffff', sub: 'MINISTERIO DE SALUD PÚBLICA' }), ...P3(f.F(0, D / 2 - 6.9), 16.2), f.nx, f.nz));
      g.add(h.put(h.sign('CONSULTA EXTERNA', 7, 0.8, { bg: '#ffffff', fg: BL }), ...P3(f.F(0, D / 2 + 8.05), 4.9), f.nx, f.nz));
    }
    // la emergencia a un lado, con su marquesina y las ambulancias
    {
      const u = L / 2 - 14;
      const [x, z] = f.F(u, D / 2 + 5);
      obx(b, x, 4, z, 14, 0.45, 10, f.a, '#e8e8e5');
      for (const du of [-6.5, 6.5]) for (const dv of [-4.5, 4.5]) { const [px, pz] = f.F(u + du, D / 2 + 5 + dv); b.addGeometry(PRIM.cyl6, M(px, 2, pz, 0.3, 4, 0.3), '#bfc3c6'); }
      const [sx, sz] = f.F(u, D / 2 + 9.9);
      g.add(h.put(h.sign('EMERGENCIA', 7, 1, { bg: '#c8102e', fg: '#ffffff' }), sx, 4.9, sz, f.nx, f.nz));
      gl.addGeometry(PRIM.box, M(sx, 5.6, sz, 7, 0.12, 0.12, -f.a), '#ff4040');
    }
    for (let u = -L / 2 + 6; u < L / 2 - 26; u += 3) { const [x, z] = f.F(u, D / 2 + 16); obx(b, x, 0.02, z, 0.12, 0.03, 5, f.a, '#f4f4f0'); }
    for (let u = -L / 2 + 8; u < L / 2; u += 24) { const [x, z] = f.F(u, D / 2 + 12); lamp(b, gl, x, 0, z, 6); }
    { const [x, z] = f.F(-16, D / 2 + 10); flag(b, x, 0, z, 9, f.nx, f.nz); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * 20, D / 2 + 3); palm(b, x, 0, z, 0.9); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- el Club Deportivo Difare ----------
  difare(Df) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const GRN = '#1f7a4a', BLU = '#1d4f8f';
    // la portada en la calle
    if (Df.gate) {
      const [x, z] = Df.gate, [fx, fz] = Df.f, tx = -fz, tz = fx, a = Math.atan2(tz, tx);
      for (const s of [-1, 1]) obx(b, x + tx * s * 4.6, 0, z + tz * s * 4.6, 1.2, 4.8, 1.2, a, '#f1f1ee');
      obx(b, x, 4.8, z, 10.4, 1.1, 1.3, a, GRN);
      twoSided(g, h, 'CLUB DEPORTIVO DIFARE', 9.6, 0.85, { bg: GRN, fg: '#ffffff' }, x, 5.35, z, fx, fz, 0.7);
      for (const s of [-1, 1]) palm(b, x + tx * s * 8, 0, z + tz * s * 8, 0.85);
    }
    // la casa club: dos pisos, terraza techada mirando a las canchas y el nombre
    const f = this.df;
    if (f) {
      const L = f.L, D = f.D;
      this.block(bw, f, -L / 2, L / 2, -D / 2, D / 2, 0, 3.6, '#f4f2ec', '#c9c6be');
      this.block(bw, f, -L / 2 + 3, L / 2 - 3, -D / 2, D / 2 - 3, 3.6, 7, '#f4f2ec', '#bdbab2');
      { const [x, z] = f.F(0, -D / 2 - 2.5); obx(b, x, 3.4, z, L - 2, 0.25, 5, f.a, '#e3e1da'); for (const s of [-1, 1]) for (let u = -L / 2 + 2; u <= L / 2 - 2; u += (L - 4) / 3) { const [px, pz] = f.F(u, -D / 2 - 4.7); b.addGeometry(PRIM.cyl6, M(px, 1.7, pz, 0.22, 3.4, 0.22), '#c9c6be'); } }
      { const [x, z] = f.F(0, D / 2 + 0.06); obx(b, x, 2.6, z, L * 0.7, 0.5, 0.12, f.a, BLU); }
      g.add(h.put(h.sign('CASA CLUB', 5, 0.8, { bg: '#ffffff', fg: GRN }), ...P3(f.F(0, D / 2 + 0.1), 5.2), f.nx, f.nz));
      for (let u = -L / 2; u <= L / 2; u += L / 2) { const [x, z] = f.F(u, D / 2 + 6); lamp(b, gl, x, 0, z, 5); }
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- la UMO de la Zona 8 ----------
  umo(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const SAND = '#e3dcc8', BLUE = '#14315c';
    this.wallMesh(b, 'umo', SAND, '#7d7a6e');
    // concertina (alambre) sobre el muro
    const W = this._walls.umo;
    for (const [x0, z0, x1, z1] of W.segs) obx(b, (x0 + x1) / 2, W.hgt + 0.35, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 0.18, 0.18, Math.atan2(z1 - z0, x1 - x0), '#55595c');
    // el portón: pilares, viga con el nombre, la pluma y la garita
    const [gx, gz] = f.F(0, f.D / 2), a = f.a;
    for (const s of [-1, 1]) { const [x, z] = f.F(s * 5.2, f.D / 2); obx(b, x, 0, z, 1.4, 4.4, 1.4, a, '#d4ccb4'); }
    { obx(b, gx, 4.4, gz, 12, 1.1, 1.4, a, BLUE); }
    twoSided(g, h, 'UNIDAD DE MANTENIMIENTO DEL ORDEN', 11, 0.7, { bg: BLUE, fg: '#ffffff', sub: 'ZONA 8 · POLICÍA NACIONAL' }, gx, 4.95, gz, f.nx, f.nz, 0.75);
    { const [x, z] = f.F(-2, f.D / 2 - 1.5); obx(b, x, 1, z, 4.4, 0.18, 0.18, a, '#f2f2f2'); obx(b, x + f.tx * 1.4, 1, z + f.tz * 1.4, 0.6, 0.18, 0.2, a, '#c8102e'); }
    { const [x, z] = f.F(8.5, f.D / 2 - 3); obx(bw, x, 0, z, 3.2, 2.8, 3.2, a, SAND); obx(b, x, 2.8, z, 3.8, 0.3, 3.8, a, BLUE); }
    g.add(h.put(h.sign('ZONA POLICIAL · PROHIBIDO EL PASO', 6, 0.6, { bg: '#c8102e', fg: '#ffffff' }), ...P3(f.F(-9.5, f.D / 2 + 0.2), 2.2), f.nx, f.nz));
    // los pabellones de los agentes, la armería y el comedor
    const COLS = ['#ece6d6', '#ece6d6', '#d8e0e6', '#e6ddd0'];
    for (const [i, r] of this.umoPlan.entries()) {
      const H = i < 2 ? 7.2 : 4;
      addPrism(bw, this.h.ccw(r), 0, H, COLS[i], '#8a8e90', { windows: true });
      const [cx, cz] = cen(r);
      obx(b, cx, H - 0.6, cz, 2, 0.4, 2, a, BLUE);
    }
    g.add(h.put(h.sign('ARMERÍA', 3.4, 0.6, { bg: BLUE, fg: '#ffffff' }), ...P3(f.F(f.L / 2 - 21, f.D / 2 - 15.9), 3.2), f.nx, f.nz));
    // el patio de formación con las líneas, el asta y la bandera
    {
      const [x, z] = f.F(0, 2);
      obx(b, x, 0, z, 46, 0.05, 30, a, '#9a9a94');
      for (let u = -18; u <= 18; u += 6) { const [lx, lz] = f.F(u, 2); obx(b, lx, 0.06, lz, 0.15, 0.02, 24, a, '#f4f4f0'); }
      { const [qx, qz] = f.F(0, -12); flag(b, qx, 0, qz, 11, f.nx, f.nz); }
      // pelotones en formación, de cara a la bandera: la primera fila con el escudo en el piso (umo3d.js)
      const mira = Math.atan2(-f.nz, -f.nx);
      for (let r = 0; r < 2; r++) for (let k = -3; k <= 3; k++) { const [px, pz] = f.F(k * 2.4, 6 + r * 2.4); g.add(new Umo3D(px, 0.05, pz, mira, { pose: r ? 'firme' : 'descanso' })); }
      // los que cuidan el portón, uno a cada lado y otro junto a la garita
      for (const [u, v, pose] of [[-6.7, 1.3, 'guardia'], [6.7, 1.3, 'guardia'], [5.6, -3.2, 'firme']]) { const [px, pz] = f.F(u, f.D / 2 + v); g.add(new Umo3D(px, 0, pz, Math.atan2(f.nz, f.nx), { pose })); }
    }
    // los patrulleros parqueados: camionetas blancas y verdes con la barra de luces
    for (let k = 0; k < 6; k++) {
      const [x, z] = f.F(-f.L / 2 + 14 + k * 4.2, f.D / 2 - 8);
      obx(b, x, 0.35, z, 2, 1.1, 5, a, k % 2 ? '#f4f4f1' : '#1f5a3a');
      obx(b, x, 1.45, z - 0, 1.9, 0.6, 2.2, a, '#2a3640');
      obx(gl, x, 2.05, z, 1.4, 0.12, 0.3, a, k % 2 ? '#3a6cff' : '#ff3a3a');
    }
    for (let u = -f.L / 2 + 10; u <= f.L / 2 - 10; u += 30) { const [x, z] = f.F(u, -f.D / 2 + 30); lamp(b, gl, x, 0, z, 8); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- el Imperio Night Club ----------
  imperio(f, Im) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const p = this.h.ccw(shrinkTo(Im.p, 0.95));
    addPrism(bw, p, 0, 7.5, '#231a2e', '#2a2a2e', { windows: false });
    // el borde del techo con neón morado (se ve desde lejos y desde arriba)
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, x0 = p[i], z0 = p[i + 1], x1 = p[j], z1 = p[j + 1];
      obx(gl, (x0 + x1) / 2, 7.5, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 0.22, 0.35, Math.atan2(z1 - z0, x1 - x0), '#b04dff');
    }
    // la fachada: franja de neón, la puerta con la marquesina y la corona
    const front = f.D * 0.95 / 2 + 0.08;
    { const [x, z] = f.F(0, front); obx(gl, x, 6.6, z, f.L * 0.92, 0.18, 0.12, f.a, '#ff3fbf'); obx(gl, x, 0.25, z, f.L * 0.92, 0.12, 0.12, f.a, '#8a4dff'); }
    { const [x, z] = f.F(0, front + 2); obx(b, x, 3.2, z, 7, 0.3, 4, f.a, '#120c18'); for (const s of [-1, 1]) { const [px, pz] = f.F(s * 3.2, front + 3.8); b.addGeometry(PRIM.cyl6, M(px, 1.6, pz, 0.2, 3.2, 0.2), '#c9a23a'); } }
    { const [x, z] = f.F(0, front + 0.02); obx(b, x, 0, z, 2.6, 3, 0.1, f.a, '#3a0d2a'); }
    g.add(h.put(h.sign('IMPERIO', Math.min(10, f.L * 0.6), 1.8, { bg: '#120c18', fg: '#ff4fd8', sub: 'NIGHT CLUB' }), ...P3(f.F(0, front + 0.05), 4.9), f.nx, f.nz));
    // la corona dorada encima del letrero
    { const [x, z] = f.F(0, front + 0.15); obx(gl, x, 6.8, z, 2.6, 0.35, 0.12, f.a, '#ffd34a'); for (const du of [-1.1, 0, 1.1]) { const [cx, cz] = f.F(du, front + 0.15); obx(gl, cx, 7.15, cz, 0.35, du ? 0.6 : 0.85, 0.12, f.a, '#ffd34a'); } }
    // el parqueadero con sus líneas y los postes de luz
    for (let u = -f.L / 2; u <= f.L / 2; u += 3) { const [x, z] = f.F(u, front + 9); obx(b, x, 0.02, z, 0.12, 0.03, 4.6, f.a, '#d8d8d2'); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (f.L / 2 - 1), front + 5); lamp(b, gl, x, 0, z, 5); }
    return this.pack(g, b, bw, gl);
  }
}
