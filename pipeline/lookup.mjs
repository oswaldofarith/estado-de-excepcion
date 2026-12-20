// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// Durán: del pie del Puente de la Unidad Nacional al centro, La Ferroviaria, la estación del tren, los mercados, el
// malecón, Primavera 2, la Abel Gilbert, el Municipio y la estación de la Aerovía (búsqueda para ampliar el mapa)
const sur = '-2.2100,-79.8700,-2.1450,-79.7900';
const query = `[out:json][timeout:240];
(
  nwr["name"](${sur});
  nwr["amenity"](${sur});
  nwr["historic"](${sur});
  nwr["tourism"](${sur});
  nwr["leisure"](${sur});
  nwr["railway"](${sur});
  nwr["aerialway"](${sur});
  nwr["place"](${sur});
  nwr["landuse"](${sur});
  nwr["office"="government"](${sur});
  nwr["building"~"^(public|civic|government|train_station|school|church|commercial|retail)$"](${sur});
  nwr["man_made"](${sur});
  nwr["public_transport"](${sur});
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
