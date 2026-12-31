// Los ajustes del panel de administración (admin.js): qué modelos están apagados, los colores con que sale cada
// carro en la calle y la frecuencia de cada carro por sector (sectores.js). Solo depende de sectores.js (que no
// importa nada), para que lo lean carmodels.js, crowd.js, north.js y landmarks.js sin importarse entre ellos.
//
// De dónde salen: valen los globales, los mismos para todos los jugadores (globales.js los lee al cargar y cada
// tanto, y los guarda cuando quien arma el juego cambia algo en el panel con su llave puesta). Si no se pueden leer,
// los que vienen con el juego (public/admin.json). «rev» dice cuál copia es más nueva; 0 = nadie ha guardado todavía.
// Lo que se cambia en el panel y aún no se guarda para todos queda en este navegador (localStorage 'gye-admin') y
// solo se ve en esa visita. En la siguiente mandan los globales y esos cambios quedan aparte ('gye-admin-antes')
// para guardarlos o descartarlos en el panel: nunca tapan lo global. Mientras rev sea 0, lo de este navegador sigue
// valiendo aquí, como antes de que los ajustes fueran globales.
// Un ajuste nuevo del panel va en datos() y en clean(): con eso ya es global.
//
// Las claves de apagado: 'car:<modelo>' (m_chevrolet_aveo…), 'ped:<tipo>' (man, woman, teen, old, kid),
// 'p3d:<modelo>' (los peatones con modelo 3D propio, peatones3d.js), 'site:<lugar>' (los que arma north.js al acercarse), 'lm:<lugar>' (los fijos de landmarks.js) y
// 'hook:<edificio>' (los edificios del mapa que se reemplazan por uno hecho a mano), y las reglas del juego:
// 'juego:persecucion' (la policía y los militares te persiguen), 'juego:dano' (los choques dañan los carros),
// 'juego:lluvia' (llueve) y 'juego:diaynoche' (el reloj avanza; apagado, siempre de día).
// colors: { modelo: ['#rrggbb', …] } (sin entrada: los de fábrica, colores.js); freq: { modelo: { sector: veces } }
// (sin entrada: 1; 0 = no sale en ese sector). La gente usa la misma tabla: 'ped:<tipo>' (cuánto sale cada tipo de
// persona en cada sector) y 'ped:*' (cuánta gente camina en ese sector).
// texts: { clave: texto } los textos cambiados: 'nombre:<modelo>' (el nombre del carro que se ve al subirse) y
// 'desc:<lugar>' (la descripción que se abre al tocar el aviso del lugar); sin entrada, el texto del juego.
// pick: { modelo: '#rrggbb' } el color escogido para el carro del personaje (m_deepal_propio): con él sale y, si se
// cambia con el juego andando, se pinta de una vez; sin entrada, el plateado de siempre. Su lista de colores
// (colors.m_deepal_propio) es solo la paleta de donde se escoge en el panel. Lo que se le había cambiado al Ceibo Estero, el
// carro que tenía antes (m_ceibo_estero), pasa al de ahora: su color, su paleta y el nombre que se le puso.
// manejo: { vehículo: { parámetro: valor } } lo cambiado en su ficha de manejo (fichas.js dice cuáles hay y entre qué valores);
// sin entrada, el de fábrica.
// sec: 2 marca que las frecuencias son de los ocho sectores de ahora; sin esa marca son de los seis de antes y se
// pasan a los de ahora (OLD_SECTORS en sectores.js): el Norte de antes vale para el Norte y Samborondón, el Oeste
// para el Oeste y la vía a la Costa, el Centro para el Centro y el Sur, y la Aurora para el Daule.
// pal: 2 marca que las listas de colores se armaron sobre los de fábrica; las de antes partían de la paleta inventada que tenían
// todos, así que se sueltan y el modelo sale en los suyos (quedan copiadas en 'gye-admin-colores-antes').
import { OLD_SECTORS } from './sectores.js';
import { cambios, pon, cuantos } from './ajustes-mezcla.js';

const KEY = 'gye-admin', KEY_ANTES = 'gye-admin-antes';

const off = new Set();
let paint = {}; // último color que se vio en el visor, por modelo (solo para el visor)
let colors = {}, freq = {}, texts = {}, pick = {}, manejo = {};
let own = false; // hay cambios de este navegador que no se han guardado para todos
let base = null, rev = 0;
let desde = null; // los ajustes sobre los que se hicieron esos cambios (null: sobre nada)
let sesion = false; // se cambió algo en esta visita
let viejos = false; // lo de este navegador viene de antes y falta que quien arma el juego diga si se guarda para todos

const HEX = /^#[0-9a-f]{6}$/;
const SEC = 2, PAL = 2;
const sinPaletaVieja = (d) => (d && d.colors && d.pal !== PAL ? { ...d, colors: {} } : d);
function oldToNew(s) {
  const o = {};
  for (const [k, v] of Object.entries(s)) for (const n of OLD_SECTORS[k] || []) if (o[n] == null || k === 'aurora') o[n] = v;
  return o;
}
const OLD_OWN = 'm_ceibo_estero', OWN = 'm_deepal_propio';
function ownNew(o, pre = '') {
  if (!o || typeof o !== 'object' || !(pre + OLD_OWN in o)) return o;
  const { [pre + OLD_OWN]: v, ...r } = o;
  return { [pre + OWN]: v, ...r };
}
export function clean(d) {
  const r = { sec: SEC, pal: PAL, off: [], colors: {}, freq: {}, texts: {}, pick: {}, manejo: {} };
  if (!d || typeof d !== 'object') return r;
  d = { ...d, colors: ownNew(d.colors), pick: ownNew(d.pick), texts: ownNew(d.texts, 'nombre:') };
  if (Array.isArray(d.off)) r.off = d.off.filter((k) => typeof k === 'string');
  if (d.colors && typeof d.colors === 'object')
    for (const [id, l] of Object.entries(d.colors)) {
      const v = Array.isArray(l) ? [...new Set(l.map((c) => String(c).toLowerCase()).filter((c) => HEX.test(c)))] : [];
      if (v.length) r.colors[id] = v;
    }
  if (d.freq && typeof d.freq === 'object')
    for (const [id, s0] of Object.entries(d.freq)) {
      if (!s0 || typeof s0 !== 'object') continue;
      const s = d.sec === SEC ? s0 : oldToNew(s0);
      const o = {};
      for (const [k, n] of Object.entries(s)) if (n !== null && n !== '' && Number.isFinite(+n) && +n >= 0 && +n !== 1) o[k] = Math.min(10, +n);
      if (Object.keys(o).length) r.freq[id] = o;
    }
  if (d.pick && typeof d.pick === 'object')
    for (const [id, c] of Object.entries(d.pick)) { const v = String(c).toLowerCase(); if (HEX.test(v)) r.pick[id] = v; }
  if (d.texts && typeof d.texts === 'object')
    for (const [k, t] of Object.entries(d.texts)) {
      const v = typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, 600) : '';
      if (v && /^(nombre|desc):[\w-]+$/.test(k)) r.texts[k] = v;
    }
  if (d.manejo && typeof d.manejo === 'object')
    for (const [id, m] of Object.entries(d.manejo)) {
      if (!m || typeof m !== 'object' || !/^\w+$/.test(id)) continue;
      const o = {};
      for (const [k, v] of Object.entries(m)) if (/^[a-z]+$/.test(k)) { if (typeof v === 'number' && Number.isFinite(v)) o[k] = v; else if (typeof v === 'string' && /^\w$/.test(v)) o[k] = v; }
      if (Object.keys(o).length) r.manejo[id] = o;
    }
  return r;
}
function apply(d) {
  off.clear();
  for (const k of d.off) off.add(k);
  colors = d.colors; freq = d.freq; texts = d.texts; pick = d.pick; manejo = d.manejo;
}
try {
  const raw = globalThis.localStorage.getItem(KEY);
  if (raw) {
    const d = JSON.parse(raw);
    if (d && d.paint && typeof d.paint === 'object') paint = d.paint;
    // lo de antes de este cambio solo guardaba lo apagado y el color del visor
    if (d && (d.own || (Array.isArray(d.off) && d.off.length))) {
      own = viejos = true;
      apply(clean(sinPaletaVieja(d)));
      if (d.desde) desde = clean(d.desde);
      if (d.pal !== PAL && d.colors && Object.keys(d.colors).length) { try { globalThis.localStorage.setItem(KEY + '-colores-antes', JSON.stringify(d.colors)); } catch { /* sin copia */ } }
    }
  }
} catch { /* sin almacenamiento o dato roto: los ajustes del juego */ }

const listeners = [], ediciones = [];
const emit = (k, on) => { for (const f of listeners) f(k, on); };
// todos los ajustes en un objeto: es lo que se guarda, se copia y se compara
const datos = () => JSON.parse(JSON.stringify({ sec: SEC, pal: PAL, off: [...off].sort(), colors, freq, texts, pick, manejo }));
// avisa solo de lo que cambió (un aviso de más vuelve a armar edificios o suelta cachés sin necesidad)
function avisa(antes) {
  const a = new Set(antes.off), d = datos();
  for (const k of new Set([...a, ...off])) if (a.has(k) !== off.has(k)) emit(k, !off.has(k));
  for (const [k, n] of [['colors', 'colors:*'], ['freq', 'freq:*'], ['texts', 'text:*'], ['pick', 'pick:*'], ['manejo', 'manejo:*']])
    if (JSON.stringify(antes[k]) !== JSON.stringify(d[k])) emit(n, true);
}
const leeAntes = () => { try { const d = JSON.parse(localStorage.getItem(KEY_ANTES)); return d && d.cambios && cuantos(d.cambios) ? d.cambios : null; } catch { return null; } };
function dejaAntes(c) {
  try { if (c && cuantos(c)) localStorage.setItem(KEY_ANTES, JSON.stringify({ cambios: c })); else localStorage.removeItem(KEY_ANTES); return true; } catch { return false; }
}
export const adminPrefs = {
  isOff: (k) => off.has(k),
  get count() { return off.size; },
  get own() { return own; },
  list: () => [...off],
  paint: (id) => (typeof paint[id] === 'string' ? paint[id] : null),
  setPaint(id, c) { paint[id] = c; return store(false); },
  set(k, on) {
    if (on ? !off.has(k) : off.has(k)) return true;
    if (on) off.delete(k); else off.add(k);
    const ok = store();
    emit(k, on);
    return ok;
  },
  // colores con que sale el modelo en la calle (null: los de fábrica)
  colors: (id) => colors[id] || null,
  setColors(id, list) {
    const v = list ? clean({ colors: { [id]: list } }).colors[id] : null;
    if (v) colors[id] = v; else delete colors[id];
    const ok = store();
    emit('colors:' + id, true);
    return ok;
  },
  // el color escogido para el carro del personaje (null: el de siempre)
  pick: (id) => pick[id] || null,
  setPick(id, c) {
    const v = c ? clean({ pick: { [id]: c } }).pick[id] : null;
    if (v) pick[id] = v; else delete pick[id];
    const ok = store();
    emit('pick:' + id, true);
    return ok;
  },
  // cuántas veces sale el modelo en ese sector comparado con lo normal (1)
  freq: (id, s) => { const o = freq[id]; return o && o[s] != null ? o[s] : 1; },
  setFreq(id, s, n) {
    const o = freq[id] || (freq[id] = {});
    if (n == null || +n === 1) delete o[s]; else o[s] = Math.max(0, Math.min(10, +n));
    if (!Object.keys(o).length) delete freq[id];
    const ok = store();
    emit('freq:' + id, true);
    return ok;
  },
  hasFreq: (id) => !!freq[id],
  // un texto cambiado en el panel (null: el del juego); vacío lo devuelve al del juego
  text: (k) => (typeof texts[k] === 'string' ? texts[k] : null),
  setText(k, t) {
    const v = clean({ texts: { [k]: t } }).texts[k];
    if (v) texts[k] = v; else delete texts[k];
    const ok = store();
    emit('text:' + k, true);
    return ok;
  },
  // lo cambiado del manejo de un vehículo ({ parámetro: valor }; null: nada, va con lo de fábrica)
  manejo: (id) => manejo[id] || null,
  setManejo(id, k, v) { // v null: ese parámetro vuelve al de fábrica; k null: todos
    if (k == null) delete manejo[id];
    else if (v == null) { if (manejo[id]) { delete manejo[id][k]; if (!Object.keys(manejo[id]).length) delete manejo[id]; } } else (manejo[id] || (manejo[id] = {}))[k] = v;
    const ok = store();
    emit('manejo:' + (id || '*'), true);
    return ok;
  },
  onChange(f) { listeners.push(f); },
  // enciende todo lo apagado (los colores y frecuencias quedan)
  reset() { const was = [...off]; off.clear(); const ok = store(); for (const k of was) emit(k, true); return ok; },

  // ---------- los globales ----------
  get rev() { return rev; },
  get viejos() { return own && viejos; },
  confirma() { viejos = false; sesion = true; },
  // llegan los ajustes que valen para todos ({ rev, …ajustes }). Una copia más vieja que la que ya se tiene no cuenta.
  setBase(d) {
    const r = Math.max(0, Math.floor(+(d && d.rev)) || 0), n = clean(sinPaletaVieja(d)), a = datos();
    if (r < rev) return false;
    const c = own ? cambios(desde, a) : null;
    rev = r; base = n;
    if (own && !rev) return true; // nadie ha guardado para todos: sigue valiendo lo de este navegador
    if (own && sesion) { desde = n; apply(clean(pon(n, c))); own = cuantos(cambios(n, datos())) > 0; store(false); } // se está ajustando: sus cambios van encima
    else {
      const listo = !own || dejaAntes({ ...leeAntes(), ...c }); // si no caben aparte, se quedan donde estaban para la próxima
      own = viejos = false; apply(clean(n)); if (c && listo) store(false);
    }
    avisa(a);
    return true;
  },
  // descarta lo que no se ha guardado para todos y vuelve a los globales
  useBase() {
    const a = datos();
    own = sesion = viejos = false; desde = null;
    apply(clean(base || {}));
    store(false);
    avisa(a);
  },
  // lo que falta guardar para todos (cambios de ajustes-mezcla.js)
  pendiente: () => (own ? cambios(desde, datos()) : {}),
  datos,
  // ya se guardaron para todos: d son los globales nuevos; foto, lo que había aquí al empezar a guardar
  guardado(d, foto) {
    const a = datos(), c = cambios(foto, a), n = clean(d);
    rev = Math.max(rev, Math.floor(+d.rev) || 0); base = n; desde = n;
    apply(clean(pon(n, c)));
    own = cuantos(cambios(n, datos())) > 0; viejos = false;
    store(false);
    avisa(a);
  },
  // los cambios de otra visita que nunca se guardaron para todos: ponerlos (quedan por guardar) o descartarlos
  antes: leeAntes,
  poneCambios(c) { const a = datos(); apply(clean(pon(a, c))); const ok = store(); avisa(a); return ok; },
  olvidaAntes: () => dejaAntes(null),
  onEdit(f) { ediciones.push(f); },
  // el JSON de los ajustes, de respaldo
  export: () => JSON.stringify(datos(), null, 1),
};

function store(mine = true) {
  if (mine) { if (!own) desde = base; own = true; sesion = true; }
  const d = own ? { own: true, ...datos(), paint, ...(desde && rev ? { desde } : {}) } : { paint };
  let ok = true;
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { ok = false; }
  if (mine) for (const f of ediciones) f();
  return ok;
}
