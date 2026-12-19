// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// La Isla Trinitaria con el Trinipuerto, Las Malvinas, la Coviem, el complejo 4 Mosqueteros, el Mercado Huancavilca,
// Fertisa, el Parque Acuático Viernes Santo y la Perimetral sur con el Terminal 3 Bocas y su manglar,
// hasta el intercambiador de la Vía a la Costa.
const sur = '-2.3000,-79.9750,-2.1750,-79.8850';
const names = 'Malvinas|Trinitaria|Trinipuerto|Coviem|Mosqueteros|Huancavilca|Fertisa|Viernes Santo|Perimetral|Tres Bocas|3 Bocas|Terminal|Piscina|Acu[aá]tico|Mercado|Estero|Salado|Manglar|Reserva|Isla|Puerto|Intercambiador|Puente|Nigeria|Polic|Parque|Complejo|Cancha|Coliseo|Guasmo|Suburbio|Batall[oó]n|Ciudadela|Cooperativa|Coop|Bloque|Cristo|Portete|Valdivia|Floresta|Esperanza';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${sur});
  nwr["alt_name"~"${names}",i](${sur});
  nwr["leisure"~"^(water_park|swimming_pool|sports_centre|stadium|park|nature_reserve|pitch|marina)$"]["name"](${sur});
  nwr["leisure"~"^(water_park|swimming_pool|stadium|nature_reserve)$"](${sur});
  nwr["boundary"="protected_area"](${sur});
  nwr["amenity"~"^(marketplace|bus_station|ferry_terminal|police|school|hospital|place_of_worship)$"](${sur});
  nwr["man_made"~"^(pier|breakwater|bridge)$"](${sur});
  nwr["natural"~"^(wetland|water|coastline)$"](${sur});
  nwr["wetland"](${sur});
  way["highway"~"^(motorway|trunk|primary|motorway_link|trunk_link)$"](${sur});
  node["highway"="motorway_junction"](${sur});
  nwr["place"](${sur});
  nwr["building"]["name"](${sur});
  nwr["landuse"]["name"](${sur});
  nwr["public_transport"="station"](${sur});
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
