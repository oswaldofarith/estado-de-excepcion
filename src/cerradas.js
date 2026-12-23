// Urbanizaciones cerradas de Samborondón: las etapas con muro y garita de data/places.json (mocoli: de La Puntilla a
// la vía a Salitre; celeste: las 16 etapas de Ciudad Celeste). Adentro las casas no llevan rejas en puertas y ventanas
// (facades.js y streetlevel.js) y no hay tiendas de barrio (barrio.js). Las de Daule (aurora, lajoya, villaclub) no.
// Sin three.js: lo usan el juego y pipeline/smoke-cerradas.mjs.
import { pip, bounds } from './soterrado.js';

const CELL = 250;
export const LISTAS = ['mocoli', 'celeste'];

export function makeCerradas(places) {
  const grid = new Map();
  let n = 0;
  for (const k of LISTAS) {
    const v = places && places[k];
    if (!v || !Array.isArray(v.etapas)) continue;
    for (const e of v.etapas) {
      if (!e || !Array.isArray(e.p) || e.p.length < 6) continue;
      const o = { p: e.p, b: bounds(e.p), key: e.key };
      n++;
      for (let cx = Math.floor(o.b[0] / CELL); cx <= Math.floor(o.b[2] / CELL); cx++)
        for (let cz = Math.floor(o.b[1] / CELL); cz <= Math.floor(o.b[3] / CELL); cz++) {
          const key = cx * 100000 + cz;
          let l = grid.get(key);
          if (!l) grid.set(key, (l = []));
          l.push(o);
        }
    }
  }
  // la etapa que contiene el punto, o null
  const at = (x, z) => {
    const l = grid.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
    if (l) for (const o of l) {
      const b = o.b;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (pip(o.p, x, z)) return o.key;
    }
    return null;
  };
  return { at, test: (x, z) => at(x, z) !== null, count: n };
}

// una sola instancia para todo el juego (main.js la arma al cargar places.json)
let CUR = null;
export function setCerradas(places) { CUR = places ? makeCerradas(places) : null; return CUR; }
export const enCerrada = (x, z) => (CUR ? CUR.test(x, z) : false);
