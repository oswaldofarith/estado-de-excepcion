// Prueba de que los buses sí paran en cada estación (corre en GitHub Actions, con three instalado): con las calles reales
// alrededor, el jugador se queda junto a la estación hasta que un bus de cada sentido que la sirve se arrima al andén.
// Avisa si ninguno para, si queda lejos del andén o si algún bus de la Metrovía pasa por encima de la estación.
// node pipeline/smoke-atraque.mjs [tanda] [de cuántas tandas]   ·   CUALES=38,51 para mirar solo esas, con su rastro
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};

const THREE = await import('three');
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const tanda = +(process.argv[2] ?? 0), tandas = +(process.argv[3] ?? 1);
const M = JSON.parse(fs.readFileSync(new URL('../public/data/metroroutes.json', import.meta.url), 'utf8')), S = M.stations;
const servida = (i) => M.routes.some((r) => r.ref !== 'S8' && r.st.includes(i));
const cuales0 = process.env.CUALES ? process.env.CUALES.split(',').map(Number) : null;
const lista = cuales0 || S.map((s, i) => i).filter((i) => !S[i].nm && servida(i) && i % tandas === tanda);
// en la primera o la última parada de un recorrido el bus sale o termina ahí mismo: no alcanza a arrimarse
const punta = (i) => M.routes.some((r) => r.ref !== 'S8' && r.st.includes(i) && [0, r.p.length - 2].some((k) => Math.hypot(r.p[k] - S[i].x, r.p[k + 1] - S[i].z) < 90));

const regions = new URL('../public/data/regions/', import.meta.url), keys = new Set();
for (const i of lista) for (let cx = Math.floor((S[i].x - 420) / 200); cx <= Math.floor((S[i].x + 420) / 200); cx++) for (let cz = Math.floor((S[i].z - 420) / 200); cz <= Math.floor((S[i].z + 420) / 200); cz++) keys.add(cx + '_' + cz);
for (const f of fs.readdirSync(regions)) {
  const b = fs.readFileSync(new URL(f, regions));
  for (const [k, ch] of Object.entries(JSON.parse(b[0] === 0x1f ? zlib.gunzipSync(b) : b))) if (keys.has(k)) addRoads(k, ch.roads || []);
}
const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
const traffic = new Traffic(new THREE.Scene(), world, { cars: 3, peds: 3, park: 0, metroBuses: 8, lowSpec: true, daynight: { hour: 10 }, metro: S, metroRoutes: M.routes, metroHeadway: 45 });
const player = { pos: { x: 0, z: 0 }, vehicle: null };
let mal = 0;
const dt = 1 / 30;
for (const i of lista) {
  const s = S[i], c = Math.cos(s.a), n = Math.sin(s.a);
  player.pos.x = s.x + 25; player.pos.z = s.z + 25;
  for (const v of traffic.vehicles.slice()) traffic.removeVehicle(v);
  traffic.life.buses.length = 0;
  const lados = new Set(), vistos = new Set();
  let paradas = 0, peorLat = 0, encima = 9, quien = '', t = 0;
  const sentidos = new Set(M.routes.filter((r) => r.ref !== 'S8' && r.st.includes(i)).map((r) => r.ref + r.name));
  const cuales = new Set(), rastro = [];
  for (; t < (paradas || punta(i) ? 150 : 400) && !(cuales.size >= sentidos.size && t > 45); t += dt) {
    traffic.update(dt, player);
    for (const b of traffic.life.buses) {
      const ox = b.pos.x - s.x, oz = b.pos.z - s.z;
      if (Math.abs(ox) > 60 || Math.abs(oz) > 60) continue;
      const u = ox * c + oz * n, v = -ox * n + oz * c;
      const du = Math.max(0, Math.abs(u) - s.l / 2), dv = Math.abs(v) - s.w / 2, e = du ? Math.hypot(du, Math.max(0, dv)) : dv;
      if (e < 1.3 && Math.floor(t * 30) % 10 === 0) rastro.push(`   ${t.toFixed(1)}s #${b.id} ${b.type} ${b.route && b.route.r.name} ${b.dock.st}→${b.dock.s ? b.dock.s.i : '-'} u ${u.toFixed(1)} v ${v.toFixed(1)} rumbo ${((b.heading - s.a) * 57.3).toFixed(0)}° carril ${b.route ? b.route.lane.toFixed(1) : ''} v ${b.ai.speed.toFixed(1)} parado ${b.ai.stuck.toFixed(1)}`);
      if (e < encima) { encima = e; quien = `${b.type} (${b.route && b.route.r.ref}, ${b.dock.st})`; }
      if (b.dock.st !== 'dwell' || b.dock.s.i !== i || vistos.has(b.id)) continue;
      vistos.add(b.id); paradas++; lados.add(b.dock.sd);
      if (b.route) cuales.add(b.route.r.ref + b.route.r.name);
      peorLat = Math.max(peorLat, Math.abs(v - b.dock.sd * (s.w / 2 + 1.5)));
    }
  }
  const faltan = [...sentidos].filter((x) => !cuales.has(x));
  // el centro del bus a menos de 1 m del borde del andén: lo atraviesa
  const m = [!paradas && !punta(i) && 'no paró ningún bus', peorLat > 1.6 && `paró a ${peorLat.toFixed(1)} m de su puesto`, encima < 0.7 && `${quien} pasó a ${encima.toFixed(1)} m del borde`].filter(Boolean);
  if (m.length) mal++;
  console.log(`${m.length ? 'MAL ' : 'ok  '} ${String(i).padStart(3)} ${s.n.slice(0, 30).padEnd(30)} ${paradas} paradas en ${t.toFixed(0)} s, lados ${[...lados].join(' ')}${faltan.length ? `, sin parar: ${faltan.join(' / ')}` : ''}; lo más cerca ${encima.toFixed(1)} m ${!paradas && punta(i) ? '(punta del recorrido) ' : ''}${m.join('; ')}`);
  if (m.length || cuales0) for (const r of rastro.slice(0, 40)) console.log('     ', r);
}
console.log(mal ? `${mal} estaciones con problemas` : `los buses paran en las ${lista.length} estaciones de esta tanda`);
process.exit(mal ? 1 : 0);
