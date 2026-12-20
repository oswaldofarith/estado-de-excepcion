// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// La vía a Daule de Pascuales al Zoológico El Pantanal: el Lago de Capeira, Ciudad Santiago, la Penitenciaría del
// Litoral y La Roca, el Parque Empresarial California y las industrias del camino.
const box = '-2.1100,-80.0300,-1.9400,-79.9000';
const query = `[out:json][timeout:240];
(
  nwr["name"](${box});
  nwr["tourism"](${box});
  nwr["amenity"~"^(prison|police|fuel|school|hospital|place_of_worship|marketplace|bus_station)$"](${box});
  nwr["landuse"~"^(military|industrial|commercial|retail|residential|quarry|reservoir|basin)$"](${box});
  nwr["military"](${box});
  nwr["natural"~"^(water|wetland)$"](${box});
  nwr["water"](${box});
  nwr["leisure"](${box});
  nwr["barrier"~"^(wall|fence|gate)$"]["name"](${box});
  way["highway"~"^(motorway|trunk|primary|secondary|motorway_link|trunk_link|primary_link)$"](${box});
  nwr["place"](${box});
  nwr["man_made"~"^(works|tower|silo|storage_tank|chimney|watchtower)$"](${box});
  nwr["power"~"^(plant|substation)$"](${box});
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
