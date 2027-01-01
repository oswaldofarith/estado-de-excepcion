// Prueba en Node del Chevrolet Impala 64 (src/carmodels.js, pipeline/chevrolet-impala-64): mide lo que debe, trae cuatro ruedas y dos
// puertas, sale poco, con sus colores, y se maneja como crucero viejo: tiene fuerza, pero frena largo, dobla abierto, se mece y no se vuelca.
// Uso: node pipeline/smoke-impala.mjs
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
const { decode, detailedBody } = await import('../src/car3d.js');
const { CAR_TYPES } = await import('../src/actors.js');
const { DETAILED, MODELS, randomModelType, parkedTypes, pickPaint } = await import('../src/carmodels.js');
const { COLORES } = await import('../src/colores.js');
const { fichaDe, valoresDe } = await import('../src/fichas.js');
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod; await R.init();
const { handling } = await import('../src/actors.js'), { specDe } = await import('../src/rapierfisica.js'), { mide, vuelca } = await import('./mide-manejo.mjs');
const ID = 'm_chevrolet_impala_64', T = CAR_TYPES[ID], d = decode(lee(`carros3d/${ID}.json`));
const nt = (k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos), w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
let ancho = 0; for (let i = 0; i < d.parts.body.pos.length; i += 3) if (d.parts.body.pos[i + 1] < 0.9) ancho = Math.max(ancho, 2 * Math.abs(d.parts.body.pos[i + 2])); // sin los espejos
check('mide lo que el de verdad (5,33 × 2,02 × 1,41 m)', T.L === 5.33 && T.W === 2.02 && T.H === 1.41 && Math.abs(b[0] - a[0] - T.L) < 0.05 && Math.abs(ancho - T.W) < 0.03 && Math.abs(b[1] - T.H) < 0.02, { a, b, ancho });
const [ade, , atr] = d.wheel.pos;
check('la distancia entre ejes es la real, 3,023 m', Math.abs(ade[0] - atr[0] - 3.023) < 0.02 && Math.abs(2 * Math.abs(ade[2]) - 1.587) < 0.04, [ade, atr]);
check('cuatro ruedas y dos puertas', d.wheel.pos.length === 4 && nt('wheel') > 500 && nt('doorR') > 100 && nt('doorL') > 100);
check('las ruedas son redondas, van centradas en su eje y pisan la calle', Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
check('liviano de cerca y de lejos', nt('body') + 4 * nt('wheel') < 27500 && nt('far') < 5400, { cerca: nt('body') + 4 * nt('wheel') + nt('doorR') + nt('doorL'), lejos: nt('far') });
check('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
check('no pesa más que un modelo completo', kb < 1550, `${kb.toFixed(0)} KB`);
check('faros adelante y luces atrás', nt('head') > 20 && nt('tail') > 4 && caja(d.parts.head.pos)[0][0] > 2.2 && caja(d.parts.tail.pos)[1][0] < -2.2, [caja(d.parts.head.pos), caja(d.parts.tail.pos)]);
const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#b3181a'), z = col('#1d3354');
check('se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);
const s = new Set(Array.from({ length: 1500 }, () => pickPaint(Math.random, ID)));
check('sale solo en sus quince colores de fábrica', COLORES[ID].length === 15 && s.size === 15 && COLORES[ID].every((q) => s.has(q[1])), [...s]);
check('tiene sus créditos', DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
check('sale en el tráfico, pero poco', n > 20 && n < 500, `${(n / 200).toFixed(2)} %`);
const spec = (id) => specDe(CAR_TYPES[id], handling(CAR_TYPES[id]), lee(`carros3d/${id}.json`).wheel.pos.map((p) => [p[0], p[2]]), fichaDe(id, CAR_TYPES[id])), S = spec(ID), M = mide(R, T, S), SO = spec('m_hyundai_sonata'), Q = mide(R, CAR_TYPES.m_hyundai_sonata, SO), v = valoresDe(ID, T);
check('tracción trasera, con su V8 y sus dos marchas', v.trac === 'T' && S.trac === 0 && T.snd.cruce === 1 && T.snd.marchas === 2 && v.hp === 300, v);
check('sale más o menos como un sedán de hoy, frena más largo y aguanta menos en la curva', M.a60 < Q.a60 * 1.25 && M.frena > Q.frena * 1.15 && v.agarre < valoresDe('m_hyundai_sonata', CAR_TYPES.m_hyundai_sonata).agarre, { impala: M, sonata: Q });
check('dobla más abierto que el sedán', v.giro > valoresDe('m_hyundai_sonata', CAR_TYPES.m_hyundai_sonata).giro, v.giro);
check('no se vuelca por doblar, ni despacio ni rápido', ![30, 45, 80, 120].some((k) => vuelca(R, S, k)) && M.up > 0.93, M.up);
const pq = parkedTypes(18), pint = new Set(pq.map((t) => CAR_TYPES[t].paint)); // los 18 estacionados salen siempre del mismo sorteo
check('cabe en un puesto de parqueo, y los estacionados siguen con sus colores', T.L < 5.9 && pq.length === 18 && pint.size >= 5, `${pint.size} colores`);
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
