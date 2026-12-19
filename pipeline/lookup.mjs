// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// La Vía a la Costa: Puerto Azul y su Yacht Club, los ramales del estero con manglar, Bosques de la Costa,
// Laguna Club, Belo Horizonte, Portofino, el panteón Metropolitano, el Terminal Terrestre Costa y Cerro Azul.
const sur = '-2.2500,-80.1200,-2.1200,-79.9400';
const names = 'Puerto Azul|Yacht|Yate|Club|Bosques? de la Costa|Laguna|Belo Horizonte|Portofino|Metropolitano|Pante[oó]n|Cementerio|Camposanto|Parque Cementerio|Terminal|Costa|Cerro Azul|Azul|Antena|Torre|Estero|Salado|Manglar|Chong[oó]n|Puerto Hondo|Vía a la Costa|Via a la Costa|Urbanizaci[oó]n|Ciudad|Colinas|Bosque|Mallorca|Terra|Riviera|Olivos|Arcadia';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${sur});
  nwr["alt_name"~"${names}",i](${sur});
  nwr["leisure"~"^(marina|slipway|golf_course|sports_centre|park|nature_reserve)$"](${sur});
  nwr["man_made"~"^(mast|tower|communications_tower|antenna|pier|breakwater)$"](${sur});
  nwr["tower:type"](${sur});
  nwr["amenity"~"^(grave_yard|bus_station|school|college|university|hospital|place_of_worship|boat_rental|ferry_terminal)$"](${sur});
  nwr["landuse"~"^(cemetery|residential)$"]["name"](${sur});
  nwr["landuse"="cemetery"](${sur});
  nwr["natural"~"^(wetland|peak|water|coastline)$"](${sur});
  nwr["wetland"](${sur});
  nwr["waterway"](${sur});
  nwr["highway"~"^(trunk|primary)$"]["name"](${sur});
  nwr["place"](${sur});
  nwr["building"]["name"](${sur});
  nwr["shop"~"^(mall|supermarket)$"](${sur});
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
