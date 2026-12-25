// Partida guardada en el navegador (localStorage, una sola partida por navegador).
//
// Se guarda: el dinero, la hora del día, dónde está el personaje (y si iba en su carro), el Deepal S05
// propio (dónde quedó, color, batería, daño con sus abolladuras, si quedó calcinado) y el avance.
// Se guarda solo: al ganar o gastar plata, cada 15 segundos de juego y al cerrar o esconder la página.
// Con ?en= (lugares de prueba) no se lee ni se escribe nada, para no pisar la partida de verdad.
//
// AVANCE DE OTROS SISTEMAS (misiones, etc.): cada sistema registra su propia sección, con un nombre fijo.
//   saveGame.register('misiones', {
//     save: () => ({ ... }),            // lo que hay que guardar (objeto simple, JSON)
//     load: (datos) => { ... },         // se llama al registrar si había algo guardado para esa sección
//   });
//   saveGame.soon();                    // pide guardar pronto (p. ej. al terminar una misión)
// Las secciones van en data.extra[nombre]. Una sección guardada que nadie registra se conserva tal cual.
//
// Si el navegador no deja usar localStorage (modo privado estricto, una página incrustada que lo
// bloquea), el juego funciona igual y la pantalla de inicio avisa que no se va a guardar.

// una página de prueba lleva data-partida en el <html> y guarda aparte, sin tocar la partida de verdad
const APARTE = globalThis.document?.documentElement?.dataset?.partida;
const KEY = 'estado-de-excepcion.partida' + (APARTE ? '.' + APARTE : '');
const VERSION = 1;

function storage() {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    const k = '__eexc_prueba';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch { return null; }
}

const num = (n) => typeof n === 'number' && Number.isFinite(n);

// revisa lo leído: si algo no cuadra, esa parte se descarta (y si falta lo básico, no hay partida)
export function validate(d) {
  if (!d || typeof d !== 'object' || d.v !== VERSION) return null;
  if (!num(d.money) || d.money < 0) return null;
  const out = { v: VERSION, savedAt: num(d.savedAt) ? d.savedAt : 0, money: Math.round(d.money * 100) / 100 };
  if (num(d.hour)) out.hour = ((d.hour % 24) + 24) % 24;
  const p = d.player;
  if (p && num(p.x) && num(p.z)) out.player = { x: p.x, z: p.z, heading: num(p.heading) ? p.heading : 0, inOwn: !!p.inOwn };
  const c = d.car;
  if (c && num(c.x) && num(c.z)) {
    out.car = {
      x: c.x, z: c.z, heading: num(c.heading) ? c.heading : 0,
      paint: typeof c.paint === 'string' && /^#[0-9a-f]{6}$/i.test(c.paint) ? c.paint : null,
      fuel: num(c.fuel) ? Math.min(1, Math.max(0, c.fuel)) : 0.35,
      damage: num(c.damage) ? Math.min(1, Math.max(0, c.damage)) : 0,
      dead: !!c.dead, burnt: !!c.burnt, pull: num(c.pull) ? Math.max(-0.08, Math.min(0.08, c.pull)) : 0,
      broken: c.broken && Array.isArray(c.broken.f) && Array.isArray(c.broken.b) ? { f: c.broken.f.slice(0, 2).map(Boolean), b: c.broken.b.slice(0, 2).map(Boolean) } : null,
      dents: Array.isArray(c.dents) ? c.dents.filter((a) => Array.isArray(a) && a.length === 5 && a.every(num)).slice(-24) : [],
    };
  }
  const g = d.progress || {};
  out.progress = { jobs: num(g.jobs) ? Math.max(0, Math.floor(g.jobs)) : 0, earned: num(g.earned) ? Math.max(0, g.earned) : 0, since: num(g.since) ? g.since : out.savedAt };
  out.extra = d.extra && typeof d.extra === 'object' && !Array.isArray(d.extra) ? d.extra : {};
  return out;
}

export class SaveGame {
  constructor({ off = false } = {}) {
    this.off = off; // modo prueba (?en=): ni lee ni escribe
    this.store = off ? null : storage();
    this.ok = !!this.store; // ¿se puede guardar en este navegador?
    this.data = null; // la partida que había al abrir el juego (null = partida nueva)
    this.sections = new Map();
    this.extra = {};
    this.collect = null; // () => estado del juego (main.js)
    this.onFail = null; // aviso si una escritura falla
    this.failed = false;
    this.wait = 0; // segundos hasta el próximo guardado automático
    this.dirty = 0; // >0: guardar en ese tiempo
    if (this.ok) {
      try { this.data = validate(JSON.parse(this.store.getItem(KEY) || 'null')); } catch { this.data = null; }
      if (this.data) this.extra = { ...this.data.extra };
    }
  }

  get has() { return !!this.data; }

  // una sección de avance de otro sistema (ver arriba)
  register(name, { save, load } = {}) {
    this.sections.set(name, { save, load });
    if (load && this.extra[name] !== undefined) {
      try { load(this.extra[name]); } catch (e) { console.warn('partida: no se pudo cargar', name, e); }
    }
  }

  // pide guardar dentro de poco (junta varios cambios seguidos en una sola escritura)
  soon(secs = 1) { if (this.ok) this.dirty = this.dirty > 0 ? Math.min(this.dirty, secs) : secs; }

  // cada cuadro, mientras se juega
  update(dt) {
    if (!this.ok) return;
    this.wait -= dt;
    if (this.dirty > 0) { this.dirty -= dt; if (this.dirty <= 0) { this.dirty = 0; this.write(); return; } }
    if (this.wait <= 0) this.write();
  }

  write() {
    if (!this.ok || !this.collect) return false;
    this.wait = 15;
    this.dirty = 0;
    let state;
    try { state = this.collect(); } catch (e) { console.warn('partida: no se pudo armar', e); return false; }
    if (!state) return false;
    for (const [name, s] of this.sections) {
      if (!s.save) continue;
      try { this.extra[name] = s.save(); } catch (e) { console.warn('partida: sección', name, e); }
    }
    const d = { v: VERSION, savedAt: Date.now(), ...state, extra: this.extra };
    try {
      this.store.setItem(KEY, JSON.stringify(d));
      this.failed = false;
      return true;
    } catch (e) {
      console.warn('partida: no se pudo guardar', e);
      if (!this.failed && this.onFail) this.onFail(e);
      this.failed = true;
      return false;
    }
  }

  clear() {
    this.data = null; this.extra = {};
    if (this.store) try { this.store.removeItem(KEY); } catch { /* nada que borrar */ }
  }
}

// "hace 5 minutos", "hace 2 horas", "ayer", "el 3 de diciembre"
export function ago(ms, now = Date.now()) {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 90) return 'hace un momento';
  if (s < 3600) return `hace ${Math.round(s / 60)} minutos`;
  if (s < 2 * 3600) return 'hace una hora';
  if (s < 20 * 3600) return `hace ${Math.round(s / 3600)} horas`;
  if (s < 40 * 3600) return 'ayer';
  return 'el ' + new Date(ms).toLocaleDateString('es-EC', { day: 'numeric', month: 'long' });
}
