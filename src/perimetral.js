// La Perimetral norte y la vía a Daule, en arte original (formas simplificadas, letreros con el nombre y sin logotipos):
// el Mall El Fortín, el Hospital Universitario, la Entrada de la 8 (el pórtico sobre la Av. Casuarina y los puestos de
// la esquina) y la zona industrial de la vía a Daule y de Pascuales: cada planta con su portón, garita y letrero, sus
// galpones de techo de lata a dos aguas con las puertas de carga, y según lo que es, tanques de combustible, silos,
// chimeneas o piscinas de tratamiento. Los lotes vienen de OpenStreetMap (data/places.json → peri): donde OSM tiene
// los edificios de la planta se dibujan con el resto de la ciudad y aquí solo se agregan el portón y lo demás.
// Como en samborondon.js, cada lugar se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { ambSpot } from './ambulance.js';
import { rng, cen, pointIn, frame, palm, tree, lamp, parkedCar, flag } from './oeste.js';

const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f', '#c9b28a'];
// galpones: muros claros con una franja de color y el techo de lata
const WALLS = ['#d9d6cf', '#c9cdd1', '#e3ddd0', '#b9c2c8', '#d6cbb5', '#e6e6e1'];
const BANDS = ['#2b5d8a', '#8a2b2b', '#2d6a4f', '#c77d1a', '#5a4a8a', '#3b4a5a'];
const ROOFS = ['#a7afb5', '#8f999f', '#b5b9b4', '#9aa7a0', '#a89f94'];
const STALLS = ['#d64545', '#2f6db5', '#f2c230', '#3f8a4a', '#e8742c', '#7a3fa0'];
const KIND_DESC = {
  tanks: 'los tanques de combustible',
  silos: 'los silos y las bodegas',
  power: 'las chimeneas y la casa de máquinas',
  sub: 'el patio de transformadores',
  water: 'las piscinas de tratamiento',
  cement: 'los silos de cemento',
  shed: 'los galpones y las bodegas',
};
// ?en= de algunas plantas grandes (el resto se ve en el mapa)
const PLANT_KEYS = [[/Pronaca/i, 'pronaca'], [/Acesco/i, 'acesco'], [/Petroecuador/i, 'terminalpascuales'], [/Enrique Garc[ií]a/i, 'centralenriquegarcia'], [/Agripac/i, 'agripac'],
  // la vía a Daule del km 17 al 24
  [/Unilever/i, 'unilever'], [/Ping[uü]ino/i, 'pinguino'], [/RANSA Bod N\S* 1/i, 'ransa'], [/RANSA Bod N\S* 2/i, 'ransa2'], [/Protisa/i, 'protisa'],
  [/^El Rosado$/i, 'elrosadobodega'], [/PEPSICO/i, 'pepsico'], [/Difare/i, 'difare'], [/Indurama|Consenso/i, 'indurama'],
  // la Vía a la Costa del km 10 al peaje
  [/Cargill/i, 'cargill'], [/Electroquil|EnergyQuil/i, 'electroquil'], [/Pinturas Unidas/i, 'pinturasunidas'], [/Terminal Portuario.*Puerto Hondo|\bTPI\b/i, 'tpi'],
  [/Ecuapromar/i, 'ecuapromar'], [/Kobrec/i, 'kobrec'],
  // el sur de Durán (vía Durán–Tambo y vía a Virgen de Fátima)
  [/Balanfarina/i, 'balanfarina'], [/Laquinsa/i, 'laquinsa'], [/Electrolux/i, 'electrolux'], [/\b3M\b/i, 'tresm'], [/Sika/i, 'sika'],
  [/Novoparc/i, 'novoparc'], [/GrandPark|Grand Park/i, 'grandpark'], [/Plastiempaques/i, 'plastiempaques'], [/Corruchecsa/i, 'corruchecsa'], [/OMARSA/i, 'omarsa']];

export class Perimetral {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.peri) || {};
    this.S = S; this.w = w;
    const FR = S.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // main.js pone al jugador 25 m al este y 25 m al sur del punto de ?en=
    const pos = (keys, p) => { for (const k of keys) if (!lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });

    // ---------- Mall El Fortín ----------
    if (S.mall) {
      const f = (this.fmall = frame(S.mall, FR.mall)), fl = frame(S.lots.mall, FR.mall);
      north.solid(h.ccw(S.mall));
      w.treeClear.push({ x: fl.cx, z: fl.cz, r: Math.max(fl.L, fl.D) * 0.6 });
      const r = Math.max(fl.L, fl.D) / 2 + 40;
      info('pe-mall', 'Mall El Fortín', 'El centro comercial de El Fortín junto a la Perimetral, cerca de la Entrada de la 8: dos pisos de locales con el parqueadero al frente.' + ((S.aprox || []).includes('mall') ? ' (OpenStreetMap lo da como punto: el tamaño es aproximado.)' : ''), fl.cx, fl.cz, r, { short: 'Mall El Fortín', big: true });
      north.site('pe-mall', fl.cx, fl.cz, r + 60, () => this.mall(f));
      pos(['mallelfortin', 'malldelfortin', 'mallfortin', 'fortinmall'], this.startAt(f, S.lots.mall, S.mall));
    }
    // ---------- Hospital Universitario ----------
    if (S.hosp) {
      const f = (this.fhosp = frame(S.hosp, FR.hosp)), fl = frame(S.lots.hosp, FR.hosp);
      north.solid(h.ccw(S.hosp));
      w.treeClear.push({ x: fl.cx, z: fl.cz, r: Math.max(fl.L, fl.D) * 0.6 });
      const r = Math.max(fl.L, fl.D) / 2 + 40;
      info('pe-hosp', 'Hospital Universitario de Guayaquil', 'El hospital del km 23 de la Perimetral, junto al mercado de transferencia de víveres: el bloque de hospitalización, la consulta externa y la entrada de emergencia, donde espera la ambulancia.' + ((S.aprox || []).includes('hosp') ? ' (OpenStreetMap lo da como punto: el tamaño es aproximado.)' : ''), fl.cx, fl.cz, r, { short: 'Hospital Universitario', big: true });
      north.site('pe-hosp', fl.cx, fl.cz, r + 60, () => this.hospital(f));
      pos(['hospitaluniversitario', 'universitario'], this.startAt(f, S.lots.hosp, S.hosp));
      const A = S.amb && S.amb.hosp;
      if (A) ambSpot(A.x, A.z, A.h, 'Hospital Universitario');
    }
    // ---------- la Entrada de la 8 ----------
    if (S.ocho) {
      const O = S.ocho;
      info('pe-ocho', 'Entrada de la 8', 'Donde la Av. Casuarina sale de la Perimetral hacia Monte Sinaí: el pórtico sobre la avenida, los puestos de la esquina y el paso de los buses.', O.x, O.z, 180, { short: 'Entrada de la 8', big: true });
      north.site('pe-ocho', O.x, O.z, 140, () => this.ocho(O));
      pos(['entradadela8', 'entradade8', 'laocho', 'casuarina', 'avcasuarina'], [O.x + O.dx * 70, O.z + O.dz * 70]);
    }
    // ---------- la zona industrial ----------
    let sx = 0, sz = 0, sn = 0, cxs = 0, czs = 0, cn = 0, dxs = 0, dzs = 0, dn = 0;
    for (const o of S.ind || []) {
      const lot = o.lot, f = frame(lot, o.f);
      for (const s of o.sh) north.solid(h.ccw(s.p));
      for (const [x, z, r] of o.sp) north.solid(h.ccw(this.octo(x, z, r + 0.3)));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      const r = Math.max(f.L, f.D) / 2;
      north.site('pe-' + o.k, f.cx, f.cz, r + 50, () => this.plant(o, f));
      if (o.n) {
        info('pe-' + o.k, o.n, `Planta de la zona industrial de la ${o.z === 'costa' ? 'Vía a la Costa' : o.z === 'duran' ? 'vía Durán–Tambo' : 'vía a Daule'} (nombre de OpenStreetMap), con ${KIND_DESC[o.kind] || KIND_DESC.shed}.`, f.cx, f.cz, Math.min(r + 20, 260), { short: o.n.length > 26 ? o.n.slice(0, 25) + '…' : o.n });
        if (o.z === 'costa') { cxs += f.cx; czs += f.cz; cn++; } else if (o.z === 'duran') { dxs += f.cx; dzs += f.cz; dn++; } else { sx += f.cx; sz += f.cz; sn++; }
        for (const [re, k] of PLANT_KEYS) if (re.test(o.n)) pos([k], o.gate ? this.gateOut(o, f, 22) : this.edgeOut(lot, f, 15));
      }
    }
    const zi = S.spots && S.spots.zonaindustrial;
    if (sn) info('pe-zona', 'Zona industrial de la vía a Daule', 'Las plantas, bodegas y galpones entre la vía a Daule, la Perimetral y Pascuales: tanques, silos y chimeneas detrás de sus portones.', zi ? zi.x : sx / sn, zi ? zi.z : sz / sn, 900, { short: 'Zona industrial', big: true });
    if (cn) info('pe-zona-costa', 'Industrias de la Vía a la Costa', 'Las plantas y bodegas entre Puerto Hondo y Chongón: alimento para camarón, la termoeléctrica, pinturas, plásticos y bodegas, detrás de sus portones a lo largo de la vía.', cxs / cn, czs / cn, 1200, { short: 'Industrias de la Costa', big: true });
    if (dn) info('pe-zona-duran', 'Zona industrial de Durán', 'Las fábricas y bodegas del sur de Durán, a lo largo de la vía Durán–Tambo y de la vía a Virgen de Fátima: galpones grandes de techo de zinc, silos de balanceado, plásticos, químicos y centros de distribución detrás de sus portones.', dxs / dn, dzs / dn, 1100, { short: 'Zona industrial de Durán', big: true });
    if (S.puente) info('pe-puente', 'Puente Vicente Rocafuerte', 'El puente de Pascuales sobre el río Daule hacia La Aurora, donde la Perimetral se encuentra con la Narcisa de Jesús y la Francisco de Orellana.', S.puente[0], S.puente[1], 160, { short: 'Puente Vicente Rocafuerte' });
    // ?en= de la vía y de los barrios
    const ALIAS = { prosperina: ['laprosperina'], panchojacome: ['franciscojacome', 'panchojacome'], elfortin: ['cooperativaelfortin'], laflorida: ['florida', 'laflorida'],
      puentevicenterocafuerte: ['vicenterocafuerte', 'puentepascuales'], narcisadejesus: ['narcisa', 'autopistanarcisadejesus'], viaadaule: ['viadaule'], perimetral: ['viaperimetral'] };
    for (const [k, p] of Object.entries(S.spots || {})) pos([k, ...(ALIAS[k] || [])], [p.x, p.z]);
  }

  // el punto de ?en=: delante de la fachada, dentro del lote si se puede, y fuera del edificio
  startAt(f, lot, ring) {
    for (const v of [f.D / 2 + 14, f.D / 2 + 9, f.D / 2 + 22, f.D / 2 + 30]) {
      const [x, z] = f.F(0, v);
      if (!pointIn(x, z, ring) && (!lot || pointIn(x, z, lot))) return [x, z];
    }
    return f.F(0, f.D / 2 + 16);
  }
  // delante del portón, hacia la calle (el pipeline ya buscó un punto libre de edificios: o.st)
  // sin portón: desde el centro hacia el frente hasta salir del lote, y unos metros más
  edgeOut(lot, f, d) { let v = 0; while (v < f.D && pointIn(...f.F(0, v), lot)) v += 4; return f.F(0, v + d); }
  gateOut(o, f, d) { if (o.st) return o.st; const [fx, fz] = o.f; return [o.gate[0] + fx * d, o.gate[1] + fz * d]; }
  octo(x, z, r) { const o = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; o.push(x + Math.cos(a) * r, z + Math.sin(a) * r); } return o; }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  pack(g, b, bw, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    for (const [text, wd, ht, opts, x, y, z, nx, nz] of this.signs) g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, nx, nz));
    this.signs = [];
    return g;
  }
  get signs() { return (this._signs = this._signs || []); }
  set signs(v) { this._signs = v; }
  sign2(f, text, wd, ht, opts, u, v, y, back = false) {
    const [x, z] = f.F(u, v), s = back ? -1 : 1;
    this.signs.push([text, wd, ht, opts, x, y, z, f.nx * s, f.nz * s]);
  }
  base(f) { return Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2)))); }
  cars(f, y, b, lot, ring, seed, n) {
    const r = rng(seed);
    let k = 0;
    for (const v of [f.D / 2 + 9, f.D / 2 + 15, f.D / 2 + 21]) for (let u = -f.L / 2 + 4; u < f.L / 2 - 3 && k < n; u += 3.1) {
      if (r() < 0.45) continue;
      const [x, z] = f.F(u, v);
      if ((lot && !pointIn(x, z, lot)) || pointIn(x, z, ring)) continue;
      parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, CARS[Math.floor(r() * CARS.length)]);
      k++;
    }
  }

  // ---------- Mall El Fortín: dos pisos de vitrinas, la marquesina, el remate con el nombre y el alero ----------
  mall(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = this.base(f), L = f.L, v = f.D / 2, H = 11, TRIM = '#1f6f8b', WALL = '#efe7da', GLASS = '#7fa9c6';
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + H, WALL, '#c9c6bf');
    f.box(b, 0, v + 0.06, y + 0.4, L - 2, 3, 0.12, GLASS);
    f.box(b, 0, v + 1.4, y + 3.6, L, 0.35, 2.8, TRIM);
    f.box(b, 0, v + 0.06, y + 4.8, L - 2, 2.6, 0.12, GLASS);
    f.box(b, 0, v + 1.0, y + 7.6, L, 0.3, 2, TRIM);
    // el remate de la fachada y el alero de la entrada
    f.box(b, 0, v - 0.2, y + H, Math.min(L * 0.5, 30), 2.6, 0.6, TRIM);
    f.box(b, 0, v + 2.4, y + 4.4, Math.min(12, L * 0.3), 0.4, 4.8, TRIM);
    for (const s of [-1, 1]) f.box(b, (s * Math.min(12, L * 0.3)) / 2 - s * 0.3, v + 4.4, y, 0.35, 4.4, 0.35, '#e8e6e0');
    for (const s of [-1, 1]) f.box(gl, (s * Math.min(12, L * 0.3)) / 4, v + 2.4, y + 4.3, 0.8, 0.1, 0.8, '#fff1c8');
    this.sign2(f, 'MALL EL FORTÍN', Math.min(L * 0.45, 22), 1.8, { bg: TRIM, fg: '#ffffff', sub: 'CENTRO COMERCIAL' }, 0, v + 0.7, y + H + 1.3);
    // equipos en el techo, palmeras y postes del parqueadero
    const r = rng(17);
    for (let k = 0; k < (this.north.lowSpec ? 2 : 6); k++) f.box(b, (r() - 0.5) * L * 0.6, (r() - 0.5) * f.D * 0.5, y + H, 2.4, 1.3, 1.6, '#bfc3c6');
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const [x, z] = f.F(s * (L / 2 - 3 - k * 9), v + 5.5); palm(b, x, heightAt(x, z), z, 0.85); }
    for (const s of [-1, 1]) { const [x, z] = f.F(s * (L / 2 - 8), v + 19); lamp(b, gl, x, heightAt(x, z), z, 7); }
    this.cars(f, y, b, this.S.lots.mall, this.S.mall, 31, this.north.lowSpec ? 6 : 16);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital Universitario: el bloque de hospitalización, la consulta externa y la emergencia ----------
  hospital(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const y = this.base(f), L = f.L, D = f.D, v = D / 2, TRIM = '#1f7a6d', WALL = '#f2f3f1';
    // consulta externa: dos pisos en todo el lote del edificio
    addPrism(bw, this.h.ccw(f.rect(-L / 2, L / 2, -v, v)), y - 0.3, y + 8, WALL, '#c9ccd0');
    f.box(b, 0, 0, y + 8, L + 0.4, 0.6, D + 0.4, TRIM);
    // el bloque de hospitalización, más alto, hacia el fondo
    const hu = L * 0.6, hv = D * 0.55, top = this.north.lowSpec ? 20 : 23;
    addPrism(bw, this.h.ccw(f.rect(-hu / 2, hu / 2, -v + 1, -v + 1 + hv)), y + 8, y + top, WALL, '#b9bec3');
    f.box(b, 0, -v + 1 + hv / 2, y + top, hu + 0.4, 0.6, hv + 0.4, TRIM);
    for (const hh of [11.4, 14.8, 18.2]) if (hh < top - 1) f.box(b, 0, -v + 1 + hv + 0.1, y + hh, hu, 0.25, 0.3, TRIM);
    f.box(b, 0, v + 0.06, y + 0.4, L - 4, 3, 0.12, '#86a8bd');
    f.box(b, 0, v + 1.4, y + 3.6, Math.min(16, L * 0.4), 0.4, 3, TRIM);
    this.sign2(f, 'HOSPITAL UNIVERSITARIO', Math.min(L * 0.55, 20), 1.6, { bg: TRIM, fg: '#ffffff', sub: 'DE GUAYAQUIL' }, 0, -v + 1 + hv + 0.4, y + top - 2);
    this.sign2(f, 'HOSPITAL UNIVERSITARIO', Math.min(L * 0.4, 12), 1.1, { bg: TRIM, fg: '#ffffff' }, 0, v + 3, y + 4.5);
    for (let k = 0; k < (this.north.lowSpec ? 2 : 5); k++) f.box(b, (k - 2) * 6, -v + 1 + hv / 2, y + top + 0.6, 2.4, 1.4, 1.8, '#bfc3c6');
    // la entrada de emergencia (la ambulancia la pone ambulance.js)
    const A = this.S.amb && this.S.amb.hosp;
    if (A) {
      const ef = frame([A.x - 6, A.z - 4, A.x + 6, A.z - 4, A.x + 6, A.z + 4, A.x - 6, A.z + 4], [Math.cos(A.h), Math.sin(A.h)]);
      const ey = heightAt(A.x, A.z);
      ef.box(b, 0, 0, ey + 4.2, 10, 0.4, 7, '#e9ecef');
      for (const s of [-1, 1]) ef.box(b, s * 4.6, 3.2, ey, 0.35, 4.2, 0.35, '#d0d4d8');
      ef.box(gl, 0, 0, ey + 4.1, 1.2, 0.1, 1.2, '#fff1c8');
      this.sign2(ef, 'EMERGENCIA', 6, 1, { bg: '#c62828', fg: '#ffffff' }, 0, 3.6, ey + 5.2);
    }
    const [fx, fz] = f.F(-L / 2 + 5, v + 7);
    flag(b, fx, heightAt(fx, fz), fz, 10, f.nx, f.nz, 'ec');
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F((k * L) / 5, v + 5); tree(b, x, heightAt(x, z), z, 0.8, '#4f8a3f'); }
    this.cars(f, y, b, this.S.lots.hosp, this.S.hosp, 47, this.north.lowSpec ? 6 : 14);
    return this.pack(g, b, bw, gl);
  }

  // ---------- la Entrada de la 8: el pórtico sobre la Av. Casuarina y los puestos de la esquina ----------
  ocho(O) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const tx = -O.dz, tz = O.dx, half = Math.max(7, O.w / 2 + 2);
    // el pórtico, unos 40 m adentro de la Casuarina
    const px = O.x + O.dx * 40, pz = O.z + O.dz * 40, y = heightAt(px, pz);
    const f = frame([px - tx * half - O.dx, pz - tz * half - O.dz, px + tx * half - O.dx, pz + tz * half - O.dz, px + tx * half + O.dx, pz + tz * half + O.dz, px - tx * half + O.dx, pz - tz * half + O.dz], [O.dx, O.dz]);
    for (const s of [-1, 1]) f.box(b, s * half, 0, y, 1.2, 7.4, 1.2, '#d8d4cc');
    f.box(b, 0, 0, y + 6.4, half * 2 + 1.2, 1.4, 1, '#1d3557');
    this.sign2(f, 'ENTRADA DE LA 8', Math.min(half * 1.6, 16), 1.2, { bg: '#1d3557', fg: '#ffffff', sub: 'AV. CASUARINA' }, 0, 0.55, y + 7.1);
    this.sign2(f, 'ENTRADA DE LA 8', Math.min(half * 1.6, 16), 1.2, { bg: '#1d3557', fg: '#ffffff', sub: 'PERIMETRAL' }, 0, -0.55, y + 7.1, true);
    // puestos con toldo a los dos lados de la Casuarina
    const r = rng(8), n = this.north.lowSpec ? 4 : 10;
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? 1 : -1, d = 18 + Math.floor(k / 2) * 9 + r() * 3;
      const off = half + 4 + r() * 2;
      const x = O.x + O.dx * d + tx * s * off, z = O.z + O.dz * d + tz * s * off, yy = heightAt(x, z);
      const pf = frame([x - 1.5, z - 1.2, x + 1.5, z - 1.2, x + 1.5, z + 1.2, x - 1.5, z + 1.2], [tx * -s, tz * -s]);
      pf.box(b, 0, 0, yy, 2.6, 0.9, 1.4, '#8a6a4a');
      for (const u of [-1.4, 1.4]) for (const vv of [-1, 1]) pf.box(b, u, vv, yy, 0.08, 2.4, 0.08, '#6b6b6b');
      pf.box(b, 0, 0, yy + 2.4, 3.2, 0.08, 2.4, STALLS[Math.floor(r() * STALLS.length)]);
    }
    // la parada de buses de la esquina
    const bx = O.x + O.dx * 12 + tx * (half + 3), bz = O.z + O.dz * 12 + tz * (half + 3), by = heightAt(bx, bz);
    const bf = frame([bx - 3, bz - 1, bx + 3, bz - 1, bx + 3, bz + 1, bx - 3, bz + 1], [-tx, -tz]);
    bf.box(b, 0, -0.6, by + 2.6, 5, 0.15, 2, '#2b5d8a');
    for (const u of [-2.3, 2.3]) bf.box(b, u, -1.3, by, 0.12, 2.6, 0.12, '#9aa3ab');
    bf.box(b, 0, -1.3, by + 0.45, 4, 0.08, 0.5, '#6b5641');
    for (const s of [-1, 1]) { const x = px + tx * s * (half + 2), z = pz + tz * s * (half + 2); lamp(b, gl, x, heightAt(x, z), z, 7); }
    return this.pack(g, b, null, gl);
  }

  // ---------- una planta de la zona industrial ----------
  plant(o, f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
    const low = this.north.lowSpec, r = rng(o.k.length * 97 + o.lot.length);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const wall = pick(WALLS), band = pick(BANDS), roof = pick(ROOFS);
    o.sh.forEach((s, i) => this.shed(s, o, b, bw, gl, wall, band, roof, i === 0 && !!o.n));
    for (const [x, z, rr] of o.sp) this.special(o.kind, x, z, rr, b, gl);
    if (o.kind === 'sub') this.transformers(o, f, b);
    if (o.gate) this.gate(o, b, gl, band);
    return this.pack(g, b, bw, gl);
  }
  // galpón de techo de lata a dos aguas, con la franja de color, las puertas de carga y, en el primero, la oficina
  shed(s, o, b, bw, gl, wall, band, roof, office) {
    const f = frame(s.p, o.f), y = this.base(f), H = s.h, L = f.L, D = f.D, v = D / 2, low = this.north.lowSpec;
    addPrism(b, this.h.ccw(s.p), y - 0.3, y + H, wall, roof, { windows: false });
    f.box(b, 0, 0, y + H - 1.6, L + 0.1, 1.2, D + 0.1, band);
    // el techo: dos aguas a lo largo del galpón (la cumbrera va por el eje largo)
    const along = L >= D, span = along ? D : L, len = (along ? L : D) + 0.8, t = 0.17, rise = (span / 2) * Math.tan(t);
    const [cx, cz] = f.F(0, 0);
    for (const sd of [-1, 1]) {
      const [ox, oz] = along ? [f.nx * sd * span / 4, f.nz * sd * span / 4] : [f.tx * sd * span / 4, f.tz * sd * span / 4];
      const w = span / 2 / Math.cos(t) + 0.5;
      if (along) b.addGeometry(PRIM.box, M(cx + ox, y + H + rise / 2, cz + oz, len, 0.25, w, -f.a, -sd * t), roof);
      else b.addGeometry(PRIM.box, M(cx + ox, y + H + rise / 2, cz + oz, w, 0.25, len, -f.a, 0, -sd * t), roof);
    }
    // los hastiales: el triángulo bajo el techo en las dos puntas, en tres escalones
    for (const e of [-1, 1]) for (let k = 0; k < 3; k++) {
      const ww = span * (1 - (k + 0.5) / 3), hh = rise / 3;
      if (along) f.box(b, e * (L / 2 - 0.1), 0, y + H + k * hh, 0.2, hh, ww, wall);
      else f.box(b, 0, e * (v - 0.1), y + H + k * hh, ww, hh, 0.2, wall);
    }
    // puertas de carga hacia la calle (el lado largo que mira al frente)
    const nDoors = Math.max(1, Math.min(low ? 2 : 4, Math.floor(L / 14)));
    for (let k = 0; k < nDoors; k++) {
      const u = -L / 2 + ((k + 0.5) * L) / nDoors;
      f.box(b, u, v + 0.08, y, 4.4, Math.min(5.2, H - 2.4), 0.14, '#4a5057');
      f.box(gl, u, v + 0.5, y + Math.min(5.6, H - 2), 0.7, 0.12, 0.7, '#fff1c8');
    }
    if (!low) for (let k = 0; k < Math.floor(L / 9); k++) f.box(b, -L / 2 + 4.5 + k * 9, v + 0.06, y + H - 3.4, 3.2, 0.9, 0.1, '#86a8bd');
    if (office) {
      // la oficina de dos pisos pegada al galpón, con ventanas
      const ou = -L / 2 + 6, ring = f.rect(ou - 5, ou + 5, v, v + 6);
      if (pointIn(...cen(ring), o.lot)) {
        addPrism(bw, this.h.ccw(ring), y - 0.3, y + 7, '#eeece6', '#c6c2ba');
        f.box(b, ou, v + 3, y + 7, 10.4, 0.5, 6.4, band);
        this.north.solid(this.h.ccw(ring));
      }
    }
  }
  // tanques, silos, chimeneas, piscinas y silos de cemento
  special(kind, x, z, rr, b, gl) {
    const y = heightAt(x, z), low = this.north.lowSpec;
    const C = (yy, r, h, col, seg = 12) => b.addGeometry(seg > 8 ? PRIM.cyl12 : PRIM.cyl8, M(x, yy + h / 2, z, r * 2, h, r * 2), col);
    if (kind === 'tanks') {
      const h = rr * 1.1;
      C(y, rr + 1.2, 0.6, '#9c9a92');
      C(y, rr, h, '#ecebe6');
      C(y + h * 0.35, rr + 0.05, 0.5, '#c0392b');
      C(y + h, rr * 0.9, 0.5, '#c9c9c4');
      // la escalera de caracol: unos peldaños pegados al costado
      if (!low) for (let k = 0; k < 6; k++) { const a = k * 0.5, hh = (k / 6) * h; b.addGeometry(PRIM.box, M(x + Math.cos(a) * (rr + 0.5), y + hh + 0.5, z + Math.sin(a) * (rr + 0.5), 1.2, 0.15, 0.8, -a), '#6b6b6b'); }
    } else if (kind === 'silos' || kind === 'cement') {
      const h = kind === 'silos' ? 20 + rr : 16 + rr * 2, col = kind === 'silos' ? '#cfd3d6' : '#a19f98';
      C(y, rr, h, col);
      b.addGeometry(PRIM.cone8, M(x, y + h + rr * 0.35, z, rr * 2, rr * 0.7, rr * 2), col);
      b.addGeometry(PRIM.box, M(x, y + h + rr * 0.7 + 0.6, z, 1.2, 1.2, 1.2), '#8a8f94');
      if (kind === 'cement') for (let k = 0; k < 4; k++) { const a = k * (Math.PI / 2); b.addGeometry(PRIM.box, M(x + Math.cos(a) * rr * 0.8, y + 2.5, z + Math.sin(a) * rr * 0.8, 0.4, 5, 0.4), '#6b6b6b'); }
    } else if (kind === 'power') {
      const h = 38;
      C(y, rr, h, '#d8d4cc', 8);
      for (const hh of [h - 3, h - 9]) C(y + hh, rr + 0.05, 2.5, '#c0392b', 8);
      gl.addGeometry(PRIM.box, M(x, y + h + 0.3, z, 0.6, 0.3, 0.6), '#ff4a3a');
    } else if (kind === 'water') {
      C(y, rr, 2.2, '#b9b4a8');
      C(y + 1.9, rr - 0.6, 0.12, '#4f7f6f');
      b.addGeometry(PRIM.box, M(x, y + 2.6, z, rr * 2, 0.3, 0.8), '#8a8f94');
    } else {
      // el tanque de agua elevado de la planta
      for (let k = 0; k < 4; k++) { const a = k * (Math.PI / 2) + 0.785; b.addGeometry(PRIM.box, M(x + Math.cos(a) * rr * 0.7, y + 6, z + Math.sin(a) * rr * 0.7, 0.3, 12, 0.3), '#8a8f94'); }
      C(y + 12, rr, 3.2, '#dcdcd6', 8);
    }
  }
  // el patio de transformadores de una subestación
  transformers(o, f, b) {
    const y = this.base(f), n = this.north.lowSpec ? 4 : 9;
    for (let k = 0; k < n; k++) {
      const u = (((k % 3) - 1) * f.L) / 4, v = ((Math.floor(k / 3) - 1) * f.D) / 4, [x, z] = f.F(u, v);
      if (!pointIn(x, z, o.lot)) continue;
      f.box(b, u, v, heightAt(x, z), 3, 3, 2.2, '#8f979c');
      f.box(b, u, v, heightAt(x, z) + 3, 0.3, 4, 0.3, '#c9cdd1');
    }
  }
  // el portón: dos pilares, la pluma, la garita y el letrero con el nombre
  gate(o, b, gl, band) {
    const [gx, gz] = o.gate, [fx, fz] = o.f;
    const f = frame([gx - 5, gz - 2, gx + 5, gz - 2, gx + 5, gz + 2, gx - 5, gz + 2], [fx, fz]), y = heightAt(gx, gz);
    for (const s of [-1, 1]) f.box(b, s * 4.5, 0, y, 0.8, 2.6, 0.8, '#d8d4cc');
    f.box(b, 0, 0.4, y + 1.05, 8.2, 0.14, 0.14, '#e8c22c');
    // la garita, adentro a un lado
    f.box(b, 6.8, -2.2, y, 2.6, 2.6, 2.6, '#eeece6');
    f.box(b, 6.8, -2.2, y + 2.6, 3, 0.25, 3, band);
    f.box(gl, 6.8, -0.85, y + 2.2, 0.5, 0.1, 0.4, '#fff1c8');
    if (o.n) {
      const t = o.n.toUpperCase().replace(/\s*-\s*/g, ' · ');
      const w = Math.min(9, Math.max(4, t.length * 0.32));
      for (const s of [-1, 1]) f.box(b, -4.5 - w / 2 + s * (w / 2 - 0.3), 1.4, y, 0.25, 3.2, 0.25, '#8a8f94');
      this.sign2(f, t.length > 34 ? t.slice(0, 33) + '…' : t, w, 1.1, { bg: band, fg: '#ffffff' }, -4.5 - w / 2, 1.55, y + 3.7);
    }
    const [lx, lz] = f.F(-4.5, 0.8);
    lamp(b, gl, lx, heightAt(lx, lz), lz, 5);
  }
}
