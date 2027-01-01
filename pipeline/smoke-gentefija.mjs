// Prueba de la gente fija de los decorados (gentefija.js): salen como personajes con su ropa, a lo sumo su cupo, dejan de existir con su
// lugar y al que atropellan se va caminando.
// node pipeline/smoke-gentefija.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { Traffic } = await import('../src/traffic.js');
const { persona, gentesFijas } = await import('../src/gentefija.js');
const { Builder, PRIM } = await import('../src/geom.js');
const { addRoads } = await import('../src/graph.js');
let fails = 0; const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
addRoads('t', [{ t: 'residential', w: 8, n: 'Calle', p: [-200, -9, 0, -9, 200, -9] }]);
for (const lowSpec of [false, true]) {
  const world = { chunks: new Map(), blocked: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null };
  const T = new Traffic(new THREE.Scene(), world, { cars: 0, peds: 0, park: 0, metroBuses: 0, lowSpec, daynight: { hour: 12 }, metro: [], metroRoutes: [] }), b = new Builder(), N = 120;
  b.addGeometry(PRIM.box, new THREE.Matrix4(), '#fff');
  for (let i = 0; i < N; i++) persona(b, (i % 20) * 1.5, 0, Math.floor(i / 20) * 1.5, i, i % 10 === 0 ? { nino: true } : i % 10 === 1 ? { fijo: { shirt: '#f4f5f6', pants: '#f4f5f6' }, firme: true } : {});
  const g = b.build(), jug = { pos: { x: 15, z: 5 }, vehicle: null };
  let ms = 0; for (let i = 0; i < 120; i++) { const t = performance.now(); T.update(1 / 30, jug); if (i > 30) ms += performance.now() - t; }
  const on = T.fija.on, ropa = new Set(on.map((s) => JSON.stringify([s.h.look.shirt, s.h.look.pants, s.h.look.kind])));
  check(`${lowSpec ? 'teléfono' : 'computadora'}: salen con su cupo y ropa variada`, on.length === T.fija.cap && ropa.size > on.length * 0.4 && on.some((s) => s.h.look.kind === 'kid'), `${on.length}, ${ropa.size} distintos, ${(ms / 89).toFixed(2)} ms por cuadro`);
  g.dispose(); for (let i = 0; i < 30; i++) T.update(1 / 30, jug);
  check('sin su lugar, nadie queda', T.fija.on.length === 0 && gentesFijas().n === 0, `${T.fija.on.length} ${gentesFijas().n}`);
  // probando un vehículo «sin personas» (prueba.js): los carros siguen, la gente no; y al apagarlo vuelve
  const W = new Traffic(new THREE.Scene(), world, { cars: 14, peds: 30, park: 0, metroBuses: 0, lowSpec, daynight: { hour: 12 }, metro: [], metroRoutes: [] }), corre = (k) => { let c = 0, p = 0, m = 0; for (let i = 0; i < k; i++) { W.update(1 / 30, jug); c = Math.max(c, W.vehicles.length); p = Math.max(p, W.peds.length); m = Math.max(m, W.crowd.list ? W.crowd.list.reduce((a, q) => a + (q.visible ? q.count : 0), 0) : 0); } return { c, p, m }; };
  const con = corre(200); W.ponSinGente(true); const sin = corre(300); W.ponSinGente(false); const otra = corre(300);
  check('sin personas quedan los carros y nadie a pie; al apagarlo, la gente vuelve', con.p > 3 && sin.c > 2 && sin.p === 0 && sin.m === 0 && otra.p > 3, JSON.stringify([con, sin, otra]));
}
console.log(fails ? `${fails} fallas` : 'bien'); process.exit(fails ? 1 : 0);
