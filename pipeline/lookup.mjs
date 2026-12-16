// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// Sur de Guayaquil: Ciudadela 9 de Octubre, La Floresta y el Guasmo Norte, con el Mercado Caraguay,
// la estación sur de la Metrovía, Riocentro Sur, el Complejo Judicial Sur, el Registro Civil y De Prati Sur.
const sur = '-2.2950,-79.9300,-2.2150,-79.8550';
const names = 'Caraguay|Riocentro|Judicial|Judicatura|Fiscal[ií]a|Registro Civil|Prati|Floresta|Guasmo|Octubre|Metrov[ií]a|Terminal|Integraci[oó]n|25 de Julio|Domingo Com[ií]n|Clemente Huerta|Trinitaria|Esmeraldas|Unidad Nacional|Pradera|Acacias|Centenario|Mall|Hospital|Mercado|Ecuabulk|Puerto|Malec[oó]n|Pascuales|Isla Trinitaria|Fertisa|Batall[oó]n|Suburbio|Cisne|Floresta|Pradera|Unión de Bananeros|Ximena|Coviem|Huancavilca|Sopeña|Esteros';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${sur});
  nwr["alt_name"~"${names}",i](${sur});
  nwr["official_name"~"${names}",i](${sur});
  way["bridge"]["highway"](${sur});
  way["tunnel"]["highway"](${sur});
  nwr["leisure"~"^(park|stadium|pitch|sports_centre|track)$"](${sur});
  nwr["amenity"~"^(school|college|university|hospital|clinic|place_of_worship|marketplace|embassy|public_building)$"](${sur});
  nwr["office"~"diplomatic|government"](${sur});
  nwr["diplomatic"](${sur});
  nwr["shop"~"^(mall|department_store|supermarket)$"](${sur});
  nwr["amenity"~"^(courthouse|townhall|bus_station|police|fire_station)$"](${sur});
  nwr["public_transport"="station"](${sur});
  nwr["building"]["name"](${sur});
  nwr["natural"~"^(peak|hill|ridge)$"](${sur});
  nwr["historic"](${sur});
  nwr["memorial"](${sur});
  nwr["tourism"](${sur});
  nwr["military"](${sur});
  nwr["landuse"~"^(industrial|military|residential)$"]["name"](${sur});
  nwr["man_made"]["name"](${sur});
  nwr["place"](${sur});
  nwr["boundary"]["name"](${sur});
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
