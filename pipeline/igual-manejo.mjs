// ¿Cada tipo de vehículo maneja igual que en otra copia del juego? Compara lo que sale de actors.js y rapierfisica.js; los
// que tienen manejo propio (`man`) y los nuevos solo se nombran.  node pipeline/igual-manejo.mjs /ruta/a/la/otra/copia
import { pathToFileURL } from 'node:url';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
const lee = async (base) => {
  const { CAR_TYPES, handling } = await import(new URL('src/actors.js', base)), { specDe } = await import(new URL('src/rapierfisica.js', base));
  await import(new URL('src/carmodels.js', base));
  return Object.fromEntries(Object.entries(CAR_TYPES).map(([id, t]) => { const h = handling(t); return [id, { man: t.man, v: { t: [t.max, t.acc, t.grip, t.turn, t.mass], h, s: t.L ? specDe(t, h) : null } }]; }));
};
const aqui = await lee(new URL('../', import.meta.url)), otra = await lee(pathToFileURL(process.argv[2].replace(/\/?$/, '/')));
let mal = 0, n = 0; const propios = [];
for (const [id, a] of Object.entries(aqui)) {
  const b = otra[id];
  if (!b || a.man) { propios.push(id + (b ? '' : ' (nuevo)')); continue; }
  n++;
  // solo lo que ya existía allá: los campos que se agregan no cuentan
  const dif = ['t', 'h', 's'].flatMap((k) => Object.keys(b.v[k] || {}).filter((q) => JSON.stringify(b.v[k][q]) !== JSON.stringify(a.v[k][q])).map((q) => k + '.' + q));
  if (dif.length) { mal++; console.log(`MAL   ${id}: ${dif.join(', ')}`); }
}
console.log(`${n} tipos iguales a comparar, ${mal} distintos; propios: ${propios.join(', ') || 'ninguno'}`);
process.exit(mal ? 1 : 0);
