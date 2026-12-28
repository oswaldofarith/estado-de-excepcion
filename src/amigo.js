// El Amigo de Pelado Sambo en 3D, según la hoja de personaje de Oswaldo: el modelo de Tripo H3.1 (Higgsfield) aligerado y
// con el esqueleto de 14 huesos (pipeline/amigo/). Es el mismo sistema de Pelado (pelado.js): el cuerpo de una persona de la
// multitud, con las posturas y los golpes de siempre. Aquí solo va lo propio de él: su archivo y la forma de sus manos y pies.
import { cargaCafiva, matCafiva } from './cafivababy.js';
import { prepara } from './pelado.js';

export const AMIGO = {
  quien: 'amigo',
  abre: 0.11, // sus pies miran 13° hacia afuera; se cierran a la mitad
  mano: { nud: [0.833, 0.343], fal: [0.785, 0.333], giros: [1.3, 1.5], desde: 0.24, pulgar: { x: 0.04, lado: 0.3025, alto: 0.7955, giro: -1.05, eje: [0.075, 0.872], pega: -0.01 }, centro: [0.045, 0.85, 0.33] },
};

// pide el modelo la primera vez; devuelve los datos cuando ya están (null mientras tanto)
export function cargaAmigo() {
  const d = cargaCafiva('amigo-pelado', matCafiva);
  if (d && !d.cuerpo) prepara(d, AMIGO);
  return d;
}
