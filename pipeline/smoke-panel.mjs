// Prueba en Node del panel de administración (src/admin.js): que ningún vehículo hecho con Tripo se quede fuera.
// Mira los modelos que hay en public/carros3d (el índice dice cuáles salieron de un modelo generado con IA; los que no
// están en el índice, como los buses y el recolector, son todos del juego) y exige que cada uno esté en src/tripo.js, que
// tenga su ficha en el panel con nombre, que se pueda ver entero y que el buscador lo encuentre.
// Uso: node pipeline/smoke-panel.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, addEventListener() {} };
globalThis.addEventListener ||= () => {};
const pub = (f) => new URL('../public/' + f, import.meta.url);
globalThis.fetch = async (u) => { const f = pub(String(u).replace(/^\.\//, '')); return fs.existsSync(f) ? { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) } : { ok: false, status: 404 }; };
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };

const { TRIPO } = await import('../src/tripo.js');
const { CAR_TYPES } = await import('../src/actors.js');
await import('../src/missions.js'); // la Tahoe
await import('../src/citylife.js'); // los buses
await import('../src/traffic.js'); // el recolector, el bus de calle y la mototaxi
const { Admin } = await import('../src/admin.js');
const { loadIndex, hasDetail, detId, baseDe } = await import('../src/car3d.js');

// ---------- los archivos ----------
const index = JSON.parse(fs.readFileSync(pub('carros3d/index.json'), 'utf8')), enIndice = new Map(index.map((e) => [e.id, e]));
const archivos = fs.readdirSync(pub('carros3d')).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5));
const deTripo = archivos.filter((id) => !enIndice.has(id) || /generado con IA/i.test(enIndice.get(id).title));
check('hay modelos hechos con Tripo', deTripo.length >= 7, deTripo.join(', '));
for (const id of deTripo) check(`«${id}» está en la lista de src/tripo.js`, !!(TRIPO[id] && TRIPO[id].length), TRIPO[id] ? '' : '→ agrégalo ahí para que salga en el panel');

// ---------- sus fichas ----------
const a = new Admin({ getLandmarks: () => null }), items = a.catalog();
loadIndex(); for (let i = 0; i < 50 && !loadIndex(); i++) await new Promise((r) => setTimeout(r, 20));
const busca = (q) => { a.filter = q; const l = a.visible(); a.filter = ''; return l; };
const tripo = busca('tripo');
for (const id of deTripo) for (const f of TRIPO[id] || []) {
  const it = items.find((q) => q.id === f);
  if (!it) { check(`${f} sale en el panel`, false, `(modelo ${id})`); continue; }
  const t = CAR_TYPES[it.type];
  check(`${it.name}: va con los hechos con Tripo`, it.tripo && (it.group === 'Hechos con Tripo' || it.own), it.group);
  check(`${it.name}: se ve con su modelo`, it.m ? (id.endsWith('_cargas') ? !!it.m.o.cargas && baseDe(detId(it.m)) + '_cargas' === id : baseDe(detId(it.m)) === id && hasDetail(id)) : !!(t.completo || t.vitrina));
  check(`${it.name}: con su nombre y su descripción`, !!it.name && it.name !== it.type && !!it.sub, it.sub);
  check(`${it.name}: lo encuentra el buscador`, tripo.includes(it) && busca(it.name).includes(it) && busca(it.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).includes(it));
}
for (const [q, f] of [['tahoe', 'veh:mis_tahoe'], ['haval', 'car:m_haval_h6'], ['ora 5', 'car:m_great_wall_ora_5'], ['deepal', 'car:m_deepal_s05'], ['articulado', 'veh:metro'], ['metrovia', 'veh:metro2_T4'], ['troncal 4', 'veh:metro2_T4'], ['bus urbano', 'veh:bus_urbano'], ['recolector', 'veh:basura'], ['basura', 'veh:basura']])
  check(`buscar «${q}»`, busca(q).some((it) => it.id === f));
const sobran = tripo.filter((it) => !deTripo.some((id) => (TRIPO[id] || []).includes(it.id)));
check('en ese grupo no hay ninguno sin su modelo', !sobran.length, sobran.map((it) => it.name).join(', '));
const nombres = items.filter((it) => it.tab === 'car' && !it.own).map((it) => it.name);
check('no hay dos vehículos con el mismo nombre', new Set(nombres).size === nombres.length, nombres.filter((n, i) => nombres.indexOf(n) !== i).join(', '));
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
