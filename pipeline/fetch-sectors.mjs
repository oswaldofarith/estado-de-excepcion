// Descarga de OpenStreetMap (ODbL) los nombres y contornos de sectores, ciudadelas, etapas y manzanas
// para mostrar en la pantalla en qué sector va el jugador.
// Uso: node pipeline/fetch-sectors.mjs  ->  pipeline/raw/sectors.json
// El recuadro es BBOX de config.mjs (incluye el oeste: Av. Barcelona, San Eduardo, El Paraíso, El Salitral).
import { mkdirSync, writeFileSync } from 'node:fs';
import { BBOX, OVERPASS } from './config.mjs';

const b = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
const query = `[out:json][timeout:300];
(
  node["place"~"^(suburb|neighbourhood|quarter|city_block|locality|hamlet|village|town|isolated_dwelling)$"](${b});
  way["place"~"^(suburb|neighbourhood|quarter|city_block|locality)$"](${b});
  relation["place"~"^(suburb|neighbourhood|quarter|city_block|locality)$"](${b});
  relation["boundary"~"^(administrative|census|place)$"]["admin_level"~"^(7|8|9|10|11)$"](${b});
  way["boundary"~"^(administrative|census|place)$"]["admin_level"~"^(9|10|11)$"]["name"](${b});
  way["landuse"="residential"]["name"](${b});
  relation["landuse"="residential"]["name"](${b});
);
out geom;`;

let lastErr;
for (let round = 0; round < 4; round++) {
  if (round) { console.log('Reintento en', 20 * round, 's'); await new Promise((r) => setTimeout(r, 20000 * round)); }
  for (const url of OVERPASS) {
    try {
      console.log('Consultando', url);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estado-de-excepcion-pipeline/0.1' },
        body: 'data=' + encodeURIComponent(query),
      });
      const txt = await res.text();
      if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)}`);
      const json = JSON.parse(txt);
      mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
      json.fetched_from = url;
      json.fetched_at = new Date().toISOString();
      writeFileSync(new URL('./raw/sectors.json', import.meta.url), JSON.stringify(json));
      console.log('OK:', json.elements.length, 'elementos');
      process.exit(0);
    } catch (e) {
      lastErr = e;
      console.warn('Falló', url, e.message);
    }
  }
}
console.error('No se pudo descargar OSM', lastErr);
process.exit(1);
