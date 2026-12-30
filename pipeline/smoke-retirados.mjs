// Prueba en Node de los modelos retirados (Sail, Grand i10, Versa, Tracker, Tiggo 7 Pro, y Sonet, Creta y Picanto hasta que vuelvan
// con su modelo nuevo): no quedan en el tráfico, los parqueos, los taxis, el panel, los créditos ni los archivos; y con los que quedan,
// la calle, los parqueos y las paradas de taxis siguen llenos y variados. Al volver uno, se lo saca de RETIRADOS.
// Uso: node pipeline/smoke-retirados.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const RETIRADOS = { m_chevrolet_sail: 'Chevrolet Sail', m_hyundai_grand_i10: 'Hyundai Grand i10', m_nissan_versa: 'Nissan Versa', m_chevrolet_tracker: 'Chevrolet Tracker',
  m_chery_tiggo_7_pro: 'Chery Tiggo 7 Pro', m_kia_sonet: 'Kia Sonet', m_hyundai_creta: 'Hyundai Creta', m_kia_picanto: 'Kia Picanto' };
const IDS = Object.keys(RETIRADOS), NOMBRES = Object.values(RETIRADOS);
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
// un navegador donde ya se habían tocado en el panel dos de los retirados
globalThis.localStorage = { d: { 'gye-admin': JSON.stringify({ sec: 2, off: ['car:m_kia_picanto'], colors: { m_hyundai_creta: ['#e8e4d8'] }, freq: { m_kia_sonet: { norte: 5 } }, texts: { 'nombre:m_chevrolet_sail': 'El mío' } }) }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } };
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); };
const { CAR_TYPES } = await import('../src/actors.js');
const { DETAILED, MODELS, randomModelType, parkedTypes } = await import('../src/carmodels.js');
await import('../src/terminalterrestre.js');
const de = (t) => CAR_TYPES[t] && CAR_TYPES[t].model && CAR_TYPES[t].model.id;

// ---------- no quedan ----------
check('no son tipos de carro, ni de taxi, ni estacionados', !Object.keys(CAR_TYPES).some((t) => IDS.includes(de(t)) || IDS.some((i) => t.startsWith(i))));
check('no están en la lista de modelos ni en la de los detallados', !MODELS.some((m) => IDS.includes(m.id) || NOMBRES.includes(m.name)) && !DETAILED.some((i) => IDS.includes(i)), `${MODELS.length} modelos, ${DETAILED.length} detallados`);
const raiz = fileURLToPath(new URL('..', import.meta.url)), YO = path.basename(fileURLToPath(import.meta.url)), menciona = [];
const mira = (d) => { for (const e of fs.readdirSync(path.join(raiz, d), { withFileTypes: true })) {
  const f = d + '/' + e.name; if (e.isDirectory()) { mira(f); continue; }
  if (IDS.some((i) => e.name.startsWith(i + '.') || e.name.startsWith(i + '-'))) menciona.push(f);
  else if (/\.(js|mjs|json|html|css|md)$/.test(e.name) && fs.statSync(path.join(raiz, f)).size < 3e6) { const t = fs.readFileSync(path.join(raiz, f), 'utf8'); if ([...IDS, ...NOMBRES].some((q) => t.includes(q))) menciona.push(f); }
} };
mira('src'); mira('public');
if (/Sail|Picanto|Sonet|Creta|Versa|Tracker|Tiggo 7|Grand i10/.test(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'))) menciona.push('index.html');
check('ni un archivo ni una mención en src, public ni index.html', !menciona.length, menciona);
const cred = JSON.parse(fs.readFileSync(path.join(raiz, 'public/carros3d/index.json'), 'utf8'));
check('no salen en los créditos', !cred.some((c) => IDS.includes(c.id) || /Sail|Picanto|Sonet|Creta|Versa|Tracker|Tiggo 7|i10/i.test(c.title || '')), `${cred.length} en la lista`);
check('cada detallado tiene su archivo y sus créditos', DETAILED.every((i) => fs.existsSync(path.join(raiz, `public/carros3d/${i}.json`)) && cred.some((c) => c.id === i)), DETAILED.filter((i) => !cred.some((c) => c.id === i)));

// ---------- la calle sigue llena ----------
const N = 60000, c = {}; let tx = 0; const taxis = {};
for (let i = 0; i < N; i++) { const t = randomModelType(0.28); const m = de(t); if (!m) { check('todo lo sorteado existe', false, t); break; } c[m] = (c[m] || 0) + 1; if (/_tx$/.test(t)) { tx++; taxis[m] = (taxis[m] || 0) + 1; } }
const pc = (o, t = N) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k.slice(2), +((100 * v) / t).toFixed(1)]));
check('salen todos los que quedan', DETAILED.every((i) => c[i] > 0), pc(c));
const part = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v - (taxis[k] || 0)])), max = Math.max(...Object.values(part)) / (N - tx);
check('entre los particulares ninguno pasa de uno de cada siete', max < 1 / 7, pc(part, N - tx));
check('los taxis salen y son de más de un modelo', tx / N > 0.24 && Object.keys(taxis).length >= 2 && Math.max(...Object.values(taxis)) / tx < 0.7, pc(taxis, tx));
for (const n of [18, 10]) { const p = parkedTypes(n), m = new Set(p.map(de)); check(`los ${n} estacionados: completos y variados`, p.length === n && m.size >= n * 0.5 && ![...m].some((i) => IDS.includes(i)), [...m].map((i) => i.slice(2))); }
const fila = Object.keys(CAR_TYPES).filter((t) => CAR_TYPES[t].group === 'taxi_p');
check('la parada del Terminal Terrestre tiene cuatro modelos', fila.length === 4 && new Set(fila.map(de)).size === 4 && fila.every((t) => CAR_TYPES[t].taxi), fila.map(de));
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
