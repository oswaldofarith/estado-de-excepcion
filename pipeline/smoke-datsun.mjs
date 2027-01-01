// Prueba en Node de las tres Datsun 1200 (src/carmodels.js, pipeline/datsun-1200): miden lo que deben, traen cuatro ruedas y dos puertas,
// salen poco, cada una con su pintura, y se manejan distinto: la restaurada es la más viva; las cargadas corren menos, frenan más largo y se
// ladean más, y ninguna se vuelca por doblar.
// Uso: node pipeline/smoke-datsun.mjs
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
const { DETAILED, MODELS, randomModelType, parkedTypes, pickPaint, carColors } = await import('../src/carmodels.js');
const { COLORES } = await import('../src/colores.js');
const { fichaDe, valoresDe } = await import('../src/fichas.js');
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod; await R.init();
const { handling } = await import('../src/actors.js'), { specDe } = await import('../src/rapierfisica.js'), { mide, vuelca } = await import('./mide-manejo.mjs');
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const spec = (id) => specDe(CAR_TYPES[id], handling(CAR_TYPES[id]), lee(`carros3d/${id}.json`).wheel.pos.map((p) => [p[0], p[2]]), fichaDe(id, CAR_TYPES[id]));
const REST = 'm_datsun_1200', CHAT = 'm_datsun_1200_chatarrera', COCO = 'm_datsun_1200_cocos', M = {}, S = {}, V = {};
for (const ID of [REST, CHAT, COCO]) {
  const T = CAR_TYPES[ID], d = decode(lee(`carros3d/${ID}.json`)), nt = (k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0), dice = (n, ...a) => check(`${T.model.name}: ${n}`, ...a);
  const [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos), w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2, [ade, , atr] = d.wheel.pos;
  let techo = 0, ancho = 0; const p = d.parts.body.pos; for (let i = 0; i < p.length; i += 3) { if (p[i] > -0.2) techo = Math.max(techo, p[i + 1]); if (p[i + 1] < 0.8) ancho = Math.max(ancho, 2 * Math.abs(p[i + 2])); }
  dice('mide lo que la de verdad (4,14 × 1,50 × 1,40 m)', Math.abs(b[0] - a[0] - T.L) < 0.05 && Math.abs(ancho - 1.495) < 0.05 && Math.abs(techo - 1.395) < 0.02 && Math.abs(b[1] - T.H) < 0.02, { a, b, ancho, techo });
  dice('entre ejes, los 2,53 m de la larga', Math.abs(ade[0] - atr[0] - 2.53) < 0.03, [ade, atr]);
  dice('cuatro ruedas y dos puertas', d.wheel.pos.length === 4 && nt('wheel') > 500 && nt('doorR') > 100 && nt('doorL') > 100);
  dice('las ruedas son redondas, van centradas en su eje y pisan la calle', Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((q) => Math.abs(q[1] - radio) < 0.015), { radio, w });
  dice('liviana de cerca y de lejos', nt('body') + 4 * nt('wheel') < 27500 && nt('far') < 5400, { cerca: nt('body') + 4 * nt('wheel') + nt('doorR') + nt('doorL'), lejos: nt('far') });
  dice('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(e[1] - b[1]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
  const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
  dice('no pesa más que un modelo completo', kb < 1550, `${kb.toFixed(0)} KB`);
  dice('faros adelante y luces atrás', nt('head') > 20 && nt('tail') > 3 && caja(d.parts.head.pos)[0][0] > 1.8 && caja(d.parts.tail.pos)[1][0] < -1.9, [caja(d.parts.head.pos), caja(d.parts.tail.pos)]);
  dice('tiene sus créditos', DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
  let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
  dice('sale en el tráfico, pero poco', n > 20 && n < 500, `${(n / 200).toFixed(2)} %`);
  S[ID] = spec(ID); M[ID] = mide(R, T, S[ID]); V[ID] = valoresDe(ID, T);
  dice('tracción trasera y cuatro marchas', V[ID].trac === 'T' && S[ID].trac === 0 && T.snd.marchas === 4, V[ID]);
  dice('no se vuelca por doblar, ni despacio ni rápido', ![30, 45, 80, 110].some((k) => vuelca(R, S[ID], k)) && M[ID].up > 0.9, M[ID].up);
}
{
  const d = decode(lee(`carros3d/${REST}.json`)), col = (q) => detailedBody(d, q).attributes.color.array, r = col('#b8391f'), z = col('#3b6a94');
  check('la restaurada se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);
  const s = new Set(Array.from({ length: 1500 }, () => pickPaint(Math.random, REST)));
  check('y sale solo en los suyos, más que nada en el naranja de la lámina', COLORES[REST].length === 8 && s.size === 8 && COLORES[REST].every((q) => s.has(q[1])) && COLORES[REST][0][2] === Math.max(...COLORES[REST].map((q) => q[2] || 1)), [...s]);
}
check('las dos de trabajo van siempre con la pintura de su lámina', carColors(CHAT).join() === '#b48a3a' && carColors(COCO).join() === '#70a6be');
check('la restaurada es la más viva; la chatarrera, la más lenta', M[REST].a60 < M[COCO].a60 && M[REST].a60 < M[CHAT].a60 && V[REST].vmax > V[COCO].vmax && V[COCO].vmax > V[CHAT].vmax, M);
check('cargadas frenan más largo', M[CHAT].frena > M[REST].frena * 1.1 && M[COCO].frena > M[REST].frena * 1.05, { rest: M[REST].frena, chat: M[CHAT].frena, coco: M[COCO].frena });
check('y se ladean más', M[CHAT].lad > M[REST].lad && M[COCO].lad > M[REST].lad, { rest: M[REST].lad, chat: M[CHAT].lad, coco: M[COCO].lad });
check('cada una con su sonido', new Set([REST, CHAT, COCO].map((i) => JSON.stringify(CAR_TYPES[i].snd))).size === 3);
const en = (id, x, z) => { let n = 0; for (let i = 0; i < 30000; i++) if (randomModelType(0, Math.random, x, z) === id) n++; return n / 300; };
check('la chatarrera se ve más en el oeste que en el centro', en(CHAT, -9000, -9000) > en(CHAT, 0, 0) * 1.4, { oeste: en(CHAT, -9000, -9000), centro: en(CHAT, 0, 0) });
const pq = parkedTypes(18), pint = new Set(pq.map((t) => CAR_TYPES[t].paint));
check('los estacionados siguen con sus colores', pq.length === 18 && pint.size >= 5, `${pint.size} colores`);
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
