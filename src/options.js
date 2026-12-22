// Menú de opciones del juego: tecla O o el botón ⚙️ de la esquina. El juego se pausa mientras está abierto.
// Cada opción es un interruptor de sí o no que se guarda en este navegador (localStorage 'gye-opciones'),
// aparte de la partida: «Partida nueva» no la borra, y con ?en= (lugares de prueba) también se lee.
//
// PARA SUMAR UNA OPCIÓN: agrégala a OPTIONS (clave, ícono, nombre, qué pasa encendida y apagada, valor
// de fábrica) y léela con prefs.<clave> donde haga falta. options.onChange(clave, valor) avisa al cambiar.
// En el teclado: flechas o W/S para moverse, Enter o Espacio para cambiarla (o el número), O o Esc cierran.

export const OPTIONS = [
  {
    key: 'gasto', icon: '⛽', label: 'Gasto de combustible y batería', def: true,
    on: 'El carro que manejas gasta gasolina, diésel o batería al andar; sin carga no acelera.',
    off: 'Ningún carro gasta: el tanque o la batería se quedan como están y nunca te quedas varado.',
  },
  {
    key: 'lluvia', icon: '🌧️', label: 'Lluvia de invierno', def: true,
    on: 'De diciembre a mayo caen aguaceros en la tarde o la noche y las calles quedan mojadas; en verano, a veces garúa en la mañana.',
    off: 'Nunca llueve: el cielo sigue despejado y las calles secas.',
  },
  {
    key: 'carros3d', icon: '🚘', label: 'Carros reales de cerca', def: true,
    on: 'Los carros que tienes cerca se ven con modelos 3D detallados de los carros de verdad; se bajan cuando te acercas.',
    off: 'Todos los carros usan los modelos sencillos del juego: baja menos datos y va más fluido en celulares viejos.',
  },
];

const KEY = 'gye-opciones';
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// valores actuales (los de fábrica, y encima lo guardado)
export const prefs = Object.fromEntries(OPTIONS.map((o) => [o.key, o.def]));
try {
  const saved = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
  for (const o of OPTIONS) if (saved && typeof saved[o.key] === 'boolean') prefs[o.key] = saved[o.key];
} catch { /* sin almacenamiento o dato roto: quedan los de fábrica */ }

function store() {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); return true; } catch { return false; }
}

// otros paneles que, abiertos, no dejan abrir este (mapa, pantalla de inicio, gasolinera, Metrovía, teléfono, administración)
const BLOCKERS = ['map', 'start', 'shop', 'metro', 'phone', 'admin'];
const blocked = () => BLOCKERS.some((id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); });

export class Options {
  constructor({ onOpen, onClose, isBusy } = {}) {
    this.onOpen = onOpen; this.onClose = onClose; this.isBusy = isBusy; // isBusy: () => true si otra escena tapa (diálogos)
    this.onChange = null;
    this.credits = null; // () => [{ title, author, license, url }] (car3d.js)
    this.onAdmin = null; // abre el panel de administración (admin.js)
    this.isOpen = false; this.sel = 0;
    this.el = document.getElementById('opts');
    this.btn = document.getElementById('btn-opts');
    this.enabled = false; // se habilita cuando el juego arranca
    if (this.btn) this.btn.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    if (this.el) this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-opt]');
      if (b) { this.sel = +b.dataset.opt; return this.toggle(OPTIONS[this.sel].key); }
      if (e.target.closest('[data-admin]')) { this.close(); if (this.onAdmin) this.onAdmin(); return; }
      if (e.target.closest('[data-close]') || e.target === this.el) this.close();
    });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!this.isOpen) {
        if (e.code === 'KeyO' && !e.repeat && this.enabled && !blocked() && !(this.isBusy && this.isBusy())) { e.preventDefault(); e.stopImmediatePropagation(); this.open(); }
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat && (e.code === 'KeyO' || e.code === 'Escape')) return;
      if (e.code === 'Escape' || e.code === 'KeyO') return this.close();
      if (e.code === 'KeyM' && this.onAdmin) { this.close(); return this.onAdmin(); }
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && +n[2] <= OPTIONS.length) { this.sel = +n[2] - 1; return this.toggle(OPTIONS[this.sel].key); }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.sel = (this.sel + OPTIONS.length - 1) % OPTIONS.length; return this.paint(); }
      if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Tab') { this.sel = (this.sel + 1) % OPTIONS.length; return this.paint(); }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') return this.toggle(OPTIONS[this.sel].key);
    }, true);
  }

  open() {
    if (this.isOpen || !this.el || !this.enabled) return;
    this.isOpen = true;
    this.saveFailed = false;
    this.paint();
    this.el.classList.remove('hidden');
    if (this.btn) this.btn.classList.add('on');
    if (this.onOpen) this.onOpen();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    if (this.btn) this.btn.classList.remove('on');
    if (this.onClose) this.onClose();
  }

  set(key, value) {
    if (!(key in prefs) || prefs[key] === !!value) return;
    prefs[key] = !!value;
    if (!store()) this.saveFailed = true;
    if (this.onChange) this.onChange(key, prefs[key]);
  }
  toggle(key) { this.set(key, !prefs[key]); if (this.isOpen) this.paint(); }

  // créditos que piden las licencias de los modelos 3D de los carros
  creditsHTML() {
    const list = this.credits ? this.credits() : [];
    if (!list.length) return '';
    // los modelos de otros autores llevan su enlace y su licencia; los hechos para el juego, solo el nombre
    const items = list.map((c) => (c.url ? `<a href="${escapeHTML(c.url)}" target="_blank" rel="noopener">${escapeHTML(c.title)}</a> de ${escapeHTML(c.author)} (${escapeHTML(c.license)})` : escapeHTML(c.title))).join(' · ');
    return `<div class="credits"><b>Modelos 3D de los carros</b> (sin logos y adaptados al juego): ${items}</div>`;
  }

  paint() {
    if (!this.el) return;
    const touch = document.body.classList.contains('touch');
    const rows = OPTIONS.map((o, i) => {
      const on = !!prefs[o.key];
      return `<button class="opt-row${i === this.sel && !touch ? ' sel' : ''}" data-opt="${i}" role="switch" aria-checked="${on}">
        ${touch ? '' : `<kbd>${i + 1}</kbd>`}<span class="ico">${o.icon}</span>
        <span class="txt"><b>${escapeHTML(o.label)}</b><small>${escapeHTML(on ? o.on : o.off)}</small></span>
        <span class="sw${on ? ' on' : ''}" aria-hidden="true"><i></i></span><span class="state">${on ? 'Encendido' : 'Apagado'}</span></button>`;
    }).join('');
    this.el.innerHTML = `<div class="sheet"><button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>⚙️ Opciones</h2>
      <div class="sub">El juego está en pausa. Tus opciones se guardan en este navegador.</div>
      ${rows}
      ${this.onAdmin ? `<button class="opt-admin" data-admin>${touch ? '' : '<kbd>M</kbd>'}<span class="ico">🛠️</span><span class="txt"><b>Administración de modelos</b><small>Ver los carros, la gente y los edificios en 3D, cambiarles el color y apagar los que no quieras ver</small></span><span class="go" aria-hidden="true">›</span></button>` : ''}
      ${this.creditsHTML()}
      ${this.saveFailed ? '<div class="warn">Este navegador no deja guardar: la opción vale hasta que cierres el juego.</div>' : ''}
      <div class="foot">${touch ? 'Toca un interruptor para cambiarlo · toca fuera para cerrar' : '<kbd>Enter</kbd> o el número cambia la opción · <kbd>M</kbd> administración · <kbd>O</kbd> o <kbd>Esc</kbd> cierra'}</div></div>`;
  }
}
