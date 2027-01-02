// La Shineray XY150-15: la moto más vendida del país, así que en el tráfico es la que más se ve (pipeline/shineray-xy150).
// Una 150 de calle con tanque en gota, aros de aleación, respaldo y parrilla cromada, en rojo o en negro. Va derecho, con el
// manubrio alto y hacia atrás. Lo demás (quien la lleva, el detalle según la distancia, cómo gira el manubrio) está en
// motocivil.js. El faro va en la horquilla: alumbra para donde dobla la rueda.
import { CAR_TYPES } from './actors.js';
import { specDeMoto } from './enmoto.js';
import { Builder, PRIM, M } from './geom.js';
import { creaMoto, caja } from './motocivil.js';

export const ID = 'shineray_xy150';
export const COLORES = ['#b3141c', '#151619'];
const L = 1.98, W = 0.8, H = 1.276;
export const DIR = { eje: [-0.4486, 0.8937, 0], piv: [0.315, 0.9315, 0] };
export const PUNO = [0.18, 1.015, 0.325]; // el centro de cada puño
// para sentarse (enmoto.js, subir.js): la cadera, las muñecas, los posapiés y el pie que apoya al detenerse
const MOTO = { seat: { x: -0.2, d: 0, y: 0.827 }, grip: { x: 0.118, y: 1.04, d: 0.31 }, estribo: { x: -0.05, d: 0.22, y: 0.265 }, suelo: { x: -0.08, d: 0.27, cadera: 0.03, y: 0.03, pitch: -0.15 }, dir: DIR, W2: 0.4, tronco: 0.09 };
export const SPEC = specDeMoto({ L, W, H, group: ID, moto: MOTO });

// el dibujo sencillo, mientras baja el modelo
function cuerpo(color) {
  const b = new Builder(), N = '#1b1c1f', C = '#b9bdc0';
  for (const x of [0.697, -0.594]) b.addGeometry(PRIM.cyl12, M(x, 0.296, 0, 0.592, 0.11, 0.592, 0, Math.PI / 2), '#151515');
  caja(b, 0.02, 0.42, 0, 0.42, 0.36, 0.26, '#7d8185'); // el motor
  caja(b, 0.12, 0.8, 0, 0.5, 0.19, 0.27, color, 0.16); // el tanque
  caja(b, -0.3, 0.6, 0, 0.3, 0.16, 0.26, color); // las tapas de los lados
  caja(b, -0.4, 0.755, 0, 0.64, 0.09, 0.27, N); // el asiento
  caja(b, -0.72, 1.0, 0, 0.07, 0.24, 0.22, N); // el respaldo
  caja(b, -0.78, 0.83, 0, 0.34, 0.03, 0.34, C); // la parrilla
  caja(b, -0.8, 0.62, 0, 0.26, 0.04, 0.14, C, 0.7); caja(b, 0.68, 0.62, 0, 0.34, 0.03, 0.13, C); // los guardabarros
  caja(b, -0.42, 0.3, 0.16, 0.66, 0.09, 0.09, C, -0.1); // el escape
  caja(b, 0.2, 1.01, 0, 0.05, 0.05, 0.74, N); // el manubrio
  caja(b, 0.52, 0.885, 0, 0.13, 0.17, 0.17, C); // el faro
  for (const s of [-1, 1]) { caja(b, 0.53, 0.58, s * 0.09, 0.05, 0.66, 0.05, C, 0.465); caja(b, 0.24, 1.16, s * 0.26, 0.03, 0.12, 0.1, C); }
  return b.build();
}
export const MODELO = creaMoto({
  id: ID, L, W, H, colores: COLORES, dir: DIR, rueda: [0.697, 0.296], spec: SPEC, puno: PUNO, cuerpo, faroGira: true, golpe: [0.42, 0.85],
  pilotoX: 0.07, pilotoY: -0.12, luces: { f: [0.6, 0.885, 0, 0.03, 0.14, 0.14], b: [-0.945, 0.735, 0, 0.03, 0.08, 0.11] },
});
export const preparaModelo = MODELO.preparaModelo;
// 149 cc y 115 kg: liviana y de andar tranquilo. Suena con la grabación de un cilindro, en sus propias vueltas (motormuestras.js)
CAR_TYPES[ID] = {
  ...CAR_TYPES.moto_policia, L, W, H, group: ID, moto: MOTO, max: 27, acc: 10.5, grip: 6.5, turn: 2.1, mass: 0.6, circles: [-0.55, 0, 0.55], snd: { motor: 'mono150', p: 1.25, rough: 0.45 },
  paint: COLORES[0], tag: undefined, fijo: true, make: MODELO.arma, onSync: MODELO.alMover, vitrina: MODELO.vitrina,
};
