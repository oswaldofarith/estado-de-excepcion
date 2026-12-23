// Urbanizaciones cerradas de Samborondón: las etapas con muro y garita de data/places.json (mocoli: de La Puntilla a
// la vía a Salitre; celeste: las 16 etapas de Ciudad Celeste). Adentro las casas no llevan rejas en puertas y ventanas
// (facades.js y streetlevel.js) y no hay tiendas de barrio (barrio.js). Las de Daule (aurora, lajoya, villaclub) no,
// salvo las etapas de La Rioja (aurora, u 'lr'), donde además no hay contenedores de basura en la calle (streets.js).
// Todas las urbanizaciones de La Aurora (aurora, lajoya, villaclub) cuentan para enUrbAurora: ahí no hay vendedores
// ambulantes (barrio.js) y la gente sale a pasear a sus perros (traffic.js, perros.js).
// Sin three.js: lo usan el juego y pipeline/smoke-cerradas.mjs.
import { pip, bounds } from './soterrado.js';

const CELL = 250;
export const LISTAS = ['mocoli', 'celeste'];

export function makeCerradas(places) {
  const grid = new Map();
  let n = 0;
  const listas = LISTAS.map((k) => [k, places && places[k] && places[k].etapas]);
  // La Rioja (La Aurora): sus etapas con muro y garita
  const au = places && places.aurora && places.aurora.etapas;
  if (Array.isArray(au)) listas.push(['rioja', au.filter((e) => e && e.u === 'lr')], ['aurora', au.filter((e) => e && e.u !== 'lr')]);
  for (const k of ['lajoya', 'villaclub']) if (places && places[k] && Array.isArray(places[k].etapas)) listas.push(['aurora', places[k].etapas]);
  for (const [k, etapas] of listas) {
    if (!Array.isArray(etapas)) continue;
    for (const e of etapas) {
      if (!e || !Array.isArray(e.p) || e.p.length < 6) continue;
      const o = { p: e.p, b: bounds(e.p), key: e.key, rioja: k === 'rioja', cerrada: k !== 'aurora', aurora: k === 'rioja' || k === 'aurora' };
      if (o.cerrada) n++;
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
  const find = (x, z) => {
    const l = grid.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
    if (l) for (const o of l) {
      const b = o.b;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (pip(o.p, x, z)) return o;
    }
    return null;
  };
  const at = (x, z) => { const o = find(x, z); return o && o.cerrada ? o.key : null; };
  return { at, test: (x, z) => !!find(x, z)?.cerrada, rioja: (x, z) => !!find(x, z)?.rioja, aurora: (x, z) => !!find(x, z)?.aurora, count: n };
}

// una sola instancia para todo el juego (main.js la arma al cargar places.json)
let CUR = null;
export function setCerradas(places) { CUR = places ? makeCerradas(places) : null; return CUR; }
export const enCerrada = (x, z) => (CUR ? CUR.test(x, z) : false);
export const enRioja = (x, z) => (CUR ? CUR.rioja(x, z) : false);
export const enUrbAurora = (x, z) => (CUR ? CUR.aurora(x, z) : false);
