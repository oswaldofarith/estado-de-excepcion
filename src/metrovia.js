// Estaciones de la Metrovía (arte original, formas simplificadas, como lucen en Guayaquil): andén elevado de
// hormigón con rampa y barandas, paredes bajas crema con zócalo, vidrio con parantes y puertas de marco azul del
// lado de los buses, techo a dos aguas de lámina roja con lucernarios y el cartel azul con el nombre; «BUS SOLO»
// pintado en el carril. La parada Aeropuerto es distinta (casco blanco curvo y vidrio verdoso). Las posiciones vienen de las paradas de las
// troncales en OpenStreetMap (data/places.json → metro). Como en north.js, cada estación se arma
// al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';
import { SOLO_BUS } from './solobus.js';
import { DECK_H, CURB_H, RAMPA, RAMPA_W, ESC_W, pasosRampa, escaleraDe, deckH, altoRampa, altoEscalera, desnivel, caseta, torniquetes, bancas, muros, enMapa, initAnden, agregaAnden } from './anden.js';
import { adminPrefs } from './adminprefs.js';
export { DECK_H, CURB_H, deckH }; // las medidas del andén, que también usan los pies de la gente (anden.js)

const glassMat = new THREE.MeshLambertMaterial({ color: '#a9d6e2', transparent: true, opacity: 0.38, depthWrite: false });
const apGlassMat = new THREE.MeshLambertMaterial({ color: '#7fcfb5', transparent: true, opacity: 0.45, depthWrite: false });
// casco de la parada Aeropuerto: medio cilindro recortado (hasta 64° desde arriba) y sus puntas redondeadas
const AP_A = 1.12;
const AP_SHELL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, true, Math.PI / 2 - AP_A, AP_A * 2).rotateZ(Math.PI / 2);
// la cara de adentro (para verlo desde el andén): la misma forma un poco más chica, con las caras al revés
function inner(geo) {
  const g = geo.clone().scale(1, 0.985, 0.985), ix = g.index, n = g.attributes.normal;
  if (ix) for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, t); }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
const AP_SHELL_IN = inner(AP_SHELL);
const AP_CAP = new THREE.SphereGeometry(0.5, 12, 8, Math.PI / 2, Math.PI, 0, AP_A);
const AP_CAP_IN = inner(AP_CAP);
// colores de las estaciones de verdad: lámina roja, paredes crema con zócalo, marcos y cartel azules
const RED = '#b8473b', RED_D = '#8a3027', CREAM = '#e6d5ad', PLINTH = '#a08a66', BLUE = '#1f5aa6', SIGN_BLUE = '#1d5ca8', SOFFIT = '#d8cfbd', RAIL = '#9aa3a8';
const COL = {
  deck: '#b8b2a5', edge: '#e6c229', wall: '#d9d4c8', steel: '#566672', roof: '#e9eef0', band: '#1f7a8c', band2: '#7fbf3f',
  floor: '#c9c3b6', bench: '#3c4a55', gate: '#9aa3a8', ramp: '#aaa497', rail: '#c5ccd0',
};
// dónde van las puertas de vidrio de un andén de L metros, a lo largo desde su centro
// En los andenes muy largos (Plaza del Centenario mide 60 m) las puertas del medio van como en uno de 40 m, para que el
// bus pare centrado, y se repiten cada 10 m hacia las puntas.
export const andenDoors = (L) => (L >= 48 ? [-19, -9, 5, 15, 25].filter((u) => u > -L / 2 + 5.5 && u < L / 2 - 4.5) : L >= 30 ? [-L / 4 + 1, L / 8, L / 2 - 5] : L >= 24 ? [-L / 6 + 1, L / 4] : [L / 6]);
// colores de las troncales (los de la franja de sus buses)
export const LINE_COLOR = { T1: '#f2c200', T2: '#3aa655', T3: '#2f7fd1', T4: '#8e44ad', EX: '#e0662a' };
// nombre de cada troncal para los textos («Troncal 1»…, y la variante Expreso Playita de la Troncal 2)
export const lineName = (ref) => (ref === 'EX' ? 'Troncal 2 Expreso Playita' : 'Troncal ' + String(ref).slice(1));

// Lo que ocupa una estación en el suelo, a lo largo de su eje: el andén y, si es elevada, la rampa (7 m) y la escalera.
const punta = (s) => (s.k === 'p' || s.k === 't' ? [0, 0] : [RAMPA, escaleraDe(s).l]);
// ¿el punto cae sobre alguna estación (con m metros de holgura)? Lo usa world.js para no sembrar palmeras, postes ni
// árboles del parterre encima de los andenes.
export function enEstacion(list, x, z, m = 0) {
  for (const s of list || []) {
    const dx = x - s.x, dz = z - s.z, R = s.l / 2 + RAMPA + m;
    if (dx > R || dx < -R || dz > R || dz < -R) continue;
    const c = Math.cos(s.a), n = Math.sin(s.a), u = dx * c + dz * n, v = -dx * n + dz * c, [a, b] = punta(s);
    if (Math.abs(v) < s.w / 2 + m && u > -s.l / 2 - a - m && u < s.l / 2 + b + m) return true;
  }
  return false;
}
// puntos repartidos sobre una estación, para saber qué casas pisa
export function huella(s) {
  const c = Math.cos(s.a), n = Math.sin(s.a), out = [], [a, b] = punta(s), h = s.l / 2 - 0.3;
  const k = Math.max(4, Math.ceil(s.l / 5));
  for (let i = 0; i <= k; i++) for (const v of [-0.42, 0, 0.42]) out.push([-h + (2 * h * i) / k, v * s.w]);
  if (a) for (const u of [2, 4.5, 6.7]) for (const v of [-1, 1]) out.push([-s.l / 2 - u, v]);
  if (b) out.push([s.l / 2 + b - 0.1, -1], [s.l / 2 + b - 0.1, 1]);
  return out.map(([u, v]) => [s.x + u * c - v * n, s.z + u * n + v * c]);
}

export class Metrovia {
  constructor(north, h) {
    this.north = north; this.h = h;
    this.sitios = new Map(); this.sinTecho = null; // las estaciones elevadas (destapa)
    const lm = north.lm, w = north.world;
    const list = (north.places && north.places.metro) || [];
    this.list = list;
    initAnden(heightAt, (k) => adminPrefs.isOff('site:' + k));
    for (const [i, s] of list.entries()) {
      const ux = Math.cos(s.a), uz = Math.sin(s.a);
      // por dónde no se pasa: las paredes para todos; a pie se entra por la boca de la rampa, y ahí topan barandas y torniquetes
      const Q = muros(s);
      for (const [m, l] of [[w.waterSegs, Q.todos], [w.carSegs, Q.carros], [w.footSegs, Q.pie]]) for (const q of enMapa(s, l)) w.addSeg(m, ...q);
      if (!s.nm) agregaAnden(s, 'metro' + i); // y por dónde se pisa (suelo.js)
      // sin árboles a lo largo del andén y de la rampa (un solo círculo del largo del andén pelaba medio parque)
      for (let u = -s.l / 2 - (s.k ? 0 : RAMPA); u <= s.l / 2 + 2; u += 4) w.treeClear.push({ x: s.x + u * ux, z: s.z + u * uz, r: s.w / 2 + 3 });
      if (s.k === 'p' || s.k === 't') {
        if (s.nm) continue; // la terminal 25 de Julio ya tiene su patio de buses (sur2.js)
        const lines = (s.ln || []).map(lineName).join(' y ');
        lm.info.push({ key: 'metro' + i, name: `Metrovía · ${s.n}`, desc: s.k === 't' ? `${s.n}: andenes techados donde empiezan y terminan los buses${lines ? ' de la ' + lines : ''}.` : `Parada de la ${lines || 'Metrovía'} junto a la vereda, con techo, banca y el cartel de la parada.`, x: s.x, z: s.z, r: s.l / 2 + 5, kind: 'metro' });
        north.site('metro' + i, s.x, s.z, s.l / 2, () => this.stop(s));
        continue;
      }
      const name = s.n ? `Estación ${s.n}` : 'Estación de la Metrovía';
      lm.info.push({ key: 'metro' + i, name: `Metrovía · ${s.n || 'estación'}`, desc: s.n ? `${name}: andén elevado con puertas de vidrio. Los buses de la Metrovía paran junto a las puertas.` : 'Andén elevado con puertas de vidrio. Los buses de la Metrovía paran junto a las puertas.', x: s.x, z: s.z, r: s.l / 2 + 6, kind: 'metro' });
      north.site('metro' + i, s.x, s.z, s.l / 2, () => this.station(s));
      this.sitios.set('metro' + i, north.sites[north.sites.length - 1]);
    }
    // punto de partida: la estación más cercana al centro de cada nombre pedido
    const byName = (re) => list.find((s) => re.test(s.n || ''));
    const side = (s, d) => [s.x - Math.sin(s.a) * d * (s.d & 1 ? -1 : 1), s.z + Math.cos(s.a) * d * (s.d & 1 ? -1 : 1)];
    const first = byName(/Plaza del Centenario/i) || list[0];
    if (first) lm.pos.metrovia = side(first, -(first.w / 2 + 6));
    // ?en=metro-<estación> (por ejemplo metro-las-penas o metro-el-arbol): al pie de su andén; ?en=t1…t4: la terminal de cada troncal
    const foot = (s) => { const u = s.k === 'p' || s.k === 't' ? -s.l / 2 - 1.4 : -s.l / 2 - 8.6; return [s.x + u * Math.cos(s.a) - 25, s.z + u * Math.sin(s.a) - 25]; };
    const slug = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    for (const s of list) { if (!s.n || s.nm) continue; const k = 'metro-' + slug(s.b || s.n); if (!lm.pos[k]) lm.pos[k] = foot(s); }
    for (const [k, re] of [['t1', /^Terminal Guasmo$/], ['t2', /^Terminal 25 de Julio$/], ['t3', /^Terminal Basti/], ['t4', /^Terminal Batall/], ['riodaule', /^Terminal R[ií]o Daule$/]]) {
      const s = byName(re);
      if (s && !lm.pos[k]) lm.pos[k] = s.nm ? [s.x - 25, s.z - 25] : foot(s);
    }
  }

  // marco local de una estación: u a lo largo del andén, v de lado (P pasa a metros del mapa)
  frame(s) {
    const ux = Math.cos(s.a), uz = Math.sin(s.a);
    const P = (u, v) => [s.x + u * ux - v * uz, s.z + u * uz + v * ux];
    const dir = (du, dy, dv) => [du * ux - dv * uz, dy, du * uz + dv * ux];
    const bx = (bb, u, v, y0, l, hh, ww, col) => { const [x, z] = P(u, v); bb.addGeometry(PRIM.box, M(x, y0 + hh / 2, z, l, hh, ww, -s.a), col); };
    return { ux, uz, P, dir, bx, a: s.a };
  }

  // carteles azules con el nombre colgados bajo el alero, en los dos extremos
  nameSigns(g, s, f, L, W, y) {
    const name = (s.b || s.n || 'Metrovía').toUpperCase();
    for (const e of [-1, 1]) {
      const sg = this.h.sign(name, W, 0.62, { bg: SIGN_BLUE });
      const [x, z] = f.P(e * L, 0);
      this.h.put(sg, x, y, z, e * f.ux, e * f.uz);
      g.add(sg);
    }
  }

  // «SOLO BUS» y la flecha pintados antes de llegar al andén, al centro del carril del bus (solobus.js)
  busSolo(g, s) {
    const mat = busSoloMat();
    if (!mat) return;
    for (const [x, z, a, h] of SOLO_BUS[`${s.x},${s.z}`] || []) {
      const p = new THREE.PlaneGeometry(2.6, 6.5, h ? 2 : 1, h ? 4 : 1), m = new THREE.Mesh(p, mat);
      if (h) { h.forEach((y, i) => p.attributes.position.setZ(i, y / 1000 - 0.135)); p.computeVertexNormals(); } // en ladera sigue la calzada
      const c = Math.cos(a), n = Math.sin(a);
      m.rotation.x = -Math.PI / 2;
      const hold = new THREE.Group();
      hold.position.set(x, heightAt(x, z) + 0.135, z);
      hold.rotation.y = Math.atan2(-c, -n);
      hold.add(m);
      g.add(hold);
    }
  }

  // parada a nivel de la vereda (Troncal 4): andén bajo cercado con rejas, techo a dos aguas de lámina roja
  // sobre postes, casetilla crema con el torniquete y el cartel azul con el nombre
  stop(s) {
    if (s.k === 't') return this.terminal(s);
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), gb = new Builder(), rf = new Builder();
    const f = this.frame(s), bx = f.bx, L = s.l, W = s.w;
    const y = heightAt(s.x, s.z), top = y + CURB_H, EAVE = top + 2.55;
    // andén y borde amarillo del lado de la calle (v < 0: el bus para a la izquierda del andén)
    bx(b, 0, 0, y - 0.3, L, CURB_H + 0.3, W, COL.deck);
    bx(b, 0, -(W / 2 - 0.2), top, L - 0.2, 0.02, 0.3, COL.edge);
    // rejas: atrás y en el extremo de salida; adelante queda abierto para subir al bus
    rails(b, f, top, [[-L / 2 + 0.1, W / 2 - 0.08, L / 2 - 0.1, W / 2 - 0.08], [L / 2 - 0.08, -W / 2 + 0.5, L / 2 - 0.08, W / 2 - 0.08]], 1.05);
    // postes
    const np = Math.max(2, Math.round(L / 4.5));
    for (let k = 0; k <= np; k++) {
      const u = -L / 2 + 0.25 + ((L - 0.5) * k) / np;
      for (const v of [-W / 2 + 0.3, W / 2 - 0.1]) bx(b, u, v, top, 0.14, EAVE - top, 0.14, COL.steel);
    }
    // casetilla crema con franja azul y torniquete, en el extremo de entrada
    const cl = Math.min(2.2, L * 0.16);
    bx(b, -L / 2 + cl / 2 + 0.15, W / 4, top, cl, 2.3, W / 2 - 0.1, CREAM);
    bx(b, -L / 2 + cl / 2 + 0.15, W / 4, top, cl + 0.04, 0.22, W / 2 - 0.06, PLINTH);
    bx(b, -L / 2 + cl / 2 + 0.15, W / 4, top + 2.1, cl + 0.06, 0.2, W / 2 - 0.04, BLUE);
    bx(gb, -L / 2 + cl / 2 + 0.15, -0.04, top + 1.0, cl - 0.5, 0.8, 0.05, 0);
    for (const v of [-W / 2 + 0.7, -W / 2 + 1.3]) bx(b, -L / 2 + cl + 0.6, v, top, 0.45, 1, 0.16, COL.gate);
    // banca
    bx(b, L * 0.12, W / 2 - 0.5, top + 0.45, Math.min(4, L - 5), 0.07, 0.45, COL.bench);
    for (const e of [-1.6, 1.6]) bx(b, L * 0.12 + e, W / 2 - 0.5, top, 0.1, 0.45, 0.4, COL.steel);
    // techo
    const RW = W + 1.4;
    gableRoof(b, rf, f, { L: L + 0.8, W: RW, y: EAVE, rise: RW * 0.17, lantern: L >= 10, col: RED });
    for (const sd of [-1, 1]) bx(b, 0, sd * (W / 2 - (sd > 0 ? 0.1 : 0.3)), EAVE - 0.18, L + 0.2, 0.18, 0.12, COL.steel);
    bx(gl, 0, 0, EAVE - 0.06, L - 1, 0.05, 0.22, '#fff1c8');
    this.nameSigns(g, s, f, L / 2 + 0.46, Math.min(W + 0.9, 5.5), EAVE - 0.38);
    this.busSolo(g, s);
    return this.finish(g, b, gl, gb, rf);
  }

  // terminal: andenes largos con techo de lámina roja a cuatro aguas, lucernarios y columnas a los dos lados
  terminal(s) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), gb = new Builder(), rf = new Builder();
    const f = this.frame(s), bx = f.bx, L = s.l, W = s.w;
    const y = heightAt(s.x, s.z), top = y + CURB_H, EAVE = top + 3.6;
    bx(b, 0, 0, y - 0.3, L, CURB_H + 0.3, W, COL.deck);
    for (const sd of [-1, 1]) bx(b, 0, sd * (W / 2 - 0.2), top, L - 0.2, 0.02, 0.3, COL.edge);
    const np = Math.max(2, Math.round(L / 6));
    for (let k = 0; k <= np; k++) {
      const u = -L / 2 + 0.4 + ((L - 0.8) * k) / np;
      for (const v of [-W / 2 + 0.5, W / 2 - 0.5]) bx(b, u, v, top, 0.2, EAVE - top, 0.2, COL.steel);
    }
    for (const sd of [-1, 1]) bx(b, 0, sd * (W / 2 - 0.5), EAVE - 0.25, L, 0.25, 0.16, COL.steel);
    // boletería crema en un extremo
    bx(b, -L / 2 + 2, 0, top, 3, 2.5, 2.2, CREAM);
    bx(b, -L / 2 + 2, 0, top, 3.04, 0.25, 2.24, PLINTH);
    bx(b, -L / 2 + 2, 0, top + 2.3, 3.1, 0.22, 2.3, BLUE);
    bx(gb, -L / 2 + 3.52, 0, top + 1, 0.05, 0.9, 1.6, 0);
    for (let k = -1; k <= 1; k++) {
      bx(b, k * L * 0.28 + 2, 0, top + 0.42, 3, 0.08, 0.6, COL.bench);
      for (const e of [-1.2, 1.2]) bx(b, k * L * 0.28 + 2 + e, 0, top, 0.1, 0.42, 0.5, COL.steel);
    }
    const RW = W + 2.4;
    gableRoof(b, rf, f, { L: L + 2, W: RW, y: EAVE, rise: RW * 0.2, hip: true, lantern: true, col: RED });
    bx(gl, 0, 0, EAVE - 0.1, L - 2, 0.06, 0.3, '#fff1c8');
    this.nameSigns(g, s, f, L / 2 + 0.3, Math.min(W + 1, 7), EAVE - 0.45);
    return this.finish(g, b, gl, gb, rf);
  }

  // tch: el resto del techo de una estación elevada; con él, todo el techo queda en g.userData.techo (destapa)
  finish(g, b, gl, gb, rf, tch) {
    const T = [];
    g.add(this.north.mesh(b));
    if (rf && !rf.empty) { const m = this.north.mesh(rf, roofMat()); g.add(m); T.push(m); }
    if (tch && !tch.empty) { const m = this.north.mesh(tch); g.add(m); T.push(m); }
    if (!gl.empty) { const m = new THREE.Mesh(gl.build(), glowMat); g.add(m); T.push(m); }
    if (tch) g.userData.techo = T;
    if (!gb.empty) {
      const glass = new THREE.Mesh(gb.build(), glassMat);
      glass.renderOrder = 2;
      g.add(glass);
    }
    return g;
  }

  // estación elevada (Troncales 1 a 3), como las de la Metrovía: andén alto de hormigón con rampa y barandas,
  // paredes bajas color crema con zócalo, vidrio con parantes azules, puertas de vidrio con marco azul del lado
  // de los buses, techo a dos aguas de lámina roja con lucernarios a lo largo y el cartel azul con el nombre
  station(s) {
    if (/^aeropuerto$/i.test(s.n || '')) return this.airport(s);
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), gb = new Builder(), rf = new Builder();
    const f = this.frame(s), bx = f.bx, L = s.l, W = s.w;
    const y = heightAt(s.x, s.z);
    const D = DECK_H, top = y + D, EAVE = top + 2.75, tch = new Builder(); // tch: lo del techo que no es lámina, aparte para poder quitarlo
    const doorSides = [];
    if (s.d & 1) doorSides.push(1);
    if (s.d & 2) doorSides.push(-1);
    this.deckAndRamp(b, f, s, y, D, doorSides);
    // boletería y torniquetes junto a la rampa
    // (en los andenes angostos, entre dos carriles, la caseta es más delgada y hay un torniquete menos)
    const { w: BW, v: bv } = caseta(s);
    bx(b, -L / 2 + 1.5, bv, top, 2.4, 2.4, BW, CREAM);
    bx(b, -L / 2 + 1.5, bv, top, 2.44, 0.18, BW + 0.04, PLINTH);
    bx(b, -L / 2 + 1.5, bv, top + 2.25, 2.5, 0.18, BW + 0.1, BLUE);
    bx(gb, -L / 2 + 1.5, bv + BW / 2 + 0.02, top + 1.05, 1.7, 0.85, 0.05, 0);
    for (const v of torniquetes(s)) {
      bx(b, -L / 2 + 3.5, v, top, 0.5, 1, 0.16, COL.gate);
      bx(b, -L / 2 + 3.5, v, top + 1, 0.54, 0.06, 0.2, BLUE);
    }
    // paredes y puertas
    const doors = andenDoors(L);
    const DW = 2.3, WH = 1.0;
    for (const sd of [1, -1]) {
      const open = doorSides.includes(sd), v = sd * (W / 2 - 0.08);
      const cuts = open ? doors.map((u) => [u - DW / 2, u + DW / 2]) : [];
      let u0 = -L / 2 + 0.1;
      const spans = [];
      for (const [a, c] of cuts) { spans.push([u0, a]); u0 = c; }
      spans.push([u0, L / 2 - 0.1]);
      for (const [a, c] of spans) {
        if (c - a < 0.2) continue;
        const um = (a + c) / 2, l = c - a;
        bx(b, um, v, top, l, WH, 0.16, CREAM);
        bx(b, um, v, top, l + 0.02, 0.14, 0.2, PLINTH);
        bx(b, um, v, top + WH, l, 0.06, 0.22, BLUE);
        bx(gb, um, v, top + WH, l, 1.45, 0.05, 0);
        const nm = Math.max(1, Math.round(l / 1.5));
        for (let k = 1; k < nm; k++) bx(b, a + (l * k) / nm, v, top + WH, 0.06, 1.45, 0.1, BLUE);
        bx(b, um, v, top + WH + 1.45, l, 0.3, 0.18, CREAM);
      }
      if (open) for (const u of doors) {
        for (const e of [-DW / 2, DW / 2]) bx(b, u + e, v, top, 0.12, 2.75, 0.2, BLUE);
        bx(b, u, v, top + 2.35, DW + 0.1, 0.4, 0.2, BLUE);
        bx(gb, u - DW / 4, v - sd * 0.1, top, DW / 2 - 0.08, 2.3, 0.05, 0);
        bx(gb, u + DW / 4, v - sd * 0.1, top, DW / 2 - 0.08, 2.3, 0.05, 0);
        bx(b, u, v - sd * 0.1, top, 0.07, 2.3, 0.08, BLUE);
      }
    }
    // extremos: el de la rampa abierto entre los torniquetes, el otro cerrado con vidrio
    for (const e of [-1, 1]) {
      const u = e * (L / 2 - 0.08);
      if (e < 0) {
        for (const v of [-(W / 4 + 0.6), W / 4 + 0.6]) { bx(b, u, v, top, 0.16, WH, W / 2 - 1.2, CREAM); bx(gb, u, v, top + WH, 0.05, 1.45, W / 2 - 1.2, 0); }
      } else {
        bx(b, u, 0, top, 0.16, WH, W - 0.2, CREAM);
        bx(gb, u, 0, top + WH, 0.05, 1.45, W - 0.2, 0);
        for (const v of [-W / 4, 0, W / 4]) bx(b, u, v, top + WH, 0.1, 1.45, 0.06, BLUE);
      }
      bx(b, u, 0, top + WH + 1.45, 0.18, 0.3, W, CREAM);
    }
    // columnas metálicas hasta el alero
    const nc = Math.max(2, Math.round(L / 6));
    for (let k = 0; k <= nc; k++) {
      const u = -L / 2 + 0.2 + ((L - 0.4) * k) / nc;
      for (const sd of [-1, 1]) bx(b, u, sd * (W / 2 + 0.12), top, 0.18, EAVE - top, 0.18, COL.steel);
    }
    for (const sd of [-1, 1]) bx(tch, 0, sd * (W / 2 + 0.12), EAVE - 0.22, L + 0.6, 0.22, 0.14, COL.steel);
    // techo a dos aguas con lucernarios (en la terminal Guasmo el andén queda bajo el techo grande de la terminal,
    // que viene de OSM a 5 m: ahí va un techo plano más bajo)
    const RW = W + 2.2;
    if (/^Terminal Guasmo$/.test(s.n || '')) bx(rf, 0, 0, EAVE, L + 2.2, 0.12, RW, RED);
    else gableRoof(tch, rf, f, { L: L + 2.2, W: RW, y: EAVE, rise: RW * 0.18, lantern: true, col: RED });
    bx(gl, 0, 0, EAVE - 0.08, L - 1, 0.06, 0.28, '#fff1c8');
    // bancas al centro
    for (const u of bancas(s)) {
      bx(b, u, 0, top + 0.42, 2.4, 0.08, 0.6, COL.bench);
      for (const e of [-1, 1]) bx(b, u + e, 0, top, 0.1, 0.42, 0.5, COL.steel);
    }
    this.nameSigns(g, s, f, L / 2 + 1.16, Math.min(W + 1.4, 7), EAVE - 0.42);
    this.busSolo(g, s);
    return this.finish(g, b, gl, gb, rf, tch);
  }

  // En la vista de arriba, el techo de la estación donde entró el protagonista se quita mientras está adentro (si no, no se
  // lo ve). clave: la de esa estación, o null
  destapa(clave) {
    if (clave !== this.sinTecho) { this.techo(this.sinTecho, true); this.sinTecho = clave; }
    if (clave) this.techo(clave, false); // cada vez: la estación se pudo volver a armar
  }
  techo(clave, se) {
    const o = clave && this.sitios.get(clave);
    if (o && o.obj && o.obj.userData.techo) for (const m of o.obj.userData.techo) m.visible = se;
  }

  // andén de hormigón con el borde amarillo de las puertas, rampa con barandas en un extremo y escalera en el otro
  deckAndRamp(b, f, s, y, D, doorSides) {
    const bx = f.bx, L = s.l, W = s.w, top = y + D, { pie, atras, hondo } = desnivel(s, heightAt);
    bx(b, 0, 0, y + hondo, L, D - hondo, W, COL.deck);
    bx(b, 0, 0, y + hondo, L + 0.04, 0.22 - hondo, W + 0.04, '#8f897d');
    bx(b, 0, 0, top, L - 0.2, 0.04, W - 0.2, COL.floor);
    for (const sd of doorSides) bx(b, 0, sd * (W / 2 - 0.35), top + 0.04, L - 0.4, 0.02, 0.4, COL.edge);
    // (en una cuesta, los escalones van de la calle, que ahí está más abajo o más arriba, hasta el andén)
    const RL = RAMPA, RW = RAMPA_W, y0 = y + Math.min(0, pie), y1 = y + Math.min(0, atras), N = pasosRampa(pie), E = escaleraDe(s), p = E.l / E.n;
    for (let k = 0; k < N; k++) bx(b, -L / 2 - RL + (RL / N) * (k + 0.5), 0, y0, RL / N + 0.02, y + altoRampa(k, pie) - y0, RW, COL.ramp);
    for (const v of [-RW / 2, RW / 2]) {
      const sube = D - pie;
      for (let k = 0; k <= 4; k++) bx(b, -L / 2 - RL + (RL / 4) * k, v, y0, 0.07, y + pie - y0 + 1 + (sube * k) / 4, 0.07, RAIL);
      const [x0, z0] = f.P(-L / 2 - RL, v), [x1, z1] = f.P(-L / 2, v);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      for (const hh of [1, 0.5]) b.addGeometry(PRIM.box, M(mx, y + pie + hh + sube / 2, mz, Math.hypot(RL, sube), 0.06, 0.06, -s.a, 0, Math.atan2(sube, RL)), RAIL);
    }
    for (let k = 0; k < E.n; k++) bx(b, L / 2 + p * (k + 0.5), 0, y1, p + 0.01, y + altoEscalera(s, k, atras) - y1, ESC_W, COL.ramp);
    for (const v of [-0.95, 0.95]) {
      bx(b, L / 2 + E.l, v, y1, 0.07, y + atras - y1 + 1, 0.07, RAIL);
      bx(b, L / 2 + 0.05, v, top, 0.07, 1, 0.07, RAIL);
    }
  }

  // la parada Aeropuerto es distinta: un tubo blanco de techo curvo que baja en las puntas, vidrio verdoso
  // con tirantes blancos en diagonal y puertas corredizas del lado de los buses
  airport(s) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), tch = new Builder(); // tch: el casco, aparte para poder quitarlo
    const f = this.frame(s), bx = f.bx, L = s.l, W = s.w;
    const y = heightAt(s.x, s.z), D = DECK_H, top = y + D;
    const doorSides = [];
    if (s.d & 1) doorSides.push(1);
    if (s.d & 2) doorSides.push(-1);
    this.deckAndRamp(b, f, s, y, D, doorSides);
    const WHITE = '#eef1f2', SH = 3.7, SA = W / 2 + 0.8; // semiejes del casco: alto (desde el andén) y ancho
    const edgeY = top + SH * Math.cos(AP_A), edgeV = SA * Math.sin(AP_A); // el casco llega hasta 64° desde arriba; debajo, vidrio
    {
      const [x, z] = f.P(0, 0);
      tch.addGeometry(AP_SHELL, M(x, top, z, L, SH * 2, SA * 2, -s.a), WHITE);
      tch.addGeometry(AP_SHELL_IN, M(x, top - 0.03, z, L, SH * 2, SA * 2, -s.a), '#d3d8da');
      for (const e of [-1, 1]) {
        const [cx, cz] = f.P(e * L / 2, 0);
        tch.addGeometry(AP_CAP, M(cx, top, cz, 5, SH * 2, SA * 2, -s.a + (e < 0 ? Math.PI : 0)), WHITE);
        tch.addGeometry(AP_CAP_IN, M(cx, top - 0.03, cz, 5, SH * 2, SA * 2, -s.a + (e < 0 ? Math.PI : 0)), '#d3d8da');
      }
    }
    // vigas bajo el borde del casco y vidrio verdoso a los dos lados, con puertas del lado de los buses
    const doors = L >= 30 ? [-L / 4, 0, L / 4] : [-L / 6, L / 6];
    const DW = 2.4;
    for (const sd of [1, -1]) {
      const v = sd * (W / 2 - 0.08), open = doorSides.includes(sd);
      bx(tch, 0, sd * edgeV, edgeY - 0.25, L, 0.25, edgeV - W / 2 + 0.3, WHITE);
      bx(b, 0, v, top, L - 0.2, 0.35, 0.14, '#cfd5d7');
      bx(agb(this), 0, v, top + 0.35, L - 0.2, edgeY - top - 0.6, 0.05, 0);
      const nb = Math.max(3, Math.round(L / 4));
      for (let k = 0; k <= nb; k++) {
        const u = -L / 2 + 0.1 + ((L - 0.2) * k) / nb;
        bx(b, u, v, top, 0.16, edgeY - top, 0.18, WHITE);
        if (k < nb) {
          const u1 = -L / 2 + 0.1 + ((L - 0.2) * (k + 1)) / nb, du = u1 - u, dh = edgeY - top - 0.5;
          if (open && doors.some((d) => Math.abs(d - (u + u1) / 2) < du / 2 + 0.2)) continue;
          const [x, z] = f.P((u + u1) / 2, v + sd * 0.05);
          const ang = (k % 2 ? 1 : -1) * Math.atan2(dh, du);
          b.addGeometry(PRIM.box, M(x, top + 0.35 + dh / 2, z, Math.hypot(du, dh), 0.1, 0.08, -s.a, 0, ang), WHITE);
        }
      }
      if (open) for (const u of doors) {
        bx(b, u, v, top + 2.35, DW + 0.2, 0.3, 0.2, '#2a8a74');
        for (const e of [-DW / 2, DW / 2]) bx(b, u + e, v, top, 0.12, 2.65, 0.2, WHITE);
      }
    }
    bx(gl, 0, 0, edgeY + 0.8, L - 2, 0.06, 0.3, '#fff1c8');
    for (const u of bancas(s)) {
      bx(b, u, 0, top + 0.42, 2.4, 0.08, 0.6, COL.bench);
      for (const e of [-1, 1]) bx(b, u + e, 0, top, 0.1, 0.42, 0.5, COL.steel);
    }
    const T = (g.userData.techo = [this.north.mesh(tch), new THREE.Mesh(gl.build(), glowMat)]);
    g.add(this.north.mesh(b), ...T);
    const glass = new THREE.Mesh(this._agb.build(), apGlassMat);
    glass.renderOrder = 2;
    g.add(glass);
    this._agb = null;
    this.nameSigns(g, s, f, L / 2 + 2.6, W, edgeY - 0.1);
    this.busSolo(g, s);
    return g;
  }
}

// vidrio verdoso de la parada Aeropuerto (un Builder por estación)
function agb(m) { if (!m._agb) m._agb = new Builder(); return m._agb; }

// ---------------------------------------------------------------------------------------------
// techo a dos aguas (o a cuatro, hip) de lámina ondulada: pendientes con las ondas hacia el alero,
// cielo raso, tímpanos, cumbrera y lucernarios elevados a lo largo de la cumbrera
// ---------------------------------------------------------------------------------------------
const RIB = 0.42; // separación de las ondas de la lámina (m)
function gableRoof(b, rf, f, o) {
  const { L, W, y, rise, col } = o, hl = L / 2, hw = W / 2, top = y + rise;
  const ridge = o.hip ? Math.max(0.5, hl - hw * 0.95) : hl;
  for (const sd of [-1, 1]) {
    const pts = [[-hl, y, sd * hw], [hl, y, sd * hw], [ridge, top, 0], [-ridge, top, 0]];
    lquad(rf, f, pts, col, [0, 1, sd * 0.6], [[-hl / RIB, 0], [hl / RIB, 0], [ridge / RIB, 1], [-ridge / RIB, 1]]);
    lquad(b, f, pts.map(([u, yy, v]) => [u, yy - 0.06, v]), SOFFIT, [0, -1, 0]);
    // canal del alero
    f.bx(b, 0, sd * (hw - 0.05), y - 0.16, L, 0.16, 0.1, col === RED ? RED_D : col);
  }
  for (const e of [-1, 1]) {
    if (o.hip) {
      const pts = [[e * hl, y, -hw], [e * hl, y, hw], [e * ridge, top, 0]];
      lquad(rf, f, pts, col, [e * 0.6, 1, 0], [[-hw / RIB, 0], [hw / RIB, 0], [0, 1]]);
      lquad(b, f, pts.map(([u, yy, v]) => [u, yy - 0.06, v]), SOFFIT, [0, -1, 0]);
    } else {
      const pts = [[e * hl, y - 0.16, -hw], [e * hl, y - 0.16, hw], [e * hl, top, 0]];
      lquad(b, f, pts, col === RED ? RED_D : col, [e, 0, 0]);
      lquad(b, f, pts.map(([u, yy, v]) => [u - e * 0.05, yy, v]), SOFFIT, [-e, 0, 0]);
    }
  }
  // cumbrera
  f.bx(rf, 0, 0, top - 0.06, ridge * 2 + 0.1, 0.12, 0.24, col === RED ? RED_D : col);
  if (!o.lantern) return;
  // lucernarios: tramos de techito elevado sobre la cumbrera, con persianas oscuras debajo
  const run = ridge * 2 - 1.2;
  if (run < 3) return;
  const n = Math.max(1, Math.round(run / 9)), seg = run / n, wl = Math.min(2, W * 0.3), rl = rise * (wl / W), yl = top + 0.38;
  for (let k = 0; k < n; k++) {
    const uc = -run / 2 + seg * (k + 0.5), ls = seg - (n > 1 ? 1.4 : 0.4);
    const lf = { ...f, P: (u, v) => f.P(u + uc, v), bx: (bb, u, v, y0, l, hh, ww, c) => f.bx(bb, u + uc, v, y0, l, hh, ww, c) };
    gableRoof(b, rf, lf, { L: ls, W: wl, y: yl, rise: rl, col });
    for (const sd of [-1, 1]) f.bx(b, uc, sd * (wl / 2 - 0.25), top - 0.2, ls - 0.3, yl - top + 0.15, 0.05, '#3d4a50');
    for (const e of [-1, 1]) f.bx(b, uc + e * (ls / 2 - 0.25), 0, top - 0.2, 0.05, yl - top + 0.15, wl - 0.5, '#3d4a50');
  }
}

// cuadrilátero (o triángulo) en coordenadas locales [u, y, v], de cara a `hint`; uv opcional por vértice
const _k = new THREE.Color();
function lquad(b, f, pts, col, hint, uvs) {
  const w = pts.map(([u, yy, v]) => { const [x, z] = f.P(u, v); return [x, yy, z]; });
  const a = w[0], p1 = w[1], d = w[w.length - 1];
  const ex = p1[0] - a[0], ey = p1[1] - a[1], ez = p1[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2];
  let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const h = f.dir(...hint);
  const flip = nx * h[0] + ny * h[1] + nz * h[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const c = _k.set(col);
  const id = w.map((p, i) => b.vert(p[0], p[1], p[2], nx, ny, nz, c, uvs ? uvs[i][0] : undefined, uvs ? uvs[i][1] : undefined));
  if (id.length === 3) { if (flip) b.tri(id[0], id[2], id[1]); else b.tri(id[0], id[1], id[2]); }
  else if (flip) b.idx.push(id[0], id[3], id[2], id[0], id[2], id[1]);
  else b.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]);
}

// barandas de tubo: postes cada metro y medio y dos pasamanos, en tramos [u0, v0, u1, v1]
function rails(b, f, y, spans, H) {
  for (const [u0, v0, u1, v1] of spans) {
    const l = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(l / 1.5));
    for (let k = 0; k <= n; k++) { const t = k / n; f.bx(b, u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y, 0.06, H, 0.06, RAIL); }
    const [x, z] = f.P((u0 + u1) / 2, (v0 + v1) / 2), ang = Math.atan2(v1 - v0, u1 - u0);
    for (const hh of [H, H * 0.5, 0.12]) b.addGeometry(PRIM.box, M(x, y + hh, z, l, 0.05, 0.05, -(f.a + ang)), RAIL);
  }
}

// lámina ondulada: franjas claras y oscuras que se repiten (multiplican el color de cada vértice)
let _roofMat = null;
function roofMat() {
  if (_roofMat) return _roofMat;
  let map = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 4;
    const gc = c.getContext('2d');
    const gr = gc.createLinearGradient(0, 0, 32, 0);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, '#eeeeee'); gr.addColorStop(0.62, '#a4a4a4'); gr.addColorStop(0.8, '#d6d6d6'); gr.addColorStop(1, '#ffffff');
    gc.fillStyle = gr; gc.fillRect(0, 0, 32, 4);
    map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  _roofMat = new THREE.MeshLambertMaterial({ vertexColors: true, map });
  return _roofMat;
}

// «BUS SOLO» con su flecha, en blanco sobre fondo transparente (se lee al llegar a la parada)
let _busSolo;
function busSoloMat() {
  if (_busSolo !== undefined) return _busSolo;
  if (typeof document === 'undefined') return (_busSolo = null);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = '#f1efe6';
  g.beginPath(); g.moveTo(128, 12); g.lineTo(178, 92); g.lineTo(146, 92); g.lineTo(146, 190); g.lineTo(110, 190); g.lineTo(110, 92); g.lineTo(78, 92); g.closePath(); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 118px system-ui, -apple-system, Helvetica, Arial, sans-serif';
  // letras altas y angostas, como las pintadas en la calzada
  // (de ancho, 2 m a lo sumo con cualquier tipo de letra: caben en el carril más angosto sin tocar las líneas)
  for (const [t, y, k] of [['BUS', 330, 0.78], ['SOLO', 530, 0.6]]) { g.save(); g.translate(128, y); g.scale(Math.min(k, 197 / g.measureText(t).width), 1.5); g.fillText(t, 0, 0); g.restore(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  _busSolo = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  return _busSolo;
}
