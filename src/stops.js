// Paradas de bus de las avenidas que ya se pusieron en el mapa (las arma streets.js al construir cada
// pedazo de ciudad) para que citylife.js ponga gente esperando en ellas. Clave: posición redondeada.
// Cada parada: x, z, y (altura de la vereda), ux, uz (a lo largo de la calle) y bx, bz (de la calle
// hacia el panel de atrás). La banca está a 0.38 m hacia atrás y su asiento a 0.49 m de alto.
export const BUS_STOPS = new Map();
export function registerStop(x, y, z, ux, uz, bx, bz) {
  const k = Math.round(x) + ',' + Math.round(z);
  if (!BUS_STOPS.has(k)) BUS_STOPS.set(k, { x, y, z, ux, uz, bx, bz, on: false, people: [], next: 0 });
}
