// Casas a las que se entra: el registro que consultan el piso (suelo.js), el protagonista (player.js), la cámara y la
// lluvia (main.js). Cada casa se anota sola (casaestribor.js) y sabe por dónde se camina adentro; aquí no hay geometría.
// Mientras sus mapas no hayan bajado (c.lista), la casa está cerrada para todos: valen las paredes de world.casaSegs.
export const casas = [];
// dónde anda el protagonista: c = la casa en cuyo lote está (o null), adentro = pasó el cerramiento, techo = tiene algo
// encima, piso = altura a la que está parado, escalera = va por ella, giro = cuánto lo hizo girar la escalera en este cuadro,
// junto = está a pie al lado de una casa hecha a tamaño real (K.junto): la gente baja a su tamaño y la cámara se acerca (main.js)
export const yo = { c: null, adentro: false, techo: false, piso: 0, escalera: false, giro: 0, k: 0, junto: null };

export function casaEn(x, z) {
  for (const c of casas) if (c.lista && c.en(x, z)) return c;
  return null;
}
// para los carros: el piso del garaje y de la rampa (−∞ si ahí no hay casa)
export function pisoCarro(x, z) {
  for (const c of casas) if (c.lista && c.en(x, z)) return c.pisoCarro(x, z);
  return -Infinity;
}
// antes de moverse: la escalera de caracol lleva por su curva; devuelve hacia dónde da el paso
export function rumbo(p, x, z, h, palanca) {
  yo.giro = 0;
  return yo.c && yo.c.lista && yo.escalera ? yo.c.enEscalera(x, z, h, palanca) : (yo.c && (yo.c.sentido = 0), null);
}
// después de moverse: paredes, muebles y puertas de la casa, y en qué piso quedó. (x0, z0): de dónde venía
export function mueve(p, x0, z0, gy) {
  const c = casaEn(p.x, p.z) || casaEn(x0, z0); // también al salir: que un paso largo no cruce el cerramiento
  if (c !== yo.c) { if (yo.c) yo.c.sale(); yo.c = c; if (c) c.entra(p, gy); }
  if (c) { c.mueve(p, x0, z0, yo); if (!c.en(p.x, p.z)) suelta(); }
}
// lo llevaron en un vehículo o a otra parte
export function suelta() { if (yo.c) yo.c.sale(); yo.c = null; yo.adentro = yo.techo = yo.escalera = false; yo.giro = 0; }
