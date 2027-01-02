// La ficha de manejo de cada vehículo (src/fichas.js): que ninguno se quede sin la suya, que de verdad se manejen distinto y
// que lo que se cambia en el panel se sienta y se pueda deshacer. Si falla «tiene su ficha», es un vehículo nuevo: hay que
// investigar sus datos reales y agregarlos (README, «Agregar un vehículo»).
// Uso: node pipeline/smoke-fichas.mjs [--tabla]     (--tabla: escribe también cómo queda cada uno)
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v), removeItem: (k) => guardado.delete(k) };
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
await R.init();
const { CAR_TYPES, handling } = await import('../src/actors.js');
await import('../src/carmodels.js'); await import('../src/parked.js');
const { specDe } = await import('../src/rapierfisica.js'), { mide, vuelca, sube } = await import('./mide-manejo.mjs');
const { PARAMS, REAL, claveDe, realDe, realParam, tieneFicha, deFabrica, limpiaManejo, valoresDe, fichaDe, arma, ceroA } = await import('../src/fichas.js');
const { adminPrefs, clean } = await import('../src/adminprefs.js');
const fuentes = JSON.parse(fs.readFileSync(new URL('./fichas-fuentes.json', import.meta.url), 'utf8'));
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok' : 'FALLA'}  ${n}${x !== '' && (!ok || typeof x === 'string') ? ' · ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };

// ---------- todos tienen la suya ----------
const tipos = Object.entries(CAR_TYPES), claves = new Map(); // clave → el primer tipo que la usa
for (const [id, t] of tipos) { const c = claveDe(id, t); if (!claves.has(c)) claves.set(c, id); }
check(`cada vehículo tiene su ficha investigada (${tipos.length} tipos, ${claves.size} manejos)`, tipos.length > 80 && tipos.every(([id, t]) => tieneFicha(id, t)), tipos.filter(([id, t]) => !tieneFicha(id, t)).map(([id]) => id));
const F = fuentes.fichas || fuentes;
const sinFuente = Object.keys(REAL).filter((id) => !(F[id] && (F[id].fuentes || []).some((u) => /^https:\/\//.test(u))));
check('cada ficha dice de dónde salió', !sinFuente.length, sinFuente);
const raras = Object.entries(REAL).filter(([, d]) => !(d[2] > 5 && d[4] > 0.5 && d[5] > 5 && d[6] > 90 && 'DT4'.includes(d[7])));
check('las fichas traen velocidad, potencia, torque, peso y tracción', !raras.length, raras.map(([id]) => id));
const fuera = [...claves].filter(([c, id]) => { const f = deFabrica(c, CAR_TYPES[id]); return PARAMS.some((p) => limpiaManejo(p.k, f[p.k]) !== f[p.k]); });
check('los valores de fábrica caben en los controles del panel', !fuera.length, fuera);
// dos modelos distintos no pueden quedar iguales (las pintas de un mismo modelo, sí)
const vistos = new Map(), iguales = [];
for (const [c, id] of claves) { const k = JSON.stringify(deFabrica(c, CAR_TYPES[id])), r = realDe(c).id; if (vistos.has(k) && vistos.get(k)[1] !== r) iguales.push([vistos.get(k)[0], c]); vistos.set(k, [c, r]); }
check('no hay dos modelos con el mismo manejo', !iguales.length, iguales);

// ---------- cómo se siente cada uno ----------
// (con las ruedas donde las tiene dibujadas, como en el juego: de ellas depende cuánto se ladea)
const ruedas = (id) => { for (const n of [id, claveDe(id, CAR_TYPES[id])]) { const f = new URL(`../public/carros3d/${n}.json`, import.meta.url); if (fs.existsSync(f)) { const w = JSON.parse(fs.readFileSync(f, 'utf8')).wheel; if (w && w.pos && w.pos.length === 4) return w.pos.map((q) => [q[0], q[2]]); } } return null; };
const S = {}, M = {}, spec = (id, v) => specDe(CAR_TYPES[id], handling(CAR_TYPES[id]), ruedas(id), v ? arma(id, CAR_TYPES[id], { ...valoresDe(claveDe(id, CAR_TYPES[id]), CAR_TYPES[id]), ...v }) : fichaDe(id, CAR_TYPES[id]));
for (const [c, id] of claves) { S[c] = spec(id); M[c] = mide(R, CAR_TYPES[id], S[c]); }
if (process.argv.includes('--tabla')) for (const [c, m] of Object.entries(M)) { const f = S[c].ficha; console.log(`     ${c}: ${Math.round(f.masa)} kg, 0 a 60 en ${m.a60.toFixed(1)} s, máxima ${m.max.toFixed(0)}, frena en ${m.frena.toFixed(1)} m, curva ${m.g.toFixed(2)} g, sube ${Math.round(f.pend * 100)} %`); }
const malos = (f) => Object.keys(M).filter((c) => !f(c, M[c], S[c].ficha));
let q = malos((c, m, f) => m.max > f.max * 3.6 * 0.96 && m.max < f.max * 3.6 * 1.03); check('cada uno llega a su velocidad máxima', !q.length, q);
q = malos((c, m) => m.quieto || c === 'chocon'); check('frenados se quedan quietos', !q.length, q);
q = malos((c, m) => m.a60 < 14 || c === 'chocon'); check('ninguno tarda una eternidad en arrancar', !q.length, q);
const comun = ['sedan', 'hatch', 'suv'];
q = malos((c, m, f) => !comun.includes(f.tipo) || m.up > 0.9); check('un carro común no se vuelca solo por doblar', !q.length, q);
q = Object.keys(S).filter((c) => S[c].ficha.max * 3.6 > 40 && (vuelca(R, S[c], 30) || vuelca(R, S[c], 45))); check('ninguno se vuelca despacio, ni con todo el volante', !q.length, q);
q = ['m_chiva_fiestera', 'camion', 'rig_box', 'mixer', 'm_chevrolet_vitara_4x4'].filter((c) => !vuelca(R, S[c], Math.min(80, S[c].ficha.max * 3.6 - 4))); check('los altos y los cargados sí se vuelcan doblando a fondo rápido', !q.length, q);
check('el mismo tráiler, sin su contenedor, no', !vuelca(R, S.rig_flat, 80));
// el peso que llevan
const cargado = spec('m_toyota_hilux_platanos'), mc = mide(R, CAR_TYPES.m_toyota_hilux_platanos, cargado), h = M.m_toyota_hilux;
check('la Hilux con plátanos arranca y frena peor que vacía', cargado.masa > S.m_toyota_hilux.masa + 700 && mc.a60 > h.a60 * 1.15 && mc.frena > h.frena * 1.08, `${h.a60.toFixed(1)} y ${mc.a60.toFixed(1)} s`);
check('el tráiler con contenedor pesa y tarda mucho más que sin él', M.rig_box.a60 > M.rig_flat.a60 * 1.6 && S.rig_box.masa > S.rig_flat.masa * 1.8, `${M.rig_flat.a60.toFixed(1)} y ${M.rig_box.a60.toFixed(1)} s`);
const vacio = mide(R, CAR_TYPES.bus_urbano, spec('bus_urbano', { gente: 1 }));
check('el bus lleno arranca más lento que vacío', M.bus_urbano.a60 > vacio.a60 * 1.25, `${vacio.a60.toFixed(1)} y ${M.bus_urbano.a60.toFixed(1)} s`);
// que se noten entre ellos
check('un eléctrico potente sale mucho antes que un sedán, y el sedán que un clásico', M.m_byd_seal.a60 < M.m_chevrolet_aveo.a60 * 0.6 && M.m_chevrolet_aveo.a60 < M.m_vw_escarabajo.a60 * 0.7, `${M.m_byd_seal.a60.toFixed(1)}, ${M.m_chevrolet_aveo.a60.toFixed(1)} y ${M.m_vw_escarabajo.a60.toFixed(1)} s`);
// las cuestas
for (const [c, si, no] of [['m_toyota_hilux', 0.6, 0.85], ['m_chevrolet_aveo', 0.3, 0.45], ['bus_urbano', 0.28, 0.42], ['m_chevrolet_vitara_4x4', 0.6, 0], ['m_lada_niva', 0.7, 0.95], ['m_toyota_land_cruiser_fj40', 0.75, 1.02], ['m_jeep_cj_5_v8', 0.72, 1.0], ['m_chevrolet_blazer_k5', 0.72, 1.02], ['m_ford_f_350', 0.65, 0.95]]) {
  const a = sube(R, S[c], si), b = no ? sube(R, S[c], no) : -1;
  check(`${c}: arranca en una cuesta de ${Math.round(si * 100)} %${no ? ` y en una de ${Math.round(no * 100)} % no puede` : ''}`, a > 4 && b < 1, `${a.toFixed(0)} y ${b.toFixed(0)} m`);
}
{ // la tracción: a fondo en curva, el de atrás se cruza más que el de adelante
  const cruza = (trac) => mide(R, CAR_TYPES.m_chevrolet_aveo, spec('m_chevrolet_aveo', { trac, hp: 250, nm: 350 })).cru, d = cruza('D'), t = cruza('T');
  check('con tracción trasera se va más de cola que con delantera', t > d * 1.2, `${d.toFixed(1)}° y ${t.toFixed(1)}°`);
}

// ---------- el panel ----------
const id = 'm_kia_rio', t = CAR_TYPES[id], c = claveDe(id, t), antes = JSON.stringify(fichaDe(id, t));
adminPrefs.setManejo(c, 'vmax', 60); adminPrefs.setManejo(c, 'trac', 'T'); adminPrefs.setManejo(c, 'kg', 3000);
check('lo que se cambia en el panel llega al manejo', Math.abs(fichaDe(id, t).max * 3.6 - 60) < 0.1 && fichaDe(id, t).trac === 0 && fichaDe(id, t).masa === 3070 && mide(R, t, spec(id)).max < 62);
check('y a ningún otro', JSON.stringify(valoresDe('m_kia_soluto', CAR_TYPES.m_kia_soluto)) === JSON.stringify(deFabrica('m_kia_soluto', CAR_TYPES.m_kia_soluto)));
check('queda guardado y va en lo que se copia', JSON.parse(guardado.get('gye-admin')).manejo[c].vmax === 60 && clean(JSON.parse(adminPrefs.export())).manejo[c].trac === 'T');
adminPrefs.setManejo(c, 'kg', null);
check('restablecer uno deja los demás', valoresDe(c, t).kg === deFabrica(c, t).kg && valoresDe(c, t).vmax === 60);
adminPrefs.setManejo(c, null, null);
check('restablecer todo lo deja como de fábrica', JSON.stringify(fichaDe(id, t)) === antes && !adminPrefs.manejo(c));
check('lo que no vale se descarta', limpiaManejo('vmax', 'x') === null && limpiaManejo('trac', 'Z') === null && limpiaManejo('nada', 3) === null && limpiaManejo('vmax', 9999) === 220 && !Object.keys(clean({ manejo: { 'a b': { vmax: 3 }, m_kia_rio: 4, x: { vmax: {} } } }).manejo).length);
check('el taxi comparte la ficha de su modelo', claveDe('m_kia_soluto_tx', CAR_TYPES.m_kia_soluto_tx || {}) === 'm_kia_soluto');
check('el panel sabe el dato real', realParam('m_kia_rio', 'vmax').v === 185 && realParam('m_kia_rio', 'agarre') === null && ceroA(fichaDe('m_byd_seal', CAR_TYPES.m_byd_seal), 100) < ceroA(fichaDe('m_vw_escarabajo', CAR_TYPES.m_vw_escarabajo), 100));
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
