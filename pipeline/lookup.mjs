// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
const names = 'Perla|Romareda|Veranda|Metr[oó]polis|Joya|Aparnor|Rotonda|Taurus|Corporal|Hugo Ortiz|Liceo Naval|Andrade Lalama|Academia Naval|Cementerio General|Esperanza|City Mall|City Office';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${big});
  nwr["alt_name"~"${names}",i](${big});
  nwr["operator"~"Liceo Naval|Aparnor",i](${big});
  way["bridge"]["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"](-2.12,-79.98,-1.98,-79.86);
  way["man_made"="bridge"](-2.12,-79.98,-1.98,-79.86);
  nwr["amenity"="school"](-2.168,-79.888,-2.155,-79.872);
  nwr["military"](-2.168,-79.888,-2.155,-79.872);
);
out tags center;`;

let lastErr;
for (let round = 0; round < 3; round++) {
  if (round) await new Promise((r) => setTimeout(r, 20000 * round));
  for (const url of OVERPASS) {
    try {
      console.log('Consultando', url);
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estado-de-excepcion-pipeline/0.1' }, body: 'data=' + encodeURIComponent(query) });
      const txt = await res.text();
      if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
      mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
      writeFileSync(new URL('./raw/lookup.json', import.meta.url), txt);
      console.log('OK', JSON.parse(txt).elements.length);
      process.exit(0);
    } catch (e) { lastErr = e; console.warn('Falló', url, e.message); }
  }
}
console.error(lastErr); process.exit(1);
