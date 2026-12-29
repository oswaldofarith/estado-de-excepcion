// Goyo (antes Kléber) en 3D, según la lámina de Oswaldo: el modelo de Tripo H3.1 aligerado, con el mismo esqueleto, animación y formato de JJ (jj.js,
// pipeline/goyo/). Espera junto a su edificio, en Kennedy Norte: te hace señas, mira la hora y descansa la mano en la cintura, porque se le
// apagó la moto. Lo de los dedos y la muñeca lo ponen poses.js y gestos3d.js. En las partidas guardadas su clave sigue siendo «kleber».
import { personaje, gesto } from './jj.js';

function pose(act, t) {
  if (act === 'brazo') return 'saluda';
  if (act === 'llama') { const c = t % 15; return c < 6.5 ? 'saluda' : c > 7.8 && c < 11.2 ? 'reloj' : null; } // te hace señas, y luego revisa la hora
  if (act === 'espera') { const c = t % 17; return c > 3.5 && c < 7 ? 'reloj' : c > 9.5 && c < 15 ? 'cintura' : null; }
  if (act === 'reloj') return 'reloj';
  return null;
}
// (ancho de barriga: sus brazos ya cuelgan separados de la camiseta en la lámina)
export const { decode: decodeGoyo, carga: cargaGoyo, make: makeGoyo } = personaje({ id: 'goyo', alto: 1, brazos: 0.1, pose, gesto: (act, t) => gesto(act === 'habla' ? 'habla' : null, t) });
