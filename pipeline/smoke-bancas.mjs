// Prueba de las bancas (bancas.js) sin navegador: en los parques y plazas de verdad salen donde deben (dentro del parque, lejos de la
// calzada, de las paredes y unas de otras); y en una ciudad de prueba la gente camina hasta ellas, se sienta con la cadera en el asiento
// y de frente, conversa, se levanta y sigue su camino, sin que nadie quede pegado ni dos en el mismo puesto.
// node pipeline/smoke-bancas.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { addRoads, removeRoads, edgesNear, distToEdge } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const { asiento, bancas } = await import('../src/bancas.js');
const { Builder, PRIM } = await import('../src/geom.js');
const { heightAt } = await import('../src/terrain.js');
const { setGenteK, gente, LOW } = await import('../src/gente.js');
let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const mundo = (extra = {}) => ({ C: 200, chunks: new Map(), footSegs: new Map(), segs: 0, addSeg() { this.segs++; }, blocked: () => false, walkCut: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null, ...extra });
const trafico = (world, o = {}) => new Traffic(new THREE.Scene(), world, { cars: 0, peds: 40, park: 26, metroBuses: 0, lowSpec: false, daynight: { hour: 12 }, metro: [], metroRoutes: [], ...o });

// ---------- las nuevas, en la ciudad de verdad ----------
{
  const read = (f) => { const r = fs.readFileSync(f); return JSON.parse(r[0] === 0x1f ? zlib.gunzipSync(r) : r); };
  const regs = fs.readdirSync('public/data/regions').filter((f) => /^(-?\d+)_(-?\d+)\.json$/.test(f)).filter((f) => { const [i, j] = f.split('.')[0].split('_').map(Number); return i >= -1 && i <= 0 && j >= -1 && j <= 0 || (i === -3 && j === -10); });
  const world = mundo(), parques = []; let casas = [];
  world.blocked = (x, z) => { const c = world.chunks.get(Math.floor(x / 200) + '_' + Math.floor(z / 200)); return !!c && c.data.buildings.some((b) => pip(b.p, x, z)); };
  for (const r of regs) for (const [key, d] of Object.entries(read('public/data/regions/' + r))) {
    addRoads(key, d.roads || []); d.buildings ||= []; world.chunks.set(key, { state: 'built', data: d, group: new THREE.Group() });
    for (const a of d.areas || []) if (a.m && (a.k === 'park' || a.k === 'plaza')) parques.push(a);
  }
  const T = trafico(world, { peds: 0, park: 0 }), B = T.bancas, t0 = performance.now(); let peor = 0, n = 0, total = 0, malas = [], con = 0, vueltas = 0;
  for (const a of parques.slice(0, 160)) {
    const x = a.p[0], z = a.p[1];
    for (let k = 0; k < 40; k++) { const t = performance.now(); B.obras(x, z); const hay = !!B.obra; B.trabaja(); peor = Math.max(peor, performance.now() - t); vueltas++; if (!hay) break; }
    const o = B.areas.get(a); if (!o) continue; n++; total += o.bancas.length; if (o.bancas.length) con++;
    for (const b of o.bancas) {
      const via = [...edgesNear(b.x, b.z, 16)].some((e) => e.drive && distToEdge(e, b.x, b.z).d < e.w / 2 + 2);
      if (via || !pip(a.p, b.x, b.z) || world.blocked(b.x, b.z) || Math.abs(b.y - heightAt(b.x, b.z)) > 0.1 || B.frente(b) == null) malas.push([b.x, b.z, via]);
    }
    const l = o.bancas; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z) < 6.9) malas.push(['juntas', l[i].x, l[i].z]);
  }
  check('parques y plazas de verdad con bancas bien puestas', n >= 40 && con > n * 0.45 && !malas.length, `${con} de ${n} con bancas, ${total} en total, ${malas.length} mal puestas ${JSON.stringify(malas.slice(0, 3))}; ${(performance.now() - t0).toFixed(0)} ms en ${vueltas} vueltas, la peor ${peor.toFixed(1)} ms`);
  B.obras(1e6, 1e6); B.obras(1e6, 1e6);
  check('al irse lejos se quitan todas', bancas().n === 0 && B.areas.size === 0, `quedan ${bancas().n}`);
  for (const k of world.chunks.keys()) removeRoads(k);
}

// ---------- una pared dibujada (sin choque) también las corre ----------
const parque = { k: 'park', m: 1, p: [-60, 12, 60, 12, 60, 80, -60, 80] };
{
  const g = new THREE.Group(), world = mundo(), b = new Builder();
  b.addGeometry(PRIM.box, new THREE.Matrix4().makeScale(300, 3, 14).setPosition(0, 1.5, 15), '#fff');
  g.add(new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial()));
  for (const i of [-1, 0]) world.chunks.set(i + '_0', { state: 'built', data: { areas: i ? [] : [parque], buildings: [] }, group: i ? new THREE.Group() : g });
  const B = trafico(world).bancas; for (let k = 0; k < 30; k++) { B.obras(0, 0); B.trabaja(); }
  const l = [...B.areas.values()].flatMap((o) => o.bancas);
  check('no se meten en lo que ya está dibujado', l.length > 2 && l.every((q) => q.z > 23), `${l.length} bancas, z mínima ${Math.min(...l.map((q) => q.z)).toFixed(1)}`);
  B.obras(1e6, 1e6);
}

// ---------- la gente se sienta ----------
const roads = [];
for (const z of [0, 92]) roads.push({ t: 'residential', w: 8, n: 'Calle', p: [-200, z, -100, z, 0, z, 100, z, 200, z] });
for (const x of [-100, 100]) roads.push({ t: 'residential', w: 8, n: 'Carrera', p: [x, -100, x, 0, x, 92, x, 200] });
roads.push({ t: 'footway', w: 3, p: [-58, 46, 0, 46, 58, 46] });
addRoads('test', roads);
const DT = 1 / 30;
for (const [k, lowSpec] of [[1, false], [LOW, true]]) {
  setGenteK(k);
  const world = mundo(); for (const i of [-1, 0]) world.chunks.set(i + '_0', { state: 'built', data: { areas: i ? [] : [parque], buildings: [] }, group: new THREE.Group() });
  const T = trafico(world, { lowSpec, peds: lowSpec ? 26 : 50, park: lowSpec ? 14 : 26 }), B = T.bancas, deco = new Builder();
  deco.addGeometry(PRIM.box, new THREE.Matrix4(), '#fff');
  for (const x of [-60, -20, 20, 60]) asiento(deco, x, 0, 6.6, 0); // en la vereda, sin respaldo
  const geo = deco.build(), jug = { pos: { x: 0, z: 46 }, vehicle: null };
  let sent = 0, fueron = 0, volvieron = 0, malP = 0, doble = 0, act = 0, peor = 0, suma = 0; const vistos = new Set(), en = new Set();
  for (let c = 0; c < 30 * 150; c++) {
    const t = performance.now(); T.update(DT, jug); const ms = performance.now() - t; suma += ms; if (c > 60) peor = Math.max(peor, ms);
    sent = Math.max(sent, B.gente.length);
    for (const p of B.van) {
      const g = p.ba; if (!g) continue; vistos.add(p);
      if (g.st === 'en') {
        if (!en.has(p)) { en.add(p); fueron++; }
        const b = g.b, alto = p.h.seatY - B.piso(b), al = (p.pos.x - b.x) * Math.cos(b.a) + (p.pos.z - b.z) * Math.sin(b.a), la = Math.abs(-(p.pos.x - b.x) * Math.sin(b.a) + (p.pos.z - b.z) * Math.cos(b.a));
        if (Math.abs(Math.abs(al) - 0.45) > 0.05 || la > 0.15 || alto < b.alto - 0.01 || alto > 0.7 || (b.mira != null && Math.abs(Math.sin((p.heading - b.mira) / 2)) > 0.05)) malP++;
        if (p.h.act === 'talk') act++;
      }
    }
    if (c % 30 === 0) for (const p of en) if (!p.ba && p.h.i >= 0) { en.delete(p); volvieron++; }
    if (c % 60 === 0) B.cerca.forEach((b) => { if (b.quien[0] && b.quien[0] === b.quien[1]) doble++; for (const q of b.quien) if (q && !B.van.has(q) && !B.gente.includes(q)) doble++; });
  }
  const st = B.stats();
  check(`${lowSpec ? 'teléfono' : 'computadora'}: gente ya sentada y gente que se sienta, sin errores`, sent >= (lowSpec ? 4 : 6) && fueron >= 2 && volvieron >= 1 && !malP && !doble, `${sent} sentados a la vez, ${fueron} se sentaron al pasar, ${volvieron} siguieron su camino, ${act} cuadros conversando, ${malP} mal sentados, ${doble} puestos repetidos; ${JSON.stringify(st)}; cuadro ${(suma / 4500).toFixed(2)} ms, peor ${peor.toFixed(1)} ms`);
  // un carro atropella a uno sentado, y el decorado desaparece
  const p0 = B.gente[0]; if (p0) { p0.down = 1; for (let c = 0; c < 45; c++) T.update(DT, jug); check('el atropellado deja su puesto', !B.gente.includes(p0) && p0.b.quien[p0.k] !== p0); }
  geo.dispose(); for (let c = 0; c < 60; c++) T.update(DT, jug);
  check('si el lugar se desarma, nadie se queda sentado en el aire', !B.gente.some((p) => p.b.vida && !p.b.vida.n) && ![...B.van].some((p) => p.ba && p.ba.b.vida && !p.ba.b.vida.n));
  B.obras(1e6, 1e6);
}
console.log(fails ? `${fails} fallas` : 'bien'); process.exit(fails ? 1 : 0);
