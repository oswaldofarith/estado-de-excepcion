// Prueba rápida del agua y el manglar (water.js, shore.json) en Node, con three instalado.
// Uso: node pipeline/smoke-water.mjs
import fs from 'node:fs';
import { makeMangroveGeos, mangroveAlong, MANGROVE_STRIDE, ShoreBuilder, makeLampReflections } from '../src/water.js';

let fail = 0;
const ok = (c, msg) => { console.log((c ? 'bien  ' : 'FALLA ') + msg); if (!c) fail++; };
const noNaN = (g) => [...g.attributes.position.array].every(Number.isFinite);

// 1. modelos del manglar: sin NaN y livianos (son muchos)
const geos = makeMangroveGeos();
geos.forEach((g, i) => {
  const tris = g.index.count / 3;
  ok(noNaN(g), `manglar ${i}: sin NaN`);
  ok(tris <= 400, `manglar ${i}: ${tris} triángulos (máx 400)`);
  g.computeBoundingBox();
  const b = g.boundingBox;
  ok(b.min.y > -0.3 && b.max.y < 10, `manglar ${i}: alto ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)} m`);
});
// las raíces del mangle de orilla llegan al agua (y ~ 0)
geos[0].computeBoundingBox();
ok(geos[0].boundingBox.min.y < 0.1, 'las raíces del mangle de orilla tocan el agua');

// 2. puntos a lo largo de una orilla recta: los mojados del lado del agua, los secos del lado de tierra
const out = [];
mangroveAlong(out, 0, 0, 200, 0, 0, 1, true); // agua hacia +z
let wet = 0, dry = 0, bad = 0;
for (let k = 0; k < out.length; k += MANGROVE_STRIDE) {
  const z = out[k + 1], w = out[k + 3];
  if (w) { wet++; if (z <= 0) bad++; } else { dry++; if (z >= 0) bad++; }
}
ok(bad === 0, `orilla natural: ${wet} en el agua, ${dry} en tierra, ${bad} del lado equivocado`);
ok(wet >= 30 && wet <= 50, `densidad en el agua ${wet} por 200 m`);
const urb = [];
mangroveAlong(urb, 0, 0, 200, 0, 0, 1, false);
let urbDry = 0;
for (let k = 0; k < urb.length; k += MANGROVE_STRIDE) if (!urb[k + 3]) urbDry++;
ok(urbDry === 0, 'orilla con casas: manglar solo en el agua');

// 3. franja de orilla
const sb = new ShoreBuilder();
sb.add(0, 0, 10, 0, [0, 1], [0, 1], 6, 1, 0.5);
const m = sb.build();
ok(m && m.geometry.attributes.aShore.count === 4 && noNaN(m.geometry), 'franja de orilla armada');
ok(new ShoreBuilder().build() === null, 'franja vacía no crea malla');

// 4. reflejos de faroles
const lr = makeLampReflections([[0, 0, 0, 1], [24, 0, 0, 1]]);
ok(lr && lr.count === 2, 'reflejos de faroles');

// 5. shore.json coincide con water.json
const water = JSON.parse(fs.readFileSync('public/data/water.json'));
const shore = JSON.parse(fs.readFileSync('public/data/shore.json'));
let match = 0, spans = 0, badSpan = 0;
for (const p of shore.polys) {
  const w = water[p.i];
  if (w && w.p.length / 2 === p.c) match++;
  for (let k = 0; k < p.s.length; k += 3) { spans++; if (!(p.s[k] < p.c && p.s[k + 1] >= 0 && p.s[k + 2] <= 1 && p.s[k + 1] < p.s[k + 2])) badSpan++; }
}
ok(match === shore.polys.length, `shore.json: ${match}/${shore.polys.length} polígonos coinciden con water.json (si no, correr node pipeline/build-shore.mjs)`);
ok(badSpan === 0 && spans > 100, `shore.json: ${spans} tramos naturales válidos`);
ok(shore.polys.some((p) => p.n === 'Río Daule' && p.s.length) && shore.polys.some((p) => p.n === 'Río Guayas' && p.s.length), 'el Daule y el Guayas tienen orilla natural');

// 6. no hay lanchas nuevas: water.js no arma barcos
const src = fs.readFileSync('src/water.js', 'utf8');
ok(!/lancha|boat|barco/i.test(src.replace(/no hay lanchas|sin lanchas/gi, '')), 'water.js no agrega lanchas');

if (fail) { console.error(`${fail} fallas`); process.exit(1); }
console.log('todo bien');
