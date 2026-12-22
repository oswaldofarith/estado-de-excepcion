// El Malecón 2000 para el armado del mapa (build-chunks.mjs): adentro no van las fachadas de relleno, porque en el
// Malecón solo están sus edificios reales (Cinema Malecón, el MAAC, los patios de comidas, los clubes de yates, el
// Centro Comercial Malecón, la Torre Morisca, el Palacio de Cristal y las naves del Mercado del Río), y los edificios
// de OSM sin altura van bajitos, como los pabellones que son (los clubes de yates incluidos), menos el cine.
//   floor — el piso de la reja al río (src/malecon2000-data.js, de pipeline/malecon2000.mjs), de la Olmedo al MAAC;
//   sur — de la Plaza Olmedo al Palacio de Cristal y el Mercado del Río, hasta la León de Febres Cordero: lo que queda a
//         más de 40 m al este de la Eloy Alfaro (la primera cuadra junto a la avenida es ciudad: la iglesia San José…).
import { FLOOR } from '../src/malecon2000-data.js';

const ring = [];
for (let i = 0; i < FLOOR.length; i += 2) ring.push([FLOOR[i], FLOOR[i + 1]]);
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
const inRing = (x, z, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
export const inMaleconFloor = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && inRing(x, z, ring);

// la Eloy Alfaro (vía de OSM) de la Olmedo a la León de Febres Cordero, en coordenadas del juego
const ELOY = [[45, 979], [20, 1044], [-6, 1105], [-24, 1122], [-30, 1166], [-40, 1183], [-50, 1218], [-60, 1260]];
const eloyX = (z) => {
  for (let i = 0; i < ELOY.length - 1; i++) {
    const [ax, az] = ELOY[i], [bx, bz] = ELOY[i + 1];
    if (z >= az && z <= bz) return ax + ((bx - ax) * (z - az)) / (bz - az);
  }
  return null;
};
// la calle Olmedo hasta la plaza (z del borde sur de la calle) y la León de Febres Cordero, que cierran el tramo sur
const olmedoZ = (x) => 985 + ((x - 55) * (1004 - 985)) / (130 - 55);
const febresZ = (x) => 1217 + ((x + 39) * (1244 - 1217)) / (53 + 39);
export function inMaleconSur(x, z) {
  if (z < 990 || z > 1250 || x > 260) return false;
  const e = eloyX(z);
  if (e == null || x < e + 40) return false;
  return z > olmedoZ(x) && z < febresZ(x);
}
export const inMalecon = (x, z) => inMaleconFloor(x, z) || inMaleconSur(x, z);
// altura de un pabellón del Malecón según su área en planta: un piso, dos, o tres los más grandes
export const maleconLowH = (a) => (a < 300 ? 4.2 : a < 1300 ? 7.4 : 10.6);
// los que conservan su altura: el cine IMAX (en las regiones ya armadas solo queda su nombre) y el MAAC
export const maleconTall = (n) => !!n && /imax|cinema|MAAC/i.test(n);
