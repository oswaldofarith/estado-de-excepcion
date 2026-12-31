// Corre las dos casas de relleno que siguen a la casa esquinera de Sauces 9 (src/casar7.js) para darle el ancho que
// tiene de verdad: la de su modelo mide 9 m por la Peatonal 3A y el solar que inventó sauces9.mjs, 6,1. Las dos vecinas
// se angostan de 5,9 y 6,7 m a 5,35 cada una; la siguiente queda donde estaba. Se corren también sus patios con reja.
// Va después de veredas.mjs. Se puede correr otra vez: da lo mismo.
// Uso: node pipeline/casa-sauces9/lote.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const F = new URL('../../public/data/regions/-2_-9.json', import.meta.url), CH = '-7_-35';
const A = [-1301.3, -6907.6], E1 = [0.63857, 0.76956], E2 = [-E1[1], E1[0]]; // el marco del solar (src/casar7.js)
const DE = [6.1, 12, 18.7], A_ = [8, 13.35, 18.7]; // los linderos, en s
const reg = JSON.parse(readFileSync(F, 'utf8')), c = reg[CH], r1 = (v) => Math.round(v * 10) / 10;
const st = (x, z) => [(x - A[0]) * E1[0] + (z - A[1]) * E1[1], (x - A[0]) * E2[0] + (z - A[1]) * E2[1]];
const corre = (x, z) => {
  const [s, t] = st(x, z), k = DE.findIndex((d) => Math.abs(s - d) < 0.25);
  if (k < 0) return [x, z];
  const n = s + A_[k] - DE[k];
  return [r1(A[0] + E1[0] * n + E2[0] * t), r1(A[1] + E1[1] * n + E2[1] * t)];
};
let casas = 0, patios = 0;
for (const b of c.buildings) {
  const q = []; for (let i = 0; i < b.p.length; i += 2) q.push(st(b.p[i], b.p[i + 1]));
  // solo las dos vecinas, y solo si siguen donde las puso el relleno
  if (!q.every(([s, t]) => t > -0.6 && t < 10.4) || !q.some(([s]) => Math.abs(s - DE[1]) < 0.25) || !q.every(([s]) => DE.some((d) => Math.abs(s - d) < 0.25))) continue;
  for (let i = 0; i < b.p.length; i += 2) [b.p[i], b.p[i + 1]] = corre(b.p[i], b.p[i + 1]);
  casas++;
}
const s9 = c.s9;
for (let i = 0; i + 4 < s9.length; i += 5) {
  const a = st(s9[i], s9[i + 1]), b = st(s9[i + 2], s9[i + 3]);
  if (Math.abs(a[1] + 1.6) > 0.4 || Math.abs(b[1] + 1.6) > 0.4 || ![a, b].some((q) => Math.abs(q[0] - DE[1]) < 0.25)) continue;
  [s9[i], s9[i + 1]] = corre(s9[i], s9[i + 1]); [s9[i + 2], s9[i + 3]] = corre(s9[i + 2], s9[i + 3]);
  patios++;
}
if (casas || patios) writeFileSync(F, JSON.stringify(reg));
console.log(`lote de la casa esquinera: ${casas} casas y ${patios} patios corridos`);
