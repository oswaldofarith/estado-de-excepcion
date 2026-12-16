// Búsqueda puntual en OpenStreetMap (ODbL) para ubicar lugares antes de ampliar el mapa.
// Uso: node pipeline/lookup.mjs  ->  pipeline/raw/lookup.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { OVERPASS } from './config.mjs';

const big = '-2.30,-80.08,-1.90,-79.78';
// Oeste de Guayaquil: Av. Barcelona, cerro San Eduardo, Bellavista, Monumental, Ciudad Deportiva,
// El Salitral, los puentes de la 17 y El Velero, la Universidad Católica y El Paraíso.
const sur = '-2.2350,-79.9750,-2.1500,-79.8950';
const names = 'Barcelona|San Eduardo|San Pedro|Bellavista|Monumental|Isidro Romero|T[uú]nel|Ciudad Deportiva|P[eé]rez Perasso|Embajada|Consulado|United States|Estados Unidos|Salitral|Velero|Puente|17|Cat[oó]lica|Santiago de Guayaquil|Para[ií]so|Ferroviaria|Cuba|Portete|Lisa|Domingo Comin|Perimetral|Universitaria|Ceibos|Kennedy|Atarazana|Carlos Julio|Rodr[ií]guez Bon[ií]n|Bombero|Santa Ana|Mapasingue|Fertisa';
const query = `[out:json][timeout:240];
(
  nwr["name"~"${names}",i](${sur});
  nwr["alt_name"~"${names}",i](${sur});
  nwr["official_name"~"${names}",i](${sur});
  way["bridge"]["highway"](${sur});
  way["tunnel"]["highway"](${sur});
  nwr["leisure"~"^(park|stadium|pitch|sports_centre|track)$"](${sur});
  nwr["amenity"~"^(school|college|university|hospital|clinic|place_of_worship|marketplace|embassy)$"](${sur});
  nwr["office"~"diplomatic|government"](${sur});
  nwr["diplomatic"](${sur});
  nwr["shop"="mall"](${sur});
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
