// Lo que se le agrega a la radio desde Admin → Radio (adminradio.js): frases y diálogos para los locutores, frases del
// juego que se callan, el nombre de cada locutor y canciones subidas. Lo leen radio.js y radio-talk.js.
//
// De dónde sale: el juego puede traer lo suyo para todos los jugadores (public/radio/radio.json y, al lado, los
// audios; se lee al cargar). Lo que se agrega en el panel se guarda en este navegador: los textos en localStorage
// 'gye-radio-admin' y el audio en IndexedDB (no cabe en localStorage). Las dos cosas suenan juntas; lo que se borra
// de lo que trae el juego queda anotado en «gone». pipeline/radio-paquete.mjs pasa un paquete del panel a public/radio.
//
// Forma de los datos:
//   st: { <emisora>: { f: [{ id, t, v }], d: [{ id, l: [[voz, texto], …] }], off: [huella…], n: { A, B }, m, sm } }
//       v / voz: 'A' el locutor, 'B' el segundo, 'C' un oyente (solo en diálogos)
//       m: cada cuánto salen las propias ('poco', 'seguido', 'solo'); sm: canciones 'mezcla' con las del juego o 'solo' las subidas
//   songs: [{ id, st, t, a, dur, size, type, g, file }]   (g: volumen que la empareja con las demás; file: solo en public/radio)
//   gone: [id…]
// Sin nada agregado, view() no cambia ninguna lista: la radio suena igual que siempre.

const KEY = 'gye-radio-admin';
export const STS = ['salsa', 'perreo', 'manglar', 'lagrimon', 'estero'];
export const MAX_TXT = 400, MAX_LINES = 12, MAX_NAME = 40, MAX_TITLE = 80;
const MODES = { poco: 0.25, seguido: 0.6, solo: 1 };
export const FREQS = [['poco', 'De vez en cuando'], ['seguido', 'Seguido'], ['solo', 'Solo las mías']];

const line = (t, n = MAX_TXT) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const ID = /^[\w-]{1,40}$/;
export const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// huella corta de una frase del juego, para recordar cuáles se callaron aunque cambie el orden de las listas
export function huella(x) {
  const s = Array.isArray(x) ? x.map((l) => l.join(':')).join('|') : x;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + s.length.toString(36);
}

export function clean(d) {
  const r = { st: {}, songs: [], gone: [] };
  if (!d || typeof d !== 'object') return r;
  const seen = new Set();
  const id = (x) => (typeof x === 'string' && ID.test(x) && !seen.has(x) ? (seen.add(x), x) : null);
  for (const k of STS) {
    const s = d.st && d.st[k];
    if (!s || typeof s !== 'object') continue;
    const o = {};
    const f = (Array.isArray(s.f) ? s.f : []).map((q) => q && { id: id(q.id), t: line(q.t), v: q.v === 'B' ? 'B' : 'A' }).filter((q) => q && q.id && q.t);
    const di = (Array.isArray(s.d) ? s.d : []).map((q) => q && { id: id(q.id), l: (Array.isArray(q.l) ? q.l : []).filter(Array.isArray).map(([v, t]) => [v === 'B' || v === 'C' ? v : 'A', line(t)]).filter((l) => l[1]).slice(0, MAX_LINES) }).filter((q) => q && q.id && q.l.length);
    const off = (Array.isArray(s.off) ? s.off : []).filter((h) => typeof h === 'string' && /^[a-z0-9]{2,20}$/.test(h));
    const n = {};
    for (const v of ['A', 'B']) { const t = line(s.n && s.n[v], MAX_NAME); if (t) n[v] = t; }
    if (f.length) o.f = f;
    if (di.length) o.d = di;
    if (off.length) o.off = [...new Set(off)];
    if (Object.keys(n).length) o.n = n;
    if (MODES[s.m] && s.m !== 'seguido') o.m = s.m;
    if (s.sm === 'solo') o.sm = 'solo';
    if (Object.keys(o).length) r.st[k] = o;
  }
  for (const q of Array.isArray(d.songs) ? d.songs : []) {
    if (!q || !STS.includes(q.st)) continue;
    const i = id(q.id), t = line(q.t, MAX_TITLE);
    if (!i || !t) continue;
    const s = { id: i, st: q.st, t, a: line(q.a, MAX_TITLE), dur: Math.max(0, Math.min(7200, +q.dur || 0)), size: Math.max(0, +q.size || 0), type: /^audio\/[\w.+-]+$/.test(q.type) ? q.type : 'audio/mpeg' };
    if (+q.g > 0) s.g = Math.min(8, +q.g);
    if (typeof q.file === 'string' && /^[\w-]+\.[a-z0-9]{2,5}$/.test(q.file)) s.file = q.file;
    r.songs.push(s);
  }
  r.gone = (Array.isArray(d.gone) ? d.gone : []).filter((x) => typeof x === 'string' && ID.test(x));
  return r;
}

let own = clean(null), base = clean(null);
let views = new Map();
const listeners = [];
try { const raw = globalThis.localStorage.getItem(KEY); if (raw) own = clean(JSON.parse(raw)); } catch { /* sin almacenamiento o dato roto */ }

function store() {
  views = new Map();
  let ok = true;
  try {
    if (radioPrefs.count || own.gone.length) localStorage.setItem(KEY, JSON.stringify(own)); else localStorage.removeItem(KEY);
  } catch { ok = false; }
  for (const f of listeners) f();
  return ok;
}
const mine = (st) => own.st[st] || (own.st[st] = {});
function drop(st) { // sin entradas vacías
  const s = own.st[st];
  if (!s) return;
  for (const k of ['f', 'd', 'off']) if (s[k] && !s[k].length) delete s[k];
  if (s.n && !Object.keys(s.n).length) delete s.n;
  if (!Object.keys(s).length) delete own.st[st];
}

// lo que se ve de una emisora: lo del juego y lo de este navegador, juntos
function build(st) {
  const b = base.st[st] || {}, o = own.st[st] || {}, gone = new Set(own.gone);
  const both = (k) => [...(b[k] || []).filter((q) => !gone.has(q.id)).map((q) => ({ ...q, base: true })), ...(o[k] || [])];
  const f = both('f'), d = both('d');
  // lo callado: lo que trae callado el juego, salvo lo que aquí se volvió a encender (en gone como 'h-<huella>')
  const off = new Set([...(b.off || []).filter((h) => !gone.has('h-' + h)), ...(o.off || [])]);
  const cache = new Map();
  return {
    f, d, off, items: [...f, ...d], n: { ...(b.n || {}), ...(o.n || {}) },
    m: o.m || b.m || 'seguido', get p() { return MODES[this.m]; },
    sm: o.sm || b.sm || 'mezcla',
    songs: [...base.songs.filter((q) => !gone.has(q.id) && !own.songs.some((w) => w.id === q.id)).map((q) => ({ ...q, base: true })), ...own.songs].filter((q) => q.st === st),
    // la lista sin lo callado; siempre la misma copia mientras no cambie nada (el mazo del locutor depende de eso)
    list(l) {
      if (!off.size) return l;
      let c = cache.get(l);
      if (!c) { c = l.some((x) => off.has(huella(x))) ? l.filter((x) => !off.has(huella(x))) : l; cache.set(l, c); }
      return c;
    },
  };
}

export const radioPrefs = {
  view(st) { let v = views.get(st); if (!v) views.set(st, (v = build(st))); return v; },
  onChange(f) { listeners.push(f); },
  setBase(d) { base = clean(d); base.songs = base.songs.filter((s) => s.file); views = new Map(); for (const f of listeners) f(); },
  // cuántas cosas hay guardadas en este navegador
  get count() { return own.songs.length + Object.values(own.st).reduce((a, s) => a + (s.f || []).length + (s.d || []).length + (s.off || []).length + (s.n ? 1 : 0) + (s.m ? 1 : 0) + (s.sm ? 1 : 0), 0); },
  get songs() { return own.songs; },

  // frase { id?, t, v } o diálogo { id?, l }: agrega o cambia (si era del juego, queda la copia de este navegador)
  save(st, kind, q) {
    const c = clean({ st: { [st]: { [kind]: [{ ...q, id: q.id || newId(kind) }] } } }).st[st];
    const it = c && c[kind] && c[kind][0];
    if (!it) return null;
    const s = mine(st), l = s[kind] || (s[kind] = []), i = l.findIndex((x) => x.id === it.id);
    if (i >= 0) l[i] = it;
    else {
      if (q.id) { own.gone.push(q.id); it.id = newId(kind); }
      l.push(it);
    }
    return { ok: store(), id: it.id };
  },
  remove(st, kind, id) {
    const s = own.st[st], l = s && s[kind], i = l ? l.findIndex((x) => x.id === id) : -1;
    if (i >= 0) l.splice(i, 1); else if (!own.gone.includes(id)) own.gone.push(id);
    drop(st);
    return store();
  },
  // calla (on = false) o vuelve a encender una frase del juego en esa emisora
  setOn(st, x, on) {
    const h = huella(x), s = mine(st), inBase = ((base.st[st] || {}).off || []).includes(h);
    s.off = (s.off || []).filter((k) => k !== h);
    own.gone = own.gone.filter((k) => k !== 'h-' + h);
    if (on && inBase) own.gone.push('h-' + h);
    if (!on && !inBase) s.off.push(h);
    drop(st);
    return store();
  },
  setName(st, v, t) { const s = mine(st); s.n = { ...(s.n || {}) }; const c = line(t, MAX_NAME); if (c) s.n[v] = c; else delete s.n[v]; drop(st); return store(); },
  setMode(st, m) { const s = mine(st); if (!MODES[m]) return true; if (m === ((base.st[st] || {}).m || 'seguido')) delete s.m; else s.m = m; drop(st); return store(); },
  setSongMode(st, m) { const s = mine(st); if (m === ((base.st[st] || {}).sm || 'mezcla')) delete s.sm; else s.sm = m; drop(st); return store(); },

  // ---------- canciones ----------
  async addSong(meta, blob) {
    const s = clean({ songs: [{ ...meta, id: meta.id || newId('s') }] }).songs[0];
    if (!s) throw new Error('canción sin título');
    delete s.file;
    await audioStore.put(s.id, await blob.arrayBuffer());
    own.songs = own.songs.filter((q) => q.id !== s.id).concat(s);
    if (!store()) { own.songs = own.songs.filter((q) => q !== s); store(); await audioStore.del(s.id).catch(() => {}); throw new Error('sin espacio'); }
    return s;
  },
  // cambia el título, el artista o la emisora (también de una que trae el juego)
  setSong(id, ch) {
    const old = own.songs.find((q) => q.id === id) || base.songs.find((q) => q.id === id);
    if (!old) return false;
    const s = clean({ songs: [{ ...old, ...ch, id }] }).songs[0];
    if (!s) return false;
    const i = own.songs.findIndex((q) => q.id === id);
    if (i >= 0) own.songs[i] = s; else own.songs.push(s);
    return store();
  },
  async removeSong(id) {
    own.songs = own.songs.filter((q) => q.id !== id);
    if (base.songs.some((q) => q.id === id) && !own.gone.includes(id)) own.gone.push(id);
    const ok = store();
    await audioStore.del(id).catch(() => {});
    return ok;
  },
  // los bytes del audio: de este navegador o, si la trae el juego, de public/radio
  async audio(song) {
    const b = await audioStore.get(song.id).catch(() => null);
    if (b) return b;
    if (!song.file) throw new Error('falta el audio');
    const r = await fetch('./radio/' + song.file);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.arrayBuffer();
  },

  // ---------- llevar y traer ----------
  export: () => JSON.parse(JSON.stringify(own)),
  // todo lo que suena (lo del juego más lo de aquí), para dejarlo en public/radio/radio.json
  exportAll() {
    const r = { st: {}, songs: [], gone: [] };
    for (const k of STS) {
      const v = this.view(k);
      r.st[k] = { f: v.f, d: v.d, off: [...v.off], n: v.n, m: v.m, sm: v.sm };
      r.songs.push(...v.songs);
    }
    return clean(r);
  },
  // suma un paquete a lo que ya hay; bytes(cancion) da el audio o null. Devuelve qué entró.
  async merge(d, bytes) {
    const c = clean(d), n = { f: 0, d: 0, songs: 0, sin: 0 };
    const have = new Set([...base.songs, ...own.songs].map((q) => q.id));
    for (const k of STS) {
      const v = this.view(k);
      const text = new Set(v.items.map((q) => (q.t ? q.v + q.t : JSON.stringify(q.l))));
      const s = c.st[k];
      if (!s) continue;
      const o = mine(k);
      for (const kind of ['f', 'd']) for (const q of s[kind] || []) {
        if (text.has(q.t ? q.v + q.t : JSON.stringify(q.l))) continue;
        (o[kind] || (o[kind] = [])).push({ ...q, id: newId(kind) }); n[kind]++;
      }
      if (s.off) o.off = [...new Set([...(o.off || []), ...s.off])];
      if (s.n) o.n = { ...(o.n || {}), ...s.n };
      if (s.m) o.m = s.m;
      if (s.sm) o.sm = s.sm;
      drop(k);
    }
    if (!store()) throw new Error('sin espacio');
    for (const q of c.songs) {
      if (have.has(q.id)) continue;
      const b = await bytes(q);
      if (!b) { n.sin++; continue; }
      await this.addSong(q, new Blob([b])); n.songs++;
    }
    return n;
  },
  // borra todo lo de este navegador: queda la radio como la trae el juego
  async reset() { own = clean(null); const ok = store(); await audioStore.clear().catch(() => {}); return ok; },
};

// ---------- el audio, en IndexedDB ----------
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((ok, no) => {
      if (!globalThis.indexedDB) { no(new Error('sin almacén')); return; }
      const q = indexedDB.open('gye-radio', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('audio');
      q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); dbp = null; }; ok(q.result); };
      q.onerror = () => no(q.error); q.onblocked = () => no(new Error('almacén ocupado'));
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}
async function tx(mode, f) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction('audio', mode), r = f(t.objectStore('audio'));
    t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error || r.error); t.onabort = () => no(t.error || new Error('sin espacio'));
  });
}
export const audioStore = {
  put: (id, buf) => tx('readwrite', (s) => s.put(buf, id)),
  get: (id) => tx('readonly', (s) => s.get(id)),
  del: (id) => tx('readwrite', (s) => s.delete(id)),
  clear: () => tx('readwrite', (s) => s.clear()),
};
