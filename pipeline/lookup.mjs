// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// Límites del mapa al noreste: la vía a Samborondón del km 10 a la cabecera cantonal, la vía a Salitre hasta Málaga,
// el peaje y el Puente Alterno Norte (PAN).
const box = '-2.0900,-79.9300,-1.8800,-79.6800';
const query = `[out:json][timeout:240];
(
  nwr["barrier"="toll_booth"](${box});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link)$"](${box});
  way["bridge"]["highway"](${box});
  node["highway"="motorway_junction"](${box});
  nwr["landuse"~"^(industrial|residential|commercial|retail|cemetery|farmland)$"]["name"](${box});
  nwr["place"](${box});
  nwr["leisure"]["name"](${box});
  nwr["amenity"]["name"](${box});
  nwr["shop"]["name"](${box});
  nwr["building"]["name"](${box});
  nwr["name"~"M[aá]laga|Peaje|PAN|Alterno|Puente|Salitre|Samborond|Urbanizaci|Ciudadela|Club|Hacienda|Iglesia|Parque",i](${box});
  nwr["natural"~"^(water|wetland)$"]["name"](${box});
  nwr["waterway"="river"](${box});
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
