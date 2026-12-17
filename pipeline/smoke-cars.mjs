// Prueba de los modelos de carros (corre en GitHub Actions, con three instalado): que todos se armen
// sin NaN, cuántos triángulos tiene cada uno, que blanco, negro, gris y plateado sean 60 % o más,
// que los eléctricos aceleren más rápido y que las geometrías se liberen al quitar carros.
// node pipeline/smoke-cars.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
await import('three');
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { MODELS, randomModelType, releaseCarMesh, carModelStats, modelLabel } = await import('../src/carmodels.js');

let bad = 0;
const fail = (m) => { console.error('MAL:', m); bad++; };
const world = { blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
console.log('modelos:', MODELS.length, '· eléctricos:', MODELS.filter((m) => m.ev).length);
if (MODELS.length !== 53) fail('faltan modelos del listado (deberían ser 53)');
if (MODELS.filter((m) => m.ev).length !== 16) fail('deberían ser 16 eléctricos');

// todos se arman, tamaño razonable
let maxTri = 0, maxName = '';
for (const m of MODELS) for (const t of [m.id, m.id + '_tx']) {
  if (!CAR_TYPES[t]) continue;
  const v = new Vehicle(world, t, 0, 0, 0);
  const g = v.mesh.userData.body.geometry;
  const pos = g.attributes.position.array;
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) { fail(t + ' con NaN'); break; }
  g.computeBoundingBox();
  const bb = g.boundingBox, len = bb.max.x - bb.min.x, wid = bb.max.z - bb.min.z, hi = bb.max.y;
  if (Math.abs(len - m.L) > 0.35 || Math.abs(wid - m.W) > 0.4 || Math.abs(hi - m.H) > 0.35) fail(`${m.name}: medidas ${len.toFixed(2)}×${wid.toFixed(2)}×${hi.toFixed(2)} lejos de ${m.L}×${m.W}×${m.H}`);
  const tri = (g.index ? g.index.count : pos.length / 3) / 3;
  if (tri > maxTri) { maxTri = tri; maxName = m.name; }
  if (!modelLabel(v)) fail(t + ' sin etiqueta');
  releaseCarMesh(v);
}
console.log('triángulos del carro más pesado:', maxTri, '(' + maxName + ')');
// Con faros, parrilla, calaveras y aros propios de cada modelo, un carro pesa alrededor de mil
// triángulos: con unos 30 carros cerca son ~36 mil, poco al lado de la ciudad (más de un millón).
if (maxTri > 1200) fail('un carro tiene demasiados triángulos para el celular');

// colores
const N = 3000, neutral = new Set(['#f3f3f0', '#16181b', '#6d7378', '#b9bec3']);
let nn = 0, taxis = 0, evs = 0;
for (let i = 0; i < N; i++) {
  const t = randomModelType(0.25);
  const v = new Vehicle(world, t, 0, 0, 0);
  const key = v.mesh.userData.body.userData.key;
  if (CAR_TYPES[t].taxi) taxis++;
  else { if ([...neutral].some((c) => key.endsWith(c))) nn++; if (CAR_TYPES[t].ev) evs++; }
  releaseCarMesh(v);
}
const share = nn / (N - taxis);
console.log(`colores neutros ${(share * 100).toFixed(0)} % · taxis ${(taxis / N * 100).toFixed(0)} % · eléctricos ${(evs / (N - taxis) * 100).toFixed(0)} % de los particulares`);
if (share < 0.6) fail('blanco, negro, gris y plateado no llegan al 60 %');
const st = carModelStats();
console.log('geometrías guardadas después de 3000 carros:', st.geos);
if (st.geos > 120) fail('las geometrías no se liberan');

// aceleración de 0 a 100 km/h con el acelerador a fondo
function zeroTo100(type) {
  const v = new Vehicle(world, type, 0, 0, 0);
  let t = 0;
  while (v.speed < 27.8 && t < 30) { v.drive(1 / 60, 1, 0, false); t += 1 / 60; }
  releaseCarMesh(v);
  return t;
}
const rows = ['m_byd_seal', 'm_byd_yuan_plus', 'm_dongfeng_nammi', 'm_kia_picanto', 'm_chevrolet_aveo', 'm_toyota_hilux', 'm_ford_f_150', 'm_mazda_3']
  .map((t) => [CAR_TYPES[t].model.name, zeroTo100(t)]);
for (const [n, t] of rows) console.log(`  0-100 km/h ${n}: ${t.toFixed(1)} s`);
const ev = rows.filter(([n]) => /BYD|Dongfeng Nammi/.test(n)).map((r) => r[1]);
const ice = rows.filter(([n]) => !/BYD|Dongfeng Nammi/.test(n)).map((r) => r[1]);
if (Math.max(...ev) >= Math.min(...ice)) fail('algún eléctrico no acelera más que todos los de combustión');
// el carro propio del personaje: Deepal S05 eléctrico en Mercury Silver
{
  const { MERCURY_SILVER } = await import('../src/carmodels.js');
  const t = CAR_TYPES.propio;
  if (!t || t.model.name !== 'Deepal S05') fail('el carro propio no es el Deepal S05');
  else {
    if (!t.ev || !t.snd.ev) fail('el Deepal S05 propio no es eléctrico');
    const v = new Vehicle(world, 'propio', 0, 0, 0);
    if (!v.mesh.userData.body.userData.key.includes(MERCURY_SILVER)) fail('el Deepal S05 propio no sale en Mercury Silver');
    const lab = modelLabel(v);
    console.log(`carro propio: ${lab.name} · ${MERCURY_SILVER}`);
    releaseCarMesh(v);
  }
}
if (bad) process.exit(1);
console.log('carros: bien');
