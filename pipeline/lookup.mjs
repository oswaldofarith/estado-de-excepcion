// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// El Recreo y la vía Durán–Yaguachi (E49) hasta el límite cantonal: barrios, industrias, peajes, puentes y lugares.
const box = '-2.2000,-79.8300,-2.0900,-79.6800';
const query = `[out:json][timeout:240];
(
  relation["boundary"="administrative"]["name"~"Dur[aá]n|Yaguachi|Eloy Alfaro",i](${box});
  nwr["barrier"="toll_booth"](${box});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link)$"](${box});
  way["bridge"]["highway"](${box});
  node["highway"="motorway_junction"](${box});
  nwr["landuse"~"^(industrial|quarry|residential|commercial|retail|cemetery|landfill|farmland|orchard|military)$"](${box});
  nwr["man_made"~"^(works|pier|tower|silo|chimney|storage_tank)$"](${box});
  nwr["industrial"](${box});
  nwr["place"](${box});
  nwr["leisure"]["name"](${box});
  nwr["amenity"]["name"](${box});
  nwr["shop"]["name"](${box});
  nwr["building"]["name"](${box});
  nwr["tourism"](${box});
  nwr["historic"](${box});
  nwr["railway"](${box});
  nwr["name"~"Recreo|Yaguachi|Boliche|Cerro|Ciudadela|Urbanizaci|Cooperativa|Coop|Lotizaci|Hacienda|Ingenio|Puente|Peaje|Estero|R[ií]o",i](${box});
  nwr["natural"~"^(peak|water|wetland|hill)$"](${box});
  way["waterway"~"^(river|canal|stream)$"](${box});
);
out tags center bb;
relation["boundary"="administrative"]["name"~"^(Dur[aá]n|San Jacinto de Yaguachi|Yaguachi)$",i](${box});
out geom;`;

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
