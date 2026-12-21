// Torres lejanas para la vista baja (src/horizon.js): de cada edificio que queda alto después de las
// reglas de alturas de skyline.js, una caja orientada con su lado más largo. Así desde la calle se ven
// a lo lejos los edificios del Centro, Kennedy, Puerto Santa Ana y las avenidas, más allá de lo armado.
// Salida: public/data/farcity.json  { t: [cx, cz, largo, ancho, ángulo·1000, alto·10, color, ...] }
// Uso: node pipeline/build-farcity.mjs   (lee public/data/regions y public/data/sectors.json)
import fs from 'node:fs';
import path from 'node:path';
import { tallAllowed, lowRiseHeight } from '../src/skyline.js';
import { Sectors } from '../src/sectors.js';

const DATA = 'public/data';
const MIN_H = 14; // más de cuatro pisos
const sectorsData = fs.existsSync(path.join(DATA, 'sectors.json')) ? JSON.parse(fs.readFileSync(path.join(DATA, 'sectors.json'), 'utf8')) : null;
const sectors = new Sectors(sectorsData);
const hash = (x, z) => Math.abs(Math.sin(x * 31.7 + z * 17.3 + 1.7) * 43758.5453) % 1;

const out = [];
let seen = 0;
for (const f of fs.readdirSync(path.join(DATA, 'regions'))) {
  if (!f.endsWith('.json')) continue;
  const reg = JSON.parse(fs.readFileSync(path.join(DATA, 'regions', f), 'utf8'));
  for (const ch of Object.values(reg)) {
    for (const b of ch.buildings || []) {
      seen++;
      if (b.r || !b.p || b.p.length < 6) continue;
      const n = b.p.length / 2;
      let cx = 0, cz = 0, ar = 0;
      for (let i = 0; i < n; i++) {
        cx += b.p[i * 2]; cz += b.p[i * 2 + 1];
        const j = (i + 1) % n;
        ar += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1];
      }
      cx /= n; cz /= n; ar = Math.abs(ar) / 2;
      let h = b.h || 0;
      if (b.k !== 'ch' && b.k !== 'un' && h > 10.6 && !tallAllowed(cx, cz, sectors.at(cx, cz))) h = lowRiseHeight(h, cx, cz, ar);
      if (h < MIN_H || ar < 40) continue;
      // orientación: el lado más largo
      let best = 0, a = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = b.p[j * 2] - b.p[i * 2], dz = b.p[j * 2 + 1] - b.p[i * 2 + 1], l = dx * dx + dz * dz;
        if (l > best) { best = l; a = Math.atan2(dz, dx); }
      }
      const ux = Math.cos(a), uz = Math.sin(a);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (let i = 0; i < n; i++) {
        const x = b.p[i * 2] - cx, z = b.p[i * 2 + 1] - cz, u = x * ux + z * uz, v = -x * uz + z * ux;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      // la caja que encierra al contorno es más grande que el edificio: se achica a su área real
      const L = u1 - u0, W = v1 - v0, fill = Math.min(1, Math.sqrt(ar / Math.max(1, L * W)));
      const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
      out.push(Math.round(cx + mu * ux - mv * uz), Math.round(cz + mu * uz + mv * ux), Math.max(3, Math.round(L * fill)), Math.max(3, Math.round(W * fill)),
        Math.round(a * 1000), Math.round(h * 10), Math.floor(hash(cx, cz) * 997));
    }
  }
}
fs.writeFileSync(path.join(DATA, 'farcity.json'), JSON.stringify({ t: out }));
console.log(`farcity: ${out.length / 7} torres de ${seen} edificios, ${(fs.statSync(path.join(DATA, 'farcity.json')).size / 1024).toFixed(0)} KB`);
