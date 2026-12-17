// Los carros que más circulan en Guayaquil (listado de Oswaldo), modelados con cajas por silueta:
// cada modelo tiene sus medidas, su trompa, su cabina, su manejo y su sonido. Sin logos ni emblemas.
// Los eléctricos casi no suenan, aceleran de inmediato y son rápidos; las camionetas diésel suenan
// más graves y ásperas. Colores: blanco, negro, gris y plateado suman cerca de dos tercios.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES, matActor } from './actors.js';
import { headMat, tailMat, beamMat } from './fx.js';

// silueta: h hatchback, s sedán, f sedán de techo caído, u SUV, x SUV grande y cuadrada, p camioneta doble cabina
// L, W, H en metros; w peso (qué tan seguido se ve en la calle); e eléctrico; y híbrido; d diésel; v8
// tx: también sale de taxi amarillo
const LIST = [
  // ---- 100 % eléctricos ----
  ['BYD Seal', 'f', 4.80, 1.88, 1.46, 1.2, { e: 1, max: 48, acc: 15 }],
  ['BYD Sealion', 'u', 4.83, 1.93, 1.62, 1.1, { e: 1, max: 46, acc: 14, coupe: 1 }],
  ['BYD Tang', 'x', 4.97, 1.95, 1.75, 0.7, { e: 1, max: 45, acc: 13, mass: 1.5 }],
  ['BYD Yuan Plus', 'u', 4.46, 1.88, 1.62, 1.4, { e: 1, max: 42, acc: 12 }],
  ['BYD Yuan Pro', 'u', 4.31, 1.83, 1.67, 1.1, { e: 1, max: 38, acc: 11 }],
  ['Deepal S05', 'u', 4.62, 1.90, 1.60, 0.5, { e: 1, max: 42, acc: 12, coupe: 1 }],
  ['Dongfeng Nammi', 'h', 4.02, 1.81, 1.57, 0.6, { e: 1, max: 36, acc: 10.5 }],
  ['Dongfeng Vigo', 'u', 4.03, 1.81, 1.57, 0.5, { e: 1, max: 36, acc: 10.5 }],
  ['GAC Aion UT', 'h', 4.27, 1.85, 1.58, 0.5, { e: 1, max: 38, acc: 11 }],
  ['GAC Aion V', 'u', 4.61, 1.88, 1.69, 0.5, { e: 1, max: 42, acc: 12, box: 1 }],
  ['Geely EX2', 'h', 4.14, 1.80, 1.57, 0.5, { e: 1, max: 37, acc: 10.5 }],
  ['Geely EX5', 'u', 4.62, 1.90, 1.67, 0.6, { e: 1, max: 42, acc: 12 }],
  ['Great Wall Ora 5', 'u', 4.47, 1.83, 1.65, 0.4, { e: 1, max: 40, acc: 11.5 }],
  ['Kia EV2', 'u', 4.06, 1.80, 1.58, 0.4, { e: 1, max: 38, acc: 11, box: 1 }],
  ['Kia EV5', 'u', 4.62, 1.88, 1.72, 0.5, { e: 1, max: 42, acc: 12, box: 1 }],
  ['Omoda E5', 'u', 4.42, 1.83, 1.59, 0.5, { e: 1, max: 41, acc: 12 }],
  // ---- combustión e híbridos ----
  ['Chery Arrizo 5', 's', 4.57, 1.82, 1.48, 2.2, { tx: 1 }],
  ['Chery Tiggo 2 Pro', 'u', 4.20, 1.76, 1.57, 3.0, {}],
  ['Chery Tiggo 4 Pro', 'u', 4.32, 1.83, 1.66, 2.2, {}],
  ['Chevrolet Aveo', 's', 4.31, 1.73, 1.49, 4.0, { tx: 1 }],
  ['Chevrolet D-Max', 'p', 5.27, 1.87, 1.79, 3.2, { d: 1 }],
  ['Chevrolet Groove', 'u', 4.32, 1.74, 1.62, 3.0, {}],
  ['Chevrolet Sail', 's', 4.30, 1.73, 1.50, 3.5, { tx: 1 }],
  ['Chevrolet Spark', 'h', 3.64, 1.60, 1.52, 3.2, { tiny: 1 }],
  ['Chevrolet Tracker', 'u', 4.27, 1.79, 1.63, 2.0, {}],
  ['Dongfeng Mage', 'u', 4.56, 1.86, 1.60, 0.8, { coupe: 1 }],
  ['Ford F-150', 'p', 5.89, 2.03, 1.96, 0.6, { v8: 1, max: 38, acc: 15, mass: 1.75 }],
  ['Great Wall Poer', 'p', 5.41, 1.93, 1.87, 1.8, { d: 1 }],
  ['Haval H6', 'u', 4.65, 1.89, 1.73, 1.4, { y: 1 }],
  ['Hyundai Sonata', 's', 4.90, 1.86, 1.45, 0.6, { max: 39, acc: 15 }],
  ['Hyundai Creta', 'u', 4.33, 1.79, 1.64, 2.2, {}],
  ['Hyundai Grand i10', 'h', 3.82, 1.68, 1.52, 2.8, { tiny: 1, tx: 1 }],
  ['Hyundai Tucson', 'u', 4.63, 1.87, 1.67, 2.0, {}],
  ['Kia Picanto', 'h', 3.60, 1.60, 1.49, 3.4, { tiny: 1 }],
  ['Kia Rio', 's', 4.38, 1.73, 1.46, 2.6, { tx: 1 }],
  ['Kia Seltos', 'u', 4.37, 1.80, 1.62, 1.8, {}],
  ['Kia Soluto', 's', 4.30, 1.70, 1.46, 3.0, { tx: 1 }],
  ['Kia Sonet', 'u', 4.12, 1.79, 1.64, 2.4, {}],
  ['Kia Sportage', 'u', 4.66, 1.87, 1.66, 2.4, {}],
  ['Mazda 3', 'f', 4.66, 1.80, 1.44, 1.4, { max: 37, acc: 14.5 }],
  ['Mazda CX-5', 'u', 4.57, 1.84, 1.68, 1.4, {}],
  ['Nissan Kicks', 'u', 4.30, 1.76, 1.59, 1.6, {}],
  ['Nissan Versa', 's', 4.50, 1.74, 1.47, 2.2, { tx: 1 }],
  ['Nissan X-Trail', 'u', 4.68, 1.84, 1.72, 1.0, {}],
  ['Renault Duster', 'u', 4.34, 1.80, 1.66, 1.6, { box: 1 }],
  ['Renault Logan', 's', 4.40, 1.73, 1.50, 1.8, { tx: 1 }],
  ['Suzuki Fronx', 'u', 4.00, 1.77, 1.55, 1.2, { coupe: 1 }],
  ['Suzuki Swift', 'h', 3.86, 1.73, 1.50, 1.8, {}],
  ['Toyota Corolla Cross', 'u', 4.46, 1.82, 1.62, 1.8, { y: 1 }],
  ['Toyota Fortuner', 'x', 4.80, 1.86, 1.84, 1.2, { d: 1, max: 34, acc: 12.5, mass: 1.5 }],
  ['Toyota Hilux', 'p', 5.33, 1.86, 1.82, 3.0, { d: 1 }],
  ['Toyota Raize', 'u', 4.03, 1.71, 1.62, 1.8, {}],
  ['Toyota Yaris', 's', 4.42, 1.73, 1.49, 1.8, {}],
];

// colores de Guayaquil: blanco, negro, gris y plateado casi dos tercios; el resto, rojo, azules y algo más
const PAINT = [
  ['#f3f3f0', 22], ['#16181b', 15], ['#6d7378', 14], ['#b9bec3', 15],
  ['#a51f24', 8], ['#1f3a68', 6], ['#2f6fb0', 4], ['#5a1a2a', 4], ['#c9bc9c', 3],
  ['#7a2f12', 2], ['#2c5a3a', 2], ['#d46a1f', 2], ['#3d4f5e', 3],
];
const PAINT_SUM = PAINT.reduce((s, p) => s + p[1], 0);
function pickPaint(rnd) {
  let r = rnd() * PAINT_SUM;
  for (const [c, w] of PAINT) if ((r -= w) < 0) return c;
  return PAINT[0][0];
}
const TAXI = '#f6c90e';
// el carro propio del personaje: Deepal S05 en Mercury Silver, un plateado claro y frío
export const MERCURY_SILVER = '#c5cacf';

// manejo de base por silueta
const BASE = {
  h: { max: 32, acc: 12.5, grip: 10, turn: 2.6, mass: 0.82 },
  s: { max: 35, acc: 13.5, grip: 9.5, turn: 2.35, mass: 1 },
  f: { max: 37, acc: 14.5, grip: 10, turn: 2.35, mass: 1.05 },
  u: { max: 34, acc: 13, grip: 9, turn: 2.3, mass: 1.15 },
  x: { max: 34, acc: 13, grip: 8.5, turn: 2.1, mass: 1.45 },
  p: { max: 32, acc: 12, grip: 8, turn: 2.0, mass: 1.45 },
};

export const MODELS = [];
let wSum = 0, wTaxi = 0;
for (const [name, sil, L, W, H, w, o] of LIST) {
  const id = 'm_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const b = BASE[sil];
  const m = {
    id, name, sil, L, W, H, w, o,
    ev: !!o.e, hybrid: !!o.y, diesel: !!o.d, v8: !!o.v8,
  };
  // los pequeños tienen menos motor; los eléctricos, todo el empuje desde cero
  const tiny = o.tiny ? 0.92 : 1;
  CAR_TYPES[id] = {
    L, W, H,
    max: o.max || b.max * (o.tiny ? 0.985 : 1),
    acc: o.acc || b.acc * tiny,
    grip: b.grip, turn: b.turn * (L < 4 ? 1.06 : L > 5.2 ? 0.92 : 1),
    mass: o.mass || b.mass * (o.e ? 1.1 : 1),
    ev: m.ev, model: m,
    snd: sound(m),
    make: makeModelMesh,
  };
  if (o.tx) {
    // el mismo carro pintado de taxi amarillo, con letrero en el techo
    CAR_TYPES[id + '_tx'] = { ...CAR_TYPES[id], taxi: true };
    wTaxi += w;
  }
  wSum += w;
  MODELS.push(m);
}
// el taxi del inicio del juego y otros que se piden por nombre de tipo
CAR_TYPES.taxi = { ...CAR_TYPES.m_kia_soluto, taxi: true };
// el carro del personaje principal, estacionado a su lado al empezar
CAR_TYPES.propio = { ...CAR_TYPES.m_deepal_s05, paint: MERCURY_SILVER, own: true };

// sonido del motor: tono y aspereza según el carro
function sound(m) {
  if (m.ev) return { ev: 1, p: m.L > 4.6 ? 0.85 : 1 };
  let p = 1, rough = 0;
  if (m.sil === 'h') p = m.o.tiny ? 1.3 : 1.18;
  else if (m.sil === 'u') p = m.L > 4.55 ? 0.92 : 1.05;
  else if (m.sil === 'x') p = 0.8;
  else if (m.sil === 'p') p = 0.74;
  if (m.diesel) rough = 0.8;
  if (m.v8) { p = 0.62; rough = 0.35; }
  return { p, rough, hybrid: m.hybrid ? 1 : 0, v8: m.v8 ? 1 : 0 };
}

// un carro de la calle al azar, según lo que más se ve; taxi = qué parte son taxis amarillos
export function randomModelType(taxi = 0.25, rnd = Math.random) {
  if (rnd() < taxi) {
    let r = rnd() * wTaxi;
    for (const m of MODELS) if (m.o.tx && (r -= m.w) < 0) return m.id + '_tx';
  }
  let r = rnd() * wSum;
  for (const m of MODELS) if ((r -= m.w) < 0) return m.id;
  return MODELS[0].id;
}

// ---------- geometría ----------
const GLASS = '#1f2c38', DARK = '#1c1c1e', PLASTIC = '#2a2b2d', CHROME = '#9aa0a6', TIRE = '#151515';
function buildBody(m, color, taxi) {
  const b = new Builder();
  const { L, W, H, sil, o } = m;
  const X = L / 2;
  const r = sil === 'p' || sil === 'x' ? 0.39 : sil === 'u' ? 0.37 : o.tiny ? 0.29 : 0.32; // radio de rueda
  const cl = sil === 'p' || sil === 'x' ? 0.42 : sil === 'u' ? 0.3 : 0.2; // despeje
  const belt = sil === 'p' ? 1.18 : sil === 'x' ? 1.12 : sil === 'u' ? 0.98 : sil === 'h' ? 0.86 : 0.82; // línea de cintura
  const paint = taxi ? TAXI : color;
  const tw = W - 0.04;
  // ---- casco ----
  const bodyTop = Math.min(belt, H - 0.45);
  b.addGeometry(PRIM.box, M(0, (cl + bodyTop) / 2 + 0.06, 0, L - 0.16, bodyTop - cl - 0.12, tw), paint);
  // parachoques: más bajos y un poco más angostos
  b.addGeometry(PRIM.box, M(X - 0.12, cl + 0.22, 0, 0.26, 0.42, tw - 0.12), sil === 'p' || o.box ? PLASTIC : paint);
  b.addGeometry(PRIM.box, M(-X + 0.12, cl + 0.22, 0, 0.26, 0.42, tw - 0.12), sil === 'p' ? CHROME : paint);
  // trompa: parrilla oscura (combustión) o cerrada del color del carro (eléctricos) con una franja de luz
  if (m.ev) {
    b.addGeometry(PRIM.box, M(X - 0.02, cl + 0.18, 0, 0.06, 0.12, tw * 0.5), DARK);
  } else {
    const gw = sil === 'p' || sil === 'x' ? tw * 0.62 : sil === 'h' && o.tiny ? tw * 0.42 : tw * 0.5;
    const gh = sil === 'p' || sil === 'x' ? 0.38 : sil === 'u' ? 0.3 : 0.2;
    b.addGeometry(PRIM.box, M(X - 0.02, bodyTop - gh / 2 - 0.08, 0, 0.06, gh, gw), DARK);
    b.addGeometry(PRIM.box, M(X - 0.03, cl + 0.16, 0, 0.06, 0.12, tw * 0.6), DARK); // toma baja
  }
  // guardafangos de plástico en las SUV y camionetas
  if (sil === 'u' || sil === 'x' || sil === 'p') {
    b.addGeometry(PRIM.box, M(0, cl + 0.12, tw / 2 + 0.005, L - 0.5, 0.2, 0.02), PLASTIC);
    b.addGeometry(PRIM.box, M(0, cl + 0.12, -tw / 2 - 0.005, L - 0.5, 0.2, 0.02), PLASTIC);
  }

  // ---- cabina ----
  // hood: largo de la trompa hasta el parabrisas; deck: maletero o balde detrás de la cabina
  let hood, deck, roofDrop = 0;
  if (sil === 'h') { hood = L * (o.tiny ? 0.2 : 0.23); deck = 0.12; }
  else if (sil === 's') { hood = L * 0.27; deck = L * 0.2; }
  else if (sil === 'f') { hood = L * 0.3; deck = L * 0.16; roofDrop = 1; }
  else if (sil === 'u') { hood = L * 0.24; deck = 0.1; }
  else if (sil === 'x') { hood = L * 0.23; deck = 0.06; }
  else { hood = L * 0.24; deck = L * 0.31; } // camioneta: balde
  const cw = W - (sil === 'p' || sil === 'x' ? 0.14 : 0.2);
  const xf = X - hood, xr = -X + deck;
  const ch = H - bodyTop; // alto de la cabina sobre la cintura
  const slopeF = Math.min(0.95, ch * (sil === 'p' || sil === 'x' || o.box ? 0.75 : sil === 'f' ? 1.55 : 1.25));
  const slopeR = sil === 's' ? ch * 0.95 : sil === 'f' ? ch * 1.6 : o.coupe ? ch * 1.1 : sil === 'h' ? ch * 0.55 : ch * 0.28;
  const roofF = xf - slopeF, roofR = xr + slopeR;
  const roofL = Math.max(0.6, roofF - roofR), roofC = (roofF + roofR) / 2;
  // cuerpo de la cabina (pilares) y techo
  b.addGeometry(PRIM.box, M(roofC, bodyTop + ch / 2 - 0.02, 0, roofL, ch - 0.04, cw), paint);
  b.addGeometry(PRIM.box, M(roofC, H - 0.03, 0, roofL - 0.12, 0.06, cw - 0.1), taxi ? paint : roofDrop || o.coupe ? DARK : paint);
  // ventanas laterales: banda de vidrio un poco más ancha que la cabina
  b.addGeometry(PRIM.box, M(roofC, bodyTop + ch * 0.48, 0, roofL - 0.14, ch * 0.56, cw + 0.03), GLASS);
  // parabrisas y luneta inclinados (lo que más se ve desde arriba)
  const wsL = Math.hypot(slopeF, ch), wsA = Math.atan2(ch, slopeF);
  b.addGeometry(PRIM.box, M(xf - slopeF / 2, bodyTop + ch / 2 - 0.03, 0, wsL, 0.08, cw - 0.06, 0, 0, -wsA), GLASS);
  b.addGeometry(PRIM.box, M(xf - slopeF / 2 - 0.12, bodyTop + ch / 2 - 0.12, 0, wsL * 0.85, 0.3, cw - 0.02, 0, 0, -wsA), paint); // relleno bajo el vidrio
  if (slopeR > 0.2) {
    const rsL = Math.hypot(slopeR, ch), rsA = Math.atan2(ch, slopeR);
    b.addGeometry(PRIM.box, M(xr + slopeR / 2, bodyTop + ch / 2 - 0.03, 0, rsL, 0.08, cw - 0.08, 0, 0, rsA), GLASS);
    b.addGeometry(PRIM.box, M(xr + slopeR / 2 + 0.12, bodyTop + ch / 2 - 0.12, 0, rsL * 0.85, 0.3, cw - 0.04, 0, 0, rsA), paint);
  } else {
    // portón trasero casi vertical (hatch y SUV)
    b.addGeometry(PRIM.box, M(xr + 0.04, bodyTop + ch * 0.5, 0, 0.06, ch * 0.5, cw - 0.2), GLASS);
  }
  // capó y maletero: tapas del color del carro, apenas más altas que el casco
  b.addGeometry(PRIM.box, M(X - hood / 2 + 0.05, bodyTop + 0.01, 0, hood - 0.12, 0.04, tw - 0.08), paint);
  if (sil === 'p') {
    // balde abierto: piso oscuro y paredes del color del carro
    const bx = -X + deck / 2 + 0.02, bl = deck - 0.12;
    b.addGeometry(PRIM.box, M(bx, bodyTop - 0.04, 0, bl, 0.04, tw - 0.22), '#2d2d2d');
    b.addGeometry(PRIM.box, M(bx, bodyTop + 0.12, tw / 2 - 0.05, bl, 0.26, 0.08), paint);
    b.addGeometry(PRIM.box, M(bx, bodyTop + 0.12, -tw / 2 + 0.05, bl, 0.26, 0.08), paint);
    b.addGeometry(PRIM.box, M(-X + 0.08, bodyTop + 0.12, 0, 0.08, 0.26, tw - 0.1), paint);
  }
  // barras de techo en las SUV grandes
  if ((sil === 'x' || (sil === 'u' && L > 4.4 && !o.coupe)) && !m.ev) {
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(roofC - 0.05, H + 0.04, s * (cw / 2 - 0.1), roofL - 0.3, 0.05, 0.05), PLASTIC);
  }
  // retrovisores
  for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(xf - 0.12, bodyTop + 0.12, s * (W / 2 + 0.06), 0.14, 0.1, 0.12), m.ev || taxi ? paint : DARK);
  // taxi: letrero en el techo y franja negra con cuadritos a los costados
  if (taxi) {
    b.addGeometry(PRIM.box, M(roofC, H + 0.1, 0, 0.42, 0.18, 0.85), '#ffffff');
    b.addGeometry(PRIM.box, M(roofC, H + 0.1, 0, 0.44, 0.06, 0.87), '#222222');
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(0.1, bodyTop - 0.18, s * (tw / 2 + 0.01), L * 0.5, 0.1, 0.02), '#1e272e');
  }
  // ruedas y aros
  const wb = sil === 'p' ? L * 0.6 : L * (o.tiny ? 0.67 : 0.63); // distancia entre ejes
  const fxw = X - (L - wb) * (sil === 'p' ? 0.38 : 0.45), rxw = fxw - wb;
  for (const x of [fxw, rxw]) {
    for (const s of [-1, 1]) {
      b.addGeometry(PRIM.cyl8, M(x, r, s * (W / 2 - 0.1), r * 2, 0.24, r * 2, 0, Math.PI / 2), TIRE);
      b.addGeometry(PRIM.cyl8, M(x, r, s * (W / 2 + 0.03), r * 1.15, 0.02, r * 1.15, 0, Math.PI / 2), m.ev ? '#3a3d42' : CHROME);
    }
  }
  return b.build();
}

// luces: los eléctricos con una franja de lado a lado, los demás con dos faros
function buildLights(m) {
  const { L, W, H, sil } = m;
  const X = L / 2, belt = sil === 'p' ? 1.18 : sil === 'x' ? 1.12 : sil === 'u' ? 0.98 : sil === 'h' ? 0.86 : 0.82;
  const hy = Math.min(belt, H - 0.45) - 0.14;
  const fb = new Builder(), tb = new Builder();
  if (m.ev) {
    fb.addGeometry(PRIM.box, M(X - 0.04, hy + 0.04, 0, 0.06, 0.05, W - 0.3), '#ffffff');
    for (const s of [-1, 1]) fb.addGeometry(PRIM.box, M(X - 0.06, hy - 0.08, s * (W / 2 - 0.28), 0.06, 0.1, 0.3), '#ffffff');
    tb.addGeometry(PRIM.box, M(-X + 0.04, hy + 0.04, 0, 0.06, 0.07, W - 0.2), '#ffffff');
  } else {
    const fw = sil === 'p' || sil === 'x' ? 0.42 : 0.36;
    for (const s of [-1, 1]) {
      fb.addGeometry(PRIM.box, M(X - 0.04, hy, s * (W / 2 - fw / 2 - 0.1), 0.08, 0.16, fw), '#ffffff');
      tb.addGeometry(PRIM.box, M(-X + 0.04, hy + 0.02, s * (W / 2 - 0.24), 0.08, sil === 'p' || sil === 'x' ? 0.34 : 0.16, 0.3), '#ffffff');
    }
  }
  return { f: fb.build(), b: tb.build() };
}

// Las geometrías se comparten por modelo y color. Cuando ningún carro usa una y ya hay muchas
// guardadas, se libera, para que un paseo largo no llene la memoria del celular.
const bodies = new Map(), lights = new Map(), shadows = new Map(), beams = new Map();
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
function makeModelMesh(type, rnd = Math.random) {
  const t = CAR_TYPES[type], m = t.model;
  const color = t.taxi ? TAXI : t.paint || pickPaint(rnd);
  const key = m.id + (t.taxi ? '_tx' : color);
  let e = bodies.get(key);
  if (!e) bodies.set(key, (e = { g: buildBody(m, color, t.taxi), n: 0 }));
  e.n++;
  const mesh = new THREE.Mesh(e.g, matActor);
  mesh.castShadow = true;
  mesh.userData.key = key;
  const g = new THREE.Group();
  g.add(mesh);
  let sg = shadows.get(m.id);
  if (!sg) shadows.set(m.id, (sg = new THREE.PlaneGeometry(m.L * 1.04, m.W * 1.08)));
  const sh = new THREE.Mesh(sg, shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.16;
  g.add(sh);
  g.userData.body = mesh;
  let lg = lights.get(m.id);
  if (!lg) lights.set(m.id, (lg = buildLights(m)));
  mesh.add(new THREE.Mesh(lg.f, headMat), new THREE.Mesh(lg.b, tailMat));
  let bg = beams.get(m.id);
  if (!bg) beams.set(m.id, (bg = beamGeo(m.L)));
  const beam = new THREE.Mesh(bg, beamMat);
  beam.visible = false;
  beam.renderOrder = 2;
  mesh.add(beam);
  g.userData.beam = beam;
  return g;
}
function beamGeo(L) {
  const x0 = L / 2 + 0.2, x1 = x0 + 22, hw = 6.5, y = 0.22;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -hw, x0, y, hw, x1, y, hw, x1, y, -hw], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}
// llamar cuando un carro sale de la escena para siempre
export function releaseCarMesh(v) {
  const body = v.mesh && v.mesh.userData.body;
  const key = body && body.userData.key;
  if (!key) return;
  body.userData.key = null;
  const e = bodies.get(key);
  if (!e) return;
  e.n--;
  if (e.n <= 0 && bodies.size > 48 && body.geometry === e.g) {
    bodies.delete(key);
    e.g.dispose();
  }
}
export function carModelStats() { return { geos: bodies.size, models: MODELS.length }; }

// lo que se le dice al jugador al subirse
export function modelLabel(v) {
  const m = v.t && v.t.model;
  if (!m) return null;
  const kind = m.ev ? 'Eléctrico: casi no suena y acelera de inmediato' : m.hybrid ? 'Híbrido: en lo lento va en silencio'
    : m.v8 ? 'Motor V8' : m.diesel ? 'Diésel' : { h: 'Hatchback', s: 'Sedán', f: 'Sedán', u: 'SUV', x: 'SUV grande', p: 'Camioneta' }[m.sil];
  return { name: m.name + (v.t.taxi ? ' · taxi' : v.t.own ? ' · tu carro' : ''), kind };
}

// para revisar los modelos: los pone todos estacionados en filas alrededor de (x, z)
// (desde la consola: window.__gye.showroom())
export function showroom(traffic, Vehicle, x, z, heading = 0) {
  const types = MODELS.map((m) => m.id).concat(['m_kia_soluto_tx', 'm_chevrolet_aveo_tx']);
  const cols = 8, fx = Math.cos(heading), fz = Math.sin(heading);
  types.forEach((t, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const a = (c - (cols - 1) / 2) * 2.9, b = (r - 3) * 6.6; // a: de lado, b: hacia adelante
    const v = new Vehicle(traffic.world, t, x + fx * b - fz * a, z + fz * b + fx * a, heading + Math.PI / 2);
    traffic.addVehicle(v);
  });
  return types.length;
}
