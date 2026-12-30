// Cómo te persiguen las patrullas (src/persecucion.js), con las calles y las casas de verdad y sin navegador: una patrulla y
// una moto salen de los mismos sitios alrededor tuyo, en ocho barrios, contigo en carro y a pie. Tienen que llegar casi
// todas y ninguna puede quedarse trabada; y, si dejan de verte, buscar por los alrededores sin quedarse contra una pared.
// node pipeline/smoke-persecucion.mjs [salidas por sitio]
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = globalThis.document || { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const { World } = await import('../src/world.js');
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { Police } = await import('../src/police.js');
const { Persecucion } = await import('../src/persecucion.js');
const { addRoads, edgesNear, distToEdge } = await import('../src/graph.js');
const { LUGARES, salidas, enCalle, azar } = await import('./caceria-salidas.mjs');

const N = +(process.argv[2] || 6), DATA = new URL('../public/data/', import.meta.url), regiones = new Map(), nada = () => {};
const chunks = JSON.parse(fs.readFileSync(new URL('manifest.json', DATA))).chunks;
function ciudad(x, z, r) {
  const w = Object.create(World.prototype);
  Object.assign(w, { C: 200, chunks: new Map(), waterSegs: new Map(), carSegs: new Map(), footSegs: new Map(), bounds: { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 }, elev: null, inWater: () => false });
  for (let i = Math.floor((x - r) / 200); i <= Math.floor((x + r) / 200); i++) for (let j = Math.floor((z - r) / 200); j <= Math.floor((z + r) / 200); j++) {
    const k = `${i}_${j}`, q = `${Math.floor(i / 4)}_${Math.floor(j / 4)}`; if (!(k in chunks)) continue;
    if (!regiones.has(q)) regiones.set(q, JSON.parse(fs.readFileSync(new URL(`regions/${q}.json`, DATA))));
    const d = regiones.get(q)[k]; if (!d) continue;
    addRoads(k, d.roads);
    const c = { segs: new Map(), solid: [] };
    for (const b of d.buildings) {
      if (b.r) continue;
      const p = b.p, n = p.length / 2; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let a = 0; a < n; a++) { const e = (a + 1) % n; w.addSeg(c.segs, p[a * 2], p[a * 2 + 1], p[e * 2], p[e * 2 + 1]); x0 = Math.min(x0, p[a * 2]); x1 = Math.max(x1, p[a * 2]); z0 = Math.min(z0, p[a * 2 + 1]); z1 = Math.max(z1, p[a * 2 + 1]); }
      c.solid.push({ p, x0, x1, z0, z1 });
    }
    w.chunks.set(k, c);
  }
  return w;
}
const malla = () => ({ position: { x: 0, y: 0, z: 0, set: nada }, rotation: { x: 0, y: 0, z: 0, set: nada }, userData: { body: { rotation: {}, position: {}, children: [] } }, children: [], traverse: nada, add: nada, visible: true });
Vehicle.prototype.sync = nada;
for (const m of [false, true]) CAR_TYPES[m ? 'prueba_moto' : 'prueba_carro'] = { L: m ? 2.1 : 4.5, W: m ? 0.85 : 1.85, max: m ? 35 : 32, acc: m ? 13.5 : 12.5, grip: m ? 6.8 : 9, turn: m ? 2 : 2.3, mass: m ? 0.7 : 1.1, ...(m ? { circles: [-0.6, 0, 0.6] } : {}), H: 1.4, make: malla };
const tipo = (m) => (m ? 'prueba_moto' : 'prueba_carro');

let fails = 0; const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const T = { n: 0, llegan: 0, t5: 0, peor: 0, peorDonde: '', ms: 0, cuadros: 0, pico: 0, lejos: 0 };
for (const [lugar, [X, Z]] of Object.entries(LUGARES)) {
  const w = ciudad(X, Z, 700), yo = enCalle(X, Z), sal = salidas(yo.x, yo.z, N); let llegan = 0, n = 0;
  for (const moto of [false, true]) for (const pie of [false, true]) {
    const p = { x: yo.x, z: yo.z };
    if (pie) busca: for (let r = 9; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const u = yo.x + Math.cos(a) * r, v = yo.z + Math.sin(a) * r; if (Math.abs(-(u - yo.x) * Math.sin(yo.h) + (v - yo.z) * Math.cos(yo.h)) > 7 && !w.blocked(u, v, 1)) { p.x = u; p.z = v; break busca; } }
    const player = { pos: p, vehicle: pie ? null : { vel: { x: 0, z: 0 }, absSpeed: 0, lift: 0 } };
    for (const [k, s] of sal.entries()) {
      if (w.blocked(s.x, s.z, 1)) continue;
      Math.random = azar(k * 977 + 5);
      const c = new Vehicle(w, tipo(moto), s.x, s.z, s.h);
      Object.assign(c, { driver: 'police', mode: 'chase', nav: { from: null, to: null, edge: null, stuck: 0, back: 0 } });
      const P = Object.create(Police.prototype); Object.assign(P, { world: w, traffic: { vehicles: [c] }, cars: [c], seen: true, lastSeen: { ...p }, level: 3, lowSpec: true });
      P.caza = new Persecucion(P);
      let ax = c.pos.x, az = c.pos.z, a = 0, peor = 0, t = 0, cerca = null, llego = false;
      for (; t < 60; t += 1 / 30) {
        const t0 = performance.now(); P.caza.update(1 / 30, player); P.drivePatrol(c, 1 / 30, player); const ms = performance.now() - t0; T.ms += ms; T.cuadros++; T.pico = Math.max(T.pico, ms);
        if (Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 14) { llego = true; break; }
        if (cerca === null && P.caza.vale && c.nav.edge) cerca = P.caza.cerca(c.nav.edge); // el juego solo las saca de calles desde donde se llega rápido
        if (Math.hypot(c.pos.x - ax, c.pos.z - az) > 12) { ax = c.pos.x; az = c.pos.z; a = 0; } else peor = Math.max(peor, (a += 1 / 30));
      }
      if (cerca !== false || llego) { n++; if (llego) llegan++; } else T.lejos++; // (de las demás solo se mira que no se traben)
      if (peor > 5) T.t5++; if (peor > T.peor) { T.peor = peor; T.peorDonde = `${lugar} ${k} ${moto ? 'moto' : 'carro'}`; }
    }
  }
  check(`${lugar}: llegan hasta ti`, llegan >= n * 0.9, `${llegan} de ${n}`); T.n += n; T.llegan += llegan;
}
check('en total llega al menos el 95 %', T.llegan >= T.n * 0.95, `${T.llegan} de ${T.n}; ${T.lejos} salían del otro lado de un cerramiento`);
check('casi todas las salidas sirven', T.lejos <= 6, String(T.lejos));
check('ninguna se queda más de 15 s en el mismo sitio', T.peor < 15, `lo peor: ${T.peor.toFixed(1)} s (${T.peorDonde}); más de 5 s: ${T.t5}`);
check('casi nada de trabajo por cuadro', T.ms / T.cuadros < 0.6, `${(T.ms / T.cuadros).toFixed(3)} ms, el más pesado ${T.pico.toFixed(1)}`);

// te escondes: buscan por los alrededores de donde te vieron, sin alejarse ni quedarse quietas
{
  const [X, Z] = LUGARES.suburbio, w = ciudad(X, Z, 700), yo = enCalle(X, Z), s = salidas(yo.x, yo.z, 4)[1];
  Math.random = azar(9);
  const c = new Vehicle(w, tipo(false), s.x, s.z, s.h); Object.assign(c, { driver: 'police', mode: 'chase', nav: { from: null, to: null, edge: null, stuck: 0, back: 0 } });
  const P = Object.create(Police.prototype); Object.assign(P, { world: w, traffic: { vehicles: [c] }, cars: [c], seen: false, lastSeen: { x: yo.x, z: yo.z }, level: 2, lowSpec: false }); P.caza = new Persecucion(P);
  let lejos = 0, dist = 0, llego = false; const lados = new Set();
  for (let t = 0; t < 80; t += 1 / 30) {
    P.caza.update(1 / 30, { pos: { x: yo.x + 600, z: yo.z + 600 }, vehicle: null }); P.drivePatrol(c, 1 / 30, { pos: { x: yo.x + 600, z: yo.z + 600 }, vehicle: null });
    const d = Math.hypot(c.pos.x - yo.x, c.pos.z - yo.z); if (d < 20) llego = true;
    if (llego) { lejos = Math.max(lejos, d); dist += c.absSpeed / 30; let b = null, bd = 1e9; for (const e of edgesNear(c.pos.x, c.pos.z, 20)) { const q = distToEdge(e, c.pos.x, c.pos.z).d; if (q < bd) { bd = q; b = e; } } if (b) lados.add(b); }
  }
  check('si ya no te ven, van a donde te vieron y buscan alrededor', llego && lejos < 260 && dist > 250 && lados.size > 5, `${dist.toFixed(0)} m por ${lados.size} calles, a lo sumo a ${lejos.toFixed(0)} m`);
}
console.log(fails ? `${fails} FALLAS` : 'todo bien'); process.exit(fails ? 1 : 0);
