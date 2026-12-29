// Prueba de cuándo hace gestos la gente de la calle (poses-calle.js) sin navegador, en una ciudad de prueba con el tráfico de verdad: que salgan
// todos, pocos a la vez, cada uno donde tiene sentido, que nadie se quede pegado, que nadie que huye, pelea, conversa o anda con perro o
// niño los rompa, y que no pasen más atropellos que sin ellos.
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { PEATONES3D, decodePeaton, ponPeaton } = await import('../src/peatones3d.js');
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const { POSES } = await import('../src/poses.js');
let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
await MeshoptDecoder.ready;
for (const id in PEATONES3D) ponPeaton(id, decodePeaton(JSON.parse(fs.readFileSync(`public/personajes3d/${id}.json`, 'utf8')), PEATONES3D[id].est, id));
const roads = [];
for (let x = -660; x <= 660; x += 110) { const r = { t: 'residential', w: 8, n: 'Calle', p: [] }; for (let z = -330; z <= 330; z += 110) r.p.push(x, z); roads.push(r); }
for (let z = -330; z <= 330; z += 110) { const r = { t: 'secondary', w: 9, n: 'Avenida', p: [] }; for (let x = -660; x <= 660; x += 110) r.p.push(x, z); roads.push(r); }
addRoads('test', roads);
const DT = 1 / 30, dif = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const corre = (low, con, min) => {
  const world = { chunks: new Map(), blocked: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null };
  const T = new Traffic(new THREE.Scene(), world, { cars: low ? 17 : 30, peds: low ? 26 : 50, park: 0, metroBuses: 0, lowSpec: low, daynight: { hour: 12 }, metro: [], metroRoutes: [] });
  const jug = { pos: { x: 0, z: 40 }, vehicle: null }, R = { max: 0, suma: 0, n: 0, pegado: 0, calzada: 0, prohibido: 0, taxi: [], cubre: 0, golpes: 0, manos: 0, ms: [], huye: 0, visto: {}, como: {} };
  if (!con) { T.poses.pasea = T.poses.aterra = () => false; T.poses.cuadro = () => {}; }
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 1, 1500); T.camara = cam; const desde = new Map(), caidos = new Set();
  for (let k = 0; k < 30 * 60 * min; k++) {
    jug.pos.x = Math.sin(k / 1500) * 150; cam.position.set(jug.pos.x, 40, jug.pos.z + 20); cam.lookAt(jug.pos.x, 0, jug.pos.z); cam.updateMatrixWorld();
    if (k % 1500 === 700) for (const p of T.peds) if (Math.hypot(p.pos.x - jug.pos.x, p.pos.z - jug.pos.z) < 25) p.scare = 4; // un susto cada tanto
    const t0 = performance.now(); T.update(DT, jug); R.ms.push(performance.now() - t0); let n = 0;
    for (const p of T.peds) {
      if (p.down > 0) { if (!caidos.has(p)) { caidos.add(p); R.golpes++; const c = p.antes || 'camina'; R.como[c] = (R.como[c] || 0) + 1; } if (p.ge || p.h.gesto) R.prohibido++; } else caidos.delete(p);
      const w = p.h.po && p.h.po.w > 0.5 ? p.h.po.id : null; if (!(p.down > 0)) p.antes = p.ge ? p.ge.id : p.scare > 0 ? 'susto' : p.flee > 0 ? 'se aparta' : p.prisa > 0 ? 'corre' : 'camina';
      if (p.ge) {
        n++; if (!desde.has(p)) desde.set(p, k); else if (k - desde.get(p) > 30 * 18) R.pegado++;
        if (p.dog || (p.scare > 0 && !p.ge.susto) || p.flee > 0) { p.mal = (p.mal || 0) + 1; if (p.mal > 2) R.prohibido++; } else p.mal = 0; // el cuadro en que se asusta todavía la trae: en el siguiente ya la soltó
        if (p.nino && !['cabeza', 'peina', 'saluda'].includes(p.ge.id)) R.prohibido++;
        const S = T.poses.lateral(p); if (p.edge.drive && Math.abs(S.la) < p.edge.w / 2 + 0.3) R.calzada++;
        if (w === 'taxi' && p.ge.id === 'taxi' && p.ge.t > 0 && p.h.po.w > 0.99) { const lado = S.la < 0 ? -1 : 1; R.taxi.push([dif(p.heading, Math.atan2(-S.ux * lado, S.uz * lado)), Math.abs(S.la) - p.edge.w / 2]); }
      } else { p.mal = 0; desde.delete(p); if (w && p.h.gesto) R.prohibido++; }
      if (w) R.visto[w] = (R.visto[w] || 0) + 1;
    }
    R.max = Math.max(R.max, n); R.suma += n; R.n++;
  }
  R.ms = R.ms.sort((a, b) => a - b)[R.ms.length >> 1]; R.cuenta = T.poses.cuenta; R.quedan = T.poses.n; R.T = T; return R;
};
corre(false, true, 1); corre(false, false, 1); // en frío todo pesa más: que la comparación de lo que cuesta sea pareja
for (const low of [false, true]) {
  const q = low ? 'teléfono' : 'computadora', min = low ? 24 : 14, a = corre(low, true, min), b = corre(low, false, min), quietas = POSES.map((p) => p.id);
  check(`${q}: salen todas`, quietas.every((id) => a.cuenta[id] > 0) && quietas.every((id) => id === 'corre' || a.visto[id] > 0), JSON.stringify(a.cuenta));
  check(`${q}: pocos a la vez`, a.max <= 9 && a.suma / a.n > (low ? 0.3 : 0.5), `${(a.suma / a.n).toFixed(1)} en promedio, ${a.max} como mucho`);
  check(`${q}: nadie se queda pegado`, !a.pegado, a.pegado);
  check(`${q}: en la vereda, nunca huyendo, caído, con perro, ni soltando a su hijo`, !a.calzada && !a.prohibido, `${a.calzada} en la calzada, ${a.prohibido} indebidos`);
  check(`${q}: para el taxi en el filo y mirando a la calle`, a.taxi.length > 20 && a.taxi.every(([g, d]) => g < 0.75 && d < 0.95 && d > 0.4), `${a.taxi.length} cuadros, giro hasta ${Math.max(...a.taxi.map((x) => x[0])).toFixed(2)}, a ${Math.max(...a.taxi.map((x) => x[1])).toFixed(2)} m`);
  check(`${q}: no los atropellan más que antes`, a.golpes <= b.golpes * 1.5 + 8, `${a.golpes} contra ${b.golpes} en ${min} minutos ${JSON.stringify(a.como)} contra ${JSON.stringify(b.como)}`);
  check(`${q}: no pesa`, a.ms < b.ms * 1.35 + 0.3, `${a.ms.toFixed(2)} contra ${b.ms.toFixed(2)} ms por cuadro`);
}
console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
