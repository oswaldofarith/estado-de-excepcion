// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// Sur de Guayaquil: del Estadio Capwell al Mall del Sur, La Saiba, Centenario y el Guasmo.
const sur = '-2.2700,-79.9300,-2.1950,-79.8500';
const names = 'Capwell|Forestal|C[ií]vico|Sagrados Coraz|Mall del Sur|Saiba|Centenario|Salesiana|Alc[ií]var|SERLI|Bloque|Armada|Calder[oó]n|Molinera|CNEL|Electric|T[eé]rmica|Experimental|9 de Octubre|Nueve de Octubre|Chile|Espa[ñn]a|Huancavilca|Cristo del Consuelo|Batallón|Guasmo|Esteros|Floresta|Pradera|Acacias|Unión de Bananeros';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${sur});
  nwr["alt_name"~"${names}",i](${sur});
  nwr["official_name"~"${names}",i](${sur});
  nwr["leisure"~"^(park|stadium|pitch|sports_centre)$"]["name"](${sur});
  nwr["amenity"~"^(school|college|university|hospital|clinic|place_of_worship|marketplace)$"]["name"](${sur});
  nwr["shop"="mall"](${sur});
  nwr["power"~"^(plant|substation|generator)$"](${sur});
  nwr["historic"](${sur});
  nwr["memorial"](${sur});
  nwr["tourism"](${sur});
  nwr["military"](${sur});
  nwr["landuse"~"^(industrial|military)$"]["name"](${sur});
  nwr["man_made"]["name"](${sur});
  nwr["building"="apartments"](${sur});
  nwr["place"](${sur});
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
