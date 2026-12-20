// Prueba de las troncales de la Metrovía y del viaje entre estaciones (corre en GitHub Actions, con three instalado):
// 1) metroroutes.json trae las troncales 1 a 4 con sus paradas en orden, en los dos sentidos, y cada parada nueva
//    (Troncal 4 y terminales) queda junto a una calle por la que pasa su recorrido;
// 2) desde cada estación se puede ir a cualquier parada de cualquier troncal (directo o con un transbordo), con
//    tiempos razonables, y el pasaje se cobra una vez;
// 3) con las calles reales del Suburbio, los buses de la Troncal 4 paran junto a las paradas de la vereda.
// node pipeline/smoke-metro.mjs
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};

let bad = 0;
const fail = (m) => { console.error('MAL:', m); bad++; };
const M = JSON.parse(fs.readFileSync(new URL('../public/data/metroroutes.json', import.meta.url), 'utf8'));
const places = JSON.parse(fs.readFileSync(new URL('../public/data/places.json', import.meta.url), 'utf8'));

// ---------- 1) los datos ----------
if (Array.isArray(M) || !M.routes || !M.lines || !M.stations) fail('metroroutes.json no tiene { routes, lines, stations }');
const S = M.stations;
if (S.length < places.metro.length) fail('faltan estaciones de places.json');
for (let i = 0; i < places.metro.length; i++) if (S[i].x !== places.metro[i].x || S[i].z !== places.metro[i].z) { fail(`la estación ${i} cambió de lugar`); break; }
const MIN = { T1: 20, T2: 20, T3: 20, T4: 12, EX: 15 };
for (const ref of ['T1', 'T2', 'T3', 'T4', 'EX']) {
  const L = M.lines.find((l) => l.ref === ref);
  if (!L) { fail(`falta la ${ref}`); continue; }
  if (L.dirs.length !== 2) fail(`${ref} sin los dos sentidos`);
  for (const d of L.dirs) {
    if (d.st.length < MIN[ref]) fail(`${ref} → ${d.to}: solo ${d.st.length} paradas`);
    if (d.st.some((i) => !S[i])) fail(`${ref} → ${d.to}: parada inexistente`);
    for (let k = 1; k < d.sa.length; k++) if (d.sa[k] < d.sa[k - 1]) { fail(`${ref} → ${d.to}: distancias desordenadas`); break; }
    const first = S[d.st[0]], last = S[d.st[d.st.length - 1]];
    console.log(`${ref} → ${d.to}: ${d.st.length} paradas, ${(d.len / 1000).toFixed(1)} km, de ${first.n} a ${last.n}`);
  }
  const r = M.routes.filter((x) => x.ref === ref);
  if (!r.length) fail(`${ref} sin recorrido para los buses`);
}
// la Troncal 2 Expreso Playita: pasa por las paradas del sur que pidió Oswaldo
{
  const ex = M.lines.find((l) => l.ref === 'EX');
  const names = new Set((ex ? ex.dirs : []).flatMap((d) => d.st.map((i) => S[i].b || S[i].n)));
  for (const n of ['La Playita', 'La Placita', 'Abdón Calderón', 'Unión de Bananeros', 'Martín Avilés', 'Las Canchas', 'Virgen de Monserrate', 'Mercado Las Esclusas', 'Juan Pendola', 'Roberto Serrano', 'Valdivia', 'U. Agraria'])
    if (!names.has(n)) fail(`la Expreso Playita no para en ${n}`);
}
// la Troncal 4: sus recorridos pasan junto a cada parada a nivel de la vereda
const t4 = M.routes.filter((r) => r.ref === 'T4');
const distTo = (p, x, z) => { let m = Infinity; for (let i = 0; i < p.length - 2; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
let t4stops = 0;
for (const r of t4) for (const i of r.st) {
  const s = S[i];
  if (s.k !== 'p') continue;
  t4stops++;
  const d = distTo(r.p, s.x, s.z);
  if (d > s.w / 2 + 9) fail(`T4 ${r.name}: la parada ${s.n} queda a ${d.toFixed(1)} m del recorrido`);
}
const t4names = new Set(M.lines.find((l) => l.ref === 'T4').dirs.flatMap((d) => d.st.map((i) => S[i].b || S[i].n)));
console.log(`Troncal 4: ${t4names.size} destinos, ${t4stops} paradas a nivel de la vereda en sus recorridos`);
if (t4names.size < 20) fail('la Troncal 4 tiene pocas paradas');

// ---------- 2) el menú de viaje ----------
const { MetroRide, FARE } = await import('../src/metroride.js');
let money = 5, rides = [];
const wallet = { get money() { return money; }, spend(n) { if (n > money) return false; money -= n; return true; }, add(n) { money += n; } };
const R = new MetroRide(M, { wallet, daynight: { hour: 10 }, onRide: (s, info) => rides.push({ s, info }), canRide: () => null });
let plans = 0, transfers = 0, worstMin = 0, none = 0;
const from = [...new Set(R.lines.flatMap((L) => L.dirs.flatMap((d) => d.st)))];
for (const i of from) {
  for (const L of R.lines) for (const n of L.order) {
    if (n === (S[i].b || S[i].n)) continue;
    const p = R.plan(i, L.ref, n);
    if (!p) { none++; if (none < 6) fail(`sin ruta de ${S[i].n} a ${n} (${L.ref})`); continue; }
    plans++;
    if (p.transfers) transfers++;
    const m = R.minutes(p);
    worstMin = Math.max(worstMin, m);
    if (!(m > 0 && m < 180)) fail(`viaje de ${S[i].n} a ${n} (${L.ref}): ${m} min`);
    const to = S[p.stop];
    if ((to.b || to.n) !== n) fail(`el viaje a ${n} llega a ${to.n}`);
  }
}
console.log(`viajes posibles: ${plans} (${transfers} con transbordo), el más largo ${worstMin} min, sin ruta ${none}`);
if (none) fail(`${none} viajes sin ruta`);
// un viaje de verdad: de El Árbol (T4) a Las Peñas y a la Universidad Católica (T3, con transbordo)
const arbol = S.findIndex((s) => s.n === 'El Árbol');
R.from = arbol;
R.choose('T4', 'Las Peñas');
R.choose('T3', 'Universidad Católica');
console.log('viajes:', rides.map((r) => `${r.info.name} (${r.info.text})`).join(' · '));
if (rides.length !== 2) fail('no se hicieron los dos viajes');
else {
  if (rides[0].s.n !== 'Las Peñas') fail('el primer viaje no llegó a Las Peñas');
  if (!/transbordo/.test(rides[1].info.text)) fail('el viaje a la Universidad Católica no dice el transbordo');
}
if (Math.abs(money - (5 - 2 * FARE)) > 1e-9) fail(`se cobró mal el pasaje: quedan ${money}`);
money = 0.1;
R.choose('T4', 'Las Peñas');
if (rides.length !== 2) fail('sin plata igual viajó');
// la Expreso Playita: de La Playita al Mall del Sur sin transbordo
money = 5;
R.from = S.findIndex((s) => s.n === 'La Playita');
R.choose('EX', 'Mall del Sur');
const last = rides[rides.length - 1];
if (rides.length !== 3 || last.s.n !== 'Mall del Sur') fail(`el viaje en la Expreso Playita no llegó al Mall del Sur (${rides.length} viajes, último a ${last && last.s.n})`);
else { console.log('Expreso Playita:', last.info.name, '·', last.info.text); if (/transbordo/.test(last.info.text)) fail('La Playita → Mall del Sur pide transbordo'); }

// ---------- 2b) los modelos de las estaciones: todas se arman sin errores ni números raros ----------
{
  const THREE = await import('three');
  const { Metrovia } = await import('../src/metrovia.js');
  const fake = Object.assign(Object.create(Metrovia.prototype), { north: { mesh: (b, m) => new THREE.Mesh(b.build(), m) }, h: { sign: () => new THREE.Object3D(), put: (o) => o } });
  let built = 0, verts = 0;
  const kinds = {};
  for (const s of S) {
    if (s.nm) continue;
    let g;
    try { g = s.k === 'p' || s.k === 't' ? fake.stop(s) : fake.station(s); }
    catch (e) { fail(`la estación ${s.n} no se arma: ${e.message}`); continue; }
    built++;
    const kind = /^aeropuerto$/i.test(s.n || '') ? 'aeropuerto' : s.k || 'elevada';
    kinds[kind] = (kinds[kind] || 0) + 1;
    g.traverse?.((o) => {
      const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
      if (!pos) return;
      verts += pos.count;
      for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) { fail(`${s.n}: vértice raro`); break; }
    });
  }
  console.log(`modelos armados: ${built} (${Object.entries(kinds).map(([k, n]) => k + ' ' + n).join(', ')}), ${verts} vértices`);
  if (!kinds.aeropuerto) fail('la parada Aeropuerto no usa su diseño');
}

// ---------- 3) los buses de la Troncal 4 en las calles reales ----------
const THREE = await import('three');
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const CH = 200;
const regions = new URL('../public/data/regions/', import.meta.url);
const want = (x, z, r) => { const keys = new Set(); for (let cx = Math.floor((x - r) / CH); cx <= Math.floor((x + r) / CH); cx++) for (let cz = Math.floor((z - r) / CH); cz <= Math.floor((z + r) / CH); cz++) keys.add(cx + '_' + cz); return keys; };
const at = S[arbol];
const keys = want(at.x, at.z, 900);
for (const f of fs.readdirSync(regions)) {
  const reg = JSON.parse(fs.readFileSync(new URL(f, regions), 'utf8'));
  for (const [k, ch] of Object.entries(reg)) if (keys.has(k)) addRoads(k, ch.roads || []);
}
const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
const traffic = new Traffic(new THREE.Scene(), world, { cars: 6, peds: 6, park: 0, metroBuses: 4, lowSpec: true, daynight: { hour: 10 }, metro: S, metroRoutes: M.routes, metroHeadway: 50 });
const player = { pos: { x: at.x + 30, z: at.z + 30 }, vehicle: null };
const dt = 1 / 30;
let docks = 0, t4buses = new Set(), worstLat = 0;
const seen = new Set();
for (let k = 0; k < 30 * 200; k++) {
  // el jugador va de parada en parada por la Portete y la Calle 29
  const path = ['El Árbol', 'Iglesia de Fátima', 'Mercado Santa Teresita', 'El Árbol'];
  const s = S.find((q) => q.n === path[Math.floor(k / 1500) % path.length]);
  player.pos.x = s.x + 25; player.pos.z = s.z + 25;
  traffic.update(dt, player);
  for (const b of traffic.life.buses) {
    if (!b.route || b.route.r.ref !== 'T4') continue;
    t4buses.add(b.id);
    const D = b.dock;
    if (D.st === 'dwell' && D.t > 5.9 && !seen.has(b.id + ':' + D.s.i)) {
      seen.add(b.id + ':' + D.s.i);
      const q = D.s, ox = b.pos.x - q.x, oz = b.pos.z - q.z;
      const lat = ox * -q.uz + oz * q.ux, along = (ox * q.ux + oz * q.uz) * D.dir, ideal = D.sd * (q.w / 2 + 1.5);
      docks++;
      worstLat = Math.max(worstLat, Math.abs(lat - ideal));
      console.log(`bus T4 en ${q.n} (${q.k || 'andén'}): a lo largo ${along.toFixed(1)} m, de lado ${lat.toFixed(2)} m (ideal ${ideal.toFixed(2)})`);
    }
  }
}
for (const v of traffic.vehicles) if (!Number.isFinite(v.pos.x + v.pos.z + v.heading)) fail('vehículo con NaN');
console.log(`buses de la Troncal 4: ${t4buses.size}, paradas hechas ${docks}, peor error de lado ${worstLat.toFixed(2)} m`);
if (t4buses.size < 2) fail('casi no salieron buses de la Troncal 4');
if (docks < 2) fail('los buses de la Troncal 4 no pararon en sus paradas');
if (worstLat > 1.5) fail('un bus de la Troncal 4 paró lejos de la vereda');

console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
