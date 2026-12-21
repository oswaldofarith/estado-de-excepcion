// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// El sur de Durán y la Isla Santay: Los Helechos, El Bosque, Brisas del Santay, Panorama, Delia, la zona industrial,
// el Hospital Enrique Ortega Moreira, Difare, la UMO Z8 y los dos puentes peatonales.
const box = '-2.2700,-79.8900,-2.1650,-79.7900';
const query = `[out:json][timeout:240];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|cycleway|footway|path)$"](${box});
  way["bridge"](${box});
  nwr["landuse"](${box});
  nwr["man_made"](${box});
  nwr["industrial"](${box});
  nwr["place"](${box});
  nwr["leisure"](${box});
  nwr["boundary"="protected_area"](${box});
  nwr["amenity"](${box});
  nwr["building"]["name"](${box});
  nwr["building"~"^(industrial|warehouse|hospital|commercial|retail)$"](${box});
  nwr["shop"](${box});
  nwr["office"](${box});
  nwr["tourism"](${box});
  nwr["healthcare"](${box});
  nwr["police"](${box});
  nwr["name"](${box});
  nwr["natural"](${box});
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
