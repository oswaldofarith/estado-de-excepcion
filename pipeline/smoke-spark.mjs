// Prueba en Node del Chevrolet Spark (src/carmodels.js, pipeline/chevrolet-spark): mide lo que debe, trae cuatro ruedas y dos puertas,
// es liviano y sale en el tráfico y en los parqueos con sus colores de fábrica.
// Uso: node pipeline/smoke-spark.mjs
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
const ID = 'm_chevrolet_spark', T = CAR_TYPES[ID], d = decode(lee(`carros3d/${ID}.json`)), [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos);
const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
let techo = 0; for (let i = 0, p = d.parts.body.pos; i < p.length; i += 3) if (Math.abs(p[i + 2]) > 0.08) techo = Math.max(techo, p[i + 1]); // sin la antena, que va en la mitad
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.26 && Math.abs(techo - T.H) < 0.05 && a[1] > 0.1, { a, b, techo });
check('cuatro ruedas y dos puertas', d.wheel.pos.length === 4 && nt(d, 'wheel') > 500 && nt(d, 'doorR') > 100 && nt(d, 'doorL') > 100);
const w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
check('las ruedas son redondas, van centradas en su eje y pisan la calle', Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
check('liviano de cerca y de lejos', nt(d, 'body') + 4 * nt(d, 'wheel') < 24000 && nt(d, 'far') < 5000, { cerca: nt(d, 'body') + 4 * nt(d, 'wheel') + nt(d, 'doorR') + nt(d, 'doorL'), lejos: nt(d, 'far') });
check('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
check('no pesa más que un modelo completo', kb < 1000, `${kb.toFixed(0)} KB`);
check('faros y luces de atrás en su sitio', nt(d, 'head') > 20 && nt(d, 'tail') > 4 && caja(d.parts.head.pos)[0][0] > 1.45 && caja(d.parts.tail.pos)[1][0] < -1.45, [caja(d.parts.head.pos), caja(d.parts.tail.pos)]);
const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#c01818'), z = col('#1840c0');
check('se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);
check('sale en el tráfico, con sus créditos', DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
check('de cada cien carros salen unas pocas', n > 200 && n < 1200, `${n / 200} %`);
const en = parkedTypes(18), mio = en.map((t) => CAR_TYPES[t].model.id === ID).filter(Boolean).length, pint = new Set(en.map((t) => CAR_TYPES[t].paint));
check('en los parqueos cabe, no se repite de más y los estacionados siguen de varios colores', T.L < 5 && en.length === 18 && mio < 5 && pint.size >= 5, { mio, colores: pint.size });
const cr = lee('carros3d/index.json').filter((q) => q.id === ID);
check('es el de la lámina y no queda nada del anterior', cr.length === 1 && cr[0].license === 'propio' && !!lee(`carros3d/${ID}.json`).tex && MODELS.filter((m) => m.name === 'Chevrolet Spark').length === 1, cr);
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
