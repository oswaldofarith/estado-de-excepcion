// El resto de Durán: El Recreo y la vía a Yaguachi hasta el Redondel La Toma (arte original, formas simplificadas,
// letreros con el nombre y sin logotipos). La cantera del Cerro Grande (bancos de roca sobre el cerro, volquetas que se
// manejan, la excavadora y la trituradora en el patio); los parqueaderos de Plaza Tía, Plaza Río Durán, el mercado, el
// centro de salud y la UBE con carros que se toman con E; los puestos de fruta del Mercado Municipal Mariana de Jesús; la
// entrada del complejo acuático Roquetas del Mar; el galpón de la planta de La Vienesa; el letrero del Redondel La Toma; y
// los letreros de bienvenida de las etapas de El Recreo y las urbanizaciones. Las calles, las casas y los edificios de OSM
// los pone el relleno (pipeline/build-chunks.mjs) y el cerro build-terrain.mjs. Los contornos vienen de
// pipeline/recreo.mjs (data/places.json → recreo). Como en north.js, cada lugar se arma al acercarse y se libera al
// alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { parkStall, parkSlot } from './parked.js';
import { obx, frame, palm, tree, lamp, twoSided } from './oeste.js';

const inFlat = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const ringR = (f, c) => { let r = 0; for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] - c[0], f[i + 1] - c[1])); return r; };
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const BLUE = '#1d5f8a';
const FRUIT = ['#e63946', '#f4a261', '#e9c46a', '#3bb273', '#ffb703', '#8ac926'];

// los lugares con nombre: título, descripción, claves ?en=, nombre corto, letrero [texto, subtítulo, color]
const LD = {
  mercadorecreo: ['Mercado Municipal Mariana de Jesús', 'El mercado municipal de El Recreo, en la 5ta etapa junto al parque y a la liga de béisbol: puestos de frutas, verduras, mariscos y comidas, y afuera los puestos de la vereda y las camionetas que descargan. (El edificio sigue el contorno de OpenStreetMap; los puestos de afuera son aproximados.)', ['mercadorecreo', 'mercadomarianadejesus', 'mercadodelrecreo', 'marianadejesus'], 'Mercado Mariana de Jesús', ['MERCADO MUNICIPAL', 'MARIANA DE JESÚS · EL RECREO', '#2a7d4f']],
  sanjuanxxiii: ['Parroquia San Juan XXIII', 'La parroquia católica San Juan XXIII de El Recreo, en la Av. General C. Aguirre T., la iglesia grande del sector. (El templo sigue el contorno de OpenStreetMap.)', ['sanjuanxxiii', 'parroquiasanjuanxxiii', 'iglesiasanjuanxxiii', 'iglesiadelrecreo'], 'San Juan XXIII'],
  centrosaludrecreo: ['Centro de Salud Tipo C Recreo II', 'El centro de salud del Ministerio de Salud en El Recreo (tipo C: consulta, emergencia, partos y laboratorio), junto a la Unidad de Policía Comunitaria y la Unidad Judicial. (El lote sigue OpenStreetMap; el parqueadero es aproximado.)', ['centrosaludrecreo', 'centrodesaludrecreo', 'subcentrorecreo', 'msprecreo'], 'Centro de Salud Recreo', ['CENTRO DE SALUD', 'TIPO C · RECREO II', '#1d6fa5']],
  ligabeisbol: ['Liga Infantil de Béisbol de El Recreo', 'La escuela y liga infantil de béisbol de Fedeguayas en El Recreo, junto al mercado: el diamante de césped donde entrenan los chicos de Durán.', ['ligabeisbol', 'beisbolrecreo', 'ligadebeisbol', 'diamanterecreo'], 'Liga de béisbol'],
  ube: ['Universidad Bolivariana del Ecuador (UBE)', 'El campus de la Universidad Bolivariana del Ecuador, al norte de la vía a Yaguachi a la entrada de El Recreo. (El campus sigue OpenStreetMap; el parqueadero es aproximado.)', ['ube', 'universidadbolivariana', 'universidadbolivarianadelecuador'], 'UBE', ['UNIVERSIDAD BOLIVARIANA', 'DEL ECUADOR · DURÁN', '#7a1f2b']],
  plazatiarecreo: ['Plaza Tía Recreo', 'El centro comercial de El Recreo, en la vía a Yaguachi frente a la 4ta etapa: el supermercado, los locales y el parqueadero, junto a la gasolinera. (El edificio sigue OpenStreetMap; el parqueadero es aproximado.)', ['plazatiarecreo', 'tiarecreo', 'plazatiaduran'], 'Plaza Tía Recreo', ['PLAZA TÍA', 'EL RECREO', '#c1272d']],
  plazarioduran: ['Plaza Río Durán', 'La plaza comercial de la vía a Yaguachi pasando El Recreo, con dos supermercados, locales y la gasolinera al lado. (El edificio sigue OpenStreetMap; el parqueadero es aproximado.)', ['plazarioduran', 'rioduran', 'plazario'], 'Plaza Río Durán', ['PLAZA RÍO DURÁN', 'VÍA A YAGUACHI', '#1d5f8a']],
  roquetas: ['Complejo Acuático Roquetas del Mar', 'El complejo deportivo y acuático Roquetas del Mar, en la vía a Yaguachi: varias piscinas, canchas y la entrada con su letrero. (Las piscinas siguen OpenStreetMap; el muro y la entrada son aproximados.)', ['roquetas', 'roquetasdelmar', 'complejoroquetas', 'piscinasroquetas'], 'Roquetas del Mar'],
  lavienesa: ['Planta de La Vienesa', 'La planta de embutidos La Vienesa, en la vía a Yaguachi: el galpón de la fábrica, el patio y los camiones de reparto. (OSM trae el lote pero no el edificio: el galpón es aproximado.)', ['lavienesa', 'plantalavienesa', 'embutidoslavienesa'], 'La Vienesa'],
  parquerecreo5: ['Parque de la 5ta etapa de El Recreo', 'El parque municipal de la 5ta etapa de El Recreo, frente al mercado.', ['parquerecreo5', 'parquequintaetapa'], 'Parque 5ta etapa'],
  parquelafamilia: ['Parque La Familia', 'El parque municipal La Familia, en la 4ta etapa de El Recreo, detrás de Plaza Tía: juegos, canchas y bancas.', ['parquelafamilia', 'parquedelafamilia', 'parquerecreo4'], 'Parque La Familia'],
  sanalfonso: ['Iglesia San Alfonso María de Ligorio', 'La iglesia católica San Alfonso María de Ligorio, en la calle K de la 4ta etapa de El Recreo.', ['sanalfonso', 'iglesiasanalfonso', 'sanalfonsomariadeligorio'], 'San Alfonso'],
  parque28deagosto: ['Parque de la Coop. 28 de Agosto', 'El parque de la cooperativa 28 de Agosto, al oeste de El Recreo.', ['parque28deagosto', 'coop28deagosto'], 'Parque 28 de Agosto'],
};
const BD = {
  elrecreo: 'El Recreo, el sector más grande de Durán, al norte de la vía a Yaguachi: cinco etapas de casas de bloque de uno y dos pisos, el mercado Mariana de Jesús, la parroquia San Juan XXIII y el comercio de la Av. General C. Aguirre T.',
  recreo1: 'La 1ra etapa de El Recreo, la más vieja, junto a la Av. Laurice Antón de Salem y la UBE.',
  recreo2: 'La 2da etapa de El Recreo, alrededor del centro de salud y la parroquia San Juan XXIII.',
  recreo4: 'La 4ta etapa de El Recreo, detrás de Plaza Tía, con el parque La Familia y la iglesia San Alfonso.',
  recreo5: 'La 5ta etapa de El Recreo, con el mercado Mariana de Jesús, su parque y la liga de béisbol.',
  ciudaddoral: 'La urbanización Ciudad Doral, entre El Recreo y Panorama, a la entrada de la vía a Yaguachi.',
  grancolonia: 'La ciudadela Gran Colonia, al fondo de la vía a Yaguachi casi en el Redondel La Toma: calles de casas de dos pisos.',
  villahermosa: 'La urbanización Villa Hermosa, junto a Gran Colonia, cerca del Redondel La Toma.',
  villasdesantay: 'La urbanización Villas de Santay, de departamentos, al sur de Villa Hermosa.',
  casablanca: 'La urbanización CasaBlanca, al norte de la vía a Yaguachi antes del Redondel La Toma.',
};

export class Recreo {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.recreo) || {};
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

    // ---------- el Cerro Grande y su cantera ----------
    const Q = S.cantera;
    if (Q) {
      w.treeClear.push({ x: Q.patio[0], z: Q.patio[1], r: 30 });
      info('rc-cerrogrande', 'Cerro Grande', 'El Cerro Grande, en la vía a Yaguachi pasando El Recreo: unos 80 m de roca que la concesión minera Cerro Grande explota como cantera. Desde arriba se ven El Recreo, la vía y los arrozales de Yaguachi. (La altura sale del modelo de elevación; los bancos de la cantera, las máquinas y el patio son aproximados.)', Q.cima[0], Q.cima[1], 320, { short: 'Cerro Grande', big: true });
      north.site('rc-cantera', Q.c[0], Q.c[1], 420, () => this.cantera(Q));
      pos(['cerrogrande', 'canteracerrogrande', 'canteradelrecreo', 'canteraduran2'], sp.cerrogrande, Q.cima);
      pos(['cimacerrogrande', 'cimadelcerrogrande'], sp.cimacerrogrande, Q.cima);
      // la cima: se llega arriba, mirando hacia el patio de la cantera y la vía
      for (const k of ['cimacerrogrande', 'cimadelcerrogrande']) (lm.exact = lm.exact || {})[k] = { x: Q.cima[0], z: Q.cima[1], face: { x: Q.patio[0], z: Q.patio[1] } };
      // sin árboles sobre la roca pelada de la cantera
      for (let x = Math.floor(Math.min(...Q.p.filter((_, i) => i % 2 === 0)) / 30) * 30; x <= Math.max(...Q.p.filter((_, i) => i % 2 === 0)); x += 30)
        for (let z = Math.floor(Math.min(...Q.p.filter((_, i) => i % 2)) / 30) * 30; z <= Math.max(...Q.p.filter((_, i) => i % 2)); z += 30)
          if (inFlat(x, z, Q.p) && heightAt(x, z) > 6) w.treeClear.push({ x, z, r: 22 });
    }

    // ---------- el Redondel La Toma: el fin del cantón ----------
    const T = S.toma;
    if (T) {
      info('rc-latoma', 'Redondel La Toma', 'El redondel de La Toma, en la vía a Yaguachi: aquí la E49 sale del cantón Durán hacia San Jacinto de Yaguachi. Es el límite del mapa por el este. (El límite sale de OpenStreetMap; el letrero es del juego.)', T.c[0], T.c[1], 90, { short: 'Redondel La Toma', big: true });
      site('rc-latoma', T.c[0], T.c[1], 60, () => this.toma(T));
      pos(['latoma', 'redondellatoma', 'redondeldelatoma', 'limiteduran', 'viaayaguachi'], sp.latoma, T.c);
    }

    // ---------- los lugares con nombre ----------
    for (const [k, L] of Object.entries(S.lugares || {})) {
      const d = LD[k];
      if (!d) continue;
      const r = L.p ? Math.min(ringR(L.p, L.c), 300) : 60;
      info('rc-' + k, d[0], d[1], L.c[0], L.c[1], r, { short: d[3] });
      pos(d[2], sp[k], L.c, k);
      if (d[4] || (L.stalls && L.stalls.length)) site('rc-' + k, L.c[0], L.c[1], Math.min(r, 160) + 40, () => this.frente(k, L, d[4]));
    }
    if (S.lugares && S.lugares.roquetas) {
      const L = S.lugares.roquetas;
      this.walls(L.p, L.gate ? [[L.gate[0], L.gate[1]]] : [], 'roquetas', 2.2);
      site('rc-roquetas-portal', L.c[0], L.c[1], 140, () => this.roquetas(L));
    }
    if (S.lugares && S.lugares.lavienesa) {
      const L = S.lugares.lavienesa, f = frame(L.p, L.gate ? [L.gate[2], L.gate[3]] : null);
      this.vf = f;
      // el galpón: sólido
      this.solidOnce('vienesa', h.ccw(f.rect(...this.galpon(f))));
      this.walls(L.p, L.gate ? [[L.gate[0], L.gate[1]]] : [], 'vienesa', 2.2);
      site('rc-vienesa', f.cx, f.cz, 140, () => this.vienesa(L, f));
    }

    // ---------- los barrios: nombre, ?en= y el letrero de bienvenida ----------
    for (const B of S.barrios) {
      info('rc-barrio-' + B.k, B.n, BD[B.k] || B.n + ', en Durán.', B.c[0], B.c[1], B.r, { short: B.n, big: B.r >= 600 });
      pos([B.k, ...(B.alias || [])], B.at);
      if (B.sign) north.site('rc-s-' + B.k, B.sign[0], B.sign[1], 12, () => { const g = this.welcome(B); g.position.y = heightAt(B.sign[0], B.sign[1]); return g; });
    }
  }

  // el galpón de La Vienesa en el lote (u a lo largo del frente, v hacia la calle): al fondo, dejando el patio adelante
  galpon(f) {
    const u = Math.min(30, f.L * 0.3), v1 = Math.min(f.D / 2 - 30, 18), v0 = Math.max(-f.D / 2 + 12, v1 - 55);
    return [-u, u, v0, v1];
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
  // los muros se dibujan relativos a y0 (la base del grupo)
  wallMesh(b, key, col, cap, y0 = 0) {
    const W = this._walls && this._walls[key];
    if (!W) return;
    for (const [x0, z0, x1, z1] of W.segs) {
      const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
      obx(b, (x0 + x1) / 2, y0, (z0 + z1) / 2, L + 0.2, W.hgt, 0.25, a, col);
      if (cap) obx(b, (x0 + x1) / 2, y0 + W.hgt, (z0 + z1) / 2, L + 0.3, 0.15, 0.4, a, cap);
    }
  }
  // un letrero de poste alto junto a la calle, de cara a (ox, oz) y legible de los dos lados
  pylon(g, b, x, z, ox, oz, text, sub, bg, hgt = 6.5, w = 6) {
    const tx = -oz, tz = ox;
    for (const s of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + tx * s * (w / 2 - 0.4), hgt / 2, z + tz * s * (w / 2 - 0.4), 0.2, hgt, 0.2), '#4a4f55');
    obx(b, x, hgt - 1.8, z, w, 2.2, 0.3, Math.atan2(tz, tx), '#f2efe6');
    twoSided(g, this.h, text, w - 0.4, 1.3, { bg, fg: '#ffffff', sub }, x, hgt - 0.7, z, ox, oz, 0.18);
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

  // ---------- el frente de un lugar: el letrero de poste y el parqueadero con carros que se manejan ----------
  // (el grupo va a la altura del centro del lugar; todo es plano en El Recreo)
  frente(k, L, sign) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const G = L.gate;
    if (sign && G) {
      // dentro del lote, a un costado de la entrada, de cara a la calle
      // en un lote (el parqueadero adentro) va dentro del lote; frente a un edificio, en la vereda
      const [gx, gz, ox, oz] = G, big = k.startsWith('plaza'), v = L.lote ? -1.5 : 2;
      this.pylon(g, b, gx + ox * v - oz * 8, gz + oz * v + ox * 8, ox, oz, sign[0], sign[1], sign[2], big ? 8 : 6, big ? 7 : 6);
    }
    // el parqueadero: el piso, el tope y el carro de verdad (parked.js) en cada puesto, y faroles
    (L.stalls || []).forEach(([x, z, a], i) => {
      obx(b, x, 0.02, z, 5.6, 0.04, 2.8, a, '#5d6266');
      parkStall(b, x, 0, z, a);
      if (i % 5 === 2) lamp(b, gl, x + Math.cos(a) * 3.6, 0, z + Math.sin(a) * 3.6, 6);
    });
    // los puestos de fruta en la vereda del mercado y la camioneta que descarga (se toma con E)
    if (k === 'mercadorecreo' && G) {
      const [gx, gz, ox, oz] = G, tx = -oz, tz = ox, a = Math.atan2(tz, tx);
      let seed = hashStr(k);
      const R = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return seed / 4294967296; };
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const x = gx + ox * 1.6 + tx * i * 3.4, z = gz + oz * 1.6 + tz * i * 3.4;
        obx(b, x, 0, z, 2.6, 0.9, 1.3, a, '#8a6a4a');
        for (let f = 0; f < 4; f++) b.addGeometry(PRIM.ico, M(x + tx * (f - 1.5) * 0.6, 1.0, z + tz * (f - 1.5) * 0.6, 0.5, 0.3, 0.5, f), FRUIT[Math.floor(R() * FRUIT.length)]);
        b.addGeometry(PRIM.cyl6, M(x, 1.2, z, 0.06, 2.4, 0.06), '#6b6f73');
        b.addGeometry(PRIM.cone8, M(x, 2.5, z, 3.2, 0.6, 3.2), i % 2 ? '#e63946' : '#2a9d8f');
      }
      parkSlot(gx - ox * 4 + tx * 14, gz - oz * 4 + tz * 14, a, { owner: b, type: 'blanca' });
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- la entrada de Roquetas del Mar: el muro, el portal con su letrero y las palmas ----------
  roquetas(L) {
    const g = new THREE.Group(), b = new Builder();
    this.wallMesh(b, 'roquetas', '#e8e2d2', '#2a9db8');
    if (L.gate) {
      const [gx, gz, ox, oz] = L.gate, tx = -oz, tz = ox;
      const x = gx - ox * 1.2, z = gz - oz * 1.2, wd = 8, hgt = 4.6;
      for (const s of [-1, 1]) obx(b, x + tx * s * (wd / 2), 0, z + tz * s * (wd / 2), 1.2, hgt, 1.2, Math.atan2(tz, tx), '#2a9db8');
      obx(b, x, hgt, z, wd + 1.4, 1.2, 1.2, Math.atan2(tz, tx), '#2a9db8');
      twoSided(g, this.h, 'ROQUETAS DEL MAR', wd, 0.95, { bg: '#2a9db8', fg: '#ffffff', sub: 'COMPLEJO ACUÁTICO' }, x, hgt + 0.6, z, ox, oz, 0.65);
      for (const s of [-1, 1]) palm(b, x + tx * s * 8 - ox * 3, 0, z + tz * s * 8 - oz * 3, 0.9);
    }
    return this.pack(g, b);
  }

  // ---------- la planta de La Vienesa: el galpón, el patio y los camiones ----------
  vienesa(L, f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    this.wallMesh(b, 'vienesa', '#d9d4c7', '#8f2d2d');
    const [u0, u1, v0, v1] = this.galpon(f);
    const [x, z] = f.F((u0 + u1) / 2, (v0 + v1) / 2), Lg = u1 - u0, Dg = v1 - v0, half = Dg / 2;
    obx(b, x, 0, z, Lg, 8, Dg, f.a, '#e8e5de');
    // el techo de dos aguas, de lámina: sube 2,2 m del alero a la cumbrera
    const t = Math.atan2(2.2, half), dep = half / Math.cos(t) + 0.8;
    b.addGeometry(PRIM.box, M(x + f.nx * half / 2, 9.15, z + f.nz * half / 2, Lg + 1, 0.25, dep, -f.a, -t, 0), '#9aa3a8');
    b.addGeometry(PRIM.box, M(x - f.nx * half / 2, 9.15, z - f.nz * half / 2, Lg + 1, 0.25, dep, -f.a, t, 0), '#9aa3a8');
    // las puertas de carga hacia el patio
    for (let k = -1; k <= 1; k++) { const [dx, dz] = f.F((u0 + u1) / 2 + k * 12, v1 + 0.05); obx(b, dx, 0, dz, 5, 5, 0.15, f.a, '#5d666d'); }
    { const [sx, sz] = f.F((u0 + u1) / 2, v1 + 0.2); g.add(this.h.put(this.h.sign('LA VIENESA', 9, 1.1, { bg: '#8f2d2d', fg: '#ffffff', sub: 'PLANTA DE EMBUTIDOS' }), sx, 6.4, sz, f.nx, f.nz)); }
    // el patio de maniobras y los camiones de reparto (se toman con E)
    { const [px, pz] = f.F((u0 + u1) / 2, (v1 + f.D / 2 - 4) / 2); obx(b, px, 0.02, pz, Lg + 8, 0.04, Math.max(8, f.D / 2 - 4 - v1), f.a, '#6f7377'); }
    for (let k = -1; k <= 1; k += 2) { const [tx2, tz2] = f.F((u0 + u1) / 2 + k * 12, v1 + 8); parkSlot(tx2, tz2, Math.atan2(f.nz, f.nx), { owner: b, type: 'camion' }); }
    { const [lx, lz] = f.F(u1 + 4, v1 + 4); lamp(b, gl, lx, 0, lz, 7); }
    for (let u = -f.L / 2 + 6; u < f.L / 2 - 4; u += 14) { const [tx2, tz2] = f.F(u, -f.D / 2 + 3); tree(b, tx2, 0, tz2, 0.9); }
    return this.pack(g, b, null, gl);
  }

  // ---------- el Redondel La Toma: el césped del centro y el letrero ----------
  toma(T) {
    const g = new THREE.Group(), b = new Builder();
    const [cx, cz] = T.c, rin = Math.max(4, T.r - 7);
    b.addGeometry(PRIM.cyl16, M(cx, 0.12, cz, rin * 2, 0.24, rin * 2), '#6f9e4a');
    b.addGeometry(PRIM.cyl16, M(cx, 0.06, cz, rin * 2 + 0.6, 0.12, rin * 2 + 0.6), '#d9d4c7');
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; palm(b, cx + Math.cos(a) * rin * 0.55, 0.2, cz + Math.sin(a) * rin * 0.55, 0.9); }
    // el letrero en el centro, mirando al oeste (a los que vienen de Durán) y al este
    this.pylon(g, b, cx, cz, -1, 0, 'REDONDEL LA TOMA', 'DURÁN · YAGUACHI', '#2f6b3a', 5.5, 7);
    return this.pack(g, b);
  }

  // ---------- la cantera del Cerro Grande: los bancos de roca sobre el cerro y sus máquinas ----------
  cantera(Q) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const p = Q.p, ST = 10;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    x0 = Math.floor(x0 / ST) * ST; z0 = Math.floor(z0 / ST) * ST;
    const NI = Math.ceil((x1 - x0) / ST), NJ = Math.ceil((z1 - z0) / ST);
    const H = new Float32Array((NI + 1) * (NJ + 1));
    for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) H[j * (NI + 1) + i] = heightAt(x0 + i * ST, z0 + j * ST);
    const hh = (i, j) => H[j * (NI + 1) + i];
    const C1 = new THREE.Color('#d6c6a6'), C2 = new THREE.Color('#bfae8c'), C3 = new THREE.Color('#9c8b6d');
    // la roca pelada solo donde el cerro pasa de 7 m (lo de abajo es la falda, con su monte)
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const cx = x0 + (i + 0.5) * ST, cz = z0 + (j + 0.5) * ST;
      if (!inFlat(cx, cz, p)) continue;
      const a = hh(i, j), bb = hh(i + 1, j), c = hh(i + 1, j + 1), d = hh(i, j + 1);
      if (Math.min(a, bb, c, d) < 7) continue;
      const slope = Math.max(Math.abs(bb - a), Math.abs(d - a), Math.abs(c - bb), Math.abs(c - d)) / ST;
      const band = Math.floor(((a + bb + c + d) / 4) / 6);
      const col = slope > 0.55 ? C3 : band % 2 ? C1 : C2;
      const nx = (a + d - bb - c) / (2 * ST), nz = (a + bb - c - d) / (2 * ST), l = Math.hypot(nx, 1, nz);
      // a ras del cerro: los mismos vértices (cada 5 m) y la misma diagonal que el suelo de los cuadros (world.js), 6 cm
      // encima. Con la roca 35 cm más alta que el relieve que se pisa, a los vehículos se les hundían las llantas.
      const base = b.count, G = ST / 2;
      for (let v = 0; v <= 2; v++) for (let u = 0; u <= 2; u++) {
        const x = x0 + i * ST + u * G, z = z0 + j * ST + v * G;
        b.vert(x, heightAt(x, z) + 0.06, z, nx / l, 1 / l, nz / l, col);
      }
      for (const k of [0, 1, 3, 4]) b.quad(base + k + 1, base + k, base + k + 3, base + k + 4);
    }
    let seed = hashStr(Q.k);
    const R = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return seed / 4294967296; };
    const [px, pz] = Q.patio, py = heightAt(px, pz);
    const dx = Q.cima[0] - px, dz = Q.cima[1] - pz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl, ang = Math.atan2(uz, ux);
    // el patio de carga, de tierra apisonada, con las volquetas (de verdad: se toman con E y se manejan)
    obx(b, px, py, pz, 44, 0.12, 30, ang, '#b9a888');
    for (let k = 0; k < 3; k++) parkSlot(px - uz * (k - 1) * 7 - ux * 6, pz + ux * (k - 1) * 7 - uz * 6, ang + Math.PI, { owner: b, type: 'volqueta' });
    // la excavadora al pie del frente de roca, con el brazo hacia el cerro
    {
      const t = Math.min(dl * 0.35, 120), x = px + ux * t, z = pz + uz * t, y = heightAt(x, z);
      obx(b, x, y, z, 4.5, 1.0, 3.4, ang, '#3b3f44');
      obx(b, x, y + 1.0, z, 3.4, 2.0, 2.8, ang, '#e0a81c');
      obx(b, x - ux * 0.4, y + 3.0, z - uz * 0.4, 1.6, 1.4, 1.6, ang, '#e7b52a');
      b.addGeometry(PRIM.box, M(x + ux * 3.2, y + 3.6, z + uz * 3.2, 5, 0.6, 0.6, -ang, 0, 0.45), '#cf9a14');
      b.addGeometry(PRIM.box, M(x + ux * 5.9, y + 2.2, z + uz * 5.9, 3.4, 0.5, 0.5, -ang, 0, -1.0), '#cf9a14');
      obx(b, x + ux * 6.6, heightAt(x + ux * 6.6, z + uz * 6.6), z + uz * 6.6, 1.3, 1.0, 1.6, ang, '#5b5f64');
      // una volqueta más, cargando junto a la excavadora
      parkSlot(x - uz * 7 + ux * 2, z + ux * 7 + uz * 2, ang + (R() - 0.5) * 0.6, { owner: b, type: 'volqueta' });
    }
    // la trituradora y su banda en el patio, con la pila de piedra triturada
    {
      const x = px + uz * 16, z = pz - ux * 16, y = heightAt(x, z);
      obx(b, x, y, z, 8, 6, 6, ang, '#a9a499');
      b.addGeometry(PRIM.cone4, M(x, y + 7.5, z, 6, 3, 6, -ang + Math.PI / 4, Math.PI), '#8f8a80');
      const bx = x + uz * 16, bz = z - ux * 16;
      b.addGeometry(PRIM.box, M((x + bx) / 2, y + 3.5, (z + bz) / 2, 17, 0.9, 1.4, -Math.atan2(bz - z, bx - x), 0, -0.3), '#8d9399');
      b.addGeometry(PRIM.cone8, M(bx, heightAt(bx, bz) + 3, bz, 11, 6, 11), '#cbc2ab');
      // la caseta del guardián, con el letrero, mirando a la calle
      const cx = px - ux * 12 - uz * 12, cz = pz - uz * 12 + ux * 12, cy = heightAt(cx, cz);
      obx(b, cx, cy, cz, 3.6, 2.6, 3, ang, '#e8e2d2'); obx(b, cx, cy + 2.6, cz, 4.2, 0.25, 3.6, ang, '#6b6f73');
      g.add(this.h.put(this.h.sign('CANTERA CERRO GRANDE', 7, 0.9, { bg: '#7a5a2b', fg: '#ffffff', sub: 'VÍA A YAGUACHI · DURÁN' }), cx - ux * 2.2, cy + 3.6, cz - uz * 2.2, -ux, -uz));
      lamp(b, gl, cx + uz * 3, cy, cz - ux * 3, 5);
    }
    return this.pack(g, b, null, gl);
  }
}
