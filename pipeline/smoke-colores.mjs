// Prueba de los colores de fábrica de cada carro (src/colores.js y pipeline/colores-fuentes.json): que todos los modelos tengan su
// lista con sus fuentes, que en la calle y en los parqueos salgan solo con esos, que la F-600, la chiva, las Kodiak, las Hino Dutro y las Datsun de trabajo sigan con los de sus láminas,
// y que las listas viejas guardadas en el panel no tapen a las de fábrica.  node pipeline/smoke-colores.mjs
import fs from 'node:fs';
const mem = new Map([['gye-admin', JSON.stringify({ own: true, sec: 2, off: [], colors: { m_kia_rio: ['#f3f3f0', '#a51f24'] }, freq: { m_kia_rio: { centro: 2 } }, pick: { m_deepal_propio: '#a51f24' } })]]);
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; if (!ok || !process.env.CORTO) console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); };
const { CAR_TYPES } = await import('../src/actors.js');
const { MODELS, carColors, pickPaint, parkedTypes, ownPaint, ownColors, OWN_ID, MERCURY_SILVER } = await import('../src/carmodels.js');
const { COLORES, nombreColor } = await import('../src/colores.js');
const { adminPrefs } = await import('../src/adminprefs.js');
const F = JSON.parse(fs.readFileSync(new URL('./colores-fuentes.json', import.meta.url), 'utf8')).modelos;

const LAMINA = { m_ford_f_600: ['#c4302a'], m_chiva_fiestera: ['#a683bb'], m_chevrolet_kodiak_4x4: ['#2664ca'], m_chevrolet_kodiak_volqueta: ['#4a74ac'], m_chevrolet_kodiak_tanquero: ['#cec8b6'], m_hino_dutro_furgon: ['#eceff2'], m_hino_dutro_gas: ['#eceff2'], m_hino_dutro_cerdos: ['#eceff2'], m_datsun_1200_chatarrera: ['#b48a3a'], m_datsun_1200_cocos: ['#70a6be'] };
const faltan = [], malos = [], sinFuente = [], distintos = [], calle = [];
for (const m of [...MODELS, CAR_TYPES.m_deepal_propio.model]) {
  if (LAMINA[m.id]) continue;
  const L = COLORES[m.id];
  if (!L || !L.length) { faltan.push(m.id); continue; }
  if (new Set(L.map((c) => c[1])).size !== L.length || new Set(L.map((c) => c[0])).size !== L.length || L.some((c) => !c[0] || !/^#[0-9a-f]{6}$/.test(c[1]) || (c[2] !== undefined && !(c[2] > 0)))) malos.push(m.id);
  const f = F[m.id], g = f && (f.igual_a ? F[f.igual_a] : f);
  if (!g || !g.version || !g.mercado || !(g.fuentes || []).length) sinFuente.push(m.id);
  else if (g.tonos.map((t) => t.nombre + t.hex).join() !== L.map((c) => c[0] + c[1]).join()) distintos.push(m.id);
  const s = new Set(Array.from({ length: 1500 }, () => pickPaint(Math.random, m.id)));
  if (s.size !== L.length || L.some((c) => !s.has(c[1]))) calle.push(m.id);
}
check('todos los modelos tienen su lista de fábrica', !faltan.length, faltan);
check('con nombres y tonos válidos, sin repetir', !malos.length, malos);
check('y sus fuentes, con versión y país', !sinFuente.length, sinFuente);
check('las fuentes dicen lo mismo que el juego', !distintos.length, distintos);
check('en la calle salen todos los suyos y ninguno más', !calle.length, calle);
check('no sobra ninguna lista', Object.keys(COLORES).every((id) => CAR_TYPES[id]), Object.keys(COLORES).filter((id) => !CAR_TYPES[id]));
for (const [id, c] of Object.entries(LAMINA)) check(`${id}: sigue con la pintura de su lámina`, carColors(id).join() === c.join() && pickPaint(Math.random, id) === c[0]);
const P = parkedTypes(24);
check('los estacionados también', P.every((t) => { const T = CAR_TYPES[t]; return carColors(T.model.id).includes(T.paint); }));
const n = Array.from({ length: 4000 }, () => pickPaint(Math.random, 'm_kia_pregio')).filter((c) => nombreColor('m_kia_pregio', c).includes('White')).length;
check('la Pregio casi siempre es blanca', n > 2000 && n < 3200, `${Math.round(n / 40)} %`);
check('cada tono tiene su nombre; uno puesto a mano, no', nombreColor('m_toyota_hilux', carColors('m_toyota_hilux')[0]) === 'Súper blanco' && nombreColor('m_toyota_hilux', '#123456') === '');

// ---------- lo guardado en el panel ----------
check('una lista vieja no tapa la de fábrica', !adminPrefs.colors('m_kia_rio') && carColors('m_kia_rio').length === COLORES.m_kia_rio.length);
check('queda una copia, y lo demás sigue', mem.get('gye-admin-colores-antes') === '{"m_kia_rio":["#f3f3f0","#a51f24"]}' && adminPrefs.freq('m_kia_rio', 'centro') === 2 && ownPaint() === '#a51f24');
adminPrefs.setPick(OWN_ID, null);
check('tu Deepal: su plateado y los demás del S05', ownPaint() === MERCURY_SILVER && ownColors().join() === carColors('m_deepal_s05').join() && MERCURY_SILVER === '#c5cacf');
adminPrefs.setColors('m_kia_rio', ['#ffffff']);
const g = JSON.parse(mem.get('gye-admin'));
check('lo que se escoge ahora sí se guarda y manda', g.pal === 2 && g.colors.m_kia_rio.join() === '#ffffff' && carColors('m_kia_rio').join() === '#ffffff');
adminPrefs.setBase(JSON.parse(adminPrefs.export())); adminPrefs.useBase();
check('y lo copiado vale para todos', carColors('m_kia_rio').join() === '#ffffff');
adminPrefs.setBase({ sec: 2, off: [], colors: {}, freq: {} });
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
