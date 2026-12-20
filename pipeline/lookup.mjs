// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// La Vía a la Costa del km 8 al peaje de Chongón: urbanizaciones, Puerto Hondo, Cerro Blanco, canteras, Holcim
// e industrias del camino.
const box = '-2.2700,-80.1300,-2.1300,-79.9800';
const query = `[out:json][timeout:240];
(
  nwr["barrier"="toll_booth"](${box});
  way["highway"~"^(motorway|trunk|primary|secondary|motorway_link|trunk_link)$"](${box});
  node["highway"="motorway_junction"](${box});
  nwr["landuse"~"^(industrial|quarry|residential|commercial|retail|cemetery|landfill)$"](${box});
  nwr["man_made"~"^(works|pier|tower|silo|chimney|storage_tank)$"](${box});
  nwr["industrial"](${box});
  nwr["place"](${box});
  nwr["leisure"]["name"](${box});
  nwr["boundary"="protected_area"](${box});
  nwr["amenity"]["name"](${box});
  nwr["building"]["name"](${box});
  nwr["name"~"Holcim|Hondo|Chong|Cerro Blanco|Cantera|Calizas|Urbanizaci|Ciudadela|Club|Terra|Colinas|Valle|Costa|Salado|Pac[ií]fic|Sol|Mar",i](${box});
  nwr["natural"~"^(peak|water|bay|coastline|wetland)$"](${box});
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
