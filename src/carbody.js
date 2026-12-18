// Carrocería de los carros de la calle (carmodels.js): cada modelo con su perfil lateral (capó que
// baja hacia la trompa, cabina con caída hacia adentro, maletero, balde o portón), sus faros, su
// parrilla, sus calaveras, sus aros y sus detalles (techo negro, barras, estribos, alerón…).
// Diseños propios inspirados en las proporciones de cada carro: sin logos, emblemas ni letreros.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

// ---------- rasgos de cada modelo ----------
// hl faros: slim (delgados), split (luz diurna arriba y faro abajo), bar (franja de lado a lado),
//    kia (verticales en las esquinas), round (redondos), classic (faros de siempre)
// gr parrilla: closed (eléctrico, cerrada), hex (trapecio grande), bars (barras horizontales cromadas),
//    tiger (angosta al centro), cascade (grande que baja hasta el parachoques), dual (dos pisos con
//    una barra del color del carro al medio), vmotion (con una V cromada)
// tl calaveras: bar (de lado a lado), L (esquineras que doblan al costado), vertical (altas y angostas),
//    round (dos círculos por lado), split (esquina y tapa)
// wh aros: aero (tapa lisa), multi (muchos rayos), five (cinco rayos), steel (de lata con tapacubo)
// roof: techo y pilares negros · rails: barras de techo · clad: plástico en los guardafangos ·
// skid: protector plateado abajo · flares: guardafangos anchos · step: estribos · rollbar: barra en el
// balde · spoiler: alerón · chrome: marco cromado de ventanas · fog: neblineros · wing: ala cromada
const D = {
  'BYD Seal': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'aero', roof: 1 },
  'BYD Sealion': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'multi', roof: 1 },
  'BYD Tang': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'multi', rails: 1, wing: 1 },
  'BYD Yuan Plus': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', rails: 1, wing: 1, clad: 1 },
  'BYD Yuan Pro': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', clad: 1 },
  'Deepal S05': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'aero', roof: 1 },
  'Dongfeng Nammi': { hl: 'round', gr: 'closed', tl: 'bar', wh: 'aero' },
  'Dongfeng Vigo': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', clad: 1 },
  'GAC Aion UT': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'aero' },
  'GAC Aion V': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'multi', rails: 1, skid: 1, clad: 1 },
  'Geely EX2': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'aero' },
  'Geely EX5': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'multi', roof: 1 },
  'Great Wall Ora 5': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', roof: 1 },
  'Hyundai Ioniq 5': { hl: 'classic', gr: 'closed', tl: 'split', wh: 'aero', clad: 1 },
  'Kia EV2': { hl: 'kia', gr: 'closed', tl: 'vertical', wh: 'aero', clad: 1 },
  'Kia EV5': { hl: 'kia', gr: 'closed', tl: 'vertical', wh: 'multi', clad: 1, rails: 1 },
  'Omoda E5': { hl: 'split', gr: 'closed', tl: 'bar', wh: 'multi', roof: 1 },
  'Chery Arrizo 5': { hl: 'classic', gr: 'hex', tl: 'L', wh: 'five', chrome: 1 },
  'Chery Tiggo 2 Pro': { hl: 'classic', gr: 'hex', tl: 'L', wh: 'five', clad: 1, rails: 1 },
  'Chery Tiggo 4 Pro': { hl: 'split', gr: 'hex', tl: 'bar', wh: 'multi', clad: 1, rails: 1, roof: 1 },
  'Chevrolet Aveo': { hl: 'classic', gr: 'dual', tl: 'L', wh: 'steel' },
  'Chevrolet D-Max': { hl: 'slim', gr: 'bars', tl: 'vertical', wh: 'five', flares: 1, step: 1, fog: 1 },
  'Chevrolet Groove': { hl: 'split', gr: 'dual', tl: 'vertical', wh: 'five', clad: 1, rails: 1 },
  'Chevrolet Sail': { hl: 'classic', gr: 'dual', tl: 'L', wh: 'steel' },
  'Chevrolet Spark': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'steel' },
  'Chevrolet Tracker': { hl: 'split', gr: 'dual', tl: 'L', wh: 'multi', clad: 1, roof: 1 },
  'Dongfeng Mage': { hl: 'slim', gr: 'hex', tl: 'bar', wh: 'multi', roof: 1 },
  'Ford F-150': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'multi', flares: 1, step: 1, fog: 1 },
  'Great Wall Poer': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'five', flares: 1, step: 1, rollbar: 1 },
  'Haval H6': { hl: 'slim', gr: 'hex', tl: 'bar', wh: 'multi', rails: 1, chrome: 1 },
  'Hyundai Sonata': { hl: 'bar', gr: 'cascade', tl: 'bar', wh: 'multi', chrome: 1 },
  'Hyundai Creta': { hl: 'split', gr: 'cascade', tl: 'bar', wh: 'multi', clad: 1, rails: 1 },
  'Hyundai Grand i10': { hl: 'classic', gr: 'cascade', tl: 'L', wh: 'steel' },
  'Hyundai Tucson': { hl: 'split', gr: 'cascade', tl: 'split', wh: 'multi', clad: 1 },
  'Kia Picanto': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five' },
  'Kia Rio': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five' },
  'Kia Seltos': { hl: 'split', gr: 'tiger', tl: 'bar', wh: 'multi', clad: 1, rails: 1 },
  'Kia Soluto': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'steel' },
  'Kia Sonet': { hl: 'classic', gr: 'tiger', tl: 'bar', wh: 'five', clad: 1, rails: 1 },
  'Kia Sportage': { hl: 'kia', gr: 'tiger', tl: 'L', wh: 'multi', clad: 1, roof: 1 },
  'Mazda 3': { hl: 'slim', gr: 'hex', tl: 'round', wh: 'multi', wing: 1 },
  'Mazda CX-5': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'multi', wing: 1, clad: 1 },
  'Nissan Kicks': { hl: 'split', gr: 'vmotion', tl: 'L', wh: 'multi', clad: 1, roof: 1 },
  'Nissan Versa': { hl: 'slim', gr: 'vmotion', tl: 'L', wh: 'five', chrome: 1 },
  'Nissan X-Trail': { hl: 'split', gr: 'vmotion', tl: 'L', wh: 'multi', clad: 1, rails: 1 },
  'Renault Duster': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'five', clad: 1, rails: 1, skid: 1 },
  'Renault Logan': { hl: 'classic', gr: 'bars', tl: 'L', wh: 'steel' },
  'Suzuki Fronx': { hl: 'split', gr: 'hex', tl: 'bar', wh: 'multi', clad: 1, roof: 1 },
  'Suzuki Swift': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'five', spoiler: 1 },
  'Toyota Corolla Cross': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'multi', clad: 1, rails: 1 },
  'Toyota Fortuner': { hl: 'slim', gr: 'bars', tl: 'L', wh: 'multi', rails: 1, skid: 1, step: 1, chrome: 1 },
  'Toyota Hilux': { hl: 'slim', gr: 'bars', tl: 'vertical', wh: 'five', step: 1, rollbar: 1, fog: 1 },
  'Toyota Raize': { hl: 'slim', gr: 'hex', tl: 'bar', wh: 'five', clad: 1, roof: 1 },
  'Toyota Yaris': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'steel' },
  // solo de la policía (police.js): no salen en el tráfico
  'Kia Sportage 2015': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five', clad: 1 },
  'Kia Cerato 2015': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five' },
  'Kia Tasman': { hl: 'kia', gr: 'bars', tl: 'vertical', wh: 'multi', flares: 1, step: 1 },
  'Dongfeng Z9': { hl: 'slim', gr: 'bars', tl: 'vertical', wh: 'five', flares: 1, step: 1 },
};
export const designOf = (m) => D[m.name] || { hl: m.ev ? 'slim' : 'classic', gr: m.ev ? 'closed' : 'hex', tl: 'L', wh: 'five' };

const GLASS = '#1d2a35', DARK = '#17181a', PLASTIC = '#26272a', CHROME = '#b4b9be', TIRE = '#131313', SMOKE = '#2c3136', PLATE = '#e7e6df';

// ---------- medidas comunes al casco y a las luces ----------
export function dims(m) {
  const { L, W, H, sil, o } = m;
  const X = L / 2;
  const pk = sil === 'p', big = pk || sil === 'x';
  const r = big ? 0.39 : sil === 'u' ? 0.36 : o.tiny ? 0.29 : 0.32; // radio de rueda
  const cl = big ? 0.4 : sil === 'u' ? 0.28 : 0.19; // despeje
  const belt0 = pk ? 1.18 : sil === 'x' ? 1.12 : sil === 'u' ? 0.98 : sil === 'h' ? 0.86 : 0.82;
  const belt = Math.min(belt0, H - 0.47);
  const hoodDrop = big ? 0.05 : sil === 'u' ? 0.09 : m.ev ? 0.15 : 0.11;
  const hoodFront = belt - hoodDrop, noseTop = hoodFront - 0.06;
  const tw = W - 0.04;
  let hood, deck;
  if (sil === 'h') { hood = L * (o.tiny ? 0.2 : 0.23); deck = 0.1; }
  else if (sil === 's') { hood = L * 0.27; deck = L * 0.2; }
  else if (sil === 'f') { hood = L * 0.29; deck = L * 0.15; }
  else if (sil === 'u') { hood = L * 0.24; deck = 0.08; }
  else if (sil === 'x') { hood = L * 0.23; deck = 0.05; }
  else { hood = L * 0.25; deck = L * 0.31; }
  const xf = X - hood, xr = -X + deck;
  const deckY = sil === 's' || sil === 'f' ? belt + 0.03 : belt;
  const ch = H - belt;
  const boxy = big || o.box;
  const slopeF = Math.min(1.0, ch * (boxy ? 0.85 : sil === 'f' ? 1.7 : o.tiny ? 1.05 : 1.35));
  const slopeR = sil === 's' ? ch * 1.0 : sil === 'f' ? ch * 1.75 : o.coupe ? ch * 1.15 : sil === 'h' ? ch * 0.5 : sil === 'p' ? 0.05 : ch * 0.3;
  const roofF = xf - slopeF, roofR = xr + slopeR;
  const cw = W - (big ? 0.12 : 0.16);
  const tumble = big || o.box ? 0.1 : 0.15;
  const wb = pk ? L * 0.6 : L * (o.tiny ? 0.67 : 0.63);
  const fxw = X - (L - wb) * (pk ? 0.38 : 0.45), rxw = fxw - wb;
  const bedFloor = belt - 0.42;
  return { X, W, H, L, r, cl, belt, hoodFront, noseTop, tw, xf, xr, deckY, ch, slopeF, slopeR, roofF, roofR, cw, tumble, fxw, rxw, bedFloor, pk, big, faceLo: cl + 0.16 };
}

// ---------- ayudantes de malla con caras planas ----------
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
function tri(b, p, q, s, c, hint) {
  _a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  _b.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
  _n.crossVectors(_a, _b);
  if (_n.lengthSq() < 1e-12) return;
  if (hint && _n.x * hint[0] + _n.y * hint[1] + _n.z * hint[2] < 0) { const t = q; q = s; s = t; _n.negate(); }
  _n.normalize();
  const i = b.vert(p[0], p[1], p[2], _n.x, _n.y, _n.z, c);
  b.vert(q[0], q[1], q[2], _n.x, _n.y, _n.z, c);
  b.vert(s[0], s[1], s[2], _n.x, _n.y, _n.z, c);
  b.tri(i, i + 1, i + 2);
}
function quad(b, p, q, s, t, c, hint) { tri(b, p, q, s, c, hint); tri(b, p, s, t, c, hint); }
const col = (c) => new THREE.Color(c);

// prisma de un perfil lateral [x, y] (en sentido antihorario) con medio ancho por vértice
function prism(b, pts, hw, color) {
  const c = col(color), n = pts.length, H = pts.map(([x, y]) => hw(x, y));
  const v2 = pts.map(([x, y]) => new THREE.Vector2(x, y));
  let tris = [];
  try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { tris = []; }
  for (const s of [1, -1]) {
    for (const t of tris) tri(b, [...pts[t[0]], s * H[t[0]]], [...pts[t[1]], s * H[t[1]]], [...pts[t[2]], s * H[t[2]]], c, [0, 0, s]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [x0, y0] = pts[i], [x1, y1] = pts[j];
    const hint = [y1 - y0, -(x1 - x0), 0];
    quad(b, [x0, y0, H[i]], [x1, y1, H[j]], [x1, y1, -H[j]], [x0, y0, -H[i]], c, hint);
  }
}
// panel plano sobre el costado (los dos lados): polígono [x, y] a z = ±(hw(x,y) + off)
function sidePanel(b, pts, hw, off, color) {
  const c = col(color);
  const v2 = pts.map(([x, y]) => new THREE.Vector2(x, y));
  let tris = [];
  try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { tris = []; }
  for (const s of [1, -1]) for (const t of tris) {
    const P = t.map((k) => [pts[k][0], pts[k][1], s * (hw(pts[k][0], pts[k][1]) + off)]);
    tri(b, P[0], P[1], P[2], c, [0, 0, s]);
  }
}
// panel sobre una arista inclinada del perfil (parabrisas, luneta): de e0 a e1, recortado y despegado
function edgePanel(b, e0, e1, hw0, hw1, t0, t1, inset, off, color) {
  const dx = e1[0] - e0[0], dy = e1[1] - e0[1], l = Math.hypot(dx, dy) || 1;
  let nx = dy / l, ny = -dx / l; // normal hacia afuera de un perfil antihorario
  const P = (t, s) => {
    const x = e0[0] + dx * t + nx * off, y = e0[1] + dy * t + ny * off;
    const h = (hw0 + (hw1 - hw0) * t - inset) * s;
    return [x, y, h];
  };
  quad(b, P(t0, 1), P(t1, 1), P(t1, -1), P(t0, -1), col(color), [nx, ny, 0]);
}
const bx = (b, x, y, z, sx, sy, sz, c, ry = 0, rx = 0, rz = 0) => b.addGeometry(PRIM.box, M(x, y, z, sx, sy, sz, ry, rx, rz), c);
const both = (fn) => { fn(1); fn(-1); };
// piezas planas de una sola cara: lo que solo se ve de un lado no necesita una caja (12 triángulos)
const FLAT = {
  disk12: new THREE.CircleGeometry(0.5, 12), disk8: new THREE.CircleGeometry(0.5, 8),
  ring12: new THREE.RingGeometry(0.41, 0.5, 12, 1), tube12: new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true),
  quad: new THREE.PlaneGeometry(1, 1),
};
// mirando al costado s (+z o -z), girada rz dentro de su plano
const sideFlat = (b, geo, x, y, z, sx, sy, s, c, rz = 0) => b.addGeometry(geo, M(x, y, z, sx, sy, 1, s > 0 ? 0 : Math.PI, 0, s > 0 ? rz : Math.PI - rz), c);
// mirando hacia adelante (dir 1) o hacia atrás (dir -1)
const endFlat = (b, x, y, z, w, h, c, dir = 1) => b.addGeometry(FLAT.quad, M(x, y, z, w, h, 1, dir * Math.PI / 2), c);

// ---------- casco ----------
// livery: 'policia' (blanco con franjas verdes y defensa), 'militar' (blanco, barras en el balde
// para que se agarren los soldados) o 'muni' (negro con franja gris reflectiva): diseños propios, sin escudos
export function buildCarBody(m, color, taxi, livery) {
  const b = new Builder();
  const d = dims(m), g = designOf(m), { o, sil } = m;
  const { X, r, cl, belt, hoodFront, noseTop, tw, xf, xr, deckY, H, roofF, roofR, cw, tumble, fxw, rxw, pk, big, faceLo, bedFloor } = d;
  const paint = taxi ? TAXI_COLOR : color;
  const pillar = g.roof && !taxi ? DARK : paint;

  // perfil de la parte baja (casco), antihorario desde atrás abajo
  const low = [[-X + 0.12, cl], [X - 0.15, cl], [X, faceLo], [X, noseTop], [X - 0.2, hoodFront], [xf, belt + 0.02]];
  if (pk) low.push([xr, belt + 0.02], [xr - 0.03, bedFloor], [-X, bedFloor], [-X, faceLo]);
  else if (sil === 's' || sil === 'f') low.push([xr, deckY], [-X + 0.14, deckY - 0.01], [-X, deckY - 0.1], [-X, faceLo]);
  else low.push([xr, belt], [-X + 0.03, belt - 0.01], [-X, belt - 0.09], [-X, faceLo]);
  const halfLow = tw / 2;
  const hwLow = (x, y) => {
    let h = halfLow;
    if (x > X - 0.01) h -= 0.1; else if (x > X - 0.25 && y > noseTop - 0.01) h -= 0.07;
    if (x < -X + 0.01) h -= 0.06;
    if (y > belt - 0.13 && x > -X + 0.01 && x < X - 0.25) h -= 0.025;
    if (y <= cl + 0.001) h -= 0.03;
    return h;
  };
  prism(b, low, hwLow, paint);

  // cabina con caída de los costados hacia adentro
  const baseR = pk ? belt + 0.02 : deckY;
  const cab = [[xr, baseR], [xf, belt]];
  const crown = roofF - roofR > 1.0;
  cab.push([roofF, H - 0.05]);
  if (crown) cab.push([roofF - 0.28, H], [roofR + 0.22, H]);
  cab.push([roofR, H - 0.06]);
  const hwCab = (x, y) => cw / 2 - ((y - belt) / (H - belt)) * tumble;
  prism(b, cab, hwCab, paint);
  // techo negro flotante: una tapa oscura sobre el techo
  if (g.roof && !taxi) {
    const top = [[roofR + 0.04, H - 0.055], [roofF - 0.04, H - 0.045]];
    if (crown) top.splice(1, 0, [roofR + 0.22, H + 0.004], [roofF - 0.28, H + 0.004]);
    // como tira gruesa: prisma delgado
    const t2 = top.map(([x, y]) => [x, y + 0.012]).reverse();
    prism(b, top.concat(t2), (x, y) => hwCab(x, y) - 0.02, DARK);
  }

  // vidrios: parabrisas, luneta o vidrio del portón, y ventanas laterales
  edgePanel(b, [xf, belt], [roofF, H - 0.05], hwCab(0, belt), hwCab(0, H - 0.05), 0.05, 0.95, 0.07, 0.012, GLASS);
  if (!pk) edgePanel(b, [roofR, H - 0.06], [xr, baseR], hwCab(0, H - 0.06), hwCab(0, baseR), 0.07, sil === 's' || sil === 'f' ? 0.9 : 0.62, 0.1, 0.012, GLASS);
  else edgePanel(b, [roofR, H - 0.06], [xr, baseR], hwCab(0, H - 0.06), hwCab(0, baseR), 0.12, 0.6, 0.18, 0.012, GLASS);
  // ventana lateral: el perfil de la cabina recortado
  const lerpEdge = (p, q, y) => p[0] + ((y - p[1]) / ((q[1] - p[1]) || 1)) * (q[0] - p[0]);
  const yb = belt + 0.06, yt = H - 0.1;
  const fA = [xf, belt], fB = [roofF, H - 0.05], rA = [xr, baseR], rB = [roofR, H - 0.06];
  const dp = big || sil === 'u' || sil === 'h' ? 0.13 : 0.07; // pilar trasero más grueso en SUV y hatch
  const win = [[lerpEdge(rA, rB, yb) + dp, yb], [lerpEdge(fA, fB, yb) - 0.09, yb], [lerpEdge(fA, fB, yt) - 0.06, yt], [lerpEdge(rA, rB, yt) + dp * 0.7, yt]];
  if (win[1][0] - win[0][0] > 0.6) {
    sidePanel(b, win, hwCab, 0.006, GLASS);
    // pilar B (y C en las SUV y sedanes largos)
    const bpx = pk ? (win[0][0] + win[1][0]) / 2 + 0.05 : win[1][0] - (win[1][0] - win[0][0]) * (sil === 'h' || o.tiny ? 0.5 : 0.46);
    const strip = (x, w, c) => sidePanel(b, [[x - w / 2, yb - 0.01], [x + w / 2, yb - 0.01], [x + w / 2 - 0.02, yt + 0.01], [x - w / 2 - 0.02, yt + 0.01]], hwCab, 0.011, c);
    strip(bpx, 0.08, DARK);
    if ((sil === 'u' || sil === 'x') && m.L > 4.4) strip(win[0][0] + 0.32, 0.06, g.roof ? DARK : pillar);
    if (sil === 's' && !g.chrome) strip(win[0][0] + 0.2, 0.05, paint);
    if (g.chrome) {
      sidePanel(b, [[win[0][0], yb - 0.03], [win[1][0], yb - 0.03], [win[1][0], yb - 0.008], [win[0][0], yb - 0.008]], hwCab, 0.012, CHROME);
    }
    // pilar A del color del carro o negro
    if (g.roof) sidePanel(b, [[win[1][0] + 0.005, yb], [lerpEdge(fA, fB, yb) + 0.01, yb], [lerpEdge(fA, fB, yt) + 0.02, yt + 0.02], [win[2][0] + 0.005, yt]], hwCab, 0.008, DARK);
  }

  // parachoques, parrilla y tomas
  const fz = halfLow - 0.1; // medio ancho de la trompa
  bx(b, X - 0.07, cl + 0.07, 0, 0.16, 0.1, tw - 0.34, PLASTIC); // labio bajo
  front(b, m, d, g, paint, fz);
  rear(b, m, d, g, paint);

  // costados: guardafangos oscuros, plástico, líneas de puertas, manillas
  const arch = g.clad || big ? PLASTIC : '#1a1a1c';
  for (const x of [fxw, rxw]) both((s) => {
    sideFlat(b, FLAT.disk12, x, r + 0.02, s * (halfLow + 0.004), r * 2.32, r * 2.32, s, arch);
    if (g.flares) bx(b, x, r * 1.95 + 0.04, s * (halfLow + 0.03), r * 2.5, 0.08, 0.07, PLASTIC);
  });
  if (g.clad) both((s) => bx(b, (fxw + rxw) / 2, cl + 0.09, s * (halfLow - 0.01), fxw - rxw - r * 2.1, 0.14, 0.04, PLASTIC));
  else both((s) => bx(b, (fxw + rxw) / 2, cl + 0.05, s * (halfLow - 0.005), fxw - rxw - r * 2.2, 0.07, 0.03, sil === 'f' ? DARK : paint));
  // líneas de las puertas y manillas
  const doorTop = belt - 0.02, doorBot = cl + 0.13;
  const doorF = xf - 0.04;
  const doorM = win[1][0] - (win[1][0] - win[0][0]) * 0.47;
  const doorR = pk ? xr + 0.05 : sil === 's' || sil === 'f' ? win[0][0] + 0.08 : Math.min(win[0][0] + 0.1, rxw + r + 0.12);
  const lineAt = (x) => both((s) => sideFlat(b, FLAT.quad, x, (doorTop + doorBot) / 2, s * (halfLow + 0.006), 0.014, doorTop - doorBot, s, DARK));
  lineAt(doorF); lineAt(doorM); lineAt(doorR);
  const handle = m.ev ? paint : g.chrome ? CHROME : paint === '#16181b' ? '#2a2c2f' : DARK;
  for (const x of [doorM + 0.18, doorR + 0.2]) both((s) => bx(b, x, belt - 0.11, s * (halfLow - 0.002), 0.16, 0.035, 0.03, handle));
  // espejos con su brazo
  both((s) => {
    bx(b, xf - 0.1, belt + 0.05, s * (halfLow + 0.03), 0.08, 0.05, 0.1, PLASTIC);
    bx(b, xf - 0.14, belt + 0.1, s * (halfLow + 0.1), 0.13, 0.12, 0.17, m.ev || taxi || g.roof ? (g.roof && !taxi ? DARK : paint) : paint);
  });
  // capó: dos nervaduras suaves (más claras con la luz)
  both((s) => bx(b, (X - 0.2 + xf) / 2, (hoodFront + belt) / 2 + 0.012, s * tw * 0.22, X - 0.25 - xf, 0.012, 0.03, paint, 0, 0, -Math.atan2(belt - hoodFront, X - 0.2 - xf)));

  // balde de la camioneta
  if (pk) {
    const bl = xr - 0.05 - (-X + 0.03), bc = (xr - 0.05 + (-X + 0.03)) / 2;
    bx(b, bc, bedFloor + 0.01, 0, bl, 0.02, tw - 0.16, '#262626');
    both((s) => bx(b, bc, (bedFloor + belt + 0.04) / 2, s * (halfLow - 0.04), bl + 0.06, belt + 0.04 - bedFloor, 0.08, paint));
    bx(b, -X + 0.04, (bedFloor + belt + 0.02) / 2, 0, 0.08, belt + 0.02 - bedFloor, tw - 0.12, paint); // compuerta
    bx(b, -X + 0.0, belt - 0.12, 0, 0.02, 0.06, 0.3, DARK); // manija de la compuerta
    both((s) => bx(b, bc, belt + 0.05, s * (halfLow - 0.04), bl + 0.06, 0.02, 0.1, DARK)); // bordes
    if (g.rollbar) {
      const rx0 = xr - 0.25;
      both((s) => bx(b, rx0, belt + 0.22, s * (halfLow - 0.08), 0.06, 0.4, 0.06, DARK));
      bx(b, rx0, belt + 0.42, 0, 0.06, 0.06, tw - 0.16, DARK);
    }
  }
  // barras de techo
  if (g.rails) both((s) => {
    const y = H + 0.03, z = s * (hwCab(0, H) - 0.07);
    bx(b, (roofF + roofR) / 2, y + 0.015, z, roofF - roofR - 0.2, 0.035, 0.05, g.roof ? CHROME : DARK);
    for (const x of [roofF - 0.15, roofR + 0.15]) bx(b, x, y - 0.01, z, 0.12, 0.04, 0.06, DARK);
  });
  if (g.spoiler) bx(b, roofR + 0.02, H - 0.02, 0, 0.22, 0.04, cw - 0.3, pillar);
  if (g.step) both((s) => bx(b, (fxw + rxw) / 2, cl - 0.02, s * (halfLow + 0.02), fxw - rxw - r * 2.2, 0.04, 0.16, PLASTIC));
  // aleta de tiburón (antena) atrás en el techo
  bx(b, roofR + 0.22, H + 0.03, 0, 0.16, 0.05, 0.05, g.roof ? DARK : paint);
  // taxi: letrero en el techo y franja con cuadritos a los costados
  if (taxi) {
    bx(b, (roofF + roofR) / 2, H + 0.1, 0, 0.42, 0.18, 0.85, '#ffffff');
    bx(b, (roofF + roofR) / 2, H + 0.1, 0, 0.44, 0.06, 0.87, '#222222');
    both((s) => bx(b, 0.1, belt - 0.2, s * (halfLow - 0.006), m.L * 0.5, 0.1, 0.02, '#1e272e'));
  }
  if (livery) paintLivery(b, m, d, livery, halfLow, hwCab);
  // ruedas
  wheels(b, m, d, g, taxi);
  return b.build();
}

// franjas, defensa y base de la barra de luces de los carros de la policía, militares y municipales
export const LIVERY = { policia: '#f4f5f2', militar: '#eef0ec', muni: '#141517' };
function paintLivery(b, m, d, livery, halfLow, hwCab) {
  const { X, cl, belt, faceLo, noseTop, tw, roofF, roofR, H, pk, bedFloor, xr } = d;
  const doorTop = belt - 0.02, doorBot = cl + 0.13;
  const band = (y, h, c, x0 = -X + 0.25, x1 = X - 0.3) => both((s) => bx(b, (x0 + x1) / 2, y, s * (halfLow - 0.004), x1 - x0, h, 0.02, c));
  if (livery === 'policia') {
    band(doorBot + (doorTop - doorBot) * 0.42, 0.2, '#1f5a3a');
    band(doorBot + (doorTop - doorBot) * 0.42 + 0.15, 0.04, '#d9c21c');
    // capó con un rectángulo verde y techo verde
    bx(b, X - 0.55, d.hoodFront + 0.03, 0, 0.5, 0.02, tw * 0.5, '#1f5a3a', 0, 0, -0.08);
  } else if (livery === 'muni') {
    band(doorBot + (doorTop - doorBot) * 0.45, 0.07, '#9ea4a8');
    band(doorBot + (doorTop - doorBot) * 0.45 - 0.1, 0.03, '#d9a514');
  }
  if (livery === 'policia' || livery === 'muni') {
    // defensa delantera negra
    const fx = X + 0.1;
    bx(b, fx, faceLo + 0.12, 0, 0.06, 0.06, tw * 0.62, '#111214');
    bx(b, fx, noseTop - 0.08, 0, 0.06, 0.05, tw * 0.5, '#111214');
    both((s) => bx(b, fx, (faceLo + noseTop) / 2, s * tw * 0.22, 0.06, noseTop - faceLo - 0.02, 0.06, '#111214'));
    // base de la barra de luces en el techo
    const cx = (roofF + roofR) / 2;
    bx(b, cx, H + 0.03, 0, 0.3, 0.06, Math.min(1.35, hwCab(cx, H) * 2 - 0.1), '#1d1e20');
  }
  if (livery === 'militar' && pk) {
    // barras para agarrarse a los dos lados del balde y una al medio
    const x0 = -X + 0.2, x1 = xr - 0.15, y = belt + 0.62;
    both((s) => {
      bx(b, (x0 + x1) / 2, y, s * (halfLow - 0.1), x1 - x0, 0.05, 0.05, '#1b1c1e');
      for (const x of [x0, (x0 + x1) / 2, x1]) bx(b, x, (belt + y) / 2, s * (halfLow - 0.1), 0.05, y - belt, 0.05, '#1b1c1e');
    });
    // bancas
    both((s) => bx(b, (x0 + x1) / 2, bedFloor + 0.32, s * (halfLow - 0.35), x1 - x0 - 0.2, 0.06, 0.3, '#3a3f2e'));
  }
}
export const TAXI_COLOR = '#f6c90e';

function front(b, m, d, g, paint, fz) {
  const { X, cl, noseTop, tw, faceLo, big, pk } = d;
  const fx = X + 0.012;
  const lampH = g.hl === 'slim' || g.hl === 'split' ? 0.08 : g.hl === 'bar' ? 0.05 : big ? 0.2 : 0.15;
  const lampY = noseTop - lampH / 2 - 0.03;
  const gTop = g.hl === 'split' || g.hl === 'bar' || g.hl === 'kia' ? noseTop - 0.09 : lampY + lampH / 2;
  const mid = (faceLo + noseTop) / 2;
  // carcasas ahumadas detrás de los faros
  const lw = g.hl === 'kia' ? 0.12 : g.hl === 'round' ? 0.22 : big ? 0.44 : 0.36;
  if (g.hl !== 'bar') both((s) => bx(b, fx - 0.006, lampY, s * (fz - lw / 2 - 0.02), 0.03, lampH + 0.05, lw + 0.06, SMOKE));
  if (g.hl === 'split') both((s) => bx(b, fx - 0.006, faceLo + 0.17, s * (fz - 0.2), 0.03, 0.15, 0.3, SMOKE));
  const gw = (fz - lw - 0.04) * 2; // ancho libre entre faros
  switch (g.gr) {
    case 'closed': {
      // trompa cerrada; una toma angosta abajo y a veces un ala cromada
      bx(b, fx - 0.01, faceLo + 0.08, 0, 0.03, 0.08, tw * 0.55, DARK);
      if (g.wing) bx(b, fx, noseTop - 0.13, 0, 0.03, 0.025, tw * 0.6, CHROME);
      break;
    }
    case 'hex': {
      const h = gTop - faceLo - 0.06, y = faceLo + 0.06 + h / 2;
      bx(b, fx - 0.01, y, 0, 0.03, h, gw, DARK);
      bx(b, fx - 0.01, y - h * 0.25, 0, 0.032, h * 0.5, gw + 0.12, DARK); // ensanche abajo (trapecio)
      bx(b, fx, y + h / 2 - 0.01, 0, 0.034, 0.025, gw, CHROME);
      for (let k = 1; k < 4; k++) bx(b, fx, y + h / 2 - k * (h / 4), 0, 0.034, 0.012, gw - 0.05, '#3a3d41');
      if (g.wing) both((s) => bx(b, fx + 0.002, gTop - 0.03, s * (gw / 2 + 0.06), 0.03, 0.025, 0.22, CHROME));
      break;
    }
    case 'bars': {
      const h = gTop - faceLo - 0.02, y = faceLo + 0.02 + h / 2, w = Math.max(gw, tw * (pk ? 0.62 : 0.5));
      bx(b, fx - 0.01, y, 0, 0.03, h, w, DARK);
      const n = pk ? 3 : 2;
      for (let k = 0; k < n; k++) bx(b, fx + 0.004, y + h / 2 - (k + 0.6) * (h / (n + 0.4)), 0, 0.03, pk ? 0.06 : 0.035, w + 0.02, CHROME);
      both((s) => bx(b, fx + 0.002, y, s * (w / 2 + 0.01), 0.03, h, 0.035, CHROME));
      break;
    }
    case 'tiger': {
      const y = (gTop + lampY) / 2 - 0.01, h = Math.max(0.09, gTop - lampY + 0.08), w = Math.min(gw, tw * 0.34);
      bx(b, fx - 0.008, y, 0, 0.03, h, w, DARK);
      bx(b, fx - 0.008, y, 0, 0.032, h * 0.75, w + 0.06, DARK);
      bx(b, fx + 0.002, y + h / 2, 0, 0.032, 0.015, w, CHROME);
      bx(b, fx + 0.002, y - h / 2, 0, 0.032, 0.015, w, CHROME);
      bx(b, fx - 0.01, faceLo + 0.1, 0, 0.03, 0.12, tw * 0.5, DARK); // toma baja ancha
      break;
    }
    case 'cascade': {
      const h = gTop - faceLo - 0.02, y = faceLo + 0.02 + h / 2;
      bx(b, fx - 0.01, y, 0, 0.03, h, gw, DARK);
      for (let k = 0; k < 5; k++) for (let j = -3; j <= 3; j++) endFlat(b, fx + 0.01, y + h / 2 - (k + 0.5) * (h / 5), j * gw / 8, 0.05, 0.025, '#4a4e53');
      break;
    }
    case 'dual': {
      // arriba angosta, barra del color del carro, abajo más grande
      const hu = 0.07, yu = lampY;
      bx(b, fx - 0.01, yu, 0, 0.03, hu, gw * 0.9, DARK);
      bx(b, fx + 0.003, yu - hu / 2 - 0.035, 0, 0.032, 0.06, gw + 0.08, paint);
      const hl = Math.max(0.1, yu - hu / 2 - 0.08 - faceLo - 0.04);
      bx(b, fx - 0.01, faceLo + 0.04 + hl / 2, 0, 0.03, hl, gw * 1.05, DARK);
      bx(b, fx + 0.004, yu - hu / 2 - 0.035, 0, 0.034, 0.012, gw * 0.2, CHROME);
      break;
    }
    case 'vmotion': {
      const h = gTop - faceLo - 0.04, y = faceLo + 0.04 + h / 2;
      bx(b, fx - 0.01, y, 0, 0.03, h, gw * 0.9, DARK);
      both((s) => bx(b, fx + 0.004, y, s * gw * 0.22, 0.03, h * 1.02, 0.03, CHROME, 0, s * 0.45, 0));
      break;
    }
  }
  // neblineros y protector
  if (g.fog || big) both((s) => bx(b, fx - 0.004, faceLo + 0.06, s * (fz - 0.12), 0.03, 0.06, 0.12, SMOKE));
  if (g.skid) bx(b, X - 0.08, cl + 0.05, 0, 0.12, 0.05, tw * 0.55, CHROME);
  // parachoques cromado o negro abajo en las camionetas
  if (pk) bx(b, X + 0.02, faceLo - 0.02, 0, 0.08, 0.12, tw - 0.1, g.gr === 'bars' ? CHROME : PLASTIC);
  // placa (sin letras)
  endFlat(b, fx + 0.02, faceLo + 0.12, 0, 0.38, 0.12, PLATE);
}

function rear(b, m, d, g, paint) {
  const { X, cl, tw, deckY, belt, faceLo, pk, big, bedFloor } = d;
  const rx = -X - 0.012;
  const top = pk ? belt + 0.02 : (m.sil === 's' || m.sil === 'f' ? deckY : belt) - 0.1;
  const rz = tw / 2 - 0.06 - (pk ? 0.0 : 0.04);
  // carcasas de las calaveras (las luces van en buildCarLights)
  if (g.tl === 'bar') bx(b, rx + 0.006, top - 0.07, 0, 0.03, 0.11, tw - 0.18, SMOKE);
  else both((s) => bx(b, rx + 0.006, top - (g.tl === 'vertical' ? 0.2 : 0.08), s * (rz - 0.12), 0.03, g.tl === 'vertical' ? 0.42 : 0.15, 0.28, SMOKE));
  // parachoques trasero oscuro abajo, placa y escapes
  bx(b, -X + 0.07, cl + 0.08, 0, 0.16, 0.12, tw - 0.3, big || pk ? PLASTIC : '#2b2c2f');
  if (pk) bx(b, -X - 0.02, faceLo - 0.02, 0, 0.08, 0.12, tw - 0.1, g.gr === 'bars' ? CHROME : PLASTIC);
  const plateY = pk ? (bedFloor + belt) / 2 - 0.05 : faceLo + 0.16;
  endFlat(b, rx - 0.008, plateY, 0, 0.38, 0.12, PLATE, -1);
  if (!m.ev) b.addGeometry(PRIM.cyl8, M(-X - 0.01, cl + 0.08, tw * 0.3, 0.07, 0.12, 0.07, 0, 0, Math.PI / 2), '#6b6f73');
  if (!pk && m.sil !== 's' && m.sil !== 'f') bx(b, rx + 0.004, top + 0.16, 0, 0.02, 0.025, 0.12, PLASTIC); // limpiaparabrisas trasero
}

function wheels(b, m, d, g, taxi) {
  const { r, fxw, rxw, W } = d;
  const style = taxi ? 'steel' : g.wh;
  const face = style === 'steel' ? '#8d9196' : style === 'aero' ? '#4a4e54' : m.ev ? '#3d4146' : CHROME;
  const spoked = style === 'multi' || style === 'five';
  for (const x of [fxw, rxw]) both((s) => {
    // llanta: banda de rodadura y los dos flancos
    const zt = s * (W / 2 - 0.11);
    b.addGeometry(FLAT.tube12, M(x, r, zt, r * 2, 0.22, r * 2, 0, Math.PI / 2), TIRE);
    sideFlat(b, FLAT.disk12, x, r, zt + s * 0.11, r * 2, r * 2, s, TIRE);
    sideFlat(b, FLAT.disk12, x, r, zt - s * 0.11, r * 2, r * 2, -s, TIRE);
    // aro
    const zf = s * (W / 2 + 0.004), rr = r * 0.72;
    sideFlat(b, FLAT.disk12, x, r, zf, rr * 2, rr * 2, s, spoked ? '#2a2c30' : face);
    if (spoked) {
      const n = style === 'multi' ? 10 : 5, w = style === 'multi' ? 0.035 : 0.07;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        sideFlat(b, FLAT.quad, x + Math.cos(a) * rr * 0.5, r + Math.sin(a) * rr * 0.5, zf + s * 0.008, rr * 0.98, w, s, face, a);
      }
      sideFlat(b, FLAT.ring12, x, r, zf + s * 0.005, rr * 2.02, rr * 2.02, s, face === CHROME ? '#8e9398' : face); // borde del aro
    } else if (style === 'aero') {
      sideFlat(b, FLAT.disk12, x, r, zf + s * 0.005, rr * 1.5, rr * 1.5, s, '#6c7178');
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; sideFlat(b, FLAT.quad, x + Math.cos(a) * rr * 0.55, r + Math.sin(a) * rr * 0.55, zf + s * 0.009, rr * 0.5, 0.03, s, '#2a2c30', a + 0.6); }
    } else {
      // de lata con tapacubo: ranuras oscuras
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; sideFlat(b, FLAT.quad, x + Math.cos(a) * rr * 0.66, r + Math.sin(a) * rr * 0.66, zf + s * 0.005, 0.07, 0.03, s, '#3b3e42', a); }
    }
    sideFlat(b, FLAT.disk8, x, r, zf + s * 0.012, rr * 0.36, rr * 0.36, s, style === 'steel' ? '#a9adb1' : '#25272a');
  });
}

// ---------- luces (mallas aparte, para que brillen de noche) ----------
export function buildCarLights(m) {
  const d = dims(m), g = designOf(m);
  const { X, noseTop, tw, faceLo, big, pk, belt, deckY } = d;
  const fb = new Builder(), tb = new Builder();
  const fx = X + 0.02, fz = tw / 2 - 0.1;
  const W = '#ffffff';
  const lampH = g.hl === 'slim' || g.hl === 'split' ? 0.08 : g.hl === 'bar' ? 0.05 : big ? 0.2 : 0.15;
  const lampY = noseTop - lampH / 2 - 0.03;
  const lw = g.hl === 'kia' ? 0.12 : g.hl === 'round' ? 0.22 : big ? 0.44 : 0.36;
  switch (g.hl) {
    case 'bar':
      bx(fb, fx, noseTop - 0.04, 0, 0.03, 0.035, tw - 0.26, W);
      both((s) => bx(fb, fx, noseTop - 0.1, s * (fz - 0.16), 0.03, 0.06, 0.22, W));
      break;
    case 'split':
      both((s) => {
        bx(fb, fx, lampY, s * (fz - lw / 2), 0.03, 0.035, lw, W); // luz diurna arriba
        bx(fb, fx, faceLo + 0.17, s * (fz - 0.2), 0.03, 0.09, 0.22, W); // faro abajo
      });
      break;
    case 'kia':
      both((s) => {
        bx(fb, fx, lampY - 0.05, s * (fz - 0.05), 0.03, 0.22, 0.04, W);
        bx(fb, fx, lampY - 0.05, s * (fz - 0.12), 0.03, 0.22, 0.04, W);
      });
      break;
    case 'round':
      both((s) => fb.addGeometry(PRIM.cyl16, M(fx, lampY - 0.02, s * (fz - 0.13), 0.18, 0.03, 0.18, 0, 0, Math.PI / 2), W));
      break;
    case 'slim':
      both((s) => {
        bx(fb, fx, lampY, s * (fz - lw / 2), 0.03, lampH, lw, W);
        bx(fb, fx - 0.04, lampY + 0.01, s * (fz + 0.03), 0.1, lampH * 0.8, 0.02, W); // dobla al costado
      });
      break;
    default:
      both((s) => {
        bx(fb, fx, lampY, s * (fz - lw / 2), 0.03, lampH, lw, W);
        bx(fb, fx - 0.05, lampY, s * (fz + 0.03), 0.12, lampH * 0.7, 0.02, W);
      });
  }
  // calaveras
  const rx = -X - 0.02;
  const top = pk ? belt + 0.02 : (m.sil === 's' || m.sil === 'f' ? deckY : belt) - 0.1;
  const rz = tw / 2 - 0.06 - (pk ? 0 : 0.04);
  switch (g.tl) {
    case 'bar':
      bx(tb, rx, top - 0.07, 0, 0.03, 0.04, tw - 0.22, W);
      both((s) => bx(tb, rx, top - 0.09, s * (rz - 0.09), 0.03, 0.09, 0.18, W));
      break;
    case 'vertical':
      both((s) => bx(tb, rx, top - 0.2, s * (rz - 0.08), 0.03, 0.38, 0.1, W));
      break;
    case 'round':
      both((s) => { for (const z of [rz - 0.08, rz - 0.24]) tb.addGeometry(PRIM.cyl12, M(rx, top - 0.08, s * z, 0.12, 0.03, 0.12, 0, 0, Math.PI / 2), W); });
      break;
    case 'split':
      both((s) => { bx(tb, rx, top - 0.06, s * (rz - 0.06), 0.03, 0.05, 0.14, W); bx(tb, rx, top - 0.13, s * (rz - 0.03), 0.03, 0.16, 0.04, W); });
      bx(tb, rx, top - 0.04, 0, 0.03, 0.025, tw - 0.5, W);
      break;
    default: // L
      both((s) => {
        bx(tb, rx, top - 0.07, s * (rz - 0.12), 0.03, 0.12, 0.26, W);
        bx(tb, -X + 0.08, top - 0.07, s * (tw / 2 - 0.02), 0.16, 0.1, 0.02, W); // dobla al costado
      });
  }
  // tercera luz de freno arriba
  if (m.sil === 's' || m.sil === 'f') bx(tb, -X + 0.14, deckY + 0.02, 0, 0.03, 0.02, 0.3, W);
  else if (!pk) bx(tb, d.roofR - 0.01, d.H - 0.075, 0, 0.03, 0.02, 0.3, W);
  return { f: fb.build(), b: tb.build() };
}
