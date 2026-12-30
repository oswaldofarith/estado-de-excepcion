// Prueba en Node de los dos Chevrolet Vitara (src/carmodels.js, pipeline/chevrolet-vitara): miden lo que deben, traen cuatro ruedas y
// dos puertas, son livianos, salen en el tráfico con sus colores, el 4x4 extremo muy poco, y cada uno anda y suena distinto.
// Uso: node pipeline/smoke-vitara.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), lee = (f) => JSON.parse(fs.readFileSync(pub(f), 'utf8'));
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode, detailedBody } = await import('../src/car3d.js');
const { CAR_TYPES } = await import('../src/actors.js');
const { DETAILED, MODELS, randomModelType, parkedTypes } = await import('../src/carmodels.js');
const nt = (d, k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const cuantos = {};
for (const ID of ['m_chevrolet_vitara', 'm_chevrolet_vitara_4x4']) {
  const X4 = ID.endsWith('4x4'), T = CAR_TYPES[ID], d = decode(lee(`carros3d/${ID}.json`)), [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos);
  let ancho = 0; for (let i = 0; i < d.parts.body.pos.length; i += 3) if (d.parts.body.pos[i + 1] < 0.95) ancho = Math.max(ancho, 2 * Math.abs(d.parts.body.pos[i + 2])); // sin los espejos
  if (X4) ancho = Math.max(ancho, 2 * (d.wheel.pos[0][2] + Math.max(...d.parts.wheel.pos.filter((_, i) => i % 3 === 2)))); // sus llantas salen más que la carrocería
  const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
  check(`${T.name || ID}: mide lo que dice su tipo`, Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(ancho - T.W) < 0.03 && Math.abs(b[1] - T.H) < 0.05 && a[1] > 0.08, [a, b]);
  check(`${T.name || ID}: cuatro ruedas y dos puertas`, d.wheel.pos.length === 4 && nt(d, 'wheel') > 500 && nt(d, 'doorR') > 100 && nt(d, 'doorL') > 100);
  const w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
  check(`${T.name || ID}: las ruedas son redondas, van centradas en su eje y pisan la calle`, Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
  check(`${T.name || ID}: liviana de cerca y de lejos`, nt(d, 'body') + 4 * nt(d, 'wheel') < (X4 ? 29000 : 26000) && nt(d, 'far') < 5000, { cerca: nt(d, 'body') + 4 * nt(d, 'wheel') + nt(d, 'doorR') + nt(d, 'doorL'), lejos: nt(d, 'far') });
  check(`${T.name || ID}: de lejos mide lo mismo y pisa la calle`, Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
  check(`${T.name || ID}: no pesa más que un modelo completo`, kb < (X4 ? 2000 : 1550), `${kb.toFixed(0)} KB`);
  check(`${T.name || ID}: faros y luces de atrás en su sitio`, nt(d, 'head') > 20 && nt(d, 'tail') > 4 && caja(d.parts.head.pos)[0][0] > (X4 ? 0 : 1.5) && caja(d.parts.tail.pos)[1][0] < -1.3, [caja(d.parts.head.pos), caja(d.parts.tail.pos)]); // los del extremo empiezan en el techo
  const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#c01818'), z = col('#1840c0');
  check(`${T.name || ID}: se pinta del color que toque`, r[0] > r[2] && z[2] > z[0]);
  check(`${T.name || ID}: sale en el tráfico, con sus créditos`, DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
  cuantos[ID] = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) cuantos[ID]++;
}
const [A, B] = ['m_chevrolet_vitara', 'm_chevrolet_vitara_4x4'].map((k) => CAR_TYPES[k]), [na, nb] = Object.values(cuantos);
check('el de calle se ve bastante y el 4x4 extremo poco', na > 200 && na < 2000 && nb > 40 && nb < na / 2, { calle: na / 200, extremo: nb / 200 });
check('el extremo corre menos, pesa más, va más alto y agarra menos', B.max < A.max * 0.9 && B.mass > A.mass * 1.2 && B.H > A.H * 1.2 && B.man.r > A.man.r * 1.3 && B.man.agarre < A.man.agarre, [A.max, B.max, A.mass, B.mass]);
const pq = parkedTypes(18), pint = new Set(pq.map((t) => CAR_TYPES[t].paint)); // los 18 estacionados salen siempre del mismo sorteo
check('cabe en un puesto de parqueo, y los estacionados siguen con sus colores', A.L < 5 && pq.length === 18 && pint.size >= 5, `${pint.size} colores`);
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
