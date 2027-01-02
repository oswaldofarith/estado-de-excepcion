// Prueba en Node de la Chevrolet C10 Silverado (src/carmodels.js, pipeline/chevrolet-c10): mide lo que debe, trae cuatro ruedas y dos puertas,
// es liviana, sale en el tráfico con sus colores, y se maneja como lo que es: una camioneta V8 bajada y de tracción trasera, más pegada al piso
// que la Blazer y que cualquier otra camioneta, pero de cola suelta. Uso: node pipeline/smoke-c10.mjs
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
const ID = 'm_chevrolet_c10_silverado', T = CAR_TYPES[ID], V = CAR_TYPES.m_chevrolet_blazer_k5, d = decode(lee(`carros3d/${ID}.json`));
const nt = (k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos), w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
let ancho = 0; for (let i = 0; i < d.parts.body.pos.length; i += 3) if (d.parts.body.pos[i + 1] > 0.5 && d.parts.body.pos[i + 1] < 1.0) ancho = Math.max(ancho, 2 * Math.abs(d.parts.body.pos[i + 2])); // por debajo de los espejos
check('mide lo que la de la lámina (4,86 × 2,02 × 1,69 m)', T.L === 4.86 && T.W === 2.02 && T.H === 1.69 && Math.abs(b[0] - a[0] - T.L) < 0.05 && Math.abs(ancho - T.W) < 0.03 && Math.abs(b[1] - T.H) < 0.02, { a, b, ancho });
const [ade, , atr] = d.wheel.pos;
check('la distancia entre ejes es la real, 2,985 m', Math.abs(ade[0] - atr[0] - 2.985) < 0.02 && Math.abs(2 * Math.abs(ade[2]) - 1.644) < 0.03, [ade, atr]);
check('cuatro ruedas y dos puertas', d.wheel.pos.length === 4 && nt('wheel') > 500 && nt('doorR') > 100 && nt('doorL') > 100);
check('las ruedas son redondas, van centradas en su eje y pisan la calle', Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
check('liviano de cerca y de lejos', nt('body') + 4 * nt('wheel') < 27500 && nt('far') < 5000, { cerca: nt('body') + 4 * nt('wheel') + nt('doorR') + nt('doorL'), lejos: nt('far') });
check('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
check('no pesa más que un modelo completo', kb < 1550, `${kb.toFixed(0)} KB`);
check('faros adelante y luces atrás', nt('head') > 7 && nt('tail') > 3 && caja(d.parts.head.pos)[0][0] > 2.1 && caja(d.parts.tail.pos)[1][0] < -2.1, [caja(d.parts.head.pos), caja(d.parts.tail.pos)]);
const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#ad2222'), z = col('#2a66a6');
check('se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);
const s = new Set(Array.from({ length: 1500 }, () => pickPaint(Math.random, ID)));
check('sale solo en sus ocho colores de fábrica', COLORES[ID].length === 8 && s.size === 8 && COLORES[ID].every((q) => s.has(q[1])), [...s]);
check('tiene sus créditos', DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
const Z = MODELS.find((m) => m.id === ID).o.zonas;
check('se ve más por la costa y Daule que por el centro', Z.costa > 1.3 && Z.daule > 1.3 && Z.centro < 1, Z);
let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
check('sale en el tráfico, sin llenar las calles', n > 40 && n < 800, `${(n / 200).toFixed(2)} %`);
const f = valoresDe(ID, T), v = valoresDe('m_chevrolet_blazer_k5', V), h = valoresDe('m_toyota_hilux', CAR_TYPES.m_toyota_hilux), dt = valoresDe('m_datsun_1200', CAR_TYPES.m_datsun_1200);
check('empuja atrás, es más baja y se pega más que la Blazer, y corre más que la Datsun', f.trac === 'T' && f.cg < v.cg - 15 && f.agarre > v.agarre && f.vmax > dt.vmax + 8 && f.kg < v.kg, { c10: f, blazer: v });
check('va más baja que una Hilux y no trepa como un 4x4', f.cg < h.cg && f.pend < 45 && f.pend > 30, { c10: f.pend, hilux: h.pend });
check('suena a V8 de antes y cambia tres marchas', T.snd.motor === 'v8v' && T.snd.cruce === 1 && T.snd.marchas === 3, T.snd);
const pq = parkedTypes(18), pint = new Set(pq.map((t) => CAR_TYPES[t].paint)); // los 18 estacionados salen siempre del mismo sorteo
check('cabe en un puesto de parqueo, y los estacionados siguen con sus colores', T.L < 5 && pq.length === 18 && pint.size >= 5, `${pint.size} colores`);
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
