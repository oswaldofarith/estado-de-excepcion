// Aplica a las regiones ya armadas lo mismo que build-chunks.mjs hace en el Malecón 2000 (pipeline/malecon-zona.mjs):
// quita las fachadas de relleno (g) y baja a pabellones los edificios de OSM sin altura (menos el cine). Sirve para no rearmar toda la
// ciudad; build-chunks.mjs da el mismo resultado la próxima vez que se arme.
// Uso: node pipeline/malecon-edificios.mjs
import fs from 'node:fs';
import { inMalecon, inMaleconFloor, maleconLowH, maleconTall } from './malecon-zona.mjs';

const R = 'public/data/regions/';
const r1 = (v) => Math.round(v * 10) / 10;
let quitados = 0, bajados = 0, mfCambio = false;
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json'));
for (const f of fs.readdirSync(R)) {
  const [rx, rz] = f.replace('.json', '').split('_').map(Number);
  if (rx < -1 || rx > 1 || rz < -2 || rz > 2) continue;
  const d = JSON.parse(fs.readFileSync(R + f));
  let cambio = false;
  for (const [k, c] of Object.entries(d)) {
    const out = [];
    for (const b of c.buildings || []) {
      let x = 0, z = 0;
      const n = b.p.length / 2;
      for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
      x /= n; z /= n;
      if (b.g && inMalecon(x, z)) { quitados++; cambio = true; continue; }
      if (!b.g && !b.r && !maleconTall(b.n) && inMaleconFloor(x, z)) {
        let a = 0;
        for (let i = 0, j = b.p.length - 2; i < b.p.length; j = i, i += 2) a += b.p[j] * b.p[i + 1] - b.p[i] * b.p[j + 1];
        const h = r1(Math.max(3, maleconLowH(Math.abs(a / 2))));
        if (b.h !== h) { b.h = h; bajados++; cambio = true; }
      }
      out.push(b);
    }
    if (c.buildings) c.buildings = out;
    if (manifest.chunks && manifest.chunks[k] && manifest.chunks[k][0] !== out.length) { manifest.chunks[k][0] = out.length; mfCambio = true; }
  }
  if (cambio) fs.writeFileSync(R + f, JSON.stringify(d));
}
if (mfCambio) fs.writeFileSync('public/data/manifest.json', JSON.stringify(manifest));
console.log('Malecón: fachadas de relleno quitadas', quitados, '· edificios bajados a pabellón', bajados);
