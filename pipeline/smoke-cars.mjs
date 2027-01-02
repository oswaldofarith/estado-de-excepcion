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
if (MODELS.length !== 78) fail('el listado no cuadra (deberían ser 78, con el Aymesa Cóndor, la Ford F-350, las tres Hino Dutro, el Jeep CJ-5 V8, la Chevrolet Blazer K5, la Chevrolet C10 Silverado, las tres Datsun 1200, el Chevrolet Impala 64, el Toyota Land Cruiser FJ40, el Ford Mustang GT, el Lada Niva, la Ford F-600, la chiva fiestera, las tres Chevrolet Kodiak, los dos Chevrolet Vitara, los dos Suzuki Forsa 1, el Hyundai Ioniq 5 y el híbrido, el Ceibo Chongón, la Dongfeng Z9, la Aymesa Andino, la Kia Pregio, la SWM G01 y el VW Escarabajo)');
if (MODELS.filter((m) => m.ev).length !== 17) fail('deberían ser 17 eléctricos');
for (const n of ['Hyundai Ioniq 5', 'Hyundai Sonata', 'Ceibo Chongón']) if (!MODELS.some((m) => m.name === n)) fail('falta el ' + n);

// todos se arman, tamaño razonable
const HEROES = ['Deepal S05', 'Haval H6', 'Hyundai Sonata', 'Hyundai Ioniq 5'];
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
  // los cuatro con más detalle (el carro del personaje, el H6, el Sonata y el Ioniq 5) pueden pesar más
  if (HEROES.includes(m.name)) { if (!t.endsWith('_tx')) console.log(`${m.name}: ${tri} triángulos de cerca`); if (tri > 2700) fail(m.name + ' pesa demasiado aun con su detalle extra'); }
  else if (tri > maxTri) { maxTri = tri; maxName = m.name; }
  if (!modelLabel(v)) fail(t + ' sin etiqueta');
  releaseCarMesh(v);
}
console.log('triángulos del carro más pesado:', maxTri, '(' + maxName + ')');
// laca (carpaint.js): cada vértice con su brillo; la pintura negra brilla más que todo, las llantas nada
{
  const { buildCarBody } = await import('../src/carbody.js');
  for (const m of MODELS.slice(0, 54)) for (const far of [false, true]) {
    const g = buildCarBody(m, '#16181b', false, undefined, far), a = g.attributes.gloss;
    if (!a || a.count !== g.attributes.position.count) { fail(m.name + ' sin brillo por vértice'); g.dispose(); continue; }
    let hi = 0, zero = 0;
    for (let i = 0; i < a.count; i++) { const v = a.getX(i); if (!Number.isFinite(v)) { fail(m.name + ' brillo NaN'); break; } if (v >= 1.1) hi++; if (v === 0) zero++; }
    if (!hi) fail(m.name + (far ? ' de lejos' : '') + ': la pintura negra no quedó con brillo');
    if (!zero) fail(m.name + (far ? ' de lejos' : '') + ': las llantas brillan');
    g.dispose();
  }
  console.log('laca: brillo por vértice en todos los modelos (negro brilla, llantas mate)');
}
// Con faros, parrilla, calaveras y aros propios de cada modelo, un carro pesa alrededor de mil
// triángulos: con unos 30 carros cerca son ~36 mil, poco al lado de la ciudad (más de un millón).
// Con el casco por secciones (trompa redondeada, guardafangos, cabina con sus vidrios) el de cerca
// llega a ~1700; los que están a más de 70 m usan la versión liviana, de pocos cientos.
if (maxTri > 1900) fail('un carro tiene demasiados triángulos para el celular');
{
  const { buildCarBody } = await import('../src/carbody.js');
  const { updateCarLods } = await import('../src/carmodels.js');
  let maxFar = 0, farName = '';
  for (const m of MODELS) {
    const g = buildCarBody(m, '#f3f3f0', false, undefined, true);
    const pos = g.attributes.position.array;
    for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) { fail(m.name + ' de lejos con NaN'); break; }
    const tri = g.index.count / 3;
    if (tri > maxFar) { maxFar = tri; farName = m.name; }
    g.dispose();
  }
  console.log('triángulos de lejos, el más pesado:', maxFar, '(' + farName + ')');
  if (maxFar > 520) fail('la versión de lejos pesa demasiado');
  // un carro lejos cambia a la versión liviana y vuelve al acercarse
  const v = new Vehicle(world, 'm_kia_sportage', 0, 0, 0);
  const body = v.mesh.userData.body, near = body.geometry;
  updateCarLods([v], 200, 0);
  if (body.geometry === near) fail('el carro lejano no cambia a la versión liviana');
  const farTri = body.geometry.index.count / 3, nearTri = near.index.count / 3;
  updateCarLods([v], 10, 0);
  if (body.geometry !== near) fail('el carro no vuelve a la versión de cerca');
  console.log(`Sportage: ${nearTri} triángulos de cerca, ${farTri} de lejos`);
  releaseCarMesh(v);
}

// colores
// neutro es cualquier blanco, negro, gris o plateado, también los que un modelo trae en sus propios tonos: casi sin color
const N = 12000, neutro = (key) => { const h = /#([0-9a-f]{6})$/.exec(key); if (!h) return false; const c = [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c) <= 12; };
let nn = 0, taxis = 0, epoca = 0, evs = 0, chongon = 0;
for (let i = 0; i < N; i++) {
  const t = randomModelType(0.25);
  const v = new Vehicle(world, t, 0, 0, 0);
  const key = v.mesh.userData.body.userData.key;
  if (t === 'm_ceibo_chongon') chongon++;
  if (t === 'm_vw_escarabajo') epoca++; // sale a propósito en sus colores de los sesenta: no entra en la cuenta de neutros
  if (CAR_TYPES[t].taxi) taxis++;
  else { if (t !== 'm_vw_escarabajo' && neutro(key)) nn++; if (CAR_TYPES[t].ev) evs++; }
  releaseCarMesh(v);
}
const share = nn / (N - taxis - epoca);
console.log(`colores neutros ${(share * 100).toFixed(0)} % · taxis ${(taxis / N * 100).toFixed(0)} % · eléctricos ${(evs / (N - taxis) * 100).toFixed(0)} % de los particulares`);
if (share < 0.6) fail('blanco, negro, gris y plateado no llegan al 60 %');
// la Ceibo Chongón (diseño propio, pipeline/ceibo-chongon.mjs) sale en la calle, pero poco
console.log(`Ceibo Chongón: ${chongon} de ${N} carros`);
if (!chongon || chongon > N * 0.08) fail('la Ceibo Chongón debería salir en el tráfico, y poco');
if (!CAR_TYPES.m_ceibo_chongon || CAR_TYPES.m_ceibo_chongon.model.name !== 'Ceibo Chongón') fail('falta el tipo m_ceibo_chongon');
const st = carModelStats();
console.log('geometrías guardadas después de tantos carros:', st.geos);
if (st.geos > 120) fail('las geometrías no se liberan');

// aceleración de 0 a 100 km/h con el acelerador a fondo
function zeroTo100(type) {
  const v = new Vehicle(world, type, 0, 0, 0);
  let t = 0;
  while (v.speed < 27.8 && t < 30) { v.drive(1 / 60, 1, 0, false); t += 1 / 60; }
  releaseCarMesh(v);
  return t;
}
const rows = ['m_byd_seal', 'm_byd_yuan_plus', 'm_dongfeng_nammi', 'm_chevrolet_spark', 'm_chevrolet_aveo', 'm_toyota_hilux', 'm_ford_f_150', 'm_mazda_3']
  .map((t) => [CAR_TYPES[t].model.name, zeroTo100(t)]);
for (const [n, t] of rows) console.log(`  0-100 km/h ${n}: ${t.toFixed(1)} s`);
const ev = rows.filter(([n]) => /BYD|Dongfeng Nammi/.test(n)).map((r) => r[1]);
const ice = rows.filter(([n]) => !/BYD|Dongfeng Nammi/.test(n)).map((r) => r[1]);
if (Math.max(...ev) >= Math.min(...ice)) fail('algún eléctrico no acelera más que todos los de combustión');
// el carro propio del personaje: el Deepal S05 (con su propio tipo, aparte del de la calle), eléctrico y plateado; no sale en el tráfico
{
  const { MERCURY_SILVER } = await import('../src/carmodels.js');
  const t = CAR_TYPES.propio;
  if (MODELS.some((m) => m.id === 'm_deepal_propio')) fail('el Deepal propio no debería salir en el tráfico');
  if (!t || t.model.name !== 'Deepal S05') fail('el carro propio no es el Deepal S05');
  else {
    if (!t.ev || !t.snd.ev) fail('el Deepal S05 propio no es eléctrico');
    const v = new Vehicle(world, 'propio', 0, 0, 0);
    if (!v.mesh.userData.body.userData.key.includes(MERCURY_SILVER)) fail('el Deepal S05 propio no sale plateado');
    const lab = modelLabel(v);
    console.log(`carro propio: ${lab.name} · ${MERCURY_SILVER}`);
    releaseCarMesh(v);
  }
}
// el recolector de basura (al estilo de Urvaseo): se arma, mide lo que debe y se para a recoger
{
  const { garbageTarget } = await import('../src/garbage.js');
  const v = new Vehicle(world, 'basura', 0, 0, 0);
  const g = v.mesh.userData.body.geometry, pos = g.attributes.position.array;
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) { fail('recolector con NaN'); break; }
  g.computeBoundingBox();
  const bb = g.boundingBox, len = bb.max.x - bb.min.x, wid = bb.max.z - bb.min.z;
  const tri = (g.index ? g.index.count : pos.length / 3) / 3;
  console.log(`recolector: ${len.toFixed(1)}×${wid.toFixed(1)}×${bb.max.y.toFixed(1)} m · ${tri} triángulos · ${modelLabel(v).name}`);
  if (len < 8.5 || len > 10 || wid < 2.4 || wid > 3.1 || bb.max.y < 3.3 || bb.max.y > 3.9) fail('el recolector no tiene tamaño de camión');
  if (tri > 3000) fail('el recolector tiene demasiados triángulos');
  if (!v.mesh.userData.beacon) fail('el recolector no tiene baliza');
  // anda despacio por la calle de barrio, se para unos segundos y sigue
  v.ai = { edge: { major: false }, speed: 6 };
  let stops = 0, stopped = 0, maxSp = 0, was = false;
  for (let t = 0; t < 120; t += 0.1) {
    const want = garbageTarget(v, 0.1, 30, 9.5);
    v.ai.speed += Math.max(-1.4, Math.min(0.6, want - v.ai.speed));
    if (v.ai.speed < 0) v.ai.speed = 0;
    maxSp = Math.max(maxSp, v.ai.speed);
    const now = v.ai.pick > 0;
    if (now && !was) stops++;
    if (now) stopped += 0.1;
    was = now;
  }
  console.log(`recolector en 2 min: ${stops} paradas, ${stopped.toFixed(0)} s parado, hasta ${(maxSp * 3.6).toFixed(0)} km/h`);
  if (stops < 2 || stops > 8) fail('el recolector no para a recoger como debe');
  if (maxSp > 7) fail('el recolector va muy rápido por el barrio');
  releaseCarMesh(v);
}
if (bad) process.exit(1);
console.log('carros: bien');
