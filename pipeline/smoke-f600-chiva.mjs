// Prueba en Node de la Ford F-600, la chiva fiestera (src/carmodels.js, pipeline/f600-chiva) las tres Chevrolet Kodiak (pipeline/kodiak) y las tres Hino Dutro (pipeline/hino-dutro): miden lo que deben, traen ruedas y
// puertas, son livianas, salen poco en el tráfico, no se parquean, la chiva no se repinta y ninguna se vuelca en una curva normal.
// Uso: node pipeline/smoke-f600-chiva.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), lee = (f) => JSON.parse(fs.readFileSync(pub(f), 'utf8'));
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode } = await import('../src/car3d.js');
const { CAR_TYPES, Vehicle, handling } = await import('../src/actors.js');
const { DETAILED, MODELS, randomModelType, parkedTypes, carColors, repaintCar } = await import('../src/carmodels.js');
const { adminPrefs } = await import('../src/adminprefs.js');
const { canPaint, fuelSpec } = await import('../src/economy.js');
const { boardSpec } = await import('../src/subir.js');
const { buildCarBody, buildCarLights } = await import('../src/carbody.js');
const { specDe } = await import('../src/rapierfisica.js'), { fichaDe } = await import('../src/fichas.js'), { vuelca } = await import('./mide-manejo.mjs');
const { mide, dilo } = await import('./mide-manejo.mjs');
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
await R.init();
const nt = (d, k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const cuenta = {}; for (let i = 0; i < 40000; i++) { const t = randomModelType(0.25); cuenta[t] = (cuenta[t] || 0) + 1; }
const parq = parkedTypes(18).map((t) => CAR_TYPES[t].model.id), S = {};
// el ancho y el alto son los del cuerpo: los espejos salen a los lados y los banderines arriba
for (const [ID, nom, kbMax] of [['m_ford_f_600', 'Ford F-600', 1300], ['m_chiva_fiestera', 'chiva', 1300],
  ['m_chevrolet_kodiak_4x4', 'Kodiak 4x4', 1200], ['m_chevrolet_kodiak_volqueta', 'Kodiak volqueta', 1200], ['m_chevrolet_kodiak_tanquero', 'Kodiak tanquero', 1200],
  ['m_hino_dutro_furgon', 'Dutro furgón', 1200], ['m_hino_dutro_gas', 'Dutro gas', 1200], ['m_hino_dutro_cerdos', 'Dutro cerdos', 1200]]) {
  const DUT = ID.includes('dutro'), KOD = DUT || ID.includes('kodiak'), T4 = ID.endsWith('_4x4');
  const T = CAR_TYPES[ID], j = lee(`carros3d/${ID}.json`), d = decode(j), [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos);
  check(`${nom}: mide lo que dice su tipo`, Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[1] - T.H) < 0.05 && b[2] - a[2] >= T.W - 0.05 && b[2] - a[2] < T.W + 0.5 && a[1] > 0.1, [a, b]);
  check(`${nom}: ruedas simples adelante, ${T4 ? 'simples' : 'dobles'} atrás, y dos puertas`, d.wheel.pos.length === 4 && nt(d, 'wheel') > 300 && (T4 ? caja(d.parts.wheelR.pos)[1][2] < 0.28 : KOD ? caja(d.parts.wheelR.pos)[1][2] > (DUT ? 0.21 : 0.28) : nt(d, 'wheelR') > nt(d, 'wheel')) && nt(d, 'doorR') > 100 && nt(d, 'doorL') > 100);
  for (const k of ['wheel', 'wheelR']) { const w = caja(d.parts[k].pos), r = (w[1][1] - w[0][1]) / 2; check(`${nom}: ${k} es redonda, centrada y pisa la calle`, Math.abs(r - (w[1][0] - w[0][0]) / 2) < 0.015 && Math.abs(w[1][1] + w[0][1]) < 0.015 && Math.abs(w[1][0] + w[0][0]) < 0.015 && d.wheel.pos.every((p) => Math.abs(p[1] - r) < 0.02), r); }
  check(`${nom}: liviana de cerca y de lejos${DUT ? ' para la carga que lleva' : ''}`, nt(d, 'body') + 2 * nt(d, 'wheel') + 2 * nt(d, 'wheelR') < (DUT ? 29000 : 20000) && nt(d, 'far') < (DUT ? 6600 : 5000), { cuerpo: nt(d, 'body'), lejos: nt(d, 'far') });
  // (al tanquero no se le ve de lejos la válvula que le sale atrás)
  check(`${nom}: de lejos mide lo mismo y pisa la calle`, Math.abs(c[0] - a[0]) < (ID.endsWith('_tanquero') ? 0.22 : 0.12) && Math.abs(e[0] - b[0]) < 0.12 && Math.abs(c[1]) < 0.05, [c, e]);
  const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
  check(`${nom}: no pesa más que un modelo completo`, kb < kbMax, `${kb.toFixed(0)} KB`);
  check(`${nom}: faros adelante, luces atrás y lo que alumbra solo`, caja(d.parts.head.pos)[0][0] > (DUT ? 2.4 : KOD ? 2.6 : 2.8) && caja(d.parts.tail.pos)[1][0] < (KOD ? -2.1 : -2.5) && j.luces === 1);
  check(`${nom}: en la lista, con su ficha y sus créditos`, DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
  const p = (cuenta[ID] || 0) / 400; check(`${nom}: sale de vez en cuando`, p > 0.1 && p < 1.8, `${p.toFixed(2)} de cada 100 carros`);
  check(`${nom}: no ocupa puestos de parqueo`, !parq.includes(ID));
  // mientras baja su modelo: un camión de cajas del mismo tamaño
  for (const far of [false, true]) { const [q, w] = caja(buildCarBody(T.model, T.model.o.cols[0], false, undefined, far).attributes.position.array); check(`${nom}: el de cajas mide parecido${far ? ', también el de lejos' : ''}`, Math.abs(w[0] - q[0] - T.L) < 0.35 && Math.abs(w[1] - T.H) < 0.25 && Math.abs(q[1]) < 0.03, [q, w]); }
  const l = buildCarLights(T.model); check(`${nom}: con sus luces`, l.f.attributes.position.count > 20 && l.b.attributes.position.count > 20);
  // el chofer cabe en su cabina: el asiento entre el piso y el techo de la puerta (la de las Hino tapa también el estribo)
  const Q = caja(d.parts.doorR.pos), B = boardSpec(T, { hx: Q[1][0], len: Q[1][0] - Q[0][0], y0: Q[0][1], y1: Q[1][1], d: Q[1][2] }); check(`${nom}: el chofer queda dentro de la cabina`, (KOD ? B.kind === 'climb' : B.big) && B.seat.y - B.floor > 0.4 && B.seat.y + 0.88 < Q[1][1] + 0.1 && B.seat.x > Q[0][0] && B.seat.x < Q[1][0] && B.floor < Q[0][1] + (DUT ? 0.4 : 0.12), B);
  check(`${nom}: tanque de camión, a diésel`, fuelSpec({ t: T }).cap === 30 && fuelSpec({ t: T }).diesel);
  const m = (S[ID] = mide(R, T, specDe(T, handling(T), d.wheel.pos.map((q) => [q[0], q[2]]), fichaDe(ID, T)))); console.log('     ' + dilo(m));
  const s = specDe(T, handling(T), d.wheel.pos.map((q) => [q[0], q[2]]), fichaDe(ID, T));
  check(`${nom}: pesada, y a paso de calle no se vuelca ni con todo el volante`, !vuelca(R, s, 30) && !vuelca(R, s, 45) && m.a60 > (T4 || DUT ? 3.8 : 4.8) && m.max < (T4 || DUT ? 116 : 100) && m.frena > 9, dilo(m));
  if (KOD) check(`${nom}: a 65 con todo el volante se ladea, pero no se vuelca`, m.lad < 20 && m.up > 0.8);
}
check('la chiva es más lenta y se ladea más que la F-600', S.m_chiva_fiestera.a60 > S.m_ford_f_600.a60 && S.m_chiva_fiestera.lad > S.m_ford_f_600.lad);
check('de las Kodiak, la 4x4 es la más viva y el tanquero, lleno, el más lento y el que más se ladea', S.m_chevrolet_kodiak_4x4.a60 < S.m_chevrolet_kodiak_volqueta.a60 && S.m_chevrolet_kodiak_volqueta.a60 < S.m_chevrolet_kodiak_tanquero.a60 && S.m_chevrolet_kodiak_tanquero.lad > S.m_chevrolet_kodiak_volqueta.lad);
check('de las Hino Dutro, el furgón es el más vivo, la de gas la más lenta y la de cerdos la que más se ladea', S.m_hino_dutro_furgon.a60 < S.m_hino_dutro_cerdos.a60 && S.m_hino_dutro_cerdos.a60 < S.m_hino_dutro_gas.a60 && S.m_hino_dutro_cerdos.lad > S.m_hino_dutro_gas.lad && S.m_hino_dutro_gas.lad > S.m_hino_dutro_furgon.lad);
{ // dónde se ven: las de trabajo, más en el oeste que en el centro
  const n = (x, z) => { let k = 0; for (let i = 0; i < 20000; i++) if (/kodiak_(vol|tan)/.test(randomModelType(0, Math.random, x, z))) k++; return k / 200; }, oeste = n(-9000, -9000), centro = n(0, 0);
  check('las Kodiak de trabajo se ven más en el oeste que en el centro', oeste > centro * 3, { oeste, centro });
}
// la pintura
const chiva = { t: CAR_TYPES.m_chiva_fiestera, mesh: { userData: { body: { userData: { key: 'x' } } } } };
adminPrefs.setColors('m_chiva_fiestera', ['#112233']);
check('la chiva siempre va con su pintura: ni en la gasolinera ni en el panel', !canPaint(chiva) && repaintCar(chiva, '#ff0000') === false && carColors('m_chiva_fiestera').join() === '#a683bb');
adminPrefs.setColors('m_chiva_fiestera', null);
check('la F-600 sí se pinta', canPaint({ t: CAR_TYPES.m_ford_f_600 }));
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
