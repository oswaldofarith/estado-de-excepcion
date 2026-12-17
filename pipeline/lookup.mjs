// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// Los Ceibos y la Vía a la Costa: la ESPOL (campus Gustavo Galindo), colegios, Riocentro Ceibos, La Piazza,
// el IESS Ceibos, Vista San Eduardo, el Teatro Centro de Arte, la pista de karts y los moteles.
const sur = '-2.2300,-80.0300,-2.1100,-79.9150';
const names = 'Alem[aá]n|Humboldt|Balandra|Cruz del Sur|Blue Hill|ESPOL|Polit[eé]cnica|Gustavo Galindo|Rectorado|Biblioteca|Facultad|FIEC|FIMCP|FCNM|FICT|FCSH|FIMCM|FCV|FADCOM|EDCOM|ESPAE|Lago|Santa Cecilia|Ceibos|Olivos|Riocentro|Piazza|IESS|Grace|Bim ?Bam|Vista San Eduardo|Centro de Arte|Kart|Motel|Royalton|Miami|Puerto Azul|Bombero|Costa|Colinas|Portete|Perimetral|Salitral|Paraíso|Hospital|Teatro|Torre|Edificio|Plaza|Mall';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${sur});
  nwr["alt_name"~"${names}",i](${sur});
  nwr["official_name"~"${names}",i](${sur});
  nwr["leisure"~"^(park|stadium|sports_centre|track|water_park)$"](${sur});
  nwr["sport"="karting"](${sur});
  nwr["amenity"~"^(school|college|university|hospital|clinic|place_of_worship|theatre|arts_centre|library|townhall|marketplace)$"](${sur});
  nwr["tourism"~"^(motel|hotel|attraction|museum)$"](${sur});
  nwr["shop"~"^(mall|department_store|supermarket)$"](${sur});
  nwr["natural"="water"](${sur});
  nwr["water"](${sur});
  nwr["building"]["name"](${sur});
  nwr["landuse"]["name"](${sur});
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
      if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 700)}`);
      mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
      writeFileSync(new URL('./raw/lookup.json', import.meta.url), txt);
      console.log('OK', JSON.parse(txt).elements.length);
      process.exit(0);
    } catch (e) { lastErr = e; console.warn('Falló', url, e.message); }
  }
}
console.error(lastErr); process.exit(1);
