// Prueba en Node del Renault Logan (src/carmodels.js, pipeline/renault-logan): mide lo que debe, trae cuatro ruedas y dos puertas, es
// liviano y sale en el tráfico y en los parqueos con los colores de siempre; y su taxi: la misma malla con otro dibujo, llantas de acero y
// copete, siempre amarillo, mezclado con los demás taxis de la calle.
// Uso: node pipeline/smoke-logan.mjs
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
const { decode, detailedBody, variante, dibujoTaxi } = await import('../src/car3d.js');
const { CAR_TYPES } = await import('../src/actors.js');
const { DETAILED, MODELS, randomModelType, parkedTypes } = await import('../src/carmodels.js');
const nt = (d, k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const ID = 'm_renault_logan', T = CAR_TYPES[ID], d = decode(lee(`carros3d/${ID}.json`)), [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos);
const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.26 && Math.abs(b[1] - T.H) < 0.05 && a[1] > 0.1, [a, b]);
check('cuatro ruedas y dos puertas', d.wheel.pos.length === 4 && nt(d, 'wheel') > 500 && nt(d, 'doorR') > 100 && nt(d, 'doorL') > 100);
const w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
check('las ruedas son redondas, van centradas en su eje y pisan la calle', Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
check('liviano de cerca y de lejos', nt(d, 'body') + 4 * nt(d, 'wheel') < 24000 && nt(d, 'far') < 5000, { cerca: nt(d, 'body') + 4 * nt(d, 'wheel') + nt(d, 'doorR') + nt(d, 'doorL'), lejos: nt(d, 'far') });
check('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
check('no pesa más que un modelo completo', kb < 1000, `${kb.toFixed(0)} KB`);
check('faros y luces de atrás en su sitio', nt(d, 'head') > 20 && nt(d, 'tail') > 4 && caja(d.parts.head.pos)[0][0] > 1.6 && caja(d.parts.tail.pos)[1][0] < -1.6);
const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#c01818'), z = col('#1840c0');
check('se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);
check('sale en el tráfico, con sus créditos', DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
check('de cada cien carros salen unas pocas', n > 200 && n < 1600, `${n / 200} %`);
const en = parkedTypes(18), mio = en.map((t) => CAR_TYPES[t].model.id === ID).filter(Boolean).length, pint = new Set(en.map((t) => CAR_TYPES[t].paint));
check('en los parqueos cabe, no se repite de más y los estacionados siguen de varios colores', T.L < 5 && en.length === 18 && mio < 5 && pint.size >= 5, { mio, colores: pint.size });
// ---------- el taxi ----------
const TX = CAR_TYPES[ID + '_tx'], tx = variante(d, dibujoTaxi(ID), null), cq = d.parts.copete.pos, cp = caja([...cq].filter((_, i) => Math.abs(cq[i - (i % 3) + 2]) < 0.21)); // sin la antena, que va a su lado
check('el taxi es el mismo carro con su propio dibujo', TX.taxi && TX.L === T.L && TX.model.id === ID && TX.model.detail === ID + '-taxi' && !T.model.detail && fs.existsSync(pub(`carros3d/${ID}-taxi.webp`)) && !fs.existsSync(pub(`carros3d/${ID}-taxi.json`)));
check('con llantas de acero, del mismo tamaño', nt(d, 'ruedaTaxi') > 300 && tx.parts.wheel === d.parts.ruedaTaxi && d.parts.wheel !== d.parts.ruedaTaxi && [0, 1].every((k) => Math.abs(caja(d.parts.ruedaTaxi.pos)[1][k] - w[1][k]) < 0.012));
check('el copete va parado en el techo, al centro, y mira para adelante', cp[0][1] > T.H - 0.1 && cp[0][1] < T.H + 0.02 && cp[1][1] - cp[0][1] > 0.1 && cp[1][1] - cp[0][1] < 0.24 && Math.abs(cp[0][2] + cp[1][2]) < 0.03 && cp[1][2] - cp[0][2] > 0.35, cp);
const nv = (g) => g.attributes.position.count, bt = detailedBody(tx, '#f6c425', true), bn = detailedBody(d, '#c0c4c8'), base = detailedBody({ ...d, parts: { ...d.parts, antena: null } }, '#c0c4c8');
check('el taxi lleva copete y no antena; el normal, antena y no copete', nv(bt) - nv(base) === d.parts.copete.idx.length && nv(bn) - nv(base) === d.parts.antena.idx.length && bt.attributes.uv && nv(bt) * 2 === bt.attributes.uv.array.length, { taxi: nv(bt), normal: nv(bn), base: nv(base) });
{
  const c = {}; let ta = 0; for (let i = 0; i < 40000; i++) { const t = randomModelType(0.25); if (CAR_TYPES[t].taxi) { ta++; c[t] = (c[t] || 0) + 1; } }
  const mios = c[ID + '_tx'] || 0; check('sale entre los taxis de la calle, mezclado con los de siempre', mios > ta * 0.12 && mios < ta * 0.35 && Object.keys(c).length >= 4, c);
  const o = Object.keys(c).filter((k) => k !== ID + '_tx'); check('los demás taxis siguen iguales, o llevan su propio dibujo', o.length >= 3 && o.every((k) => (CAR_TYPES[k].model?.detail || null) === dibujoTaxi(CAR_TYPES[k].model.id)) && o.some((k) => !CAR_TYPES[k].model.detail));
}
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
