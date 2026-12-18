// Prueba rápida del agua y el manglar (water.js, shore.json) en Node, con three instalado.
// Uso: node pipeline/smoke-water.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { makeMangroveGeos, mangroveAlong, MANGROVE_STRIDE, ShoreBuilder, makeLampReflections, makeLechuguinGeo, Drift } from '../src/water.js';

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

// 7. lechuguines: balsa liviana que flota al ras del agua y baja con la corriente
const lg = makeLechuguinGeo();
lg.computeBoundingBox();
ok(noNaN(lg) && lg.index.count / 3 <= 500, `lechuguín: ${lg.index.count / 3} triángulos (máx 500)`);
ok(lg.boundingBox.min.y > -0.2 && lg.boundingBox.max.y < 1.5, `lechuguín: alto ${lg.boundingBox.min.y.toFixed(2)}..${lg.boundingBox.max.y.toFixed(2)} m`);
{
  // río recto de 400 m de ancho que corre de norte (z = -3000) a sur (z = 3000)
  const fakeWorld = { mat: { tree: new THREE.MeshLambertMaterial({ vertexColors: true }) } };
  const scene = { add() {} };
  const d = new Drift(fakeWorld, scene, [{ p: [-200, -3000, 200, -3000, 200, 3000, -200, 3000] }]);
  d.update(0.016, 0, 0, 0, 2);
  const on = () => d.items.filter((it) => it.on);
  const n0 = on().length;
  ok(n0 >= 30, `lechuguines en el río: ${n0} de ${d.max}`);
  const start = new Map(on().map((it) => [it, [it.z, it.gen]]));
  for (let k = 0; k < 600; k++) d.update(0.05, 0, 0, k * 0.05, 2); // 30 s
  // (las que se fueron lejos se reponen; se miden las que siguen siendo las mismas)
  const kept = on().filter((it) => start.has(it) && start.get(it)[1] === it.gen);
  const dz = kept.reduce((a, it) => a + it.z - start.get(it)[0], 0) / Math.max(1, kept.length);
  ok(kept.length > 5 && dz > 10, `bajan con la corriente: ${dz.toFixed(1)} m en 30 s (${kept.length} balsas)`);
  ok(on().every((it) => Math.abs(it.x) < 200), 'siguen dentro del río');
  const d2 = new Drift(fakeWorld, scene, [{ p: [-200, -3000, 200, -3000, 200, 3000, -200, 3000] }]);
  d2.update(0.016, 5000, 0, 0, 2);
  ok(!d2.mesh.visible, 'lejos del río no se dibujan');
}

if (fail) { console.error(`${fail} fallas`); process.exit(1); }
console.log('todo bien');
