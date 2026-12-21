// El norte de Durán (arte original, formas simplificadas, letreros con el nombre y sin logotipos): el Club El Pedregal,
// el parque acuático junto al río Babahoyo, con su piscina de olas, los toboganes, la piscina de los niños, los
// vestidores y el parqueadero con carros que se pueden manejar; el Cerro Peñón del Río con la cantera del Municipio en
// la cara oeste (bancos de roca, volquetas que se manejan, la excavadora y la trituradora en el patio de carga); los
// juegos de los parques de Primavera 1 y Abel Gilbert 1; y los letreros de bienvenida de los barrios, del Divino Niño al
// Peñón del Río. Las calles y las casas las pone el relleno (pipeline/build-chunks.mjs) y el cerro build-terrain.mjs.
// Los contornos vienen de pipeline/duranorte.mjs (data/places.json → duranorte). Como en north.js, cada lugar se arma al
// acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { parkStall, parkSlot } from './parked.js';
import { obx, frame, palm, tree, lamp, bench, flag, twoSided } from './oeste.js';

const inFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const LOUD = ['#e8505b', '#2a9d8f', '#f4a261', '#7b5ea7', '#3a86ff', '#e9c46a', '#ef476f', '#06d6a0'];
const BLUE = '#1d5f8a';

export class DuranNorte {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.duranorte) || {};
    this.S = S; this.w = w;
    if (!S.barrios) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto. Con look, se aparece fuera de la calle y mirando
    // hacia el lugar (el carro queda en la calle más cercana, main.js); sk: la clave de S.stand
    const pos = (keys, p, look, sk = keys[0]) => {
      for (const k of keys) {
        if (!p || !p.every(Number.isFinite) || lm.pos[k]) continue;
        lm.pos[k] = [p[0] - 25, p[1] - 25];
        const st = (S.stand && S.stand[sk]) || p;
        if (look && look.every(Number.isFinite)) (lm.exact = lm.exact || {})[k] = { x: st[0], z: st[1], face: { x: look[0], z: look[1] } };
      }
    };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};
    const site = (key, x, z, r, make) => north.site(key, x, z, r, (s) => { const g = make(s); g.position.y = heightAt(x, z); return g; });

    // ---------- el Club El Pedregal ----------
    const Pe = S.pedregal;
    if (Pe) {
      const gate = Pe.gate;
      const f = frame(Pe.p, Pe.f || [1, 0]); // el largo va norte-sur; v hacia la calle, al este
      this.pf = f;
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      const gp = gate ? this.nearestOn(Pe.p, gate[0], gate[1]) : f.F(0, f.D / 2);
      this.peGate = gp;
      this.walls(Pe.p, [gp], 'pedregal', 2.4);
      // la casa de los vestidores y la torre de los toboganes no se atraviesan
      this.solidOnce('pe-vest', h.ccw(f.rect(this.peU(0.18), this.peU(0.18) + 16, -f.D / 2 + 4, -f.D / 2 + 14)));
      info('dn-pedregal', 'Club El Pedregal', 'El Club El Pedregal, el parque acuático del norte de Durán, a la orilla del río Babahoyo entre la calle Samuel Cisneros y el río: la piscina de olas, la torre de toboganes con la piscina de llegada, la piscina de los niños, los vestidores, el bar, las sombrillas y el parqueadero. (OpenStreetMap no tiene el club: va en el punto que da Wikimapia, y el lote, las piscinas y los toboganes son aproximados.)', f.cx, f.cz, 120, { short: 'Club El Pedregal', big: true });
      site('dn-pedregal', f.cx, f.cz, 140, (s) => this.pedregal(Pe, f, s));
      pos(['clubelpedregal', 'clubpedregal', 'pedregalduran', 'elpedregalduran', 'piscinadeolasduran', 'parqueacuaticoduran'], sp.clubelpedregal, Pe.c);
    }

    // ---------- el Cerro Peñón del Río y su cantera ----------
    const Q = S.cantera;
    if (Q) {
      w.treeClear.push({ x: Q.c[0], z: Q.c[1], r: ringR(Q.p, Q.c) * 0.9 });
      w.treeClear.push({ x: Q.patio[0], z: Q.patio[1], r: 26 });
      info('dn-cerropenon', 'Cerro Peñón del Río', 'El cerro del Peñón del Río, al norte de Durán, a la orilla del Babahoyo frente a la Isla Mocolí: unos 57 m de bosque seco, del Municipio. Por las calles de tierra se sube a la cima, desde donde se ven el río, Samborondón y Guayaquil. Arqueólogos de la ESPOL encontraron aquí restos del período Formativo. (La altura sale del modelo de elevación; el bosque es aproximado.)', Q.cima[0], Q.cima[1], 260, { short: 'Cerro Peñón del Río', big: true });
      info('dn-cantera', 'Cantera del Peñón del Río', 'La cantera municipal del Cerro Peñón del Río: se arranca la roca con voladuras y las volquetas la sacan por la calle de la orilla hacia las obras de Durán. Los bancos escalonados, la excavadora, la trituradora y las volquetas (que se toman con E y se manejan). (La prensa no dice de qué lado del cerro está el frente: va en la cara oeste, la más empinada; los bancos y las máquinas son aproximados.)', Q.c[0], Q.c[1], 140, { short: 'Cantera del Peñón' });
      north.site('dn-cantera', Q.c[0], Q.c[1], 260, () => this.cantera(Q));
      pos(['canteradelpenon', 'canterapenon', 'canteraduran', 'canteradelpenondelrio'], sp.canteradelpenon, Q.c);
      pos(['cerropenon', 'cerropenondelrio', 'cerrodelpenon', 'cerroduran'], sp.cerropenon, Q.cima);
    }

    // ---------- los lugares con nombre ----------
    const LD = {
      divinonino: ['Santuario del Divino Niño (Concatedral de Durán)', 'El santuario del Divino Niño, concatedral de la Diócesis de Durán, en la ciudadela Pedro Menéndez Gilbert: miles de devotos llegan en romería, sobre todo en enero. Junto a él están el Parque Divino Niño y la estación 5 de los Bomberos. (El edificio sigue el contorno de OpenStreetMap.)', ['santuariodivinonino', 'divinonino', 'concatedraldivinonino', 'concatedralduran', 'iglesiadivinonino'], 'Divino Niño'],
      parquedivinonino: ['Parque Divino Niño', 'El parque frente al santuario del Divino Niño, con sus bancas y árboles, donde se juntan los romeros.', ['parquedivinonino'], 'Parque Divino Niño'],
      secap: ['SECAP Durán', 'El centro de capacitación del SECAP en Durán, junto al complejo deportivo Max Cortez.', ['secap', 'secapduran'], 'SECAP'],
      maxcortez: ['Complejo Deportivo Max Cortez', 'El complejo deportivo Max Cortez del norte de Durán, junto al SECAP: canchas de fútbol y de uso múltiple.', ['maxcortez', 'complejomaxcortez', 'complejodeportivomaxcortez'], 'Max Cortez'],
      cementerio: ['Cementerio General de Durán', 'El Cementerio General de Durán, con sus bloques de nichos y mausoleos. (Los nichos los pone el relleno del cementerio; el muro sigue OpenStreetMap.)', ['cementerioduran', 'cementeriogeneralduran', 'cementeriodeduran'], 'Cementerio de Durán'],
      sangabriel: ['Urbanización San Gabriel', 'La urbanización San Gabriel, al este del norte de Durán: casas de uno y dos pisos en calles cerradas.', ['urbsangabriel'], 'San Gabriel'],
      hectorcobos: ['Ciudadela Héctor Cobos', 'La ciudadela Héctor Cobos, entre la Av. Nicolás Lapentti y el Babahoyo: cuadras de casas de bloque de uno y dos pisos, tiendas de barrio y canchas.', ['cdlahectorcobos'], 'Héctor Cobos'],
      jardines: ['Camposanto Jardines de Durán', 'El camposanto Jardines de Durán, un cementerio parque con césped y lápidas en el suelo.', ['jardinesdeduran', 'camposantojardinesdeduran'], 'Jardines de Durán'],
    };
    for (const [k, L] of Object.entries(S.lugares || {})) {
      const d = LD[k];
      if (!d) continue;
      const r = L.p ? Math.min(ringR(L.p, L.c), 300) : 60;
      info('dn-' + k, d[0], d[1], L.c[0], L.c[1], r, { short: d[3] });
      pos(d[2], sp[k], L.c, k);
    }

    // ---------- los juegos de los parques de Primavera 1 y Abel Gilbert 1 ----------
    for (const J of S.juegos || []) {
      info('dn-j-' + J.k, J.n, J.n + ' en el norte de Durán: columpios, resbaladera, sube y baja, el carrusel y las bancas bajo los árboles. (Los juegos son aproximados; el parque sigue OpenStreetMap.)', J.c[0], J.c[1], Math.max(25, Math.min(80, Math.max(J.w, J.h) / 2)), { short: J.n });
      site('dn-j-' + J.k, J.c[0], J.c[1], 90, () => this.juegos(J));
      pos([J.k], sp[J.k], J.c);
    }

    // ---------- los barrios: nombre, ?en= y el letrero de bienvenida ----------
    const BD = {
      primavera1: 'La ciudadela Primavera 1, al norte del centro de Durán: casas de uno y dos pisos, el Parque La Primavera y las zonas de juegos de cada manzana.',
      abelgilbert1: 'La ciudadela Abel Gilbert Pontón 1, junto a Primavera 1: casas de bloque de dos pisos, tres zonas de juegos y sus parques.',
      pedromenendezgilbert: 'La ciudadela Pedro Menéndez Gilbert, donde está el santuario del Divino Niño, la concatedral de Durán.',
      launion: 'La ciudadela La Unión, al este del Divino Niño: casas de barrio y comercio en las esquinas.',
      hectorcobos: 'La ciudadela Héctor Cobos, entre la Av. Nicolás Lapentti y el Babahoyo: casas de bloque, tiendas de barrio y canchas.',
      arbolitos: 'Los Arbolitos, en el norte de Durán, con la iglesia del Arbolito y la de Nuestra Señora del Perpetuo Socorro.',
      sangabriel: 'San Gabriel, al este del norte de Durán, con la urbanización San Gabriel y la iglesia de San Gabriel Arcángel.',
      penondelrio: 'El Peñón del Río, la punta norte de Durán a orillas del Babahoyo: el cerro con la cantera del Municipio, las calles de tierra y la vista a la Isla Mocolí. Se llega por la calle Samuel Cisneros. (Los límites del sector son aproximados.)',
    };
    for (const B of S.barrios) {
      info('dn-barrio-' + B.k, B.n, BD[B.k] || B.n + ', en el norte de Durán.', B.c[0], B.c[1], B.r, { short: B.n, big: B.r >= 600 });
      pos([B.k, ...(B.alias || [])], B.at);
      if (B.sign) north.site('dn-s-' + B.k, B.sign[0], B.sign[1], 12, () => { const g = this.welcome(B); g.position.y = heightAt(B.sign[0], B.sign[1]); return g; });
    }
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(ring);
  }
  pack(g, b, bw, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  p3(p, y) { return [p[0], y, p[1]]; }
  // la u (a lo largo del lote) a una fracción t del largo, de -L/2 a L/2
  peU(t) { return -this.pf.L / 2 + this.pf.L * t; }
  nearestOn(p, x, z) {
    let best = [x, z], bd = Infinity;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(qx - x, qz - z);
      if (d < bd) { bd = d; best = [qx, qz]; }
    }
    return best;
  }
  // muro sólido por el contorno, con un hueco de 9 m en la entrada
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
  wallMesh(b, key, col, cap, y0 = 0) {
    const W = this._walls && this._walls[key];
    if (!W) return;
    for (const [x0, z0, x1, z1] of W.segs) {
      const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
      obx(b, (x0 + x1) / 2, y0, (z0 + z1) / 2, L + 0.2, W.hgt, 0.25, a, col);
      if (cap) obx(b, (x0 + x1) / 2, y0 + W.hgt, (z0 + z1) / 2, L + 0.3, 0.15, 0.4, a, cap);
    }
  }
  // un portal de dos pilares con su letrero, mirando hacia (ox, oz)
  portal(g, b, x, z, ox, oz, text, sub, { w = 9, hgt = 5, col = '#e9e6dc', bg = BLUE } = {}) {
    const tx = -oz, tz = ox, a = Math.atan2(tz, tx);
    for (const s of [-1, 1]) obx(b, x + tx * s * (w / 2), 0, z + tz * s * (w / 2), 1.2, hgt, 1.2, a, col);
    obx(b, x, hgt, z, w + 1.4, 1.2, 1.2, a, col);
    twoSided(g, this.h, text, w, 0.95, { bg, fg: '#ffffff', sub }, x, hgt + 0.6, z, ox, oz, 0.65);
  }

  // ---------- letrero de bienvenida del barrio ----------
  welcome(B) {
    const g = new THREE.Group(), b = new Builder();
    const [x, z, ux, uz] = B.sign;
    const tx = -uz, tz = ux, wd = Math.min(9, 3 + B.n.length * 0.38);
    for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * s * (wd / 2 - 0.3), 2, z + tz * s * (wd / 2 - 0.3), 0.16, 4, 0.16), '#4a4f55');
    obx(b, x, 2.4, z, wd, 1.8, 0.12, Math.atan2(tz, tx), '#f2efe6');
    twoSided(g, this.h, B.n.toUpperCase(), wd - 0.3, 1.1, { bg: BLUE, fg: '#ffffff', sub: 'DURÁN' }, x, 3.3, z, ux, uz, 0.08);
    return this.pack(g, b);
  }

  // ---------- el Club El Pedregal: el lote va a lo largo (u), el río atrás (v negativo) y la calle al frente ----------
  pedregal(Pe, f, s) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const L = f.L, D = f.D, U = (t) => this.peU(t), ba = f.a + Math.PI / 2; // ba: el ángulo de lo que va hacia la calle
    this.wallMesh(b, 'pedregal', '#e8e2d2', '#1d5f8a');
    // el piso: césped, y las terrazas claras alrededor de las piscinas
    addPrism(b, h.ccw(Pe.p), 0, 0.08, '#7fae5a', '#7fae5a', { shade: false });
    const deck = (u0, u1, v0, v1) => { const [x, z] = f.F((u0 + u1) / 2, (v0 + v1) / 2); obx(b, x, 0.08, z, u1 - u0, 0.06, v1 - v0, f.a, '#e3ddcf'); };

    // la piscina de olas: la máquina junto al río (v0) y la playa hacia la calle (v1); ocupa del 30 % al 62 % del largo
    const u0 = U(0.30), u1 = U(0.62), PL = u1 - u0, uc = (u0 + u1) / 2;
    const v0 = -D / 2 + 9, v1 = Math.min(v0 + 30, D / 2 - 14), PD = v1 - v0;
    deck(u0 - 5, u1 + 5, v0 - 7, v1 + 9);
    { const [x, z] = f.F(uc, (v0 + v1) / 2); obx(b, x, 0.1, z, PL + 1.6, 0.2, PD + 1.6, f.a, '#eef1f2'); }
    const deep = '#1f8fc9', shallow = '#5ec3e6';
    for (let k = 0; k < 6; k++) {
      const va = v0 + (PD * k) / 6, vb = v0 + (PD * (k + 1)) / 6, c = new THREE.Color(deep).lerp(new THREE.Color(shallow), k / 5);
      const [x, z] = f.F(uc, (va + vb) / 2); obx(b, x, 0.12, z, PL, 0.24, vb - va + 0.02, f.a, '#' + c.getHexString());
    }
    { const [x, z] = f.F(uc, v1 + 2.2); obx(b, x, 0.1, z, PL + 1.6, 0.2, 4.4, f.a, '#e7d7ab'); }
    // la casa de máquinas con sus rejillas
    { const [x, z] = f.F(uc, v0 - 3.2); obx(bw, x, 0.1, z, PL * 0.6, 4.2, 5, f.a, '#e6eaec'); obx(b, x, 4.3, z, PL * 0.6 + 0.4, 0.3, 5.4, f.a, BLUE);
      for (let u = -PL * 0.25; u <= PL * 0.25 + 0.1; u += PL / 8) { const [gx, gz] = f.F(uc + u, v0 - 0.6); obx(b, gx, 0.35, gz, 2.4, 0.9, 0.1, f.a, '#4b5359'); }
      g.add(h.put(h.sign('CLUB EL PEDREGAL', 9, 1.1, { bg: BLUE, fg: '#ffffff', sub: 'PISCINA DE OLAS' }), ...this.p3(f.F(uc, v0 - 0.6), 3.0), f.nx, f.nz)); }
    // las olas: franjas blancas que salen de la máquina y mueren en la playa
    const waves = [];
    for (let k = 0; k < 4; k++) {
      const wb = new Builder();
      wb.addGeometry(PRIM.box, M(0, 0, 0, PL - 0.4, 0.16, 0.9), '#f4fbfe');
      wb.addGeometry(PRIM.box, M(0, -0.05, -1.1, PL - 0.4, 0.12, 1.4), '#8fd3ee');
      const m = this.mesh(wb);
      m.userData.moves = true;
      m.rotation.y = -f.a;
      g.add(m);
      waves.push(m);
    }
    const place = (t) => {
      for (const [k, m] of waves.entries()) {
        const q = ((t * 0.09 + k / waves.length) % 1);
        const [x, z] = f.F(uc, v0 + 1 + q * (PD - 1.5));
        m.position.set(x, 0.34 + Math.sin(q * Math.PI) * 0.35 * (1 - q * 0.6), z);
        m.scale.set(1, 1 - q * 0.6, 1);
        m.updateMatrix();
      }
    };
    place(0);
    s.anim = (dt, t) => place(t);
    // sombrillas en la playa y la torre del salvavidas
    for (let u = u0 + 4; u < u1 - 2; u += 7) {
      const [x, z] = f.F(u, v1 + 6.5);
      b.addGeometry(PRIM.cyl6, M(x, 1.25, z, 0.08, 2.5, 0.08), '#6b6f73');
      b.addGeometry(PRIM.cone8, M(x, 2.6, z, 3, 0.7, 3), LOUD[Math.abs(Math.round(u)) % LOUD.length]);
    }
    { const [x, z] = f.F(u1 + 2.5, v1 - 3); for (const [du, dv] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const px = x + f.tx * du + f.nx * dv, pz = z + f.tz * du + f.nz * dv; b.addGeometry(PRIM.cyl6, M(px, 1.2, pz, 0.1, 2.4, 0.1), '#ffffff'); }
      obx(b, x, 2.4, z, 1.6, 0.15, 1.6, f.a, '#ffffff'); obx(b, x, 2.55, z, 0.9, 0.9, 0.12, f.a, '#e63946'); }

    // la torre de los toboganes y la piscina de llegada: del 6 % al 26 % del largo
    const tu = U(0.08), tv = -D / 2 + 9, TH = 12;
    deck(U(0.04), U(0.27), -D / 2 + 3, D / 2 - 8);
    { const [x, z] = f.F(tu, tv);
      for (const [du, dv] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) { const px = x + f.tx * du + f.nx * dv, pz = z + f.tz * du + f.nz * dv; b.addGeometry(PRIM.box, M(px, TH / 2, pz, 0.35, TH, 0.35, -f.a), '#d7dadc'); }
      for (let y = 3; y <= TH; y += 3) obx(b, x, y, z, 4.6, 0.25, 4.6, f.a, '#c9cdd0');
      obx(b, x, TH + 0.2, z, 5.2, 0.2, 5.2, f.a, '#e63946');
      b.addGeometry(PRIM.cone4, M(x, TH + 3.4, z, 7, 3, 7, -f.a + Math.PI / 4), '#f2b632');
      // la escalera, en zigzag por el costado
      for (let k = 0; k < 4; k++) { const [sx, sz] = f.F(tu + (k % 2 ? 3.2 : -3.2), tv + 2.6); b.addGeometry(PRIM.box, M(sx, 1.5 + k * 3, sz, 0.9, 0.12, 4.4, -f.a, 0, 0.6), '#9aa3a8'); } }
    // la piscina de llegada
    const pu = U(0.19), pv = 2;
    { const [x, z] = f.F(pu, pv); obx(b, x, 0.1, z, 20, 0.22, 14, f.a, '#eef1f2'); obx(b, x, 0.12, z, 18.6, 0.24, 12.6, f.a, '#3fb0dc'); }
    // tres toboganes de tubo, de la torre a la piscina de llegada, cada uno con su curva
    const SL = [['#e63946', -3, 0.5], ['#f2b632', 0, -0.4], ['#2f8ad8', 3, 0.9]];
    for (const [col, du, bend] of SL) {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, u = tu + 2 + (pu - 6 + du - tu - 2) * t + Math.sin(t * Math.PI) * bend * 10, v = tv + 2 + (pv - tv - 2) * t;
        pts.push([...f.F(u, v), TH - (TH - 0.6) * (t < 0.15 ? t * 0.6 : 0.09 + (t - 0.15) * 1.07)]);
      }
      for (let k = 0; k < pts.length - 1; k++) {
        const [x1, z1, y1] = pts[k], [x2, z2, y2] = pts[k + 1], dl = Math.hypot(x2 - x1, z2 - z1), L3 = Math.hypot(dl, y2 - y1);
        b.addGeometry(PRIM.box, M((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, L3 + 0.2, 1.1, 1.3, -Math.atan2(z2 - z1, x2 - x1), 0, Math.atan2(y2 - y1, dl)), col);
        if (k % 3 === 1) b.addGeometry(PRIM.cyl6, M(x1, y1 / 2, z1, 0.18, y1, 0.18), '#b8bcbf');
      }
    }
    // la piscina de los niños con su hongo de agua y un tobogancito
    { const [x, z] = f.F(U(0.11), D / 2 - 18); obx(b, x, 0.1, z, 14, 0.22, 9, f.a, '#eef1f2'); obx(b, x, 0.12, z, 12.6, 0.24, 7.6, f.a, '#7fd6f2');
      b.addGeometry(PRIM.cyl8, M(x, 1.2, z, 0.3, 2.2, 0.3), '#f2b632'); b.addGeometry(PRIM.cone8, M(x, 2.6, z, 3.2, 0.9, 3.2), '#ef476f');
      gl.addGeometry(PRIM.cyl16, M(x, 1.4, z, 2.6, 2.2, 2.6), '#d9f3ff');
      const [sx, sz] = f.F(U(0.11) + 5.2, D / 2 - 18); obx(b, sx, 0.1, sz, 1.4, 2.4, 1.4, f.a, '#f4a261');
      const [rx, rz] = f.F(U(0.11) + 3.4, D / 2 - 18); b.addGeometry(PRIM.box, M(rx, 1.4, rz, 3.6, 0.2, 1, -f.a, 0, 0.55), '#ffd23f'); }

    // los vestidores y el bar, entre las piscinas y el parqueadero
    const vu = U(0.18) + 8;
    { const [x, z] = f.F(vu, -D / 2 + 9); obx(bw, x, 0.1, z, 16, 3.4, 10, f.a, '#f2efe6'); obx(b, x, 3.5, z, 16.8, 0.3, 10.8, f.a, BLUE);
      g.add(h.put(h.sign('VESTIDORES · BAÑOS', 6, 0.7, { bg: BLUE, fg: '#ffffff' }), ...this.p3(f.F(vu, -D / 2 + 14.1), 2.6), f.nx, f.nz)); }
    { const bu = U(0.66) + 6, [x, z] = f.F(bu, -D / 2 + 9); obx(bw, x, 0.1, z, 12, 3.2, 8, f.a, '#f6e7c8');
      b.addGeometry(PRIM.cone4, M(x, 4.6, z, 15, 2.2, 11, -f.a + Math.PI / 4), '#b07a43');
      g.add(h.put(h.sign('BAR · COMIDAS', 5, 0.7, { bg: '#b07a43', fg: '#ffffff' }), ...this.p3(f.F(bu, -D / 2 + 13.1), 2.5), f.nx, f.nz));
      for (let k = 0; k < 4; k++) { const [tx2, tz2] = f.F(bu - 6 + k * 4, -D / 2 + 17); b.addGeometry(PRIM.cyl8, M(tx2, 0.75, tz2, 1.4, 0.08, 1.4), '#ffffff'); b.addGeometry(PRIM.cyl6, M(tx2, 0.37, tz2, 0.1, 0.75, 0.1), '#6b6f73');
        b.addGeometry(PRIM.cyl6, M(tx2, 1.3, tz2, 0.06, 2.6, 0.06), '#6b6f73'); b.addGeometry(PRIM.cone8, M(tx2, 2.7, tz2, 2.6, 0.6, 2.6), LOUD[(k + 2) % LOUD.length]); } }

    // el parqueadero, del 72 % al final, con carros de verdad (se toman con E y se manejan)
    const pa = U(0.72), pz1 = L / 2 - 4;
    { const [x, z] = f.F((pa + pz1) / 2, 0); obx(b, x, 0.08, z, pz1 - pa, 0.06, D - 4, f.a, '#5d6266'); }
    const gate = this.peGate || f.F(0, D / 2);
    // filas espalda con espalda y los pasillos entre ellas; la última, junto a la calle, mira al pasillo
    const rows = [[-D / 2 + 5, ba], [-D / 2 + 9.7, ba + Math.PI], [-D / 2 + 24, ba], [-D / 2 + 28.7, ba + Math.PI], [D / 2 - 7, ba]];
    for (const [vv, ra] of rows) {
      if (vv > D / 2 - 6) continue;
      for (let u = pa + 3; u < pz1 - 2; u += 2.9) { const [x, z] = f.F(u, vv); if (Math.hypot(x - gate[0], z - gate[1]) > 10) parkStall(b, x, 0, z, ra); }
    }
    // palmas, faroles y árboles por el borde del lote
    for (let u = -L / 2 + 6; u < L / 2 - 4; u += 14) for (const vv of [-D / 2 + 2.5, D / 2 - 2.5]) { const [x, z] = f.F(u, vv); if (Math.hypot(x - gate[0], z - gate[1]) > 8) palm(b, x, 0.1, z, 0.85); }
    for (let u = U(0.28); u < U(0.7); u += 16) { const [x, z] = f.F(u, v1 + 11); lamp(b, gl, x, 0.1, z, 5); }
    for (let u = pa + 4; u < pz1; u += 18) { const [x, z] = f.F(u, -D / 2 + 20); lamp(b, gl, x, 0.1, z, 6); }
    // la entrada con el letrero, hacia la calle
    const [ex, ez] = gate, gx = Pe.gate ? Pe.gate[2] : f.nx, gz = Pe.gate ? Pe.gate[3] : f.nz, ga = Math.atan2(gx, -gz);
    this.portal(g, b, ex - gx * 1.2, ez - gz * 1.2, gx, gz, 'CLUB EL PEDREGAL', 'PARQUE ACUÁTICO · DURÁN', { w: 8, hgt: 4.2, col: BLUE, bg: BLUE });
    flag(b, ex - gx * 4 - gz * 7, 0, ez - gz * 4 + gx * 7, 8, gx, gz, 'ec');
    // la caseta de la boletería
    { const x = ex - gx * 5 + gz * 6, z = ez - gz * 5 - gx * 6; obx(bw, x, 0.1, z, 3.2, 2.6, 2.6, ga, '#f2efe6'); obx(b, x, 2.7, z, 3.8, 0.25, 3.2, ga, BLUE); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- la cantera del Peñón: el piso de roca en bancos escalonados sobre la ladera, y sus máquinas ----------
  cantera(Q) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const p = Q.p, ST = 8;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    x0 = Math.floor(x0 / ST) * ST; z0 = Math.floor(z0 / ST) * ST;
    const NI = Math.ceil((x1 - x0) / ST), NJ = Math.ceil((z1 - z0) / ST);
    const H = new Float32Array((NI + 1) * (NJ + 1));
    for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) H[j * (NI + 1) + i] = heightAt(x0 + i * ST, z0 + j * ST);
    const hh = (i, j) => H[j * (NI + 1) + i];
    const C1 = new THREE.Color('#d6c6a6'), C2 = new THREE.Color('#bfae8c'), C3 = new THREE.Color('#9c8b6d');
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const cx = x0 + (i + 0.5) * ST, cz = z0 + (j + 0.5) * ST;
      if (!inFlat(cx, cz, p)) continue;
      const a = hh(i, j), bb = hh(i + 1, j), c = hh(i + 1, j + 1), d = hh(i, j + 1);
      const slope = Math.max(Math.abs(bb - a), Math.abs(d - a), Math.abs(c - bb), Math.abs(c - d)) / ST;
      const band = Math.floor(((a + bb + c + d) / 4) / 6);
      const col = slope > 0.55 ? C3 : band % 2 ? C1 : C2;
      const nx = (a + d - bb - c) / (2 * ST), nz = (a + bb - c - d) / (2 * ST), l = Math.hypot(nx, 1, nz);
      const base = b.count;
      b.vert(x0 + i * ST, a + 0.35, z0 + j * ST, nx / l, 1 / l, nz / l, col);
      b.vert(x0 + (i + 1) * ST, bb + 0.35, z0 + j * ST, nx / l, 1 / l, nz / l, col);
      b.vert(x0 + (i + 1) * ST, c + 0.35, z0 + (j + 1) * ST, nx / l, 1 / l, nz / l, col);
      b.vert(x0 + i * ST, d + 0.35, z0 + (j + 1) * ST, nx / l, 1 / l, nz / l, col);
      b.quad(base, base + 3, base + 2, base + 1);
    }
    let seed = hashStr(Q.k);
    const R = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return seed / 4294967296; };
    const [qx, qz] = Q.mouth || Q.c;
    const dx = Q.c[0] - qx, dz = Q.c[1] - qz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    const ang = Math.atan2(uz, ux);
    // el patio de carga, de tierra apisonada, con las volquetas (de verdad: se toman con E y se manejan)
    const [px, pz] = Q.patio, py = heightAt(px, pz);
    obx(b, px, py, pz, 26, 0.12, 42, Math.PI / 2, '#b9a888');
    for (let k = 0; k < 3; k++) parkSlot(px - 7 + k * 7, pz + 10, -Math.PI / 2, { owner: b, type: 'volqueta' });
    for (let k = 0; k < 2; k++) {
      const t = 25 + R() * Math.min(dl * 0.7, 90), off = (R() - 0.5) * 40;
      const x = qx + ux * t - uz * off, z = qz + uz * t + ux * off;
      if (inFlat(x, z, p)) parkSlot(x, z, ang + (R() - 0.5) * 1.2, { owner: b, type: 'volqueta' });
    }
    // la excavadora en el banco más bajo, con el brazo hacia el frente de roca
    {
      const t = Math.min(dl * 0.55, 70), x = qx + ux * t, z = qz + uz * t;
      const y = heightAt(x, z);
      obx(b, x, y, z, 4.5, 1.0, 3.4, ang, '#3b3f44');
      obx(b, x, y + 1.0, z, 3.4, 2.0, 2.8, ang, '#e0a81c');
      obx(b, x - ux * 0.4, y + 3.0, z - uz * 0.4, 1.6, 1.4, 1.6, ang, '#e7b52a');
      b.addGeometry(PRIM.box, M(x + ux * 3.2, y + 3.6, z + uz * 3.2, 5, 0.6, 0.6, -ang, 0, 0.45), '#cf9a14');
      b.addGeometry(PRIM.box, M(x + ux * 5.9, y + 2.2, z + uz * 5.9, 3.4, 0.5, 0.5, -ang, 0, -1.0), '#cf9a14');
      obx(b, x + ux * 6.6, heightAt(x + ux * 6.6, z + uz * 6.6), z + uz * 6.6, 1.3, 1.0, 1.6, ang, '#5b5f64');
    }
    // la trituradora y su banda en el patio, con la pila de piedra triturada
    {
      const x = px + 4, z = pz - 12, y = heightAt(x, z);
      obx(b, x, y, z, 8, 6, 6, ang, '#a9a499');
      b.addGeometry(PRIM.cone4, M(x, y + 7.5, z, 6, 3, 6, -ang + Math.PI / 4, Math.PI), '#8f8a80');
      const bx = x - 16, bz = z + 2;
      b.addGeometry(PRIM.box, M((x + bx) / 2, y + 3.5, (z + bz) / 2, 17, 0.9, 1.4, -Math.atan2(bz - z, bx - x), 0, -0.3), '#8d9399');
      b.addGeometry(PRIM.cone8, M(bx, heightAt(bx, bz) + 3, bz, 11, 6, 11), '#cbc2ab');
      // la caseta del guardián, con el letrero
      const cx = px - 10, cz = pz - 18, cy = heightAt(cx, cz);
      obx(b, cx, cy, cz, 3.6, 2.6, 3, 0, '#e8e2d2'); obx(b, cx, cy + 2.6, cz, 4.2, 0.25, 3.6, 0, '#6b6f73');
      g.add(this.h.put(this.h.sign('CANTERA MUNICIPAL', 6.5, 0.9, { bg: '#7a5a2b', fg: '#ffffff', sub: 'PEÑÓN DEL RÍO · DURÁN' }), cx - 2.6, cy + 3.6, cz, -1, 0));
      lamp(b, gl, cx - 2.4, cy, cz + 3, 5);
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- los juegos de un parque: columpios, resbaladera, sube y baja y el carrusel, con bancas y árboles ----------
  juegos(J) {
    const g = new THREE.Group(), b = new Builder();
    const p = J.p, [cx, cz] = J.c;
    const a = J.gate ? Math.atan2(J.gate[3], J.gate[2]) + Math.PI / 2 : 0, c = Math.cos(a), s = Math.sin(a);
    const P = (u, v) => [cx + u * c - v * s, cz + u * s + v * c];
    const sc = Math.max(0.6, Math.min(1, Math.min(J.w, J.h) / 24));
    const ok = (u, v) => { const [x, z] = P(u * sc, v * sc); return inFlat(x, z, p); };
    const put = (u, v, fn) => { if (ok(u, v)) { const [x, z] = P(u * sc, v * sc); fn(x, z); } };
    // el piso de caucho bajo los juegos
    obx(b, cx, 0.04, cz, 16 * sc, 0.06, 10 * sc, a, '#c8613f');
    // columpios: dos marcos en A y el travesaño con dos asientos
    put(-4.5, -2, (x, z) => {
      for (const su of [-1.8, 1.8]) for (const sv of [-0.9, 0.9]) {
        const qx = x + c * su - s * sv, qz = z + s * su + c * sv;
        b.addGeometry(PRIM.cyl6, M(qx, 1.25, qz, 0.09, 2.6, 0.09), '#2f6fae');
      }
      obx(b, x, 2.45, z, 3.8, 0.12, 0.12, a, '#2f6fae');
      for (const su of [-0.8, 0.8]) { const qx = x + c * su, qz = z + s * su; b.addGeometry(PRIM.box, M(qx, 1.55, qz, 0.03, 1.8, 0.03), '#5d666d'); obx(b, qx, 0.55, qz, 0.5, 0.06, 0.25, a, '#e63946'); }
    });
    // la resbaladera: la escalerita, la plataforma y la bajada
    put(3.5, -2, (x, z) => {
      obx(b, x, 0, z, 1.2, 1.8, 1.2, a, '#f2b632');
      b.addGeometry(PRIM.box, M(x + c * 2.0, 0.95, z + s * 2.0, 3.1, 0.1, 0.8, -a, 0, -0.6), '#3bb273');
      b.addGeometry(PRIM.box, M(x - c * 1.2, 0.9, z - s * 1.2, 1.9, 0.1, 0.6, -a, 0, 1.0), '#9aa3a8');
    });
    // el sube y baja
    put(-3.5, 2.5, (x, z) => { obx(b, x, 0, z, 0.3, 0.45, 0.3, a, '#5d666d'); b.addGeometry(PRIM.box, M(x, 0.5, z, 3.4, 0.08, 0.3, -a, 0, 0.18), '#ef476f'); });
    // el carrusel
    put(3, 2.5, (x, z) => { b.addGeometry(PRIM.cyl16, M(x, 0.25, z, 2.4, 0.12, 2.4), '#e9c46a'); b.addGeometry(PRIM.cyl6, M(x, 0.7, z, 0.1, 0.9, 0.1), '#5d666d'); });
    // bancas y árboles alrededor
    for (const [u, v, r] of [[-7, -5, 0], [7, -5, 0], [-7, 5, Math.PI], [7, 5, Math.PI]]) put(u, v, (x, z) => bench(b, x, 0, z, a + r));
    for (const [u, v] of [[-9, 0], [9, 0], [0, -7], [0, 7]]) put(u, v, (x, z) => tree(b, x, 0, z, 0.9));
    return this.pack(g, b);
  }
}
