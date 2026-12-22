// Qué modelos están apagados desde el panel de administración (admin.js). Se guarda en este navegador
// (localStorage 'gye-admin'), aparte de la partida y de las opciones, y se lee al cargar el juego, así el
// tráfico, la gente y los lugares ya salen sin lo apagado. Sin dependencias, para que lo lean carmodels.js,
// crowd.js, north.js y landmarks.js sin importarse entre ellos.
//
// Las claves: 'car:<modelo>' (m_chevrolet_aveo…), 'ped:<tipo>' (man, woman, teen, old, kid),
// 'site:<lugar>' (los que arma north.js al acercarse), 'lm:<lugar>' (los fijos de landmarks.js) y
// 'hook:<edificio>' (los edificios del mapa que se reemplazan por uno hecho a mano).
const KEY = 'gye-admin';

const off = new Set();
let paint = {}; // último color escogido en el visor, por modelo
try {
  const d = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
  if (d && Array.isArray(d.off)) for (const k of d.off) if (typeof k === 'string') off.add(k);
  if (d && d.paint && typeof d.paint === 'object') paint = d.paint;
} catch { /* sin almacenamiento o dato roto: todo encendido */ }

const listeners = [];
export const adminPrefs = {
  isOff: (k) => off.has(k),
  get count() { return off.size; },
  list: () => [...off],
  paint: (id) => (typeof paint[id] === 'string' ? paint[id] : null),
  setPaint(id, c) { paint[id] = c; return store(); },
  set(k, on) {
    if (on ? !off.has(k) : off.has(k)) return true;
    if (on) off.delete(k); else off.add(k);
    const ok = store();
    for (const f of listeners) f(k, on);
    return ok;
  },
  onChange(f) { listeners.push(f); },
  reset() { const was = [...off]; off.clear(); const ok = store(); for (const k of was) for (const f of listeners) f(k, true); return ok; },
};

function store() {
  try { localStorage.setItem(KEY, JSON.stringify({ off: [...off], paint })); return true; } catch { return false; }
}
