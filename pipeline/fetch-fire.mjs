// Descarga de OpenStreetMap (ODbL) las estaciones de bomberos de Guayaquil (compañías y cuarteles del
// Benemérito Cuerpo de Bomberos) para el juego. Uso: node pipeline/fetch-fire.mjs -> pipeline/raw/fire.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { BBOX, OVERPASS } from './config.mjs';

const b = `${BBOX.south - 0.02},${BBOX.west - 0.02},${BBOX.north + 0.02},${BBOX.east + 0.02}`;
const query = `[out:json][timeout:180];
(
  nwr["amenity"="fire_station"](${b});
  nwr["name"~"Bomber|Compa[ñn][ií]a *(#|N[º°o]|No)|Cuartel",i](${b});
  nwr["operator"~"Bomber",i](${b});
  nwr["emergency"~"fire_hydrant|fire_water_pond|water_tank"]["name"](${b});
);
out tags center;`;

let lastErr;
for (let round = 0; round < 4; round++) {
  if (round) await new Promise((r) => setTimeout(r, 20000 * round));
  for (const url of OVERPASS) {
    try {
      console.log('Consultando', url);
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estado-de-excepcion-pipeline/0.1' }, body: 'data=' + encodeURIComponent(query) });
      const txt = await res.text();
      if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
      mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
      writeFileSync(new URL('./raw/fire.json', import.meta.url), txt);
      console.log('OK', JSON.parse(txt).elements.length);
      process.exit(0);
    } catch (e) { lastErr = e; console.warn('Falló', url, e.message); }
  }
}
console.error(lastErr); process.exit(1);
