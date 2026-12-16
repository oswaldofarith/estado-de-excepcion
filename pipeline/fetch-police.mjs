// Descarga de OpenStreetMap (ODbL) los puestos policiales de Guayaquil para los retenes del juego:
// UPC (unidades de policía comunitaria), PAI (puestos de auxilio inmediato), EAS (estaciones de acción segura)
// y otras dependencias con amenity=police. Uso: node pipeline/fetch-police.mjs -> pipeline/raw/police.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { BBOX, OVERPASS } from './config.mjs';

const b = `${BBOX.south - 0.01},${BBOX.west - 0.01},${BBOX.north + 0.01},${BBOX.east + 0.01}`;
const names = 'UPC|U\\.P\\.C|PAI|P\\.A\\.I|Auxilio Inmediato|Polic[ií]a Comunitaria|Acci[oó]n Segura|Segura EP|UVC|Vigilancia Comunitaria|Ret[eé]n|Comisar[ií]a|Polic[ií]a';
const query = `[out:json][timeout:180];
(
  nwr["amenity"="police"](${b});
  nwr["police"](${b});
  nwr["name"~"${names}"](${b});
  nwr["operator"~"Polic[ií]a|Segura EP",i](${b});
);
out tags center;`;

let lastErr;
for (let round = 0; round < 4; round++) {
  if (round) await new Promise((r) => setTimeout(r, 20000 * round));
  for (const url of OVERPASS) {
    try {
      console.log('Consultando', url);
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estado-de-excepcion-pipeline/0.1' }, body: 'data=' + encodeURIComponent(query) });
      const txt = await res.text();
      if (!res.ok || txt[0] !== '{') throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
      mkdirSync(new URL('./raw/', import.meta.url), { recursive: true });
      writeFileSync(new URL('./raw/police.json', import.meta.url), txt);
      console.log('OK', JSON.parse(txt).elements.length);
      process.exit(0);
    } catch (e) { lastErr = e; console.warn('Falló', url, e.message); }
  }
}
console.error(lastErr); process.exit(1);
