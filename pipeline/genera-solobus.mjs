// Escribe src/solobus.js: el sitio de cada «SOLO BUS», al centro del carril que lleva al andén (pipeline/solobus.mjs).
// Volver a correrlo si cambian las calles, los parterres o las estaciones: node pipeline/genera-solobus.mjs
import fs from 'node:fs';
import { S, lados, sitio, hoja } from './solobus.mjs';

const filas = [];
let n = 0, laderas = 0;
for (const s of S) {
  const m = [];
  for (const l of lados(s)) {
    const r = sitio(s, l);
    if (r.no) { console.log(`sin marca: ${s.n} (${l.sd > 0 ? 'lado +' : 'lado -'}): ${r.no}`); continue; }
    const [x, z] = r.m.P(r.u, r.v), [x1, z1] = r.m.P(r.u + Math.cos(r.g), r.v + Math.sin(r.g));
    const q = [+x.toFixed(2), +z.toFixed(2), +Math.atan2(z1 - z, x1 - x).toFixed(4)], h = hoja(...q);
    if (h) { q.push(h); laderas++; }
    m.push(q);
    n++;
  }
  if (m.length) filas.push(`  '${s.x},${s.z}': ${JSON.stringify(m)}, // ${s.n}`);
}
fs.writeFileSync(new URL('../src/solobus.js', import.meta.url), `// Generado por pipeline/genera-solobus.mjs: no editar a mano.
// Dónde va cada «SOLO BUS» de la Metrovía, por estación (x,z): [x, z, rumbo del bus], al centro de su carril.
// En las laderas llevan además las alturas de la hoja (mm sobre el suelo de su centro), para seguir la calzada.
export const SOLO_BUS = {
${filas.join('\n')}
};
`);
console.log(`${n} marcas en ${filas.length} estaciones, ${laderas} en ladera`);
