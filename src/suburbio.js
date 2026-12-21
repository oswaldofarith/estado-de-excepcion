// El Suburbio (arte original, formas simplificadas, letreros con el nombre y sin logotipos): la plazoleta del Cristo
// del Consuelo con la cruz de 36 m y el Cristo de bronce de 15 m; el Complejo Deportivo Municipal Cisne II con su cerca,
// la portada, las graderías y los postes de luz; la piscina de olas artificiales del Batallón del Suburbio, con las
// olas que corren de la máquina a la playa; el mercado municipal del Batallón; el Cementerio del Suburbio (Padre Ángel
// de María Canales) con su muro, la portada y los nichos; el parque polifuncional de Puerto Lisa; el estadio de béisbol
// Yeyo Úraga con su tribuna, el diamante y las torres de luz; La 18, el callejón de la calle Salinas con sus cantinas y
// letreros de neón; y los letreros de bienvenida de los barrios. Las casas las pone el relleno (pipeline/build-chunks.mjs),
// el Hospital Guayaquil hospitals.js y la Troncal 4 metrovia.js. Los contornos vienen de pipeline/suburbio.mjs
// (data/places.json → suburbio). Como en north.js, cada lugar se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { parkStall, parkSlot } from './parked.js';
import { cen, obx, frame, tree, palm, lamp, flag, twoSided, bench } from './oeste.js';

const AP = ' (El edificio es una recreación aproximada; el terreno sigue el contorno de OpenStreetMap.)';
const inFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const edgeD = (x, z, p) => { let m = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) m = Math.min(m, segD(x, z, p[j], p[j + 1], p[i], p[i + 1])); return m; };
// los nombres de las cantinas de La 18 son inventados
const BARES = ['BAR LA ESQUINA', 'SALÓN EL FAROL', 'CANTINA LUNA', 'BAR EL PUERTO', 'SALÓN TROPICAL', 'BAR LA PALMA', 'CANTINA EL ANCLA', 'SALÓN ESTRELLA', 'BAR EL ESTERO', 'SALÓN LA BAHÍA', 'BAR EL MANGLE', 'CANTINA LA OLA'];
const NEON = ['#ff2d6f', '#ff4fd8', '#2de2ff', '#ffd23f', '#7cff4f', '#ff7a1a'];
const HOUSE = ['#f3ead8', '#efe0c4', '#e8eef0', '#f6e7dc', '#e4ead9', '#f2dfd0', '#e9dfcf', '#dfe6ea', '#f4e9b8', '#e7d7e5', '#d9e8e0'];
const LOUD = ['#e8505b', '#2a9d8f', '#f4a261', '#7b5ea7', '#3a86ff', '#e9c46a', '#ef476f', '#06d6a0'];

export class Suburbio {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.suburbio) || {};
    this.S = S; this.w = w;
    if (!S.barrios) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    // con look, se aparece justo en el punto y mirando hacia el lugar (el carro queda en la calle más cercana, main.js)
    const pos = (keys, p, look) => {
      for (const k of keys) {
        if (!p || !p.every(Number.isFinite) || lm.pos[k]) continue;
        lm.pos[k] = [p[0] - 25, p[1] - 25];
        const st = (S.stand && S.stand[keys[0]]) || p;
        if (look && look.every(Number.isFinite)) (lm.exact = lm.exact || {})[k] = { x: st[0], z: st[1], face: { x: look[0], z: look[1] } };
      }
    };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const sp = S.spots || {};
    const site = (key, x, z, r, make) => north.site(key, x, z, r, (s) => { const g = make(s); g.position.y = heightAt(x, z); return g; });

    // ---------- la plazoleta y el monumento del Cristo del Consuelo ----------
    const Cr = S.cristo;
    if (Cr) {
      const [mx, mz] = Cr.m;
      w.treeClear.push({ x: mx, z: mz, r: 45 });
      // la base y la cruz no se atraviesan
      this.solidOnce('cristo', this.h.ccw(this.square(mx, mz, 4.6, this.face(Cr))));
      info('sb-cristo', 'Plazoleta y Monumento del Cristo del Consuelo', 'En el Cisne II, al borde del brazo del Estero Salado: una cruz de 36 m de hierro y acero con un Cristo crucificado de bronce de 15 m, obra del escultor Nixon Córdova (2016). Alrededor, la plazoleta adoquinada de unos 10 000 m² con luminarias, bancas y jardineras, donde el barrio se reúne y los domingos hay misa. (La cruz, el Cristo y la plazoleta son aproximados; el lugar y las calles que la rodean siguen OpenStreetMap.)', mx, mz, 70, { short: 'Cristo del Consuelo', big: true });
      site('sb-cristo', mx, mz, 70, (s) => this.cristo(Cr, s));
      pos(['cristodelconsuelo', 'cristo', 'monumentocristodelconsuelo', 'plazoletacristodelconsuelo'], sp.cristodelconsuelo, S.cristo.m);
    }

    // ---------- el Complejo Deportivo Municipal Cisne II ----------
    const Ci = S.cisne;
    if (Ci) {
      const gaps = [...(Ci.gaps || []), ...(Ci.gate ? [[Ci.gate[0], Ci.gate[1]]] : [])];
      this.walls(Ci.p, gaps, 'cisne', 2.4);
      info('sb-cisne2', 'Complejo Deportivo Municipal Cisne II', 'El complejo municipal del Cisne II, junto al Cristo del Consuelo: la cancha de la Liga Barrial Cisne II con sus graderías, canchas de fútbol, básquet, vóley y tenis, el diamante de béisbol y los postes de luz para jugar de noche. (Las graderías, la cerca y la portada son aproximadas; las canchas siguen OpenStreetMap.)', Ci.c[0], Ci.c[1], ringR(Ci.p, Ci.c), { short: 'Complejo Cisne II' });
      site('sb-cisne2', Ci.c[0], Ci.c[1], ringR(Ci.p, Ci.c), () => this.cisne(Ci));
      pos(['cisne2', 'cisneii', 'complejocisne2', 'complejodeportivocisne2', 'ligabarrialcisne2'], sp.cisne2, S.cisne.c);
    }

    // ---------- la piscina de olas artificiales del Batallón del Suburbio ----------
    const Ol = S.olas;
    if (Ol) {
      const f = frame(Ol.p, Ol.f);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      this.walls(Ol.p, [this.nearestOn(Ol.p, ...f.F(0, f.D / 2))], 'olas', 2.2);
      this.olGate = this.nearestOn(Ol.p, ...f.F(0, f.D / 2));
      info('sb-olas', 'Piscina de Olas Artificiales del Batallón del Suburbio', 'La laguna de olas del Municipio en el Batallón del Suburbio, en el pasaje 48 y la Assad Bucaram: una piscina de unos 1 200 m² donde una máquina levanta olas de hasta 60 cm que mueren en una playa de poca hondura; hay vestidores, baños, la piscina de los niños, áreas verdes y salvavidas. Abre de miércoles a domingo. (Las instalaciones son aproximadas; el terreno sigue OpenStreetMap.)', f.cx, f.cz, 70, { short: 'Piscina de olas' });
      site('sb-olas', f.cx, f.cz, 70, (s) => this.olas(Ol, f, s));
      pos(['piscinadeolas', 'lagunadeolas', 'olasartificiales', 'piscinadeolasdelsuburbio', 'lagunadeolasartificiales'], sp.piscinadeolas, S.olas.c);
    }

    // ---------- el mercado municipal del Batallón del Suburbio ----------
    const Me = S.mercado;
    if (Me) {
      const f = frame(Me.p, Me.f);
      const L = Math.min(f.L - 12, 80), D = Math.min(f.D - 24, 60);
      this.md = [L, D];
      this.solidOnce('mercado', f.rect(-L / 2, L / 2, -f.D / 2 + 6, -f.D / 2 + 6 + D));
      { const [hx, hz] = f.F(0, -f.D / 2 + 6 + D / 2); w.treeClear.push({ x: hx, z: hz, r: Math.hypot(L, D) / 2 + 4 }); } // sin árboles sobre el techo
      info('sb-mercado', 'Mercado Municipal Batallón del Suburbio', 'El mercado municipal del Batallón, a pasos del terminal de la Troncal 4: el galpón de dos naves con techo de zinc, los puestos de mariscos, verduras y comida, y los camiones descargando afuera.' + AP, f.cx, f.cz, 70, { short: 'Mercado del Batallón' });
      site('sb-mercado', f.cx, f.cz, 70, () => this.mercado(f));
      pos(['mercadobatallon', 'mercadodelbatallon', 'mercadobatallondelsuburbio'], sp.mercadobatallon, S.mercado.c);
    }
    pos(['terminalt4', 'terminalbatallon', 'terminaltroncal4'], sp.terminalt4);

    // ---------- el Cementerio del Suburbio ----------
    const Ce = S.cementerio;
    if (Ce) {
      const gaps = [...(Ce.gaps || []), ...(Ce.gate ? [[Ce.gate[0], Ce.gate[1]]] : [])];
      this.walls(Ce.p, gaps, 'cem', 2.6);
      w.treeClear.push({ x: Ce.c[0], z: Ce.c[1], r: ringR(Ce.p, Ce.c) * 0.8 });
      info('sb-cementerio', 'Cementerio del Suburbio', 'El Cementerio Padre Ángel de María Canales, el cementerio del Suburbio en el Batallón: el muro blanco, la portada con la cruz y los pabellones de nichos pintados entre los caminos. (Los nichos y la portada son aproximados; el muro sigue el contorno de OpenStreetMap.)', Ce.c[0], Ce.c[1], ringR(Ce.p, Ce.c), { short: 'Cementerio del Suburbio', big: true });
      site('sb-cem', Ce.c[0], Ce.c[1], ringR(Ce.p, Ce.c), () => this.cementerio(Ce));
      pos(['cementeriodelsuburbio', 'cementeriosuburbio', 'cementeriopadreangel', 'cementeriobatallon'], sp.cementeriodelsuburbio, S.cementerio.c);
    }

    // ---------- el parque polifuncional de Puerto Lisa ----------
    const Pl = S.puertolisa;
    if (Pl) {
      this.plPlan(Pl);
      const B = this.plb;
      if (B) { this.solidOnce('plpoli', B.ring); const c = cen(B.ring); w.treeClear.push({ x: c[0], z: c[1], r: ringR(B.ring, c) + 3 }); }
      info('sb-puertolisa', 'Parque Polifuncional de Puerto Lisa', 'El parque de Puerto Lisa, en la Octava y Venezuela, que el Municipio entregó renovado en 2025: el edificio polifuncional con consultorio, clases y asesoría, las canchas de cemento de fútbol y básquet, la pista de patinaje, los juegos infantiles, las máquinas de ejercicio y el parque de agua para los niños. (El edificio y los juegos son aproximados; las canchas y el terreno siguen OpenStreetMap.)', Pl.c[0], Pl.c[1], ringR(Pl.p, Pl.c), { short: 'Parque Puerto Lisa' });
      site('sb-puertolisa', Pl.c[0], Pl.c[1], ringR(Pl.p, Pl.c), () => this.puertolisa(Pl));
      pos(['parquepuertolisa', 'parquedepuertolisa', 'polifuncionalpuertolisa', 'parquepuertoliza'], sp.parquepuertolisa, S.puertolisa.c);
    }

    // ---------- el estadio de béisbol Yeyo Úraga ----------
    const Ye = S.yeyo;
    if (Ye) {
      if (Ye.trib) this.solidOnce('yeyotrib', this.h.ccw(Ye.trib));
      // la cerca de los jardines no se atraviesa (lejos del home; cerca del home se entra a la cancha)
      const home = Ye.home || [Ye.p[0], Ye.p[1]], p = Ye.p;
      for (let i = 0, n = p.length / 2; i < n; i++) {
        const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
        if (Math.hypot(bx - ax, bz - az) < 0.5 || Math.hypot((ax + bx) / 2 - home[0], (az + bz) / 2 - home[1]) < 35) continue;
        w.addSeg(w.waterSegs, ax, az, bx, bz);
      }
      info('sb-yeyo', 'Estadio de Béisbol Yeyo Úraga', 'El estadio de béisbol de Guayaquil, en la calle 17 y la Gómez Rendón: la tribuna detrás del home, el diamante de tierra, la cerca de los jardines y las torres de luz para los juegos de noche. (La tribuna, el diamante y las luces son aproximados; la cancha sigue OpenStreetMap.)', Ye.c[0], Ye.c[1], 90, { short: 'Estadio Yeyo Úraga', big: true });
      site('sb-yeyo', Ye.c[0], Ye.c[1], 90, () => this.yeyo(Ye));
      pos(['yeyouraga', 'estadioyeyouraga', 'yeyo', 'estadiodebeisbol'], sp.yeyouraga, S.yeyo.c);
    }

    // ---------- La 18 ----------
    const La = S.la18;
    if (La && La.axis) {
      this.la18Plan(La);
      for (const [i, r] of this.l18.rows.entries()) this.solidOnce('l18' + i, this.h.ccw(r));
      info('sb-la18', 'La 18', 'La 18, la cuadra de la calle Salinas (la antigua calle 18) en la Gómez Rendón: un callejón peatonal con portón en cada punta, la zona de tolerancia más conocida de Guayaquil, con sus cantinas y salones de dos pisos y los letreros de neón que se prenden de noche. (Los locales y sus nombres son inventados; el callejón sigue OpenStreetMap.)', La.c[0], La.c[1], 80, { short: 'La 18' });
      site('sb-la18', La.c[0], La.c[1], 80, (s) => this.la18(s));
      pos(['la18', 'la18ava', 'calle18', 'calle18ava'], sp.la18, S.la18.axis && S.la18.axis.slice(0, 2));
    }

    // ---------- los barrios: nombre, ?en= y el letrero de bienvenida ----------
    const BD = {
      batallondelsuburbio: 'El Batallón del Suburbio, el corazón del Suburbio al borde del Estero Salado: cuadras de casas de bloque de dos pisos, el terminal de la Troncal 4, el mercado, el cementerio y la piscina de olas.',
      puertolisa: 'Puerto Lisa, entre la Av. Barcelona y el Cisne: calles de casas de dos y tres pisos con tienda abajo, el parque polifuncional y las paradas de la Troncal 4.',
      febrescordero: 'La parroquia Febres Cordero, la más poblada de Guayaquil, del Estero Salado a la calle 17: cooperativas de casas de bloque, iglesias, canchas y comercio en cada esquina.',
      barriocristodelconsuelo: 'El barrio Cristo del Consuelo, al sur de la Gómez Rendón: casas de dos pisos y el comercio de la calle 17.',
      elcisne: 'El Cisne, al borde del brazo del estero: el complejo deportivo Cisne II, la plazoleta del Cristo del Consuelo y los puentes de caña sobre el agua.',
      letamendi: 'La parroquia Letamendi, entre el Suburbio y el centro: casas de dos y tres pisos, comercio y las paradas de la Troncal 4 por la Lizardo García.',
    };
    for (const B of S.barrios) {
      const key = B.k === 'batallondelsuburbio' ? 'sb-batallon' : 'sb-barrio-' + B.k;
      info(key, B.n, BD[B.k] || B.n + ', en el Suburbio de Guayaquil.', B.c[0], B.c[1], B.r, { short: B.n, big: B.r >= 600 });
      pos([B.k, ...(B.alias || [])], B.at);
      if (B.sign) north.site('sb-s-' + B.k, B.sign[0], B.sign[1], 12, () => { const g = this.welcome(B); g.position.y = heightAt(B.sign[0], B.sign[1]); return g; });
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
  // la dirección hacia la que mira el Cristo: hacia la entrada de la plazoleta (la calle), si no al norte
  face(Cr) {
    if (Cr.gate) { const dx = Cr.gate[0] - Cr.m[0], dz = Cr.gate[1] - Cr.m[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; }
    return [0, -1];
  }
  square(x, z, r, [fx, fz]) {
    const tx = -fz, tz = fx, o = [];
    for (const [u, v] of [[-r, -r], [r, -r], [r, r], [-r, r]]) o.push(x + u * tx + v * fx, z + u * tz + v * fz);
    return o;
  }
  // muro (o cerca) sólido por el contorno, con huecos de 9 m donde entra una calle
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
  wallMesh(b, key, col, cap, fence = false) {
    const W = this._walls && this._walls[key];
    if (!W) return;
    for (const [x0, z0, x1, z1] of W.segs) {
      const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
      if (fence) {
        // cerca de malla: postes, pasamanos arriba y abajo, y la malla como una franja fina y oscura
        b.addGeometry(PRIM.cyl6, M(x0, W.hgt / 2, z0, 0.12, W.hgt, 0.12), '#5d666d');
        obx(b, (x0 + x1) / 2, W.hgt - 0.08, (z0 + z1) / 2, L, 0.08, 0.08, a, '#5d666d');
        obx(b, (x0 + x1) / 2, 0.1, (z0 + z1) / 2, L, 0.08, 0.08, a, '#5d666d');
        obx(b, (x0 + x1) / 2, 0.2, (z0 + z1) / 2, L, W.hgt - 0.35, 0.02, a, '#7f8a90');
        continue;
      }
      obx(b, (x0 + x1) / 2, 0, (z0 + z1) / 2, L + 0.2, W.hgt, 0.25, a, col);
      if (cap) obx(b, (x0 + x1) / 2, W.hgt, (z0 + z1) / 2, L + 0.3, 0.15, 0.4, a, cap);
    }
  }
  // un portal de dos pilares con su letrero, mirando hacia (ox, oz)
  portal(g, b, x, z, ox, oz, text, sub, { w = 9, hgt = 5, col = '#e9e6dc', bg = '#1d3557' } = {}) {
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
    twoSided(g, this.h, B.n.toUpperCase(), wd - 0.3, 1.1, { bg: '#0b6e99', fg: '#ffffff', sub: 'BIENVENIDOS AL SUBURBIO' }, x, 3.3, z, ux, uz, 0.08);
    return this.pack(g, b);
  }

  // ---------- la plazoleta y el monumento del Cristo del Consuelo ----------
  cristo(Cr, s) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const [mx, mz] = Cr.m, [fx, fz] = this.face(Cr), tx = -fz, tz = fx, a = Math.atan2(tz, tx);
    const P = (u, v) => [mx + tx * u + fx * v, mz + tz * u + fz * v];
    // el piso adoquinado de la plazoleta, con franjas de adoquín rojo y las figuras en círculos alrededor de la base
    addPrism(b, h.ccw(Cr.p), 0, 0.14, '#a99a86', '#c4b49b', { shade: false });
    for (let k = 0; k < 28; k++) {
      const t0 = (k / 28) * Math.PI * 2, t1 = ((k + 1) / 28) * Math.PI * 2;
      for (const [r, col] of [[11, '#9b5b43'], [16, '#9b5b43'], [21, '#8a7d6b']]) {
        const x0 = mx + Math.cos(t0) * r, z0 = mz + Math.sin(t0) * r, x1 = mx + Math.cos(t1) * r, z1 = mz + Math.sin(t1) * r;
        obx(b, (x0 + x1) / 2, 0.14, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 0.1, 0.02, 0.6, Math.atan2(z1 - z0, x1 - x0), col);
      }
    }
    // rayos de adoquín rojo desde la base hacia los bordes
    for (let k = 0; k < 8; k++) { const t = (k / 8) * Math.PI * 2; obx(b, mx + Math.cos(t) * 16, 0.14, mz + Math.sin(t) * 16, 10, 0.02, 0.6, t, '#9b5b43'); }
    // la base escalonada: dos gradas octogonales y el pedestal
    b.addGeometry(PRIM.cyl8, M(mx, 0.35, mz, 16, 0.7, 16, Math.PI / 8), '#d8d2c4');
    b.addGeometry(PRIM.cyl8, M(mx, 1.0, mz, 12, 0.6, 12, Math.PI / 8), '#cfc8b8');
    obx(b, mx, 1.3, mz, 6.4, 2.2, 6.4, a, '#e2ddd0');
    g.add(h.put(h.sign('CRISTO DEL CONSUELO', 5.8, 0.9, { bg: '#2c3b4a', fg: '#f6e7b4', sub: 'CISNE II · GUAYAQUIL' }), ...this.p3(P(0, 3.25), 2.4), fx, fz));
    // la cruz de hierro y acero: 36 m de alto, el travesaño a los 27 m
    const STEEL = '#9aa1a8', y0 = 3.5;
    obx(b, mx, y0, mz, 1.7, 36, 1.7, a, STEEL);
    obx(b, mx, y0 + 26.2, mz, 19, 1.6, 1.6, a, STEEL);
    // las aristas de la cruz, un poco más oscuras
    for (const s2 of [-1, 1]) { const [x, z] = P(s2 * 0.86, 0); obx(b, x, y0, z, 0.12, 36, 1.75, a, '#7f878e'); }
    // de noche la cruz se ve iluminada: franjas de luz por el frente del poste y del travesaño
    for (const s2 of [-1, 1]) { const [x, z] = P(s2 * 0.6, 0.88); obx(gl, x, y0 + 0.5, z, 0.14, 35, 0.06, a, '#fff1cf'); }
    { const [x, z] = P(0, 0.84); for (const yy of [y0 + 26.5, y0 + 27.3]) obx(gl, x, yy, z, 18.6, 0.12, 0.06, a, '#fff1cf'); }
    // el Cristo crucificado de bronce: 15 m de los pies a las manos, delante de la cruz
    const BR = '#7a5a32', BRd = '#634826';
    const fv = 1.25; // qué tanto se adelanta del frente de la cruz
    const at = (u, v, y) => { const [x, z] = P(u, v); return [x, y, z]; };
    // piernas (juntas, un poco dobladas), el paño y el torso
    { const [x, y, z] = at(0, fv, y0 + 15.4); b.addGeometry(PRIM.box, M(x, y, z, 1.6, 5.6, 1.1, -a, 0.08), BR); }
    { const [x, y, z] = at(0, fv + 0.1, y0 + 19.0); b.addGeometry(PRIM.box, M(x, y, z, 2.3, 1.8, 1.3, -a), BRd); }
    { const [x, y, z] = at(0, fv + 0.05, y0 + 22.0); b.addGeometry(PRIM.box, M(x, y, z, 2.5, 4.4, 1.3, -a), BR); }
    { const [x, y, z] = at(0, fv + 0.05, y0 + 23.6); b.addGeometry(PRIM.box, M(x, y, z, 3.0, 1.4, 1.35, -a), BR); }
    // la cabeza inclinada hacia un lado y el pelo
    { const [x, y, z] = at(0.35, fv + 0.25, y0 + 25.5); b.addGeometry(PRIM.sphere, M(x, y, z, 1.5, 1.85, 1.5), BR); }
    { const [x, y, z] = at(0.35, fv + 0.05, y0 + 25.7); b.addGeometry(PRIM.sphere, M(x, y, z, 1.6, 1.9, 1.3), BRd); }
    // los brazos abiertos hasta las manos clavadas en el travesaño, subiendo un poco
    for (const s2 of [-1, 1]) {
      const sx = 1.4, ex = 7.4, sy = y0 + 24.0, ey = y0 + 26.6, L = Math.hypot(ex - sx, ey - sy), tilt = Math.atan2(ey - sy, ex - sx);
      const [x, y, z] = at(s2 * (sx + ex) / 2, fv - 0.1, (sy + ey) / 2);
      b.addGeometry(PRIM.box, M(x, y, z, L, 0.85, 0.85, -a + (s2 < 0 ? Math.PI : 0), 0, tilt), BR);
      const [hx, hy, hz] = at(s2 * (ex + 0.4), fv - 0.2, ey + 0.1);
      b.addGeometry(PRIM.box, M(hx, hy, hz, 0.9, 0.6, 0.35, -a), BRd);
    }
    // el letrero INRI arriba de la cruz
    { const [x, y, z] = at(0, 0.9, y0 + 30.4); b.addGeometry(PRIM.box, M(x, y, z, 2.2, 0.9, 0.15, -a), '#d8c48a'); }
    // las luminarias modernas de la plazoleta y los reflectores al pie de la cruz
    for (let k = 0; k < 10; k++) {
      const t = (k / 10) * Math.PI * 2, x = mx + Math.cos(t) * 26, z = mz + Math.sin(t) * 26;
      if (!inFlat(x, z, Cr.p) || edgeD(x, z, Cr.p) < 2) continue;
      lamp(b, gl, x, 0.14, z, 6);
    }
    for (const [u, v] of [[-5, 6], [5, 6], [-5, -6], [5, -6]]) { const [x, z] = P(u, v); obx(b, x, 0.14, z, 0.8, 0.5, 0.8, a, '#3d4246'); obx(gl, x, 0.64, z, 0.6, 0.12, 0.6, a, '#fff4d6'); }
    // bancas y jardineras con palmas entre los círculos
    for (let k = 0; k < 12; k++) {
      const t = ((k + 0.5) / 12) * Math.PI * 2, x = mx + Math.cos(t) * 18.5, z = mz + Math.sin(t) * 18.5;
      if (!inFlat(x, z, Cr.p) || edgeD(x, z, Cr.p) < 3) continue;
      if (k % 3 === 0) { b.addGeometry(PRIM.cyl8, M(x, 0.45, z, 3, 0.6, 3), '#c9bfae'); palm(b, x, 0.6, z, 0.75); }
      else bench(b, x, 0.14, z, t + Math.PI / 2);
    }
    // gente que pasa por la plazoleta y la bandera de Guayaquil junto a la entrada
    if (Cr.gate) { const [gx, gz, ox, oz] = Cr.gate; flag(b, gx - ox * 6 + oz * 8, 0.14, gz - oz * 6 - ox * 8, 9, ox, oz, 'gye'); }
    return this.pack(g, b, null, gl);
  }
  p3(p, y) { return [p[0], y, p[1]]; }
  nearestOn(p, x, z) {
    let best = [x, z], bd = Infinity;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(qx - x, qz - z);
      if (d < bd) { bd = d; best = [qx, qz]; }
    }
    return best;
  }

  // ---------- el Complejo Deportivo Municipal Cisne II ----------
  cisne(Ci) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    this.wallMesh(b, 'cisne', null, null, true);
    if (Ci.gate) {
      const [x, z, ox, oz] = Ci.gate;
      this.portal(g, b, x - ox * 1.5, z - oz * 1.5, ox, oz, 'COMPLEJO DEPORTIVO MUNICIPAL', 'CISNE II', { w: 9, hgt: 4.4, col: '#2f6fae', bg: '#2f6fae' });
    }
    // las canchas: postes de luz en las esquinas de las iluminadas, arcos y tableros
    const P = Ci.pitches || [];
    let big = null, ba = 0;
    for (const p of P) {
      const ob = orientedBox(p.p), a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
      const ar = ob.L * ob.Wd;
      if (p.s === 'soccer' && ar > ba) { ba = ar; big = { ob, a, nx, nz }; }
      // el piso (las canchas chicas son de cemento pintado) y las líneas blancas
      const hard = p.s !== 'soccer' && p.s !== 'baseball';
      if (hard) obx(b, ob.cx, 0.02, ob.cz, ob.L, 0.04, ob.Wd, a, p.s === 'basketball' ? '#3f7f8f' : '#b9b2a2');
      if (p.s !== 'baseball') {
        const yl = hard ? 0.065 : 0.03, m = 0.8;
        for (const sv of [-1, 1]) { obx(b, ob.cx + nx * sv * (ob.Wd / 2 - m), yl, ob.cz + nz * sv * (ob.Wd / 2 - m), ob.L - 2 * m, 0.03, 0.14, a, '#f4f4f0'); obx(b, ob.cx + ob.ux * sv * (ob.L / 2 - m), yl, ob.cz + ob.uz * sv * (ob.L / 2 - m), 0.14, 0.03, ob.Wd - 2 * m, a, '#f4f4f0'); }
        obx(b, ob.cx, yl, ob.cz, 0.14, 0.03, ob.Wd - 2 * m, a, '#f4f4f0');
        const rc = Math.min(ob.Wd * 0.14, 9.15);
        for (let k = 0; k < 16; k++) { const t0 = (k / 16) * Math.PI * 2, t1 = ((k + 1) / 16) * Math.PI * 2, x0 = ob.cx + Math.cos(t0) * rc, z0 = ob.cz + Math.sin(t0) * rc, x1 = ob.cx + Math.cos(t1) * rc, z1 = ob.cz + Math.sin(t1) * rc; obx(b, (x0 + x1) / 2, yl, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 0.05, 0.03, 0.14, Math.atan2(z1 - z0, x1 - x0), '#f4f4f0'); }
      }
      if (p.lit) for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const x = ob.cx + ob.ux * su * (ob.L / 2 + 0.8) + nx * sv * (ob.Wd / 2 + 0.8), z = ob.cz + ob.uz * su * (ob.L / 2 + 0.8) + nz * sv * (ob.Wd / 2 + 0.8);
        const H = ar > 3000 ? 14 : 9;
        b.addGeometry(PRIM.cyl6, M(x, H / 2, z, 0.25, H, 0.25), '#6f7a84');
        obx(b, x, H, z, 1.6, 0.6, 0.4, a, '#4a5259');
        obx(gl, x - nx * sv * 0.25, H - 0.05, z - nz * sv * 0.25, 1.4, 0.12, 0.3, a, '#fff6dc');
      }
      if (p.s === 'soccer') for (const su of [-1, 1]) {
        const x = ob.cx + ob.ux * su * (ob.L / 2 - 0.6), z = ob.cz + ob.uz * su * (ob.L / 2 - 0.6), w = ar > 3000 ? 7.3 : 3;
        for (const sv of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + nx * sv * w / 2, 1.2, z + nz * sv * w / 2, 0.12, 2.4, 0.12), '#ffffff');
        obx(b, x, 2.35, z, 0.12, 0.12, w, a, '#ffffff');
      } else if (p.s === 'basketball') for (const su of [-1, 1]) {
        const x = ob.cx + ob.ux * su * (ob.L / 2 - 0.2), z = ob.cz + ob.uz * su * (ob.L / 2 - 0.2);
        b.addGeometry(PRIM.cyl6, M(x, 1.6, z, 0.14, 3.2, 0.14), '#3a3f44');
        obx(b, x - ob.ux * su * 0.4, 2.9, z - ob.uz * su * 0.4, 0.08, 1.05, 1.8, a, '#ffffff');
      } else if (p.s === 'volleyball' || p.s === 'tennis') {
        for (const sv of [-1, 1]) b.addGeometry(PRIM.cyl6, M(ob.cx + nx * sv * (ob.Wd / 2), 1.2, ob.cz + nz * sv * (ob.Wd / 2), 0.1, 2.4, 0.1), '#3a3f44');
        obx(b, ob.cx, p.s === 'tennis' ? 0.2 : 1.5, ob.cz, 0.04, p.s === 'tennis' ? 0.8 : 0.9, ob.Wd, a + Math.PI / 2, '#e9e9e9');
      } else if (p.s === 'baseball') {
        // la malla detrás del home, en la esquina más cercana a la calle
        const x = ob.cx - ob.ux * (ob.L / 2 - 1), z = ob.cz - ob.uz * (ob.L / 2 - 1);
        for (const sv of [-1, 0, 1]) b.addGeometry(PRIM.cyl6, M(x + nx * sv * 5, 3, z + nz * sv * 5, 0.14, 6, 0.14), '#5d666d');
        obx(b, x, 0.3, z, 0.04, 5.6, 10, a + Math.PI / 2, '#7f8a90');
      }
    }
    // las graderías de la cancha de la liga barrial, a lo largo de un lado
    if (big) {
      const { ob, a, nx, nz } = big, len = Math.min(ob.L * 0.6, 60);
      for (let k = 0; k < 4; k++) {
        const d = ob.Wd / 2 + 3 + k * 0.9, x = ob.cx + nx * d, z = ob.cz + nz * d;
        obx(b, x, 0, z, len, 0.5 + k * 0.5, 0.9, a, k % 2 ? '#c9ced2' : '#b8bec3');
        obx(b, x, 0.5 + k * 0.5, z, len, 0.06, 0.88, a, LOUD[(k * 3) % LOUD.length]);
      }
      const d = ob.Wd / 2 + 3 + 4 * 0.9 + 0.5, x = ob.cx + nx * d, z = ob.cz + nz * d;
      for (let u = -len / 2; u <= len / 2 + 0.1; u += len / 4) b.addGeometry(PRIM.cyl6, M(x + ob.ux * u, 2.6, z + ob.uz * u, 0.18, 5.2, 0.18), '#6f7a84');
      b.addGeometry(PRIM.box, M(ob.cx + nx * (ob.Wd / 2 + 4.6), 5.2, ob.cz + nz * (ob.Wd / 2 + 4.6), len + 1, 0.12, 5.6, -a, 0.12), '#b8c2c9');
      g.add(h.put(h.sign('LIGA BARRIAL CISNE II', 9, 1, { bg: '#0b6e99', fg: '#ffffff' }), x - nx * 0.4, 4.6, z - nz * 0.4, -nx, -nz));
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- la piscina de olas artificiales ----------
  olas(Ol, f, s) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    this.wallMesh(b, 'olas', null, null, true);
    // el piso de la terraza y el césped
    addPrism(b, h.ccw(Ol.p), 0, 0.1, '#d9d4c7', '#dcd7cb', { shade: false });
    const L = Math.min(f.L - 18, 48), D = Math.min(f.D - 24, 30);
    // la piscina: la máquina de olas en el fondo (v negativo) y la playa hacia el frente
    const v0 = -f.D / 2 + 10, v1 = v0 + D;
    { const [x, z] = f.F(0, (v0 + v1) / 2); obx(b, x, 0.1, z, L + 1.6, 0.2, D + 1.6, f.a, '#eef1f2'); }
    // el agua va un poco más arriba que el borde blanco, de lo hondo (junto a la máquina) a lo bajito (junto a la playa)
    const deep = '#1f8fc9', shallow = '#5ec3e6', beach = '#e7d7ab';
    for (let k = 0; k < 6; k++) {
      const va = v0 + (D * k) / 6, vb = v0 + (D * (k + 1)) / 6, c = new THREE.Color(deep).lerp(new THREE.Color(shallow), k / 5);
      const [x, z] = f.F(0, (va + vb) / 2); obx(b, x, 0.12, z, L, 0.24, vb - va + 0.02, f.a, '#' + c.getHexString());
    }
    { const [x, z] = f.F(0, v1 + 2); obx(b, x, 0.1, z, L + 1.6, 0.18, 4, f.a, beach); }
    // la casa de máquinas de las olas con las rejillas
    { const [x, z] = f.F(0, v0 - 3.2); obx(bw, x, 0.1, z, L * 0.6, 4.2, 5, f.a, '#e6eaec'); obx(b, x, 4.3, z, L * 0.6 + 0.4, 0.3, 5.4, f.a, '#2f6fae');
      for (let u = -L * 0.25; u <= L * 0.25 + 0.1; u += L / 8) { const [gx, gz] = f.F(u, v0 - 0.6); obx(b, gx, 0.35, gz, 2.4, 0.9, 0.1, f.a, '#4b5359'); } }
    // las olas: franjas blancas que salen de la máquina y mueren en la playa
    const waves = [];
    for (let k = 0; k < 4; k++) {
      const wb = new Builder();
      wb.addGeometry(PRIM.box, M(0, 0, 0, L - 0.4, 0.16, 0.9), '#f4fbfe');
      wb.addGeometry(PRIM.box, M(0, -0.05, -1.1, L - 0.4, 0.12, 1.4), '#8fd3ee');
      const m = this.mesh(wb);
      m.userData.moves = true;
      m.rotation.y = -f.a;
      g.add(m);
      waves.push(m);
    }
    const place = (t) => {
      for (const [k, m] of waves.entries()) {
        const q = ((t * 0.09 + k / waves.length) % 1);
        const v = v0 + 1 + q * (D - 1.5), [x, z] = f.F(0, v);
        m.position.set(x, 0.34 + Math.sin(q * Math.PI) * 0.35 * (1 - q * 0.6), z);
        m.scale.set(1, 1 - q * 0.6, 1);
        m.updateMatrix();
      }
    };
    place(0);
    s.anim = (dt, t) => place(t);
    // la piscina de los niños con su tobogán y los vestidores
    const ku = L / 2 + 2;
    { const [x, z] = f.F(-L / 2 + 6, v1 + 9); obx(b, x, 0.1, z, 12, 0.3, 7, f.a, '#eef1f2'); obx(b, x, 0.2, z, 11, 0.24, 6, f.a, '#6fd0ef');
      const [sx, sz] = f.F(-L / 2 + 1.5, v1 + 9); obx(b, sx, 0.1, sz, 1.4, 2.4, 1.4, f.a, '#f4a261');
      const [rx, rz] = f.F(-L / 2 + 3.2, v1 + 9); b.addGeometry(PRIM.box, M(rx, 1.4, rz, 3.6, 0.2, 1, -f.a, 0, -0.55), '#ffd23f'); }
    const vu = Math.min(ku + 6, f.L / 2 - 6);
    { const [x, z] = f.F(vu, (v0 + v1) / 2); obx(bw, x, 0.1, z, 8, 3.4, Math.min(D, 18), f.a, '#f2efe6'); obx(b, x, 3.5, z, 8.6, 0.3, Math.min(D, 18) + 0.6, f.a, '#0b6e99');
      g.add(h.put(h.sign('VESTIDORES · BAÑOS', 6, 0.7, { bg: '#0b6e99', fg: '#ffffff' }), ...this.p3(f.F(vu - 4.1, (v0 + v1) / 2), 2.6), -f.tx, -f.tz)); }
    // la torre del salvavidas, sombrillas, palmas y faroles
    { const [x, z] = f.F(-L / 2 - 2, v1 - 4); for (const [du, dv] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const [px, pz] = [x + f.tx * du + f.nx * dv, z + f.tz * du + f.nz * dv]; b.addGeometry(PRIM.cyl6, M(px, 1.2, pz, 0.1, 2.4, 0.1), '#ffffff'); }
      obx(b, x, 2.4, z, 1.6, 0.15, 1.6, f.a, '#ffffff'); obx(b, x, 2.55, z, 0.9, 0.9, 0.12, f.a, '#e63946'); }
    for (let u = -L / 2 + 4; u < L / 2 - 2; u += 8) {
      const [x, z] = f.F(u, v1 + 5.5);
      b.addGeometry(PRIM.cyl6, M(x, 1.25, z, 0.08, 2.5, 0.08), '#6b6f73');
      b.addGeometry(PRIM.cone8, M(x, 2.6, z, 3, 0.7, 3), LOUD[Math.abs(Math.round(u)) % LOUD.length]);
    }
    for (const su of [-1, 1]) for (const sv of [v0 - 4, v1 + 12]) { const [x, z] = f.F(su * (L / 2 + 4), sv); if (inFlat(x, z, Ol.p)) palm(b, x, 0.1, z, 0.85); }
    for (const su of [-1, 0, 1]) { const [x, z] = f.F(su * L * 0.45, v1 + 13); if (inFlat(x, z, Ol.p)) lamp(b, gl, x, 0.1, z, 5); }
    // la entrada con el letrero, hacia la calle
    const [ex, ez] = this.olGate || f.F(0, f.D / 2);
    this.portal(g, b, ex - f.nx * 1.2, ez - f.nz * 1.2, f.nx, f.nz, 'PISCINA DE OLAS', 'BATALLÓN DEL SUBURBIO · MUNICIPIO DE GUAYAQUIL', { w: 8, hgt: 4, col: '#0b6e99', bg: '#0b6e99' });
    flag(b, ex - f.nx * 4 + f.tx * 7, 0, ez - f.nz * 4 + f.tz * 7, 8, f.nx, f.nz, 'gye');
    return this.pack(g, b, bw, gl);
  }

  // ---------- el mercado municipal del Batallón del Suburbio ----------
  mercado(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const [L, D] = this.md, v0 = -f.D / 2 + 6, v1 = v0 + D;
    // dos naves de bloque con techo de zinc a dos aguas
    for (const s2 of [-1, 1]) {
      const u0 = s2 < 0 ? -L / 2 : 0.5, u1 = s2 < 0 ? -0.5 : L / 2;
      addPrism(bw, this.h.ccw(f.rect(u0, u1, v0, v1)), 0, 5.2, '#e9e4d6', '#bfc4c7');
      const cu = (u0 + u1) / 2, wd = u1 - u0;
      for (const sv of [-1, 1]) { const [x, z] = f.F(cu + sv * wd * 0.25, (v0 + v1) / 2); b.addGeometry(PRIM.box, M(x, 6.4, z, wd * 0.56, 0.14, D + 1.2, -f.a, 0, sv * 0.3), sv > 0 ? '#a3aaae' : '#959ca1'); }
    }
    // la fachada: franja verde, el letrero y las puertas enrollables
    { const [x, z] = f.F(0, v1 + 0.1); obx(b, x, 4.2, z, L, 1, 0.2, f.a, '#2e8b57'); }
    g.add(h.put(h.sign('MERCADO MUNICIPAL', Math.min(24, L * 0.5), 1.6, { bg: '#2e8b57', fg: '#ffffff', sub: 'BATALLÓN DEL SUBURBIO' }), ...this.p3(f.F(0, v1 + 0.25), 6.3), f.nx, f.nz));
    for (let u = -L / 2 + 5; u < L / 2 - 3; u += 8) { const [x, z] = f.F(u, v1 + 0.12); obx(b, x, 0, z, 4.2, 3.4, 0.1, f.a, '#8d969c'); }
    // los puestos de afuera: mesas con fruta y mariscos bajo toldos
    const FR = ['#f2a516', '#7fb33a', '#d8432c', '#e9d8a6', '#f28482'];
    for (let k = 0; k < 8; k++) {
      const [x, z] = f.F(-L / 2 + 4 + k * (L - 8) / 7, v1 + 3);
      obx(b, x, 0, z, 2.6, 0.9, 1.4, f.a, '#7a5a3a');
      obx(b, x, 0.9, z, 2.4, 0.3, 1.2, f.a, FR[k % FR.length]);
      b.addGeometry(PRIM.box, M(x, 2.5, z, 3, 0.06, 2.2, -f.a), k % 2 ? '#2f6fae' : '#e05a2a');
    }
    // el patio de carga con los camiones y unos carros parqueados (se pueden manejar)
    const ra = Math.atan2(-f.nz, -f.nx);
    for (let k = 0; k < 6; k++) { const [x, z] = f.F(-L / 2 + 6 + k * 3, v1 + 9.5); parkStall(b, x, 0, z, ra); }
    for (let k = 0; k < 2; k++) { const [x, z] = f.F(L / 2 - 6 - k * 4.2, v1 + 10); parkSlot(x, z, ra, { owner: b, type: 'camion' }); }
    for (const u of [-L / 2, 0, L / 2]) { const [x, z] = f.F(u, v1 + 6); lamp(b, gl, x, 0, z, 6); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- el Cementerio del Suburbio ----------
  cementerio(Ce) {
    const g = new THREE.Group(), b = new Builder(), h = this.h;
    this.wallMesh(b, 'cem', '#f1efe8', '#c9c4b6');
    if (Ce.gate) {
      const [x, z, ox, oz] = Ce.gate, tx = -oz, tz = ox, a = Math.atan2(tz, tx);
      for (const s of [-1, 1]) obx(b, x + tx * s * 4.4, 0, z + tz * s * 4.4, 1.4, 5.4, 1.4, a, '#e9e6dc');
      obx(b, x, 5.4, z, 10.2, 1.2, 1.4, a, '#e9e6dc');
      obx(b, x, 6.6, z, 0.4, 2.8, 0.4, a, '#f6f4ee');
      obx(b, x, 7.8, z, 1.7, 0.38, 0.4, a, '#f6f4ee');
      twoSided(g, h, 'CEMENTERIO PADRE ÁNGEL DE MARÍA CANALES', 9, 0.85, { bg: '#2c3b4a', fg: '#ffffff', sub: 'CEMENTERIO DEL SUBURBIO' }, x, 6.0, z, ox, oz, 0.75);
      // floristas a la entrada
      for (const s of [-1, 1]) { const px = x + tx * s * 8 + ox * 3, pz = z + tz * s * 8 + oz * 3; obx(b, px, 0, pz, 2.4, 0.9, 1.2, a, '#7a5a3a'); obx(b, px, 0.9, pz, 2.2, 0.4, 1, a, s > 0 ? '#e63946' : '#ffd23f'); b.addGeometry(PRIM.box, M(px, 2.4, pz, 2.8, 0.06, 2, -a), '#2a9d8f'); }
    }
    // los pabellones de nichos (filas alineadas con el lado más largo), los mausoleos pintados y las cruces
    const ob = orientedBox(Ce.p), a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
    const paths = Ce.paths || [], gaps = Ce.gate ? [[Ce.gate[0], Ce.gate[1]]] : [];
    let n = 0;
    const cap = this.north.lowSpec ? 260 : 520;
    for (let v = -ob.Wd / 2 + 10; v < ob.Wd / 2 - 8 && n < cap; v += 12) {
      for (let u = -ob.L / 2 + 10; u < ob.L / 2 - 8 && n < cap; u += 15) {
        const x = ob.cx + ob.ux * u + nx * v, z = ob.cz + ob.uz * u + nz * v;
        if (!inFlat(x, z, Ce.p) || edgeD(x, z, Ce.p) < 6) continue;
        if (paths.some((s) => segD(x, z, s[0], s[1], s[2], s[3]) < 6)) continue;
        if (gaps.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 16)) continue;
        n++;
        if (n % 4 === 0) {
          // un mausoleo familiar pintado con su techito
          obx(b, x, 0, z, 4, 3, 3.2, a, LOUD[(n / 4) % LOUD.length]);
          obx(b, x, 3, z, 4.6, 0.3, 3.8, a, '#efeae0');
          obx(b, x, 3.3, z, 0.25, 1.2, 0.25, a, '#f6f4ee');
          obx(b, x, 3.9, z, 0.9, 0.2, 0.25, a, '#f6f4ee');
          continue;
        }
        obx(b, x, 0, z, 11, 3.2, 2.2, a, '#e4e0d4');
        obx(b, x, 3.2, z, 11.4, 0.2, 2.6, a, '#b9b3a3');
        for (const s of [-1, 1]) obx(b, x + nx * s * 1.12, 0.3, z + nz * s * 1.12, 10.4, 2.7, 0.04, a, '#f4f1ea');
        if (n % 3 === 1) for (const k of [-3, 3]) { const cx = x + nx * 5.5 + ob.ux * k, cz = z + nz * 5.5 + ob.uz * k; obx(b, cx, 0, cz, 0.12, 1.1, 0.12, a, '#f6f4ee'); obx(b, cx, 0.75, cz, 0.6, 0.1, 0.1, a, '#f6f4ee'); }
      }
    }
    return this.pack(g, b);
  }

  // ---------- el parque polifuncional de Puerto Lisa ----------
  // el edificio va donde el parque tiene más espacio libre, lejos de las canchas y de la piscina de agua
  plPlan(Pl) {
    const p = Pl.p, P = Pl.pitches || [];
    let a = Infinity, b2 = Infinity, c = -Infinity, d = -Infinity;
    for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b2 = Math.min(b2, p[i + 1]); d = Math.max(d, p[i + 1]); }
    const busy = (x, z) => { let m = edgeD(x, z, p); for (const q of P) m = Math.min(m, inFlat(x, z, q.p) ? 0 : edgeD(x, z, q.p)); if (Pl.acuatico) m = Math.min(m, inFlat(x, z, Pl.acuatico) ? 0 : edgeD(x, z, Pl.acuatico)); return m; };
    let best = null;
    for (let x = a + 4; x < c; x += 3) for (let z = b2 + 4; z < d; z += 3) {
      if (!inFlat(x, z, p)) continue;
      const m = busy(x, z);
      if (!best || m > best.m) best = { x, z, m };
    }
    this.plBusy = busy;
    if (!best || best.m < 7) { this.plb = null; return; }
    // el edificio mira hacia la entrada del parque
    const G = Pl.gate || [Pl.c[0], Pl.c[1] + 1, 0, 1];
    let fx = G[0] - best.x, fz = G[1] - best.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    const hw = Math.min(16, best.m * 1.6 - 2), hd = Math.min(7, best.m - 2), tx = -fz, tz = fx, ring = [];
    for (const [u, v] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) ring.push(best.x + u * tx + v * fx, best.z + u * tz + v * fz);
    this.plb = { x: best.x, z: best.z, fx, fz, tx, tz, hw, hd, ring: this.h.ccw(ring) };
  }
  puertolisa(Pl) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    // el edificio polifuncional: dos pisos, con franja celeste y el letrero
    const B = this.plb;
    if (B) {
      addPrism(bw, B.ring, 0, 7.6, '#f4f4f1', '#cfd3d6');
      const F = (u, v) => [B.x + u * B.tx + v * B.fx, B.z + u * B.tz + v * B.fz], a = Math.atan2(B.tz, B.tx);
      for (const y of [3.5, 7.3]) { const [x, z] = F(0, B.hd + 0.06); obx(b, x, y, z, 2 * B.hw, 0.45, 0.12, a, '#38b6e8'); }
      { const [x, z] = F(0, B.hd + 2.2); obx(b, x, 3.2, z, Math.min(10, B.hw), 0.25, 4, a, '#e3e4e2'); for (const s of [-1, 1]) { const [px, pz] = F(s * Math.min(4.6, B.hw / 2 - 0.4), B.hd + 4); b.addGeometry(PRIM.cyl6, M(px, 1.6, pz, 0.25, 3.2, 0.25), '#c4c8cb'); } }
      g.add(h.put(h.sign('POLIFUNCIONAL PUERTO LISA', Math.min(14, 2 * B.hw - 2), 1.1, { bg: '#ffffff', fg: '#0b6e99', sub: 'DASE · MUNICIPIO DE GUAYAQUIL' }), ...this.p3(F(0, B.hd + 0.2), 5.4), B.fx, B.fz));
    }
    // cercas de malla alrededor de cada cancha, con tableros y arcos
    for (const q of Pl.pitches || []) {
      const ob = orientedBox(q.p), a = Math.atan2(ob.uz, ob.ux), nx = -ob.uz, nz = ob.ux;
      for (const su of [-1, 1]) {
        const x = ob.cx + ob.ux * su * (ob.L / 2 - 0.5), z = ob.cz + ob.uz * su * (ob.L / 2 - 0.5);
        if (q.s === 'basketball' || ob.Wd < 16) {
          b.addGeometry(PRIM.cyl6, M(x, 1.6, z, 0.14, 3.2, 0.14), '#3a3f44');
          obx(b, x - ob.ux * su * 0.4, 2.9, z - ob.uz * su * 0.4, 0.08, 1.05, 1.8, a, '#ffffff');
        } else {
          for (const sv of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + nx * sv * 1.5, 1, z + nz * sv * 1.5, 0.1, 2, 0.1), '#ffffff');
          obx(b, x, 1.95, z, 0.1, 0.1, 3, a, '#ffffff');
        }
      }
      // los postes de luz en dos esquinas
      for (const [su, sv] of [[-1, -1], [1, 1]]) { const x = ob.cx + ob.ux * su * (ob.L / 2 + 0.6) + nx * sv * (ob.Wd / 2 + 0.6), z = ob.cz + ob.uz * su * (ob.L / 2 + 0.6) + nz * sv * (ob.Wd / 2 + 0.6); b.addGeometry(PRIM.cyl6, M(x, 4.5, z, 0.2, 9, 0.2), '#6f7a84'); obx(gl, x, 8.9, z, 1, 0.12, 0.3, a, '#fff6dc'); }
    }
    // el parque de agua de los niños: piso celeste, estructura de colores con baldes y chorros
    if (Pl.acuatico) {
      addPrism(b, h.ccw(Pl.acuatico), 0, 0.1, '#7fd3ef', '#8fdaf3', { shade: false });
      const [ax, az] = cen(Pl.acuatico);
      for (const [dx, dz] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) b.addGeometry(PRIM.cyl8, M(ax + dx, 1.8, az + dz, 0.35, 3.6, 0.35), LOUD[(dx > 0 ? 1 : 0) + (dz > 0 ? 2 : 0)]);
      obx(b, ax, 3.6, az, 6, 0.3, 6, 0, '#ffd23f');
      b.addGeometry(PRIM.cone8, M(ax, 4.6, az, 6.4, 1.6, 6.4), '#ef476f');
      for (const dx of [-1.5, 1.5]) b.addGeometry(PRIM.cyl8, M(ax + dx, 4.3, az, 1, 0.9, 1), '#3a86ff');
      for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2; b.addGeometry(PRIM.cyl6, M(ax + Math.cos(t) * 6, 0.6, az + Math.sin(t) * 6, 0.18, 1.1, 0.18), '#06d6a0'); }
    }
    // los juegos infantiles, las máquinas de ejercicio, bancas, árboles y faroles donde haya espacio
    const p = Pl.p;
    let a0 = Infinity, b0 = Infinity, c0 = -Infinity, d0 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { a0 = Math.min(a0, p[i]); c0 = Math.max(c0, p[i]); b0 = Math.min(b0, p[i + 1]); d0 = Math.max(d0, p[i + 1]); }
    let k = 0;
    for (let x = a0 + 5; x < c0; x += 9) for (let z = b0 + 5; z < d0; z += 9) {
      if (!inFlat(x, z, p) || this.plBusy(x, z) < 3.5) continue;
      if (B && Math.hypot(x - B.x, z - B.z) < B.hw + 4) continue;
      k++;
      const t = k % 6;
      if (t === 0) { // columpio
        for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x + s * 1.6, 1.2, z, 0.12, 2.6, 0.12, 0, 0, s * 0.25), '#e63946');
        obx(b, x, 2.35, z, 3.4, 0.12, 0.12, 0, '#e63946');
        for (const s of [-0.7, 0.7]) obx(b, x + s, 0.45, z, 0.5, 0.06, 0.3, 0, '#1d3557');
      } else if (t === 1) { // resbaladera
        obx(b, x - 1.5, 0, z, 1.2, 2, 1.2, 0, '#3a86ff');
        b.addGeometry(PRIM.box, M(x + 0.3, 1.1, z, 3.4, 0.12, 0.9, 0, 0, -0.55), '#ffd23f');
      } else if (t === 2) { // máquinas de ejercicio
        for (const s of [-1, 1]) { b.addGeometry(PRIM.cyl6, M(x + s * 1.2, 0.8, z, 0.14, 1.6, 0.14), '#2a9d8f'); obx(b, x + s * 1.2, 1.5, z, 0.9, 0.08, 0.08, 0, '#2a9d8f'); }
      } else if (t === 3) bench(b, x, 0, z, 0);
      else if (t === 4) tree(b, x, 0, z, 0.8);
      else lamp(b, gl, x, 0, z, 5);
    }
    if (Pl.gate) {
      const [x, z, ox, oz] = Pl.gate;
      this.portal(g, b, x - ox * 1.5, z - oz * 1.5, ox, oz, 'PARQUE PUERTO LISA', 'MUNICIPIO DE GUAYAQUIL', { w: 7, hgt: 3.6, col: '#38b6e8', bg: '#0b6e99' });
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- el estadio de béisbol Yeyo Úraga ----------
  yeyo(Ye) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const [cx, cz] = Ye.c, home = Ye.home || [Ye.p[0], Ye.p[1]];
    // hacia el jardín central
    let dx = cx - home[0], dz = cz - home[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const tx = -dz, tz = dx, a = Math.atan2(dz, dx);
    const H = (u, v) => [home[0] + dx * u + tx * v, home[1] + dz * u + tz * v];
    const B = 27.43, d45 = B / Math.SQRT2;
    const inside = (x, z) => inFlat(x, z, Ye.p);
    // el césped del estadio (más verde que la cancha) y el diamante de tierra
    addPrism(b, h.ccw(Ye.p), 0, 0.06, '#4c9a45', '#4f9e47', { shade: false });
    { const [x, z] = H(d45 * 1.02, 0); b.addGeometry(PRIM.box, M(x, 0.08, z, B + 9, 0.04, B + 9, -a + Math.PI / 4), '#b9875a'); }
    { const [x, z] = H(d45 * 1.02, 0); b.addGeometry(PRIM.box, M(x, 0.1, z, B - 4, 0.04, B - 4, -a + Math.PI / 4), '#4f9e47'); }
    // las bases, el home y el montículo del lanzador
    for (const [u, v] of [[d45, -d45], [2 * d45, 0], [d45, d45]]) { const [x, z] = H(u, v); obx(b, x, 0.1, z, 0.45, 0.1, 0.45, a + Math.PI / 4, '#ffffff'); }
    { const [x, z] = H(0.5, 0); obx(b, x, 0.1, z, 0.45, 0.06, 0.45, a, '#ffffff'); }
    { const [x, z] = H(18.4, 0); b.addGeometry(PRIM.cyl12, M(x, 0.18, z, 5.4, 0.25, 5.4), '#b9875a'); obx(b, x, 0.32, z, 0.6, 0.04, 0.15, a + Math.PI / 2, '#ffffff'); }
    // las líneas de foul hasta la cerca
    for (const s of [-1, 1]) for (let u = 1; u < 110; u += 4) { const [x, z] = H(u * Math.SQRT1_2, s * u * Math.SQRT1_2); if (!inside(x, z)) break; obx(b, x, 0.1, z, 4, 0.02, 0.12, a - s * Math.PI / 4, '#ffffff'); }
    // la cerca de los jardines: por el borde de la cancha lejos del home, verde con anuncios
    const p = Ye.p, n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (Math.hypot(mx - home[0], mz - home[1]) < 35) continue;
      const ea = Math.atan2(bz - az, bx - ax);
      obx(b, mx, 0, mz, L + 0.2, 2.6, 0.3, ea, '#1f5e3a');
      obx(b, mx, 2.6, mz, L + 0.3, 0.12, 0.4, ea, '#f2c14e');
    }
    // el tablero en el jardín central, detrás de la cerca
    { let far = 0, fp = null; for (let i = 0; i < n; i++) { const q = [p[i * 2], p[i * 2 + 1]], d = Math.hypot(q[0] - home[0], q[1] - home[1]); if (d > far) { far = d; fp = q; } }
      if (fp) { const x = fp[0] + dx * 4, z = fp[1] + dz * 4; for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * s * 5, 3.5, z + tz * s * 5, 0.35, 7, 0.35), '#3a3f44'); obx(b, x, 5, z, 13, 4.5, 0.5, Math.atan2(tz, tx), '#16222c');
        g.add(h.put(h.sign('YEYO ÚRAGA', 12, 1.3, { bg: '#16222c', fg: '#ffd23f', sub: 'LOCAL 0 · VISITA 0 · INNING 1' }), x - dx * 0.3, 7.6, z - dz * 0.3, -dx, -dz)); } }
    // las casetas de los equipos a los dos lados del home
    for (const s of [-1, 1]) { const [x, z] = H(10, s * 17); obx(bw, x, 0, z, 12, 2.4, 3, a + s * Math.PI / 4, '#c9ced2'); obx(b, x, 2.4, z, 12.6, 0.25, 3.6, a + s * Math.PI / 4, s > 0 ? '#1d3557' : '#c8102e'); }
    // la malla detrás del home
    { const [x, z] = H(-12, 0); for (const v of [-9, -3, 3, 9]) { const [px, pz] = H(-12 + Math.abs(v) * 0.3, v); b.addGeometry(PRIM.cyl6, M(px, 4, pz, 0.16, 8, 0.16), '#5d666d'); } obx(b, x, 0.4, z, 0.04, 7.4, 18, a, '#7f8a90'); }
    // la tribuna: graderías escalonadas siguiendo el contorno de OSM, la cubierta y el letrero
    if (Ye.trib) {
      const r = h.ccw(Ye.trib), [tcx, tcz] = cen(Ye.trib);
      const shrink = (k) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(tcx + (r[i] - tcx) * k, tcz + (r[i + 1] - tcz) * k); return o; };
      addPrism(bw, r, 0, 3.2, '#d3d6d8', '#c3c7ca');
      const seat = ['#1d3557', '#c8102e', '#f2c14e'];
      for (let k = 0; k < 3; k++) addPrism(b, shrink(0.86 - k * 0.16), 3.2 + k * 1.6, 4.8 + k * 1.6, '#b8bec3', seat[k]);
      addPrism(b, shrink(1.02), 11.4, 11.8, '#e9ecee', '#e9ecee');
      for (let i = 0; i < r.length; i += 6) b.addGeometry(PRIM.cyl6, M(r[i], 5.7, r[i + 1], 0.3, 11.4, 0.3), '#8f979d');
      // el letrero hacia la calle (lado opuesto al campo)
      let ox = tcx - home[0], oz = tcz - home[1]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      let ext = 0; for (let i = 0; i < Ye.trib.length; i += 2) ext = Math.max(ext, (Ye.trib[i] - tcx) * ox + (Ye.trib[i + 1] - tcz) * oz);
      g.add(h.put(h.sign('ESTADIO DE BÉISBOL YEYO ÚRAGA', 16, 1.6, { bg: '#1d3557', fg: '#ffffff', sub: 'GUAYAQUIL' }), tcx + ox * (ext + 0.4), 8.4, tcz + oz * (ext + 0.4), ox, oz));
    }
    // las torres de luz: cuatro en los jardines y dos junto a la tribuna
    for (const [u, v] of [[55, -62], [105, -28], [105, 28], [55, 62], [-6, -32], [-6, 32]]) {
      let [x, z] = H(u, v);
      // si cae fuera del terreno, se arrima hacia el home hasta quedar justo detrás de la cerca
      for (let k = 0; k < 20 && !inside(x, z) && u > 0; k++) { x -= dx * 4; z -= dz * 4; }
      b.addGeometry(PRIM.cyl8, M(x, 13, z, 0.9, 26, 0.9), '#7c858c');
      obx(b, x, 26, z, 5, 2.6, 0.6, Math.atan2(cz - z, cx - x) + Math.PI / 2, '#4a5259');
      obx(gl, x + (cx - x) * 0.01, 26.2, z + (cz - z) * 0.01, 4.6, 2.2, 0.2, Math.atan2(cz - z, cx - x) + Math.PI / 2, '#fffbe8');
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- La 18 ----------
  // dos hileras de locales de dos pisos a los lados del callejón, con el portón en cada punta
  la18Plan(La) {
    const [ax, az, bx, bz] = La.axis, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
    // qué tan ancho es el lote a cada lado del eje (mitad del ancho del contorno de OSM)
    const p = La.p;
    let wm = 0, wp = 0;
    for (let i = 0; i < p.length; i += 2) { const d = (p[i] - ax) * nx + (p[i + 1] - az) * nz; wm = Math.min(wm, d); wp = Math.max(wp, d); }
    const half = 3.2, depth = [Math.max(5, -wm - half - 0.5), Math.max(5, wp - half - 0.5)].map((d) => Math.min(d, 10));
    const F = (u, v) => [ax + ux * u + nx * v, az + uz * u + nz * v];
    const rows = [];
    for (const [i, s] of [-1, 1].entries()) {
      const v0 = s * half, v1 = s * (half + depth[i]), r = [];
      for (const [u, v] of [[3, v0], [L - 3, v0], [L - 3, v1], [3, v1]]) r.push(...F(u, v));
      rows.push(r);
    }
    this.l18 = { ax, az, ux, uz, nx, nz, L, half, depth, F, rows };
  }
  la18(s) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h, Q = this.l18;
    const { L, half, depth, F, nx, nz, ux, uz } = Q, a = Math.atan2(uz, ux);
    let k = 0;
    for (const [i, side] of [-1, 1].entries()) {
      const d = depth[i];
      // los locales: de 7 a 10 m de frente, de dos pisos, cada uno de su color, con la puerta, un balcón y el letrero de neón
      for (let u = 3; u < L - 5; ) {
        const wdt = Math.min(7 + ((k * 37) % 4), L - 3 - u);
        if (wdt < 4) break;
        const H = 6.2 + (k % 3) * 0.6, col = k % 2 ? LOUD[k % LOUD.length] : HOUSE[k % HOUSE.length];
        const r = []; for (const [uu, vv] of [[u, side * half], [u + wdt, side * half], [u + wdt, side * (half + d)], [u, side * (half + d)]]) r.push(...F(uu, vv));
        addPrism(bw, h.ccw(r), 0, H, col, '#9a9ea2');
        const fu = u + wdt / 2, fv = side * (half - 0.08);
        // la puerta y la ventana con reja
        { const [x, z] = F(fu - wdt * 0.2, fv); obx(b, x, 0, z, 1.4, 2.3, 0.08, a, '#2b1d1a'); }
        { const [x, z] = F(fu + wdt * 0.2, fv); obx(b, x, 0.9, z, 1.8, 1.3, 0.08, a, '#1a1c20'); for (let q = -2; q <= 2; q++) obx(b, x + ux * q * 0.36 - nx * side * 0.05, 0.9, z + uz * q * 0.36 - nz * side * 0.05, 0.05, 1.3, 0.05, a, '#8a9096'); }
        // el balcón del segundo piso
        { const [x, z] = F(fu, side * (half - 0.7)); obx(b, x, 3.1, z, wdt * 0.7, 0.15, 1.3, a, '#d8d4cc'); obx(b, x - nx * side * 0.6, 3.25, z - nz * side * 0.6, wdt * 0.7, 0.9, 0.06, a, '#3a3f44'); }
        // el letrero y su marco de neón (se prende de noche)
        const name = BARES[k % BARES.length], ne = NEON[k % NEON.length], sw = Math.min(wdt - 1, 5.4);
        { const [x, z] = F(fu, side * (half - 0.15)); g.add(h.put(h.sign(name, sw, 0.75, { bg: '#16121c', fg: ne }), x, 2.75, z, -nx * side, -nz * side));
          const [x2, z2] = F(fu, side * (half - 0.12)); obx(gl, x2, 2.3, z2, sw + 0.2, 0.07, 0.07, a, ne); obx(gl, x2, 3.15, z2, sw + 0.2, 0.07, 0.07, a, ne); }
        // un foco de color sobre la puerta
        { const [x, z] = F(fu - wdt * 0.2, side * (half - 0.25)); gl.addGeometry(PRIM.sphere, M(x, 2.55, z, 0.28, 0.28, 0.28), ne); }
        u += wdt + 0.2; k++;
      }
    }
    // los portones de las dos puntas con el letrero LA 18 y el arco de luces
    for (const [u, o] of [[1.2, -1], [L - 1.2, 1]]) {
      const [x, z] = F(u, 0), ox = ux * o, oz = uz * o, tx = -oz, tz = ox, ta = Math.atan2(tz, tx);
      for (const s2 of [-1, 1]) obx(b, x + tx * s2 * (half + 0.3), 0, z + tz * s2 * (half + 0.3), 0.8, 4.6, 0.8, ta, '#3a3f44');
      obx(b, x, 4.6, z, 2 * half + 1.4, 0.8, 0.6, ta, '#3a3f44');
      twoSided(g, h, 'LA 18', 2 * half - 0.6, 0.7, { bg: '#16121c', fg: '#ff2d6f', sub: 'CALLE SALINAS' }, x, 5.0, z, ox, oz, 0.35);
      // el portón de reja, abierto contra la pared
      for (const s2 of [-1, 1]) { const px = x + tx * s2 * (half - 0.2) - ox * 1.6, pz = z + tz * s2 * (half - 0.2) - oz * 1.6; obx(b, px, 0, pz, 0.06, 3.4, 3, ta, '#4b5359'); }
      for (let q = 0; q < 7; q++) { const t = q / 6, px = x + tx * (t - 0.5) * (2 * half), pz = z + tz * (t - 0.5) * (2 * half); gl.addGeometry(PRIM.sphere, M(px, 4.4 + Math.sin(t * Math.PI) * 0.3, pz, 0.22, 0.22, 0.22), NEON[q % NEON.length]); }
    }
    // los focos colgados a lo largo del callejón
    for (let u = 8; u < L - 6; u += 9) { const [x, z] = F(u, 0); obx(b, x, 5.2, z, 0.03, 0.03, 2 * half, a, '#2b2b2b'); gl.addGeometry(PRIM.sphere, M(x, 5.0, z, 0.3, 0.3, 0.3), '#fff1c8'); }
    return this.pack(g, b, bw, gl);
  }
}
