// Las garitas y las portadas no estorban: ningún pilar, garita, letrero ni ala queda encima de un carril, en ninguna entrada.
// Uso: node pipeline/smoke-garitas.mjs
import fs from 'node:fs';
import { cargaCalles, carriles, holgura, acomodarArcos, LIBRE } from './garitas.mjs';
import { ZONAS, colocada, piezas, solidosGarita } from '../src/garitas.js';

let mal = 0; const ve = (ok, t) => { console.log(ok ? 'ok   ' : 'FALLA', t); if (!ok) mal++; };
cargaCalles();
const P = JSON.parse(fs.readFileSync(new URL('../public/data/places.json', import.meta.url), 'utf8'));
let n = 0, menos = 99, donde = ''; const malas = [], quedan = [], islas = [];
for (const [z, { g, est }] of Object.entries(ZONAS)) {
  const E = new Map((P[z].etapas || []).map((e) => [e.key, e]));
  for (const G of P[z][g]) {
    const m = est(E.get(G.key) || {}, G), Q = colocada(G), C = carriles(G), c = (G.aj && G.aj.c) || 0, v = (G.aj && G.aj.v) || 0; n++;
    for (const q of piezas(m, Q)) {
      const h = holgura({ ...q, u: q.u + c, v: q.v + v }, C);
      if (q.s) { if (h < menos) { menos = h; donde = z + ':' + G.key + ' ' + q.k; } if (h < LIBRE - 0.15) malas.push(`${z}:${G.key} ${q.k} a ${h.toFixed(2)} m`); } else if (q.k === 'isla' && h < 0.9) islas.push(z + ':' + G.key);
    }
    // la calle de la portada pasa por dentro del pórtico, y las piezas no se fueron lejos
    if (Math.abs(c) > Q.w / 2 || Math.abs(v) > 14) quedan.push(z + ':' + G.key);
    for (const s of solidosGarita(G, m)) if (!s.p.every(Number.isFinite) || Math.hypot(s.x - G.x, s.z - G.z) > 45) quedan.push(z + ':' + G.key + ' ' + s.k);
  }
}
ve(n > 480, `hay ${n} entradas con garita`);
ve(!malas.length, `ninguna pieza sólida a menos de ${LIBRE} m del centro de un carril (la más cercana, ${donde}: ${menos.toFixed(2)} m)${malas.length ? ': ' + malas.slice(0, 8).join('; ') : ''}`);
ve(!islas.length, `ninguna isla de plumas encima de un carril ${islas.slice(0, 8)}`);
ve(!quedan.length, `cada portada sigue en su entrada ${quedan.slice(0, 8)}`);
const G = P.celeste.egates.find((q) => q.key === 'estribor'), s = solidosGarita(G, 'madera').find((q) => q.k === 'g');
ve(!!s && !!G.aj, 'la garita de Estribor está puesta en su sitio nuevo');
const D = acomodarArcos(P).filter((o) => o.antes < LIBRE - 0.15);
ve(!D.length, `los arcos de Durán no tienen un pilar en la calle que cruza ${D.map((o) => o.n)}`);
process.exit(mal ? 1 : 0);
