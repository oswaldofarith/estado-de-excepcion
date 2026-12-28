// Prueba de la vida de la ciudad (corre en GitHub Actions, con three instalado): una avenida con
// tres estaciones de la Metrovía, calles transversales y un parque. Simula dos minutos y revisa que
// los buses paren junto a los andenes, que haya gente en andenes, veredas y parque, que nadie
// quede con posiciones NaN y que la multitud de instancias cuadre con las listas de peatones.
// node pipeline/smoke-life.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const THREE = await import('three');
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const { DECK_H, andenDoors } = await import('../src/metrovia.js');
const { registerStop } = await import('../src/stops.js');
const { Crowd, randomLook } = await import('../src/crowd.js');

// --- ciudad de prueba ---
// avenida con dos calzadas de un solo sentido (como en OpenStreetMap) y las estaciones en el parterre
const roads = [{ t: 'primary', w: 8, n: 'Avenida', o: 1, p: [] }, { t: 'primary', w: 8, n: 'Avenida', o: 1, p: [] }];
for (let x = -700; x <= 700; x += 20) { roads[0].p.push(x, 7); roads[1].p.push(-x, -7); }
// (las calles transversales no pasan por las estaciones)
for (let x = -660; x <= 660; x += 120) roads.push({ t: 'residential', w: 8, n: 'Calle', p: [x, -300, x, -150, x, -7, x, 7, x, 150, x, 300] });
for (const z of [-300, 300]) { const r = { t: 'residential', w: 8, n: 'Calle', p: [] }; for (let x = -660; x <= 660; x += 120) r.p.push(x, z); roads.push(r); }
roads.push({ t: 'footway', w: 2, p: [-60, 40, 60, 40, 60, 120] });
addRoads('test', roads);
const park = { k: 'park', m: 1, p: [-110, 30, -30, 30, -30, 110, -110, 110] };
const plaza = { k: 'plaza', m: 1, p: [30, -40, 90, -40, 90, -100, 30, -100] };
const world = {
  chunks: new Map([['test', { state: 'built', data: { areas: [park, plaza] } }]]),
  blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null,
};
// estaciones en el parterre central, con puertas a los dos lados
const metro = [-240, 0, 240].map((x, i) => ({ n: 'Prueba ' + i, x, z: 0, a: 0, l: 30, w: 5, d: 3, s: 1 }));
const scene = new THREE.Scene();
const daynight = { hour: 10 };
// dos recorridos de troncal por la avenida, uno en cada sentido, que paran en las tres estaciones
const east = [], west = [];
for (let x = -700; x <= 700; x += 25) east.push(x, 7);
for (let x = 700; x >= -700; x -= 25) west.push(x, -7);
const metroRoutes = [{ ref: 'T2', name: 'Prueba este', st: [0, 1, 2], p: east }, { ref: 'T1', name: 'Prueba oeste', st: [0, 1, 2], p: west }];
const traffic = new Traffic(scene, world, { cars: 22, peds: 40, park: 26, metroBuses: 4, lowSpec: false, daynight, metro, metroRoutes, metroHeadway: 60 });
// (en esta primera parte pasa un bus cada minuto para ver muchas paradas; la frecuencia real se prueba al final)
const player = { pos: { x: 0, z: 40 }, vehicle: null };
// dos paradas de bus en la vereda norte de la avenida, lejos de los cruces (como las pone streets.js)
for (const x of [-120, 120]) registerStop(x, 0.15, 12.05, 1, 0, 0, 1); // a media cuadra, como en streets.js
let maxStops = 0, maxSeated = 0;

let bad = 0;
const fail = (m) => { console.error('MAL:', m); bad++; };
const dt = 1 / 30;
let artic = 0, bien = 0; // paradas del articulado, y las que quedaron con sus puertas frente a las del andén
let docks = 0, maxDocked = 0, maxWaiting = 0, maxPark = 0, maxPeds = 0, maxBuses = 0, maxCars = 0;
const seen = new Set();
let worst = 0, total = 0;
const routed = new Set(), types = new Set();
let offRoute = 0, wrongWay = 0, maxStuck = 0, told = 0;
const t0 = performance.now();
for (let k = 0; k < 30 * 120; k++) {
  // el jugador camina despacio por la avenida para que entren y salgan cosas del radio
  player.pos.x = Math.sin(k / 3000) * 120;
  const a = performance.now();
  traffic.update(dt, player);
  const ms = performance.now() - a;
  total += ms; worst = Math.max(worst, ms);
  const st = traffic.stats();
  maxDocked = Math.max(maxDocked, st.docked); maxWaiting = Math.max(maxWaiting, st.waiting);
  maxPark = Math.max(maxPark, st.park); maxPeds = Math.max(maxPeds, st.peds); maxBuses = Math.max(maxBuses, st.buses); maxCars = Math.max(maxCars, st.cars);
  for (const b of traffic.life.buses) {
    const D = b.dock;
    if (b.route) {
      routed.add(b.id); types.add(b.type);
      // nunca se sale de su calzada; tras una parada vuelve al centro de a poco
      if (D.st === 'cruise' && Math.abs(b.pos.x) < 680) {
        const q = Math.abs(Math.abs(b.pos.z) - 7);
        if (q > 4.2 && offRoute <= 4.2) console.log(`fuera de su calzada: ${b.type} en (${b.pos.x.toFixed(1)}, ${b.pos.z.toFixed(1)}) rumbo ${(b.heading * 57.3).toFixed(0)}°, segundo ${(k * dt).toFixed(0)}`);
        offRoute = Math.max(offRoute, q);
      }
      maxStuck = Math.max(maxStuck, b.ai.stuck);
      if (b.ai.stuck > 9 && !told++) {
        const near = traffic.vehicles.filter((o) => o !== b && Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z) < 30)
          .map((o) => `${o.type} (${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(1)}) v ${o.ai ? o.ai.speed.toFixed(1) : '-'} rumbo ${(o.heading * 57.3).toFixed(0)}° ${o.ai ? 'parado ' + o.ai.stuck.toFixed(1) : ''} ${o.dock ? o.dock.st : ''}`);
        console.log(`atascado: ${b.type} ${b.route.r.name} en (${b.pos.x.toFixed(1)}, ${b.pos.z.toFixed(1)}) ${D.st} rumbo ${(b.heading * 57.3).toFixed(0)}° frena por ${b.ai.blk ? (b.ai.blk.type || (b.ai.blk === player ? 'jugador' : 'peatón ' + JSON.stringify({ x: b.ai.blk.pos.x.toFixed(1), z: b.ai.blk.pos.z.toFixed(1), side: b.ai.blk.side, flee: b.ai.blk.flee }))) : 'nada'}; cerca: ${near.join(' | ')}`);
      }
      if (Math.cos(b.heading) * (b.route.r.name === 'Prueba este' ? 1 : -1) < -0.5) wrongWay++;
    }
    if (D.st === 'dwell' && !seen.has(b.id + ':' + D.s.i + ':' + Math.floor(k / 600))) {
      seen.add(b.id + ':' + D.s.i + ':' + Math.floor(k / 600));
      if (D.t > 5.9) {
        docks++;
        const s = D.s, ox = b.pos.x - s.x, oz = b.pos.z - s.z;
        const lat = ox * -s.uz + oz * s.ux, along = (ox * s.ux + oz * s.uz) * D.dir;
        const want = D.sd * (s.w / 2 + 1.5);
        console.log(`bus en ${s.n}: a lo largo ${along.toFixed(1)} m, de lado ${lat.toFixed(2)} m (ideal ${want.toFixed(2)}), rumbo ${(b.heading * 57.3).toFixed(0)}°`);
        // el articulado busca que sus puertas queden frente a las del andén; los demás paran un poco pasado el centro
        const P = b.t.puertas, frente = (a) => P.filter((x) => andenDoors(s.l).some((u) => Math.abs(u * D.dir - a - x) < 1.3)).length;
        if (P) { artic++; if (frente(along) >= 2) bien++; else console.log(`  (el articulado quedó con ${frente(along)} puertas frente a las del andén)`); }
        // si algo lo frenó al llegar puede quedar hasta 2,5 m corto
        const cerca = P ? [0, 0.5, 1, 1.5, 2, 2.5].some((d) => frente(along + d) >= 2) : Math.abs(along - 3.6) <= 3;
        if (Math.abs(lat - want) > 1.2 || !cerca) fail(`el ${b.type} paró lejos del andén`);
      }
    }
  }
  // la multitud cuadra con las listas
  const L = traffic.life;
  const atStops = L.stopsOn.flatMap((st) => st.people);
  maxStops = Math.max(maxStops, atStops.length); maxSeated = Math.max(maxSeated, atStops.filter((p) => p.seat && !p.path).length);
  const listed = traffic.peds.length + L.park.length + L.walkers.length + L.stations.reduce((n, s) => n + s.waiting.length, 0) + atStops.length;
  if (listed !== traffic.crowd.n) { fail(`multitud ${traffic.crowd.n} ≠ personas listadas ${listed} (cuadro ${k})`); break; }
  const all = [...traffic.peds, ...L.park, ...L.walkers, ...L.stations.flatMap((s) => s.waiting), ...atStops];
  const idx = new Set(all.map((p) => p.h.i));
  if (idx.size !== all.length || [...idx].some((i) => i < 0 || i >= traffic.crowd.n)) { fail('índices de la multitud repetidos o fuera de rango'); break; }
}
for (const [nm, mesh] of Object.entries(traffic.crowd.parts)) {
  const m = mesh.instanceMatrix.array;
  for (let i = 0; i < traffic.crowd.n * 16; i++) if (!Number.isFinite(m[i])) { fail('matriz de peatón con NaN (' + nm + ')'); break; }
}
console.log(`paradas de bus: hasta ${maxStops} personas esperando, ${maxSeated} sentadas en la banca`);
if (maxStops < 2) fail('nadie espera en las paradas de bus');
if (maxSeated < 1) fail('nadie se sienta en la banca de la parada');
for (const v of traffic.vehicles) if (!Number.isFinite(v.pos.x + v.pos.z + v.heading)) fail('vehículo con NaN');
// la gente del andén queda sobre el andén
for (const s of traffic.life.stations) for (const p of s.waiting) if (!p.path && Math.abs(p.y - DECK_H - 0.04) > 0.01) fail('persona del andén a otra altura');

console.log(`2 min simulados en ${((performance.now() - t0) / 1000).toFixed(1)} s · update ${(total / 3600).toFixed(2)} ms en promedio, ${worst.toFixed(1)} ms el peor`);
console.log(`máximos: carros ${maxCars}, buses Metrovía ${maxBuses}, buses en andén ${maxDocked}, paradas ${docks}, peatones vereda ${maxPeds}, parque ${maxPark}, esperando ${maxWaiting}`);
console.log(`buses en troncal: ${routed.size} (${[...types].join(', ')}), lo más lejos del centro de su calzada ${offRoute.toFixed(1)} m, detenido como mucho ${maxStuck.toFixed(1)} s`);
if (artic) console.log(`articulados: ${artic} paradas, ${bien} con sus puertas frente a las del andén`);
if (artic && bien < artic / 2) fail('el articulado casi nunca deja sus puertas frente a las del andén');
if (routed.size < 3) fail('casi no salieron buses por las troncales');
if (offRoute > 4.2) fail('un bus se salió de su calzada');
if (maxStuck > 20) fail('un bus de troncal se quedó atascado');
if (wrongWay) fail('un bus iba al revés de su troncal');
if (docks < 2) fail('los buses casi no pararon en las estaciones');
if (maxWaiting < 3) fail('nadie espera en los andenes');
if (maxPark < 4) fail('el parque está vacío');
if (maxPeds < 10) fail('pocas personas en las veredas');
if (maxCars < 8) fail('pocos carros');
// de noche hay menos gente
daynight.hour = 3;
for (let k = 0; k < 30 * 40; k++) traffic.update(dt, player);
console.log('a las 3 de la mañana:', JSON.stringify(traffic.stats()));
if (traffic.stats().peds > 20) fail('de madrugada sigue la vereda llena');

// frecuencia real: parado junto a la estación del medio, un bus de cada sentido cada 4 minutos
daynight.hour = 10;
for (const v of traffic.vehicles.slice()) if (v.metro) traffic.removeVehicle(v);
traffic.life.headway = 240;
player.pos.x = 0; player.pos.z = 40;
const passes = { 'Prueba este': [], 'Prueba oeste': [] };
const lastX = new Map();
let sameRoute = 0;
for (let k = 0; k < 30 * 60 * 11; k++) {
  traffic.update(dt, player);
  const T = k * dt;
  const on = {};
  for (const b of traffic.life.buses) {
    if (!b.route) continue;
    const nm = b.route.r.name;
    on[nm] = (on[nm] || 0) + 1;
    const px = lastX.get(b);
    const g = b._g ||= { T0: T, x0: b.pos.x, n: 0, dw: 0, app: 0, len: 0, by: {} };
    if (b.dock.st === 'dwell') { g.dw += dt; } else {
      const w = b.ai.speed < 6 ? (b.dock.st === 'approach' ? 'arrima ' : 'calle ') + (b.ai.speed < 0.5 ? 'quieto ' : 'lento ') + (b.ai.blk && b.ai.blkT ? '' : '') + (b.ai.blk ? (b.ai.blk.type || 'peatón') : 'nada') : null;
      if (w) g.by[w] = (g.by[w] || 0) + dt;
    }
    if (b.ai.stuck > 7 && !g.dicho) { g.dicho = 1;
      const near = traffic.vehicles.filter((o) => o !== b && Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z) < 18).map((o) => `${o.type} (${o.pos.x.toFixed(1)}, ${o.pos.z.toFixed(1)}) rumbo ${(o.heading * 57.3).toFixed(0)}° v ${o.ai ? o.ai.speed.toFixed(1) : '-'} ${o.ai ? 'parado ' + o.ai.stuck.toFixed(0) + ' por ' + (o.ai.blk ? o.ai.blk.type || 'peatón' : 'nada') : ''}`);
      console.log(`LARGO ${b.type} ${nm} ${b.dock.st} (${b.pos.x.toFixed(1)}, ${b.pos.z.toFixed(1)}) rumbo ${(b.heading * 57.3).toFixed(0)}° por ${b.ai.blk ? b.ai.blk.type || 'peatón' : 'nada'}; ${near.join(' | ')}`); }
    if (px != null && (nm === 'Prueba este' ? px < 0 && b.pos.x >= 0 : px > 0 && b.pos.x <= 0)) {
      const LL = traffic.life, R = b.route, SP = 6.5 * LL.headway, sch = LL.clock * 6.5 + R.r.phase * SP - R.k * SP;
      console.log(`CRUZA ${b.type} ${nm} T ${T.toFixed(0)} salió T ${g.T0.toFixed(0)} x ${g.x0.toFixed(0)}; adelanto ${((R.s - sch) / 6.5).toFixed(0)} s; en andén ${g.dw.toFixed(0)} s; ${b.dock.st}; ${Object.entries(g.by).filter((e) => e[1] > 1).map(([q, t]) => q + ' ' + t.toFixed(0)).join(', ')}`);
    }
    if (px != null && (nm === 'Prueba este' ? px < 0 && b.pos.x >= 0 : px > 0 && b.pos.x <= 0)) passes[nm].push(T);
    lastX.set(b, b.pos.x);
  }
  for (const n in on) if (on[n] > 1) sameRoute++;
}
for (const [nm, ts] of Object.entries(passes)) {
  const gaps = ts.slice(1).map((t, i) => t - ts[i]);
  console.log(`frecuencia ${nm}: pasaron ${ts.length} buses en 11 min, cada ${gaps.map((g) => (g / 60).toFixed(1) + ' min').join(', ') || '-'}`);
  if (ts.length < 2) fail(`casi no pasan buses (${nm})`);
  for (const g of gaps) if (g < 180 || g > 300) fail(`un bus de ${nm} pasó a los ${(g / 60).toFixed(1)} min del anterior`);
}
if (sameRoute) fail('dos buses del mismo sentido a la vez en una avenida de 1,4 km');
// variedad de la gente: edades, ropa, accesorios y gestos
{
  const N = 3000, c = {};
  const inc = (k) => (c[k] = (c[k] || 0) + 1);
  for (let k = 0; k < N; k++) {
    const L = randomLook();
    inc(L.kind); if (L.skirt) inc('falda o vestido'); if (L.acc) inc(L.acc); if (L.hat) inc(L.hat); if (L.phone) inc('celular');
    if (L.hairStyle === 'long') inc('pelo largo'); if (L.stoop) inc('encorvado');
    if (!(L.scale > 0.8 && L.scale < 1.7) || !(L.wide > 0.8 && L.wide < 1.3)) { fail('tamaño de persona fuera de rango'); break; }
  }
  console.log('variedad en ' + N + ':', Object.entries(c).map(([k, v]) => `${k} ${(v / N * 100).toFixed(0)} %`).join(', '));
  for (const k of ['man', 'woman', 'teen', 'old', 'kid', 'falda o vestido', 'bag', 'backpack', 'umbrella', 'cap', 'straw', 'celular', 'pelo largo', 'encorvado'])
    if (!(c[k] > N * 0.015)) fail('casi nadie con ' + k);
  // cada gesto arma matrices válidas, y lo que no se lleva queda escondido
  const cr = new Crowd(new THREE.Scene(), 64);
  const ppl = [];
  for (let k = 0; k < 60; k++) ppl.push(cr.add(randomLook()));
  const acts = [null, 'talk', 'look', 'phone', 'call', 'watch', 'rest'];
  for (let f = 0; f < 200; f++) {
    cr.day = f < 100;
    ppl.forEach((h, k) => {
      h.act = acts[k % acts.length];
      const mode = k % 5;
      if (mode === 4) h.seatY = 0.5;
      cr.pose(h, k, 0, 0, k * 0.3, mode === 0 ? Math.sin(f / 5) * 0.5 : 0, mode === 0 ? 0.03 : 0, mode === 1 ? 1 : 0, mode === 2 ? 1 : mode === 4 ? 1 : 0);
    });
    cr.flush(1 / 30);
  }
  for (const [nm, mesh] of Object.entries(cr.parts)) {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count * 16; i++) if (!Number.isFinite(m[i])) { fail('gesto con NaN (' + nm + ')'); break; }
  }
  for (let i = 0; i < cr.n * 48 * 4; i++) if (!Number.isFinite(cr.data[i])) { fail('pose con NaN en la textura de la multitud'); break; }
  // cada pieza se dibuja solo para quien la lleva
  const wear = (f) => ppl.filter((h) => f(h.look)).length;
  if (cr.parts.pack.count !== wear((L) => L.acc === 'backpack')) fail('mochilas de más o de menos');
  if (cr.parts.skirt.count !== wear((L) => L.skirt && !L.longSkirt)) fail('faldas de más o de menos');
  if (cr.parts.umb.count !== 0) fail('paraguas abierto de noche');
  // la persona sentada en la banca: la cadera a la altura del asiento
  const hb = ppl.find((h, k) => k % 5 === 4);
  const hipY = new THREE.Vector3(0, 0.93, 0.12).applyMatrix4(cr.boneMatrix(hb.i, 11)).y;
  if (Math.abs(hipY - (0.5 + 0.11 * hb.look.scale)) > 0.06) fail(`sentado a ${hipY.toFixed(2)} m, la banca está a 0.5`);
  // de pie, quieto: los pies en el suelo y la cabeza arriba
  const hs = ppl.find((h, k) => k % 5 === 3);
  const footY = new THREE.Vector3(0.06, 0.02, 0.12).applyMatrix4(cr.boneMatrix(hs.i, 13)).y;
  const headY = new THREE.Vector3(0, 1.78, 0).applyMatrix4(cr.boneMatrix(hs.i, 3)).y;
  console.log(`de pie: pie a ${footY.toFixed(2)} m, cabeza a ${headY.toFixed(2)} m (escala ${hs.look.scale.toFixed(2)})`);
  if (Math.abs(footY) > 0.12) fail('los pies no tocan el suelo');
  if (!(headY > 1.3 * hs.look.scale && headY < 2.1 * hs.look.scale)) fail('la cabeza no queda a la altura de una persona');
}
// --- la ropa según el lugar (ropa.js): Emelec cerca del Capwell, gimnasios, barrios, centro, mercados ---
{
  const { vestir, zonaRopa, PAT } = await import('../src/ropa.js');
  const zonas = {
    capwell: [-1144, 1580, 'Centenario'], gimnasio: [-1597, -3118, 'Kennedy'], barrio: [-5300, 2400, 'Suburbio Oeste'],
    centro: [-300, 900, 'Centro'], mercado: [-462, 364, null], ciudad: [-2500, -5000, 'Alborada'],
  };
  const tab = {};
  for (const [nz, [x, z, nm]] of Object.entries(zonas)) {
    const ctx = { ...zonaRopa(x, z, nm), day: true }, c = {}, N = 2000;
    const inc = (k) => (c[k] = (c[k] || 0) + 1);
    for (let k = 0; k < N; k++) {
      const L = randomLook(); vestir(L, Math.random, ctx);
      if (L.pat === PAT.EMELEC) inc('emelec'); if (L.pat === PAT.BARCELONA) inc('barcelona'); if (L.pat === PAT.ECUADOR) inc('seleccion');
      if (L.pat === PAT.TRAJE) inc('traje'); if (L.pat === PAT.GUAYABERA) inc('guayabera'); if (L.slim) inc('licra');
      if (L.pat === PAT.TOP) inc('top'); if (L.hem > 0.5 && L.hem < 0.7) inc('pantaloneta'); if (L.sole) inc('zapatillas');
      if (L.hat === 'cap') inc('gorra'); if (L.glasses) inc('gafas'); if (L.indig) inc('indigena');
      if (L.indig && L.hairStyle !== 'braid' && L.fem) fail('mujer indígena sin trenza');
    }
    tab[nz] = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round((v / N) * 100)]));
    console.log('ropa en ' + nz + ':', Object.entries(tab[nz]).map(([k, v]) => `${k} ${v} %`).join(', '));
  }
  if (!(tab.capwell.emelec > 3 * (tab.ciudad.emelec || 1))) fail('no hay más camisetas de Emelec cerca del Capwell');
  if (!(tab.ciudad.barcelona >= 8)) fail('pocas camisetas de Barcelona en la ciudad');
  if (!(tab.gimnasio.licra >= 15 && tab.gimnasio.pantaloneta >= 15)) fail('poca ropa de gimnasio junto al gimnasio');
  if (!(tab.barrio.pantaloneta > (tab.centro.pantaloneta || 0) + 10)) fail('en el barrio no hay más pantalonetas que en el centro');
  if (!((tab.centro.traje || 0) + (tab.centro.guayabera || 0) >= 10)) fail('pocos trajes y guayaberas en el centro');
  if (!(tab.mercado.indigena >= 15) || (tab.ciudad.indigena || 0) > 0) fail('la gente indígena no está junto a los mercados');
}
// --- streets.js registra cada parada de bus que dibuja (para que citylife.js ponga gente esperando) ---
{
  const { addStreetDetail } = await import('../src/streets.js');
  const { Builder } = await import('../src/geom.js');
  const { BUS_STOPS } = await import('../src/stops.js');
  const before = BUS_STOPS.size, b = () => new Builder();
  const av = [{ t: 'primary', w: 12, n: 'Avenida de prueba', p: [5000, 5000, 5900, 5000] }];
  try {
    addStreetDetail(av, { flat: b(), marks: b(), sem: b(), bulbs: b(), pools: b(), hfn: null, box: { x0: 4900, z0: 4900, x1: 6000, z1: 5100 }, tier: 1, metro: [], isFree: () => true });
  } catch (e) { fail('addStreetDetail: ' + e.message); }
  const n = BUS_STOPS.size - before;
  console.log(`paradas que dibujó streets.js en 900 m de avenida: ${n}`);
  if (n < 1) fail('streets.js no registró ninguna parada de bus');
}
if (bad) process.exit(1);
console.log('vida urbana: bien');
