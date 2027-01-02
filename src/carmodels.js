// Los carros que más circulan en Guayaquil (listado de Oswaldo), modelados con cajas por silueta:
// cada modelo tiene sus medidas, su trompa, su cabina, su manejo y su sonido. Sin logos ni emblemas.
// Los eléctricos casi no suenan, aceleran de inmediato y son rápidos; las camionetas diésel suenan
// más graves y ásperas. Colores: blanco, negro, gris y plateado suman cerca de dos tercios.
import * as THREE from 'three';
import { CAR_TYPES } from './actors.js';
import { matCar } from './carpaint.js';
import { headMat, tailMat } from './fx.js';
import { ponHaz } from './haz.js';
import { buildCarBody, buildCarLights, buildCarga, LIVERY } from './carbody.js';
import { loadIndex, detailFor, detailedBody, detailedShared, attachWheels, detachWheels, attachSueltas, detachSueltas, detailedDoors, attachDoors, detachDoors, doorGeos, detailedCarsOn, detId, baseDe, dibujoTaxi, cargasFor, ponCarga } from './car3d.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { adminPrefs } from './adminprefs.js';
import { COLORES } from './colores.js';
import { sectorOf } from './sectores.js';

// silueta: h hatchback, s sedán, f sedán de techo caído, u SUV, x SUV grande y cuadrada, p camioneta doble cabina (con «cs», de una sola cabina)
// L, W, H en metros; w peso (qué tan seguido se ve en la calle); e eléctrico; y híbrido; d diésel; v8
// tx: también sale de taxi amarillo; raro: casi no se ve (sin el piso de los demás); van: furgoneta
const LIST = [
  // ---- 100 % eléctricos ----
  ['BYD Seal', 'f', 4.80, 1.88, 1.46, 1.2, { e: 1, max: 48, acc: 15 }],
  ['BYD Sealion', 'u', 4.83, 1.93, 1.62, 1.1, { e: 1, max: 46, acc: 14, coupe: 1 }],
  ['BYD Tang', 'x', 4.97, 1.95, 1.75, 0.7, { e: 1, max: 45, acc: 13, mass: 1.5 }],
  ['BYD Yuan Plus', 'u', 4.46, 1.88, 1.62, 1.4, { e: 1, max: 42, acc: 12 }],
  ['BYD Yuan Pro', 'u', 4.31, 1.83, 1.67, 1.1, { e: 1, max: 38, acc: 11, lejos: 1 }], // su modelo, hecho de la lámina de Oswaldo (pipeline/byd-yuan-pro)
  ['Deepal S05', 'u', 4.62, 1.90, 1.60, 0.5, { e: 1, max: 42, acc: 12, coupe: 1 }],
  ['Dongfeng Nammi', 'h', 4.02, 1.81, 1.57, 0.6, { e: 1, max: 36, acc: 10.5 }],
  ['Dongfeng Vigo', 'u', 4.03, 1.81, 1.57, 0.5, { e: 1, max: 36, acc: 10.5 }],
  ['GAC Aion UT', 'h', 4.27, 1.85, 1.58, 0.5, { e: 1, max: 38, acc: 11 }],
  ['GAC Aion V', 'u', 4.61, 1.88, 1.69, 0.5, { e: 1, max: 42, acc: 12, box: 1 }],
  ['Geely EX2', 'h', 4.14, 1.80, 1.57, 0.5, { e: 1, max: 37, acc: 10.5 }],
  ['Geely EX5', 'u', 4.62, 1.90, 1.67, 0.6, { e: 1, max: 42, acc: 12 }],
  ['Great Wall Ora 5', 'u', 4.47, 1.83, 1.65, 0.4, { e: 1, max: 40, acc: 11.5 }],
  ['Hyundai Ioniq 5', 'h', 4.64, 1.89, 1.61, 0.8, { e: 1, max: 45, acc: 13.5, box: 1 }],
  ['Kia EV2', 'u', 4.06, 1.80, 1.58, 0.4, { e: 1, max: 38, acc: 11, box: 1 }],
  ['Kia EV5', 'u', 4.62, 1.88, 1.72, 0.5, { e: 1, max: 42, acc: 12, box: 1 }],
  ['Omoda E5', 'u', 4.42, 1.83, 1.59, 0.5, { e: 1, max: 41, acc: 12 }],
  // ---- combustión e híbridos ----
  ['Chery Arrizo 5', 's', 4.57, 1.82, 1.48, 2.2, { tx: 1 }],
  ['Chery Tiggo 2', 'u', 4.20, 1.76, 1.57, 3.0, { lejos: 1, id: 'm_chery_tiggo_2_pro' }], // su modelo, hecho de su lámina (pipeline/chery-tiggo-2); conserva la clave que ya tenía, para las partidas y lo escogido en el panel
  ['Chery Tiggo 4 Pro', 'u', 4.32, 1.83, 1.66, 2.2, {}],
  ['Chevrolet Aveo', 's', 4.31, 1.71, 1.505, 4.0, { tx: 1, lejos: 1 }], // su modelo y el de su taxi, hechos de sus láminas (pipeline/chevrolet-aveo)
  ['Chevrolet D-Max', 'p', 5.35, 1.89, 1.79, 4.5, { d: 1, lejos: 1 }], // su modelo, el de Segura EP sin emblemas ni luces (pipeline/civiles)
  ['Chevrolet Groove', 'u', 4.32, 1.74, 1.62, 3.0, {}],
  ['Chevrolet Spark', 'h', 3.64, 1.60, 1.49, 3.2, { tiny: 1, lejos: 1 }], // su modelo, hecho de la lámina de Oswaldo (pipeline/chevrolet-spark)
  ['Dongfeng Mage', 'u', 4.56, 1.86, 1.60, 0.8, { coupe: 1 }],
  ['Ford F-150', 'p', 5.89, 2.03, 1.98, 1.6, { v8: 1, max: 38, acc: 15, mass: 1.75, lejos: 1 }], // su modelo, hecho de su lámina (pipeline/ford-f150)
  // El Ford Mustang GT de 2024, hecho con la lámina de Oswaldo (pipeline/ford-mustang-gt): bajo, ancho, con el V8 de 5 litros adelante y el
  // empuje atrás. Caro: se ve poco, y casi siempre en Samborondón y la vía a la Costa. Su manejo sale de src/fichas.js; a fondo en la curva se va de cola.
  ['Ford Mustang GT', 'f', 4.81, 1.92, 1.40, 0.7, { v8: 1, raro: 1, lejos: 1, max: 53, acc: 19, mass: 1.2, zonas: { samborondon: 2.6, costa: 1.5, daule: 0.9, centro: 0.7, duran: 0.35, sur: 0.35, oeste: 0.25 },
    man: { agarre: 1.12, giro: 1.05, volante: 1.22, inercia: 1, freno: 1.15, rolido: 0.55, resorte: 1.55, comprime: 1.6, rebota: 2.4, barra: 1.2, subida: 0.17, traccion: 0, delante: 1.03, atras: 1.04, peso: 0.06, cg: 0.36, r: 0.343, bajo: 0.24 },
    snd: { p: 0.92, rough: 0.16, cruce: 1, vol: 1.15, brillo: 1.2, aire: 1.5, marchas: 6, petardeo: 0.35 }, note: 'deportivo de tracción trasera, V8 de 5 litros' }],
  // El Chevrolet Impala de 1964 de dos puertas, hecho con la lámina de Oswaldo (pipeline/chevrolet-impala-64): largo, ancho y blando, con
  // V8 de 327 pulgadas y caja automática de dos marchas. Empuja con calma y se mece; de tambores, frena largo. Su manejo sale de src/fichas.js.
  ['Chevrolet Impala 64', 's', 5.33, 2.02, 1.41, 0.7, { v8: 1, raro: 1, lejos: 1, max: 43, acc: 11.5, mass: 1.18, zonas: { centro: 1.4, sur: 1.5, samborondon: 1.4, costa: 1.5, duran: 0.9, daule: 0.8, oeste: 0.6 },
    man: { agarre: 0.84, giro: 0.96, volante: 0.72, inercia: 1.12, freno: 0.8, rolido: 1.9, resorte: 0.62, comprime: 0.85, rebota: 1.2, barra: 0.6, subida: 0.17, traccion: 0, delante: 0.97, atras: 1.02, peso: 0.06, cg: 0.4, r: 0.332, bajo: 0.28 },
    snd: { motor: 'v8v', p: 0.74, rough: 0.14, cruce: 1, vol: 1.08, brillo: 0.78, aire: 0.9, marchas: 2 }, note: 'clásico de 1964, V8 y caja de dos marchas' }],
  // La Datsun 1200 de balde largo, hecha de las tres láminas de Oswaldo (pipeline/datsun-1200): la misma camioneta restaurada y vacía, de
  // chatarrero (con refrigeradora, televisor de tubo, lavadora, tanques y zinc) y de coco helado (cocos verdes y dos sacos de desperdicios).
  // Las dos de trabajo van siempre con la pintura gastada de su lámina, y cargadas: corren menos, frenan más largo y se ladean más.
  ['Datsun 1200', 'p', 4.14, 1.5, 1.395, 0.9, { cs: 1, raro: 1, lejos: 1, max: 31, acc: 9, mass: 0.55, note: 'de los 70, restaurada y con el balde vacío', zonas: { centro: 1.1, sur: 1.3, samborondon: 0.7, costa: 1.4, duran: 1.2, daule: 1.3, oeste: 0.9 },
    man: { agarre: 0.84, giro: 1.14, volante: 1.08, inercia: 0.95, freno: 0.82, rolido: 1.8, resorte: 0.72, rebota: 1.1, subida: 0.19, traccion: 0, delante: 1.02, atras: 0.97, peso: 0.1, cg: 0.34, r: 0.2755, bajo: 0.28 },
    snd: { motor: 'c4v', p: 1.1, rough: 0.14, vol: 0.92, brillo: 1.1, marchas: 4 } }],
  ['Datsun 1200 chatarrera', 'p', 4.18, 1.5, 1.6, 0.9, { cs: 1, raro: 1, lejos: 1, fijo: 1, max: 24.5, acc: 6, mass: 0.76, note: 'vieja y oxidada, con chatarra en el balde', cols: ['#b48a3a'], zonas: { sur: 1.9, oeste: 2, duran: 1.8, daule: 1.4, centro: 0.9, costa: 0.8, samborondon: 0.2 },
    man: { agarre: 0.72, giro: 1.06, volante: 0.86, inercia: 1, freno: 0.68, rolido: 2.5, resorte: 0.56, rebota: 0.7, subida: 0.18, traccion: 0, delante: 0.96, atras: 1, peso: -0.06, cg: 0.42, r: 0.2755, bajo: 0.28 },
    snd: { motor: 'c4v', p: 0.98, rough: 0.55, vol: 1.15, brillo: 0.9, aire: 0.8, petardeo: 0.45, marchas: 4 } }],
  ['Datsun 1200 coco helado', 'p', 4.14, 1.5, 1.44, 0.9, { id: 'm_datsun_1200_cocos', cs: 1, raro: 1, lejos: 1, fijo: 1, max: 26, acc: 6.5, mass: 0.84, note: 'la que vende coco helado, cargada de cocos verdes', cols: ['#70a6be'], zonas: { costa: 2.4, sur: 1.5, duran: 1.5, centro: 1.3, daule: 1.2, oeste: 1.1, samborondon: 0.8 },
    man: { agarre: 0.76, giro: 1.08, volante: 0.9, inercia: 1, freno: 0.74, rolido: 2.2, resorte: 0.6, rebota: 0.85, subida: 0.18, traccion: 0, delante: 0.97, atras: 1.02, peso: -0.08, cg: 0.4, r: 0.2755, bajo: 0.28 },
    snd: { motor: 'c4v', p: 1.04, rough: 0.32, vol: 1.02, brillo: 1, aire: 0.9, petardeo: 0.12, marchas: 4 } }],
  // dos camiones de trompa, hechos de sus láminas (pipeline/f600-chiva). La chiva va siempre con su pintura: no se repinta (sinPintar)
  ['Ford F-600 1977', 'p', 6.9, 2.5, 2.55, 0.8, { id: 'm_ford_f_600', d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 24, acc: 4.7, mass: 2.9, note: 'camión viejo de trompa, con el cajón de madera vacío',
    circles: [-2.3, 0, 2.3], cols: ['#c4302a'], cabina: { piso: 0.8, x: 0.76, y: 1.32, d: 0.42 },
    man: { agarre: 0.72, giro: 0.95, volante: 0.72, inercia: 1.15, freno: 0.78, resorte: 0.6, barra: 0.35, peso: 0.05, cg: 0.82, r: 0.516, bajo: 0.42 },
    snd: { motor: 'v8v', p: 0.6, rough: 0.85, vol: 1.15, aire: 0.7, marchas: 5 } }],
  ['Chiva fiestera', 'p', 7.83, 2.62, 3.33, 0.5, { id: 'm_chiva_fiestera', d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 20.5, acc: 4, mass: 3.8, sinPintar: 1, note: 'chiva de fiesta, con pista de baile y tubos en vez de asientos',
    circles: [-2.75, -0.9, 0.9, 2.75], cols: ['#a683bb'], cabina: { piso: 0.68, x: 1.6, y: 1.18, d: 0.42 },
    man: { agarre: 0.68, giro: 0.95, volante: 0.62, inercia: 1.2, freno: 0.72, resorte: 0.5, barra: 0.2, peso: 0.05, cg: 0.9, r: 0.473, bajo: 0.4 },
    snd: { motor: 'v8v', p: 0.56, rough: 0.9, vol: 1.1, aire: 0.6, marchas: 5 } }],
  // tres Chevrolet Kodiak de los 80, hechas de las láminas de Oswaldo (pipeline/kodiak). zonas: en qué sectores se ve más o menos cada una
  ['Chevrolet Kodiak 4x4', 'p', 5.67, 2.44, 2.47, 0.5, { d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 29, acc: 7.5, mass: 2.6, note: 'camioneta de los 80 restaurada, con tracción en las cuatro ruedas y balde',
    circles: [-1.85, 0, 1.85], cols: ['#2664ca'], cabina: { piso: 0.98, x: 0.72, y: 1.45, d: 0.42 }, zonas: { samborondon: 1.6, costa: 1.6, daule: 1.3, centro: 0.6 },
    man: { agarre: 0.82, giro: 0.95, volante: 0.8, inercia: 1.05, freno: 0.85, resorte: 0.62, barra: 0.5, rolido: 1.2, rebota: 0.85, subida: 0.22, traccion: 1, peso: 0.05, cg: 0.8, r: 0.5, bajo: 0.46 },
    snd: { motor: 'v8d', p: 0.62, rough: 0.72, vol: 1.2, aire: 0.9, marchas: 5, barro: 1 } }],
  ['Chevrolet Kodiak volqueta', 'p', 5.58, 2.44, 2.68, 0.8, { d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 23, acc: 4.6, mass: 3.4, note: 'volqueta vieja de los 80, despintada y con la tolva gastada',
    circles: [-1.85, 0, 1.85], cols: ['#4a74ac'], cabina: { piso: 0.98, x: 0.72, y: 1.45, d: 0.42 }, zonas: { oeste: 2, costa: 2.2, duran: 1.8, daule: 1.5, centro: 0.3, samborondon: 0.7 },
    man: { agarre: 0.72, giro: 0.95, volante: 0.7, inercia: 1.15, freno: 0.75, resorte: 0.6, barra: 0.4, peso: 0.05, cg: 0.85, r: 0.5, bajo: 0.44 },
    snd: { motor: 'v8d', p: 0.56, rough: 1, vol: 1.25, aire: 0.75, petardeo: 0.15, marchas: 5 } }],
  ['Chevrolet Kodiak tanquero', 'p', 5.69, 2.44, 2.56, 0.7, { d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 22, acc: 4.2, mass: 3.4, note: 'tanquero de agua de los 80, viejo y medio oxidado',
    circles: [-1.85, 0, 1.85], cols: ['#cec8b6'], cabina: { piso: 0.98, x: 0.72, y: 1.45, d: 0.42 }, zonas: { oeste: 2.4, duran: 2, costa: 1.6, daule: 1.5, sur: 1.2, centro: 0.3, samborondon: 0.4 },
    man: { agarre: 0.7, giro: 0.95, volante: 0.66, inercia: 1.2, freno: 0.72, resorte: 0.52, barra: 0.28, peso: 0.05, cg: 0.9, r: 0.5, bajo: 0.44 },
    snd: { motor: 'v8d', p: 0.54, rough: 1.05, vol: 1.2, aire: 0.7, petardeo: 0.25, marchas: 5 } }],
  // tres Hino Dutro de reparto, hechas de las láminas de Oswaldo (pipeline/hino-dutro): la misma cabina, blanca, con tres cajas
  ['Hino Dutro furgón', 'p', 5.72, 2.14, 2.87, 1.1, { d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 27, acc: 7.2, mass: 2.2, note: 'de cajón metálico cerrado, para repartir mercadería',
    circles: [-1.85, 0, 1.85], cols: ['#eceff2'], cabina: { piso: 0.88, x: 1.62, y: 1.30, d: 0.42 }, zonas: { centro: 1.5, sur: 1.3, duran: 1.2, samborondon: 0.9 },
    man: { agarre: 0.84, giro: 1.02, volante: 0.84, inercia: 1.06, freno: 0.86, resorte: 0.72, barra: 0.5, peso: 0.05, cg: 0.82, r: 0.384, bajo: 0.36 },
    snd: { motor: 'dl', p: 0.66, rough: 0.8, vol: 1.15, aire: 0.6, marchas: 6 } }],
  ['Hino Dutro gas', 'p', 5.72, 2.14, 2.87, 0.9, { d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 24, acc: 5.4, mass: 2.9, note: 'con jaula de rejas, cargado de cilindros de gas',
    circles: [-1.85, 0, 1.85], cols: ['#eceff2'], cabina: { piso: 0.88, x: 1.62, y: 1.30, d: 0.42 }, zonas: { sur: 1.7, oeste: 1.7, duran: 1.5, daule: 1.3, centro: 0.9, samborondon: 0.6 },
    man: { agarre: 0.75, giro: 0.98, volante: 0.74, inercia: 1.15, freno: 0.76, resorte: 0.8, barra: 0.6, peso: 0.05, cg: 0.86, r: 0.384, bajo: 0.36 },
    snd: { motor: 'dl', p: 0.6, rough: 0.9, vol: 1.2, aire: 0.65, marchas: 6 } }],
  ['Hino Dutro cerdos', 'p', 5.72, 2.14, 2.87, 0.6, { d: 1, raro: 1, lejos: 1, fijo: 1, big: 1, cargo: 1, max: 25, acc: 6, mass: 2.6, note: 'con jaula de dos pisos, llena de chanchos',
    circles: [-1.85, 0, 1.85], cols: ['#eceff2'], cabina: { piso: 0.88, x: 1.62, y: 1.30, d: 0.42 }, zonas: { oeste: 1.8, costa: 2, daule: 2, duran: 1.8, sur: 0.8, centro: 0.4, samborondon: 0.4 },
    man: { agarre: 0.76, giro: 0.98, volante: 0.76, inercia: 1.12, freno: 0.79, resorte: 0.5, barra: 0.25, peso: 0.05, cg: 0.88, r: 0.384, bajo: 0.36 },
    snd: { motor: 'dl', p: 0.63, rough: 0.9, vol: 1.15, aire: 0.6, marchas: 6 } }],
  ['Great Wall Poer', 'p', 5.41, 1.93, 1.87, 1.8, { d: 1 }],
  ['Haval H6', 'u', 4.65, 1.89, 1.73, 1.4, { y: 1 }],
  ['Hyundai Ioniq Hybrid', 'f', 4.47, 1.82, 1.45, 1.0, { y: 1, max: 38, acc: 13, lejos: 1 }], // su modelo, hecho de su lámina (pipeline/hyundai-ioniq); el Ioniq 5 es otro carro
  ['Hyundai Sonata', 's', 4.86, 1.87, 1.48, 1.0, { max: 39, acc: 15, y: 1 }],
  ['Hyundai Tucson', 'u', 4.63, 1.87, 1.67, 2.0, {}],
  ['Kia Rio', 's', 4.38, 1.73, 1.46, 2.6, { tx: 1 }],
  ['Kia Seltos', 'u', 4.37, 1.80, 1.62, 1.8, {}],
  ['Kia Soluto', 's', 4.30, 1.70, 1.46, 3.0, { tx: 1 }],
  ['Kia Sportage', 'u', 4.66, 1.87, 1.66, 2.4, {}],
  ['Mazda 3', 'f', 4.66, 1.80, 1.44, 1.4, { max: 37, acc: 14.5 }],
  ['Mazda CX-5', 'u', 4.57, 1.84, 1.68, 1.4, {}],
  ['Nissan Kicks', 'u', 4.30, 1.76, 1.59, 1.6, {}],
  ['Nissan X-Trail', 'u', 4.68, 1.84, 1.72, 1.0, {}],
  ['Renault Duster', 'u', 4.34, 1.80, 1.69, 1.6, { box: 1, lejos: 1 }], // su modelo, hecho de su lámina (pipeline/renault-duster)
  ['Renault Logan', 's', 4.35, 1.73, 1.52, 1.8, { tx: 1, lejos: 1 }], // su modelo y el de su taxi, hechos de su lámina (pipeline/renault-logan)
  ['Suzuki Fronx', 'u', 4.00, 1.77, 1.55, 1.2, { coupe: 1 }],
  ['Suzuki Swift', 'h', 3.86, 1.73, 1.50, 1.8, {}],
  ['Toyota Corolla Cross', 'u', 4.46, 1.82, 1.62, 1.8, { y: 1 }],
  ['Toyota Fortuner', 'x', 4.80, 1.86, 1.84, 1.2, { d: 1, max: 34, acc: 12.5, mass: 1.5 }],
  // La Toyota Hilux de una sola cabina, hecha con la lámina de Oswaldo (pipeline/toyota-hilux). Sale vacía o cargada de cajas, de
  // víveres o de plátanos verdes: es el mismo carro con otra carga en el balde («cargas», más abajo).
  ['Toyota Hilux', 'p', 5.325, 1.80, 1.69, 3.0, { d: 1, cs: 1, lejos: 1, cargas: ['cajas', 'viveres', 'platanos'], note: 'de una cabina: vacía o con cajas, víveres o plátanos' }],
  ['Toyota Raize', 'u', 4.03, 1.71, 1.62, 1.8, { snd: { motor: 'tri' } }],
  ['Toyota Yaris', 's', 4.42, 1.73, 1.49, 1.8, {}],
  ['Dongfeng Z9', 'p', 5.45, 2.0, 1.84, 3.0, { d: 1, lejos: 1 }], // el de la Policía, de civil (pipeline/civiles)
  // La Kia Pregio, la furgoneta de las busetas y los expresos, hecha con la lámina de Oswaldo (pipeline/kia-pregio). Casi siempre
  // blanca; la amarilla de los expresos escolares es otro tipo (expreso.js).
  ['Kia Pregio', 'x', 4.82, 1.83, 2.09, 2.2, { d: 1, van: 1, lejos: 1, max: 31, acc: 10.5, mass: 1.6 }],
  // La SWM G01, hecha con la lámina de Oswaldo (pipeline/swm-g01).
  ['SWM G01', 'u', 4.61, 1.86, 1.74, 2.0, { lejos: 1 }],
  // ---- el pichirilo ----
  // El VW Escarabajo de los sesenta, hecho con la lámina de Oswaldo (pipeline/vw-escarabajo). Motor atrás, enfriado por aire, y baúl adelante:
  // lento, blando, con el peso y el empuje en la cola y su propio ruido. Con el cg más alto se vuelca a volantazos (smoke-escarabajo.mjs).
  ['VW Escarabajo', 'h', 4.07, 1.54, 1.50, 2.0, { lejos: 1, max: 28, acc: 4.6, mass: 0.62, motorAtras: 1, snd: { motor: 'box', p: 0.86, rough: 0.12, boxer: 1, marchas: 4 },
    man: { peso: -0.2, cg: 0.32, traccion: 0, delante: 1.02, atras: 0.92, agarre: 0.78, freno: 0.75, estab: 0.4, resorte: 0.65, comprime: 0.4, rebota: 0.45, barra: 0.75, r: 0.32 },
    note: 'el «pichirilo»: motor atrás y baúl adelante' }],
  // El Chevrolet Vitara de tres puertas, hecho con las dos láminas de Oswaldo (pipeline/chevrolet-vitara). El de calle es corto y
  // alto: cierra mucho la curva y se ladea. El 4x4 extremo va levantado, con llantas de lodo de 37 pulgadas: lento de volante,
  // blando de suspensión, agarra menos en el asfalto y frena más largo, pero pasa por encima de todo. Los dos con prueba en
  // pipeline/prueba-rapier.mjs (que no se vuelquen solos) y pipeline/golpes-manejo.mjs (ni contra una baranda: con bajo más alto
  // que el centro de masa se montan en ella): si se cambia algo de man, se cambia también en la primera.
  ['Chevrolet Vitara', 'u', 3.62, 1.63, 1.665, 2.0, { box: 1, lejos: 1, max: 31, acc: 11, mass: 0.72, snd: { motor: 'c4v', p: 1.12, rough: 0.12, brillo: 1.1 },
    man: { agarre: 0.75, giro: 1.12, volante: 1.1, inercia: 0.8, freno: 0.9, rolido: 2.2, resorte: 0.75, rebota: 0.8, subida: 0.2, traccion: 0.5, peso: 0.06, cg: 0.35, r: 0.337, bajo: 0.32 } }],
  ['Chevrolet Vitara 4x4', 'u', 3.90, 1.82, 2.06, 0.5, { box: 1, raro: 1, lejos: 1, max: 26, acc: 12.5, mass: 1.02, snd: { motor: 'c4v', p: 0.8, rough: 0.5, vol: 1.25, aire: 1.3, petardeo: 0.35, barro: 1 }, note: 'versión extrema, con llantas de 37 pulgadas',
    man: { agarre: 0.6, giro: 0.94, volante: 0.72, inercia: 1.05, freno: 0.62, rolido: 4, resorte: 0.38, comprime: 0.75, rebota: 0.75, subida: 0.34, traccion: 1, peso: -0.04, cg: 0.48, r: 0.47, bajo: 0.4 } }],
  // El Lada Niva 1600 (VAZ-2121) de los ochenta, hecho con la lámina de Oswaldo (pipeline/lada-niva). Tracción permanente en las cuatro
  // y reductora: corre y frena poco y se ladea, pero trepa las lomas que un carro común no puede. Su manejo sale de src/fichas.js.
  ['Lada Niva', 'u', 3.72, 1.68, 1.64, 1.2, { box: 1, lejos: 1, max: 30, acc: 7, mass: 0.79, snd: { motor: 'c4v', p: 0.94, rough: 0.28, brillo: 1.35, marchas: 4 },
    man: { agarre: 0.72, giro: 1.0, volante: 0.92, inercia: 0.86, freno: 0.8, rolido: 2.4, resorte: 0.66, rebota: 0.75, subida: 0.28, traccion: 1, peso: 0.08, cg: 0.36, r: 0.343, bajo: 0.33 }, note: '4x4 permanente con reductora' }],
  // El Toyota Land Cruiser FJ40 de los setenta, hecho con la lámina de Oswaldo (pipeline/land-cruiser-fj40). Pesado, alto y de ballestas: en
  // la calle va lento y se ladea, pero tiene fuerza desde abajo, 4x4 con reductora, y trepa más que ningún otro. Su manejo sale de src/fichas.js.
  // zonas: se ve más donde hay lomas, fincas y caminos de tierra. El techo, el marco de los faros y los aros son hueso en todos los colores.
  ['Toyota Land Cruiser FJ40', 'u', 4.01, 1.69, 1.94, 1.2, { box: 1, raro: 1, lejos: 1, max: 29, acc: 7.5, mass: 1.17, snd: { motor: 'i6', p: 0.72, rough: 0.34, vol: 1.12, brillo: 0.92, marchas: 4 },
    zonas: { costa: 2.2, daule: 1.8, oeste: 1.6, duran: 1.4, samborondon: 1.1, centro: 0.5, sur: 0.7 },
    man: { agarre: 0.68, giro: 0.98, volante: 0.82, inercia: 1.0, freno: 0.74, rolido: 2.6, resorte: 0.8, rebota: 2.4, subida: 0.2, traccion: 1, peso: 0.06, cg: 0.42, r: 0.3785, bajo: 0.37 }, note: 'clásico de los 70, 4x4 con reductora' }],
  // El Jeep CJ-5 V8 de 1977, hecho con la lámina de Oswaldo (pipeline/jeep-cj5). Sin techo ni puertas: quien maneja va a la vista. Corto, liviano y
  // con un V8 grande: sale disparado, trepa de todo y salta; pide respeto en las curvas. Su manejo sale de src/fichas.js.
  // abierto: las medidas del puesto de manejo, tomadas de su modelo (subir.js, planAlto). Siempre con su modelo (fijo): el de cajas es cerrado.
  ['Jeep CJ-5 V8', 'u', 3.682, 1.694, 1.805, 0.8, { box: 1, v8: 1, raro: 1, lejos: 1, fijo: 1, max: 36, acc: 12, mass: 0.84, snd: { motor: 'v8v', p: 0.8, rough: 0.22, cruce: 1, vol: 1.16, brillo: 0.95, aire: 1.1, marchas: 3, barro: 1 },
    zonas: { costa: 2.4, samborondon: 1.5, daule: 1.6, oeste: 1.2, duran: 1.1, centro: 0.5, sur: 0.6 },
    man: { agarre: 0.72, giro: 1.12, volante: 0.95, inercia: 0.82, freno: 0.78, rolido: 2.2, resorte: 0.8, rebota: 1.6, subida: 0.28, traccion: 1, peso: 0.08, cg: 0.38, r: 0.4, bajo: 0.37 },
    abierto: { seat: { x: -0.42, d: 0.39, y: 1.095 }, floor: 0.7, talla: 0.87, tronco: -0.1, paso: { x: -0.06 }, pies: { L: { x: 0.2, d: 0.12 }, R: { x: 0.22, d: 0.12 } }, marco: { x: 0.16, y: 1.42, d: 0.7 },
      volante: { c: [-0.049, 1.3, -0.39], eje: [0.799, -0.601, 0], r: 0.178 }, toma: { alto: 0.35, atras: 0.075, fuera: 0.02, baja: 0.03, palma: 0.02 } }, note: 'descapotado de 1977, V8 y 4x4 con reductora' }],
  // La Chevrolet Blazer K5 Silverado de 1987, V8 5.7, hecha con la lámina de Oswaldo (pipeline/chevrolet-blazer-k5): levantada, con llantas de
  // barro. Empuja mucho desde abajo y trepa, pero es alta, pesada y de ejes rígidos: se ladea y frena largo. Su manejo sale de src/fichas.js.
  // El color de fábrica va en la banda del medio; arriba y abajo es negra, con la línea roja, en todas.
  ['Chevrolet Blazer K5', 'u', 4.69, 2.01, 2.06, 1.2, { v8: 1, box: 1, raro: 1, lejos: 1, max: 38, acc: 10.5, mass: 1.34, snd: { motor: 'v8v', p: 0.7, rough: 0.2, cruce: 1, vol: 1.14, brillo: 0.84, aire: 1, petardeo: 0.12, marchas: 4, barro: 1 },
    zonas: { costa: 2, samborondon: 1.6, daule: 1.5, duran: 1.2, oeste: 1.1, centro: 0.6, sur: 0.8 },
    man: { agarre: 0.7, giro: 0.95, volante: 0.8, inercia: 1.12, freno: 0.78, rolido: 2.5, resorte: 0.8, rebota: 2.4, subida: 0.2, traccion: 1, peso: 0.06, cg: 0.5, r: 0.4425, bajo: 0.42 }, note: 'clásica de 1987, V8 5.7 y 4x4, levantada' }],
  // La Ford F-350 Crew Cab de balde largo de 1994, con el 7.3 turbodiésel, hecha con la lámina de Oswaldo (pipeline/ford-f350): larguísima,
  // pesada y levantada. Empuja desde abajo como un camión chico, pero dobla abierto y frena largo. Su manejo sale de src/fichas.js.
  // El color de fábrica va en la banda del medio; lo blanco de arriba y de abajo es igual en todas.
  ['Ford F-350', 'p', 6.52, 2.03, 2.08, 0.9, { d: 1, raro: 1, lejos: 1, max: 32, acc: 8, mass: 2.1, snd: { motor: 'psd', p: 0.66, rough: 0.6, vol: 1.2, aire: 1, marchas: 4, barro: 1 },
    zonas: { costa: 1.8, daule: 1.8, duran: 1.5, oeste: 1.3, samborondon: 1, sur: 0.8, centro: 0.4 },
    man: { agarre: 0.68, giro: 0.92, volante: 0.72, inercia: 1.2, freno: 0.72, rolido: 2.2, resorte: 0.75, rebota: 2.2, subida: 0.2, traccion: 1, peso: 0.06, cg: 0.55, r: 0.4445, bajo: 0.42 }, note: 'doble cabina y balde largo de 1994, 7.3 turbodiésel y 4x4, levantada' }],
  // La Chevrolet C10 Silverado de 1979, V8 350, hecha con la lámina de Oswaldo (pipeline/chevrolet-c10): cabina simple, balde corto vacío, bajada
  // y con llantas anchas de cinco brazos. El V8 va adelante y empuja atrás, donde casi no pesa: bien pegada, pero a fondo en la curva se va de cola.
  // Su manejo sale de src/fichas.js. El color de fábrica va arriba y abajo; la banda plateada es igual en todas.
  ['Chevrolet C10 Silverado', 'p', 4.86, 2.02, 1.69, 0.9, { cs: 1, v8: 1, raro: 1, lejos: 1, max: 40, acc: 11, mass: 1.12, note: 'clásica de 1979, V8 350, bajada y de tracción trasera', zonas: { costa: 1.6, samborondon: 1.4, daule: 1.4, duran: 1.3, sur: 1.2, oeste: 1, centro: 0.9 },
    man: { agarre: 0.94, giro: 0.98, volante: 0.94, inercia: 1.08, freno: 0.86, rolido: 1.05, resorte: 1.05, comprime: 1.1, rebota: 1.6, barra: 0.9, subida: 0.17, traccion: 0, delante: 1.02, atras: 0.95, peso: 0.07, cg: 0.38, r: 0.3655, bajo: 0.22 },
    snd: { motor: 'v8v', p: 0.72, rough: 0.18, cruce: 1, vol: 1.12, brillo: 0.9, aire: 1, petardeo: 0.16, marchas: 3 } }],
  // ---- clásicos ecuatorianos ----
  // La Aymesa Andino de 1972, hecha con la lámina de Oswaldo (pipeline/aymesa-andino): de una sola cabina, corta y alta.
  // Es muy rara de ver en la calle (Oswaldo): más o menos uno de cada doscientos carros.
  // Siempre sale con el gris carbón de la lámina (no se encontró su carta de colores), a menos que en el panel se le escojan otros.
  ['Aymesa Andino', 'p', 4.10, 1.84, 1.92, 0.25, { raro: 1, lejos: 1, max: 28, acc: 10.5, mass: 1.15, snd: { motor: 'c4v' }, note: 'clásica ecuatoriana de 1972, de una cabina' }],
  // El Aymesa Cóndor de 1980, hecho con la lámina de Oswaldo (pipeline/aymesa-condor): cupé de dos puertas, liviano, de tracción trasera y
  // cuatro cambios, que corrió mucho rally en Ecuador. Poca potencia y poco peso: no es rápido, pero dobla con gusto y se va de cola si se
  // le exige. Su motor chico trabaja más arriba de vueltas que los otros de carburador. Su manejo sale de src/fichas.js.
  ['Aymesa Cóndor', 's', 4.127, 1.58, 1.34, 0.7, { raro: 1, lejos: 1, max: 32, acc: 9.5, mass: 0.63, note: 'cupé ecuatoriano de 1980, liviano y de tracción trasera',
    zonas: { sur: 1.4, centro: 1.3, oeste: 1.2, duran: 1.2, daule: 1, costa: 1.1, samborondon: 0.8 },
    man: { agarre: 0.86, giro: 1.12, volante: 1.1, inercia: 0.92, freno: 0.84, rolido: 1.5, resorte: 0.84, rebota: 1.1, subida: 0.17, traccion: 0, delante: 1.02, atras: 0.96, peso: 0.06, cg: 0.32, r: 0.287, bajo: 0.28 },
    snd: { motor: 'c4r', p: 1.14, rough: 0.16, vol: 1, brillo: 1.15, marchas: 4 } }],
  // El Suzuki Forsa 1 de los ochenta, con la lámina de Oswaldo (pipeline/suzuki-forsa): diminuto, liviano y ágil, de poca punta,
  // y se inclina en las curvas. El tuneado es bajo, duro y pegado al piso, corre mucho más y el escape truena; se ve bastante menos.
  ['Suzuki Forsa 1', 'h', 3.585, 1.545, 1.35, 2.0, { tiny: 1, lejos: 1, max: 28, acc: 10.5, mass: 0.52, note: 'clásico de 1983 a 1988, liviano y ágil',
    man: { agarre: 0.75, giro: 1.25, volante: 1.3, inercia: 0.7, rolido: 3, resorte: 0.55, traccion: 1.4, peso: 0.1, cg: 0.3, r: 0.28 },
    snd: { motor: 'tri', p: 1.45, rough: 0.3, vol: 0.85, aire: 0.6, marchas: 5 } }],
  ['Suzuki Forsa 1 tuneado', 'h', 3.585, 1.6, 1.30, 0.5, { tiny: 1, raro: 1, lejos: 1, max: 41, acc: 17, mass: 0.55, note: 'el Forsa 1 bajo, con alerón y escape grande',
    man: { agarre: 1.1, giro: 1.12, volante: 1.35, inercia: 0.7, freno: 1.15, rolido: 0.4, resorte: 1.8, comprime: 2, rebota: 2, subida: 0.09, traccion: 1.3, peso: 0.1, cg: 0.22, r: 0.288, bajo: 0.22 },
    snd: { motor: 'tri', p: 1.12, rough: 0.55, vol: 1.35, brillo: 1.25, aire: 1.8, marchas: 5, petardeo: 1 } }],
  // ---- diseño propio del juego ----
  // Ceibo Chongón: una camioneta grande de tres filas, de marca inventada.
  // No copia a ningún carro real. Su modelo detallado (pipeline/ceibo-chongon.mjs) abre las cuatro puertas, el capó
  // y la compuerta.
  ['Ceibo Chongón', 'x', 5.30, 2.02, 1.94, 0.8, { v8: 1, max: 37, acc: 13.5, mass: 1.7, note: 'diseño propio de tres filas: abre puertas, capó y compuerta' }],
];

// Los colores con que puede salir un modelo: los que se le escogieron en el panel de administración, los de la fábrica (colores.js)
// o los de su lámina (cols: la F-600, la chiva, las Kodiak, las Hino Dutro y las dos Datsun de trabajo). Cada uno con su peso: cuántas veces sale.
const GRIS = [['', '#b9bec3']];
function paleta(id) {
  const t = CAR_TYPES[id], suyos = !(t && t.sinPintar) && adminPrefs.colors(id);
  if (suyos) return suyos.map((c) => ['', c]);
  return COLORES[id] || (t && t.model && t.model.o.cols && t.model.o.cols.map((c) => ['', c])) || GRIS;
}
export const carColors = (id) => paleta(id).map((c) => c[1]);
// un color para un carro de la calle
export function pickPaint(rnd, id) {
  const P = paleta(id);
  let r = rnd() * P.reduce((s, c) => s + (c[2] || 1), 0);
  for (const c of P) if ((r -= c[2] || 1) < 0) return c[1];
  return P[0][1];
}
export const TAXI = '#f6c90e';
// el carro propio del personaje: un Deepal S05 (más abajo) en su plateado de fábrica, claro y frío
export const MERCURY_SILVER = COLORES.m_deepal_s05[0][1];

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
for (const [name, sil, L, W, H, w, o] of LIST) {
  const id = o.id || 'm_' + name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_');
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
    grip: b.grip * (o.man?.agarre ?? 1), turn: b.turn * (L < 4 ? 1.06 : L > 5.2 ? 0.92 : 1) * (o.man?.giro ?? 1),
    mass: o.mass || b.mass * (o.e ? 1.1 : 1),
    ev: m.ev, model: m,
    snd: sound(m),
    make: makeModelMesh,
    ...(o.motorAtras ? { motorAtras: true } : {}), // el humo y el fuego salen por la cola (damage.js)
    ...(o.abierto ? { abierto: o.abierto } : {}), // sin techo ni puertas: dónde va sentado quien maneja, a la vista (abierto.js)
    ...(o.man ? { man: o.man } : {}), // manejo propio (specDe en rapierfisica.js dice qué lleva)
    ...(o.lejos ? { lejos: true } : {}), // de lejos también lleva el dibujo de su modelo, en su versión liviana
    ...(o.fijo ? { fijo: true } : {}), // de cerca siempre con su modelo, aunque «Carros reales de cerca» esté apagada
    ...(o.big ? { big: true, cargo: !!o.cargo, circles: o.circles, cabina: o.cabina } : {}), // camión: bocina grave, no se mete en callejones y dónde queda sentado el chofer (subir.js)
    ...(o.sinPintar ? { sinPintar: true } : {}), // siempre con su propia pintura
  };
  if (o.tx) {
    // el mismo carro pintado de taxi amarillo, con letrero en el techo; si tiene su dibujo de taxi (VARIANTES en car3d.js), con ese
    const detail = dibujoTaxi(id);
    CAR_TYPES[id + '_tx'] = { ...CAR_TYPES[id], ...(detail && { model: { ...m, detail } }), taxi: true };
  }
  // el mismo carro cargado: un tipo por carga (m_toyota_hilux_cajas…)
  for (const c of o.cargas || []) CAR_TYPES[id + '_' + c] = { ...CAR_TYPES[id], carga: c };
  MODELS.push(m);
}
// ---- vehículos de la policía, los militares y la seguridad municipal (police.js) ----
// Tienen la velocidad y el manejo de un carro de su clase, no más: la Sportage 2015 y el Cerato 2015
// (los más comunes de la policía), la Kia Tasman y la Dongfeng Z9 (menos), la Great Wall Poer blanca de
// las patrullas militares y la Chevrolet LUV D-Max negra de Segura EP, la seguridad municipal. No salen en el tráfico.
// detail: su modelo 3D (car3d.js), que se ve siempre aunque la opción «Carros reales de cerca» esté apagada; con «lejos», también
// de lejos lleva su versión liviana con el mismo dibujo, y la de cajas queda solo mientras se baja.
const SPECIAL = [
  // tipo, nombre, silueta, L, W, H, opciones, pintura (livery), etiqueta al subirse
  ['pol_sportage', 'Kia Sportage 2015', 'u', 4.44, 1.86, 1.65, { max: 33, acc: 12.5 }, 'policia', 'patrullero'],
  ['pol_cerato', 'Kia Cerato 2015', 's', 4.56, 1.78, 1.45, { max: 35, acc: 13 }, 'policia', 'patrullero'],
  ['pol_tasman', 'Kia Tasman', 'p', 5.41, 1.93, 1.88, { d: 1, acc: 12.5 }, 'policia', 'patrullero'],
  ['pol_z9', 'Dongfeng Z9', 'p', 5.45, 2.0, 1.84, { d: 1, detail: 'm_policia_z9' }, 'policia', 'patrullero'],
  ['mil_poer', 'Great Wall Poer', 'p', 5.41, 1.93, 1.87, { d: 1 }, 'militar', 'patrulla militar'],
  ['muni_dmax', 'Chevrolet LUV D-Max', 'p', 5.35, 1.89, 1.79, { d: 1, mass: 1.5, detail: 'm_segura_ep' }, 'muni', 'Segura EP'],
];
for (const [id, name, sil, L, W, H, o, livery, tag] of SPECIAL) {
  const b = BASE[sil];
  const m = { id: 'm_' + id, name, sil, L, W, H, w: 0, o, ev: false, hybrid: false, diesel: !!o.d, v8: false };
  if (o.detail) m.detail = o.detail;
  CAR_TYPES[id] = {
    L, W, H,
    max: o.max || b.max, acc: o.acc || b.acc,
    grip: b.grip, turn: b.turn * (L > 5.2 ? 0.92 : 1), mass: o.mass || b.mass,
    ev: false, model: m, snd: sound(m), make: makeModelMesh,
    livery, paint: LIVERY[livery], tag, ...(o.detail ? { fijo: true, lejos: true } : {}),
  };
}

// el taxi del inicio del juego y otros que se piden por nombre de tipo
CAR_TYPES.taxi = { ...CAR_TYPES.m_kia_soluto, taxi: true };
// El carro del personaje principal, estacionado a su lado al empezar: un Deepal S05. Tiene su propio tipo, aparte
// del Deepal de la calle, para que su nombre y su color se escojan solos en el panel; los dos usan el mismo modelo
// detallado (detail; lo arma pipeline/carros-tripo). El suyo se ve siempre de cerca (fijo), aunque la opción «Carros
// reales de cerca» esté apagada. Reemplazó al Ceibo Estero (adminprefs.js pasa lo que se le había cambiado). Corre y pesa como el carro que tenía antes el personaje, para que el manejo no cambie.
{
  const o = { e: 1, max: 42, acc: 12 }, b = BASE.u;
  const m = { id: 'm_deepal_propio', detail: 'm_deepal_s05', name: 'Deepal S05', sil: 'u', L: 4.62, W: 1.90, H: 1.60, w: 0, o, ev: true, hybrid: false, diesel: false, v8: false };
  CAR_TYPES.m_deepal_propio = {
    L: m.L, W: m.W, H: m.H, max: o.max, acc: o.acc, grip: b.grip, turn: b.turn, mass: b.mass * 1.1,
    ev: true, model: m, snd: sound(m), make: makeModelMesh,
  };
}
export const OWN_MODEL = CAR_TYPES.m_deepal_propio.model;
CAR_TYPES.propio = { ...CAR_TYPES.m_deepal_propio, paint: MERCURY_SILVER, own: true, fijo: true };
// el nombre y el color del carro del personaje, con lo cambiado en el panel de administración (adminprefs.js)
export const OWN_ID = OWN_MODEL.id;
// short: «Deepal», como lo nombran los avisos («Tu Deepal está al lado»); con un nombre puesto en el panel, ese nombre
export const ownName = (short = false) => adminPrefs.text('nombre:' + OWN_ID) || (short ? 'Deepal' : OWN_MODEL.name);
export const ownPaint = () => adminPrefs.pick(OWN_ID) || MERCURY_SILVER;
// la paleta de donde se escoge su color en el panel (sin cambiar: los de fábrica del S05)
export const ownColors = () => carColors(OWN_ID);
// las camionetas blancas de las empresas (las de CNEL en La Garzota): parked.js, type 'blanca'
for (const [i, id] of ['m_toyota_hilux', 'm_chevrolet_d_max', 'm_great_wall_poer'].entries()) {
  if (CAR_TYPES[id]) CAR_TYPES['blanca_p' + i] = { ...CAR_TYPES[id], paint: '#f4f4f1', group: 'blanca' };
}

// sonido del motor: qué motor lleva (`motor`, uno de los de motormuestras.js, que son grabaciones) y, para el que se sintetiza
// mientras ese llega y para los carros que pasan, tono y aspereza. Un modelo puede traer lo suyo en su fila, `snd: { … }`, y lo que no ponga
// queda como el de su clase: p tono (1; más alto, más agudo) y rough aspereza (0 a 1); y, todos con 1 = igual, vol volumen,
// brillo cuánto se oyen los agudos (el escape abierto) y aire la toma de aire; marchas cuántos cambios tiene (6), y petardeo
// (0 a 1) si el escape truena al soltar el acelerador; boxer: 1, el de cuatro cilindros planos enfriado por aire;
// cruce: 1, el V8 de cigüeñal cruzado (el Mustang, el Impala, el Jeep, la Blazer y la C10), que gorgotea.
// barro: 1, llantas de lodo, que rugen y zumban al rodar. Lo toca audio.js.
function sound(m) {
  if (m.ev) return { ev: 1, p: m.L > 4.6 ? 0.85 : 1 };
  let p = 1, rough = 0;
  if (m.sil === 'h') p = m.o.tiny ? 1.3 : 1.18;
  else if (m.sil === 'u') p = m.L > 4.55 ? 0.92 : 1.05;
  else if (m.sil === 'x') p = 0.8;
  else if (m.sil === 'p') p = 0.74;
  if (m.diesel) rough = 0.8;
  if (m.v8) { p = 0.62; rough = 0.35; }
  return { p, rough, hybrid: m.hybrid ? 1 : 0, v8: m.v8 ? 1 : 0, motor: m.v8 ? 'v8' : m.diesel ? 'dl' : 'c4', ...m.o.snd };
}

// un carro de la calle al azar, según lo que más se ve; taxi = qué parte son taxis amarillos
// Por ahora el tráfico y los parqueos salen solo de los modelos que tienen versión detallada (car3d.js), en
// colores al azar, mientras la opción «Carros reales de cerca» esté prendida. Con ella apagada, todos los de siempre.
export const DETAILED = ['m_deepal_s05', 'm_great_wall_ora_5', 'm_chevrolet_aveo', 'm_chevrolet_spark', 'm_hyundai_tucson',
  'm_toyota_hilux', 'm_chery_tiggo_2_pro', 'm_renault_logan', 'm_renault_duster', 'm_suzuki_swift',
  'm_ceibo_chongon', 'm_haval_h6', 'm_hyundai_sonata', 'm_chevrolet_d_max', 'm_dongfeng_z9', 'm_aymesa_andino', 'm_aymesa_condor', 'm_ford_f_150', 'm_ford_mustang_gt', 'm_chevrolet_impala_64', 'm_datsun_1200', 'm_datsun_1200_chatarrera', 'm_datsun_1200_cocos', 'm_ford_f_600', 'm_chiva_fiestera', 'm_chevrolet_kodiak_4x4', 'm_chevrolet_kodiak_volqueta', 'm_chevrolet_kodiak_tanquero', 'm_hino_dutro_furgon', 'm_hino_dutro_gas', 'm_hino_dutro_cerdos', 'm_kia_pregio', 'm_hyundai_ioniq_hybrid', 'm_swm_g01', 'm_byd_yuan_pro',
  'm_suzuki_forsa_1', 'm_suzuki_forsa_1_tuneado', 'm_vw_escarabajo', 'm_chevrolet_vitara', 'm_chevrolet_vitara_4x4', 'm_lada_niva', 'm_toyota_land_cruiser_fj40', 'm_jeep_cj_5_v8', 'm_chevrolet_blazer_k5', 'm_ford_f_350', 'm_chevrolet_c10_silverado'];
let detModels = null;
// los modelos apagados en el panel de administración (admin.js) no salen en la calle ni en los parqueos;
// si se apagaran todos los de una lista, se usa la otra (o todos), para que la calle nunca quede sin carros
const carOn = (m) => !adminPrefs.isOff('car:' + m.id);
let onCache = null;
adminPrefs.onChange((k) => { if (k.startsWith('car:')) onCache = null; });
function enabledLists() {
  if (onCache) return onCache;
  if (!detModels) detModels = MODELS.filter((m) => DETAILED.includes(m.id));
  const all = MODELS.filter(carOn), det = detModels.filter(carOn);
  return (onCache = { all: all.length ? all : MODELS, det });
}
// un modelo con su peso, entre los de la lista; f(m) multiplica el peso (frecuencia del sector) y, si deja todo
// en cero, se sortea como siempre (la calle nunca se queda sin carros)
function pickWeighted(list, w, f, rnd) {
  let sum = 0;
  for (const m of list) sum += w(m) * f(m);
  if (!(sum > 0)) { f = () => 1; sum = list.reduce((a, m) => a + w(m), 0); }
  let r = rnd() * sum;
  for (const m of list) if ((r -= w(m) * f(m)) < 0) return m;
  return list[list.length - 1];
}
// x, z: dónde va a salir el carro, para la frecuencia de cada modelo en ese sector (panel de administración)
export function randomModelType(taxi = 0.25, rnd = Math.random, x = null, z = null) {
  const E = enabledLists();
  const sec = x == null || z == null ? null : sectorOf(x, z);
  // lo que se escogió en el panel y, encima, lo propio del modelo (zonas: las Kodiak de trabajo se ven más donde hay obra y donde el agua llega en tanquero)
  const f = sec ? (m) => adminPrefs.freq(m.id, sec) * (m.o.zonas?.[sec] ?? 1) : () => 1;
  const det = detailedCarsOn() && E.det.length;
  const list = det ? E.det : E.all;
  // pesos parejos con un piso entre los detallados, para que también se vean los menos vendidos; los raros (o.raro) se quedan con el suyo
  const w = det ? (m) => (m.o.raro ? m.w : Math.max(m.w, 2)) : (m) => m.w;
  const tx = list.filter((m) => m.o.tx && f(m) > 0);
  if (tx.length && rnd() < taxi) return pickWeighted(tx, det ? () => 1 : w, f, rnd).id + '_tx';
  return conCarga(pickWeighted(list, w, f, rnd), rnd);
}
// los que llevan carga: dos de cada cinco van vacíos y los demás, repartidos entre sus cargas
const VACIAS = 0.4;
function conCarga(m, rnd) {
  const c = m.o.cargas;
  if (!c) return m.id;
  const q = rnd();
  return q < VACIAS ? m.id : m.id + '_' + c[Math.min(c.length - 1, Math.floor(((q - VACIAS) / (1 - VACIAS)) * c.length))];
}
export const CARGAS = { cajas: 'con cajas', viveres: 'con víveres', platanos: 'con plátanos verdes' };

// ---------- geometría (carbody.js) ----------

// Las geometrías se comparten por modelo y color. Cuando ningún carro usa una y ya hay muchas
// guardadas, se libera, para que un paseo largo no llene la memoria del celular.
const bodies = new Map(), lights = new Map(), shadows = new Map();
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
function makeModelMesh(type, rnd = Math.random) {
  const t = CAR_TYPES[type], m = t.model;
  const color = t.taxi ? TAXI : t.paint || pickPaint(rnd, m.id);
  const key = m.id + (t.taxi ? '_tx' : color) + (t.livery || '');
  let e = bodies.get(key);
  if (!e) bodies.set(key, (e = { g: buildCarBody(m, color, t.taxi, t.livery), n: 0 }));
  e.n++;
  const mesh = new THREE.Mesh(e.g, matCar);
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
  if (!lg) lights.set(m.id, (lg = buildCarLights(m)));
  mesh.add(new THREE.Mesh(lg.f, headMat), new THREE.Mesh(lg.b, tailMat));
  if (t.carga) ponCarga(mesh, cargaSimple(m, t.carga), matCar);
  mesh.userData.lampGeo = lg; // las luces del carro de siempre (car3d.js las cambia de cerca)
  ponHaz(g, m.L, { largo: 22, hw: 6.5, frenos: true });
  return g;
}
// la carga hecha de cajas simples, una por modelo y carga (de lejos y mientras baja la de verdad)
const simples = new Map();
function cargaSimple(m, c) {
  const k = m.id + c;
  let g = simples.get(k);
  if (!g) simples.set(k, (g = buildCarga(m, c)));
  return g;
}
// llamar cuando un carro sale de la escena para siempre
export function releaseCarMesh(v) {
  if (v.t && v.t.suelta) v.t.suelta(v); // el fuelle del articulado (bus3d.js)
  const body = v.mesh && v.mesh.userData.body;
  const key = body && body.userData.key;
  if (!key) return;
  body.userData.key = null;
  const e = bodies.get(key);
  if (!e) return;
  e.n--;
  if (e.n <= 0 && bodies.size > 48 && (body.geometry === e.g || body.geometry === e.gf || body.geometry === e.gd || body.geometry === e.gl)) {
    bodies.delete(key);
    e.g.dispose();
    if (e.gf) e.gf.dispose();
    if (e.gd) e.gd.dispose();
    if (e.gl) e.gl.dispose();
    for (const g of doorGeos(e.gdd)) g.dispose();
  }
}
// pintar un carro de otro color (gasolinera): cambia su carrocería por la compartida de ese color.
// Solo carros de modelo sin pintura especial; si está abollado, primero hay que arreglarlo.
export function repaintCar(v, color) {
  const t = v.t, m = t && t.model, body = v.mesh && v.mesh.userData.body;
  if (!m || !body || t.taxi || t.livery || t.sinPintar || body.userData.dentGeo) return false;
  const key = m.id + color;
  if (body.userData.key === key) { v.paint = color; return true; }
  let e = bodies.get(key);
  if (!e) bodies.set(key, (e = { g: buildCarBody(m, color, false, undefined), n: 0 }));
  e.n++; // antes de soltar la vieja, para que no se libere la nueva por error
  releaseCarMesh(v);
  body.geometry = e.g;
  body.userData.key = key;
  v.paint = color;
  if (body.userData.level === 0) { body.userData.level = 1; setLevel(v, body, e, 0); }
  return true;
}
// Nivel de detalle: de cerca (a menos de ~32 m) el modelo 3D detallado del carro real, si hay uno (car3d.js);
// a media distancia el carro de siempre; a más de ~70 m su versión liviana (el mismo contorno, sin parrilla,
// manillas ni rayos de los aros). Se revisa unas veces por segundo desde traffic.js. Un carro abollado se
// queda con su geometría (la abolladura es una copia de la que tenía al chocar).
const FAR_IN = 75, FAR_OUT = 65, NEAR_IN = 32, NEAR_OUT = 38;
let nearMax = 12; // carros detallados a la vez (el del jugador siempre entra)
export function setDetailBudget(n) { nearMax = n; }
const _near = [];
export function updateCarLods(vehicles, px, pz) {
  const idx = loadIndex(), on = detailedCarsOn(); // con la opción apagada, solo el del personaje y la Tahoe
  _near.length = 0;
  for (const v of vehicles) {
    const t = v.t, body = v.mesh && v.mesh.userData.body;
    if (t && t.lod) { t.lod(v, px, pz); continue; } // el articulado de la Metrovía lleva los suyos (bus3d.js)
    if (!t || !t.model || !body || body.userData.dentGeo) continue; // abollado: se queda como está
    const e = bodies.get(body.userData.key);
    if (!e) continue;
    const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
    const lv = body.userData.level || 1;
    let want = v.driver !== 'player' && (lv === 2 ? d > FAR_OUT : d > FAR_IN) ? 2 : 1;
    if (want === 1 && idx && (on || t.fijo) && idx.has(baseDe(detId(t.model))) && (v.driver === 'player' || d < (lv === 0 ? NEAR_OUT : NEAR_IN))) {
      _near.push(v); v._lodD = v.driver === 'player' ? -1 : d; v._lodE = e;
      continue;
    }
    setLevel(v, body, e, want);
  }
  // los más cercanos primero, hasta el máximo; los demás se quedan con el de siempre
  _near.sort((a, b) => a._lodD - b._lodD);
  _near.forEach((v, i) => {
    const body = v.mesh.userData.body;
    if (i >= nearMax || !setLevel(v, body, v._lodE, 0)) setLevel(v, body, v._lodE, 1);
  });
}
// 0 de cerca (detallado), 1 el de siempre, 2 liviano. Devuelve false si el detallado todavía no llegó.
function setLevel(v, body, e, lv) {
  const t = v.t;
  if (lv === 0) {
    const dd = detailFor(detId(t.model), t.fijo);
    if (!dd) return false;
    if (t.carga) carga(body, t, 'g');
    if (body.userData.level === 0 && body.geometry === e.gd) return true;
    if (!e.gd) e.gd = detailedBody(dd, colorOfKey(body.userData.key, t), t.taxi);
    body.geometry = e.gd;
    if (e.gdd === undefined) e.gdd = detailedDoors(dd, colorOfKey(body.userData.key, t));
    const s = detailedShared(dd);
    bodyMat(body, s.mat);
    lamps(body, s.f, s.b);
    attachWheels(body, s, colorOfKey(body.userData.key, t));
    attachDoors(body, e.gdd);
    attachSueltas(body, s);
    body.userData.level = 0;
    return true;
  }
  // con versión liviana propia (la de Segura EP): el mismo dibujo, con las ruedas en la malla
  if (t.lejos) {
    const dd = detailFor(detId(t.model), t.fijo);
    if (dd && dd.parts.far) {
      if (!e.gl) e.gl = detailedBody({ ...dd, parts: { body: dd.parts.far } }, colorOfKey(body.userData.key, t));
      if (body.geometry !== e.gl) {
        const s = detailedShared(dd);
        body.geometry = e.gl;
        bodyMat(body, s.mat); lamps(body, s.f, s.b);
        detachWheels(body); detachDoors(body); detachSueltas(body);
      }
      if (t.carga) carga(body, t, 'f');
      body.userData.level = lv;
      return true;
    }
  }
  if (t.carga) carga(body, t);
  const g = lv === 2 ? (e.gf || (e.gf = buildCarBody(t.model, colorOfKey(body.userData.key, t), t.taxi, t.livery, true))) : e.g;
  if (body.geometry !== g) body.geometry = g;
  if (body.userData.level === 0) {
    const lg = body.userData.lampGeo;
    if (lg) lamps(body, lg.f, lg.b);
    bodyMat(body, matCar);
    detachWheels(body);
    detachDoors(body);
    detachSueltas(body);
  }
  body.userData.level = lv;
  return true;
}
// la carga que le toca: la de cerca ('g'), la liviana ('f') o, sin eso y mientras baja, la simple
function carga(body, t, que) {
  const c = que && cargasFor(detId(t.model)), p = c && c[t.carga];
  if (p) ponCarga(body, p[que], c.mat);
  else ponCarga(body, cargaSimple(t.model, t.carga), matCar);
}
// el material de la carrocería: el de siempre o el de los modelos con textura (a un carro quemado se le deja para cuando
// lo arreglen: damage.js)
export function bodyMat(body, mat) { if (body.userData.liveMat) body.userData.liveMat = mat; else body.material = mat; }
// cambia la geometría de las luces (y la que damage.js toma como la compartida)
export function lamps(body, f, b) {
  for (const c of body.children) {
    if (!c.isMesh) continue;
    const g = c.material === headMat ? f : c.material === tailMat ? b : null;
    if (!g) continue;
    c.geometry = g;
    c.userData.shared = g;
  }
}
// ---------- carros parqueados (parked.js) ----------
// Unas pocas combinaciones fijas de modelo y color para los carros de los parqueos: lejos se dibujan todos juntos
// (una malla por combinación) y cerca cada uno es un vehículo de verdad con la misma carrocería.
let parkPool = null;
export function parkedTypes(n) {
  if (parkPool && parkPool.length === n) return parkPool;
  let s = 20261220;
  const r = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  const used = new Set();
  parkPool = [];
  for (let tries = 0; parkPool.length < n && tries < 500; tries++) {
    const id = randomModelType(0, r), col = pickPaint(r, id);
    if (used.has(id + col) || CAR_TYPES[id].model.L > 5.5) continue; // la F-150 no cabe en un puesto de 5 m
    if (CAR_TYPES[id].model.o.raro && tries < 400) continue; // una rara se repetiría en todos los parqueos
    used.add(id + col);
    const tp = 'park_' + parkPool.length;
    CAR_TYPES[tp] = { ...CAR_TYPES[id], paint: col };
    parkPool.push(tp);
  }
  return parkPool;
}
// la carrocería liviana (la de lejos) de una de esas combinaciones; queda guardada para siempre
export function parkedBodyGeo(type) {
  const t = CAR_TYPES[type], m = t.model, key = m.id + t.paint + (t.livery || '');
  let e = bodies.get(key);
  if (!e) bodies.set(key, (e = { g: buildCarBody(m, t.paint, false, t.livery), n: 0 }));
  if (!e.pinned) { e.pinned = true; e.n++; }
  if (!e.gf) e.gf = buildCarBody(m, t.paint, false, t.livery, true);
  if (!t.carga) return e.gf;
  // cargada: la carrocería y su carga en una sola malla
  let g = cargadas.get(key + t.carga);
  if (!g) cargadas.set(key + t.carga, (g = mergeGeometries([e.gf, cargaSimple(m, t.carga)])));
  return g;
}
const cargadas = new Map();
function colorOfKey(key, t) { return t.taxi ? TAXI : key.slice(t.model.id.length, t.model.id.length + 7); }
export function carModelStats() { return { geos: bodies.size, models: MODELS.length }; }

// lo que se le dice al jugador al subirse
export function modelLabel(v) {
  const m = v.t && v.t.model;
  if (!m) return null;
  const kind = m.ev ? 'Eléctrico: casi no suena y acelera de inmediato' : m.hybrid ? 'Híbrido: en lo lento va en silencio'
    : m.v8 ? 'Motor V8' : m.o.aire ? 'El pichirilo: motor atrás y baúl adelante' : m.o.van ? 'Furgoneta diésel' : m.diesel ? 'Diésel' : { h: 'Hatchback', s: 'Sedán', f: 'Sedán', u: 'SUV', x: 'SUV grande', p: 'Camioneta' }[m.sil];
  // el nombre que se le puso en el panel de administración, si se cambió
  const name = adminPrefs.text('nombre:' + m.id) || m.name;
  return { name: name + (v.t.carga ? ' · ' + CARGAS[v.t.carga] : '') + (v.t.taxi ? ' · taxi' : v.t.own ? ' · tu carro' : v.t.tag ? ' · ' + v.t.tag : ''), kind };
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
