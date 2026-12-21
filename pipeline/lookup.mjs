// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

// La Vía a la Costa del km 8 al peaje de Chongón: urbanizaciones, Puerto Hondo, Cerro Blanco, canteras, Holcim
// e industrias del camino.
// El Nuevo Samborondón al este de Ciudad Celeste: La Costa, el Country Club, Santiago del Nuevo Samborondón con su
// hospital y el Hombre Renacido, hasta la orilla del Babahoyo.
const box = '-2.1000,-79.8450,-2.0450,-79.7900';
const query = `[out:json][timeout:240];
(
  nwr["name"](${box});
  way["highway"](${box});
  nwr["landuse"](${box});
  nwr["leisure"](${box});
  nwr["amenity"](${box});
  nwr["tourism"](${box});
  nwr["historic"](${box});
  nwr["artwork_type"](${box});
  nwr["construction"](${box});
  nwr["building"](${box});
  nwr["barrier"](${box});
  nwr["natural"](${box});
  nwr["golf"](${box});
  nwr["waterway"](${box});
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
