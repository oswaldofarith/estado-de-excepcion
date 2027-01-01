// La casa esquinera de Sauces 9, con sus interiores: el modelo que mandó Oswaldo, aligerado
// con pipeline/casa-sauces9. Se entra por la puertecita de la Peatonal 3A o por el portón gris de la otra peatonal; por
// la puerta roja se pasa a la sala, y arriba se llega por la escalera de adentro o por la del patio. Las puertas se abren
// solas al acercarse, o con E desde unos pasos antes (entradas.js pone la marca y el aviso). Lo común con las demás casas a las que se entra está en casamodelo.js; el solar y la peatonal, en casar7.js.
import { heightAt } from './terrain.js';
import { CasaModelo } from './casamodelo.js';
export { decodeParte, decodeMapas } from './casamodelo.js';

// el modelo: x hacia la UPC, z hacia la peatonal del portón, en metros. En el marco del solar (casar7.js): t = 7,4 + x, s = 3,6 − z
export const T0 = 7.4, S0 = 3.6;
// el cero del modelo es el piso de la sala, y la peatonal está 15 cm más abajo: con esto queda a ras de su cemento (a 9 cm del terreno)
export const ALZA = 0.24;
export const CERCO = [[-8.6, -4.26], [7.8, -4.26], [7.8, 4.8], [-8.6, 4.8]];

// por dónde se entra de la calle. (x, z): el medio de la puerta; n: hacia la calle; ancho y fondo: desde dónde avisa
export const ENTRADAS = [
  { puertas: ['garajeA', 'garajeB'], x: -4.8, z: 4.72, n: [0, 1], ancho: 1.9, fondo: 4.4, aviso: 'El portón se abre solo: camina hacia él', tecla: 'abrir el portón' },
  { puertas: ['reja'], x: -8.39, z: -1.43, n: [-1, 0], ancho: 1.5, fondo: 3.2, aviso: 'La puerta se abre sola: camina hacia ella', tecla: 'abrir la puerta' },
];

export class CasaSauces extends CasaModelo {
  // P(s, t): del marco del solar al mundo; e2: hacia dónde va t
  constructor(north, P, e2) {
    const o = P(S0, T0);
    super(north, { f: 'casa_sauces9', o, u: [-e2[0], -e2[1]], y: heightAt(...o) + ALZA, cerco: CERCO, caja: [-9.5, 7.84, -4.4, 6.1], cuerpo: [-8.6, 7.8, -4.3, 4.8], sube: 1.45, baja: 1.15, alta: 2, losa: [2.35, 2.9],
      junto: 6.5, entradas: ENTRADAS });
  }
  // la de adentro y la del patio
  enEscala(a, b, h) { return h > 0.1 && h < 2.6 && ((a > -2.3 && a < 0.1 && b > -4.1 && b < -1.4) || (a > -1.6 && a < 3.3 && b > 2.5 && b < 4.1)); }
  porEscala(a, b) { return a > -4.5 && a < 2.5 && b < 1.2; }
  adentro(a, b) { return a > -8.38 && a < 7.75 && b > -4.25 && b < 4.7; }
}
