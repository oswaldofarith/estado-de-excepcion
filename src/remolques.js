// Lo que un vehículo lleva detrás, para los que miran a los demás (tráfico, bocacalles, faros, choques, cámara, agua): los vagones del
// gusanito (vagones.js) o el cuerpo de atrás del bus articulado o del tráiler. Sin three.js.
const NADA = [];
// cada uno { x, z, h }
export function traseros(o) {
  if (o.vagones) return o.vagones;
  if (!o.rear) return NADA;
  return o._solo && o._solo[0] === o.rear ? o._solo : (o._solo = [o.rear]);
}
// hasta dónde llega por detrás de su centro, más o menos; simple: lo que se cuenta para un articulado de siempre
export const alcance = (o, simple) => (o.vagones ? o.t.tren.gancho + o.vagones.length * (o.t.tren.ojo + o.t.tren.atras) : o.rear ? simple : 0);
