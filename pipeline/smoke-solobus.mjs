// Prueba del «SOLO BUS» de las estaciones de la Metrovía: cada marca de src/solobus.js, puesta sobre las calles tal como
// las pinta el juego, va al centro del carril del bus, no pisa líneas, cebras, parterres ni andenes, queda sobre el asfalto (también en ladera), y se lee en el
// sentido en que llega el bus. También avisa si la tabla quedó vieja (node pipeline/genera-solobus.mjs la rehace).
// node pipeline/smoke-solobus.mjs
import { S, lados, marco, sitio, mide, despegue } from './solobus.mjs';
import { SOLO_BUS } from '../src/solobus.js';

const CORRIDA = 0.15; // metros que se puede apartar del centro del carril
let fallas = 0, marcas = 0, peor = 0;
const mal = (s, t) => { fallas++; console.log(`FALLA ${s.n} (${s.x}, ${s.z}): ${t}`); };
const quedan = new Set(Object.keys(SOLO_BUS));
for (const s of S) {
  const k = `${s.x},${s.z}`, hay = (SOLO_BUS[k] || []).slice(), L = lados(s);
  quedan.delete(k);
  for (const l of L) {
    const m = marco(s, l), i = hay.findIndex((q) => m.UV(q[0], q[1])[1] > 0), r = sitio(s, l);
    if (i < 0) { if (!r.no) mal(s, `le falta la marca del lado ${l.sd}`); continue; }
    const [x, z, a, h] = hay.splice(i, 1)[0], q = mide(s, l, x, z, a);
    marcas++;
    if (r.no || Math.hypot(...m.UV(x, z).map((c, j) => c - [r.u, r.v][j])) > 0.3) mal(s, `la tabla quedó vieja en el lado ${l.sd}: correr node pipeline/genera-solobus.mjs`);
    if (q.e > CORRIDA) mal(s, `la marca del lado ${l.sd} está a ${q.e.toFixed(2)} m del centro del carril`);
    if (q.pisa.length) mal(s, `la marca del lado ${l.sd} pisa: ${q.pisa.join(', ')}`);
    const [lo, hi] = despegue(x, z, a, h);
    if (lo < 0.008) mal(s, `el asfalto tapa la marca del lado ${l.sd} (${(lo * 100).toFixed(1)} cm)`);
    if (hi > 0.09) mal(s, `la marca del lado ${l.sd} queda en el aire (${(hi * 100).toFixed(1)} cm)`);
    peor = Math.max(peor, hi);
    if (Math.abs(q.g) > 0.35 || q.d < 3) mal(s, `la marca del lado ${l.sd} no se lee al llegar a la estación`);
  }
  if (hay.length) mal(s, 'tiene marcas de más');
}
for (const k of quedan) { fallas++; console.log(`FALLA la tabla tiene una estación que ya no está ahí: ${k}`); }
console.log(`${marcas} marcas revisadas, ${fallas} fallas; la que más se despega del asfalto, ${(peor * 100).toFixed(1)} cm`);
process.exit(fallas ? 1 : 0);
