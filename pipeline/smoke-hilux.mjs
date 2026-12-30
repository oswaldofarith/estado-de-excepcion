// Prueba en Node de la Toyota Hilux de una cabina (src/carmodels.js, pipeline/toyota-hilux): mide lo que dice la lámina, trae cuatro
// ruedas y dos puertas, el balde es hueco, y sus tres cargas (cajas, víveres y plátanos) van apoyadas y dentro del balde.
// Uso: node pipeline/smoke-hilux.mjs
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
const { DETAILED, MODELS, randomModelType, parkedTypes, modelLabel, CARGAS } = await import('../src/carmodels.js');
const nt = (d, k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const { buildCarBody, buildCarga } = await import('../src/carbody.js');
const ID = 'm_toyota_hilux', T = CAR_TYPES[ID], J = lee(`carros3d/${ID}.json`), d = decode(J), [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos), Q = ['cajas', 'viveres', 'platanos'];
const kb = (...l) => l.reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);

// ---------- la camioneta ----------
check('mide lo de la lámina: 5,325 × 1,800 × 1,690 m', T.L === 5.325 && T.W === 1.8 && T.H === 1.69 && Math.abs(b[0] - a[0] - T.L) < 0.03 && b[2] - a[2] < T.W + 0.32 && a[1] > 0.1, [a, b]);
const ejes = [...new Set(d.wheel.pos.map((p) => +p[0].toFixed(2)))];
check('y 3,085 m entre ejes', ejes.length === 2 && Math.abs(Math.abs(ejes[0] - ejes[1]) - 3.085) < 0.03, ejes);
const w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
check('cuatro ruedas redondas, centradas en su eje y pisando la calle, y dos puertas', d.wheel.pos.length === 4 && nt(d, 'doorR') > 100 && nt(d, 'doorL') > 100 && !d.parts.doorRL && Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
check('liviana de cerca y de lejos', nt(d, 'body') + 4 * nt(d, 'wheel') < 24000 && nt(d, 'far') < 5000, { cerca: nt(d, 'body') + 4 * nt(d, 'wheel') + nt(d, 'doorR') + nt(d, 'doorL'), lejos: nt(d, 'far') });
check('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
check('no pesa más que los demás modelos completos', kb('.json', '.webp', '-m.webp') < 1300, `${kb('.json', '.webp', '-m.webp').toFixed(0)} KB, y las cargas ${kb('_cargas.json', '_cargas.webp').toFixed(0)} KB, solo cuando hay una cargada`);
check('faros y luces de atrás en su sitio', nt(d, 'head') > 20 && nt(d, 'tail') > 4 && caja(d.parts.head.pos)[0][0] > 1.8 && caja(d.parts.tail.pos)[1][0] < -2.2);
// a qué altura se topa desde arriba, en (x, z)
const cae = (P, x, z) => { let y = -9; const p = P.pos, q = P.idx; for (let i = 0; i < q.length; i += 3) { const [A, B, C] = [q[i] * 3, q[i + 1] * 3, q[i + 2] * 3], D = (p[B + 2] - p[C + 2]) * (p[A] - p[C]) + (p[C] - p[B]) * (p[A + 2] - p[C + 2]); if (Math.abs(D) < 1e-9) continue; const u = ((p[B + 2] - p[C + 2]) * (x - p[C]) + (p[C] - p[B]) * (z - p[C + 2])) / D, v = ((p[C + 2] - p[A + 2]) * (x - p[C]) + (p[A] - p[C]) * (z - p[C + 2])) / D, k = 1 - u - v; if (u < -1e-6 || v < -1e-6 || k < -1e-6) continue; y = Math.max(y, u * p[A + 1] + v * p[B + 1] + k * p[C + 1]); } return y; };
const XS = [-2.3, -1.9, -1.5, -1.1, -0.7], ZS = [-0.45, -0.2, 0, 0.2, 0.45], bordo = Math.min(...[-2, -1.4, -0.8].map((x) => Math.max(...[0.72, 0.76, 0.8, 0.84].map((z) => cae(d.parts.body, x, z)))));
for (const k of ['body', 'far']) { const f = XS.flatMap((x) => ZS.map((z) => cae(d.parts[k], x, z))); check(`el balde vacío es hueco (${k === 'body' ? 'de cerca' : 'de lejos'})`, Math.max(...f) < bordo - 0.3 && Math.min(...f) > 0.45, { piso: [Math.min(...f), Math.max(...f)], bordo }); }
const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#c01818'), z = col('#1840c0');
check('se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);

// ---------- las cargas ----------
const G = decode(lee(`carros3d/${ID}_cargas.json`)), piso = Math.max(...XS.flatMap((x) => ZS.map((z) => cae(d.parts.body, x, z))));
for (const k of Q) for (const f of ['', 'F']) {
  const [p, q] = caja(G.parts[k + f].pos), n = nt(G, k + f);
  check(`${CARGAS[k]}${f ? ', de lejos' : ''}: apoyada, dentro del balde y liviana`, p[1] < piso + (f ? 0.2 : 0.06) && p[1] > piso - 0.12 && p[0] > a[0] + 0.02 && q[0] < -0.2 && p[2] > -0.93 && q[2] < 0.93 && q[1] < 1.95 && q[1] > bordo && n < (f ? 1700 : 9000), { p, q, n });
}
const mD = MODELS.find((m) => m.id === ID);
for (const k of Q) { const g = buildCarga(mD, k); g.computeBoundingBox(); const s = g.boundingBox; check(`${CARGAS[k]}, la sencilla: dentro del balde`, s.min.x > -2.66 && s.max.x < 0 && Math.abs(s.min.z) < 0.78 && s.max.z < 0.78 && s.max.y < 1.9, [s.min, s.max]); g.dispose(); }
for (const far of [false, true]) { const g = buildCarBody(mD, '#e9eae6', false, null, far); g.computeBoundingBox(); const s = g.boundingBox; check(`la sencilla${far ? ' de lejos' : ''} mide lo mismo`, Math.abs(s.max.x - s.min.x - T.L) < 0.15 && Math.abs(s.max.y - T.H) < 0.12, [s.min, s.max]); g.dispose(); }

// ---------- en el juego ----------
check('sale en el tráfico, hecha para el juego y sin la de Sketchfab', DETAILED.includes(ID) && MODELS.filter((m) => /Hilux/.test(m.name)).length === 1 && lee('carros3d/index.json').some((q) => q.id === ID && q.license === 'propio' && !/sketchfab/i.test(JSON.stringify(q))), lee('carros3d/index.json').find((q) => q.id === ID));
const u = {}; let n = 0; const N = 60000; for (let i = 0; i < N; i++) { const t = randomModelType(0.25); if (CAR_TYPES[t].model?.id === ID) { n++; u[t] = (u[t] || 0) + 1; } }
check('de cada cien carros salen unas pocas, vacías y con las tres cargas', n > N * 0.01 && n < N * 0.06 && Object.keys(u).length === 4 && Object.values(u).every((x) => x > n * 0.12), { total: `${((100 * n) / N).toFixed(1)} %`, ...u });
for (const k of ['', ...Q]) {
  const t = ID + (k ? '_' + k : ''), K = CAR_TYPES[t], m = K.make(t), B = m.userData.body, v = { type: t, t: K, mesh: m, pos: { x: 0, z: 0 } };
  check(`${t}: ${k ? 'lleva su carga colgada de la carrocería' : 'sale vacía'}`, K && K.L === T.L && (k ? K.carga === k && B.userData.carga?.parent === B : !B.userData.carga), modelLabel(v).name);
}
const en = parkedTypes(18), mio = en.filter((t) => CAR_TYPES[t].model.id === ID).length, pint = new Set(en.map((t) => CAR_TYPES[t].paint));
check('en los parqueos no se repite de más y los estacionados siguen de varios colores', en.length === 18 && mio < 5 && pint.size >= 5, { mio, colores: pint.size });
await import('../src/missions.js').then(() => check('la camioneta gris de la historia es esta, gris y vacía', CAR_TYPES.mis_gris?.model?.id === ID && CAR_TYPES.mis_gris.paint === '#5d6166' && !CAR_TYPES.mis_gris.carga)).catch((x) => check('la camioneta gris de la historia', false, String(x)));
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
