// Carrocería de los carros de la calle (carmodels.js): cada modelo con su perfil lateral (capó que
// baja hacia la trompa, cabina con caída hacia adentro, maletero, balde o portón), sus faros, su
// parrilla, sus calaveras, sus aros y sus detalles (techo negro, barras, estribos, alerón…).
// Diseños propios inspirados en las proporciones de cada carro: sin logos, emblemas ni letreros.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glossify, hexKey, MATE } from './carpaint.js';
import { escarabajo, lucesEscarabajo } from './escarabajo.js';
import { camion, lucesCamion } from './camiones.js';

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
// pano: techo de vidrio · hm, fr, rr: capó más largo o corto, parabrisas y caída de atrás más o menos
// inclinados (multiplican lo de su silueta) · skid: protector plateado abajo · flares: guardafangos anchos · step: estribos · rollbar: barra en el
// balde · rack: rejilla de tubos claros detrás de la cabina, del alto del techo · spoiler: alerón · chrome: marco cromado de ventanas · fog: neblineros · wing: ala cromada
// Rasgos que se ven desde la cámara de arriba, para distinguir los modelos parecidos:
// tone: techo de dos colores (black: negro; contrast: blanco sobre carro oscuro y negro sobre carro claro),
//    con los pilares negros (techo flotante) · rails: 2 = barras plateadas y más gruesas · sun: quemacocos
//    (vidrio oscuro adelante en el techo) · hood: capó con dos nervaduras (ribs, el de siempre), con las
//    juntas a los lados (clam), con una V al centro (vee) o liso (flat) · cchrome: pieza plateada en el
//    pilar de atrás · sun: 2 = techo panorámico oscuro, casi todo el techo
// hero: los cuatro con más detalle (el Deepal S05, el Haval H6, el Sonata y el Ioniq 5): trompa,
//    cola, luces y detalles propios en HERO, más abajo · wh también: turbine (aspas), pixel (cuadritos), twin
//    (rayos dobles)
const D = {
  'BYD Seal': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'aero', roof: 1, pano: 1, fr: 1.1 },
  'BYD Sealion': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'multi', roof: 1, pano: 1, rr: 1.2, hood: 'flat' },
  'BYD Tang': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'multi', rails: 1, wing: 1, pano: 1 },
  'BYD Yuan Plus': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', rails: 2, wing: 1, clad: 1, cchrome: 1, pano: 1, hood: 'flat' },
  'BYD Yuan Pro': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', clad: 1, tone: 'black', hood: 'flat', rr: 0.8 },
  // la camioneta grande de tres filas (diseño propio; de cerca, su modelo detallado: pipeline/ceibo-chongon.mjs)
  'Ceibo Chongón': { hl: 'split', gr: 'bars', tl: 'L', wh: 'twin', rails: 1, clad: 1, skid: 1, step: 1, sun: 1, spoiler: 1, hood: 'clam', hm: 1.12 },
  // la que persigue en «Las Cafivas» (missions.js; de cerca, su modelo detallado: pipeline/carros-tripo)
  'Chevrolet Tahoe': { hl: 'split', gr: 'bars', tl: 'L', wh: 'twin', rails: 1, skid: 1, step: 1, sun: 1, spoiler: 1, hood: 'clam', hm: 1.12 },
  'Deepal S05': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'turbine', roof: 1, hood: 'flat', hm: 0.9, fr: 1.12, hero: 'deepal' },
  'Dongfeng Nammi': { hl: 'round', gr: 'closed', tl: 'bar', wh: 'aero' },
  'Dongfeng Vigo': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'five', clad: 1 },
  'GAC Aion UT': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'aero' },
  'GAC Aion V': { hl: 'slim', gr: 'closed', tl: 'bar', wh: 'multi', rails: 1, skid: 1, clad: 1, rr: 0.7 },
  'Geely EX2': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'aero' },
  'Geely EX5': { hl: 'bar', gr: 'closed', tl: 'bar', wh: 'multi', roof: 1, pano: 1, rr: 1.2 },
  // faros redondos, techo de vidrio y barras (de cerca, su modelo detallado: pipeline/carros-tripo)
  'Great Wall Ora 5': { hl: 'round', gr: 'closed', tl: 'bar', wh: 'five', pano: 1, rails: 1, fr: 1.2 },
  'Hyundai Ioniq 5': { hl: 'classic', gr: 'closed', tl: 'split', wh: 'pixel', clad: 1, hm: 0.85, fr: 1.1, rr: 0.6, roof: 1, pano: 1, hood: 'clam', hero: 'ioniq' },
  'Kia EV2': { hl: 'kia', gr: 'closed', tl: 'vertical', wh: 'aero', clad: 1 },
  'Kia EV5': { hl: 'kia', gr: 'closed', tl: 'vertical', wh: 'multi', clad: 1, rails: 1, rr: 0.7 },
  'Omoda E5': { hl: 'split', gr: 'closed', tl: 'bar', wh: 'multi', roof: 1 },
  'Chery Arrizo 5': { hl: 'classic', gr: 'hex', tl: 'L', wh: 'five', chrome: 1 },
  'Chery Tiggo 2': { hl: 'classic', gr: 'hex', tl: 'L', wh: 'five', clad: 1, rails: 1, hood: 'vee', rr: 0.7 },
  'Chery Tiggo 4 Pro': { hl: 'split', gr: 'hex', tl: 'bar', wh: 'multi', clad: 1, rails: 2, sun: 1, rr: 1.2 },
  'Chevrolet Aveo': { hl: 'classic', gr: 'dual', tl: 'L', wh: 'steel' },
  'Chevrolet D-Max': { hl: 'slim', gr: 'bars', tl: 'vertical', wh: 'five', flares: 1, step: 1, fog: 1 },
  'Chevrolet Groove': { hl: 'split', gr: 'dual', tl: 'vertical', wh: 'five', clad: 1, rails: 1, tone: 'black', hood: 'vee' },
  'Chevrolet Spark': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'five', fr: 0.9,
    forma: { belt: 1.0, hoodFront: 0.89, noseTop: 0.82, xf: 1.06, roofF: 0.2, roofR: -1.36, xr: -1.66, fxw: 1.092, rxw: -1.293, r: 0.29 } }, // medido en su modelo
  'Chevrolet Vitara': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'five', clad: 1,
    forma: { belt: 1.05, hoodFront: 0.98, noseTop: 0.9, deckY: 1.05, xf: 0.78, roofF: 0.2, roofR: -1.42, xr: -1.56, fxw: 1.096, rxw: -1.095, r: 0.337 } },
  'Chevrolet Vitara 4x4': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'steel', clad: 1, flares: 1, rails: 1, fog: 1,
    forma: { H: 1.86, cl: 0.5, faceLo: 0.66, belt: 1.32, hoodFront: 1.18, noseTop: 1.08, deckY: 1.32, xf: 0.82, roofF: 0.22, roofR: -1.45, xr: -1.6, fxw: 1.167, rxw: -1.05, r: 0.47 } },
  'Lada Niva': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'steel', clad: 1,
    forma: { belt: 1.02, hoodFront: 0.98, noseTop: 0.93, deckY: 1.02, xf: 0.62, roofF: 0.12, roofR: -1.3, xr: -1.72, fxw: 1.165, rxw: -1.043, r: 0.343 } },
  'Toyota Land Cruiser FJ40': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'steel', flares: 1,
    forma: { cl: 0.42, belt: 1.27, hoodFront: 1.08, noseTop: 1.0, deckY: 1.27, xf: 0.52, roofF: 0.34, roofR: -1.5, xr: -1.66, fxw: 1.297, rxw: -0.988, r: 0.3785 } },
  'Jeep CJ-5 V8': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel', flares: 1,
    forma: { cl: 0.42, belt: 1.2, hoodFront: 1.2, noseTop: 1.1, deckY: 1.2, xf: 0.42, roofF: 0.14, roofR: -0.95, xr: -1.1, fxw: 1.2165, rxw: -0.9045, r: 0.4 } },
  'Chevrolet Blazer K5': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel', flares: 1, chrome: 1, step: 1,
    forma: { cl: 0.5, faceLo: 0.66, belt: 1.47, hoodFront: 1.34, noseTop: 1.26, deckY: 1.47, xf: 1.05, roofF: 0.5, roofR: -1.95, xr: -2.2, fxw: 1.5016, rxw: -1.1977, r: 0.4425 } },
  'Chevrolet C10 Silverado': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'five', chrome: 1,
    forma: { belt: 1.14, hoodFront: 1.06, noseTop: 1.0, deckY: 1.1, xf: 0.92, roofF: 0.42, roofR: -0.22, xr: -0.36, fxw: 1.6299, rxw: -1.3551, r: 0.3655 } },
  'Dongfeng Mage': { hl: 'slim', gr: 'hex', tl: 'bar', wh: 'multi', roof: 1 },
  'Ford F-350': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel', flares: 1, chrome: 1, step: 1,
    forma: { cl: 0.5, faceLo: 0.66, belt: 1.42, hoodFront: 1.36, noseTop: 1.28, deckY: 1.42, xf: 1.75, roofF: 1.15, roofR: -0.45, xr: -0.66, fxw: 2.2911, rxw: -1.9859, r: 0.4445 } },
  'Ford F-150': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'multi', flares: 1, step: 1, fog: 1 },
  'Ford Mustang GT': { hl: 'slim', gr: 'hex', tl: 'vertical', wh: 'five', tone: 'black',
    forma: { belt: 0.97, hoodFront: 0.9, noseTop: 0.8, deckY: 1.05, xf: 0.95, roofF: 0.16, roofR: -0.85, xr: -1.82, fxw: 1.4386, rxw: -1.28, r: 0.343 } },
  'Chevrolet Impala 64': { hl: 'classic', gr: 'bars', tl: 'round', wh: 'steel', chrome: 1,
    forma: { belt: 0.94, hoodFront: 0.87, noseTop: 0.8, deckY: 0.93, xf: 1.26, roofF: 0.5, roofR: -1.0, xr: -1.56, fxw: 1.7705, rxw: -1.259, r: 0.332 } },
  'Datsun 1200': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel', chrome: 1,
    forma: { belt: 0.88, hoodFront: 0.87, noseTop: 0.83, deckY: 0.89, xf: 1.05, roofF: 0.5, roofR: -0.24, xr: -0.3, fxw: 1.4528, rxw: -1.0985, r: 0.2755 } },
  'Datsun 1200 chatarrera': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel',
    forma: { H: 1.395, belt: 0.88, hoodFront: 0.87, noseTop: 0.83, deckY: 0.89, xf: 1.05, roofF: 0.5, roofR: -0.24, xr: -0.3, fxw: 1.4528, rxw: -1.0985, r: 0.2755 } },
  'Datsun 1200 coco helado': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel',
    forma: { H: 1.395, belt: 0.88, hoodFront: 0.87, noseTop: 0.83, deckY: 0.89, xf: 1.05, roofF: 0.5, roofR: -0.24, xr: -0.3, fxw: 1.4528, rxw: -1.0985, r: 0.2755 } },
  'Great Wall Poer': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'five', flares: 1, step: 1, rollbar: 1 },
  'Haval H6': { hl: 'slim', gr: 'hex', tl: 'bar', wh: 'multi', rails: 2, chrome: 1, hm: 1.05, rr: 1.3, sun: 2, hero: 'h6' },
  'Hyundai Sonata': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'five', chrome: 1, rr: 1.7, fr: 1.2, hood: 'vee', sun: 1, hero: 'sonata',
    // medido en su modelo detallado, para que de lejos tenga la misma silueta: cabina larga y ruedas en su lugar
    forma: { belt: 1.0, hoodFront: 0.86, noseTop: 0.78, deckY: 1.09, xf: 1.2, roofF: 0.42, roofR: -1.05, xr: -1.93, fxw: 1.464, rxw: -1.347, r: 0.334 } },
  'Hyundai Ioniq Hybrid': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'five', chrome: 1, hood: 'vee',
    forma: { belt: 0.97, hoodFront: 0.87, noseTop: 0.76, deckY: 1.13, xf: 1.05, roofF: 0.25, roofR: -0.95, xr: -1.84, fxw: 1.34, rxw: -1.334, r: 0.327 } },
  'Hyundai Tucson': { hl: 'split', gr: 'cascade', tl: 'split', wh: 'multi', clad: 1, rr: 0.8, rails: 2, sun: 2, hood: 'clam' },
  'Kia Rio': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five' },
  'Kia Seltos': { hl: 'split', gr: 'tiger', tl: 'bar', wh: 'multi', clad: 1, rails: 2, tone: 'contrast', rr: 0.8 },
  'Kia Soluto': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'steel' },
  'Kia Sportage': { hl: 'kia', gr: 'tiger', tl: 'L', wh: 'multi', clad: 1, roof: 1, hm: 1.08, rr: 1.5, chrome: 1, hood: 'clam' },
  'Mazda 3': { hl: 'slim', gr: 'hex', tl: 'round', wh: 'multi', wing: 1, hm: 1.12 },
  'Mazda CX-5': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'multi', wing: 1, clad: 1, hm: 1.12, fr: 1.1, rr: 1.4 },
  'Nissan Kicks': { hl: 'split', gr: 'vmotion', tl: 'L', wh: 'multi', clad: 1, tone: 'contrast', rr: 1.3, hood: 'vee' },
  'Nissan X-Trail': { hl: 'split', gr: 'vmotion', tl: 'L', wh: 'multi', clad: 1, rails: 1 },
  'Renault Duster': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'five', clad: 1, rails: 1, skid: 1, rr: 0.7,
    forma: { belt: 1.08, hoodFront: 0.99, noseTop: 0.9, xf: 1.18, roofF: 0.28, roofR: -1.6, xr: -2.05, fxw: 1.327, rxw: -1.347, r: 0.345 } },
  'Renault Logan': { hl: 'classic', gr: 'bars', tl: 'L', wh: 'steel' },
  'Suzuki Fronx': { hl: 'split', gr: 'hex', tl: 'bar', wh: 'multi', clad: 1, roof: 1 },
  'Suzuki Swift': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'five', spoiler: 1, rr: 0.7, tone: 'black' },
  'Toyota Corolla Cross': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'multi', clad: 1, rails: 1, rr: 1.2 },
  'Toyota Fortuner': { hl: 'slim', gr: 'bars', tl: 'L', wh: 'multi', rails: 1, skid: 1, step: 1, chrome: 1, hm: 1.05 },
  // de una cabina, con el balde largo y la rejilla de tubos detrás: la silueta medida en su modelo detallado
  'Toyota Hilux': { hl: 'slim', gr: 'bars', tl: 'vertical', wh: 'steel', rack: 1, fog: 1,
    forma: { belt: 1.18, hoodFront: 1.09, noseTop: 1.0, xf: 1.3, roofF: 0.6, roofR: -0.06, xr: -0.1, fxw: 1.672, rxw: -1.41, r: 0.364 } },
  'Toyota Raize': { hl: 'slim', gr: 'hex', tl: 'bar', wh: 'five', clad: 1, roof: 1, rr: 1.1 },
  'Toyota Yaris': { hl: 'slim', gr: 'hex', tl: 'L', wh: 'steel' },
  // sin capó: la silueta medida en su modelo detallado
  'Kia Pregio': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel',
    forma: { belt: 1.16, hoodFront: 1.02, noseTop: 0.94, xf: 2.2, roofF: 1.28, roofR: -2.14, xr: -2.37, fxw: 1.246, rxw: -1.277, r: 0.345 } },
  'Aymesa Andino': { hl: 'classic', gr: 'bars', tl: 'vertical', wh: 'steel', rollbar: 1, step: 1, fog: 1 },
  'Aymesa Cóndor': { hl: 'classic', gr: 'none', tl: 'vertical', wh: 'five', chrome: 1,
    forma: { belt: 0.87, hoodFront: 0.84, noseTop: 0.72, deckY: 0.88, xf: 0.93, roofF: 0.28, roofR: -0.75, xr: -1.38, fxw: 1.3193, rxw: -1.064, r: 0.287 } },
  'Suzuki Forsa 1': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'steel', hood: 'flat', rr: 0.8, hm: 1.1 },
  'Suzuki Forsa 1 tuneado': { hl: 'classic', gr: 'dual', tl: 'vertical', wh: 'five', hood: 'flat', rr: 0.8, hm: 1.1, flares: 1, spoiler: 1, fog: 1 },
  // de una sola curva: lo arma escarabajo.js
  'VW Escarabajo': { hl: 'round', gr: 'closed', tl: 'round', wh: 'steel', curva: 1 },
  // camiones de trompa: los arma camiones.js
  'Ford F-600 1977': { hl: 'round', gr: 'bars', tl: 'round', wh: 'steel', camion: 'f600' },
  'Chiva fiestera': { hl: 'round', gr: 'bars', tl: 'round', wh: 'steel', camion: 'chiva' },
  'Chevrolet Kodiak 4x4': { hl: 'rect', gr: 'bars', tl: 'rect', wh: 'steel', camion: 'kodiak4x4' },
  'Chevrolet Kodiak volqueta': { hl: 'rect', gr: 'bars', tl: 'rect', wh: 'steel', camion: 'volqueta' },
  'Chevrolet Kodiak tanquero': { hl: 'rect', gr: 'bars', tl: 'rect', wh: 'steel', camion: 'tanquero' },
  'Hino Dutro furgón': { hl: 'rect', gr: 'bars', tl: 'rect', wh: 'steel', camion: 'dutro-furgon' },
  'Hino Dutro gas': { hl: 'rect', gr: 'bars', tl: 'rect', wh: 'steel', camion: 'dutro-gas' },
  'Hino Dutro cerdos': { hl: 'rect', gr: 'bars', tl: 'rect', wh: 'steel', camion: 'dutro-cerdos' },
  // solo de la policía (police.js): no salen en el tráfico
  'Kia Sportage 2015': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five', clad: 1 },
  'Kia Cerato 2015': { hl: 'classic', gr: 'tiger', tl: 'L', wh: 'five' },
  'Kia Tasman': { hl: 'kia', gr: 'bars', tl: 'vertical', wh: 'multi', flares: 1, step: 1 },
  'Dongfeng Z9': { hl: 'slim', gr: 'bars', tl: 'vertical', wh: 'five', flares: 1, step: 1 },
};
export const designOf = (m) => D[m.name] || { hl: m.ev ? 'slim' : 'classic', gr: m.ev ? 'closed' : 'hex', tl: 'L', wh: 'five' };

// GLASS_TOP: parabrisas, luneta y techo de vidrio, que reflejan el cielo y se ven desde la cámara de arriba
const GLASS = '#1c2833', GLASS_TOP = '#30475a', DARK = '#17181a', PLASTIC = '#26272a', CHROME = '#b4b9be', TIRE = '#131313', SMOKE = '#2c3136', PLATE = '#e7e6df';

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
  const g = designOf(m);
  if (sil === 'h') { hood = L * (o.tiny ? 0.2 : 0.23); deck = 0.1; }
  else if (sil === 's') { hood = L * 0.27; deck = L * 0.2; }
  else if (sil === 'f') { hood = L * 0.29; deck = L * 0.15; }
  else if (sil === 'u') { hood = L * 0.24; deck = 0.08; }
  else if (sil === 'x') { hood = L * 0.23; deck = 0.05; }
  else { hood = L * 0.25; deck = L * 0.31; }
  hood *= g.hm || 1;
  const xf = X - hood, xr = -X + deck;
  const deckY = sil === 's' || sil === 'f' ? belt + 0.03 : belt;
  const ch = H - belt;
  const boxy = big || o.box;
  const slopeF = Math.min(1.05, ch * (boxy ? 0.85 : sil === 'f' ? 1.7 : o.tiny ? 1.05 : 1.35) * (g.fr || 1));
  const slopeR = (sil === 's' ? ch * 1.0 : sil === 'f' ? ch * 1.75 : o.coupe ? ch * 1.15 : sil === 'h' ? ch * 0.5 : sil === 'p' ? 0.05 : ch * 0.3) * (g.rr || 1);
  const roofF = xf - slopeF, roofR = xr + slopeR;
  const cw = W - (big ? 0.12 : 0.16);
  const tumble = big || o.box ? 0.1 : 0.15;
  const wb = pk ? L * 0.6 : L * (o.tiny ? 0.67 : 0.63);
  const fxw = X - (L - wb) * (pk ? 0.38 : 0.45), rxw = fxw - wb;
  const bedFloor = belt - 0.42;
  const d = { X, W, H, L, r, cl, belt, hoodFront, noseTop, tw, xf, xr, deckY, ch, slopeF, slopeR, roofF, roofR, cw, tumble, fxw, rxw, bedFloor, pk, big, faceLo: cl + 0.16 };
  return g.forma ? { ...d, ...g.forma } : d; // «forma»: medidas propias de un modelo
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

// ---------- casco por secciones ----------
// El carro se arma con secciones transversales a lo largo (como las costillas de un bote): así la
// trompa se angosta y se redondea vista desde arriba, los guardafangos se ensanchan sobre las ruedas,
// el capó y el techo tienen una leve curva y la cabina queda más angosta que el casco. Es lo que se
// ve con la cámara del juego, que mira desde arriba: el contorno, el capó, el parabrisas y el techo.

// une las secciones [{ x, pts: [[z, y], ...] }] (lado derecho, de abajo hacia arriba y hacia el centro)
function loft(b, secs, colorAt, caps) {
  for (let i = 0; i + 1 < secs.length; i++) {
    const A = secs[i], B = secs[i + 1], xm = (A.x + B.x) / 2;
    for (let k = 0; k + 1 < A.pts.length; k++) {
      const c = col(colorAt(xm, k));
      const [za0, ya0] = A.pts[k], [za1, ya1] = A.pts[k + 1], [zb0, yb0] = B.pts[k], [zb1, yb1] = B.pts[k + 1];
      const dz = za1 + zb1 - za0 - zb0, dy = ya1 + yb1 - ya0 - yb0;
      for (const s of [1, -1]) quad(b, [A.x, ya0, s * za0], [B.x, yb0, s * zb0], [B.x, yb1, s * zb1], [A.x, ya1, s * za1], c, [0, -dz, s * dy]);
    }
  }
  if (!caps) return;
  for (const [S, dir, c] of [[secs[0], -1, caps[0]], [secs[secs.length - 1], 1, caps[1]]]) {
    const ring = S.pts.map(([z, y]) => [z, y]);
    for (let k = S.pts.length - 1; k >= 0; k--) if (S.pts[k][0] > 1e-5) ring.push([-S.pts[k][0], S.pts[k][1]]);
    let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(ring.map(([z, y]) => new THREE.Vector2(z, y)), []); } catch { tris = []; }
    const cc = col(c);
    for (const t of tris) tri(b, ...t.map((k) => [S.x, ring[k][1], ring[k][0]]), cc, [dir, 0, 0]);
  }
}
// interpolación lineal en una lista de puntos [x, y] ordenada por x
function pw(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((x - x0) / ((x1 - x0) || 1)) * (y1 - y0);
  }
  return pts[pts.length - 1][1];
}
function stations(list, lo, hi, minGap = 0.03) {
  const xs = list.filter((x) => x >= lo - 1e-6 && x <= hi + 1e-6).map((x) => Math.min(hi, Math.max(lo, x))).sort((a, b) => a - b);
  const out = [];
  for (const x of xs) if (!out.length || x - out[out.length - 1] > minGap) out.push(x);
  if (hi - out[out.length - 1] > 1e-6) { if (hi - out[out.length - 1] < minGap) out.pop(); out.push(hi); }
  return out;
}

// las formas del casco y de la cabina, compartidas por el carro de cerca y el de lejos
export function shapeOf(m) {
  const d = dims(m), g = designOf(m), { o, sil } = m;
  const { X, r, cl, belt, hoodFront, noseTop, tw, xf, xr, deckY, H, roofF, roofR, cw, tumble, fxw, rxw, pk, big, faceLo, bedFloor } = d;
  const halfLow = tw / 2;
  const smooth = m.ev || sil === 'f' || g.hl === 'bar';
  // perfil de arriba del casco: trompa, capó, maletero o portón, o el piso del balde
  const top = [];
  if (pk) top.push([-X, bedFloor], [xr - 0.04, bedFloor], [xr, belt + 0.02]);
  else if (sil === 's' || sil === 'f') top.push([-X, deckY - 0.1], [-X + 0.14, deckY - 0.01], [xr, deckY]);
  else top.push([-X, belt - 0.09], [-X + 0.05, belt - 0.01], [xr, belt]);
  top.push([xf, belt + 0.02], [X - 0.2, hoodFront], [X - 0.07, noseTop + 0.03], [X, noseTop]);
  const topAt = (x) => pw(top, x);
  // abajo: los voladizos suben hacia los parachoques (trompa y cola redondeadas de perfil)
  const of0 = fxw + r * 1.05, or0 = rxw - r * 1.05;
  const botAt = (x) => {
    if (x > of0) { const u = (x - of0) / (X - of0); return cl + (faceLo - 0.02 - cl) * u * u; }
    if (x < or0) { const u = (or0 - x) / (or0 + X); return cl + (faceLo - 0.04 - cl) * u * u; }
    return cl;
  };
  // de arriba: la trompa y la cola se angostan en las esquinas; los guardafangos se abren sobre las ruedas
  const tf = smooth ? 0.62 : 0.5, kf = big ? 0.06 : smooth ? 0.12 : 0.1, kr = big ? 0.035 : 0.075;
  const flare = g.flares ? 0.05 : big ? 0.03 : g.clad ? 0.025 : 0.018;
  const hwAt = (x) => {
    let h = halfLow;
    if (x > X - tf) { const u = (x - X + tf) / tf; h *= 1 - kf * u * u; }
    if (x < -X + 0.42) { const u = (-X + 0.42 - x) / 0.42; h *= 1 - kr * u * u; }
    for (const w of [fxw, rxw]) { const q = Math.abs(x - w) / (r * 1.35); if (q < 1) h += flare * (1 - q * q); }
    return h;
  };
  const crown = big ? 0.015 : 0.03;
  const lowSec = (x, far) => {
    const t = topAt(x), bo = botAt(x), hw = hwAt(x), h = Math.max(0.05, t - bo);
    const sh = Math.min(0.13, h * 0.28), roll = smooth ? 0.08 : big ? 0.035 : 0.055;
    if (far) return [[0, bo], [hw - 0.02, bo + Math.min(0.1, h * 0.2)], [hw, t - sh], [hw - roll, t], [0, t + crown]];
    return [[0, bo], [hw - 0.07, bo], [hw - 0.012, bo + Math.min(0.12, h * 0.25)], [hw, bo + h * 0.52], [hw - 0.018, t - sh], [hw - 0.02 - roll, t - 0.008], [hw * 0.45, t + crown * 0.7], [0, t + crown]];
  };
  // cabina: de la base (cintura o maletero) al techo, con caída hacia adentro y más angosta adelante
  const roof = [[xr, (pk ? belt + 0.02 : topAt(xr)) - 0.005], [roofR, H - 0.06]];
  if (roofF - roofR > 1.0) roof.push([roofR + 0.22, H], [roofF - 0.28, H]);
  roof.push([roofF, H - 0.05], [xf, belt + 0.01]);
  const roofAt = (x) => pw(roof, x);
  const cwAt = (x) => {
    let w = cw / 2 - (big ? 0.03 : 0.05);
    const span = xf - xr;
    const uf = (x - xf + span * 0.45) / (span * 0.45); if (uf > 0) w *= 1 - 0.07 * uf * uf;
    const ur = (xr + span * 0.3 - x) / (span * 0.3); if (ur > 0) w *= 1 - 0.05 * ur * ur;
    return w;
  };
  const baseAt = (x) => (pk && x <= xr + 0.01 ? belt + 0.02 : topAt(x)) - 0.012;
  const cabSec = (x, far) => {
    const yb = baseAt(x), h = Math.max(0.004, roofAt(x) - yb), wB = cwAt(x);
    const wT = wB - tumble * Math.min(1, h / (H - belt));
    const lift = h > 0.3 ? 0.02 : 0;
    if (far) return [[wB, yb], [wT + 0.01, yb + Math.max(h - 0.08, h * 0.55)], [wT - 0.08, yb + h], [0, yb + h + lift]];
    return [[wB, yb], [wB - 0.004, yb + Math.min(0.05, h * 0.25)], [wT + 0.015, yb + Math.max(h - 0.085, h * 0.55)], [wT - 0.07, yb + h - Math.min(0.012, h * 0.05)], [0, yb + h + lift]];
  };
  // ventanas laterales y pilares
  const dp = big || sil === 'u' || sil === 'h' ? 0.13 : 0.07;
  const winR = xr + dp + (o.cs ? 0 : g.forma ? 0.32 : sil === 's' || sil === 'f' ? 0.08 : 0), winF = xf - 0.06;
  const bpx = o.cs ? winR : pk ? (winR + winF) / 2 + 0.05 : winF - (winF - winR) * (sil === 'h' || o.tiny ? 0.5 : 0.46);
  const cpx = (sil === 'u' || sil === 'x') && m.L > 4.4 ? winR + 0.3 : null;
  const hwCab = (x, y) => cwAt(x) - ((y - belt) / (H - belt)) * tumble;
  return { d, g, halfLow, smooth, topAt, botAt, hwAt, lowSec, roofAt, cwAt, cabSec, winR, winF, bpx, cpx, hwCab };
}

// ---------- casco ----------
// livery: 'policia' (blanco con franjas verdes y defensa), 'militar' (blanco, barras en el balde
// para que se agarren los soldados) o 'muni' (negro con franja gris reflectiva): diseños propios, sin escudos.
// far: versión liviana para los carros lejanos (el mismo contorno, sin parrilla, manillas ni rayos)
export function buildCarBody(m, color, taxi, livery, far = false) {
  if (designOf(m).curva) return glossify(escarabajo(color, far).build(), glossFor(color, color));
  if (designOf(m).camion) return glossify(camion(designOf(m).camion, color, far).build(), glossFor(color, color));
  const b = new Builder();
  const S = shapeOf(m), { d, g, halfLow, lowSec, cabSec, hwAt, winR, winF, bpx, cpx, hwCab } = S, { o, sil } = m;
  const { X, r, cl, belt, hoodFront, tw, xf, xr, H, roofF, roofR, cw, fxw, rxw, pk, big, bedFloor, faceLo } = d;
  const paint = taxi ? TAXI_COLOR : color;
  // techo de dos colores: negro, o el que contrasta con la pintura (blanco sobre un carro oscuro)
  const tone = g.tone && !taxi && !livery ? (g.tone === 'black' || lum(paint) > 0.2 ? DARK : TONE_LIGHT) : null;
  const pillar = (g.roof || tone) && !taxi ? DARK : paint;
  const roofTop = taxi ? paint : g.pano ? GLASS_TOP : tone || (g.roof ? DARK : paint);
  const rocker = g.clad || big ? PLASTIC : shade(paint, 0.82);

  // casco
  const lowXs = far
    ? [-X, -X + 0.14, -X + 0.42, rxw, (rxw + fxw) / 2, pk ? xr - 0.04 : -9, pk ? xr : -9, fxw, X - 0.5, X - 0.2, X - 0.07, X]
    : [-X, -X + 0.05, -X + 0.14, -X + 0.26, -X + 0.42, rxw - r * 1.35, rxw - r * 0.7, rxw, rxw + r * 0.7, rxw + r * 1.35,
      (rxw + fxw) / 2, pk ? xr - 0.04 : -9, xr, xf, fxw - r * 1.35, fxw - r * 0.7, fxw, fxw + r * 0.7, X - 0.32, X - 0.2, X - 0.12, X - 0.07, X - 0.03, X];
  const lowSecs = stations(lowXs, -X, X, far ? 0.12 : 0.03).map((x) => ({ x, pts: lowSec(x, far) }));
  const lowColor = far ? (xm, k) => (k === 0 ? rocker : paint)
    : (xm, k) => (k === 0 ? DARK : k === 1 ? rocker : paint);
  loft(b, lowSecs, lowColor, [paint, paint]);

  // cabina con sus vidrios: parabrisas y luneta son la parte de arriba de las secciones inclinadas
  const cabXs = far ? [xr, roofR, (roofR + roofF) / 2, roofF, xf]
    : [xr, (xr + roofR) / 2, roofR, roofR + 0.22, winR, winR + 0.02, cpx ? cpx - 0.03 : -9, cpx ? cpx + 0.03 : -9, bpx - 0.045, bpx + 0.045,
      roofF - 0.28, roofF, (roofF + xf) / 2, winF, xf];
  const cabSecs = stations(cabXs, xr, xf, far ? 0.08 : 0.015).map((x) => ({ x, pts: cabSec(x, far) }));
  const inWin = (x) => x > winR && x < winF && Math.abs(x - bpx) > 0.045 && !(cpx && Math.abs(x - cpx) < 0.03);
  const cabColor = (xm, k) => {
    const K = far ? k + 1 : k; // la sección de lejos no tiene la franja de la cintura
    if (K === 0) return paint;
    if (K === 1) return inWin(xm) ? GLASS : Math.abs(xm - bpx) <= 0.045 ? DARK : pillar;
    const front = xm > roofF - 0.01, back = xm < roofR + 0.01;
    if (K === 2) return front || back ? pillar : g.pano && !taxi ? (g.roof ? DARK : paint) : roofTop;
    if (front) return GLASS_TOP;
    if (back) return pk ? pillar : GLASS_TOP;
    return roofTop;
  };
  loft(b, cabSecs, cabColor, null);
  // vidrio trasero de la cabina de la camioneta
  if (pk) endFlat(b, xr - 0.006, belt + (H - belt) * 0.55, 0, cw * 0.62, (H - belt) * 0.38, GLASS, -1);
  // rodadura: los guardafangos oscuros donde entra la rueda
  const arch = g.clad || big ? PLASTIC : '#1a1a1c';
  for (const x of [fxw, rxw]) both((s) => {
    sideFlat(b, FLAT.disk12, x, r + 0.05, s * (hwAt(x) + 0.004), r * 2.24, r * 2.24, s, arch);
    if (g.flares && !far) bx(b, x, r * 1.95 + 0.04, s * (hwAt(x) + 0.01), r * 2.5, 0.08, 0.07, PLASTIC);
  });
  // espejos
  both((s) => {
    bx(b, xf - 0.1, belt + 0.05, s * (hwAt(xf - 0.1) + 0.03), 0.08, 0.05, 0.1, PLASTIC);
    bx(b, xf - 0.14, belt + 0.1, s * (hwAt(xf - 0.14) + 0.1), 0.13, 0.12, 0.17, pillar);
  });
  if (far) {
    if (pk) farBed(b, d, paint, halfLow);
    if (taxi) bx(b, (roofF + roofR) / 2, H + 0.1, 0, 0.42, 0.18, 0.85, '#ffffff');
    if (livery) paintLivery(b, m, d, livery, halfLow, hwCab, true);
    for (const x of [fxw, rxw]) both((s) => {
      const zt = s * (d.W / 2 - 0.11);
      b.addGeometry(FLAT.tube12, M(x, r, zt, r * 2, 0.22, r * 2, 0, Math.PI / 2), TIRE);
      sideFlat(b, FLAT.disk8, x, r, s * (d.W / 2 + 0.004), r * 1.44, r * 1.44, s, g.wh === 'aero' ? '#4a4e54' : '#9aa0a6');
    });
    bx(b, X + 0.005, faceLo + 0.12, 0, 0.03, 0.1, tw * 0.5, DARK);
    return glossify(b.build(), glossFor(paint, rocker));
  }
  if (g.chrome) both((s) => bx(b, (winR + winF) / 2, belt + 0.035, s * (hwCab((winR + winF) / 2, belt + 0.04) + 0.004), winF - winR, 0.02, 0.012, CHROME));

  // parachoques, parrilla y tomas
  const fz = halfLow - 0.1; // medio ancho de la trompa
  bx(b, X - 0.07, cl + 0.07, 0, 0.16, 0.1, tw - 0.34, PLASTIC); // labio bajo
  const hero = g.hero && HERO[g.hero];
  if (hero) { hero.front(b, m, d, g, paint, fz); hero.rear(b, m, d, g, paint); hero.body(b, m, d, S, paint, pillar); }
  else { front(b, m, d, g, paint, fz); rear(b, m, d, g, paint); }
  // costados: plástico, líneas de puertas, manillas
  if (g.clad) both((s) => bx(b, (fxw + rxw) / 2, cl + 0.09, s * (halfLow - 0.005), fxw - rxw - r * 2.1, 0.14, 0.04, PLASTIC));
  const doorTop = belt - 0.03, doorBot = cl + 0.15;
  const doorF = xf - 0.04, doorM = bpx;
  const doorR = pk ? xr + 0.05 : sil === 's' || sil === 'f' ? winR + 0.02 : Math.min(winR + 0.04, rxw + r + 0.12);
  const lineAt = (x) => both((s) => sideFlat(b, FLAT.quad, x, (doorTop + doorBot) / 2, s * (hwAt(x) + 0.006), 0.014, doorTop - doorBot, s, DARK));
  lineAt(doorF); if (!o.cs) lineAt(doorM); // de una sola cabina: una puerta por lado
  lineAt(doorR);
  const handle = m.ev ? paint : g.chrome ? CHROME : paint === '#16181b' ? '#2a2c2f' : DARK;
  for (const x of o.cs ? [doorR + 0.2] : [doorM + 0.18, doorR + 0.2]) both((s) => bx(b, x, belt - 0.11, s * (hwAt(x) - 0.002), 0.16, 0.035, 0.03, handle));
  // capó: dos nervaduras suaves (más claras con la luz), las juntas a los lados, una V o liso
  const hx = (X - 0.2 + xf) / 2, hy = (hoodFront + belt) / 2, hlen = X - 0.25 - xf, hang = -Math.atan2(belt - hoodFront, X - 0.2 - xf);
  const hood = g.hood || 'ribs';
  if (hood === 'ribs') both((s) => bx(b, hx, hy + 0.03, s * tw * 0.22, hlen, 0.012, 0.03, shade(paint, 1.12), 0, 0, hang));
  else if (hood === 'clam') both((s) => bx(b, hx, hy + 0.02, s * tw * 0.37, hlen, 0.012, 0.02, DARK, 0, 0, hang));
  else if (hood === 'vee') both((s) => bx(b, hx, hy + 0.032, s * tw * 0.1, hlen * 0.92, 0.012, 0.035, shade(paint, 1.2), s * 0.12, 0, hang));
  // pieza plateada en el pilar de atrás
  if (g.cchrome) both((s) => {
    const y = belt + (H - belt) * 0.42;
    bx(b, winR - 0.02, y, s * (hwCab(winR, y) + 0.006), 0.1, (H - belt) * 0.62, 0.012, CHROME, 0, 0, 0.45);
  });
  // balde de la camioneta
  if (pk) {
    farBed(b, d, paint, halfLow);
    bx(b, -X + 0.0, belt - 0.12, 0, 0.02, 0.06, 0.3, DARK); // manija de la compuerta
    if (g.rollbar) {
      const rx0 = xr - 0.25;
      both((s) => bx(b, rx0, belt + 0.22, s * (halfLow - 0.08), 0.06, 0.4, 0.06, DARK));
      bx(b, rx0, belt + 0.42, 0, 0.06, 0.06, tw - 0.16, DARK);
    }
  }
  if (g.rack) {
    const x = xr - 0.07, hz = cw / 2 - 0.12, h = H - bedFloor;
    for (const z of [-hz, -hz / 2, 0, hz / 2, hz]) bx(b, x, bedFloor + h / 2, z, 0.035, h, 0.035, CHROME);
    for (const y of [H - 0.02, belt + 0.08]) bx(b, x, y, 0, 0.04, 0.04, hz * 2 + 0.04, CHROME);
  }
  // barras de techo
  if (g.rails) both((s) => {
    const y = H + 0.03, z = s * (hwCab((roofF + roofR) / 2, H) - 0.08);
    const silver = g.rails === 2 || pillar === DARK;
    bx(b, (roofF + roofR) / 2, y + (silver ? 0.02 : 0.015), z, roofF - roofR - 0.2, silver ? 0.045 : 0.035, silver ? 0.07 : 0.05, silver ? CHROME : DARK);
    for (const x of [roofF - 0.15, roofR + 0.15]) bx(b, x, y - 0.01, z, 0.12, 0.04, 0.06, DARK);
  });
  // quemacocos: vidrio oscuro adelante en el techo
  if (g.sun && !taxi && !livery && roofF - roofR > 1.2) {
    const big2 = g.sun === 2, len = big2 ? roofF - roofR - 0.62 : 0.6, xs = big2 ? (roofF + roofR) / 2 + 0.05 : roofF - 0.6;
    bx(b, xs, H + 0.024, 0, len, 0.012, Math.min(big2 ? 1.0 : 0.8, hwCab(xs, H) * 2 - 0.36), '#16212b');
    if (big2) bx(b, xs + len * 0.08, H + 0.026, 0, 0.03, 0.012, Math.min(1.0, hwCab(xs, H) * 2 - 0.36), DARK); // marco entre los dos paneles
  }
  if (g.spoiler) bx(b, roofR + 0.02, H - 0.02, 0, 0.22, 0.04, cw - 0.4, pillar);
  if (g.step) both((s) => bx(b, (fxw + rxw) / 2, cl - 0.02, s * (halfLow + 0.02), fxw - rxw - r * 2.2, 0.04, 0.16, PLASTIC));
  // aleta de tiburón (antena) atrás en el techo
  bx(b, roofR + 0.22, H + 0.03, 0, 0.16, 0.05, 0.05, g.roof || g.pano ? DARK : paint);
  // taxi: letrero en el techo y franja con cuadritos a los costados
  if (taxi) {
    bx(b, (roofF + roofR) / 2, H + 0.1, 0, 0.42, 0.18, 0.85, '#ffffff');
    bx(b, (roofF + roofR) / 2, H + 0.1, 0, 0.44, 0.06, 0.87, '#222222');
    both((s) => bx(b, 0.1, belt - 0.2, s * (halfLow - 0.006), m.L * 0.5, 0.1, 0.02, '#1e272e'));
  }
  if (livery) paintLivery(b, m, d, livery, halfLow, hwCab);
  // ruedas
  wheels(b, m, d, g, taxi);
  return glossify(b.build(), glossFor(paint, rocker));
}

// brillo de cada color de la carrocería (carpaint.js): laca, vidrio y cromo brillan; llantas y
// plásticos casi nada. La pintura negra brilla un poco más: es lo que la separa del asfalto.
function glossFor(paint, rocker) {
  const P = hexKey(paint), R = hexKey(rocker);
  const G = new Map([
    [hexKey(GLASS), 1], [hexKey(GLASS_TOP), 1], [hexKey(SMOKE), 0.9], ['16212b', 1],
    [hexKey(CHROME), 0.7], ['8e9398', 0.6], [hexKey(TONE_LIGHT), 0.9],
    [hexKey(DARK), 0.55], ['1a1a1c', 0.15], ['2a2c2f', 0.5], [hexKey(PLASTIC), 0.12], [hexKey(TIRE), 0], ['2a2c30', 0.25],
    [hexKey(PLATE), 0.2], ['ffffff', 0.3],
  ]);
  const pg = MATE.has(paint) ? 0.5 : lum(paint) < 0.05 ? 1.15 : 1;
  return (k) => (k === P ? pg : k === R ? 0.7 : G.has(k) ? G.get(k) : 0.35);
}
// balde: piso, paredes del color del carro, compuerta y bordes negros
function farBed(b, d, paint, halfLow) {
  const { X, xr, belt, bedFloor, tw } = d;
  const bl = xr - 0.05 - (-X + 0.03), bc = (xr - 0.05 + (-X + 0.03)) / 2;
  bx(b, bc, bedFloor + 0.01, 0, bl, 0.02, tw - 0.16, '#262626');
  both((s) => bx(b, bc, (bedFloor + belt + 0.04) / 2, s * (halfLow - 0.04), bl + 0.06, belt + 0.04 - bedFloor, 0.08, paint));
  bx(b, -X + 0.04, (bedFloor + belt + 0.02) / 2, 0, 0.08, belt + 0.02 - bedFloor, tw - 0.12, paint); // compuerta
  both((s) => bx(b, bc, belt + 0.05, s * (halfLow - 0.04), bl + 0.06, 0.02, 0.1, DARK)); // bordes
}
// La carga del balde con cajas simples (la de verdad, de cerca, la trae car3d.js): cajas de cartón, cajones de frutas o racimos.
export function buildCarga(m, que) {
  const b = new Builder(), { X, xr, bedFloor: y0, belt, H } = dims(m);
  const x0 = -X + 0.16, x1 = xr - 0.16, L = x1 - x0;
  if (que === 'cajas') {
    const n = 4, l = L / n, alto = (H - y0) / 2;
    for (let i = 0; i < n; i++) for (const z of [-0.35, 0.35]) for (let k = 0; k < 2; k++) {
      const h = alto * (k && (i === 0 || i === n - 1) ? 0.6 : 0.96);
      bx(b, x0 + l * (i + 0.5), y0 + 0.03 + alto * k + h / 2, z, l - 0.03, h, 0.66, i === 0 ? '#9a7348' : (i + k) % 2 ? '#b98f5e' : '#c49c6b');
    }
  } else if (que === 'viveres') {
    const n = 5, l = L / n, F = ['#b8321f', '#d9821e', '#c9a227', '#6d8f35', '#a98550'], h = belt + 0.06 - y0;
    for (let i = 0; i < n; i++) [-0.35, 0.35].forEach((z, k) => {
      bx(b, x0 + l * (i + 0.5), y0 + 0.03 + h / 2, z, l - 0.04, h, 0.64, k === i % 2 ? '#9a7348' : '#b99a6b');
      bx(b, x0 + l * (i + 0.5), y0 + 0.03 + h + 0.07, z, l - 0.12, 0.14, 0.52, F[(i + k * 2) % 5]);
    });
  } else {
    const n = 4, l = L / n, h = belt - y0;
    bx(b, (x0 + x1) / 2, y0 + 0.03 + h / 2, 0, L, h, 1.36, '#55702b');
    for (let i = 0; i < n; i++) for (const z of [-0.33, 0.33]) bx(b, x0 + l * (i + 0.5), belt + 0.16, z, l * 0.92, 0.36 - 0.05 * ((i + (z > 0 ? 1 : 0)) % 2), 0.62, (i + (z > 0 ? 1 : 0)) % 2 ? '#6f8f38' : '#7d9f42', 0.2 * (i % 2 ? 1 : -1));
  }
  return glossify(b.build(), () => 0.08);
}
const lum = (c) => { const k = new THREE.Color(c); return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b; };
const TONE_LIGHT = '#e8e9e4';
const shade = (c, f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();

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

// ---------- los cuatro con más detalle ----------
// Diseños propios que siguen lo que hace reconocible a cada uno, sin logos ni letreros:
// Deepal S05: trompa cerrada con una franja de luz de lado a lado, faros abajo, lidar sobre el
//   parabrisas, techo negro, alerón, moldura baja negra, aros de aspas y barra de luz atrás.
// Haval H6: parrilla grande con tachas cromadas, faros delgados, cortinas de aire con cromo, barras
//   plateadas, techo panorámico, cromo en ventanas y puertas, barra roja de lado a lado y escapes.
// Hyundai Sonata híbrido 2015: parrilla de seis lados con marco cromado y barras, faros que se estiran
//   por el guardafango con su direccional naranja, tiras de luz sobre las tomas de abajo, calaveras
//   separadas que dan la vuelta a la esquina, colita en la tapa y parachoques de atrás negro abajo.
// Hyundai Ioniq 5: faros y calaveras de cuadritos (píxeles) en marcos negros, capó tipo concha,
//   parachoques en V, pliegue en Z de las puertas, techo de vidrio con pilares negros, aros de píxeles.
const HERO = {
  deepal: {
    front(b, m, d, g, paint, fz) {
      const { X, noseTop, tw, faceLo } = d, fx = X + 0.012;
      bx(b, fx - 0.006, noseTop - 0.045, 0, 0.03, 0.05, tw - 0.22, SMOKE); // franja de la luz
      both((s) => bx(b, fx - 0.006, noseTop - 0.17, s * (fz - 0.16), 0.03, 0.1, 0.3, SMOKE)); // faros
      bx(b, fx - 0.01, faceLo + 0.08, 0, 0.03, 0.1, tw * 0.46, DARK); // toma baja
      both((s) => bx(b, fx - 0.01, faceLo + 0.1, s * (fz - 0.05), 0.03, 0.16, 0.07, DARK)); // cortinas de aire
      bx(b, fx, faceLo + 0.02, 0, 0.03, 0.02, tw * 0.42, '#9ba0a6'); // labio plateado
      endFlat(b, fx + 0.02, faceLo + 0.2, 0, 0.38, 0.12, PLATE);
    },
    rear(b, m, d, g, paint) {
      const { X, cl, tw, belt, faceLo } = d, rx = -X - 0.012, top = belt - 0.1;
      bx(b, rx + 0.006, top - 0.06, 0, 0.03, 0.1, tw - 0.14, SMOKE);
      bx(b, -X + 0.07, cl + 0.09, 0, 0.16, 0.14, tw - 0.3, '#2b2c2f');
      bx(b, rx, cl + 0.07, 0, 0.03, 0.05, tw * 0.5, '#9ba0a6'); // difusor plateado
      endFlat(b, rx - 0.008, faceLo + 0.16, 0, 0.38, 0.12, PLATE, -1);
    },
    body(b, m, d, S, paint, pillar) {
      const { H, roofF, roofR, cw, cl, fxw, rxw, r, belt, tw } = d, half = tw / 2;
      bx(b, roofF - 0.16, H + 0.045, 0, 0.2, 0.07, 0.26, DARK); // lidar sobre el parabrisas
      bx(b, roofF - 0.065, H + 0.05, 0, 0.012, 0.04, 0.2, '#07080a');
      bx(b, roofR + 0.04, S.roofAt(roofR + 0.04) + 0.01, 0, 0.2, 0.035, cw - 0.3, DARK); // alerón
      both((s) => {
        bx(b, (fxw + rxw) / 2, cl + 0.1, s * (half - 0.004), fxw - rxw - r * 2.1, 0.11, 0.03, PLASTIC); // moldura baja
        bx(b, (fxw + rxw) / 2, belt - 0.14, s * (half + 0.002), fxw - rxw - r * 2.6, 0.014, 0.012, shade(paint, 1.18)); // filo marcado
      });
    },
    lights(fb, tb, m, d) {
      const { X, noseTop, tw, belt, H, roofR } = d, fx = X + 0.02, fz = tw / 2 - 0.1, W = '#ffffff';
      bx(fb, fx, noseTop - 0.045, 0, 0.03, 0.022, tw - 0.26, W);
      both((s) => {
        bx(fb, fx, noseTop - 0.17, s * (fz - 0.16), 0.03, 0.05, 0.26, W);
        bx(fb, fx - 0.05, noseTop - 0.05, s * (fz + 0.02), 0.1, 0.022, 0.02, W);
      });
      const rx = -X - 0.02, top = belt - 0.1, rz = tw / 2 - 0.1;
      bx(tb, rx, top - 0.05, 0, 0.03, 0.03, tw - 0.18, W);
      both((s) => {
        bx(tb, rx, top - 0.08, s * (rz - 0.06), 0.03, 0.08, 0.2, W);
        bx(tb, -X + 0.08, top - 0.05, s * (tw / 2 - 0.02), 0.16, 0.03, 0.02, W);
      });
      bx(tb, roofR + 0.04, H - 0.018, 0, 0.03, 0.02, 0.4, W);
    },
  },
  h6: {
    front(b, m, d, g, paint, fz) {
      const { X, noseTop, tw, faceLo } = d, fx = X + 0.012;
      const gTop = noseTop - 0.06, gh = gTop - faceLo - 0.03, gy = faceLo + 0.03 + gh / 2, gw = tw * 0.5;
      bx(b, fx - 0.01, gy, 0, 0.03, gh, gw, DARK); // parrilla grande
      bx(b, fx - 0.01, faceLo + 0.06, 0, 0.032, 0.1, gw + 0.16, DARK); // se abre abajo
      bx(b, fx + 0.002, gTop, 0, 0.034, 0.03, gw + 0.04, CHROME);
      both((s) => bx(b, fx + 0.002, gy, s * (gw / 2 + 0.01), 0.034, gh, 0.025, CHROME));
      for (let i = 0; i < 5; i++) for (let j = -3; j <= 3; j++) endFlat(b, fx + 0.012, gTop - 0.05 - i * (gh - 0.08) / 4, j * gw / 8, 0.035, 0.035, '#8e9398'); // tachas
      both((s) => {
        bx(b, fx - 0.006, noseTop - 0.06, s * (fz - 0.17), 0.03, 0.08, 0.36, SMOKE); // faros delgados
        bx(b, fx - 0.01, faceLo + 0.12, s * (fz - 0.04), 0.03, 0.2, 0.06, DARK); // cortinas de aire
        bx(b, fx, faceLo + 0.12, s * (fz - 0.08), 0.032, 0.2, 0.015, CHROME);
      });
      bx(b, fx + 0.004, faceLo, 0, 0.034, 0.025, tw * 0.62, CHROME); // labio cromado
      endFlat(b, fx + 0.02, faceLo + 0.1, 0, 0.38, 0.12, PLATE);
    },
    rear(b, m, d, g, paint) {
      const { X, cl, tw, belt, faceLo } = d, rx = -X - 0.012, top = belt - 0.1;
      bx(b, rx + 0.006, top - 0.06, 0, 0.03, 0.14, tw - 0.12, SMOKE);
      bx(b, rx + 0.004, top - 0.15, 0, 0.032, 0.018, tw * 0.5, CHROME); // cromo bajo las calaveras
      bx(b, -X + 0.07, cl + 0.09, 0, 0.16, 0.14, tw - 0.3, '#2b2c2f');
      both((s) => {
        bx(b, rx - 0.004, cl + 0.12, s * tw * 0.3, 0.03, 0.07, 0.24, CHROME); // escapes
        bx(b, rx - 0.008, cl + 0.12, s * tw * 0.3, 0.03, 0.045, 0.2, '#151617');
      });
      endFlat(b, rx - 0.008, faceLo + 0.22, 0, 0.38, 0.12, PLATE, -1);
      bx(b, rx + 0.004, top + 0.16, 0, 0.02, 0.025, 0.12, PLASTIC); // limpiaparabrisas
    },
    body(b, m, d, S, paint, pillar) {
      const { H, roofR, cw, cl, fxw, rxw, r, tw } = d;
      both((s) => bx(b, (fxw + rxw) / 2, cl + 0.19, s * (tw / 2 + 0.004), fxw - rxw - r * 2.4, 0.022, 0.012, CHROME)); // cromo bajo las puertas
      bx(b, roofR + 0.05, S.roofAt(roofR + 0.05) + 0.01, 0, 0.2, 0.035, cw - 0.3, pillar); // alerón
    },
    lights(fb, tb, m, d) {
      const { X, noseTop, tw, faceLo, belt, H, roofR } = d, fx = X + 0.02, fz = tw / 2 - 0.1, W = '#ffffff';
      both((s) => {
        bx(fb, fx, noseTop - 0.06, s * (fz - 0.17), 0.03, 0.05, 0.34, W);
        bx(fb, fx, noseTop - 0.095, s * (fz - 0.3), 0.03, 0.015, 0.1, W);
        bx(fb, fx - 0.05, noseTop - 0.055, s * (fz + 0.03), 0.12, 0.035, 0.02, W);
        bx(fb, fx, faceLo + 0.05, s * (fz - 0.12), 0.03, 0.03, 0.14, W);
      });
      const rx = -X - 0.02, top = belt - 0.1, rz = tw / 2 - 0.1;
      bx(tb, rx, top - 0.06, 0, 0.03, 0.035, tw - 0.2, W);
      both((s) => {
        bx(tb, rx, top - 0.06, s * (rz - 0.07), 0.03, 0.11, 0.24, W);
        bx(tb, -X + 0.09, top - 0.06, s * (tw / 2 - 0.02), 0.18, 0.08, 0.02, W);
      });
      bx(tb, roofR + 0.05, H - 0.016, 0, 0.03, 0.02, 0.32, W);
    },
  },
  sonata: {
    front(b, m, d, g, paint, fz) {
      const { X, noseTop, tw, faceLo } = d, fx = X + 0.012;
      const gTop = noseTop - 0.05, gBot = faceLo + 0.05, gh = gTop - gBot, gw = tw * 0.52;
      // parrilla de seis lados: ancha arriba y más angosta abajo, con su marco cromado
      for (let i = 0; i < 4; i++) bx(b, fx - 0.01, gTop - (i + 0.5) * gh / 4, 0, 0.03, gh / 4 + 0.002, gw * (1 - i * 0.09), DARK);
      for (let i = 1; i < 4; i++) bx(b, fx + 0.002, gTop - 0.02 - i * gh * 0.15, 0, 0.032, 0.012, gw * (0.97 - i * 0.035), '#8e9398');
      bx(b, fx + 0.002, gTop + 0.004, 0, 0.036, 0.024, gw + 0.03, CHROME);
      bx(b, fx + 0.002, gBot - 0.004, 0, 0.036, 0.016, gw * 0.74, CHROME);
      both((s) => {
        bx(b, fx + 0.002, (gTop + gBot) / 2, s * gw * 0.445, 0.036, gh * 1.06, 0.024, CHROME, 0, -s * Math.atan2(gw * 0.13, gh));
        bx(b, fx - 0.006, noseTop - 0.075, s * (fz - 0.13), 0.03, 0.12, 0.3, SMOKE); // faros
        bx(b, X - 0.16, noseTop - 0.045, s * (tw / 2 + 0.002), 0.32, 0.09, 0.02, SMOKE); // y su punta por el guardafango
        bx(b, X - 0.27, noseTop - 0.02, s * (tw / 2 + 0.006), 0.13, 0.03, 0.02, '#c96a1c'); // direccional
        bx(b, fx - 0.008, faceLo + 0.07, s * (fz - 0.13), 0.03, 0.1, 0.27, DARK); // tomas de abajo
      });
      bx(b, fx - 0.008, faceLo - 0.02, 0, 0.03, 0.03, tw * 0.5, DARK);
      endFlat(b, fx + 0.02, faceLo + 0.13, 0, 0.38, 0.12, PLATE);
    },
    rear(b, m, d, g, paint) {
      const { X, cl, tw, deckY, faceLo } = d, rx = -X - 0.012, top = deckY - 0.1, rz = tw / 2 - 0.1;
      both((s) => {
        bx(b, rx + 0.006, top - 0.045, s * (rz - 0.12), 0.03, 0.14, 0.38, SMOKE);
        bx(b, -X + 0.13, top - 0.04, s * (tw / 2 + 0.002), 0.27, 0.11, 0.02, SMOKE);
      });
      bx(b, rx + 0.004, top - 0.08, 0, 0.03, 0.014, tw * 0.48, shade(paint, 0.7)); // sombra bajo el borde de la tapa
      bx(b, -X + 0.07, cl + 0.1, 0, 0.17, 0.15, tw - 0.24, '#1f2023'); // parachoques negro abajo
      both((s) => bx(b, rx - 0.012, cl + 0.15, s * tw * 0.33, 0.02, 0.028, 0.2, '#8c1f1c')); // reflectores
      endFlat(b, rx - 0.008, deckY - 0.29, 0, 0.38, 0.12, PLATE, -1); // la placa va en la tapa
    },
    body(b, m, d, S, paint, pillar) {
      const { X, tw, deckY, cl, fxw, rxw, r } = d;
      bx(b, -X + 0.1, deckY + 0.03, 0, 0.16, 0.03, tw - 0.36, paint); // colita en la tapa
      both((s) => bx(b, (fxw + rxw) / 2, cl + 0.1, s * (tw / 2 + 0.004), fxw - rxw - r * 2.4, 0.018, 0.012, CHROME)); // filo bajo las puertas
    },
    lights(fb, tb, m, d) {
      const { X, noseTop, tw, faceLo, deckY } = d, fx = X + 0.02, fz = tw / 2 - 0.1, W = '#ffffff';
      both((s) => {
        bx(fb, fx, noseTop - 0.07, s * (fz - 0.1), 0.03, 0.07, 0.2, W); // faros
        bx(fb, X - 0.08, noseTop - 0.05, s * (tw / 2 + 0.006), 0.18, 0.045, 0.02, W);
        bx(fb, fx, faceLo + 0.125, s * (fz - 0.13), 0.03, 0.02, 0.25, W); // tira de abajo
      });
      const rx = -X - 0.02, top = deckY - 0.1, rz = tw / 2 - 0.1;
      both((s) => {
        bx(tb, rx, top - 0.01, s * (rz - 0.12), 0.03, 0.045, 0.36, W);
        bx(tb, rx, top - 0.075, s * (rz - 0.03), 0.03, 0.06, 0.16, W);
        bx(tb, -X + 0.12, top - 0.03, s * (tw / 2 + 0.006), 0.24, 0.075, 0.02, W);
      });
    },
  },
  ioniq: {
    front(b, m, d, g, paint, fz) {
      const { X, noseTop, tw, faceLo } = d, fx = X + 0.012;
      bx(b, fx - 0.004, noseTop - 0.01, 0, 0.03, 0.012, tw - 0.3, DARK); // junta del capó tipo concha
      both((s) => bx(b, fx - 0.006, noseTop - 0.09, s * (fz - 0.15), 0.03, 0.12, 0.3, '#121315')); // marcos de los faros
      both((s) => bx(b, fx, faceLo + 0.12, s * tw * 0.17, 0.03, 0.03, tw * 0.38, DARK, 0, -s * 0.28, 0)); // parachoques en V
      bx(b, fx - 0.01, faceLo + 0.05, 0, 0.03, 0.08, tw * 0.5, DARK); // toma baja
      endFlat(b, fx + 0.02, faceLo + 0.2, 0, 0.38, 0.12, PLATE);
    },
    rear(b, m, d, g, paint) {
      const { X, cl, tw, belt, faceLo } = d, rx = -X - 0.012, top = belt - 0.1;
      bx(b, rx + 0.006, top - 0.07, 0, 0.03, 0.19, tw - 0.08, '#121315'); // banda negra de lado a lado
      bx(b, -X + 0.07, cl + 0.09, 0, 0.16, 0.14, tw - 0.3, PLASTIC);
      bx(b, rx - 0.002, cl + 0.07, 0, 0.03, 0.03, tw * 0.5, '#9ba0a6');
      endFlat(b, rx - 0.008, faceLo + 0.12, 0, 0.38, 0.12, PLATE, -1);
    },
    body(b, m, d, S, paint, pillar) {
      const { H, roofR, cw, cl, belt, fxw, rxw, r } = d;
      bx(b, roofR + 0.04, S.roofAt(roofR + 0.04) + 0.01, 0, 0.18, 0.035, cw - 0.2, DARK); // alerón
      // pliegue en Z de las puertas: sombra abajo y filo claro arriba
      both((s) => {
        const xm = (fxw + rxw) / 2, ym = cl + (belt - cl) * 0.42, ln = fxw - rxw - r * 2, a = -0.24;
        sideFlat(b, FLAT.quad, xm, ym, s * (S.hwAt(xm) + 0.007), ln, 0.03, s, shade(paint, 0.7), a);
        sideFlat(b, FLAT.quad, xm, ym + 0.025, s * (S.hwAt(xm) + 0.008), ln, 0.012, s, shade(paint, 1.2), a);
      });
    },
    lights(fb, tb, m, d) {
      const { X, noseTop, tw, belt, H, roofR } = d, fx = X + 0.022, fz = tw / 2 - 0.1, W = '#ffffff';
      both((s) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) endFlat(fb, fx, noseTop - 0.065 - i * 0.05, s * (fz - 0.04 - j * 0.072), 0.055, 0.04, W); });
      const rx = -X - 0.022, top = belt - 0.1, rz = tw / 2 - 0.1;
      both((s) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) endFlat(tb, rx, top - 0.02 - i * 0.05, s * (rz - 0.03 - j * 0.065), 0.05, 0.04, W, -1); });
      bx(tb, roofR + 0.04, H - 0.018, 0, 0.03, 0.02, 0.5, W);
    },
  },
};

function wheels(b, m, d, g, taxi) {
  const { r, fxw, rxw, W } = d;
  const style = taxi ? 'steel' : g.wh;
  const face = style === 'steel' ? '#8d9196' : style === 'aero' ? '#4a4e54' : style === 'pixel' ? '#b9bdc2' : style === 'turbine' ? '#25282c' : m.ev ? '#3d4146' : CHROME;
  const spoked = style === 'multi' || style === 'five' || style === 'twin';
  for (const x of [fxw, rxw]) both((s) => {
    // llanta: banda de rodadura y los dos flancos
    const zt = s * (W / 2 - 0.11);
    b.addGeometry(FLAT.tube12, M(x, r, zt, r * 2, 0.22, r * 2, 0, Math.PI / 2), TIRE);
    sideFlat(b, FLAT.disk12, x, r, zt + s * 0.11, r * 2, r * 2, s, TIRE);
    sideFlat(b, FLAT.disk12, x, r, zt - s * 0.11, r * 2, r * 2, -s, TIRE);
    // aro
    const flare = g.flares ? 0.05 : d.big ? 0.03 : g.clad ? 0.025 : 0.018;
    const zf = s * (Math.max(W / 2 + 0.004, W / 2 - 0.02 + flare + 0.01)), rr = r * 0.72;
    sideFlat(b, FLAT.disk12, x, r, zf, rr * 2, rr * 2, s, spoked ? '#2a2c30' : face);
    if (spoked) {
      const n = style === 'multi' ? 10 : 5, w = style === 'multi' ? 0.035 : style === 'twin' ? 0.03 : 0.07;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        if (style === 'twin') for (const da of [-0.13, 0.13]) sideFlat(b, FLAT.quad, x + Math.cos(a + da) * rr * 0.5, r + Math.sin(a + da) * rr * 0.5, zf + s * 0.008, rr * 0.98, w, s, face, a + da * 0.6);
        else sideFlat(b, FLAT.quad, x + Math.cos(a) * rr * 0.5, r + Math.sin(a) * rr * 0.5, zf + s * 0.008, rr * 0.98, w, s, face, a);
      }
      sideFlat(b, FLAT.ring12, x, r, zf + s * 0.005, rr * 2.02, rr * 2.02, s, face === CHROME ? '#8e9398' : face); // borde del aro
    } else if (style === 'pixel') {
      // tapa clara con cuadritos oscuros en dos anillos (como píxeles)
      for (const [ring, n, q] of [[0.42, 8, 0.07], [0.72, 12, 0.08]]) for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + ring;
        sideFlat(b, FLAT.quad, x + Math.cos(a) * rr * ring, r + Math.sin(a) * rr * ring, zf + s * 0.006, q, q, s, '#2a2d31', a);
      }
    } else if (style === 'turbine') {
      // aspas curvas como de turbina, en gris oscuro con filo claro
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        sideFlat(b, FLAT.quad, x + Math.cos(a) * rr * 0.55, r + Math.sin(a) * rr * 0.55, zf + s * 0.007, rr * 0.85, 0.08, s, '#4c5158', a + 0.55);
        sideFlat(b, FLAT.quad, x + Math.cos(a + 0.12) * rr * 0.6, r + Math.sin(a + 0.12) * rr * 0.6, zf + s * 0.009, rr * 0.7, 0.014, s, '#9ba0a6', a + 0.6);
      }
      sideFlat(b, FLAT.ring12, x, r, zf + s * 0.005, rr * 2.02, rr * 2.02, s, '#6c7178');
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
  if (designOf(m).curva) return lucesEscarabajo();
  if (designOf(m).camion) return lucesCamion(designOf(m).camion);
  const d = dims(m), g = designOf(m);
  const { X, noseTop, tw, faceLo, big, pk, belt, deckY } = d;
  const fb = new Builder(), tb = new Builder();
  const fx = X + 0.02, fz = tw / 2 - 0.1;
  const W = '#ffffff';
  const lampH = g.hl === 'slim' || g.hl === 'split' ? 0.08 : g.hl === 'bar' ? 0.05 : big ? 0.2 : 0.15;
  const lampY = noseTop - lampH / 2 - 0.03;
  const lw = g.hl === 'kia' ? 0.12 : g.hl === 'round' ? 0.22 : big ? 0.44 : 0.36;
  if (g.hero && HERO[g.hero]) { HERO[g.hero].lights(fb, tb, m, d); return { f: fb.build(), b: tb.build() }; }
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
