// El Colegio Alemán Humboldt de Samborondón por dentro y con su cerramiento (arte original, formas simplificadas):
// los edificios del croquis del colegio (Köln, Berlin, Hamburg, Bremen, Leipzig, Dortmund y el kínder con München
// y Frankfurt), la Plaza Humboldt, la cancha cubierta, la cancha abierta, las de pádel, la piscina junto a Dortmund,
// la cancha FIFA con su pista atlética y sus graderías, el parqueadero, los patios con los juegos del kínder y la
// reja de palos metálicos del frente con las paredes de los costados y de atrás. Las fachadas siguen las fotos que
// mandó Oswaldo: las lamas verticales de colores de Köln y Hamburg, el kínder blanco con sus barandas, la vela
// naranja del patio. La disposición sale de pipeline/humboldt.mjs (places.celeste.humb).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon, addRibbon, addDisc, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';
import { rng, cen, pointIn, obx, tree, palm, bench, lamp, parkedCar, flag } from './oeste.js';
import { face } from './celestemuros.js';

const TAU = Math.PI * 2;
const NAVY = '#13294b', WHITE = '#f4f3ee', CREAM = '#ece3cf', GLASS = '#5f8aa6', DARKG = '#2c3a44', CONC = '#cfcac0';
const SLATS = ['#9ea3a6', '#c9ccce', '#d9d27a', '#e8c25a', '#e8a94a', '#e79a3c', '#e0703a', '#d8553a', '#c9473a', '#d8603a', '#c9ccce', '#b3b7ba', '#e1e3e4', '#e8c25a', '#e79a3c', '#d8603a', '#c9473a', '#e1e3e4', '#9ea3a6'];
const unflat = (p) => { const o = []; for (let i = 0; i + 1 < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
const minH = (pts) => Math.min(...pts.map(([x, z]) => heightAt(x, z)));
const desc = (H) =>
  'El campus del colegio alemán en Ciudad Celeste, entre la Av. León Febres Cordero y la Vía San Nicolás: el parqueadero de la entrada principal, los edificios Köln, Berlin y Hamburg con sus lamas de colores, la Plaza Humboldt, Bremen, Leipzig, el kínder con München y Frankfurt y sus patios de juegos, la cancha cubierta, la cancha abierta, las canchas de pádel, la piscina junto a Dortmund y la cancha de fútbol con la pista atlética y sus graderías. ' +
  `El cerramiento es una reja de palos metálicos al frente y paredes a los costados y atrás${H.gates.length ? `, con ${H.gates.length === 1 ? 'una entrada' : H.gates.length + ' entradas'}` : ''}. ` +
  '(El contorno, la pista, la cancha y la piscina son de OpenStreetMap; los edificios siguen la imagen satelital y el croquis del colegio, con formas y alturas aproximadas.)';

export function humboldtInit(ce, H, info, pos) {
  const north = ce.north, w = ce.w, low = north.lowSpec;
  if (w.noCampus) w.noCampus.push(/Humboldt/i);
  // ---------- sólidos desde el inicio: los edificios, el cerramiento y los pilares de las entradas ----------
  H.solid.forEach((r, i) => ce.solidOnce('hb-' + i, r));
  for (const L of [H.reja, H.pared]) for (let i = 0; i + 3 < L.length; i += 4) w.addSeg(w.waterSegs, L[i], L[i + 1], L[i + 2], L[i + 3]);
  for (const [i, G] of H.gates.entries()) {
    const tx = -G.oz, tz = G.ox;
    for (const s of [-1, 1]) ce.post(`hbg-${i}-${s}`, G.x + tx * s * (G.w / 2 + 0.5), G.z + tz * s * (G.w / 2 + 0.5), 1.1);
    if (G.main) { const [x, z] = gPt(G, G.w / 2 + 4.5, -3.5); ce.post(`hbg-${i}-garita`, x, z, 3.2); }
  }
  // los árboles del bosque no entran a los edificios ni a las canchas
  for (const o of H.blds) w.treeClear.push({ x: o.x, z: o.z, r: Math.max(o.L, o.D) / 2 + 3 });
  for (const o of [H.cubierta, H.abierta, H.padel, ...H.grad, ...H.terr]) w.treeClear.push({ x: o.x, z: o.z, r: Math.max(o.L, o.D) / 2 + 2 });
  if (H.pista) { const ob = orientedBox(H.pista); w.treeClear.push({ x: ob.cx, z: ob.cz, r: ob.L / 2 + 4 }); }
  // ---------- dónde y qué tan lejos se arma cada parte ----------
  const lot = ce.S.lots && ce.S.lots.humboldt;
  const [cx, cz] = lot ? cen(lot) : [H.blds[0].x, H.blds[0].z];
  let R = 0;
  if (lot) for (let i = 0; i < lot.length; i += 2) R = Math.max(R, Math.hypot(lot[i] - cx, lot[i + 1] - cz));
  info('ce-humboldt', 'Colegio Alemán Humboldt (Samborondón)', desc(H), cx, cz, R + 30, { short: 'Colegio Alemán', big: true });
  // los edificios y los patios (mitad oeste)
  {
    let bx = 0, bz = 0, r = 0;
    for (const o of H.blds) { bx += o.x / H.blds.length; bz += o.z / H.blds.length; }
    for (const o of H.blds) r = Math.max(r, Math.hypot(o.x - bx, o.z - bz) + Math.max(o.L, o.D) / 2);
    north.site('ce-humboldt', bx, bz, r + 170, () => campus(ce, H));
  }
  // la cancha, la pista, las graderías, el pádel y la piscina (mitad este)
  {
    const P = H.pista ? cen(H.pista) : [H.padel.x, H.padel.z];
    north.site('ce-humb-dep', P[0], P[1], 230, () => deportes(ce, H));
  }
  // el cerramiento y las entradas
  north.site('ce-humb-cerco', cx, cz, R + 160, () => cerco(ce, H));
  const main = H.gates.find((g) => g.main);
  if (main) pos(['humboldtsamborondon', 'colegioalemansamborondon', 'humboldtceleste'], gPt(main, 0, 14));
}

// un punto de una entrada: u a lo ancho (a lo largo del cerramiento), v hacia afuera
function gPt(G, u, v) { const tx = -G.oz, tz = G.ox; return [G.x + tx * u + G.ox * v, G.z + tz * u + G.oz * v]; }
// el marco de un rectángulo del plano: u a lo largo, v de fondo
function fr(o) {
  const ux = o.ux, uz = o.uz, vx = -uz, vz = ux, a = Math.atan2(uz, ux);
  const P = (u, v) => [o.x + ux * u + vx * v, o.z + uz * u + vz * v];
  const corners = (pu = 0, pv = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => P(su * (o.L / 2 + pu), sv * (o.D / 2 + pv)));
  const box = (b, u, v, y, l, h, d, col, da = 0) => { const [x, z] = P(u, v); obx(b, x, y, z, l, h, d, a + da, col); };
  return { ...o, vx, vz, a, P, corners, box, flat: (pu, pv) => corners(pu, pv).flat() };
}
function ground(ce, b, flat, dy, col) { addFlatPolygon(b, ce.h.ccw(flat), dy, col, heightAt); }

// ---------------------------------------------------------------------------------------------------------------
// los edificios y los patios
function campus(ce, H) {
  const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder();
  const low = ce.north.lowSpec, r = rng(9123);
  // el parqueadero de la entrada principal, con sus puestos y carros
  if (H.parq) {
    ground(ce, b, H.parq, 0.06, '#55585c');
    const ob = orientedBox(H.parq), tx = -ob.uz, tz = ob.ux, poly = H.parq;
    let n = 0;
    const max = low ? 8 : 22;
    for (let v = -ob.Wd / 2 + 4; v < ob.Wd / 2 - 3; v += 13) for (const sv of [-2.6, 2.6]) for (let u = -ob.L / 2 + 2; u < ob.L / 2 - 2; u += 2.7) {
      const x = ob.cx + ob.ux * u + tx * (v + sv), z = ob.cz + ob.uz * u + tz * (v + sv);
      if (!pointIn(x, z, poly) || !pointIn(x + tx * 3 * Math.sign(sv), z + tz * 3 * Math.sign(sv), poly)) continue;
      const y = heightAt(x, z);
      obx(b, x - ob.ux * 1.35, y + 0.07, z - ob.uz * 1.35, 0.1, 0.02, 5, ob.angle, '#e8e6df');
      if (n < max && r() < 0.42) { parkedCar(b, x, y, z, ob.angle + Math.PI / 2, ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf'][Math.floor(r() * 6)]); n++; }
    }
  }
  // la tierra de las próximas edificaciones
  for (const t of H.tierra || []) ground(ce, b, t, 0.05, '#b89c74');
  // la Plaza Humboldt: el círculo de tierra con bancas y árboles alrededor
  {
    const P = H.plaza, y = heightAt(P.x, P.z);
    addDisc(b, P.x, P.z, P.r, 0.07, new THREE.Color('#c8ad85'), heightAt, 28);
    addDisc(b, P.x, P.z, 2.2, 0.1, new THREE.Color('#9c9488'), heightAt, 12);
    tree(b, P.x, y + 0.1, P.z, 1.2, '#4c8a3c');
    const nb = low ? 4 : 8;
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * TAU, x = P.x + Math.cos(a) * (P.r - 1.6), z = P.z + Math.sin(a) * (P.r - 1.6);
      bench(b, x, heightAt(x, z), z, a + Math.PI / 2);
    }
  }
  // el sendero de madera del kínder
  if (H.sendero) addRibbon(b, H.sendero, 2.2, 0.16, new THREE.Color('#9a6f48'), { hfn: heightAt, step: 3 });
  // los edificios
  for (const o of H.blds) edificio(ce, b, bw, gl, fr(o), low);
  // la franja curva del kínder y sus terrazas cubiertas
  kinder(ce, b, bw, H, low);
  // los juegos del kínder: la torre de madera con su resbaladera, sobre piso de caucho
  for (const [x, z] of H.juegos) {
    const y = heightAt(x, z), a = r() * TAU, ca = Math.cos(a), sa = Math.sin(a);
    addDisc(b, x, z, 5.5, 0.08, new THREE.Color('#d46a3a'), heightAt, 16);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.addGeometry(PRIM.box, M(x + ca * u - sa * v, y + 1.6, z + sa * u + ca * v, 0.18, 3.2, 0.18), '#8a5a35');
    obx(b, x, y + 1.4, z, 2.3, 0.12, 2.3, a, '#a8784c');
    b.addGeometry(PRIM.cone4, M(x, y + 3.6, z, 3.1, 1.1, 3.1, -a + Math.PI / 4), '#c9473a');
    // la resbaladera
    b.addGeometry(PRIM.box, M(x + ca * 2.6, y + 0.75, z + sa * 2.6, 3.4, 0.08, 0.8, -a, 0, -0.42), '#2f8fd1');
    // los columpios
    const sx = x - sa * 4, sz = z + ca * 4;
    for (const s of [-1.6, 1.6]) b.addGeometry(PRIM.box, M(sx + ca * s, y + 1.2, sz + sa * s, 0.12, 2.4, 0.12), '#3d6e52');
    obx(b, sx, y + 2.4, sz, 3.4, 0.12, 0.12, a, '#3d6e52');
  }
  // la vela naranja del patio
  for (const [x, z] of H.vela) {
    const y = heightAt(x, z), P = [[-5, -3, 3.6], [5, -3.5, 4.6], [0.5, 4.5, 3.9]].map(([u, v, h]) => [x + u, y + h, z + v]);
    for (const p of P) b.addGeometry(PRIM.cyl6, M(p[0], y + (p[1] - y) / 2, p[2], 0.14, p[1] - y + 0.3, 0.14), '#5f6468');
    face(b, P, '#ec8a2d');
  }
  // los árboles
  for (let i = 0; i + 1 < H.arb.length; i += 2) {
    const x = H.arb[i], z = H.arb[i + 1], y = heightAt(x, z), k = r();
    if (low && k < 0.35) continue;
    if (k < 0.16) palm(b, x, y, z, 0.8 + r() * 0.3);
    else tree(b, x, y, z, 0.9 + r() * 0.5, ['#4f8a3f', '#3f7a35', '#5b9446'][Math.floor(r() * 3)]);
  }
  return ce.pack(g, b, bw, gl);
}

// un edificio del colegio según su tipo; f.fv dice qué fachada larga es el frente (−1 o 1 en v)
function edificio(ce, b, bw, gl, f, low) {
  const y = minH(f.corners()) - 0.2, h = f.h, L = f.L, D = f.D, fv = f.fv || -1;
  const fronts = low ? [fv] : [fv, -fv];
  const sign = (text, bg, yy, side = fv) => { const [x, z] = f.P(0, side * (D / 2 + 0.45)); ce._signs.push([text, Math.min(L * 0.5, text.length * 0.62 + 1.2), 1.1, { bg, fg: '#ffffff' }, x, yy, z, f.vx * side, f.vz * side]); };
  const ribbons = (y0, y1, step, col = GLASS, inset = 0.6) => {
    for (let yy = y0; yy + 1.2 < y1; yy += step) for (const s of [-1, 1]) {
      f.box(b, 0, s * (D / 2 + 0.05), y + yy, L - inset * 2, 1.5, 0.18, col);
      f.box(b, s * (L / 2 + 0.05), 0, y + yy, 0.18, 1.5, D - inset * 2, col);
    }
  };
  const body = (col, roof = '#b9b4aa') => addPrism(b, ce.h.ccw(f.flat()), y, y + h, col, roof, { windows: false });
  if (f.t === 'lamas') {
    // planta baja de vidrio un poco metida, los pisos de arriba con lamas verticales de colores y bandas oscuras
    addPrism(b, ce.h.ccw(f.flat(-0.8, -0.8)), y, y + 4, '#3d4e5a', '#3d4e5a', { windows: false });
    addPrism(b, ce.h.ccw(f.flat()), y + 4, y + h, '#d9d8d2', '#b9b4aa', { windows: false });
    for (let u = -L / 2 + 3; u < L / 2 - 2; u += 6) for (const s of [-1, 1]) f.box(b, u, s * (D / 2 - 0.5), y, 0.45, 4, 0.45, '#e4e2dc');
    const end = f.k === 'koln' ? 13 : 0; // Köln remata en un bloque crema con ventanas corridas oscuras
    // como en la foto: grupos de lamas que pasan del gris al amarillo, al naranja y al rojo, y vuelven al gris, bajo un
    // remate que sube en una onda suave hacia un extremo
    const sp = low ? 1.1 : 0.55, rr = rng(f.k.length * 97 + 13), LL = L - end;
    const wave = (u) => { const t = (u + L / 2) / LL; return 1.3 * Math.sin(Math.PI * t * 0.85) - 0.3; };
    for (const s of fronts) {
      for (let u = -L / 2 + 0.4; u < L / 2 - end - 0.2; u += sp) {
        const t = (u + L / 2) / LL, j = Math.floor(t * SLATS.length + (rr() - 0.5) * 1.6);
        const c = SLATS[Math.max(0, Math.min(SLATS.length - 1, j))];
        for (const [y0, y1] of [[4.4, 7.9], [8.5, h - 0.9 + wave(u)]]) f.box(b, u, s * (D / 2 + 0.3), y + y0, 0.24, y1 - y0, 0.14, c);
      }
      for (const yy of [4.0, 7.9]) f.box(b, -end / 2, s * (D / 2 + 0.35), y + yy, L - end + 0.2, 0.6, 0.3, '#3a3f44');
      for (let u = -L / 2 + 0.5; u < L / 2 - end; u += 1) f.box(b, u, s * (D / 2 + 0.3), y + h - 0.9 + wave(u), 1.05, 0.45, 0.4, '#3a3f44');
    }
    if (end) {
      f.box(b, L / 2 - end / 2, 0, y + 4, end, h - 4 + 0.3, D + 0.4, CREAM);
      for (const yy of [5, 8.8]) { f.box(b, L / 2 - end / 2, 0, y + yy, end - 1.5, 1.4, D + 0.6, DARKG); f.box(b, L / 2 + 0.1, 0, y + yy, 0.4, 1.4, D - 2, DARKG); }
    }
    sign(f.n.toUpperCase(), NAVY, y + h - 2.7);
  } else if (f.t === 'crema') {
    body('#ece5d3');
    ribbons(1.2, h - 1, 3.4);
    f.box(b, 0, 0, y + h, L + 0.6, 0.6, D + 0.6, '#d8cfba');
    sign(f.n.toUpperCase(), NAVY, y + h - 1.6);
  } else if (f.t === 'madera') {
    // Bremen: blanco con paneles de madera, dos claraboyas en el techo y el letrero MINT
    body(WHITE, '#e8e7e2');
    ribbons(1.2, h - 1, 3.8, '#6d8ea3', 1.5);
    for (const s of fronts) for (let u = -L / 2 + 4; u < L / 2 - 3; u += 9) f.box(b, u, s * (D / 2 + 0.25), y + 4.4, 2.6, h - 5.6, 0.25, '#a8743f');
    for (const s of [-1, 1]) {
      const [x, z] = f.P(s * L * 0.22, 0);
      obx(b, x, y + h, z, L * 0.22, 1.2, D * 0.42, f.a, '#9fc2d6');
      obx(b, x, y + h + 1.2, z, L * 0.22 + 0.4, 0.2, D * 0.42 + 0.4, f.a, '#e8e7e2');
    }
    sign('MINT', '#1b6f8a', y + h - 2.2);
    sign(f.n.toUpperCase(), NAVY, y + 2.6, -fv);
  } else if (f.t === 'oscuro') {
    // Leipzig: lamas de madera oscura sobre una planta baja de vidrio
    addPrism(b, ce.h.ccw(f.flat()), y, y + h, '#4b3b2e', '#6b6a66', { windows: false });
    f.box(b, 0, 0, y + 0.2, L + 0.3, 3.4, D + 0.3, '#3d4e5a');
    const sp = low ? 1.4 : 0.7;
    for (const s of fronts) for (let u = -L / 2 + 0.5; u < L / 2 - 0.3; u += sp) f.box(b, u, s * (D / 2 + 0.22), y + 3.8, 0.22, h - 4.4, 0.12, u % 2 > 1 ? '#5e4836' : '#3f3126');
    for (const s of [-1, 1]) for (let v = -D / 2 + 0.5; v < D / 2 - 0.3; v += low ? 2.8 : 1.4) f.box(b, s * (L / 2 + 0.22), v, y + 3.8, 0.12, h - 4.4, 0.22, '#4a392b');
    sign(f.n.toUpperCase(), '#3a2c22', y + 2.7, -fv);
  } else if (f.t === 'blanco') {
    // Dortmund: blanco de dos pisos con una franja amarilla
    body(WHITE, '#d9d7d0');
    ribbons(1.0, h - 0.6, 3.5);
    f.box(b, 0, fv * (D / 2 + 0.1), y + h - 1.1, L + 0.3, 0.8, 0.4, '#e9c349');
    sign(f.n.toUpperCase(), NAVY, y + h - 2.4);
  } else {
    // el kínder: blanco con barandas blancas en el balcón del segundo piso y franjas beige y terracota
    body('#f6f4ee', '#d8d4c9');
    f.box(b, 0, fv * (D / 2 + 1.1), y + 3.4, L, 0.3, 2.2, '#efece4');
    for (let u = -L / 2 + 0.5; u < L / 2; u += low ? 2 : 1) f.box(b, u, fv * (D / 2 + 2.1), y + 3.7, 0.06, 1.05, 0.06, '#ffffff');
    f.box(b, 0, fv * (D / 2 + 2.1), y + 4.75, L, 0.08, 0.1, '#ffffff');
    ribbons(0.9, h - 0.4, 3.5, '#6f97b1', 1.2);
    f.box(b, -L / 4, fv * (D / 2 + 0.1), y + h - 0.9, L / 2, 0.9, 0.3, '#c9714a');
    f.box(b, L / 4, fv * (D / 2 + 0.1), y + h - 0.9, L / 2, 0.9, 0.3, '#d9c6a2');
    sign(f.n.toUpperCase(), '#c9714a', y + h + 0.6);
  }
}

// la franja curva del kínder (segundo piso con barandas hacia el patio) y sus terrazas cubiertas de un piso
function kinder(ce, b, bw, H, low) {
  const K = H.kinder, P = unflat(K.p), wd = K.w, h = K.h;
  const toward = H.juegos[0] || [H.plaza.x, H.plaza.z];
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    let vx = -uz, vz = ux;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if ((toward[0] - mx) * vx + (toward[1] - mz) * vz < 0) { vx = -vx; vz = -vz; }
    const f = fr({ x: mx, z: mz, ux, uz, L: L + 0.6, D: wd, h, fv: Math.sign(vx * -uz + vz * ux) || 1, t: 'kinder', k: 'kinder' + i, n: '' });
    const y = minH(f.corners()) - 0.2, fv = f.fv;
    addPrism(b, ce.h.ccw(f.flat()), y, y + h, '#f6f4ee', '#d8d4c9', { windows: false });
    f.box(b, 0, fv * (wd / 2 + 1.1), y + 3.4, L, 0.3, 2.2, '#efece4');
    for (let u = -L / 2 + 0.5; u < L / 2; u += low ? 2 : 1) f.box(b, u, fv * (wd / 2 + 2.1), y + 3.7, 0.06, 1.05, 0.06, '#ffffff');
    f.box(b, 0, fv * (wd / 2 + 2.1), y + 4.75, L, 0.08, 0.1, '#ffffff');
    for (const s of [-1, 1]) for (const yy of [0.9, 4.4]) f.box(b, 0, s * (wd / 2 + 0.05), y + yy, L - 1.5, 1.5, 0.18, '#6f97b1');
    f.box(b, 0, -fv * (wd / 2 + 0.1), y + h - 0.9, L, 0.9, 0.3, i % 2 ? '#c9714a' : '#d9c6a2');
  }
  for (const o of H.terr) {
    const f = fr(o), y = minH(f.corners()) - 0.2;
    addPrism(b, ce.h.ccw(f.flat(-1.5, -1.5)), y, y + 3.4, '#f6f4ee', '#d8d4c9', { windows: false });
    for (const s of [-1, 1]) f.box(b, 0, s * (f.D / 2 - 1.45), y + 0.8, f.L - 4, 1.7, 0.16, '#6f97b1');
    f.box(b, 0, 0, y + 3.4, f.L, 0.35, f.D, '#ffffff');
    for (let u = -f.L / 2 + 0.4; u <= f.L / 2; u += f.L / 6) for (const s of [-1, 1]) f.box(b, u, s * (f.D / 2 - 0.4), y, 0.3, 3.4, 0.3, '#ffffff');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// la cancha, la pista, las graderías, las canchas de pádel, la cancha cubierta y la abierta, y la piscina
function offsetRing(pts, d) {
  // corre cada vértice d metros hacia adentro (para una forma convexa como la pista)
  const n = pts.length, [cx, cz] = pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  return pts.map(([x, z], i) => {
    const p = pts[(i - 1 + n) % n], q = pts[(i + 1) % n];
    let nx = -(q[1] - p[1]), nz = q[0] - p[0];
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if ((cx - x) * nx + (cz - z) * nz < 0) { nx = -nx; nz = -nz; }
    return [x + nx * d, z + nz * d];
  });
}
function deportes(ce, H) {
  const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), low = ce.north.lowSpec;
  // la pista atlética roja con sus carriles, y la cancha de fútbol con sus líneas
  if (H.pista) {
    const T = unflat(H.pista);
    // (la vía de OSM va por la mitad de la pista: seis carriles de 1,22 m a cada lado de ella)
    ground(ce, b, offsetRing(T, -4.4).flat(), 0.08, '#b4513e');
    ground(ce, b, offsetRing(T, 3.9).flat(), 0.1, '#4f9a48');
    for (let k = 0; k <= 6; k++) { const Lr = offsetRing(T, -3.7 + k * 1.22); addRibbon(b, [...Lr.flat(), ...Lr[0]], 0.08, 0.095, new THREE.Color('#f2efe8'), { hfn: heightAt, caps: false }); }
  }
  if (H.cancha) {
    const ob = orientedBox(H.cancha), tx = -ob.uz, tz = ob.ux, Lh = ob.L / 2, Wh = ob.Wd / 2;
    ground(ce, b, H.cancha, 0.12, '#55a64c');
    const P = (u, v) => [ob.cx + ob.ux * u + tx * v, ob.cz + ob.uz * u + tz * v];
    const line = (pts) => addRibbon(b, pts.flatMap(([u, v]) => P(u, v)), 0.12, 0.135, new THREE.Color('#ffffff'), { hfn: heightAt, caps: false });
    // franjas del césped
    for (let k = 0; k < 10; k += 2) { const u0 = -Lh + (k * ob.L) / 10, u1 = u0 + ob.L / 10; ground(ce, b, [P(u0, -Wh), P(u1, -Wh), P(u1, Wh), P(u0, Wh)].flat(), 0.125, '#4c9844'); }
    line([[-Lh + 1, -Wh + 1], [Lh - 1, -Wh + 1], [Lh - 1, Wh - 1], [-Lh + 1, Wh - 1], [-Lh + 1, -Wh + 1]]);
    line([[0, -Wh + 1], [0, Wh - 1]]);
    const circ = []; for (let k = 0; k <= 24; k++) circ.push([Math.cos((k / 24) * TAU) * 9.15, Math.sin((k / 24) * TAU) * 9.15]);
    line(circ);
    for (const s of [-1, 1]) {
      line([[s * (Lh - 1), -20], [s * (Lh - 17.5), -20], [s * (Lh - 17.5), 20], [s * (Lh - 1), 20]]);
      line([[s * (Lh - 1), -9], [s * (Lh - 6.5), -9], [s * (Lh - 6.5), 9], [s * (Lh - 1), 9]]);
      // los arcos
      const yy = minH([P(s * (Lh - 1), 0)]);
      for (const v of [-3.66, 3.66]) { const [x, z] = P(s * (Lh - 1), v); b.addGeometry(PRIM.cyl6, M(x, yy + 1.22, z, 0.12, 2.44, 0.12), '#ffffff'); }
      const [x, z] = P(s * (Lh - 1), 0);
      obx(b, x, yy + 2.38, z, 7.4, 0.12, 0.12, Math.atan2(tz, tx), '#ffffff');
    }
  }
  // las graderías techadas junto a la pista
  for (const o of H.grad) {
    const f = fr(o), y = minH(f.corners());
    const back = (() => { const ob = H.pista ? orientedBox(H.pista) : null; if (!ob) return 1; const [x, z] = f.P(0, 1); return Math.hypot(x - ob.cx, z - ob.cz) > Math.hypot(f.x - ob.cx, f.z - ob.cz) ? 1 : -1; })();
    const rows = 5;
    for (let k = 0; k < rows; k++) f.box(b, 0, back * (-f.D / 2 + 1 + (k * (f.D - 2)) / rows), y, f.L, 0.5 + k * 0.5, (f.D - 2) / rows + 0.05, k % 2 ? '#c9c5bc' : '#d6d2c9');
    for (let k = 0; k < rows; k++) f.box(b, 0, back * (-f.D / 2 + 1 + ((k + 0.5) * (f.D - 2)) / rows), y + 0.5 + k * 0.5, f.L - 1, 0.08, 0.5, k % 2 ? '#1d4f9a' : '#e2b33a');
    const top = 0.5 + rows * 0.5 + 3;
    for (let u = -f.L / 2 + 1; u <= f.L / 2 - 0.5; u += f.L / Math.max(2, Math.round(f.L / 9))) f.box(b, u, back * (f.D / 2 - 0.6), y, 0.3, top, 0.3, '#d9dcdf');
    f.box(b, 0, 0, y + top, f.L + 1, 0.25, f.D + 1.5, '#e6e8ea');
  }
  // las canchas de pádel: dos, azules con su borde verde, paredes de vidrio al fondo y malla a los lados
  {
    const f = fr(H.padel), y = minH(f.corners());
    ground(ce, b, f.flat(), 0.08, '#2f7a5a');
    for (const s of [-1, 1]) {
      const u = s * f.L / 4, cl = Math.min(f.L / 2 - 2, 10), cd = Math.min(f.D - 2, 20);
      f.box(b, u, 0, y + 0.08, cl, 0.04, cd, '#2a6fb6');
      f.box(b, u, 0, y + 0.12, cl, 0.02, 0.1, '#ffffff');
      f.box(b, u, 0, y + 0.12, 0.08, 0.02, cd * 0.7, '#ffffff');
      f.box(b, u, 0, y + 0.12, cl, 0.9, 0.05, '#20262b');
      for (const sv of [-1, 1]) { f.box(b, u, sv * cd / 2, y, cl, 3, 0.08, '#b7d4e0'); for (const su of [-1, 1]) f.box(b, u + su * cl / 2, sv * cd / 2, y, 0.12, 4, 0.12, '#2b2f33'); }
      for (const su of [-1, 1]) f.box(b, u + su * cl / 2, 0, y + 3.95, 0.08, 0.08, cd, '#2b2f33');
    }
  }
  // la piscina junto a Dortmund
  {
    addPrism(b, ce.h.ccw(H.deck), minH(unflat(H.deck)) - 0.3, minH(unflat(H.deck)) + 0.1, '#d9d1c1', '#e7e0d0', { windows: false });
    const y = minH(unflat(H.pool));
    addPrism(b, ce.h.ccw(H.pool), y - 0.3, y + 0.2, '#f1efe8', '#3fa7d6', { windows: false });
    const ob = orientedBox(H.pool), tx = -ob.uz, tz = ob.ux, n = Math.max(3, Math.floor(ob.Wd / 2.5));
    for (let k = 1; k < n; k++) { const v = -ob.Wd / 2 + (k * ob.Wd) / n; obx(b, ob.cx + tx * v, y + 0.21, ob.cz + tz * v, ob.L - 1, 0.02, 0.12, ob.angle, k % 2 ? '#e94b3c' : '#ffffff'); }
  }
  // la cancha cubierta: techo de lámina a dos aguas sobre columnas, y la cancha abierta oscura al lado
  for (const [o, roof] of [[H.cubierta, true], [H.abierta, false]]) {
    const f = fr(o), y = minH(f.corners());
    ground(ce, b, f.flat(1, 1), 0.07, '#9a9890');
    f.box(b, 0, 0, y + 0.07, f.L, 0.04, f.D, roof ? '#3f7f6a' : '#3a3d42');
    f.box(b, 0, 0, y + 0.115, f.L - 2, 0.01, 0.1, '#f2efe8');
    for (const su of [-1, 1]) f.box(b, su * (f.L / 2 - 1), 0, y + 0.115, 0.1, 0.01, f.D - 2, '#f2efe8');
    for (const su of [-1, 1]) { const [x, z] = f.P(su * (f.L / 2 - 1.6), 0); b.addGeometry(PRIM.cyl6, M(x, y + 1.7, z, 0.12, 3.4, 0.12), '#d0d3d6'); f.box(b, su * (f.L / 2 - 1.5), 0, y + 3.1, 0.1, 1.05, 1.8, '#ffffff'); }
    if (!roof) continue;
    const hc = 7.5, hr = 10.5;
    for (let u = -f.L / 2; u <= f.L / 2 + 0.1; u += f.L / 5) for (const s of [-1, 1]) f.box(b, u, s * (f.D / 2 + 0.5), y, 0.45, hc, 0.45, '#8b9197');
    const Pt = (u, v, yy) => { const [x, z] = f.P(u, v); return [x, yy, z]; };
    for (const s of [-1, 1]) face(b, [Pt(-f.L / 2 - 1, s * (f.D / 2 + 1.5), y + hc), Pt(f.L / 2 + 1, s * (f.D / 2 + 1.5), y + hc), Pt(f.L / 2 + 1, 0, y + hr), Pt(-f.L / 2 - 1, 0, y + hr)], s > 0 ? '#9aa4ab' : '#aab3b9');
    for (const s of [-1, 1]) face(b, [Pt(s * (f.L / 2 + 0.2), -f.D / 2 - 0.5, y + hc), Pt(s * (f.L / 2 + 0.2), f.D / 2 + 0.5, y + hc), Pt(s * (f.L / 2 + 0.2), 0, y + hr)], '#d7dadc');
  }
  return ce.pack(g, b, bw, gl);
}

// ---------------------------------------------------------------------------------------------------------------
// el cerramiento: la reja de palos metálicos del frente y las paredes de los costados y de atrás, con las entradas
function cerco(ce, H) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = ce.north.lowSpec;
  const seg = (L, fn) => { for (let i = 0; i + 3 < L.length; i += 4) { const x1 = L[i], z1 = L[i + 1], x2 = L[i + 2], z2 = L[i + 3], l = Math.hypot(x2 - x1, z2 - z1); if (l > 0.2) fn(x1, z1, x2, z2, l, Math.atan2(z2 - z1, x2 - x1)); } };
  // la reja: zócalo de concreto, postes cada 2,5 m, dos travesaños y palos verticales negros
  const pk = low ? 0.4 : 0.2;
  seg(H.reja, (x1, z1, x2, z2, l, a) => {
    const ux = (x2 - x1) / l, uz = (z2 - z1) / l, y = Math.min(heightAt(x1, z1), heightAt(x2, z2)) - 0.25;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    obx(b, mx, y, mz, l + 0.1, 0.6, 0.3, a, CONC);
    obx(b, mx, y + 0.6, mz, l, 0.07, 0.06, a, '#22272b');
    obx(b, mx, y + 2.45, mz, l, 0.07, 0.06, a, '#22272b');
    for (let s = 0; s <= l; s += 2.5) obx(b, x1 + ux * s, y, z1 + uz * s, 0.14, 2.75, 0.14, a, '#2a2f33');
    for (let s = pk / 2; s < l; s += pk) obx(b, x1 + ux * s, y + 0.55, z1 + uz * s, 0.035, 2.05, 0.035, a, '#1d2125');
  });
  // las paredes: crema con remate y franja baja, con un pilar cada 6 m
  seg(H.pared, (x1, z1, x2, z2, l, a) => {
    const ux = (x2 - x1) / l, uz = (z2 - z1) / l, mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const y = Math.min(heightAt(x1, z1), heightAt(x2, z2), heightAt(mx, mz)) - 0.3;
    obx(b, mx, y, mz, l + 0.22, 3.1, 0.24, a, CREAM);
    obx(b, mx, y + 3.1, mz, l + 0.3, 0.14, 0.38, a, '#c9bba2');
    if (low) return;
    obx(b, mx, y, mz, l + 0.26, 0.7, 0.3, a, '#cfc3ad');
    for (let s = 0; s <= l; s += 6) obx(b, x1 + ux * s, y, z1 + uz * s, 0.45, 3.3, 0.45, a, '#e2d8c2');
  });
  // las entradas: pilares, el portón corredizo abierto y, en la principal, la garita, el letrero y las banderas
  for (const G of H.gates) {
    const tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), y = heightAt(G.x, G.z) - 0.05, hw = G.w / 2;
    const box = (u, v, yy, lu, ly, lv, col) => { const [x, z] = gPt(G, u, v); obx(b, x, yy, z, lu, ly, lv, a, col); };
    for (const s of [-1, 1]) { box(s * (hw + 0.5), 0, y, 1.0, 3.2, 1.0, G.front ? '#e8e4da' : CREAM); box(s * (hw + 0.5), 0, y + 3.2, 1.2, 0.25, 1.2, NAVY); }
    // la hoja del portón, corrida hacia un lado por dentro
    box(hw + 0.5 + hw * 0.5, -0.8, y + 0.1, Math.max(2, hw), 0.08, 0.06, '#22272b');
    box(hw + 0.5 + hw * 0.5, -0.8, y + 2.2, Math.max(2, hw), 0.08, 0.06, '#22272b');
    for (let u = hw + 0.7; u < hw + 0.5 + Math.max(2, hw); u += low ? 0.5 : 0.25) box(u, -0.8, y + 0.1, 0.04, 2.2, 0.04, '#1d2125');
    if (!G.main) continue;
    // la garita del guardia, por dentro junto al pilar
    box(hw + 4.5, -3.5, y, 3, 2.8, 3, '#f1efe8');
    box(hw + 4.5, -3.5, y + 1.1, 3.1, 1.1, 3.1, GLASS);
    box(hw + 4.5, -3.5, y + 2.8, 3.8, 0.3, 3.8, NAVY);
    // el letrero con el nombre, sobre un muro bajo afuera, a un lado de la entrada
    box(-(hw + 6), 2.5, y, 8, 1.4, 0.6, '#e8e4da');
    const [sx, sz] = gPt(G, -(hw + 6), 2.86);
    ce._signs.push(['COLEGIO ALEMÁN HUMBOLDT', 7.4, 1.2, { bg: NAVY, fg: '#ffffff', sub: 'SAMBORONDÓN' }, sx, y + 2.1, sz, G.ox, G.oz]);
    // las banderas del Ecuador y de Alemania, por dentro
    for (const [k, u] of [['ec', -(hw + 3)], ['de', -(hw + 7)]]) {
      const [x, z] = gPt(G, u, -4), yy = heightAt(x, z);
      if (k === 'ec') { flag(b, x, yy, z, 9, G.ox, G.oz, 'ec'); continue; }
      b.addGeometry(PRIM.cyl6, M(x, yy + 4.5, z, 0.18, 9, 0.18), '#d9dcdf');
      const ftx = -G.oz, ftz = G.ox, fa = Math.atan2(ftz, ftx), fx = x + ftx * 2.05, fz = z + ftz * 2.05;
      [['#1b1b1b', 0], ['#c8102e', 1], ['#f5c400', 2]].forEach(([c, j]) => obx(b, fx, yy + 9 - 0.2 - (j + 1) * 0.65, fz, 3.8, 0.65, 0.06, fa, c));
    }
    for (const s of [-1, 1]) { const [x, z] = gPt(G, s * (hw + 1.8), 1.5); lamp(b, gl, x, heightAt(x, z), z, 4.2); }
  }
  return ce.pack(g, b, null, gl);
}
