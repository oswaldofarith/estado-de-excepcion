// La señora Chelita, dueña de Víveres Chelita en Sauces 9, según la lámina de Oswaldo: modelo de Tripo H3.1 (Higgsfield) aligerado y con el
// mismo esqueleto de JJ (pipeline/chelita/). Antes se llamaba señora Aracely: por dentro su clave sigue siendo «aracely» (story.js), así
// las partidas y el panel de Admin guardados siguen sirviendo.
import { personaje, gesto } from './jj.js';

// te llama agitando la mano; entre una vez y otra mira la hora (ya viene el toque de queda) o descansa la mano en la cintura
function pose(act, t) {
  if (act === 'brazo') return 'saluda';
  if (act === 'llama') { const c = t % 16; return c < 7 ? 'saluda' : c > 8.2 && c < 12 ? 'reloj' : null; }
  if (act === 'espera') { const c = t % 18; return c > 5 && c < 10 ? 'cintura' : c > 12.5 && c < 16 ? 'reloj' : null; }
  if (act === 'reloj') return 'reloj';
  return null;
}

export const { decode: decodeChelita, carga: cargaChelita, make: makeChelita } = personaje({
  id: 'chelita', alto: 0.9, brazos: 0.09, pose, gesto: (act, t) => gesto(act === 'habla' ? 'habla' : null, t),
});
