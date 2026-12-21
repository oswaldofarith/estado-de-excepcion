// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// El norte de Durán: Peñón del Río, Primavera 1, El Pedregal, Abel Gilbert, Durán Norte, hasta la orilla del Babahoyo.
const box = '-2.1750,-79.8700,-2.1000,-79.7700';
const query = `[out:json][timeout:240];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link)$"](${box});
  nwr["landuse"~"^(industrial|quarry|residential|commercial|retail|cemetery|landfill)$"](${box});
  nwr["place"](${box});
  nwr["leisure"]["name"](${box});
  nwr["amenity"]["name"](${box});
  nwr["building"]["name"](${box});
  nwr["name"~"Pe[ñn][oó]n|Pedregal|Primavera|Gilbert|Urbanizaci|Ciudadela|Cdla|Etapa|Recreo|Divino|Arbolito|Maldonado|Cerro|Las Cabras|Puerto|Muelle|Club",i](${box});
  nwr["natural"~"^(peak|water|bay|coastline|wetland|hill)$"](${box});
  nwr["man_made"~"^(pier|tower|works|water_tower|storage_tank)$"](${box});
);
out tags center bb;`;

let lastErr;
for (let round = 0; round < 3; round++) {
  if (round) await new Promise((r) => setTimeout(r, 20000 * round));
  for (const url of OVERPASS) {
    try {
      console.log('Consultando', url);
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estado-de-excepcion-pipeline/0.1' }, body: 'data=' + encodeURIComponent(query) });
      const txt = await res.text();
      if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 700)}`);
      mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
      writeFileSync(new URL('./raw/lookup.json', import.meta.url), txt);
      console.log('OK', JSON.parse(txt).elements.length);
      process.exit(0);
    } catch (e) { lastErr = e; console.warn('Falló', url, e.message); }
  }
}
console.error(lastErr); process.exit(1);
