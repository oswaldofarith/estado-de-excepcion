// Descarga los datos crudos de OpenStreetMap (ODbL) para el BBOX del prototipo.
// Uso: node pipeline/fetch-osm.mjs  ->  pipeline/raw/osm.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { BBOX, FETCH, OVERPASS, PERIMETRAL_FETCH } from './config.mjs';

const b = '@B@'; // se repite por cada recuadro de FETCH
const boxes = (FETCH || [BBOX]).map((k) => `${k.south},${k.west},${k.north},${k.east}`);
// en la Perimetral norte también los hospitales que OSM tiene solo como punto (el Hospital Universitario)
const per = PERIMETRAL_FETCH && `${PERIMETRAL_FETCH.south},${PERIMETRAL_FETCH.west},${PERIMETRAL_FETCH.north},${PERIMETRAL_FETCH.east}`;
// el teleférico (Aerovía) cruza a Durán: lo pedimos con un recuadro más amplio
const wide = `${BBOX.south - 0.01},${BBOX.west},${BBOX.north + 0.01},${BBOX.east + 0.04}`;
const query = `[out:json][timeout:300];
(
  way["highway"](${b});
  way["building"](${b});
  relation["building"](${b});
  way["building:part"](${b});
  way["leisure"](${b});
  relation["leisure"](${b});
  way["landuse"](${b});
  relation["landuse"](${b});
  way["natural"](${b});
  relation["natural"](${b});
  way["waterway"](${b});
  relation["waterway"](${b});
  way["place"](${b});
  way["amenity"](${b});
  way["man_made"](${b});
  way["office"](${b});
  way["diplomatic"](${b});
  way["power"~"^(plant|substation|generator)$"](${b});
  way["railway"](${b});
  way["aeroway"](${b});
  relation["aeroway"](${b});
  way["shop"="mall"](${b});
  relation["shop"="mall"](${b});
  node["aeroway"~"aerodrome|terminal|gate"](${b});
  node["shop"="mall"](${b});
  node["amenity"="bus_station"](${b});
  node["leisure"~"stadium|sports_centre"](${b});
  way["aerialway"](${wide});
  node["aerialway"](${wide});
  node["tourism"](${b});
  node["historic"](${b});
  node["natural"~"tree|peak"](${b});
  node["amenity"~"place_of_worship|townhall|clock|fountain"](${b});
  node["man_made"](${b});
  node["memorial"](${b});
  nwr["public_transport"](${b});
  node["highway"="bus_stop"](${b});
  relation["route"~"^(bus|trolleybus)$"]["network"~"metrov",i](${b});
  relation["route"~"^(bus|trolleybus)$"]["name"~"metrov",i](${b});
  node["artwork_type"](${b});
  node["barrier"~"^(gate|lift_gate|sliding_gate|swing_gate|entrance)$"](${b});
  node["building"="guardhouse"](${b});
  // las casetas de los peajes (Chongón, Samborondón, el PAN)
  nwr["barrier"="toll_booth"](${b});
  // el Zoológico El Pantanal (OSM lo trae como way tourism=zoo) y las fábricas que OSM tiene solo como punto (Protisa)
  way["tourism"="zoo"](${b});
  node["building"="industrial"]["name"](${b});
  ${per ? `node["amenity"="hospital"](${per});\n  node["healthcare"="hospital"](${per});` : ''}
);
out body;
>;
out skel qt;`.split('\n').flatMap((l) => (l.includes(b) ? boxes.map((x) => l.replaceAll(b, x)) : [l])).join('\n');

let lastErr;
for (let round = 0; round < 4; round++) {
if (round) { console.log('Reintento en', 20 * round, 's'); await new Promise((r) => setTimeout(r, 20000 * round)); }
for (const url of OVERPASS) {
  try {
    console.log('Consultando', url);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estado-de-excepcion-pipeline/0.1' },
      body: 'data=' + encodeURIComponent(query),
    });
    const txt = await res.text();
    if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)}`);
    const json = JSON.parse(txt);
    mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
    json.fetched_from = url;
    json.fetched_at = new Date().toISOString();
    writeFileSync(new URL('./raw/osm.json', import.meta.url), JSON.stringify(json));
    console.log('OK:', json.elements.length, 'elementos');
    process.exit(0);
  } catch (e) {
    lastErr = e;
    console.warn('Falló', url, e.message);
  }
}
}
console.error('No se pudo descargar OSM', lastErr);
process.exit(1);
